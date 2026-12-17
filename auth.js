/**
 * PRIMEBET99 — Central Authentication, Wallet Sync, Standalone Lucky Spin & Mobile Dock Engine
 * Powers session state, balance privacy toggle, light-dismiss dialogs, mobile navigation drawer,
 * standalone centered Lucky Spin wheel modal, zero-reload SPA tab routing, and the 5-tab bottom dock.
 */

(function () {
  'use strict';

  // Prevent flash of restricted items before session check resolves,
  // and prevent any flash of legacy desktop UI on mobile game pages (<1024px)
  try {
    const pageFile = ((window.location && window.location.pathname.split('/').pop()) || '').replace(/\.html$/i, '').toLowerCase();
    const isMgGame = ['mines', 'dice', 'plinko', 'hilo', 'thimbles'].includes(pageFile);
    const isAnyGame = isMgGame || pageFile === 'colour-trading' || pageFile === 'aviator';
    const isMobileScreen = true;

    if (isMgGame && isMobileScreen) {
      document.documentElement.classList.add('dark');
      document.documentElement.classList.add('mg-preboot');
    }

    const authNavStyle = document.createElement('style');
    authNavStyle.id = 'primebet-auth-nav-rules';
    authNavStyle.textContent = `
      [data-nav-auth="user"],
      [data-nav-auth="admin"],
      #mobileMainBalanceCard,
      #adminPanelBtn,
      [data-admin-only] {
        display: none !important;
      }
    `;
    (document.head || document.documentElement).appendChild(authNavStyle);

    const isAviator = pageFile === 'aviator';
    const prebootStyle = document.createElement('style');
    prebootStyle.id = 'primebet-game-preboot-css';
    prebootStyle.textContent = `
      html.mg-preboot,
      html.mg-preboot body {
        background: #101012 !important;
        color: #F8FAFC !important;
      }
      html.mg-preboot body > :not(#mgRoot):not(#pbGameSplash):not(#primebetMobileBottomNav):not(#authModalOverlay):not(#provablyFairModal):not(#rulesModal) {
        display: none !important;
      }
      #pbGameSplash {
        position: fixed;
        inset: 0;
        z-index: 99999;
        background: ${isAviator ? '#07080D' : '#161618'};
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 14px;
        font-family: 'Plus Jakarta Sans', system-ui, -apple-system, sans-serif;
        transition: opacity 0.28s cubic-bezier(0.22, 1, 0.36, 1), transform 0.28s cubic-bezier(0.22, 1, 0.36, 1);
      }
      #pbGameSplash.pb-splash-hide {
        opacity: 0;
        transform: scale(1.03);
        pointer-events: none;
      }
      #pbGameSplash .pb-splash-logo {
        width: auto;
        height: 76px;
        padding: 12px 24px;
        border-radius: 18px;
        background: #252529;
        border: 1px solid rgba(229, 185, 92, 0.35);
        box-shadow: 0 10px 28px rgba(0, 0, 0, 0.45);
        display: flex;
        align-items: center;
        justify-content: center;
        animation: pbSplashPulse 1.1s ease-in-out infinite alternate;
      }
      #pbGameSplash .pb-splash-title {
        font-size: 16px;
        font-weight: 900;
        letter-spacing: -0.02em;
        color: #FFFFFF;
      }
      #pbGameSplash .pb-splash-title i {
        font-style: normal;
        color: #E6C36C;
      }
      #pbGameSplash .pb-splash-bar {
        width: 120px;
        height: 5px;
        border-radius: 999px;
        background: #2B2B31;
        overflow: hidden;
        position: relative;
      }
      #pbGameSplash .pb-splash-bar::after {
        content: "";
        position: absolute;
        inset: 0;
        width: 55%;
        border-radius: 999px;
        background: linear-gradient(90deg, #FDE047, #FACC15, #F59E0B);
        animation: pbSplashSlide 0.75s ease-in-out infinite alternate;
      }
      @keyframes pbSplashPulse {
        0% { transform: translateY(0) scale(0.97); }
        100% { transform: translateY(-4px) scale(1.03); }
      }
      @keyframes pbSplashSlide {
        0% { transform: translateX(-15%); }
        100% { transform: translateX(95%); }
      }
    `;
    (document.head || document.documentElement).appendChild(prebootStyle);

    if (isAnyGame && isMobileScreen) {
      const mountSplash = () => {
        if (!document.body || document.getElementById('pbGameSplash')) return;
        const splash = document.createElement('div');
        splash.id = 'pbGameSplash';
        splash.innerHTML = `
          <div class="pb-splash-logo">
            <img src="imgs/lotus999-logo.png" alt="Lotus 999" style="height:46px;width:auto;object-fit:contain;display:block;" />
          </div>
          <div class="pb-splash-bar"></div>
        `;
        document.body.insertBefore(splash, document.body.firstChild);
      };
      if (document.body) {
        mountSplash();
      } else {
        document.addEventListener('readystatechange', mountSplash, { once: true });
        new MutationObserver((_, obs) => {
          if (document.body) {
            mountSplash();
            obs.disconnect();
          }
        }).observe(document.documentElement, { childList: true });
      }
      window.__dismissPbGameSplash = function (delayMs = 140) {
        setTimeout(() => {
          const s = document.getElementById('pbGameSplash');
          if (!s) return;
          s.classList.add('pb-splash-hide');
          setTimeout(() => s.remove(), 300);
        }, delayMs);
      };
      window.addEventListener('load', () => window.__dismissPbGameSplash(180), { once: true });
      setTimeout(() => window.__dismissPbGameSplash && window.__dismissPbGameSplash(0), 1200);
    }
  } catch (e) {}

  const API_BASE = (typeof window !== 'undefined' && window.location && window.location.protocol.startsWith('http') && window.location.port !== '5500')
    ? ''
    : 'http://localhost:8080';

  window.PRIMEBET_API_BASE = API_BASE;

  // Global fetch proxy: resolves /api/... to API_BASE and injects credentials & Bearer token
  if (typeof window !== 'undefined' && window.fetch && !window.__primebetFetchWrapped) {
    window.__primebetFetchWrapped = true;
    const origFetch = window.fetch;
    window.fetch = function (resource, init = {}) {
      let url = resource;
      if (typeof resource === 'string' && resource.startsWith('/api/')) {
        url = `${API_BASE}${resource}`;
      } else if (resource instanceof Request && resource.url.startsWith('/api/')) {
        url = `${API_BASE}${resource.url}`;
      }

      const opts = { ...init };
      if (!opts.credentials) opts.credentials = 'include';

      const token = localStorage.getItem('primebet_token');
      if (token) {
        opts.headers = { ...(opts.headers || {}) };
        if (!opts.headers['Authorization'] && !opts.headers['authorization']) {
          opts.headers['Authorization'] = `Bearer ${token}`;
        }
      }

      return origFetch(url, opts);
    };
  }

  const Auth = {
    user: null,
    authenticated: false,
    balance: 0.00,
    unreadNotifications: 0,
    initialized: false,
    sessionChecked: false,
    _initPromise: null,
    activeMobileTab: null,
    _betInterceptorBound: false,
    _spinWheelAngle: 0,
    _spinCountdownTimer: null,
    _listeners: [],

    onChange(cb) {
      if (typeof cb === 'function') this._listeners.push(cb);
    },

    _notify() {
      this._listeners.forEach(cb => {
        try { cb(this); } catch (e) { console.error(e); }
      });
    },

    isBalanceHidden() {
      return localStorage.getItem('primebet_hide_balance') === '1';
    },

    toggleBalanceHidden() {
      const next = !this.isBalanceHidden();
      localStorage.setItem('primebet_hide_balance', next ? '1' : '0');
      this.syncBalanceReadouts();
      this._notify();
      return next;
    },

    syncBalanceReadouts() {
      const hidden = this.isBalanceHidden();
      const formatted = Number(this.balance || 0).toLocaleString('en-IN', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
      });

      const plainEls = document.querySelectorAll(
        '#headerBalance, #walletBalanceText, #walletText, #walletAvailableBalance, #mobileHeaderBalance, #mobileWalletBalance, .primebet-balance, [data-user-balance]'
      );
      plainEls.forEach(el => {
        el.textContent = hidden ? '••••••' : formatted;
      });

      const prefixedDisplay = document.getElementById('balanceDisplay');
      if (prefixedDisplay) {
        prefixedDisplay.textContent = hidden ? '₹ ••••••••' : `₹ ${formatted}`;
      }

      document.querySelectorAll('[data-balance-eye-open]').forEach(el => {
        el.classList.toggle('hidden', hidden);
      });
      document.querySelectorAll('[data-balance-eye-closed]').forEach(el => {
        el.classList.toggle('hidden', !hidden);
      });
    },

    async init() {
      this.initSecurityNoticeModal();
      const run = async () => {
        try {
          const res = await fetch(`/api/auth/me`, {
            headers: { 'Cache-Control': 'no-cache' }
          });
          const data = await res.json();
          if (data.ok && data.authenticated && data.user) {
            this.user = data.user;
            this.authenticated = true;
            this.balance = Number(data.wallet ? data.wallet.balance : 0.00);
            this.unreadNotifications = Number(data.unreadNotifications || 0);
            localStorage.setItem('primebet_user', JSON.stringify(data.user));
            localStorage.setItem('primebet_balance', this.balance.toFixed(2));
          } else {
            this.user = null;
            this.authenticated = false;
            this.balance = 0.00;
            this.unreadNotifications = 0;
            localStorage.removeItem('primebet_token');
            localStorage.removeItem('primebet_user');
            localStorage.setItem('primebet_balance', '0.00');
          }
        } catch (err) {
          console.warn('[PrimebetAuth] Session sync fallback:', err);
          this.user = null;
          this.authenticated = false;
          this.balance = 0.00;
        }

        this.initialized = true;
        this.sessionChecked = true;
        this.syncBalanceReadouts();
        this.renderHeaderUI();
        this.initMobileExperience();
        this.attachBetInterceptors();
        this._notify();
      };

      this._initPromise = run();
      return this._initPromise;
    },

    async refresh() {
      return this.init();
    },

    async fetchSession() {
      return this.init();
    },

    updateBalance(newBalance) {
      this.balance = Number(newBalance || 0);
      localStorage.setItem('primebet_balance', this.balance.toFixed(2));
      this.syncBalanceReadouts();
      this._notify();
    },

    async logout() {
      try {
        await fetch(`/api/auth/logout`, { method: 'POST' });
      } catch (e) {
        console.error(e);
      }
      localStorage.removeItem('primebet_token');
      localStorage.removeItem('primebet_user');
      localStorage.setItem('primebet_balance', '0.00');
      this.user = null;
      this.authenticated = false;
      this.balance = 0;
      this.unreadNotifications = 0;
      this.syncBalanceReadouts();
      this.renderHeaderUI();
      this._notify();

      if (window.PrimebetRouter) {
        window.PrimebetRouter.navigate('home');
      } else {
        window.location.href = 'index.html';
      }
    },

    navigateMobileOrUrl(viewName, params = {}, fallbackUrl = 'index.html') {
      if (window.PrimebetRouter) {
        window.PrimebetRouter.navigate(viewName, params);
        return;
      }
      window.location.href = fallbackUrl;
    },

    requireAuth(actionCallback, contextMessage = 'You must be logged in to perform this action.') {
      if (this.authenticated) {
        if (typeof actionCallback === 'function') actionCallback();
        return true;
      }
      this.showAuthModal(contextMessage);
      return false;
    },

    async recordRound(gameName, betAmount, multiplier, payout, won, details = {}) {
      if (!this.authenticated) {
        this.showAuthModal(`Log in to place real-money bets on ${gameName}.`);
        throw new Error('AUTH_REQUIRED');
      }

      const res = await fetch(`${API_BASE}/api/games/record-round`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          game: gameName,
          betAmount,
          multiplier,
          payout,
          won,
          details
        })
      });

      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.error || 'Failed to record game round.');
      }

      this.updateBalance(data.balance);
      if (data.liveStats && typeof window.syncLivePlatformStats === 'function') {
        window.syncLivePlatformStats(data.liveStats);
      }
      return data;
    },

    // Modern Web Guidance (light-dismiss-a-dialog):
    // Bind mandatory backdrop light-dismiss fallback for browsers without native `closedBy`
    bindLightDismissDialog(dialog) {
      if (!dialog || dialog.dataset.lightDismissBound === '1') return;
      dialog.dataset.lightDismissBound = '1';

      if (!('closedBy' in HTMLDialogElement.prototype)) {
        dialog.addEventListener('click', (event) => {
          if (event.target !== dialog) return;
          const rect = dialog.getBoundingClientRect();
          const isDialogContent = (
            rect.top <= event.clientY &&
            event.clientY <= rect.top + rect.height &&
            rect.left <= event.clientX &&
            event.clientX <= rect.left + rect.width
          );
          if (isDialogContent) return;
          dialog.close();
        });
      }
    },

    openModalDialog(dialogOrId) {
      const dialog = typeof dialogOrId === 'string' ? document.getElementById(dialogOrId) : dialogOrId;
      if (!dialog) return;
      this.bindLightDismissDialog(dialog);
      if (!dialog.open) {
        dialog.showModal();
      }
    },

    renderHeaderUI() {
      const isAuth = this.authenticated && !!this.user;
      const currentUrl = encodeURIComponent(window.location.pathname + window.location.search);

      // Clean up any accidental guest button injections
      document.getElementById('primebetLoggedOutActions')?.remove();

      // 1. Explicit Logged-Out Containers (Desktop Only)
      const loggedOutContainers = document.querySelectorAll(
        '#headerLoggedOutBtns, #ctLoggedOutBtns, #aviatorLoggedOutBtns, #thimblesLoggedOutBtns, #guestBalanceWidget'
      );
      loggedOutContainers.forEach(el => {
        if (isAuth) {
          el.style.setProperty('display', 'none', 'important');
          el.classList.add('hidden');
        } else {
          const displayMode = el.id === 'guestBalanceWidget' ? 'block' : 'flex';
          el.style.setProperty('display', displayMode, 'important');
          el.classList.remove('hidden');
        }
      });

      // 2. Explicit Logged-In Containers
      const loggedInContainers = document.querySelectorAll(
        '#headerLoggedInControls, #ctLoggedInPill, #aviatorLoggedInPill, #thimblesLoggedInPill, #userBalanceWidget, #mobileLoggedInBar, #mobileMainBalanceCard'
      );
      loggedInContainers.forEach(el => {
        if (isAuth) {
          const displayMode = el.id === 'userBalanceWidget' ? 'block' : 'flex';
          el.removeAttribute('hidden');
          el.style.setProperty('display', displayMode, 'important');
          el.classList.remove('hidden');
        } else {
          el.setAttribute('hidden', '');
          el.style.setProperty('display', 'none', 'important');
          el.classList.add('hidden');
        }
      });

      // Ensure no mobile sidebar / gift / profile header icons appear on mobile viewports; ONLY Notification icon stays on mobile header
      document.querySelectorAll('[data-mobile-menu-btn], [data-mobile-rewards-btn], #mobileProfileBtn, [data-mobile-profile-btn]').forEach(el => {
        el.remove();
      });
      document.getElementById('primebetMobileDrawer')?.remove();

      document.querySelectorAll('#mobileNotifDot, [data-mobile-notif-dot]').forEach(dot => {
        if (isAuth && this.unreadNotifications > 0) {
          dot.classList.remove('hidden');
          dot.style.display = 'block';
        } else {
          dot.classList.add('hidden');
          dot.style.display = 'none';
        }
      });

      document.querySelectorAll('#mobileNotifBtn, [data-mobile-notif-btn]').forEach(btn => {
        btn.onclick = (e) => {
          e.preventDefault();
          e.stopPropagation();
          if (!this.authenticated) {
            const retView = (window.PrimebetRouter && window.PrimebetRouter.currentView) ? window.PrimebetRouter.currentView : 'home';
            this.navigateMobileOrUrl('auth', { mode: 'login', returnView: retView }, `auth.html?mode=login&returnUrl=${currentUrl}`);
            return;
          }
          this.toggleNotificationMenu(btn);
        };
      });

      // 3. Desktop-ONLY header fallback (NEVER inject Login/Sign Up into mobile headers!)
      const desktopHeader = document.querySelector('header.hidden.lg\\:flex, header[data-desktop-header]');
      const rightActions = desktopHeader
        ? (desktopHeader.querySelector('.flex.items-center.gap-3.shrink-0') || desktopHeader.querySelector(':scope > div:last-child'))
        : null;

      if (!isAuth) {
        const legacyBalance = document.getElementById('headerBalance')?.closest('.rounded-full, .bg-slate-900, div[class*="rounded"]');
        if (legacyBalance && !legacyBalance.closest('#headerLoggedInControls') && !legacyBalance.closest('#ctLoggedInPill') && !legacyBalance.closest('#aviatorLoggedInPill') && !legacyBalance.closest('#thimblesLoggedInPill')) {
          legacyBalance.style.setProperty('display', 'none', 'important');
        }

        if (rightActions && !document.getElementById('headerLoggedOutBtns') &&
            !document.getElementById('ctLoggedOutBtns') &&
            !document.getElementById('aviatorLoggedOutBtns') &&
            !document.getElementById('thimblesLoggedOutBtns') &&
            !document.getElementById('primebetLoggedOutActions')) {
          const container = document.createElement('div');
          container.id = 'primebetLoggedOutActions';
          container.className = 'flex items-center gap-2';
          container.innerHTML = `
            <a href="auth.html?mode=login&returnUrl=${currentUrl}"
               class="px-4 py-2 rounded-full text-xs font-bold text-slate-700 dark:text-slate-200 bg-white/80 dark:bg-slate-800/80 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200/80 dark:border-slate-700/80 shadow-sm transition transform active:scale-95">
              Log In
            </a>
            <a href="auth.html?mode=signup&returnUrl=${currentUrl}"
               class="px-4 py-2 rounded-full text-xs font-bold bg-[#7C3AED] hover:bg-[#6D28D9] text-white shadow-lg transition transform active:scale-95">
              Sign Up
            </a>
          `;
          rightActions.prepend(container);
        }
      } else {
        document.getElementById('primebetLoggedOutActions')?.remove();
        this.syncBalanceReadouts();

        const nameText = this.user.name ? this.user.name.split(' ')[0] : 'User';
        const initials = this.getInitials(this.user.name || 'User');

        const userNameEl = document.getElementById('headerUserName');
        if (userNameEl) userNameEl.textContent = nameText;

        const avatarInitialsEl = document.getElementById('headerAvatarInitials');
        if (avatarInitialsEl) avatarInitialsEl.textContent = initials;

        const profileEl = document.getElementById('headerProfileEl') || desktopHeader?.querySelector('.flex.items-center.gap-2.pl-1.pr-2');
        if (profileEl) {
          const fallbackName = profileEl.querySelector('span.text-xs.font-bold');
          if (fallbackName && !userNameEl) fallbackName.textContent = nameText;
          const fallbackAvatar = profileEl.querySelector('.rounded-full');
          if (fallbackAvatar && !avatarInitialsEl) fallbackAvatar.textContent = initials;
          profileEl.onclick = (e) => {
            e.stopPropagation();
            this.toggleProfileMenu(profileEl);
          };
        }

        const notifBtn = document.getElementById('headerNotifBtn');
        const notifBadge = document.getElementById('notifBadge') || notifBtn?.querySelector('span.rounded-full');
        if (notifBadge) {
          if (this.unreadNotifications > 0) {
            notifBadge.textContent = this.unreadNotifications > 9 ? '9+' : this.unreadNotifications;
            notifBadge.style.display = 'flex';
            notifBadge.classList.remove('hidden');
          } else {
            notifBadge.style.display = 'none';
            notifBadge.classList.add('hidden');
          }
        }
        if (notifBtn) {
          notifBtn.onclick = (e) => {
            e.stopPropagation();
            this.toggleNotificationMenu(notifBtn);
          };
        }
      }

      this.updateSidebarLinks();
    },

    updateSidebarLinks() {
      const isAuth = this.authenticated && !!this.user;
      const isAdmin = isAuth && this.user.role === 'admin';

      const styleEl = document.getElementById('primebet-auth-nav-rules');
      if (styleEl) {
        if (!isAuth) {
          styleEl.textContent = `
            [data-nav-auth="user"],
            [data-nav-auth="admin"],
            #mobileMainBalanceCard,
            #adminPanelBtn,
            [data-admin-only] {
              display: none !important;
            }
          `;
        } else if (!isAdmin) {
          styleEl.textContent = `
            [data-nav-auth="user"] {
              display: flex !important;
            }
            #mobileMainBalanceCard {
              display: flex !important;
            }
            [data-nav-auth="admin"],
            #adminPanelBtn,
            [data-admin-only] {
              display: none !important;
            }
          `;
        } else {
          styleEl.textContent = `
            [data-nav-auth="user"],
            [data-nav-auth="admin"],
            #mobileMainBalanceCard,
            #adminPanelBtn,
            [data-admin-only] {
              display: flex !important;
            }
          `;
        }
      }

      document.querySelectorAll('aside a, [data-nav-item]').forEach(a => {
        if (a.closest('#primebetMobileBottomNav') || a.closest('#mobileDashboard')) return;

        const text = a.textContent.trim().toLowerCase();
        const href = a.getAttribute('href') || '';
        const navItem = a.getAttribute('data-nav-item') || '';

        if (text === 'live games' || text === 'all games') {
          a.remove();
          return;
        }

        const isWallet = navItem === 'wallet' || text === 'wallet' || href.includes('wallet.html');
        const isTx = navItem === 'transactions' || text === 'transactions' || href.includes('account.html?tab=transactions');
        const isAccount = navItem === 'account' || text === 'account' || (href.includes('account.html') && !href.includes('tab=transactions'));
        const isAdminLink = navItem === 'admin' || text.includes('admin') || href.includes('admin.html');
        const isSupport = navItem === 'support' || text === 'support' || href.includes('support.html');

        if (isWallet) {
          a.href = 'wallet.html';
          a.style.setProperty('display', isAuth ? 'flex' : 'none', 'important');
        } else if (isTx) {
          a.href = 'account.html?tab=transactions';
          a.style.setProperty('display', isAuth ? 'flex' : 'none', 'important');
        } else if (isAccount) {
          a.href = 'account.html';
          a.style.setProperty('display', isAuth ? 'flex' : 'none', 'important');
        } else if (isSupport) {
          a.href = 'support.html';
          a.style.setProperty('display', 'flex', 'important');
        } else if (isAdminLink) {
          a.href = 'admin.html';
          a.style.setProperty('display', isAdmin ? 'flex' : 'none', 'important');
        }
      });

      document.querySelectorAll('#adminPanelBtn, [data-admin-only]').forEach(btn => {
        if (isAdmin) {
          btn.style.setProperty('display', 'flex', 'important');
          if (!btn.getAttribute('href')) {
            btn.onclick = (e) => {
              e.preventDefault();
              e.stopPropagation();
              window.location.href = 'admin.html';
            };
          }
        } else {
          btn.style.setProperty('display', 'none', 'important');
        }
      });
    },

    getInitials(name) {
      if (!name) return 'PB';
      const parts = name.trim().split(/\s+/);
      if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
      return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
    },

    // =========================================================================
    // FULL-PAGE REWARD ROUTING & STANDALONE CENTERED LUCKY SPIN WHEEL MODAL
    // =========================================================================
    openRewardsPage(section = 'rewards') {
      if (section === 'spin' || section === 'lucky-spin') {
        this.openLuckySpinModal();
        return;
      }
      const viewMap = {
        welcome: 'rewards',
        rewards: 'rewards',
        daily: 'daily-rewards',
        'daily-rewards': 'daily-rewards',
        missions: 'milestones',
        milestones: 'milestones',
        refer: 'refer'
      };
      const targetView = viewMap[section] || 'rewards';
      const isLoggedOut = this.initialized ? !this.authenticated : !localStorage.getItem('primebet_token');
      if (isLoggedOut) {
        if (window.PrimebetRouter) {
          window.PrimebetRouter.navigate('auth', { mode: 'login', returnView: targetView });
        } else {
          const returnUrl = encodeURIComponent(`index.html?view=${targetView}`);
          window.location.href = `auth.html?mode=login&returnUrl=${returnUrl}`;
        }
        return;
      }
      if (window.PrimebetRouter) {
        window.PrimebetRouter.navigate(targetView);
      } else {
        window.location.href = `index.html?view=${encodeURIComponent(targetView)}`;
      }
    },

    // Backwards-compatible alias
    openRewardsSheet(section = 'rewards') {
      this.openRewardsPage(section);
    },

    buildWheelSvgMarkup(slices) {
      const palette = [
        { bg: '#BE123C', text: '#FFFFFF', accent: '#FDA4AF' }, // 0: ₹10
        { bg: '#1E293B', text: '#FDE047', accent: '#94A3B8' }, // 1: ₹25
        { bg: '#334155', text: '#E2E8F0', accent: '#CBD5E1' }, // 2: Try Again
        { bg: '#B45309', text: '#FFFFFF', accent: '#FDE68A' }, // 3: ₹50
        { bg: '#5B21B6', text: '#FDE047', accent: '#C4B5FD' }, // 4: ₹100
        { bg: '#047857', text: '#FFFFFF', accent: '#6EE7B7' }, // 5: Free Spin
        { bg: '#9F1239', text: '#FDE047', accent: '#FECDD3' }, // 6: ₹250
        { bg: '#F59E0B', text: '#111827', accent: '#FEF08A' }  // 7: ₹500 Jackpot
      ];

      const cx = 150;
      const cy = 150;
      const r = 128;
      const sliceDeg = 360 / slices.length;

      const pathsHtml = slices.map((s, i) => {
        // Slice 0 starts at -90 deg (12 o'clock) to -45 deg
        const startDeg = -90 + i * sliceDeg;
        const endDeg = startDeg + sliceDeg;
        const midDeg = startDeg + sliceDeg / 2;

        const startRad = (startDeg * Math.PI) / 180;
        const endRad = (endDeg * Math.PI) / 180;

        const x1 = cx + r * Math.cos(startRad);
        const y1 = cy + r * Math.sin(startRad);
        const x2 = cx + r * Math.cos(endRad);
        const y2 = cy + r * Math.sin(endRad);

        const col = palette[i % palette.length];
        const labelRadius = r * 0.67;
        const lx = cx + labelRadius * Math.cos((midDeg * Math.PI) / 180);
        const ly = cy + labelRadius * Math.sin((midDeg * Math.PI) / 180);
        const textRot = midDeg + 90;
        const fontSize = s.label.length > 6 ? '11.5' : '14.5';

        return `
          <path d="M ${cx} ${cy} L ${x1.toFixed(2)} ${y1.toFixed(2)} A ${r} ${r} 0 0 1 ${x2.toFixed(2)} ${y2.toFixed(2)} Z"
                fill="${col.bg}" stroke="#FDE68A" stroke-width="1.6"/>
          <g transform="translate(${lx.toFixed(2)}, ${ly.toFixed(2)}) rotate(${textRot})">
            <text x="0" y="0" text-anchor="middle" dominant-baseline="central"
                  fill="${col.text}" font-family="'Plus Jakarta Sans', sans-serif"
                  font-weight="900" font-size="${fontSize}" letter-spacing="-0.02em">
              ${this.escapeHtml(s.label)}
            </text>
          </g>
        `;
      }).join('');

      // 16 Glowing Rim Bulbs
      let bulbsHtml = '';
      for (let b = 0; b < 16; b++) {
        const ang = ((b * 22.5 - 90) * Math.PI) / 180;
        const bx = cx + 138 * Math.cos(ang);
        const by = cy + 138 * Math.sin(ang);
        const isWarm = b % 2 === 0;
        bulbsHtml += `<circle cx="${bx.toFixed(2)}" cy="${by.toFixed(2)}" r="3.6" fill="${isWarm ? '#FFFBEB' : '#FDE047'}" class="${isWarm ? 'pb-wheel-bulb-a' : 'pb-wheel-bulb-b'}"/>`;
      }

      return `
        <svg viewBox="0 0 300 300" class="w-full h-full overflow-visible select-none">
          <defs>
            <linearGradient id="pbWheelRimGrad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stop-color="#FEF08A"/>
              <stop offset="45%" stop-color="#F59E0B"/>
              <stop offset="80%" stop-color="#B45309"/>
              <stop offset="100%" stop-color="#FDE047"/>
            </linearGradient>
            <radialGradient id="pbWheelHubGrad" cx="35%" cy="30%" r="70%">
              <stop offset="0%" stop-color="#FFFBEB"/>
              <stop offset="45%" stop-color="#FACC15"/>
              <stop offset="100%" stop-color="#B45309"/>
            </radialGradient>
          </defs>

          <!-- Stationary Outer Metallic Gold Rim + LED Bulbs -->
          <circle cx="150" cy="150" r="147" fill="url(#pbWheelRimGrad)" stroke="#78350F" stroke-width="2.5"/>
          <circle cx="150" cy="150" r="131" fill="#0F172A"/>
          ${bulbsHtml}

          <!-- Rotating Inner Wheel Disc -->
          <g id="pbLuckyWheelRotor" style="transform-origin: 150px 150px; transform: rotate(0deg);">
            ${pathsHtml}
          </g>

          <!-- Stationary 3D Golden Center Cap -->
          <circle cx="150" cy="150" r="26" fill="#78350F" opacity="0.45"/>
          <circle cx="150" cy="150" r="23" fill="url(#pbWheelHubGrad)" stroke="#FFFBEB" stroke-width="2.2"/>
          <polygon points="150,136 153.8,145 163.5,145.8 156,152.2 158.3,161.8 150,156.6 141.7,161.8 144,152.2 136.5,145.8 146.2,145" fill="#78350F"/>
        </svg>
      `;
    },

    async openLuckySpinModal() {
      if (!this.initialized && localStorage.getItem('primebet_token') && this._initPromise) {
        try { await this._initPromise; } catch (_) {}
      }

      if (!this.authenticated) {
        if (window.PrimebetRouter) {
          const retView = window.PrimebetRouter.currentView || 'home';
          window.PrimebetRouter.navigate('auth', { mode: 'login', returnView: retView });
        } else {
          const returnUrl = encodeURIComponent(window.location.pathname + window.location.search);
          window.location.href = `auth.html?mode=login&returnUrl=${returnUrl}`;
        }
        return;
      }

      if (this._spinCountdownTimer) {
        clearInterval(this._spinCountdownTimer);
        this._spinCountdownTimer = null;
      }

      let dlg = document.getElementById('primebetLuckySpinModal');
      if (dlg) dlg.remove();

      this._spinWheelAngle = 0;

      const defaultSlices = [
        { index: 0, label: '₹10', amount: 10, type: 'cash' },
        { index: 1, label: '₹25', amount: 25, type: 'cash' },
        { index: 2, label: 'Try Again', amount: 0, type: 'empty' },
        { index: 3, label: '₹50', amount: 50, type: 'cash' },
        { index: 4, label: '₹100', amount: 100, type: 'cash' },
        { index: 5, label: 'Free Spin', amount: 0, type: 'respin' },
        { index: 6, label: '₹250', amount: 250, type: 'cash' },
        { index: 7, label: '₹500', amount: 500, type: 'cash' }
      ];

      const svgGift = `<svg aria-hidden="true" class="w-3.5 h-3.5 shrink-0 pointer-events-none" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><polyline points="20 12 20 21 4 21 4 12"/><rect x="2" y="7" width="20" height="5" rx="1"/><line x1="12" y1="21" x2="12" y2="7"/><path d="M12 7H7.5a2.5 2.5 0 0 1 0-5C11 2 12 7 12 7z"/><path d="M12 7h4.5a2.5 2.5 0 0 0 0-5C13 2 12 7 12 7z"/></svg>`;
      const svgBolt = `<svg aria-hidden="true" class="w-3.5 h-3.5 shrink-0 pointer-events-none" viewBox="0 0 24 24" fill="currentColor"><path d="M13 2L4 14h7l-1 8 9-12h-7l1-8z"/></svg>`;
      const svgClock = `<svg aria-hidden="true" class="w-3.5 h-3.5 shrink-0 pointer-events-none" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path stroke-linecap="round" stroke-linejoin="round" d="M12 7v5l3 2"/></svg>`;
      const svgSparkle = `<svg aria-hidden="true" class="w-4 h-4 shrink-0 pointer-events-none text-emerald-300" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2l2.4 6.6L21 11l-6.6 2.4L12 20l-2.4-6.6L3 11l6.6-2.4L12 2z"/></svg>`;

      dlg = document.createElement('dialog');
      dlg.id = 'primebetLuckySpinModal';
      dlg.setAttribute('closedby', 'any');
      dlg.setAttribute('aria-labelledby', 'pbSpinModalTitle');
      dlg.className = 'pb-center-spin-dialog m-auto p-0 bg-transparent border-0 outline-none overflow-visible max-w-[94vw] w-[370px]';

      dlg.innerHTML = `
        <div class="relative rounded-[30px] p-5 pt-6 pb-6 text-center text-white overflow-hidden border border-amber-400/35 shadow-[0_24px_70px_rgba(0,0,0,0.75)]"
             style="background: radial-gradient(circle at 50% 24%, rgba(245,158,11,0.28), rgba(15,23,42,0.97) 68%), #0B0F1E;">

          <!-- Close Button -->
          <form method="dialog" class="absolute top-3.5 right-3.5 z-20">
            <button type="submit" aria-label="Close Lucky Spin" class="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-white font-bold flex items-center justify-center cursor-pointer transition">
              <svg aria-hidden="true" class="w-4 h-4 pointer-events-none" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24"><path stroke-linecap="round" d="M6 6l12 12M18 6L6 18"/></svg>
            </button>
          </form>

          <!-- Header -->
          <div class="relative z-10 mb-3">
            <span id="pbSpinStatusBadge" class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-400/15 border border-amber-300/35 text-[#FDE047] text-[10.5px] font-extrabold uppercase tracking-wider">
              Checking Spin Status...
            </span>
            <h2 id="pbSpinModalTitle" class="text-[22px] font-black tracking-tight text-white mt-1.5 leading-tight">
              Lucky <span class="text-[#FACC15]">Spin Wheel</span>
            </h2>
            <p class="text-[11.5px] text-slate-300 font-medium mt-0.5">Spin daily to win instant real wallet cash up to ₹500!</p>
          </div>

          <!-- Big Centered 300px Wheel + Top Flapper Pointer -->
          <div class="relative w-[286px] h-[286px] sm:w-[300px] sm:h-[300px] mx-auto my-2 flex items-center justify-center">
            <!-- Top Jewelled Pointer Flapper -->
            <div id="pbWheelPointer" class="absolute -top-3 left-1/2 -translate-x-1/2 z-20 drop-shadow-[0_6px_10px_rgba(0,0,0,0.65)]" aria-hidden="true">
              <svg aria-hidden="true" width="36" height="42" viewBox="0 0 36 42" fill="none">
                <path d="M18 40 L4 12 C2 7 6 2 12 2 H24 C30 2 34 7 32 12 Z" fill="#E11D48" stroke="#FDE047" stroke-width="2.5"/>
                <circle cx="18" cy="12" r="5" fill="#FDE047"/>
              </svg>
            </div>
            ${this.buildWheelSvgMarkup(defaultSlices)}
          </div>

          <!-- Result Banner -->
          <div id="pbSpinResultBanner" class="min-h-[38px] flex items-center justify-center gap-1.5 px-3 py-1.5 mb-2.5 rounded-2xl bg-white/[0.06] border border-white/10 text-xs font-bold text-amber-100">
            Tap SPIN NOW below to test your luck!
          </div>

          <!-- Primary Spin Button -->
          <button type="button" id="pbExecuteSpinBtn"
                  class="w-full py-3.5 px-6 rounded-2xl bg-gradient-to-b from-[#FFE252] via-[#FACC15] to-[#F59E0B] text-[#111827] font-black text-[15px] tracking-wide uppercase shadow-[0_8px_26px_rgba(245,158,11,0.45)] active:scale-95 transition cursor-pointer disabled:opacity-55 disabled:cursor-not-allowed">
            SPIN NOW
          </button>
        </div>
      `;

      document.body.appendChild(dlg);
      dlg.addEventListener('close', () => {
        if (this._spinCountdownTimer) {
          clearInterval(this._spinCountdownTimer);
          this._spinCountdownTimer = null;
        }
      });

      this.openModalDialog(dlg);

      const badgeEl = dlg.querySelector('#pbSpinStatusBadge');
      const spinBtn = dlg.querySelector('#pbExecuteSpinBtn');
      const resultBanner = dlg.querySelector('#pbSpinResultBanner');
      const rotor = dlg.querySelector('#pbLuckyWheelRotor');
      const pointer = dlg.querySelector('#pbWheelPointer');

      const syncSpinAvailabilityUI = (statusData) => {
        if (this._spinCountdownTimer) {
          clearInterval(this._spinCountdownTimer);
          this._spinCountdownTimer = null;
        }

        if (!this.authenticated) {
          badgeEl.innerHTML = `${svgGift}<span>1 Free Daily Spin (Login Required)</span>`;
          spinBtn.disabled = false;
          spinBtn.textContent = 'LOG IN TO SPIN';
          return;
        }

        if (statusData.bonusSpins > 0) {
          badgeEl.innerHTML = `${svgBolt}<span>${Number(statusData.bonusSpins)} Bonus Spin Ready!</span>`;
          spinBtn.disabled = false;
          spinBtn.textContent = 'SPIN NOW (BONUS)';
        } else if (statusData.spinAvailable) {
          badgeEl.innerHTML = `${svgGift}<span>1 Free Daily Spin Available</span>`;
          spinBtn.disabled = false;
          spinBtn.textContent = 'SPIN NOW';
        } else if (statusData.nextSpinAt > Date.now()) {
          spinBtn.disabled = true;
          const tick = () => {
            const diff = Math.max(0, statusData.nextSpinAt - Date.now());
            if (diff <= 0) {
              clearInterval(this._spinCountdownTimer);
              badgeEl.innerHTML = `${svgGift}<span>1 Free Daily Spin Available</span>`;
              spinBtn.disabled = false;
              spinBtn.textContent = 'SPIN NOW';
              return;
            }
            const h = String(Math.floor(diff / 3600000)).padStart(2, '0');
            const m = String(Math.floor((diff % 3600000) / 60000)).padStart(2, '0');
            const s = String(Math.floor((diff % 60000) / 1000)).padStart(2, '0');
            badgeEl.innerHTML = `${svgClock}<span>Next Free Spin in ${h}:${m}:${s}</span>`;
            spinBtn.textContent = `NEXT SPIN IN ${h}:${m}:${s}`;
          };
          tick();
          this._spinCountdownTimer = setInterval(tick, 1000);
        }
      };

      try {
        const res = await fetch('/api/rewards/status', { cache: 'no-store' });
        const data = await res.json();
        if (data.ok) syncSpinAvailabilityUI(data);
      } catch (e) {
        badgeEl.innerHTML = `${svgGift}<span>Daily Lucky Spin</span>`;
      }

      let isSpinning = false;
      spinBtn.addEventListener('click', async () => {
        if (isSpinning) return;

        if (!this.authenticated) {
          dlg.close();
          if (window.PrimebetRouter) {
            window.PrimebetRouter.navigate('auth', { mode: 'login', returnView: 'home' });
          } else {
            window.location.href = 'auth.html?mode=login&returnUrl=index.html';
          }
          return;
        }

        isSpinning = true;
        spinBtn.disabled = true;
        spinBtn.textContent = 'SPINNING...';
        resultBanner.textContent = 'Good luck! Watch the pointer...';
        resultBanner.className = 'min-h-[38px] flex items-center justify-center gap-1.5 px-3 py-1.5 mb-2.5 rounded-2xl bg-white/[0.06] border border-white/10 text-xs font-bold text-amber-100';

        try {
          const res = await fetch('/api/rewards/lucky-spin', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: '{}'
          });
          const data = await res.json();
          if (!res.ok || !data.ok) {
            resultBanner.textContent = data.error || 'Unable to spin right now.';
            resultBanner.className = 'min-h-[38px] flex items-center justify-center gap-1.5 px-3 py-1.5 mb-2.5 rounded-2xl bg-rose-500/20 border border-rose-400/40 text-xs font-bold text-rose-200';
            isSpinning = false;
            return;
          }

          const sliceCenter = data.sliceIndex * 45 + 22.5;
          const jitter = (Math.random() * 16) - 8;
          const desiredMod = (360 - sliceCenter + jitter + 360) % 360;
          const currentMod = ((this._spinWheelAngle % 360) + 360) % 360;
          const deltaToTarget = (desiredMod - currentMod + 360) % 360;
          const fullSpins = 6 * 360;
          this._spinWheelAngle += fullSpins + deltaToTarget;

          const prefersReduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
          const durationMs = prefersReduced ? 500 : 4200;

          if (rotor) {
            rotor.style.transition = `transform ${durationMs}ms cubic-bezier(0.12, 0.82, 0.18, 1)`;
            rotor.style.transform = `rotate(${this._spinWheelAngle}deg)`;
          }
          if (pointer && !prefersReduced) {
            pointer.classList.add('pb-pointer-ticking');
          }

          setTimeout(() => {
            if (pointer) pointer.classList.remove('pb-pointer-ticking');
            isSpinning = false;

            if (data.prizeAmount > 0) {
              this.updateBalance(data.balance);
              resultBanner.innerHTML = `${svgSparkle}<span>You Won ${this.escapeHtml(data.label)}! Credited to your wallet!</span>`;
              resultBanner.className = 'min-h-[38px] flex items-center justify-center gap-1.5 px-3 py-1.5 mb-2.5 rounded-2xl bg-emerald-500/25 border border-emerald-400/50 text-xs font-extrabold text-emerald-200';
            } else if (data.prizeType === 'respin') {
              resultBanner.innerHTML = `${svgBolt}<span>Free Bonus Spin Unlocked! Spin Again Right Now!</span>`;
              resultBanner.className = 'min-h-[38px] flex items-center justify-center gap-1.5 px-3 py-1.5 mb-2.5 rounded-2xl bg-amber-500/25 border border-amber-400/50 text-xs font-extrabold text-[#FDE047]';
            } else {
              resultBanner.textContent = 'So close! Come back tomorrow for your next free spin.';
              resultBanner.className = 'min-h-[38px] flex items-center justify-center gap-1.5 px-3 py-1.5 mb-2.5 rounded-2xl bg-white/10 border border-white/15 text-xs font-bold text-slate-200';
            }

            syncSpinAvailabilityUI(data);
            window.dispatchEvent(new CustomEvent('primebet_rewards_updated', { detail: data }));
          }, durationMs + 60);
        } catch (err) {
          isSpinning = false;
          spinBtn.disabled = false;
          spinBtn.textContent = 'SPIN NOW';
          resultBanner.textContent = 'Network error. Please try again.';
        }
      });
    },

    // Profile Dropdown (Dark Charcoal & Gold)
    toggleProfileMenu(anchorEl) {
      const existing = document.getElementById('primebetProfileDropdown');
      if (existing) {
        existing.remove();
        return;
      }

      const rect = anchorEl.getBoundingClientRect();
      const menu = document.createElement('div');
      menu.id = 'primebetProfileDropdown';
      menu.className = 'fixed z-[9999] w-64 max-w-[calc(100vw-24px)] bg-[#222226] rounded-2xl shadow-2xl border border-[#E5B95C]/25 p-2.5 text-xs text-slate-100';
      menu.style.top = `${Math.min(rect.bottom + 8, window.innerHeight - 320)}px`;
      menu.style.right = `${Math.max(12, window.innerWidth - rect.right)}px`;

      const roleBadge = this.user.role === 'admin'
        ? `<span class="px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-amber-500/20 text-[#F3D37E] border border-[#E5B95C]/40">Admin</span>`
        : `<span class="px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-emerald-500/20 text-emerald-300 border border-emerald-500/35">Player</span>`;

      menu.innerHTML = `
        <div class="px-3 py-2.5 bg-[#1B1B1E] border-white/10 rounded-xl mb-1.5 border">
          <div class="flex items-center justify-between mb-1">
            <span class="font-black text-sm text-white truncate">${this.escapeHtml(this.user.name)}</span>
            ${roleBadge}
          </div>
          <div class="text-[11px] text-slate-400 truncate">${this.escapeHtml(this.user.email)}</div>
          <div class="mt-2 pt-2 border-t border-white/10 flex items-center justify-between text-[11px]">
            <span class="text-slate-400">Available Balance:</span>
            <span class="font-extrabold text-[#F3D37E] font-mono">₹${this.isBalanceHidden() ? '••••••' : this.balance.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
          </div>
        </div>

        <div class="space-y-0.5">
          <a href="wallet.html" class="flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-white/[0.06] font-semibold transition">
            <span>Wallet (Deposit &amp; Withdraw)</span>
          </a>
          <a href="account.html" class="flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-white/[0.06] font-semibold transition">
            <span>Account Profile &amp; History</span>
          </a>
          <a href="support.html" class="flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-white/[0.06] font-semibold transition">
            <span>Customer Support Tickets</span>
          </a>
          ${this.user.role === 'admin' ? `
            <a href="admin.html" class="flex items-center gap-2.5 px-3 py-2 rounded-xl bg-amber-500/15 text-[#F3D37E] font-bold transition">
              <span>Admin Panel</span>
            </a>
          ` : ''}
        </div>

        <div class="mt-2 pt-2 border-t border-white/10">
          <button id="primebetLogoutBtn" class="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-rose-400 hover:bg-rose-500/15 font-bold transition cursor-pointer">
            <span>Sign Out</span>
          </button>
        </div>
      `;

      document.body.appendChild(menu);
      menu.querySelector('#primebetLogoutBtn').onclick = () => this.logout();

      const closeHandler = (e) => {
        if (!menu.contains(e.target) && !anchorEl.contains(e.target)) {
          menu.remove();
          document.removeEventListener('click', closeHandler);
        }
      };
      setTimeout(() => document.addEventListener('click', closeHandler), 10);
    },

    // Notification Popover (Dark Charcoal & Gold)
    async toggleNotificationMenu(anchorEl) {
      const existing = document.getElementById('primebetNotifDropdown');
      if (existing) {
        existing.remove();
        return;
      }

      const rect = anchorEl.getBoundingClientRect();
      const menu = document.createElement('div');
      menu.id = 'primebetNotifDropdown';
      menu.className = 'fixed z-[9999] w-80 max-w-[calc(100vw-24px)] bg-[#222226] rounded-2xl shadow-2xl border border-[#E5B95C]/25 p-3 text-xs text-slate-100';
      menu.style.top = `${Math.min(rect.bottom + 8, window.innerHeight - 360)}px`;
      menu.style.right = `${Math.max(12, window.innerWidth - rect.right)}px`;
      menu.innerHTML = `<div class="py-6 text-center text-slate-400 font-medium">Loading notifications...</div>`;
      document.body.appendChild(menu);

      try {
        const res = await fetch(`${API_BASE}/api/notifications`, { credentials: 'include' });
        const data = await res.json();
        const items = data.notifications || [];

        menu.innerHTML = `
          <div class="flex items-center justify-between px-1 pb-2 mb-2 border-b border-white/10">
            <span class="font-extrabold text-sm text-[#F3D37E]">Notifications</span>
            ${items.length > 0 ? `<button id="primebetMarkAllRead" class="text-[11px] font-bold text-[#E6C36C] hover:underline cursor-pointer">Mark all read</button>` : ''}
          </div>
          <div class="max-h-72 overflow-y-auto space-y-1.5 pr-0.5">
            ${items.length === 0
              ? `<div class="py-8 text-center text-slate-400">No notifications yet.</div>`
              : items.slice(0, 15).map(n => `
                <div class="p-2.5 rounded-xl ${n.is_read ? 'bg-[#1B1B1E] opacity-75' : 'bg-[#2C2517] border border-[#E5B95C]/35'}">
                  <div class="font-bold text-white mb-0.5">${this.escapeHtml(n.title)}</div>
                  <div class="text-[11px] text-slate-300 leading-snug">${this.escapeHtml(n.message)}</div>
                  <div class="text-[10px] text-slate-400 mt-1">${new Date(n.created_at).toLocaleString()}</div>
                </div>
              `).join('')
            }
          </div>
        `;

        const markAllBtn = menu.querySelector('#primebetMarkAllRead');
        if (markAllBtn) {
          markAllBtn.onclick = async () => {
            await fetch(`${API_BASE}/api/notifications/read`, {
              method: 'POST',
              credentials: 'include',
              headers: { 'Content-Type': 'application/json' },
              body: '{}'
            });
            this.unreadNotifications = 0;
            const badge = document.getElementById('notifBadge');
            if (badge) badge.style.display = 'none';
            document.querySelectorAll('#mobileNotifDot, [data-mobile-notif-dot]').forEach(d => { d.style.display = 'none'; });
          };
        }
      } catch (e) {
        console.error(e);
      }

      const closeHandler = (e) => {
        if (!menu.contains(e.target) && !anchorEl.contains(e.target)) {
          menu.remove();
          document.removeEventListener('click', closeHandler);
        }
      };
      setTimeout(() => document.addEventListener('click', closeHandler), 10);
    },

    // Bet-Interception Modal (Dark Charcoal & Gold)
    showAuthModal(customMessage = null) {
      const existing = document.getElementById('primebetAuthModal');
      if (existing) existing.remove();

      const modal = document.createElement('div');
      modal.id = 'primebetAuthModal';
      modal.className = 'fixed inset-0 z-[10000] flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm';

      const returnUrl = encodeURIComponent(window.location.pathname + window.location.search);
      const msg = customMessage || 'Log in or create a PRIMEBET99 account to place bets, deposit funds, and withdraw winnings.';

      modal.innerHTML = `
        <div class="w-full max-w-sm bg-[#222226] rounded-3xl p-6 shadow-2xl border border-[#E5B95C]/30 text-white relative">
          <button id="primebetModalClose" class="absolute top-4 right-4 w-8 h-8 rounded-full bg-white/10 text-slate-300 hover:text-white flex items-center justify-center cursor-pointer">&times;</button>
          <div class="w-12 h-12 rounded-2xl bg-[#E5B95C]/15 border border-[#E5B95C]/30 text-[#F3D37E] flex items-center justify-center mb-3.5">
            <svg class="w-6 h-6" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
          </div>
          <h3 class="text-lg font-extrabold tracking-tight mb-1.5 text-[#FFF4CC]">Login Required</h3>
          <p class="text-xs text-slate-300 leading-relaxed mb-5">${this.escapeHtml(msg)}</p>
          <div class="space-y-2.5">
            <button type="button" id="pbModalLoginAction" class="w-full flex items-center justify-center py-3 rounded-xl bg-gradient-to-b from-[#F8E7A6] via-[#E7C671] to-[#C99C3E] text-[#261804] font-extrabold text-xs shadow-sm cursor-pointer">
              Log In to Continue &rarr;
            </button>
            <button type="button" id="pbModalSignupAction" class="w-full flex items-center justify-center py-3 rounded-xl bg-[#2B2B31] hover:bg-[#34343B] border border-white/10 text-slate-100 font-bold text-xs cursor-pointer">
              Create Free Account
            </button>
          </div>
          <div class="mt-4 text-center">
            <button id="primebetModalBrowse" class="text-xs font-semibold text-slate-400 hover:text-slate-200 cursor-pointer">Continue Browsing</button>
          </div>
        </div>
      `;

      document.body.appendChild(modal);
      const close = () => modal.remove();
      modal.querySelector('#primebetModalClose').onclick = close;
      modal.querySelector('#primebetModalBrowse').onclick = close;
      modal.querySelector('#pbModalLoginAction')?.addEventListener('click', () => {
        close();
        if (window.self !== window.top && window.parent && window.parent.PrimebetRouter) {
          window.parent.PrimebetRouter.closeGameAndNavigate('auth', { mode: 'login' });
          return;
        }
        this.navigateMobileOrUrl('auth', { mode: 'login' }, `auth.html?mode=login&returnUrl=${returnUrl}`);
      });
      modal.querySelector('#pbModalSignupAction')?.addEventListener('click', () => {
        close();
        if (window.self !== window.top && window.parent && window.parent.PrimebetRouter) {
          window.parent.PrimebetRouter.closeGameAndNavigate('auth', { mode: 'signup' });
          return;
        }
        this.navigateMobileOrUrl('auth', { mode: 'signup' }, `auth.html?mode=signup&returnUrl=${returnUrl}`);
      });
      modal.onclick = (e) => { if (e.target === modal) close(); };
    },

    openGamesSheet() {
      this.navigateMobileOrUrl('games', {}, 'games.html');
    },

    // =========================================================================
    // NATIVE MOBILE EXPERIENCE & SOLID WHITE 5-TAB BOTTOM DOCK (< 1024px)
    // =========================================================================
    initMobileExperience() {
      const path = (window.location.pathname || '').toLowerCase();
      const isAuthPage = path.includes('auth.html');
      const isAdminPage = path.includes('admin.html');
      const isRigPage = path.includes('rig.html');
      const isAviatorPage = path.includes('aviator.html');

      if (!document.getElementById('primebet-mobile-responsive-css')) {
        const style = document.createElement('style');
        style.id = 'primebet-mobile-responsive-css';
        style.textContent = `
          /* Modern Web Guidance (cross-document-transitions): Opt-in to smooth transitions on MPA routes */
          @media (prefers-reduced-motion: no-preference) {
            @view-transition {
              navigation: auto;
            }
          }

          /* Modern Web Guidance (responsive-design): Use dynamic viewport units (dvh) instead of vh */
          html, body {
            min-height: 100dvh;
            max-width: 100vw;
            overflow-x: hidden;
          }

          /* Modern Web Guidance (light-dismiss-a-dialog): Modal dialog, drawer & centered spin backdrop */
          dialog.pb-sheet-dialog::backdrop,
          dialog.pb-drawer-dialog::backdrop {
            background-color: rgba(15, 23, 42, 0.52);
            backdrop-filter: blur(4px);
          }
          dialog.pb-center-spin-dialog::backdrop {
            background-color: rgba(5, 8, 20, 0.82);
            backdrop-filter: blur(8px);
          }
          dialog.pb-center-spin-dialog[open] {
            animation: pbSpinCenterPop 0.28s cubic-bezier(0.2, 1.15, 0.35, 1) both;
          }
          dialog.pb-drawer-dialog[open] {
            animation: pbDrawerSlideRight 0.24s cubic-bezier(0.22, 1, 0.36, 1) both;
          }
          @keyframes pbSpinCenterPop {
            from { opacity: 0; transform: scale(0.84); }
            to { opacity: 1; transform: scale(1); }
          }
          @keyframes pbDrawerSlideRight {
            from { opacity: 0; transform: translateX(-100%); }
            to { opacity: 1; transform: translateX(0); }
          }

          /* Lucky Spin Rim LEDs & Pointer Tick */
          @keyframes pbBulbPulse {
            0%, 100% { opacity: 1; filter: drop-shadow(0 0 4px #FDE047); }
            50% { opacity: 0.35; filter: none; }
          }
          .pb-wheel-bulb-a { animation: pbBulbPulse 0.9s infinite ease-in-out; }
          .pb-wheel-bulb-b { animation: pbBulbPulse 0.9s 0.45s infinite ease-in-out; }

          @keyframes pbPointerTick {
            0%, 100% { transform: translateX(-50%) rotate(0deg); }
            50% { transform: translateX(-50%) rotate(-14deg); }
          }
          .pb-pointer-ticking {
            transform-origin: 50% 8px;
            animation: pbPointerTick 0.16s infinite ease-in-out;
          }

          @media (prefers-reduced-motion: reduce) {
            .pb-wheel-bulb-a, .pb-wheel-bulb-b, .pb-pointer-ticking {
              animation: none !important;
            }
          }

          .overflow-x-auto {
            -webkit-overflow-scrolling: touch;
            scrollbar-width: thin;
          }

          /* Must follow .overflow-x-auto so .no-scrollbar always wins */
          .no-scrollbar::-webkit-scrollbar { display: none !important; width: 0 !important; height: 0 !important; }
          .no-scrollbar { -ms-overflow-style: none !important; scrollbar-width: none !important; }

          .overflow-x-auto table thead {
            position: sticky;
            inset-block-start: 0;
            z-index: 1;
          }
          .overflow-x-auto table th,
          .overflow-x-auto table td {
            white-space: nowrap;
          }

          body.has-pb-bottom-nav {
            padding-bottom: calc(80px + env(safe-area-inset-bottom, 0px)) !important;
          }
        `;
        (document.head || document.documentElement).appendChild(style);
      }

      const isEmbeddedGame = window.self !== window.top || new URLSearchParams(window.location.search).get('embed') === '1';
      if (isEmbeddedGame) {
        document.addEventListener('click', (e) => {
          const link = e.target.closest('a[href]');
          if (!link || !(window.parent && window.parent.PrimebetRouter)) return;
          const href = (link.getAttribute('href') || '').toLowerCase();
          if (href.includes('index.html') || href === '/' || href === './') {
            e.preventDefault();
            window.parent.PrimebetRouter.closeGame();
          } else if (href.includes('wallet.html')) {
            e.preventDefault();
            const sub = href.includes('withdraw') ? 'withdraw' : 'deposit';
            window.parent.PrimebetRouter.closeGameAndNavigate('wallet', { sub });
          } else if (href.includes('account.html')) {
            e.preventDefault();
            window.parent.PrimebetRouter.closeGameAndNavigate('account', {});
          } else if (href.includes('auth.html')) {
            e.preventDefault();
            const mode = href.includes('signup') ? 'signup' : 'login';
            window.parent.PrimebetRouter.closeGameAndNavigate('auth', { mode });
          }
        }, true);
        return;
      }

      if (isAuthPage || isAdminPage || isRigPage || isAviatorPage) {
        return;
      }

      // Determine default active tab if not already set by PrimebetRouter
      if (!this.activeMobileTab) {
        const params = new URLSearchParams(window.location.search);
        const viewParam = params.get('view');
        if (viewParam) {
          this.activeMobileTab = this.mapViewToTab(viewParam);
        } else if (path === '/' || path.endsWith('/') || path.includes('index.html')) {
          this.activeMobileTab = 'home';
        } else if (path.includes('wallet.html')) {
          this.activeMobileTab = 'wallet';
        } else if (path.includes('account.html') || path.includes('support.html')) {
          this.activeMobileTab = 'account';
        } else {
          this.activeMobileTab = 'games';
        }
      }

      this.renderBottomNav();
    },

    mapViewToTab(viewName) {
      if (!viewName || viewName === 'home' || viewName === 'tournaments') return 'home';
      if (viewName === 'games' || viewName === 'aviator-detail') return 'games';
      if (viewName === 'wallet') return 'wallet';
      if (['rewards', 'daily-rewards', 'milestones', 'refer'].includes(viewName)) return 'rewards';
      if (viewName === 'account' || viewName === 'auth') return 'account';
      return 'home';
    },

    setActiveBottomTab(tabOrView) {
      this.activeMobileTab = ['home', 'games', 'wallet', 'rewards', 'account'].includes(tabOrView)
        ? tabOrView
        : this.mapViewToTab(tabOrView);
      this.renderBottomNav();
    },

    renderBottomNav() {
      let bottomNav = document.getElementById('primebetMobileBottomNav');
      if (!bottomNav) {
        document.body.classList.add('has-pb-bottom-nav');
        bottomNav = document.createElement('nav');
        bottomNav.id = 'primebetMobileBottomNav';
        bottomNav.setAttribute('aria-label', 'Mobile primary navigation');
        document.body.appendChild(bottomNav);
      }

      // Dark Charcoal & Gold 4-tab bottom dock centered within mobile shell
      bottomNav.className = 'fixed bottom-0 left-0 right-0 max-w-[460px] mx-auto z-[9980] bg-[#222226] border-t border-white/[0.08] px-2 pt-1.5 pb-[calc(8px+env(safe-area-inset-bottom,0px))] grid grid-cols-4 items-center text-[11px] shadow-[0_-8px_28px_rgba(0,0,0,0.55)] select-none';
      bottomNav.style.backgroundColor = '#222226';

      const active = this.activeMobileTab || 'home';
      const pillActive = 'bg-gradient-to-b from-[#F8E7A6] via-[#E7C671] to-[#C99C3E] text-[#261804] font-extrabold shadow-[0_4px_14px_rgba(229,185,92,0.28)]';
      const pillInactive = 'text-slate-400 font-semibold hover:text-[#F3D37E]';

      const isHome = active === 'home';
      const isWallet = active === 'wallet';
      const isRewards = active === 'rewards';
      const isAccount = active === 'account';

      bottomNav.innerHTML = `
        <!-- 1. Home -->
        <button type="button" data-pb-dock="home" ${isHome ? 'aria-current="page"' : ''} class="flex flex-col items-center justify-center cursor-pointer active:scale-95 transition">
          <div class="w-16 py-1.5 rounded-2xl flex flex-col items-center justify-center transition ${isHome ? pillActive : pillInactive}">
            <svg aria-hidden="true" class="w-[21px] h-[21px] mb-0.5 shrink-0 pointer-events-none" viewBox="0 0 24 24" ${isHome ? 'fill="#261804" stroke="#261804" stroke-width="1.4"' : 'fill="none" stroke="currentColor" stroke-width="1.8"'}>
              <path stroke-linecap="round" stroke-linejoin="round" d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5.5v-6h-5v6H4a1 1 0 0 1-1-1v-9.5Z"/>
            </svg>
            <span class="leading-tight">Home</span>
          </div>
        </button>

        <!-- 2. Wallet -->
        <button type="button" data-pb-dock="wallet" ${isWallet ? 'aria-current="page"' : ''} class="flex flex-col items-center justify-center cursor-pointer active:scale-95 transition">
          <div class="w-16 py-1.5 rounded-2xl flex flex-col items-center justify-center transition ${isWallet ? pillActive : pillInactive}">
            <svg aria-hidden="true" class="w-[21px] h-[21px] mb-0.5 shrink-0 pointer-events-none" viewBox="0 0 24 24" ${isWallet ? 'fill="#261804"' : 'fill="none" stroke="currentColor" stroke-width="1.8"'}>
              ${isWallet
                ? '<path d="M4 6a3 3 0 0 1 3-3h11a2 2 0 0 1 2 2v1H6a1 1 0 0 0 0 2h14a2 2 0 0 1 2 2v8a3 3 0 0 1-3 3H5a3 3 0 0 1-3-3V8a2 2 0 0 1 2-2Zm13 6.5a1.5 1.5 0 1 0 0 3h3v-3h-3Z"/>'
                : '<rect x="3" y="6" width="18" height="14" rx="3"/><path d="M16 13h.01M3 10h18"/>'}
            </svg>
            <span class="leading-tight">Wallet</span>
          </div>
        </button>

        <!-- 3. Rewards -->
        <button type="button" data-pb-dock="rewards" ${isRewards ? 'aria-current="page"' : ''} class="flex flex-col items-center justify-center cursor-pointer active:scale-95 transition">
          <div class="w-16 py-1.5 rounded-2xl flex flex-col items-center justify-center transition ${isRewards ? pillActive : pillInactive}">
            <svg aria-hidden="true" class="w-[21px] h-[21px] mb-0.5 shrink-0 pointer-events-none" fill="none" stroke="${isRewards ? '#261804' : 'currentColor'}" stroke-width="${isRewards ? '2.2' : '1.8'}" viewBox="0 0 24 24">
              <polyline points="20 12 20 21 4 21 4 12"/>
              <rect x="2" y="7" width="20" height="5" rx="1"/>
              <line x1="12" y1="21" x2="12" y2="7"/>
              <path d="M12 7H7.5a2.5 2.5 0 0 1 0-5C11 2 12 7 12 7z"/>
              <path d="M12 7h4.5a2.5 2.5 0 0 0 0-5C13 2 12 7 12 7z"/>
            </svg>
            <span class="leading-tight">Rewards</span>
          </div>
        </button>

        <!-- 4. Account -->
        <button type="button" data-pb-dock="account" ${isAccount ? 'aria-current="page"' : ''} class="flex flex-col items-center justify-center cursor-pointer active:scale-95 transition">
          <div class="w-16 py-1.5 rounded-2xl flex flex-col items-center justify-center transition ${isAccount ? pillActive : pillInactive}">
            <svg aria-hidden="true" class="w-[21px] h-[21px] mb-0.5 shrink-0 pointer-events-none" fill="none" stroke="${isAccount ? '#261804' : 'currentColor'}" stroke-width="${isAccount ? '2.2' : '1.8'}" viewBox="0 0 24 24">
              <circle cx="12" cy="8" r="4"/>
              <path stroke-linecap="round" d="M5 20c0-3.5 3.1-6 7-6s7 2.5 7 6"/>
            </svg>
            <span class="leading-tight">Account</span>
          </div>
        </button>
      `;

      bottomNav.querySelectorAll('[data-pb-dock]').forEach(btn => {
        btn.onclick = () => {
          const tab = btn.dataset.pbDock;
          const isProtectedTab = tab === 'wallet' || tab === 'rewards' || tab === 'account';
          const isLoggedOut = this.initialized ? !this.authenticated : !localStorage.getItem('primebet_token');

          if (window.PrimebetRouter) {
            if (isProtectedTab && isLoggedOut) {
              window.PrimebetRouter.navigate('auth', { mode: 'login', returnView: tab });
              return;
            }
            window.PrimebetRouter.navigate(tab);
          } else {
            if (isProtectedTab && isLoggedOut) {
              const ret = encodeURIComponent(`index.html?view=${tab}`);
              window.location.href = `auth.html?mode=login&returnUrl=${ret}`;
              return;
            }
            if (tab === 'home') window.location.href = 'index.html';
            else window.location.href = `index.html?view=${tab}`;
          }
        };
      });
    },

    attachBetInterceptors() {
      if (this._betInterceptorBound) return;
      this._betInterceptorBound = true;

      document.addEventListener('click', (e) => {
        if (this.authenticated) return;

        const target = e.target.closest('button, a, [role="button"]');
        if (!target) return;

        if (
          target.closest('#primebetAuthModal') ||
          target.closest('#lotusSecurityNoticeDialog') ||
          target.closest('#primebetLoggedOutActions') ||
          target.closest('#primebetMobileBottomNav') ||
          target.closest('#primebetMobileDrawer') ||
          target.closest('#primebetLuckySpinModal') ||
          target.closest('[data-spa-auth-view]')
        ) {
          return;
        }

        const href = (target.getAttribute('href') || '').toLowerCase();
        if (href.includes('auth.html') || href.includes('support.html')) return;

        const id = (target.id || '').toLowerCase();
        const text = (target.textContent || '').trim().toLowerCase();

        const isBetAction =
          id === 'actionbtn' ||
          id === 'dropbtn' ||
          id === 'rollbtn' ||
          id === 'betbtn' ||
          id === 'startbtn' ||
          id === 'placebetbtn' ||
          id.includes('placebet') ||
          text === 'bet' ||
          text === 'place bet' ||
          text === 'start game' ||
          text === 'drop ball' ||
          text === 'roll dice' ||
          text.startsWith('place bet') ||
          text.startsWith('confirm bet') ||
          (href.includes('wallet.html') && false);

        if (isBetAction) {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
          this.showAuthModal('Please log in or sign up to place bets, deposit funds, or withdraw winnings.');
          return false;
        }
      }, true);
    },

    initSecurityNoticeModal() {
      if (this._noticeInitialized) return;
      this._noticeInitialized = true;

      const path = window.location.pathname || '';
      if (/(^|\/)(admin|rig|aviator-rig)\.html$/i.test(path)) return;

      const isHome = /(^|\/)(index\.html)?$/i.test(path);
      const navEntry = typeof performance !== 'undefined' && performance.getEntriesByType
        ? performance.getEntriesByType('navigation')?.[0]
        : null;
      const isReload = navEntry ? navEntry.type === 'reload' : false;
      const isExternalOrDirect = !document.referrer || !document.referrer.startsWith(window.location.origin);
      const seen = sessionStorage.getItem('lotus999_notice_seen') === '1';

      if (seen && !(isHome && (isReload || isExternalOrDirect))) return;

      const isGamePage = /(aviator|colour-trading|mines|dice|plinko|hilo|thimbles|coinflip)\.html$/i.test(path);
      setTimeout(() => this.showSecurityNoticeModal(), isGamePage ? 320 : 40);
    },

    showSecurityNoticeModal() {
      if (!document.body) return;
      let dlg = document.getElementById('lotusSecurityNoticeDialog');
      if (!dlg) {
        if (!document.getElementById('lotusSecurityNoticeCss')) {
          const st = document.createElement('style');
          st.id = 'lotusSecurityNoticeCss';
          st.textContent = `
            #lotusSecurityNoticeDialog,
            #lotusSecurityNoticeDialog * {
              box-sizing: border-box;
            }
            #lotusSecurityNoticeDialog {
              border: 1.5px solid rgba(250, 204, 21, 0.35);
              border-radius: 18px;
              padding: 0;
              margin: auto;
              width: min(94%, 500px);
              max-width: calc(100% - 20px);
              max-height: 90dvh;
              background: #08090D;
              color: #F8FAFC;
              box-shadow: 0 24px 64px rgba(0, 0, 0, 0.85), 0 0 0 1px rgba(220, 38, 38, 0.45);
              font-family: 'Plus Jakarta Sans', system-ui, -apple-system, sans-serif;
              overflow: hidden;
            }
            #lotusSecurityNoticeDialog[open] {
              display: flex;
              flex-direction: column;
            }
            #lotusSecurityNoticeDialog:modal {
              overscroll-behavior: contain;
            }
            #lotusSecurityNoticeDialog::backdrop {
              overflow: hidden;
              overscroll-behavior: contain;
              background: rgba(3, 6, 14, 0.80);
              backdrop-filter: blur(5px);
            }
            .ln-head {
              background: linear-gradient(180deg, #DC2626 0%, #991B1B 100%);
              padding: 11px 44px 11px 14px;
              display: flex;
              align-items: center;
              justify-content: center;
              gap: 10px;
              position: relative;
              border-bottom: 1px solid rgba(0, 0, 0, 0.35);
              flex-shrink: 0;
            }
            .ln-head-title {
              margin: 0;
              font-size: clamp(20px, 5vw, 27px);
              font-weight: 900;
              letter-spacing: 0.02em;
              color: #FFFFFF;
              text-shadow: 0 2px 6px rgba(0, 0, 0, 0.45);
              line-height: 1.05;
            }
            .ln-close-x {
              position: absolute;
              right: 10px;
              top: 50%;
              transform: translateY(-50%);
              width: 32px;
              height: 32px;
              border-radius: 999px;
              border: 1px solid rgba(255, 255, 255, 0.35);
              background: rgba(0, 0, 0, 0.25);
              color: #FFFFFF;
              font-size: 20px;
              font-weight: 800;
              line-height: 1;
              cursor: pointer;
              display: flex;
              align-items: center;
              justify-content: center;
              transition: background 0.15s ease, transform 0.15s ease;
            }
            .ln-close-x:hover {
              background: rgba(0, 0, 0, 0.45);
              transform: translateY(-50%) scale(1.06);
            }
            .ln-subbanner {
              background: linear-gradient(180deg, #FDE047 0%, #FACC15 100%);
              color: #111827;
              font-weight: 900;
              font-size: clamp(12.5px, 3.3vw, 15.5px);
              text-align: center;
              padding: 7px 12px;
              margin: 8px 10px 4px;
              border-radius: 10px;
              box-shadow: 0 3px 10px rgba(250, 204, 21, 0.22);
              flex-shrink: 0;
            }
            .ln-scroll {
              padding: 6px 10px 10px;
              overflow-y: auto;
              overscroll-behavior: contain;
              display: flex;
              flex-direction: column;
              gap: 6px;
            }
            .ln-row {
              display: flex;
              align-items: center;
              gap: 10px;
              background: linear-gradient(180deg, #161922 0%, #10131B 100%);
              border: 1px solid rgba(255, 255, 255, 0.08);
              border-radius: 10px;
              padding: 8px 10px;
            }
            .ln-icon {
              width: 38px;
              height: 32px;
              flex-shrink: 0;
              display: flex;
              align-items: center;
              justify-content: center;
              padding-right: 8px;
              border-right: 1px solid rgba(255, 255, 255, 0.16);
            }
            .ln-text {
              margin: 0;
              font-size: clamp(12px, 3.1vw, 13.5px);
              line-height: 1.38;
              font-weight: 700;
              color: #F1F5F9;
            }
            .ln-text strong {
              color: #FACC15;
              font-weight: 800;
            }
            .ln-hindi-wrap {
              position: relative;
              margin-top: 12px;
              border: 1.5px solid #DC2626;
              border-radius: 12px;
              background: linear-gradient(180deg, #130B0E 0%, #0B0D14 100%);
              padding: 18px 12px 10px;
            }
            .ln-hindi-pill {
              position: absolute;
              top: -13px;
              left: 50%;
              transform: translateX(-50%);
              background: linear-gradient(180deg, #EF4444 0%, #B91C1C 100%);
              color: #FFFFFF;
              font-size: 13px;
              font-weight: 900;
              padding: 3px 18px;
              border-radius: 999px;
              box-shadow: 0 4px 12px rgba(220, 38, 38, 0.45);
              white-space: nowrap;
            }
            .ln-hindi-list {
              margin: 0;
              padding: 0;
              list-style: none;
              display: flex;
              flex-direction: column;
              gap: 5px;
            }
            .ln-hindi-list li {
              display: flex;
              align-items: flex-start;
              gap: 8px;
              font-size: clamp(11.5px, 2.95vw, 13px);
              line-height: 1.38;
              font-weight: 600;
              color: #F8FAFC;
            }
            .ln-dot {
              width: 7px;
              height: 7px;
              border-radius: 999px;
              background: #FACC15;
              margin-top: 5px;
              flex-shrink: 0;
            }
            .ln-footer {
              padding: 0 10px 10px;
              flex-shrink: 0;
              background: #08090D;
            }
            .ln-cta-btn {
              width: 100%;
              border: 0;
              border-radius: 10px;
              background: linear-gradient(180deg, #FDE047 0%, #FACC15 55%, #EAB308 100%);
              color: #0F172A;
              font-weight: 900;
              font-size: clamp(13px, 3.4vw, 15.5px);
              padding: 10px 12px;
              cursor: pointer;
              box-shadow: 0 6px 20px rgba(250, 204, 21, 0.25);
              transition: transform 0.12s ease, filter 0.12s ease;
            }
            .ln-cta-btn:hover {
              filter: brightness(1.04);
            }
            .ln-cta-btn:active {
              transform: scale(0.985);
            }
          `;
          document.head.appendChild(st);
        }

        dlg = document.createElement('dialog');
        dlg.id = 'lotusSecurityNoticeDialog';
        dlg.setAttribute('closedby', 'any');
        dlg.setAttribute('aria-labelledby', 'lotusNoticeTitle');
        dlg.innerHTML = `
          <form method="dialog" style="display:contents;">
            <div class="ln-head">
              <svg width="30" height="28" viewBox="0 0 36 32" fill="none" aria-hidden="true">
                <path d="M18 2L34 30H2L18 2Z" fill="#FACC15" stroke="#111827" stroke-width="2.5" stroke-linejoin="round"/>
                <rect x="16.4" y="11" width="3.2" height="10" rx="1.6" fill="#111827"/>
                <circle cx="18" cy="25" r="1.9" fill="#111827"/>
              </svg>
              <h1 id="lotusNoticeTitle" class="ln-head-title">IMPORTANT ALERT!!</h1>
              <button type="submit" value="close" class="ln-close-x" aria-label="Close alert">&times;</button>
            </div>

            <div class="ln-subbanner">Fake Links, Fake Sites, Fake Messages Se Bachein</div>

            <div class="ln-scroll">
              <div class="ln-row">
                <div class="ln-icon" aria-hidden="true">
                  <svg width="28" height="24" viewBox="0 0 32 26" fill="none">
                    <rect x="1" y="2" width="24" height="19" rx="3" fill="#FFFFFF"/>
                    <circle cx="7" cy="8.5" r="2.3" fill="#1E293B"/>
                    <path d="M3.5 14.5C3.5 12.8 5 11.8 7 11.8C9 11.8 10.5 12.8 10.5 14.5" stroke="#1E293B" stroke-width="1.8" stroke-linecap="round"/>
                    <rect x="4" y="16.5" width="14" height="2.4" rx="1.2" fill="#1E293B"/>
                    <circle cx="24" cy="19" r="6" fill="#EF4444" stroke="#10131B" stroke-width="1.6"/>
                    <path d="M21.8 16.8L26.2 21.2M26.2 16.8L21.8 21.2" stroke="#FFFFFF" stroke-width="1.8" stroke-linecap="round"/>
                  </svg>
                </div>
                <p class="ln-text">1. Hum kabhi bhi samne se <strong>ID, Password</strong> ya <strong>Link Change</strong> ka update nahi bhejte.</p>
              </div>

              <div class="ln-row">
                <div class="ln-icon" aria-hidden="true">
                  <svg width="28" height="24" viewBox="0 0 32 26" fill="none">
                    <path d="M6.5 3.5C5.2 3.5 4 4.8 4 6.5C4 14.8 10.7 21.5 19 21.5C20.7 21.5 22 20.3 22 19V16.2C22 15.3 21.3 14.5 20.4 14.4L17.4 14C16.7 13.9 16 14.2 15.6 14.8L14.3 16.4C11.9 15.2 9.8 13.1 8.6 10.7L10.2 9.4C10.8 9 11.1 8.3 11 7.6L10.6 4.6C10.5 3.7 9.7 3.5 8.8 3.5H6.5Z" fill="#FFFFFF"/>
                    <circle cx="24" cy="18.5" r="6" fill="#EF4444" stroke="#10131B" stroke-width="1.6"/>
                    <path d="M21.8 16.3L26.2 20.7M26.2 16.3L21.8 20.7" stroke="#FFFFFF" stroke-width="1.8" stroke-linecap="round"/>
                  </svg>
                </div>
                <p class="ln-text">2. Hum kabhi bhi aapko <strong>CALL</strong> nahi karte, na hi <strong>OTP</strong> maangte hain.</p>
              </div>

              <div class="ln-row">
                <div class="ln-icon" aria-hidden="true">
                  <svg width="28" height="24" viewBox="0 0 32 26" fill="none">
                    <path d="M3 4C3 2.9 3.9 2 5 2H22C23.1 2 24 2.9 24 4V15C24 16.1 23.1 17 22 17H9L4 21V17H5C3.9 17 3 16.1 3 15V4Z" fill="#FFFFFF"/>
                    <text x="13.5" y="12.2" text-anchor="middle" fill="#111827" font-size="7.5" font-weight="900" font-family="sans-serif">SMS</text>
                    <circle cx="24" cy="18.5" r="6" fill="#EF4444" stroke="#10131B" stroke-width="1.6"/>
                    <path d="M21.8 16.3L26.2 20.7M26.2 16.3L21.8 20.7" stroke="#FFFFFF" stroke-width="1.8" stroke-linecap="round"/>
                  </svg>
                </div>
                <p class="ln-text">3. Hamari taraf se koi <strong>SMS, Text Message</strong> ya <strong>WhatsApp</strong> message login / update ke liye nahi aayega.</p>
              </div>

              <div class="ln-row">
                <div class="ln-icon" aria-hidden="true">
                  <svg width="28" height="24" viewBox="0 0 32 26" fill="none">
                    <rect x="2" y="3" width="23" height="17" rx="2.5" stroke="#FFFFFF" stroke-width="1.8" fill="#1E293B"/>
                    <line x1="2" y1="7.5" x2="25" y2="7.5" stroke="#FFFFFF" stroke-width="1.5"/>
                    <text x="13" y="15.5" text-anchor="middle" fill="#FFFFFF" font-size="6.2" font-weight="800" font-family="sans-serif">WWW</text>
                    <path d="M24 11L30.5 22.5H17.5L24 11Z" fill="#EF4444" stroke="#10131B" stroke-width="1.2" stroke-linejoin="round"/>
                    <rect x="23.3" y="15" width="1.4" height="3.8" rx="0.7" fill="#FFFFFF"/>
                    <circle cx="24" cy="20.4" r="0.9" fill="#FFFFFF"/>
                  </svg>
                </div>
                <p class="ln-text">4. Market mein hamare naam se bahut <strong>fake sites</strong> chal rahi hain. Similar domain dekhkar confuse mat ho.</p>
              </div>

              <div class="ln-row">
                <div class="ln-icon" aria-hidden="true">
                  <svg width="28" height="24" viewBox="0 0 32 26" fill="none">
                    <ellipse cx="12" cy="6" rx="8" ry="2.8" fill="#F8FAFC"/>
                    <path d="M4 6V10C4 11.5 7.6 12.8 12 12.8C16.4 12.8 20 11.5 20 10V6" stroke="#CBD5E1" stroke-width="1.6" fill="#E2E8F0"/>
                    <path d="M4 10V14C4 15.5 7.6 16.8 12 16.8C16.4 16.8 20 15.5 20 14V10" stroke="#CBD5E1" stroke-width="1.6" fill="#CBD5E1"/>
                    <path d="M4 14V18C4 19.5 7.6 20.8 12 20.8C16.4 20.8 20 19.5 20 18V14" stroke="#94A3B8" stroke-width="1.6" fill="#94A3B8"/>
                    <circle cx="24" cy="18.5" r="6" fill="#EF4444" stroke="#10131B" stroke-width="1.6"/>
                    <path d="M21.8 16.3L26.2 20.7M26.2 16.3L21.8 20.7" stroke="#FFFFFF" stroke-width="1.8" stroke-linecap="round"/>
                  </svg>
                </div>
                <p class="ln-text">5. Aisi fake site par <strong>na khelein</strong>, na <strong>deposit</strong> karein, aur kisi ko <strong>OTP</strong> share na karein.</p>
              </div>

              <div class="ln-row">
                <div class="ln-icon" aria-hidden="true">
                  <svg width="28" height="24" viewBox="0 0 32 26" fill="none">
                    <rect x="6" y="1.5" width="14" height="22" rx="2.5" stroke="#FFFFFF" stroke-width="1.7" fill="#1E293B"/>
                    <text x="13" y="14.5" text-anchor="middle" fill="#FFFFFF" font-size="6.2" font-weight="900" font-family="sans-serif">APK</text>
                    <path d="M24 10L29.5 12.2V16.5C29.5 19.8 27.1 22.3 24 23.3C20.9 22.3 18.5 19.8 18.5 16.5V12.2L24 10Z" fill="#22C55E" stroke="#10131B" stroke-width="1.3"/>
                    <path d="M21.7 16.5L23.3 18.1L26.5 14.8" stroke="#FFFFFF" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
                  </svg>
                </div>
                <p class="ln-text">6. Safe rehna hai toh hamesha <strong>official APK</strong> mein hi khelein.</p>
              </div>

              <div class="ln-hindi-wrap">
                <div class="ln-hindi-pill">&#x0939;&#x093F;&#x0902;&#x0926;&#x0940; &#x0938;&#x093E;&#x0930;&#x093E;&#x0902;&#x0936;</div>
                <ul class="ln-hindi-list">
                  <li><span class="ln-dot" aria-hidden="true"></span><span>हम कभी भी कॉल नहीं करते, न ही OTP मांगते हैं और न ही लिंक/अपडेट भेजते हैं।</span></li>
                  <li><span class="ln-dot" aria-hidden="true"></span><span>हमारे नाम से मिलते-जुलते (Similar) बहुत से फेक डोमेन और साइट्स चल रहे हैं, उनसे सावधान रहें।</span></li>
                  <li><span class="ln-dot" aria-hidden="true"></span><span>किसी भी अनऑफिशियल साइट पर न खेलें और न ही डिपॉज़िट करें।</span></li>
                  <li><span class="ln-dot" aria-hidden="true"></span><span>अपनी ID, पासवर्ड या OTP किसी के साथ शेयर न करें।</span></li>
                  <li><span class="ln-dot" aria-hidden="true"></span><span>हमेशा सिर्फ हमारी ऑफिशियल APK में ही खेलें, यह सबसे सुरक्षित है।</span></li>
                </ul>
              </div>
            </div>

            <div class="ln-footer">
              <button type="submit" value="confirm" autofocus class="ln-cta-btn">Stay Safe &bull; Play Only on Official APK</button>
            </div>
          </form>
        `;

        dlg.addEventListener('close', () => {
          sessionStorage.setItem('lotus999_notice_seen', '1');
          dlg.returnValue = '';
        });

        document.body.appendChild(dlg);
      }

      sessionStorage.setItem('lotus999_notice_seen', '1');
      this.openModalDialog(dlg);
    },

    escapeHtml(str) {
      return String(str || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
    }
  };

  window.PrimebetAuth = Auth;

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => Auth.init());
  } else {
    Auth.init();
  }
})();
