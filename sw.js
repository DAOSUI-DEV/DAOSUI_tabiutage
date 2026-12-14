/* 旅宴ゲーム：一度ひらいたらネットがなくても動くようにする */
const CACHE = 'tabiutage-v13';
const FILES = ['./', 'index.html', 'quiz.html', 'mission.html', 'oekaki.html', 'beer.html', 'hayaate.html', 'party.html', 'party/tug.js', 'party/darts.js', 'party/bomb.js', 'party/daruma.js', 'party/hockey.js', 'party/kart.js', 'jinsei.html', 'jinsei/rules.js', 'jinsei/content.js', 'jinsei/sync.js', 'jinsei/look.js', 'mqtt.min.js', 'fonts/dela.css'];
/* 人生道中すごろくは全員の版がそろわないと遊べない（ネットも必須）ので、まずサーバーを見る。
   これだけ待っても返ってこない・つながらない・見つからない時だけ、保存版を使う */
const FRESH_FIRST = /\/jinsei(\.html$|\/)/;
const FRESH_WAIT_MS = 3000;

/* 入れる時はブラウザの一時保存を使わず、サーバーから取り直す（古いファイルと新しいファイルが混ざらないように） */
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
/* このサイトのファイルは「?」より後ろを外した住所で1つだけ保存する
   （?openExternalBrowser=1 などがついても、取り直した最新版が次から使われるように） */
const sameOrigin = url => new URL(url).origin === self.location.origin;
const keyOf = url => { const u = new URL(url); return u.origin + u.pathname; };
/* 取り直す時も、ブラウザの一時保存（最大10分古い）ではなくサーバーに確かめる。ページ本体の移動はリダイレクトをブラウザに任せる */
function fetchFresh(req) {
  if (!sameOrigin(req.url)) return fetch(req);
  return fetch(req.url, { cache: 'no-cache', credentials: 'same-origin', redirect: req.mode === 'navigate' ? 'manual' : 'follow' });
}
/* まずサーバーの返事を待つ。FRESH_WAIT_MS たっても来なければ保存版、失敗・見つからない時も保存版（なければサーバーの返事のまま） */
function freshFirst(net, cached) {
  return new Promise((resolve, reject) => {
    let done = false;
    const give = r => { if (!done) { done = true; resolve(r); } };
    const fail = err => { if (!done) { done = true; reject(err); } };
    const timer = setTimeout(() => cached.then(hit => { if (hit) give(hit); }, () => {}), FRESH_WAIT_MS);
    net.then(res => {
      clearTimeout(timer);
      if (res.ok || res.type === 'opaqueredirect') { give(res); return; }
      cached.then(hit => give(hit || res), () => give(res));
    }, err => {
      clearTimeout(timer);
      cached.then(hit => (hit ? give(hit) : fail(err)), () => fail(err));
    });
  });
}
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const same = sameOrigin(req.url), key = same ? keyOf(req.url) : req;
  let saving = Promise.resolve();
  const net = fetchFresh(req).then(res => {
    /* 転送をたどった応答は保存しない（ページ移動に返すと Safari が開けない） */
    if (res && !res.redirected && (res.ok || res.type === 'opaque')) {
      const copy = res.clone();
      saving = caches.open(CACHE).then(c => c.put(key, copy)).catch(() => {});
    }
    return res;
  });
  e.waitUntil(net.then(() => saving, () => {}));   // 保存版を先に返しても、取り直しと保存は最後までやる
  const cached = caches.match(key);
  if (same && FRESH_FIRST.test(new URL(req.url).pathname)) { e.respondWith(freshFirst(net, cached)); return; }
  /* ほかのゲーム：保存してある版をすぐ返し、裏で最新に更新する（電波が弱くても待たされない） */
  e.respondWith(cached.then(hit => hit || net.catch(() => caches.match('index.html'))));
});
