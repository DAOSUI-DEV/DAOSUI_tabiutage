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
      // 文言の配り方は別の乱数にする（文言の数が変わっても盤の並びは変わらない）
      const draw = makeDeck(ch.squares, rng(seed + '/' + id + '/deck'));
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

  /* ===== 状態 ===== */
  const ROLL_MIN = 1, ROLL_MAX = 10;
  const TRAIL_MAX = 12;   // 戻るマスのために覚えておく、通ったマスの数

  const boardCache = new WeakMap();
  function boardOf(state, C) {
    if (!boardCache.has(C)) boardCache.set(C, new Map());
    const m = boardCache.get(C), key = state.room.seed + '|' + state.room.mode + '|' + state.room.n;
    if (!m.has(key)) m.set(key, buildBoard(state.room.seed, state.room.mode, state.room.n, C));
    return m.get(key);
  }
  const squareCache = new WeakMap();
  function squareDef(C, id) {
    if (!squareCache.has(C)) {
      const m = new Map();
      Object.values(C.CHAPTERS).forEach(ch => ch.squares.forEach(s => m.set(s.id, s)));
      squareCache.set(C, m);
    }
    return squareCache.get(C).get(id);
  }

  function newPlayer(id, name) {
    return {
      id, name, pos: 0, cash: 0, debt: 0, job: null, salary: 0, shugyo: false, married: false, kids: 0, pets: 0,
      house: null, skip: 0, upkeep: 0, away: 'no', done: false, late: false, final: null, lane: null, trail: [0]
    };
  }
  function newState({ code, seed, hostId, hostName }) {
    return {
      v: 1, seq: 0, writer: '', at: 0, last: null,
      room: { code, seed, hostId, mode: 2, renai: true, custom: [], n: 0 },
      phase: 'lobby', order: [], turn: 0, step: null,
      players: { [hostId]: newPlayer(hostId, hostName) },
      invest: {}, goals: [], predictions: {}, log: [], stats: {}, startedAt: 0, endedAt: 0
    };
  }
  const current = s => (s.phase === 'play' ? s.order[s.turn] : null);
  const isRoll = r => typeof r === 'number' && Number.isInteger(r) && r >= ROLL_MIN && r <= ROLL_MAX;
  const rollOf = rand => ROLL_MIN + Math.floor(rand() * (ROLL_MAX - ROLL_MIN + 1));

  /* ===== 誰が何をしてよいか ===== */
  const isActor = (s, a) => a.by === current(s) || a.proxy === true;
  function canAct(s, a) {
    if (!a || typeof a.type !== 'string' || typeof a.by !== 'string') return false;
    switch (a.type) {
      case 'join': return s.phase === 'lobby' && a.by === a.id && typeof a.id === 'string';
      case 'start': return s.phase === 'lobby' && a.by === s.room.hostId && Object.keys(s.players).length >= 2;
      case 'spin': return s.phase === 'play' && s.step.k === 'spin' && isActor(s, a) && isRoll(a.roll);
      case 'lane': return s.phase === 'play' && s.step.k === 'lane' && isActor(s, a) && (a.lane === 'a' || a.lane === 'b');
      default: return false;
    }
  }

  /* ===== お金 ===== */
  function stat(s, pid) { return (s.stats[pid] = s.stats[pid] || { paid: 0, partyOk: 0, harass: 0 }); }
  function log(s, x, pid, text, d) {
    const e = { t: x.at, pid, text };
    if (d) e.d = d;
    s.log.push(e);
    while (s.log.length > x.C.LIMITS.logMax) s.log.shift();
  }
  function gain(s, x, p, amt) { if (amt > 0) p.cash += amt; }
  function pay(s, x, p, amt) {
    if (!(amt > 0)) return;
    if (p.cash < amt) {
      const unit = x.C.MONEY.debtUnit, borrow = Math.ceil((amt - p.cash) / unit) * unit;
      p.debt += borrow; p.cash += borrow;
      log(s, x, p.id, p.name + ' は ' + borrow + '万円 借金した', -borrow);
    }
    p.cash -= amt;
    stat(s, p.id).paid += amt;
  }
  const others = (s, p) => s.order.map(id => s.players[id]).filter(q => q.id !== p.id && !q.done);

  function payday(s, x, p) {
    const net = p.salary - p.upkeep;
    if (net >= 0) gain(s, x, p, net); else pay(s, x, p, -net);
    log(s, x, p.id, p.name + ' の給料日 ' + (net >= 0 ? '+' : '') + net + '万円', net);
  }

  function applyFx(s, x, p, fx, tags) {
    fx.forEach(e => {
      switch (e.k) {
        case 'gain': gain(s, x, p, e.amt); break;
        case 'pay': pay(s, x, p, e.amt); break;
        case 'gainRoll': gain(s, x, p, e.mul * rollOf(x.rand)); break;
        case 'payRoll': pay(s, x, p, e.mul * rollOf(x.rand)); break;
        case 'skip': p.skip += e.n; break;
        case 'move': moveBy(s, x, p, e.n); break;
        case 'fromAll': others(s, p).forEach(q => { pay(s, x, q, e.amt); gain(s, x, p, e.amt); }); break;
        case 'toAll': others(s, p).forEach(q => { pay(s, x, p, e.amt); gain(s, x, q, e.amt); }); break;
        case 'salary': p.salary = Math.max(0, p.salary + e.amt); break;
        case 'upkeep': p.upkeep += e.amt; break;
        case 'payPct': pay(s, x, p, Math.round(p.cash * e.pct / 100)); break;
        case 'marry': p.married = true; break;
        case 'kid': p.kids++; break;
        case 'pet': p.pets++; break;
        default: throw new RuleError('fx ' + e.k);
      }
    });
    if ((tags || []).includes('harass')) stat(s, p.id).harass++;
  }

  /* ===== 移動 ===== */
  function stepTo(p, to) {
    p.pos = to;
    p.trail.push(to);
    while (p.trail.length > TRAIL_MAX) p.trail.shift();
  }
  function nextOf(x, p, cell) {
    if (cell.t !== 'branch') return cell.next[0];
    const safe = x.C.CHAPTERS[cell.ch].branch.a.safe ? 'a' : 'b';
    return cell.next[(p.lane || safe) === 'b' ? 1 : 0];
  }
  /* ルーレットの分だけ進む。分かれ道に着いたら選ぶのを待つ。門とゴールでは止まる */
  function moveForward(s, x, p, steps) {
    let left = steps;
    while (left > 0) {
      const here = x.board.cells[p.pos];
      if (here.t === 'goal') break;
      const to = nextOf(x, p, here);
      if (here.t === 'branch') p.lane = null;
      stepTo(p, to); left--;
      const c = x.board.cells[to];
      if (c.t === 'payday') payday(s, x, p);
      if (c.t === 'branch') { s.step = { k: 'lane', left, at: to }; return; }
      if (c.t === 'gate' || c.t === 'goal') break;
    }
    land(s, x, p);
  }
  /* マスの「進む・戻る」。進む時は安全な道を通り、止まったマスの出来事は門とゴールだけ起きる */
  function moveBy(s, x, p, n) {
    if (n < 0) {
      const chFrom = x.board.chapters.find(c => c.id === x.board.cells[p.pos].ch).from;
      for (let i = 0; i < -n && p.trail.length > 1; i++) {
        const prev = p.trail[p.trail.length - 2];
        if (prev < chFrom) break;
        p.trail.pop(); p.pos = prev;
      }
      return;
    }
    for (let i = 0; i < n; i++) {
      const here = x.board.cells[p.pos];
      if (here.t === 'goal') break;
      const to = nextOf(x, p, here);
      if (here.t === 'branch') p.lane = null;
      stepTo(p, to);
      const c = x.board.cells[to];
      if (c.t === 'payday') payday(s, x, p);
      if (c.t === 'gate' || c.t === 'goal') { land(s, x, p); return; }
    }
  }
  /* 止まったマスの出来事 */
  function land(s, x, p) {
    const cell = x.board.cells[p.pos];
    if (cell.t === 'normal') {
      const def = squareDef(x.C, cell.ref);
      log(s, x, p.id, def.text);
      applyFx(s, x, p, def.fx, def.tags);
    } else if (cell.t === 'goal' && !p.done) {
      p.done = true;
      s.goals.push(p.id);
      log(s, x, p.id, p.name + ' がゴール！（' + s.goals.length + '番目）');
    }
  }

  /* ===== 番の終わり ===== */
  function finish(s, x) {
    s.phase = 'result';
    s.step = null;
    s.endedAt = x.at;
  }
  function endTurn(s, x) {
    if (s.step && s.step.k !== 'spin') return;   // まだ入力待ち
    s.step = { k: 'spin' };
    if (s.order.every(id => s.players[id].done)) { finish(s, x); return; }
    let i = s.turn;
    for (let guard = 0; guard < s.order.length * 50; guard++) {
      i = (i + 1) % s.order.length;
      const q = s.players[s.order[i]];
      if (q.done) continue;
      if (q.skip > 0) { q.skip--; log(s, x, q.id, q.name + ' は1回休み'); continue; }
      s.turn = i;
      return;
    }
  }

  /* ===== 操作 ===== */
  const handlers = {
    join(s, a) { if (!s.players[a.id]) s.players[a.id] = newPlayer(a.id, String(a.name || '')); },
    start(s, a, x) {
      s.order = shuffle(Object.keys(s.players).sort(), rng(a.seed || ''));
      s.room.n = s.order.length;
      s.order.forEach(id => { const p = s.players[id]; p.cash = x.C.MONEY.start; p.pos = 0; p.trail = [0]; });
      s.phase = 'play'; s.turn = 0; s.step = { k: 'spin' }; s.startedAt = x.at;
      log(s, x, '', 'ゲーム開始！');
    },
    spin(s, a, x) {
      const p = s.players[current(s)];
      log(s, x, p.id, p.name + ' のルーレット：' + a.roll);
      moveForward(s, boardX(s, x), p, a.roll);
      endTurn(s, x);
    },
    lane(s, a, x) {
      const p = s.players[current(s)], bx = boardX(s, x);
      const cell = bx.board.cells[s.step.at], def = x.C.CHAPTERS[cell.ch].branch[a.lane];
      const left = s.step.left;
      p.lane = a.lane;
      s.step = { k: 'spin' };
      log(s, x, p.id, p.name + ' は「' + def.label + '」へ');
      if (def.cost) pay(s, x, p, def.cost);
      if (def.mark === 'shugyo') p.shugyo = true;
      if (left > 0) moveForward(s, bx, p, left);
      endTurn(s, x);
    }
  };
  const boardX = (s, x) => (x.board = x.board || boardOf(s, x.C), x);

  function apply(state, action, C) {
    if (!canAct(state, action)) throw new RuleError('canAct ' + (action && action.type));
    const s = JSON.parse(JSON.stringify(state));
    const x = { C, at: action.at || 0, rand: rng(action.seed || action.type), board: null };
    handlers[action.type](s, action, x);
    return s;
  }

  root.JinseiRules = { RuleError, rng, chapterLen, buildBoard, estimateMinutes, boardOf, newState, apply, canAct, current };
})(typeof window !== 'undefined' ? window : globalThis);
