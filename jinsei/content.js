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

  /* 職業。tier: basic = 誰でも、shugyo = 修行の道を通った人だけ。
     特技（skill）はマスのタグ（tags）か宴会の種類で判定する */
  C.JOBS = [
    { id: 'kaisha', name: '会社員', salary: 30, tier: 'basic', skill: { kind: 'promoteEasy' }, skillText: '昇進しやすい（しごとの門でルーレット2以上なら昇進）' },
    { id: 'ryori', name: '料理人', salary: 25, tier: 'basic', skill: { kind: 'tagBonus', tag: 'food', amt: 10 }, skillText: '「食べ物」のマスで＋10万円' },
    { id: 'sensei', name: '先生', salary: 25, tier: 'basic', skill: { kind: 'questionBonus', amt: 5 }, skillText: '質問マスで答えると＋5万円' },
    { id: 'ryoshi', name: '漁師', salary: 25, tier: 'basic', skill: { kind: 'tagBonus', tag: 'sea', amt: 15 }, skillText: '「海」のマスで＋15万円' },
    { id: 'noka', name: '農家', salary: 20, tier: 'basic', skill: { kind: 'laneBonus', lane: 'b', ch: 'kazoku', amt: 30 }, skillText: '家族の章で「田舎」を選ぶと＋30万円' },
    { id: 'haishin', name: '配信者', salary: 30, tier: 'basic', skill: { kind: 'salaryRoll' }, skillText: '給料日の額がルーレットで変わる（給料×ルーレット÷5）' },
    { id: 'geinin', name: '芸人', salary: 20, tier: 'basic', skill: { kind: 'kanpaiBonus', amt: 10 }, skillText: '乾杯マスで＋10万円' },
    { id: 'wakadanna', name: '旅館の若旦那/若女将', salary: 25, tier: 'basic', skill: { kind: 'partyBonus', amt: 5 }, skillText: '宴会マスのお題をこなすと＋5万円' },
    { id: 'isha', name: '医者', salary: 50, tier: 'shugyo', skill: { kind: 'tagFree', tag: 'sick' }, skillText: '「病気・ケガ」のマスで払わない' },
    { id: 'engineer', name: 'エンジニア', salary: 45, tier: 'shugyo', skill: { kind: 'tagFree', tag: 'remote' }, skillText: '「リモート」のマスで払わない' },
    { id: 'bengoshi', name: '弁護士', salary: 50, tier: 'shugyo', skill: { kind: 'tagHalf', tag: 'trouble' }, skillText: '「トラブル」のマスで払う額が半分' },
    { id: 'shacho', name: '社長', salary: 60, tier: 'shugyo', skill: { kind: 'tagDouble', tag: 'harass' }, skillText: '給料はいちばん高いけど「ハラスメント」のマスで2倍払う' }
  ];
  /* 家族の門で買える家（3軒が出る）。清算でルーレットの倍率をかけて売る */
  C.HOUSES = [
    { id: 'boro', name: '壁がうすいアパート（隣のくしゃみで起きる）', price: 40 },
    { id: 'trailer', name: 'トレーラーハウス（気分で引っ越せる）', price: 60 },
    { id: 'danchi', name: '団地の角部屋（夕日がきれい）', price: 80 },
    { id: 'kominka', name: '古民家（虫も家族になる）', price: 120 },
    { id: 'ikkodate', name: '庭つき一戸建て（草むしりが一生続く）', price: 150 },
    { id: 'tower', name: 'タワマンの2階（エレベーターを待つ方が長い）', price: 220 },
    { id: 'yokan', name: '築100年の洋館（たまに知らない足音がする）', price: 300 }
  ];
  /* 清算の時の家の売値の倍率（ルーレット 1〜10） */
  C.HOUSE_SALE = [0.5, 0.6, 0.8, 0.9, 1.0, 1.1, 1.2, 1.4, 1.7, 2.0];
  C.PROMOTE = { line: 4, easyLine: 2, amt: 10 };
  C.SHOBU = { investCost: 100, dividend: 30, ventureLine: 7, ventureWin: 500, ventureLoss: 300 };
  /* 勝負の門（決算）：ルーレット×mul 万円 ＋ 投資していれば配当1回分 */
  C.SETTLE = { mul: 10 };
  /* 最後の大勝負：賭けは（現金−借金）の maxRatio まで、step 単位。6以上が「大」 */
  C.DAINI = { maxRatio: 0.5, step: 10, hiFrom: 6 };

  /* 宴会マス。種類は止まった時に w の重みで選ぶ（恋愛は部屋の設定でオフにできる、custom は幹事のお題がある時だけ）。
     お題は仮のもの。本番の文言は Task 5 で足す */
  C.PARTY = {
    kinds: {
      kanpai: {
        label: '乾杯', w: 2, items: [
          { id: 'kp-hayaoki', text: '今日いちばん早起きした人に乾杯！（何を飲んでもOK）' },
          { id: 'kp-oishii', text: 'この旅でいちばんおいしかったものに乾杯！（何を飲んでもOK）' },
          { id: 'kp-kanji', text: '幹事の苦労に乾杯！（何を飲んでもOK）' }
        ]
      },
      question: {
        label: '質問', w: 3, items: [
          { id: 'qu-kaimono', text: 'これまででいちばん高い買い物は？' },
          { id: 'qu-yume', text: '子どものころの将来の夢は？' },
          { id: 'qu-warai', text: '最近いちばん笑ったことは？' }
        ]
      },
      renai: {
        label: '恋愛', w: 2, items: [
          { id: 'rn-hatsukoi', text: '初恋の人はどんな人だった？' },
          { id: 'rn-kokuhaku', text: '告白したこと・されたことで、いちばんの思い出は？' },
          { id: 'rn-date', text: '理想のデートプランを30秒で語って' }
        ]
      },
      duel: {
        label: '対決', w: 2, items: [
          { id: 'du-janken', text: 'じゃんけん3回勝負', game: 'janken' },
          { id: 'du-acchi', text: 'あっち向いてホイ1回勝負', game: 'acchi' },
          { id: 'du-yubisuma', text: '指スマ1回勝負', game: 'yubisuma' }
        ]
      },
      seeno: {
        label: 'せーので', w: 2, items: [
          { id: 'se-onsen', text: 'せーので、好きな温泉地を言う' },
          { id: 'se-motsu', text: 'せーので、旅行に必ず持っていくものを言う' },
          { id: 'se-onigiri', text: 'せーので、好きなおにぎりの具を言う' }
        ]
      },
      custom: { label: 'この会だけのお題', w: 2 }
    },
    pay: { kanpai: 5, question: { ok: 10, pass: 5 }, renai: { ok: 20, pass: 10 }, duel: 20, seeno: 5, custom: { ok: 10, pass: 5 } }
  };

  /* 結果画面の称号。{n} に数が入る。該当者がいない称号は出さない */
  C.TITLES = {
    shakkin: { name: '借金王', text: '借金 {n}万円' },
    yoso: { name: '予想王', text: '予想が {n}つ当たった' },
    harau: { name: 'いちばん払った人', text: '払った合計 {n}万円' },
    enkai: { name: '宴会王', text: '宴会マスを {n}回こなした' }
  };

  root.JinseiContent = C;
})(typeof window !== 'undefined' ? window : globalThis);
