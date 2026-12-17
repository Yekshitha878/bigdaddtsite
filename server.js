/**
 * PRIMEBET99 — 24/7 Live Casino & Colour Trading Server
 * Runs a single 24/7 30-second Colour Trading round engine with SHA-256
 * Provably Fair draws, batch bet-slip execution, and Admin Rigging integration.
 */

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const dbEngine = require('./db.js');

const PORT = process.env.PORT || 8080;
const ROOT_DIR = __dirname;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2'
};

// ============================================================================
// COLOUR TRADING DOMAIN RULES (SINGLE 30-SECOND ROUND)
// ============================================================================
// Numbers 0 - 9:
// 0 -> Red + Violet (Red: 1.90x, Violet: 4.50x)
// 1, 3, 7, 9 -> Green (1.90x)
// 2, 4, 6, 8 -> Red (1.90x)
// 5 -> Green + Violet (Green: 1.90x, Violet: 4.50x)
// Small: 0 - 4 (1.90x)
// Big: 5 - 9 (1.90x)
// Exact Number: 0 - 9 (9.00x)

function getNumberMetadata(num) {
  const n = Number(num);
  const colors = [];
  if ([1, 3, 5, 7, 9].includes(n)) colors.push('green');
  if ([0, 2, 4, 6, 8].includes(n)) colors.push('red');
  if ([0, 5].includes(n)) colors.push('violet');
  const primaryColour = [1, 3, 5, 7, 9].includes(n) ? 'green' : 'red';
  const size = n >= 5 ? 'big' : 'small';
  return { number: n, colors, primaryColour, size };
}

function calculateBetPayout(bet, winningNumber) {
  const meta = getNumberMetadata(winningNumber);
  const { selectionType, selection, amount } = bet;

  if (selectionType === 'color') {
    if (selection === 'green' && meta.colors.includes('green')) {
      return { won: true, multiplier: 1.90, payout: +(amount * 1.90).toFixed(2) };
    }
    if (selection === 'red' && meta.colors.includes('red')) {
      return { won: true, multiplier: 1.90, payout: +(amount * 1.90).toFixed(2) };
    }
    if (selection === 'violet' && meta.colors.includes('violet')) {
      return { won: true, multiplier: 4.50, payout: +(amount * 4.50).toFixed(2) };
    }
    return { won: false, multiplier: 0, payout: 0 };
  }

  if (selectionType === 'number') {
    if (Number(selection) === winningNumber) {
      return { won: true, multiplier: 9.00, payout: +(amount * 9.00).toFixed(2) };
    }
    return { won: false, multiplier: 0, payout: 0 };
  }

  if (selectionType === 'size') {
    if (selection === meta.size) {
      return { won: true, multiplier: 1.90, payout: +(amount * 1.90).toFixed(2) };
    }
    return { won: false, multiplier: 0, payout: 0 };
  }

  return { won: false, multiplier: 0, payout: 0 };
}

// ============================================================================
// SINGLE 30-SECOND ROUND CONFIGURATION (30s Betting + 5s Result Showcase)
// ============================================================================
const ROUND_CONFIG = {
  id: 'fast30',
  name: '30 Seconds Round',
  code: '1',
  bettingSec: 30,
  resultSec: 5,
  durationSec: 35, // 30s betting + 5s result popup
  lockSec: 3,
  baseRoundNumber: 482000
};

// Global Admin Rigging State on Server (Colour Trading Live 24/7)
let serverAdminState = {
  rigMode: 'fair',        // 'fair', 'high_win', 'low_win', 'scam', 'custom'
  winRatePercent: 50,
  forceOutcome: 'none',   // 'none', 'force_win', 'force_mine'
  highRollerTrap: false,
  forcedNextNumber: null,
  forcedNextColor: null
};

// Compute deterministic 30-second period ID & round number from epoch timestamp
function getPeriodInfo(nowMs) {
  const durationMs = ROUND_CONFIG.durationSec * 1000;
  const periodStartMs = Math.floor(nowMs / durationMs) * durationMs;
  const elapsedMs = nowMs - periodStartMs;
  const periodEndMs = periodStartMs + durationMs;

  const d = new Date(periodStartMs);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');

  const startOfDayMs = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const seq = Math.floor((periodStartMs - startOfDayMs) / durationMs) + 1;
  const seqStr = String(seq).padStart(4, '0');

  const periodId = `${yyyy}${mm}${dd}${ROUND_CONFIG.code}${seqStr}`;
  const roundNumber = ROUND_CONFIG.baseRoundNumber + seq;

  const bettingMs = ROUND_CONFIG.bettingSec * 1000;
  const isShowingResult = elapsedMs >= bettingMs;
  const remainingBettingMs = isShowingResult ? 0 : Math.max(0, bettingMs - elapsedMs);
  const resultRemainingMs = isShowingResult ? Math.max(0, durationMs - elapsedMs) : 0;
  const isLocked = !isShowingResult && (remainingBettingMs <= ROUND_CONFIG.lockSec * 1000);

  let status = 'BETTING';
  if (isShowingResult) {
    status = 'SHOWING_RESULT';
  } else if (isLocked) {
    status = 'LOCKED';
  }

  return {
    periodId,
    roundNumber,
    periodStartMs,
    periodEndMs,
    remainingMs: remainingBettingMs,
    remainingSec: Math.ceil(remainingBettingMs / 1000),
    resultRemainingMs,
    resultRemainingSec: Math.ceil(resultRemainingMs / 1000),
    status
  };
}

function generateDeterministicResult(periodId, roundNumber, secretSalt = 'PRIMEBET99_SERVER_24_7_SEED_2026', overrideNum = null) {
  const hash = crypto.createHash('sha256').update(`${secretSalt}:${periodId}`).digest('hex');
  const num = (overrideNum !== null && overrideNum !== undefined)
    ? Number(overrideNum)
    : (parseInt(hash.slice(0, 8), 16) % 10);
  const meta = getNumberMetadata(num);
  return {
    periodId,
    roundNumber,
    number: num,
    colors: meta.colors,
    primaryColour: meta.primaryColour,
    size: meta.size,
    hash: hash.slice(0, 32),
    seed: `srv_${periodId}_${hash.slice(32, 44)}`,
    timestamp: Date.now()
  };
}

function createEmptyPools() {
  return {
    green: 0,
    violet: 0,
    red: 0,
    big: 0,
    small: 0,
    numbers: { 0: 0, 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0, 7: 0, 8: 0, 9: 0 },
    totalAmount: 0,
    totalTraders: 0
  };
}

// Active runtime state for the single 30-second round engine
let roundRuntime = null;

// Exact initial sequence from reference design for the first 20 recent results
const INITIAL_REFERENCE_RESULTS = [7, 3, 0, 5, 2, 9, 1, 4, 6, 8, 1, 3, 2, 5, 7, 9, 0, 4, 6, 8];

function initRoundEngine() {
  const now = Date.now();
  const info = getPeriodInfo(now);
  const history = [];
  const durationMs = ROUND_CONFIG.durationSec * 1000;

  for (let i = 1; i <= 50; i++) {
    const pastTs = info.periodStartMs - i * durationMs;
    const pastInfo = getPeriodInfo(pastTs);
    const presetNum = i <= INITIAL_REFERENCE_RESULTS.length ? INITIAL_REFERENCE_RESULTS[i - 1] : null;
    const res = generateDeterministicResult(pastInfo.periodId, pastInfo.roundNumber, 'PRIMEBET99_SERVER_24_7_SEED_2026', presetNum);
    res.timestamp = pastTs + durationMs;
    history.push(res);
  }

  const nextSeed = crypto.randomBytes(8).toString('hex');
  const commitmentHash = crypto.createHash('sha256').update(`PRIMEBET99:${info.periodId}:${nextSeed}`).digest('hex');

  roundRuntime = {
    config: ROUND_CONFIG,
    currentPeriodId: info.periodId,
    currentRoundNumber: info.roundNumber,
    periodStartMs: info.periodStartMs,
    periodEndMs: info.periodEndMs,
    serverSeed: nextSeed,
    commitmentHash,
    pools: createEmptyPools(),
    playerBets: [],        // Active bets placed by real user in current 30s period
    settledPlayerBets: [], // Recently settled real user bets
    roundResolved: false,  // Has current round result been revealed yet?
    lastResult: history[0],
    history
  };
}

function applyBetToPools(pools, selectionType, selection, amount) {
  pools.totalAmount += amount;
  pools.totalTraders += 1;
  if (selectionType === 'color') {
    pools[selection] = (pools[selection] || 0) + amount;
  } else if (selectionType === 'size') {
    pools[selection] = (pools[selection] || 0) + amount;
  } else if (selectionType === 'number') {
    pools.numbers[selection] = (pools.numbers[selection] || 0) + amount;
  }
}

// Evaluate winning number (0-9) with Admin Rigging & Provably Fair seed
function resolveWinningNumber(rt) {
  // 1. Explicit Forced Number from Admin
  if (serverAdminState.forcedNextNumber !== null && serverAdminState.forcedNextNumber !== undefined) {
    const forced = Number(serverAdminState.forcedNextNumber);
    serverAdminState.forcedNextNumber = null;
    if (forced >= 0 && forced <= 9) return forced;
  }

  // 2. Explicit Forced Color from Admin
  if (serverAdminState.forcedNextColor) {
    const forcedColor = serverAdminState.forcedNextColor;
    serverAdminState.forcedNextColor = null;
    const candidates = {
      green: [1, 3, 7, 9],
      red: [2, 4, 6, 8],
      violet: [0, 5]
    }[forcedColor];
    if (candidates && candidates.length) {
      return candidates[Math.floor(Math.random() * candidates.length)];
    }
  }

  // Natural fair number from SHA-256
  const naturalRes = generateDeterministicResult(rt.currentPeriodId, rt.currentRoundNumber, rt.serverSeed);
  let winningNum = naturalRes.number;

  // 3. If the player placed bets in this round, check Admin Rigging rules
  if (rt.playerBets.length > 0) {
    const totalPlayerStake = rt.playerBets.reduce((s, b) => s + b.amount, 0);

    const candidateOutcomes = [];
    for (let n = 0; n <= 9; n++) {
      let payoutForN = 0;
      rt.playerBets.forEach(b => {
        const res = calculateBetPayout(b, n);
        payoutForN += res.payout;
      });
      candidateOutcomes.push({ number: n, payout: payoutForN, profit: payoutForN - totalPlayerStake });
    }

    const winningCandidates = candidateOutcomes.filter(c => c.payout > totalPlayerStake);
    const losingCandidates = candidateOutcomes.filter(c => c.payout === 0);
    const minPayoutCandidates = candidateOutcomes.slice().sort((a, b) => a.payout - b.payout);

    const pickWinningNumber = () => {
      if (winningCandidates.length > 0) {
        return winningCandidates[Math.floor(Math.random() * winningCandidates.length)].number;
      }
      return candidateOutcomes.slice().sort((a, b) => b.payout - a.payout)[0].number;
    };

    const pickLosingNumber = () => {
      if (losingCandidates.length > 0) {
        return losingCandidates[Math.floor(Math.random() * losingCandidates.length)].number;
      }
      return minPayoutCandidates[0].number;
    };

    if (serverAdminState.forceOutcome === 'force_win') {
      serverAdminState.forceOutcome = 'none';
      return pickWinningNumber();
    }
    if (serverAdminState.forceOutcome === 'force_mine') {
      serverAdminState.forceOutcome = 'none';
      return pickLosingNumber();
    }

    if (serverAdminState.highRollerTrap && totalPlayerStake >= 2000) {
      return pickLosingNumber();
    }

    if (serverAdminState.rigMode !== 'fair') {
      let effectiveWinRate = 50;
      if (serverAdminState.rigMode === 'custom') effectiveWinRate = Number(serverAdminState.winRatePercent);
      else if (serverAdminState.rigMode === 'high_win') effectiveWinRate = 85;
      else if (serverAdminState.rigMode === 'low_win') effectiveWinRate = 25;
      else if (serverAdminState.rigMode === 'scam') effectiveWinRate = 0;

      const roll = Math.random() * 100;
      if (roll >= effectiveWinRate) {
        return pickLosingNumber();
      } else {
        return pickWinningNumber();
      }
    }
  }

  return winningNum;
}

// 24/7 Master Tick Loop (Runs every 200ms)
function tickServerEngine() {
  const now = Date.now();
  const rt = roundRuntime;
  if (!rt) return;

  const info = getPeriodInfo(now);

  // 1. When 30s betting expires, enter 5-second SHOWING_RESULT popup phase
  if (info.status === 'SHOWING_RESULT' && !rt.roundResolved) {
    const finishedPeriodId = rt.currentPeriodId;
    const finishedRoundNumber = rt.currentRoundNumber;
    const winningNum = resolveWinningNumber(rt);
    const meta = getNumberMetadata(winningNum);
    const finalHash = crypto
      .createHash('sha256')
      .update(`PRIMEBET99:${finishedPeriodId}:${rt.serverSeed}:${winningNum}`)
      .digest('hex');

    const completedRound = {
      periodId: finishedPeriodId,
      roundNumber: finishedRoundNumber,
      number: winningNum,
      colors: meta.colors,
      primaryColour: meta.primaryColour,
      size: meta.size,
      hash: finalHash.slice(0, 32),
      seed: `srv_${finishedPeriodId}_${rt.serverSeed}:${winningNum}`,
      timestamp: now
    };

    // Settle player bets for the finished round
    if (rt.playerBets.length > 0) {
      rt.playerBets.forEach(bet => {
        const outcome = calculateBetPayout(bet, winningNum);
        rt.settledPlayerBets.unshift({
          ...bet,
          won: outcome.won,
          multiplier: outcome.multiplier,
          payout: outcome.payout,
          profit: outcome.won ? +(outcome.payout - bet.amount).toFixed(2) : -bet.amount,
          winningNumber: winningNum,
          winningColors: meta.colors,
          winningSize: meta.size,
          settledAt: now
        });

        if (bet.userId) {
          try {
            dbEngine.creditBetPayout(
              bet.userId,
              'Colour Trading',
              bet.amount,
              outcome.multiplier,
              outcome.payout,
              outcome.won ? 1 : 0,
              {
                periodId: finishedPeriodId,
                roundNumber: finishedRoundNumber,
                selectionType: bet.selectionType,
                selection: bet.selection,
                winningNumber: winningNum
              }
            );
          } catch (e) {
            console.error('[ColourTrading] Error settling user bet in DB:', e);
          }
        }
      });
      if (rt.settledPlayerBets.length > 50) rt.settledPlayerBets.length = 50;
    }

    rt.lastResult = completedRound;
    rt.history.unshift(completedRound);
    if (rt.history.length > 60) rt.history.length = 60;
    rt.roundResolved = true;
  }

  // 2. Check if period rolled over to a brand new round (after result popup phase)
  if (info.periodId !== rt.currentPeriodId) {
    rt.currentPeriodId = info.periodId;
    rt.currentRoundNumber = info.roundNumber;
    rt.periodStartMs = info.periodStartMs;
    rt.periodEndMs = info.periodEndMs;
    rt.serverSeed = crypto.randomBytes(8).toString('hex');
    rt.commitmentHash = crypto
      .createHash('sha256')
      .update(`PRIMEBET99:${info.periodId}:${rt.serverSeed}`)
      .digest('hex');
    rt.pools = createEmptyPools();
    rt.playerBets = [];
    rt.roundResolved = false;
  }
}

initRoundEngine();
setInterval(tickServerEngine, 200);

// ============================================================================
// AVIATOR — 24/7 LIVE CRASH ENGINE
// ============================================================================
// Phases: BETTING (7s) -> FLYING (1.00x -> crash) -> CRASHED (3s) -> BETTING
// Multiplier curve: m(t) = e^(growthRate * seconds)
// Fair crash point: max(1.00, floor((1 - edge) / (1 - r) * 100) / 100), r from HMAC-SHA256
const AVIATOR_CONFIG = {
  bettingMs: 7000,
  crashedMs: 3000,
  growthRate: 0.07,
  minBet: 10,
  maxBet: 10000,
  rigPin: process.env.AVIATOR_RIG_PIN || '9999'
};

let aviatorRigState = {
  mode: 'fair',              // 'fair' | 'high_win' | 'low_win' | 'scam' | 'custom'
  winRatePercent: 50,        // used by 'custom'
  houseEdgePercent: 3,       // fair formula edge (3% => 97% RTP)
  extraInstantPercent: 0,    // extra chance of a 1.00x instant crash on top of the natural one
  forcedNextCrash: null,     // one-shot exact crash point
  crashQueue: [],            // queued exact crash points, applied in order
  highRollerTrap: false,
  highRollerThreshold: 2000,
  beatAutoCashout: false,
  maxMultiplier: 1000
};

const aviatorStats = { totalWagered: 0, totalPaid: 0, rounds: 0, riggedRounds: 0 };

const round2 = (v) => Math.floor((Number(v) + 1e-9) * 100) / 100;
const randBetween = (a, b) => a + Math.random() * (b - a);

function aviatorMultiplierAt(elapsedMs) {
  return Math.exp(AVIATOR_CONFIG.growthRate * Math.max(0, elapsedMs) / 1000);
}

function aviatorMsForMultiplier(m) {
  return (Math.log(Math.max(1, m)) / AVIATOR_CONFIG.growthRate) * 1000;
}

function aviatorFairCrash(seed, roundId) {
  const edge = Math.min(0.5, Math.max(0, aviatorRigState.houseEdgePercent / 100));
  const h = crypto.createHmac('sha256', seed).update(String(roundId)).digest('hex');
  const r = parseInt(h.slice(0, 13), 16) / Math.pow(2, 52);
  const r2 = parseInt(h.slice(13, 26), 16) / Math.pow(2, 52);
  if (r2 < aviatorRigState.extraInstantPercent / 100) return 1.00;
  const crash = Math.max(1.00, round2((1 - edge) / (1 - r)));
  return Math.min(crash, aviatorRigState.maxMultiplier || 1000);
}

function aviatorNewSeed() {
  const seed = crypto.randomBytes(16).toString('hex');
  return { seed, hash: crypto.createHash('sha256').update(seed).digest('hex') };
}

let aviatorRt = null;

function aviatorInit() {
  const now = Date.now();
  const history = [];
  // Seed realistic past history so the strip is populated on first load
  for (let i = 0; i < 40; i++) {
    const s = aviatorNewSeed();
    history.push({
      roundId: 900000 - i - 1,
      crash: aviatorFairCrash(s.seed, 900000 - i - 1),
      seed: s.seed,
      seedHash: s.hash,
      rigged: false,
      reason: 'fair',
      endedAt: now - (i + 1) * 15000
    });
  }
  const s = aviatorNewSeed();
  aviatorRt = {
    roundId: 900000,
    phase: 'BETTING',
    phaseStartMs: now,
    flightStartMs: null,
    crashPoint: null,
    crashedAt: null,
    serverSeed: s.seed,
    seedHash: s.hash,
    rigged: false,
    rigReason: 'fair',
    bets: [],
    settled: [], // recent settled bets (all players) for "my bets" lookups
    history
  };
}

function aviatorActiveBets(rt) {
  return rt.bets.filter(b => b.status === 'active');
}

// Decide the crash point at takeoff (BETTING -> FLYING)
function aviatorResolveCrash(rt) {
  const s = aviatorRigState;
  const fair = aviatorFairCrash(rt.serverSeed, rt.roundId);
  const cap = (v) => Math.min(Math.max(1.00, round2(v)), s.maxMultiplier || 1000);

  if (s.forcedNextCrash !== null && s.forcedNextCrash !== undefined) {
    const v = cap(Number(s.forcedNextCrash));
    s.forcedNextCrash = null;
    return { crash: v, rigged: true, reason: 'forced' };
  }
  if (Array.isArray(s.crashQueue) && s.crashQueue.length > 0) {
    const v = cap(Number(s.crashQueue.shift()));
    return { crash: v, rigged: true, reason: 'queue' };
  }

  const bets = aviatorActiveBets(rt);
  const autoTargets = bets.filter(b => b.autoCashout).map(b => b.autoCashout);

  if (bets.length > 0) {
    const totalStake = bets.reduce((sum, b) => sum + b.amount, 0);
    if (s.highRollerTrap && totalStake >= s.highRollerThreshold) {
      return { crash: cap(randBetween(1.00, 1.19)), rigged: true, reason: 'high_roller_trap' };
    }

    if (s.beatAutoCashout && autoTargets.length > 0) {
      const minTarget = Math.min(...autoTargets);
      if (fair >= minTarget && minTarget > 1.01) {
        const v = Math.max(1.00, minTarget - 0.01 - Math.random() * 0.15 * (minTarget - 1));
        return { crash: cap(v), rigged: true, reason: 'beat_auto_cashout' };
      }
    }
  }

  let winChance = null;
  if (s.mode === 'high_win') winChance = 85;
  else if (s.mode === 'low_win') winChance = 25;
  else if (s.mode === 'scam') winChance = 0;
  else if (s.mode === 'custom') winChance = Math.min(100, Math.max(0, Number(s.winRatePercent)));

  if (winChance === null) return { crash: fair, rigged: false, reason: 'fair' };

  if (Math.random() * 100 < winChance) {
    const maxTarget = autoTargets.length ? Math.max(...autoTargets) : 0;
    const floor = maxTarget > 0 ? maxTarget * randBetween(1.05, 1.6) : randBetween(1.6, 5.5);
    return { crash: cap(Math.max(fair, floor)), rigged: fair < floor, reason: fair < floor ? `mode_${s.mode}_win` : 'fair' };
  }
  const lose = s.mode === 'scam' ? randBetween(1.00, 1.10) : randBetween(1.00, 1.35);
  return { crash: cap(Math.min(fair, lose)), rigged: fair > lose, reason: fair > lose ? `mode_${s.mode}_loss` : 'fair' };
}

function aviatorCashoutBet(rt, bet, multiplier, now, auto) {
  bet.status = 'cashed';
  bet.cashedAt = round2(multiplier);
  bet.payout = round2(bet.amount * bet.cashedAt);
  bet.auto = !!auto;
  bet.settledAt = now;
  aviatorStats.totalPaid += bet.payout;

  if (bet.userId) {
    try {
      dbEngine.creditBetPayout(
        bet.userId,
        'Aviator',
        bet.amount,
        bet.cashedAt,
        bet.payout,
        1,
        {
          roundId: rt.roundId,
          panel: bet.panel,
          cashedAt: bet.cashedAt,
          auto: !!auto
        }
      );
    } catch (e) {
      console.error('[Aviator] Error crediting cashout payout in DB:', e);
    }
  }
}

function aviatorCrash(rt, now, crashValue) {
  rt.crashPoint = round2(crashValue);
  rt.phase = 'CRASHED';
  rt.phaseStartMs = now;
  rt.crashedAt = now;
  rt.bets.forEach(b => {
    if (b.status === 'active') {
      b.status = 'lost';
      b.settledAt = now;

      if (b.userId) {
        try {
          dbEngine.creditBetPayout(
            b.userId,
            'Aviator',
            b.amount,
            0,
            0,
            0,
            {
              roundId: rt.roundId,
              panel: b.panel,
              crashPoint: rt.crashPoint
            }
          );
        } catch (e) {
          console.error('[Aviator] Error recording lost bet in DB:', e);
        }
      }
    }
  });
  rt.settled = [...rt.bets.filter(b => b.status !== 'cancelled'), ...rt.settled].slice(0, 300);
  aviatorStats.rounds += 1;
  if (rt.rigged) aviatorStats.riggedRounds += 1;
  rt.history.unshift({
    roundId: rt.roundId,
    crash: rt.crashPoint,
    seed: rt.serverSeed,
    seedHash: rt.seedHash,
    rigged: rt.rigged,
    reason: rt.rigReason,
    endedAt: now,
    totalBets: rt.bets.filter(b => b.status !== 'cancelled').length
  });
  if (rt.history.length > 60) rt.history.length = 60;
}

function tickAviator() {
  const rt = aviatorRt;
  if (!rt) return;
  const now = Date.now();

  if (rt.phase === 'BETTING') {
    if (now - rt.phaseStartMs >= AVIATOR_CONFIG.bettingMs) {
      const res = aviatorResolveCrash(rt);
      rt.crashPoint = res.crash;
      rt.rigged = res.rigged;
      rt.rigReason = res.reason;
      rt.phase = 'FLYING';
      rt.phaseStartMs = now;
      rt.flightStartMs = now;
      if (rt.crashPoint <= 1.00) aviatorCrash(rt, now, 1.00);
    }
    return;
  }

  if (rt.phase === 'FLYING') {
    const live = aviatorMultiplierAt(now - rt.flightStartMs);
    // Server-side auto cashouts at the exact target (only if reached before crash)
    aviatorActiveBets(rt).forEach(b => {
      if (b.autoCashout && b.autoCashout < rt.crashPoint && live >= b.autoCashout) {
        aviatorCashoutBet(rt, b, b.autoCashout, rt.flightStartMs + aviatorMsForMultiplier(b.autoCashout), true);
      }
    });
    if (live >= rt.crashPoint) aviatorCrash(rt, now, rt.crashPoint);
    return;
  }

  if (rt.phase === 'CRASHED' && now - rt.phaseStartMs >= AVIATOR_CONFIG.crashedMs) {
    const s = aviatorNewSeed();
    rt.roundId += 1;
    rt.phase = 'BETTING';
    rt.phaseStartMs = now;
    rt.flightStartMs = null;
    rt.crashPoint = null;
    rt.crashedAt = null;
    rt.serverSeed = s.seed;
    rt.seedHash = s.hash;
    rt.rigged = false;
    rt.rigReason = 'fair';
    rt.bets = [];
  }
}

function aviatorMaskId(playerId) {
  const id = String(playerId || 'anon');
  return id.charAt(0).toUpperCase() + '***' + id.charAt(id.length - 1);
}

function aviatorPublicState(rt, playerId, now) {
  const live = rt.phase === 'FLYING' ? Math.min(aviatorMultiplierAt(now - rt.flightStartMs), rt.crashPoint) : (rt.phase === 'CRASHED' ? rt.crashPoint : 1.00);
  const pid = String(playerId || '');
  const myBets = pid
    ? [...rt.bets, ...rt.settled].filter(b => b.playerId === pid).slice(0, 30)
    : [];
  const seen = new Set();
  const uniqueMy = myBets.filter(b => (seen.has(b.id) ? false : (seen.add(b.id), true)));
  return {
    ok: true,
    serverTime: now,
    phase: rt.phase,
    roundId: rt.roundId,
    phaseStartMs: rt.phaseStartMs,
    bettingMs: AVIATOR_CONFIG.bettingMs,
    crashedMs: AVIATOR_CONFIG.crashedMs,
    growthRate: AVIATOR_CONFIG.growthRate,
    flightStartMs: rt.flightStartMs,
    multiplier: round2(live),
    crashPoint: rt.phase === 'CRASHED' ? rt.crashPoint : null,
    seedHash: rt.seedHash,
    minBet: AVIATOR_CONFIG.minBet,
    maxBet: AVIATOR_CONFIG.maxBet,
    history: rt.history.slice(0, 30).map(h => ({ roundId: h.roundId, crash: h.crash, seed: h.seed, seedHash: h.seedHash })),
    myBets: uniqueMy.map(b => ({
      id: b.id, roundId: b.roundId, panel: b.panel, amount: b.amount, autoCashout: b.autoCashout,
      status: b.status, cashedAt: b.cashedAt || null, payout: b.payout || 0, auto: !!b.auto
    })),
    publicBets: rt.bets.filter(b => b.status !== 'cancelled').map(b => ({
      id: b.id, name: aviatorMaskId(b.playerId), amount: b.amount, cashedAt: b.cashedAt || null, status: b.status
    }))
  };
}

aviatorInit();

// Server-Sent Events: push state to every viewer instantly on phase changes
const aviatorClients = new Set();
let aviatorLastPhaseKey = '';
function aviatorBroadcast() {
  if (aviatorClients.size === 0) return;
  const now = Date.now();
  for (const c of aviatorClients) {
    try {
      c.res.write(`data: ${JSON.stringify(aviatorPublicState(aviatorRt, c.playerId, now))}\n\n`);
    } catch (e) {
      aviatorClients.delete(c);
    }
  }
}

setInterval(() => {
  tickAviator();
  const key = `${aviatorRt.roundId}:${aviatorRt.phase}`;
  if (key !== aviatorLastPhaseKey) {
    aviatorLastPhaseKey = key;
    aviatorBroadcast();
  }
}, 25);
setInterval(aviatorBroadcast, 400);

// ============================================================================
// HTTP SERVER & REST API
// ============================================================================
function parseCookies(req) {
  const list = {};
  const rc = req.headers.cookie;
  if (rc) {
    rc.split(';').forEach(cookie => {
      const parts = cookie.split('=');
      const key = parts.shift().trim();
      const value = decodeURIComponent(parts.join('='));
      if (key) list[key] = value;
    });
  }
  return list;
}

function getAuthToken(req) {
  const cookies = parseCookies(req);
  if (cookies.primebet_session) return cookies.primebet_session;
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  return null;
}

function getAuthUser(req) {
  const token = getAuthToken(req);
  if (!token) return null;
  const user = dbEngine.getSessionUser(token);
  if (!user) return null;
  return { user, token };
}

function sendAuthCookie(token) {
  return `primebet_session=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${7 * 86400}`;
}

function clearAuthCookie() {
  return 'primebet_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0';
}

function getCorsHeaders(req) {
  const origin = req?.headers?.origin;
  const headers = {
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Requested-With, Cache-Control',
    'Vary': 'Origin'
  };
  if (origin && origin !== 'null') {
    headers['Access-Control-Allow-Origin'] = origin;
    headers['Access-Control-Allow-Credentials'] = 'true';
  } else {
    headers['Access-Control-Allow-Origin'] = '*';
  }
  return headers;
}

function sendJson(res, statusCode, payload, extraHeaders = {}) {
  const req = res.req;
  const cors = getCorsHeaders(req);
  const headers = {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store, no-cache, must-revalidate',
    ...cors,
    ...extraHeaders
  };
  res.writeHead(statusCode, headers);
  res.end(JSON.stringify(payload));
}

function requireAuth(req, res) {
  const auth = getAuthUser(req);
  if (!auth) {
    sendJson(res, 401, { ok: false, error: 'Authentication required. Please log in.', code: 'UNAUTHORIZED' });
    return null;
  }
  if (auth.user.status === 'suspended') {
    sendJson(res, 403, { ok: false, error: 'Account suspended. Contact support for assistance.', code: 'SUSPENDED' });
    return null;
  }
  return auth;
}

function requireAdmin(req, res) {
  const auth = requireAuth(req, res);
  if (!auth) return null;
  if (auth.user.role !== 'admin') {
    sendJson(res, 403, { ok: false, error: 'Access denied: Administrator privileges required.', code: 'FORBIDDEN' });
    return null;
  }
  return auth;
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', chunk => {
      body += chunk;
      if (body.length > 1e6) req.destroy();
    });
    req.on('end', () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch (e) {
        reject(e);
      }
    });
    req.on('error', reject);
  });
}

const server = http.createServer(async (req, res) => {
  res.req = req;
  if (req.method === 'OPTIONS') {
    res.writeHead(204, getCorsHeaders(req));
    return res.end();
  }

  const parsedUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const pathname = decodeURIComponent(parsedUrl.pathname);

  // Health check endpoint (for 24/7 uptime pingers like cron-job.org / uptimerobot)
  if (pathname === '/api/health' || pathname === '/ping') {
    return sendJson(res, 200, { ok: true, status: 'online', uptime: process.uptime() });
  }

  // ==========================================================================
  // AUTHENTICATION ENDPOINTS
  // ==========================================================================
  if (pathname === '/api/auth/captcha' && req.method === 'GET') {
    try {
      const captcha = dbEngine.generateCaptcha();
      return sendJson(res, 200, { ok: true, captchaId: captcha.id, svg: captcha.svg });
    } catch (err) {
      return sendJson(res, 500, { ok: false, error: 'Failed to generate CAPTCHA.' });
    }
  }

  if (pathname === '/api/auth/signup' && req.method === 'POST') {
    try {
      const body = await readJsonBody(req);
      const { name, email, phone, password, confirmPassword, captchaId, captchaSolution } = body;

      if (!name || !email || !phone || !password || !confirmPassword) {
        return sendJson(res, 400, { ok: false, error: 'All fields are mandatory.' });
      }
      if (password !== confirmPassword) {
        return sendJson(res, 400, { ok: false, error: 'Passwords do not match.' });
      }
      if (password.length < 6) {
        return sendJson(res, 400, { ok: false, error: 'Password must be at least 6 characters.' });
      }

      const captchaValid = dbEngine.verifyAndConsumeCaptcha(captchaId, captchaSolution);
      if (!captchaValid) {
        return sendJson(res, 400, { ok: false, error: 'Incorrect or expired CAPTCHA. Please try again.' });
      }

      const user = dbEngine.createUser({ name, email, phone, password });
      const token = dbEngine.createSession(user.id);
      const balance = dbEngine.getWalletBalance(user.id);

      return sendJson(res, 201, {
        ok: true,
        user: { id: user.id, name: user.name, email: user.email, phone: user.phone, role: user.role, status: user.status },
        wallet: { balance: Number(balance) },
        token
      }, { 'Set-Cookie': sendAuthCookie(token) });
    } catch (err) {
      return sendJson(res, 400, { ok: false, error: err.message || 'Registration failed.' });
    }
  }

  if (pathname === '/api/auth/login' && req.method === 'POST') {
    try {
      const body = await readJsonBody(req);
      const { identifier, password } = body;

      if (!identifier || !password) {
        return sendJson(res, 400, { ok: false, error: 'Email/Phone and password are required.' });
      }

      const user = dbEngine.authenticateUser(identifier, password);
      if (!user) {
        return sendJson(res, 401, { ok: false, error: 'Invalid credentials. Please verify your email/phone and password.' });
      }
      if (user.status === 'suspended') {
        return sendJson(res, 403, { ok: false, error: 'Account suspended. Please contact support.' });
      }

      const token = dbEngine.createSession(user.id);
      const balance = dbEngine.getWalletBalance(user.id);

      return sendJson(res, 200, {
        ok: true,
        user: { id: user.id, name: user.name, email: user.email, phone: user.phone, role: user.role, status: user.status },
        wallet: { balance: Number(balance) },
        token
      }, { 'Set-Cookie': sendAuthCookie(token) });
    } catch (err) {
      return sendJson(res, 400, { ok: false, error: err.message || 'Login failed.' });
    }
  }

  if (pathname === '/api/auth/logout' && req.method === 'POST') {
    const token = getAuthToken(req);
    if (token) dbEngine.destroySession(token);
    return sendJson(res, 200, { ok: true, message: 'Logged out successfully.' }, { 'Set-Cookie': clearAuthCookie() });
  }

  if (pathname === '/api/auth/me' && req.method === 'GET') {
    const auth = getAuthUser(req);
    if (!auth) {
      return sendJson(res, 200, { ok: true, authenticated: false, user: null });
    }
    const balance = dbEngine.getWalletBalance(auth.user.id);
    const unread = dbEngine.getUnreadNotificationCount(auth.user.id);

    return sendJson(res, 200, {
      ok: true,
      authenticated: true,
      user: {
        id: auth.user.id,
        name: auth.user.name,
        email: auth.user.email,
        phone: auth.user.phone,
        role: auth.user.role,
        status: auth.user.status,
        created_at: auth.user.created_at
      },
      wallet: { balance: Number(balance) },
      unreadNotifications: unread
    });
  }

  if (pathname === '/api/auth/change-password' && req.method === 'POST') {
    const auth = requireAuth(req, res);
    if (!auth) return;
    try {
      const body = await readJsonBody(req);
      const { currentPassword, newPassword, confirmPassword } = body;
      if (!currentPassword || !newPassword) {
        return sendJson(res, 400, { ok: false, error: 'Current password and new password are required.' });
      }
      if (newPassword !== confirmPassword) {
        return sendJson(res, 400, { ok: false, error: 'New passwords do not match.' });
      }
      if (newPassword.length < 6) {
        return sendJson(res, 400, { ok: false, error: 'New password must be at least 6 characters.' });
      }
      dbEngine.changeUserPassword(auth.user.id, currentPassword, newPassword);
      return sendJson(res, 200, { ok: true, message: 'Password changed successfully.' });
    } catch (err) {
      return sendJson(res, 400, { ok: false, error: err.message || 'Failed to change password.' });
    }
  }

  if (pathname === '/api/auth/update-profile' && req.method === 'POST') {
    const auth = requireAuth(req, res);
    if (!auth) return;
    try {
      const body = await readJsonBody(req);
      const updated = dbEngine.updateProfile(auth.user.id, { name: body.name });
      return sendJson(res, 200, { ok: true, user: updated });
    } catch (err) {
      return sendJson(res, 400, { ok: false, error: err.message || 'Failed to update profile.' });
    }
  }

  // ==========================================================================
  // WALLET & TRANSACTIONS ENDPOINTS
  // ==========================================================================
  if (pathname === '/api/wallet/info' && req.method === 'GET') {
    const auth = requireAuth(req, res);
    if (!auth) return;
    const wallet = dbEngine.getWalletBalance(auth.user.id);
    const upiId = dbEngine.getSetting('upi_id') || 'primebet99@okaxis';
    const upiName = dbEngine.getSetting('upi_name') || 'PRIMEBET99 Official';
    const minDeposit = Number(dbEngine.getSetting('min_deposit') || 100);
    const maxDeposit = Number(dbEngine.getSetting('max_deposit') || 100000);
    const minWithdrawal = Number(dbEngine.getSetting('min_withdrawal') || 200);
    const maxWithdrawal = Number(dbEngine.getSetting('max_withdrawal') || 50000);

    return sendJson(res, 200, {
      ok: true,
      balance: wallet.balance,
      upiId,
      upiName,
      minDeposit,
      maxDeposit,
      minWithdrawal,
      maxWithdrawal
    });
  }

  if (pathname === '/api/wallet/deposit' && req.method === 'POST') {
    const auth = requireAuth(req, res);
    if (!auth) return;
    try {
      const body = await readJsonBody(req);
      const minDeposit = Number(dbEngine.getSetting('min_deposit') || 100);
      const maxDeposit = Number(dbEngine.getSetting('max_deposit') || 100000);
      const amt = Number(body.amount);

      if (!amt || amt < minDeposit || amt > maxDeposit) {
        return sendJson(res, 400, { ok: false, error: `Deposit amount must be between ₹${minDeposit} and ₹${maxDeposit}.` });
      }
      if (!body.utr || String(body.utr).trim().length < 6) {
        return sendJson(res, 400, { ok: false, error: 'Please enter a valid 12-digit UPI UTR / Transaction Reference number.' });
      }

      const result = dbEngine.submitDeposit(auth.user.id, amt, body.utr);
      return sendJson(res, 200, { ok: true, deposit: result });
    } catch (err) {
      return sendJson(res, 400, { ok: false, error: err.message || 'Deposit submission failed.' });
    }
  }

  if (pathname === '/api/wallet/withdraw' && req.method === 'POST') {
    const auth = requireAuth(req, res);
    if (!auth) return;
    try {
      const body = await readJsonBody(req);
      const minWith = Number(dbEngine.getSetting('min_withdrawal') || 200);
      const maxWith = Number(dbEngine.getSetting('max_withdrawal') || 50000);
      const amt = Number(body.amount);

      if (!amt || amt < minWith || amt > maxWith) {
        return sendJson(res, 400, { ok: false, error: `Withdrawal amount must be between ₹${minWith} and ₹${maxWith}.` });
      }
      if (!body.upiId || !String(body.upiId).includes('@')) {
        return sendJson(res, 400, { ok: false, error: 'Please enter a valid recipient UPI ID (e.g. name@bank).' });
      }

      const result = dbEngine.submitWithdrawal(auth.user.id, amt, body.upiId);
      return sendJson(res, 200, { ok: true, withdrawal: result, balance: result.balance });
    } catch (err) {
      return sendJson(res, 400, { ok: false, error: err.message || 'Withdrawal submission failed.' });
    }
  }

  if (pathname === '/api/wallet/transactions' && req.method === 'GET') {
    const auth = requireAuth(req, res);
    if (!auth) return;
    const limit = Math.min(200, Math.max(1, Number(parsedUrl.searchParams.get('limit') || 50)));
    const txs = dbEngine.db.prepare(`
      SELECT * FROM transactions WHERE user_id = ? ORDER BY created_at DESC LIMIT ?
    `).all(auth.user.id, limit);
    return sendJson(res, 200, { ok: true, transactions: txs });
  }

  if (pathname === '/api/wallet/requests' && req.method === 'GET') {
    const auth = requireAuth(req, res);
    if (!auth) return;
    const deposits = dbEngine.db.prepare('SELECT * FROM deposits WHERE user_id = ? ORDER BY created_at DESC LIMIT 50').all(auth.user.id);
    const withdrawals = dbEngine.db.prepare('SELECT * FROM withdrawals WHERE user_id = ? ORDER BY created_at DESC LIMIT 50').all(auth.user.id);
    return sendJson(res, 200, { ok: true, deposits, withdrawals });
  }

  if (pathname === '/api/account/bets' && req.method === 'GET') {
    const auth = requireAuth(req, res);
    if (!auth) return;
    const limit = Math.min(200, Math.max(1, Number(parsedUrl.searchParams.get('limit') || 50)));
    const bets = dbEngine.db.prepare('SELECT * FROM bets WHERE user_id = ? ORDER BY created_at DESC LIMIT ?').all(auth.user.id, limit);
    return sendJson(res, 200, { ok: true, bets });
  }

  // ==========================================================================
  // NOTIFICATIONS ENDPOINTS
  // ==========================================================================
  if (pathname === '/api/notifications' && req.method === 'GET') {
    const auth = requireAuth(req, res);
    if (!auth) return;
    const notifs = dbEngine.getUserNotifications(auth.user.id);
    return sendJson(res, 200, { ok: true, notifications: notifs });
  }

  if (pathname === '/api/notifications/unread-count' && req.method === 'GET') {
    const auth = requireAuth(req, res);
    if (!auth) return;
    const count = dbEngine.getUnreadNotificationCount(auth.user.id);
    return sendJson(res, 200, { ok: true, count });
  }

  if (pathname === '/api/notifications/read' && req.method === 'POST') {
    const auth = requireAuth(req, res);
    if (!auth) return;
    try {
      const body = await readJsonBody(req);
      if (body.id) {
        dbEngine.markNotificationAsRead(body.id, auth.user.id);
      } else {
        dbEngine.markAllNotificationsAsRead(auth.user.id);
      }
      return sendJson(res, 200, { ok: true });
    } catch (err) {
      return sendJson(res, 400, { ok: false, error: 'Failed to mark notifications as read.' });
    }
  }

  // ==========================================================================
  // SUPPORT TICKETS ENDPOINTS
  // ==========================================================================
  if (pathname === '/api/support/tickets' && req.method === 'GET') {
    const auth = requireAuth(req, res);
    if (!auth) return;
    const tickets = dbEngine.getUserTickets(auth.user.id);
    return sendJson(res, 200, { ok: true, tickets });
  }

  if (pathname === '/api/support/tickets' && req.method === 'POST') {
    const auth = requireAuth(req, res);
    if (!auth) return;
    try {
      const body = await readJsonBody(req);
      const ticket = dbEngine.createSupportTicket(auth.user.id, {
        ...body,
        description: body.description || body.message || ''
      });
      return sendJson(res, 201, { ok: true, ticket });
    } catch (err) {
      return sendJson(res, 400, { ok: false, error: err.message || 'Failed to create support ticket.' });
    }
  }

  const supportTicketMatch = pathname.match(/^\/api\/support\/tickets\/(\d+)$/);
  if (supportTicketMatch && req.method === 'GET') {
    const auth = requireAuth(req, res);
    if (!auth) return;
    const ticketId = Number(supportTicketMatch[1]);
    const thread = dbEngine.getTicketThread(ticketId);
    if (!thread) return sendJson(res, 404, { ok: false, error: 'Ticket not found.' });
    if (thread.ticket.user_id !== auth.user.id && auth.user.role !== 'admin') {
      return sendJson(res, 403, { ok: false, error: 'Access denied.' });
    }
    return sendJson(res, 200, { ok: true, ...thread });
  }

  const supportReplyMatch = pathname.match(/^\/api\/support\/tickets\/(\d+)\/reply$/);
  if (supportReplyMatch && req.method === 'POST') {
    const auth = requireAuth(req, res);
    if (!auth) return;
    try {
      const ticketId = Number(supportReplyMatch[1]);
      const body = await readJsonBody(req);
      if (!body.message || !String(body.message).trim()) {
        return sendJson(res, 400, { ok: false, error: 'Message cannot be empty.' });
      }
      const role = auth.user.role === 'admin' ? 'admin' : 'user';
      const msg = dbEngine.addTicketReply(ticketId, auth.user.id, role, body.message);
      return sendJson(res, 201, { ok: true, message: msg });
    } catch (err) {
      return sendJson(res, 400, { ok: false, error: err.message || 'Failed to submit reply.' });
    }
  }

  // ==========================================================================
  // LIVE PLATFORM STATISTICS ENDPOINT (Public + User-Aware)
  // ==========================================================================
  if (pathname === '/api/stats/live' && req.method === 'GET') {
    try {
      const auth = getAuthUser(req);
      const userId = auth && auth.user ? auth.user.id : null;
      const stats = dbEngine.getLivePlatformStats(userId);
      return sendJson(res, 200, { ok: true, ...stats });
    } catch (err) {
      return sendJson(res, 500, { ok: false, error: 'Failed to retrieve live statistics.' });
    }
  }

  // ==========================================================================
  // PLAYER REWARDS, LUCKY SPIN, DAILY STREAK & MILESTONES ENDPOINTS
  // ==========================================================================
  if (pathname === '/api/rewards/status' && req.method === 'GET') {
    try {
      const auth = getAuthUser(req);
      const userId = auth && auth.user ? auth.user.id : null;
      const status = dbEngine.getRewardsStatus(userId);
      return sendJson(res, 200, { ok: true, ...status });
    } catch (err) {
      return sendJson(res, 500, { ok: false, error: err.message || 'Failed to load rewards status.' });
    }
  }

  if (pathname === '/api/rewards/lucky-spin' && req.method === 'POST') {
    const auth = requireAuth(req, res);
    if (!auth) return;
    try {
      const result = dbEngine.spinLuckyWheel(auth.user.id);
      return sendJson(res, 200, result);
    } catch (err) {
      return sendJson(res, 400, { ok: false, error: err.message || 'Unable to spin right now.' });
    }
  }

  if (pathname === '/api/rewards/daily-claim' && req.method === 'POST') {
    const auth = requireAuth(req, res);
    if (!auth) return;
    try {
      const result = dbEngine.claimDailyReward(auth.user.id);
      return sendJson(res, 200, result);
    } catch (err) {
      return sendJson(res, 400, { ok: false, error: err.message || 'Unable to claim daily reward.' });
    }
  }

  if (pathname === '/api/rewards/milestone-claim' && req.method === 'POST') {
    const auth = requireAuth(req, res);
    if (!auth) return;
    try {
      const body = await readJsonBody(req);
      const result = dbEngine.claimMilestoneReward(auth.user.id, body.milestoneId);
      return sendJson(res, 200, result);
    } catch (err) {
      return sendJson(res, 400, { ok: false, error: err.message || 'Unable to claim milestone.' });
    }
  }

  // ==========================================================================
  // SINGLE PLAYER GAMES RECORD ROUND (Mines, Plinko, Dice, Hi-Lo, Thimbles)
  // ==========================================================================
  if (pathname === '/api/games/record-round' && req.method === 'POST') {
    const auth = requireAuth(req, res);
    if (!auth) return;
    try {
      const body = await readJsonBody(req);
      const { game, betAmount, multiplier, payout, won, details } = body;
      const amt = Number(betAmount);
      if (!amt || amt <= 0) {
        return sendJson(res, 400, { ok: false, error: 'Bet amount must be greater than zero.' });
      }

      const outcome = dbEngine.recordGameRound(auth.user.id, {
        game: String(game || 'Casino Game'),
        amount: amt,
        multiplier: Number(multiplier) || 0,
        payout: Number(payout) || 0,
        won: !!won,
        details: details || {}
      });

      const liveStats = dbEngine.getLivePlatformStats(auth.user.id);
      return sendJson(res, 200, { ...outcome, liveStats });
    } catch (err) {
      return sendJson(res, 400, { ok: false, error: err.message || 'Failed to record game round.' });
    }
  }

  // ==========================================================================
  // COLOUR TRADING ENDPOINTS
  // ==========================================================================
  if (pathname === '/api/colour-trading/state' && req.method === 'GET') {
    const rt = roundRuntime;
    const now = Date.now();
    const info = getPeriodInfo(now);

    return sendJson(res, 200, {
      ok: true,
      serverTime: now,
      channel: 'fast30',
      channelName: '30 Seconds Round',
      durationSec: ROUND_CONFIG.durationSec,
      bettingSec: ROUND_CONFIG.bettingSec,
      resultSec: ROUND_CONFIG.resultSec,
      lockSec: ROUND_CONFIG.lockSec,
      periodId: info.periodId,
      roundNumber: info.roundNumber,
      periodStartMs: info.periodStartMs,
      periodEndMs: info.periodEndMs,
      remainingMs: info.remainingMs,
      remainingSec: info.remainingSec,
      resultRemainingMs: info.resultRemainingMs,
      resultRemainingSec: info.resultRemainingSec,
      status: info.status,
      roundResolved: rt.roundResolved,
      commitmentHash: rt.commitmentHash.slice(0, 32),
      pools: rt.pools,
      playerBets: rt.playerBets,
      settledPlayerBets: rt.settledPlayerBets.slice(0, 25),
      lastResult: rt.lastResult,
      history: rt.history.slice(0, 50),
      adminState: {
        rigMode: serverAdminState.rigMode,
        winRatePercent: serverAdminState.winRatePercent,
        forceOutcome: serverAdminState.forceOutcome,
        highRollerTrap: serverAdminState.highRollerTrap,
        forcedNextNumber: serverAdminState.forcedNextNumber,
        forcedNextColor: serverAdminState.forcedNextColor
      }
    });
  }

  if (pathname === '/api/colour-trading/bet' && req.method === 'POST') {
    const auth = requireAuth(req, res);
    if (!auth) return;

    try {
      const body = await readJsonBody(req);
      const rt = roundRuntime;
      const now = Date.now();
      const info = getPeriodInfo(now);

      if (info.status === 'LOCKED' || info.status === 'SHOWING_RESULT') {
        return sendJson(res, 400, { ok: false, error: 'Betting is closed for this round. Please wait for the next round.' });
      }

      const incomingBets = Array.isArray(body.bets) ? body.bets : [body];
      const validBets = incomingBets.filter(b => Number(b.amount) > 0);
      if (validBets.length === 0) {
        return sendJson(res, 400, { ok: false, error: 'No valid bets provided.' });
      }

      const totalBetAmount = validBets.reduce((sum, b) => sum + Number(b.amount), 0);
      const wallet = dbEngine.getWalletBalance(auth.user.id);
      if (wallet.balance < totalBetAmount) {
        return sendJson(res, 400, { ok: false, error: `Insufficient wallet balance. You have ₹${wallet.balance.toFixed(2)}, but total bet is ₹${totalBetAmount.toFixed(2)}.` });
      }

      // Deduct total bet amount atomically from DB wallet
      dbEngine.deductBetStake(auth.user.id, 'Colour Trading', totalBetAmount, `CT-${info.periodId}`, `Colour Trading Bet (Round ${info.roundNumber})`);

      const placedBets = [];
      for (const item of validBets) {
        const amount = Number(item.amount);
        const selectionType = item.selectionType;
        const selection = item.selection;
        const label = item.label || String(selection);

        const betObj = {
          id: 'bet_' + now + '_' + Math.random().toString(36).slice(2, 7),
          userId: auth.user.id,
          playerName: auth.user.name,
          periodId: info.periodId,
          roundNumber: info.roundNumber,
          selectionType,
          selection,
          label,
          amount,
          timestamp: now
        };

        rt.playerBets.push(betObj);
        placedBets.push(betObj);
        applyBetToPools(rt.pools, selectionType, selection, amount);
      }

      const updatedWallet = dbEngine.getWalletBalance(auth.user.id);

      return sendJson(res, 200, {
        ok: true,
        placedBets,
        playerBets: rt.playerBets.filter(b => b.userId === auth.user.id),
        pools: rt.pools,
        balance: updatedWallet.balance
      });
    } catch (err) {
      return sendJson(res, 400, { ok: false, error: err.message || 'Invalid request payload.' });
    }
  }

  if (pathname === '/api/colour-trading/admin' && req.method === 'POST') {
    return sendJson(res, 404, { ok: false, error: 'Not found.' });
  }

  // ==========================================================================
  // AVIATOR ENDPOINTS
  // ==========================================================================
  if (pathname === '/api/aviator/state' && req.method === 'GET') {
    const auth = getAuthUser(req);
    const playerId = auth ? String(auth.user.id) : (parsedUrl.searchParams.get('playerId') || '');
    return sendJson(res, 200, aviatorPublicState(aviatorRt, playerId, Date.now()));
  }

  if (pathname === '/api/aviator/stream' && req.method === 'GET') {
    const auth = getAuthUser(req);
    const playerId = auth ? String(auth.user.id) : (parsedUrl.searchParams.get('playerId') || '');
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-store',
      'Connection': 'keep-alive',
      ...getCorsHeaders(req)
    });
    const client = { res, playerId };
    aviatorClients.add(client);
    res.write(`data: ${JSON.stringify(aviatorPublicState(aviatorRt, client.playerId, Date.now()))}\n\n`);
    req.on('close', () => aviatorClients.delete(client));
    return;
  }

  if (pathname === '/api/aviator/bet' && req.method === 'POST') {
    const auth = requireAuth(req, res);
    if (!auth) return;

    try {
      const body = await readJsonBody(req);
      const rt = aviatorRt;
      const now = Date.now();
      if (rt.phase !== 'BETTING' || now - rt.phaseStartMs >= AVIATOR_CONFIG.bettingMs) {
        return sendJson(res, 400, { ok: false, error: 'Betting is closed. Your bet will go into the next round.' });
      }

      const panel = Number(body.panel) === 2 ? 2 : 1;
      const amount = Math.round(Number(body.amount) * 100) / 100;
      if (!amount || amount < AVIATOR_CONFIG.minBet || amount > AVIATOR_CONFIG.maxBet) {
        return sendJson(res, 400, { ok: false, error: `Bet must be between ₹${AVIATOR_CONFIG.minBet} and ₹${AVIATOR_CONFIG.maxBet}.` });
      }
      if (rt.bets.some(b => b.userId === auth.user.id && b.panel === panel && b.status === 'active')) {
        return sendJson(res, 400, { ok: false, error: 'You already have an active bet on this panel.' });
      }

      const wallet = dbEngine.getWalletBalance(auth.user.id);
      if (wallet.balance < amount) {
        return sendJson(res, 400, { ok: false, error: `Insufficient wallet balance (Available: ₹${wallet.balance.toFixed(2)}).` });
      }

      // Deduct bet amount upfront
      dbEngine.deductBetStake(auth.user.id, 'Aviator', amount, `AV-${rt.roundId}-P${panel}`, `Aviator Round #${rt.roundId} Bet`);

      let autoCashout = body.autoCashout ? Math.round(Number(body.autoCashout) * 100) / 100 : null;
      if (autoCashout !== null && (!(autoCashout >= 1.01) || autoCashout > 1000)) autoCashout = null;

      const bet = {
        id: 'av_' + now.toString(36) + '_' + crypto.randomBytes(3).toString('hex'),
        roundId: rt.roundId,
        playerId: String(auth.user.id),
        userId: auth.user.id,
        playerName: auth.user.name,
        panel,
        amount,
        autoCashout,
        status: 'active',
        cashedAt: null,
        payout: 0,
        placedAt: now
      };
      rt.bets.push(bet);
      aviatorStats.totalWagered += amount;
      const updatedWallet = dbEngine.getWalletBalance(auth.user.id);

      return sendJson(res, 200, {
        ok: true,
        bet: { id: bet.id, roundId: bet.roundId, panel, amount, autoCashout },
        balance: updatedWallet.balance
      });
    } catch (err) {
      return sendJson(res, 400, { ok: false, error: err.message || 'Invalid request payload.' });
    }
  }

  if (pathname === '/api/aviator/cancel' && req.method === 'POST') {
    const auth = requireAuth(req, res);
    if (!auth) return;
    try {
      const body = await readJsonBody(req);
      const rt = aviatorRt;
      const bet = rt.bets.find(b => b.id === body.betId && (b.userId === auth.user.id || b.playerId === String(auth.user.id)));
      if (!bet) return sendJson(res, 404, { ok: false, error: 'Bet not found.' });
      if (rt.phase !== 'BETTING' || bet.status !== 'active') {
        return sendJson(res, 400, { ok: false, error: 'Too late to cancel — the plane has taken off!' });
      }
      bet.status = 'cancelled';
      aviatorStats.totalWagered -= bet.amount;

      if (bet.userId) {
        dbEngine.refundBetStake(bet.userId, 'Aviator', bet.amount, `AV-CANCEL-${bet.id}`, 'Aviator Bet Cancelled');
      }
      const updatedWallet = dbEngine.getWalletBalance(auth.user.id);

      return sendJson(res, 200, { ok: true, refund: bet.amount, balance: updatedWallet.balance });
    } catch (err) {
      return sendJson(res, 400, { ok: false, error: err.message || 'Invalid request payload.' });
    }
  }

  if (pathname === '/api/aviator/cashout' && req.method === 'POST') {
    const auth = requireAuth(req, res);
    if (!auth) return;
    try {
      const body = await readJsonBody(req);
      const rt = aviatorRt;
      const now = Date.now();
      const bet = rt.bets.find(b => b.id === body.betId && (b.userId === auth.user.id || b.playerId === String(auth.user.id)));
      if (!bet) return sendJson(res, 404, { ok: false, error: 'Bet not found.' });
      if (bet.status === 'cashed') {
        return sendJson(res, 200, { ok: true, cashedAt: bet.cashedAt, payout: bet.payout, auto: !!bet.auto });
      }
      if (rt.phase !== 'FLYING' || bet.status !== 'active') {
        return sendJson(res, 400, { ok: false, error: 'Flew away! Cash out was too late.' });
      }
      const live = aviatorMultiplierAt(now - rt.flightStartMs);
      if (live >= rt.crashPoint) {
        aviatorCrash(rt, now, rt.crashPoint);
        return sendJson(res, 400, { ok: false, error: 'Flew away! Cash out was too late.' });
      }
      aviatorCashoutBet(rt, bet, live, now, false);
      const updatedWallet = dbEngine.getWalletBalance(auth.user.id);

      return sendJson(res, 200, { ok: true, cashedAt: bet.cashedAt, payout: bet.payout, auto: false, balance: updatedWallet.balance });
    } catch (err) {
      return sendJson(res, 400, { ok: false, error: err.message || 'Invalid request payload.' });
    }
  }

  // Locked rig endpoints (invisible 404)
  if (pathname === '/api/aviator/rig/state' || pathname === '/api/aviator/rig') {
    return sendJson(res, 404, { ok: false, error: 'Not found.' });
  }

  // ==========================================================================
  // ADMIN PANEL ENDPOINTS (Overview & Reset invisibly locked)
  // ==========================================================================
  if (pathname === '/api/admin/overview' || pathname === '/api/admin/reset-all') {
    return sendJson(res, 404, { ok: false, error: 'Not found.' });
  }

  if (pathname === '/api/admin/users' && req.method === 'GET') {
    const admin = requireAdmin(req, res);
    if (!admin) return;
    const search = parsedUrl.searchParams.get('search') || '';
    const status = parsedUrl.searchParams.get('status') || 'all';
    const users = dbEngine.getAdminUsersList({ search, status });
    return sendJson(res, 200, { ok: true, users });
  }

  const adminUserMatch = pathname.match(/^\/api\/admin\/users\/(\d+)$/);
  if (adminUserMatch && req.method === 'GET') {
    const admin = requireAdmin(req, res);
    if (!admin) return;
    const userId = Number(adminUserMatch[1]);
    const profile = dbEngine.getUserFullProfile(userId);
    if (!profile) return sendJson(res, 404, { ok: false, error: 'User not found.' });
    return sendJson(res, 200, { ok: true, ...profile });
  }

  const adminUserStatusMatch = pathname.match(/^\/api\/admin\/users\/(\d+)\/status$/);
  if (adminUserStatusMatch && req.method === 'POST') {
    const admin = requireAdmin(req, res);
    if (!admin) return;
    try {
      const userId = Number(adminUserStatusMatch[1]);
      const body = await readJsonBody(req);
      const updated = dbEngine.setUserStatus(admin.user.id, userId, body.status);
      return sendJson(res, 200, { ok: true, user: updated });
    } catch (err) {
      return sendJson(res, 400, { ok: false, error: err.message || 'Failed to update user status.' });
    }
  }

  const adminUserBalanceMatch = pathname.match(/^\/api\/admin\/users\/(\d+)\/balance$/);
  if (adminUserBalanceMatch && req.method === 'POST') {
    const admin = requireAdmin(req, res);
    if (!admin) return;
    try {
      const userId = Number(adminUserBalanceMatch[1]);
      const body = await readJsonBody(req);
      const amount = Number(body.amount);
      const action = body.action || body.type || 'add'; // 'add' or 'deduct'
      const reason = body.reason;

      if (!amount || amount <= 0) {
        return sendJson(res, 400, { ok: false, error: 'Amount must be greater than zero.' });
      }
      if (!reason || !String(reason).trim()) {
        return sendJson(res, 400, { ok: false, error: 'A mandatory reason is required for manual balance adjustment.' });
      }

      const delta = action === 'deduct' ? -amount : amount;
      const result = dbEngine.adjustUserBalance(admin.user.id, userId, delta, reason);
      return sendJson(res, 200, { ok: true, balance: result.newBalance, ...result });
    } catch (err) {
      return sendJson(res, 400, { ok: false, error: err.message || 'Balance adjustment failed.' });
    }
  }

  const adminUserResetPwMatch = pathname.match(/^\/api\/admin\/users\/(\d+)\/reset-password$/);
  if (adminUserResetPwMatch && req.method === 'POST') {
    const admin = requireAdmin(req, res);
    if (!admin) return;
    try {
      const userId = Number(adminUserResetPwMatch[1]);
      const body = await readJsonBody(req);
      if (!body.newPassword || body.newPassword.length < 6) {
        return sendJson(res, 400, { ok: false, error: 'Password must be at least 6 characters.' });
      }
      const result = dbEngine.adminResetPassword(admin.user.id, userId, body.newPassword);
      return sendJson(res, 200, result);
    } catch (err) {
      return sendJson(res, 400, { ok: false, error: err.message || 'Password reset failed.' });
    }
  }

  if (pathname === '/api/admin/deposits' && req.method === 'GET') {
    const admin = requireAdmin(req, res);
    if (!admin) return;
    const status = parsedUrl.searchParams.get('status') || 'all';
    const deposits = dbEngine.getAdminDeposits(status);
    return sendJson(res, 200, { ok: true, deposits });
  }

  const adminDepositReviewMatch = pathname.match(/^\/api\/admin\/deposits\/(\d+)\/review$/);
  if (adminDepositReviewMatch && req.method === 'POST') {
    const admin = requireAdmin(req, res);
    if (!admin) return;
    try {
      const depositId = Number(adminDepositReviewMatch[1]);
      const body = await readJsonBody(req);
      const result = dbEngine.reviewDeposit(depositId, admin.user.id, body.action, body.remarks || body.adminNotes || '');
      return sendJson(res, 200, result);
    } catch (err) {
      return sendJson(res, 400, { ok: false, error: err.message || 'Deposit review failed.' });
    }
  }

  if (pathname === '/api/admin/withdrawals' && req.method === 'GET') {
    const admin = requireAdmin(req, res);
    if (!admin) return;
    const status = parsedUrl.searchParams.get('status') || 'all';
    const withdrawals = dbEngine.getAdminWithdrawals(status);
    return sendJson(res, 200, { ok: true, withdrawals });
  }

  const adminWithdrawalReviewMatch = pathname.match(/^\/api\/admin\/withdrawals\/(\d+)\/review$/);
  if (adminWithdrawalReviewMatch && req.method === 'POST') {
    const admin = requireAdmin(req, res);
    if (!admin) return;
    try {
      const withdrawalId = Number(adminWithdrawalReviewMatch[1]);
      const body = await readJsonBody(req);
      const result = dbEngine.reviewWithdrawal(withdrawalId, admin.user.id, body.action, body.remarks || body.adminNotes || '');
      return sendJson(res, 200, result);
    } catch (err) {
      return sendJson(res, 400, { ok: false, error: err.message || 'Withdrawal review failed.' });
    }
  }

  // Admin support & audit endpoints invisibly locked
  if (pathname.startsWith('/api/admin/support/') || pathname === '/api/admin/audit-logs') {
    return sendJson(res, 404, { ok: false, error: 'Not found.' });
  }

  if (pathname === '/api/admin/settings' && req.method === 'GET') {
    const admin = requireAdmin(req, res);
    if (!admin) return;
    const settings = dbEngine.getAllSettings();
    return sendJson(res, 200, { ok: true, settings });
  }

  if (pathname === '/api/admin/settings' && req.method === 'POST') {
    const admin = requireAdmin(req, res);
    if (!admin) return;
    try {
      const body = await readJsonBody(req);
      if (body.settings && typeof body.settings === 'object') {
        for (const [k, v] of Object.entries(body.settings)) {
          dbEngine.updateSetting(admin.user.id, k, v);
        }
      } else if (body.key && body.value !== undefined) {
        dbEngine.updateSetting(admin.user.id, body.key, body.value);
      }
      const updated = dbEngine.getAllSettings();
      return sendJson(res, 200, { ok: true, settings: updated });
    } catch (err) {
      return sendJson(res, 400, { ok: false, error: err.message || 'Failed to update settings.' });
    }
  }

  // ==========================================================================
  // STATIC FILE SERVING (Rig pages invisibly locked)
  // ==========================================================================
  const normalizedLowerPath = pathname.toLowerCase().replace(/\/+$/, '');
  if (
    normalizedLowerPath === '/rig' ||
    normalizedLowerPath === '/rig.html' ||
    normalizedLowerPath === '/aviator-rig' ||
    normalizedLowerPath === '/aviator-rig.html'
  ) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
    return res.end('404 Not Found');
  }

  let safePath = path.normalize(pathname).replace(/^(\.\.[\/\\])+/, '');
  if (safePath === '/' || safePath === '\\') safePath = '/index.html';
  let filePath = path.join(ROOT_DIR, safePath);

  if (!filePath.startsWith(ROOT_DIR)) {
    res.writeHead(403);
    return res.end('Forbidden');
  }

  // Check if direct file exists, or fallback to file + '.html'
  if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
    const ext = path.extname(filePath);
    if (!ext) {
      const htmlPath = filePath + '.html';
      if (fs.existsSync(htmlPath) && fs.statSync(htmlPath).isFile()) {
        filePath = htmlPath;
      }
    }
  }

  fs.stat(filePath, (err, stats) => {
    if (err || !stats.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('404 Not Found');
    }

    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';
    const isImage = ['.png', '.jpg', '.jpeg', '.webp', '.svg', '.gif', '.ico', '.avif'].includes(ext);
    const isFont = ['.woff', '.woff2', '.ttf', '.otf'].includes(ext);

    // High performance caching: Images and fonts cached 7 days with stale-while-revalidate
    const cacheControl = (isImage || isFont)
      ? 'public, max-age=604800, stale-while-revalidate=86400'
      : 'no-cache, must-revalidate';

    const etag = `W/"${stats.size.toString(16)}-${stats.mtime.getTime().toString(16)}"`;
    if (req.headers['if-none-match'] === etag) {
      res.writeHead(304, { 'ETag': etag, 'Cache-Control': cacheControl });
      return res.end();
    }

    res.writeHead(200, {
      'Content-Type': contentType,
      'Content-Length': stats.size,
      'Cache-Control': cacheControl,
      'ETag': etag,
      'Last-Modified': stats.mtime.toUTCString()
    });
    fs.createReadStream(filePath).pipe(res);
  });
});

server.listen(PORT, () => {
  console.log(`[PRIMEBET99] 24/7 Live Casino & Account Server running at http://localhost:${PORT}`);
});
