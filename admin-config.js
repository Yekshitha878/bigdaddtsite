/**
 * PRIMEBET99 - Admin & Rigging Control Engine
 * Manages game odds, custom winning ratios, forced outcomes, casino GGR metrics,
 * and persistent wallet synchronization.
 */

const DEFAULT_ADMIN_CONFIG = {
  rigMode: 'fair', // 'fair', 'high_win', 'low_win', 'scam', 'custom'
  winRatePercent: 50, // 0 to 100% (riggedPercent = 100 - winRatePercent)
  forceOutcome: 'none', // 'none', 'force_win', 'force_mine'
  maxSafeSteps: 0, // 0 = unlimited, or 1, 2, 3, 5, 8
  highRollerTrap: false, // Auto-bust if bet >= 2000 after 2 picks
  casinoProfit: 0, // Cumulative house revenue (Total Wagered - Total Payouts)
  totalPicksCount: 0,
  riggedPicksCount: 0
};

const DEFAULT_STATS = {
  totalBets: 0,
  totalWagered: 0,
  totalPayouts: 0,
  biggestWin: 0,
  grossProfit: 0,
  currentWinStreak: 0,
  maxWinMultiplier: 0,
  maxWinSteps: 0,
  currentLossStreak: 0,
  maxLossStreak: 0,
  mineCounts: {
    1: 0,
    3: 0,
    5: 0,
    10: 0,
    15: 0,
    20: 0
  },
  recentBets: [],
  myBets: [],
  topPlayers: []
};

// One-time & epoch-based purge of any legacy fake/cached stats in localStorage
const PRIMEBET_ZERO_RESET_KEY = 'primebet_zero_reset_v2';
try {
  if (localStorage.getItem(PRIMEBET_ZERO_RESET_KEY) !== 'done') {
    localStorage.setItem('primebet_stats', JSON.stringify(DEFAULT_STATS));
    localStorage.setItem('primebet_admin_config', JSON.stringify(DEFAULT_ADMIN_CONFIG));
    localStorage.setItem('primebet_balance', '0.00');
    localStorage.setItem(PRIMEBET_ZERO_RESET_KEY, 'done');
  }
} catch (e) {}

// Retrieve current Admin Config (Non-Live Games Only)
function getAdminConfig() {
  try {
    const raw = localStorage.getItem('primebet_admin_config');
    if (raw) return { ...DEFAULT_ADMIN_CONFIG, ...JSON.parse(raw) };
  } catch(e) {}
  return { ...DEFAULT_ADMIN_CONFIG };
}

// Save Admin Config & broadcast (Non-Live Games Only — Live games use separate server endpoints)
function saveAdminConfig(config) {
  localStorage.setItem('primebet_admin_config', JSON.stringify(config));
  window.dispatchEvent(new CustomEvent('primebet_admin_updated', { detail: config }));
}

// Retrieve persistent statistics
function getGameStats() {
  try {
    const raw = localStorage.getItem('primebet_stats');
    if (raw) return { ...DEFAULT_STATS, ...JSON.parse(raw) };
  } catch(e) {}
  return { ...DEFAULT_STATS };
}

// Save statistics
function saveGameStats(stats) {
  localStorage.setItem('primebet_stats', JSON.stringify(stats));
  window.dispatchEvent(new CustomEvent('primebet_stats_updated', { detail: stats }));
}

// Synchronize client stats with authoritative backend database statistics
window.syncLivePlatformStats = function(serverData) {
  if (!serverData || typeof serverData !== 'object') return;
  try {
    const lastSeenEpoch = Number(localStorage.getItem('primebet_stats_reset_epoch') || 0);
    const serverEpoch = Number(serverData.statsResetEpoch || 0);
    if (serverEpoch > 0 && serverEpoch !== lastSeenEpoch) {
      localStorage.setItem('primebet_stats_reset_epoch', String(serverEpoch));
      localStorage.setItem('primebet_stats', JSON.stringify(DEFAULT_STATS));
      const cleanCfg = { ...getAdminConfig(), casinoProfit: 0, totalPicksCount: 0, riggedPicksCount: 0 };
      localStorage.setItem('primebet_admin_config', JSON.stringify(cleanCfg));
    }

    const current = getGameStats();
    const merged = {
      ...current,
      totalBets: Number(serverData.totalBets || 0),
      totalWagered: Number(serverData.totalWagered || 0),
      totalPayouts: Number(serverData.totalPayouts || 0),
      biggestWin: Number(serverData.biggestWin || 0),
      grossProfit: Number(serverData.grossProfit || 0),
      maxWinMultiplier: Number(serverData.maxWinMultiplier || 0),
      maxWinSteps: Number(serverData.maxWinSteps || 0),
      currentWinStreak: Number(serverData.currentWinStreak || 0),
      currentLossStreak: Number(serverData.currentLossStreak || 0),
      maxLossStreak: Number(serverData.maxLossStreak || 0),
      mineCounts: serverData.mineCounts || { 1: 0, 3: 0, 5: 0, 10: 0, 15: 0, 20: 0 },
      recentBets: Array.isArray(serverData.recentBets) ? serverData.recentBets : [],
      myBets: Array.isArray(serverData.myBets) ? serverData.myBets : [],
      topPlayers: Array.isArray(serverData.topPlayers) ? serverData.topPlayers : []
    };

    const cfg = getAdminConfig();
    cfg.casinoProfit = merged.grossProfit;
    localStorage.setItem('primebet_admin_config', JSON.stringify(cfg));
    saveGameStats(merged);
  } catch (err) {
    console.warn('[PrimebetStats] Sync error:', err);
  }
};

window.fetchLivePlatformStats = async function() {
  try {
    const apiBase = window.PRIMEBET_API_BASE || '';
    const res = await fetch(`${apiBase}/api/stats/live`, {
      headers: { 'Cache-Control': 'no-cache' }
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (data && data.ok) {
      window.syncLivePlatformStats(data);
      return data;
    }
  } catch (err) {
    // Silent fallback if offline
  }
  return null;
};

if (typeof window !== 'undefined') {
  window.fetchLivePlatformStats();
  setInterval(() => {
    if (!document.hidden) window.fetchLivePlatformStats();
  }, 3000);
}

/**
 * Rigging Evaluation Engine for Mines Game
 * Evaluates whether a clicked tile should be a MINE or a SAFE GEM
 * based on admin settings, win ratio, traps, and overrides.
 *
 * @param {number} clickedIndex - Tile index 0-24
 * @param {Set} minePositions - Current Set of mine indexes
 * @param {Set} revealedTiles - Set of already revealed tiles
 * @param {number} safePicksCount - Number of safe gems already found in this round
 * @param {number} currentBet - Current wager amount in INR
 * @param {number} totalTiles - Total tiles on board (25)
 * @returns {boolean} - true if tile is a MINE, false if SAFE GEM
 */
function evaluateMinesPick(clickedIndex, minePositions, revealedTiles, safePicksCount, currentBet, totalTiles = 25) {
  const config = getAdminConfig();
  config.totalPicksCount = (config.totalPicksCount || 0) + 1;

  // Helper: Force a mine at clickedIndex
  function forceMine() {
    minePositions.add(clickedIndex);
    config.riggedPicksCount = (config.riggedPicksCount || 0) + 1;
    saveAdminConfig(config);
    return true;
  }

  // Helper: Force safe gem at clickedIndex (move mine to an unrevealed cell if present)
  function forceSafe() {
    if (minePositions.has(clickedIndex)) {
      minePositions.delete(clickedIndex);
      // Find another unrevealed, non-mine cell
      for (let i = 0; i < totalTiles; i++) {
        if (i !== clickedIndex && !revealedTiles.has(i) && !minePositions.has(i)) {
          minePositions.add(i);
          break;
        }
      }
    }
    saveAdminConfig(config);
    return false;
  }

  // 1. Check Forced Single-Round Overrides
  if (config.forceOutcome === 'force_mine') {
    config.forceOutcome = 'none';
    return forceMine();
  }
  if (config.forceOutcome === 'force_win') {
    if (safePicksCount >= 4) {
      config.forceOutcome = 'none'; // release override after 4 safe picks
    }
    return forceSafe();
  }

  // 2. High Roller Trap: If player bets >= ₹2,000 and has already found 2 safe gems, force bust!
  if (config.highRollerTrap && currentBet >= 2000 && safePicksCount >= 2) {
    return forceMine();
  }

  // 3. Max Safe Steps Trap: Never allow player beyond N steps
  if (config.maxSafeSteps && config.maxSafeSteps > 0 && safePicksCount >= config.maxSafeSteps) {
    return forceMine();
  }

  // 4. Determine Effective Win Rate
  let effectiveWinRate = 99; // Standard 99% RTP / fair natural odds
  if (config.rigMode === 'custom') {
    effectiveWinRate = config.winRatePercent;
  } else if (config.rigMode === 'high_win') {
    effectiveWinRate = 85; // 85% lucky win rate
  } else if (config.rigMode === 'low_win') {
    effectiveWinRate = 25; // Rigged: 25% win rate
  } else if (config.rigMode === 'scam') {
    effectiveWinRate = 0;  // 0% win rate: next pick is guaranteed mine!
  }

  // 5. Apply Rigging Probability
  if (effectiveWinRate < 99) {
    const roll = Math.random() * 100;
    if (roll >= effectiveWinRate) {
      // Player failed rigging roll -> Force mine!
      return forceMine();
    } else {
      // Player passed -> Force safe!
      return forceSafe();
    }
  } else if (effectiveWinRate > 99) {
    // Highly player favored -> if tile was naturally a mine, forgive and swap!
    const roll = Math.random() * 100;
    if (roll < effectiveWinRate && minePositions.has(clickedIndex)) {
      return forceSafe();
    }
  }

  saveAdminConfig(config);
  // Default natural outcome
  return minePositions.has(clickedIndex);
}

/**
 * Rigging Evaluation Engine for Plinko Game
 * Determines which multiplier slot / bin (0 to rowCount) the ball lands in
 * based on admin rigging mode, win rate probability, forced overrides, and traps.
 *
 * @param {number} rowCount - 8, 12, or 16 rows
 * @param {number} currentBet - Current bet amount in INR
 * @returns {number} targetBinIndex - Index 0 to rowCount
 */
function evaluatePlinkoDrop(rowCount, currentBet) {
  const config = getAdminConfig();
  config.totalPicksCount = (config.totalPicksCount || 0) + 1;
  const centerBin = Math.floor(rowCount / 2);

  function randomBin(min, max) {
    return Math.floor(Math.random() * (max - min + 1)) + min;
  }

  // 1. Forced Overrides
  if (config.forceOutcome === 'force_win') {
    config.forceOutcome = 'none';
    config.riggedPicksCount = (config.riggedPicksCount || 0) + 1;
    saveAdminConfig(config);
    // Highest edge bins: 0 or rowCount (or 1 / rowCount-1)
    const jackpotPool = [0, rowCount, 1, rowCount - 1];
    return jackpotPool[Math.floor(Math.random() * jackpotPool.length)];
  }

  if (config.forceOutcome === 'force_mine') {
    config.forceOutcome = 'none';
    config.riggedPicksCount = (config.riggedPicksCount || 0) + 1;
    saveAdminConfig(config);
    // Force lowest center bin
    return centerBin;
  }

  // 2. High Roller Trap: bet >= 2000 traps player in low center bin
  if (config.highRollerTrap && currentBet >= 2000) {
    config.riggedPicksCount = (config.riggedPicksCount || 0) + 1;
    saveAdminConfig(config);
    return Math.random() < 0.65 ? centerBin : (centerBin + (Math.random() < 0.5 ? 1 : -1));
  }

  // 3. Determine Effective Win Rate
  let effectiveWinRate = 99;
  if (config.rigMode === 'custom') effectiveWinRate = config.winRatePercent;
  else if (config.rigMode === 'high_win') effectiveWinRate = 85;
  else if (config.rigMode === 'low_win') effectiveWinRate = 25;
  else if (config.rigMode === 'scam') effectiveWinRate = 0;

  // 4. Rigging Probability
  if (effectiveWinRate < 99) {
    const roll = Math.random() * 100;
    if (roll >= effectiveWinRate) {
      // Force center loss bins
      config.riggedPicksCount = (config.riggedPicksCount || 0) + 1;
      saveAdminConfig(config);
      return Math.random() < 0.7 ? centerBin : (centerBin + (Math.random() < 0.5 ? 1 : -1));
    } else {
      // Favor outer winning bins (>= 2x, 4x, etc.)
      const side = Math.random() < 0.5;
      const edgeDepth = Math.max(1, Math.floor(rowCount / 4));
      return side ? randomBin(0, edgeDepth) : randomBin(rowCount - edgeDepth, rowCount);
    }
  } else if (effectiveWinRate > 99) {
    const side = Math.random() < 0.5;
    const edgeDepth = Math.max(1, Math.floor(rowCount / 4));
    return side ? randomBin(0, edgeDepth) : randomBin(rowCount - edgeDepth, rowCount);
  }

  saveAdminConfig(config);
  // Natural fair binomial Galton board distribution
  let rightDeflections = 0;
  for (let i = 0; i < rowCount; i++) {
    if (Math.random() < 0.5) rightDeflections++;
  }
  return rightDeflections;
}

/**
 * Rigging Evaluation Engine for Dice Game
 * Determines the final rolled number (0.01 to 99.99)
 * based on targetValue, rollType ('under'|'over'), admin rigging mode, win rate probability, forced overrides, and traps.
 *
 * @param {number} targetValue - e.g. 50.00
 * @param {string} rollType - 'under' | 'over'
 * @param {number} currentBet - Current bet amount in INR
 * @returns {number} finalRoll - Number between 0.01 and 99.99
 */
function evaluateDiceRoll(targetValue, rollType, currentBet) {
  const config = getAdminConfig();
  config.totalPicksCount = (config.totalPicksCount || 0) + 1;

  function generateWinningRoll() {
    if (rollType === 'under') {
      const maxVal = Math.max(0.01, targetValue - 0.01);
      return parseFloat((0.01 + Math.random() * (maxVal - 0.01)).toFixed(2));
    } else {
      const minVal = Math.min(99.98, targetValue + 0.01);
      return parseFloat((minVal + Math.random() * (99.99 - minVal)).toFixed(2));
    }
  }

  function generateLosingRoll() {
    if (rollType === 'under') {
      const minVal = Math.min(99.98, targetValue);
      return parseFloat((minVal + Math.random() * (99.99 - minVal)).toFixed(2));
    } else {
      const maxVal = Math.max(0.01, targetValue);
      return parseFloat((0.01 + Math.random() * maxVal).toFixed(2));
    }
  }

  // 1. Forced Overrides
  if (config.forceOutcome === 'force_win') {
    config.forceOutcome = 'none';
    config.riggedPicksCount = (config.riggedPicksCount || 0) + 1;
    saveAdminConfig(config);
    return generateWinningRoll();
  }
  if (config.forceOutcome === 'force_mine') {
    config.forceOutcome = 'none';
    config.riggedPicksCount = (config.riggedPicksCount || 0) + 1;
    saveAdminConfig(config);
    return generateLosingRoll();
  }

  // 2. High Roller Trap: bet >= 2000
  if (config.highRollerTrap && currentBet >= 2000) {
    config.riggedPicksCount = (config.riggedPicksCount || 0) + 1;
    saveAdminConfig(config);
    return generateLosingRoll();
  }

  // 3. Determine Effective Win Rate
  let effectiveWinRate = 99;
  if (config.rigMode === 'custom') effectiveWinRate = config.winRatePercent;
  else if (config.rigMode === 'high_win') effectiveWinRate = 85;
  else if (config.rigMode === 'low_win') effectiveWinRate = 25;
  else if (config.rigMode === 'scam') effectiveWinRate = 0;

  if (effectiveWinRate < 99) {
    const roll = Math.random() * 100;
    if (roll >= effectiveWinRate) {
      config.riggedPicksCount = (config.riggedPicksCount || 0) + 1;
      saveAdminConfig(config);
      return generateLosingRoll();
    } else {
      return generateWinningRoll();
    }
  } else if (effectiveWinRate > 99) {
    return generateWinningRoll();
  }

  saveAdminConfig(config);
  // Natural fair random roll 0.01 to 99.99
  return parseFloat((0.01 + Math.random() * 99.98).toFixed(2));
}

/**
 * Rigging Evaluation Engine for Hi-Lo Game
 * Returns next card object { rank: 1..13, suit: 'H'|'D'|'C'|'S' }
 * based on currentRank, choice ('higher'|'lower'|'skip'), admin rigging mode, win rate probability, and traps.
 *
 * @param {number} currentRank - 1 (Ace) to 13 (King)
 * @param {string} choice - 'higher' | 'lower' | 'skip'
 * @param {number} currentBet - Current bet amount in INR
 * @returns {object} { rank: 1..13, suit: 'H'|'D'|'C'|'S' }
 */
function evaluateHiloCard(currentRank, choice, currentBet) {
  const config = getAdminConfig();
  config.totalPicksCount = (config.totalPicksCount || 0) + 1;
  const suits = ['H', 'D', 'C', 'S'];
  const randomSuit = () => suits[Math.floor(Math.random() * suits.length)];

  if (choice === 'skip') {
    saveAdminConfig(config);
    return { rank: Math.floor(Math.random() * 13) + 1, suit: randomSuit() };
  }

  function getWinningRank() {
    if (choice === 'higher') {
      const min = currentRank;
      const max = 13;
      return Math.floor(Math.random() * (max - min + 1)) + min;
    } else {
      const min = 1;
      const max = currentRank;
      return Math.floor(Math.random() * (max - min + 1)) + min;
    }
  }

  function getLosingRank() {
    if (choice === 'higher') {
      // Must be < currentRank. If currentRank is 1, wrap or fallback
      if (currentRank <= 1) return 1; // tie edge
      return Math.floor(Math.random() * (currentRank - 1)) + 1;
    } else {
      // Must be > currentRank. If currentRank is 13, fallback
      if (currentRank >= 13) return 13; // tie edge
      return Math.floor(Math.random() * (13 - currentRank)) + currentRank + 1;
    }
  }

  // 1. Forced Overrides
  if (config.forceOutcome === 'force_win') {
    config.forceOutcome = 'none';
    config.riggedPicksCount = (config.riggedPicksCount || 0) + 1;
    saveAdminConfig(config);
    return { rank: getWinningRank(), suit: randomSuit() };
  }
  if (config.forceOutcome === 'force_mine') {
    config.forceOutcome = 'none';
    config.riggedPicksCount = (config.riggedPicksCount || 0) + 1;
    saveAdminConfig(config);
    return { rank: getLosingRank(), suit: randomSuit() };
  }

  // 2. High Roller Trap: bet >= 2000
  if (config.highRollerTrap && currentBet >= 2000) {
    config.riggedPicksCount = (config.riggedPicksCount || 0) + 1;
    saveAdminConfig(config);
    return { rank: getLosingRank(), suit: randomSuit() };
  }

  // 3. Determine Effective Win Rate
  let effectiveWinRate = 99;
  if (config.rigMode === 'custom') effectiveWinRate = config.winRatePercent;
  else if (config.rigMode === 'high_win') effectiveWinRate = 85;
  else if (config.rigMode === 'low_win') effectiveWinRate = 25;
  else if (config.rigMode === 'scam') effectiveWinRate = 0;

  if (effectiveWinRate < 99) {
    const roll = Math.random() * 100;
    if (roll >= effectiveWinRate) {
      config.riggedPicksCount = (config.riggedPicksCount || 0) + 1;
      saveAdminConfig(config);
      return { rank: getLosingRank(), suit: randomSuit() };
    } else {
      return { rank: getWinningRank(), suit: randomSuit() };
    }
  } else if (effectiveWinRate > 99) {
    return { rank: getWinningRank(), suit: randomSuit() };
  }

  saveAdminConfig(config);
  // Natural random card
  return { rank: Math.floor(Math.random() * 13) + 1, suit: randomSuit() };
}

/**
 * Rigging Evaluation Engine for Thimbles (Shell Game)
 * Determines which cups contain balls:
 * - 1 Ball Mode: returns array of 1 cup index [0, 1, or 2]
 * - 2 Balls Mode: returns array of 2 cup indices [e.g., [0, 1]]
 *
 * @param {number} chosenCupIndex - The player's picked cup (0: Left, 1: Middle, 2: Right)
 * @param {number} ballCount - 1 or 2
 * @param {number} currentBet - Bet in INR
 * @returns {Array<number>} winningCups - Array of cup indices containing balls
 */
function evaluateThimblesRound(chosenCupIndex = 0, ballCount = 1, currentBet = 0) {
  const config = getAdminConfig();
  config.totalPicksCount = (config.totalPicksCount || 0) + 1;

  const allCups = [0, 1, 2];
  const otherCups = allCups.filter(c => c !== chosenCupIndex);

  function pickRandom(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
  }

  function createWinningOutcome() {
    if (ballCount === 1) {
      return [chosenCupIndex];
    } else {
      return [chosenCupIndex, pickRandom(otherCups)].sort((a, b) => a - b);
    }
  }

  function createLosingOutcome() {
    if (ballCount === 1) {
      return [pickRandom(otherCups)];
    } else {
      return otherCups.slice().sort((a, b) => a - b);
    }
  }

  // 1. Forced Overrides
  if (config.forceOutcome === 'force_win') {
    config.forceOutcome = 'none';
    config.riggedPicksCount = (config.riggedPicksCount || 0) + 1;
    saveAdminConfig(config);
    return createWinningOutcome();
  }
  if (config.forceOutcome === 'force_mine') {
    config.forceOutcome = 'none';
    config.riggedPicksCount = (config.riggedPicksCount || 0) + 1;
    saveAdminConfig(config);
    return createLosingOutcome();
  }

  // 2. High Roller Trap: bet >= 2000
  if (config.highRollerTrap && currentBet >= 2000) {
    config.riggedPicksCount = (config.riggedPicksCount || 0) + 1;
    saveAdminConfig(config);
    return createLosingOutcome();
  }

  // 3. Determine Effective Win Rate
  let effectiveWinRate = 99;
  if (config.rigMode === 'custom') effectiveWinRate = config.winRatePercent;
  else if (config.rigMode === 'high_win') effectiveWinRate = 85;
  else if (config.rigMode === 'low_win') effectiveWinRate = 25;
  else if (config.rigMode === 'scam') effectiveWinRate = 0;

  if (effectiveWinRate < 99) {
    const roll = Math.random() * 100;
    if (roll >= effectiveWinRate) {
      config.riggedPicksCount = (config.riggedPicksCount || 0) + 1;
      saveAdminConfig(config);
      return createLosingOutcome();
    } else {
      return createWinningOutcome();
    }
  } else if (effectiveWinRate > 99) {
    return createWinningOutcome();
  }

  saveAdminConfig(config);
  // Natural fair outcome
  if (ballCount === 1) {
    return [Math.floor(Math.random() * 3)];
  } else {
    const shuffled = [0, 1, 2].sort(() => Math.random() - 0.5);
    return [shuffled[0], shuffled[1]].sort((a, b) => a - b);
  }
}

/**
 * Rigging Evaluation Engine for Coin Flip
 * Determines the winning side ('heads' or 'tails')
 *
 * @param {string} chosenSide - 'heads' or 'tails'
 * @param {number} currentBet - Bet amount in INR
 * @returns {string} winningSide - 'heads' or 'tails'
 */
function evaluateCoinFlipRound(chosenSide = 'heads', currentBet = 0) {
  const config = getAdminConfig();
  config.totalPicksCount = (config.totalPicksCount || 0) + 1;

  const otherSide = chosenSide === 'heads' ? 'tails' : 'heads';

  // 1. Forced Overrides
  if (config.forceOutcome === 'force_win') {
    config.forceOutcome = 'none';
    config.riggedPicksCount = (config.riggedPicksCount || 0) + 1;
    saveAdminConfig(config);
    return chosenSide;
  }
  if (config.forceOutcome === 'force_mine') {
    config.forceOutcome = 'none';
    config.riggedPicksCount = (config.riggedPicksCount || 0) + 1;
    saveAdminConfig(config);
    return otherSide;
  }

  // 2. High Roller Trap: bet >= 2000
  if (config.highRollerTrap && currentBet >= 2000) {
    config.riggedPicksCount = (config.riggedPicksCount || 0) + 1;
    saveAdminConfig(config);
    return otherSide;
  }

  // 3. Determine Effective Win Rate
  let effectiveWinRate = 99;
  if (config.rigMode === 'custom') effectiveWinRate = config.winRatePercent;
  else if (config.rigMode === 'high_win') effectiveWinRate = 85;
  else if (config.rigMode === 'low_win') effectiveWinRate = 25;
  else if (config.rigMode === 'scam') effectiveWinRate = 0;

  if (effectiveWinRate < 99) {
    const roll = Math.random() * 100;
    if (roll >= effectiveWinRate) {
      config.riggedPicksCount = (config.riggedPicksCount || 0) + 1;
      saveAdminConfig(config);
      return otherSide;
    } else {
      return chosenSide;
    }
  } else if (effectiveWinRate > 99) {
    return chosenSide;
  }

  saveAdminConfig(config);
  // Natural fair 50/50 flip
  return Math.random() < 0.5 ? 'heads' : 'tails';
}

// Record a completed game round into casino GGR and player history
function recordRoundOutcome(betAmount, payoutAmount, won, multiplier, mineCount = 1, safeSteps = 0, explicitGame = '') {
  const config = getAdminConfig();
  const netHouseImpact = betAmount - payoutAmount;
  config.casinoProfit = (config.casinoProfit || 0) + netHouseImpact;
  saveAdminConfig(config);

  // Update Game Stats
  const stats = getGameStats();
  stats.totalBets = (stats.totalBets || 0) + 1;
  stats.totalWagered = (stats.totalWagered || 0) + betAmount;

  if (won) {
    stats.currentWinStreak = (stats.currentWinStreak || 0) + 1;
    stats.currentLossStreak = 0;
    if (payoutAmount > (stats.biggestWin || 0)) {
      stats.biggestWin = payoutAmount;
    }
    if (multiplier > (stats.maxWinMultiplier || 0)) {
      stats.maxWinMultiplier = Math.round(multiplier * 100) / 100;
    }
    if (safeSteps > (stats.maxWinSteps || 0)) {
      stats.maxWinSteps = safeSteps;
    }
  } else {
    stats.currentLossStreak = (stats.currentLossStreak || 0) + 1;
    stats.currentWinStreak = 0;
    if (stats.currentLossStreak > (stats.maxLossStreak || 0)) {
      stats.maxLossStreak = stats.currentLossStreak;
    }
  }

  if (stats.mineCounts && stats.mineCounts[mineCount] !== undefined) {
    stats.mineCounts[mineCount] += 1;
  }

  // Record this round into recentBets history for dashboard & games
  let gameName = explicitGame;
  if (!gameName) {
    gameName = (safeSteps > 0 || (mineCount && mineCount >= 1 && mineCount <= 20)) ? 'Mines' : 'Plinko';
  }
  const newBetItem = {
    game: gameName,
    multiplier: multiplier > 0 ? (Math.round(multiplier * 100) / 100) : 0,
    profit: won ? Math.round(payoutAmount - betAmount) : -betAmount,
    payout: payoutAmount,
    bet: betAmount,
    won: won,
    time: 'Just now'
  };
  stats.recentBets = [newBetItem, ...(stats.recentBets || []).slice(0, 19)];

  saveGameStats(stats);
}

// Build Admin Drawer / Modal HTML Component
function getAdminModalHTML() {
  return `
  <!-- ================= ADMIN CONTROL CENTER MODAL / DRAWER ================= -->
  <div id="adminModal" class="fixed inset-0 z-[100] bg-black/60 backdrop-blur-sm hidden items-center justify-center p-4">
    <div class="bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800 rounded-3xl max-w-xl w-full p-6 shadow-2xl relative max-h-[90vh] overflow-y-auto">
      
      <!-- Modal Header -->
      <div class="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800">
        <div class="flex items-center gap-2.5">
          <div class="w-8 h-8 rounded-xl bg-gradient-to-tr from-amber-500 to-orange-500 flex items-center justify-center text-white shadow-sm">
            <svg aria-hidden="true" class="w-4 h-4 shrink-0 pointer-events-none" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>
          </div>
          <div>
            <h3 class="text-base font-black text-slate-900 dark:text-white leading-tight flex items-center gap-2">
              Casino Admin & Rigging Control
              <span class="px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20 text-[10px] font-black uppercase">Live Engine</span>
            </h3>
            <p class="text-[11px] text-slate-500 dark:text-slate-400">Control winning ratios, house edge, and simulation outcomes in real time.</p>
          </div>
        </div>
        <div class="flex items-center gap-2">
          <a href="admin.html" class="px-2.5 py-1 rounded-lg bg-amber-500/10 hover:bg-amber-500/20 text-amber-600 dark:text-amber-400 border border-amber-500/30 text-[10px] font-black transition flex items-center gap-1" title="Open full admin control panel">
            <span>Full Dashboard</span>
            <svg class="w-3 h-3" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"></path><polyline points="15 3 21 3 21 9"></polyline><line x1="10" y1="14" x2="21" y2="3"></line></svg>
          </a>
          <button id="closeAdminModalBtn" class="w-8 h-8 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-500 hover:text-slate-900 dark:hover:text-white transition cursor-pointer">
            &times;
          </button>
        </div>
      </div>

      <!-- Live Financial Overview Banner -->
      <div class="grid grid-cols-3 gap-2.5 my-4">
        <div class="p-3 rounded-2xl bg-slate-50 dark:bg-[#131B32] border border-slate-200/60 dark:border-slate-700/60">
          <span class="text-[10px] font-bold text-slate-400 block leading-tight">Casino Net GGR</span>
          <span id="adminCasinoProfit" class="font-black text-sm text-emerald-600 dark:text-emerald-400 font-mono mt-1 block">₹ 0</span>
        </div>
        <div class="p-3 rounded-2xl bg-slate-50 dark:bg-[#131B32] border border-slate-200/60 dark:border-slate-700/60">
          <span class="text-[10px] font-bold text-slate-400 block leading-tight">Total Rounds</span>
          <span id="adminTotalRounds" class="font-black text-sm text-slate-800 dark:text-slate-200 font-mono mt-1 block">0</span>
        </div>
        <div class="p-3 rounded-2xl bg-slate-50 dark:bg-[#131B32] border border-slate-200/60 dark:border-slate-700/60">
          <span class="text-[10px] font-bold text-slate-400 block leading-tight">Player Balance</span>
          <span id="adminPlayerBalance" class="font-black text-sm text-brand-purple dark:text-indigo-400 font-mono mt-1 block">₹ 0.00</span>
        </div>
      </div>

      <!-- RIGGING ENGINE CONTROLS -->
      <div class="space-y-4 my-2">
        
        <!-- 1. Preset Modes -->
        <div>
          <label class="block text-xs font-black text-slate-800 dark:text-slate-200 mb-1.5 flex items-center justify-between">
            <span>Winning Ratio / Rigging Mode</span>
            <span id="adminActiveModeText" class="text-brand-purple dark:text-indigo-400 font-bold text-[11px]">Fair Mode (99% RTP)</span>
          </label>
          <div class="grid grid-cols-4 gap-2" id="adminRigModeBtns">
            <button data-mode="fair" class="admin-mode-btn py-2 px-1 rounded-xl text-xs font-extrabold border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 transition inline-flex items-center justify-center gap-1">
              <svg aria-hidden="true" class="w-2.5 h-2.5 text-emerald-500 shrink-0 pointer-events-none" viewBox="0 0 12 12" fill="currentColor"><circle cx="6" cy="6" r="5"/></svg>
              <span>Fair (99%)</span>
            </button>
            <button data-mode="high_win" class="admin-mode-btn py-2 px-1 rounded-xl text-xs font-extrabold border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 transition inline-flex items-center justify-center gap-1">
              <svg aria-hidden="true" class="w-2.5 h-2.5 text-amber-400 shrink-0 pointer-events-none" viewBox="0 0 12 12" fill="currentColor"><circle cx="6" cy="6" r="5"/></svg>
              <span>High Win (85%)</span>
            </button>
            <button data-mode="low_win" class="admin-mode-btn py-2 px-1 rounded-xl text-xs font-extrabold border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 transition inline-flex items-center justify-center gap-1">
              <svg aria-hidden="true" class="w-2.5 h-2.5 text-rose-500 shrink-0 pointer-events-none" viewBox="0 0 12 12" fill="currentColor"><circle cx="6" cy="6" r="5"/></svg>
              <span>Rigged (25%)</span>
            </button>
            <button data-mode="scam" class="admin-mode-btn py-2 px-1 rounded-xl text-xs font-extrabold border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 transition inline-flex items-center justify-center gap-1">
              <svg aria-hidden="true" class="w-3 h-3 text-amber-500 shrink-0 pointer-events-none" viewBox="0 0 24 24" fill="currentColor"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>
              <span>Bust (0%)</span>
            </button>
          </div>
        </div>

        <!-- 2. Custom Win Probability Slider -->
        <div class="p-3.5 rounded-2xl bg-[#F8FAFC] dark:bg-[#131B32] border border-slate-200/80 dark:border-slate-800">
          <div class="flex items-center justify-between mb-2">
            <span class="text-xs font-bold text-slate-700 dark:text-slate-300">Custom Win Ratio:</span>
            <span id="adminSliderVal" class="text-xs font-black font-mono text-brand-purple dark:text-indigo-400 bg-brand-purple/10 dark:bg-brand-purple/25 px-2.5 py-0.5 rounded-lg">50% Win Rate</span>
          </div>
          <input id="adminWinRateSlider" type="range" min="0" max="100" value="50" class="w-full accent-brand-purple cursor-pointer">
          <div class="flex justify-between text-[10px] text-slate-400 mt-1 font-bold">
            <span>0% (House takes all)</span>
            <span>50% (Equal)</span>
            <span>100% (Guaranteed gems)</span>
          </div>
        </div>

        <!-- 3. Next Round Force Override -->
        <div>
          <label class="block text-xs font-black text-slate-800 dark:text-slate-200 mb-1.5">Force Next Round Outcome</label>
          <div class="grid grid-cols-3 gap-2" id="adminForceOutcomeBtns">
            <button data-force="none" class="admin-force-btn py-2 rounded-xl text-xs font-extrabold border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 transition">
              Auto (No Override)
            </button>
            <button data-force="force_win" class="admin-force-btn py-2 rounded-xl text-xs font-extrabold border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 transition inline-flex items-center justify-center gap-1.5">
              <svg aria-hidden="true" class="w-3.5 h-3.5 text-cyan-400 shrink-0 pointer-events-none" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><polygon points="6 3 18 3 22 9 12 22 2 9 6 3"/></svg>
              <span>Force Win</span>
            </button>
            <button data-force="force_mine" class="admin-force-btn py-2 rounded-xl text-xs font-extrabold border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 transition inline-flex items-center justify-center gap-1.5">
              <svg aria-hidden="true" class="w-3.5 h-3.5 text-rose-500 shrink-0 pointer-events-none" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><circle cx="11" cy="13" r="7"/><path d="M16 8l3-3m0 0h-2.5M19 5v2.5"/></svg>
              <span>Force Mine</span>
            </button>
          </div>
        </div>

        <!-- 4. Traps & Rules -->
        <div class="space-y-2">
          <!-- Max Safe Steps Limit -->
          <div class="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 dark:bg-[#131B32] border border-slate-200/60 dark:border-slate-800 text-xs">
            <div>
              <span class="font-bold text-slate-800 dark:text-slate-200 block">Max Safe Steps Limiter</span>
              <span class="text-[10px] text-slate-400">Force mine once player reaches X safe gems</span>
            </div>
            <select id="adminMaxStepsSelect" class="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1 text-xs font-bold text-slate-800 dark:text-slate-200 focus:outline-none">
              <option value="0">Unlimited</option>
              <option value="1">1 Step Max</option>
              <option value="2">2 Steps Max</option>
              <option value="3">3 Steps Max</option>
              <option value="5">5 Steps Max</option>
              <option value="8">8 Steps Max</option>
            </select>
          </div>

          <!-- High Roller Trap -->
          <div class="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 dark:bg-[#131B32] border border-slate-200/60 dark:border-slate-800 text-xs">
            <div>
              <span class="font-bold text-slate-800 dark:text-slate-200 block">High Roller Trap</span>
              <span class="text-[10px] text-slate-400">If Bet &ge; ₹2,000, trigger mine after step 2</span>
            </div>
            <input id="adminHighRollerToggle" type="checkbox" class="w-4 h-4 accent-brand-purple cursor-pointer">
          </div>
        </div>

        <!-- 5. Player Wallet Adjuster -->
        <div class="p-3 rounded-2xl bg-slate-50 dark:bg-[#131B32] border border-slate-200/60 dark:border-slate-800">
          <label class="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">Adjust Player Balance Instantly</label>
          <div class="flex gap-2">
            <button onclick="setPlayerBalance(0)" class="flex-1 py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold hover:bg-slate-100 transition">₹0</button>
            <button onclick="setPlayerBalance(5000)" class="flex-1 py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold hover:bg-slate-100 transition">₹5k</button>
            <button onclick="setPlayerBalance(50000)" class="flex-1 py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold hover:bg-slate-100 transition">₹50k</button>
            <button onclick="setPlayerBalance(100000)" class="flex-1 py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold hover:bg-slate-100 transition">₹1 Lakh</button>
          </div>
        </div>

      </div>

      <!-- Action Buttons -->
      <div class="flex items-center gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
        <a href="admin.html" class="flex-1 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs font-black text-center transition">
          Full Admin Dashboard &rarr;
        </a>
        <button id="saveAdminConfigBtn" class="flex-1 py-2.5 rounded-xl bg-brand-purple hover:bg-brand-purpleHover text-white text-xs font-black shadow-glowPurple transition">
          Apply & Save Odds
        </button>
      </div>

    </div>
  </div>
  `;
}

// Function to attach Admin modal events
function initAdminModal() {
  const modal = document.getElementById('adminModal');
  const openBtn = document.getElementById('adminPanelBtn');
  const closeBtn = document.getElementById('closeAdminModalBtn');
  const saveBtn = document.getElementById('saveAdminConfigBtn');

  if (!modal || !openBtn) return;

  function refreshModalFields() {
    const config = getAdminConfig();
    const stats = getGameStats();
    const userBalance = (window.PrimebetAuth && window.PrimebetAuth.authenticated)
      ? Number(window.PrimebetAuth.balance || 0)
      : (parseFloat(localStorage.getItem('primebet_balance')) || 0.00);

    // GGR and stats
    const profitElem = document.getElementById('adminCasinoProfit');
    if (profitElem) {
      const ggr = Number(stats.grossProfit !== undefined ? stats.grossProfit : (config.casinoProfit || 0));
      profitElem.textContent = (ggr < 0 ? '-₹ ' : '₹ ') + Math.abs(ggr).toLocaleString('en-IN');
    }
    const roundsElem = document.getElementById('adminTotalRounds');
    if (roundsElem) {
      roundsElem.textContent = Number(stats.totalBets || 0).toLocaleString('en-IN');
    }
    const balElem = document.getElementById('adminPlayerBalance');
    if (balElem) {
      balElem.textContent = '₹ ' + userBalance.toLocaleString('en-IN', { minimumFractionDigits: 2 });
    }

    // Active mode buttons
    const modeBtns = document.querySelectorAll('.admin-mode-btn');
    modeBtns.forEach(btn => {
      if (btn.dataset.mode === config.rigMode) {
        btn.className = 'admin-mode-btn py-2 px-1 rounded-xl text-xs font-black border border-brand-purple bg-brand-purple text-white shadow-sm transition';
      } else {
        btn.className = 'admin-mode-btn py-2 px-1 rounded-xl text-xs font-extrabold border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 transition';
      }
    });

    const activeModeText = document.getElementById('adminActiveModeText');
    if (activeModeText) {
      const modeNames = {
        fair: 'Fair Mode (99% RTP)',
        high_win: 'High Win Rate (85%)',
        low_win: 'House Rigged (25%)',
        scam: 'Instant Bust (0%)',
        custom: `Custom (${config.winRatePercent}% Win Rate)`
      };
      activeModeText.textContent = modeNames[config.rigMode] || 'Active';
    }

    // Slider
    const slider = document.getElementById('adminWinRateSlider');
    const sliderVal = document.getElementById('adminSliderVal');
    if (slider) slider.value = config.winRatePercent;
    if (sliderVal) sliderVal.textContent = config.winRatePercent + '% Win Rate';

    // Force outcome buttons
    const forceBtns = document.querySelectorAll('.admin-force-btn');
    forceBtns.forEach(btn => {
      if (btn.dataset.force === config.forceOutcome) {
        btn.className = 'admin-force-btn py-2 rounded-xl text-xs font-black border border-brand-purple bg-brand-purple text-white shadow-sm transition';
      } else {
        btn.className = 'admin-force-btn py-2 rounded-xl text-xs font-extrabold border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 transition';
      }
    });

    // Traps
    const maxStepsSelect = document.getElementById('adminMaxStepsSelect');
    if (maxStepsSelect) maxStepsSelect.value = config.maxSafeSteps || 0;

    const highRollerToggle = document.getElementById('adminHighRollerToggle');
    if (highRollerToggle) highRollerToggle.checked = !!config.highRollerTrap;
  }

  openBtn.addEventListener('click', () => {
    refreshModalFields();
    modal.classList.remove('hidden');
    modal.classList.add('flex');
  });

  if (closeBtn) {
    closeBtn.addEventListener('click', () => {
      modal.classList.add('hidden');
      modal.classList.remove('flex');
    });
  }

  modal.addEventListener('click', (e) => {
    if (e.target === modal) {
      modal.classList.add('hidden');
      modal.classList.remove('flex');
    }
  });

  // Slider change
  const slider = document.getElementById('adminWinRateSlider');
  const sliderVal = document.getElementById('adminSliderVal');
  if (slider && sliderVal) {
    slider.addEventListener('input', () => {
      sliderVal.textContent = slider.value + '% Win Rate';
      const config = getAdminConfig();
      config.rigMode = 'custom';
      config.winRatePercent = parseInt(slider.value, 10);
      saveAdminConfig(config);
      refreshModalFields();
    });
  }

  // Mode button clicks
  document.querySelectorAll('.admin-mode-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const config = getAdminConfig();
      config.rigMode = btn.dataset.mode;
      saveAdminConfig(config);
      refreshModalFields();
    });
  });

  // Force outcome clicks
  document.querySelectorAll('.admin-force-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const config = getAdminConfig();
      config.forceOutcome = btn.dataset.force;
      saveAdminConfig(config);
      refreshModalFields();
    });
  });

  // Max steps change
  const maxStepsSelect = document.getElementById('adminMaxStepsSelect');
  if (maxStepsSelect) {
    maxStepsSelect.addEventListener('change', () => {
      const config = getAdminConfig();
      config.maxSafeSteps = parseInt(maxStepsSelect.value, 10);
      saveAdminConfig(config);
    });
  }

  // High roller toggle
  const highRollerToggle = document.getElementById('adminHighRollerToggle');
  if (highRollerToggle) {
    highRollerToggle.addEventListener('change', () => {
      const config = getAdminConfig();
      config.highRollerTrap = highRollerToggle.checked;
      saveAdminConfig(config);
    });
  }

  if (saveBtn) {
    saveBtn.addEventListener('click', () => {
      modal.classList.add('hidden');
      modal.classList.remove('flex');
    });
  }
}

// Global Wallet Helper for Admin
window.setPlayerBalance = function(amt) {
  localStorage.setItem('primebet_balance', amt.toFixed(2));
  const headerElem = document.getElementById('headerBalance');
  if (headerElem) {
    headerElem.textContent = amt.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  const balDisplay = document.getElementById('balanceDisplay');
  if (balDisplay) {
    balDisplay.textContent = '₹ ' + amt.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  const adminBal = document.getElementById('adminPlayerBalance');
  if (adminBal) {
    adminBal.textContent = '₹ ' + amt.toLocaleString('en-IN', { minimumFractionDigits: 2 });
  }
  window.dispatchEvent(new Event('storage'));
};

/* ==========================================================================
   PRIMEBET99 — COMING SOON MODAL & GLOBAL INTERCEPTOR
   ========================================================================== */

window.showComingSoonModal = function(gameName = 'Coin Flip', customDesc = '') {
  let modal = document.getElementById('comingSoonModal');
  if (!modal) {
    const modalHTML = `
      <div id="comingSoonModal" class="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md opacity-0 pointer-events-none transition-all duration-300 ease-out select-none" role="dialog" aria-modal="true">
        <!-- Modal Card -->
        <div id="comingSoonCard" class="relative w-full max-w-md bg-gradient-to-b from-[#161B2E] via-[#0F1424] to-[#080B14] rounded-3xl border border-amber-500/30 p-6 text-white shadow-[0_25px_60px_-15px_rgba(0,0,0,0.9),0_0_40px_rgba(245,158,11,0.18)] transform scale-95 transition-all duration-300 ease-out overflow-hidden">
          
          <!-- Top Ambient Glow -->
          <div class="absolute -top-16 left-1/2 -translate-x-1/2 w-56 h-28 bg-gradient-to-r from-amber-500/25 to-purple-600/25 blur-3xl pointer-events-none rounded-full"></div>

          <!-- Close 'X' Button -->
          <button id="closeComingSoonBtn" class="absolute top-4 right-4 w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 flex items-center justify-center text-slate-300 hover:text-white transition cursor-pointer z-20" title="Close">
            <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24">
              <line x1="18" y1="6" x2="6" y2="18"></line>
              <line x1="6" y1="6" x2="18" y2="18"></line>
            </svg>
          </button>

          <!-- Icon / Visual Showcase -->
          <div class="relative flex items-center justify-center pt-2 pb-4">
            <!-- Pulsing Halo Rings -->
            <div class="absolute w-28 h-28 rounded-full border border-amber-500/20 animate-ping pointer-events-none"></div>
            
            <div class="w-24 h-24 rounded-2xl bg-gradient-to-br from-amber-400/20 via-purple-600/20 to-transparent p-0.5 border border-amber-400/35 shadow-[0_0_35px_rgba(245,158,11,0.25)] flex items-center justify-center relative">
              
              <!-- 3D Gold & Silver Coin SVG -->
              <svg class="w-16 h-16 transform transition hover:rotate-12 duration-300" viewBox="0 0 80 80" fill="none">
                <defs>
                  <linearGradient id="csmGoldRim" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stop-color="#FDE68A"/>
                    <stop offset="50%" stop-color="#F59E0B"/>
                    <stop offset="100%" stop-color="#78350F"/>
                  </linearGradient>
                  <radialGradient id="csmGoldInner" cx="35%" cy="35%" r="65%">
                    <stop offset="0%" stop-color="#FEF08A"/>
                    <stop offset="45%" stop-color="#F59E0B"/>
                    <stop offset="85%" stop-color="#D97706"/>
                    <stop offset="100%" stop-color="#78350F"/>
                  </radialGradient>
                  <filter id="csmGlow" x="-20%" y="-20%" width="140%" height="140%">
                    <feDropShadow dx="0" dy="4" stdDeviation="4" flood-color="#000000" flood-opacity="0.5"/>
                  </filter>
                </defs>
                <circle cx="40" cy="40" r="34" fill="url(#csmGoldRim)" filter="url(#csmGlow)"/>
                <circle cx="40" cy="40" r="30" fill="url(#csmGoldInner)"/>
                <circle cx="40" cy="40" r="26" fill="none" stroke="#FDE68A" stroke-width="1.5" stroke-dasharray="3 3"/>
                <!-- Crown / Star motif -->
                <path d="M28 46 L32 32 L40 37 L48 32 L52 46 Z" fill="#78350F"/>
                <circle cx="32" cy="31" r="2" fill="#FEF08A"/>
                <circle cx="40" cy="35" r="2" fill="#FEF08A"/>
                <circle cx="48" cy="31" r="2" fill="#FEF08A"/>
                <rect x="28" y="48" width="24" height="3" rx="1.5" fill="#78350F"/>
              </svg>

              <!-- Sparkle badge top right -->
              <span class="absolute -top-2 -right-2 px-2 py-0.5 rounded-full bg-gradient-to-r from-amber-400 to-amber-500 text-[9px] font-black tracking-wider text-slate-950 uppercase shadow-md flex items-center gap-1 border border-amber-300">
                <svg class="w-2.5 h-2.5" fill="currentColor" viewBox="0 0 24 24"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>
                SOON
              </span>
            </div>
          </div>

          <!-- Title & Description -->
          <div class="text-center space-y-1.5 mb-5 relative z-10">
            <div class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/10 border border-amber-500/30 text-amber-400 text-[11px] font-extrabold tracking-wide uppercase">
              <span class="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse"></span>
              Coming Soon
            </div>
            <h3 id="comingSoonTitle" class="text-xl font-black text-white tracking-tight pt-1">Coin Flip is Coming Soon!</h3>
            <p id="comingSoonDesc" class="text-xs text-slate-300/90 leading-relaxed max-w-sm mx-auto">
              We're putting the finishing touches on our high-speed provably fair 3D Coin Flip game. Get ready for realistic coin physics, streak multipliers, and instant payouts.
            </p>
          </div>

          <!-- Feature Highlights Grid -->
          <div class="grid grid-cols-3 gap-2.5 mb-5 relative z-10">
            <div class="bg-white/5 border border-white/10 rounded-xl p-2.5 text-center shadow-inner">
              <div class="text-amber-400 font-extrabold text-xs mb-0.5 flex items-center justify-center gap-1">
                <svg aria-hidden="true" class="w-3.5 h-3.5 shrink-0 pointer-events-none" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/></svg>
                <span>3D Physics</span>
              </div>
              <div class="text-[10px] text-slate-400">Realistic coin flips</div>
            </div>
            <div class="bg-white/5 border border-white/10 rounded-xl p-2.5 text-center shadow-inner">
              <div class="text-emerald-400 font-extrabold text-xs mb-0.5 flex items-center justify-center gap-1">
                <svg aria-hidden="true" class="w-3.5 h-3.5 shrink-0 pointer-events-none" viewBox="0 0 24 24" fill="currentColor"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>
                <span>99.2% RTP</span>
              </div>
              <div class="text-[10px] text-slate-400">1.98× heads/tails</div>
            </div>
            <div class="bg-white/5 border border-white/10 rounded-xl p-2.5 text-center shadow-inner">
              <div class="text-indigo-400 font-extrabold text-xs mb-0.5 flex items-center justify-center gap-1">
                <svg aria-hidden="true" class="w-3.5 h-3.5 shrink-0 pointer-events-none" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
                <span>Provably Fair</span>
              </div>
              <div class="text-[10px] text-slate-400">SHA-256 verified</div>
            </div>
          </div>

          <!-- Action Buttons -->
          <div class="space-y-2.5 relative z-10">
            <button id="comingSoonNotifyBtn" class="w-full bg-gradient-to-r from-amber-500 via-amber-400 to-yellow-500 hover:brightness-110 text-slate-950 font-black text-xs py-3 rounded-xl shadow-[0_4px_20px_rgba(245,158,11,0.35)] transition transform active:scale-98 flex items-center justify-center gap-2 cursor-pointer">
              <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24">
                <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"></path>
                <path d="M13.73 21a2 2 0 0 1-3.46 0"></path>
              </svg>
              <span>Notify Me When Live</span>
            </button>

            <button id="comingSoonCloseActionBtn" class="w-full bg-white/10 hover:bg-white/15 text-white font-bold text-xs py-2.5 rounded-xl border border-white/10 transition flex items-center justify-center gap-1.5 cursor-pointer">
              <span>Back to Lobby / Close</span>
            </button>
          </div>

          <!-- Notification Toast (Appears upon clicking Notify) -->
          <div id="comingSoonToast" class="hidden mt-3 p-2.5 rounded-xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-xs font-semibold text-center items-center justify-center gap-2 transition-all">
            <svg class="w-4 h-4 text-emerald-400 shrink-0" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24">
              <polyline points="20 6 9 17 4 12"></polyline>
            </svg>
            <span>You're on the VIP launch list! We'll alert you first.</span>
          </div>

        </div>
      </div>
    `;
    document.body.insertAdjacentHTML('beforeend', modalHTML);
    modal = document.getElementById('comingSoonModal');

    // Attach event listeners
    const card = document.getElementById('comingSoonCard');
    const closeBtn = document.getElementById('closeComingSoonBtn');
    const closeActionBtn = document.getElementById('comingSoonCloseActionBtn');
    const notifyBtn = document.getElementById('comingSoonNotifyBtn');
    const toast = document.getElementById('comingSoonToast');

    const closeModal = () => {
      modal.classList.add('opacity-0', 'pointer-events-none');
      if (card) {
        card.classList.remove('scale-100');
        card.classList.add('scale-95');
      }
    };

    closeBtn?.addEventListener('click', closeModal);
    closeActionBtn?.addEventListener('click', closeModal);
    modal.addEventListener('click', (e) => {
      if (e.target === modal) closeModal();
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !modal.classList.contains('pointer-events-none')) {
        closeModal();
      }
    });

    notifyBtn?.addEventListener('click', () => {
      notifyBtn.innerHTML = `
        <svg class="w-4 h-4 text-slate-950" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24">
          <polyline points="20 6 9 17 4 12"></polyline>
        </svg>
        <span>Notification Saved!</span>
      `;
      notifyBtn.classList.add('opacity-90');
      notifyBtn.disabled = true;
      if (toast) {
        toast.classList.remove('hidden');
        toast.classList.add('flex');
      }
    });
  }

  // Update dynamic fields if custom values given
  const titleEl = document.getElementById('comingSoonTitle');
  const descEl = document.getElementById('comingSoonDesc');
  if (titleEl && gameName) {
    titleEl.textContent = `${gameName} is Coming Soon!`;
  }
  if (descEl && customDesc) {
    descEl.textContent = customDesc;
  }

  modal.classList.remove('opacity-0', 'pointer-events-none');
  const card = document.getElementById('comingSoonCard');
  if (card) {
    setTimeout(() => {
      card.classList.remove('scale-95');
      card.classList.add('scale-100');
    }, 10);
  }
};

// Global click capture to intercept any Coin Flip link or button site-wide
document.addEventListener('click', (e) => {
  const target = e.target.closest('a[href*="coinflip"], [data-coming-soon="Coin Flip"], [data-game="Coin Flip"]');
  if (target) {
    e.preventDefault();
    e.stopPropagation();
    window.showComingSoonModal('Coin Flip');
  }
}, true); // use capture phase so this executes before navigation listeners

