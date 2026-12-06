/* Online Ludo Simulator — app UI. Created by Plibex Mood. */
(function () {
  'use strict';
  var L = window.LudoLogic;
  var Net = window.LudoNet;

  var COLOR_HEX = { red: '#e63946', green: '#2a9d4a', yellow: '#f4b41a', blue: '#2f6fd0' };
  var COLOR_NAME = { red: 'Red', green: 'Green', yellow: 'Yellow', blue: 'Blue' };
  var CELL = 100 / 15; // percent per board cell

  // ---------- Telegram init (optional; game also runs in a plain browser) ----------
  var tg = (window.Telegram && window.Telegram.WebApp) ? window.Telegram.WebApp : null;
  var tgName = '';
  if (tg) {
    try {
      tg.ready();
      tg.expand();
      if (tg.setHeaderColor) tg.setHeaderColor('#17181c');
      if (tg.initDataUnsafe && tg.initDataUnsafe.user && tg.initDataUnsafe.user.first_name) {
        tgName = tg.initDataUnsafe.user.first_name;
      }
    } catch (e) { /* plain browser */ }
  }
  function haptic(kind) {
    try { if (tg && tg.HapticFeedback) tg.HapticFeedback.impactOccurred(kind || 'light'); } catch (e) {}
  }

  // ---------- Sound (WebAudio-synthesized, no audio files) ----------
  var soundOn = localStorage.getItem('ols_sound') !== 'off';
  var audioCtx = null;
  function ensureAudio() {
    if (!soundOn) return null;
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      return audioCtx;
    } catch (e) { return null; }
  }
  function tone(freq, dur, type, vol, delay, slideTo) {
    var ctx = ensureAudio();
    if (!ctx) return;
    try {
      var t0 = ctx.currentTime + (delay || 0);
      var osc = ctx.createOscillator();
      var gain = ctx.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(freq, t0);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
      gain.gain.setValueAtTime(vol || 0.08, t0);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      osc.connect(gain); gain.connect(ctx.destination);
      osc.start(t0); osc.stop(t0 + dur + 0.02);
    } catch (e) {}
  }
  var SFX = {
    roll: function () { for (var i = 0; i < 5; i++) tone(180 + Math.random() * 120, 0.05, 'square', 0.045, i * 0.09); },
    step: function () { tone(520, 0.05, 'sine', 0.05); },
    out: function () { tone(420, 0.12, 'sine', 0.08, 0, 760); },
    capture: function () { tone(700, 0.22, 'sawtooth', 0.06, 0, 160); },
    six: function () { tone(660, 0.09, 'sine', 0.08); tone(880, 0.14, 'sine', 0.08, 0.09); },
    home: function () { tone(587, 0.1, 'sine', 0.08); tone(880, 0.16, 'sine', 0.08, 0.1); },
    forfeit: function () { tone(300, 0.16, 'square', 0.05, 0, 180); },
    win: function () {
      [523, 659, 784, 1047].forEach(function (f, i) { tone(f, 0.22, 'triangle', 0.09, i * 0.13); });
    }
  };
  function refreshSoundButtons() {
    document.querySelectorAll('.sound-toggle').forEach(function (b) {
      b.textContent = 'Sound: ' + (soundOn ? 'On' : 'Off');
    });
  }
  document.querySelectorAll('.sound-toggle').forEach(function (b) {
    b.addEventListener('click', function () {
      soundOn = !soundOn;
      localStorage.setItem('ols_sound', soundOn ? 'on' : 'off');
      refreshSoundButtons();
      if (soundOn) SFX.step();
    });
  });
  refreshSoundButtons();

  // ---------- Identity ----------
  function getPlayerId() {
    var id = localStorage.getItem('ols_player_id');
    if (!id) {
      id = 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
      localStorage.setItem('ols_player_id', id);
    }
    return id;
  }
  var playerId = getPlayerId();

  // ---------- DOM helpers ----------
  function $(id) { return document.getElementById(id); }
  var screens = ['screen-intro', 'screen-home', 'screen-mode', 'screen-rules', 'screen-friends', 'screen-room', 'screen-game', 'screen-winner'];
  function show(id) {
    screens.forEach(function (s) { $(s).classList.toggle('hidden', s !== id); });
    window.scrollTo(0, 0);
  }
  document.querySelectorAll('[data-back]').forEach(function (btn) {
    btn.addEventListener('click', function () { show(btn.getAttribute('data-back')); });
  });

  // ---------- Intro splash (tap to skip, auto-advances) ----------
  var introTimer = null;
  function leaveIntro() {
    if (introTimer) { clearTimeout(introTimer); introTimer = null; }
    if (!$('screen-intro').classList.contains('hidden')) show('screen-home');
  }
  $('screen-intro').addEventListener('click', leaveIntro);
  introTimer = setTimeout(leaveIntro, 2100);

  // ---------- Rules screen ----------
  var rulesReturnTo = 'screen-home';
  function openRules(from) { rulesReturnTo = from; show('screen-rules'); }
  $('btn-howto-home').addEventListener('click', function () { openRules('screen-home'); });
  $('btn-howto-mode').addEventListener('click', function () { openRules('screen-mode'); });
  $('btn-rules-back').addEventListener('click', function () { show(rulesReturnTo); });

  // ---------- Mode-screen settings ----------
  var selectedCount = 4;
  var selectedColor = 'red';
  var lastGameKind = 'computer'; // 'computer' | 'local' | 'mp'
  function quickModeOn() {
    var el = $('quick-toggle');
    return !!(el && el.checked);
  }
  $('count-toggle').querySelectorAll('button').forEach(function (btn) {
    btn.addEventListener('click', function () {
      selectedCount = Number(btn.getAttribute('data-count'));
      $('count-toggle').querySelectorAll('button').forEach(function (b) {
        b.classList.toggle('sel', b === btn);
      });
    });
  });
  $('color-picker').querySelectorAll('button').forEach(function (btn) {
    btn.addEventListener('click', function () {
      selectedColor = btn.getAttribute('data-color');
      $('color-picker').querySelectorAll('button').forEach(function (b) {
        b.classList.toggle('sel', b === btn);
      });
    });
  });

  // ---------- Board construction ----------
  var boardEl = $('board');
  var tokenEls = []; // [playerIdx][tokenIdx] -> element (rebuilt per game by color order)
  var baseEls = {};       // color -> base element
  var baseLabelEls = {};  // color -> label element

  function cellPos(row, col) {
    return { left: (col + 0.5) * CELL, top: (row + 0.5) * CELL };
  }

  function buildBoard() {
    boardEl.innerHTML = '';
    baseEls = {};
    baseLabelEls = {};
    // Bases (6x6 corners) with inner white yard + player label pill
    var bases = [
      { color: 'red', row: 0, col: 0 },
      { color: 'green', row: 0, col: 9 },
      { color: 'yellow', row: 9, col: 9 },
      { color: 'blue', row: 9, col: 0 }
    ];
    bases.forEach(function (b) {
      var d = document.createElement('div');
      d.className = 'base base-' + b.color;
      d.style.left = (b.col * CELL) + '%';
      d.style.top = (b.row * CELL) + '%';
      var inner = document.createElement('div');
      inner.className = 'base-inner';
      d.appendChild(inner);
      var label = document.createElement('div');
      label.className = 'base-label';
      label.textContent = COLOR_NAME[b.color];
      d.appendChild(label);
      boardEl.appendChild(d);
      baseEls[b.color] = d;
      baseLabelEls[b.color] = label;
    });
    // Track cells
    L.TRACK.forEach(function (cell, idx) {
      var d = document.createElement('div');
      d.className = 'cell';
      d.style.left = (cell[1] * CELL) + '%';
      d.style.top = (cell[0] * CELL) + '%';
      for (var c in L.START_INDEX) {
        if (L.START_INDEX[c] === idx) d.className += ' start-' + c;
      }
      if (L.SAFE[idx]) d.textContent = '★';
      boardEl.appendChild(d);
    });
    // Home columns
    L.COLORS.forEach(function (color) {
      L.HOME_COLUMN[color].forEach(function (cell) {
        var d = document.createElement('div');
        d.className = 'cell home-' + color;
        d.style.left = (cell[1] * CELL) + '%';
        d.style.top = (cell[0] * CELL) + '%';
        boardEl.appendChild(d);
      });
    });
    // Center
    var center = document.createElement('div');
    center.className = 'center';
    boardEl.appendChild(center);
    // Base spot circles
    L.COLORS.forEach(function (color) {
      L.BASE_SPOTS[color].forEach(function (cell) {
        var s = document.createElement('div');
        s.className = 'base-spot';
        s.style.borderColor = COLOR_HEX[color];
        s.style.width = (CELL * 0.86) + '%';
        s.style.height = (CELL * 0.86) + '%';
        var p = cellPos(cell[0], cell[1]);
        s.style.left = p.left + '%';
        s.style.top = p.top + '%';
        boardEl.appendChild(s);
      });
    });
  }

  // entries: [{ color, text, active }] — sets each base's label; inactive bases grey out.
  function setBaseLabels(entries) {
    var byColor = {};
    entries.forEach(function (e) { byColor[e.color] = e; });
    L.COLORS.forEach(function (color) {
      var base = baseEls[color];
      var label = baseLabelEls[color];
      if (!base || !label) return;
      var e = byColor[color];
      if (e && e.active !== false) {
        base.classList.remove('inactive');
        label.textContent = e.text;
      } else {
        base.classList.add('inactive');
        base.classList.remove('turn');
      }
    });
  }

  function buildTokens(playerColors) {
    tokenEls = [];
    for (var p = 0; p < playerColors.length; p++) {
      tokenEls.push([]);
      for (var t = 0; t < 4; t++) {
        var el = document.createElement('div');
        el.className = 'token token-' + playerColors[p];
        el.dataset.player = p;
        el.dataset.token = t;
        el.addEventListener('click', onTokenTap);
        boardEl.appendChild(el);
        tokenEls[p].push(el);
      }
    }
  }

  // Finished-token anchor points inside the center (row, col in cell units).
  var CENTER_ANCHOR = {
    red: [7.5, 6.85], green: [6.85, 7.5], yellow: [7.5, 8.15], blue: [8.15, 7.5]
  };

  function tokenXY(color, tokenIdx, progress) {
    if (progress === L.FINISH) {
      var a = CENTER_ANCHOR[color];
      var j = (tokenIdx - 1.5) * 0.22;
      var row = a[0] + (color === 'red' || color === 'yellow' ? j : 0);
      var col = a[1] + (color === 'green' || color === 'blue' ? j : 0);
      return { left: col * CELL, top: row * CELL };
    }
    var cell = L.tokenCell(color, tokenIdx, progress);
    return cellPos(cell[0], cell[1]);
  }

  // Place all tokens from a game state. movableSet: {playerIdx: [tokenIdx]} to highlight.
  function renderTokens(state, movable) {
    // group tokens by cell to apply stacking offsets
    var groups = {};
    state.players.forEach(function (pl, p) {
      pl.tokens.forEach(function (prog, t) {
        var xy = tokenXY(pl.color, t, prog);
        var key = xy.left.toFixed(2) + ',' + xy.top.toFixed(2);
        (groups[key] = groups[key] || []).push({ p: p, t: t, xy: xy });
      });
    });
    var OFFSETS = {
      1: [[0, 0]],
      2: [[-0.19, -0.19], [0.19, 0.19]],
      3: [[-0.2, -0.2], [0.2, -0.2], [0, 0.2]],
      4: [[-0.19, -0.19], [0.19, -0.19], [-0.19, 0.19], [0.19, 0.19]]
    };
    Object.keys(groups).forEach(function (key) {
      var g = groups[key];
      var offs = OFFSETS[Math.min(g.length, 4)];
      g.forEach(function (item, i) {
        var el = tokenEls[item.p][item.t];
        if (!el) return;
        var o = offs[i % offs.length];
        el.style.left = (item.xy.left + o[1] * CELL) + '%';
        el.style.top = (item.xy.top + o[0] * CELL) + '%';
        var size = g.length > 1 ? CELL * 0.6 : CELL * 0.82;
        el.style.width = size + '%';
        el.style.height = size + '%';
        var isMovable = movable && movable.player === item.p && movable.tokens.indexOf(item.t) !== -1;
        el.classList.toggle('movable', !!isMovable);
      });
    });
  }

  // ---------- Dice ----------
  var PIPS = {
    1: [[50, 50]],
    2: [[28, 28], [72, 72]],
    3: [[28, 28], [50, 50], [72, 72]],
    4: [[28, 28], [72, 28], [28, 72], [72, 72]],
    5: [[28, 28], [72, 28], [50, 50], [28, 72], [72, 72]],
    6: [[28, 25], [72, 25], [28, 50], [72, 50], [28, 75], [72, 75]]
  };
  var diceEl = $('dice');
  function drawDice(value) {
    diceEl.innerHTML = '';
    (PIPS[value] || []).forEach(function (xy) {
      var pip = document.createElement('div');
      pip.className = 'pip';
      pip.style.left = xy[0] + '%';
      pip.style.top = xy[1] + '%';
      diceEl.appendChild(pip);
    });
  }
  function animateDice(finalValue, done) {
    var ticks = 0;
    diceEl.classList.add('rolling');
    SFX.roll();
    var iv = setInterval(function () {
      drawDice(1 + Math.floor(Math.random() * 6));
      ticks++;
      if (ticks >= 8) {
        clearInterval(iv);
        diceEl.classList.remove('rolling');
        drawDice(finalValue);
        if (finalValue === 6) SFX.six();
        if (done) done();
      }
    }, 75);
  }
  drawDice(6);

  // ---------- Shared game-screen helpers ----------
  var msgEl = $('game-message');
  var turnTextEl = $('turn-text');
  var turnDotEl = $('turn-dot');
  function setMessage(text) { msgEl.textContent = text; }
  function setTurn(color, text) {
    turnDotEl.style.background = COLOR_HEX[color];
    turnTextEl.textContent = text;
    // Dice takes the current player's colour; their base pulses.
    diceEl.style.setProperty('--dice-color', COLOR_HEX[color]);
    L.COLORS.forEach(function (c) {
      if (baseEls[c]) baseEls[c].classList.toggle('turn', c === color);
    });
  }
  function setDiceEnabled(on) { diceEl.classList.toggle('disabled', !on); }

  // Animate one token stepwise from one progress to another (visual only).
  // Leaving base (fromProg === -1) slides the token to its start square.
  function animateTokenPath(color, playerIdx, tokenIdx, fromProg, toProg, done) {
    var el = tokenEls[playerIdx][tokenIdx];
    if (!el || toProg < fromProg) {
      if (done) done();
      return;
    }
    if (fromProg === -1) {
      SFX.out();
      var xy = tokenXY(color, tokenIdx, toProg);
      el.style.left = xy.left + '%';
      el.style.top = xy.top + '%';
      if (done) setTimeout(done, 260);
      return;
    }
    if (toProg - fromProg > 6) {
      if (done) done();
      return;
    }
    var step = fromProg;
    (function next() {
      step++;
      var xy2 = tokenXY(color, tokenIdx, step);
      el.style.left = xy2.left + '%';
      el.style.top = xy2.top + '%';
      SFX.step();
      if (step < toProg) setTimeout(next, 190);
      else if (done) setTimeout(done, 190);
    })();
  }

  function describeEvent(ev, names) {
    var who = names[ev.player];
    if (ev.winner !== null && ev.winner !== undefined) return who + ' wins the game';
    if (ev.captured && ev.captured.length) return who + ' captured a token. Extra turn';
    if (ev.finishedToken) return who + ' brought a token home. Extra turn';
    if (ev.dice === 6) return who + ' rolled 6. Extra turn';
    return '';
  }

  // ---------- Winner ----------
  function launchConfetti() {
    var box = $('confetti');
    if (!box) return;
    box.innerHTML = '';
    var palette = ['#e63946', '#2a9d4a', '#f4b41a', '#2f6fd0', '#f2f3f5'];
    for (var i = 0; i < 42; i++) {
      var piece = document.createElement('div');
      piece.className = 'confetti-piece';
      piece.style.left = (Math.random() * 100) + '%';
      piece.style.background = palette[i % palette.length];
      piece.style.animationDuration = (2.2 + Math.random() * 1.6) + 's';
      piece.style.animationDelay = (Math.random() * 0.7) + 's';
      if (i % 3 === 0) piece.style.borderRadius = '50%';
      box.appendChild(piece);
    }
    setTimeout(function () { box.innerHTML = ''; }, 4800);
  }

  function showWinner(state, names) {
    var ranks = L.rankings(state);
    var win = ranks[0];
    $('winner-name').textContent = names[win.player];
    $('winner-dot').style.background = COLOR_HEX[win.color];
    var ul = $('winner-ranks');
    ul.innerHTML = '';
    ranks.forEach(function (r, i) {
      var li = document.createElement('li');
      var dot = document.createElement('span');
      dot.className = 'turn-dot';
      dot.style.background = COLOR_HEX[r.color];
      li.appendChild(dot);
      var name = document.createElement('span');
      name.textContent = (i + 1) + '. ' + names[r.player];
      li.appendChild(name);
      var tag = document.createElement('span');
      tag.className = 'tag';
      tag.textContent = r.finished + ' / 4 home';
      li.appendChild(tag);
      ul.appendChild(li);
    });
    show('screen-winner');
    launchConfetti();
    SFX.win();
    haptic('heavy');
  }

  // ============================================================
  // Local games: vs Computer + Same-Screen pass-and-play
  // ============================================================
  var local = null; // { state, names, humans, humanIdx, mode, count, busy, timers: [] }
  var lastLocalSettings = null; // for Play Again
  function clearLocalTimers() {
    if (local) local.timers.forEach(clearTimeout);
    if (local) local.timers = [];
  }
  function later(fn, ms) {
    var id = setTimeout(fn, ms);
    if (local) local.timers.push(id);
    return id;
  }

  var OPPOSITE = { red: 'yellow', yellow: 'red', green: 'blue', blue: 'green' };
  // Active seat colours in board order. 2P = opposite corners; 3P keeps the
  // human's colour in play; 4P = everyone.
  function activeColors(count, humanColor) {
    var cols;
    if (count === 2) {
      cols = [humanColor, OPPOSITE[humanColor]];
    } else if (count === 3) {
      cols = L.COLORS.slice(0, 3);
      if (cols.indexOf(humanColor) === -1) cols[2] = humanColor;
    } else {
      cols = L.COLORS.slice();
    }
    return L.COLORS.filter(function (c) { return cols.indexOf(c) !== -1; });
  }

  // mode: 'computer' | 'local'. count: 2..4.
  function startLocalGame(mode, count) {
    stopMultiplayer();
    clearLocalTimers();
    var humanColor = mode === 'computer' ? selectedColor : 'red';
    var colors = activeColors(count, humanColor);
    var winTokens = quickModeOn() ? 1 : 4;
    var state = L.createGame(count, colors, winTokens);
    var humanIdx = colors.indexOf(humanColor);
    var names = colors.map(function (c, i) {
      if (mode === 'local') return 'Player ' + (i + 1) + ' (' + COLOR_NAME[c] + ')';
      return COLOR_NAME[c] + (i === humanIdx ? ' (You)' : ' (Computer)');
    });
    var humans = mode === 'local'
      ? colors.map(function (_, i) { return i; })
      : [humanIdx];
    buildBoard();
    buildTokens(colors);
    setBaseLabels(colors.map(function (c, i) {
      var text;
      if (mode === 'local') text = 'Player ' + (i + 1) + ' — ' + COLOR_NAME[c];
      else text = (i === humanIdx ? 'You — ' : 'Computer — ') + COLOR_NAME[c];
      return { color: c, text: text, active: true };
    }));
    local = {
      state: state,
      names: names,
      humans: humans,
      humanIdx: humanIdx,
      mode: mode,
      count: count,
      busy: false,
      timers: []
    };
    lastLocalSettings = { mode: mode, count: count };
    lastGameKind = mode;
    show('screen-game');
    renderTokens(local.state, null);
    drawDice(6);
    localTurn();
  }

  function isHumanTurn(p) {
    return local && local.humans.indexOf(p) !== -1;
  }

  function localTurn() {
    if (!local) return;
    var s = local.state;
    if (s.phase === 'over') {
      showWinner(s, local.names);
      return;
    }
    var p = s.turn;
    var color = s.players[p].color;
    var human = isHumanTurn(p);
    var turnText;
    if (human) {
      turnText = local.mode === 'local'
        ? local.names[p] + ' — your turn'
        : 'Your turn (' + COLOR_NAME[color] + ')';
    } else {
      turnText = local.names[p] + ' is playing';
    }
    setTurn(color, turnText);
    renderTokens(s, null);
    if (human) {
      setDiceEnabled(true);
      setMessage(local.mode === 'local'
        ? local.names[p] + ': tap the dice to roll'
        : 'Tap the dice to roll');
    } else {
      setDiceEnabled(false);
      setMessage(local.names[p] + ' is thinking');
      later(computerRoll, 750);
    }
  }

  function computerRoll() {
    if (!local) return;
    var s = local.state;
    var p = s.turn;
    var value = L.rollDice(s);
    animateDice(value, function () {
      if (!local) return;
      if (s.forfeit) {
        SFX.forfeit();
        setMessage(local.names[p] + ' rolled three 6s. Turn skipped');
        later(function () { L.skipTurn(s); localTurn(); }, 1100);
        return;
      }
      var movable = L.movableTokens(s, p, value);
      if (movable.length === 0) {
        setMessage(local.names[p] + ' rolled ' + value + '. No move');
        later(function () { L.skipTurn(s); localTurn(); }, 900);
        return;
      }
      var pick = L.chooseAiMove(s, p, value);
      later(function () { localDoMove(p, pick); }, 450);
    });
  }

  function localDoMove(playerIdx, tokenIdx) {
    if (!local) return;
    var s = local.state;
    var color = s.players[playerIdx].color;
    var from = s.players[playerIdx].tokens[tokenIdx];
    var to = L.moveResult(from, s.dice);
    local.busy = true;
    animateTokenPath(color, playerIdx, tokenIdx, from, to, function () {
      if (!local) return;
      var ev = L.applyMove(s, tokenIdx);
      // Captured tokens slide back to base (slower transition).
      var capturedEls = (ev.captured || []).map(function (c) { return tokenEls[c.player][c.token]; });
      capturedEls.forEach(function (el) { if (el) el.classList.add('returning'); });
      renderTokens(s, null);
      if (capturedEls.length) {
        SFX.capture();
        setTimeout(function () {
          capturedEls.forEach(function (el) { if (el) el.classList.remove('returning'); });
        }, 560);
      }
      if (ev.finishedToken) SFX.home();
      local.busy = false;
      var note = describeEvent(ev, local.names);
      if (note) setMessage(note);
      if (ev.winner !== null) {
        later(function () { showWinner(s, local.names); }, 700);
        return;
      }
      later(localTurn, ev.captured.length ? 700 : 250);
    });
  }

  // Human input (computer + local modes)
  diceEl.addEventListener('click', function () {
    if (mp.active) { mpRoll(); return; }
    if (!local || local.busy) return;
    var s = local.state;
    if (!isHumanTurn(s.turn) || s.phase !== 'roll') return;
    haptic('medium');
    setDiceEnabled(false);
    var p = s.turn;
    var value = L.rollDice(s);
    animateDice(value, function () {
      if (!local) return;
      if (s.forfeit) {
        SFX.forfeit();
        setMessage(local.names[p] + ' rolled three 6s. Turn skipped');
        later(function () { L.skipTurn(s); localTurn(); }, 1100);
        return;
      }
      var movable = L.movableTokens(s, p, value);
      if (movable.length === 0) {
        setMessage(local.names[p] + ' rolled ' + value + '. No move possible');
        later(function () { L.skipTurn(s); localTurn(); }, 1000);
        return;
      }
      renderTokens(s, { player: p, tokens: movable });
      setMessage(local.names[p] + ' rolled ' + value + '. Tap a glowing token');
    });
  });

  function onTokenTap(e) {
    var el = e.currentTarget;
    var p = Number(el.dataset.player);
    var t = Number(el.dataset.token);
    if (mp.active) { mpMove(p, t); return; }
    if (!local || local.busy) return;
    var s = local.state;
    if (!isHumanTurn(s.turn) || p !== s.turn || s.phase !== 'move') return;
    if (L.movableTokens(s, s.turn, s.dice).indexOf(t) === -1) return;
    haptic('light');
    localDoMove(s.turn, t);
  }

  // ============================================================
  // Multiplayer mode
  // ============================================================
  var mp = {
    active: false,
    code: null,
    isHost: false,
    myIndex: -1,
    names: [],
    lastState: null,
    pollTimer: null,
    busy: false
  };

  function stopMultiplayer() {
    mp.active = false;
    if (mp.pollTimer) clearInterval(mp.pollTimer);
    mp.pollTimer = null;
    mp.code = null;
    mp.lastState = null;
  }

  function myName() {
    var v = ($('input-name').value || '').trim();
    return v || tgName || 'Player';
  }

  function friendsError(text) {
    var el = $('friends-error');
    if (!text) { el.classList.add('hidden'); el.textContent = ''; return; }
    el.textContent = text;
    el.classList.remove('hidden');
  }

  $('btn-create-room').addEventListener('click', function () {
    friendsError('');
    Net.createRoom(playerId, myName()).then(function (res) {
      mp.active = true;
      mp.code = res.code;
      mp.isHost = true;
      mp.myIndex = res.playerIndex;
      show('screen-room');
      startPolling();
    }).catch(function (err) { friendsError(err.message); });
  });

  $('btn-join-room').addEventListener('click', function () {
    friendsError('');
    var code = ($('input-code').value || '').trim();
    if (!/^\d{6}$/.test(code)) { friendsError('Enter the 6-digit room code'); return; }
    Net.joinRoom(code, playerId, myName()).then(function (res) {
      mp.active = true;
      mp.code = code;
      mp.isHost = false;
      mp.myIndex = res.playerIndex;
      show('screen-room');
      startPolling();
    }).catch(function (err) { friendsError(err.message); });
  });

  $('btn-share-code').addEventListener('click', function () {
    var text = 'Join my Ludo game in Online Ludo Simulator. Room code: ' + mp.code;
    if (navigator.share) {
      navigator.share({ text: text }).catch(function () {});
    } else if (navigator.clipboard) {
      navigator.clipboard.writeText(text).then(function () {
        $('btn-share-code').textContent = 'Copied';
        setTimeout(function () { $('btn-share-code').textContent = 'Share Code'; }, 1500);
      });
    }
  });

  $('btn-start-game').addEventListener('click', function () {
    Net.startGame(mp.code, playerId).then(function () { pollOnce(); })
      .catch(function (err) { $('room-waiting').textContent = err.message; });
  });

  $('btn-leave-room').addEventListener('click', function () {
    stopMultiplayer();
    show('screen-friends');
  });

  function startPolling() {
    pollOnce();
    mp.pollTimer = setInterval(pollOnce, 1000);
  }

  function pollOnce() {
    if (!mp.active || !mp.code) return;
    Net.getState(mp.code, playerId).then(function (res) {
      if (!mp.active) return;
      mp.lastState = res;
      if (res.status === 'lobby') renderLobby(res);
      else renderMpGame(res);
    }).catch(function () {
      if (mp.active && !$('screen-game').classList.contains('hidden')) {
        setMessage('Connection problem. Retrying');
      }
    });
  }

  function renderLobby(res) {
    if ($('screen-room').classList.contains('hidden')) show('screen-room');
    $('room-code').textContent = res.code;
    var ul = $('room-players');
    ul.innerHTML = '';
    res.players.forEach(function (pl, i) {
      var li = document.createElement('li');
      var dot = document.createElement('span');
      dot.className = 'turn-dot';
      dot.style.background = COLOR_HEX[pl.color];
      li.appendChild(dot);
      var name = document.createElement('span');
      name.textContent = pl.name + (i === mp.myIndex ? ' (you)' : '');
      li.appendChild(name);
      if (pl.isHost) {
        var tag = document.createElement('span');
        tag.className = 'tag';
        tag.textContent = 'Host';
        li.appendChild(tag);
      }
      ul.appendChild(li);
    });
    var canStart = mp.isHost && res.players.length >= 2;
    $('btn-start-game').classList.toggle('hidden', !canStart);
    $('room-waiting').textContent = mp.isHost
      ? (res.players.length < 2 ? 'Waiting for friends to join' : 'Ready when you are')
      : 'Waiting for the host to start the game';
  }

  var mpPrevTokens = null;
  function renderMpGame(res) {
    var game = res.game;
    if (!game) return;
    if ($('screen-game').classList.contains('hidden') && $('screen-winner').classList.contains('hidden')) {
      buildBoard();
      buildTokens(game.players.map(function (pl) { return pl.color; }));
      mpPrevTokens = null;
      show('screen-game');
    }
    lastGameKind = 'mp';
    mp.names = res.players.map(function (pl) {
      return pl.name + ' (' + COLOR_NAME[pl.color] + ')';
    });
    setBaseLabels(res.players.map(function (pl, i) {
      return {
        color: pl.color,
        text: (i === mp.myIndex ? 'You — ' : pl.name + ' — ') + COLOR_NAME[pl.color],
        active: true
      };
    }));

    // Animate the most recent move if we can identify it.
    var movable = null;
    var myTurn = game.turn === mp.myIndex && res.status === 'playing';
    if (myTurn && game.phase === 'move' && game.dice) {
      movable = { player: mp.myIndex, tokens: L.movableTokens(game, mp.myIndex, game.dice) };
    }

    var animated = false;
    if (mpPrevTokens && res.lastMove) {
      var lm = res.lastMove;
      var prevProg = mpPrevTokens[lm.player] && mpPrevTokens[lm.player][lm.token];
      if (typeof prevProg === 'number' && prevProg !== lm.to) {
        animated = true;
        var capturedEls = (lm.captured || []).map(function (c) { return tokenEls[c.player][c.token]; });
        capturedEls.forEach(function (el) { if (el) el.classList.add('returning'); });
        renderTokens(game, movable); // set final positions first (captures slide back)
        if (capturedEls.length) {
          SFX.capture();
          setTimeout(function () {
            capturedEls.forEach(function (el) { if (el) el.classList.remove('returning'); });
          }, 560);
        }
        // rewind mover visually, then animate
        var el = tokenEls[lm.player][lm.token];
        var xy0 = tokenXY(game.players[lm.player].color, lm.token, prevProg);
        el.style.left = xy0.left + '%';
        el.style.top = xy0.top + '%';
        animateTokenPath(game.players[lm.player].color, lm.player, lm.token, prevProg, lm.to, function () {
          renderTokens(game, movable);
        });
      }
    }
    if (!animated) renderTokens(game, movable);
    mpPrevTokens = game.players.map(function (pl) { return pl.tokens.slice(); });

    if (game.dice) drawDice(game.dice);

    if (res.status === 'finished' || game.phase === 'over') {
      stopMultiplayerKeepScreen();
      showWinner(game, mp.names);
      return;
    }

    var turnPlayer = game.players[game.turn];
    setTurn(turnPlayer.color, myTurn
      ? 'Your turn (' + COLOR_NAME[turnPlayer.color] + ')'
      : mp.names[game.turn] + ' is playing');
    setDiceEnabled(myTurn && game.phase === 'roll' && !mp.busy);
    if (myTurn && game.phase === 'roll') setMessage('Tap the dice to roll');
    else if (myTurn && game.phase === 'move') setMessage(mp.names[mp.myIndex] + ' rolled ' + game.dice + '. Tap a glowing token');
    else if (res.lastRoll && res.lastRoll.noMove) {
      setMessage(mp.names[res.lastRoll.player] + ' rolled ' + res.lastRoll.value + '. No move');
    }
    else if (res.lastMove) {
      var note = describeEvent(res.lastMove, mp.names);
      setMessage(note || (mp.names[game.turn] + ' is playing'));
    }
  }

  function stopMultiplayerKeepScreen() {
    if (mp.pollTimer) clearInterval(mp.pollTimer);
    mp.pollTimer = null;
    mp.active = false;
  }

  function mpRoll() {
    if (!mp.active || mp.busy) return;
    var res = mp.lastState;
    if (!res || !res.game || res.game.turn !== mp.myIndex || res.game.phase !== 'roll') return;
    haptic('medium');
    mp.busy = true;
    setDiceEnabled(false);
    Net.rollDice(mp.code, playerId).then(function (r) {
      mp.busy = false;
      mp.lastState = r;
      if (r.game && r.game.dice) {
        animateDice(r.game.dice, function () { renderMpGame(r); });
      } else {
        renderMpGame(r);
      }
    }).catch(function (err) {
      mp.busy = false;
      setMessage(err.message);
      pollOnce();
    });
  }

  function mpMove(p, t) {
    if (!mp.active || mp.busy) return;
    var res = mp.lastState;
    if (!res || !res.game || res.game.turn !== mp.myIndex || p !== mp.myIndex || res.game.phase !== 'move') return;
    if (L.movableTokens(res.game, mp.myIndex, res.game.dice).indexOf(t) === -1) return;
    haptic('light');
    mp.busy = true;
    Net.moveToken(mp.code, playerId, t).then(function (r) {
      mp.busy = false;
      mp.lastState = r;
      renderMpGame(r);
    }).catch(function (err) {
      mp.busy = false;
      setMessage(err.message);
      pollOnce();
    });
  }

  // ---------- Navigation wiring ----------
  $('btn-play').addEventListener('click', function () { show('screen-mode'); });
  $('btn-mode-computer').addEventListener('click', function () {
    startLocalGame('computer', selectedCount);
  });
  $('btn-mode-local').addEventListener('click', function () {
    startLocalGame('local', selectedCount);
  });
  $('btn-mode-friends').addEventListener('click', function () {
    if (!$('input-name').value && tgName) $('input-name').value = tgName;
    show('screen-friends');
  });
  $('btn-quit-game').addEventListener('click', function () {
    clearLocalTimers();
    local = null;
    stopMultiplayer();
    show('screen-home');
  });
  $('btn-play-again').addEventListener('click', function () {
    if (lastGameKind === 'mp') { show('screen-friends'); }
    else if (lastLocalSettings) { startLocalGame(lastLocalSettings.mode, lastLocalSettings.count); }
    else startLocalGame('computer', selectedCount);
  });
  $('btn-winner-home').addEventListener('click', function () {
    clearLocalTimers();
    local = null;
    stopMultiplayer();
    show('screen-home');
  });

  show('screen-intro');
})();
