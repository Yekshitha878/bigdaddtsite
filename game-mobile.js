/* =====================================================================
   PRIMEBET99 - Mobile Game Shell (<1024px)
   Rebuilds the mobile layout of Mines / Dice / Plinko / Hi-Lo / Thimbles to the
   white + gold reference design. The REAL game elements (board, inputs, buttons,
   canvas, cards...) are moved - not cloned - into the new layout, so every game
   listener, id and rule keeps working. Desktop (>=1024px) is never touched.
   ===================================================================== */
(function () {
  'use strict';

  var startedMobile = true;

  var file = (location.pathname.split('/').pop() || '').replace(/\.html$/i, '').toLowerCase();
  var GAMES = {
    mines: { title: 'Mines', build: buildMines },
    dice: { title: 'Dice', build: buildDice },
    plinko: { title: 'Plinko', build: buildPlinko },
    hilo: { title: 'Hi-Lo', build: buildHilo },
    thimbles: { title: 'Thimbles', build: buildThimbles }
  };
  var game = GAMES[file];
  if (!game) return;

  /* ---------------- helpers ---------------- */
  function $(id) { return document.getElementById(id); }
  function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function fire(node, type) { node.dispatchEvent(new Event(type, { bubbles: true })); }
  function num(s) { var n = parseFloat(String(s).replace(/[^0-9.\-]/g, '')); return isNaN(n) ? null : n; }

  var ICON = {
    minus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M5 12h14"/></svg>',
    plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
    chev: '<svg class="mg-chev" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>',
    back: '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12H5m6 6-6-6 6-6"/></svg>',
    star: '<svg aria-hidden="true" viewBox="0 0 24 24" stroke-width="1.9" stroke-linejoin="round"><path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/></svg>',
    wallet: '<svg class="mg-wallet" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12V7H5a2 2 0 010-4h14v4"/><path d="M3 5v14a2 2 0 002 2h16v-5"/><path d="M18 12a2 2 0 000 4h4v-4z"/></svg>',
    clock: '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2M9 2h6"/></svg>',
    play: '<svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>',
    upTri: '<svg aria-hidden="true" width="13" height="13" viewBox="0 0 24 24" fill="currentColor"><path d="M12 5l9 14H3z"/></svg>',
    dnTri: '<svg aria-hidden="true" width="13" height="13" viewBox="0 0 24 24" fill="currentColor"><path d="M12 19L3 5h18z"/></svg>',
    heart: '<svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg>',
    check: '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7"/></svg>',
    cross: '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>'
  };
  var LOGO = '<img src="imgs/lotus999-logo.png" alt="Lotus 999" class="mg-logo-img" />';

  var syncers = [];
  function addSync(fn) { syncers.push(fn); }
  function runSync() { for (var i = 0; i < syncers.length; i++) { try { syncers[i](); } catch (e) { } } }

  /* ---------------- shell ---------------- */
  function topBar() {
    var h = el('header', 'mg-top');
    h.innerHTML =
      '<a class="mg-logo" href="index.html" aria-label="Lotus 999 home">' + LOGO + '</a>' +
      '<div id="mgBalancePill" class="mg-pill">' + ICON.wallet +
      '<span class="mg-bal">\u20B9<span id="mgBalVal">12,450.00</span></span>' +
      '<a class="mg-plus" href="wallet.html?tab=deposit" aria-label="Add funds">' + ICON.plus + '</a></div>';
    addSync(function () {
      var bEl = $('mgBalVal');
      if (!bEl) return;
      var hb = $('headerBalance');
      var auth = window.PrimebetAuth;
      if (auth && auth.authenticated) {
        var v = hb ? num(hb.textContent) : auth.balance;
        if (v == null) v = Number(auth.balance || 0);
        bEl.textContent = v.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
      } else {
        var hv = hb ? num(hb.textContent) : null;
        if (hv != null && hv > 0) {
          bEl.textContent = hv.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
        } else {
          bEl.textContent = '12,450.00';
        }
      }
    });
    return h;
  }

  function subHeader(title) {
    var d = el('div', 'mg-sub');
    var back = el('a', 'mg-back', ICON.back); back.href = 'index.html'; back.setAttribute('aria-label', 'Back');
    var h1 = el('h1', 'mg-title'); h1.textContent = title;
    var key = 'pb_fav_' + file, on = false;
    try { on = localStorage.getItem(key) === '1'; } catch (e) { }
    var star = el('button', 'mg-star', ICON.star); star.type = 'button'; star.setAttribute('aria-label', 'Favourite');
    star.setAttribute('aria-pressed', on ? 'true' : 'false');
    star.onclick = function () {
      on = !on; star.setAttribute('aria-pressed', on ? 'true' : 'false');
      try { localStorage.setItem(key, on ? '1' : '0'); } catch (e) { }
    };
    d.appendChild(back); d.appendChild(h1); d.appendChild(star);
    return d;
  }

  /* ---------------- reusable blocks ---------------- */
  function findChip(v) {
    var found = null;
    document.querySelectorAll('.quick-bet-btn, .chip-preset-btn').forEach(function (c) {
      if (!found && !c.closest('#mgRoot') && Number(c.dataset.amount || c.dataset.amt) === v) found = c;
    });
    return found;
  }
  function setBet(inp, v) {
    var chip = findChip(v);
    if (chip) chip.click();
    if (Number(inp.value) !== v) { inp.value = v; fire(inp, 'input'); fire(inp, 'change'); }
  }
  function betBlock(inp, minus, plus, amounts) {
    var wrap = el('section', 'mg-bet');
    var row = el('div', 'mg-bet-row');
    row.appendChild(el('span', 'mg-bet-label', 'Bet Amount'));
    var st = el('div', 'mg-stepper');
    minus.innerHTML = ICON.minus; plus.innerHTML = ICON.plus;
    minus.setAttribute('aria-label', 'Decrease bet'); plus.setAttribute('aria-label', 'Increase bet');
    var mid = el('div', 'mg-bet-mid'); mid.appendChild(el('span', '', '\u20B9')); mid.appendChild(inp);
    st.appendChild(minus); st.appendChild(mid); st.appendChild(plus);
    row.appendChild(st); wrap.appendChild(row);
    var chips = el('div', 'mg-chips'), btns = [];
    amounts.forEach(function (a) {
      var b = el('button', 'mg-chip'); b.type = 'button'; b.textContent = '\u20B9' + a.toLocaleString('en-IN');
      b.onclick = function () { setBet(inp, a); };
      chips.appendChild(b); btns.push([a, b]);
    });
    wrap.appendChild(chips);
    addSync(function () {
      var v = Number(inp.value);
      var len = String(inp.value || '100').length;
      inp.style.width = Math.max(2.1, len * 0.96 + 0.25) + 'ch';
      var dis = inp.disabled || !!document.querySelector('.quick-bet-btn:disabled, .chip-preset-btn:disabled');
      btns.forEach(function (p) { p[1].classList.toggle('mg-on', v === p[0]); p[1].disabled = dis; });
    });
    return wrap;
  }
  function ctaWrap(btn) { var w = el('div', 'mg-cta-wrap'); w.appendChild(btn); return w; }
  function selectBox(label, id, options) {
    var b = el('div', 'mg-box');
    b.innerHTML = '<label for="' + id + '">' + label + '</label><select id="' + id + '">' +
      options.map(function (o) { return '<option value="' + o.v + '">' + o.t + '</option>'; }).join('') + '</select>' + ICON.chev;
    return b;
  }
  function infoBox(label, id, val, center) {
    var b = el('div', 'mg-box' + (center ? ' mg-box-center' : ''));
    b.innerHTML = '<span class="mg-k">' + label + '</span><span class="mg-v" id="' + id + '">' + val + '</span>';
    return b;
  }
  function rewriteText(node, rules) {
    if (!node) return;
    var fix = function () {
      var s = node.textContent.trim();
      for (var i = 0; i < rules.length; i++) if (rules[i][0].test(s)) {
        var next = typeof rules[i][1] === 'function' ? rules[i][1](s) : rules[i][1];
        if (node.textContent !== next) node.textContent = next;
        return;
      }
    };
    new MutationObserver(fix).observe(node, { childList: true, characterData: true, subtree: true });
    fix();
  }
  function startCountdown(spanId, initialSec) {
    var sec = initialSec;
    setInterval(function () {
      var node = $(spanId);
      if (!node) return;
      sec = sec > 1 ? sec - 1 : 30;
      node.textContent = '00:' + (sec < 10 ? '0' + sec : sec);
    }, 1000);
  }

  /* ================= MINES ================= */
  var GOLD_DIAMOND_SVG =
    '<div class="w-full h-full flex items-center justify-center">' +
    '<svg class="w-9 h-9" viewBox="0 0 40 40" aria-hidden="true">' +
    '<polygon points="12,8 28,8 35,16 20,34 5,16" fill="#FACC15"/>' +
    '<polygon points="12,8 28,8 24,16 16,16" fill="#FFFBEB"/>' +
    '<polygon points="12,8 16,16 5,16" fill="#FDE047"/>' +
    '<polygon points="28,8 35,16 24,16" fill="#F59E0B"/>' +
    '<polygon points="5,16 16,16 20,34" fill="#F59E0B"/>' +
    '<polygon points="16,16 24,16 20,34" fill="#FACC15"/>' +
    '<polygon points="24,16 35,16 20,34" fill="#D97706"/>' +
    '</svg></div>';

  function buildMines(body) {
    var counts = [];
    document.querySelectorAll('.mine-count-btn').forEach(function (b) { counts.push(Number(b.dataset.mines)); });
    var row = el('div', 'mg-row2');
    var mb = selectBox('Mines', 'mgMines', counts.map(function (c) { return { v: c, t: c }; }));
    var sel = mb.querySelector('select');
    sel.onchange = function () {
      var btn = document.querySelector('.mine-count-btn[data-mines="' + sel.value + '"]'); if (btn) btn.click();
    };
    var pb = infoBox('Payout', 'mgPayout', '1.12x', false);
    pb.querySelector('.mg-v').style.textAlign = 'center';
    row.appendChild(mb); row.appendChild(pb);
    body.appendChild(row);

    var arena = el('div', 'mg-arena mg-mines-arena');
    var grid = $('minesGrid');
    arena.appendChild(grid);
    body.appendChild(arena);

    body.appendChild(betBlock($('betInput'), $('btnMinus'), $('btnPlus'), [10, 50, 100, 500, 1000]));
    body.appendChild(ctaWrap($('mainGameBtn')));

    // Upgrade any revealed safe gem in live play to the classic gold diamond cut
    new MutationObserver(function () {
      grid.querySelectorAll('.tile-back[class*="emerald"]').forEach(function (b) {
        if (!b.dataset.mgGold) { b.dataset.mgGold = '1'; b.innerHTML = GOLD_DIAMOND_SVG; }
      });
    }).observe(grid, { subtree: true, attributes: true, childList: true });

    rewriteText($('mainBtnText'), [
      [/^Cash Out/i, function (s) {
        var m = s.match(/₹\s*([0-9,]+(?:\.[0-9]+)?)/);
        if (m) {
          var amt = Number(m[1].replace(/,/g, ''));
          if (!isNaN(amt)) return 'Cash Out \u20B9' + amt.toFixed(2);
        }
        return s.replace(/\s*\([^)]*\)/, '');
      }]
    ]);

    // First-pick multiplier table (99% RTP: 0.99 * 25 / (25 - mines))
    var NEXT_PICK_MULT = { 1: '1.03x', 3: '1.12x', 5: '1.24x', 10: '1.65x', 15: '2.48x', 20: '4.95x' };
    addSync(function () {
      var badge = $('minesDisplayBadge'); var m = badge && num(badge.textContent);
      if (m != null && document.activeElement !== sel && String(m) !== sel.value) sel.value = String(m);
      sel.disabled = !!document.querySelector('.mine-count-btn:disabled');
      var lm = $('liveMultiplierBadge');
      if (lm && !lm.classList.contains('hidden') && lm.textContent.trim()) {
        $('mgPayout').textContent = lm.textContent.trim();
      } else {
        $('mgPayout').textContent = NEXT_PICK_MULT[m || 3] || '1.12x';
      }
    });
  }

  /* ================= DICE ================= */
  function buildDice(body) {
    var tMan = $('tabManual'), tAuto = $('tabAutoPlay');
    if (tAuto) tAuto.textContent = 'Auto';
    var seg = el('div', 'mg-seg'); seg.appendChild(tMan); seg.appendChild(tAuto);
    body.appendChild(seg);

    var arena = el('div', 'mg-arena mg-dice-arena');
    var stage = el('div', 'mg-die-stage');
    var die = el('div', 'mg-die'); for (var i = 0; i < 9; i++) die.appendChild(el('i'));
    var rollBadge = el('div', 'mg-dice-badge', 'Ready to Roll');
    rollBadge.id = 'mgDiceRollBadge';
    stage.appendChild(die);
    stage.appendChild(rollBadge);
    arena.appendChild(stage);
    var wrap = $('sliderTrack').parentElement; wrap.classList.add('mg-slider-wrap');
    arena.appendChild(wrap);
    arena.appendChild(el('div', 'mg-slider-ends', '<span>0</span><span>100</span>'));
    body.appendChild(arena);

    var PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
    var lastTxt = null;
    function setFace(face) {
      var kids = die.children;
      for (var k = 0; k < 9; k++) kids[k].classList.toggle('on', PIPS[face].indexOf(k) > -1);
    }
    setFace(5);

    var row = el('div', 'mg-row3');
    var typeBox = el('div', 'mg-box mg-tap');
    typeBox.innerHTML = '<span class="mg-k" id="mgType">Roll Under</span><span class="mg-v"><span id="mgTarget">50.00</span></span>';
    typeBox.setAttribute('role', 'button'); typeBox.tabIndex = 0;
    typeBox.querySelector('.mg-v').insertAdjacentHTML('beforeend', ' ' + ICON.chev.replace('class="mg-chev"', 'style="position:static;width:14px;height:14px;display:inline;vertical-align:-2px;margin-left:4px"'));
    var flip = function () {
      var under = parseFloat($('sliderFill').style.left || '0') === 0;
      (under ? $('btnRollOver') : $('btnRollUnder')).click();
    };
    typeBox.onclick = flip;
    typeBox.onkeydown = function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); flip(); } };
    row.appendChild(typeBox); row.appendChild(infoBox('Payout', 'mgMult', '1.98x')); row.appendChild(infoBox('Win Chance', 'mgChance', '50.00%'));
    body.appendChild(row);

    body.appendChild(betBlock($('betInput'), $('btnBetMinus'), $('btnBetPlus'), [10, 50, 100, 500, 1000]));
    body.appendChild($('diceAutoPlaySection'));
    body.appendChild(ctaWrap($('btnPlaceBet')));

    addSync(function () {
      var lr = $('lastRollDisplay');
      var t = lr ? lr.textContent.trim() : '';
      if (t !== lastTxt) {
        if (lastTxt !== null) {
          var r = num(t);
          if (r != null) {
            setFace(Math.min(6, Math.max(1, Math.ceil(r / 16.6667))));
            var isWin = lr && /emerald/.test(lr.className);
            var isLoss = lr && /rose/.test(lr.className);
            if (isWin || isLoss) {
              rollBadge.className = 'mg-dice-badge ' + (isWin ? 'win' : 'loss');
              rollBadge.textContent = 'Rolled ' + r.toFixed(2) + (isWin ? ' \u2022 WIN' : ' \u2022 LOSS');
            } else {
              rollBadge.className = 'mg-dice-badge';
              rollBadge.textContent = 'Rolling ' + r.toFixed(2) + '...';
            }
          }
          die.classList.remove('mg-rolling'); void die.offsetWidth; die.classList.add('mg-rolling');
        }
        lastTxt = t;
      }
      $('mgType').textContent = parseFloat($('sliderFill').style.left || '0') === 0 ? 'Roll Under' : 'Roll Over';
      var tgt = Number($('targetInput').value || 50);
      $('mgTarget').textContent = tgt.toFixed(2);
      $('mgMult').textContent = $('multiplierDisplay').textContent.trim();
      $('mgChance').textContent = $('winChanceDisplay').textContent.trim();
    });
  }

  /* ================= PLINKO ================= */
  function buildPlinko(body) {
    var RISK = { 8: 'Low', 12: 'Medium', 16: 'High' }, ROWS_OF = { Low: 8, Medium: 12, High: 16 };
    var rows = [];
    document.querySelectorAll('.row-selector-btn').forEach(function (b) { rows.push(Number(b.dataset.rows)); });
    var row = el('div', 'mg-row2');
    var rb = selectBox('Risk', 'mgRisk', [
      { v: 'Low', t: 'Low' },
      { v: 'Medium', t: 'Medium' },
      { v: 'High', t: 'High' }
    ]);
    var wb = selectBox('Rows', 'mgRows', rows.map(function (r) { return { v: r, t: r }; }));
    var rs = rb.querySelector('select'), ws = wb.querySelector('select');
    rs.value = 'Medium'; ws.value = '12';
    var pick = function (n) { var b = document.querySelector('.row-selector-btn[data-rows="' + n + '"]'); if (b) b.click(); };
    rs.onchange = function () { pick(ROWS_OF[rs.value] || ws.value); };
    ws.onchange = function () { pick(ws.value); };
    row.appendChild(rb); row.appendChild(wb); body.appendChild(row);

    var arena = el('div', 'mg-arena mg-plinko-arena');
    var apexBall = el('div', 'mg-plinko-apex-ball');
    arena.appendChild(apexBall);
    arena.appendChild($('plinkoCanvas').parentElement);
    arena.appendChild($('binsContainer'));
    body.appendChild(arena);

    body.appendChild(betBlock($('betInput'), $('btnMinus'), $('btnPlus'), [10, 50, 100, 500, 1000]));
    body.appendChild(ctaWrap($('mainDropBtn')));

    // Animate apex ball drop when user clicks Drop Ball
    $('mainDropBtn').addEventListener('click', function () {
      apexBall.style.transition = 'transform 0.16s ease-in, opacity 0.16s ease-in';
      apexBall.style.transform = 'translateY(14px) scale(0.85)';
      apexBall.style.opacity = '0.25';
      setTimeout(function () {
        apexBall.style.transform = 'translateY(0) scale(1)';
        apexBall.style.opacity = '1';
      }, 320);
    });

    // Default to 12 rows (Medium) immediately
    var r12 = document.querySelector('.row-selector-btn[data-rows="12"]');
    if (r12) r12.click();

    function tintBins() {
      var bins = $('binsContainer') ? $('binsContainer').children : [];
      var n = bins.length;
      if (!n) return;
      var mid = (n - 1) / 2;
      for (var i = 0; i < n; i++) {
        var dist = Math.abs(i - mid) / (mid || 1);
        var bg, col = '#FFFFFF';
        if (dist > 0.82) bg = 'linear-gradient(180deg,#EF4444,#DC2626)';
        else if (dist > 0.62) bg = 'linear-gradient(180deg,#F97316,#EA580C)';
        else if (dist > 0.42) bg = 'linear-gradient(180deg,#FB923C,#D97706)';
        else if (dist > 0.22) { bg = 'linear-gradient(180deg,#FBBF24,#D97706)'; col = '#111827'; }
        else { bg = 'linear-gradient(180deg,#FDE047,#EAB308)'; col = '#111827'; }
        bins[i].style.background = bg;
        bins[i].style.color = col;
      }
    }
    tintBins();
    if ($('binsContainer')) new MutationObserver(tintBins).observe($('binsContainer'), { childList: true });

    addSync(function () {
      var active = null;
      document.querySelectorAll('.row-selector-btn').forEach(function (b) { if (b.classList.contains('bg-brand-purple')) active = Number(b.dataset.rows); });
      if (active != null) {
        if (document.activeElement !== ws) ws.value = String(active);
        if (document.activeElement !== rs && RISK[active]) rs.value = RISK[active];
      }
      var dis = !!document.querySelector('.row-selector-btn:disabled'); rs.disabled = ws.disabled = dis;
    });
  }

  /* ================= HI-LO ================= */
  function buildHilo(body) {
    var arena = el('div', 'mg-arena mg-hilo-arena');
    var roundKey = 'pb_hilo_round', round = 482931;
    try { round = Number(localStorage.getItem(roundKey)) || round; } catch (e) { }
    var pills = el('div', 'mg-pills');
    pills.innerHTML = '<span class="mg-pillbadge mg-play">' + ICON.play + '<span>Round #<span id="mgRound">' + round + '</span></span></span>' +
      '<span class="mg-pillbadge mg-gold">' + ICON.clock + '<span id="mgHiloTimer">00:28</span></span>';
    arena.appendChild(pills);
    startCountdown('mgHiloTimer', 28);

    var stage = el('div', 'mg-hilo-stage');
    var prev = el('div', 'mg-side', '<span>Previous</span><span class="mg-pv" id="mgPrev">\u2014</span>');
    var center = el('div', 'mg-card-center'); center.appendChild($('currentCardContainer'));
    var next = el('div', 'mg-side', '<span>Next Card</span><span class="mg-pv" id="mgNextVal">?</span>');
    stage.appendChild(prev); stage.appendChild(center); stage.appendChild(next);
    arena.appendChild(stage);

    // Custom bright Higher / Lower buttons matching reference
    var btns = el('div', 'mg-hilo-btns');
    var hiBtn = el('button', 'mg-hl-btn mg-hl-hi',
      '<span class="mg-hl-top">' + ICON.upTri + '<span>Higher</span></span><span class="mg-hl-sub" id="mgHiRange">(8 \u2013 K)</span>');
    hiBtn.type = 'button';
    var loBtn = el('button', 'mg-hl-btn mg-hl-lo',
      '<span class="mg-hl-top">' + ICON.dnTri + '<span>Lower</span></span><span class="mg-hl-sub" id="mgLoRange">(A \u2013 6)</span>');
    loBtn.type = 'button';

    function triggerHiLo(realBtn) {
      if (!realBtn) return;
      if (realBtn.disabled) {
        var mainBtn = $('mainGameBtn');
        if (mainBtn) mainBtn.click();
        setTimeout(function () { if (!realBtn.disabled) realBtn.click(); }, 180);
      } else {
        realBtn.click();
      }
    }
    hiBtn.onclick = function () { triggerHiLo($('btnHigher')); };
    loBtn.onclick = function () { triggerHiLo($('btnLower')); };
    btns.appendChild(hiBtn); btns.appendChild(loBtn);
    arena.appendChild(btns);
    body.appendChild(arena);

    var info = el('div', 'mg-hilo-info',
      '<div><span class="mg-k">Payout</span><span class="mg-v" id="mgPayoutH">1.95x</span></div>' +
      '<div><span class="mg-k">Win Chance</span><span class="mg-v" id="mgChanceH">50.00%</span></div>');
    body.appendChild(info);

    body.appendChild(betBlock($('betInput'), $('btnBetMinus'), $('btnBetPlus'), [10, 50, 100, 500, 1000]));
    body.appendChild(ctaWrap($('mainGameBtn')));
    body.appendChild($('hiloAutoPlaySection'));
    rewriteText($('mainBtnText'), [
      [/^Deal First Card/i, 'Start Round (Deal Card)'],
      [/^Make a Guess/i, 'Choose Higher or Lower Above']
    ]);

    $('mainGameBtn').addEventListener('click', function () {
      if (/^Start Round/i.test($('mainBtnText').textContent)) {
        round += 1; try { localStorage.setItem(roundKey, String(round)); } catch (e) { }
        $('mgRound').textContent = round;
        $('mgPrev').className = 'mg-pv';
        $('mgPrev').textContent = '\u2014';
      }
    }, true);

    var RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
    var rank = $('cardPipTopRank'), suit = $('cardPipTopSuit');
    var snap = function () { return { r: rank.textContent.trim(), s: suit.innerHTML, red: /rose|red/.test(rank.className) }; };
    var cur = snap();
    addSync(function () {
      var now = snap();
      if (now.r !== cur.r || now.s !== cur.s) {
        var pv = $('mgPrev');
        pv.className = 'mg-pv' + (cur.red ? ' red' : '');
        pv.innerHTML = '<span>' + cur.r + '</span>' + cur.s;
        cur = now;
      }
      var idx = RANKS.indexOf(now.r);
      if (idx > -1) {
        $('mgHiRange').textContent = idx < 12 ? '(' + RANKS[Math.min(12, idx + 1)] + ' \u2013 K)' : '(Same K)';
        $('mgLoRange').textContent = idx > 0 ? '(A \u2013 ' + RANKS[Math.max(0, idx - 1)] + ')' : '(Same A)';
      }
      var md = $('multiplierDisplay') ? $('multiplierDisplay').textContent.trim() : '1.00x';
      if (md !== '1.00x') {
        $('mgPayoutH').textContent = md;
      } else {
        var hm = $('higherMultBadge') ? $('higherMultBadge').textContent.trim() : '1.95x';
        $('mgPayoutH').textContent = hm || '1.95x';
      }
      var a = num($('higherChanceLabel').textContent), b = num($('lowerChanceLabel').textContent);
      var best = Math.max(a == null ? 0 : a, b == null ? 0 : b);
      $('mgChanceH').textContent = best ? best.toFixed(2) + '%' : '50.00%';
    });
  }

  /* ================= THIMBLES ================= */
  var CUP_3D_SVG =
    '<svg viewBox="0 0 120 130" class="w-full h-full" aria-hidden="true">' +
    '<defs>' +
    '<linearGradient id="mgThimbleBody" x1="0%" y1="0%" x2="100%" y2="0%">' +
    '<stop offset="0%" stop-color="#6B4413"/>' +
    '<stop offset="16%" stop-color="#B88228"/>' +
    '<stop offset="34%" stop-color="#FFF0A8"/>' +
    '<stop offset="48%" stop-color="#F3C64F"/>' +
    '<stop offset="72%" stop-color="#B87E22"/>' +
    '<stop offset="90%" stop-color="#6E4511"/>' +
    '<stop offset="100%" stop-color="#3F2506"/>' +
    '</linearGradient>' +
    '<linearGradient id="mgThimbleTop" x1="0%" y1="0%" x2="100%" y2="0%">' +
    '<stop offset="0%" stop-color="#A16E1D"/>' +
    '<stop offset="42%" stop-color="#FFF4BE"/>' +
    '<stop offset="100%" stop-color="#784D11"/>' +
    '</linearGradient>' +
    '<linearGradient id="mgThimbleRim" x1="0%" y1="0%" x2="100%" y2="0%">' +
    '<stop offset="0%" stop-color="#59370D"/>' +
    '<stop offset="22%" stop-color="#C89132"/>' +
    '<stop offset="40%" stop-color="#FFF3B8"/>' +
    '<stop offset="65%" stop-color="#C98E2B"/>' +
    '<stop offset="100%" stop-color="#472B08"/>' +
    '</linearGradient>' +
    '<radialGradient id="rubyGrad" cx="38%" cy="35%" r="62%">' +
    '<stop offset="0%" stop-color="#FFF7C2"/>' +
    '<stop offset="40%" stop-color="#FACC15"/>' +
    '<stop offset="85%" stop-color="#D97706"/>' +
    '<stop offset="100%" stop-color="#78350F"/>' +
    '</radialGradient>' +
    '</defs>' +
    '<path d="M 24 22 C 24 14, 96 14, 96 22 L 109 106 L 11 106 Z" fill="url(#mgThimbleBody)"/>' +
    '<ellipse cx="60" cy="21" rx="36" ry="7.5" fill="url(#mgThimbleTop)"/>' +
    '<rect x="7" y="102" width="106" height="13" rx="6" fill="url(#mgThimbleRim)"/>' +
    '<ellipse cx="60" cy="115" rx="53" ry="5.5" fill="url(#mgThimbleRim)"/>' +
    '</svg>';

  function buildThimbles(body) {
    var arena = el('div', 'mg-arena mg-thimble-arena');
    var roundKey = 'pb_thimbles_round', round = 482931;
    try { round = Number(localStorage.getItem(roundKey)) || round; } catch (e) { }
    var pills = el('div', 'mg-pills');
    pills.innerHTML = '<span class="mg-pillbadge mg-play">' + ICON.play + '<span>Round #<span id="mgRound">' + round + '</span></span></span>' +
      '<span class="mg-pillbadge mg-gold">' + ICON.clock + '<span id="mgThimbleTimer">00:20</span></span>';
    arena.appendChild(pills);
    startCountdown('mgThimbleTimer', 20);

    // Upgrade the 3 cups to smooth realistic 3D gold cups matching reference
    document.querySelectorAll('#tableSurface .thimble-cup').forEach(function (c) {
      c.innerHTML = CUP_3D_SVG;
    });
    // Upgrade the hidden ball under each cup to a glossy 3D gold sphere
    document.querySelectorAll('#tableSurface .gem-item').forEach(function (g) {
      g.innerHTML = '<svg viewBox="0 0 60 60" class="w-full h-full"><circle cx="30" cy="30" r="24" fill="url(#rubyGrad)"/><circle cx="22" cy="21" r="6" fill="#FFFFFF" opacity="0.7"/></svg>';
    });

    arena.appendChild($('tableSurface'));
    var cap = $('gameStatusBanner');
    cap.classList.add('mg-caption');
    arena.appendChild(cap);
    body.appendChild(arena);

    rewriteText(cap, [
      [/^PLACE BET/i, 'Find the ball under the cup'],
      [/^SHUFFLING/i, 'Watch the cups closely...'],
      [/^PICK A THIMBLE/i, 'Tap the cup hiding the ball!']
    ]);

    // Stepper for Thimbles
    var inp = $('betAmountInput');
    var minus = el('button'), plus = el('button'); minus.type = plus.type = 'button';
    var step = function (d) { var v = Math.max(10, (Number(inp.value) || 0) + d); inp.value = v; fire(inp, 'input'); fire(inp, 'change'); };
    minus.onclick = function () { step(-10); }; plus.onclick = function () { step(10); };
    body.appendChild(betBlock(inp, minus, plus, [10, 50, 100, 500, 1000]));
    body.appendChild(ctaWrap($('playBtn')));
    rewriteText($('playBtnLabel'), [[/^PLAY\b/i, 'Place Bet']]);
    $('playBtn').addEventListener('click', function () {
      round += 1; try { localStorage.setItem(roundKey, String(round)); } catch (e) { }
      $('mgRound').textContent = round;
    }, true);

    // Recent results card (shows actual played rounds from historyList; unplayed slots stay dim)
    var rec = el('section', 'mg-recent');
    rec.innerHTML = '<div class="mg-recent-h"><b>Recent Results</b><a href="#mgRecent">Live History</a></div><div class="mg-recent-row" id="mgRecent"></div>';
    body.appendChild(rec);
    var MINI_CUP = '<svg class="cup" viewBox="0 0 120 130" aria-hidden="true"><path d="M 24 22 C 24 14, 96 14, 96 22 L 109 106 L 11 106 Z" fill="url(#mgThimbleBody)"/><ellipse cx="60" cy="21" rx="36" ry="7.5" fill="url(#mgThimbleTop)"/><rect x="7" y="102" width="106" height="13" rx="6" fill="url(#mgThimbleRim)"/></svg>';
    var lastSig = null;
    addSync(function () {
      var items = [].slice.call($('historyList').children).filter(function (c) { return c.tagName === 'DIV'; }).slice(0, 5);
      var list = items.map(function (c) { return /emerald/.test(c.className) ? 'w' : 'l'; });
      while (list.length < 5) list.push('e');
      var sig = list.join('');
      if (sig === lastSig) return;
      lastSig = sig;
      var html = '';
      for (var i = 0; i < 5; i++) {
        if (list[i] === 'e') {
          html += '<div class="mg-rtile mg-empty">' + MINI_CUP + '</div>';
        } else {
          var w = list[i] === 'w';
          html += '<div class="mg-rtile">' + MINI_CUP + '<span class="bd ' + (w ? 'w' : 'l') + '">' + (w ? ICON.check : ICON.cross) + '</span></div>';
        }
      }
      $('mgRecent').innerHTML = html;
    });

    setTimeout(function () { window.dispatchEvent(new Event('resize')); }, 50);
    setTimeout(function () { window.dispatchEvent(new Event('resize')); }, 220);
  }

  /* ---------------- boot ---------------- */
  function init() {
    if (document.getElementById('mgRoot')) return;
    document.documentElement.classList.add('dark');
    document.documentElement.classList.remove('mg-preboot');
    document.body.classList.add('mg-active');
    if (window.self !== window.top) document.body.classList.add('mg-embedded');

    var root = el('div'); root.id = 'mgRoot';
    var body = el('div', 'mg-body');
    root.appendChild(topBar()); root.appendChild(subHeader(game.title)); root.appendChild(body);

    // Locate the original desktop layout BEFORE anything is moved out of it.
    var main = document.querySelector('main');
    var legacyTop = null;
    if (main) { legacyTop = main; while (legacyTop.parentElement && legacyTop.parentElement !== document.body) legacyTop = legacyTop.parentElement; }

    // Root must be attached first so getElementById can find relocated nodes.
    document.body.insertBefore(root, document.body.firstChild);
    try { game.build(body); } catch (err) {
      if (window.console) console.error('[game-mobile] build failed', err);
      root.remove(); document.body.classList.remove('mg-active'); return;
    }
    if (legacyTop) legacyTop.classList.add('mg-hide');
    document.querySelectorAll('body > header').forEach(function (h) { h.classList.add('mg-hide'); });

    // Set default Rs.100 bet immediately
    var bi = $('betInput') || $('betAmountInput');
    if (bi && Number(bi.value) !== 100) setBet(bi, 100);

    runSync(); setInterval(runSync, 200);
    setTimeout(function () {
      var b2 = $('betInput') || $('betAmountInput');
      if (b2 && Number(b2.value) === 1000) setBet(b2, 100);
      if (file === 'plinko') { var r12 = document.querySelector('.row-selector-btn[data-rows="12"]'); if (r12) r12.click(); }
      runSync();
      window.dispatchEvent(new Event('resize'));
      if (typeof window.__dismissPbGameSplash === 'function') {
        window.__dismissPbGameSplash(80);
      }
    }, 100);
    window.dispatchEvent(new Event('resize'));
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
