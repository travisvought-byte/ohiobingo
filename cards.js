// Printable large-print bingo cards (cards.html). Nothing leaves the browser; settings are kept in localStorage.
(function () {
  'use strict';
  var BC = window.BingoCards;
  var KEY = 'ohiobingo-cards-v1';
  var $ = function (id) { return document.getElementById(id); };
  var state = { code: '', count: 20, first: 1, per: 2, size: 'large', title: '' };

  function clampInt(v, lo, hi, dflt) {
    var n = parseInt(v, 10);
    if (isNaN(n)) return dflt;
    return Math.min(hi, Math.max(lo, n));
  }
  function load() {
    try {
      var s = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (s && typeof s === 'object') {
        var c = BC.normCode(s.code);
        if (c.length >= 4 && c.length <= 10) state.code = c;
        state.count = clampInt(s.count, 1, 200, state.count);
        state.first = clampInt(s.first, 1, 9999, state.first);
        if ([1, 2, 4].indexOf(Number(s.per)) >= 0) state.per = Number(s.per);
        if (s.size === 'large' || s.size === 'xl') state.size = s.size;
        if (typeof s.title === 'string') state.title = s.title.slice(0, 60);
      }
    } catch (e) { /* start fresh */ }
    if (!state.code) state.code = BC.newCode();
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* ignore */ } }

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  var STAR = '<svg class="star" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 2.5l2.9 6.1 6.6.8-4.9 4.5 1.3 6.6L12 17.2l-5.9 3.3 1.3-6.6L2.5 9.4l6.6-.8z" fill="none" stroke="#000" stroke-width="2" stroke-linejoin="round"/></svg>';

  function cardEl(num) {
    var cells = BC.makeCard(state.code, num);
    var art = el('article', 'bcard');
    art.setAttribute('aria-label', 'Bingo card ' + num);
    if (state.title) art.appendChild(el('p', 'bc-title', state.title));
    var t = el('table', 'bc-grid');
    var cap = el('caption', 'sr', 'Card ' + num + ', game code ' + state.code + '. Columns B, I, N, G, O. The middle square is free.');
    t.appendChild(cap);
    var thead = el('thead'), hr = el('tr');
    BC.LETTERS.forEach(function (L) { var th = el('th', null, L); th.scope = 'col'; hr.appendChild(th); });
    thead.appendChild(hr); t.appendChild(thead);
    var tb = el('tbody');
    for (var r = 0; r < 5; r++) {
      var tr = el('tr');
      for (var c = 0; c < 5; c++) {
        var n = cells[r * 5 + c];
        var td = el('td');
        if (n === 0) { td.className = 'free'; td.innerHTML = STAR + '<span>FREE</span>'; }
        else td.textContent = String(n);
        tr.appendChild(td);
      }
      tb.appendChild(tr);
    }
    t.appendChild(tb);
    art.appendChild(t);
    art.appendChild(el('p', 'bc-foot', 'Card ' + num + ' · Game code ' + state.code));
    return art;
  }

  function renderCards() {
    var box = $('sheets');
    box.innerHTML = '';
    var last = state.first + state.count - 1;
    var sheet = null;
    for (var n = state.first, i = 0; n <= last; n++, i++) {
      if (i % state.per === 0) {
        sheet = el('div', 'sheet cardsheet per-' + state.per + ' size-' + state.size);
        sheet.setAttribute('role', 'group');
        sheet.setAttribute('aria-label', 'Page ' + (Math.floor(i / state.per) + 1));
        box.appendChild(sheet);
      }
      var slot = el('div', 'slot');
      slot.appendChild(cardEl(n));
      sheet.appendChild(slot);
    }
    var pages = Math.ceil(state.count / state.per);
    $('summary').textContent = state.count + (state.count === 1 ? ' card' : ' cards') + ' on ' + pages + (pages === 1 ? ' page' : ' pages') +
      ': card ' + state.first + (state.count > 1 ? ' to ' + last : '') + ', game code ' + state.code + '.';
  }

  function sheetHead(box, title) {
    box.appendChild(el('h3', 'ps-title', title));
    var meta = el('p', 'ps-meta');
    meta.textContent = (state.title ? state.title + ' · ' : '') + 'Game code ' + state.code + ' · Date ________  Game ____  Pattern ______________';
    box.appendChild(meta);
  }

  function renderCallSheet() {
    var box = $('callsheet');
    box.innerHTML = '';
    sheetHead(box, "Caller's sheet: cross off each number as you call it");
    var t = el('table', 'ps-grid calls');
    t.appendChild(el('caption', 'sr', 'All 75 numbers, by column'));
    var thead = el('thead'), hr = el('tr');
    BC.LETTERS.forEach(function (L) { var th = el('th', null, L); th.scope = 'col'; hr.appendChild(th); });
    thead.appendChild(hr); t.appendChild(thead);
    var tb = el('tbody');
    for (var r = 0; r < 15; r++) {
      var tr = el('tr');
      for (var c = 0; c < 5; c++) tr.appendChild(el('td', null, String(c * 15 + r + 1)));
      tb.appendChild(tr);
    }
    t.appendChild(tb);
    box.appendChild(t);
  }

  function renderOrderSheet() {
    var box = $('ordersheet');
    box.innerHTML = '';
    sheetHead(box, 'Numbers called, in order');
    var ol = el('ol', 'ps-order');
    ol.setAttribute('aria-label', '75 blank boxes for writing each call in order');
    for (var i = 1; i <= 75; i++) {
      var li = el('li');
      li.appendChild(el('span', 'ord', String(i)));
      ol.appendChild(li);
    }
    box.appendChild(ol);
  }

  function renderAll() { renderCards(); renderCallSheet(); renderOrderSheet(); }

  var pending = null;
  function later() { clearTimeout(pending); pending = setTimeout(renderAll, 250); }

  function readForm() {
    state.title = $('c-title').value.slice(0, 60);
    state.count = clampInt($('c-count').value, 1, 200, state.count);
    state.first = clampInt($('c-first').value, 1, 9999, state.first);
    if (state.first + state.count - 1 > 9999) state.count = 9999 - state.first + 1;
    var per = document.querySelector('input[name=per]:checked');
    if (per) state.per = Number(per.value);
    var size = document.querySelector('input[name=size]:checked');
    if (size) state.size = size.value;
    var code = BC.normCode($('c-code').value);
    var err = $('c-codeerr'), codeField = $('c-code');
    if (code.length >= 4 && code.length <= 10) {
      state.code = code; err.textContent = ''; codeField.removeAttribute('aria-invalid');
    } else {
      err.textContent = 'A game code is 4 to 10 letters or numbers. Still using ' + state.code + '.';
      codeField.setAttribute('aria-invalid', 'true');
    }
    save();
  }
  function fillForm() {
    $('c-title').value = state.title;
    $('c-count').value = state.count;
    $('c-first').value = state.first;
    $('c-code').value = state.code;
    var per = document.querySelector('input[name=per][value="' + state.per + '"]'); if (per) per.checked = true;
    var size = document.querySelector('input[name=size][value="' + state.size + '"]'); if (size) size.checked = true;
  }

  function printPart(part) {
    readForm(); clearTimeout(pending); renderAll();
    document.body.setAttribute('data-print', part);
    window.print();
  }
  window.addEventListener('afterprint', function () { document.body.removeAttribute('data-print'); });

  load();
  fillForm();
  renderAll();
  var form = $('makecards');
  form.addEventListener('input', function () { readForm(); later(); });
  form.addEventListener('change', function (e) {
    readForm();
    if (e.target.type === 'number') fillForm(); // show the clamped value
    later();
  });
  form.addEventListener('submit', function (e) { e.preventDefault(); });
  $('c-newcode').addEventListener('click', function () {
    state.code = BC.newCode();
    $('c-code').value = state.code;
    readForm(); renderAll();
    $('c-codeerr').textContent = 'New game code: ' + state.code + '. Cards printed with the old code still work with the old code.';
  });
  $('p-cards').addEventListener('click', function () { printPart('cards'); });
  $('p-callsheet').addEventListener('click', function () { printPart('callsheet'); });
  $('p-order').addEventListener('click', function () { printPart('order'); });

  window.__bingoCards = { state: state, renderAll: renderAll };
})();
