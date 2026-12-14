/* 人生道中すごろく：見た目の部品（window.JinseiLook）
   マスの色と絵文字・くねくね道の並び・コマのピンの選び方・ルーレットの図。
   ルールや通信には関わらない（ここを変えても版は上げなくていい）。色はライト／ダーク共通（盤は「物」なので同じ色）。
   文字（fg）と地（bg）のコントラストは 4.5 以上（tests/jinsei-look.html で確かめる）。 */
(function () {
  'use strict';

  /* 特別なマス：絵文字・名前・地の色・下のふち（影）・文字の色 */
  const CELL_LOOK = {
    start:     { icon: '🚩', label: 'スタート', bg: '#ff8a65', edge: '#d9603b', fg: '#3d1200' },
    party:     { icon: '🎉', label: '宴会',     bg: '#ffb627', edge: '#d98a00', fg: '#3b2300' },
    payday:    { icon: '💴', label: '給料日',   bg: '#7bd88f', edge: '#3fae58', fg: '#0f3d1b' },
    branch:    { icon: '🪧', label: '分かれ道', bg: '#b69cff', edge: '#8a6be6', fg: '#24125e' },
    gate:      { icon: '⛩️', label: '門',       bg: '#ff6b6b', edge: '#d24343', fg: '#4a0a0a' },
    goal:      { icon: '🏁', label: 'ゴール',   bg: '#ffd23f', edge: '#d9a800', fg: '#3b2a00' },
    jobchange: { icon: '💼', label: '転職',     bg: '#6cc4ff', edge: '#3496d6', fg: '#06304d' },
    invest:    { icon: '📈', label: '投資',     bg: '#5fd4c4', edge: '#2fa898', fg: '#053b34' },
    venture:   { icon: '🏪', label: '独立',     bg: '#ff9fce', edge: '#e06aa5', fg: '#5a0f36' },
    item:      { icon: '🎁', label: 'アイテム', bg: '#f3c4ff', edge: '#c98ae0', fg: '#45104f' },
    jinji:     { icon: '📋', label: '人事',     bg: '#c9d6ea', edge: '#8ea3c4', fg: '#16243d' }
  };
  /* ふつうのマス：パステル4色を盤の通し番号で順に使う（帯が進んでも同じマスは同じ色） */
  const NORMAL_TONES = [
    { bg: '#ffd9e4', edge: '#f0a9bf', fg: '#6b1d3a' },
    { bg: '#fff0b8', edge: '#e8cf6e', fg: '#5a4300' },
    { bg: '#d4f1ff', edge: '#97cfe9', fg: '#0d3d57' },
    { bg: '#dcf5d0', edge: '#a3d48c', fg: '#1e4a12' }
  ];
  function lookOf(cell, index) {
    const sp = CELL_LOOK[cell.t];
    if (sp) return sp;
    const tone = NORMAL_TONES[((index % NORMAL_TONES.length) + NORMAL_TONES.length) % NORMAL_TONES.length];
    return { icon: '', label: '', bg: tone.bg, edge: tone.edge, fg: tone.fg };
  }

  /* くねくね道：k 番目のマスを何段目・何列目に置くか（1 から数える。2段目・4段目…は右から左） */
  function snakeCells(n, cols) {
    const out = [];
    for (let k = 0; k < n; k++) {
      const row = Math.floor(k / cols) + 1, w = k % cols;
      out.push({ row, col: row % 2 ? w + 1 : cols - w });
    }
    return out;
  }
  /* 道の線：マスの中心を順につなぐ点（0〜100 の箱。SVG は preserveAspectRatio="none" で帯に合わせる） */
  const num = v => String(+v.toFixed(2));
  function roadPoints(n, cols) {
    const rows = Math.max(1, Math.ceil(n / cols));
    return snakeCells(n, cols).map(p => num((p.col - 0.5) * 100 / cols) + ',' + num((p.row - 0.5) * 100 / rows)).join(' ');
  }

  /* 1マスに出すコマのピン：自分を先に max 個まで。残りは人数だけ返す（「+N」で出す） */
  function pickPins(ids, me, max) {
    const list = ids.indexOf(me) >= 0 ? [me].concat(ids.filter(id => id !== me)) : ids.slice();
    return { shown: list.slice(0, max), more: Math.max(0, list.length - max) };
  }

  /* ルーレット：1〜10 を虹色に。数字 n は上から (n-1)×36 度（jinsei.html の spinWheel の角度と同じ決まり） */
  const WHEEL_COLORS = ['#ff5a5f', '#ff9f1c', '#ffc93c', '#8fd14f', '#32c26a', '#22b8a7', '#38a3f1', '#4f6bff', '#9b5cff', '#ff6fb5'];
  const WEDGE_R = 90, NUM_R = 64, PEG_R = 93;
  const at = (deg, r) => { const a = deg * Math.PI / 180; return [(r * Math.sin(a)).toFixed(2), (-r * Math.cos(a)).toFixed(2)]; };
  function wheelSvg() {
    let s = '<circle r="99" fill="#ffffff"/><circle r="96" fill="#e3a20d"/>';
    WHEEL_COLORS.forEach((color, i) => {
      const c = i * 36, a = at(c - 18, WEDGE_R), b = at(c + 18, WEDGE_R);
      s += '<path class="wedge" d="M0 0 L' + a.join(' ') + ' A' + WEDGE_R + ' ' + WEDGE_R + ' 0 0 1 ' + b.join(' ') + ' Z" fill="' + color + '" stroke="#ffffff" stroke-width="2.5"/>';
      s += '<text transform="rotate(' + c + ') translate(0 -' + NUM_R + ')" text-anchor="middle" dominant-baseline="central" ' +
        'font-family="Dela Gothic One, sans-serif" font-size="27" fill="#ffffff" stroke="#3a2350" stroke-opacity="0.6" stroke-width="5" paint-order="stroke">' + (i + 1) + '</text>';
    });
    for (let i = 0; i < 10; i++) {
      const p = at(i * 36 + 18, PEG_R);
      s += '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="3.6" fill="#ffffff" stroke="#c98a00" stroke-width="1"/>';
    }
    return s + '<circle r="30" fill="#ffffff" stroke="#f1e2b8" stroke-width="3"/><circle r="19" fill="#e3a20d"/>' +
      '<circle r="12" fill="#ffd45e"/><ellipse cx="-5" cy="-6" rx="5" ry="3.2" fill="#ffffff" opacity="0.8"/>';
  }

  window.JinseiLook = { CELL_LOOK, NORMAL_TONES, lookOf, snakeCells, roadPoints, pickPins, WHEEL_COLORS, wheelSvg };
})();
