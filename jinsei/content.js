/* 人生道中すごろく：マス・お題・職業の文言と数値。
   ルール（jinsei/rules.js）はここに書いた値だけを使う。お金の単位は「万円」。
   道（分かれ道の2本）は、a = 賭ける道（risky）、b = 安全な道（calm）にそろえている。 */
(function (root) {
  'use strict';
  const C = {};

  C.MONEY = { start: 100, debtUnit: 100, debtRate: 1.1, goalBonus: [300, 200, 150, 100, 80, 60, 50, 40, 30, 20] };
  /* 1回の番にかかる時間の見込み（秒）。選ぶ番は合計 choiceSec。k はシミュレーションで合わせる補正 */
  C.TIMING = { normalSec: 25, partySec: 90, choiceSec: 40, k: 1.0 };
  C.LIMITS = { chapterMin: 12, chapterMax: 45, lane: 5, logMax: 30, nameMax: 10, topicMax: 60, customMax: 30 };
  C.MODES = {
    1: ['seishun', 'shigoto'],
    2: ['seishun', 'shigoto', 'kazoku'],
    3: ['seishun', 'shigoto', 'kazoku', 'shobu'],
    5: ['seishun', 'shigoto', 'kazoku', 'shobu', 'daini']
  };

  C.CHAPTERS = {
    seishun: {
      id: 'seishun', title: '青春', partyRate: 0.3, paydayEvery: 0, specials: [],
      branch: {
        a: { label: '修行の道', safe: false, extra: 3, cost: 50, mood: 'risky', mark: 'shugyo' },
        b: { label: 'すぐ働く道', safe: true, extra: 0, cost: 0, mood: 'calm' }
      },
      gate: { kind: 'job', text: '青春の門：職業を選ぶ' },
      squares: [
        { id: 'se-kintore', text: '筋トレに目覚めて毎日3時間。やりすぎて風邪をひく。治療費5万円、1回休み', fx: [{ k: 'pay', amt: 5 }, { k: 'skip', n: 1 }], tags: ['sick'] },
        { id: 'se-bunkasai', text: '文化祭で張り切りすぎて、実行委員長より目立ってしまう。人気者ボーナス＋10万円', fx: [{ k: 'gain', amt: 10 }], mood: 'calm' },
        { id: 'se-takarakuji', text: '駄菓子屋のくじで特賞。お店のおばちゃんが一番おどろく。＋20万円', fx: [{ k: 'gain', amt: 20 }], mood: 'risky' }
      ]
    },
    shigoto: {
      id: 'shigoto', title: 'しごと', partyRate: 0.3, paydayEvery: 6, specials: [{ t: 'jobchange', n: 1 }],
      branch: {
        a: { label: '出世コース', safe: false, extra: 0, cost: 0, mood: 'risky' },
        b: { label: '安定コース', safe: true, extra: 0, cost: 0, mood: 'calm' }
      },
      gate: { kind: 'promote', text: 'しごとの門：昇進の判定' },
      squares: [
        { id: 'sh-harasu', text: '飲み会で武勇伝を3時間語って、ハラスメント認定。慰謝料50万円を払う', fx: [{ k: 'pay', amt: 50 }], tags: ['harass'] },
        { id: 'sh-remote', text: 'リモート会議でカメラをつけたまま寝ていた。評価が下がって −20万円', fx: [{ k: 'pay', amt: 20 }], tags: ['remote'], mood: 'calm' },
        { id: 'sh-shacho', text: '社長のギャグに全力で笑ったら、特別ボーナス＋30万円', fx: [{ k: 'gain', amt: 30 }], mood: 'risky' }
      ]
    },
    kazoku: {
      id: 'kazoku', title: '家族・住まい', partyRate: 0.3, paydayEvery: 6, specials: [],
      branch: {
        a: { label: '都会', safe: false, extra: 0, cost: 0, mood: 'risky' },
        b: { label: '田舎', safe: true, extra: 0, cost: 0, mood: 'calm' }
      },
      gate: { kind: 'house', text: '家族の門：家を買う' },
      squares: [
        { id: 'ka-neko', text: '飼い猫が家の主になる。給料日のたびに「猫への上納金」2万円', fx: [{ k: 'pet' }, { k: 'upkeep', amt: 2 }] },
        { id: 'ka-kekkon', text: '結婚！　全員からご祝儀をもらう', fx: [{ k: 'marry' }, { k: 'fromAll', amt: 10 }], mood: 'calm' },
        { id: 'ka-kodomo', text: '子どもが生まれる。全員からお祝いをもらう', fx: [{ k: 'kid' }, { k: 'fromAll', amt: 5 }], mood: 'risky' }
      ]
    },
    shobu: {
      id: 'shobu', title: '勝負', partyRate: 0.3, paydayEvery: 6, specials: [{ t: 'invest', n: 1 }, { t: 'venture', n: 1 }],
      branch: {
        a: { label: '大勝負', safe: false, extra: 0, cost: 0, mood: 'risky' },
        b: { label: '堅実', safe: true, extra: 0, cost: 0, mood: 'calm' }
      },
      gate: { kind: 'settle', text: '勝負の門：決算' },
      squares: [
        { id: 'sb-sauna', text: 'サウナ事業を始めたら、自分がととのいすぎて営業しない。−100万円', fx: [{ k: 'pay', amt: 100 }] },
        { id: 'sb-kabu', text: '何となく買った株が大当たり。＋（ルーレット×20）万円', fx: [{ k: 'gainRoll', mul: 20 }], mood: 'risky' },
        { id: 'sb-chokin', text: 'こつこつ貯金が実を結ぶ。＋50万円', fx: [{ k: 'gain', amt: 50 }], mood: 'calm' }
      ]
    },
    daini: {
      id: 'daini', title: '第二の人生', partyRate: 0.3, paydayEvery: 6, specials: [],
      branch: {
        a: { label: 'もうひと花', safe: false, extra: 0, cost: 0, mood: 'risky' },
        b: { label: 'のんびり', safe: true, extra: 0, cost: 0, mood: 'calm' }
      },
      gate: { kind: 'bigbet', text: '最後の大勝負' },
      squares: [
        { id: 'dn-mago', text: '孫に流行りの言葉を使ったら、3年前の言葉だった。同情されておこづかい＋5万円', fx: [{ k: 'gain', amt: 5 }] },
        { id: 'dn-shumi', text: '趣味の陶芸で作った皿が高値で売れる。＋80万円', fx: [{ k: 'gain', amt: 80 }], mood: 'risky' },
        { id: 'dn-sanpo', text: '朝の散歩で体の調子がいい。病院代が浮いて＋30万円', fx: [{ k: 'gain', amt: 30 }], mood: 'calm' }
      ]
    }
  };

  root.JinseiContent = C;
})(typeof window !== 'undefined' ? window : globalThis);
