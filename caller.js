// Free bingo caller (caller.html). Everything stays in this browser; the game is kept in localStorage.
(function () {
  'use strict';
  var BC = window.BingoCards;
  var KEY = 'ohiobingo-caller-v1';
  var $ = function (id) { return document.getElementById(id); };

  var state = { called: [], pattern: 'line', speed: 12, voice: true, twice: true, rate: 0.85, voiceName: '', code: '' };
  var running = false, timer = null;
  var hasSpeech = 'speechSynthesis' in window && typeof window.SpeechSynthesisUtterance === 'function';
  var utterances = []; // kept so some browsers don't drop queued speech

  function load() {
    try {
      var s = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (s && typeof s === 'object') {
        if (Array.isArray(s.called)) {
          var seen = {};
          state.called = s.called.filter(function (n) {
            n = Number(n);
            if (!(n >= 1 && n <= 75) || n % 1 || seen[n]) return false;
            seen[n] = true; return true;
          }).map(Number);
        }
        if (typeof s.pattern === 'string') state.pattern = BC.patternById(s.pattern).id;
        if (s.speed >= 5 && s.speed <= 30) state.speed = Number(s.speed);
        if (typeof s.voice === 'boolean') state.voice = s.voice;
        if (typeof s.twice === 'boolean') state.twice = s.twice;
        if (s.rate >= 0.6 && s.rate <= 1.2) state.rate = Number(s.rate);
        if (typeof s.voiceName === 'string') state.voiceName = s.voiceName;
        if (typeof s.code === 'string') state.code = BC.normCode(s.code).slice(0, 12);
      }
    } catch (e) { /* private mode or bad data: start fresh */ }
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* storage full or blocked */ }
  }

  function remaining() {
    var used = {};
    state.called.forEach(function (n) { used[n] = true; });
    var out = [];
    for (var n = 1; n <= 75; n++) if (!used[n]) out.push(n);
    return out;
  }

  // ----- speech -----
  function pickVoice() {
    if (!hasSpeech || !state.voiceName) return null;
    var vs = window.speechSynthesis.getVoices();
    for (var i = 0; i < vs.length; i++) if (vs[i].name === state.voiceName) return vs[i];
    return null;
  }
  function speakParts(parts) {
    if (!hasSpeech) return;
    var synth = window.speechSynthesis;
    synth.cancel();
    utterances = [];
    var v = pickVoice();
    parts.forEach(function (text) {
      var u = new window.SpeechSynthesisUtterance(text);
      u.rate = state.rate;
      if (v) { u.voice = v; u.lang = v.lang; } else { u.lang = document.documentElement.lang || 'en-US'; }
      utterances.push(u);
      synth.speak(u);
    });
  }
  function spoken(n) { return BC.letterFor(n) + ', ' + n + '.'; }
  function sayCall(n) {
    if (!state.voice) return;
    speakParts(state.twice ? [spoken(n), spoken(n)] : [spoken(n)]);
  }
  function fillVoices() {
    if (!hasSpeech) return;
    var sel = $('voicepick');
    var vs = window.speechSynthesis.getVoices().slice();
    var lang = (navigator.language || 'en').slice(0, 2).toLowerCase();
    vs.sort(function (a, b) {
      var ae = a.lang.slice(0, 2).toLowerCase() === lang ? 0 : 1, be = b.lang.slice(0, 2).toLowerCase() === lang ? 0 : 1;
      return ae - be || a.name.localeCompare(b.name);
    });
    var keep = state.voiceName;
    sel.length = 1;
    vs.forEach(function (v) {
      var o = document.createElement('option');
      o.value = v.name; o.textContent = v.name + ' (' + v.lang + ')';
      sel.appendChild(o);
    });
    sel.value = keep;
    if (sel.value !== keep) sel.value = '';
  }

  // ----- drawing -----
  function render() {
    var last = state.called[state.called.length - 1];
    var now = $('now');
    if (last) {
      now.innerHTML = '';
      var l = document.createElement('span'); l.className = 'nl'; l.textContent = BC.letterFor(last);
      var n = document.createElement('span'); n.className = 'nn'; n.textContent = String(last);
      now.appendChild(l); now.appendChild(document.createTextNode(' ')); now.appendChild(n);
      now.classList.remove('idle');
    } else {
      now.textContent = state.called.length === 0 ? 'Ready' : '';
      now.classList.add('idle');
    }
    var c = state.called.length;
    $('count').textContent = c === 75 ? 'All 75 called' : c + ' of 75 called';
    $('nowpattern').textContent = 'Pattern: ' + BC.patternById(state.pattern).name;

    var prev = $('prev');
    prev.innerHTML = '';
    var before = state.called.slice(-6, -1).reverse();
    if (!before.length) {
      var li0 = document.createElement('li'); li0.className = 'none'; li0.textContent = 'None yet';
      prev.appendChild(li0);
    }
    before.forEach(function (x) {
      var li = document.createElement('li');
      li.className = 'pball col-' + BC.letterFor(x).toLowerCase();
      li.textContent = BC.callText(x);
      prev.appendChild(li);
    });

    var calledSet = {};
    state.called.forEach(function (x) { calledSet[x] = true; });
    var tds = document.querySelectorAll('#board td');
    for (var i = 0; i < tds.length; i++) {
      var num = Number(tds[i].getAttribute('data-n'));
      var on = !!calledSet[num];
      tds[i].classList.toggle('on', on);
      tds[i].classList.toggle('newest', num === last);
      tds[i].lastChild.textContent = on ? ' called' : '';
    }

    var run = $('run');
    run.textContent = running ? 'Pause' : (c > 0 && c < 75 ? 'Keep calling' : 'Start calling');
    run.classList.toggle('pause', running);
    $('next').disabled = c >= 75;
    run.disabled = c >= 75;
    $('undo').disabled = c === 0;
  }

  function buildBoard() {
    var tb = document.querySelector('#board tbody');
    for (var r = 0; r < 5; r++) {
      var tr = document.createElement('tr');
      var th = document.createElement('th');
      th.scope = 'row'; th.textContent = BC.LETTERS[r]; th.className = 'col-' + BC.LETTERS[r].toLowerCase();
      tr.appendChild(th);
      for (var k = 1; k <= 15; k++) {
        var n = r * 15 + k;
        var td = document.createElement('td');
        td.setAttribute('data-n', n);
        var s = document.createElement('span'); s.textContent = String(n);
        var sr = document.createElement('span'); sr.className = 'sr';
        td.appendChild(s); td.appendChild(sr);
        tr.appendChild(td);
      }
      tb.appendChild(tr);
    }
  }

  function status(msg) { $('status').textContent = msg; }

  // ----- calling -----
  function callNext() {
    var left = remaining();
    if (!left.length) { stop(); status('All 75 numbers have been called.'); return; }
    var n = left[BC.randomInt(left.length)];
    state.called.push(n);
    save();
    $('live').textContent = BC.callText(n);
    sayCall(n);
    if (state.called.length === 75) { stop(); status('That was the last ball. All 75 numbers have been called.'); }
    render();
    refreshCheck();
  }
  function schedule() {
    clearTimeout(timer);
    if (running) timer = setTimeout(function () { callNext(); schedule(); }, state.speed * 1000);
  }
  function start() {
    if (state.called.length >= 75) return;
    running = true;
    status('Calling a ball every ' + state.speed + ' seconds. Press Pause or the P key to stop.');
    callNext();
    schedule();
    render();
  }
  function stop() {
    running = false;
    clearTimeout(timer);
    render();
  }
  function toggle() {
    if (running) { stop(); status('Paused. Press Keep calling or the P key to go on.'); }
    else start();
  }
  function manualNext() {
    callNext();
    if (running) schedule();
  }
  function undo() {
    if (!state.called.length) return;
    var wasRunning = running;
    stop();
    var n = state.called.pop();
    save();
    if (hasSpeech) window.speechSynthesis.cancel();
    status(BC.callText(n) + ' was put back.' + (wasRunning ? ' Calling is paused.' : ''));
    $('live').textContent = '';
    render();
    refreshCheck();
  }
  function askNew() {
    var box = $('confirm');
    box.hidden = false;
    box.focus();
  }
  function closeConfirm() {
    $('confirm').hidden = true;
    $('newgame').focus();
  }
  function newGame() {
    stop();
    state.called = [];
    save();
    if (hasSpeech) window.speechSynthesis.cancel();
    $('live').textContent = '';
    $('checkresult').innerHTML = '';
    lastCheck = null;
    $('confirm').hidden = true;
    status('New game. The board is clear.');
    render();
    $('run').focus();
  }

  // ----- patterns -----
  function patternPic(el, p, cardCells, marked) {
    el.innerHTML = '';
    var need = {};
    p.show.forEach(function (i) { need[i] = true; });
    for (var i = 0; i < 25; i++) {
      var s = document.createElement('span');
      if (need[i]) s.className = 'need';
      if (i === 12) s.classList.add('free');
      el.appendChild(s);
    }
    el.setAttribute('aria-label', 'Picture of the pattern ' + p.name + ': ' + p.say);
  }
  function setupPatterns() {
    var sel = $('pattern');
    BC.PATTERNS.forEach(function (p) {
      var o = document.createElement('option'); o.value = p.id; o.textContent = p.name; sel.appendChild(o);
    });
    sel.value = state.pattern;
    function show() {
      var p = BC.patternById(sel.value);
      state.pattern = p.id; save();
      $('patsay').textContent = p.say + (p.alts.length > 1 ? ' The picture shows one way to make it.' : '');
      patternPic($('patpic'), p);
      render();
      refreshCheck();
    }
    sel.addEventListener('change', show);
    show();
  }

  // ----- card checker -----
  var lastCheck = null; // { cells, label }
  function showCheck(cells, label) {
    lastCheck = { cells: cells, label: label };
    var res = BC.checkCard(cells, state.called, state.pattern);
    var box = $('checkresult');
    box.innerHTML = '';

    var verdict = document.createElement('p');
    verdict.className = 'verdict ' + (res.complete ? 'yes' : 'no');
    var icon = res.complete
      ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M4 12l5 5L20 6"/></svg>'
      : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="9"/><path d="M12 7v6M12 17h0"/></svg>';
    var text = document.createElement('span');
    if (res.complete) {
      text.textContent = 'Bingo! ' + label + ' has ' + res.pattern.name + '.';
    } else if (state.called.length === 0) {
      text.textContent = 'No numbers have been called yet.';
    } else {
      text.textContent = 'Not yet. ' + label + ' still needs ' + res.missing.length + ' for ' + res.pattern.name + ': ' +
        res.missing.filter(Boolean).map(BC.callText).join(', ') + '.';
    }
    verdict.innerHTML = icon;
    verdict.appendChild(text);
    box.appendChild(verdict);

    var t = document.createElement('table');
    t.className = 'minicard';
    var cap = document.createElement('caption');
    cap.textContent = label + '. Numbers already called are filled in' + (res.complete ? '; the winning squares have a thick ring.' : '.');
    t.appendChild(cap);
    var thead = document.createElement('thead'), hr = document.createElement('tr');
    BC.LETTERS.forEach(function (L) { var th = document.createElement('th'); th.scope = 'col'; th.textContent = L; hr.appendChild(th); });
    thead.appendChild(hr); t.appendChild(thead);
    var tb = document.createElement('tbody');
    var win = {};
    if (res.complete) res.alt.forEach(function (i) { win[i] = true; });
    for (var r = 0; r < 5; r++) {
      var tr = document.createElement('tr');
      for (var c = 0; c < 5; c++) {
        var i = r * 5 + c, n = cells[i];
        var td = document.createElement('td');
        if (n === 0) { td.className = 'free on'; td.textContent = 'FREE'; }
        else {
          td.textContent = String(n);
          if (res.marked[i]) { td.classList.add('on'); var sr = document.createElement('span'); sr.className = 'sr'; sr.textContent = ' called'; td.appendChild(sr); }
        }
        if (win[i]) td.classList.add('win');
        tr.appendChild(td);
      }
      tb.appendChild(tr);
    }
    t.appendChild(tb);
    box.appendChild(t);

    var list = document.createElement('p');
    list.textContent = res.onCard.length
      ? 'Called numbers on this card (' + res.onCard.length + '): ' + res.onCard.map(BC.callText).join(', ') + '.'
      : 'None of the numbers called so far are on this card.';
    box.appendChild(list);
  }
  function refreshCheck() { if (lastCheck) showCheck(lastCheck.cells, lastCheck.label); }
  function checkError(msg, field) {
    lastCheck = null;
    var box = $('checkresult');
    box.innerHTML = '';
    var p = document.createElement('p'); p.className = 'verdict err'; p.textContent = msg;
    box.appendChild(p);
    if (field) { field.setAttribute('aria-invalid', 'true'); field.focus(); }
  }

  function setupChecker() {
    var code = $('ck-code'), num = $('ck-num'), nums = $('ck-nums');
    code.value = state.code;
    [code, num, nums].forEach(function (f) { f.addEventListener('input', function () { f.removeAttribute('aria-invalid'); }); });
    $('checkcode').addEventListener('submit', function (e) {
      e.preventDefault();
      var c = BC.normCode(code.value);
      var n = parseInt(num.value, 10);
      if (c.length < 4) return checkError('Type the game code printed at the bottom of the card.', code);
      if (!(n >= 1 && n <= 9999)) return checkError('Type the card number printed at the bottom of the card.', num);
      state.code = c; save();
      code.value = c;
      showCheck(BC.makeCard(c, n), 'Card ' + n + ' (game code ' + c + ')');
    });
    $('checknums').addEventListener('submit', function (e) {
      e.preventDefault();
      var r = BC.cellsFromNumbers(nums.value);
      if (r.error) return checkError(r.error, nums);
      showCheck(r.cells, 'This card');
    });
  }

  // ----- settings -----
  function setupSettings() {
    var speed = $('speed'), rate = $('rate');
    speed.value = state.speed; $('speedout').textContent = state.speed;
    speed.addEventListener('input', function () {
      state.speed = Number(speed.value); $('speedout').textContent = state.speed; save();
      speed.setAttribute('aria-valuetext', state.speed + ' seconds');
      if (running) schedule();
    });
    speed.setAttribute('aria-valuetext', state.speed + ' seconds');

    function rateWord(v) { return v < 0.8 ? 'Slow' : v < 0.95 ? 'Slower' : v < 1.05 ? 'Normal' : 'Faster'; }
    rate.value = state.rate; $('rateout').textContent = rateWord(state.rate);
    rate.setAttribute('aria-valuetext', rateWord(state.rate));
    rate.addEventListener('input', function () {
      state.rate = Number(rate.value); save();
      $('rateout').textContent = rateWord(state.rate);
      rate.setAttribute('aria-valuetext', rateWord(state.rate));
    });

    var voice = $('voice'), twice = $('twice'), pick = $('voicepick');
    voice.checked = state.voice; twice.checked = state.twice;
    voice.addEventListener('change', function () { state.voice = voice.checked; save(); if (!voice.checked && hasSpeech) window.speechSynthesis.cancel(); });
    twice.addEventListener('change', function () { state.twice = twice.checked; save(); });
    pick.addEventListener('change', function () { state.voiceName = pick.value; save(); });
    $('testvoice').addEventListener('click', function () { speakParts(state.twice ? [spoken(7), spoken(7)] : [spoken(7)]); });

    if (!hasSpeech) {
      $('nospeech').hidden = false;
      [voice, twice, pick, rate, $('testvoice')].forEach(function (el) { el.disabled = true; });
    } else {
      fillVoices();
      if (typeof window.speechSynthesis.addEventListener === 'function') window.speechSynthesis.addEventListener('voiceschanged', fillVoices);
      else window.speechSynthesis.onvoiceschanged = fillVoices;
    }
  }

  function setupFullscreen() {
    var panel = $('nowpanel'), btn = $('full');
    if (!panel.requestFullscreen || !document.exitFullscreen) return;
    btn.hidden = false;
    btn.addEventListener('click', function () {
      if (document.fullscreenElement) document.exitFullscreen();
      else panel.requestFullscreen().catch(function () { status('This browser would not go full screen.'); });
    });
    document.addEventListener('fullscreenchange', function () {
      btn.textContent = document.fullscreenElement ? 'Leave full screen' : 'Full screen';
    });
  }

  function setupKeys() {
    document.addEventListener('keydown', function (e) {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      var t = e.target, tag = t && t.tagName ? t.tagName.toLowerCase() : '';
      var typing = tag === 'input' || tag === 'textarea' || tag === 'select' || (t && t.isContentEditable);
      if (typing) return;
      if (e.key === ' ' || e.key === 'Spacebar') {
        if (tag === 'button' || tag === 'a' || tag === 'summary') return; // let Space press the focused control
        e.preventDefault();
        if (state.called.length < 75) manualNext();
      } else if (e.key === 'p' || e.key === 'P') {
        e.preventDefault();
        toggle();
      }
    });
  }

  load();
  buildBoard();
  setupSettings();
  setupPatterns();
  setupChecker();
  setupFullscreen();
  setupKeys();
  $('run').addEventListener('click', toggle);
  $('next').addEventListener('click', manualNext);
  $('undo').addEventListener('click', undo);
  $('newgame').addEventListener('click', askNew);
  $('confirm-yes').addEventListener('click', newGame);
  $('confirm-no').addEventListener('click', closeConfirm);
  $('confirm').addEventListener('keydown', function (e) { if (e.key === 'Escape') closeConfirm(); });
  render();
  if (state.called.length) status('Picked up your game where you left off: ' + state.called.length + ' called. Press Keep calling to go on.');

  // For tests only.
  window.__bingoCaller = { state: state, callNext: callNext, newGame: newGame, undo: undo, stop: stop };
})();
