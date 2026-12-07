/* 人生道中すごろく：ルール。
   画面にも通信にも頼らない関数だけを置く。同じ入力なら、どのスマホでも同じ結果になる
   （乱数は必ずシードから作る）。 */
(function (root) {
  'use strict';

  class RuleError extends Error {}

  /* 合言葉から毎回同じ乱数を作る（party.html の hashStr / rng と同じもの） */
  function hashStr(str) {
    let h1 = 1779033703, h2 = 3144134277, h3 = 1013904242, h4 = 2773480762;
    for (let i = 0, k; i < str.length; i++) {
      k = str.charCodeAt(i);
      h1 = h2 ^ Math.imul(h1 ^ k, 597399067);
      h2 = h3 ^ Math.imul(h2 ^ k, 2869860233);
      h3 = h4 ^ Math.imul(h3 ^ k, 951274213);
      h4 = h1 ^ Math.imul(h4 ^ k, 2716044179);
    }
    h1 = Math.imul(h3 ^ (h1 >>> 18), 597399067);
    h2 = Math.imul(h4 ^ (h2 >>> 22), 2869860233);
    return ((h1 ^ h2) >>> 0);
  }
  function rng(seed) {
    let a = typeof seed === 'number' ? seed >>> 0 : hashStr(String(seed));
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function shuffle(arr, rand) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  /* ルーレット 1〜10 の平均で進む歩数 */
  const AVG_STEP = 5.5;

  /* ===== 時間の見込み ===== */
  function avgTurnSec(ids, C) {
    const rate = ids.reduce((s, id) => s + C.CHAPTERS[id].partyRate, 0) / ids.length;
    return (1 - rate) * C.TIMING.normalSec + rate * C.TIMING.partySec;
  }
  /* 1章で1人あたり「選ぶ番」が2回（分かれ道と門）。選ぶ番はふつうの番より長い */
  function choiceOverheadPerChapter(players, C) {
    return players * 2 * Math.max(0, C.TIMING.choiceSec - C.TIMING.normalSec);
  }
  function chapterLen(mode, players, C) {
    const ids = C.MODES[mode];
    if (!ids) throw new RuleError('mode');
    const moveSec = (mode * 3600) / C.TIMING.k - ids.length * choiceOverheadPerChapter(players, C);
    const totalCells = Math.max(0, moveSec) / (players * avgTurnSec(ids, C)) * AVG_STEP;
    return clamp(Math.round(totalCells / ids.length), C.LIMITS.chapterMin, C.LIMITS.chapterMax);
  }
  function estimateMinutes(board, players, C) {
    const ids = board.chapters.map(c => c.id);
    const sec = board.dist[0] / AVG_STEP * players * avgTurnSec(ids, C) + ids.length * choiceOverheadPerChapter(players, C);
    return sec * C.TIMING.k / 60;
  }

  /* ===== 盤 ===== */
  /* 章のふつうのマスを順に配る。同じ章の中では、全部使い切るまで同じマスを出さない */
  function makeDeck(squares, rand) {
    let order = shuffle(squares, rand);
    const used = new Set();
    return function draw(mood) {
      if (used.size >= order.length) { used.clear(); order = shuffle(squares, rand); }
      const free = order.filter(s => !used.has(s.id));
      const pick = free.find(s => (s.mood || null) === (mood || null)) || free.find(s => !s.mood) || free[0];
      used.add(pick.id);
      return pick.id;
    };
  }

  /* 本線（分かれ道と門を除く）のマスの種類を決める */
  function planMain(ch, fill, laneNormals, rand) {
    const kinds = new Array(fill).fill(null);
    if (ch.paydayEvery > 0) for (let i = ch.paydayEvery - 1; i < fill; i += ch.paydayEvery) kinds[i] = 'payday';
    const freeIdx = () => kinds.map((k, i) => (k ? -1 : i)).filter(i => i >= 0);
    ch.specials.forEach(sp => {
      for (let n = 0; n < sp.n; n++) { const f = freeIdx(); if (f.length) kinds[f[Math.floor(rand() * f.length)]] = sp.t; }
    });
    const free = shuffle(freeIdx(), rand);
    const partyCount = Math.min(free.length, Math.round(ch.partyRate * (free.length + laneNormals)));
    free.slice(0, partyCount).forEach(i => { kinds[i] = 'party'; });
    return kinds.map(k => k || 'normal');
  }

  function buildBoard(seed, mode, players, C) {
    const ids = C.MODES[mode];
    if (!ids) throw new RuleError('mode');
    const L = chapterLen(mode, players, C);
    const LANE = C.LIMITS.lane;
    const cells = [{ t: 'start', ch: ids[0], next: [] }];
    const chapters = [];
    const add = cell => { cells.push(Object.assign({ next: [] }, cell)); return cells.length - 1; };

    ids.forEach(id => {
      const ch = C.CHAPTERS[id];
      const rand = rng(seed + '/' + id);
      const draw = makeDeck(ch.squares, rand);
      const laneLen = { a: LANE + ch.branch.a.extra, b: LANE + ch.branch.b.extra };
      const fill = L - LANE - 2;   // 本線のマス数（分かれ道1・安全な道 LANE・門1 を除く）
      const before = Math.floor(fill / 2);
      const kinds = planMain(ch, fill, laneLen.a + laneLen.b, rand);
      const mainCell = t => (t === 'normal' ? { t, ch: id, ref: draw(null) } : { t, ch: id });

      const from = cells.length;
      kinds.slice(0, before).forEach(t => add(mainCell(t)));
      const branch = add({ t: 'branch', ch: id });
      const laneEnds = [];
      ['a', 'b'].forEach(lane => {
        let first = -1, last = -1;
        for (let i = 0; i < laneLen[lane]; i++) {
          last = add({ t: 'normal', ch: id, lane, ref: draw(ch.branch[lane].mood) });
          if (first < 0) first = last;
        }
        cells[branch].next.push(first);
        laneEnds.push(last);
      });
      kinds.slice(before).forEach(t => add(mainCell(t)));
      const gate = add({ t: 'gate', ch: id, kind: ch.gate.kind });
      chapters.push({ id, from, to: gate, laneEnds, branch });
    });
    const goal = add({ t: 'goal', ch: ids[ids.length - 1] });

    /* つなぐ：基本は次の番号。分かれ道は2本へ、道の終わりは合流先へ、a の終わりは b の先頭へ行かない */
    chapters.forEach(c => {
      const merge = c.laneEnds[1] + 1;
      for (let i = c.from; i <= c.to; i++) {
        if (i === c.branch) continue;
        cells[i].next = [c.laneEnds.includes(i) ? merge : i + 1];
      }
    });
    cells[0].next = [1];
    const dist = new Array(cells.length).fill(0);
    for (let i = cells.length - 2; i >= 0; i--) {
      const c = cells[i];
      const n = c.t === 'branch' ? c.next[C.CHAPTERS[c.ch].branch.a.safe ? 0 : 1] : c.next[0];
      dist[i] = 1 + dist[n];
    }
    return { cells, goal, chapters: chapters.map(c => ({ id: c.id, from: c.from, to: c.to })), dist };
  }

  root.JinseiRules = { RuleError, rng, chapterLen, buildBoard, estimateMinutes };
})(typeof window !== 'undefined' ? window : globalThis);
