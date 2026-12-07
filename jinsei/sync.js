/* 人生道中すごろく：通信（設計書 7.2）
  ・ゲームの状態は1つの JSON（通し番号 seq つき）。操作したスマホが「今の状態＋操作」で新しい状態を作り、
    seq を1つ増やして送る。受け取った側は seq が大きい方を使う。
  ・同じ seq がぶつかったら、書いたスマホの ID（writer）が小さい方を使う。負けた側には「もう一度押してね」を出す。
  ・中身はすべて暗号化してから送る（しくみは みんなで対戦 party.html と同じ。鍵はリンクの「#」より後ろだけ）。
  ・中継サーバーの保存（retained）が消えたり古かったりしたら、各スマホの手元の保存から置き直す（seq が大きい方が勝つ）。 */
(function (root) {
  'use strict';

  /* ===== 設定 ===== */
  const VERSION = 'j1';                  // rules.js・jinsei.html の版と同じ文字にそろえる（rules.js の VERSION を参照）
  const params = (() => { try { return new URLSearchParams(root.location ? root.location.search : ''); } catch (e) { return new URLSearchParams(''); } })();
  const TEST_BROKER = params.get('broker');
  /* 通信の中継（無料の公開サーバー）。この順に試し、移る時もこの順（最後の次は最初） */
  const BROKERS = TEST_BROKER ? [{ id: 't', url: TEST_BROKER }] : [
    { id: 'h', url: 'wss://broker.hivemq.com:8884/mqtt' },
    { id: 'e', url: 'wss://broker.emqx.io:8084/mqtt' },
    { id: 'c', url: 'wss://mqtt.eclipseprojects.io/mqtt' }
  ];
  const KEEP_SEC = 12 * 3600;            // サーバーの保存は12時間で自動で消える（MQTT 5 の有効期限）
  const HB_MS = 20000;                   // 「いるよ」を送る間隔
  const OFFLINE_MS = 60000;              // これだけ「いるよ」が届かなければ、つながっていない扱い
  const AUTO_MS = 1200;                  // 自動の番は1手ごとにこれだけあける
  const AUTO_BACKUP_MS = 5000;           // 書いた本人が続けない（すぐ閉じた・画面を消した）時、代わりに続けるまで（予備の順番ごとにこれだけ足す）
  const RESTORE_MS = 3000;               // つないでから、サーバーの保存が届くのを待つ時間
  const REPLACE_MS = 800;                // 古い状態を見つけた時、置き直すまでの待ち（＋ゆらぎ）。先にだれかが置き直したらやめる
  const REPLACE_JITTER_MS = 2000;
  const STUCK_MS = 3 * 60 * 1000;        // これだけつながらなければ「別の中継サーバーに移る」を出す
  const RETRY_MS = 5000;                 // 最初の接続に失敗した時、試し直すまで
  const OLD_MS = 10 * 60 * 1000;         // これより前のメッセージ（保存分を除く）は無視する
  const MAX_PLAIN = 1024 * 1024;         // 開いた中身の上限。圧縮を開いてこれを超えるものは捨てる（ふつうの進行は数十KB）
  const SAVE_PREFIX = 'tabi.jinsei.state.';
  const LOCAL_RET_PREFIX = 'tabi.jinsei.localret.';
  /* サーバーに見える置き場所の名前は意味のない1文字：b=進行（保存） c=みんなへ（いるよ） d=申し出（参加など） */
  const SUBS = { state: 'b', ev: 'c', up: 'd' };
  const SUBS_R = { b: 'state', c: 'ev', d: 'up' };
  const NG_TEXT = {
    bad: '開けなかった（鍵がちがう・書きかえられた・部屋の外から）',
    dup: '同じメッセージが2回届いた（2回目は無視）',
    old: '10分以上前のメッセージ（無視）',
    rule: '決まりに合わない進行（無視）',
    room: 'この部屋の進行ではない（無視）',
    ver: 'ちがう版のゲームの進行（無視。ページの再読み込みが必要）'
  };
  const ACTION_TEXT = {
    join: '参加', leave: '退出', setup: '設定', start: '開始', away: '席を外す', takeHost: '幹事の引き継ぎ',
    endNow: 'ここで清算', predict: '予想', partyPick: 'お題選び', partyTarget: '対決の相手', partyResolve: '宴会の結果',
    spin: 'ルーレット', lane: '分かれ道', job: '職業', house: '家', invest: '投資', venture: '独立', bigbet: '大勝負'
  };

  const warn = e => { try { console.warn(e); } catch (x) { /* 出せなくても止めない */ } };
  const realTimers = {
    after(ms, fn) { const id = setTimeout(fn, ms); return () => clearTimeout(id); },
    every(ms, fn) { const id = setInterval(fn, ms); return () => clearInterval(id); }
  };
  /* 端末内の保存（使えない環境でも落ちない） */
  const localStore = {
    get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }
  };
  function randomId(len) {
    const cs = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', buf = new Uint32Array(len);
    crypto.getRandomValues(buf);
    let s = '';
    for (let i = 0; i < len; i++) s += cs[buf[i] % cs.length];
    return s;
  }
  function b64u(bytes) {
    let s = '';
    for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function unb64u(str) {
    str = str.replace(/-/g, '+').replace(/_/g, '/');
    while (str.length % 4) str += '=';
    const bin = atob(str), b = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i);
    return b;
  }

  /* ===== 暗号化（party.html と同じしくみ。タグと追加認証データだけ人生道中すごろく用） =====
    ・鍵（32バイトの乱数）は幹事のスマホで作り、部屋のリンクの「#」より後ろにだけ入れる。
    ・中身は AES-GCM（256bit）で暗号化。サーバー上の置き場所の名前も鍵から作る。
    ・同じメッセージの再送は無視する。スマホごとに覚えるので、Room ごとに1つ作る。 */
  const tenc = new TextEncoder(), tdec = new TextDecoder();
  const canZip = typeof CompressionStream !== 'undefined' && typeof DecompressionStream !== 'undefined';
  async function zipBytes(bytes) {
    const st = new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate-raw'));
    return new Uint8Array(await new Response(st).arrayBuffer());
  }
  /* 開きながら大きさを数え、MAX_PLAIN を超えたらやめる（小さく送って巨大に広がるものでメモリを使い切らないように） */
  async function unzipBytes(bytes) {
    const rd = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
    const parts = [];
    let n = 0;
    for (;;) {
      const { done, value } = await rd.read();
      if (done) break;
      n += value.length;
      if (n > MAX_PLAIN) { rd.cancel().catch(() => {}); throw new Error('toobig'); }
      parts.push(value);
    }
    const out = new Uint8Array(n);
    let at = 0;
    parts.forEach(p => { out.set(p, at); at += p.length; });
    return out;
  }
  const newKey = () => b64u(crypto.getRandomValues(new Uint8Array(32)));
  function Sec() {
    return {
      key: null, kb: '', root: '', seen: new Set(), seenQ: [], mine: new Set(), mineQ: [],
      newKey,
      async use(kb) {
        const raw = unb64u(kb);
        if (raw.length !== 32) throw new Error('badkey');
        this.key = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
        const tag = tenc.encode('tabiutage/jinsei/'), all = new Uint8Array(tag.length + raw.length);
        all.set(tag); all.set(raw, tag.length);
        const hs = new Uint8Array(await crypto.subtle.digest('SHA-256', all));
        this.root = 'z/' + Array.from(hs.slice(0, 12), b => b.toString(16).padStart(2, '0')).join('');
        this.kb = kb;
      },
      remember(set, q, v) { set.add(v); q.push(v); if (q.length > 8000) set.delete(q.shift()); },
      async seal(sub, obj) {
        let body = tenc.encode(JSON.stringify({ t: Date.now(), d: obj })), ver = 1;
        if (body.length > 1200 && canZip) { body = await zipBytes(body); ver = 2; }
        const iv = crypto.getRandomValues(new Uint8Array(12));
        const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: tenc.encode('tj1|' + ver + '|' + sub) }, this.key, body));
        const out = new Uint8Array(13 + ct.length);
        out[0] = ver; out.set(iv, 1); out.set(ct, 13);
        this.remember(this.mine, this.mineQ, b64u(iv));
        return b64u(out);
      },
      async open(sub, wire) {
        if (!/^[A-Za-z0-9_-]{40,}$/.test(wire)) throw new Error('format');
        const b = unb64u(wire), ver = b[0];
        if ((ver !== 1 && ver !== 2) || b.length < 29) throw new Error('format');
        const iv = b.slice(1, 13);
        let pt;
        try { pt = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv, additionalData: tenc.encode('tj1|' + ver + '|' + sub) }, this.key, b.slice(13))); }
        catch (e) { throw new Error('decrypt'); }   // 鍵がちがう・書きかえられた
        if (ver === 2) pt = await unzipBytes(pt);   // 大きすぎる（toobig）・この端末に開く道具がない、は別のエラーになる
        return { iv: b64u(iv), msg: JSON.parse(tdec.decode(pt)) };
      },
      reset() { this.key = null; this.kb = ''; this.root = ''; this.seen.clear(); this.seenQ = []; this.mine.clear(); this.mineQ = []; }
    };
  }

  /* ===== 通り道（Transport） =====
    { url, connect(url?), publish(topic, payload, { retain, qos }), subscribe(topics), onMessage(fn), onStatus(fn), end() } */

  /* MQTT（party.html の tryConnect / connectTo をもとにする） */
  function tryConnect(url, ver, timeoutMs) {
    return new Promise((res, rej) => {
      if (typeof root.mqtt === 'undefined') return rej(new Error('nolib'));
      let done = false, c;
      const fail = why => { if (done) return; done = true; clearTimeout(t); try { c.end(true); } catch (e) { /* もう閉じている */ } rej(new Error(why)); };
      try { c = root.mqtt.connect(url, { clientId: 'c' + randomId(14), clean: true, keepalive: 20, reconnectPeriod: 2000, connectTimeout: timeoutMs, protocolVersion: ver }); }
      catch (e) { return rej(e); }
      const t = setTimeout(() => fail('timeout'), timeoutMs + 300);
      c.once('connect', () => { if (done) return; done = true; clearTimeout(t); res(c); });
      c.on('error', e => { if (e && (e.code === 1 || e.code === 132)) fail('proto'); });
      c.once('close', () => fail('closed'));
    });
  }
  async function connectTo(url, timeoutMs = 6000) {
    try { return await tryConnect(url, 5, timeoutMs); }
    catch (e) { if (e.message === 'timeout' || e.message === 'nolib') throw e; return tryConnect(url, 4, timeoutMs); }
  }
  function mqttTransport() {
    let client = null, url = '', topics = [], onMsg = () => {}, onStat = () => {};
    let gen = 0;   // つなぎ直すたびに増やす。つなぎ中に次のつなぎ直し（や end）が来たら、前のつなぎは後から終わっても捨てる
    const drop = c => { try { c.end(true); } catch (e) { /* もう閉じている */ } };
    return {
      get url() { return url; },
      /* url を省くと BROKERS を順に試す。つなぎ直す時は前の接続を閉じる */
      async connect(want) {
        /* もう同じ所につながっている（部屋を作る時に先につないだ）なら、つなぎ直さない */
        if (client && client.connected && (!want || want === url)) { onStat('up'); return; }   // 購読は subscribe() で済んでいる
        const my = ++gen;
        if (client) { const old = client; client = null; drop(old); }
        const list = want ? [want] : BROKERS.map(b => b.url);
        let c = null, err = null;
        for (const u of list) {
          try { c = await connectTo(u); } catch (e) { err = e; }
          if (my !== gen) { if (c) drop(c); return; }   // もう次のつなぎ直しが始まっている
          if (c) { url = u; break; }
        }
        if (!c) throw err || new Error('noconnect');
        client = c;
        c.on('message', (topic, buf, packet) => { if (c === client) onMsg(topic, buf ? buf.toString() : '', !!(packet && packet.retain)); });
        c.on('connect', () => { if (c === client) onStat('up'); });
        c.on('offline', () => { if (c === client) onStat('down'); });
        c.on('close', () => { if (c === client && !c.connected) onStat('down'); });
        if (topics.length) c.subscribe(topics, { qos: 1 });
        onStat('up');
      },
      publish(topic, payload, opt) {
        const c = client;
        if (!c) return;
        const o = { qos: (opt && opt.qos) || 0, retain: !!(opt && opt.retain) };
        if (o.retain && payload && c.options && c.options.protocolVersion === 5) o.properties = { messageExpiryInterval: KEEP_SEC };
        c.publish(topic, payload, o);
      },
      subscribe(list) { topics = list.slice(); if (client) client.subscribe(topics, { qos: 1 }); },
      onMessage(fn) { onMsg = fn; },
      onStatus(fn) { onStat = fn; },
      end() { gen++; const c = client; client = null; if (c) { try { c.end(false); } catch (e) { /* もう閉じている */ } } }
    };
  }
  /* 同じブラウザのタブ同士（?net=local）。保存分は localStorage に置く */
  function localTransport(room) {
    let ch = null, up = false, onMsg = () => {}, onStat = () => {};
    const subs = new Set(), retKey = t => LOCAL_RET_PREFIX + t;
    const later = fn => setTimeout(fn, 0);
    const deliverRetained = list => list.forEach(t => {
      let v = null;
      try { v = localStorage.getItem(retKey(t)); } catch (e) { /* 使えない環境 */ }
      if (v) later(() => { if (up) onMsg(t, v, true); });
    });
    return {
      url: 'local',
      async connect() {
        if (!ch) {
          ch = new BroadcastChannel('tabi-jinsei-' + room);
          ch.onmessage = e => { const d = e.data || {}; if (up && subs.has(d.topic)) onMsg(d.topic, String(d.payload || ''), false); };
        }
        up = true; onStat('up');
        deliverRetained([...subs]);
      },
      publish(topic, payload, opt) {
        if (!up) return;
        if (opt && opt.retain) {
          try { if (payload) localStorage.setItem(retKey(topic), payload); else localStorage.removeItem(retKey(topic)); } catch (e) { /* 使えない環境 */ }
        }
        ch.postMessage({ topic, payload });
        if (subs.has(topic)) later(() => { if (up) onMsg(topic, payload, false); });   // MQTT と同じく自分にも届く
      },
      subscribe(list) { const fresh = list.filter(t => !subs.has(t)); fresh.forEach(t => subs.add(t)); if (up) deliverRetained(fresh); },
      onMessage(fn) { onMsg = fn; },
      onStatus(fn) { onStat = fn; },
      end() { up = false; if (ch) { ch.close(); ch = null; } }
    };
  }
  function makeTransport(kind, room) { return kind === 'local' ? localTransport(room) : mqttTransport(); }

  /* テスト用の中継サーバー。保存分（retained）を持ち、届けるのは1拍あとにする。
     hold(true) の間は届けるのを止めてためておく（同時に書いた状況を作るため）。hold(false) でまとめて届ける */
  function FakeBus() {
    const ports = [], ret = new Map(), log = [], stats = { sent: 0, delivered: 0 };
    let held = null;
    const deliver = (p, topic, payload, retained) => {
      if (held) { held.push([p, topic, payload, retained]); return; }
      Promise.resolve().then(() => { stats.delivered++; if (p.up) p.onMsg(topic, payload, retained); });
    };
    return {
      log, stats,
      hold(on) {
        if (on) { held = held || []; return; }
        const q = held || [];
        held = null;
        q.forEach(args => deliver.apply(null, args));
      },
      transport() {
        const p = { id: ports.length + 1, up: false, subs: new Set(), onMsg: () => {}, onStat: () => {} };
        ports.push(p);
        return {
          id: p.id, url: 'fake',
          connect() {
            p.up = true; p.onStat('up');
            p.subs.forEach(t => { if (ret.has(t)) deliver(p, t, ret.get(t), true); });
            return Promise.resolve();
          },
          publish(topic, payload, opt) {
            if (!p.up) return;
            stats.sent++;
            log.push({ by: p.id, topic, retain: !!(opt && opt.retain) });
            if (opt && opt.retain) { if (payload) ret.set(topic, payload); else ret.delete(topic); }
            ports.forEach(q => { if (q.up && q.subs.has(topic)) deliver(q, topic, payload, false); });
          },
          subscribe(list) {
            list.forEach(t => {
              if (p.subs.has(t)) return;
              p.subs.add(t);
              if (p.up && ret.has(t)) deliver(p, t, ret.get(t), true);
            });
          },
          onMessage(fn) { p.onMsg = fn; },
          onStatus(fn) { p.onStat = fn; },
          end() { if (!p.up) return; p.up = false; p.onStat('down'); }
        };
      },
      drop(topic) { ret.delete(topic); },
      retained(topic) { return ret.get(topic); }
    };
  }

  /* ===== 部屋 =====
    opts = { transport, key, code, pid, R, C, onState, onPeers, onRequest, onStatus, onLog,
             now?, timers?, store?, initial?, url? }
      now / timers / store はテストで差し替える。initial は幹事が部屋を作る時の最初の状態、url はつなぐ中継サーバー。
    onStatus に来るもの：'up'（つながった）'down'（切れた）'stuck'（3分つながらない）'clash'（自分の操作が負けた）
      'version'（ちがう版のゲームの進行が届いた。ページの再読み込みが必要） */
  function Room(opts) {
    const { transport, key, code, pid, R, C } = opts;
    const noop = () => {};
    const cb = {
      onState: opts.onState || noop, onPeers: opts.onPeers || noop, onRequest: opts.onRequest || noop,
      onStatus: opts.onStatus || noop, onLog: opts.onLog || noop
    };
    const now = opts.now || (() => Date.now());
    const timers = opts.timers || realTimers;
    const store = opts.store || localStore;
    const watch = opts.watch === true;   // 観戦：受け取るだけ。進行も「いるよ」も申し出も送らない（名簿にも、つながっている人にも入らない）
    const saveKey = SAVE_PREFIX + code;
    const sec = Sec();
    const tm = { hb: null, restore: null, replace: null, auto: null, stuck: null, retry: null };
    const cancel = k => { if (tm[k]) { tm[k](); tm[k] = null; } };
    const lastSeen = {}, lastHi = {};   // lastSeen は何か届いた時刻、lastHi は「いるよ」が届いた時刻
    let state = null, closed = false, up = false, reported = '', fresh = false, announce = false, switching = false, peersKey = '';
    let verTold = false;   // 版ちがいは1回だけ知らせる
    let rxChain = Promise.resolve();

    const VER = R.versionOf(C);   // この部屋で使う版。ちがう版の状態は使わない（盤が食い違うので）
    const shapeOk = m => !!m && m.v === 1 && Number.isInteger(m.seq) && m.seq >= 0 && typeof m.writer === 'string' &&
      !!m.room && m.room.code === code && !!m.players && typeof m.players === 'object' && Array.isArray(m.order) && typeof m.phase === 'string';
    const valid = m => shapeOk(m) && m.room.ver === VER;
    /* a が b より新しい（勝つ）なら正：seq が大きい方、同じなら writer が小さい方 */
    const compare = (a, b) => (a.seq !== b.seq ? a.seq - b.seq : a.writer === b.writer ? 0 : a.writer < b.writer ? 1 : -1);
    const save = () => store.set(saveKey, state);
    /* 画面の描き直しで例外が出ても、送る・受け取るは止めない */
    function adopt(s) { state = s; save(); try { cb.onState(s); } catch (e) { warn(e); } }

    /* 手元の保存があればそこから。なければ幹事が作った最初の状態（つながったらすぐ置く） */
    const saved = store.get(saveKey, null);
    if (valid(saved)) state = saved;
    else if (opts.initial && valid(opts.initial)) { state = opts.initial; save(); announce = true; }

    /* ===== 送る ===== */
    const nameIn = (s, id) => { const p = s && s.players && s.players[id]; return p ? p.name : String(id); };
    function summarize(sub, m) {
      if (sub === 'state') {
        const where = m.phase === 'lobby' ? '待合室' : m.phase === 'play' ? 'ゲーム中' : '結果';
        const what = m.last ? (ACTION_TEXT[m.last.type] || '操作') + '（' + nameIn(m, m.last.by) + '）' : '部屋を作った';
        return '進行 #' + m.seq + '：' + where + '・' + what;
      }
      if (sub === 'ev') return m.k === 'hi' ? 'いるよ：' + nameIn(state, m.f) : 'みんなへ';
      return m.k === 'join' ? '参加の申し出：' + String(m.name || '') : '申し出：' + String(m.k || '');
    }
    const isQuiet = (sub, m) => sub === 'ev' && m.k === 'hi';
    const QOS = { state: 1, ev: 0, up: 1 };
    function publish(sub, obj, retain) {
      if (watch) return Promise.resolve();
      const p = txChain.then(async () => {
        if (closed) return;
        const wire = await sec.seal(sub, obj);
        transport.publish(sec.root + '/' + SUBS[sub], wire, { retain: !!retain, qos: QOS[sub] });
        cb.onLog({ dir: 'tx', sub, sum: summarize(sub, obj), wire, quiet: isQuiet(sub, obj) });
      }).catch(warn);
      txChain = p;
      return p;
    }
    /* 今の状態をサーバーに置く（置き直す） */
    function publishState() { fresh = true; cancel('replace'); return publish('state', state, true); }
    function scheduleReplace() {
      if (tm.replace || !state) return;
      tm.replace = timers.after(REPLACE_MS + Math.floor(Math.random() * REPLACE_JITTER_MS), () => {
        tm.replace = null;
        if (state && up && !closed) publishState();
      });
    }

    /* ===== 書く ===== */
    function write(action) {
      if (closed || watch || !state || !action) return Promise.resolve(false);
      const a = Object.assign({}, action, { at: now() });
      if (typeof a.seed !== 'string' || !a.seed) a.seed = randomId(10);   // 乱数の種（なければマスの出来事などが毎回同じになる）
      if (!R.canAct(state, a)) return Promise.resolve(false);
      let next;
      try { next = R.apply(state, a, C); }
      catch (e) { if (!(e instanceof R.RuleError)) warn(e); return Promise.resolve(false); }
      next.seq = state.seq + 1; next.writer = pid; next.last = a; next.at = a.at;
      next.base = state.writer;   // 親（どの状態に当てはめたか）。別の枝から来た seq+1 を見分ける
      adopt(next);
      const p = publishState();
      scheduleAuto();
      return p.then(() => true);
    }
    /* 自動の番：直前の番を書いたスマホが、1手ずつあけて続けて書く（設計書 5.8）。
       書いた本人がすぐ閉じた・画面を消した時のために、ほかのスマホも待つ。予備の順番（backupRank）が k 番目の人は
       AUTO_BACKUP_MS×(k+1) たってもだれも書かなければ続ける（前の順番の人も画面を消していたら、次の人が続ける） */
    function scheduleAuto() {
      cancel('auto');
      const s = state;
      if (closed || watch || !s || s.phase !== 'play' || !s.players[pid]) return;
      const cur = R.current(s);
      if (!cur || !s.players[cur] || s.players[cur].away === 'no') return;
      const mine = s.writer === pid, rank = mine ? 0 : backupRank(s);
      if (rank < 0) return;
      tm.auto = timers.after(mine ? AUTO_MS : AUTO_BACKUP_MS * (rank + 1), () => {
        tm.auto = null;
        if (closed || state !== s) return;   // その間にだれかが書いた
        const a = R.autoAction(s, C, Math.random);
        if (a) write(a);
      });
    }
    /* 予備の順番：今の番から順に、席にいてつながっている人（書いた本人を除く）の中で自分が何番目か。入っていなければ -1 */
    function backupRank(s) {
      let k = 0;
      for (let j = 0; j < s.order.length; j++) {
        const id = s.order[(s.turn + j) % s.order.length], p = s.players[id];
        if (!p || p.away !== 'no' || id === s.writer || !isOnline(id)) continue;
        if (id === pid) return k;
        k++;
      }
      return -1;
    }
    function request(msg) { publish('up', Object.assign({}, msg, { f: pid })); }

    /* ===== つながっている人 ===== */
    function isOnline(id) {
      if (id === pid) return up;
      return lastSeen[id] != null && now() - lastSeen[id] < OFFLINE_MS;
    }
    function emitPeers() {
      const ids = new Set(Object.keys(lastSeen).filter(isOnline));
      if (up) ids.add(pid);
      const list = [...ids].sort(), k = list.join(',');
      if (k !== peersKey) { peersKey = k; cb.onPeers(list); }
    }
    function markSeen(id) { lastSeen[id] = now(); emitPeers(); }
    /* how：'re' は返事、'new' はつないだ直後（開き直した・つなぎ直した。相手の顔ぶれを知らないので返事がほしい） */
    const sendHi = how => publish('ev', how === 're' ? { k: 'hi', f: pid, re: true } : how === 'new' ? { k: 'hi', f: pid, n: true } : { k: 'hi', f: pid });
    /* まとめ役：待合室は幹事。ゲーム中は今の番の人から順に、つながっていて席を外していない最初の人 */
    function isCoordinator() {
      const s = state;
      if (!s || !s.players[pid]) return false;
      if (s.phase !== 'play') return s.room.hostId === pid;
      for (let k = 0; k < s.order.length; k++) {
        const id = s.order[(s.turn + k) % s.order.length], p = s.players[id];
        if (p && p.away === 'no' && isOnline(id)) return id === pid;
      }
      return false;
    }

    /* ===== 受け取る（1本の Promise チェーンで順番に） ===== */
    const ng = (sub, why, wire) => cb.onLog({ dir: 'ng', sub, why, sum: NG_TEXT[why], wire: wire || '' });
    async function handle(topic, payload, retained) {
      if (closed) return;
      const prefix = sec.root + '/';
      const sub = topic.startsWith(prefix) ? SUBS_R[topic.slice(prefix.length)] : null;
      if (!sub) return ng('?', 'bad', payload);
      if (!payload) {   // サーバーの保存を消す合図：手元の状態を置き直す
        cb.onLog({ dir: 'rx', sub, sum: 'サーバーの保存分が消えた（中身なし）', wire: '' });
        if (sub === 'state' && state) scheduleReplace();
        return;
      }
      let o;
      try { o = await sec.open(sub, payload); }
      catch (e) {
        /* 進行の置き場所に、鍵で開けないもの・形のちがうものが置かれた（保存分が上書きされたかもしれない）：手元の状態を置き直す。
           開けたのに大きすぎる・この端末に開く道具がない、の時は置き直さない（置き直しが続いてしまうので） */
        if (sub === 'state' && state && (e.message === 'decrypt' || e.message === 'format')) scheduleReplace();
        return ng(sub, 'bad', payload);
      }
      const own = sec.mine.has(o.iv);
      /* 保存分は、つなぎ直すたびにもう一度届くので、重複・古さの判定から外す */
      if (!retained) {
        if (sec.seen.has(o.iv)) return ng(sub, 'dup', payload);
        sec.remember(sec.seen, sec.seenQ, o.iv);
        if (!own && Math.abs(Date.now() - (+o.msg.t || 0)) > OLD_MS) return ng(sub, 'old', payload);
      }
      if (own && !(sub === 'state' && retained)) return;   // 自分が送ったものは、送った時にもう処理してある
      const m = o.msg.d;
      if (!m || typeof m !== 'object') return ng(sub, 'bad', payload);
      cb.onLog({ dir: 'rx', sub, sum: summarize(sub, m), wire: payload, quiet: isQuiet(sub, m) });
      if (sub === 'state') return onStateMsg(m, payload);
      if (typeof m.f !== 'string' || !m.f) return;
      if (sub === 'ev') {
        if (m.k !== 'hi') return;
        /* はじめて「いるよ」をくれた人・つないだ直後の人には返す（返事には返さない）。申し出が先に届いていても返す */
        const known = lastHi[m.f] != null && now() - lastHi[m.f] < OFFLINE_MS;
        lastHi[m.f] = now();
        markSeen(m.f);
        if ((!known || m.n) && !m.re && up) sendHi('re');
        return;
      }
      onUp(m);
    }
    function onStateMsg(m, wire) {
      if (!shapeOk(m)) return ng('state', 'room', wire);
      if (m.room.ver !== VER) {   // ちがう版のゲームで書かれた（このスマホか相手のページが古い）
        ng('state', 'ver', wire);
        if (!verTold) { verTold = true; cb.onStatus('version'); }
        return;
      }
      /* writer は「書いた人」で「送った人」ではない（置き直しもある）ので、つながっている判断には使わない */
      if (!state) { fresh = true; adopt(m); scheduleAuto(); return; }
      const d = compare(m, state);
      if (d === 0) { fresh = true; cancel('replace'); return; }
      if (d < 0) {   // 手元の方が新しい：サーバーの保存を置き直す（書いた本人はすぐ、ほかの人は少し待って）
        if (state.writer === pid) publishState(); else scheduleReplace();
        return;
      }
      /* 手元の状態の続き（親が同じ）なら、操作が決まりに合うか確かめる。別の枝の続きなら確かめようがないので、新しい方として使う */
      const child = m.seq === state.seq + 1 && (m.base === undefined || m.base === state.writer);
      if (child && !(m.last && R.canAct(state, m.last))) return ng('state', 'rule', wire);
      /* 自分の書き込みが負けた。自動の番を代わりに書いただけなら、本人は何も押していないので知らせない */
      const lost = m.seq === state.seq && state.writer === pid && !(state.last && state.last.auto === true);
      fresh = true; cancel('replace');
      adopt(m);
      scheduleAuto();
      if (lost) cb.onStatus('clash');
    }
    function onUp(m) {
      markSeen(m.f);
      if (m.k === 'join') {
        if (state && !state.players[m.f] && isCoordinator()) write({ type: 'join', by: m.f, id: m.f, name: String(m.name || '') });
        return;
      }
      cb.onRequest(m);
    }

    /* ===== つなぐ・切れる ===== */
    function report(kind) { if (reported !== kind) { reported = kind; cb.onStatus(kind); } }
    function onTransportStatus(kind) {
      if (closed) return;
      if (kind === 'up') {
        if (up) return;
        up = true; fresh = false;
        cancel('stuck');
        sendHi('new');
        if (!tm.hb) tm.hb = timers.every(HB_MS, () => { if (up) sendHi(); emitPeers(); });
        if ((announce || switching) && state) publishState();   // 作ったばかりの部屋・移った先には、すぐ置く
        announce = false; switching = false;
        cancel('restore');
        tm.restore = timers.after(RESTORE_MS, () => { tm.restore = null; if (!fresh && state && up && !closed) publishState(); });
        emitPeers();
        report('up');
        return;
      }
      up = false;
      if (!tm.stuck) tm.stuck = timers.after(STUCK_MS, () => { tm.stuck = null; if (!up && !closed) cb.onStatus('stuck'); });
      emitPeers();
      report('down');
    }
    async function connect(url) {
      try { await transport.connect(url); }
      catch (e) {
        warn(e);
        onTransportStatus('down');
        if (!closed) tm.retry = timers.after(RETRY_MS, () => { tm.retry = null; if (!closed) connect(url); });
      }
    }
    /* 別の中継サーバーに移る（HiveMQ → EMQX → Eclipse → 最初に戻る）。移ったら手元の最新状態を置き直す */
    async function switchBroker() {
      if (closed) return;
      cancel('retry');
      const i = BROKERS.findIndex(b => b.url === transport.url);
      up = false; switching = true;
      await connect(BROKERS[(i + 1) % BROKERS.length].url);
    }
    const initP = (async () => {
      await sec.use(key);
      transport.onMessage((topic, payload, retained) => {
        rxChain = rxChain.then(() => handle(topic, payload, retained)).catch(warn);
      });
      transport.onStatus(onTransportStatus);
      transport.subscribe(Object.keys(SUBS_R).map(c => sec.root + '/' + c));
      await connect(opts.url);
    })().catch(warn);
    let txChain = initP;
    if (state) Promise.resolve().then(() => { if (!closed && state) cb.onState(state); });

    /* 送受信がすべて終わるまで待つ */
    async function idle() {
      await initP;
      for (;;) {
        const t = txChain, r = rxChain;
        await Promise.all([t, r]);
        if (t === txChain && r === rxChain) return;
      }
    }
    async function close() {
      if (closed) return;
      await idle();
      closed = true;
      Object.keys(tm).forEach(cancel);
      try { transport.end(); } catch (e) { warn(e); }
    }

    return {
      get state() { return state; },
      get url() { return transport.url; },
      get root() { return sec.root; },   // サーバーでの置き場所（通信ログに出す）
      write, request, isOnline, isCoordinator, switchBroker, close, idle
    };
  }

  root.JinseiSync = { VERSION, BROKERS, KEEP_SEC, SUBS, newKey, Sec, FakeBus, makeTransport, Room };
})(typeof window !== 'undefined' ? window : globalThis);
