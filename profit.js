/* Ohio Bingo hall profit calculator. Everything runs in this browser; nothing is sent anywhere. */
(function () {
  'use strict';
  var KEY = 'ob-profit';
  var form = document.getElementById('pc');
  if (!form) return;
  var CAP_PRIZES = 6000, RENT_CHARITY = 600, RENT_PCT = 0.45, RENT_OTHER = 450, BASE = 330000;
  var DEFAULTS = {
    kind: 'vfs', lessor: 'own', sessions: 2, weeks: 52,
    players: 75, spend: 24, tprizes: 1200,
    isales: 2400, ipay: 75, icost: 240,
    rent: 0, supplies: 160, security: 0, ads: 25, other: 20,
    bank: 15, monthly: 0, license: 400, annual: 600
  };
  var NUM = Object.keys(DEFAULTS).filter(function (k) { return typeof DEFAULTS[k] === 'number'; });

  function $(id) { return document.getElementById(id); }
  function num(v) { var n = parseFloat(String(v).replace(/[$,\s%]/g, '')); return isFinite(n) && n >= 0 ? n : 0; }
  function money(n, cents) {
    var neg = n < 0; n = Math.abs(n);
    var s = n.toLocaleString('en-US', { minimumFractionDigits: cents ? 2 : 0, maximumFractionDigits: cents ? 2 : 0 });
    return (neg ? '-$' : '$') + s;
  }
  function pct(n) { return isFinite(n) ? (Math.round(n * 1000) / 10).toLocaleString('en-US') + '%' : '–'; }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  function read() {
    var v = {};
    NUM.forEach(function (k) { var el = form.elements[k]; v[k] = el ? num(el.value) : DEFAULTS[k]; });
    v.kind = form.elements.kind.value; v.lessor = form.elements.lessor.value;
    return v;
  }
  function write(v) {
    Object.keys(DEFAULTS).forEach(function (k) { var el = form.elements[k]; if (el && v[k] !== undefined) el.value = v[k]; });
  }
  function requiredShare(instNet) {
    if (instNet <= 0) return 0;
    return instNet <= BASE ? instNet * 0.25 : BASE * 0.25 + (instNet - BASE) * 0.5;
  }

  function compute(v) {
    var s = {};
    s.tgross = v.players * v.spend;
    s.igross = v.isales;
    s.gross = s.tgross + s.igross;
    s.iprizes = v.isales * Math.min(v.ipay, 100) / 100;
    s.prizes = v.tprizes + s.iprizes;
    s.gprofit = s.gross - s.prizes;
    var perYear = v.sessions * v.weeks;
    s.perYear = perYear;
    var fixedYear = v.bank * 12 + v.monthly * 12 + v.license + v.annual;
    s.fixedPerSession = perYear ? fixedYear / perYear : 0;
    s.expenses = v.rent + v.supplies + v.icost + v.security + v.ads + v.other + s.fixedPerSession;
    s.net = s.gprofit - s.expenses;
    s.payout = s.gross ? s.prizes / s.gross : NaN;
    s.margin = s.gross ? s.net / s.gross : NaN;
    s.perPlayer = v.players ? s.net / v.players : NaN;
    // break-even players: traditional net per player covers everything else
    var nonPlayer = s.igross - s.iprizes - s.expenses - v.tprizes; // money left before traditional receipts
    s.breakeven = v.spend > 0 ? Math.max(0, Math.ceil(-nonPlayer / v.spend)) : NaN;
    // instant net profit as the AG distribution contract counts it: receipts - prizes - ticket cost (+ bank fees and license as supply costs)
    s.instNetSession = s.igross - s.iprizes - v.icost;
    s.instNetYear = s.instNetSession * perYear - v.bank * 12 - v.license;
    s.required = v.kind === 'vfs' ? requiredShare(s.instNetYear) : 0;
    s.rentCap = v.lessor === 'charity' ? Math.min(RENT_CHARITY, RENT_PCT * s.gross) : (v.lessor === 'other' ? RENT_OTHER : Infinity);
    return s;
  }

  var ICON = {
    warn: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true" focusable="false"><path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18v.5"/></svg>',
    ok: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="9"/><path d="M8 12.5l3 3 5-6"/></svg>',
    tip: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true" focusable="false"><path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9V16h7v-2.1A6 6 0 0 0 12 3z"/></svg>'
  };
  function flag(kind, word, html) { return '<li class="' + kind + '">' + ICON[kind] + '<span><strong>' + word + ':</strong> ' + html + '</span></li>'; }
  var ORC = 'https://codes.ohio.gov/ohio-revised-code/section-';

  function flags(v, s) {
    var out = [];
    if (v.tprizes > CAP_PRIZES) out.push(flag('warn', 'Over the limit', 'traditional prizes of ' + money(v.tprizes) + ' a session are above Ohio\'s $6,000 per session cap (<a href="' + ORC + '2915.09">ORC 2915.09(C)(5)</a>).'));
    if (v.sessions > 3) out.push(flag('warn', 'Over the limit', 'an organization may hold at most 3 sessions in any seven days (<a href="' + ORC + '2915.09">ORC 2915.09(C)(4)</a>).'));
    if (v.rent > s.rentCap) out.push(flag('warn', 'Rent above the cap', money(v.rent) + ' a session is more than the ' + money(s.rentCap) + ' allowed from ' + (v.lessor === 'charity' ? 'a charitable landlord (the lesser of $600 or 45% of gross receipts)' : 'a non-charitable landlord (less if the customary rate is lower)') + ' (<a href="' + ORC + '2915.09">ORC 2915.09(B)(1)</a>).'));
    if (s.net < 0) out.push(flag('warn', 'Losing money', 'each session loses ' + money(-s.net) + '. ' + (isFinite(s.breakeven) ? 'You need about ' + s.breakeven + ' players at this spend to break even.' : '')));
    else if (s.gross > 0) out.push(flag('ok', 'Making money', 'each session clears ' + money(s.net) + ' for your cause, ' + money(s.net * s.perYear) + ' a year.'));
    if (s.payout > 0.85 && s.gross > 0) out.push(flag('tip', 'Payout is high', pct(s.payout) + ' of every dollar goes back as prizes. Trimming a regular game prize or adding a special with a smaller payout can move a lot to the bottom line.'));
    if (v.isales === 0) out.push(flag('tip', 'No instant tickets', 'many Ohio halls make most of their net on instant bingo sold during the session (Type II license). Try a number to see the difference.'));
    if (v.kind === 'vfs' && s.required > 0) out.push(flag('tip', 'Required distribution', 'as a veteran\'s, fraternal or sporting organization you must give at least ' + money(s.required) + ' a year of instant bingo net profit to outside charities or government (25% of the first $330,000, 50% above; <a href="https://codes.ohio.gov/ohio-administrative-code/rule-109:1-4-21">OAC 109:1-4-21</a>, <a href="' + ORC + '2915.101">ORC 2915.101</a>). This is an estimate on a fiscal-year basis; the rule counts each calendar year.'));
    return out.join('');
  }

  function bar(s) {
    if (s.gross <= 0) return '<p class="fine">Enter your sales to see where each dollar goes.</p>';
    var p = Math.max(0, s.prizes) / s.gross, e = Math.max(0, s.expenses) / s.gross, n = s.net / s.gross;
    var parts = [['sw-prizes', 'Prizes', p], ['sw-exp', 'Expenses', e]];
    if (n >= 0) parts.push(['sw-net', 'Left for your cause', n]); else parts.push(['sw-loss', 'Loss', -n]);
    var tot = parts.reduce(function (a, b) { return a + b[2]; }, 0) || 1;
    var label = 'Of each dollar taken in: ' + parts.map(function (x) { return x[1] + ' ' + Math.round(x[2] * 100) + ' cents'; }).join(', ');
    return '<div class="bar" role="img" aria-label="' + esc(label) + '">' + parts.map(function (x) { return '<span class="' + x[0] + '" style="width:' + (x[2] / tot * 100).toFixed(2) + '%"></span>'; }).join('') + '</div>' +
      '<ul>' + parts.map(function (x) { return '<li><i class="' + x[0] + '" aria-hidden="true"></i>' + x[1] + ': ' + Math.round(x[2] * 100) + '&cent;</li>'; }).join('') + '</ul>';
  }

  function table(v, s) {
    var m = s.perYear / 12, y = s.perYear;
    var rows = [
      ['Traditional bingo sales', s.tgross],
      ['Instant bingo sales', s.igross],
      ['Gross receipts', s.gross, 'total'],
      ['Prizes paid', -s.prizes],
      ['Gross profit', s.gprofit, 'total'],
      ['Rent', -v.rent], ['Bingo paper and supplies', -v.supplies], ['Instant tickets (cost of deals)', -v.icost],
      ['Security', -v.security], ['Advertising', -v.ads], ['Other allowed expenses', -v.other],
      ['Bank fees, license and yearly costs (spread over sessions)', -s.fixedPerSession],
      ['Net profit for your cause', s.net, 'total']
    ];
    var h = '<table class="res"><caption>Your numbers by session, month and year</caption><thead><tr><th scope="col">Line</th><th scope="col">Per session</th><th scope="col">Per month</th><th scope="col">Per year</th></tr></thead><tbody>';
    rows.forEach(function (r) {
      var cls = r[2] === 'total' ? ' class="total"' : '';
      h += '<tr' + cls + '><th scope="row">' + r[0] + '</th>' + [r[1], r[1] * m, r[1] * y].map(function (x) { return '<td' + (x < 0 ? ' class="neg"' : '') + '>' + money(x) + '</td>'; }).join('') + '</tr>';
    });
    h += '</tbody></table>';
    h += '<table class="res" style="margin-top:14px"><caption>Key ratios</caption><tbody>' +
      '<tr><th scope="row">Prize payout (prizes &divide; gross receipts)</th><td>' + pct(s.payout) + '</td></tr>' +
      '<tr><th scope="row">Net margin (net &divide; gross receipts)</th><td>' + pct(s.margin) + '</td></tr>' +
      '<tr><th scope="row">Net for your cause per player</th><td>' + (isFinite(s.perPlayer) ? money(s.perPlayer, true) : '–') + '</td></tr>' +
      '<tr><th scope="row">Players needed to break even</th><td>' + (isFinite(s.breakeven) ? s.breakeven : '–') + '</td></tr>' +
      '<tr><th scope="row">Sessions a year</th><td>' + s.perYear + '</td></tr>' +
      (v.kind === 'vfs' ? '<tr><th scope="row">Instant bingo net profit a year (as the distribution contract counts it)</th><td>' + money(s.instNetYear) + '</td></tr><tr><th scope="row">Required outside distribution a year</th><td>' + money(s.required) + '</td></tr>' : '') +
      '</tbody></table>';
    return h;
  }

  function whatIf(v) {
    var steps = [-25, -10, 0, 10, 25, 50];
    var h = '<table class="res"><caption>What if attendance changes?</caption><thead><tr><th scope="col">Players a session</th><th scope="col">Net a session</th><th scope="col">Net a year</th></tr></thead><tbody>';
    steps.forEach(function (d) {
      var w = Object.assign({}, v);
      w.players = Math.max(0, Math.round(v.players * (1 + d / 100)));
      w.isales = v.players ? v.isales * w.players / v.players : v.isales; // instant sales follow attendance
      w.icost = v.isales ? v.icost * w.isales / v.isales : v.icost;
      var r = compute(w);
      h += '<tr' + (d === 0 ? ' class="total"' : '') + '><th scope="row">' + w.players + (d ? ' (' + (d > 0 ? '+' : '') + d + '%)' : ' (today)') + '</th><td' + (r.net < 0 ? ' class="neg"' : '') + '>' + money(r.net) + '</td><td' + (r.net < 0 ? ' class="neg"' : '') + '>' + money(r.net * r.perYear) + '</td></tr>';
    });
    return h + '</tbody></table><p class="fine">Instant ticket sales are assumed to rise and fall with attendance; prizes on regular games stay the same.</p>';
  }

  var live = $('pc-live'), timer;
  function render(announce) {
    var v = read(), s = compute(v);
    $('pc-big').innerHTML =
      '<div class="' + (s.net >= 0 ? 'good' : 'bad') + '"><strong>' + money(s.net * s.perYear) + '</strong><span>Net for your cause a year</span></div>' +
      '<div><strong>' + money(s.gross * s.perYear) + '</strong><span>Gross receipts a year</span></div>' +
      '<div><strong>' + money(s.net) + '</strong><span>Net a session</span></div>';
    $('pc-bar').innerHTML = bar(s);
    $('pc-flags').innerHTML = flags(v, s);
    $('pc-table').innerHTML = table(v, s);
    $('pc-whatif').innerHTML = whatIf(v);
    try { localStorage.setItem(KEY, JSON.stringify(v)); } catch (e) {}
    clearTimeout(timer);
    if (announce !== false) timer = setTimeout(function () { live.textContent = 'Updated: ' + money(s.net) + ' net a session, ' + money(s.net * s.perYear) + ' a year.'; }, 700);
  }

  function csv() {
    var v = read(), s = compute(v), m = s.perYear / 12, y = s.perYear;
    var lines = [['Ohio Bingo hall profit calculator', 'ohiobingo.org/profit.html', new Date().toISOString().slice(0, 10)], [], ['Inputs']];
    Object.keys(DEFAULTS).forEach(function (k) { var el = form.elements[k]; var lab = el && form.querySelector('label[for="' + el.id + '"]'); lines.push([lab ? lab.textContent.trim() : k, el ? el.value : '']); });
    lines.push([], ['Line', 'Per session', 'Per month', 'Per year']);
    [['Gross receipts', s.gross], ['Prizes paid', s.prizes], ['Gross profit', s.gprofit], ['Expenses', s.expenses], ['Net profit for your cause', s.net]].forEach(function (r) {
      lines.push([r[0], r[1].toFixed(2), (r[1] * m).toFixed(2), (r[1] * y).toFixed(2)]);
    });
    if (v.kind === 'vfs') lines.push([], ['Instant bingo net profit a year', s.instNetYear.toFixed(2)], ['Required outside distribution a year', s.required.toFixed(2)]);
    var text = lines.map(function (r) { return r.map(function (c) { c = String(c == null ? '' : c); return /[",\n]/.test(c) ? '"' + c.replace(/"/g, '""') + '"' : c; }).join(','); }).join('\r\n');
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv' }));
    a.download = 'ohio-bingo-profit-' + new Date().toISOString().slice(0, 10) + '.csv';
    document.body.appendChild(a); a.click(); a.remove();
  }

  function shareLink() {
    var v = read(), q = Object.keys(DEFAULTS).map(function (k) { return k + '=' + encodeURIComponent(v[k]); }).join('&');
    var url = location.origin + location.pathname + '#' + q;
    var out = $('pc-share');
    out.value = url; out.hidden = false; out.focus(); out.select();
    try { navigator.clipboard.writeText(url); live.textContent = 'Link copied. Anyone who opens it sees these numbers.'; } catch (e) { live.textContent = 'Copy the link from the box.'; }
  }

  // load: link > saved > defaults
  var start = Object.assign({}, DEFAULTS);
  try { var saved = JSON.parse(localStorage.getItem(KEY) || 'null'); if (saved) Object.assign(start, saved); } catch (e) {}
  if (location.hash.length > 1) {
    location.hash.slice(1).split('&').forEach(function (p) { var kv = p.split('='); if (kv[0] in DEFAULTS) start[kv[0]] = decodeURIComponent(kv[1] || ''); });
  }
  write(start);
  render(false);
  form.addEventListener('input', function () { render(); });
  form.addEventListener('change', function () { render(); });
  form.addEventListener('submit', function (e) { e.preventDefault(); render(); });
  $('pc-csv').addEventListener('click', csv);
  $('pc-print').addEventListener('click', function () { window.print(); });
  $('pc-link').addEventListener('click', shareLink);
  $('pc-reset').addEventListener('click', function () { write(DEFAULTS); render(); live.textContent = 'Back to the sample hall.'; });
  $('pc-clear').addEventListener('click', function () { var z = {}; Object.keys(DEFAULTS).forEach(function (k) { z[k] = typeof DEFAULTS[k] === 'number' ? 0 : DEFAULTS[k]; }); z.sessions = 1; z.weeks = 52; write(z); render(); live.textContent = 'Cleared. Enter your own numbers.'; });
  window.obProfit = { compute: compute, requiredShare: requiredShare, DEFAULTS: DEFAULTS };
})();
