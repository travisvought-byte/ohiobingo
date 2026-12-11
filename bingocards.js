// Shared bingo card maker for the free caller (caller.html) and printable cards (cards.html).
// A card is rebuilt the same way every time from its game code and card number, so the caller
// can check any printed card without anything being stored or sent anywhere.
(function (root) {
  'use strict';

  var LETTERS = ['B', 'I', 'N', 'G', 'O'];
  // Letters and digits that are hard to mix up when read aloud or off paper (no 0/O, 1/I/L, 2/Z, 5/S, 8/B).
  var CODE_CHARS = 'ACDEFGHJKMNPQRTUVWXY34679';

  function letterFor(n) { return LETTERS[Math.floor((n - 1) / 15)]; }
  function callText(n) { return letterFor(n) + ' ' + n; }

  function normCode(s) { return String(s == null ? '' : s).toUpperCase().replace(/[^A-Z0-9]/g, ''); }

  // xmur3 string hash, then mulberry32: small, fast, well-known seeded generators.
  function seedFrom(str) {
    var h = 1779033703 ^ str.length;
    for (var i = 0; i < str.length; i++) {
      h = Math.imul(h ^ str.charCodeAt(i), 3432918353);
      h = (h << 13) | (h >>> 19);
    }
    h = Math.imul(h ^ (h >>> 16), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return (h ^= h >>> 16) >>> 0;
  }
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Returns 25 numbers, row by row (index = row * 5 + column). The free center is 0.
  // Each column is sorted low to high so players can find a number quickly.
  function makeCard(code, cardNumber) {
    var rnd = mulberry32(seedFrom('ohiobingo-card:' + normCode(code) + ':' + parseInt(cardNumber, 10)));
    var cols = [];
    for (var c = 0; c < 5; c++) {
      var pool = [];
      for (var n = c * 15 + 1; n <= c * 15 + 15; n++) pool.push(n);
      var take = c === 2 ? 4 : 5;
      for (var i = 0; i < take; i++) {
        var j = i + Math.floor(rnd() * (pool.length - i));
        var tmp = pool[i]; pool[i] = pool[j]; pool[j] = tmp;
      }
      var col = pool.slice(0, take).sort(function (a, b) { return a - b; });
      if (c === 2) col.splice(2, 0, 0);
      cols.push(col);
    }
    var cells = [];
    for (var r = 0; r < 5; r++) for (var k = 0; k < 5; k++) cells.push(cols[k][r]);
    return cells;
  }

  function randomInt(max) { // 0 .. max-1, without bias
    var buf = new Uint32Array(1);
    var limit = Math.floor(4294967296 / max) * max;
    do { root.crypto.getRandomValues(buf); } while (buf[0] >= limit);
    return buf[0] % max;
  }

  function newCode() {
    var s = '';
    for (var i = 0; i < 6; i++) s += CODE_CHARS.charAt(randomInt(CODE_CHARS.length));
    return s;
  }

  // Patterns. Each is drawn as five rows of five: X = needed, . = not needed.
  // "alts" lists every way the pattern can be made; "show" is the picture shown to the caller.
  function mask(rows) {
    var s = rows.replace(/\//g, '');
    var out = [];
    for (var i = 0; i < 25; i++) if (s.charAt(i) === 'X') out.push(i);
    return out;
  }
  var lineAlts = [];
  (function () {
    for (var r = 0; r < 5; r++) { var row = []; for (var c = 0; c < 5; c++) row.push(r * 5 + c); lineAlts.push(row); }
    for (var c2 = 0; c2 < 5; c2++) { var col = []; for (var r2 = 0; r2 < 5; r2++) col.push(r2 * 5 + c2); lineAlts.push(col); }
    lineAlts.push([0, 6, 12, 18, 24]);
    lineAlts.push([4, 8, 12, 16, 20]);
  })();
  var all = []; for (var a = 0; a < 25; a++) all.push(a);

  var PATTERNS = [
    { id: 'line', name: 'Any line', say: 'Any full row, column or corner-to-corner diagonal. The free space counts.',
      alts: lineAlts, show: mask('...../...../XXXXX/...../.....') },
    { id: 'corners', name: 'Four corners', say: 'The four corner squares.',
      alts: [mask('X...X/...../...../...../X...X')] },
    { id: 'x', name: 'Letter X', say: 'Both diagonals, corner to corner, making an X.',
      alts: [mask('X...X/.X.X./..X../.X.X./X...X')] },
    { id: 'stamp', name: 'Postage stamp', say: 'A block of four squares in any corner.',
      alts: [mask('...XX/...XX/...../...../.....'), mask('XX.../XX.../...../...../.....'),
             mask('...../...../...../XX.../XX...'), mask('...../...../...../...XX/...XX')],
      show: mask('...XX/...XX/...../...../.....') },
    { id: 'small', name: 'Small picture frame', say: 'The eight squares around the free space.',
      alts: [mask('...../.XXX./.X.X./.XXX./.....')] },
    { id: 'big', name: 'Big picture frame', say: 'Every square around the outside edge.',
      alts: [mask('XXXXX/X...X/X...X/X...X/XXXXX')] },
    { id: 't', name: 'Letter T', say: 'The whole top row and the whole middle column.',
      alts: [mask('XXXXX/..X../..X../..X../..X..')] },
    { id: 'l', name: 'Letter L', say: 'The whole B column and the whole bottom row.',
      alts: [mask('X..../X..../X..../X..../XXXXX')] },
    { id: 'blackout', name: 'Blackout (cover all)', say: 'Every square on the card.',
      alts: [all] }
  ];
  PATTERNS.forEach(function (p) { if (!p.show) p.show = p.alts[0]; });

  function patternById(id) {
    for (var i = 0; i < PATTERNS.length; i++) if (PATTERNS[i].id === id) return PATTERNS[i];
    return PATTERNS[0];
  }

  // Which squares are covered, and is the pattern done? Returns the closest way to make it.
  function checkCard(cells, calledList, patternId) {
    var called = {};
    calledList.forEach(function (n) { called[n] = true; });
    var marked = cells.map(function (n) { return n === 0 || !!called[n]; });
    var p = patternById(patternId);
    var best = null;
    p.alts.forEach(function (alt) {
      var missing = alt.filter(function (i) { return !marked[i]; });
      if (!best || missing.length < best.missing.length) best = { alt: alt, missing: missing };
    });
    return {
      marked: marked,
      onCard: cells.filter(function (n) { return n && called[n]; }),
      complete: best.missing.length === 0,
      alt: best.alt,
      missing: best.missing.map(function (i) { return cells[i]; }),
      pattern: p
    };
  }

  // Reads 24 typed numbers, either down each column (B first) or across each row.
  function cellsFromNumbers(text) {
    var nums = (String(text).match(/\d+/g) || []).map(function (x) { return parseInt(x, 10); });
    if (nums.length !== 24) return { error: 'Type exactly 24 numbers (the free space is left out). You typed ' + nums.length + '.' };
    var seen = {};
    for (var i = 0; i < nums.length; i++) {
      if (nums[i] < 1 || nums[i] > 75) return { error: nums[i] + ' is not a bingo number. Numbers run from 1 to 75.' };
      if (seen[nums[i]]) return { error: nums[i] + ' is typed twice.' };
      seen[nums[i]] = true;
    }
    function fits(n, col) { return n >= col * 15 + 1 && n <= col * 15 + 15; }
    // Down each column: B (5), I (5), N (4), G (5), O (5).
    var byCol = [], idx = 0, ok = true;
    for (var c = 0; c < 5 && ok; c++) {
      var col = [];
      for (var r = 0; r < 5; r++) {
        if (c === 2 && r === 2) { col.push(0); continue; }
        var n = nums[idx++];
        if (!fits(n, c)) { ok = false; break; }
        col.push(n);
      }
      byCol.push(col);
    }
    if (ok) {
      var cells = [];
      for (var rr = 0; rr < 5; rr++) for (var cc = 0; cc < 5; cc++) cells.push(byCol[cc][rr]);
      return { cells: cells };
    }
    // Across each row, skipping the free space.
    var cells2 = [], k = 0;
    for (var i2 = 0; i2 < 25; i2++) {
      if (i2 === 12) { cells2.push(0); continue; }
      var v = nums[k++];
      if (!fits(v, i2 % 5)) {
        return { error: 'Those numbers do not fit a bingo card. Type them going down each column (B column first: 5 numbers 1 to 15, then I, then 4 N numbers, then G, then O), or across each row from the top.' };
      }
      cells2.push(v);
    }
    return { cells: cells2 };
  }

  var api = {
    LETTERS: LETTERS, PATTERNS: PATTERNS, letterFor: letterFor, callText: callText,
    normCode: normCode, makeCard: makeCard, newCode: newCode, randomInt: randomInt,
    patternById: patternById, checkCard: checkCard, cellsFromNumbers: cellsFromNumbers
  };
  root.BingoCards = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
