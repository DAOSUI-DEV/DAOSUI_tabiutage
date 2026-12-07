/* 旅宴ゲーム：ブラウザで動く小さなテストの道具。
   結果は <pre id="out"> に1行ずつ、合否は document.title（PASS n/n か FAIL k/n）に出す。
   tests/run.ps1 が Edge のヘッドレスモードでページを開き、title を読む。 */
(function () {
  'use strict';
  const cases = [];
  const BEAT_MS = 100;   // テスト中に置いておく合図の間隔（下の run を参照）
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const show = v => { try { return JSON.stringify(v); } catch (e) { return String(v); } };

  function fail(msg) { const e = new Error(msg); e.isAssert = true; throw e; }

  window.MiniTest = {
    test(name, fn) { cases.push({ name, fn }); },
    eq(actual, expected, msg) {
      if (!same(actual, expected)) fail((msg ? msg + '：' : '') + '期待 ' + show(expected) + ' / 実際 ' + show(actual));
    },
    ok(value, msg) { if (!value) fail(msg == null ? '偽だった' : '偽だった：' + show(msg)); },
    throws(fn, msg) {
      let threw = false;
      try { fn(); } catch (e) { threw = true; }
      if (!threw) fail(msg || '例外が出なかった');
    },
    async run() {
      const out = document.getElementById('out') || document.body.appendChild(document.createElement('pre'));
      out.id = 'out';
      const lines = [];
      let failed = 0;
      /* ヘッドレスの仮想時間は、暗号・圧縮の待ち（ほかのスレッドの仕事）の間、次のタイマーまで一気に進む。
         タイマーが1つもないと打ち切りの時刻まで飛んで「running」のまま終わるので、走っている間は短い合図を置いておく */
      const beat = setInterval(() => {}, BEAT_MS);
      try {
        for (const c of cases) {
          try { await c.fn(); lines.push('ok   ' + c.name); }
          catch (e) { failed++; lines.push('FAIL ' + c.name + ' — ' + (e && e.isAssert ? e.message : (e && e.stack || e))); }
        }
      } finally { clearInterval(beat); }
      out.textContent = lines.join('\n');
      document.title = (failed ? 'FAIL ' + failed : 'PASS ' + cases.length) + '/' + cases.length;
    }
  };
})();
