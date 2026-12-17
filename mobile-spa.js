/**
 * PRIMEBET99 — Unified Mobile Single-Page App (SPA) Router & View Engine (< 1024px)
 * Delivers zero-reload navigation, directional View Transitions, state-cached views,
 * full-page Rewards / Milestones / Wallet / Account sub-views (no bottom sheets),
 * and an in-app 100dvh full-screen Game Stage.
 */

(function () {
  const IS_LOCAL_DEV =
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') &&
    window.location.port !== '' &&
    window.location.port !== '8080';
  const API_BASE = IS_LOCAL_DEV ? 'http://localhost:8080' : '';

  const VIEW_ORDER = {
    home: 0,
    tournaments: 1,
    games: 2,
    'aviator-detail': 3,
    wallet: 4,
    rewards: 5,
    'daily-rewards': 6,
    milestones: 6,
    refer: 6,
    account: 7,
    auth: 8
  };

  const PROTECTED_VIEWS = new Set([
    'wallet',
    'rewards',
    'daily-rewards',
    'milestones',
    'refer',
    'account'
  ]);

  const VIEW_TITLES = {
    home: 'PRIMEBET99 - Official Betting Dashboard',
    tournaments: 'Tournaments | PRIMEBET99',
    games: 'Games | PRIMEBET99',
    'aviator-detail': 'Aviator | PRIMEBET99',
    wallet: 'Wallet | PRIMEBET99',
    rewards: 'Rewards | PRIMEBET99',
    'daily-rewards': 'Daily Rewards | PRIMEBET99',
    milestones: 'Milestones | PRIMEBET99',
    refer: 'Refer & Earn | PRIMEBET99',
    account: 'Account | PRIMEBET99',
    auth: 'Sign In | PRIMEBET99'
  };

  const SVG_ICONS = {
    flame: `<svg aria-hidden="true" class="w-3 h-3 shrink-0 pointer-events-none" viewBox="0 0 24 24" fill="currentColor"><path d="M13.5 2c.3 3.2-1.4 5.2-3 6.8-1.7 1.7-2.5 3.4-2.5 5.3 0 3.2 2.5 5.9 5.9 5.9 3.6 0 6.1-2.8 6.1-6.5 0-3.4-1.8-6.4-4.2-8.4-.4 1.6-1.4 2.5-2.5 2.9.6-2 .8-4 .2-6z"/></svg>`,
    gamepad: `<svg aria-hidden="true" class="w-3.5 h-3.5 shrink-0 pointer-events-none" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><rect x="2.5" y="6.5" width="19" height="11" rx="5"/><path stroke-linecap="round" d="M8 10v4m-2-2h4"/><circle cx="15.5" cy="11" r="1" fill="currentColor"/><circle cx="17.5" cy="13" r="1" fill="currentColor"/></svg>`,
    bolt: `<svg aria-hidden="true" class="w-3 h-3 shrink-0 pointer-events-none" viewBox="0 0 24 24" fill="currentColor"><path d="M13 2L4 14h7l-1 8 9-12h-7l1-8z"/></svg>`,
    cards: `<svg aria-hidden="true" class="w-3.5 h-3.5 shrink-0 pointer-events-none" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><rect x="4" y="3" width="12" height="16" rx="2"/><path stroke-linecap="round" stroke-linejoin="round" d="M16 7h2a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H9"/></svg>`,
    trophy: `<svg aria-hidden="true" class="w-3 h-3 shrink-0 pointer-events-none" viewBox="0 0 24 24" fill="currentColor"><path d="M19 5h-2V3H7v2H5a2 2 0 0 0-2 2v1c0 2.55 1.92 4.63 4.39 4.94A5.01 5.01 0 0 0 11 15.9V19H7v2h10v-2h-4v-3.1a5.01 5.01 0 0 0 3.61-2.96C19.08 12.63 21 10.55 21 8V7a2 2 0 0 0-2-2z"/></svg>`,
    wheel: `<svg aria-hidden="true" class="w-3.5 h-3.5 shrink-0 pointer-events-none" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2.5"/><path d="M12 3v6.5M12 14.5V21M3 12h6.5M14.5 12H21"/></svg>`
  };

  function esc(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function formatINR(num, decimals = 2) {
    const n = Number(num) || 0;
    return n.toLocaleString('en-IN', {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals
    });
  }

  function getFavSet() {
    try {
      const raw = JSON.parse(localStorage.getItem('pb_fav_games') || '[]');
      return new Set(Array.isArray(raw) ? raw : []);
    } catch (_) {
      return new Set();
    }
  }

  function saveFavSet(set) {
    try {
      localStorage.setItem('pb_fav_games', JSON.stringify([...set]));
    } catch (_) {}
  }

  function getUserStorageKey(suffix) {
    const uid = window.PrimebetAuth?.user?.id || 'guest';
    return `pb_${uid}_${suffix}`;
  }

  function injectSpaStyles() {
    if (document.getElementById('primebet-mobile-spa-css')) return;
    const style = document.createElement('style');
    style.id = 'primebet-mobile-spa-css';
    style.textContent = `
      /* Modern Web Guidance (faster-spa-view-transitions):
         Cache rendered state of inactive views with content-visibility: hidden */
      #mobileSpaViewport {
        position: relative;
        width: 100%;
        flex: 1 1 auto;
      }
      .spa-view {
        outline: none;
        width: 100%;
      }
      .spa-view.inactive {
        content-visibility: hidden;
        position: absolute;
        inset: 0;
        pointer-events: none;
        height: 0;
        overflow: hidden;
      }
      @supports not (content-visibility: hidden) {
        .spa-view.inactive {
          display: none;
        }
      }

      /* Modern Web Guidance (directional-navigation-transitions):
         Directional transform + opacity keyframes driven by :active-view-transition-type() */
      ::view-transition-group(root) {
        animation: 0.28s cubic-bezier(0.22, 1, 0.36, 1) both;
      }
      @keyframes pbSpaSlideToLeft {
        to { transform: translateX(-20%); opacity: 0; }
      }
      @keyframes pbSpaSlideFromRight {
        from { transform: translateX(28%); opacity: 0; }
      }
      @keyframes pbSpaSlideToRight {
        to { transform: translateX(26%); opacity: 0; }
      }
      @keyframes pbSpaSlideFromLeft {
        from { transform: translateX(-20%); opacity: 0; }
      }
      html:active-view-transition-type(forward)::view-transition-old(root) {
        animation-name: pbSpaSlideToLeft;
      }
      html:active-view-transition-type(forward)::view-transition-new(root) {
        animation-name: pbSpaSlideFromRight;
      }
      html:active-view-transition-type(backward)::view-transition-old(root) {
        animation-name: pbSpaSlideToRight;
      }
      html:active-view-transition-type(backward)::view-transition-new(root) {
        animation-name: pbSpaSlideFromLeft;
      }

      /* In-App Full-Screen Game Stage (100dvh) */
      #spaGameStage {
        position: fixed;
        inset: 0;
        margin: 0 auto;
        z-index: 9992;
        width: 100%;
        max-width: 460px;
        height: 100dvh;
        background: #161618;
        display: flex;
        flex-direction: column;
        transform: translateY(100%);
        opacity: 0;
        pointer-events: none;
        transition: transform 0.3s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.24s ease;
      }
      #spaGameStage.is-open {
        transform: translateY(0);
        opacity: 1;
        pointer-events: auto;
      }

      @media (prefers-reduced-motion: reduce) {
        ::view-transition-group(root),
        ::view-transition-old(root),
        ::view-transition-new(root) {
          animation: none !important;
        }
        #spaGameStage {
          transition: none !important;
        }
      }
    `;
    (document.head || document.documentElement).appendChild(style);
  }

  // ===========================================================================
  // WALLET STATE & HELPERS
  // ===========================================================================
  const walletState = {
    info: null,
    deposits: [],
    withdrawals: [],
    ledger: [],
    sub: 'overview',
    txFilter: 'all'
  };

  function formatFriendlyTimestamp(ts) {
    if (!ts) return '';
    const d = new Date(ts);
    if (isNaN(d.getTime())) return '';
    const now = new Date();
    const timeStr = d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true }).toUpperCase();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const startOfTarget = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    const diffDays = Math.round((startOfToday - startOfTarget) / 86400000);
    if (diffDays === 0) return 'Today, ' + timeStr;
    if (diffDays === 1) return 'Yesterday, ' + timeStr;
    return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }) + ', ' + timeStr;
  }

  function extractGameLabel(desc, ref) {
    const known = ['Aviator', 'Colour Trading', 'Mines', 'Plinko', 'Dice', 'Hi-Lo', 'Thimbles', 'Lucky Spin', 'Daily', 'Milestone'];
    const hay = ((desc || '') + ' ' + (ref || '')).toLowerCase();
    for (const g of known) {
      if (hay.includes(g.toLowerCase())) return g;
    }
    const clean = String(desc || '').replace(/(Round Stake|Bet Placed|Win Payout.*)/i, '').trim();
    return clean || 'Casino';
  }

  function buildUnifiedTxList() {
    const withStatusById = {};
    (walletState.withdrawals || []).forEach(w => { withStatusById['WTH-' + w.id] = w.status; });
    const items = [];

    (walletState.deposits || []).forEach(d => {
      if (d.status !== 'approved') {
        items.push({
          kind: 'deposits',
          sortTime: Number(d.created_at) || 0,
          isCredit: true,
          title: 'Deposit Request #' + d.id,
          timestamp: formatFriendlyTimestamp(d.created_at),
          amount: Math.abs(Number(d.amount) || 0),
          badge: d.status === 'rejected' ? 'Rejected' : 'Pending'
        });
      }
    });

    (walletState.ledger || []).forEach(t => {
      const amt = Number(t.amount) || 0;
      const isCredit = amt >= 0;
      let title = 'Transaction';
      let badge = null;
      let kind = 'all';

      if (t.type === 'deposit') {
        title = 'Deposit';
        badge = 'Success';
        kind = 'deposits';
      } else if (t.type === 'withdrawal') {
        title = 'Withdraw';
        const st = withStatusById[t.reference_id];
        badge = st === 'approved' ? 'Success' : (st === 'rejected' ? 'Rejected' : 'Pending');
        kind = 'withdrawals';
      } else if (t.type === 'withdrawal_refund') {
        const g = extractGameLabel(t.description, t.reference_id);
        title = (t.reference_id && t.reference_id.startsWith('WTH-REFUND')) ? 'Withdraw Refund' : ('Bet Refund - ' + g);
        badge = 'Success';
      } else if (t.type === 'bet') {
        title = 'Game Bet - ' + extractGameLabel(t.description, t.reference_id);
      } else if (t.type === 'payout') {
        title = 'Game Win - ' + extractGameLabel(t.description, t.reference_id);
      } else if (t.type === 'reward') {
        title = t.description || 'Reward Bonus';
        badge = 'Success';
      } else if (t.type === 'admin_adjustment') {
        title = isCredit ? 'Bonus / Credit' : 'Balance Adjustment';
        badge = 'Success';
      } else {
        title = t.description || String(t.type || 'Transaction').replace(/_/g, ' ');
      }

      items.push({
        kind,
        sortTime: Number(t.created_at) || 0,
        isCredit,
        title,
        timestamp: formatFriendlyTimestamp(t.created_at),
        amount: Math.abs(amt),
        badge
      });
    });

    items.sort((a, b) => b.sortTime - a.sortTime);
    return items;
  }

  function renderTxCardHtml(item) {
    const isCredit = item.isCredit;
    const iconCircle = isCredit
      ? `<div class="w-10 h-10 rounded-2xl bg-emerald-500/15 border border-emerald-400/30 text-emerald-300 flex items-center justify-center shrink-0">
          <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2.4" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M19 14l-7 7m0 0l-7-7m7 7V3"/></svg>
        </div>`
      : `<div class="w-10 h-10 rounded-2xl bg-rose-500/15 border border-rose-400/30 text-rose-300 flex items-center justify-center shrink-0">
          <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2.4" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M5 10l7-7m0 0l7 7m-7-7v18"/></svg>
        </div>`;

    const amtColor = isCredit ? 'text-emerald-400' : 'text-rose-400';
    const amtPrefix = isCredit ? '+ ₹' : '- ₹';
    let badgeHtml = '';
    if (item.badge === 'Success') {
      badgeHtml = '<span class="inline-flex items-center gap-1 mt-1 px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/30 text-emerald-300 text-[10px] font-extrabold leading-none"><span class="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>Success</span>';
    } else if (item.badge === 'Pending') {
      badgeHtml = '<span class="inline-flex items-center gap-1 mt-1 px-2.5 py-0.5 rounded-full bg-amber-500/15 border border-amber-400/30 text-[#F3D37E] text-[10px] font-extrabold leading-none"><span class="w-1.5 h-1.5 rounded-full bg-[#F3D37E] animate-pulse"></span>Pending</span>';
    } else if (item.badge === 'Rejected') {
      badgeHtml = '<span class="inline-flex items-center gap-1 mt-1 px-2.5 py-0.5 rounded-full bg-rose-500/15 border border-rose-400/30 text-rose-300 text-[10px] font-extrabold leading-none"><span class="w-1.5 h-1.5 rounded-full bg-rose-400"></span>Rejected</span>';
    }

    return `
      <div class="bg-[#252529] border border-white/[0.07] rounded-2xl px-3.5 py-3 shadow-[0_4px_14px_rgba(0,0,0,0.28)] hover:border-[#E5B95C]/35 transition flex items-center justify-between gap-3">
        <div class="flex items-center gap-3 min-w-0">
          ${iconCircle}
          <div class="min-w-0">
            <div class="text-[13.5px] font-extrabold text-white leading-snug truncate">${esc(item.title)}</div>
            <div class="text-[11px] font-medium text-slate-400 mt-0.5 flex items-center gap-1">
              <svg class="w-3 h-3 text-slate-400 shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><path stroke-linecap="round" d="M12 6v6l4 2"/></svg>
              <span>${esc(item.timestamp)}</span>
            </div>
          </div>
        </div>
        <div class="text-right shrink-0">
          <div class="text-[14px] font-black ${amtColor} tabular-nums leading-snug">${amtPrefix}${formatINR(item.amount)}</div>
          ${badgeHtml}
        </div>
      </div>
    `;
  }

  // ===========================================================================
  // VIEW TEMPLATES & CONTROLLERS
  // ===========================================================================
  const VIEW_BUILDERS = {
    // -------------------------------------------------------------------------
    // 1. ALL GAMES CATALOG VIEW (Matches Phone 2)
    // -------------------------------------------------------------------------
    games() {
      const section = document.createElement('section');
      section.id = 'spaView-games';
      section.className = 'spa-view px-4 pt-4 pb-8';
      section.tabIndex = -1;

      const gamesCatalog = [
        {
          id: 'aviator',
          title: 'Aviator',
          cats: 'crash,live',
          keywords: 'aviator crash plane flight fly',
          action: 'aviator-detail',
          img: 'imgs/Red%20Aviator%20Plane%20in%20Stormy%20Skies.png'
        },
        {
          id: 'colour',
          title: 'Colour Trading',
          cats: 'live,casino',
          keywords: 'colour trading color fast30 red green violet',
          gameUrl: 'colour-trading.html',
          img: 'imgs/Neon%20Colour%20Trading%20Game%20Tile.png'
        },
        {
          id: 'mines',
          title: 'Mines',
          cats: 'casino,crash',
          keywords: 'mines bomb gems diamond cashout',
          gameUrl: 'mines.html',
          img: 'imgs/Mines_%20Glowing%20Skull%20Bomb.png'
        },
        {
          id: 'dice',
          title: 'Dice',
          cats: 'casino,table',
          keywords: 'dice roll over under win chance',
          gameUrl: 'dice.html',
          img: 'imgs/Glossy%20Red%20Dice%20Casino%20Poster.png'
        },
        {
          id: 'plinko',
          title: 'Plinko',
          cats: 'crash,casino',
          keywords: 'plinko drop ball multiplier pyramid pegs',
          gameUrl: 'plinko.html',
          img: 'imgs/Glowing%20Golden%20Plinko%20Board.png'
        },
        {
          id: 'hilo',
          title: 'Hi-Lo',
          cats: 'casino,table,live',
          keywords: 'hilo hi lo cards higher lower andar bahar teen patti',
          gameUrl: 'hilo.html',
          img: 'imgs/Glowing%20Hi-Lo%20Casino%20Cards.png'
        },
        {
          id: 'thimbles',
          title: 'Thimbles',
          cats: 'casino,table',
          keywords: 'thimbles cups ball shell gold cup',
          gameUrl: 'thimbles.html',
          img: 'imgs/Golden%20Thimbles%20Casino%20Icon.png'
        }
      ];

      section.innerHTML = `
        <div class="flex items-center justify-between mb-3.5">
          <h1 class="text-[23px] font-extrabold text-white tracking-tight">Games</h1>
          <button type="button" id="spaGamesSearchToggle" aria-label="Search games" class="w-10 h-10 rounded-xl bg-[#252529] border border-white/10 shadow-sm flex items-center justify-center text-[#F3D37E] active:scale-95 transition cursor-pointer">
            <svg class="w-[19px] h-[19px]" fill="none" stroke="currentColor" stroke-width="2.1" viewBox="0 0 24 24">
              <circle cx="11" cy="11" r="7"/><line x1="20" y1="20" x2="16.2" y2="16.2" stroke-linecap="round"/>
            </svg>
          </button>
        </div>

        <div id="spaGamesSearchWrap" class="hidden mb-3.5">
          <div class="relative">
            <svg class="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
              <circle cx="11" cy="11" r="7"/><line x1="20" y1="20" x2="16.2" y2="16.2" stroke-linecap="round"/>
            </svg>
            <input type="search" id="spaGamesSearchInput" placeholder="Search Aviator, Colour Trading, Mines, Dice, Plinko..."
                   class="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[#252529] border border-white/10 text-xs font-semibold text-white placeholder-slate-400 focus:outline-none focus:border-[#E5B95C]">
          </div>
        </div>

        <div class="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1 mb-4" role="tablist" aria-label="Game categories">
          <button type="button" data-spa-cat="all" class="spa-cat-pill px-4 py-2 rounded-xl text-xs font-extrabold whitespace-nowrap bg-gradient-to-b from-[#F8E7A6] via-[#E7C671] to-[#C99C3E] text-[#261804] shadow-[0_3px_10px_rgba(229,185,92,0.28)] cursor-pointer transition">All Games</button>
          <button type="button" data-spa-cat="casino" class="spa-cat-pill px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap bg-[#252529] border border-white/10 text-slate-300 cursor-pointer transition">Casino</button>
          <button type="button" data-spa-cat="crash" class="spa-cat-pill px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap bg-[#252529] border border-white/10 text-slate-300 cursor-pointer transition">Crash</button>
          <button type="button" data-spa-cat="live" class="spa-cat-pill px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap bg-[#252529] border border-white/10 text-slate-300 cursor-pointer transition">Live</button>
          <button type="button" data-spa-cat="table" class="spa-cat-pill px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap bg-[#252529] border border-white/10 text-slate-300 cursor-pointer transition">Table</button>
        </div>

        <div id="spaGamesGrid" class="grid grid-cols-2 gap-3">
          ${gamesCatalog.map(g => `
            <div data-spa-game-card
                 data-id="${g.id}"
                 data-cats="${g.cats}"
                 data-keywords="${g.keywords}"
                 data-action="${g.action || ''}"
                 data-game-url="${g.gameUrl || ''}"
                 data-game-title="${esc(g.title)}"
                 role="button" tabindex="0"
                 class="group rounded-2xl relative overflow-hidden aspect-[17/20] bg-[#161618] shadow-[0_8px_20px_rgba(0,0,0,0.45)] border border-[#E5B95C]/25 active:scale-[0.97] transition cursor-pointer">
              <img src="${g.img}" alt="${esc(g.title)}" class="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" loading="lazy">
              <button type="button" data-spa-fav="${g.id}" aria-label="Favorite ${esc(g.title)}" class="absolute top-2.5 right-2.5 z-20 w-8 h-8 rounded-full bg-black/55 backdrop-blur-xs flex items-center justify-center text-white/85 hover:text-[#FACC15] cursor-pointer">
                <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>
              </button>
            </div>
          `).join('')}
        </div>
        <div id="spaGamesEmpty" class="hidden py-12 text-center text-xs font-semibold text-slate-400">No games matched your search.</div>
      `;

      let activeCat = 'all';
      const searchWrap = section.querySelector('#spaGamesSearchWrap');
      const searchInput = section.querySelector('#spaGamesSearchInput');
      const emptyMsg = section.querySelector('#spaGamesEmpty');

      function syncFavStars() {
        const favs = getFavSet();
        section.querySelectorAll('[data-spa-fav]').forEach(btn => {
          const isFav = favs.has(btn.dataset.spaFav);
          const svg = btn.querySelector('svg');
          if (svg) {
            svg.setAttribute('fill', isFav ? '#FACC15' : 'none');
            svg.setAttribute('stroke', isFav ? '#F59E0B' : 'currentColor');
          }
        });
      }

      function applyFilter() {
        const q = (searchInput.value || '').trim().toLowerCase();
        let shown = 0;
        section.querySelectorAll('[data-spa-game-card]').forEach(card => {
          const cats = (card.dataset.cats || '').split(',');
          const hay = (card.dataset.keywords || '') + ' ' + (card.dataset.gameTitle || '').toLowerCase();
          const catMatch = activeCat === 'all' || cats.includes(activeCat);
          const qMatch = !q || hay.includes(q);
          if (catMatch && qMatch) {
            card.classList.remove('hidden');
            shown++;
          } else {
            card.classList.add('hidden');
          }
        });
        emptyMsg.classList.toggle('hidden', shown > 0);
      }

      section.querySelector('#spaGamesSearchToggle').onclick = () => {
        searchWrap.classList.toggle('hidden');
        if (!searchWrap.classList.contains('hidden')) {
          searchInput.focus();
        } else {
          searchInput.value = '';
          applyFilter();
        }
      };

      searchInput.addEventListener('input', applyFilter);

      section.querySelectorAll('.spa-cat-pill').forEach(btn => {
        btn.onclick = () => {
          activeCat = btn.dataset.spaCat;
          section.querySelectorAll('.spa-cat-pill').forEach(b => {
            b.className = b === btn
              ? 'spa-cat-pill px-4 py-2 rounded-xl text-xs font-extrabold whitespace-nowrap bg-gradient-to-b from-[#F8E7A6] via-[#E7C671] to-[#C99C3E] text-[#261804] shadow-[0_3px_10px_rgba(229,185,92,0.28)] cursor-pointer transition'
              : 'spa-cat-pill px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap bg-[#252529] border border-white/10 text-slate-300 cursor-pointer transition';
          });
          applyFilter();
        };
      });

      section.querySelectorAll('[data-spa-fav]').forEach(btn => {
        btn.onclick = (e) => {
          e.stopPropagation();
          const id = btn.dataset.spaFav;
          const favs = getFavSet();
          if (favs.has(id)) favs.delete(id);
          else favs.add(id);
          saveFavSet(favs);
          syncFavStars();
        };
      });

      section.querySelectorAll('[data-spa-game-card]').forEach(card => {
        card.addEventListener('click', () => {
          const action = card.dataset.action;
          const gameUrl = card.dataset.gameUrl;
          const title = card.dataset.gameTitle;
          if (action === 'aviator-detail') {
            Router.navigate('aviator-detail');
          } else if (action === 'lucky-spin') {
            window.PrimebetAuth?.openLuckySpinModal();
          } else if (gameUrl) {
            Router.openGame(gameUrl, title);
          }
        });
      });

      section._onActivate = () => {
        syncFavStars();
      };
      syncFavStars();
      return section;
    },

    // -------------------------------------------------------------------------
    // 2. AVIATOR DETAIL PREVIEW SCREEN (Matches Phone 3 — 2-Step Entry!)
    // -------------------------------------------------------------------------
    'aviator-detail'() {
      const section = document.createElement('section');
      section.id = 'spaView-aviator-detail';
      section.className = 'spa-view px-4 pt-4 pb-8';
      section.tabIndex = -1;

      section.innerHTML = `
        <!-- Top Row: Back + Aviator + Hot Pill + Star -->
        <div class="flex items-center justify-between mb-3.5">
          <div class="flex items-center gap-2.5">
            <button type="button" id="spaAviatorBackBtn" aria-label="Back to Games" class="w-9 h-9 -ml-1 rounded-xl flex items-center justify-center text-white hover:bg-[#252529] active:scale-95 transition cursor-pointer">
              <svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2.3" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M19 12H5m6 6-6-6 6-6"/></svg>
            </button>
            <h1 class="text-[21px] font-extrabold text-white tracking-tight">Aviator</h1>
            <span class="px-2.5 py-0.5 rounded-full bg-rose-500/20 border border-rose-400/35 text-[11px] font-bold text-rose-300 flex items-center gap-1">
              ${SVG_ICONS.flame}<span>Hot</span>
            </span>
          </div>

          <button type="button" id="spaAviatorFavBtn" aria-label="Favorite Aviator" class="w-9 h-9 rounded-xl flex items-center justify-center text-[#F3D37E] active:scale-95 transition cursor-pointer">
            <svg class="w-6 h-6" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>
          </button>
        </div>

        <!-- Crimson 3D Plane Showcase Card -->
        <div class="rounded-[24px] p-5 pb-6 relative overflow-hidden bg-gradient-to-br from-[#35040C] via-[#6D0B1C] to-[#240207] shadow-[0_14px_34px_rgba(109,11,28,0.3)] text-center">
          <div class="absolute inset-0 bg-[radial-gradient(circle_at_55%_32%,rgba(255,46,84,0.42),transparent_62%)] pointer-events-none"></div>

          <div class="relative z-10 flex justify-end mb-1">
            <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/35 border border-white/15 backdrop-blur-md text-[11px] font-bold text-white">
              <span class="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
              <span id="spaAviatorDetailMult">Live 1.00x</span>
            </span>
          </div>

          <div class="relative z-10 mx-auto w-full max-w-[260px] h-[126px] flex items-center justify-center">
            <svg viewBox="0 0 260 130" class="w-full h-full drop-shadow-[0_14px_20px_rgba(0,0,0,0.55)]" fill="none">
              <path d="M16 116 Q 108 94, 224 22" stroke="#FF4D6D" stroke-width="3.5" stroke-linecap="round" opacity="0.85"/>
              <g transform="translate(46, 18) rotate(-17)">
                <polygon points="56,36 118,4 136,11 86,42" fill="#9F0B27"/>
                <path d="M8,48 C44,38 104,33 150,38 C164,40 170,47 164,54 C158,61 138,64 110,64 L18,57 Z" fill="#FF1E48"/>
                <path d="M74,38 C88,26 110,26 120,38 Z" fill="#FFE4E9"/>
                <circle cx="56" cy="48" r="3.2" fill="#FFF"/>
                <circle cx="74" cy="47" r="3.2" fill="#FFF"/>
                <circle cx="92" cy="46" r="3.2" fill="#FFF"/>
                <circle cx="110" cy="45.5" r="3.2" fill="#FFF"/>
                <polygon points="54,54 116,80 136,73 90,50" fill="#FF6B8B"/>
                <polygon points="10,48 0,26 22,34 28,46" fill="#D81138"/>
                <ellipse cx="168" cy="46" rx="4.5" ry="24" fill="#FFD1DC" opacity="0.72"/>
              </g>
            </svg>
          </div>

          <h2 class="relative z-10 text-[30px] font-black italic tracking-tight text-white leading-none mt-1">Aviator</h2>
          <p class="relative z-10 text-[12.5px] font-medium text-rose-100/85 leading-relaxed max-w-[280px] mx-auto mt-2.5">
            A crash game where the multiplier increases as the plane flies. Cash out before it flies away!
          </p>

          <!-- Second Click -> Launches Live Aviator Inside Full-Screen Game Stage! -->
          <button type="button" id="spaPlayAviatorNowBtn"
                  class="relative z-10 mt-5 w-full max-w-[235px] mx-auto py-3 px-6 rounded-2xl bg-gradient-to-b from-[#FFE252] via-[#FACC15] to-[#EAA308] text-[#111827] font-extrabold text-[14.5px] shadow-[0_8px_20px_rgba(250,204,21,0.38)] flex items-center justify-center gap-2 active:scale-[0.98] transition cursor-pointer">
            <span>Play Now</span>
            <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M5 12h14m-5-5 5 5-5 5"/></svg>
          </button>
        </div>

        <!-- 3-Column Stats Strip -->
        <div class="mt-3.5 bg-[#252529] rounded-2xl border border-white/10 shadow-sm py-3.5 px-2 grid grid-cols-3 divide-x divide-white/10 text-center">
          <div>
            <div class="text-[11px] font-semibold text-slate-400">RTP</div>
            <div class="text-[16px] font-extrabold text-[#F3D37E] mt-0.5">97%</div>
          </div>
          <div>
            <div class="text-[11px] font-semibold text-slate-400">Min Bet</div>
            <div class="text-[16px] font-extrabold text-white mt-0.5">₹10</div>
          </div>
          <div>
            <div class="text-[11px] font-semibold text-slate-400">Max Bet</div>
            <div class="text-[16px] font-extrabold text-white mt-0.5">₹50,000</div>
          </div>
        </div>

        <!-- Similar Games -->
        <div class="mt-5">
          <div class="flex items-center justify-between mb-3">
            <h3 class="text-[16.5px] font-extrabold text-white tracking-tight">Similar Games</h3>
            <button type="button" id="spaSimilarViewAllBtn" class="text-xs font-bold text-[#E6C36C] flex items-center gap-1 cursor-pointer">
              <span>View All</span><span>&rarr;</span>
            </button>
          </div>

          <div class="grid grid-cols-3 gap-2.5">
            <button type="button" data-sim-url="mines.html" data-sim-title="Mines" class="rounded-2xl p-2.5 h-[98px] bg-gradient-to-br from-[#13233F] via-[#1C355E] to-[#0B1528] shadow-md flex flex-col justify-between items-center text-center active:scale-95 transition cursor-pointer">
              <svg aria-hidden="true" class="w-11 h-11 mt-0.5 pointer-events-none" viewBox="0 0 64 64" fill="none">
                <circle cx="29" cy="36" r="16" fill="#1E293B" stroke="#64748B" stroke-width="1.5"/>
                <ellipse cx="23" cy="30" rx="4.5" ry="2.8" transform="rotate(-25 23 30)" fill="#CBD5E1" opacity="0.45"/>
                <path d="M39 22 Q45 14 51 17" stroke="#F59E0B" stroke-width="2.4" stroke-linecap="round"/>
                <polygon points="51,10 52.8,15 58,16.8 52.8,18.6 51,23.6 49.2,18.6 44,16.8 49.2,15" fill="#FDE047"/>
              </svg>
              <span class="text-xs font-extrabold text-white">Mines</span>
            </button>
            <button type="button" data-sim-url="plinko.html" data-sim-title="Plinko" class="rounded-2xl p-2.5 h-[98px] bg-gradient-to-br from-[#1E1442] via-[#311E69] to-[#110A29] shadow-md flex flex-col justify-between items-center text-center active:scale-95 transition cursor-pointer">
              <svg aria-hidden="true" class="w-11 h-11 mt-0.5 pointer-events-none" viewBox="0 0 64 64" fill="none">
                <circle cx="32" cy="14" r="7.5" fill="#EC4899"/>
                <circle cx="30" cy="12" r="2.2" fill="#FBCFE8"/>
                <circle cx="32" cy="28" r="2.2" fill="#E2E8F0"/>
                <circle cx="22" cy="39" r="2.2" fill="#E2E8F0"/><circle cx="42" cy="39" r="2.2" fill="#E2E8F0"/>
                <rect x="12" y="48" width="12" height="5" rx="2" fill="#22C55E"/>
                <rect x="26" y="48" width="12" height="5" rx="2" fill="#F59E0B"/>
                <rect x="40" y="48" width="12" height="5" rx="2" fill="#EF4444"/>
              </svg>
              <span class="text-xs font-extrabold text-white">Plinko</span>
            </button>
            <button type="button" data-sim-url="colour-trading.html" data-sim-title="Colour Trading" class="rounded-2xl p-2.5 h-[98px] bg-gradient-to-br from-[#2B124C] via-[#522081] to-[#190830] shadow-md flex flex-col justify-between items-center text-center active:scale-95 transition cursor-pointer">
              <svg aria-hidden="true" class="w-11 h-11 mt-0.5 pointer-events-none" viewBox="0 0 64 64" fill="none">
                <polygon points="32,8 46,15 32,22 18,15" fill="#F87171"/>
                <polygon points="18,15 32,22 32,36 18,29" fill="#EF4444"/>
                <polygon points="46,15 32,22 32,36 46,29" fill="#B91C1C"/>
                <polygon points="20,28 32,34 20,40 8,34" fill="#4ADE80"/>
                <polygon points="8,34 20,40 20,52 8,46" fill="#16A34A"/>
                <polygon points="44,28 56,34 44,40 32,34" fill="#60A5FA"/>
                <polygon points="32,34 44,40 44,52 32,46" fill="#2563EB"/>
              </svg>
              <span class="text-xs font-extrabold text-white">Colour</span>
            </button>
          </div>
        </div>
      `;

      const favBtn = section.querySelector('#spaAviatorFavBtn');
      function syncFav() {
        const isFav = getFavSet().has('aviator');
        const svg = favBtn.querySelector('svg');
        svg.setAttribute('fill', isFav ? '#FACC15' : 'none');
      }

      favBtn.onclick = () => {
        const favs = getFavSet();
        if (favs.has('aviator')) favs.delete('aviator');
        else favs.add('aviator');
        saveFavSet(favs);
        syncFav();
      };

      section.querySelector('#spaAviatorBackBtn').onclick = () => Router.back('games');
      section.querySelector('#spaSimilarViewAllBtn').onclick = () => Router.back('games');
      section.querySelector('#spaPlayAviatorNowBtn').onclick = () => Router.openGame('aviator.html', 'Aviator');
      section.querySelectorAll('[data-sim-url]').forEach(btn => {
        btn.onclick = () => Router.openGame(btn.dataset.simUrl, btn.dataset.simTitle);
      });

      const multEl = section.querySelector('#spaAviatorDetailMult');
      setInterval(() => {
        const heroVal = document.getElementById('mobileAviatorLiveVal');
        if (heroVal && multEl) {
          multEl.textContent = 'Live ' + heroVal.textContent;
        }
      }, 400);

      section._onActivate = () => syncFav();
      syncFav();
      return section;
    },

    // -------------------------------------------------------------------------
    // 3. WALLET VIEW + FULL-PAGE SUB-VIEWS (NO BOTTOM SHEETS!)
    // -------------------------------------------------------------------------
    wallet() {
      const section = document.createElement('section');
      section.id = 'spaView-wallet';
      section.className = 'spa-view px-4 pt-4 pb-8';
      section.tabIndex = -1;

      section.innerHTML = `<div id="spaWalletContent"></div>`;
      const host = section.querySelector('#spaWalletContent');

      async function fetchWalletEverything() {
        try {
          const [infoRes, reqRes, txRes] = await Promise.all([
            fetch(`${API_BASE}/api/wallet/info`, { credentials: 'include', cache: 'no-store' }),
            fetch(`${API_BASE}/api/wallet/requests`, { credentials: 'include', cache: 'no-store' }),
            fetch(`${API_BASE}/api/wallet/transactions`, { credentials: 'include', cache: 'no-store' })
          ]);
          if (infoRes.ok) {
            const d = await infoRes.json();
            if (d.ok) {
              walletState.info = d;
              window.PrimebetAuth?.updateBalance(d.balance);
            }
          }
          if (reqRes.ok) {
            const d = await reqRes.json();
            if (d.ok) {
              walletState.deposits = d.deposits || [];
              walletState.withdrawals = d.withdrawals || [];
            }
          }
          if (txRes.ok) {
            const d = await txRes.json();
            if (d.ok) walletState.ledger = d.transactions || [];
          }
        } catch (e) {}
      }

      function renderWalletSubView(sub = 'overview', alertMsg = null, isErr = false) {
        walletState.sub = sub;
        const bal = window.PrimebetAuth?.balance ?? (walletState.info?.balance || 0);
        const hidden = window.PrimebetAuth?.isBalanceHidden?.() || false;
        const balStr = hidden ? '••••••' : formatINR(bal);
        const alertHtml = alertMsg
          ? `<div class="mb-4 p-3.5 rounded-2xl text-xs font-bold border ${isErr ? 'bg-rose-500/15 text-rose-300 border-rose-400/35' : 'bg-emerald-500/15 text-emerald-300 border-emerald-400/35'}">${esc(alertMsg)}</div>`
          : '';

        if (sub === 'deposit') {
          const upiId = walletState.info?.upiId || 'primebet99@upi';
          const upiName = walletState.info?.upiName || 'PRIMEBET99';
          const minD = walletState.info?.minDeposit || 100;
          const maxD = walletState.info?.maxDeposit || 100000;
          const defaultAmt = 500;
          const qrUrl = 'https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=' +
            encodeURIComponent(`upi://pay?pa=${upiId}&pn=${encodeURIComponent(upiName)}&am=${defaultAmt}&cu=INR`);

          host.innerHTML = `
            <div class="flex items-center gap-2.5 mb-4">
              <button type="button" data-wal-back class="w-9 h-9 -ml-1 rounded-xl bg-[#252529] border border-white/10 flex items-center justify-center text-white active:scale-95 transition cursor-pointer">
                <svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2.3" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M19 12H5m6 6-6-6 6-6"/></svg>
              </button>
              <div>
                <h1 class="text-[20px] font-extrabold text-white leading-tight">Deposit Funds</h1>
                <p class="text-[11px] text-slate-400">Instant UPI QR &amp; UTR verification</p>
              </div>
            </div>
            ${alertHtml}

            <div class="bg-[#252529] border border-white/10 rounded-3xl p-4 shadow-sm space-y-4">
              <div class="bg-[#1B1B1E] border border-[#E5B95C]/30 rounded-2xl p-3.5 flex flex-col items-center text-center">
                <div class="bg-white p-2 rounded-xl border border-[#E5B95C]/40 shadow-xs mb-2.5">
                  <img id="spaDepositQrImg" src="${qrUrl}" alt="UPI QR Code" class="w-36 h-36 rounded-lg object-contain">
                </div>
                <div class="text-[10.5px] font-bold text-slate-400 uppercase tracking-wider">Official Merchant UPI ID</div>
                <div class="mt-1 flex items-center gap-2 bg-[#252529] border border-white/10 rounded-xl px-3 py-1.5">
                  <span class="font-mono font-extrabold text-xs text-[#F3D37E]">${esc(upiId)}</span>
                  <button type="button" id="spaCopyUpiBtn" class="px-2 py-0.5 rounded-md bg-[#E5B95C]/20 text-[#F3D37E] font-bold text-[10px] cursor-pointer">Copy</button>
                </div>
              </div>

              <form id="spaDepositForm" class="space-y-3.5">
                <div>
                  <label class="block text-xs font-bold text-slate-300 mb-1.5">Deposit Amount (₹)</label>
                  <input type="number" id="spaDepAmount" required min="${minD}" max="${maxD}" value="${defaultAmt}"
                         class="w-full px-3.5 py-2.5 rounded-xl bg-[#1B1B1E] border border-white/10 text-white font-extrabold text-sm focus:outline-none focus:border-[#E5B95C]">
                  <div class="grid grid-cols-4 gap-2 mt-2">
                    ${[100, 500, 1000, 5000].map(a => `<button type="button" data-dep-preset="${a}" class="py-1.5 rounded-xl bg-[#1B1B1E] hover:bg-[#2D2D33] border border-white/10 text-xs font-bold text-[#F3D37E] cursor-pointer">₹${a.toLocaleString('en-IN')}</button>`).join('')}
                  </div>
                  <p class="text-[10.5px] text-slate-400 mt-1">Min: ₹${minD.toLocaleString('en-IN')} • Max: ₹${maxD.toLocaleString('en-IN')}</p>
                </div>

                <div>
                  <label class="block text-xs font-bold text-slate-300 mb-1.5">12-Digit UPI Reference / UTR Number</label>
                  <input type="text" id="spaDepUtr" required minlength="6" maxlength="32" placeholder="Enter 12-digit UTR after payment"
                         class="w-full px-3.5 py-2.5 rounded-xl bg-[#1B1B1E] border border-white/10 text-white font-mono text-xs focus:outline-none focus:border-[#E5B95C]">
                </div>

                <button type="submit" id="spaDepSubmit" class="w-full py-3.5 rounded-2xl bg-gradient-to-b from-[#F8E7A6] via-[#E7C671] to-[#C99C3E] text-[#261804] font-extrabold text-xs shadow-[0_6px_16px_rgba(0,0,0,0.35)] cursor-pointer">
                  Submit Deposit Request &rarr;
                </button>
              </form>
            </div>
          `;

          const amtIn = host.querySelector('#spaDepAmount');
          const qrImg = host.querySelector('#spaDepositQrImg');
          const refreshQr = () => {
            const v = Number(amtIn.value) || 500;
            qrImg.src = 'https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=' +
              encodeURIComponent(`upi://pay?pa=${upiId}&pn=${encodeURIComponent(upiName)}&am=${v}&cu=INR`);
          };
          amtIn.addEventListener('input', refreshQr);
          host.querySelectorAll('[data-dep-preset]').forEach(b => {
            b.onclick = () => { amtIn.value = b.dataset.depPreset; refreshQr(); };
          });
          host.querySelector('#spaCopyUpiBtn').onclick = () => {
            navigator.clipboard?.writeText(upiId);
            host.querySelector('#spaCopyUpiBtn').textContent = 'Copied!';
          };
          host.querySelector('#spaDepositForm').onsubmit = async (e) => {
            e.preventDefault();
            const btn = host.querySelector('#spaDepSubmit');
            btn.disabled = true;
            btn.textContent = 'Submitting...';
            try {
              const res = await fetch(`${API_BASE}/api/wallet/deposit`, {
                method: 'POST',
                credentials: 'include',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  amount: Number(amtIn.value),
                  utr: host.querySelector('#spaDepUtr').value.trim()
                })
              });
              const data = await res.json();
              await fetchWalletEverything();
              if (data.ok) {
                Router.navigate('wallet', { sub: 'overview', msg: `Deposit request #${data.deposit.id} submitted! Admin will verify shortly.` }, { direction: 'backward' });
              } else {
                renderWalletSubView('deposit', data.error || 'Deposit failed.', true);
              }
            } catch (_) {
              renderWalletSubView('deposit', 'Network error submitting deposit.', true);
            }
          };
          bindWalletBack();
          return;
        }

        if (sub === 'withdraw') {
          const minW = walletState.info?.minWithdrawal || 200;
          const maxW = walletState.info?.maxWithdrawal || 50000;
          let savedPayout = localStorage.getItem(getUserStorageKey('saved_upi')) || '';
          if (!savedPayout) {
            try {
              const bank = JSON.parse(localStorage.getItem(getUserStorageKey('saved_bank')) || 'null');
              if (bank?.acc && bank?.ifsc) savedPayout = `${bank.bank || 'BANK'}:${bank.acc}@${bank.ifsc}`;
            } catch (_) {}
          }

          host.innerHTML = `
            <div class="flex items-center gap-2.5 mb-4">
              <button type="button" data-wal-back class="w-9 h-9 -ml-1 rounded-xl bg-[#252529] border border-white/10 flex items-center justify-center text-white active:scale-95 transition cursor-pointer">
                <svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2.3" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M19 12H5m6 6-6-6 6-6"/></svg>
              </button>
              <div>
                <h1 class="text-[20px] font-extrabold text-white leading-tight">Withdraw Winnings</h1>
                <p class="text-[11px] text-slate-400">Direct payout to your UPI or Bank account</p>
              </div>
            </div>
            ${alertHtml}

            <div class="bg-[#252529] border border-white/10 rounded-3xl p-4 shadow-sm space-y-4">
              <div class="p-4 rounded-2xl bg-gradient-to-r from-[#2A2416] via-[#28231A] to-[#382E16] border border-[#E5B95C]/35 flex items-center justify-between">
                <div>
                  <span class="text-[11px] font-black text-[#F3D37E] uppercase tracking-wider block">Withdrawable Balance</span>
                  <span class="text-xs font-medium text-slate-400">Instant UPI &amp; IMPS</span>
                </div>
                <span class="text-[22px] font-black text-[#FFF4CC] tabular-nums">₹${formatINR(bal)}</span>
              </div>

              <form id="spaWithdrawForm" class="space-y-3.5">
                <div>
                  <label class="block text-xs font-bold text-slate-300 mb-1.5">Withdrawal Amount (₹)</label>
                  <input type="number" id="spaWithAmount" required min="${minW}" max="${maxW}" placeholder="Enter amount (min ₹${minW})"
                         class="w-full px-3.5 py-2.5 rounded-xl bg-[#1B1B1E] border border-white/10 text-white font-extrabold text-sm focus:outline-none focus:border-[#E5B95C]">
                  <p class="text-[10.5px] text-slate-400 mt-1">Min: ₹${minW.toLocaleString('en-IN')} • Max: ₹${maxW.toLocaleString('en-IN')}</p>
                </div>

                <div>
                  <label class="block text-xs font-bold text-slate-300 mb-1.5">Receiving UPI ID or Bank Details</label>
                  <input type="text" id="spaWithUpi" required value="${esc(savedPayout)}" placeholder="yourname@okaxis"
                         class="w-full px-3.5 py-2.5 rounded-xl bg-[#1B1B1E] border border-white/10 text-white text-xs font-semibold focus:outline-none focus:border-[#E5B95C]">
                </div>

                <button type="submit" id="spaWithSubmit" class="w-full py-3.5 rounded-2xl bg-gradient-to-b from-[#F8E7A6] via-[#E7C671] to-[#C99C3E] text-[#261804] font-extrabold text-xs shadow-[0_6px_16px_rgba(0,0,0,0.35)] cursor-pointer">
                  Submit Withdrawal Request &rarr;
                </button>
              </form>
            </div>
          `;

          host.querySelector('#spaWithdrawForm').onsubmit = async (e) => {
            e.preventDefault();
            const btn = host.querySelector('#spaWithSubmit');
            btn.disabled = true;
            btn.textContent = 'Submitting...';
            const amount = Number(host.querySelector('#spaWithAmount').value);
            const upiId = host.querySelector('#spaWithUpi').value.trim();
            try {
              const res = await fetch(`${API_BASE}/api/wallet/withdraw`, {
                method: 'POST',
                credentials: 'include',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ amount, upiId })
              });
              const data = await res.json();
              await fetchWalletEverything();
              if (data.ok) {
                localStorage.setItem(getUserStorageKey('saved_upi'), upiId);
                Router.navigate('wallet', { sub: 'overview', msg: `Withdrawal #${data.withdrawal.id} for ₹${amount.toLocaleString('en-IN')} submitted!` }, { direction: 'backward' });
              } else {
                renderWalletSubView('withdraw', data.error || 'Withdrawal failed.', true);
              }
            } catch (_) {
              renderWalletSubView('withdraw', 'Network error submitting withdrawal.', true);
            }
          };
          bindWalletBack();
          return;
        }

        if (sub === 'bank') {
          let bank = {};
          try { bank = JSON.parse(localStorage.getItem(getUserStorageKey('saved_bank')) || '{}') || {}; } catch (_) {}
          host.innerHTML = `
            <div class="flex items-center gap-2.5 mb-4">
              <button type="button" data-wal-back class="w-9 h-9 -ml-1 rounded-xl bg-[#252529] border border-white/10 flex items-center justify-center text-white active:scale-95 transition cursor-pointer">
                <svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2.3" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M19 12H5m6 6-6-6 6-6"/></svg>
              </button>
              <div>
                <h1 class="text-[20px] font-extrabold text-white leading-tight">Bank Details</h1>
                <p class="text-[11px] text-slate-400">Save your verified bank account for IMPS/NEFT</p>
              </div>
            </div>
            <form id="spaBankForm" class="bg-[#252529] border border-white/10 rounded-3xl p-4 shadow-sm space-y-3.5">
              <div>
                <label class="block text-xs font-bold text-slate-300 mb-1">Account Holder Name</label>
                <input type="text" id="spaBankHolder" required value="${esc(bank.holder || window.PrimebetAuth?.user?.name || '')}" class="w-full px-3.5 py-2.5 rounded-xl bg-[#1B1B1E] border border-white/10 text-xs font-semibold text-white">
              </div>
              <div>
                <label class="block text-xs font-bold text-slate-300 mb-1">Bank Name</label>
                <input type="text" id="spaBankName" required value="${esc(bank.bank || '')}" placeholder="e.g. HDFC Bank, SBI, ICICI" class="w-full px-3.5 py-2.5 rounded-xl bg-[#1B1B1E] border border-white/10 text-xs font-semibold text-white">
              </div>
              <div>
                <label class="block text-xs font-bold text-slate-300 mb-1">Account Number</label>
                <input type="text" id="spaBankAcc" required value="${esc(bank.acc || '')}" placeholder="Enter bank account number" class="w-full px-3.5 py-2.5 rounded-xl bg-[#1B1B1E] border border-white/10 font-mono text-xs text-white">
              </div>
              <div>
                <label class="block text-xs font-bold text-slate-300 mb-1">IFSC Code</label>
                <input type="text" id="spaBankIfsc" required value="${esc(bank.ifsc || '')}" placeholder="e.g. HDFC0001234" class="w-full px-3.5 py-2.5 rounded-xl bg-[#1B1B1E] border border-white/10 font-mono uppercase text-xs text-white">
              </div>
              <button type="submit" class="w-full py-3.5 rounded-2xl bg-gradient-to-b from-[#F8E7A6] via-[#E7C671] to-[#C99C3E] text-[#261804] font-extrabold text-xs shadow-sm cursor-pointer">Save Bank Account</button>
            </form>
          `;
          host.querySelector('#spaBankForm').onsubmit = (e) => {
            e.preventDefault();
            const payload = {
              holder: host.querySelector('#spaBankHolder').value.trim(),
              bank: host.querySelector('#spaBankName').value.trim(),
              acc: host.querySelector('#spaBankAcc').value.trim(),
              ifsc: host.querySelector('#spaBankIfsc').value.trim().toUpperCase()
            };
            localStorage.setItem(getUserStorageKey('saved_bank'), JSON.stringify(payload));
            Router.navigate('wallet', { sub: 'overview', msg: `Bank details (${payload.bank}) saved!` }, { direction: 'backward' });
          };
          bindWalletBack();
          return;
        }

        if (sub === 'upi') {
          const savedUpi = localStorage.getItem(getUserStorageKey('saved_upi')) || '';
          host.innerHTML = `
            <div class="flex items-center gap-2.5 mb-4">
              <button type="button" data-wal-back class="w-9 h-9 -ml-1 rounded-xl bg-[#252529] border border-white/10 flex items-center justify-center text-white active:scale-95 transition cursor-pointer">
                <svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2.3" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M19 12H5m6 6-6-6 6-6"/></svg>
              </button>
              <div>
                <h1 class="text-[20px] font-extrabold text-white leading-tight">Add / Update UPI</h1>
                <p class="text-[11px] text-slate-400">Default UPI ID for fast 1-tap withdrawals</p>
              </div>
            </div>
            <form id="spaUpiForm" class="bg-[#252529] border border-white/10 rounded-3xl p-4 shadow-sm space-y-3.5">
              <div>
                <label class="block text-xs font-bold text-slate-300 mb-1.5">Your UPI ID (GPay / PhonePe / Paytm)</label>
                <input type="text" id="spaUpiVal" required value="${esc(savedUpi)}" placeholder="example@okicici" class="w-full px-3.5 py-2.5 rounded-xl bg-[#1B1B1E] border border-white/10 text-xs font-semibold text-white">
              </div>
              <button type="submit" class="w-full py-3.5 rounded-2xl bg-gradient-to-b from-[#F8E7A6] via-[#E7C671] to-[#C99C3E] text-[#261804] font-extrabold text-xs shadow-sm cursor-pointer">Save Default UPI ID</button>
            </form>
          `;
          host.querySelector('#spaUpiForm').onsubmit = (e) => {
            e.preventDefault();
            const v = host.querySelector('#spaUpiVal').value.trim();
            if (!v.includes('@')) {
              renderWalletSubView('upi', 'Please enter a valid UPI ID containing @.', true);
              return;
            }
            localStorage.setItem(getUserStorageKey('saved_upi'), v);
            Router.navigate('wallet', { sub: 'overview', msg: `Default UPI ID (${v}) saved!` }, { direction: 'backward' });
          };
          bindWalletBack();
          return;
        }

        if (sub === 'limits') {
          const minD = walletState.info?.minDeposit || 100;
          const maxD = walletState.info?.maxDeposit || 100000;
          const minW = walletState.info?.minWithdrawal || 200;
          const maxW = walletState.info?.maxWithdrawal || 50000;
          host.innerHTML = `
            <div class="flex items-center gap-2.5 mb-4">
              <button type="button" data-wal-back class="w-9 h-9 -ml-1 rounded-xl bg-[#252529] border border-white/10 flex items-center justify-center text-white active:scale-95 transition cursor-pointer">
                <svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2.3" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M19 12H5m6 6-6-6 6-6"/></svg>
              </button>
              <h1 class="text-[20px] font-extrabold text-white">Transaction Limits</h1>
            </div>
            <div class="bg-[#252529] border border-white/10 rounded-3xl p-4 shadow-sm space-y-3">
              <div class="flex items-center justify-between p-3 rounded-2xl bg-[#1B1B1E] border border-white/10"><span class="text-xs font-semibold text-slate-400">Minimum Deposit</span><span class="text-xs font-extrabold text-[#F3D37E]">₹${minD.toLocaleString('en-IN')}</span></div>
              <div class="flex items-center justify-between p-3 rounded-2xl bg-[#1B1B1E] border border-white/10"><span class="text-xs font-semibold text-slate-400">Maximum Deposit</span><span class="text-xs font-extrabold text-[#F3D37E]">₹${maxD.toLocaleString('en-IN')}</span></div>
              <div class="flex items-center justify-between p-3 rounded-2xl bg-[#1B1B1E] border border-white/10"><span class="text-xs font-semibold text-slate-400">Minimum Withdrawal</span><span class="text-xs font-extrabold text-[#F3D37E]">₹${minW.toLocaleString('en-IN')}</span></div>
              <div class="flex items-center justify-between p-3 rounded-2xl bg-[#1B1B1E] border border-white/10"><span class="text-xs font-semibold text-slate-400">Maximum Withdrawal</span><span class="text-xs font-extrabold text-[#F3D37E]">₹${maxW.toLocaleString('en-IN')}</span></div>
              <div class="p-3 rounded-2xl bg-emerald-500/15 border border-emerald-400/30 text-[11px] font-semibold text-emerald-300">0% platform fee on all UPI &amp; Bank withdrawals.</div>
            </div>
          `;
          bindWalletBack();
          return;
        }

        if (sub === 'transactions') {
          const allItems = buildUnifiedTxList();
          const filtered = walletState.txFilter === 'all'
            ? allItems
            : allItems.filter(i => i.kind === walletState.txFilter);

          host.innerHTML = `
            <div class="flex items-center gap-2.5 mb-4">
              <button type="button" data-wal-back class="w-9 h-9 -ml-1 rounded-xl bg-[#252529] border border-white/10 flex items-center justify-center text-white active:scale-95 transition cursor-pointer">
                <svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2.3" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M19 12H5m6 6-6-6 6-6"/></svg>
              </button>
              <h1 class="text-[20px] font-extrabold text-white">Transaction History</h1>
            </div>
            <div class="grid grid-cols-3 gap-1.5 bg-[#252529] border border-white/10 p-1 rounded-2xl mb-3.5 text-xs font-bold">
              ${['all', 'deposits', 'withdrawals'].map(f => `
                <button type="button" data-tx-filter="${f}" class="py-2 rounded-xl capitalize transition active:scale-95 ${walletState.txFilter === f ? 'bg-gradient-to-b from-[#F8E7A6] via-[#E7C671] to-[#C99C3E] text-[#261804] font-black shadow-xs' : 'text-slate-400 hover:text-white'} cursor-pointer">${f}</button>
              `).join('')}
            </div>
            <div class="space-y-2.5">
              ${filtered.length === 0
                ? `<div class="bg-[#252529] border border-white/10 rounded-2xl p-8 text-center text-xs font-semibold text-slate-400">No ${walletState.txFilter} records yet.</div>`
                : filtered.map(renderTxCardHtml).join('')}
            </div>
          `;
          host.querySelectorAll('[data-tx-filter]').forEach(btn => {
            btn.onclick = () => {
              walletState.txFilter = btn.dataset.txFilter;
              renderWalletSubView('transactions');
            };
          });
          bindWalletBack();
          return;
        }

        // DEFAULT: WALLET OVERVIEW (Dark Charcoal & Champagne Gold Theme)
        const unified = buildUnifiedTxList();
        host.innerHTML = `
          <!-- Header Bar -->
          <div class="flex items-center justify-between mb-4">
            <div>
              <h1 class="text-[24px] font-black text-white tracking-tight leading-tight">My Wallet</h1>
              <p class="text-[11.5px] font-medium text-slate-400">Fast UPI deposits &amp; 0% fee payouts</p>
            </div>
            <div class="flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/30 text-[11px] font-black text-emerald-300">
              <span class="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
              <span>Instant UPI</span>
            </div>
          </div>
          ${alertHtml}

          <!-- Dark & Golden Luxury VIP Balance Card -->
          <section class="rounded-[24px] p-5 relative overflow-hidden bg-gradient-to-br from-[#2A2A2F] via-[#262218] to-[#3A2E14] border border-[#E5B95C]/40 shadow-[0_12px_30px_rgba(0,0,0,0.45)]">
            <!-- Radiant Shimmer Accents -->
            <div class="pointer-events-none absolute -right-6 -bottom-8 w-44 h-44 rounded-full bg-gradient-to-tr from-[#E5B95C]/20 via-[#C89B3C]/10 to-transparent blur-xl"></div>

            <!-- Card Top: VIP Chip & Balance Eye Toggle -->
            <div class="relative z-10 flex items-center justify-between gap-2">
              <div class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#E5B95C]/15 border border-[#E5B95C]/35 text-[10.5px] font-black text-[#F3D37E] tracking-wider uppercase">
                <svg class="w-3.5 h-3.5 text-[#F3D37E]" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M5 16L3 5l5.5 5L12 4l3.5 6L21 5l-2 11H5m14 3c0 .6-.4 1-1 1H6c-.6 0-1-.4-1-1v-1h14v1z"/>
                </svg>
                <span>Prime Pass</span>
              </div>
              <button type="button" id="spaWalletEyeBtn" aria-label="Toggle balance visibility" class="w-8 h-8 rounded-full bg-[#1B1B1E] hover:bg-[#2F2F35] border border-white/10 flex items-center justify-center text-[#F3D37E] active:scale-90 transition cursor-pointer">
                <svg class="w-4 h-4 pointer-events-none" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7-11-7-11-7z"/><circle cx="12" cy="12" r="3"/></svg>
              </button>
            </div>

            <!-- Card Middle: Balance Text & Numbers -->
            <div class="relative z-10 mt-3.5">
              <div class="text-[11.5px] font-bold text-[#D6C59A] uppercase tracking-wider">Total Available Balance</div>
              <div class="text-[34px] font-black tracking-tight text-[#FFF4CC] tabular-nums leading-none mt-1">
                <span class="text-[#E6C36C] font-extrabold mr-0.5">₹</span><span class="primebet-balance">${balStr}</span>
              </div>
              <div class="mt-2.5 flex items-center gap-2 text-[11px] font-bold text-slate-300">
                <span class="inline-flex items-center gap-1 text-emerald-300 bg-emerald-500/15 px-2 py-0.5 rounded-md">
                  <svg class="w-3 h-3 text-emerald-400" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7"/></svg>
                  <span>100% Secure &amp; Verified</span>
                </span>
                <span>•</span>
                <span>0% Fee Payouts</span>
              </div>
            </div>

            <!-- Card Bottom: Ergonomic Deposit & Withdraw Buttons -->
            <div class="relative z-10 grid grid-cols-2 gap-3 mt-4.5 pt-3.5 border-t border-white/10">
              <button type="button" data-wal-go="deposit" class="py-3 px-4 rounded-xl bg-gradient-to-b from-[#F8E7A6] via-[#E7C671] to-[#C99C3E] text-[#261804] font-black text-[13.5px] shadow-[0_5px_16px_rgba(0,0,0,0.38)] flex items-center justify-center gap-2 active:scale-95 transition cursor-pointer">
                <div class="w-5 h-5 rounded-full bg-[#261804] text-[#F8E7A6] flex items-center justify-center text-xs font-black leading-none shrink-0">+</div>
                <span>Deposit</span>
              </button>
              <button type="button" data-wal-go="withdraw" class="py-3 px-4 rounded-xl bg-[#1B1B1E] hover:bg-[#2A2A2F] border border-white/15 text-white font-extrabold text-[13.5px] flex items-center justify-center gap-2 active:scale-95 transition cursor-pointer">
                <div class="w-5 h-5 rounded-full bg-white/10 border border-white/10 text-[#F3D37E] flex items-center justify-center shrink-0">
                  <svg class="w-3 h-3" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M7 17L17 7m0 0H9m8 0v8"/></svg>
                </div>
                <span>Withdraw</span>
              </button>
            </div>
          </section>

          <!-- 4 Quick-Action Tiles -->
          <section class="grid grid-cols-4 gap-2.5 mt-4">
            <!-- 1. Transactions -->
            <button type="button" data-wal-go="transactions" class="group bg-[#252529] border border-white/10 hover:border-[#E5B95C]/45 rounded-[20px] p-2.5 flex flex-col items-center justify-center gap-2 active:scale-95 transition cursor-pointer">
              <div class="w-11 h-11 rounded-2xl bg-indigo-500/15 border border-indigo-400/30 text-indigo-300 flex items-center justify-center group-hover:scale-105 transition-transform">
                <svg class="w-5 h-5 pointer-events-none" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01m-.01 4h.01"/></svg>
              </div>
              <span class="text-[11px] font-extrabold text-slate-200 text-center leading-tight">History</span>
            </button>

            <!-- 2. Bank Details -->
            <button type="button" data-wal-go="bank" class="group bg-[#252529] border border-white/10 hover:border-[#E5B95C]/45 rounded-[20px] p-2.5 flex flex-col items-center justify-center gap-2 active:scale-95 transition cursor-pointer">
              <div class="w-11 h-11 rounded-2xl bg-[#E5B95C]/15 border border-[#E5B95C]/30 text-[#F3D37E] flex items-center justify-center group-hover:scale-105 transition-transform">
                <svg class="w-5 h-5 pointer-events-none" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M3 10l9-6 9 6M4 10h16M6 10v8M10 10v8M14 10v8M18 10v8M3 18h18"/></svg>
              </div>
              <span class="text-[11px] font-extrabold text-slate-200 text-center leading-tight">Bank Details</span>
            </button>

            <!-- 3. Add UPI -->
            <button type="button" data-wal-go="upi" class="group bg-[#252529] border border-white/10 hover:border-[#E5B95C]/45 rounded-[20px] p-2.5 flex flex-col items-center justify-center gap-2 active:scale-95 transition cursor-pointer">
              <div class="w-11 h-11 rounded-2xl bg-emerald-500/15 border border-emerald-400/30 text-emerald-300 flex items-center justify-center group-hover:scale-105 transition-transform">
                <svg class="w-5 h-5 pointer-events-none" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z"/></svg>
              </div>
              <span class="text-[11px] font-extrabold text-slate-200 text-center leading-tight">Add UPI</span>
            </button>

            <!-- 4. Limits -->
            <button type="button" data-wal-go="limits" class="group bg-[#252529] border border-white/10 hover:border-[#E5B95C]/45 rounded-[20px] p-2.5 flex flex-col items-center justify-center gap-2 active:scale-95 transition cursor-pointer">
              <div class="w-11 h-11 rounded-2xl bg-purple-500/15 border border-purple-400/30 text-purple-300 flex items-center justify-center group-hover:scale-105 transition-transform">
                <svg class="w-5 h-5 pointer-events-none" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"/></svg>
              </div>
              <span class="text-[11px] font-extrabold text-slate-200 text-center leading-tight">Limits</span>
            </button>
          </section>

          <!-- Inline Transaction History -->
          <section class="mt-5">
            <div class="flex items-center justify-between mb-3">
              <div class="flex items-center gap-2">
                <h2 class="text-[16.5px] font-extrabold text-white tracking-tight">Recent Activity</h2>
                <span class="px-2 py-0.5 rounded-full bg-[#252529] border border-white/10 text-[10.5px] font-bold text-slate-300">Ledger</span>
              </div>
              <button type="button" data-wal-go="transactions" class="text-xs font-bold text-[#E6C36C] hover:text-[#FFF4CC] flex items-center gap-1 active:scale-95 transition cursor-pointer">
                <span>View All</span><span>&rarr;</span>
              </button>
            </div>
            <div class="space-y-2.5">
              ${unified.length === 0
                ? `<div class="bg-[#252529] border border-white/10 rounded-2xl p-6 text-center"><div class="text-xs font-bold text-slate-200">No transactions recorded yet</div><div class="text-[11px] text-slate-400 mt-1">Tap + Deposit above to fund your wallet.</div></div>`
                : unified.slice(0, 6).map(renderTxCardHtml).join('')}
            </div>
          </section>
        `;

        host.querySelector('#spaWalletEyeBtn').onclick = () => {
          window.PrimebetAuth?.toggleBalanceHidden();
        };
        host.querySelectorAll('[data-wal-go]').forEach(btn => {
          btn.onclick = () => Router.navigate('wallet', { sub: btn.dataset.walGo }, { direction: 'forward' });
        });
      }

      function bindWalletBack() {
        host.querySelectorAll('[data-wal-back]').forEach(btn => {
          btn.onclick = () => Router.navigate('wallet', { sub: 'overview' }, { direction: 'backward' });
        });
      }

      section._onActivate = async (params = {}) => {
        const sub = params.sub || 'overview';
        renderWalletSubView(sub, params.msg || null, false);
        await fetchWalletEverything();
        if (Router.currentView === 'wallet') {
          renderWalletSubView(Router.currentParams.sub || 'overview', params.msg || null, false);
        }
      };
      return section;
    },

    // -------------------------------------------------------------------------
    // 4. REWARDS HUB FULL-PAGE VIEW
    // -------------------------------------------------------------------------
    rewards() {
      const section = document.createElement('section');
      section.id = 'spaView-rewards';
      section.className = 'spa-view px-4 pt-4 pb-8 space-y-4';
      section.tabIndex = -1;

      section.innerHTML = `
        <h1 class="text-[23px] font-extrabold text-white tracking-tight">Rewards &amp; Bonuses</h1>

        <!-- Welcome Bonus Card -->
        <div class="rounded-[22px] p-4.5 border border-[#E5B95C]/40 shadow-[0_10px_28px_rgba(0,0,0,0.45)] relative overflow-hidden"
             style="background: linear-gradient(135deg, #2B2415 0%, #3E3012 50%, #584116 100%);">
          <span class="px-2.5 py-0.5 rounded-full bg-[#E5B95C]/20 border border-[#E5B95C]/35 text-[#F3D37E] text-[10px] font-extrabold uppercase tracking-wider">New Player Offer</span>
          <h2 class="text-xl font-black text-[#FFF4CC] mt-1.5">100% Welcome Bonus up to ₹10,000</h2>
          <p class="text-xs font-medium text-amber-100/80 mt-1">Make your first verified UPI deposit and unlock instant match bonus + Lucky Spins.</p>
          <button type="button" id="spaRewardsDepositCta" class="mt-3.5 px-4 py-2.5 rounded-xl bg-gradient-to-b from-[#F8E7A6] via-[#E7C671] to-[#C99C3E] text-[#261804] font-extrabold text-xs shadow-sm cursor-pointer">
            Claim via Deposit &rarr;
          </button>
        </div>

        <!-- Standalone Lucky Spin Trigger Card -->
        <div id="spaRewardsOpenWheelCard" role="button" tabindex="0"
             class="rounded-[22px] p-4 bg-gradient-to-r from-[#221A10] via-[#342614] to-[#4A3416] border border-[#E5B95C]/35 text-white shadow-[0_10px_24px_rgba(0,0,0,0.4)] flex items-center justify-between gap-3 cursor-pointer active:scale-[0.99] transition">
          <div>
            <span class="px-2 py-0.5 rounded-full bg-[#E5B95C]/20 border border-[#E5B95C]/35 text-[#F3D37E] text-[10px] font-extrabold uppercase">Daily Free Spin</span>
            <h3 class="text-base font-black text-white mt-1">Lucky Spin Fortune Wheel</h3>
            <p class="text-[11.5px] text-slate-300 mt-0.5">Pop open the wheel &amp; win up to ₹500 instant cash!</p>
          </div>
          <span class="px-3.5 py-2 rounded-xl bg-gradient-to-b from-[#F8E7A6] to-[#C99C3E] text-[#261804] font-black text-xs shrink-0 shadow-md">SPIN</span>
        </div>

        <!-- Full-Page Reward Sections -->
        <div class="grid grid-cols-1 gap-2.5">
          <button type="button" data-rew-nav="daily-rewards" class="bg-[#252529] border border-white/10 hover:border-[#E5B95C]/40 rounded-2xl p-4 flex items-center justify-between text-left active:scale-[0.99] transition cursor-pointer">
            <div class="flex items-center gap-3.5">
              <div class="w-11 h-11 rounded-2xl bg-[#E5B95C]/15 border border-[#E5B95C]/30 flex items-center justify-center text-[#F3D37E] shrink-0">
                <svg aria-hidden="true" class="w-5 h-5 pointer-events-none" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="16" rx="3"/><path stroke-linecap="round" d="M3 10h18M8 3v4M16 3v4"/><path stroke-linecap="round" stroke-linejoin="round" d="m9 15 2 2 4-4"/></svg>
              </div>
              <div>
                <div class="text-sm font-extrabold text-white">Daily Rewards</div>
                <div class="text-[11px] text-slate-400">7-day check-in streak • Up to ₹250 cash</div>
              </div>
            </div>
            <span class="text-[#E6C36C] font-bold">&rarr;</span>
          </button>

          <button type="button" data-rew-nav="milestones" class="bg-[#252529] border border-white/10 hover:border-[#E5B95C]/40 rounded-2xl p-4 flex items-center justify-between text-left active:scale-[0.99] transition cursor-pointer">
            <div class="flex items-center gap-3.5">
              <div class="w-11 h-11 rounded-2xl bg-orange-500/15 border border-orange-400/30 flex items-center justify-center text-orange-300 shrink-0">
                <svg aria-hidden="true" class="w-5 h-5 pointer-events-none" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5" fill="currentColor"/></svg>
              </div>
              <div>
                <div class="text-sm font-extrabold text-white">Player Milestones</div>
                <div class="text-[11px] text-slate-400">Complete wager &amp; round goals for ₹925</div>
              </div>
            </div>
            <span class="text-[#E6C36C] font-bold">&rarr;</span>
          </button>

          <button type="button" data-rew-nav="refer" class="bg-[#252529] border border-white/10 hover:border-[#E5B95C]/40 rounded-2xl p-4 flex items-center justify-between text-left active:scale-[0.99] transition cursor-pointer">
            <div class="flex items-center gap-3.5">
              <div class="w-11 h-11 rounded-2xl bg-emerald-500/15 border border-emerald-400/30 flex items-center justify-center text-emerald-300 shrink-0">
                <svg aria-hidden="true" class="w-5 h-5 pointer-events-none" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><circle cx="9" cy="8" r="3.5"/><path stroke-linecap="round" d="M3 19c0-3 2.7-5 6-5s6 2 6 5"/><circle cx="17.5" cy="9.5" r="2.5"/><path stroke-linecap="round" d="M16 14.5c2.5.3 4.5 1.9 4.5 4.5"/></svg>
              </div>
              <div>
                <div class="text-sm font-extrabold text-white">Refer &amp; Earn</div>
                <div class="text-[11px] text-slate-400">Invite friends &amp; earn ₹250 referral bonus</div>
              </div>
            </div>
            <span class="text-[#E6C36C] font-bold">&rarr;</span>
          </button>

          <button type="button" data-rew-nav="tournaments" class="bg-[#252529] border border-white/10 hover:border-[#E5B95C]/40 rounded-2xl p-4 flex items-center justify-between text-left active:scale-[0.99] transition cursor-pointer">
            <div class="flex items-center gap-3.5">
              <div class="w-11 h-11 rounded-2xl bg-purple-500/15 border border-purple-400/30 flex items-center justify-center text-purple-300 shrink-0">
                <svg aria-hidden="true" class="w-5 h-5 pointer-events-none" viewBox="0 0 24 24" fill="currentColor"><path d="M19 5h-2V3H7v2H5a2 2 0 0 0-2 2v1c0 2.55 1.92 4.63 4.39 4.94A5.01 5.01 0 0 0 11 15.9V19H7v2h10v-2h-4v-3.1a5.01 5.01 0 0 0 3.61-2.96C19.08 12.63 21 10.55 21 8V7a2 2 0 0 0-2-2zM5 8V7h2v3.82C5.84 10.4 5 9.3 5 8zm14 0c0 1.3-.84 2.4-2 2.82V7h2v1z"/></svg>
              </div>
              <div>
                <div class="text-sm font-extrabold text-white">Weekly Casino Tournament</div>
                <div class="text-[11px] text-slate-400">₹5,00,000 prize pool &amp; live leaderboard</div>
              </div>
            </div>
            <span class="text-[#E6C36C] font-bold">&rarr;</span>
          </button>
        </div>
      `;

      section.querySelector('#spaRewardsDepositCta').onclick = () => {
        if (window.PrimebetAuth?.authenticated) Router.navigate('wallet', { sub: 'deposit' });
        else Router.navigate('auth', { mode: 'signup', returnView: 'wallet' });
      };
      section.querySelector('#spaRewardsOpenWheelCard').onclick = () => {
        window.PrimebetAuth?.openLuckySpinModal();
      };
      section.querySelectorAll('[data-rew-nav]').forEach(btn => {
        btn.onclick = () => Router.navigate(btn.dataset.rewNav, {}, { direction: 'forward' });
      });

      return section;
    },

    // -------------------------------------------------------------------------
    // 5. DAILY REWARDS FULL-PAGE VIEW
    // -------------------------------------------------------------------------
    'daily-rewards'() {
      const section = document.createElement('section');
      section.id = 'spaView-daily-rewards';
      section.className = 'spa-view px-4 pt-4 pb-8';
      section.tabIndex = -1;

      section.innerHTML = `<div id="spaDailyHost"></div>`;
      const host = section.querySelector('#spaDailyHost');

      async function loadAndRender(bannerMsg = null, isErr = false) {
        let status = {
          authenticated: false,
          dailyStreak: 0,
          dailyClaimable: false,
          dailyRewards: [10, 15, 25, 40, 60, 100, 250].map((amount, i) => ({ day: i + 1, amount, claimed: false, active: i === 0 }))
        };
        try {
          const res = await fetch(`${API_BASE}/api/rewards/status`, { credentials: 'include', cache: 'no-store' });
          const data = await res.json();
          if (data.ok) status = data;
        } catch (_) {}

        const days = Array.isArray(status.dailyRewards) ? status.dailyRewards : [];
        const activeDayObj = days.find(d => d.active) || days[0] || { day: 1, amount: 10 };

        host.innerHTML = `
          <div class="flex items-center gap-2.5 mb-4">
            <button type="button" id="spaDailyBack" class="w-9 h-9 -ml-1 rounded-xl bg-[#252529] border border-white/10 flex items-center justify-center text-white active:scale-95 transition cursor-pointer">
              <svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2.3" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M19 12H5m6 6-6-6 6-6"/></svg>
            </button>
            <div>
              <h1 class="text-[20px] font-extrabold text-white leading-tight">Daily Rewards</h1>
              <p class="text-[11px] text-slate-400">Check in every 24 hours to build your 7-day cash streak</p>
            </div>
          </div>

          ${bannerMsg ? `<div class="mb-4 p-3.5 rounded-2xl text-xs font-bold border ${isErr ? 'bg-rose-500/15 text-rose-300 border-rose-400/35' : 'bg-emerald-500/15 text-emerald-300 border-emerald-400/35'}">${esc(bannerMsg)}</div>` : ''}

          <div class="bg-[#252529] border border-white/10 rounded-3xl p-4 shadow-sm">
            <div class="flex items-center justify-between mb-3.5">
              <span class="text-xs font-extrabold text-slate-300">Current Streak: <span class="text-[#F3D37E]">${status.dailyStreak || 0} Days</span></span>
              <span class="px-2.5 py-0.5 rounded-full bg-[#E5B95C]/20 border border-[#E5B95C]/30 text-[#F3D37E] text-[10.5px] font-extrabold">Instant Wallet Cash</span>
            </div>

            <div class="grid grid-cols-4 gap-2.5 mb-4">
              ${days.map((d, i) => {
                const isDone = !!d.claimed;
                const isToday = !!d.active;
                const spanCls = i === 6 ? 'col-span-2' : '';
                let cardCls = 'bg-[#1B1B1E] border-white/10 text-slate-300';
                if (isDone) cardCls = 'bg-emerald-500/15 border-emerald-400/35 text-emerald-300';
                else if (isToday) cardCls = 'bg-gradient-to-b from-[#3A2E14] to-[#28200D] border-[#E5B95C] ring-1 ring-[#E5B95C]/50 text-[#FFF4CC]';

                return `
                  <div class="${spanCls} rounded-2xl border p-3 text-center flex flex-col items-center justify-center ${cardCls}">
                    <span class="text-[10px] font-bold uppercase tracking-wider opacity-75">Day ${d.day}</span>
                    <span class="text-base font-black mt-1">₹${d.amount}</span>
                    <span class="text-[10px] font-extrabold mt-1 inline-flex items-center gap-1">${isDone ? '<svg aria-hidden="true" class="w-3 h-3 pointer-events-none" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7"/></svg>Claimed' : (isToday ? 'Ready!' : 'Locked')}</span>
                  </div>
                `;
              }).join('')}
            </div>

            <button type="button" id="spaClaimDailyBtn"
                    class="w-full py-3.5 rounded-2xl font-extrabold text-xs transition cursor-pointer ${(!status.authenticated || status.dailyClaimable) ? 'bg-gradient-to-b from-[#F8E7A6] via-[#E7C671] to-[#C99C3E] text-[#261804] shadow-sm' : 'bg-[#1B1B1E] border border-white/10 text-slate-500 cursor-not-allowed'}">
              ${!status.authenticated
                ? 'Log In to Claim ₹10 Daily Cash &rarr;'
                : (status.dailyClaimable ? `Claim Day ${activeDayObj.day} Reward (₹${activeDayObj.amount})` : 'Come Back Tomorrow for Next Reward')}
            </button>
          </div>
        `;

        host.querySelector('#spaDailyBack').onclick = () => Router.back('home');
        const claimBtn = host.querySelector('#spaClaimDailyBtn');
        claimBtn.onclick = async () => {
          if (!status.authenticated) {
            Router.navigate('auth', { mode: 'login', returnView: 'daily-rewards' });
            return;
          }
          if (!status.dailyClaimable) return;
          claimBtn.disabled = true;
          claimBtn.textContent = 'Claiming...';
          try {
            const res = await fetch(`${API_BASE}/api/rewards/daily-claim`, {
              method: 'POST',
              credentials: 'include',
              headers: { 'Content-Type': 'application/json' },
              body: '{}'
            });
            const data = await res.json();
            if (data.ok) {
              if (typeof data.balance === 'number') window.PrimebetAuth?.updateBalance(data.balance);
              loadAndRender(`₹${data.rewardAmount} Daily Check-In Bonus credited to your wallet!`, false);
            } else {
              loadAndRender(data.error || 'Unable to claim right now.', true);
            }
          } catch (_) {
            loadAndRender('Network error claiming reward.', true);
          }
        };
      }

      section._onActivate = () => loadAndRender();
      return section;
    },

    // -------------------------------------------------------------------------
    // 6. MILESTONES FULL-PAGE VIEW
    // -------------------------------------------------------------------------
    milestones() {
      const section = document.createElement('section');
      section.id = 'spaView-milestones';
      section.className = 'spa-view px-4 pt-4 pb-8';
      section.tabIndex = -1;

      section.innerHTML = `<div id="spaMilestonesHost"></div>`;
      const host = section.querySelector('#spaMilestonesHost');

      async function loadAndRender(bannerMsg = null, isErr = false) {
        let status = { authenticated: false, userRounds: 0, userWagered: 0, milestones: [] };
        try {
          const res = await fetch(`${API_BASE}/api/rewards/status`, { credentials: 'include', cache: 'no-store' });
          const data = await res.json();
          if (data.ok) status = data;
        } catch (_) {}

        const list = Array.isArray(status.milestones) ? status.milestones : [];

        host.innerHTML = `
          <div class="flex items-center gap-2.5 mb-4">
            <button type="button" id="spaMileBack" class="w-9 h-9 -ml-1 rounded-xl bg-[#252529] border border-white/10 flex items-center justify-center text-white active:scale-95 transition cursor-pointer">
              <svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2.3" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M19 12H5m6 6-6-6 6-6"/></svg>
            </button>
            <div>
              <h1 class="text-[20px] font-extrabold text-white leading-tight">Player Milestones</h1>
              <p class="text-[11px] text-slate-400">Unlock instant cash rewards as you play</p>
            </div>
          </div>

          ${bannerMsg ? `<div class="mb-4 p-3.5 rounded-2xl text-xs font-bold border ${isErr ? 'bg-rose-500/15 text-rose-300 border-rose-400/35' : 'bg-emerald-500/15 text-emerald-300 border-emerald-400/35'}">${esc(bannerMsg)}</div>` : ''}

          <div class="grid grid-cols-2 gap-2.5 mb-4">
            <div class="bg-[#252529] border border-white/10 rounded-2xl p-3.5">
              <span class="text-[10.5px] font-semibold text-slate-400 block">Your Rounds</span>
              <span class="text-lg font-black text-[#F3D37E] tabular-nums">${Number(status.userRounds || 0).toLocaleString('en-IN')}</span>
            </div>
            <div class="bg-[#252529] border border-white/10 rounded-2xl p-3.5">
              <span class="text-[10.5px] font-semibold text-slate-400 block">Total Wagered</span>
              <span class="text-lg font-black text-[#F3D37E] tabular-nums">₹${formatINR(status.userWagered || 0, 0)}</span>
            </div>
          </div>

          <div class="space-y-3">
            ${list.map(m => {
              const cur = Number(m.current || 0);
              const pct = Math.min(100, Math.round((cur / m.target) * 100));
              const isClaimed = !!m.claimed;
              const canClaim = status.authenticated && !!m.completed && !isClaimed;
              const progText = m.metric === 'wagered'
                ? `₹${Math.min(cur, m.target).toLocaleString('en-IN')} / ₹${m.target.toLocaleString('en-IN')}`
                : `${Math.min(cur, m.target)} / ${m.target} rounds`;

              return `
                <div class="bg-[#252529] border border-white/10 rounded-2xl p-4 shadow-sm">
                  <div class="flex items-start justify-between gap-2">
                    <div>
                      <div class="text-sm font-extrabold text-white">${esc(m.title)}</div>
                      <p class="text-[11px] text-slate-400 mt-0.5">${esc(m.subtitle || '')}</p>
                    </div>
                    <span class="px-2.5 py-1 rounded-xl bg-[#E5B95C]/20 border border-[#E5B95C]/30 text-[#F3D37E] font-black text-xs shrink-0">+₹${m.reward}</span>
                  </div>

                  <div class="mt-3">
                    <div class="flex items-center justify-between text-[10.5px] font-bold text-slate-400 mb-1">
                      <span>${progText}</span>
                      <span>${pct}%</span>
                    </div>
                    <div class="w-full h-2 rounded-full bg-[#1B1B1E] overflow-hidden">
                      <div class="h-full rounded-full bg-gradient-to-r from-[#F8E7A6] to-[#C99C3E]" style="width:${pct}%"></div>
                    </div>
                  </div>

                  <div class="mt-3 flex justify-end">
                    ${isClaimed
                      ? `<span class="px-3 py-1.5 rounded-xl bg-emerald-500/15 border border-emerald-400/30 text-emerald-300 font-extrabold text-[11px] inline-flex items-center gap-1"><svg aria-hidden="true" class="w-3.5 h-3.5 pointer-events-none" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7"/></svg>Claimed</span>`
                      : (canClaim
                        ? `<button type="button" data-claim-mile="${m.id}" class="px-4 py-2 rounded-xl bg-gradient-to-b from-[#F8E7A6] to-[#C99C3E] text-[#261804] font-extrabold text-xs shadow-sm cursor-pointer">Claim ₹${m.reward}</button>`
                        : `<button type="button" data-play-mile class="px-3.5 py-1.5 rounded-xl bg-[#1B1B1E] border border-white/10 text-slate-200 font-bold text-[11px] cursor-pointer">Play Games &rarr;</button>`)}
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        `;

        host.querySelector('#spaMileBack').onclick = () => Router.back('home');
        host.querySelectorAll('[data-play-mile]').forEach(b => {
          b.onclick = () => Router.navigate('games');
        });
        host.querySelectorAll('[data-claim-mile]').forEach(btn => {
          btn.onclick = async () => {
            const milestoneId = btn.dataset.claimMile;
            btn.disabled = true;
            btn.textContent = 'Claiming...';
            try {
              const res = await fetch(`${API_BASE}/api/rewards/milestone-claim`, {
                method: 'POST',
                credentials: 'include',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ milestoneId })
              });
              const data = await res.json();
              if (data.ok) {
                if (typeof data.balance === 'number') window.PrimebetAuth?.updateBalance(data.balance);
                loadAndRender(`₹${data.rewardAmount} Milestone Bonus credited to your wallet!`, false);
              } else {
                loadAndRender(data.error || 'Could not claim milestone.', true);
              }
            } catch (_) {
              loadAndRender('Network error claiming milestone.', true);
            }
          };
        });
      }

      section._onActivate = () => loadAndRender();
      return section;
    },

    // -------------------------------------------------------------------------
    // 7. REFER & EARN FULL-PAGE VIEW
    // -------------------------------------------------------------------------
    refer() {
      const section = document.createElement('section');
      section.id = 'spaView-refer';
      section.className = 'spa-view px-4 pt-4 pb-8';
      section.tabIndex = -1;

      section.innerHTML = `<div id="spaReferHost"></div>`;
      const host = section.querySelector('#spaReferHost');

      function render() {
        const uid = window.PrimebetAuth?.user?.id;
        const code = uid ? `PB99VIP${1000 + Number(uid)}` : 'PB99WELCOME';
        const shareUrl = `${window.location.origin}/auth.html?mode=signup&ref=${code}`;

        host.innerHTML = `
          <div class="flex items-center gap-2.5 mb-4">
            <button type="button" id="spaReferBack" class="w-9 h-9 -ml-1 rounded-xl bg-[#252529] border border-white/10 flex items-center justify-center text-white active:scale-95 transition cursor-pointer">
              <svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2.3" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M19 12H5m6 6-6-6 6-6"/></svg>
            </button>
            <div>
              <h1 class="text-[20px] font-extrabold text-white leading-tight">Refer &amp; Earn</h1>
              <p class="text-[11px] text-slate-400">Invite friends &amp; earn ₹250 per verified player</p>
            </div>
          </div>

          <div class="rounded-3xl p-5 bg-gradient-to-br from-[#262319] via-[#2D2514] to-[#3B2E14] border border-[#E5B95C]/35 text-white shadow-lg mb-4">
            <span class="px-2.5 py-0.5 rounded-full bg-[#E5B95C]/20 text-[#F3D37E] text-[10px] font-extrabold uppercase">Unlimited Invites</span>
            <h2 class="text-xl font-black mt-2 text-[#FFF4CC]">Get ₹250 Cash For Every Friend!</h2>
            <p class="text-xs text-slate-300 mt-1 leading-relaxed">Share your invite link below. When your friend signs up and completes their first ₹500 deposit, ₹250 is credited straight to your wallet.</p>

            <div class="mt-4 p-3 rounded-2xl bg-[#1B1B1E] border border-white/10 flex items-center justify-between gap-2">
              <div class="min-w-0">
                <div class="text-[10px] uppercase tracking-wider text-slate-400 font-bold">Your Referral Code</div>
                <div class="text-base font-black font-mono text-[#F3D37E] truncate">${esc(code)}</div>
              </div>
              <button type="button" id="spaCopyRefCodeBtn" class="px-3.5 py-2 rounded-xl bg-gradient-to-b from-[#F8E7A6] to-[#C99C3E] text-[#261804] font-extrabold text-xs shrink-0 cursor-pointer">Copy Code</button>
            </div>

            <button type="button" id="spaShareInviteBtn" class="mt-3 w-full py-3 rounded-2xl bg-gradient-to-b from-[#F8E7A6] via-[#E7C671] to-[#C99C3E] text-[#261804] font-extrabold text-xs shadow-md cursor-pointer">
              Share Invite Link &rarr;
            </button>
          </div>

          <div class="bg-[#252529] border border-white/10 rounded-3xl p-4 space-y-3 text-xs">
            <div class="font-extrabold text-sm text-white">How It Works</div>
            <div class="flex items-start gap-3"><span class="w-6 h-6 rounded-full bg-[#E5B95C]/20 text-[#F3D37E] font-black flex items-center justify-center shrink-0">1</span><p class="text-slate-300">Share your unique code or invite link on WhatsApp or Telegram.</p></div>
            <div class="flex items-start gap-3"><span class="w-6 h-6 rounded-full bg-[#E5B95C]/20 text-[#F3D37E] font-black flex items-center justify-center shrink-0">2</span><p class="text-slate-300">Your friend creates a free PRIMEBET99 account and deposits ₹500+.</p></div>
            <div class="flex items-start gap-3"><span class="w-6 h-6 rounded-full bg-[#E5B95C]/20 text-[#F3D37E] font-black flex items-center justify-center shrink-0">3</span><p class="text-slate-300">You receive ₹250 instant withdrawable bonus cash automatically!</p></div>
          </div>
        `;

        host.querySelector('#spaReferBack').onclick = () => Router.back('home');
        host.querySelector('#spaCopyRefCodeBtn').onclick = () => {
          navigator.clipboard?.writeText(code);
          host.querySelector('#spaCopyRefCodeBtn').textContent = 'Copied!';
        };
        host.querySelector('#spaShareInviteBtn').onclick = async () => {
          if (navigator.share) {
            try {
              await navigator.share({ title: 'Join PRIMEBET99', text: `Use my referral code ${code} on PRIMEBET99!`, url: shareUrl });
              return;
            } catch (_) {}
          }
          navigator.clipboard?.writeText(shareUrl);
          host.querySelector('#spaShareInviteBtn').textContent = 'Invite Link Copied!';
        };
      }

      section._onActivate = render;
      render();
      return section;
    },

    // -------------------------------------------------------------------------
    // 8. TOURNAMENTS & LIVE PLATFORM LEADERBOARD FULL-PAGE VIEW
    // -------------------------------------------------------------------------
    tournaments(params = {}) {
      const section = document.createElement('section');
      section.id = 'spaView-tournaments';
      section.className = 'spa-view px-4 pt-4 pb-8 space-y-4';
      section.tabIndex = -1;

      let currentTab = (params && params.game) ? params.game : 'all';
      let betTab = 'all';

      section.innerHTML = `
        <!-- Subpage Header -->
        <div class="flex items-center gap-3">
          <button type="button" id="spaTourneyBack" class="w-10 h-10 rounded-2xl bg-[#252529] border border-white/10 shadow-sm flex items-center justify-center text-white active:scale-95 transition cursor-pointer" aria-label="Back to Home">
            <svg aria-hidden="true" class="w-5 h-5 pointer-events-none" fill="none" stroke="currentColor" stroke-width="2.3" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M19 12H5m6 6-6-6 6-6"/></svg>
          </button>
          <div>
            <h1 class="text-[22px] font-black text-white tracking-tight leading-tight">Tournaments &amp; E-Sports</h1>
            <p class="text-[12px] text-slate-400 font-medium">Daily PUBG, Free Fire &amp; Casino Arenas</p>
          </div>
        </div>

        <!-- Hero Mega Championship Banner (Matching Reference Layout & Art) -->
        <section class="rounded-[26px] bg-[#11162B] relative overflow-hidden p-5 shadow-[0_12px_32px_rgba(15,23,42,0.18)]" style="background: linear-gradient(135deg, #0F172A 0%, #151D3B 55%, #241A44 100%);">
          <div class="relative z-10 flex items-center justify-between gap-2">
            <div class="min-w-0 flex-1 pr-2">
              <span class="px-3 py-1 rounded-full bg-rose-500/20 text-rose-300 border border-rose-400/30 text-[10px] font-black uppercase tracking-wider inline-flex items-center gap-1.5">
                <span class="w-1.5 h-1.5 rounded-full bg-rose-400 animate-pulse"></span>
                LIVE NOW
              </span>
              <div class="text-[12.5px] font-bold text-slate-300 mt-2.5">Championship Prize Pool</div>
              <div class="text-[34px] font-black text-[#FACC15] tracking-tight leading-none mt-1 tabular-nums drop-shadow-[0_2px_10px_rgba(250,204,21,0.35)]">
                ₹5,00,000
              </div>
              <p class="text-[11.5px] text-slate-300/90 leading-snug mt-2 max-w-[210px] font-normal">
                Battle in PUBG &amp; Free Fire squads or climb the Casino win leaderboard.
              </p>
            </div>

            <!-- PUBG Helmet Soldier Artwork -->
            <div class="relative w-32 h-32 shrink-0 flex items-center justify-center -mr-1" aria-hidden="true">
              <svg class="w-full h-full drop-shadow-[0_8px_16px_rgba(0,0,0,0.5)] pointer-events-none" viewBox="0 0 160 160" fill="none">
                <defs>
                  <linearGradient id="spaHelmetGrad" x1="0%" y1="0%" x2="1" y2="1">
                    <stop offset="0%" stop-color="#64748B"/>
                    <stop offset="50%" stop-color="#334155"/>
                    <stop offset="100%" stop-color="#0F172A"/>
                  </linearGradient>
                  <linearGradient id="spaVisorGold" x1="0%" y1="0%" x2="1" y2="0">
                    <stop offset="0%" stop-color="#FDE047"/>
                    <stop offset="50%" stop-color="#FACC15"/>
                    <stop offset="100%" stop-color="#D97706"/>
                  </linearGradient>
                </defs>
                <path d="M110 24 C110 16 128 16 128 24 Z" fill="#F87171" opacity="0.85"/>
                <line x1="110" y1="24" x2="119" y2="34" stroke="#CBD5E1" stroke-width="0.8" opacity="0.6"/>
                <line x1="128" y1="24" x2="119" y2="34" stroke="#CBD5E1" stroke-width="0.8" opacity="0.6"/>
                <path d="M48 160 C48 128 58 116 80 114 C102 116 112 128 112 160 Z" fill="#1E293B"/>
                <ellipse cx="80" cy="85" rx="28" ry="32" fill="url(#spaHelmetGrad)"/>
                <path d="M54 85 C54 70 66 60 80 60 C94 60 106 70 106 85 Z" fill="#475569" stroke="#64748B" stroke-width="1.5"/>
                <rect x="62" y="80" width="36" height="10" rx="3" fill="#020617" stroke="#475569" stroke-width="1.5"/>
                <line x1="65" y1="85" x2="95" y2="85" stroke="url(#spaVisorGold)" stroke-width="3" stroke-linecap="round"/>
                <circle cx="80" cy="72" r="2.5" fill="#FACC15"/>
              </svg>
            </div>
          </div>
        </section>

        <!-- Carousel Indicator Dots (Active Golden Dot) -->
        <div class="flex items-center justify-center gap-1.5 py-0.5">
          <span class="w-6 h-1.5 rounded-full bg-[#E5B95C] transition-all"></span>
          <span class="w-1.5 h-1.5 rounded-full bg-white/20"></span>
          <span class="w-1.5 h-1.5 rounded-full bg-white/20"></span>
        </div>

        <!-- Filter Tabs (Yellow/Golden Active Pill) -->
        <div class="flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5">
          <button type="button" data-spa-tourney-tab="all" class="spa-tourney-filter-btn px-5 py-2.5 rounded-2xl text-xs font-black whitespace-nowrap bg-gradient-to-r from-[#F8E7A6] via-[#E7C671] to-[#C99C3E] text-[#261804] shadow-[0_4px_12px_rgba(0,0,0,0.3)] transition cursor-pointer">
            All Matches
          </button>
          <button type="button" data-spa-tourney-tab="pubg" class="spa-tourney-filter-btn px-4 py-2.5 rounded-2xl text-xs font-bold whitespace-nowrap bg-[#252529] text-slate-200 hover:text-white border border-white/10 transition cursor-pointer flex items-center gap-1.5">
            <svg aria-hidden="true" class="w-4 h-4 text-[#F3D37E] pointer-events-none" viewBox="0 0 24 24" fill="currentColor">
              <path d="M12 2C6.48 2 2 6.48 2 12c0 3.84 2.16 7.18 5.34 8.86l.66-1.88C5.46 17.58 4 15 4 12c0-4.41 3.59-8 8-8s8 3.59 8 8c0 3-1.46 5.58-4 6.98l.66 1.88C19.84 19.18 22 15.84 22 12c0-5.52-4.48-10-10-10z"/>
              <rect x="7" y="10" width="10" height="4" rx="1.5"/>
            </svg>
            <span>PUBG Mobile</span>
          </button>
          <button type="button" data-spa-tourney-tab="freefire" class="spa-tourney-filter-btn px-4 py-2.5 rounded-2xl text-xs font-bold whitespace-nowrap bg-[#252529] text-slate-200 hover:text-white border border-white/10 transition cursor-pointer flex items-center gap-1.5">
            <svg aria-hidden="true" class="w-4 h-4 text-rose-400 pointer-events-none" viewBox="0 0 24 24" fill="currentColor">
              <path d="M13.5 2c.3 3.2-1.4 5.2-3 6.8-1.7 1.7-2.5 3.4-2.5 5.3 0 3.2 2.5 5.9 5.9 5.9 3.6 0 6.1-2.8 6.1-6.5 0-3.4-1.8-6.4-4.2-8.4-.4 1.6-1.4 2.5-2.5 2.9.6-2 .8-4 .2-6z"/>
            </svg>
            <span>Free Fire MAX</span>
          </button>
          <button type="button" data-spa-tourney-tab="casino" class="spa-tourney-filter-btn px-4 py-2.5 rounded-2xl text-xs font-bold whitespace-nowrap bg-[#252529] text-slate-200 hover:text-white border border-white/10 transition cursor-pointer flex items-center gap-1.5">
            <svg aria-hidden="true" class="w-4 h-4 text-slate-300 pointer-events-none" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
              <rect x="2.5" y="6.5" width="19" height="11" rx="5"/>
              <path stroke-linecap="round" d="M8 10v4m-2-2h4"/>
              <circle cx="15.5" cy="11" r="1" fill="currentColor"/>
              <circle cx="17.5" cy="13" r="1" fill="currentColor"/>
            </svg>
            <span>Casino</span>
          </button>
        </div>

        <!-- E-Sports Cards Container -->
        <div id="spaTourneyCards" class="space-y-3.5">
          <!-- CARD 1: PUBG Mobile -->
          <article data-tourney-category="pubg" class="spa-tourney-item rounded-[26px] bg-[#252529] border border-white/10 p-4.5 shadow-[0_8px_24px_rgba(0,0,0,0.35)] space-y-3.5 transition">
            <div class="flex items-start justify-between gap-3">
              <div class="flex items-center gap-3">
                <div class="w-14 h-14 rounded-2xl overflow-hidden shrink-0 shadow-sm border border-white/15 flex items-center justify-center bg-[#1B2236] relative">
                  <img src="imgs/PUBG%20TOURNAMENT.png" alt="PUBG Mobile" class="w-full h-full object-cover">
                </div>
                <div>
                  <span class="bg-[#E5B95C]/20 text-[#F3D37E] px-2.5 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider inline-block">
                    PUBG MOBILE #402
                  </span>
                  <h3 class="text-[16px] font-black text-white leading-tight mt-1">Erangel Squad Battle</h3>
                  <div class="text-[11.5px] text-slate-400 font-semibold mt-0.5">TPP • Squad • 100 Players</div>
                </div>
              </div>
              <div class="text-right shrink-0">
                <span class="text-[10px] font-black text-slate-400 uppercase tracking-wider block">PRIZE POOL</span>
                <span class="text-[20px] font-black text-[#F3D37E] tabular-nums block mt-0.5">₹2,50,000</span>
              </div>
            </div>

            <div class="pt-3 border-t border-white/10 flex items-center justify-between text-xs px-1">
              <div>
                <span class="text-slate-400 font-medium">Entry: </span>
                <strong class="font-extrabold text-white">₹50</strong>
              </div>
              <div class="h-4 w-px bg-white/10"></div>
              <div>
                <span class="text-slate-400 font-medium">Per Kill: </span>
                <strong class="font-black text-emerald-400">₹100</strong>
              </div>
              <div class="h-4 w-px bg-white/10"></div>
              <div class="font-bold text-slate-400">
                78/100 Joined
              </div>
            </div>

            <div class="flex items-center justify-between gap-3 pt-1">
              <span class="text-xs font-bold text-slate-400 flex items-center gap-1.5">
                <svg aria-hidden="true" class="w-4 h-4 text-slate-400" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
                  <rect x="3" y="4" width="18" height="18" rx="2" ry="2"/>
                  <line x1="16" y1="2" x2="16" y2="6"/>
                  <line x1="8" y1="2" x2="8" y2="6"/>
                  <line x1="3" y1="10" x2="21" y2="10"/>
                </svg>
                Starts Today at 9:00 PM
              </span>
              <button type="button" data-spa-join-full="PUBG Mobile - Erangel Squad #402" class="bg-gradient-to-b from-[#F8E7A6] via-[#E7C671] to-[#C99C3E] text-[#261804] font-black text-xs px-5 py-2.5 rounded-xl shadow-md active:scale-95 transition flex items-center gap-1 cursor-pointer">
                <span>Join Match</span>
                <svg aria-hidden="true" class="w-3.5 h-3.5 pointer-events-none" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24"><path d="M5 12h14M12 5l7 7-7 7"/></svg>
              </button>
            </div>
          </article>

          <!-- CARD 2: Free Fire MAX -->
          <article data-tourney-category="freefire" class="spa-tourney-item rounded-[26px] bg-[#252529] border border-white/10 p-4.5 shadow-[0_8px_24px_rgba(0,0,0,0.35)] space-y-3.5 transition">
            <div class="flex items-start justify-between gap-3">
              <div class="flex items-center gap-3">
                <div class="w-14 h-14 rounded-2xl overflow-hidden shrink-0 shadow-sm border border-white/15 flex items-center justify-center bg-[#1A0A14] relative">
                  <img src="imgs/FREE%20FIRE%20TORUNAMEnT.png" alt="Free Fire MAX" class="w-full h-full object-cover">
                </div>
                <div>
                  <span class="bg-rose-500/20 text-rose-300 px-2.5 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider inline-block">
                    FREE FIRE #310
                  </span>
                  <h3 class="text-[16px] font-black text-white leading-tight mt-1">Bermuda Clash Squad</h3>
                  <div class="text-[11.5px] text-slate-400 font-semibold mt-0.5">Clash Squad 4v4 • 48 Players</div>
                </div>
              </div>
              <div class="text-right shrink-0">
                <span class="text-[10px] font-black text-slate-400 uppercase tracking-wider block">PRIZE POOL</span>
                <span class="text-[20px] font-black text-[#F3D37E] tabular-nums block mt-0.5">₹1,50,000</span>
              </div>
            </div>

            <div class="pt-3 border-t border-white/10 flex items-center justify-between text-xs px-1">
              <div>
                <span class="text-slate-400 font-medium">Entry: </span>
                <strong class="font-extrabold text-white">₹40</strong>
              </div>
              <div class="h-4 w-px bg-white/10"></div>
              <div>
                <span class="text-slate-400 font-medium">Per Kill: </span>
                <strong class="font-black text-emerald-400">₹60</strong>
              </div>
              <div class="h-4 w-px bg-white/10"></div>
              <div class="font-bold text-slate-400">
                42/48 Joined
              </div>
            </div>

            <div class="flex items-center justify-between gap-3 pt-1">
              <span class="text-xs font-bold text-slate-400 flex items-center gap-1.5">
                <svg aria-hidden="true" class="w-4 h-4 text-slate-400" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
                  <rect x="3" y="4" width="18" height="18" rx="2" ry="2"/>
                  <line x1="16" y1="2" x2="16" y2="6"/>
                  <line x1="8" y1="2" x2="8" y2="6"/>
                  <line x1="3" y1="10" x2="21" y2="10"/>
                </svg>
                Starts Today at 8:30 PM
              </span>
              <button type="button" data-spa-join-full="Free Fire MAX - Bermuda Clash #310" class="bg-gradient-to-b from-[#F8E7A6] via-[#E7C671] to-[#C99C3E] text-[#261804] font-black text-xs px-5 py-2.5 rounded-xl shadow-md active:scale-95 transition flex items-center gap-1 cursor-pointer">
                <span>Join Match</span>
                <svg aria-hidden="true" class="w-3.5 h-3.5 pointer-events-none" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24"><path d="M5 12h14M12 5l7 7-7 7"/></svg>
              </button>
            </div>
          </article>
        </div>

        <!-- 4. BOTTOM STATS SUMMARY -->
        <section class="grid grid-cols-3 gap-2.5 pt-1" aria-label="Platform Tournament Statistics">
          <div class="bg-[#252529] border border-white/10 rounded-[22px] p-3.5 text-center">
            <div class="w-8 h-8 rounded-xl bg-[#E5B95C]/15 text-[#F3D37E] flex items-center justify-center mx-auto mb-1">
              <svg aria-hidden="true" class="w-4.5 h-4.5" viewBox="0 0 24 24" fill="currentColor">
                <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5"/>
              </svg>
            </div>
            <span class="text-[11px] text-slate-400 font-bold block">Total Bets</span>
            <span id="spaStatTotalBets" class="text-[22px] font-black text-white tabular-nums mt-0.5 block leading-tight">9</span>
          </div>

          <div class="bg-[#252529] border border-white/10 rounded-[22px] p-3.5 text-center">
            <div class="w-8 h-8 rounded-xl bg-[#E5B95C]/15 text-[#F3D37E] flex items-center justify-center mx-auto mb-1">
              <svg aria-hidden="true" class="w-4.5 h-4.5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z"/>
              </svg>
            </div>
            <span class="text-[11px] text-slate-400 font-bold block">Total Wagered</span>
            <span id="spaStatTotalWagered" class="text-[22px] font-black text-white tabular-nums mt-0.5 block leading-tight">₹90</span>
          </div>

          <div class="bg-[#252529] border border-white/10 rounded-[22px] p-3.5 text-center">
            <div class="w-8 h-8 rounded-xl bg-[#E5B95C]/15 text-[#F3D37E] flex items-center justify-center mx-auto mb-1">
              <svg aria-hidden="true" class="w-4.5 h-4.5" viewBox="0 0 24 24" fill="currentColor">
                <path d="M19 5h-2V3H7v2H5a2 2 0 0 0-2 2v1c0 2.55 1.92 4.63 4.39 4.94A5.01 5.01 0 0 0 11 15.9V19H7v2h10v-2h-4v-3.1a5.01 5.01 0 0 0 3.61-2.96C19.08 12.63 21 10.55 21 8V7a2 2 0 0 0-2-2z"/>
              </svg>
            </div>
            <span class="text-[11px] text-slate-400 font-bold block">Biggest Win</span>
            <span id="spaStatBiggestWin" class="text-[22px] font-black text-emerald-400 tabular-nums mt-0.5 block leading-tight">₹50</span>
          </div>
        </section>

        <!-- Room Full Modal Dialog inside SPA View -->
        <dialog id="spaRoomFullModal" class="pb-modal fixed inset-0 z-50 m-auto w-[92%] max-w-sm rounded-[28px] bg-[#222226] p-6 shadow-2xl border border-[#E5B95C]/30 text-white text-center">
          <div class="w-14 h-14 rounded-2xl bg-[#E5B95C]/15 text-[#F3D37E] border border-[#E5B95C]/30 flex items-center justify-center mx-auto mb-3.5">
            <svg aria-hidden="true" class="w-7 h-7" viewBox="0 0 24 24" fill="currentColor">
              <path d="M18 8h-1V6c0-2.76-2.24-5-5-5S7 3.24 7 6v2H6c-1.1 0-2 .9-2 2v10c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V10c0-1.1-.9-2-2-2zm-6 9c-1.1 0-2-.9-2-2s.9-2 2-2 2 .9 2 2-.9 2-2 2zm3.1-9H8.9V6c0-1.71 1.39-3.1 3.1-3.1 1.71 0 3.1 1.39 3.1 3.1v2z"/>
            </svg>
          </div>
          <span id="spaFullMatchTag" class="px-3 py-1 rounded-full bg-[#E5B95C]/20 text-[#F3D37E] text-[10px] font-black uppercase tracking-wider inline-block mb-1.5">
            PUBG MOBILE #402
          </span>
          <h2 class="text-lg font-black text-white tracking-tight">Room is Full!</h2>
          <p class="text-xs text-slate-300 leading-relaxed mt-2">
            All slots for this room have been booked. A new tournament match is scheduled in <strong class="text-[#F3D37E] font-black">3 hours</strong>.
          </p>
          <div class="mt-4 p-3 rounded-xl bg-[#1B1B1E] border border-white/10 text-left">
            <div class="flex items-center justify-between text-[11px] font-bold mb-1.5">
              <span class="text-slate-400">Room Capacity</span>
              <span class="text-rose-400 font-extrabold">100% Full (100/100)</span>
            </div>
            <div class="w-full h-2 rounded-full bg-white/10 overflow-hidden">
              <div class="h-full rounded-full bg-gradient-to-r from-amber-500 to-rose-500 w-full"></div>
            </div>
            <div class="flex items-center justify-between text-[10px] text-slate-400 font-semibold mt-2">
              <span>Next Match:</span>
              <span class="font-extrabold text-white tabular-nums">Starts in 03h 00m</span>
            </div>
          </div>
          <div class="mt-5 space-y-2">
            <button type="button" id="spaFullNotifyBtn" class="w-full py-3 rounded-xl bg-gradient-to-b from-[#F8E7A6] via-[#E7C671] to-[#C99C3E] text-[#261804] font-black text-xs shadow-md active:scale-95 transition cursor-pointer">
              Notify Me for Next Match (3h)
            </button>
            <button type="button" id="spaFullCloseBtn" class="w-full py-2 text-slate-400 hover:text-white font-semibold text-xs cursor-pointer">
              Got It
            </button>
          </div>
        </dialog>
      `;

      function applyCategoryFilter(cat) {
        currentTab = cat;
        section.querySelectorAll('.spa-tourney-filter-btn').forEach(b => {
          if (b.dataset.spaTourneyTab === cat) {
            b.className = 'spa-tourney-filter-btn px-5 py-2.5 rounded-2xl text-xs font-black whitespace-nowrap bg-gradient-to-r from-[#F8E7A6] via-[#E7C671] to-[#C99C3E] text-[#261804] shadow-[0_4px_12px_rgba(0,0,0,0.3)] transition cursor-pointer flex items-center gap-1.5';
          } else {
            b.className = 'spa-tourney-filter-btn px-4 py-2.5 rounded-2xl text-xs font-bold whitespace-nowrap bg-[#252529] text-slate-200 hover:text-white border border-white/10 transition cursor-pointer flex items-center gap-1.5';
          }
        });

        section.querySelectorAll('.spa-tourney-item').forEach(item => {
          const itemCat = item.dataset.tourneyCategory;
          if (cat === 'all' || itemCat === cat) {
            item.style.display = '';
          } else {
            item.style.display = 'none';
          }
        });
      }

      section.querySelectorAll('.spa-tourney-filter-btn').forEach(btn => {
        btn.onclick = () => applyCategoryFilter(btn.dataset.spaTourneyTab);
      });

      if (currentTab !== 'all') {
        applyCategoryFilter(currentTab);
      }

      const modal = section.querySelector('#spaRoomFullModal');
      const notifyBtn = section.querySelector('#spaFullNotifyBtn');
      const closeBtn = section.querySelector('#spaFullCloseBtn');
      const matchTag = section.querySelector('#spaFullMatchTag');

      section.querySelectorAll('[data-spa-join-full]').forEach(btn => {
        btn.onclick = () => {
          const name = btn.dataset.spaJoinFull || 'Tournament Match';
          matchTag.textContent = name;
          if (typeof modal.showModal === 'function') {
            modal.showModal();
          } else {
            modal.style.display = 'block';
          }
        };
      });

      if (closeBtn) {
        closeBtn.onclick = () => {
          if (typeof modal.close === 'function') modal.close();
          else modal.style.display = 'none';
        };
      }
      if (notifyBtn) {
        notifyBtn.onclick = () => {
          if (typeof modal.close === 'function') modal.close();
          else modal.style.display = 'none';
          alert('Notification set! We will alert you 15m before registration opens.');
        };
      }

      function renderData() {
        const stats = typeof window.getGameStats === 'function' ? window.getGameStats() : {};
        section.querySelector('#spaStatTotalBets').textContent = Number(stats.totalBets || 0).toLocaleString('en-IN');
        section.querySelector('#spaStatTotalWagered').textContent = '₹' + Number(stats.totalWagered || 0).toLocaleString('en-IN');
        section.querySelector('#spaStatBiggestWin').textContent = '₹' + Number(stats.biggestWin || 0).toLocaleString('en-IN');

        const leaders = Array.isArray(stats.topPlayers) ? stats.topPlayers.slice(0, 5) : [];
        const leadersEl = section.querySelector('#spaTourneyLeaders');
        if (leadersEl) {
          leadersEl.innerHTML = leaders.length === 0
            ? `<div class="py-4 text-center text-xs text-slate-400">No player winnings recorded yet. Place bets to lead!</div>`
            : leaders.map((p, idx) => `
                <div class="flex items-center justify-between px-3 py-2.5 rounded-xl bg-[#1B1B1E] border border-white/10">
                  <div class="flex items-center gap-2.5">
                    <span class="w-5 h-5 rounded-full bg-[#E5B95C]/20 text-[#F3D37E] text-[10px] font-black flex items-center justify-center">${idx + 1}</span>
                    <span class="text-xs font-bold text-white">${esc(p.maskedName || 'Player')}</span>
                  </div>
                  <span class="text-xs font-extrabold text-emerald-400 tabular-nums">₹${Number(p.totalWon || 0).toLocaleString('en-IN')}</span>
                </div>
              `).join('');
        }

        const source = betTab === 'my'
          ? (Array.isArray(stats.myBets) ? stats.myBets : [])
          : (Array.isArray(stats.recentBets) ? stats.recentBets : []);
        const betsEl = section.querySelector('#spaTourneyBets');
        if (betsEl) {
          betsEl.innerHTML = source.length === 0
            ? `<div class="py-4 text-center text-xs text-slate-400">No live bets recorded yet.</div>`
            : source.slice(0, 8).map(b => `
                <div class="flex items-center justify-between p-2.5 rounded-xl bg-[#1B1B1E] border border-white/10">
                  <div>
                    <div class="text-xs font-extrabold text-white">${esc(b.game)}</div>
                    <div class="text-[10px] text-slate-400">${b.multiplier > 0 ? b.multiplier + 'x' : (b.won ? 'Win' : 'Loss')}${b.player ? ' • ' + esc(b.player) : ''}</div>
                  </div>
                  <div class="text-right">
                    <div class="text-xs font-extrabold ${b.won ? 'text-emerald-400' : 'text-rose-400'} tabular-nums">${b.profit >= 0 ? '+₹' : '-₹'}${Math.abs(b.profit || 0).toLocaleString('en-IN')}</div>
                    <div class="text-[10px] text-slate-400">${esc(b.time || 'Just now')}</div>
                  </div>
                </div>
              `).join('');
        }
      }

      section.querySelector('#spaTourneyBack').onclick = () => Router.back('home');
      const allBtn = section.querySelector('#spaTourneyAllBtn');
      const myBtn = section.querySelector('#spaTourneyMyBtn');
      if (allBtn && myBtn) {
        allBtn.onclick = () => {
          betTab = 'all';
          allBtn.className = 'px-2.5 py-1 rounded-lg bg-[#E5B95C] text-[#261804] cursor-pointer';
          myBtn.className = 'px-2.5 py-1 rounded-lg text-slate-400 cursor-pointer';
          renderData();
        };
        myBtn.onclick = () => {
          betTab = 'my';
          myBtn.className = 'px-2.5 py-1 rounded-lg bg-[#E5B95C] text-[#261804] cursor-pointer';
          allBtn.className = 'px-2.5 py-1 rounded-lg text-slate-400 cursor-pointer';
          renderData();
        };
      }

      window.addEventListener('primebet_stats_updated', renderData);
      section._onActivate = () => {
        window.fetchLivePlatformStats?.();
        renderData();
      };
      return section;
    },

    // -------------------------------------------------------------------------
    // 9. ACCOUNT PROFILE + FULL-PAGE SUB-VIEWS (Light Pearl & Gold)
    // -------------------------------------------------------------------------
    account() {
      const section = document.createElement('section');
      section.id = 'spaView-account';
      section.className = 'spa-view px-4 pt-4 pb-8';
      section.tabIndex = -1;

      section.innerHTML = `<div id="spaAccountHost"></div>`;
      const host = section.querySelector('#spaAccountHost');

      async function renderSub(sub = 'overview', msg = null, isErr = false) {
        const user = window.PrimebetAuth?.user || { name: 'Player', email: '', phone: '', role: 'user' };
        const initials = window.PrimebetAuth?.getInitials(user.name) || 'PB';
        const bal = window.PrimebetAuth?.balance || 0;
        const alertHtml = msg
          ? `<div class="mb-4 p-3.5 rounded-2xl text-xs font-bold border ${isErr ? 'bg-rose-500/15 text-rose-300 border-rose-400/35' : 'bg-emerald-500/15 text-emerald-300 border-emerald-400/35'}">${esc(msg)}</div>`
          : '';

        if (sub === 'profile') {
          host.innerHTML = `
            <div class="flex items-center gap-2.5 mb-4">
              <button type="button" data-acc-back class="w-9 h-9 -ml-1 rounded-xl bg-[#252529] border border-white/10 flex items-center justify-center text-white cursor-pointer">
                <svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2.3" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M19 12H5m6 6-6-6 6-6"/></svg>
              </button>
              <h1 class="text-[20px] font-extrabold text-white">Profile Details</h1>
            </div>
            ${alertHtml}
            <form id="spaProfileForm" class="bg-[#252529] border border-white/10 rounded-3xl p-4 space-y-3.5">
              <div>
                <label class="block text-xs font-bold text-slate-300 mb-1">Full Name</label>
                <input type="text" id="spaProfName" required value="${esc(user.name)}" class="w-full px-3.5 py-2.5 rounded-xl bg-[#1B1B1E] border border-white/10 text-xs font-semibold text-white">
              </div>
              <div>
                <label class="block text-xs font-bold text-slate-300 mb-1">Email Address</label>
                <input type="email" disabled value="${esc(user.email)}" class="w-full px-3.5 py-2.5 rounded-xl bg-[#161618] border border-white/5 text-xs text-slate-400">
              </div>
              <div>
                <label class="block text-xs font-bold text-slate-300 mb-1">Phone Number</label>
                <input type="text" disabled value="${esc(user.phone || '—')}" class="w-full px-3.5 py-2.5 rounded-xl bg-[#161618] border border-white/5 text-xs text-slate-400">
              </div>
              <button type="submit" class="w-full py-3.5 rounded-2xl bg-gradient-to-b from-[#F8E7A6] via-[#E7C671] to-[#C99C3E] text-[#261804] font-extrabold text-xs shadow-sm cursor-pointer">Save Profile</button>
            </form>
          `;
          host.querySelector('[data-acc-back]').onclick = () => Router.navigate('account', { sub: 'overview' }, { direction: 'backward' });
          host.querySelector('#spaProfileForm').onsubmit = async (e) => {
            e.preventDefault();
            const name = host.querySelector('#spaProfName').value.trim();
            const res = await fetch(`${API_BASE}/api/auth/update-profile`, {
              method: 'POST',
              credentials: 'include',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ name })
            });
            const data = await res.json();
            if (data.ok) {
              await window.PrimebetAuth?.fetchSession();
              Router.navigate('account', { sub: 'overview', msg: 'Profile updated successfully!' }, { direction: 'backward' });
            } else {
              renderSub('profile', data.error || 'Failed to update profile.', true);
            }
          };
          return;
        }

        if (sub === 'password') {
          host.innerHTML = `
            <div class="flex items-center gap-2.5 mb-4">
              <button type="button" data-acc-back class="w-9 h-9 -ml-1 rounded-xl bg-[#252529] border border-white/10 flex items-center justify-center text-white cursor-pointer">
                <svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2.3" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M19 12H5m6 6-6-6 6-6"/></svg>
              </button>
              <h1 class="text-[20px] font-extrabold text-white">Change Password</h1>
            </div>
            ${alertHtml}
            <form id="spaPwForm" class="bg-[#252529] border border-white/10 rounded-3xl p-4 space-y-3.5">
              <div>
                <label class="block text-xs font-bold text-slate-300 mb-1">Current Password</label>
                <input type="password" id="spaCurPw" required class="w-full px-3.5 py-2.5 rounded-xl bg-[#1B1B1E] border border-white/10 text-xs text-white">
              </div>
              <div>
                <label class="block text-xs font-bold text-slate-300 mb-1">New Password</label>
                <input type="password" id="spaNewPw" required minlength="6" class="w-full px-3.5 py-2.5 rounded-xl bg-[#1B1B1E] border border-white/10 text-xs text-white">
              </div>
              <div>
                <label class="block text-xs font-bold text-slate-300 mb-1">Confirm New Password</label>
                <input type="password" id="spaConfPw" required minlength="6" class="w-full px-3.5 py-2.5 rounded-xl bg-[#1B1B1E] border border-white/10 text-xs text-white">
              </div>
              <button type="submit" class="w-full py-3.5 rounded-2xl bg-gradient-to-b from-[#F8E7A6] via-[#E7C671] to-[#C99C3E] text-[#261804] font-extrabold text-xs shadow-sm cursor-pointer">Update Password</button>
            </form>
          `;
          host.querySelector('[data-acc-back]').onclick = () => Router.navigate('account', { sub: 'overview' }, { direction: 'backward' });
          host.querySelector('#spaPwForm').onsubmit = async (e) => {
            e.preventDefault();
            const currentPassword = host.querySelector('#spaCurPw').value;
            const newPassword = host.querySelector('#spaNewPw').value;
            const confirmPassword = host.querySelector('#spaConfPw').value;
            if (newPassword !== confirmPassword) {
              renderSub('password', 'New passwords do not match.', true);
              return;
            }
            const res = await fetch(`${API_BASE}/api/auth/change-password`, {
              method: 'POST',
              credentials: 'include',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ currentPassword, newPassword, confirmPassword })
            });
            const data = await res.json();
            if (data.ok) {
              Router.navigate('account', { sub: 'overview', msg: 'Password updated successfully!' }, { direction: 'backward' });
            } else {
              renderSub('password', data.error || 'Password update failed.', true);
            }
          };
          return;
        }

        if (sub === 'bets') {
          host.innerHTML = `
            <div class="flex items-center gap-2.5 mb-4">
              <button type="button" data-acc-back class="w-9 h-9 -ml-1 rounded-xl bg-[#252529] border border-white/10 flex items-center justify-center text-white cursor-pointer">
                <svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2.3" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M19 12H5m6 6-6-6 6-6"/></svg>
              </button>
              <h1 class="text-[20px] font-extrabold text-white">My Bet History</h1>
            </div>
            <div id="spaAccBetsList" class="space-y-2.5"><div class="py-8 text-center text-xs text-slate-400">Loading bets...</div></div>
          `;
          host.querySelector('[data-acc-back]').onclick = () => Router.navigate('account', { sub: 'overview' }, { direction: 'backward' });
          try {
            const res = await fetch(`${API_BASE}/api/account/bets`, { credentials: 'include' });
            const data = await res.json();
            const bets = data.bets || [];
            const listEl = host.querySelector('#spaAccBetsList');
            listEl.innerHTML = bets.length === 0
              ? `<div class="bg-[#252529] border border-white/10 rounded-2xl p-8 text-center text-xs text-slate-400">No bets placed yet.</div>`
              : bets.slice(0, 30).map(b => {
                  const won = Number(b.payout) > 0;
                  return `
                    <div class="bg-[#252529] border border-white/10 rounded-2xl p-3.5 flex items-center justify-between">
                      <div>
                        <div class="text-xs font-extrabold text-white">${esc(b.game)}</div>
                        <div class="text-[10.5px] text-slate-400">Stake ₹${formatINR(b.stake)} • ${Number(b.multiplier || 0).toFixed(2)}x</div>
                      </div>
                      <div class="text-right">
                        <div class="text-xs font-extrabold ${won ? 'text-emerald-400' : 'text-rose-400'} tabular-nums">${won ? '+₹' + formatINR(b.payout) : '-₹' + formatINR(b.stake)}</div>
                        <div class="text-[10px] text-slate-400">${formatFriendlyTimestamp(b.created_at)}</div>
                      </div>
                    </div>
                  `;
                }).join('');
          } catch (_) {}
          return;
        }

        // OVERVIEW
        host.innerHTML = `
          <h1 class="text-[23px] font-extrabold text-white tracking-tight mb-3.5">Account</h1>
          ${alertHtml}

          <div class="bg-[#252529] border border-[#E5B95C]/30 rounded-3xl p-4 shadow-sm flex items-center gap-3.5 mb-4">
            <div class="w-14 h-14 rounded-2xl bg-gradient-to-br from-[#F8E7A6] via-[#E7C671] to-[#C99C3E] text-[#261804] font-black text-lg flex items-center justify-center shadow-sm shrink-0">
              ${esc(initials)}
            </div>
            <div class="min-w-0 flex-1">
              <div class="flex items-center gap-2">
                <h2 class="text-base font-extrabold text-white truncate">${esc(user.name)}</h2>
                <span class="px-2 py-0.5 rounded-full text-[9.5px] font-extrabold uppercase ${user.role === 'admin' ? 'bg-[#E5B95C]/20 text-[#F3D37E]' : 'bg-emerald-500/20 text-emerald-300'}">${esc(user.role || 'Player')}</span>
              </div>
              <div class="text-xs text-slate-400 truncate mt-0.5">${esc(user.email)}</div>
              <div class="text-[11px] font-bold text-[#F3D37E] mt-1">Balance: ₹${formatINR(bal)}</div>
            </div>
          </div>

          <div class="space-y-2.5">
            <button type="button" data-acc-go="profile" class="w-full bg-[#252529] border border-white/10 hover:border-[#E5B95C]/40 rounded-2xl px-4 py-3.5 flex items-center justify-between text-left active:scale-[0.99] transition cursor-pointer">
              <span class="text-xs font-extrabold text-white inline-flex items-center gap-2.5">
                <svg aria-hidden="true" class="w-4 h-4 text-[#E6C36C] shrink-0 pointer-events-none" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path stroke-linecap="round" d="M5 20c0-3.5 3.1-6 7-6s7 2.5 7 6"/></svg>
                <span>Profile Details</span>
              </span>
              <span class="text-[#E6C36C]">&rarr;</span>
            </button>
            <button type="button" data-acc-go="password" class="w-full bg-[#252529] border border-white/10 hover:border-[#E5B95C]/40 rounded-2xl px-4 py-3.5 flex items-center justify-between text-left active:scale-[0.99] transition cursor-pointer">
              <span class="text-xs font-extrabold text-white inline-flex items-center gap-2.5">
                <svg aria-hidden="true" class="w-4 h-4 text-[#E6C36C] shrink-0 pointer-events-none" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><rect x="4" y="11" width="16" height="10" rx="2"/><path stroke-linecap="round" d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>
                <span>Change Password</span>
              </span>
              <span class="text-[#E6C36C]">&rarr;</span>
            </button>
            <button type="button" data-acc-go="bets" class="w-full bg-[#252529] border border-white/10 hover:border-[#E5B95C]/40 rounded-2xl px-4 py-3.5 flex items-center justify-between text-left active:scale-[0.99] transition cursor-pointer">
              <span class="text-xs font-extrabold text-white inline-flex items-center gap-2.5">
                <svg aria-hidden="true" class="w-4 h-4 text-[#E6C36C] shrink-0 pointer-events-none" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="4"/><circle cx="8.5" cy="8.5" r="1.2" fill="currentColor"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/><circle cx="15.5" cy="15.5" r="1.2" fill="currentColor"/></svg>
                <span>My Bet History</span>
              </span>
              <span class="text-[#E6C36C]">&rarr;</span>
            </button>
            <button type="button" id="spaAccWalletBtn" class="w-full bg-[#252529] border border-white/10 hover:border-[#E5B95C]/40 rounded-2xl px-4 py-3.5 flex items-center justify-between text-left active:scale-[0.99] transition cursor-pointer">
              <span class="text-xs font-extrabold text-white inline-flex items-center gap-2.5">
                <svg aria-hidden="true" class="w-4 h-4 text-[#E6C36C] shrink-0 pointer-events-none" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><rect x="3" y="6" width="18" height="14" rx="3"/><path d="M16 13h.01M3 10h18"/></svg>
                <span>Wallet &amp; Transactions</span>
              </span>
              <span class="text-[#E6C36C]">&rarr;</span>
            </button>
            <a href="support.html" class="w-full bg-[#252529] border border-white/10 hover:border-[#E5B95C]/40 rounded-2xl px-4 py-3.5 flex items-center justify-between text-left active:scale-[0.99] transition">
              <span class="text-xs font-extrabold text-white inline-flex items-center gap-2.5">
                <svg aria-hidden="true" class="w-4 h-4 text-[#E6C36C] shrink-0 pointer-events-none" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M4 13v-1a8 8 0 0 1 16 0v1"/><rect x="3" y="13" width="4" height="6" rx="1.5"/><rect x="17" y="13" width="4" height="6" rx="1.5"/></svg>
                <span>24/7 Customer Support</span>
              </span>
              <span class="text-[#E6C36C]">&rarr;</span>
            </a>
            ${user.role === 'admin' ? `
              <a href="admin.html" class="w-full bg-[#E5B95C]/15 border border-[#E5B95C]/35 rounded-2xl px-4 py-3.5 flex items-center justify-between text-left">
                <span class="text-xs font-extrabold text-[#F3D37E] inline-flex items-center gap-2.5">
                  <svg aria-hidden="true" class="w-4 h-4 text-[#F3D37E] shrink-0 pointer-events-none" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
                  <span>Admin Control Panel</span>
                </span>
                <span class="text-[#F3D37E]">&rarr;</span>
              </a>
            ` : ''}
            <button type="button" id="spaAccLogoutBtn" class="w-full bg-rose-500/15 border border-rose-400/35 rounded-2xl px-4 py-3.5 flex items-center justify-center text-xs font-extrabold text-rose-300 active:scale-[0.99] transition cursor-pointer mt-2">
              Sign Out
            </button>
          </div>
        `;

        host.querySelectorAll('[data-acc-go]').forEach(btn => {
          btn.onclick = () => Router.navigate('account', { sub: btn.dataset.accGo }, { direction: 'forward' });
        });
        host.querySelector('#spaAccWalletBtn').onclick = () => Router.navigate('wallet');
        host.querySelector('#spaAccLogoutBtn').onclick = () => window.PrimebetAuth?.logout();
      }

      section._onActivate = (params = {}) => {
        renderSub(params.sub || 'overview', params.msg || null, false);
      };
      return section;
    },

    // -------------------------------------------------------------------------
    // 10. IN-APP ZERO-RELOAD LOGIN & SIGN UP VIEW
    // -------------------------------------------------------------------------
    auth() {
      const section = document.createElement('section');
      section.id = 'spaView-auth';
      section.setAttribute('data-spa-auth-view', '1');
      section.className = 'spa-view px-4 pt-4 pb-8';
      section.tabIndex = -1;

      let mode = 'login';
      let returnView = 'home';
      let returnSub = '';

      section.innerHTML = `
        <div class="bg-[#252529] border border-[#E5B95C]/25 rounded-3xl p-5 shadow-xl">
          <div class="grid grid-cols-2 gap-1 bg-[#1B1B1E] p-1 rounded-2xl mb-5 text-xs font-extrabold border border-white/10">
            <button type="button" id="spaAuthTabLogin" class="py-2.5 rounded-xl bg-gradient-to-b from-[#F8E7A6] to-[#C99C3E] text-[#261804] shadow-xs cursor-pointer">Log In</button>
            <button type="button" id="spaAuthTabSignup" class="py-2.5 rounded-xl text-slate-400 cursor-pointer">Create Account</button>
          </div>

          <h1 id="spaAuthTitle" class="text-xl font-black text-white">Welcome Back</h1>
          <p id="spaAuthSub" class="text-xs text-slate-400 mt-0.5 mb-4">Sign in to play, spin rewards, and manage your wallet.</p>

          <div id="spaAuthAlert" class="hidden mb-4 p-3 rounded-2xl text-xs font-bold border"></div>

          <!-- LOGIN FORM -->
          <form id="spaLoginForm" class="space-y-3.5">
            <div>
              <label class="block text-xs font-bold text-slate-300 mb-1">Email or Phone Number</label>
              <input type="text" id="spaLoginId" required autocomplete="username" placeholder="Enter email or 10-digit phone"
                     class="w-full px-3.5 py-2.5 rounded-xl bg-[#1B1B1E] border border-white/10 text-xs font-semibold text-white placeholder-slate-500 focus:outline-none focus:border-[#E5B95C]">
            </div>
            <div>
              <label class="block text-xs font-bold text-slate-300 mb-1">Password</label>
              <input type="password" id="spaLoginPw" required autocomplete="current-password" placeholder="Enter your password"
                     class="w-full px-3.5 py-2.5 rounded-xl bg-[#1B1B1E] border border-white/10 text-xs font-semibold text-white placeholder-slate-500 focus:outline-none focus:border-[#E5B95C]">
            </div>
            <button type="submit" id="spaLoginBtn" class="w-full py-3.5 rounded-2xl bg-gradient-to-b from-[#F8E7A6] via-[#E7C671] to-[#C99C3E] text-[#261804] font-extrabold text-xs shadow-md cursor-pointer">
              Log In &rarr;
            </button>
          </form>

          <!-- SIGNUP FORM -->
          <form id="spaSignupForm" class="hidden space-y-3">
            <div>
              <label class="block text-xs font-bold text-slate-300 mb-1">Full Name</label>
              <input type="text" id="spaRegName" required placeholder="Enter your full name"
                     class="w-full px-3.5 py-2.5 rounded-xl bg-[#1B1B1E] border border-white/10 text-xs font-semibold text-white placeholder-slate-500 focus:outline-none focus:border-[#E5B95C]">
            </div>
            <div>
              <label class="block text-xs font-bold text-slate-300 mb-1">Email Address</label>
              <input type="email" id="spaRegEmail" required placeholder="you@example.com"
                     class="w-full px-3.5 py-2.5 rounded-xl bg-[#1B1B1E] border border-white/10 text-xs font-semibold text-white placeholder-slate-500 focus:outline-none focus:border-[#E5B95C]">
            </div>
            <div>
              <label class="block text-xs font-bold text-slate-300 mb-1">Mobile Number</label>
              <input type="tel" id="spaRegPhone" required placeholder="10-digit mobile number"
                     class="w-full px-3.5 py-2.5 rounded-xl bg-[#1B1B1E] border border-white/10 text-xs font-semibold text-white placeholder-slate-500 focus:outline-none focus:border-[#E5B95C]">
            </div>
            <div class="grid grid-cols-2 gap-2">
              <div>
                <label class="block text-xs font-bold text-slate-300 mb-1">Password</label>
                <input type="password" id="spaRegPw" required minlength="6" placeholder="Min 6 chars"
                       class="w-full px-3 py-2.5 rounded-xl bg-[#1B1B1E] border border-white/10 text-xs font-semibold text-white placeholder-slate-500">
              </div>
              <div>
                <label class="block text-xs font-bold text-slate-300 mb-1">Confirm</label>
                <input type="password" id="spaRegConf" required minlength="6" placeholder="Repeat"
                       class="w-full px-3 py-2.5 rounded-xl bg-[#1B1B1E] border border-white/10 text-xs font-semibold text-white placeholder-slate-500">
              </div>
            </div>
            <div>
              <div class="flex items-center justify-between mb-1">
                <label class="text-xs font-bold text-slate-300">Security Check</label>
                <button type="button" id="spaRefreshCaptcha" class="text-[11px] font-bold text-[#F3D37E] cursor-pointer">Refresh</button>
              </div>
              <div class="flex items-center gap-2">
                <div id="spaCaptchaSvg" class="h-11 px-2 rounded-xl bg-[#121214] border border-white/10 flex items-center justify-center shrink-0 min-w-[116px] overflow-hidden text-xs text-white">...</div>
                <input type="hidden" id="spaCaptchaId">
                <input type="text" id="spaCaptchaAns" required placeholder="Answer"
                       class="flex-1 px-3 py-2.5 rounded-xl bg-[#1B1B1E] border border-white/10 text-xs font-extrabold text-white">
              </div>
            </div>
            <button type="submit" id="spaSignupBtn" class="w-full py-3.5 rounded-2xl bg-gradient-to-b from-[#F8E7A6] via-[#E7C671] to-[#C99C3E] text-[#261804] font-extrabold text-xs shadow-md cursor-pointer">
              Create Free Account &rarr;
            </button>
          </form>
        </div>
      `;

      const alertEl = section.querySelector('#spaAuthAlert');
      function setAlert(msg, isErr = true) {
        if (!msg) {
          alertEl.classList.add('hidden');
          return;
        }
        alertEl.className = `mb-4 p-3 rounded-2xl text-xs font-bold border ${isErr ? 'bg-rose-500/15 text-rose-300 border-rose-400/35' : 'bg-emerald-500/15 text-emerald-300 border-emerald-400/35'}`;
        alertEl.textContent = msg;
      }

      async function loadCaptcha() {
        const box = section.querySelector('#spaCaptchaSvg');
        box.textContent = 'Loading...';
        try {
          const res = await fetch(`${API_BASE}/api/auth/captcha`, { credentials: 'include' });
          const data = await res.json();
          if (data.ok) {
            section.querySelector('#spaCaptchaId').value = data.captchaId;
            box.innerHTML = data.svg;
            section.querySelector('#spaCaptchaAns').value = '';
          }
        } catch (_) {
          box.textContent = 'Tap Refresh';
        }
      }

      function switchAuthMode(nextMode) {
        mode = nextMode === 'signup' ? 'signup' : 'login';
        setAlert(null);
        const loginTab = section.querySelector('#spaAuthTabLogin');
        const signupTab = section.querySelector('#spaAuthTabSignup');
        const loginForm = section.querySelector('#spaLoginForm');
        const signupForm = section.querySelector('#spaSignupForm');

        if (mode === 'signup') {
          signupTab.className = 'py-2.5 rounded-xl bg-gradient-to-b from-[#F8E7A6] to-[#C99C3E] text-[#261804] shadow-xs cursor-pointer';
          loginTab.className = 'py-2.5 rounded-xl text-slate-400 cursor-pointer';
          section.querySelector('#spaAuthTitle').textContent = 'Create Account';
          section.querySelector('#spaAuthSub').textContent = 'Join PRIMEBET99 for instant games & rewards.';
          loginForm.classList.add('hidden');
          signupForm.classList.remove('hidden');
          loadCaptcha();
        } else {
          loginTab.className = 'py-2.5 rounded-xl bg-gradient-to-b from-[#F8E7A6] to-[#C99C3E] text-[#261804] shadow-xs cursor-pointer';
          signupTab.className = 'py-2.5 rounded-xl text-slate-400 cursor-pointer';
          section.querySelector('#spaAuthTitle').textContent = 'Welcome Back';
          section.querySelector('#spaAuthSub').textContent = 'Sign in to play, spin rewards, and manage your wallet.';
          signupForm.classList.add('hidden');
          loginForm.classList.remove('hidden');
        }
      }

      section.querySelector('#spaAuthTabLogin').onclick = () => switchAuthMode('login');
      section.querySelector('#spaAuthTabSignup').onclick = () => switchAuthMode('signup');
      section.querySelector('#spaRefreshCaptcha').onclick = loadCaptcha;

      section.querySelector('#spaLoginForm').onsubmit = async (e) => {
        e.preventDefault();
        const btn = section.querySelector('#spaLoginBtn');
        btn.disabled = true;
        btn.textContent = 'Signing in...';
        try {
          const res = await fetch(`${API_BASE}/api/auth/login`, {
            method: 'POST',
            credentials: 'include',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              identifier: section.querySelector('#spaLoginId').value.trim(),
              password: section.querySelector('#spaLoginPw').value
            })
          });
          const data = await res.json();
          if (data.ok) {
            if (data.token) localStorage.setItem('primebet_token', data.token);
            if (data.user) localStorage.setItem('primebet_user', JSON.stringify(data.user));
            await window.PrimebetAuth?.fetchSession();
            if (data.user?.role === 'admin') {
              window.location.href = 'admin.html';
              return;
            }
            Router.navigate(returnView || 'home', returnSub ? { sub: returnSub } : {}, { replaceState: true });
          } else {
            setAlert(data.error || 'Invalid credentials.');
          }
        } catch (_) {
          setAlert('Network error. Please try again.');
        } finally {
          btn.disabled = false;
          btn.innerHTML = 'Log In &rarr;';
        }
      };

      section.querySelector('#spaSignupForm').onsubmit = async (e) => {
        e.preventDefault();
        const password = section.querySelector('#spaRegPw').value;
        const confirmPassword = section.querySelector('#spaRegConf').value;
        if (password !== confirmPassword) {
          setAlert('Passwords do not match.');
          return;
        }
        const btn = section.querySelector('#spaSignupBtn');
        btn.disabled = true;
        btn.textContent = 'Creating account...';
        try {
          const res = await fetch(`${API_BASE}/api/auth/signup`, {
            method: 'POST',
            credentials: 'include',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              name: section.querySelector('#spaRegName').value.trim(),
              email: section.querySelector('#spaRegEmail').value.trim(),
              phone: section.querySelector('#spaRegPhone').value.trim(),
              password,
              confirmPassword,
              captchaId: section.querySelector('#spaCaptchaId').value,
              captchaSolution: section.querySelector('#spaCaptchaAns').value.trim()
            })
          });
          const data = await res.json();
          if (data.ok) {
            if (data.token) localStorage.setItem('primebet_token', data.token);
            if (data.user) localStorage.setItem('primebet_user', JSON.stringify(data.user));
            await window.PrimebetAuth?.fetchSession();
            Router.navigate(returnView || 'home', returnSub ? { sub: returnSub } : {}, { replaceState: true });
          } else {
            setAlert(data.error || 'Registration failed.');
            loadCaptcha();
          }
        } catch (_) {
          setAlert('Network error during registration.');
          loadCaptcha();
        } finally {
          btn.disabled = false;
          btn.innerHTML = 'Create Free Account &rarr;';
        }
      };

      section._onActivate = (params = {}) => {
        returnView = params.returnView || 'home';
        returnSub = params.returnSub || '';
        switchAuthMode(params.mode || 'login');
      };
      return section;
    }
  };

  // ===========================================================================
  // ROUTER CORE & IN-APP FULL-SCREEN GAME STAGE
  // ===========================================================================
  const Router = {
    initialized: false,
    currentView: 'home',
    currentParams: {},
    activeGameUrl: null,

    init() {
      if (this.initialized) return;
      const viewport = document.getElementById('mobileSpaViewport');
      if (!viewport) return;
      this.initialized = true;

      injectSpaStyles();
      this.ensureGameStage();
      this.bindMobileShellLinks();

      if (window.PrimebetAuth && typeof window.PrimebetAuth.onChange === 'function') {
        window.PrimebetAuth.onChange((auth) => {
          if (auth.initialized && !auth.authenticated && PROTECTED_VIEWS.has(this.currentView)) {
            this.navigate('auth', { mode: 'login', returnView: this.currentView, returnSub: this.currentParams?.sub || '' }, { replaceState: true });
          }
        });
      }

      window.addEventListener('popstate', (event) => {
        const st = event.state || {};
        if (this.activeGameUrl && !st.spaGame) {
          this.closeGame({ fromPopState: true });
        }
        if (st.spaGame) {
          this.openGame(st.spaGame, st.spaGameTitle || 'Game', { fromPopState: true });
          return;
        }
        const params = new URLSearchParams(window.location.search);
        const targetView = st.spaView || params.get('view') || 'home';
        const targetParams = st.spaParams || Object.fromEntries(params.entries());
        this.navigate(targetView, targetParams, { fromPopState: true, direction: 'backward' });
      });

      // Handle initial deep-link (?view=games, ?view=wallet&sub=deposit, ?gameStage=...)
      const params = new URLSearchParams(window.location.search);
      const initialView = params.get('view');
      const initialGame = params.get('gameStage');
      if (initialView && initialView !== 'home') {
        const pObj = {};
        params.forEach((v, k) => { if (k !== 'view') pObj[k] = v; });
        this.navigate(initialView, pObj, { replaceState: true, skipAnimation: true });
      } else {
        window.PrimebetAuth?.setActiveBottomTab('home');
      }
      if (initialGame) {
        this.openGame(initialGame, params.get('title') || 'Game', { fromPopState: true });
      }
    },

    ensureView(viewName) {
      const viewport = document.getElementById('mobileSpaViewport');
      if (!viewport) return null;
      let el = document.getElementById(`spaView-${viewName}`);
      if (!el) {
        const builder = VIEW_BUILDERS[viewName];
        if (!builder) return document.getElementById('spaView-home');
        el = builder();
        el.classList.add('inactive');
        el.setAttribute('aria-hidden', 'true');
        el.setAttribute('inert', '');
        viewport.appendChild(el);
      }
      return el;
    },

    computeDirection(prevView, nextView, prevParams = {}, nextParams = {}) {
      if (prevView === nextView) {
        if (prevParams.sub && (!nextParams.sub || nextParams.sub === 'overview')) return 'backward';
        if ((!prevParams.sub || prevParams.sub === 'overview') && nextParams.sub && nextParams.sub !== 'overview') return 'forward';
        return 'forward';
      }
      const a = VIEW_ORDER[prevView] ?? 0;
      const b = VIEW_ORDER[nextView] ?? 0;
      return b >= a ? 'forward' : 'backward';
    },

    buildUrl(viewName, params = {}) {
      const url = new URL(window.location.origin + '/index.html');
      if (viewName && viewName !== 'home') {
        url.searchParams.set('view', viewName);
      }
      Object.entries(params || {}).forEach(([k, v]) => {
        if (v !== undefined && v !== null && v !== '' && k !== 'msg') {
          url.searchParams.set(k, String(v));
        }
      });
      const qs = url.searchParams.toString();
      return '/' + (qs ? `?${qs}` : '');
    },

    navigate(viewName, params = {}, options = {}) {
      if (!this.initialized) this.init();

      // Protected views (Wallet, Rewards & sub-rewards, Account) redirect straight to Login when logged out
      if (PROTECTED_VIEWS.has(viewName)) {
        const hasStoredToken = !!localStorage.getItem('primebet_token');
        const isLoggedOut = (window.PrimebetAuth && window.PrimebetAuth.initialized)
          ? !window.PrimebetAuth.authenticated
          : !hasStoredToken;
        if (isLoggedOut) {
          const requestedView = viewName;
          viewName = 'auth';
          params = { mode: 'login', returnView: requestedView, returnSub: params.sub || '' };
        }
      }

      if (!VIEW_BUILDERS[viewName] && viewName !== 'home') {
        viewName = 'home';
      }

      if (VIEW_TITLES[viewName]) {
        document.title = VIEW_TITLES[viewName];
      }

      if (this.activeGameUrl) {
        this.closeGame({ silentUrl: true });
      }

      const prevView = this.currentView;
      const prevParams = this.currentParams;
      const direction = options.direction || this.computeDirection(prevView, viewName, prevParams, params);

      const targetEl = this.ensureView(viewName);
      if (!targetEl) return;

      this.currentView = viewName;
      this.currentParams = { ...params };

      const applyDomSwitch = () => {
        document.querySelectorAll('#mobileSpaViewport > .spa-view').forEach(v => {
          if (v === targetEl) {
            v.classList.remove('inactive');
            v.setAttribute('aria-hidden', 'false');
            v.removeAttribute('inert');
          } else {
            v.classList.add('inactive');
            v.setAttribute('aria-hidden', 'true');
            v.setAttribute('inert', '');
          }
        });
        if (typeof targetEl._onActivate === 'function') {
          targetEl._onActivate(params);
        }
        window.scrollTo({ top: 0, behavior: 'instant' });
        targetEl.focus({ preventScroll: true });
      };

      if (!options.skipAnimation && typeof document.startViewTransition === 'function') {
        try {
          document.startViewTransition({
            update: applyDomSwitch,
            types: [direction]
          });
        } catch (_) {
          applyDomSwitch();
        }
      } else {
        applyDomSwitch();
      }

      window.PrimebetAuth?.setActiveBottomTab(viewName);

      if (!options.fromPopState) {
        const nextUrl = this.buildUrl(viewName, params);
        const stateObj = { spaView: viewName, spaParams: params };
        if (options.replaceState) {
          window.history.replaceState(stateObj, '', nextUrl);
        } else {
          window.history.pushState(stateObj, '', nextUrl);
        }
      }
    },

    back(fallbackView = 'home', fallbackParams = {}) {
      this.navigate(fallbackView, fallbackParams, { direction: 'backward' });
    },

    // =========================================================================
    // FULL-SCREEN IN-APP GAME STAGE (100dvh, Zero Browser Reload)
    // =========================================================================
    ensureGameStage() {
      if (document.getElementById('spaGameStage')) return;
      const stage = document.createElement('div');
      stage.id = 'spaGameStage';
      stage.setAttribute('aria-hidden', 'true');
      stage.innerHTML = `
        <div class="h-11 px-3 bg-[#0B1022] border-b border-white/10 flex items-center justify-between shrink-0 select-none">
          <button type="button" id="spaStageCloseBtn" class="px-2.5 py-1 rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-extrabold flex items-center gap-1.5 active:scale-95 transition cursor-pointer">
            <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2.4" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M19 12H5m6 6-6-6 6-6"/></svg>
            <span>Lobby</span>
          </button>
          <div class="flex items-center gap-1.5 min-w-0">
            <span class="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
            <span id="spaStageTitle" class="text-xs font-black text-white tracking-tight truncate">Game</span>
          </div>
          <button type="button" id="spaStageDepositBtn" class="px-2.5 py-1 rounded-xl bg-gradient-to-b from-[#FFE252] to-[#F59E0B] text-slate-950 text-[11px] font-extrabold shadow-xs active:scale-95 transition cursor-pointer">
            + Deposit
          </button>
        </div>
        <div id="spaStageFrameHost" class="flex-1 w-full relative bg-[#070B18] overflow-hidden"></div>
      `;
      document.body.appendChild(stage);

      stage.querySelector('#spaStageCloseBtn').onclick = () => this.closeGame();
      stage.querySelector('#spaStageDepositBtn').onclick = () => this.closeGameAndNavigate('wallet', { sub: 'deposit' });
    },

    openGame(gameUrl, title = 'Game', options = {}) {
      const cleanTarget = String(gameUrl || '').split('?')[0].toLowerCase();
      const isNativeMobilePage =
        cleanTarget.endsWith('aviator.html') ||
        cleanTarget.endsWith('mines.html') ||
        cleanTarget.endsWith('dice.html') ||
        cleanTarget.endsWith('plinko.html') ||
        cleanTarget.endsWith('hilo.html') ||
        cleanTarget.endsWith('thimbles.html') ||
        cleanTarget.endsWith('colour-trading.html');

      if (isNativeMobilePage) {
        window.location.href = gameUrl;
        return;
      }
      this.ensureGameStage();
      const stage = document.getElementById('spaGameStage');
      const frameHost = document.getElementById('spaStageFrameHost');
      const titleEl = document.getElementById('spaStageTitle');

      const sep = gameUrl.includes('?') ? '&' : '?';
      const embedSrc = gameUrl.includes('embed=1') ? gameUrl : `${gameUrl}${sep}embed=1`;

      this.activeGameUrl = gameUrl;
      if (titleEl) titleEl.textContent = title;
      frameHost.innerHTML = `<iframe src="${esc(embedSrc)}" title="${esc(title)}" class="w-full h-full border-0 bg-[#070B18]" allow="autoplay"></iframe>`;

      stage.classList.add('is-open');
      stage.setAttribute('aria-hidden', 'false');

      const bottomNav = document.getElementById('primebetMobileBottomNav');
      if (bottomNav) bottomNav.style.display = 'none';

      if (!options.fromPopState) {
        window.history.pushState(
          { spaView: this.currentView, spaParams: this.currentParams, spaGame: gameUrl, spaGameTitle: title },
          '',
          `/?gameStage=${encodeURIComponent(gameUrl)}&title=${encodeURIComponent(title)}`
        );
      }
    },

    closeGame(options = {}) {
      const stage = document.getElementById('spaGameStage');
      const frameHost = document.getElementById('spaStageFrameHost');
      if (!stage || !this.activeGameUrl) return;

      this.activeGameUrl = null;
      stage.classList.remove('is-open');
      stage.setAttribute('aria-hidden', 'true');

      setTimeout(() => {
        if (!this.activeGameUrl && frameHost) frameHost.innerHTML = '';
      }, 280);

      const bottomNav = document.getElementById('primebetMobileBottomNav');
      if (bottomNav) bottomNav.style.display = '';

      window.PrimebetAuth?.fetchSession();
      window.fetchLivePlatformStats?.();

      if (!options.fromPopState && !options.silentUrl) {
        const nextUrl = this.buildUrl(this.currentView, this.currentParams);
        window.history.pushState({ spaView: this.currentView, spaParams: this.currentParams }, '', nextUrl);
      }
    },

    closeGameAndNavigate(viewName, params = {}) {
      this.closeGame({ silentUrl: true });
      this.navigate(viewName, params);
    },

    // Intercept links inside #mobileDashboard so tapping anything on mobile never triggers a browser reload
    bindMobileShellLinks() {
      const mobDash = document.getElementById('mobileDashboard');
      if (!mobDash) return;

      mobDash.addEventListener('click', (e) => {
        const link = e.target.closest('a[href]');
        if (!link) return;
        const rawHref = link.getAttribute('href') || '';
        const href = rawHref.toLowerCase();

        if (!href || href.startsWith('http') || href.startsWith('#') || href.includes('support.html') || href.includes('admin.html')) {
          return;
        }

        e.preventDefault();
        e.stopPropagation();

        if (href.includes('index.html')) {
          this.navigate('home');
        } else if (href.includes('games.html')) {
          if (href.includes('game=aviator')) this.navigate('aviator-detail');
          else this.navigate('games');
        } else if (href.includes('wallet.html')) {
          const sub = href.includes('tab=deposit') ? 'deposit' : (href.includes('tab=withdraw') ? 'withdraw' : 'overview');
          this.navigate('wallet', { sub });
        } else if (href.includes('account.html')) {
          this.navigate('account');
        } else if (href.includes('auth.html')) {
          const mode = href.includes('signup') ? 'signup' : 'login';
          this.navigate('auth', { mode });
        } else if (href.includes('tournaments.html')) {
          const gameParam = href.includes('game=pubg') ? 'pubg' : (href.includes('game=freefire') ? 'freefire' : (href.includes('game=casino') ? 'casino' : 'all'));
          this.navigate('tournaments', { game: gameParam });
        } else if (href.endsWith('.html')) {
          const gameNames = {
            'aviator.html': 'Aviator',
            'colour-trading.html': 'Colour Trading',
            'mines.html': 'Mines',
            'dice.html': 'Dice',
            'plinko.html': 'Plinko',
            'hilo.html': 'Hi-Lo Cards',
            'thimbles.html': 'Thimbles'
          };
          const cleanFile = rawHref.split('?')[0];
          this.openGame(rawHref, gameNames[cleanFile] || 'Game');
        }
      }, true);
    }
  };

  window.PrimebetRouter = Router;

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => Router.init());
  } else {
    Router.init();
  }
})();
