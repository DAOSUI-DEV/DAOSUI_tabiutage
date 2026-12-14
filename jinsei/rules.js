/* 人生道中すごろく：ルール。
   画面にも通信にも頼らない関数だけを置く。同じ入力なら、どのスマホでも同じ結果になる
   （乱数は必ずシードから作る）。 */
(function (root) {
  'use strict';

  class RuleError extends Error {}
  /* ルールの版：sync.js・jinsei.html と同じ文字にそろえる。ルール・通信・画面の動きを変えたら3か所とも上げる。
     部屋の版（room.ver）は、これに文言（content.js）の中身から作った印を足したもの（versionOf）。
     文言を直すと部屋の版は自動で変わる。版がちがうスマホの状態は受け取らない（古い版が混ざって盤が食い違わないように） */
  const VERSION = 'j2';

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
  /* 部屋の版：ルールの版＋文言の中身の印。文言を1文字でも直すと変わる */
  const versionOf = C => (C ? VERSION + '.' + hashStr(JSON.stringify(C)).toString(36) : VERSION);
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

  /* 特別なマスの数：n なら決まった数、every なら本線 every マスにつき1つ（min 以上） */
  const specialCount = (sp, fill) => (sp.n != null ? sp.n : Math.max(sp.min || 0, Math.round(fill / sp.every)));
  /* 本線（分かれ道と門を除く）のマスの種類を決める */
  function planMain(ch, fill, laneNormals, rand) {
    const kinds = new Array(fill).fill(null);
    if (ch.paydayEvery > 0) for (let i = ch.paydayEvery - 1; i < fill; i += ch.paydayEvery) kinds[i] = 'payday';
    const freeIdx = () => kinds.map((k, i) => (k ? -1 : i)).filter(i => i >= 0);
    ch.specials.forEach(sp => {
      for (let n = 0; n < specialCount(sp, fill); n++) { const f = freeIdx(); if (f.length) kinds[f[Math.floor(rand() * f.length)]] = sp.t; }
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
  const MAX_PLAYERS = 10;   // 定員（観戦画面は数えない）
  const USED_MAX = 300;     // 使ったお題を覚えておく数
  const AWAY_MODES = ['no', 'away', 'auto'];   // 席にいる／席を外す（戻るまで自動）／最後まで自動
  /* 利用者が入れた文字：前後の空白を取り、n 文字（絵文字も1文字）で切る。中身はそのまま（画面では文字として出す） */
  /* 改行などの制御文字と、文字の向きを変える記号（実況の見た目を偽れる）を取り除いてから n 文字に切る。
     絵文字をつなぐ U+200D は残す。とても長い文字は先に短くしてから数える */
  const UNSAFE_CHARS = /[\u0000-\u001F\u007F-\u009F\u061C\u200B\u200E\u200F\u202A-\u202E\u2060-\u2069\u2028\u2029\uFEFF]/g;
  const clip = (v, n) => Array.from(String(v == null ? '' : v).slice(0, n * 8).replace(UNSAFE_CHARS, '').trim()).slice(0, n).join('').trim();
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
      id, name, pos: 0, cash: 0, debt: 0, job: null, salary: 0, rank: 0, jobless: false, items: [], shugyo: false, married: false, kids: 0, pets: 0,
      house: null, skip: 0, upkeep: 0, away: 'no', done: false, late: false, final: null, lane: null, trail: [0]
    };
  }
  function newState({ code, seed, hostId, hostName }, C) {
    const name = C ? clip(hostName, C.LIMITS.nameMax) : String(hostName || '');
    return {
      v: 1, seq: 0, writer: '', at: 0, last: null,
      room: { code, seed, hostId, mode: 2, renai: true, custom: [], n: 0, ver: versionOf(C) },
      phase: 'lobby', order: [], turn: 0, turnNo: 0, step: null,   // turnNo：番が始まるたびに1増える（同じ人の番が続いても区別する）
      players: { [hostId]: newPlayer(hostId, name) },
      invest: {}, goals: [], predictions: {}, log: [], stats: {}, used: [], startedAt: 0, endedAt: 0
    };
  }
  const current = s => (s.phase === 'play' ? s.order[s.turn] : null);
  const isRoll = r => typeof r === 'number' && Number.isInteger(r) && r >= ROLL_MIN && r <= ROLL_MAX;
  const rollOf = rand => ROLL_MIN + Math.floor(rand() * (ROLL_MAX - ROLL_MIN + 1));
  /* 門などで自動で回すルーレット。操作のシードと目的から決まるので、どのスマホでも同じ目になる */
  const rollFor = (seed, purpose) => rollOf(rng(String(seed) + '/' + purpose));

  /* ===== 誰が何をしてよいか ===== */
  const member = (s, id) => typeof id === 'string' && Object.prototype.hasOwnProperty.call(s.players, id);   // __proto__ などを参加者にしない
  const isVoice = (s, id) => member(s, id) && s.players[id].done;
  /* 代わりの操作（proxy）と時間切れの操作（timeout）には「誰の番のための操作か」（for）を入れる。
     番が進んだ後に届いた古い操作は受け付けない（同時押しで2回動かないように） */
  const forNow = (s, a) => a.for === current(s) && (a.forTurn === undefined || a.forTurn === s.turnNo);   // forTurn：同じ人の番が続いた時、前の番のための操作をはじく
  const isActor = (s, a) => (a.proxy === true
    ? member(s, a.by) && forNow(s, a)   // 押した人が誰でも、for の人の番でなければ受け付けない
    : a.by === current(s) && (a.for === undefined || forNow(s, a)));
  const inStep = (s, a, k) => s.phase === 'play' && s.step.k === k && isActor(s, a);
  const inParty = s => s.phase === 'play' && s.step.k === 'party';
  function canAct(s, a) {
    if (!a || typeof a.type !== 'string' || typeof a.by !== 'string') return false;
    switch (a.type) {
      case 'join':
        if (s.phase === 'result' || a.by !== a.id || typeof a.id !== 'string' || !a.id) return false;
        if (s.players[a.id]) return true;   // 同じ人の入り直しは何もしない
        return typeof a.name === 'string' && a.name.trim() !== '' && Object.keys(s.players).length < MAX_PLAYERS;
      case 'leave': return s.phase === 'lobby' && member(s, a.id) && a.id !== s.room.hostId && (a.by === a.id || a.by === s.room.hostId);
      case 'setup': return s.phase === 'lobby' && a.by === s.room.hostId &&
        (a.mode === undefined || Number.isInteger(a.mode)) && (a.renai === undefined || typeof a.renai === 'boolean') &&
        (a.custom === undefined || (Array.isArray(a.custom) && a.custom.every(t => typeof t === 'string')));
      case 'start': return s.phase === 'lobby' && a.by === s.room.hostId && Object.keys(s.players).length >= 2;
      case 'away': return s.phase === 'play' && member(s, a.id) && (a.by === a.id || a.by === s.room.hostId) && AWAY_MODES.includes(a.mode);
      case 'takeHost': return s.phase !== 'result' && member(s, a.by) && a.by !== s.room.hostId;
      case 'endNow': return s.phase === 'play' && a.by === s.room.hostId;
      case 'predict': return s.phase === 'play' && isVoice(s, a.by) && !s.predictions[a.by] &&
        [a.richest, a.last].every(id => member(s, id) && !s.players[id].done);
      case 'partyPick':
        if (!inParty(s) || s.step.topic || !s.step.cands || !member(s, a.by)) return false;
        if (a.timeout === true) return a.idx === 0 && forNow(s, a);   // 20秒たったら1つ目
        if (!isVoice(s, a.by)) return false;
        if (a.idx === null) return typeof a.text === 'string' && a.text.trim() !== '';
        return Number.isInteger(a.idx) && a.idx >= 0 && a.idx < s.step.cands.length;
      case 'partyTarget': return inParty(s) && s.step.kind === 'duel' && !s.step.target && isActor(s, a) &&
        member(s, a.target) && !s.players[a.target].done && a.target !== current(s);
      case 'partyResolve': return canResolve(s, a);
      case 'spin': return s.phase === 'play' && s.step.k === 'spin' && isActor(s, a) && isRoll(a.roll);
      case 'lane': return inStep(s, a, 'lane') && (a.lane === 'a' || a.lane === 'b');
      case 'job': return inStep(s, a, 'job') && (a.jobId === null ? s.step.change === true : s.step.cards.includes(a.jobId));
      case 'house': return inStep(s, a, 'house') && (a.houseId === null || s.step.cards.includes(a.houseId));
      case 'invest': return inStep(s, a, 'invest') && (a.num === null || isRoll(a.num));
      case 'venture': return inStep(s, a, 'venture') && typeof a.go === 'boolean' && (!a.go || isRoll(a.roll));
      case 'bigbet': return inStep(s, a, 'bigbet') && Number.isInteger(a.amt) && a.amt >= 0 && a.amt <= s.step.max &&
        a.amt % s.step.unit === 0 && (a.amt === 0 || ((a.guess === 'hi' || a.guess === 'lo') && isRoll(a.roll)));
      default: return false;
    }
  }
  /* 宴会マスの結果を誰が押せるか（設計書 5.6） */
  function canResolve(s, a) {
    const r = a.res;
    if (!inParty(s) || !member(s, a.by) || !r || typeof r !== 'object') return false;
    if (a.for !== undefined && !forNow(s, a)) return false;
    const st = s.step, cur = current(s), lander = a.by === cur;
    if (r.skip === true) return ((a.timeout === true || a.proxy === true) && forNow(s, a)) || (a.auto === true && lander && s.players[cur].away !== 'no');
    if (!st.topic) return false;
    switch (st.kind) {
      case 'kanpai': return r.done === true && lander;
      case 'duel': return !!st.target && (r.winner === cur || r.winner === st.target) && (lander || a.by === st.target || isVoice(s, a.by));
      case 'seeno': return Array.isArray(r.matched) && r.matched.every(id => member(s, id) && !s.players[id].done) && (lander || isVoice(s, a.by));
      default:   // question / renai / custom
        if (r.ok === true) return !lander;
        if (r.pass === true) return lander;
        return false;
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
  /* ゴールした人（天の声）のお金はゴールの時点で確定。以後は増えも減りもしない */
  function gain(s, x, p, amt) { if (amt > 0 && !p.done) p.cash += amt; }
  function pay(s, x, p, amt) {
    if (!(amt > 0) || p.done) return;
    if (p.cash < amt) {
      const unit = x.C.MONEY.debtUnit, borrow = Math.ceil((amt - p.cash) / unit) * unit;
      p.debt += borrow; p.cash += borrow;
      log(s, x, p.id, p.name + ' は ' + borrow + '万円 借金した', -borrow);
    }
    p.cash -= amt;
    stat(s, p.id).paid += amt;
  }
  const others = (s, p) => s.order.map(id => s.players[id]).filter(q => q.id !== p.id && !q.done);
  const worthOf = q => q.cash - q.debt;
  /* いちばんお金持ち／いちばん貧乏なほかの人（現金−借金。同じなら番の順で先の人） */
  const richestOther = (s, p) => others(s, p).reduce((m, q) => (!m || worthOf(q) > worthOf(m) ? q : m), null);
  const poorestOther = (s, p) => others(s, p).reduce((m, q) => (!m || worthOf(q) < worthOf(m) ? q : m), null);
  /* 今いる章（宴会の金額の倍率・アイテムの段） */
  const chapterAt = (x, p) => x.C.CHAPTERS[x.board.cells[p.pos].ch];
  const mulAt = (x, p) => chapterAt(x, p).mul || 1;

  /* ===== アイテムカード ===== */
  /* val があれば清算でその額。なければ（ルーレット＋off）×mul。use は持っているだけで1回だけ働くカード */
  const itemById = (C, id) => C.ITEMS.find(t => t.id === id);
  const itemValue = (t, roll) => (t.val != null ? t.val : (roll + (t.off || 0)) * t.mul);
  const itemEv = (C, id) => { const t = itemById(C, id); return t.val != null ? t.val : (5.5 + (t.off || 0)) * t.mul; };
  const takeItem = (p, id) => { const i = p.items.indexOf(id); if (i >= 0) p.items.splice(i, 1); };
  /* 今の章の段から1枚。だれかが持っているカードはなるべく出さない */
  function drawItem(s, x, p) {
    const tier = chapterAt(x, p).itemTier || 1;
    const held = new Set(Object.values(s.players).flatMap(q => q.items || []));
    const inTier = x.C.ITEMS.filter(t => t.tier === tier);
    let pool = inTier.filter(t => !held.has(t.id));
    if (!pool.length) pool = x.C.ITEMS.filter(t => !held.has(t.id));
    if (!pool.length) pool = inTier;
    const t = pool[Math.floor(x.rand() * pool.length)];
    p.items.push(t.id);
    log(s, x, p.id, p.name + ' はアイテムカード「' + t.name + '」を手に入れた');
  }
  /* 持っていれば使って消える（お守り・保険） */
  function useItem(s, x, p, use, text) {
    const id = p.items.find(i => itemById(x.C, i).use === use);
    if (!id) return false;
    takeItem(p, id);
    log(s, x, p.id, p.name + ' の「' + itemById(x.C, id).name + '」' + text);
    return true;
  }
  const bestItem = (C, p) => p.items.slice().sort((a, b) => itemEv(C, b) - itemEv(C, a))[0];
  const worstItem = (C, p) => p.items.slice().sort((a, b) => itemEv(C, a) - itemEv(C, b))[0];

  /* ===== 職業と特技 ===== */
  const jobById = (C, id) => C.JOBS.find(j => j.id === id);
  const skillOf = (C, p) => { const j = p.job && jobById(C, p.job); return j ? j.skill : null; };
  /* 特技：止まったマスのタグ（ctx.tags）・宴会（ctx.party と、乾杯に加わった ctx.toast／お題をこなした ctx.done）・
     選んだ道（ctx.lane, ctx.ch）から、
     払う額の倍率とボーナスを決める。給料日（salaryRoll）と昇進（promoteEasy）はそれぞれの所で見る */
  function applySkill(C, p, ctx) {
    const r = { payMul: 1, bonus: 0 };
    const sk = skillOf(C, p), tags = ctx.tags || [];
    if (!sk) return r;
    const tagged = tags.includes(sk.tag);
    switch (sk.kind) {
      case 'tagBonus': if (tagged) r.bonus = sk.amt; break;
      case 'tagFree': if (tagged) r.payMul = 0; break;
      case 'tagHalf': if (tagged) r.payMul = 0.5; break;
      case 'tagDouble': if (tagged) r.payMul = 2; break;
      case 'kanpaiBonus': if (ctx.party === 'kanpai' && ctx.toast) r.bonus = sk.amt; break;
      case 'questionBonus': if (ctx.party === 'question' && ctx.done) r.bonus = sk.amt; break;
      case 'partyBonus': if (ctx.party && ctx.done) r.bonus = sk.amt; break;
      case 'laneBonus': if (ctx.lane === sk.lane && ctx.ch === sk.ch) r.bonus = sk.amt; break;
    }
    return r;
  }
  function skillLog(s, x, p) {
    const j = jobById(x.C, p.job);
    log(s, x, p.id, p.name + ' の特技（' + j.name + '）：' + j.skillText);
  }

  /* ===== ランク・失業 ===== */
  const rankName = (C, p) => C.RANKS[p.rank] || C.RANKS[0];
  function rankUp(s, x, p, note) {
    const P = x.C.PROMOTE;
    if (p.rank >= x.C.RANKS.length - 1) {
      gain(s, x, p, P.topBonus);
      log(s, x, p.id, p.name + ' はもう「' + rankName(x.C, p) + '」。特別ボーナス +' + P.topBonus + '万円' + note, P.topBonus);
      return;
    }
    p.rank++; p.salary += P.amt;
    log(s, x, p.id, p.name + ' は「' + rankName(x.C, p) + '」に昇進！ 給料 +' + P.amt + '万円' + note);
  }
  function rankDown(s, x, p, note) {
    if (!p.job) return;
    if (useItem(s, x, p, 'guard', 'が身代わりになって降格をまぬがれた')) return;
    const amt = x.C.PROMOTE.amt;
    if (p.rank > 0) { p.rank--; p.salary = Math.max(0, p.salary - amt); log(s, x, p.id, p.name + ' は「' + rankName(x.C, p) + '」に降格… 給料 −' + amt + '万円' + note); }
    else { p.salary = Math.max(0, p.salary - amt); log(s, x, p.id, p.name + ' はこれ以上下がないので減給… 給料 −' + amt + '万円' + note); }
  }
  function fire(s, x, p, note) {
    if (!p.job) return;
    const sk = skillOf(x.C, p);
    if (sk && sk.kind === 'noFire') { skillLog(s, x, p); log(s, x, p.id, p.name + ' はクビにならない' + note); return; }
    if (useItem(s, x, p, 'guard', 'が身代わりになってクビをまぬがれた')) return;
    const j = jobById(x.C, p.job);
    p.job = null; p.salary = 0; p.rank = 0; p.jobless = true;
    stat(s, p.id).fired = (stat(s, p.id).fired || 0) + 1;
    log(s, x, p.id, p.name + ' は「' + j.name + '」をクビになった… 無職（給料0）' + note);
  }
  const rehireStep = (s, x, p) => { s.step = { k: 'job', cards: drawJobs(s, x, p, null), rehire: true }; };
  /* 人事マス：ルーレットで昇進・そのまま・降格・クビ。無職なら再就職のチャンス */
  function jinji(s, x, p) {
    const r = rollFor(x.seed, 'jinji'), J = x.C.JINJI, note = '（人事のルーレット ' + r + '）';
    if (!p.job) {
      if (r >= J.rehire) { log(s, x, p.id, p.name + ' に再就職のチャンス！' + note); rehireStep(s, x, p); }
      else log(s, x, p.id, p.name + ' の再就職は見送り' + note);
      return;
    }
    const sk = skillOf(x.C, p), up = sk && sk.kind === 'promoteEasy' ? J.easyUp : J.up;
    if (r >= up) rankUp(s, x, p, note);
    else if (r <= J.fire) fire(s, x, p, note);
    else if (r <= J.down) rankDown(s, x, p, note);
    else log(s, x, p.id, p.name + ' は人事異動なし' + note);
  }

  function payday(s, x, p) {
    const sk = skillOf(x.C, p);
    let base = p.salary, note = p.job ? '' : '（無職）';
    if (sk && sk.kind === 'salaryRoll') {
      const r = rollFor(x.seed, 'payday');
      base = Math.round(p.salary * r / 5);
      note = '（ルーレット ' + r + '）';
    }
    const net = base - p.upkeep;
    if (net >= 0) gain(s, x, p, net); else pay(s, x, p, -net);
    log(s, x, p.id, p.name + ' の給料日' + note + ' ' + (net >= 0 ? '+' : '') + net + '万円', net);
  }

  const PAY_FX = ['pay', 'payRoll', 'payPct'];   // 特技の倍率がかかる支払い
  function applyFx(s, x, p, fx, tags) {
    const sk = applySkill(x.C, p, { tags: tags || [] }), own = skillOf(x.C, p);
    /* 特技の倍率をかけて、大きな支払いなら保険のカードで半分にする */
    const owe = amt => {
      let v = Math.round(amt * sk.payMul);
      if (v >= x.C.INSURE.min && useItem(s, x, p, 'insure', 'で支払いが半分に（' + v + '万円 → ' + Math.round(v / 2) + '万円）')) v = Math.round(v / 2);
      return v;
    };
    fx.forEach(e => {
      switch (e.k) {
        case 'gain': gain(s, x, p, e.amt); break;
        case 'pay': pay(s, x, p, owe(e.amt)); break;
        case 'gainRoll': {
          let amt = e.mul * rollOf(x.rand);
          if (own && own.kind === 'rollGainPlus') { amt = Math.round(amt * own.mul); skillLog(s, x, p); }
          gain(s, x, p, amt); break;
        }
        case 'payRoll': pay(s, x, p, owe(e.mul * rollOf(x.rand))); break;
        case 'skip':
          if (own && own.kind === 'skipFree') { skillLog(s, x, p); break; }
          p.skip += e.n; break;
        case 'move': moveBy(s, x, p, e.n); break;
        case 'fromAll': others(s, p).forEach(q => { pay(s, x, q, e.amt); gain(s, x, p, e.amt); }); break;
        case 'toAll': others(s, p).forEach(q => { pay(s, x, p, e.amt); gain(s, x, q, e.amt); }); break;
        case 'salary': p.salary = Math.max(0, p.salary + e.amt); break;
        case 'upkeep': p.upkeep += e.amt; break;
        case 'payPct': pay(s, x, p, owe(Math.round(p.cash * e.pct / 100))); break;
        case 'fromRichest': {
          const q = richestOther(s, p);
          if (q) { pay(s, x, q, e.amt); gain(s, x, p, e.amt); log(s, x, p.id, q.name + ' から ' + p.name + ' へ ' + e.amt + '万円', e.amt); }
          break;
        }
        case 'toPoorest': {
          const q = poorestOther(s, p);
          if (q) { pay(s, x, p, e.amt); gain(s, x, q, e.amt); log(s, x, p.id, p.name + ' から ' + q.name + ' へ ' + e.amt + '万円', -e.amt); }
          break;
        }
        case 'allPayPct': active(s).forEach(q => pay(s, x, q, Math.round(q.cash * e.pct / 100))); break;
        case 'swapRichest': {
          const q = richestOther(s, p);
          if (q && q.cash > p.cash) { const c = p.cash; p.cash = q.cash; q.cash = c; log(s, x, p.id, p.name + ' と ' + q.name + ' の所持金が入れかわった！'); }
          else log(s, x, p.id, '入れかわる相手がいなかった');
          break;
        }
        case 'item': drawItem(s, x, p); break;
        case 'loseItem': {
          const id = bestItem(x.C, p);
          if (id) { takeItem(p, id); log(s, x, p.id, p.name + ' はアイテムカード「' + itemById(x.C, id).name + '」を失った'); }
          else log(s, x, p.id, '失うアイテムカードがなかった');
          break;
        }
        case 'stealItem': {
          const vs = others(s, p).filter(q => q.items.length);
          if (!vs.length) { log(s, x, p.id, 'だれもアイテムカードを持っていなかった'); break; }
          const q = vs[Math.floor(x.rand() * vs.length)], id = q.items[Math.floor(x.rand() * q.items.length)];
          takeItem(q, id); p.items.push(id);
          log(s, x, p.id, p.name + ' は ' + q.name + ' からアイテムカード「' + itemById(x.C, id).name + '」をもらった');
          break;
        }
        case 'passItem': {
          const id = worstItem(x.C, p), os = others(s, p);
          if (!id || !os.length) { log(s, x, p.id, 'わたすアイテムカードがなかった'); break; }
          const q = os[Math.floor(x.rand() * os.length)];
          takeItem(p, id); q.items.push(id);
          log(s, x, p.id, p.name + ' はアイテムカード「' + itemById(x.C, id).name + '」を ' + q.name + ' に押しつけた');
          break;
        }
        case 'fire': fire(s, x, p, ''); break;
        case 'rankUp': if (p.job) rankUp(s, x, p, ''); else log(s, x, p.id, '無職なので昇進なし'); break;
        case 'rankDown': rankDown(s, x, p, ''); break;
        case 'marry': p.married = true; break;
        case 'kid': p.kids++; break;
        case 'pet': p.pets++; break;
        default: throw new RuleError('fx ' + e.k);
      }
    });
    const pays = fx.some(e => PAY_FX.includes(e.k));
    if ((sk.payMul !== 1 && pays) || sk.bonus) skillLog(s, x, p);
    if (sk.bonus) gain(s, x, p, sk.bonus);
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
    } else if (cell.t === 'party') {
      startParty(s, x, p);
    } else if (cell.t === 'gate') {
      log(s, x, p.id, x.C.CHAPTERS[cell.ch].gate.text);
      GATES[cell.kind](s, x, p);
    } else if (cell.t === 'jobchange') {
      log(s, x, p.id, p.name + ' は転職マスに止まった');
      s.step = { k: 'job', cards: drawJobs(s, x, p, p.job), change: true };
    } else if (cell.t === 'item') {
      drawItem(s, x, p);
    } else if (cell.t === 'jinji') {
      log(s, x, p.id, p.name + ' は人事マスに止まった');
      jinji(s, x, p);
    } else if (cell.t === 'invest') {
      log(s, x, p.id, p.name + ' は投資マスに止まった');
      s.step = { k: 'invest' };
    } else if (cell.t === 'venture') {
      log(s, x, p.id, p.name + ' は独立マスに止まった');
      s.step = { k: 'venture' };
    } else if (cell.t === 'goal' && !p.done) {
      p.done = true;
      s.goals.push(p.id);
      log(s, x, p.id, p.name + ' がゴール！（' + s.goals.length + '番目）');
    }
  }

  /* 職業のカード3枚。職業は1人1つ：ほかの人が就いている職業は出さない。
     修行した人には修行の職業が必ず1枚入る（空いていれば）。exclude は今の職業（転職の時） */
  function drawJobs(s, x, p, exclude) {
    const taken = new Set(Object.values(s.players).filter(q => q.id !== p.id && q.job).map(q => q.job));
    const pool = x.C.JOBS.filter(j => j.id !== exclude && !taken.has(j.id));
    const basic = pool.filter(j => j.tier === 'basic'), master = pool.filter(j => j.tier === 'shugyo');
    if (!p.shugyo || !master.length) return shuffle(basic, x.rand).slice(0, 3).map(j => j.id);
    const first = shuffle(master, x.rand)[0];
    const rest = shuffle(pool.filter(j => j !== first), x.rand).slice(0, 2);
    return shuffle([first].concat(rest), x.rand).map(j => j.id);
  }
  /* 大勝負で賭けられる上限：（現金−借金）の maxRatio を step 単位で切り捨て。お金がなくても min までは賭けられる（負けたら借金） */
  function maxBet(C, p) {
    const unit = C.DAINI.step;
    return Math.max(C.DAINI.min, Math.floor(Math.max(0, p.cash - p.debt) * C.DAINI.maxRatio / unit) * unit);
  }

  /* 門（必ず止まる）。選ぶものがある門は step を立てて入力を待つ */
  const GATES = {
    job(s, x, p) { s.step = { k: 'job', cards: drawJobs(s, x, p, null) }; },
    promote(s, x, p) {
      if (!p.job) { log(s, x, p.id, p.name + ' は無職なので、ここで職業を選び直せる'); rehireStep(s, x, p); return; }
      const r = rollFor(x.seed, 'promote'), sk = skillOf(x.C, p), P = x.C.PROMOTE;
      const line = sk && sk.kind === 'promoteEasy' ? P.easyLine : P.line;
      if (r >= line) rankUp(s, x, p, '（ルーレット ' + r + '）');
      else log(s, x, p.id, p.name + ' は昇進ならず（ルーレット ' + r + '）');
    },
    house(s, x, p) { s.step = { k: 'house', cards: shuffle(x.C.HOUSES, x.rand).slice(0, 3).map(h => h.id) }; },
    settle(s, x, p) {
      const r = rollFor(x.seed, 'settle');
      const nums = Object.keys(s.invest).filter(k => s.invest[k].includes(p.id)).length;
      const amt = r * x.C.SETTLE.mul + nums * x.C.SHOBU.dividend;
      gain(s, x, p, amt);
      log(s, x, p.id, p.name + ' の決算（ルーレット ' + r + '）+' + amt + '万円', amt);
    },
    bigbet(s, x, p) {
      const max = maxBet(x.C, p);
      if (max <= 0) { log(s, x, p.id, p.name + ' は賭けるお金がない'); return; }
      s.step = { k: 'bigbet', max, unit: x.C.DAINI.step };
    }
  };
  /* 投資の配当：ルーレットで出た数に登録している、まだゴールしていない人がもらう */
  function dividends(s, x, roll) {
    const d = x.C.SHOBU.dividend;
    (s.invest[String(roll)] || []).forEach(id => {
      const q = s.players[id];
      if (!q || q.done) return;
      gain(s, x, q, d);
      log(s, x, q.id, q.name + ' に投資の配当 +' + d + '万円', d);
    });
  }

  /* ===== 宴会マス ===== */
  const active = s => s.order.map(id => s.players[id]).filter(q => !q.done);
  const voices = s => s.goals.filter(id => isVoice(s, id));
  /* 出せる種類：恋愛は部屋の設定、この会だけのお題は幹事のお題がある時、対決・せーのでは相手がいる時だけ */
  function partyKinds(s, x, p) {
    const rivals = others(s, p).length > 0;
    return Object.keys(x.C.PARTY.kinds).filter(k =>
      k === 'renai' ? s.room.renai :
        k === 'custom' ? s.room.custom.length > 0 :
          k === 'duel' || k === 'seeno' ? rivals : true);
  }
  function pickWeighted(keys, weightOf, rand) {
    const total = keys.reduce((t, k) => t + weightOf(k), 0);
    if (!(total > 0)) return keys[0];
    let r = rand() * total;
    for (const k of keys) { r -= weightOf(k); if (r < 0) return k; }
    return keys[keys.length - 1];
  }
  function topicsOf(s, x, kind) {
    if (kind === 'custom') return s.room.custom.map((text, i) => ({ id: 'custom-' + i, text }));
    return x.C.PARTY.kinds[kind].items;
  }
  /* 1回のゲームで、同じお題はなるべく出さない */
  function drawTopics(s, x, kind, n) {
    const all = topicsOf(s, x, kind), fresh = all.filter(t => !s.used.includes(t.id));
    return shuffle(fresh.length >= n ? fresh : all, x.rand).slice(0, n);
  }
  function setTopic(s, x, t) {
    s.step.topic = { id: t.id, text: t.text };
    s.used.push(t.id);
    while (s.used.length > USED_MAX) s.used.shift();
    log(s, x, '', 'お題：' + t.text);
  }
  /* 天の声がいれば候補を3つ出して選んでもらう。いなければその場で1つ決める */
  function startParty(s, x, p) {
    const kind = pickWeighted(partyKinds(s, x, p), k => x.C.PARTY.kinds[k].w, x.rand);
    s.step = { k: 'party', kind, cands: null, topic: null, target: null };
    log(s, x, p.id, p.name + ' は宴会マス（' + x.C.PARTY.kinds[kind].label + '）に止まった');
    if (voices(s).length) s.step.cands = drawTopics(s, x, kind, 3).map(t => t.id);
    else setTopic(s, x, drawTopics(s, x, kind, 1)[0]);
  }
  /* 宴会の金額：後半の章ほど倍率（mul）が大きい */
  function partyPay(C, mul) {
    const P = C.PARTY.pay, m = v => v * mul;
    return {
      kanpai: m(P.kanpai), duel: m(P.duel), seeno: m(P.seeno),
      question: { ok: m(P.question.ok), pass: m(P.question.pass) }, renai: { ok: m(P.renai.ok), pass: m(P.renai.pass) },
      custom: { ok: m(P.custom.ok), pass: m(P.custom.pass) }
    };
  }
  function partyBonus(s, x, p, ctx) {
    const b = applySkill(x.C, p, ctx).bonus;
    if (b) { skillLog(s, x, p); gain(s, x, p, b); }
  }

  /* ===== 清算 ===== */
  /* ゴールした順。「ここで終わる」の時、まだの人はゴールに近い順に後ろへ並べる */
  function finishOrder(s, x) {
    const dist = boardX(s, x).board.dist;
    const rest = s.order.filter(id => !s.goals.includes(id))
      .sort((i, j) => (dist[s.players[i].pos] - dist[s.players[j].pos]) || (s.order.indexOf(i) - s.order.indexOf(j)));
    return s.goals.filter(id => s.players[id]).concat(rest);
  }
  /* 最後のお金 ＝ 現金 ＋ 家の売値 ＋ アイテムカード ＋ ゴール順のボーナス − 借金×1.1（切り上げ）。同じなら先にゴールした人が上 */
  function settle(s, x) {
    const M = x.C.MONEY, order = finishOrder(s, x);
    order.forEach((id, i) => {
      const p = s.players[id], sk = skillOf(x.C, p);
      let house = 0, saleRoll = null;
      if (p.house) {
        saleRoll = rollFor(x.seed, 'sale/' + id);
        if (sk && sk.kind === 'houseSale') saleRoll = Math.min(ROLL_MAX, saleRoll + sk.plus);
        house = Math.round(p.house.price * x.C.HOUSE_SALE[saleRoll - 1]);
      }
      /* アイテムカードの鑑定：ルーレットで値段が決まるカードは、ここで回す */
      const items = (p.items || []).map((iid, k) => {
        const t = itemById(x.C, iid), roll = t.val != null ? null : rollFor(x.seed, 'item/' + id + '/' + k);
        let value = itemValue(t, roll);
        if (sk && sk.kind === 'itemPlus' && value > 0) value = Math.round(value * sk.mul);
        return { id: iid, roll, value };
      });
      const itemSum = items.reduce((t, v) => t + v.value, 0);
      const bonus = M.goalBonus[i] || 0;
      const rate = sk && sk.kind === 'noInterest' ? 1 : M.debtRate;
      const repay = Math.ceil(Math.round(p.debt * rate * 100) / 100);   // 100×1.1 が 110.00000000000001 にならないように
      p.final = { total: p.cash + house + itemSum + bonus - repay, parts: { cash: p.cash, house, saleRoll, items, itemSum, bonus, repay }, finish: i + 1, rank: 0 };
    });
    order.slice()
      .sort((i, j) => (s.players[j].final.total - s.players[i].final.total) || (s.players[i].final.finish - s.players[j].final.finish))
      .forEach((id, k) => { s.players[id].final.rank = k + 1; });
  }

  /* ===== 番の終わり ===== */
  /* 清算は1回だけ（全員ゴールか、幹事の「ここで終わる」） */
  function finish(s, x) {
    if (s.phase === 'result') return;
    settle(s, x);
    s.phase = 'result';
    s.step = null;
    s.endedAt = x.at;
    log(s, x, '', '全員の清算が終わった！');
  }
  /* 途中参加で青春の門より後から始めた人は、最初の番で職業を選ぶ */
  const needsJob = (s, x, p) => p.late && !p.job && !p.jobless && p.pos >= boardX(s, x).board.chapters[0].to;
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
      s.turn = i; s.turnNo = (s.turnNo || 0) + 1;
      if (needsJob(s, x, q)) s.step = { k: 'job', cards: drawJobs(s, x, q, null), late: true };
      return;
    }
  }

  /* ===== 操作 ===== */
  const handlers = {
    join(s, a, x) {
      if (s.players[a.id]) return;
      const p = newPlayer(a.id, clip(a.name, x.C.LIMITS.nameMax));
      s.players[a.id] = p;
      if (s.phase !== 'play') return;
      /* 途中参加：いちばん後ろの人と同じマス、いちばん少ない人と同じ現金（借金なし）、順番は最後 */
      const dist = boardX(s, x).board.dist;
      const pool = active(s).length ? active(s) : s.order.map(id => s.players[id]);
      const back = pool.reduce((m, q) => (dist[q.pos] > dist[m.pos] ? q : m));
      p.pos = back.pos; p.trail = [back.pos]; p.lane = back.lane;
      p.cash = Math.min.apply(null, pool.map(q => q.cash));
      p.late = true;
      s.order.push(p.id);
      log(s, x, p.id, p.name + ' が途中から参加！');
    },
    leave(s, a, x) {
      log(s, x, a.id, s.players[a.id].name + ' が抜けた');
      delete s.players[a.id];
    },
    setup(s, a, x) {
      const L = x.C.LIMITS;
      if (a.mode !== undefined) {
        if (!x.C.MODES[a.mode]) throw new RuleError('mode');
        s.room.mode = a.mode;
      }
      if (a.renai !== undefined) s.room.renai = a.renai;
      if (a.custom !== undefined) s.room.custom = a.custom.map(t => clip(t, L.topicMax)).filter(t => t !== '').slice(0, L.customMax);
    },
    away(s, a, x) {
      const p = s.players[a.id];
      p.away = a.mode;
      const what = { no: ' が席に戻った', away: ' は席を外した（戻るまで自動）', auto: ' は最後まで自動' }[a.mode];
      log(s, x, p.id, p.name + what);
    },
    takeHost(s, a, x) {
      s.room.hostId = a.by;
      log(s, x, a.by, s.players[a.by].name + ' が幹事を引き継いだ');
    },
    endNow(s, a, x) {
      log(s, x, a.by, '幹事が「ここで清算して終わる」を押した');
      finish(s, x);
    },
    predict(s, a, x) {
      s.predictions[a.by] = { richest: a.richest, last: a.last, among: active(s).map(q => q.id) };
      log(s, x, a.by, s.players[a.by].name + ' が予想をした');
    },
    partyPick(s, a, x) {
      const st = s.step;
      if (a.idx === null) {
        st.topic = { text: clip(a.text, x.C.LIMITS.topicMax) };
        log(s, x, a.by, 'お題（天の声）：' + st.topic.text);
      } else setTopic(s, x, topicsOf(s, x, st.kind).find(t => t.id === st.cands[a.idx]));
    },
    partyTarget(s, a, x) {
      s.step.target = a.target;
      log(s, x, current(s), s.players[current(s)].name + ' は ' + s.players[a.target].name + ' を指名した');
    },
    partyResolve(s, a, x) {
      const st = s.step, p = s.players[current(s)], r = a.res, mul = mulAt(boardX(s, x), p);
      if (r.skip) { log(s, x, p.id, '宴会マスはとばした'); resume(s, x); return; }
      const PAY = partyPay(x.C, mul);
      let done = true;
      switch (st.kind) {
        case 'kanpai':
          log(s, x, p.id, 'かんぱーい！ 全員 +' + PAY.kanpai + '万円', PAY.kanpai);
          active(s).forEach(q => { gain(s, x, q, PAY.kanpai); partyBonus(s, x, q, { party: 'kanpai', toast: true }); });
          break;
        case 'duel': {
          const w = s.players[r.winner], l = s.players[r.winner === p.id ? st.target : p.id];
          log(s, x, w.id, w.name + ' が対決に勝った！ ' + l.name + ' から ' + PAY.duel + '万円', PAY.duel);
          pay(s, x, l, PAY.duel); gain(s, x, w, PAY.duel);
          const wsk = skillOf(x.C, w);
          if (wsk && wsk.kind === 'duelBonus') { skillLog(s, x, w); gain(s, x, w, wsk.amt); }
          break;
        }
        case 'seeno': {
          const ids = Array.from(new Set(r.matched));
          if (ids.length >= 2) {
            const amt = PAY.seeno * ids.length;
            log(s, x, p.id, ids.length + '人の答えがそろった！ それぞれ +' + amt + '万円', amt);
            ids.forEach(id => {
              const q = s.players[id], qs = skillOf(x.C, q);
              gain(s, x, q, amt);
              if (qs && qs.kind === 'seenoBonus') { skillLog(s, x, q); gain(s, x, q, qs.amt); }
            });
          } else log(s, x, p.id, '答えはそろわなかった');
          break;
        }
        default: {   // question / renai / custom
          const m = PAY[st.kind];
          if (r.ok) { log(s, x, p.id, p.name + ' が答えた！ +' + m.ok + '万円', m.ok); gain(s, x, p, m.ok); }
          else { log(s, x, p.id, p.name + ' はパス −' + m.pass + '万円', -m.pass); pay(s, x, p, m.pass); done = false; }
        }
      }
      if (done) { stat(s, p.id).partyOk++; partyBonus(s, x, p, { party: st.kind, done: true }); }
      resume(s, x);
    },
    start(s, a, x) {
      s.order = shuffle(Object.keys(s.players).sort(), rng(a.seed || ''));
      s.room.n = s.order.length;
      s.order.forEach(id => { const p = s.players[id]; p.cash = x.C.MONEY.start; p.pos = 0; p.trail = [0]; });
      s.phase = 'play'; s.turn = 0; s.turnNo = 1; s.step = { k: 'spin' }; s.startedAt = x.at;
      log(s, x, '', 'ゲーム開始！');
    },
    spin(s, a, x) {
      const p = s.players[current(s)];
      log(s, x, p.id, p.name + ' のルーレット：' + a.roll);
      dividends(s, x, a.roll);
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
      const sk = applySkill(x.C, p, { lane: a.lane, ch: cell.ch });
      if (sk.bonus) { skillLog(s, x, p); gain(s, x, p, sk.bonus); }
      if (left > 0) moveForward(s, bx, p, left);
      endTurn(s, x);
    },
    job(s, a, x) {
      const p = s.players[current(s)], late = s.step.late;
      if (a.jobId === null) log(s, x, p.id, p.name + (p.job ? ' は今の仕事を続ける' : ' は無職のまま'));
      else {
        const j = jobById(x.C, a.jobId);
        p.job = j.id; p.salary = j.salary; p.rank = 0; p.jobless = false;
        log(s, x, p.id, p.name + ' は「' + j.name + '」になった（給料 ' + j.salary + '万円）');
      }
      if (late) { s.step = { k: 'spin' }; return; }   // 途中参加の職業選び：選んだらそのまま自分の番
      resume(s, x);
    },
    house(s, a, x) {
      const p = s.players[current(s)];
      if (a.houseId === null) log(s, x, p.id, p.name + ' は家を買わない');
      else {
        const h = x.C.HOUSES.find(v => v.id === a.houseId);
        log(s, x, p.id, p.name + ' は「' + h.name + '」を買った（' + h.price + '万円）', -h.price);
        pay(s, x, p, h.price);
        p.house = { id: h.id, price: h.price };
      }
      resume(s, x);
    },
    invest(s, a, x) {
      const p = s.players[current(s)];
      if (a.num === null) log(s, x, p.id, p.name + ' は投資しない');
      else {
        const k = String(a.num), cost = x.C.SHOBU.investCost;
        log(s, x, p.id, p.name + ' は「' + a.num + '」に投資した（' + cost + '万円）', -cost);
        pay(s, x, p, cost);
        s.invest[k] = (s.invest[k] || []).filter(id => id !== p.id).concat(p.id);
      }
      resume(s, x);
    },
    venture(s, a, x) {
      const p = s.players[current(s)], S = x.C.SHOBU;
      if (!a.go) log(s, x, p.id, p.name + ' は独立しない');
      else if (a.roll >= S.ventureLine) {
        log(s, x, p.id, p.name + ' の独立は大成功！（ルーレット ' + a.roll + '）+' + S.ventureWin + '万円', S.ventureWin);
        gain(s, x, p, S.ventureWin);
      } else {
        log(s, x, p.id, p.name + ' の独立は失敗（ルーレット ' + a.roll + '）−' + S.ventureLoss + '万円', -S.ventureLoss);
        pay(s, x, p, S.ventureLoss);
      }
      resume(s, x);
    },
    bigbet(s, a, x) {
      const p = s.players[current(s)];
      if (a.amt === 0) log(s, x, p.id, p.name + ' は大勝負をしない');
      else {
        const hi = a.roll >= x.C.DAINI.hiFrom, win = (a.guess === 'hi') === hi;
        const what = (a.guess === 'hi' ? '大' : '小') + 'に ' + a.amt + '万円、ルーレット ' + a.roll;
        log(s, x, p.id, p.name + ' の大勝負（' + what + '）' + (win ? '当たり！' : 'はずれ'), win ? a.amt : -a.amt);
        if (win) gain(s, x, p, a.amt); else pay(s, x, p, a.amt);
      }
      resume(s, x);
    }
  };
  /* 選び終わったら、番を次の人へ */
  function resume(s, x) { s.step = { k: 'spin' }; endTurn(s, x); }
  const boardX = (s, x) => (x.board = x.board || boardOf(s, x.C), x);

  /* ===== 自動の番・代わりに回す ===== */
  /* 選び方：分かれ道は安全な道、職業は給料がいちばん高いカード（転職は上がる時だけ）、
     家・投資・独立・大勝負は「しない」、宴会は「とばす」（設計書 5.8） */
  function choose(s, C, rand, by, flag) {
    const pid = current(s);
    if (!pid) return null;
    const p = s.players[pid], st = s.step;
    const a = { by, for: pid, forTurn: s.turnNo, seed: 'a' + Math.floor(rand() * 2147483647).toString(36) };
    a[flag] = true;
    switch (st.k) {
      case 'spin': return Object.assign(a, { type: 'spin', roll: rollOf(rand) });
      case 'lane': {
        const ch = boardOf(s, C).cells[st.at].ch;
        return Object.assign(a, { type: 'lane', lane: C.CHAPTERS[ch].branch.a.safe ? 'a' : 'b' });
      }
      case 'job': {
        const best = st.cards.map(id => jobById(C, id)).sort((i, j) => j.salary - i.salary)[0];
        return Object.assign(a, { type: 'job', jobId: st.change && best.salary <= p.salary ? null : best.id });
      }
      case 'house': return Object.assign(a, { type: 'house', houseId: null });
      case 'invest': return Object.assign(a, { type: 'invest', num: null });
      case 'venture': return Object.assign(a, { type: 'venture', go: false });
      case 'bigbet': return Object.assign(a, { type: 'bigbet', amt: 0 });
      case 'party': return Object.assign(a, { type: 'partyResolve', res: { skip: true } });
      default: return null;
    }
  }
  /* 今の番の人が席を外している（away / auto）時だけ、その人の操作を返す */
  function autoAction(s, C, rand) {
    const pid = current(s);
    if (!pid || s.players[pid].away === 'no') return null;
    return choose(s, C, rand, pid, 'auto');
  }
  /* 「代わりに回す」：押した人（by）が、今の番の人の操作を同じ選び方でする */
  function proxyAction(s, C, rand, by) {
    const pid = current(s);
    return pid ? choose(s, C, rand, by || pid, 'proxy') : null;
  }

  /* ===== 称号 ===== */
  function titles(s, C) {
    if (s.phase !== 'result') return [];
    const ps = s.order.map(id => s.players[id]).filter(p => p.final);
    if (!ps.length) return [];
    const st = id => s.stats[id] || { paid: 0, partyOk: 0, harass: 0 };
    /* list の順で、値がいちばん大きい人（0 なら該当なし。同じなら先の人） */
    const best = (list, val) => {
      let top = null, v = 0;
      list.forEach(p => { const n = val(p); if (n > v) { v = n; top = p; } });
      return top && { pid: top.id, n: v };
    };
    const lastId = ps.slice().sort((i, j) => j.final.finish - i.final.finish)[0].id;
    const hits = p => {
      const pr = s.predictions[p.id];
      if (!pr) return 0;
      const among = (pr.among || []).filter(id => s.players[id] && s.players[id].final);
      const richest = among.sort((i, j) => s.players[i].final.rank - s.players[j].final.rank)[0];
      return (pr.richest === richest ? 1 : 0) + (pr.last === lastId ? 1 : 0);
    };
    const found = {
      shakkin: best(ps, p => p.debt),
      yoso: best(voices(s).map(id => s.players[id]), hits),   // 同じ数なら先にゴールした人
      harau: best(ps, p => st(p.id).paid),
      enkai: best(ps, p => st(p.id).partyOk),
      collector: best(ps, p => (p.items || []).length),
      kubi: best(ps, p => st(p.id).fired || 0)
    };
    return Object.keys(C.TITLES).filter(k => found[k]).map(k => ({
      id: k, name: C.TITLES[k].name, pid: found[k].pid, text: C.TITLES[k].text.replace('{n}', String(found[k].n))
    }));
  }

  function apply(state, action, C) {
    if (!canAct(state, action)) throw new RuleError('canAct ' + (action && action.type));
    const s = JSON.parse(JSON.stringify(state));
    const seed = action.seed || action.type;
    const x = { C, at: action.at || 0, seed, rand: rng(seed), board: null };
    handlers[action.type](s, action, x);
    return s;
  }

  root.JinseiRules = {
    VERSION, versionOf, RuleError, rng, rollFor, chapterLen, buildBoard, estimateMinutes, boardOf, newState, apply, canAct, current,
    autoAction, proxyAction, voices, titles, partyPay, itemEv
  };
})(typeof window !== 'undefined' ? window : globalThis);
