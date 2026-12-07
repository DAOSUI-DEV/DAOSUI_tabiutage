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
  /* マスのタグ。職業の特技はこれで判定する（料理人＝food、漁師＝sea、医者＝sick、エンジニア＝remote、弁護士＝trouble、社長＝harass） */
  C.TAGS = ['food', 'sick', 'trouble', 'harass', 'sea', 'remote'];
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
        { id: 'se-takarakuji', text: '駄菓子屋のくじで特賞。お店のおばちゃんが一番おどろく。＋20万円', fx: [{ k: 'gain', amt: 20 }], mood: 'risky' },
        { id: 'se-omamori', text: '受験のお守りを10個持っていったら、神様どうしがもめたらしい。全滅で−10万円', fx: [{ k: 'pay', amt: 10 }] },
        { id: 'se-gasshuku-curry', text: '部活の合宿でカレー当番。鍋ごと焦がして、全員に5万円ずつ払う', fx: [{ k: 'toAll', amt: 5 }], tags: ['food'] },
        { id: 'se-bokuto', text: '修学旅行のおみやげに木刀を買う。使い道がなく、今も玄関にいる。−8万円', fx: [{ k: 'pay', amt: 8 }] },
        { id: 'se-tencho', text: 'バイト先の店長に気に入られ、なぜか店の鍵まで任される。時給アップで＋15万円', fx: [{ k: 'gain', amt: 15 }] },
        { id: 'se-mute', text: 'オンライン授業でミュートを忘れ、独り言が全員に丸聞こえ。−10万円', fx: [{ k: 'pay', amt: 10 }], tags: ['remote'] },
        { id: 'se-valentine', text: 'バレンタインに義理チョコを30個もらう。ホワイトデーのお返しで−15万円', fx: [{ k: 'pay', amt: 15 }], tags: ['food'] },
        { id: 'se-kouhai', text: '部活で後輩に自分の荷物を全部持たせて、先輩ハラスメント認定。罰金で−10万円', fx: [{ k: 'pay', amt: 10 }], tags: ['harass'] },
        { id: 'se-tesuto', text: 'テストのヤマが全部はずれる。先生のほうが一枚うわてだった。2マス戻る', fx: [{ k: 'move', n: -2 }] },
        { id: 'se-circle-live', text: 'サークルのライブでまさかのアンコール。持ち曲がなく同じ曲をもう1回。全員から5万円もらう', fx: [{ k: 'fromAll', amt: 5 }] },
        { id: 'se-tsuri', text: '釣り部の初日に大物を釣りあげ、部の伝説になる。＋15万円', fx: [{ k: 'gain', amt: 15 }], tags: ['sea'] },
        { id: 'se-sunanoshiro', text: '海で砂のお城を本気で作っていたら、満潮で全部流される。1回休み', fx: [{ k: 'skip', n: 1 }], tags: ['sea'] },
        { id: 'se-shukudai', text: '夏休みの宿題を最終日に全部やって、徹夜で熱を出す。治療費10万円', fx: [{ k: 'pay', amt: 10 }], tags: ['sick'] },
        { id: 'se-sumaho', text: 'スマホを落として画面がバキバキ。修理から戻った日にまた落とす。−10万円', fx: [{ k: 'pay', amt: 10 }], tags: ['trouble'] },
        { id: 'se-sotsuron', text: '卒論のデータが消える。友だちに泣きついて手伝ってもらい、全員に5万円ずつ払う', fx: [{ k: 'toAll', amt: 5 }], tags: ['trouble'] },
        { id: 'se-relay', text: '体育祭のリレーでアンカー。勢いあまってゴールを駆け抜け校門まで。2マス進む', fx: [{ k: 'move', n: 2 }] },
        { id: 'se-birthday', text: '誕生日のサプライズに気づかないふりを2時間がんばる。全員から5万円もらう', fx: [{ k: 'fromAll', amt: 5 }] },
        { id: 'se-yatai', text: '学園祭の屋台のたこ焼きが大行列。売上を山分けしてルーレット×3万円もらう', fx: [{ k: 'gainRoll', mul: 3 }], tags: ['food'], mood: 'risky' },
        { id: 'se-ryugaku', text: '語学留学に行ったのに、日本人とばかり遊んで帰国。−20万円', fx: [{ k: 'pay', amt: 20 }], mood: 'risky' },
        { id: 'se-shogakukin', text: '奨学金の面接で夢を熱く語りすぎて、面接官が泣く。＋25万円', fx: [{ k: 'gain', amt: 25 }], mood: 'risky' },
        { id: 'se-backpack', text: '卒業旅行で財布を3回なくし、3回とも戻ってくる。お礼でルーレット×3万円払う', fx: [{ k: 'payRoll', mul: 3 }], tags: ['trouble'], mood: 'risky' },
        { id: 'se-juken', text: '第一志望に奇跡の合格。親戚中が本人より喜んで、お祝い＋30万円', fx: [{ k: 'gain', amt: 30 }], mood: 'risky' },
        { id: 'se-oshikatsu', text: '推し活にバイト代を全部つぎこむ。後悔はしていない。−25万円', fx: [{ k: 'pay', amt: 25 }], mood: 'risky' },
        { id: 'se-kigyo', text: '学生起業を宣言。事業内容は未定だがプレゼンだけはうまい。全員から10万円もらう', fx: [{ k: 'fromAll', amt: 10 }], mood: 'risky' },
        { id: 'se-gentsuki', text: '原付で日本一周に出発。3日目に家が恋しくなって帰る。−15万円、1回休み', fx: [{ k: 'pay', amt: 15 }, { k: 'skip', n: 1 }], mood: 'risky' },
        { id: 'se-kakemochi', text: 'バイトを5つかけもち。稼いだけど授業はほぼ寝ていた。ルーレット×4万円もらう', fx: [{ k: 'gainRoll', mul: 4 }], mood: 'risky' },
        { id: 'se-ensoku', text: '遠足のおやつ300円を、1円の誤差もなく使い切る。計算力で＋5万円', fx: [{ k: 'gain', amt: 5 }], tags: ['food'], mood: 'calm' },
        { id: 'se-kaikin', text: '皆勤賞をもらう。理由は休み方を知らなかったから。＋5万円', fx: [{ k: 'gain', amt: 5 }], mood: 'calm' },
        { id: 'se-nyugakushiki', text: '入学式で隣の人に話しかけたら、新しい担任の先生だった。顔を覚えられて2マス進む', fx: [{ k: 'move', n: 2 }], mood: 'calm' },
        { id: 'se-online', text: 'オンライン授業なら、1限でも布団の中から出席できる。＋5万円', fx: [{ k: 'gain', amt: 5 }], tags: ['remote'], mood: 'calm' },
        { id: 'se-umi-no-ie', text: '海の家でバイト。焼きそばを焼きすぎて、夢の中でも焼いている。＋10万円', fx: [{ k: 'gain', amt: 10 }], tags: ['sea'], mood: 'calm' },
        { id: 'se-kakushigei', text: 'クラスの隠し芸大会で優勝。賞品は担任の手作り金メダル。＋5万円', fx: [{ k: 'gain', amt: 5 }], mood: 'calm' },
        { id: 'se-shiokuri', text: '一人暮らしの部屋に実家から仕送り。箱の半分は親戚の近況の手紙。＋10万円', fx: [{ k: 'gain', amt: 10 }], mood: 'calm' },
        { id: 'se-okigasa', text: '置き傘をしすぎて、教室のロッカーに傘が7本たまる。−5万円', fx: [{ k: 'pay', amt: 5 }], mood: 'calm' },
        { id: 'se-hatsukyuryo', text: '初めてのバイト代で家族にごちそう。親が感動してお小遣いをくれる。＋10万円', fx: [{ k: 'gain', amt: 10 }], mood: 'calm' }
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
        { id: 'sh-remote', text: 'リモート会議でカメラをつけたまま寝ていた。ボーナスが半分になる（−15万円）', fx: [{ k: 'pay', amt: 15 }], tags: ['remote'], mood: 'calm' },
        { id: 'sh-shacho', text: '社長のギャグに全力で笑ったら、特別ボーナス＋30万円', fx: [{ k: 'gain', amt: 30 }], mood: 'risky' },
        { id: 'sh-shinki', text: '新規事業の企画が通る。名前だけは世界一かっこいい。ルーレット×6万円もらう', fx: [{ k: 'gainRoll', mul: 6 }], mood: 'risky' },
        { id: 'sh-kaigai-tenkin', text: '海外転勤が決まる。現地の言葉は「ありがとう」しか言えない。引っ越し代−40万円', fx: [{ k: 'pay', amt: 40 }], mood: 'risky' },
        { id: 'sh-keiyaku', text: '大口の契約がとれた。決め手は相手の部長と地元が同じだったこと。＋50万円', fx: [{ k: 'gain', amt: 50 }], mood: 'risky' },
        { id: 'sh-shoshin', text: '昇進試験に合格。肩書きが長すぎて名刺からはみ出す。給料が10万円上がる', fx: [{ k: 'salary', amt: 10 }], mood: 'risky' },
        { id: 'sh-bingo', text: '忘年会のビンゴで一等。景品の旅行券は全員のカンパだった。全員から10万円もらう', fx: [{ k: 'fromAll', amt: 10 }], mood: 'risky' },
        { id: 'sh-gochiso', text: '後輩に「今日はおごる」と言ったら、部署の20人がついてきた。−40万円', fx: [{ k: 'pay', amt: 40 }], tags: ['food'], mood: 'risky' },
        { id: 'sh-kanji', text: '社員旅行の幹事なのに宿の予約を忘れる。おわびに全員に10万円ずつ払う', fx: [{ k: 'toAll', amt: 10 }], tags: ['trouble'], mood: 'risky' },
        { id: 'sh-mail', text: '取引先へのメールを、うっかり全社員あてに送信。おわびにルーレット×5万円払う', fx: [{ k: 'payRoll', mul: 5 }], tags: ['trouble'], mood: 'risky' },
        { id: 'sh-zangyodai', text: 'たまっていた残業代がまとめて振り込まれる。去年の自分、ありがとう。＋40万円', fx: [{ k: 'gain', amt: 40 }], mood: 'risky' },
        { id: 'sh-meishi', text: '名刺交換で名刺を全部ばらまく。一緒に拾ってくれた相手と仲良くなる。＋10万円', fx: [{ k: 'gain', amt: 10 }], mood: 'calm' },
        { id: 'sh-kenshu', text: '新人研修の自己紹介で趣味を盛りすぎて、あだ名が「師匠」になる。＋10万円', fx: [{ k: 'gain', amt: 10 }], mood: 'calm' },
        { id: 'sh-teiji', text: '定時に帰る練習を毎日していたら、仕事が速いとほめられる。給料が5万円上がる', fx: [{ k: 'salary', amt: 5 }], mood: 'calm' },
        { id: 'sh-miyage', text: '出張みやげを配ったら自分の分が足りない。でも好感度は上がって＋10万円', fx: [{ k: 'gain', amt: 10 }], tags: ['food'], mood: 'calm' },
        { id: 'sh-unazuki', text: '会議でうなずいていただけなのに「いい意見だ」とほめられる。＋15万円', fx: [{ k: 'gain', amt: 15 }], mood: 'calm' },
        { id: 'sh-keihi', text: '経費の領収書をなくさずに全部出せた。経理の人が二度見する。＋10万円', fx: [{ k: 'gain', amt: 10 }], mood: 'calm' },
        { id: 'sh-karimono', text: '社内運動会の借り物競走、お題は「尊敬する人」。課長を連れて走って＋15万円', fx: [{ k: 'gain', amt: 15 }], mood: 'calm' },
        { id: 'sh-chorei', text: '朝礼のスピーチを3秒で終わらせたら、なぜか大拍手。2マス進む', fx: [{ k: 'move', n: 2 }], mood: 'calm' },
        { id: 'sh-remote-asa', text: 'リモートワークで通勤ゼロ。浮いた時間で朝ごはんが旅館みたいに豪華。＋10万円', fx: [{ k: 'gain', amt: 10 }], tags: ['remote'], mood: 'calm' },
        { id: 'sh-pawahara', text: '部下に「オレの若いころは」を毎日語って、パワハラ認定。−30万円', fx: [{ k: 'pay', amt: 30 }], tags: ['harass'] },
        { id: 'sh-bbq', text: '休日のバーベキューに部下を全員強制参加させ、ハラスメントで呼び出し。−30万円', fx: [{ k: 'pay', amt: 30 }], tags: ['harass'] },
        { id: 'sh-zangyo', text: '終電まで残業したのに、やったのはメールの返信3通だけ。1回休み', fx: [{ k: 'skip', n: 1 }] },
        { id: 'sh-nichiyou', text: '日曜日なのに気づかず出社。警備員さんとだけ仲良くなる。2マス戻る', fx: [{ k: 'move', n: -2 }] },
        { id: 'sh-meishi-wasure', text: '出張先に着いてから、名刺を1枚も持っていないことに気づく。−20万円', fx: [{ k: 'pay', amt: 20 }], tags: ['trouble'] },
        { id: 'sh-kaisendon', text: '海辺の町に出張。名物の海鮮丼を3杯食べたら経費で落ちない。−20万円', fx: [{ k: 'pay', amt: 20 }], tags: ['sea', 'food'] },
        { id: 'sh-kenshin', text: '健康診断の前日だけ健康的に過ごしたが、あっさり再検査。−20万円', fx: [{ k: 'pay', amt: 20 }], tags: ['sick'] },
        { id: 'sh-gikkuri', text: '転勤の引っ越しで荷物を張り切って運び、ぎっくり腰。治療費20万円、1回休み', fx: [{ k: 'pay', amt: 20 }, { k: 'skip', n: 1 }], tags: ['sick'] },
        { id: 'sh-kaisen-kire', text: 'リモート会議中に回線が切れ、戻ったら面倒な仕事が全部自分に決まっていた。−20万円', fx: [{ k: 'pay', amt: 20 }], tags: ['remote'] },
        { id: 'sh-kanpai', text: '忘年会の乾杯のあいさつが15分。料理が冷めて、全員に10万円ずつ払う', fx: [{ k: 'toAll', amt: 10 }] },
        { id: 'sh-ritou', text: '離島の支店に転勤。釣りの腕が上がりすぎて島の名人になる。＋20万円', fx: [{ k: 'gain', amt: 20 }], tags: ['sea'] },
        { id: 'sh-gijiroku', text: '会議の議事録係。全員の口ぐせまで完璧に記録して感謝される。＋20万円', fx: [{ k: 'gain', amt: 20 }] },
        { id: 'sh-neko', text: 'リモート会議にネコが乱入。社内の人気者になって全員から10万円もらう', fx: [{ k: 'fromAll', amt: 10 }], tags: ['remote'] },
        { id: 'sh-chief', text: '新しい肩書き「チーフ」をもらう。部下はゼロ。給料が5万円上がる', fx: [{ k: 'salary', amt: 5 }] },
        { id: 'sh-negoto', text: '会議中にうたた寝して、寝言で「反対！」と叫ぶ。給料が5万円下がる', fx: [{ k: 'salary', amt: -5 }] },
        { id: 'sh-bonus', text: 'ボーナスの明細を3回見直しても、金額は1円も増えない。＋20万円', fx: [{ k: 'gain', amt: 20 }] },
        { id: 'sh-nippo', text: '新人のころの日報が見つかる。熱すぎて部長が泣く。＋20万円', fx: [{ k: 'gain', amt: 20 }] }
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
        { id: 'ka-inu', text: '犬を飼う。散歩のおかげで、家族でいちばん健康なのは犬。給料日のたびに3万円', fx: [{ k: 'pet' }, { k: 'upkeep', amt: 3 }] },
        { id: 'ka-inko', text: 'インコを飼ったら、家族の口ぐせ「あと5分」を覚えて朝から連呼。給料日のたびに2万円', fx: [{ k: 'pet' }, { k: 'upkeep', amt: 2 }] },
        { id: 'ka-loan', text: '35年ローンでマイホーム。完済の年を計算して遠い目になる。給料日のたびに5万円', fx: [{ k: 'upkeep', amt: 5 }] },
        { id: 'ka-kekkon', text: '結婚！　余興で親戚が本気で踊り、主役より目立つ。全員からご祝儀10万円もらう', fx: [{ k: 'marry' }, { k: 'fromAll', amt: 10 }], mood: 'calm' },
        { id: 'ka-kodomo', text: '子どもが誕生！　名前の候補を100個出して、家族会議が3日続く。全員から5万円もらう', fx: [{ k: 'kid' }, { k: 'fromAll', amt: 5 }], mood: 'risky' },
        { id: 'ka-tawaman', text: '見栄でタワマンに引っ越す。エレベーター待ちで毎朝遅刻。−70万円', fx: [{ k: 'pay', amt: 70 }], mood: 'risky' },
        { id: 'ka-tsubo', text: '実家の物置から古い壺が出てくる。鑑定に出したら本物で＋80万円', fx: [{ k: 'gain', amt: 80 }], mood: 'risky' },
        { id: 'ka-amamori', text: '念願のマイホーム、初日から雨漏り。バケツがインテリアになる。−60万円', fx: [{ k: 'pay', amt: 60 }], mood: 'risky' },
        { id: 'ka-kaki', text: 'お隣と柿の木の枝のことで大もめ。話し合いが3年続いて−50万円', fx: [{ k: 'pay', amt: 50 }], tags: ['trouble'], mood: 'risky' },
        { id: 'ka-passport', text: '家族で海外旅行へ。パスポートを忘れて、空港のホテルで3泊。−60万円', fx: [{ k: 'pay', amt: 60 }], mood: 'risky' },
        { id: 'ka-saikaihatsu', text: '駅前の再開発で、古いだけの我が家に高値がつく。＋70万円', fx: [{ k: 'gain', amt: 70 }], mood: 'risky' },
        { id: 'ka-yama', text: '親戚から使い道のない山をゆずられる。山菜が売れて＋60万円', fx: [{ k: 'gain', amt: 60 }], tags: ['food'], mood: 'risky' },
        { id: 'ka-reform', text: '業者に言われるまま全部屋リフォーム。ほぼ建て替えになって−80万円', fx: [{ k: 'pay', amt: 80 }], tags: ['trouble'], mood: 'risky' },
        { id: 'ka-fukubiki', text: '商店街の福引で家族全員が特賞。商店街の人が青ざめて＋50万円', fx: [{ k: 'gain', amt: 50 }], mood: 'risky' },
        { id: 'ka-oyasai', text: 'ご近所から野菜のおすそ分け。多すぎて毎日なす料理。食費が浮いて＋20万円', fx: [{ k: 'gain', amt: 20 }], tags: ['food'], mood: 'calm' },
        { id: 'ka-shiohigari', text: '家族で潮干狩り。とりすぎて近所に配ったら、お礼が倍で返ってきた。＋20万円', fx: [{ k: 'gain', amt: 20 }], tags: ['sea'], mood: 'calm' },
        { id: 'ka-jichikai', text: '断りきれず自治会の役員に。夏祭りのくじ引きで自分が特賞を当てる。＋30万円', fx: [{ k: 'gain', amt: 30 }], mood: 'calm' },
        { id: 'ka-hesokuri', text: '大掃除で、昔の自分が隠したへそくりを発見。過去の自分に感謝して＋25万円', fx: [{ k: 'gain', amt: 25 }], mood: 'calm' },
        { id: 'ka-kome', text: '実家から米と野菜が段ボール5箱で届く。冷蔵庫はパンクだが＋20万円', fx: [{ k: 'gain', amt: 20 }], tags: ['food'], mood: 'calm' },
        { id: 'ka-taisou', text: '朝の公園の体操に通ったら、町内一の情報通に。お得な話が集まって＋20万円', fx: [{ k: 'gain', amt: 20 }], mood: 'calm' },
        { id: 'ka-shogi', text: '近所のおじいちゃんと毎日将棋。負けるたびに漬物をもらえて＋20万円', fx: [{ k: 'gain', amt: 20 }], mood: 'calm' },
        { id: 'ka-kairanban', text: '回覧板を1週間止めてしまい、ご近所におわびして回る。−10万円', fx: [{ k: 'pay', amt: 10 }], mood: 'calm' },
        { id: 'ka-kumo', text: '田舎の家に大きなクモが出て、家族全員で庭に避難。1回休み', fx: [{ k: 'skip', n: 1 }], mood: 'calm' },
        { id: 'ka-shinseki', text: '親戚の集まりで「結婚はまだ？」と聞いて回る。反省のおわびに−30万円', fx: [{ k: 'pay', amt: 30 }], tags: ['harass'] },
        { id: 'ka-otoshidama', text: 'お正月、親戚の子が予想の3倍集まる。お年玉で−（ルーレット×5）万円', fx: [{ k: 'payRoll', mul: 5 }] },
        { id: 'ka-shosai', text: '在宅勤務用の書斎を作ったら、3日で家族の物置になる。−40万円', fx: [{ k: 'pay', amt: 40 }], tags: ['remote'] },
        { id: 'ka-remote', text: 'リモート会議に家族が寝ぐせのまま乱入。場は和んだが企画は通らず−25万円', fx: [{ k: 'pay', amt: 25 }], tags: ['remote'] },
        { id: 'ka-kaze', text: '家族が順番に風邪をひき、2週間ずっと誰かが寝込んでいる。−20万円', fx: [{ k: 'pay', amt: 20 }], tags: ['sick'] },
        { id: 'ka-gikkuri', text: '模様替えで張り切ってタンスを持ち上げ、ぎっくり腰。1回休み、−15万円', fx: [{ k: 'skip', n: 1 }, { k: 'pay', amt: 15 }], tags: ['sick'] },
        { id: 'ka-curry', text: '家族で作ったカレーが絶品。うわさが広まり、ご近所カレー会を開いて＋35万円', fx: [{ k: 'gain', amt: 35 }], tags: ['food'] },
        { id: 'ka-kaisuiyoku', text: '家族で海水浴。砂浜で拾った貝がらで作った置物が、なぜか高値で売れる。＋30万円', fx: [{ k: 'gain', amt: 30 }], tags: ['sea'] },
        { id: 'ka-danshari', text: '断捨離で出た不用品がまとめて売れる。何でも取っておく家族に感謝して＋30万円', fx: [{ k: 'gain', amt: 30 }] },
        { id: 'ka-kakeibo', text: '3日坊主の家計簿を久々に開いたら、計算ミスで実は黒字だった。＋25万円', fx: [{ k: 'gain', amt: 25 }] },
        { id: 'ka-ryokoukuji', text: '家族旅行の宿のくじ引きで、次の旅行がタダになる券が当たる。＋40万円', fx: [{ k: 'gain', amt: 40 }] },
        { id: 'ka-maigo', text: 'ご近所の迷い犬を届けたら、飼い主がとんでもないお金持ち。＋40万円', fx: [{ k: 'gain', amt: 40 }] },
        { id: 'ka-tsuri', text: '家族で海釣り。父が大物を釣って高く売れたが、自慢話を10年聞かされる。＋20万円', fx: [{ k: 'gain', amt: 20 }], tags: ['sea'] }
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
        { id: 'sb-kabu', text: '何となく買った株が大当たり。＋（ルーレット×20）万円', fx: [{ k: 'gainRoll', mul: 20 }], mood: 'risky' },
        { id: 'sb-app', text: '寝ぼけて考えた「押すと拍手が鳴るだけのアプリ」が大ヒット。＋（ルーレット×15）万円', fx: [{ k: 'gainRoll', mul: 15 }], mood: 'risky' },
        { id: 'sb-coin', text: '名前も知らない謎のコインに全力投資。翌朝、名前ごと消えていた。所持金の30％を払う', fx: [{ k: 'payPct', pct: 30 }], mood: 'risky' },
        { id: 'sb-takarakuji', text: '宝くじで高額当選。その日から、知らない親戚が急に増える。＋150万円', fx: [{ k: 'gain', amt: 150 }], mood: 'risky' },
        { id: 'sb-souba', text: '寝る前に全力で賭けた相場が、寝ている間に逆へ動く。−（ルーレット×15）万円', fx: [{ k: 'payRoll', mul: 15 }], mood: 'risky' },
        { id: 'sb-dokuritsu', text: '勢いで独立したら、最初の取引先が実家だけ。−120万円', fx: [{ k: 'pay', amt: 120 }], mood: 'risky' },
        { id: 'sb-shoudan', text: '大口の商談で、緊張して相手の名前を3回まちがえる。なぜか気に入られて＋120万円', fx: [{ k: 'gain', amt: 120 }], mood: 'risky' },
        { id: 'sb-zettai', text: '知り合いの「絶対もうかる話」に乗る。絶対はなかった。−150万円', fx: [{ k: 'pay', amt: 150 }], tags: ['trouble'], mood: 'risky' },
        { id: 'sb-kitchencar', text: 'キッチンカーを始めたら、お祭りで3時間待ちの大行列。＋（ルーレット×12）万円', fx: [{ k: 'gainRoll', mul: 12 }], tags: ['food'], mood: 'risky' },
        { id: 'sb-tsurifune', text: '釣り船の会社を立ち上げる。初日、社長の自分がいちばん船酔い。−（ルーレット×10）万円', fx: [{ k: 'payRoll', mul: 10 }], tags: ['sea'], mood: 'risky' },
        { id: 'sb-chokin', text: 'こつこつ貯金が実を結ぶ。＋50万円', fx: [{ k: 'gain', amt: 50 }], mood: 'calm' },
        { id: 'sb-tsumitate', text: '毎月の積み立てを存在ごと忘れていたら、ちゃんと増えていた。＋50万円', fx: [{ k: 'gain', amt: 50 }], mood: 'calm' },
        { id: 'sb-fukugyo', text: '週末だけの副業で、手作りの雑貨が地味に売れ続ける。＋30万円', fx: [{ k: 'gain', amt: 30 }], mood: 'calm' },
        { id: 'sb-point', text: 'ポイントを地道に貯め続けたら、家電が1台まるごともらえた。＋30万円', fx: [{ k: 'gain', amt: 30 }], mood: 'calm' },
        { id: 'sb-koteihi', text: '固定費を見直したら、謎の月額サービスが7個見つかる。全部解約して＋30万円', fx: [{ k: 'gain', amt: 30 }], mood: 'calm' },
        { id: 'sb-shikaku', text: '資格の勉強をこっそり続けて合格。手当がついて＋40万円', fx: [{ k: 'gain', amt: 40 }], mood: 'calm' },
        { id: 'sb-teiki', text: '満期を忘れていた定期預金が見つかる。利息はちょっぴりだが＋20万円', fx: [{ k: 'gain', amt: 20 }], mood: 'calm' },
        { id: 'sb-furima', text: '不用品をフリマで売る。値切り交渉に全勝して＋（ルーレット×5）万円', fx: [{ k: 'gainRoll', mul: 5 }], mood: 'calm' },
        { id: 'sb-hoken', text: '保険の見直し相談に行ったら、なぜか保険がひとつ増えて帰ってくる。−20万円', fx: [{ k: 'pay', amt: 20 }], mood: 'calm' },
        { id: 'sb-mic', text: '在宅の副業でオンライン会議中、マイクを切り忘れて独り言が全部流れる。−30万円', fx: [{ k: 'pay', amt: 30 }], tags: ['remote'], mood: 'calm' },
        { id: 'sb-sauna', text: 'サウナ事業を始めたら、自分がととのいすぎて営業しない。−100万円', fx: [{ k: 'pay', amt: 100 }] },
        { id: 'sb-sokures', text: '部下に休日も即レスを求めてしまい、反省して慰労会を自腹で開く。−60万円', fx: [{ k: 'pay', amt: 60 }], tags: ['harass'] },
        { id: 'sb-haikei', text: 'オンライン商談で、散らかった部屋が背景に映って大口を逃す。−60万円', fx: [{ k: 'pay', amt: 60 }], tags: ['remote'] },
        { id: 'sb-netsu', text: '徹夜で事業計画を作って熱を出す。計画書も熱で意味不明。1回休み、−40万円', fx: [{ k: 'skip', n: 1 }, { k: 'pay', amt: 40 }], tags: ['sick'] },
        { id: 'sb-kaishoku', text: '商談続きで昼も夜も会食。胃がお疲れで通院して−（ルーレット×6）万円', fx: [{ k: 'payRoll', mul: 6 }], tags: ['sick'] },
        { id: 'sb-keiyaku', text: '契約書の小さい字を読まずにサイン。後悔の方は特大サイズ。−80万円', fx: [{ k: 'pay', amt: 80 }], tags: ['trouble'] },
        { id: 'sb-ogori', text: '大口契約に浮かれて、その場の全員に焼肉をおごる。全員に20万円ずつ払う', fx: [{ k: 'toAll', amt: 20 }], tags: ['food'] },
        { id: 'sb-yutai', text: '株主優待目当てに株を買いすぎ、家が優待品で埋まる。所持金の20％を払う', fx: [{ k: 'payPct', pct: 20 }] },
        { id: 'sb-seminar', text: '投資セミナーの教えを全部試したら、いちばん高かったのはセミナー代。所持金の10％を払う', fx: [{ k: 'payPct', pct: 10 }] },
        { id: 'sb-meishi', text: '起業の準備で、名刺だけ1000枚刷る。配る相手がいなくて1回休み', fx: [{ k: 'skip', n: 1 }] },
        { id: 'sb-onigiri', text: 'おにぎり屋を開業。「具は食べるまで秘密」が話題になって＋60万円', fx: [{ k: 'gain', amt: 60 }], tags: ['food'] },
        { id: 'sb-gyokou', text: '漁港で仕入れた魚を都会で売ったら、飛ぶように売れる。＋（ルーレット×12）万円', fx: [{ k: 'gainRoll', mul: 12 }], tags: ['sea'] },
        { id: 'sb-dokyusei', text: '飛び込み営業した会社の社長が、小学校の同級生だった。＋80万円', fx: [{ k: 'gain', amt: 80 }] },
        { id: 'sb-crowdfund', text: '「ほめてくれる鏡」をクラウドファンディングで出したら支援が殺到。＋（ルーレット×12）万円', fx: [{ k: 'gainRoll', mul: 12 }] },
        { id: 'sb-janken', text: '社内のじゃんけん大会で10連勝。運を使い果たした気もするが、全員から20万円もらう', fx: [{ k: 'fromAll', amt: 20 }] },
        { id: 'sb-mitsumori', text: '見積もりの桁をひとつ間違えて提出。なぜか通って＋（ルーレット×15）万円', fx: [{ k: 'gainRoll', mul: 15 }] },
        { id: 'sb-kyougou', text: '競合店を偵察に行ったら、店長に引き抜かれかける。自信がついて2マス進む', fx: [{ k: 'move', n: 2 }] }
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
        { id: 'dn-shumi', text: '趣味の陶芸で作った皿が高値で売れる。＋80万円', fx: [{ k: 'gain', amt: 80 }], mood: 'risky' },
        { id: 'dn-kissaten', text: '退職金で夢の喫茶店を開く。メニューを増やしすぎて自分でも覚えられない。−150万円', fx: [{ k: 'pay', amt: 150 }], mood: 'risky' },
        { id: 'dn-soba', text: '定年後に始めたそば打ちがプロ級に。行列ができて＋（ルーレット×25）万円', fx: [{ k: 'gainRoll', mul: 25 }], tags: ['food'], mood: 'risky' },
        { id: 'dn-band', text: '昔のバンドを再結成。ライブのお客さんは全員メンバーの家族。−100万円', fx: [{ k: 'pay', amt: 100 }], mood: 'risky' },
        { id: 'dn-bonsai', text: '孫に教わって盆栽の動画を投稿したら、まさかの大バズり。＋200万円', fx: [{ k: 'gain', amt: 200 }], mood: 'risky' },
        { id: 'dn-sekaiisshu', text: '退職記念に世界一周の船旅。ずっと船酔いで、景色の記憶がない。−（ルーレット×20）万円', fx: [{ k: 'payRoll', mul: 20 }], tags: ['sea'], mood: 'risky' },
        { id: 'dn-kominka', text: '田舎の古民家を買ったら、映画のロケ地に選ばれる。＋250万円', fx: [{ k: 'gain', amt: 250 }], mood: 'risky' },
        { id: 'dn-kigyou', text: '還暦で起業。名刺の肩書を考えるだけで半年かかる。所持金の30％を払う', fx: [{ k: 'payPct', pct: 30 }], mood: 'risky' },
        { id: 'dn-marathon', text: '70歳で海外のフルマラソンに挑戦。完走したが1か月階段がこわい。1回休み、−100万円', fx: [{ k: 'skip', n: 1 }, { k: 'pay', amt: 100 }], tags: ['sick'], mood: 'risky' },
        { id: 'dn-aburae', text: '趣味の油絵、上下逆さまに飾られたまま入賞。＋150万円', fx: [{ k: 'gain', amt: 150 }], mood: 'risky' },
        { id: 'dn-sanpo', text: '朝の散歩で体の調子がいい。病院代が浮いて＋30万円', fx: [{ k: 'gain', amt: 30 }], mood: 'calm' },
        { id: 'dn-nenkin', text: '縁側で日なたぼっこ中、年金の振込日を思い出してにっこり。＋60万円', fx: [{ k: 'gain', amt: 60 }], mood: 'calm' },
        { id: 'dn-umizuri', text: '毎朝の海釣りが日課に。釣った魚をご近所に配ると、野菜になって返ってくる。＋50万円', fx: [{ k: 'gain', amt: 50 }], tags: ['sea'], mood: 'calm' },
        { id: 'dn-kashi', text: '同窓会で、50年前に貸した千円が利子つきで返ってくる。＋50万円', fx: [{ k: 'gain', amt: 50 }], mood: 'calm' },
        { id: 'dn-igo', text: '囲碁クラブで最年少あつかいされ、毎回おやつをもらえる。＋40万円', fx: [{ k: 'gain', amt: 40 }], mood: 'calm' },
        { id: 'dn-onsen', text: '近所の温泉に毎日通ったら、常連特典がたまりにたまる。＋40万円', fx: [{ k: 'gain', amt: 40 }], mood: 'calm' },
        { id: 'dn-kenshin', text: '健康診断がオールA。お医者さんにほめられて、上機嫌で＋60万円', fx: [{ k: 'gain', amt: 60 }], mood: 'calm' },
        { id: 'dn-etegami', text: '趣味の絵手紙を送りまくったら、返事のたびにお菓子がついてくる。＋40万円', fx: [{ k: 'gain', amt: 40 }], mood: 'calm' },
        { id: 'dn-megane', text: '老眼鏡を一日中さがしていたら、頭の上にあった。1回休み', fx: [{ k: 'skip', n: 1 }], mood: 'calm' },
        { id: 'dn-taiyaki', text: '健康のためのウォーキング、帰りに毎回たい焼きを買う。−30万円', fx: [{ k: 'pay', amt: 30 }], tags: ['food'], mood: 'calm' },
        { id: 'dn-mago', text: '孫に流行りの言葉を使ったら、3年前の言葉だった。同情されておこづかい＋5万円', fx: [{ k: 'gain', amt: 5 }] },
        { id: 'dn-mukashibanashi', text: '退職後も元部下に毎晩電話して昔話。反省のおわびに−100万円', fx: [{ k: 'pay', amt: 100 }], tags: ['harass'] },
        { id: 'dn-onigokko', text: '孫と全力で鬼ごっこ。翌日から3日間動けず、湿布代で−60万円', fx: [{ k: 'pay', amt: 60 }], tags: ['sick'] },
        { id: 'dn-yakiniku', text: '健康診断の前日だけ必死に節制。ごほうびの焼肉で全部台無し。−80万円', fx: [{ k: 'pay', amt: 80 }], tags: ['food'] },
        { id: 'dn-online', text: 'オンライン同窓会でカメラが消せず、寝起き姿で3時間参加。口止め料で−70万円', fx: [{ k: 'pay', amt: 70 }], tags: ['remote'] },
        { id: 'dn-soudanyaku', text: '相談役としてリモート会議に出席。ミュートのまま名案を30分語る。−80万円', fx: [{ k: 'pay', amt: 80 }], tags: ['remote'] },
        { id: 'dn-tsuhan', text: 'ネット通販デビュー。数を打ちまちがえて同じ物が10個届く。−（ルーレット×15）万円', fx: [{ k: 'payRoll', mul: 15 }], tags: ['trouble'] },
        { id: 'dn-kanji', text: '町内旅行の幹事で、宿の予約を1年まちがえる。−（ルーレット×15）万円', fx: [{ k: 'payRoll', mul: 15 }], tags: ['trouble'] },
        { id: 'dn-shukatsu', text: '終活ノートを書き始めたら止まらず大長編に。自費出版が売れて＋100万円', fx: [{ k: 'gain', amt: 100 }] },
        { id: 'dn-otakara', text: '終活の片づけで出てきた古いおもちゃが、まさかのお宝。＋120万円', fx: [{ k: 'gain', amt: 120 }] },
        { id: 'dn-bingo', text: '船旅のビンゴ大会で優勝。景品の山を抱えて下船して＋（ルーレット×15）万円', fx: [{ k: 'gainRoll', mul: 15 }], tags: ['sea'] },
        { id: 'dn-jiyukenkyu', text: '孫の自由研究を手伝ったら本気を出しすぎて、自分が表彰される。＋80万円', fx: [{ k: 'gain', amt: 80 }] },
        { id: 'dn-taishokukin', text: '退職金が振り込まれる。通帳の桁を3回数え直して＋（ルーレット×20）万円', fx: [{ k: 'gainRoll', mul: 20 }] },
        { id: 'dn-kurorekishi', text: '同窓会で昔の写真を発掘。黒歴史の口止め料として全員から30万円もらう', fx: [{ k: 'fromAll', amt: 30 }] },
        { id: 'dn-ryokou', text: '退職記念の旅行で張り切りすぎ、初日で全部見終わる。残りは宿で昼寝。−70万円', fx: [{ k: 'pay', amt: 70 }] },
        { id: 'dn-inaka', text: '田舎暮らしを始めたら、ご近所から毎日野菜が届く。食費が浮いて＋80万円', fx: [{ k: 'gain', amt: 80 }], tags: ['food'] },
        { id: 'dn-kenkougoods', text: '通販番組を見るたびに健康グッズを注文。家が健康器具だらけ。所持金の20％を払う', fx: [{ k: 'payPct', pct: 20 }] }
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
          { id: 'kp-kanji', text: '幹事の苦労に乾杯！（何を飲んでもOK）' },
          { id: 'kp-onsen', text: '今日入った温泉に乾杯！ひとこと感想もどうぞ（何を飲んでもOK）' },
          { id: 'kp-nakama', text: '今日ここに集まれた仲間に乾杯！（何を飲んでもOK）' },
          { id: 'kp-tenki', text: '今日の天気に乾杯！晴れでも雨でも、ひとこと添えて（何を飲んでもOK）' },
          { id: 'kp-shippai', text: '最近やらかした失敗に乾杯！中身をひとことで（何を飲んでもOK）' },
          { id: 'kp-untenshu', text: 'ここまで運転してくれた人に乾杯！（何を飲んでもOK）' },
          { id: 'kp-yukata', text: '浴衣でのんびりできる今夜に乾杯！（何を飲んでもOK）' },
          { id: 'kp-ashita', text: '明日の自分に乾杯！明日やりたいことをひとこと（何を飲んでもOK）' },
          { id: 'kp-kisetsu', text: '今の季節に乾杯！この季節の好きなところをひとつ（何を飲んでもOK）' },
          { id: 'kp-ido', text: 'ここまでの長い移動に乾杯！道中いちばんの思い出をひとこと（何を飲んでもOK）' },
          { id: 'kp-omiyage', text: 'まだ買っていないお土産に乾杯！何を買うか宣言して（何を飲んでもOK）' },
          { id: 'kp-ganbatta', text: '今週がんばった自分に乾杯！何をがんばったかひとこと（何を飲んでもOK）' },
          { id: 'kp-kenko', text: 'みんなの健康に乾杯！自分なりの健康法をひとこと（何を飲んでもOK）' },
          { id: 'kp-deai', text: 'みんなと出会えた縁に乾杯！出会った日の思い出をひとこと（何を飲んでもOK）' },
          { id: 'kp-yado', text: 'この宿に乾杯！気に入ったところをひとつ（何を飲んでもOK）' },
          { id: 'kp-ureshii', text: '今年いちばんうれしかったことに乾杯！（何を飲んでもOK）' },
          { id: 'kp-tsugi', text: '次の旅行に乾杯！行きたい場所を宣言して（何を飲んでもOK）' },
          { id: 'kp-ippai', text: 'いま手に持っている一杯に乾杯！（何を飲んでもOK）' },
          { id: 'kp-shosha', text: 'このすごろくの勝者に乾杯！勝つのは誰か予想して（何を飲んでもOK）' },
          { id: 'kp-shashin', text: '今日いちばんの一枚に乾杯！撮った写真を見せて（何を飲んでもOK）' },
          { id: 'kp-gochiso', text: '今夜のごちそうに乾杯！いちばん好きな一品をひとこと（何を飲んでもOK）' },
          { id: 'kp-wasuremono', text: '今日の忘れ物に乾杯！忘れた人は正直に名乗り出て（何を飲んでもOK）' },
          { id: 'kp-kodomo', text: '子どものころの自分に乾杯！ひとこと声をかけて（何を飲んでもOK）' }
        ]
      },
      question: {
        label: '質問', w: 3, items: [
          { id: 'qu-kaimono', text: 'これまででいちばん高い買い物は？' },
          { id: 'qu-yume', text: '子どものころの将来の夢は？' },
          { id: 'qu-warai', text: '最近いちばん笑ったことは？' },
          { id: 'qu-ryoko-shippai', text: '旅行先でやらかした、いちばんの失敗は？' },
          { id: 'qu-kodawari', text: '誰にもわかってもらえない、自分だけのこだわりは？' },
          { id: 'qu-mamechishiki', text: '最近知って驚いた、どうでもいい豆知識は？' },
          { id: 'qu-ichioku', text: 'もしも1億円もらえたら、最初に何に使う？' },
          { id: 'qu-mujinto', text: '無人島にひとつだけ持っていくなら何？' },
          { id: 'qu-itazura', text: '子どものころにした、いちばんのいたずらは？' },
          { id: 'qu-adana', text: '子どものころのあだ名と、その由来は？' },
          { id: 'qu-kyushoku', text: '給食でいちばん好きだったメニューは？' },
          { id: 'qu-nigate', text: 'どうしても苦手な食べ物と、その理由は？' },
          { id: 'qu-neboke', text: '寝ぼけてやってしまった、いちばんの失敗は？' },
          { id: 'qu-wasuremono', text: 'これまでで最大の忘れ物は？' },
          { id: 'qu-maigo', text: '迷子になった、いちばんの思い出は？' },
          { id: 'qu-hazukashii', text: '最近ちょっと恥ずかしかったことは？' },
          { id: 'qu-tokugi', text: '誰にも言っていない、ちょっとした特技は？' },
          { id: 'qu-jiman', text: '小さいけど自慢できることは？' },
          { id: 'qu-saigo', text: '人生最後の晩ごはんに食べたいものは？' },
          { id: 'qu-timemachine', text: 'タイムマシンがあったら、いつの時代に行く？' },
          { id: 'qu-chonoryoku', text: 'ひとつだけ超能力をもらえるなら何がいい？' },
          { id: 'qu-umarekawari', text: '生まれ変わるなら何の動物になりたい？' },
          { id: 'qu-kuse', text: '自分でも気づいている変なクセは？' },
          { id: 'qu-ryoko-best', text: 'これまでの旅行でいちばんよかった場所は？' },
          { id: 'qu-kyujitsu', text: '理想の休日の過ごし方は？' },
          { id: 'qu-karaoke', text: 'カラオケで必ず歌う十八番は？' },
          { id: 'qu-shashin', text: 'スマホの写真フォルダで、いちばん多く写っているものは？' },
          { id: 'qu-asa', text: '朝起きて最初にすることは？' },
          { id: 'qu-baito', text: 'アルバイトでいちばん印象に残っている出来事は？' },
          { id: 'qu-muchu', text: '学生時代に夢中になっていたことは？' },
          { id: 'qu-kowai', text: '大人になっても怖いものは？' },
          { id: 'qu-ryori', text: '得意料理と、その自慢ポイントは？' },
          { id: 'qu-shodogai', text: '最近してしまった衝動買いは？' },
          { id: 'qu-henna-yume', text: '最近見た、いちばん変な夢は？' },
          { id: 'qu-kanchigai', text: '子どものころ本気で信じていた勘違いは？' },
          { id: 'qu-kuchiguse', text: '親によく言われていた口ぐせは？' },
          { id: 'qu-inshou', text: 'この旅でいちばん印象に残っている瞬間は？' },
          { id: 'qu-dekinai', text: '大人になっても、いまだにできないことは？' },
          { id: 'qu-hamari', text: '最近ハマっているものは？' },
          { id: 'qu-juunen', text: '10年前の自分にひとこと言うなら？' }
        ]
      },
      renai: {
        label: '恋愛', w: 2, items: [
          { id: 'rn-hatsukoi', text: '初恋の人はどんな人だった？' },
          { id: 'rn-kokuhaku', text: '告白したこと・されたことで、いちばんの思い出は？' },
          { id: 'rn-date', text: '理想のデートプランを30秒で語って' },
          { id: 'rn-hitomebore', text: '一目ぼれしたことはある？そのときの話を聞かせて' },
          { id: 'rn-type', text: '好きなタイプを3つのキーワードで言うと？' },
          { id: 'rn-hatsudate', text: '初デートで行った場所は？' },
          { id: 'rn-date-shippai', text: 'デートでやらかした失敗は？' },
          { id: 'rn-kyun', text: '言われてキュンとした一言は？' },
          { id: 'rn-kataomoi', text: 'いちばん長い片思いはどれくらい続いた？' },
          { id: 'rn-puropozu', text: '理想のプロポーズの言葉は？' },
          { id: 'rn-renraku', text: '好きな人への連絡、自分から送る派？待つ派？' },
          { id: 'rn-sameru', text: '恋人にされたら、ちょっと冷めることは？' },
          { id: 'rn-moteki', text: '人生のモテ期はいつだった？' },
          { id: 'rn-kyokun', text: '恋の失敗から学んだ教訓は？' },
          { id: 'rn-loveletter', text: 'ラブレターを書いたこと・もらったことはある？' },
          { id: 'rn-gakusei', text: '学生時代の恋の思い出をひとつ教えて' },
          { id: 'rn-kinenbi', text: '記念日は大事にする派？気にしない派？' },
          { id: 'rn-ryoko', text: '恋人と行ってみたい旅先は？そこで何をしたい？' },
          { id: 'rn-kokuhaku-basho', text: '告白するなら、どんな場所でしたい？' },
          { id: 'rn-present', text: '恋人からもらって、いちばんうれしかったプレゼントは？' },
          { id: 'rn-shitsuren', text: '失恋したとき、どうやって立ち直った？' },
          { id: 'rn-joken', text: '結婚相手にゆずれない条件をひとつ挙げるなら？' },
          { id: 'rn-kaisu', text: '恋人との連絡、1日何回くらいがちょうどいい？' },
          { id: 'rn-darashinai', text: '恋人に見せたくない、自分のだらしない一面は？' },
          { id: 'rn-kawaru', text: '好きになると変わってしまう自分の行動は？' },
          { id: 'rn-check', text: '付き合う前に、こっそりチェックするポイントは？' },
          { id: 'rn-kekkonshiki', text: '理想の結婚式はどんな感じ？' },
          { id: 'rn-unmei', text: '運命の人に出会うなら、どんなシチュエーションがいい？' },
          { id: 'rn-osoroi', text: '恋人とおそろいの物を持つのは、アリ？ナシ？' },
          { id: 'rn-tokimeki', text: '最後にときめいたのはいつ？何があった？' }
        ]
      },
      duel: {
        label: '対決', w: 2, items: [
          { id: 'du-janken', text: 'じゃんけん3回勝負', game: 'janken' },
          { id: 'du-acchi', text: 'あっち向いてホイ1回勝負', game: 'acchi' },
          { id: 'du-yubisuma', text: '指スマ1回勝負', game: 'yubisuma' },
          { id: 'du-janken-atodashi', text: '交互に後出しじゃんけん。後から出す人は「負ける手」を出す。先に間違えたら負け', game: 'janken' },
          { id: 'du-janken-sengen', text: '出す手をお互い先に宣言してから、じゃんけん1回勝負', game: 'janken' },
          { id: 'du-acchi-2sen', text: 'あっち向いてホイ、先に2勝したほうの勝ち', game: 'acchi' },
          { id: 'du-yubisuma-2sen', text: '指スマ、先に2回当てたほうの勝ち', game: 'yubisuma' },
          { id: 'du-niramekko', text: 'にらめっこ勝負！先に笑ったほうの負け', game: 'niramekko' },
          { id: 'du-magao', text: '真顔で10秒見つめ合う。先に笑ったほうの負け', game: 'niramekko' },
          { id: 'du-shiritori-tabemono', text: '食べ物しばりのしりとり。5秒以内に言えなかったら負け', game: 'shiritori' },
          { id: 'du-shiritori-3moji', text: '3文字の言葉だけでしりとり。5秒詰まったら負け', game: 'shiritori' },
          { id: 'du-kokon-todofuken', text: '古今東西「都道府県」！5秒言えなかったら負け', game: 'kokon' },
          { id: 'du-kokon-yasai', text: '古今東西「野菜」！かぶるか詰まったら負け', game: 'kokon' },
          { id: 'du-kokon-ryokan', text: '古今東西「旅館にあるもの」！かぶるか詰まったら負け', game: 'kokon' },
          { id: 'du-hayakuchi-namamugi', text: '「なまむぎなまごめなまたまご」を3回。先にかんだら負け', game: 'hayakuchi' },
          { id: 'du-hayakuchi-kaki', text: '「となりの客はよく柿食う客だ」を3回。先にかんだら負け', game: 'hayakuchi' },
          { id: 'du-hayakuchi-makigami', text: '「赤巻紙青巻紙黄巻紙」を3回。先にかんだら負け', game: 'hayakuchi' },
          { id: 'du-number-21', text: '1から順に交互に数を言う（1回に3つまで）。21を言ったら負け', game: 'number' },
          { id: 'du-number-ateru', text: '止まった人が1〜10の数を決めて隣の人に耳打ち。相手が3回以内に当てたら相手の勝ち', game: 'number' },
          { id: 'du-number-3baisu', text: '交互に1から数え、3の倍数では手をたたく。先に間違えたら負け', game: 'number' },
          { id: 'du-quiz-nazonazo', text: 'まわりの人が出すなぞなぞに、先に答えたほうの勝ち', game: 'quiz' },
          { id: 'du-quiz-jibun', text: '自分に関するクイズを1問出題。相手が当てたら相手の勝ち、外したら自分の勝ち', game: 'quiz' },
          { id: 'du-katakana', text: 'カタカナ語禁止で30秒おしゃべり。先に使ったほうの負け', game: 'other' },
          { id: 'du-mabataki', text: '見つめ合って、先にまばたきしたほうの負け', game: 'other' },
          { id: 'du-iiwake', text: '「遅刻の言い訳」を交互に言い合う。先に詰まったほうの負け', game: 'other' }
        ]
      },
      seeno: {
        label: 'せーので', w: 2, items: [
          { id: 'sn-onsen', text: 'せーので、好きな温泉地を言う' },
          { id: 'sn-motsu', text: 'せーので、旅行に必ず持っていくものを言う' },
          { id: 'sn-onigiri', text: 'せーので、好きなおにぎりの具を言う' },
          { id: 'sn-nabe', text: 'せーので、好きな鍋の種類を言う' },
          { id: 'sn-ramen', text: 'せーので、好きなラーメンの味を言う' },
          { id: 'sn-kisetsu', text: 'せーので、いちばん好きな季節を言う' },
          { id: 'sn-doubutsu', text: 'せーので、好きな動物を言う' },
          { id: 'sn-iro', text: 'せーので、好きな色を言う' },
          { id: 'sn-sushi', text: 'せーので、回転ずしで最初に取るネタを言う' },
          { id: 'sn-medamayaki', text: 'せーので、目玉焼きにかけるものを言う' },
          { id: 'sn-asagohan-okazu', text: 'せーので、旅館の朝ごはんに欠かせないおかずを言う' },
          { id: 'sn-natsu', text: 'せーので、「夏といえば」で思いうかぶものを言う' },
          { id: 'sn-fuyu', text: 'せーので、「冬といえば」で思いうかぶものを言う' },
          { id: 'sn-pan', text: 'せーので、好きなパンの種類を言う' },
          { id: 'sn-oden', text: 'せーので、おでんで最初に食べる具を言う' },
          { id: 'sn-kudamono', text: 'せーので、好きな果物を言う' },
          { id: 'sn-yasai', text: 'せーので、苦手な野菜を言う' },
          { id: 'sn-oyatsu', text: 'せーので、遠足に持っていきたいおやつを言う' },
          { id: 'sn-sports', text: 'せーので、見るのが好きなスポーツを言う' },
          { id: 'sn-hiroma', text: 'せーので、旅館の大広間にありそうなものを言う' },
          { id: 'sn-kazu', text: 'せーので、1から5の数字をひとつ言う' },
          { id: 'sn-todofuken', text: 'せーので、行ってみたい都道府県を言う' },
          { id: 'sn-omiyage', text: 'せーので、旅のお土産の定番を言う' },
          { id: 'sn-curry', text: 'せーので、カレーに入れたい具を言う' },
          { id: 'sn-furoagari', text: 'せーので、お風呂あがりの定番ドリンクを言う' },
          { id: 'sn-pan-gohan', text: 'せーので、朝ごはんは「パン」か「ごはん」か言う' },
          { id: 'sn-inu-neko', text: 'せーので、「犬派」か「猫派」か言う' },
          { id: 'sn-yama-umi', text: 'せーので、「山」と「海」どっちが好きか言う' },
          { id: 'sn-karaage', text: 'せーので、からあげにレモンを「かける」か「かけない」か言う' },
          { id: 'sn-yakitori', text: 'せーので、焼き鳥の好きな部位を言う' },
          { id: 'sn-janken', text: 'せーので、じゃんけんの手（グー・チョキ・パー）を言う' },
          { id: 'sn-misoshiru', text: 'せーので、好きなみそ汁の具を言う' },
          { id: 'sn-heya', text: 'せーので、旅館の部屋に着いて最初にすることを言う' },
          { id: 'sn-konbini', text: 'せーので、コンビニでつい買ってしまうものを言う' },
          { id: 'sn-onsengai', text: 'せーので、温泉街で食べたいものを言う' }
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
