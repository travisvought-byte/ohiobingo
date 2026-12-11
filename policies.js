/* Ohio Bingo: policy and procedure drafter. Runs entirely in the browser; inputs are kept in localStorage ("ob-policies") and never sent anywhere. */
(function () {
  'use strict';

  var KEY = 'ob-policies';
  var form = document.getElementById('polform');
  var doc = document.getElementById('poldoc');
  var editState = document.getElementById('editstate');
  var status = document.getElementById('polstatus');
  if (!form || !doc) { return; }

  var edited = false;
  var timer = null;

  /* ---------- helpers ---------- */
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function val(v, placeholder) {
    v = String(v == null ? '' : v).trim();
    return v ? esc(v) : '<span class="blank">[' + esc(placeholder) + ']</span>';
  }
  function money(n) {
    n = Number(n);
    if (!isFinite(n)) { return ''; }
    return '$' + n.toLocaleString('en-US', { maximumFractionDigits: 2 });
  }
  function orc(sec, sub) {
    return '<a href="https://codes.ohio.gov/ohio-revised-code/section-' + sec + '">ORC ' + sec + (sub || '') + '</a>';
  }
  function oac(rule, sub) {
    return '<a href="https://codes.ohio.gov/ohio-administrative-code/rule-' + rule + '">OAC ' + rule + (sub || '') + '</a>';
  }
  function cite() {
    var parts = Array.prototype.slice.call(arguments).filter(Boolean);
    return parts.length ? ' <span class="cite">(' + parts.join('; ') + ')</span>' : '';
  }
  var NUMWORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six'];
  function word(n) { return NUMWORDS[n] || String(n); }
  function today() {
    return new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
  }
  function slug(s) {
    return String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
  }

  /* A section: number, title, list of items. Each item is [title, html] or a raw HTML string. */
  function section(n, title, items) {
    var html = '<h2>' + n + '. ' + esc(title) + '</h2>';
    var i = 0;
    items.forEach(function (it) {
      if (!it) { return; }
      if (typeof it === 'string') { html += it; return; }
      i += 1;
      html += '<p><strong>' + n + '.' + i + ' ' + esc(it[0]) + '.</strong> ' + it[1] + '</p>';
    });
    return html;
  }
  function blankRows(cols, count) {
    var r = '';
    for (var i = 0; i < count; i++) {
      r += '<tr>' + new Array(cols + 1).join('<td>&nbsp;</td>') + '</tr>';
    }
    return r;
  }

  /* ---------- form state ---------- */
  function readForm() {
    var f = {};
    Array.prototype.forEach.call(form.elements, function (el) {
      if (!el.name) { return; }
      f[el.name] = el.type === 'checkbox' ? el.checked : el.value;
    });
    return f;
  }
  function writeForm(f) {
    Array.prototype.forEach.call(form.elements, function (el) {
      if (!el.name || !(el.name in f)) { return; }
      if (el.type === 'checkbox') { el.checked = !!f[el.name]; } else { el.value = f[el.name]; }
    });
  }
  function save() {
    try {
      var data = { f: readForm(), edited: edited };
      if (edited) { data.docHtml = doc.innerHTML; }
      localStorage.setItem(KEY, JSON.stringify(data));
    } catch (e) { /* storage full or blocked: the tool still works */ }
  }
  function load() {
    try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { return null; }
  }

  /* Keep restored or pasted markup harmless. */
  function sanitize(html) {
    var t = document.createElement('template');
    t.innerHTML = html;
    var bad = t.content.querySelectorAll('script,style,iframe,object,embed,link,meta,form,input,button,textarea,select');
    Array.prototype.forEach.call(bad, function (n) { n.parentNode.removeChild(n); });
    Array.prototype.forEach.call(t.content.querySelectorAll('*'), function (n) {
      Array.prototype.slice.call(n.attributes).forEach(function (a) {
        var name = a.name.toLowerCase();
        if (name.indexOf('on') === 0 || name === 'style' || name === 'contenteditable' ||
            ((name === 'href' || name === 'src') && /^\s*(javascript|data|vbscript):/i.test(a.value))) {
          n.removeAttribute(a.name);
        }
      });
    });
    return t.innerHTML;
  }

  /* ---------- the document ---------- */
  function build(f) {
    var org = val(f.org, 'Organization name');
    var orgPlain = String(f.org || '').trim() || 'Our organization';
    var mgr = val(f.manager, 'Bingo Chairperson');
    var tres = val(f.treasurer, 'Treasurer');
    var approver = val(f.approver, 'who approves expenses');
    var bank = val(f.bank, 'bank name');
    var county = val(f.county, 'county');
    var counters = Math.max(2, Math.min(6, parseInt(f.counters, 10) || 2));
    var cashmaxNum = Number(f.cashmax);
    var cashmax = (f.cashmax !== '' && isFinite(cashmaxNum) && cashmaxNum >= 0) ? esc(money(cashmaxNum)) : '<span class="blank">[amount]</span>';
    var depositText = f.deposit === 'two' ? 'within two business days after the session' : 'on the next business day after the session';
    var kind = f.kind || 'vfs';
    var isVFS = kind === 'vfs';
    var isC3 = kind === 'church' || kind === 'school';
    var t1 = !!f.t1, t2 = !!f.t2, t3 = !!f.t3, raffle = !!f.raffle, food = !!f.food;
    var anyInstant = t2 || t3;

    var types = [];
    if (t1) { types.push('traditional bingo (Type I)'); }
    if (t2) { types.push('instant bingo at our sessions (Type II)'); }
    if (t3) { types.push('instant bingo at other locations (Type III)'); }
    if (raffle) { types.push('raffles'); }
    var typesText = types.length ? esc(types.join(', ').replace(/, ([^,]*)$/, types.length > 2 ? ', and $1' : ' and $1')) : '<span class="blank">[games we run]</span>';

    var accounts = [];
    if (t1) { accounts.push('traditional bingo (Type I)'); }
    if (t2) { accounts.push('instant bingo at sessions (Type II)'); }
    if (t3) { accounts.push('instant bingo at other locations (Type III)'); }

    var h = '';
    h += '<h1>' + org + ' Bingo Policies and Procedures</h1>';
    h += '<p>Ohio bingo license number: ' + val(f.license, 'license number') + '<br>County: ' + county +
      '<br>Draft prepared: ' + esc(today()) + '<br>Adopted by the board: <span class="blank">[date]</span></p>';
    h += '<p class="policy-note">Where this document and Ohio Revised Code Chapter 2915 or Ohio Administrative Code Chapter 109:1-4 differ, the law controls.</p>';

    /* 1 */
    h += section(1, 'Purpose and authority', [
      ['Purpose', 'These policies set out how ' + org + ' conducts charitable bingo under its license from the Ohio Attorney General. They cover every game we run: ' + typesText + '.'],
      ['Authority', 'Charitable bingo in Ohio is licensed by the Attorney General\'s Charitable Law Section under Ohio Revised Code Chapter 2915 and Ohio Administrative Code Chapter 109:1-4.' + cite(orc('2915.08'), oac('109:1-4-08'))],
      ['Law controls', 'If any part of this document conflicts with the law, the law controls and the board will correct this document.'],
      ['Questions', 'Questions about our license go to the Ohio Attorney General\'s Charitable Law Section, 800-282-0515.']
    ]);

    /* 2 */
    var roles = [
      ['Board', 'The board adopts these policies, receives a bingo financial report at each board meeting, and approves any change to them.'],
      [String(f.manager || 'Bingo Chairperson').trim() || 'Bingo Chairperson', 'The ' + mgr + ' runs each session, keeps the volunteer roster, makes sure each session follows these policies, and signs the session count sheet.'],
      [String(f.treasurer || 'Treasurer').trim() || 'Treasurer', 'The ' + tres + ' keeps the bingo checking account' + (accounts.length > 1 ? 's' : '') + ', makes deposits, pays approved expenses, keeps the records in Section 9, and prepares the November 1 inventory and the license renewal.'],
      ['Who counts as a bingo game operator', 'Anyone who performs work or labor at the site of bingo is a bingo game operator, except security personnel.' + cite(orc('2915.01', '(Q)'))],
      ['Volunteer requirements', 'Every bingo game operator, including a guest caller, must be 18 or older and must have no felony or gambling conviction.' + cite(orc('2915.11')) +
        ' Operators are unpaid volunteers. We pay no wage, commission, salary or other compensation for conducting bingo or working at a session, and operators may not accept pay, tips or gifts for this work from anyone.' + cite(orc('2915.09', '(D)'))],
      ['Security', 'Security personnel are the only paid workers allowed at the site. Security is an allowed bingo expense.' + cite(orc('2915.01', '(Q)'), orc('2915.01', '(GG)'))]
    ];
    if (food) {
      roles.push(['Food and drink', 'People who sell food or drinks during a session are also unpaid volunteers' + cite(orc('2915.09', '(C)(1)')) + ', and we pay no concession fee to a refreshment provider.' + cite(orc('2915.09'))]);
    }
    h += section(2, 'Roles', roles);

    /* 3 */
    h += section(3, 'Volunteer sign-in and roster', [
      ['Sign in every session', 'Every volunteer signs in and out on the Volunteer sign-in sheet (Appendix C) at every session, with printed name, role, time in, time out and signature.'],
      ['Eligibility statement', 'By signing, each volunteer confirms that they are 18 or older, have no felony or gambling conviction, and receive no pay, tips or gifts for working the session.' + cite(orc('2915.11'), orc('2915.09', '(D)'))],
      ['New volunteers', 'Before a person works a first session, the ' + mgr + ' explains these policies and confirms the eligibility statement with them.'],
      ['Keeping the roster', 'The signed sheet is kept with that session\'s records for three years.' + cite(orc('2915.10'))]
    ]);

    /* 4 */
    h += section(4, 'Cash handling', [
      ['Opening bank', 'The ' + tres + ' issues a set opening bank for each session, drawn by check from the bingo checking account, and records it on the Session cash count sheet (Appendix A).'],
      ['Count with ' + word(counters) + ' people', 'At the end of every session, at least ' + word(counters) + ' people count all cash together in a closed area. No one counts alone, and the cash stays in sight of at least two people until it is sealed for deposit.'],
      ['Count sheet', 'The counters record the opening bank, paper sales, instant sales by deal, other receipts, prizes paid, cash counted, the deposit amount and any overage or shortage with an explanation, and all counters sign the sheet. We also complete the Attorney General\'s <a href="https://charitable.ohioago.gov/getattachment/7f1ca1e7-89ce-4b65-85c9-7d6dc9b25fe3/Daily-Sheet">Daily Sheet</a>.'],
      ['Two signatures', 'Every count sheet, deposit slip and check from a bingo account carries two signatures from people authorized by the board.'],
      ['Separate bingo accounts', 'We keep a separate checking account at ' + bank + ' for each type of bingo we conduct' + (accounts.length ? ': ' + esc(accounts.length > 1 ? accounts.slice(0, -1).join(', ') + ' and ' + accounts[accounts.length - 1] : accounts[0]) : '') + '. All bingo receipts go into the matching account, and bingo money is never mixed with our general funds.' + cite(orc('2915.10'))],
      ['How expenses are paid', 'Bingo expenses are paid only by check or electronic transfer from the bingo account. No expense is paid out of session cash.' + cite(orc('2915.10'))],
      ['Expense approval', 'Each expense is approved before payment by ' + approver + '. The invoice or receipt is kept with the payment record.'],
      ['Deposits', 'All session receipts are deposited ' + esc(depositText) + '. Two people take the deposit to the bank.']
    ]);

    /* 5 */
    h += section(5, 'Prize payout', [
      t1 ? ['Prize limit per session', 'Total traditional bingo prizes at any one session never exceed $6,000. The ' + mgr + ' checks the game program against this limit before each session.' + cite(orc('2915.09', '(C)(5)'))] : null,
      ['How prizes are paid', 'Prizes of ' + cashmax + ' or less are paid in cash at the session. Larger prizes are paid by check from the bingo account.'],
      ['Verifying a winner', 'A second volunteer checks every winning card or ticket before the prize is paid. Disputes are handled under Section 11.'],
      ['Winners of $600 or more', 'For any winner of $600 or more, we record the winner\'s name, address and Social Security number. These records are locked away and kept for three years.' + cite(orc('2915.10'))],
      ['Federal reporting', 'For prizes paid in calendar year 2026, IRS Form W-2G reporting starts at $2,000. The IRS adjusts this amount each year, so the ' + tres + ' checks it every January. Bingo prizes are not subject to regular withholding, but 24% backup withholding applies when a winner does not give a taxpayer identification number.' +
        cite('<a href="https://www.irs.gov/forms-pubs/about-form-w-2-g">IRS Instructions for Forms W-2G and 5754, rev. 01/2026</a>', '<a href="https://www.irs.gov/pub/irs-pdf/p3079.pdf">IRS Publication 3079</a>')],
      ['Prize payout log', 'Every prize is entered on the Prize payout log (Appendix B) with the game, amount, winner, how it was paid and the initials of the two volunteers who verified and paid it.']
    ]);

    /* 6 */
    var inst = [];
    if (anyInstant) {
      inst.push(['Licensed distributors only', 'We buy instant bingo tickets only from distributors licensed by the Attorney General.' + cite(orc('2915.091', '(A)(5)')) + ' The current list is on the <a href="https://charitable.ohioago.gov/getattachment/ecd0d92a-97d9-48e4-933d-cb04b81539f0/Licensed-Bingo-Manufacturers-and-Distributors">Attorney General\'s site</a>.']);
      inst.push(['Tracking each deal', 'Each deal is logged by serial number when it arrives, when it is opened and when it is closed, using the Attorney General\'s <a href="https://charitable.ohioago.gov/getattachment/16f2dbc3-c564-475c-b87d-1012e431f07c/Instant-Ticket-Tracker-(Excel)">Instant Ticket Tracker</a>.']);
      inst.push(['Printed price only', 'Tickets are sold only at the price printed on the ticket.' + cite(orc('2915.091', '(A)(6)'))]);
      inst.push(['No sales under 18', 'We do not sell instant bingo tickets to anyone under 18.' + cite(orc('2915.091', '(A)(7)'))]);
      inst.push(['Display', 'Our license and the serial number of each deal in play are displayed where tickets are sold.' + cite(orc('2915.091', '(A)(13)'))]);
      inst.push(['Finish each deal', 'Once a deal is opened, we keep selling it until the top two prize tiers have been sold.' + cite(orc('2915.091', '(A)(15)'))]);
      inst.push(['Closed and unsold tickets', 'When a deal closes, the ' + tres + ' records final sales, prizes paid and unsold tickets. Unsold tickets are bagged, labeled with the serial number and kept for three years.' + cite(orc('2915.091', '(A)(8)'))]);
      inst.push(['No service fees', 'We pay no fees for services related to instant bingo.' + cite(orc('2915.091', '(A)(10)'))]);
      if (t2) {
        inst.push(['Type II at our sessions', 'Instant bingo under our Type II license is sold in conjunction with our traditional bingo session, and sales may run up to two hours before and two hours after the session.' + cite(oac('109:1-4-08'), orc('2915.01', '(S)'))]);
      }
      if (t3 && isVFS) {
        inst.push(['Members and guests', 'Instant bingo sold outside a session is limited to our members and their invited guests.' + cite(orc('2915.13', '(A)(2)'))]);
      }
      if (t3 && !isVFS) {
        inst.push(['Bars and stores (Type III)', 'If we place tickets with a bar or store, we use the Attorney General\'s written contract form for 501(c)(3) organizations.' + cite(orc('2915.093', '(B)(1)'), oac('109:1-4-06')) +
          ' The owner pays us the full gross profit of each deal plus the value of any unredeemed prizes, and we reimburse the owner 6% of the deal\'s gross receipts and nothing more.' + cite(orc('2915.093', '(D)'))]);
        inst.push(['Home county only', 'Every location where our tickets are sold is in ' + county + ' County, where our principal place of business is.' + cite(orc('2915.08', '(C)(3)')) +
          ' We do not place tickets at a business whose main source of retail income is instant bingo sales.' + cite(orc('2915.093', '(C)'))]);
        inst.push(['Telling the Attorney General', 'We notify the Attorney General of each new or ended contract and of any violation we learn of.' + cite(orc('2915.093', '(E)'))]);
      }
    } else {
      inst.push('<p>We do not sell instant bingo tickets. Before we start, the board will adopt instant ticket controls based on ' + orc('2915.091') + '.</p>');
    }
    h += section(6, 'Instant bingo controls', inst);

    /* 7 */
    h += section(7, 'Rent and expenses', [
      ['Allowed expenses', 'Bingo receipts after prizes may pay only the expenses Ohio law lists: bingo supplies, the license fee, bank fees on the bingo account, audits and accounting, safes, cash registers, security personnel, advertising the bingo game, rent for the bingo premises, tables and chairs, upkeep of our facilities, property taxes on the bingo premises, and other items the Attorney General authorizes by rule. Salaries and general overhead are not on the list.' + cite(orc('2915.01', '(GG)'))],
      ['Reasonable amounts', 'Every expense must be customary and reasonable for what we receive.' + cite(orc('2915.09'))],
      ['Rent limits', 'Rent from a charitable lessor, such as a church, may not exceed $600 per session or 45% of the session\'s gross receipts, whichever is less. Rent from a non-charitable lessor may not exceed $450 per session or the customary and reasonable rate, whichever is less. A percentage split that goes over these limits is not allowed.' + cite(orc('2915.09', '(B)(1)'))],
      ['No consulting fees', 'We pay no consulting fees for services related to our bingo session.' + cite(orc('2915.09', '(C)(2)'))],
      ['No pay for working the game', 'No one is paid from bingo receipts for conducting bingo or working at a session, except security personnel.' + cite(orc('2915.09', '(D)'))],
      ['Approval', 'Expenses are approved by ' + approver + ' and paid as Section 4 describes.']
    ]);

    /* 8 */
    var sess = [
      ['Our sessions', val(f.sessions, 'session days and times')],
      ['Three sessions in seven days', 'We conduct no more than three sessions in any seven-day period.' + cite(orc('2915.09', '(C)(4)'))],
      ['Nine sessions per premises', 'No more than nine sessions may be held on any premises in a calendar week, counting every organization that uses the premises.' + cite(orc('2915.09', '(B)(1)'))],
      ['Hours', 'No session is held between 2 a.m. and 10 a.m.' + cite(orc('2915.09', '(C)(6)'))],
      ['Session length', 'A session lasts no more than five continuous hours. Instant bingo sales may run up to two hours before and two hours after it.' + cite(orc('2915.01', '(S)'))],
      ['Changes', 'Before we change a session\'s location, day or time, we amend our license with the Attorney General at least 30 days ahead.' + cite(orc('2915.08'))]
    ];
    if (raffle) {
      sess.push(['Raffles', 'A raffle counts as bingo under Ohio law.' + cite(orc('2915.01', '(O)(2)')) +
        (isVFS ? ' Before each raffle, the ' + mgr + ' confirms the raffle rules in ' + orc('2915.092') + ' that apply to our organization.'
               : ' A 501(c)(3) organization does not need a bingo license to hold a raffle drawing that is not for profit.' + cite(orc('2915.092'))) +
        ' Raffle receipts and prizes are recorded like other bingo receipts.']);
    }
    h += section(8, 'Session rules', sess);

    /* 9 */
    h += section(9, 'Records', [
      ['Three years', 'We keep all bingo records for three years: count sheets, Daily Sheets, prize payout logs, volunteer rosters, deposit records, bank statements, invoices and instant bingo deal records.' + cite(orc('2915.10'))],
      ['November 1 inventory', 'Each year the ' + tres + ' takes an inventory as of November 1 on the Attorney General\'s <a href="https://charitable.ohioago.gov/getattachment/910089be-324d-422d-aa72-24cb9b439d8f/November-1st-Inventory-Form">November 1st Inventory Form</a>.' + cite(orc('2915.10'))],
      ['Renewal', 'We renew our license before January 1 each year.' + (anyInstant ? ' The instant bingo renewal fee is based on instant bingo gross profit for the year ending October 31.' : '') + cite(orc('2915.08'))],
      ['Private information', 'Records with winners\' Social Security numbers are kept locked, and only the ' + tres + ' and the ' + mgr + ' may see them.']
    ]);

    /* 10 */
    h += section(10, 'Security', [
      ['Cash', 'Cash is kept in a locked cash box or safe and is never left unattended.'],
      ['Paid security', 'We may hire security personnel for sessions. They are the only paid workers allowed at the site.' + cite(orc('2915.01', '(Q)'), orc('2915.01', '(GG)'))],
      ['Safety first', 'No volunteer should risk their safety to protect cash. In an emergency, call 911.'],
      ['Incidents', 'The ' + mgr + ' writes up any theft, disturbance or injury and gives the report to the board.']
    ]);

    /* 11 */
    h += section(11, 'Complaints and disputes', [
      ['House rules', 'Our house rules for calling, claiming and splitting prizes are posted at every session. The ' + mgr + ' settles disputes at the session under those rules.'],
      ['Written complaints', 'A player or volunteer may give a written complaint to any officer. The board reviews it at its next meeting, and the complaint and the board\'s response are kept with the bingo records.'],
      ['Outside help', 'Anyone may contact the Ohio Attorney General\'s Charitable Law Section at 800-282-0515.']
    ]);

    /* 12 */
    h += section(12, 'Conflicts of interest', [
      ['Disclose', 'A board member, officer or volunteer with a financial interest in a landlord, distributor, vendor or anyone else we pay tells the board before the matter is decided.'],
      ['Step out', 'That person does not vote on the matter. It is decided by a majority of the board members who have no interest in it.' + cite(orc('1702.301', '(A)(1)'))],
      ['No gifts', 'No one who works our bingo accepts gifts or favors from a distributor, vendor or landlord.'],
      ['Volunteers do not play', 'Volunteers do not play games at a session they are working.']
    ]);

    /* 13 */
    var dist = [
      ['How net profit is figured', 'Gross profit is gross receipts minus prizes actually paid. Net profit is gross profit minus allowed expenses.' + cite(orc('2915.01', '(EE)'), orc('2915.01', '(FF)'))]
    ];
    if (t1) {
      dist.push(['Traditional bingo', 'All net profit from traditional bingo is used for the charitable purpose stated on our license application: ' + val(f.purpose, 'charitable purpose on the license application') + '.' + cite(orc('2915.09', '(A)(3)'))]);
    } else if (String(f.purpose || '').trim()) {
      dist.push(['Our charitable purpose', esc(f.purpose)]);
    }
    if (anyInstant && isVFS) {
      dist.push(['Required instant bingo distribution', 'Each calendar year, at least 25% of the first $330,000 of instant bingo net profit, and at least 50% of instant bingo net profit above $330,000, goes to 501(c)(3) public charities described in section 509(a)(1), (2) or (3) of the Internal Revenue Code, or to governmental units. We keep no more than 75% of net profit up to $330,000, and no more than 45% above it, for expenses. Above $330,000, up to 5% may go to our own charitable purposes or a community action agency. Any shortfall goes to a qualifying public charity.' + cite(orc('2915.101', '(A)'), oac('109:1-4-21'))]);
      dist.push(['Example', 'If instant bingo net profit for the year is $400,000, the minimum distribution is 25% of $330,000 ($82,500) plus 50% of $70,000 ($35,000), or $117,500.']);
      dist.push(['Net profit for this purpose', 'Net profit for a distribution contract is gross receipts minus prizes and the ordinary, necessary and reasonable supply costs: the ticket purchase price, bingo account bank fees, the license fee and ticket-tracking software.' + cite(oac('109:1-4-15'))]);
      dist.push(['Written contracts', 'Each recipient signs the Attorney General\'s contract form with us, one contract per recipient for each license year. A recipient must be an Ohio public charity, not a private foundation, with its principal place of business in Ohio and in good standing, or a governmental unit. Payments may be monthly, quarterly or yearly. Either side may end a contract on 30 days\' notice, and any change is signed by both sides and sent to the Attorney General.' + cite(orc('2915.13', '(A)(3)'), orc('2915.13', '(B)'))]);
      dist.push(['No strings attached', 'Distributions are gifts with no conditions. We ask nothing of a recipient in return, such as advertising or services.' + cite(orc('2915.091', '(A)(10)'))]);
      dist.push(['Tracking', 'The ' + tres + ' keeps a running distribution worksheet and reports it to the board each quarter.']);
      dist.push('<table><caption>Instant bingo distribution worksheet, calendar year <span class="blank">[year]</span></caption><thead><tr><th scope="col">Quarter</th><th scope="col">Instant net profit, year to date</th><th scope="col">Required to date</th><th scope="col">Distributed to date</th><th scope="col">Still owed</th></tr></thead><tbody>' +
        ['January to March', 'April to June', 'July to September', 'October to December'].map(function (q) { return '<tr><th scope="row">' + q + '</th><td>&nbsp;</td><td>&nbsp;</td><td>&nbsp;</td><td>&nbsp;</td></tr>'; }).join('') + '</tbody></table>');
    } else if (anyInstant && isC3) {
      dist.push(['Instant bingo', '100% of instant bingo net profit goes to a charitable purpose described in ' + orc('2915.01', '(V)(1)') + ' or to a governmental unit. As a 501(c)(3) described in section 509(a)(1), (2) or (3), net profit we use for our own charitable purposes meets this rule.' + cite(orc('2915.101', '(B)'), orc('2915.01', '(V)(1)'))]);
    } else if (anyInstant) {
      dist.push(['Instant bingo', 'Instant bingo net profit is distributed as ' + orc('2915.101') + ' requires for our kind of organization. For a 501(c)(3), that is 100% to a charitable purpose described in ' + orc('2915.01', '(V)(1)') + ' or to a governmental unit. The board confirms our requirement with the Charitable Law Section and writes it here: <span class="blank">[our instant bingo distribution rule]</span>' + cite(orc('2915.101', '(B)'))]);
    }
    dist.push(['Moving net profit', 'Net profit leaves a bingo account only by check or electronic transfer, recorded with the charitable purpose it serves.' + cite(orc('2915.10'))]);
    h += section(13, 'Distribution of net profit', dist);

    /* 14 */
    h += section(14, 'Review and adoption', [
      ['Yearly review', 'The board reviews these policies every year before the license renewal and whenever the law changes.'],
      ['Adoption', 'Adopted by the board of ' + org + ' on <span class="blank">[date]</span> by a vote of <span class="blank">[__]</span> for, <span class="blank">[__]</span> against and <span class="blank">[__]</span> abstaining.'],
      '<p class="sigline">________________________________________ &nbsp; Date __________<br>President or Chair</p>' +
      '<p class="sigline">________________________________________ &nbsp; Date __________<br>Secretary</p>' +
      '<p class="sigline">________________________________________ &nbsp; Date __________<br>' + tres + '</p>' +
      '<p class="sigline">________________________________________ &nbsp; Date __________<br>' + mgr + '</p>'
    ]);

    /* Appendices */
    var signers = '';
    for (var i = 1; i <= counters; i++) {
      signers += '<p class="sigline">Counter ' + i + ': ______________________________ &nbsp; Signature ______________________________</p>';
    }
    h += '<h2>Appendix A. Session cash count sheet</h2>';
    h += '<p>Organization: ' + org + ' &nbsp; License: ' + val(f.license, 'license number') + '<br>Session date: ____________ &nbsp; Start time: ________ &nbsp; Bingo Chairperson on duty: ______________________</p>';
    h += '<table><caption>Receipts and prizes</caption><thead><tr><th scope="col">Item</th><th scope="col">Amount</th><th scope="col">Notes</th></tr></thead><tbody>' +
      ['Opening bank issued', 'Paper and pack sales', 'Early-bird sales', 'Special and jackpot game sales', 'Instant bingo sales (list deal serial numbers in notes)', 'Other receipts', 'Total receipts', 'Prizes paid in cash', 'Prizes paid by check', 'Cash counted', 'Less opening bank returned', 'Deposit amount', 'Over or short (explain)']
        .map(function (r) { return '<tr><th scope="row">' + r + '</th><td>&nbsp;</td><td>&nbsp;</td></tr>'; }).join('') +
      '</tbody></table>';
    h += '<table><caption>Cash count by denomination</caption><thead><tr><th scope="col">Denomination</th><th scope="col">Count</th><th scope="col">Amount</th></tr></thead><tbody>' +
      ['$100 bills', '$50 bills', '$20 bills', '$10 bills', '$5 bills', '$2 bills', '$1 bills', 'Coins', 'Checks', 'Total']
        .map(function (r) { return '<tr><th scope="row">' + r + '</th><td>&nbsp;</td><td>&nbsp;</td></tr>'; }).join('') +
      '</tbody></table>';
    h += signers;

    h += '<h2>Appendix B. Prize payout log</h2>';
    h += '<p>Session date: ____________ &nbsp; Page ____ of ____</p>';
    h += '<table><thead><tr><th scope="col">Game</th><th scope="col">Pattern</th><th scope="col">Prize</th><th scope="col">Winner name</th><th scope="col">Address ($600 or more)</th><th scope="col">SSN on file ($600 or more)</th><th scope="col">Cash or check number</th><th scope="col">Verified by</th><th scope="col">Paid by</th></tr></thead><tbody>' +
      blankRows(9, 12) + '</tbody></table>';
    h += '<p class="policy-note">Winners of $600 or more: record name, address and Social Security number ' + cite(orc('2915.10')).trim() + '. Keep the Social Security number on a separate locked record, not on this open log.</p>';

    h += '<h2>Appendix C. Volunteer sign-in sheet</h2>';
    h += '<p>Session date: ____________ &nbsp; Bingo Chairperson on duty: ______________________</p>';
    h += '<p class="policy-note">By signing, I confirm that I am 18 or older, have no felony or gambling conviction, and receive no pay, tips or gifts for working this session (ORC 2915.11; ORC 2915.09(D)).</p>';
    h += '<table><thead><tr><th scope="col">Printed name</th><th scope="col">Role</th><th scope="col">Time in</th><th scope="col">Time out</th><th scope="col">Signature</th></tr></thead><tbody>' +
      blankRows(5, 14) + '</tbody></table>';

    h += '<p class="policy-note">Drafted with the free hall tools at ohiobingo.org. This draft is a starting point for the board; the Ohio Revised Code and Ohio Administrative Code control.</p>';
    return { html: h, title: orgPlain + ' Bingo Policies and Procedures', org: orgPlain };
  }

  var lastTitle = 'Bingo Policies and Procedures';
  var lastOrg = '';

  function render(announce) {
    var out = build(readForm());
    lastTitle = out.title;
    lastOrg = out.org;
    if (!edited) {
      doc.innerHTML = out.html;
      if (announce) { status.textContent = 'Draft updated.'; }
    }
  }
  function setEdited(on) {
    edited = on;
    editState.hidden = !on;
  }

  /* ---------- export ---------- */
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
  function wordDoc(title, body) {
    return '<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">' +
      '<head><meta charset="utf-8"><meta name="ProgId" content="Word.Document"><title>' + esc(title) + '</title>' +
      '<!--[if gte mso 9]><xml><w:WordDocument><w:View>Print</w:View><w:Zoom>100</w:Zoom><w:DoNotOptimizeForBrowser/></w:WordDocument></xml><![endif]-->' +
      '<style>@page WordSection1{size:8.5in 11.0in;margin:1in 1in 1in 1in;} div.WordSection1{page:WordSection1;}' +
      'body{font-family:Georgia,"Times New Roman",serif;font-size:11pt;line-height:1.35;} h1{font-size:18pt;} h2{font-size:14pt;margin-top:16pt;} ' +
      'table{border-collapse:collapse;width:100%;margin:6pt 0;} caption{text-align:left;font-weight:bold;} th,td{border:1px solid #777777;padding:4pt 6pt;vertical-align:top;font-size:10pt;text-align:left;} thead th{background:#eeeeee;} ' +
      '.cite{font-size:9pt;color:#444444;} .blank{background:#fff3c4;} .policy-note{font-size:9.5pt;color:#444444;}</style></head>' +
      '<body><div class="WordSection1">' + body + '</div></body></html>';
  }
  function toText(root) {
    var out = [];
    function inline(n) { return n.textContent.replace(/\s+/g, ' ').trim(); }
    function rule(ch, len) { return new Array(Math.min(len, 72) + 1).join(ch); }
    function walk(n) {
      Array.prototype.forEach.call(n.childNodes, function (c) {
        if (c.nodeType === 3) {
          var t = c.textContent.replace(/\s+/g, ' ').trim();
          if (t) { out.push(t, ''); }
          return;
        }
        if (c.nodeType !== 1) { return; }
        var tag = c.tagName;
        var t2;
        if (tag === 'H1') { t2 = inline(c); out.push(t2.toUpperCase(), rule('=', t2.length), ''); }
        else if (tag === 'H2') { t2 = inline(c); out.push('', t2, rule('-', t2.length), ''); }
        else if (tag === 'H3' || tag === 'H4') { out.push(inline(c), ''); }
        else if (tag === 'P') {
          var lines = [];
          var buf = '';
          Array.prototype.forEach.call(c.childNodes, function (k) {
            if (k.nodeType === 1 && k.tagName === 'BR') { lines.push(buf); buf = ''; }
            else { buf += k.textContent; }
          });
          lines.push(buf);
          lines.forEach(function (l) { l = l.replace(/\s+/g, ' ').trim(); if (l) { out.push(l); } });
          out.push('');
        }
        else if (tag === 'UL' || tag === 'OL') {
          Array.prototype.forEach.call(c.children, function (li, i) { out.push((tag === 'OL' ? (i + 1) + '. ' : '- ') + inline(li)); });
          out.push('');
        }
        else if (tag === 'TABLE') {
          var cap = c.querySelector('caption');
          if (cap) { out.push(inline(cap)); }
          Array.prototype.forEach.call(c.querySelectorAll('tr'), function (tr) {
            var cells = Array.prototype.map.call(tr.children, function (td) { var v = inline(td); return v || '________'; });
            out.push('| ' + cells.join(' | ') + ' |');
          });
          out.push('');
        }
        else if (tag === 'BR') { out.push(''); }
        else if (tag === 'DIV' || tag === 'SECTION') { walk(c); }
        else { var t3 = inline(c); if (t3) { out.push(t3, ''); } }
      });
    }
    walk(root);
    out.push('', 'Ohio Revised Code: https://codes.ohio.gov/ohio-revised-code', 'Ohio Administrative Code: https://codes.ohio.gov/ohio-administrative-code');
    return out.join('\r\n').replace(/(\r\n){3,}/g, '\r\n\r\n').trim() + '\r\n';
  }

  function baseName() {
    return (slug(lastOrg) || 'bingo') + '-bingo-policies';
  }

  /* ---------- events ---------- */
  form.addEventListener('submit', function (e) { e.preventDefault(); });
  form.addEventListener('input', function () {
    clearTimeout(timer);
    timer = setTimeout(function () { render(false); save(); }, 200);
  });
  form.addEventListener('change', function () { render(false); save(); });

  doc.addEventListener('input', function () {
    if (!edited) { setEdited(true); status.textContent = 'You edited the draft. The form will no longer change it until you rebuild.'; }
    clearTimeout(timer);
    timer = setTimeout(save, 400);
  });
  doc.addEventListener('paste', function (e) {
    var cd = e.clipboardData || window.clipboardData;
    if (!cd) { return; }
    e.preventDefault();
    var text = cd.getData('text/plain');
    if (document.queryCommandSupported && document.queryCommandSupported('insertText')) {
      document.execCommand('insertText', false, text);
    } else {
      var sel = window.getSelection();
      if (sel.rangeCount) { sel.deleteFromDocument(); sel.getRangeAt(0).insertNode(document.createTextNode(text)); }
    }
  });

  document.getElementById('do-rebuild').addEventListener('click', function () {
    setEdited(false);
    render(false);
    save();
    status.textContent = 'Draft rebuilt from the form. Your edits were replaced.';
    doc.focus();
  });
  document.getElementById('dl-word').addEventListener('click', function () {
    var html = wordDoc(lastTitle, sanitize(doc.innerHTML));
    download(baseName() + '.doc', new Blob(['﻿', html], { type: 'application/msword' }));
    status.textContent = 'Word file downloaded.';
  });
  document.getElementById('dl-text').addEventListener('click', function () {
    download(baseName() + '.txt', new Blob(['﻿', toText(doc)], { type: 'text/plain;charset=utf-8' }));
    status.textContent = 'Text file downloaded.';
  });
  document.getElementById('do-print').addEventListener('click', function () { window.print(); });
  document.getElementById('do-reset').addEventListener('click', function () {
    if (!window.confirm('Start over? This clears the form and your draft from this browser.')) { return; }
    try { localStorage.removeItem(KEY); } catch (e) { /* ignore */ }
    form.reset();
    setEdited(false);
    render(false);
    status.textContent = 'Form and draft cleared.';
    document.getElementById('p-org').focus();
  });

  /* ---------- start ---------- */
  var saved = load();
  if (saved && saved.f) { writeForm(saved.f); }
  render(false);
  if (saved && saved.edited && saved.docHtml) {
    doc.innerHTML = sanitize(saved.docHtml);
    setEdited(true);
  }
})();
