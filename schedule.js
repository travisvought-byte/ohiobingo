/* Ohio Bingo: session schedule and game program builder. Runs entirely in the browser; data is kept in localStorage ("ob-schedule") and never sent anywhere. */
(function () {
  'use strict';

  var KEY = 'ob-schedule';
  var PRIZE_LIMIT = 6000;
  var SESSION_MAX = 300; /* minutes */
  var DAYS = [['Sun', 'Sunday'], ['Mon', 'Monday'], ['Tue', 'Tuesday'], ['Wed', 'Wednesday'], ['Thu', 'Thursday'], ['Fri', 'Friday'], ['Sat', 'Saturday']];
  var PATTERNS = ['Single line', 'Double line', 'Four corners', 'Postage stamp', 'Small picture frame', 'Large picture frame', 'Letter X', 'Letter T', 'Kite', 'Crazy L', 'Coverall/Blackout', 'Hard way bingo', 'Wild number', 'U-pick-em', 'Progressive jackpot', 'Special', 'Other'];
  var TYPES = [['regular', 'Regular'], ['special', 'Special'], ['jackpot', 'Jackpot']];

  var ICON = {
    warn: '<svg viewBox="0 0 24 24" fill="none" stroke="#8f1d1d" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18h.01"/></svg>',
    ok: '<svg viewBox="0 0 24 24" fill="none" stroke="#1d6b38" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="9"/><path d="M8 12.5l3 3 5-6"/></svg>',
    tip: '<svg viewBox="0 0 24 24" fill="none" stroke="#7a5a12" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5h.01"/></svg>',
    up: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M12 19V5M5 12l7-7 7 7"/></svg>',
    down: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M12 5v14M5 12l7 7 7-7"/></svg>',
    del: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg>'
  };
  var FLAGWORD = { warn: 'Check this:', ok: 'OK:', tip: 'Note:' };

  function orc(sec, sub) {
    return '<a href="https://codes.ohio.gov/ohio-revised-code/section-' + sec + '">ORC ' + sec + (sub || '') + '</a>';
  }

  /* ---------- defaults ---------- */
  function defaultSession() {
    return { name: 'Friday Night Bingo', org: '', date: 'Friday', doors: '17:00', eb: '18:30', main: '19:00', ebCount: '5', perGame: '4', longGame: '8', breakAfter: '12', breakMin: '15' };
  }
  function g(name, pattern, paper, prize, type) { return { name: name, pattern: pattern, paper: paper, prize: String(prize), type: type }; }
  function defaultGames() {
    var eb = 'Early-bird sheet', reg = 'Regular pack', sp = 'Special sheet';
    return [
      g('', 'Single line', eb, 50, 'regular'),
      g('', 'Four corners', eb, 50, 'regular'),
      g('', 'Small picture frame', eb, 50, 'regular'),
      g('', 'Letter X', eb, 50, 'regular'),
      g('', 'Double line', eb, 50, 'regular'),
      g('', 'Single line', reg, 100, 'regular'),
      g('', 'Double line', reg, 100, 'regular'),
      g('', 'Four corners', reg, 100, 'regular'),
      g('', 'Postage stamp', reg, 100, 'regular'),
      g('', 'Letter T', reg, 100, 'regular'),
      g('', 'Kite', reg, 100, 'regular'),
      g('', 'Crazy L', reg, 100, 'regular'),
      g('', 'Small picture frame', reg, 100, 'regular'),
      g('', 'Wild number', reg, 100, 'regular'),
      g('First special', 'Hard way bingo', sp, 250, 'special'),
      g('', 'Letter X', reg, 100, 'regular'),
      g('', 'U-pick-em', reg, 100, 'regular'),
      g('', 'Large picture frame', reg, 100, 'regular'),
      g('', 'Single line', reg, 100, 'regular'),
      g('', 'Double line', reg, 100, 'regular'),
      g('Second special', 'Large picture frame', sp, 250, 'special'),
      g('', 'Four corners', reg, 100, 'regular'),
      g('', 'Postage stamp', reg, 100, 'regular'),
      g('', 'Kite', reg, 100, 'regular'),
      g('Coverall jackpot', 'Coverall/Blackout', 'Jackpot sheet', 1000, 'jackpot')
    ];
  }
  function defaultWeek() {
    return [
      { day: 'Tue', start: '18:30', end: '21:30', premises: 'Main hall', org: 'Our organization' },
      { day: 'Fri', start: '18:30', end: '21:30', premises: 'Main hall', org: 'Our organization' }
    ];
  }

  /* ---------- state ---------- */
  var state = load() || { s: defaultSession(), games: defaultGames(), week: defaultWeek() };
  if (!state.s) { state.s = defaultSession(); }
  if (!Array.isArray(state.games)) { state.games = defaultGames(); }
  if (!Array.isArray(state.week)) { state.week = defaultWeek(); }

  function load() {
    try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { return null; }
  }
  var saveTimer = null;
  function save() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(function () {
      try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* storage blocked: tool still works */ }
    }, 250);
  }

  /* ---------- helpers ---------- */
  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function num(v, def) {
    if (v === '' || v == null) { return def; }
    var n = Number(v);
    return isFinite(n) ? n : def;
  }
  function toMin(t) {
    var m = /^(\d{1,2}):(\d{2})/.exec(String(t || ''));
    if (!m) { return null; }
    var h = +m[1], mi = +m[2];
    if (h > 23 || mi > 59) { return null; }
    return h * 60 + mi;
  }
  function fmt(m) {
    if (m == null) { return ''; }
    var d = Math.floor(m / 1440);
    var x = ((m % 1440) + 1440) % 1440;
    var h = Math.floor(x / 60), mi = x % 60;
    var s = (h % 12 || 12) + ':' + (mi < 10 ? '0' : '') + mi + ' ' + (h < 12 ? 'a.m.' : 'p.m.');
    return d > 0 ? s + ' (next day)' : s;
  }
  function dur(m) {
    var h = Math.floor(m / 60), mi = Math.round(m % 60);
    if (!h) { return mi + ' min'; }
    return h + ' h' + (mi ? ' ' + mi + ' min' : '');
  }
  function money(n) {
    return '$' + Number(n).toLocaleString('en-US', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 });
  }
  function typeLabel(t) {
    for (var i = 0; i < TYPES.length; i++) { if (TYPES[i][0] === t) { return TYPES[i][1]; } }
    return 'Regular';
  }
  function dayName(code) {
    for (var i = 0; i < DAYS.length; i++) { if (DAYS[i][0] === code) { return DAYS[i][1]; } }
    return code;
  }
  function flagsHtml(list) {
    return list.map(function (f) {
      return '<li class="' + f[0] + '">' + ICON[f[0]] + '<span><strong>' + FLAGWORD[f[0]] + '</strong> ' + f[1] + '</span></li>';
    }).join('');
  }
  /* overlap of [a, b) with 2 a.m. to 10 a.m. on any day */
  function hitsClosedHours(a, b) {
    for (var k = -1; k <= 2; k++) {
      var w1 = 120 + 1440 * k, w2 = 600 + 1440 * k;
      if (a < w2 && b > w1) { return true; }
    }
    return false;
  }
  function csvCell(v) {
    var s = String(v == null ? '' : v);
    if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) { s = "'" + s; }
    return '"' + s.replace(/"/g, '""') + '"';
  }
  function csv(rows) { return '﻿' + rows.map(function (r) { return r.map(csvCell).join(','); }).join('\r\n') + '\r\n'; }
  function download(name, blob) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
  }
  function slug(s) {
    return String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'bingo';
  }
  function wordDoc(title, body) {
    return '<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">' +
      '<head><meta charset="utf-8"><meta name="ProgId" content="Word.Document"><title>' + esc(title) + '</title>' +
      '<!--[if gte mso 9]><xml><w:WordDocument><w:View>Print</w:View><w:Zoom>100</w:Zoom><w:DoNotOptimizeForBrowser/></w:WordDocument></xml><![endif]-->' +
      '<style>@page WordSection1{size:8.5in 11.0in;margin:0.75in 0.75in 0.75in 0.75in;} div.WordSection1{page:WordSection1;}' +
      'body{font-family:Arial,Helvetica,sans-serif;font-size:11pt;} h3{font-size:16pt;margin:0 0 6pt;} p{margin:0 0 8pt;} ' +
      'table{border-collapse:collapse;width:100%;} th,td{border:1px solid #777777;padding:3pt 5pt;vertical-align:top;font-size:10pt;text-align:left;} thead th{background:#eeeeee;} ' +
      '.amt{text-align:right;} tr.total td{font-weight:bold;} .sr{display:none;} .breakrow td{background:#f1eee6;font-style:italic;}</style></head>' +
      '<body><div class="WordSection1">' + body + '</div></body></html>';
  }

  /* ---------- Part A: compute ---------- */
  function computeA() {
    var s = state.s, games = state.games, n = games.length;
    var flags = [];
    var eb = toMin(s.eb), main = toMin(s.main), doors = toMin(s.doors);
    var noTimes = eb == null && main == null;
    if (main == null) { main = eb != null ? eb : 1140; }
    if (eb == null) { eb = main; }
    var ebCount = Math.max(0, Math.min(n, Math.floor(num(s.ebCount, 0))));
    var per = Math.max(1, num(s.perGame, 4));
    var longG = Math.max(1, num(s.longGame, per));
    var breakAfter = Math.max(0, Math.floor(num(s.breakAfter, 0)));
    var breakMin = Math.max(0, num(s.breakMin, 0));

    var t = ebCount > 0 ? eb : main;
    var rows = [];
    var total = 0;
    var ebEnd = null;
    for (var i = 0; i < n; i++) {
      var gm = games[i];
      if (i === ebCount && ebCount > 0) { ebEnd = t; if (main > t) { t = main; } }
      var long = gm.pattern === 'Coverall/Blackout' || gm.type === 'jackpot';
      var d = long ? longG : per;
      var prize = Math.max(0, num(gm.prize, 0));
      total += prize;
      rows.push({ kind: 'game', i: i, g: gm, start: t, end: t + d, prize: prize, eb: i < ebCount });
      t += d;
      if (breakAfter > 0 && breakMin > 0 && i + 1 === breakAfter && i < n - 1) {
        rows.push({ kind: 'break', start: t, end: t + breakMin, minutes: breakMin });
        t += breakMin;
      }
    }
    if (ebCount > 0 && ebCount === n) { ebEnd = t; }
    var first = n ? rows[0].start : null;
    var last = n ? t : null;
    var length = n ? last - first : 0;

    if (noTimes) { flags.push(['tip', 'Enter your start times. Until then the times shown assume a 7:00 p.m. start.']); }
    if (!n) { flags.push(['tip', 'Add at least one game to see times and totals.']); }

    if (total > PRIZE_LIMIT) {
      flags.push(['warn', 'Total prizes are ' + money(total) + ', which is ' + money(total - PRIZE_LIMIT) + ' over the $6,000 limit on traditional bingo prizes for one session. ' + orc('2915.09', '(C)(5)')]);
    } else if (n) {
      flags.push(['ok', 'Total prizes are ' + money(total) + ', within the $6,000 limit for one session (' + money(PRIZE_LIMIT - total) + ' to spare). ' + orc('2915.09', '(C)(5)')]);
    }
    if (n) {
      if (length > SESSION_MAX) {
        flags.push(['warn', 'The session runs ' + dur(length) + ' (' + fmt(first) + ' to ' + fmt(last) + '), over the five-hour limit for one session. ' + orc('2915.01', '(S)')]);
      } else {
        flags.push(['ok', 'The session runs ' + dur(length) + ' (' + fmt(first) + ' to ' + fmt(last) + '), within the five-hour limit. ' + orc('2915.01', '(S)')]);
      }
      if (hitsClosedHours(first, last)) {
        var startBad = hitsClosedHours(first, first + 1);
        flags.push(['warn', (startBad ? 'The session starts at ' + fmt(first) + ', before 10 a.m.' : 'The session runs to ' + fmt(last) + ', past 2 a.m.') + ' No session may be held between 2 a.m. and 10 a.m. ' + orc('2915.09', '(C)(6)')]);
      }
      if (doors != null && first - doors > 120) {
        flags.push(['tip', 'Doors open ' + dur(first - doors) + ' before the first game. Instant bingo sales may start no more than two hours before the session. ' + orc('2915.01', '(S)')]);
      }
      if (doors != null && doors > first) {
        flags.push(['tip', 'Doors open after the first game (doors ' + fmt(doors) + ', first game ' + fmt(first) + '). Check your times.']);
      }
      if (ebCount > 0 && ebCount < n && ebEnd != null && ebEnd > main) {
        flags.push(['tip', 'The early birds end at ' + fmt(ebEnd) + ', after the main session start of ' + fmt(main) + ', so the main games follow right after them.']);
      }
      if (ebCount > 0 && toMin(s.eb) != null && toMin(s.main) != null && toMin(s.main) < toMin(s.eb)) {
        flags.push(['tip', 'The main session start is earlier than the early-bird start. Check your times.']);
      }
    }
    return { rows: rows, total: total, first: first, last: last, length: length, flags: flags, ebCount: ebCount };
  }

  /* ---------- Part A: render ---------- */
  var gameBody = document.querySelector('#gametable tbody');
  var lastAnnounceA = '';
  var announceTimerA = null;

  function patternOptions(sel) {
    var list = PATTERNS.slice();
    if (sel && list.indexOf(sel) < 0) { list.splice(list.length - 1, 0, sel); }
    return list.map(function (p) {
      return '<option value="' + esc(p) + '"' + (p === sel ? ' selected' : '') + '>' + esc(p === 'Other' ? 'Other (use the name)' : p) + '</option>';
    }).join('');
  }
  function typeOptions(sel) {
    return TYPES.map(function (t) { return '<option value="' + t[0] + '"' + (t[0] === sel ? ' selected' : '') + '>' + t[1] + '</option>'; }).join('');
  }

  function renderGameRows() {
    var n = state.games.length;
    var ebCount = Math.max(0, Math.min(n, Math.floor(num(state.s.ebCount, 0))));
    gameBody.innerHTML = state.games.map(function (gm, i) {
      var no = i + 1;
      return '<tr data-i="' + i + '">' +
        '<td class="num" data-label="Game">' + no + (i < ebCount ? ' <span class="fine">Early bird</span>' : '') + '</td>' +
        '<td data-label="Name or notes"><input type="text" data-k="name" value="' + esc(gm.name) + '" aria-label="Game ' + no + ' name or notes"></td>' +
        '<td data-label="Pattern"><select data-k="pattern" aria-label="Game ' + no + ' pattern">' + patternOptions(gm.pattern) + '</select></td>' +
        '<td data-label="Paper or card"><input type="text" data-k="paper" value="' + esc(gm.paper) + '" aria-label="Game ' + no + ' paper or card"></td>' +
        '<td data-label="Prize ($)"><input type="number" min="0" step="1" inputmode="decimal" data-k="prize" value="' + esc(gm.prize) + '" aria-label="Game ' + no + ' prize in dollars"></td>' +
        '<td data-label="Type"><select data-k="type" aria-label="Game ' + no + ' type">' + typeOptions(gm.type) + '</select></td>' +
        '<td class="acts"><button type="button" class="icobtn" data-act="up" aria-label="Move game ' + no + ' up"' + (i === 0 ? ' disabled' : '') + '>' + ICON.up + '</button>' +
        '<button type="button" class="icobtn" data-act="down" aria-label="Move game ' + no + ' down"' + (i === n - 1 ? ' disabled' : '') + '>' + ICON.down + '</button>' +
        '<button type="button" class="icobtn" data-act="del" aria-label="Remove game ' + no + '">' + ICON.del + '</button></td>' +
        '</tr>';
    }).join('');
  }

  function gameLabel(gm) {
    var p = gm.pattern === 'Other' ? '' : gm.pattern;
    var nm = String(gm.name || '').trim();
    if (p && nm) { return esc(p) + ' (' + esc(nm) + ')'; }
    return esc(p || nm || 'Game');
  }

  function sheetHead(title, s) {
    var meta = [];
    if (String(s.org || '').trim()) { meta.push(esc(s.org)); }
    if (String(s.date || '').trim()) { meta.push(esc(s.date)); }
    var times = [];
    if (toMin(s.doors) != null) { times.push('Doors open ' + fmt(toMin(s.doors))); }
    if (num(s.ebCount, 0) > 0 && toMin(s.eb) != null) { times.push('Early birds ' + fmt(toMin(s.eb))); }
    if (toMin(s.main) != null) { times.push('Main session ' + fmt(toMin(s.main))); }
    return '<h3>' + title + '</h3>' +
      (meta.length || times.length ? '<p class="meta">' + meta.join(' &middot; ') + (meta.length && times.length ? '<br>' : '') + times.join(' &middot; ') + '</p>' : '');
  }

  function renderSheets(r) {
    var s = state.s;
    var name = String(s.name || '').trim() || 'Bingo game program';
    var p = sheetHead(esc(name), s);
    p += '<table><caption class="sr">Games and prizes</caption><thead><tr><th scope="col">Game</th><th scope="col">Pattern</th><th scope="col">Paper or card</th><th scope="col" class="amt">Prize</th></tr></thead><tbody>';
    r.rows.forEach(function (row) {
      if (row.kind === 'break') { p += '<tr class="breakrow"><td colspan="4">Intermission</td></tr>'; return; }
      p += '<tr><td>' + (row.i + 1) + (row.eb ? ' (early bird)' : '') + '</td><td>' + gameLabel(row.g) + (row.g.type !== 'regular' ? ' &middot; ' + typeLabel(row.g.type) : '') + '</td><td>' + esc(row.g.paper) + '</td><td class="amt">' + money(row.prize) + '</td></tr>';
    });
    p += '</tbody><tfoot><tr class="total"><td colspan="3">Total prizes</td><td class="amt">' + money(r.total) + '</td></tr></tfoot></table>';
    $('playersheet').innerHTML = p;

    var c = sheetHead('Caller\'s sheet: ' + esc(name), s);
    c += '<table><caption class="sr">Games in calling order with estimated start times</caption><thead><tr><th scope="col">Game</th><th scope="col">Est. start</th><th scope="col">Pattern</th><th scope="col">Paper or card</th><th scope="col" class="amt">Prize</th><th scope="col">Type</th><th scope="col">Winner(s)</th><th scope="col">Paid</th></tr></thead><tbody>';
    r.rows.forEach(function (row) {
      if (row.kind === 'break') { c += '<tr class="breakrow"><td>Break</td><td>' + fmt(row.start) + '</td><td colspan="6">' + esc(dur(row.minutes)) + ' break</td></tr>'; return; }
      c += '<tr><td>' + (row.i + 1) + '</td><td>' + fmt(row.start) + '</td><td>' + gameLabel(row.g) + '</td><td>' + esc(row.g.paper) + '</td><td class="amt">' + money(row.prize) + '</td><td>' + (row.eb ? 'Early bird, ' : '') + typeLabel(row.g.type) + '</td><td>&nbsp;</td><td>&nbsp;</td></tr>';
    });
    c += '</tbody><tfoot><tr class="total"><td colspan="4">Total prizes' + (r.rows.length ? ' &middot; ends about ' + fmt(r.last) : '') + '</td><td class="amt">' + money(r.total) + '</td><td colspan="3">&nbsp;</td></tr></tfoot></table>';
    $('callersheet').innerHTML = c;
  }

  function renderA() {
    var r = computeA();
    var over = r.total > PRIZE_LIMIT;
    var long = r.length > SESSION_MAX;
    $('sbig').innerHTML =
      '<div><strong>' + state.games.length + '</strong><span>Games</span></div>' +
      '<div class="' + (over ? 'bad' : 'good') + '"><strong>' + money(r.total) + '</strong><span>Total prizes' + (over ? ', over the $6,000 limit' : ', limit $6,000') + '</span></div>' +
      '<div class="' + (long ? 'bad' : 'good') + '"><strong>' + (state.games.length ? dur(r.length) : '0 min') + '</strong><span>Session length' + (long ? ', over 5 hours' : ', limit 5 hours') + '</span></div>';
    $('sflags').innerHTML = flagsHtml(r.flags);
    renderSheets(r);

    var warns = r.flags.filter(function (f) { return f[0] === 'warn'; }).length;
    var msg = 'Total prizes ' + money(r.total) + '. Session length ' + dur(r.length) + '. ' + (warns ? warns + (warns === 1 ? ' item' : ' items') + ' to check.' : 'Within the Ohio limits checked.');
    clearTimeout(announceTimerA);
    announceTimerA = setTimeout(function () {
      if (msg !== lastAnnounceA) { $('sstatus').textContent = msg; lastAnnounceA = msg; }
    }, 900);
  }

  /* ---------- Part B: compute and render ---------- */
  var weekBody = document.querySelector('#weektable tbody');

  function dayOptions(sel) {
    return DAYS.map(function (d) { return '<option value="' + d[0] + '"' + (d[0] === sel ? ' selected' : '') + '>' + d[1] + '</option>'; }).join('');
  }
  function renderWeekRows() {
    weekBody.innerHTML = state.week.map(function (w, i) {
      var no = i + 1;
      return '<tr data-i="' + i + '">' +
        '<td data-label="Day"><select data-k="day" aria-label="Session ' + no + ' day">' + dayOptions(w.day) + '</select></td>' +
        '<td data-label="Start"><input type="time" data-k="start" value="' + esc(w.start) + '" aria-label="Session ' + no + ' start time"></td>' +
        '<td data-label="End"><input type="time" data-k="end" value="' + esc(w.end) + '" aria-label="Session ' + no + ' end time"></td>' +
        '<td data-label="Premises"><input type="text" data-k="premises" value="' + esc(w.premises) + '" aria-label="Session ' + no + ' premises"></td>' +
        '<td data-label="Organization"><input type="text" data-k="org" value="' + esc(w.org) + '" aria-label="Session ' + no + ' organization"></td>' +
        '<td class="acts"><button type="button" class="icobtn" data-act="del" aria-label="Remove session ' + no + '">' + ICON.del + '</button></td>' +
        '</tr>';
    }).join('');
  }

  function key(s) { return String(s || '').trim().toLowerCase(); }

  function computeB() {
    var flags = [];
    var items = state.week.map(function (w, i) {
      var a = toMin(w.start), b = toMin(w.end);
      var next = false;
      if (a != null && b != null && b <= a) { b += 1440; next = true; }
      return { w: w, i: i, a: a, b: b, next: next, day: DAYS.map(function (d) { return d[0]; }).indexOf(w.day) };
    });
    var byOrg = {}, byPrem = {};
    var timeIssue = false;
    items.forEach(function (it) {
      var label = 'Session ' + (it.i + 1) + ' (' + dayName(it.w.day) + (it.a != null ? ' at ' + fmt(it.a) : '') + ')';
      var ok = key(it.w.org) || '(organization not named)';
      var pk = key(it.w.premises) || '(premises not named)';
      (byOrg[ok] = byOrg[ok] || { name: String(it.w.org || '').trim() || 'Organization not named', list: [] }).list.push(it);
      (byPrem[pk] = byPrem[pk] || { name: String(it.w.premises || '').trim() || 'Premises not named', list: [] }).list.push(it);
      if (it.a == null || it.b == null) {
        flags.push(['tip', 'Session ' + (it.i + 1) + ' (' + esc(dayName(it.w.day)) + ') needs a start and end time.']);
        return;
      }
      if (it.b - it.a > SESSION_MAX) {
        timeIssue = true;
        flags.push(['warn', esc(label) + ' runs ' + dur(it.b - it.a) + ', over the five-hour limit for one session. ' + orc('2915.01', '(S)')]);
      }
      if (hitsClosedHours(it.a, it.b)) {
        timeIssue = true;
        flags.push(['warn', esc(label) + ' falls between 2 a.m. and 10 a.m., when no session may be held. ' + orc('2915.09', '(C)(6)')]);
      }
    });
    var orgOver = false, premOver = false;
    Object.keys(byOrg).forEach(function (k) {
      var o = byOrg[k];
      if (o.list.length > 3) {
        orgOver = true;
        flags.push(['warn', esc(o.name) + ' has ' + o.list.length + ' sessions in the week. An organization may conduct no more than three sessions in any seven days. ' + orc('2915.09', '(C)(4)')]);
      }
    });
    Object.keys(byPrem).forEach(function (k) {
      var p = byPrem[k];
      if (p.list.length > 9) {
        premOver = true;
        flags.push(['warn', esc(p.name) + ' has ' + p.list.length + ' sessions in the week. No more than nine sessions may be held on any premises in a calendar week. ' + orc('2915.09', '(B)(1)')]);
      }
      /* overlapping sessions on the same premises and day */
      var l = p.list.filter(function (x) { return x.a != null && x.b != null; });
      var seen = {};
      for (var i = 0; i < l.length; i++) {
        for (var j = i + 1; j < l.length; j++) {
          if (l[i].day === l[j].day && l[i].a < l[j].b && l[j].a < l[i].b && !seen[l[i].day]) {
            seen[l[i].day] = true;
            flags.push(['tip', 'Sessions overlap at ' + esc(p.name) + ' on ' + esc(dayName(l[i].w.day)) + '. Check the times.']);
          }
        }
      }
    });
    if (items.length) {
      if (!orgOver) { flags.push(['ok', 'Each organization has three or fewer sessions in the week. ' + orc('2915.09', '(C)(4)')]); }
      if (!premOver) { flags.push(['ok', 'Each premises has nine or fewer sessions in the week. ' + orc('2915.09', '(B)(1)')]); }
      if (!timeIssue) { flags.push(['ok', 'Every session with times entered is five hours or less and stays out of 2 a.m. to 10 a.m.']); }
    } else {
      flags.push(['tip', 'Add your sessions to check the weekly limits.']);
    }
    return { items: items, flags: flags };
  }

  var lastAnnounceB = '';
  var announceTimerB = null;
  function renderB() {
    var r = computeB();
    $('wflags').innerHTML = flagsHtml(r.flags);
    var org = String(state.s.org || '').trim();
    var h = '<h3>Weekly bingo schedule' + (org ? ': ' + esc(org) : '') + '</h3>';
    h += '<table class="weektable"><caption class="sr">Sessions by day of the week</caption><thead><tr><th scope="col">Day</th><th scope="col">Sessions</th></tr></thead><tbody>';
    DAYS.forEach(function (d, di) {
      var list = r.items.filter(function (it) { return it.day === di; }).sort(function (x, y) { return (x.a == null ? 9999 : x.a) - (y.a == null ? 9999 : y.a); });
      h += '<tr><th scope="row">' + d[1] + '</th><td>';
      if (!list.length) { h += 'No sessions'; }
      else {
        h += '<ul>' + list.map(function (it) {
          var when = it.a != null && it.b != null ? fmt(it.a) + ' to ' + (it.next ? fmt(it.b % 1440) + ' (next day)' : fmt(it.b)) : 'Time not set';
          var bits = [when];
          if (String(it.w.premises || '').trim()) { bits.push(esc(it.w.premises)); }
          if (String(it.w.org || '').trim()) { bits.push(esc(it.w.org)); }
          return '<li>' + bits.join(' &middot; ') + '</li>';
        }).join('') + '</ul>';
      }
      h += '</td></tr>';
    });
    h += '</tbody></table>';
    $('weekgrid').innerHTML = h;

    var warns = r.flags.filter(function (f) { return f[0] === 'warn'; }).length;
    var msg = state.week.length + (state.week.length === 1 ? ' session' : ' sessions') + ' this week. ' + (warns ? warns + (warns === 1 ? ' item' : ' items') + ' to check.' : 'Within the weekly limits.');
    clearTimeout(announceTimerB);
    announceTimerB = setTimeout(function () {
      if (msg !== lastAnnounceB) { $('wstatus').textContent = msg; lastAnnounceB = msg; }
    }, 900);
  }

  /* ---------- printing one sheet ---------- */
  function cleanupPrint() {
    document.body.classList.remove('printing');
    Array.prototype.forEach.call(document.querySelectorAll('.pr-off'), function (n) { n.classList.remove('pr-off'); });
    Array.prototype.forEach.call(document.querySelectorAll('.printme'), function (n) { n.classList.remove('printme'); });
  }
  function printOnly(el) {
    cleanupPrint();
    var n = el;
    while (n && n.parentNode && n !== document.body) {
      Array.prototype.forEach.call(n.parentNode.children, function (sib) {
        if (sib !== n && sib.tagName !== 'SCRIPT') { sib.classList.add('pr-off'); }
      });
      n = n.parentNode;
    }
    el.classList.add('printme');
    document.body.classList.add('printing');
    window.addEventListener('afterprint', function done() { window.removeEventListener('afterprint', done); cleanupPrint(); });
    window.print();
  }

  /* ---------- events: Part A ---------- */
  var sform = $('sessform');
  function writeSessionForm() {
    Array.prototype.forEach.call(sform.elements, function (el) {
      if (el.name && el.name in state.s) { el.value = state.s[el.name]; }
    });
  }
  sform.addEventListener('submit', function (e) { e.preventDefault(); });
  sform.addEventListener('input', function (e) {
    var el = e.target;
    if (!el.name) { return; }
    state.s[el.name] = el.value;
    if (el.name === 'ebCount') { renderGameRows(); }
    renderA();
    if (el.name === 'org') { renderB(); }
    save();
  });

  function onRowEdit(e) {
    var el = e.target;
    var k = el.getAttribute('data-k');
    var tr = el.closest('tr[data-i]');
    if (!k || !tr) { return; }
    state.games[+tr.getAttribute('data-i')][k] = el.value;
    renderA();
    save();
  }
  gameBody.addEventListener('input', onRowEdit);
  gameBody.addEventListener('change', onRowEdit);

  function focusGameButton(index, act) {
    var row = gameBody.querySelector('tr[data-i="' + index + '"]');
    if (!row) { $('add-game').focus(); return; }
    var btn = row.querySelector('[data-act="' + act + '"]');
    if (!btn || btn.disabled) { btn = row.querySelector('[data-act="' + (act === 'up' ? 'down' : 'up') + '"]'); }
    if (!btn || btn.disabled) { btn = row.querySelector('[data-act="del"]'); }
    btn.focus();
  }
  gameBody.addEventListener('click', function (e) {
    var btn = e.target.closest('button[data-act]');
    if (!btn || btn.disabled) { return; }
    var i = +btn.closest('tr[data-i]').getAttribute('data-i');
    var act = btn.getAttribute('data-act');
    var games = state.games;
    var msg = '';
    if (act === 'up' && i > 0) {
      games.splice(i - 1, 0, games.splice(i, 1)[0]);
      renderGameRows(); focusGameButton(i - 1, 'up');
      msg = 'Moved to game ' + i + '.';
    } else if (act === 'down' && i < games.length - 1) {
      games.splice(i + 1, 0, games.splice(i, 1)[0]);
      renderGameRows(); focusGameButton(i + 1, 'down');
      msg = 'Moved to game ' + (i + 2) + '.';
    } else if (act === 'del') {
      games.splice(i, 1);
      renderGameRows();
      if (games.length) { focusGameButton(Math.min(i, games.length - 1), 'del'); } else { $('add-game').focus(); }
      msg = 'Game removed. ' + games.length + (games.length === 1 ? ' game' : ' games') + ' left.';
    }
    renderA();
    save();
    if (msg) { $('sstatus').textContent = msg; lastAnnounceA = msg; }
  });
  $('add-game').addEventListener('click', function () {
    state.games.push({ name: '', pattern: 'Single line', paper: '', prize: '', type: 'regular' });
    renderGameRows();
    renderA();
    save();
    var rows = gameBody.querySelectorAll('tr[data-i]');
    rows[rows.length - 1].querySelector('input').focus();
    $('sstatus').textContent = 'Game ' + state.games.length + ' added.';
  });
  $('reset-a').addEventListener('click', function () {
    if (!window.confirm('Replace your session and games with the sample program? Your weekly calendar is kept.')) { return; }
    state.s = defaultSession();
    state.games = defaultGames();
    writeSessionForm();
    renderGameRows();
    renderA();
    renderB();
    save();
    $('sstatus').textContent = 'Sample program restored.';
  });
  $('pr-players').addEventListener('click', function () { printOnly($('playersheet')); });
  $('pr-caller').addEventListener('click', function () { printOnly($('callersheet')); });
  $('dl-csv').addEventListener('click', function () {
    var r = computeA();
    var rows = [['Game', 'Part', 'Name or notes', 'Pattern', 'Paper or card', 'Prize', 'Type', 'Estimated start', 'Estimated end']];
    r.rows.forEach(function (row) {
      if (row.kind === 'break') { rows.push(['Break', '', row.minutes + ' minute break', '', '', '', '', fmt(row.start), fmt(row.end)]); return; }
      rows.push([row.i + 1, row.eb ? 'Early bird' : 'Main', row.g.name, row.g.pattern, row.g.paper, row.prize, typeLabel(row.g.type), fmt(row.start), fmt(row.end)]);
    });
    rows.push(['Total prizes', '', '', '', '', r.total, '', '', '']);
    download(slug(state.s.name) + '-program.csv', new Blob([csv(rows)], { type: 'text/csv;charset=utf-8' }));
    $('sstatus').textContent = 'CSV file downloaded.';
  });
  $('dl-word').addEventListener('click', function () {
    var title = String(state.s.name || '').trim() || 'Bingo game program';
    var body = $('playersheet').innerHTML + '<br clear="all" style="page-break-before:always">' + $('callersheet').innerHTML;
    download(slug(state.s.name) + '-program.doc', new Blob(['﻿', wordDoc(title, body)], { type: 'application/msword' }));
    $('sstatus').textContent = 'Word file downloaded.';
  });

  /* ---------- events: Part B ---------- */
  function onWeekEdit(e) {
    var el = e.target;
    var k = el.getAttribute('data-k');
    var tr = el.closest('tr[data-i]');
    if (!k || !tr) { return; }
    state.week[+tr.getAttribute('data-i')][k] = el.value;
    renderB();
    save();
  }
  weekBody.addEventListener('input', onWeekEdit);
  weekBody.addEventListener('change', onWeekEdit);
  weekBody.addEventListener('click', function (e) {
    var btn = e.target.closest('button[data-act="del"]');
    if (!btn) { return; }
    var i = +btn.closest('tr[data-i]').getAttribute('data-i');
    state.week.splice(i, 1);
    renderWeekRows();
    renderB();
    save();
    var rows = weekBody.querySelectorAll('tr[data-i]');
    if (rows.length) { rows[Math.min(i, rows.length - 1)].querySelector('[data-act="del"]').focus(); } else { $('add-session').focus(); }
    $('wstatus').textContent = 'Session removed. ' + state.week.length + (state.week.length === 1 ? ' session' : ' sessions') + ' left.';
    lastAnnounceB = $('wstatus').textContent;
  });
  $('add-session').addEventListener('click', function () {
    var prev = state.week[state.week.length - 1];
    state.week.push({ day: 'Sat', start: '', end: '', premises: prev ? prev.premises : '', org: prev ? prev.org : String(state.s.org || '') });
    renderWeekRows();
    renderB();
    save();
    var rows = weekBody.querySelectorAll('tr[data-i]');
    rows[rows.length - 1].querySelector('select').focus();
    $('wstatus').textContent = 'Session ' + state.week.length + ' added.';
  });
  $('dl-week').addEventListener('click', function () {
    var r = computeB();
    var rows = [['Day', 'Start', 'End', 'Premises', 'Organization', 'Length (minutes)']];
    r.items.slice().sort(function (x, y) { return x.day - y.day || (x.a || 0) - (y.a || 0); }).forEach(function (it) {
      rows.push([dayName(it.w.day), it.a != null ? fmt(it.a) : '', it.b != null ? (it.next ? fmt(it.b % 1440) + ' (next day)' : fmt(it.b)) : '', it.w.premises, it.w.org, it.a != null && it.b != null ? it.b - it.a : '']);
    });
    download('weekly-bingo-schedule.csv', new Blob([csv(rows)], { type: 'text/csv;charset=utf-8' }));
    $('wstatus').textContent = 'CSV file downloaded.';
  });
  $('pr-week').addEventListener('click', function () { printOnly($('weekgrid')); });

  /* ---------- start ---------- */
  writeSessionForm();
  renderGameRows();
  renderWeekRows();
  renderA();
  renderB();
})();
