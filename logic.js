/*
 * logic.js — 抽選・計算・モード移行・保存データ（画面には一切触れない）
 * ブラウザでは window.RouletteLogic、Node では require() で利用する。
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.RouletteLogic = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* ------------------------------------------------------------------
   * 設定データ（配分を変えるときは、ここだけを編集する）
   * wheels は盤面ごとの項目と出現率（%、合計100）。当選確率は常にマスの幅（角度）と等しい。
   *   stop: 獲得して終了　reverse: 失って終了　zero: ×0（帳消し。0ポイントで終了）
   *   x2〜x9: 倍率を掛けて続行　super: ×2 で続行し、超確変ステージへ
   *   kakuhen:「確変?!」。止まると、shows の演出のどれかになる。タップしたタイミングで、
   *            確変（×2 で続行し、確変ステージへ）・逆払い・×0 のどれかに決まる。通常の盤面だけに置ける
   *   double: ダブル（×4、連チャン2回分）　revive: 復活＋1（復活ストックが1個増える）。確変と超確変の盤面だけに置ける
   * 確変ステージ（kakuhen）と超確変ステージ（super）には、×0 を置けない。
   * ステージでは、復活ストックがあれば、STOP か逆払いに止まってもストックを1個使って続く（chainStep）
   * layout は標準の並び順（針の位置から時計回り）。項目を編集すると自動で並べる。
   * ------------------------------------------------------------------ */
  const CONFIG = {
    wheels: {
      normal:    { stop: 41, x2: 32, kakuhen: 17, reverse: 6, zero: 4 },
      kakuhen:   { stop: 42, x2: 37, double: 3, revive: 5, super: 8, reverse: 5 },
      super:     { stop: 27, x2: 52, double: 12, revive: 6, reverse: 3 },
      noKakuhen: { stop: 35, x2: 50, reverse: 10, zero: 5 },
    },
    layout: {
      normal:    ['x2', 'stop', 'kakuhen', 'stop', 'x2', 'reverse', 'stop', 'x2', 'zero'],
      kakuhen:   ['x2', 'stop', 'revive', 'x2', 'stop', 'super', 'reverse', 'x2', 'stop', 'double'],
      super:     ['x2', 'stop', 'x2', 'double', 'reverse', 'x2', 'stop', 'x2', 'revive'],
      noKakuhen: ['x2', 'stop', 'x2', 'stop', 'x2', 'zero', 'stop', 'x2', 'reverse'],
    },
    // 盤面ごとに追加できる項目（×2〜×9 はどの盤面にも追加できる）
    addable: {
      normal: ['stop', 'zero', 'reverse', 'kakuhen', 'super'],
      kakuhen: ['stop', 'double', 'revive', 'super', 'reverse'],
      super: ['stop', 'double', 'revive', 'reverse'],
      noKakuhen: ['stop', 'zero', 'reverse'],
    },
    item: { max: 10, multMin: 2, multMax: 9, least: 5, added: 50 },   // least: 出現率の下限、added: 追加した項目の出現率（0.1%単位）
    splitMin: 10,               //「確変?!」のうち、本物の確変に残す下限（0.1%単位）
    //「確変?!」の演出（期待度の低い順）。a: 確変になる回のうち、b: 逆払い・×0になる回のうち、この演出が出る割合（%、縦の合計100）。
    // 演出ごとの確変率はここから計算する（showTable）。どんな値でも、全体の割合は分岐の設定と一致する
    shows: {
      panel:  { a: 45, b: 75 },
      door:   { a: 28, b: 21 },
      croon:  { a: 22, b: 4 },
      notice: { a: 5, b: 0 },
    },
    // タップしてから止まるまでの移動量に足す「ずれ」。幅 = 1周期 × timing。1 なら、どこで止めても割合は同じ。0 なら、いつも同じだけ進む
    timing: { none: 1, weak: 0.9, strong: 0 },
    period: { panel: 2, door: 2, croon: 1 },      // 針が元の位置・向きに戻るまでの移動量（往復は2、回転は1）
    stock: { start: 1, max: 2 },        // 復活ストック。確変ステージに入ったときの数と、持てる上限
    limits: [5, 7, 10],         // 選択できる連チャン上限
    base: { min: 1, max: 1000000 },
    bonus: { min: 0, max: 100000000 },  // ルーレット前の報酬（ポイント。整数）
    hold: ['keep', 'bet'],              // 報酬の扱い。keep: 守る（負けても失わない）、bet: 賭ける（×0 で失い、逆払いでは報酬の分も支払う）
    stopMargin: 0.12,           // 停止位置が境界に近づける限界（マス幅に対する割合）
    historySize: 20, stepsMax: 60,
    tuning: {
      tilt: 2.8,                // 平均点数を動かせる広さ
      ending: [-3, 4],          // フリップの平均連チャン数（終わりやすさ）を動かせる広さ
      swing: 0.8,               // 分散度を動かせる広さ
      floor: 0.025,             // 自動で動かす項目の、出現率の下限
    },
    // レート決定ルーレット（連チャンなし・1スピンで金額が決まる）
    rate: {
      min: 1, max: 1000000,     // 設定できる金額の範囲
      maxSteps: 16,             // 金額の種類の上限。最低額刻みで並べてこれを超えるときは、間引く
      least: 5,                 // 出現率の下限（0.1%単位。5 = 0.5%）
      minCell: 0.025,           // 1種類の最小確率
      split: [0.2, 0.42],       // この確率以上の金額は、2マス・3マスに分けて散らす
      historySize: 20,
      // 金額はいつも step の倍数。自動なら最低額が step。手で決めたあとは、最低の金額を削除しても step を保つ
      // values: 手で決めた金額（null は自動）、pins: 出現率を固定した金額 {k: 金額, p: 0.1%単位}（古い順）
      defaults: { min: 100, max: 1000, mean: 400, spread: 50, values: null, pins: [], step: null },
    },
    // フリップ（ポーカーのフリップに勝った人が回し、結果の点数を負けた人が払う）
    // wheels は針の位置から時計回りに [項目, 出現率（%）]。盤ごとの合計は100。並べた順に、出現率のとおりの幅のマスになる
    // fight は勝負盤の標準の項目と出現率（%、合計100）。平均値・分散度・項目の編集で変わり、並びは自動で決まる
    //   +N・-N: 足す・引く　xN: 掛ける　/N: 割る（端数は切り上げ）　stop: 今の点数で確定
    //   lose: 没収　reverse: 逆払い　shield: 盾　hot: 激アツ（激アツステージに入る）
    flip: {
      wheels: {
        start: [['+1', 17.5], ['+2', 15], ['+3', 10], ['+5', 7.5], ['+1', 17.5], ['+2', 15], ['+3', 10], ['+5', 7.5]],
        // 激アツステージになる前の版の「激アツ盤」。更新したときに回転中だったゲームを、そのまま終わらせるためだけに残す
        hot: [['x2', 20], ['+10', 10], ['x3', 10], ['+20', 5], ['x5', 5], ['x2', 20], ['+10', 10], ['x3', 10], ['+20', 5], ['x5', 5]],
      },
      fight: { stop: 21, '+1': 8, '+2': 12, '+3': 10, '+5': 6, x2: 7, x3: 3, x5: 2, '-2': 4, '/2': 4, shield: 3, hot: 4, lose: 11, reverse: 5 },
      // 激アツステージ。enter: 突入盤（必ず当たる）、hot1: 激アツ盤、hot2: 超激アツ盤
      //   hit: 当たりの内訳（比。全体の割合は 100 − miss − reverse になる）、miss: ハズレの割合（%）を「激アツの続きやすさ」ごとに、reverse: 逆払いの割合（%）
      //   order: 当たりと逆払いのマスの並び。miss のある盤では、当たりと当たりの間に1つずつハズレを挟む
      stage: {
        left: 3, rise: 3,       // 当たるたびに戻る残り回数と、超激アツ盤に上がる連チャン数
        enter: { hit: { '+2': 10, '+3': 10, '+5': 6, x2: 4 }, order: ['+2', '+3', 'x2', '+2', '+3', '+5'] },
        hot1: { hit: { '+2': 10, '+3': 10, '+5': 6, x2: 4 }, order: ['+2', '+5', '+3', '+2', 'x2', 'reverse', '+3'], miss: { short: 76, std: 67, long: 56 }, reverse: 3 },
        hot2: { hit: { '+3': 10, '+5': 13, '+10': 8, x2: 5, x3: 2 }, order: ['+3', 'x3', '+5', '+10', 'x2', 'reverse', '+5'], miss: { short: 70, std: 60, long: 49 }, reverse: 2 },
      },
      lens: ['short', 'std', 'long'],      // 激アツの続きやすさ
      // 追加できる項目と数、出現率の下限（0.1%単位。least はふつうの項目、stop は STOP）、added: 追加した項目の出現率
      item: { max: 16, plus: 20, minus: 5, multMin: 2, multMax: 9, over: [2, 3], least: 5, stop: 50, added: 50 },
      split: { per: 6, max: 3 },      // 勝負盤では、1つの項目を約 per% ごとに1マスへ分ける（最大 max マス）
      again: '+3',              // 盾を持っているときに、また盾が出たときの効果
      limits: [30, 50, 100],    // 選べる上限（基準ポイントの何倍か）
      levels: [10, 30, 50],     // 獲得予定がこの倍率になるごとに、背景と音を盛り上げる
      people: { min: 2, max: 10, name: 10 },      // 参加者の人数と、名前の文字数の上限
      stepsMax: 200, historySize: 20,
      // avg: 平均値（基準の何倍か。null は標準の配分）、spread: 分散度、turns: 平均連チャン数（1ゲームで回す回数の平均。激アツステージの中は数えない。null は自動）、len: 激アツの続きやすさ、rev: 盤の決まりの版、items: 編集した項目 [{k, p: 0.1%単位}]、pins: 出現率を固定した項目（古い順）
      defaults: { base: 100, limit: 100, avg: null, spread: 50, turns: null, items: null, pins: [], pay: 'pick', len: 'std', rev: 2 },
    },
    // 回転中の「予告」。抽選で結果が決まったあとに、出すかどうかと色を選ぶ。結果と確率には影響しない
    // [良い結果のとき, それ以外のとき] に出る割合（%）。残りは「なし」。late: 止まる直前に出すモード
    omen: {
      std:    { blue: [30, 20], green: [25, 5], red: [20, 0.6], rainbow: [4, 0] },
      sharp:  { red: [30, 0.4], rainbow: [4, 0] },
      notice: { rainbow: [50, 0] },
      none:   {},
    },
    omenLate: 'notice',
    // 良い結果：×N はこの倍率以上、＋N はこの数以上。ほかは「確変?!」・超確変・ダブル・復活＋1・盾・激アツ
    good: { mult: 3, plus: 5, chain: ['kakuhen', 'super', 'double', 'revive'], flip: ['shield', 'hot'] },
    volumes: 4,                 // 音量の段階（0: なし、1: 小、2: 中、3: 大）
    presets: { max: 3, name: 12 },      // 保存しておける設定の数と、名前の文字数の上限
    defaults: {
      avg: null,                // 平均点数（基準ポイント比）。null は標準の配分
      spread: 50,               // 分散度（0〜100）。50 は標準の配分
      items: null,              // 編集した項目 {盤面: [{k: 項目, p: 0.1%単位}]}。null は標準
      pins: {},                 // 出現率を固定した項目 {盤面: [{k, p}]}（古い順）
      split: { reverse: 250, zero: 125 },      //「確変?!」のうち逆払い・×0 になる割合（0.1%単位）。残りが確変
      base: 100, limit: 7, kakuhen: true,
      vary: true,               //「確変?!」の演出。true: 期待度で変化、false: パネルのみ
      timing: 'weak', bonus: 1000, hold: 'keep',           // タイミングの影響。none: なし、weak: 弱、strong: 強
      volume: 2, vibrate: true, short: false, auto: false,
      omen: 'std',              // 演出モード（CONFIG.omen）
      climax: true,             // 高速再生中も、見せ場は通常の速さにする
      rev: 2,                   // 盤面の決まりの版。2: 確変がステージになった
    },
  };

  /** 倍率。終わる項目は 0、倍率の変わらない項目は 1 */
  const multOf = (k) => (k === 'kakuhen' || k === 'super' ? 2 : k === 'double' ? 4 : k === 'revive' ? 1 : /^x[2-9]$/.test(k) ? Number(k[1]) : 0);

  /**
   * 続行か終わりかと、そのあとの状態。ゲームの進行（applyCell）と平均の計算（chainWalk）の両方で使う。
   * mode・stock は止まる前の状態、rest はあと何回の連チャンで上限か、k は止まった項目（「確変?!」は、確変に分岐したとき）。
   * 続くときは { n: 倍率, up: 増える連チャン数, mode, stock, as }、終わるときは null。
   * as は、いつもと違う働きをした印。saved・savedRev: STOP・逆払いをストックで防いだ、revive2: ストックが満杯で ×2 になった、double2: 上限まで残り1回で ×2 になった
   */
  function chainStep(mode, stock, rest, k) {
    const S = CONFIG.stock, go = (n, up, m, s, as) => ({ n, up, mode: m, stock: s, as: as || null });
    if (k === 'kakuhen') return go(2, 1, 'kakuhen', S.start);
    if (k === 'super') return go(2, 1, 'super', Math.min(S.max, stock + 1));
    if (k === 'double') return rest > 1 ? go(4, 2, mode, stock) : go(2, 1, mode, stock, 'double2');
    if (k === 'revive') return stock < S.max ? go(1, 0, mode, stock + 1) : go(2, 1, mode, stock, 'revive2');
    if ((k === 'stop' || k === 'reverse') && mode !== 'normal' && stock > 0) return go(1, 0, mode, stock - 1, k === 'stop' ? 'saved' : 'savedRev');
    return multOf(k) > 0 ? go(multOf(k), 1, mode, stock) : null;
  }

  /* ---------------- 乱数 ---------------- */
  function u32() {
    const a = new Uint32Array(1);
    globalThis.crypto.getRandomValues(a);
    return a[0];
  }

  /** 0〜n-1 の偏りのない整数（端数は棄却する） */
  function randomInt(n) {
    const max = Math.floor(4294967296 / n) * n;
    let v;
    do { v = u32(); } while (v >= max);
    return v % n;
  }

  /** マス内の停止位置。-0.5〜0.5 がマスの両端で、境界付近は除外する */
  function randomOffset() {
    return ((u32() / 4294967296) * 2 - 1) * (0.5 - CONFIG.stopMargin);
  }

  function newId() {
    return Date.now().toString(36) + '-' + u32().toString(36) + u32().toString(36);
  }

  /* ---------------- 配分 ---------------- */
  function wheelKey(game) {
    if (!game.kakuhen) return 'noKakuhen';
    return game.mode;
  }
  /** 今の盤面 { cells: マスの並び, w: 各マスの幅 } */
  const tableOf = (game, key) => game.table[key || wheelKey(game)];

  /* マスの幅は整数で持つ。1周 = FULL。抽選もこの整数で行うので、表示幅と確率がずれない */
  const FULL = 3600000;
  const equal = (n) => new Array(n).fill(FULL / n);
  const widths = (w) => (typeof w === 'number' ? equal(w) : w);
  const sum = (a) => a.reduce((x, y) => x + y, 0);

  /**「確変?!」の分岐先と、その割合（0.1%単位、合計1000） */
  const BRANCHES = ['kakuhen', 'reverse', 'zero'];
  const splitOf = (s) => [1000 - s.split.reverse - s.split.zero, s.split.reverse, s.split.zero];

  /** 帯の上の位置 x（0〜1）にある分岐先 */
  function branchAt(split, x) {
    const last = split.reduce((n, w, i) => (w > 0 ? i : n), 0);      // 小数の誤差で余っても、幅のある最後の区画に収める
    let k = Math.min(Math.max(x, 0), 1) * 1000, i = 0;
    while (i < last && k >= split[i]) k -= split[i++];
    return i;
  }
  /** 演出ごとの、出る割合 w（合計1）と、その演出での分岐の割合 split（合計1000・小数のまま）。split は全体の割合 */
  function showTable(split) {
    return Object.keys(CONFIG.shows).map((k) => {
      const { a, b } = CONFIG.shows[k], part = split.map((p, i) => (p / 1000) * ((i ? b : a) / 100)), w = sum(part);
      return { k, w, split: part.map((x) => (w > 0 ? (x / w) * 1000 : 0)) };
    });
  }
  function drawShow(split) {
    const t = showTable(split).filter((x) => x.w > 0);
    let x = (u32() + 0.5) / 4294967296, i = 0;
    while (i < t.length - 1 && x >= t[i].w) x -= t[i++].w;
    return { show: t[i].k, split: t[i].split };
  }
  /** 移動量のずれ。幅の中から、どこも等しく選ぶ。タップの前に選んで保存しておく */
  const drawSlip = (show, timing) => ((u32() + 0.5) / 4294967296 - 0.5) * (CONFIG.period[show] || 0) * CONFIG.timing[timing] + 0;
  /** 今の「確変?!」の演出・割合・ずれ。plain は期待度を表さないパネル（設定が「パネルのみ」・演出を選ぶ前の保存データ） */
  const showOf = (g) => {
    const p = g.pending;
    return p && p.show ? { show: p.show, split: p.split, plain: !!p.plain, slip: p.slip || 0 } : { show: 'panel', split: g.split, plain: true, slip: 0 };
  };
  /** 帯の上の、どこも等しく出る位置（自動で止めるとき用） */
  const randomSpot = () => (randomInt(1000000) + 0.5) / 1000000;
  /** 抽選が「確変?!」に止まり、針を止めるのを待っているか。必ず同じ結果になる割合なら待たない */
  const waitsTap = (g) => !!g.pending && tableOf(g).cells[g.pending.index] === 'kakuhen' && Math.max(...g.split) < 1000;

  /** 次も続く確率。「確変?!」は、確変になる分だけを数える。復活ストックがあれば、必ず続くので 1 */
  function continueRate(game) {
    const t = tableOf(game);
    if (game.stock > 0 && game.mode !== 'normal') return 1;
    return sum(t.w.map((w, i) => (t.cells[i] === 'kakuhen' ? (w * game.split[0]) / 1000 : multOf(t.cells[i]) ? w : 0))) / sum(t.w);
  }

  function drawIndex(w) {
    let x = randomInt(sum(w)), i = 0;
    while (x >= w[i]) x -= w[i++];
    return i;
  }

  /* ---------------- 予告 ----------------
   * 決まった結果の「ヒント」。必ず index と offset を決めたあとに選ぶので、どのモードでも結果の出方は同じになる。
   * 良い結果かどうかは、止まるマスだけで決める（「確変?!」の分岐先は、タップするまで決まっていないので含まない）。 */
  const OMENS = ['blue', 'green', 'red', 'rainbow'];      // 期待度の低い順
  const isGood = (k, list) => list.includes(k) || (k[0] === 'x' && Number(k.slice(1)) >= CONFIG.good.mult) || (k[0] === '+' && Number(k.slice(1)) >= CONFIG.good.plus);
  /** 連チャンの盤面で、各マスが良い結果か。盤面ごとに置ける項目が違うので、どの盤面でも同じ決まりで見る */
  const goodChain = (key, cells) => cells.map((k) => isGood(k, CONFIG.good.chain));
  /** フリップの盤で、各マスが良い結果か。予告は勝負盤と、激アツ盤・超激アツ盤（当たりすべて）。盾を持っている間の盾のマスは、実際の効果（＋3）で見る */
  const goodFlip = (key, cells, shield) => cells.map((k) => (key === 'fight' ? isGood(flipCell(k, shield), CONFIG.good.flip) : (key === 'hot1' || key === 'hot2') && k !== 'miss' && k !== 'reverse'));
  /** 予告を1つ選ぶ。good は各マスが良い結果か、want は指定（デバッグ用）。出さないときは null */
  function drawOmen(style, good, index, want) {
    if (!good.includes(true)) return null;
    const late = style === CONFIG.omenLate, t = CONFIG.omen[style] || {}, side = good[index] ? 0 : 1;
    if (want !== undefined) return OMENS.includes(want) && (want !== 'rainbow' || good[index]) ? { k: want, late } : null;
    let x = ((u32() + 0.5) / 4294967296) * 100;
    for (const k of OMENS) {
      const p = t[k] ? t[k][side] : 0;
      if (x < p) return { k, late };
      x -= p;
    }
    return null;
  }
  /** 良い結果の確率が q の盤での、予告ごとの出る割合 p と期待度 rate（良い結果になる割合）。出ない予告は含まない */
  function omenTable(style, q) {
    const t = CONFIG.omen[style] || {};
    return OMENS.filter((k) => t[k] && q > 0).map((k) => {
      const a = (q * t[k][0]) / 100, b = ((1 - q) * t[k][1]) / 100;
      return { k, p: a + b, rate: a / (a + b) };
    });
  }
  /** 盤の中で、良い結果の占める割合 */
  const goodShare = (good, w) => sum(w.filter((_, i) => good[i])) / sum(w);
  /** 保存してある予告が正しいか。虹は、良い結果のときだけ */
  const validOmen = (o, good) => o === null || (!!o && typeof o === 'object' && OMENS.includes(o.k) && typeof o.late === 'boolean' && good !== undefined && (o.k !== 'rainbow' || good));
  const withoutOmen = (p) => { const q = Object.assign({}, p); delete q.omen; return q; };

  /* ---------------- 角度 ----------------
   * 回転 0 のとき、マス 0 の中心が真上。以降は時計回りに並ぶ。
   * 盤面を時計回りに R 度回すと、針（真上）は盤面上の -R 度を指す。
   * w はマスの幅の配列。数値を渡すと、その数の等幅マスとして扱う。 */
  const mod = (a, n) => ((a % n) + n) % n;

  /** マスの中心角と幅（度） */
  function cellGeo(index, w) {
    const ws = widths(w), k = 360 / sum(ws);
    const start = (sum(ws.slice(0, index)) - ws[0] / 2) * k;
    return { center: start + (ws[index] * k) / 2, width: ws[index] * k };
  }

  function stopAngle(index, offset, w) {
    const g = cellGeo(index, w);
    return mod(-(g.center + offset * g.width), 360);
  }

  /** 針の位置。gap は、次に針を通過する境界までの角度 */
  function pointerAt(rotation, w) {
    const ws = widths(w), k = 360 / sum(ws);
    let a = mod(-rotation + (ws[0] * k) / 2, 360), i = 0;
    while (i < ws.length - 1 && a >= ws[i] * k) a -= ws[i++] * k;
    return { index: i, gap: a, width: ws[i] * k };
  }
  const indexAt = (rotation, w) => pointerAt(rotation, w).index;

  /** start から時計回りに turns 周以上回って、指定マスで止まる角度 */
  function spinEnd(start, index, offset, w, turns) {
    return start + turns * 360 + mod(stopAngle(index, offset, w) - start, 360);
  }

  /** 回転の進み具合 0〜1。急加速 → 自然な減速 → 最後の1秒は強い減速で粘る */
  function spinEase(t, T) {
    const ramp = 0.2, tail = 1, v1 = 0.24;
    const mid = T - ramp - tail;
    const dMid = (x) => x - ((1 - v1) * x * x) / (2 * mid);
    const dTail = (s) => (v1 * (1 - Math.pow(1 - s, 3))) / 3;
    const total = ramp / 2 + dMid(mid) + dTail(1);
    if (t <= 0) return 0;
    if (t >= T) return 1;
    if (t < ramp) return (t * t) / (2 * ramp) / total;
    if (t < T - tail) return (ramp / 2 + dMid(t - ramp)) / total;
    return (ramp / 2 + dMid(mid) + dTail(t - (T - tail))) / total;
  }

  /* ---------------- ゲーム ---------------- */
  function newGame(settings, rotation) {
    const table = makeTable(settings);
    return {
      id: newId(),
      table,            // 盤面ごとのマスの並びと幅。ゲームの途中で設定が変わっても影響しない
      split: splitOf(settings),      //「確変?!」の分岐の割合 [確変, 逆払い, ×0]
      base: settings.base, limit: settings.limit, kakuhen: settings.kakuhen,
      bonus: settings.bonus, hold: settings.hold,      // ルーレット前の報酬（ポイント）と、その扱い
      mult: 1, chain: 0, mode: 'normal',
      stock: 0,         // 復活ストックの数。ステージの間だけ使う
      stage: null,      // 確変ステージに入る前の { chain: 連チャン数, mult: 倍率 }。ステージで増えた分は、ここからの差
      hadKakuhen: false, hadSuper: false,
      rotation: offBorder(rotation || 0, table[settings.kakuhen ? 'normal' : 'noKakuhen'].w),
      shows: [],        // このゲームで出た「確変?!」の演出（履歴に残す）
      steps: [],        // 止まったマスの順番（結果画面に出す）。いつもと違う働きをしたマスは、chainStep の as で残す
      cut: false,       // 長くなりすぎて、古い順番を省いた印
      pending: null,    // 回転前に保存する抽選結果 { id, index, offset }。「確変?!」なら演出 { show, split, plain, slip } も、予告が出るなら omen { k: 色, late: 止まる直前に出す } も入る
      finished: null,   // { result: 'stop'|'reverse'|'zero'|'complete', delta, reward, via }。delta はルーレット分、reward は報酬分の増減で、足すと合計。via は「確変?!」から分岐した印、stage はステージの成績（stageOf）
    };
  }

  /** 新しい配分に変わったとき、針が境界線上に来ないようにずらす */
  function offBorder(rotation, w) {
    const p = pointerAt(rotation, w), m = 0.5 - CONFIG.stopMargin;
    const off = p.gap / p.width - 0.5;
    return Math.abs(off) <= m ? rotation : stopAngle(p.index, Math.sign(off) * m, w);
  }

  const inProgress = (g) => !g.finished && (g.chain > 0 || !!g.pending || g.mode !== 'normal');

  /** ステージの成績 { n: 連チャン数, from・to: 入る前と今の倍率, super: 超確変に上がったか }。ステージに入っていなければ null */
  const stageOf = (g) => (g.stage ? { n: g.chain - g.stage.chain, from: g.stage.mult, to: g.mult, super: g.hadSuper } : null);

  /** 終わり方ごとの、報酬分の増減（ポイント） */
  function rewardOf(g, result) {
    const W = g.bonus || 0;
    if (g.hold !== 'bet' || result === 'stop' || result === 'complete') return W;
    return result === 'reverse' && W ? -W : 0;
  }
  /** 今の倍率のまま result で終わったときの、報酬込みの合計（点数） */
  const totalIf = (g, result) => rewardOf(g, result) + g.base * (result === 'zero' ? 0 : result === 'reverse' ? -g.mult : g.mult);

  /**
   * 止まったマスを適用する（純粋関数）。
   * effects には再生する演出を、優先順位を解決した順番で入れる。
   * branch は「確変?!」に止まったときの分岐先（BRANCHES の番号）。cell には分岐したあとの項目が入る。
   */
  function applyCell(game, index, branch) {
    const key = wheelKey(game), land = tableOf(game).cells[index], split = land === 'kakuhen' && branch > 0;
    const cell = split ? BRANCHES[branch] : land;
    const g = Object.assign({}, game);
    const out = { cell, index, key, before: game, after: g, effects: [], as: null }, step = chainStep(g.mode, g.stock, g.limit - g.chain, cell);

    if (!step) {
      g.finished = { result: cell, delta: cell === 'zero' ? 0 : (cell === 'stop' ? 1 : -1) * g.base * g.mult, reward: rewardOf(g, cell) };
      if (split) g.finished.via = true;
      if (g.stage) { g.finished.stage = stageOf(g); if (cell === 'stop') out.effects.push('stageEnd'); }
      out.effects.push(cell);
      return out;
    }

    out.as = step.as;
    if (!g.stage && step.mode !== 'normal') g.stage = { chain: g.chain, mult: g.mult };
    g.mult *= step.n;
    g.chain += step.up;
    g.mode = step.mode;
    g.stock = step.stock;
    if (cell === 'kakuhen') g.hadKakuhen = true;
    if (cell === 'super') g.hadSuper = true;

    // 上限到達はすべてに優先。終わるので、盤面は止まったときのまま
    if (g.chain >= g.limit) {
      g.mode = game.mode;
      g.stock = game.stock;
      g.finished = { result: 'complete', delta: g.base * g.mult, reward: rewardOf(g, 'complete') };
      if (g.stage) g.finished.stage = stageOf(g);
      out.effects.push('complete');
      return out;
    }

    if (cell === 'super') out.effects.push('superEntry');
    else if (cell === 'kakuhen') out.effects.push('kakuhenEntry');
    else if (step.as === 'saved' || step.as === 'savedRev') { out.effects.push('revival'); if (!g.stock) out.effects.push('noStock'); }
    else if (cell === 'revive' && !step.as) out.effects.push('stockUp');
    else if (cell === 'double' && !step.as) out.effects.push('double');
    else out.effects.push(g.chain === 1 ? 'chainEntry' : 'chain');
    return out;
  }

  /** 連チャン数 → 演出テーマ */
  function themeOf(chain) {
    if (chain >= 7) return 'kiwami';
    if (chain >= 5) return 'thunder';
    if (chain >= 3) return 'fire';
    if (chain >= 2) return 'gold';
    return chain === 1 ? 'start' : 'none';
  }

  /** 全分岐を applyCell でたどった平均獲得額（基準ポイント比）。chainStats の検算用。
   *  ストックの増減で同じ状態に戻ってくるので、値が変わらなくなるまで繰り返す */
  function expectedValue(settings) {
    const V = new Map(), idOf = (g) => [g.chain, g.mode, g.stock].join();      // その時点の倍率に対する比
    let gap = 1, pass = null;
    const walk = (g) => {
      if (g.finished) return g.finished.delta / g.mult;
      const id = idOf(g);
      if (pass.has(id)) return V.get(id) || 0;
      pass.add(id);
      const { cells, w } = tableOf(g), worth = (i, b) => { const a = applyCell(g, i, b).after; return (walk(a) * a.mult) / g.mult; };
      const v = w.reduce((s, x, i) => s + x * (cells[i] === 'kakuhen' ? sum(g.split.map((q, n) => (q ? (q / 1000) * worth(i, n) : 0))) : worth(i)), 0) / sum(w);
      gap = Math.max(gap, Math.abs(v - (V.get(id) || 0)));
      V.set(id, v);
      return v;
    };
    const start = newGame(Object.assign({}, CONFIG.defaults, settings, { base: 1 }));
    for (let i = 0; i < 2000 && gap > 1e-13; i++) { gap = 0; pass = new Set(); walk(start); }
    return V.get(idOf(start));
  }

  /* ---------------- 平均点数と分散の調整 ----------------
   * 固定した項目の出現率は動かさず、残りの項目だけを元の出現率 p0 から
   *   p ∝ p0 · exp(a·r + b·(r - 0.5)²)
   * の形で動かす。r はその項目の「うれしさ」（逆払い -1 … STOP 1、×2 は 2）。
   * b を上げると、たいてい逆払いと高倍率が増えて差が広がる。a は指定された平均になるように求める。
   * 分散度 50・平均の指定なし（a = b = 0）なら p0 のまま。分散度と b の対応は、固定や項目によって
   * 向きが変わることがあるので、実際の標準偏差を調べて「上げるほど必ず広がる」ように決める（reach）。 */
  const keysFor = (kakuhen) => (kakuhen ? ['normal', 'kakuhen', 'super'] : ['noKakuhen']);
  const IC = CONFIG.item, TC = CONFIG.tuning;
  const standard = (key) => Object.keys(CONFIG.wheels[key]).map((k) => ({ k, p: Math.round(CONFIG.wheels[key][k] * 10) }));
  const itemsOf = (s, key) => (s.items && s.items[key]) || standard(key);
  const pinsOf = (s, key) => (s.pins && s.pins[key]) || [];
  const canUse = (key, k) => CONFIG.addable[key].includes(k) || (/^x\d$/.test(k) && Number(k[1]) >= IC.multMin && Number(k[1]) <= IC.multMax);
  const JOY = { stop: 1, zero: 0, reverse: -1, kakuhen: 2.5, super: 3, double: 3, revive: 2 };
  const joy = (k) => (JOY[k] !== undefined ? JOY[k] : 1 + Math.log2(multOf(k)));

  /** 各項目の出現率（合計1）。hold があれば、その項目は hold.p を下限として計算する。
   *  c は終わりやすさ（フリップの平均連チャン数を指定したとき）。ENDS の項目だけ、指数の中に c を足す */
  const ENDS = ['stop', 'lose', 'reverse'];
  function tilted(items, pins, joyOf, a, b, hold, c) {
    const least = IC.least / 1000, free = items.filter((x) => !pins.some((y) => y.k === x.k)), room = 1 - sum(pins.map((x) => x.p)) / 1000;
    const h = hold ? free.findIndex((x) => x.k === hold.k) : -1;
    let low = free.map((x) => Math.min(x.p / 1000, Math.max(least, Math.min(TC.floor, x.p / 2000))));
    if ((sum(low) + (h < 0 ? 0 : hold.p - low[h])) * 1.2 > room) low = free.map(() => least);
    if (h >= 0) low[h] = hold.p;
    const e = free.map((x, i) => Math.log(Math.max(1e-6, x.p / 1000 - low[i])) + a * joyOf(x.k) + b * (joyOf(x.k) - 0.5) * (joyOf(x.k) - 0.5) + (c && ENDS.includes(x.k) ? c : 0));
    const top = Math.max(...e), q = e.map((v) => Math.exp(v - top));
    const z = sum(q), spare = Math.max(0, room - sum(low));
    const at = new Map(free.map((x, i) => [x.k, low[i] + (spare * q[i]) / z]));
    return items.map((x) => { const y = pins.find((c) => c.k === x.k); return { k: x.k, p: y ? y.p / 1000 : at.get(x.k), pinned: !!y }; });
  }
  /** 盤面 key の各項目の出現率（合計1） */
  const chances = (s, key, a, b) => tilted(itemsOf(s, key), pinsOf(s, key), joy, a, b);

  /** 1ゲームの成績（基準ポイント比）を、抽選せずに厳密に計算する。odds は {盤面: [{k, p}]}、split は「確変?!」の分岐の割合 */
  function chainStats(odds, limit, kakuhen, split) {
    const r = chainWalk(odds, kakuhen, split)(limit, 'normal', 0);
    return Object.assign({}, r, { sd: Math.sqrt(Math.max(0, r.sq - r.avg * r.avg)) });
  }
  /** ステージでは、ストックが増える・STOP か逆払いで減る、が行き来する（V[i] = c[i] + up[i]·V[i+1] + down[i]·V[i-1]）。
   *  少ないほうから順に V[i] を V[i+1] の式で表し、最後から戻って決める。繰り返して値が変わらなくなったときと同じ答えになる。
   *  at(i) はストック i 個のときの { c: 項目ごとの値, up, down }、答えはストックの数ごとの値 */
  function byStock(at, keys) {
    const n = CONFIG.stock.max, q = [], V = [];      // V[i] = a + b·V[i+1]
    for (let i = 0; i <= n; i++) {
      const s = at(i), z = i ? 1 / (1 - s.down * q[i - 1].b) : 1, a = {};
      for (const k of keys) a[k] = z * (s.c[k] + (i ? s.down * q[i - 1].a[k] : 0));
      q.push({ a, b: z * s.up });
    }
    for (let i = n; i >= 0; i--) { V[i] = {}; for (const k of keys) V[i][k] = q[i].a[k] + (i < n ? q[i].b * V[i + 1][k] : 0); }
    return V;
  }
  /** 途中の状態からの成績を求める関数 walk(rest, mode, stock) を作る。
   *  rest: あと何回続けば上限か。倍率1から始めたときの 平均・二乗平均・プラス率・COMPLETE率・ステージに入る率（kakuhen）。
   *  minus: 逆払いで終わる確率、abs: ×0 以外で終わるときの 確率×倍率 の合計 */
  function chainWalk(odds, kakuhen, split) {
    const memo = new Map(), KEYS = ['avg', 'sq', 'plus', 'complete', 'kakuhen', 'minus', 'abs'], DONE = { avg: 1, sq: 1, plus: 1, complete: 1, kakuhen: 0, minus: 0, abs: 1 };
    const zero = () => ({ avg: 0, sq: 0, plus: 0, complete: 0, kakuhen: 0, minus: 0, abs: 0 });
    /** この状態から1回で決まる分と、連チャン数が増える先の分を足したもの c。ストックだけが変わる先は、確率のまま up（増える）・down（減る）に残す */
    const once = (rest, mode, stock) => {
      const c = zero(), at = { c, up: 0, down: 0 }, back = (p) => { c.avg -= p; c.sq += p; c.minus += p; c.abs += p; };
      for (const { k, p: all } of odds[kakuhen ? mode : 'noKakuhen']) {
        const p = k === 'kakuhen' ? (all * split[0]) / 1000 : all, m = chainStep(mode, stock, rest, k);
        if (k === 'kakuhen') back((all * split[1]) / 1000);
        if (!m) {
          if (k === 'stop') { c.avg += p; c.sq += p; c.plus += p; c.abs += p; } else if (k === 'reverse') back(p);
          continue;
        }
        if (!m.up) { at[m.stock > stock ? 'up' : 'down'] += p; continue; }
        const g = rest > m.up ? walk(rest - m.up, m.mode, m.stock) : DONE, n = m.n;
        c.avg += p * n * g.avg; c.sq += p * n * n * g.sq; c.plus += p * g.plus; c.complete += p * g.complete;
        c.minus += p * g.minus; c.abs += p * n * g.abs;
        c.kakuhen += p * (mode === 'normal' && m.mode !== 'normal' ? 1 : g.kakuhen);
      }
      return at;
    };
    const idOf = (rest, mode, stock) => rest * 100 + stock * 10 + 'nks'.indexOf(mode[0]);
    const walk = (rest, mode, stock) => {
      const id = idOf(rest, mode, stock);
      if (memo.has(id)) return memo.get(id);
      if (mode === 'normal') { memo.set(id, once(rest, mode, 0).c); return memo.get(id); }
      byStock((i) => once(rest, mode, i), KEYS).forEach((v, i) => memo.set(idOf(rest, mode, i), v));
      return memo.get(id);
    };
    return walk;
  }
  /** 逆払いで終わり、失う額（base × 倍率）が bonus より大きい確率 */
  function lossOver(odds, limit, kakuhen, split, base, bonus) {
    const walk = chainWalk(odds, kakuhen, split), memo = new Map(), top = Math.max(2, ...Object.values(odds).flat().map((x) => (x.k === 'double' ? 2 : multOf(x.k))));      // 連チャン1回分で増える倍率の、最も大きいもの
    const go = (rest, M, mode, stock) => {
      if (!rest || base * M * Math.pow(top, rest) <= bonus) return 0;      // この先どれだけ伸びても超えない
      if (base * M > bonus) return walk(rest, mode, stock).minus;
      const id = (i) => `${rest},${M},${mode},${i}`;
      if (memo.has(id(stock))) return memo.get(id(stock));
      const at = (i) => {
        const s = { c: { v: 0 }, up: 0, down: 0 };
        for (const { k, p: all } of odds[kakuhen ? mode : 'noKakuhen']) {
          const m = chainStep(mode, i, rest, k), p = k === 'kakuhen' ? (all * split[0]) / 1000 : all;
          if (!m) continue;      // ここでの逆払いは bonus 以内なので、合計はマイナスにならない
          if (m.up) s.c.v += p * go(rest - m.up, M * m.n, m.mode, m.stock);
          else s[m.stock > i ? 'up' : 'down'] += p;
        }
        return s;
      };
      if (mode === 'normal') memo.set(id(0), at(0).c.v);
      else byStock(at, ['v']).forEach((x, i) => memo.set(id(i), x.v));
      return memo.get(id(stock));
    };
    return go(limit, 1, 'normal', 0);
  }

  const cache = new Map();
  function cached(key, fn) {
    if (!cache.has(key)) { if (cache.size > 300) cache.clear(); cache.set(key, fn()); }
    return cache.get(key);
  }

  /** 平均と分散度に合う a・b の求め方。連チャンとフリップで共通。
   *  key(s): 配分に関わる設定の目印、avgAt・sdAt(s, a, b): 平均・標準偏差（基準の何倍か）、grid(s): 平均を調べる a の並び、
   *  near: 平均を合わせる細かさ、fine: 両端の手前で向きが変わっていないかを、さらに細かく確かめる、
   *  rises(s): a を上げると平均も上がり続けるか（そのときは全体を調べず、範囲を狭めて探す）、
   *  turnsAt(s, a, b, c): 1ゲームで回す回数の平均。s.turns（平均連チャン数の指定）があるときだけ使い、c も動かして平均と回数の両方を合わせる */
  function tuner({ name, key, avgAt, sdAt, grid, near, fine, rises, turnsAt }) {
    let known = null;      // 最後に調べた分散度の両端 { key, ends }
    const turnsOf = (s) => (turnsAt && Number.isFinite(s.turns) ? s.turns : null);
    /** a を動かしたときの平均の一覧 [a, 平均] */
    const sweep = (s, b) => cached(`${name}sweep${b}${key(s)}`, () => grid(s).map((a) => [a, avgAt(s, a, b)]));
    /** 今の上限・項目・固定で選べる平均の範囲 */
    function avgRange(s) {
      const v = sweep(s, 0).map((x) => x[1]);
      return { min: Math.min(...v), max: Math.max(...v) };
    }
    /** 平均が t になる a をはさむ範囲 [a, 平均との差]×2。候補が複数あるときは、元の配分に近いもの。なければ null */
    function bracket(s, b, t) {
      const v = sweep(s, b);
      let best = null;
      for (let i = 1; i < v.length; i++) {
        if ((v[i - 1][1] - t) * (v[i][1] - t) > 0) continue;
        if (best === null || Math.abs(v[i][0] + v[i - 1][0]) < Math.abs(v[best][0] + v[best - 1][0])) best = i;
      }
      return best === null ? null : [v[best - 1], v[best]].map((x) => [x[0], x[1] - t]);
    }
    /** 平均が上がり続けるとき：from から答えのある向きへ、幅を広げながら進む */
    function walkTo(s, b, t, from) {
      let x = [from, avgAt(s, from, b) - t], step = 0.1;
      const dir = x[1] < 0 ? 1 : -1;
      for (;;) {
        const a = Math.max(-TC.tilt, Math.min(TC.tilt, x[0] + dir * step));
        if (a === x[0]) return null;
        const y = [a, avgAt(s, a, b) - t];
        if (y[1] * dir >= 0) return dir > 0 ? [x, y] : [y, x];
        x = y; step *= 2.5;
      }
    }
    /** 平均が t になる a（rough はおおよそでよいときの許容差、from は探し始めるところ）。なければ null */
    function tiltFor(s, b, t, rough, from) {
      const ends = rises && rises(s) ? walkTo(s, b, t, from || 0) : bracket(s, b, t);
      if (!ends) return null;
      let [[lo, fl], [hi, fh]] = ends, side = 0;
      const up = fh >= fl;
      // はさみうち法（イリノイ法）。二分法と同じ答えに、数回の計算でたどり着く
      for (let i = 0; i < 60 && hi - lo > 1e-12; i++) {
        const m = fh === fl ? (lo + hi) / 2 : (lo * fh - hi * fl) / (fh - fl), f = avgAt(s, m, b) - t;
        if (Math.abs(f) < (rough || near)) return m;
        if ((f < 0) === up) { lo = m; fl = f; if (side === 1) fh /= 2; side = 1; } else { hi = m; fh = f; if (side === -1) fl /= 2; side = -1; }
      }
      return (lo + hi) / 2;
    }
    const target = (s) => (Number.isFinite(s.avg) ? s.avg : avgAt(s, 0, 0));
    /* ---- 平均連チャン数 ---- */
    const [C0, C1] = TC.ending, FAR = 12;      // c の範囲は、分散度 50 で選べる平均連チャン数を決める。ほかの分散度では、指定値を保つために範囲の外も使う（FAR まで）
    /** c を決めたときに、平均が t になる a。前の答え from の近くから探す。なければ null */
    function tiltAt(s, c, t, from) {
      let a = from, y = avgAt(s, a, 0, c) - t, x = a + 0.02, z = avgAt(s, x, 0, c) - t;
      for (let i = 0; i < 20; i++) {
        if (Math.abs(z) < 1e-7) return x;
        const k = (z - y) / (x - a);
        if (!(Math.abs(k) > 1e-9)) return null;
        a = x; y = z;
        x -= Math.max(-0.8, Math.min(0.8, z / k));
        if (Math.abs(x) > FAR) return null;
        z = avgAt(s, x, 0, c) - t;
      }
      return null;
    }
    /** 分散度 50（b = 0）で、平均を t に保ったまま c を動かしたときの [c, a, 回数] の並び。
     *  回数が同じ向きに変わり続けている間だけを使う。両端が、選べる平均連チャン数の範囲になる */
    const curve = (s, t, quick) => cached(`${name}turns${quick ? 'q' : ''}${t}${key(s)}`, () => {
      const a0 = tiltFor(s, 0, t, 1e-7);
      if (a0 === null) return null;
      const a1 = tiltAt(s, 0, t, a0);
      if (a1 === null) return null;
      const first = [0, a1, turnsAt(s, a1, 0, 0)], list = [first];
      for (const dir of [1, -1]) {
        const way = [first];
        let sign = 0, step = quick ? 1.75 : 0.5;
        while (step > (quick ? 0.1 : 0.004)) {
          const was = way[way.length - 1], c = Math.max(C0, Math.min(C1, was[0] + dir * step));
          if (c === was[0]) break;
          const prev = way[way.length - 2], a = tiltAt(s, c, t, prev ? was[1] + ((was[1] - prev[1]) * (c - was[0])) / (was[0] - prev[0]) : was[1]);
          const n = a === null ? null : turnsAt(s, a, 0, c), d = n === null ? 0 : n - was[2];
          if (Math.abs(d) < 1e-7 || (sign && Math.sign(d) !== sign)) { step /= 3; continue; }      // 行き過ぎたら、幅を狭めて端を探す
          sign = Math.sign(d); way.push([c, a, n]);
        }
        if (dir > 0) list.push(...way.slice(1)); else list.unshift(...way.slice(1).reverse());
      }
      return list;
    });
    /** 選べる平均連チャン数の範囲。今の平均値・項目・固定・上限で決まり、この中ならどの分散度でも選べる */
    function turnsRange(s, quick) {
      const v = curve(s, target(s), quick);
      if (!v) { const x = solve(Object.assign({}, s, { turns: null })), n = turnsAt(s, x.a, x.b); return { min: n, max: n }; }
      const a = v[0][2], b = v[v.length - 1][2];
      return { min: Math.min(a, b), max: Math.max(a, b) };
    }
    /** 平均が t、回数が n になる { a, c }。前の答え from から、2変数のニュートン法で求める（傾きは、進むたびに手直しして使い回す）。なければ null */
    function pairFor(s, b, t, n, rough, from) {
      const at = (a, c) => [avgAt(s, a, b, c) - t, turnsAt(s, a, b, c) - n], size = (y) => Math.abs(y[0]) / (1 + Math.abs(t)) + Math.abs(y[1]);
      let { a, c, J } = from, y = at(a, c), old = !!J;
      for (let i = 0; i < 40; i++) {
        if (Math.abs(y[0]) < rough && Math.abs(y[1]) < rough) return { a, c, J };
        if (!J) { const h = 1e-4, p = at(a + h, c), q = at(a, c + h); J = [(p[0] - y[0]) / h, (q[0] - y[0]) / h, (p[1] - y[1]) / h, (q[1] - y[1]) / h]; old = false; }
        const det = J[0] * J[3] - J[1] * J[2];
        if (!(Math.abs(det) > 1e-10)) { if (!old) return null; J = null; continue; }
        let da = (J[1] * y[1] - J[3] * y[0]) / det, dc = (J[2] * y[0] - J[0] * y[1]) / det;
        const over = Math.max(1, Math.abs(da), Math.abs(dc) / 1.5);      // 1回で進みすぎないようにする
        da /= over; dc /= over;
        let z = null;
        for (let k = 0; k < 5; k++, da /= 3, dc /= 3) { z = at(a + da, c + dc); if (size(z) < size(y) * 0.9999) break; z = null; if (old) break; }
        if (!z) { if (!old) return null; J = null; continue; }
        const d2 = da * da + dc * dc, e0 = (z[0] - y[0] - J[0] * da - J[1] * dc) / d2, e1 = (z[1] - y[1] - J[2] * da - J[3] * dc) / d2;
        J = size(z) > size(y) * 0.3 ? null : [J[0] + e0 * da, J[1] + e0 * dc, J[2] + e1 * da, J[3] + e1 * dc];
        old = true; a += da; c += dc; y = z;
        if (Math.abs(a) > FAR || Math.abs(c) > FAR) return null;
      }
      return null;
    }
    /** 分散度 50 で、平均が t、回数が n になる { a, c } */
    function pairBase(s, t, n, quick) {
      const v = curve(s, t, quick);
      if (!v) return null;
      let i = 1;
      while (i < v.length - 1 && (v[i - 1][2] - n) * (v[i][2] - n) > 0) i++;
      if (v.length < 2) return { a: v[0][1], c: v[0][0] };
      const [p, q] = [v[i - 1], v[i]], k = Math.min(1, Math.max(0, (n - p[2]) / (q[2] - p[2]))), from = { a: p[1] + (q[1] - p[1]) * k, c: p[0] + (q[0] - p[0]) * k };
      return pairFor(s, 0, t, n, near, from) || from;
    }
    /** 平均を保ったまま、b = 0 からばらつきが増え続ける（減り続ける）方向と、その終点 */
    function reach(s) {
      const t = target(s), n = turnsOf(s), ends = cached(`${name}reach${t}/${n}${key(s)}`, () => {
        let last = n === null ? 0 : pairBase(s, t, n);      // 1つ前の答え（a、回数の指定があるときは { a, c }）。次の答えは近くにある
        const path = [], rough = 1e-6 * (1 + Math.abs(t));      // 回数の指定があるとき、調べた [b, 答え]
        const at = (b) => {
          if (n !== null) { const x = last && pairFor(s, b, t, n, rough, last); if (!x) return null; last = x; path.push([b, x]); return sdAt(s, x.a, b, x.c); }
          const a = tiltFor(s, b, t, rough, last); if (a === null) return null; last = a; return sdAt(s, a, b);
        };
        const now = at(0), start = last, end = { up: 0, down: 0, sdUp: now, sdDown: now, path };
        if (now === null) return end;
        for (const dir of [1, -1]) {
          const way = [[0, now]];      // ばらつきが同じ向きに変わり続けている間の [b, 標準偏差]
          let sign = 0;
          last = start;
          for (let i = 1; i <= 8; i++) {
            const b = (dir * i * TC.swing) / 8, sd = at(b), was = way[i - 1][1];
            if (sd === null || Math.abs(sd - was) < 1e-5 * was) break;
            if (sign && Math.sign(sd - was) !== sign) break;
            sign = Math.sign(sd - was); way.push([b, sd]);
          }
          // 最後の1段で伸びが鈍っていたら、途中で折り返していないかを確かめ、折り返しの手前までにする
          const grow = (i) => Math.abs(way[i][1] - way[i - 1][1]), n = way.length - 1;
          for (let i = 0; fine && i < 6 && way.length > 1 && (n === 1 || grow(n) < 0.6 * grow(n - 1) || i); i++) {
            const [p, q] = way.slice(-2), b = (p[0] + q[0]) / 2, sd = at(b);
            if (sd === null || (sd - p[1]) * sign <= 0) { way.pop(); break; }
            if ((q[1] - sd) * sign > 0) way.splice(-1, 0, [b, sd]); else way.splice(-1, 1, [b, sd]);
          }
          const [b, sd] = way[way.length - 1];
          if (sd > end.sdUp) { end.up = b; end.sdUp = sd; }
          if (sd < end.sdDown) { end.down = b; end.sdDown = sd; }
        }
        return end;
      });
      known = { key: key(s), ends };
      return ends;
    }
    /** 設定に合う a と b。quick なら、分散度の両端は最後に調べたものを使う（スライダーを動かしている間の表示用） */
    function solve(s, quick) {
      const k = (s.spread - 50) / 50, ends = !k ? null : quick && known && known.key === key(s) ? known.ends : reach(s);
      const b = k ? Math.abs(k) * ends[k > 0 ? 'up' : 'down'] : 0;
      if (turnsOf(s) !== null) return solvePair(s, b, ends, quick);
      if (!b && !Number.isFinite(s.avg)) return { a: 0, b: 0 };
      const t = target(s), a = tiltFor(s, b, t);
      if (a !== null) return { a, b };
      return { a: sweep(s, b).reduce((x, y) => (Math.abs(y[1] - t) < Math.abs(x[1] - t) ? y : x))[0], b };
    }
    /** 平均連チャン数の指定があるとき。調べてある答えのうち b が一番近いものから始める。両端が古くて届かないときは、届くところまでにする */
    function solvePair(s, b, ends, quick) {
      const t = target(s), n = turnsOf(s), path = ends ? ends.path : [], close = b && path.length ? path.reduce((x, y) => (Math.abs(y[0] - b) < Math.abs(x[0] - b) ? y : x))[1] : null;
      const hit = close && pairFor(s, b, t, n, near, close);
      if (hit) return { a: hit.a, b, c: hit.c };
      let x = pairBase(s, t, n, quick), at = 0;
      if (!x) return solve(Object.assign({}, s, { turns: null }), quick);
      for (let i = 1, m = Math.ceil(Math.abs(b) / 0.2); i <= m; i++) { const y = pairFor(s, (b * i) / m, t, n, near, x); if (!y) break; x = y; at = (b * i) / m; }
      return { a: x.a, b: at, c: x.c };
    }
    /** b に当たる分散度 */
    function spreadFor(s, b) {
      const r = reach(s), k = b * r.up > 0 ? Math.min(1, b / r.up) : b * r.down > 0 ? -Math.min(1, b / r.down) : 0;
      return Math.round((50 + 50 * k) * 100) / 100;
    }
    /** 分散度を動かすと結果が変わるか */
    const works = (s) => { const r = reach(s); return r.sdUp - r.sdDown > 1e-3 * (r.sdUp + 0.01); };
    /** 平均と平均連チャン数を範囲内に収め、平均が元の配分と同じなら null（指定なし）に戻す */
    function normalize(s, quick) {
      if (s.avg !== null) {
        const r = avgRange(s);
        s.avg = Math.min(r.max, Math.max(r.min, s.avg));
        if (s.spread === 50 && Math.abs(s.avg - avgAt(s, 0, 0)) < 1e-4) s.avg = null;
      }
      if (turnsOf(s) !== null) { const r = turnsRange(s, quick); s.turns = Math.min(r.max, Math.max(r.min, s.turns)); }
      return s;
    }
    return { avgRange, turnsRange, solve, spreadFor, works, normalize };
  }

  const oddsAt = (s, a, b) => { const o = {}; for (const key of keysFor(s.kakuhen)) o[key] = chances(s, key, a, b); return o; };
  const statsAt = (s, a, b) => chainStats(oddsAt(s, a, b), s.limit, s.kakuhen, splitOf(s));
  const avgAt = (s, a, b) => statsAt(s, a, b).avg;
  const tuneKey = (s) => JSON.stringify([s.items, s.pins, s.limit, s.kakuhen, splitOf(s)]);

  /** 項目の編集次第では、a を動かしたときの平均が単調にならないので、全体を調べる */
  const GRID = Array.from({ length: 25 }, (_, i) => TC.tilt * (i / 12 - 1));
  const { avgRange, solve, spreadFor, works: spreadWorks, normalize: normalizeTuning } = tuner({ name: '', key: tuneKey, avgAt, sdAt: (s, a, b) => statsAt(s, a, b).sd, grid: () => GRID, near: 1e-12 });

  /** 項目と出現率を、マスの並びと幅にする。countOf(units) は項目ごとのマスの数、std は標準の並び。
   *  even なら、輪の全体に均等に散らばるように、項目ごとに始まりをずらす */
  function layCells(odds, countOf, std, even) {
    const units = odds.map((x) => Math.round(x.p * FULL));
    let big = 0;                 // 丸めの端数は、固定していない一番大きい項目へ
    odds.forEach((x, i) => { if (odds[big].pinned !== x.pinned ? odds[big].pinned : units[i] > units[big]) big = i; });
    units[big] += FULL - sum(units);
    const count = countOf(units), n = sum(count);
    let order = std && std.length === n && odds.every((x, i) => std.filter((k) => k === x.k).length === count[i]) ? std.map((k) => odds.findIndex((x) => x.k === k)) : null;
    if (!order) {
      const left = count.slice(), credit = count.map((c, i) => (even ? -(count.slice(0, i).filter((x) => x === c).length + 0.5) / count.filter((x) => x === c).length : 0));
      order = [];
      while (order.length < n) {
        const last = order[order.length - 1], end = order.length === n - 1 ? order[0] : -1;
        count.forEach((c, i) => { credit[i] += c / n; });
        const can = left.map((_, i) => i).filter((i) => left[i]);
        const ok = can.filter((i) => i !== last && i !== end), pool = ok.length ? ok : can;
        const i = pool.reduce((x, y) => (credit[y] > credit[x] + 1e-9 ? y : x));
        credit[i]--; left[i]--; order.push(i);
      }
      if (even) apart(order);
    }
    const used = count.map(() => 0);
    const w = order.map((i) => {
      const part = Math.floor(units[i] / count[i]);
      return ++used[i] === count[i] ? units[i] - part * (count[i] - 1) : part;
    });
    return { cells: order.map((i) => odds[i].k), w };
  }
  /** 輪の上で隣り合った同じ項目を、離れたところへ移す */
  function apart(order) {
    const n = order.length, at = (i) => order[((i % order.length) + order.length) % order.length];
    for (let t = 0; t < n; t++) {
      const i = order.findIndex((x, j) => x === at(j + 1)), v = order[i];
      if (i < 0) return;
      order.splice(i, 1);
      const j = order.findIndex((x, k) => x !== v && at(k - 1) !== v);      // j の手前に入れる
      if (j < 0) { order.splice(i, 0, v); return; }
      order.splice(j, 0, v);
    }
  }
  /** 連チャンの盤面。出やすい項目は約12.5%ごとに分けて散らす */
  const makeCells = (key, odds) => layCells(odds, (units) => units.map((u) => Math.max(1, Math.round((u / FULL) * 8))), CONFIG.layout[key]);

  /** 設定から、使う盤面をすべて作る */
  function makeTable(s) {
    return cached(`table${s.avg}/${s.spread}${tuneKey(s)}`, () => {
      const x = solve(s), odds = oddsAt(s, x.a, x.b), t = {};
      for (const key in odds) t[key] = makeCells(key, odds[key]);
      return t;
    });
  }

  /** 設定画面に出す成績と配分。spreadWorks は、分散度を動かすと結果が変わるか */
  function analyze(s) {
    return cached(`stats${s.avg}/${s.spread}${tuneKey(s)}`, () => {
      const x = solve(s), odds = oddsAt(s, x.a, x.b);
      return Object.assign({ odds, spreadWorks: spreadWorks(s) }, chainStats(odds, s.limit, s.kakuhen, splitOf(s)));
    });
  }

  /** ルーレット前の報酬を含めた成績（基準ポイント比）。below は、合計がマイナスになる確率 */
  function rewardStats(s, hold) {
    const a = analyze(s), W = s.bonus / s.base, how = hold || s.hold;
    if (how === 'keep') {
      const below = cached(`below${s.bonus}/${s.base}/${s.avg}/${s.spread}${tuneKey(s)}`, () => lossOver(a.odds, s.limit, s.kakuhen, splitOf(s), s.base, s.bonus));
      return { avg: W + a.avg, sd: a.sd, below };
    }
    const avg = W * (a.plus - a.minus) + a.avg;
    return { avg, sd: W ? Math.sqrt(Math.max(0, W * W * (a.plus + a.minus) + 2 * W * a.abs + a.sq - avg * avg)) : a.sd, below: a.minus };
  }
  /** ゲームの今の状態からの、報酬込みの平均（基準ポイント比）。見えている盤面のマスの幅から計算し、抽選済みの結果は見ない */
  function outlook(g) {
    const r = cached(`outlook${JSON.stringify([g.table, g.split, g.kakuhen, g.limit - g.chain, g.mode, g.stock])}`, () => {
      const odds = {};
      for (const key of keysFor(g.kakuhen)) odds[key] = g.table[key].cells.map((k, i) => ({ k, p: g.table[key].w[i] / FULL }));
      return chainWalk(odds, g.kakuhen, g.split)(g.limit - g.chain, g.mode, g.stock);
    });
    const W = (g.bonus || 0) / g.base;
    return (g.hold === 'bet' ? W * (r.plus - r.minus) : W) + g.mult * r.avg;
  }

  const clampSpread = (v) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(100, Math.max(0, v)) : null);

  /* ---------------- 項目の編集（どのルーレットでも共通） ----------------
   * least は出現率の下限（0.1%単位）。項目ごとに違うときは、項目から下限を返す関数 */
  const leastOf = (least, k) => (typeof least === 'function' ? least(k) : least);
  /** 項目の比を保って合計 total にする。どれも下限以上 */
  function distribute(items, total, least) {
    const low = items.map((x) => leastOf(least, x.k)), extra = items.map((x, i) => Math.max(0, x.p - low[i])), z = sum(extra), room = total - sum(low);
    const want = extra.map((e) => (z > 0 ? (room * e) / z : room / items.length)), got = want.map((x) => Math.floor(x + 1e-9));
    const order = want.map((_, i) => i).sort((x, y) => (want[y] - got[y]) - (want[x] - got[x]));   // 端数は大きい順に配る
    for (let i = 0, rest = room - sum(got); i < rest; i++) got[order[i]]++;
    return items.map((x, i) => ({ k: x.k, p: got[i] + low[i] }));
  }
  /** 固定だけで合計100%を超える（残りの項目の分がない）ときは、古い固定から外す */
  function trimPins(ids, pins, least) {
    let r = pins.filter((x) => ids.includes(x.k));
    for (;;) {
      const free = ids.filter((k) => !r.some((x) => x.k === k)), need = 1000 - sum(r.map((x) => x.p));
      if (free.length ? need >= sum(free.map((k) => leastOf(least, k))) : need === 0) return r;
      r = r.slice(1);
    }
  }
  /** 今の出現率 p（0〜1）のまま固定するときの値。最後の1つなら、残り全部 */
  function pinValue(ids, pins, k, p, least) {
    const others = pins.filter((x) => x.k !== k);
    return others.length === ids.length - 1 ? 1000 - sum(others.map((x) => x.p)) : Math.max(leastOf(least, k), Math.round(p * 1000));
  }
  /** 項目と固定を1つ編集する。{ items, pins, changed: 項目が変わったか } か { error } を返す。
   *  R は盤ごとの決まり { can(k), max, added, least, order, rename(k, to), now(k): 今の出現率 } */
  function editItems(op, was, pinned, R) {
    const n = was.length, at = was.findIndex((x) => x.k === op.k), fail = (error) => ({ error });
    let items = was.map((x) => Object.assign({}, x)), pins = pinned;
    if (op.type === 'add') {
      if (!R.can(op.k)) return fail('range');
      if (at >= 0) return fail('duplicate');
      if (n >= R.max) return fail('full');
      items = distribute(items, 1000 - R.added, R.least).concat({ k: op.k, p: R.added });
    } else if (at < 0) return fail('missing');
    else if (op.type === 'remove') {
      if (n <= 2) return fail('few');
      items.splice(at, 1);
      items = distribute(items, 1000, R.least);
    } else if (op.type === 'mult') {
      const k = R.rename(op.k, op.to);
      if (!k) return fail('mult');
      if (k !== op.k && items.some((x) => x.k === k)) return fail('duplicate');
      items[at].k = k;
      pins = pins.map((x) => (x.k === op.k ? { k, p: x.p } : x));
    } else {
      const ids = items.map((x) => x.k), rest = pins.filter((x) => x.k !== op.k);
      let p = null;
      if (op.type === 'pin') p = op.on ? pinValue(ids, pins, op.k, R.now(op.k), R.least) : null;
      else if (op.percent !== null) {
        p = Math.round(op.percent * 10);
        if (!(p >= leastOf(R.least, op.k) && p <= 1000 - sum(ids.filter((k) => k !== op.k).map((k) => leastOf(R.least, k))))) return fail('chance');
      }
      pins = p === null ? rest : rest.concat({ k: op.k, p });
    }
    items.sort((a, b) => R.order.indexOf(a.k) - R.order.indexOf(b.k));
    return { items, pins: trimPins(items.map((x) => x.k), pins, R.least), changed: ['add', 'remove', 'mult'].includes(op.type) };
  }

  const ORDER = ['stop', 'x2', 'x3', 'x4', 'x5', 'x6', 'x7', 'x8', 'x9', 'double', 'revive', 'kakuhen', 'super', 'reverse', 'zero'];

  /** 連チャンルーレットの盤面 key の項目を1つ編集する。できないときは save を変えず error を返す。
   *  {type:'add',k} {type:'remove',k} {type:'mult',k,to} … 項目の追加・削除・倍率の変更（平均点数を指定していれば保つ）
   *  {type:'chance',k,percent} … 出現率を決めて固定。percent が null なら固定を外す
   *  {type:'pin',k,on} … 今の出現率のまま固定／固定を外す */
  function editChain(save, key, op) {
    if (inProgress(save.game)) return { save, error: 'locked' };
    const s = Object.assign({}, save.settings), now = solve(s);
    const r = editItems(op, itemsOf(s, key), pinsOf(s, key), {
      can: (k) => canUse(key, k), max: IC.max, added: IC.added, least: IC.least, order: ORDER,
      rename: (k, to) => (Number.isInteger(to) && canUse(key, `x${to}`) && /^x/.test(k) ? `x${to}` : null),
      now: (k) => chances(s, key, now.a, now.b).find((x) => x.k === k).p,
    });
    if (r.error) return { save, error: r.error };
    if (r.changed) s.items = Object.assign({}, s.items, { [key]: r.items });
    s.pins = Object.assign({}, s.pins, { [key]: r.pins });
    if (!s.pins[key].length) delete s.pins[key];
    // 出現率を打ち込んだときは、ほかの項目の比を保ち、平均点数のほうを合わせる
    if (op.type === 'chance' && s.avg !== null) s.avg = avgAt(s, now.a, now.b);
    normalizeTuning(s);
    if (now.b && (op.type === 'chance' || op.type === 'pin')) s.spread = spreadFor(s, now.b);
    return { save: withSettings(save, s), error: null };
  }

  /**「確変?!」が k（'reverse' か 'zero'）に分岐する割合を変える。残りが確変になる。平均点数を指定していれば保つ */
  function editSplit(save, k, percent) {
    const p = Math.round(percent * 10), other = save.settings.split[k === 'reverse' ? 'zero' : 'reverse'];
    if (inProgress(save.game)) return { save, error: 'locked' };
    if (!(p >= 0 && p + other <= 1000 - CONFIG.splitMin)) return { save, error: 'split' };
    return { save: withSettings(save, normalizeTuning(Object.assign({}, save.settings, { split: Object.assign({}, save.settings.split, { [k]: p }) }))), error: null };
  }

  /** 配分を変える前の標準（0.1%単位）。出現率だけを固定していた人の盤を、そのまま残すために使う */
  const WAS = {
    normal: { stop: 350, x2: 375, kakuhen: 200, reverse: 50, zero: 25 },
    fight: { stop: 220, '+1': 70, '+2': 100, '+3': 100, '+5': 80, x2: 100, x3: 30, x5: 20, '-2': 40, '/2': 40, shield: 30, hot: 20, lose: 100, reverse: 50 },
  };
  const wasItems = (key) => Object.keys(WAS[key]).map((k) => ({ k, p: WAS[key][k] }));
  /** 確変がステージになる前の項目と固定。確変と超確変の盤は標準に戻し、通常の盤はそのまま残す */
  function beforeStage(raw) {
    const only = (v) => { const r = {}; for (const k of ['normal', 'noKakuhen']) if (v && v[k]) r[k] = v[k]; return r; }, items = only(raw.items), pins = only(raw.pins);
    if (!items.normal && Array.isArray(pins.normal) && pins.normal.length) items.normal = wasItems('normal');
    return { items, pins };
  }
  /** 確変か超確変の盤を編集していたか */
  const editedStage = (raw) => !!raw && !(raw.rev >= 2) && ['kakuhen', 'super'].some((k) => (raw.items && raw.items[k]) || (raw.pins && Array.isArray(raw.pins[k]) && raw.pins[k].length));

  /** 保存データから、使える項目と固定だけを取り出す */
  function sanitizeItems(raw, s) {
    const list = (v, key) => Array.isArray(v) && v.length <= IC.max && v.every((x) => x && canUse(key, x.k) && Number.isInteger(x.p) && x.p >= IC.least)
      && new Set(v.map((x) => x.k)).size === v.length;
    const copy = (v) => v.map((x) => ({ k: x.k, p: x.p }));
    const from = raw.rev >= 2 ? raw : beforeStage(raw);
    for (const key of Object.keys(CONFIG.wheels)) {
      const v = from.items && from.items[key], p = from.pins && from.pins[key];
      if (list(v, key) && v.length >= 2 && sum(v.map((x) => x.p)) === 1000) s.items = Object.assign({}, s.items, { [key]: copy(v) });
      if (list(p, key) && p.length) s.pins = Object.assign({}, s.pins, { [key]: trimPins(itemsOf(s, key).map((x) => x.k), copy(p), IC.least) });
    }
  }

  /* ---------------- レート決定ルーレット ----------------
   * 連チャンルーレットとは独立した別のルーレット。設定・結果・履歴は互いに影響しない。
   * 最低額・最高額・平均値・分散度（0〜100）から、金額の並びと確率を作る。
   * 確率は p ∝ exp(a·x + b·(x-平均)²) の形で、平均が合う a と、ばらつきが合う b を求める。
   * 分散度 0 は平均の近くに集中、100 は最低額と最高額の両端に集中。 */
  const RC = CONFIG.rate;

  /** 1・2・5 × 10^k のうち x 以下で最大のもの（1以上） */
  function nice(x) {
    if (x < 1) return 1;
    const p = Math.pow(10, Math.floor(Math.log10(x)));
    return p * (x / p >= 5 ? 5 : x / p >= 2 ? 2 : 1);
  }

  /** 金額の刻み */
  const stepOf = (s) => (s.values && s.step) || s.min;
  /** 金額の並び。最低額の倍数をすべて並べる。多すぎるときは、平均値のあたりが真ん中に来るように間隔を取って間引く */
  function rateValues(min, max, mean) {
    const n = RC.maxSteps, top = Math.floor(max / min), d = top - 1;      // 以下、金額は min を1とした数で扱う
    if (top <= n) return Array.from({ length: top }, (_, i) => (i + 1) * min);
    const curve = Math.min(3, Math.max(1 / 3, Math.log((mean / min - 1) / d) / Math.log(0.5)));
    const at = (i) => 1 + d * Math.pow(i / (n - 1), curve);
    const out = [1];
    for (let i = 1; i < n - 1; i++) {
      const st = nice(Math.min(at(i + 1) - at(i), at(i) - at(i - 1)) / 2);
      const v = Math.round(at(i) / st) * st;
      if (v > out[out.length - 1] && v < top) out.push(v);
    }
    out.push(top);
    return out.map((v) => v * min);
  }

  /** 自動計算で1種類に確保する最小確率。種類が多いときは少し下げる */
  const rateFloor = (n) => Math.min(RC.minCell, 0.2 / n);

  /** 固定した金額と、動かせる金額の割り当て */
  function ratePlan(values, pins) {
    const fixed = values.map((v) => { const x = pins.find((y) => y.k === v); return x ? x.p / 1000 : null; });
    const free = values.map((_, i) => i).filter((i) => fixed[i] === null), room = 1 - sum(fixed.map((p) => p || 0)), least = RC.least / 1000;
    const low = Math.min(rateFloor(values.length), Math.max(least, (0.5 * room) / Math.max(1, free.length)));
    return { fixed, free, low, spare: Math.max(0, room - low * free.length), held: sum(values.map((v, i) => v * (fixed[i] === null ? low : fixed[i]))) };
  }

  /** 平均 mu・曲がり b のときの確率。固定した金額はそのまま、残りの各金額に最小確率を確保する */
  function rateProbs(x, mu, b, plan) {
    if (!plan.free.length) return plan.fixed.slice();
    const at = (a) => {
      const e = plan.free.map((i) => a * x[i] + b * (x[i] - mu) * (x[i] - mu)), top = Math.max(...e);
      const q = e.map((v) => Math.exp(v - top)), z = sum(q), out = plan.fixed.slice();
      plan.free.forEach((i, k) => { out[i] = plan.low + (plan.spare * q[k]) / z; });
      return out;
    };
    let lo = -1e6, hi = 1e6;
    for (let i = 0; i < 70; i++) {
      const m = (lo + hi) / 2;
      if (at(m).reduce((s, p, j) => s + p * x[j], 0) < mu) lo = m; else hi = m;
    }
    return at((lo + hi) / 2);
  }
  const moments = (v, p) => {
    const mean = v.reduce((s, a, i) => s + a * p[i], 0);
    return { mean, sd: Math.sqrt(v.reduce((s, a, i) => s + (a - mean) * (a - mean) * p[i], 0)) };
  };

  function rateMeanOk(min, max, mean) {
    if (!(mean > min && mean < max)) return false;
    const v = rateValues(min, max, mean), f = rateFloor(v.length), base = f * sum(v), free = 1 - v.length * f;
    const gap = 0.01 * free * (max - min);     // 端ちょうどは分散度が効かないので、少し内側まで
    return mean >= base + free * min + gap && mean <= base + free * max - gap;
  }
  /** 選べる平均値の範囲（整数） */
  function rateMeanRange(s) {
    const { min, max, values, pins } = s;
    return cached(['rmean', min, max, values, JSON.stringify(pins)].join(), () => {
      if (values) {
        const plan = ratePlan(values, pins), v = plan.free.map((i) => values[i]);
        if (v.length < 2) { const m = plan.held + (v.length ? plan.spare * v[0] : 0); return { min: m, max: m }; }
        const gap = 0.01 * plan.spare * (v[v.length - 1] - v[0]);     // 端ちょうどは分散度が効かないので、少し内側まで
        const lo = plan.held + plan.spare * v[0] + gap, hi = plan.held + plan.spare * v[v.length - 1] - gap;
        return hi - lo < 2 ? { min: lo, max: hi } : { min: Math.ceil(lo), max: Math.floor(hi) };
      }
      const N = 400, ok = (i) => rateMeanOk(min, max, min + ((max - min) * i) / N);
      let a = N / 2, b = N / 2;
      while (a > 1 && ok(a - 1)) a--;
      while (b < N - 1 && ok(b + 1)) b++;
      const lo = min + ((max - min) * a) / N, hi = min + ((max - min) * b) / N;
      return hi - lo < 2 ? { min: lo, max: hi } : { min: Math.ceil(lo), max: Math.floor(hi) };
    });
  }

  const rateKey = (s) => [s.min, s.max, s.mean, s.values, JSON.stringify(s.pins)].join('/');
  /** 今の平均値と固定のもとで、曲がり b にしたときの確率と、選べるばらつきの範囲 */
  function rateShape(s) {
    return cached('shape' + rateKey(s), () => {
      const values = s.values || rateValues(s.min, s.max, s.mean), d = s.max - s.min, plan = ratePlan(values, s.pins);
      const x = values.map((v) => (v - s.min) / d), mu = (s.mean - s.min) / d;
      const probs = (b) => rateProbs(x, mu, b, plan), sdAt = (b) => moments(x, probs(b)).sd;
      return { values, d, probs, sdAt, lo: sdAt(-400), hi: sdAt(400) };
    });
  }
  /** 設定から盤面を作る。slices は values の番号の並び、w はその幅（合計 FULL） */
  function rateTable(s) {
    return cached(['rate', s.spread, rateKey(s)].join('/'), () => {
      const g = rateShape(s), { values } = g, want = g.lo + ((g.hi - g.lo) * s.spread) / 100;
      let a = -400, b = 400;
      for (let i = 0; i < 40; i++) { const m = (a + b) / 2; if (g.sdAt(m) < want) a = m; else b = m; }
      const units = g.probs((a + b) / 2).map((p) => Math.round(p * FULL));
      const loose = values.map((_, i) => i).filter((i) => !s.pins.some((x) => x.k === values[i])), pool = loose.length ? loose : [0];
      units[pool.reduce((x, y) => (units[y] > units[x] ? y : x))] += FULL - sum(units);
      const { slices, w } = arrange(units);
      return Object.assign({ values, slices, w, units, spreadWorks: g.hi - g.lo > 1e-4 }, moments(values, units.map((u) => u / FULL)));
    });
  }

  /** 出やすい金額は複数のマスに分け、同じ金額が隣り合わないように並べる */
  function arrange(units) {
    const left = units.map((u) => 1 + RC.split.filter((t) => u / FULL >= t).length);
    // 1種類だけ多すぎると必ず隣り合うので、ほかの合計までに抑える
    left.forEach((n, i) => { left[i] = Math.min(n, sum(left) - n); });
    const count = left.slice(), used = units.map(() => 0);
    const slices = [];
    for (let k = sum(left); k > 0; k--) {
      const last = slices[slices.length - 1];
      let best = -1, score = -Infinity;
      left.forEach((n, i) => {
        if (!n) return;
        let q = n * 100 + (last === undefined ? 0 : Math.abs(i - last));
        if (i === last) q -= 1e6;
        if (k === 1 && i === slices[0]) q -= 1e5;
        if (q > score) { score = q; best = i; }
      });
      left[best]--; slices.push(best);
    }
    // 最後と最初が同じなら、間のどこかへ移す
    const z = slices.length - 1;
    if (slices[z] === slices[0]) {
      const v = slices.pop();
      for (let i = 1; i <= slices.length; i++) {
        if (slices[i - 1] !== v && slices[i % slices.length] !== v) { slices.splice(i, 0, v); break; }
      }
      if (slices.length === z) slices.push(v);
    }
    const w = slices.map((i) => {
      const part = Math.floor(units[i] / count[i]);
      return ++used[i] === count[i] ? units[i] - part * (count[i] - 1) : part;
    });
    return { slices, w };
  }

  function newRate(settings) {
    const s = settings || Object.assign({}, RC.defaults), t = rateTable(s);
    return { settings: s, table: { values: t.values, slices: t.slices, w: t.w }, rotation: 0, pending: null, result: null, history: [] };
  }

  /** レート設定の変更。回転中は変えられない。最低額と最高額が逆転したら、金額の種類の数を保ってもう一方を動かす。
   *  最高額は、最低額の倍数に切り下げてそろえる */
  function changeRate(save, patch) {
    const R = save.rate, old = R.settings, s = Object.assign({}, old);
    if (R.pending) return save;
    const int = (v) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(RC.max, Math.max(RC.min, Math.round(v))) : null);
    const lo = int(patch.min) === null ? null : Math.min(int(patch.min), RC.max / 2), hi = int(patch.max) === null ? null : Math.max(int(patch.max), RC.min * 2);
    if (patch.values === null) autoValues(s);
    if (s.values && (lo !== null || hi !== null)) {
      // 手で決めた金額があるときは、端の金額を置きかえ、範囲の外に出た金額を外す
      let v = s.values, pins = s.pins;
      const swap = (from, to) => { pins = pins.filter((x) => x.k !== to || x.k === from).map((x) => (x.k === from ? { k: to, p: x.p } : x)); };
      if (lo !== null) { swap(v[0], lo); v = [lo].concat(v.slice(1).filter((x) => x > lo)); s.step = lo; }
      if (hi !== null) { const to = Math.floor(hi / stepOf(s)) * stepOf(s); swap(v[v.length - 1], to); v = v.slice(0, -1).filter((x) => x < to).concat(to || []); }
      alignValues(s, v, pins);
    }
    if (!s.values) {
      const kinds = old.max / old.min;
      if (lo !== null) s.min = lo;
      if (hi !== null) s.max = hi;
      if (s.max <= s.min) { if (hi === null) s.max = s.min * kinds; else s.min = Math.max(RC.min, Math.floor(s.max / kinds)); }
      s.min = Math.min(s.min, RC.max / 2);
      s.max = Math.max(2, Math.floor(Math.min(s.max, RC.max) / s.min)) * s.min;
    }
    if (clampSpread(patch.spread) !== null) s.spread = clampSpread(patch.spread);
    const r = rateMeanRange(s);
    if (typeof patch.mean === 'number' && Number.isFinite(patch.mean)) s.mean = patch.mean;
    else if (!s.values && (s.mean < r.min || s.mean > r.max)) s.mean = Math.round(s.min + ((old.mean - old.min) / (old.max - old.min)) * (s.max - s.min));
    return withRate(save, s);
  }
  const autoValues = (s) => Object.assign(s, { values: null, pins: [], step: null });
  /** 金額を step の倍数にそろえて入れる。同じ金額になったものは1つにまとめ、2種類に満たなければ自動に戻す */
  function alignValues(s, values, pins) {
    const st = s.step, top = Math.floor(Math.max(...values) / st), to = (v) => Math.min(top, Math.max(1, Math.round(v / st))) * st;
    const v = [...new Set(values.map(to))], p = pins.map((x) => ({ k: to(x.k), p: x.p }));
    if (v.length < 2) autoValues(s); else setValues(s, v, p.filter((x, i) => p.findIndex((y) => y.k === x.k) === i));
  }

  /** 設定 s で盤面を作り直す。平均値は、選べる範囲に収める */
  function withRate(save, s) {
    const r = rateMeanRange(s);
    s.mean = Math.min(r.max, Math.max(r.min, s.mean));
    return Object.assign({}, save, { rate: Object.assign(newRate(s), { result: save.rate.result, history: save.rate.history }) });
  }

  function setValues(s, values, pins) {
    s.values = values.slice().sort((a, b) => a - b);
    s.min = s.values[0]; s.max = s.values[s.values.length - 1];
    s.pins = trimPins(s.values, pins, RC.least);
  }

  /** 出現率 p（合計1）に近い形になるように、分散度（と、mean が true なら平均値）を決める */
  function fitRate(s, p, mean) {
    const m = moments(s.values, p), d = s.max - s.min;
    if (mean) s.mean = d >= 100 ? Math.round(m.mean) : m.mean;
    const r = rateMeanRange(s);
    s.mean = Math.min(r.max, Math.max(r.min, s.mean));
    const g = rateShape(s);
    if (g.hi - g.lo > 1e-4) s.spread = Math.round(clampSpread(((m.sd / d - g.lo) / (g.hi - g.lo)) * 100) * 100) / 100;
  }

  /** 金額の一覧を1つ編集する。できないときは save を変えず error を返す。
   *  {type:'value',from,to} {type:'add',value} {type:'remove',value} … 金額の変更・追加・削除（平均値と分散度を保つ）。
   *    金額は刻み（stepOf）にそろえ、実際に入れた金額を value で返す
   *  {type:'chance',value,percent} … 出現率を決めて固定。percent が null なら固定を外す
   *  {type:'pin',value,on} … 今の出現率のまま固定／固定を外す */
  function editRate(save, op) {
    const fail = (error) => ({ save, error });
    if (save.rate.pending) return fail('locked');
    const s = Object.assign({}, save.rate.settings), t = rateTable(s), n = t.values.length;
    const at = t.values.indexOf(op.type === 'value' ? op.from : op.value), p = t.units.map((u) => u / FULL);
    let v = t.values.slice(), pins = s.pins;
    if (op.type === 'value' || op.type === 'add') {
      const want = Math.round(op.type === 'add' ? op.value : op.to), st = stepOf(s);
      if (!(want >= RC.min && want <= RC.max)) return fail('range');
      if (op.type === 'value' && at < 0) return fail('missing');
      // 一番低い金額を書きかえたときは、最低額の変更として、ほかの金額も新しい刻みにそろえる
      if (op.type === 'value' && at === 0 && want < v[1]) {
        if (want > RC.max / 2) return fail('range');
        s.step = want;
        alignValues(s, [want].concat(v.slice(1)), pins.map((y) => (y.k === v[0] ? { k: want, p: y.p } : y)));
        return { save: withRate(save, s), error: null, value: want };
      }
      const x = Math.min(Math.floor(RC.max / st), Math.max(1, Math.round(want / st))) * st;      // 刻みにそろえる
      if (v.some((y, i) => y === x && (op.type === 'add' || i !== at))) return fail(x === want ? 'duplicate' : 'step');
      s.step = st;
      if (op.type === 'add') {
        if (n >= RC.maxSteps) return fail('full');
        v.push(x);
      } else {
        pins = pins.map((y) => (y.k === v[at] ? { k: x, p: y.p } : y));
        v[at] = x;
      }
      setValues(s, v, pins);
      return { save: withRate(save, s), error: null, value: x };
    }
    if (at < 0) return fail('missing');
    s.step = stepOf(s);
    if (op.type === 'remove') {
      if (n <= 2) return fail('few');
      setValues(s, v.filter((_, i) => i !== at), pins);
    } else {
      const k = v[at], rest = pins.filter((x) => x.k !== k);
      let y = null;
      if (op.type === 'pin') y = op.on ? pinValue(v, pins, k, p[at], RC.least) : null;
      else if (op.percent !== null) {
        y = Math.round(op.percent * 10);
        if (!(y >= RC.least && y <= 1000 - RC.least * (n - 1))) return fail('chance');
      }
      setValues(s, v, y === null ? rest : rest.concat({ k, p: y }));
      // 動かせる金額どうしの比をなるべく保つ
      const plan = ratePlan(v, s.pins), least = RC.least / 1000, extra = plan.free.map((i) => Math.max(1e-9, p[i] - least)), z = sum(extra);
      const room = 1 - sum(s.pins.map((x) => x.p)) / 1000 - least * plan.free.length, target = plan.fixed.slice();
      plan.free.forEach((i, j) => { target[i] = least + (room * extra[j]) / z; });
      fitRate(s, target, op.type === 'chance' && y !== null);
    }
    return { save: withRate(save, s), error: null };
  }

  function beginRate(save, forcedIndex) {
    const R = save.rate;
    if (R.pending || R.result) return save;
    const forced = Number.isInteger(forcedIndex) && forcedIndex >= 0 && forcedIndex < R.table.w.length;
    const pending = { id: newId(), index: forced ? forcedIndex : drawIndex(R.table.w), offset: randomOffset() };
    return Object.assign({}, save, { rate: Object.assign({}, R, { pending }) });
  }

  function commitRate(save, spinId) {
    const R = save.rate, p = R.pending;
    if (!p || p.id !== spinId) return { save, result: null };
    const t = R.table, k = t.slices[p.index];
    const chance = sum(t.w.filter((_, i) => t.slices[i] === k)) / FULL;
    const result = { id: p.id, value: t.values[k], rank: k, of: t.values.length, chance };
    const rate = Object.assign({}, R, {
      pending: null, result, rotation: stopAngle(p.index, p.offset, t.w),
      history: [result].concat(R.history.filter((h) => h.id !== p.id)).slice(0, RC.historySize),
    });
    return { save: Object.assign({}, save, { rate }), result };
  }

  /** 盤面が今の設定と違えば作り直す。並べ方が変わる前の盤面で回していたスピンは、終わるまでそのまま見せる */
  function freshTable(R) {
    const t = rateTable(R.settings), now = { values: t.values, slices: t.slices, w: t.w };
    return R.pending || R.result || JSON.stringify(R.table) === JSON.stringify(now) ? R : Object.assign({}, R, { table: now, rotation: 0 });
  }
  /** 結果を閉じて、もう一度回せる状態に戻す */
  function clearRate(save) {
    return Object.assign({}, save, { rate: freshTable(Object.assign({}, save.rate, { result: null })) });
  }

  function sanitizeRate(raw) {
    const base = { rate: newRate(), game: null };
    if (!raw || typeof raw !== 'object') return base.rate;
    const s = raw.settings || {};
    const R = [s.min, s.max, s.mean, s.spread].every(Number.isFinite) && s.max > s.min ? changeRate(base, { min: s.min, max: s.max, mean: s.mean, spread: s.spread }).rate : base.rate;
    const v = s.values, amount = (x) => Number.isInteger(x) && x >= RC.min && x <= RC.max;
    if (Array.isArray(v) && v.length >= 2 && v.length <= RC.maxSteps && v.every((x, i) => amount(x) && (!i || x > v[i - 1]))) {
      const c = Object.assign({}, R.settings), p = s.probs, old = Array.isArray(p) && p.length === v.length && p.every((x) => Number.isInteger(x) && x >= RC.least) && sum(p) === 1000;
      const pins = !Array.isArray(s.pins) ? [] : old ? s.pins.filter((x) => v.includes(x)).map((k) => ({ k, p: p[v.indexOf(k)] }))     // 旧形式：確率の一覧
        : s.pins.filter((x) => x && v.includes(x.k) && Number.isInteger(x.p) && x.p >= RC.least).map((x) => ({ k: x.k, p: x.p }));
      const known = Number.isInteger(s.step) && s.step >= 1 && v.every((x) => x % s.step === 0), one = pins.filter((x, i) => pins.findIndex((y) => y.k === x.k) === i);
      c.step = known ? s.step : Math.min(v[0], RC.max / 2);      // 刻みがなかった頃の金額は、最低額の倍数にそろえる
      if (known) setValues(c, v, one); else alignValues(c, v, one);
      if (Number.isFinite(s.mean)) c.mean = s.mean;
      if (old && c.values && c.values.length === p.length) fitRate(c, p.map((x) => x / 1000), true);
      Object.assign(R, withRate(base, c).rate);
    }
    const okResult = (h) => h && typeof h.id === 'string' && [h.value, h.rank, h.of, h.chance].every(Number.isFinite);
    if (Array.isArray(raw.history)) R.history = raw.history.filter(okResult).slice(0, RC.historySize);
    if (okResult(raw.result)) R.result = raw.result;
    const t = raw.table, p = raw.pending;
    if (t && Array.isArray(t.values) && Array.isArray(t.slices) && t.values.every(Number.isFinite)
      && validWidths(t.w, t.slices.length) && t.slices.every((i) => t.values[i] !== undefined)) {
      R.table = { values: t.values, slices: t.slices, w: t.w };
      if (Number.isFinite(raw.rotation)) R.rotation = raw.rotation;
      if (!R.result && p && typeof p.id === 'string' && Number.isInteger(p.index) && p.index >= 0 && p.index < t.w.length && Math.abs(p.offset) < 0.5) R.pending = p;
    }
    return freshTable(R);
  }

  /* ---------------- フリップ ----------------
   * 点数はすべて「基準の何倍か」の整数 P で持ち、精算のときに基準を掛ける。
   * 連チャン・レートとは独立していて、save.flip だけを読み書きする。 */
  const FC = CONFIG.flip;
  const FLIP_KEYS = ['start', 'fight', 'hot', 'enter', 'hot1', 'hot2'];
  const FS = FC.stage;
  const isLen = (v) => FC.lens.includes(v);
  const fixedWheel = (key) => cached('flip' + key, () => ({ cells: FC.wheels[key].map((x) => x[0]), w: FC.wheels[key].map((x) => Math.round((x[1] * FULL) / 100)) }));
  /** 激アツステージの盤。当たりは内訳の比のとおりに分け、同じ項目のマスは同じ幅にする。端数は、最後のマス（ハズレがあればハズレ）に入れる。
   *  safe は、逆払いがなかった頃に始めたゲームの盤。逆払いの分をハズレにする */
  const stageWheel = (key, len, safe) => cached(`stagewheel${key}${len}${!!safe}`, () => {
    const { hit, miss, reverse } = FS[key], back = safe ? 0 : reverse || 0, lose = miss ? miss[len] + (reverse || 0) - back : 0, order = FS[key].order.filter((k) => back || k !== 'reverse');
    const all = sum(Object.values(hit)), many = order.filter((k) => k !== 'reverse').length, cells = [], w = [];
    order.forEach((k, i) => {
      cells.push(k); w.push(Math.round(k === 'reverse' ? (FULL * back) / 100 : (FULL * (100 - lose - back) * hit[k]) / (100 * all * order.filter((x) => x === k).length)));
      if (miss && order[i + 1] !== 'reverse') { cells.push('miss'); w.push(Math.round((FULL * lose) / (100 * many))); }
    });
    w[w.length - 1] += FULL - sum(w);
    return { cells, w };
  });
  const isStage = (key) => key in FS && key !== 'left' && key !== 'rise';
  /** 盤 { cells: マスの並び, w: 各マスの幅 }。勝負盤は、ゲームを始めたときに保存したものを最後まで使う */
  const flipTable = (g, key) => ((key || g.wheel) === 'fight' ? g.table : isStage(key || g.wheel) ? stageWheel(key || g.wheel, g.len, !g.back) : fixedWheel(key || g.wheel));
  /** 盾を持っているときは、盾のマスが別の効果に変わる */
  const flipCell = (k, shield) => (k === 'shield' && shield ? FC.again : k);

  /** マス k の効果。end は終わり方、guard は盾で防いだもの、edge は下限・上限・切り上げで式と答えがずれた印 */
  function flipStep(P, shield, k, limit) {
    const c = flipCell(k, shield), out = { k, P, shield, end: null, guard: null, hot: false, edge: null };
    if (c === 'lose' || c === 'reverse') {
      if (shield) return Object.assign(out, { shield: false, guard: c });
      return Object.assign(out, { end: c });
    }
    if (c === 'stop') return Object.assign(out, { end: 'stop' });      // 盾を持っていても終わる
    if (c === 'shield') return Object.assign(out, { shield: true });
    if (c === 'hot') return Object.assign(out, { hot: true });
    const n = Number(c.slice(1)), x = c[0] === '+' ? P + n : c[0] === '-' ? P - n : c[0] === 'x' ? P * n : P / n;
    const v = Math.max(1, Math.min(limit, Math.ceil(x)));
    return Object.assign(out, { P: v, end: v >= limit ? 'max' : null, edge: x < 1 ? 'low' : x > limit ? 'high' : v !== x ? 'up' : null });
  }

  /* ---- 激アツステージ ----
   * 没収と STOP はない。盾は使わない。突入盤（必ず当たる。1連チャン目）のあと、ハズレが left 回たまるか、逆払いに止まるまで続く。当たるたびに残りは戻る */
  /** stage は { from: 入ったときの P, t: 連チャン数, left: 残り回数 } */
  const stageKey = (t) => (t === 0 ? 'enter' : t < FS.rise ? 'hot1' : 'hot2');
  /** ステージの盤でマス k に止まった結果。up は超激アツに上がった、last は残り1回で当たった印 */
  function stageStep(g, k) {
    const e = g.stage || { from: g.P, t: 0, left: FS.left }, out = { k, P: g.P, shield: g.shield, end: null, guard: null, hot: false, edge: null, hit: k !== 'miss' && k !== 'reverse', up: false, last: false };
    if (k === 'reverse') return Object.assign(out, { end: 'reverse', stage: e });
    if (k === 'miss') return Object.assign(out, { end: e.left === 1 ? 'stage' : null, stage: { from: e.from, t: e.t, left: e.left - 1 } });
    const r = flipStep(g.P, false, k, g.limit), t = e.t + 1;
    return Object.assign(out, { P: r.P, end: r.end, edge: r.edge, up: t === FS.rise, last: e.t > 0 && e.left === 1, stage: { from: e.from, t, left: FS.left } });
  }
  /** 盤 key の、項目ごとの確率 [項目, 確率]（ハズレと逆払いは別に miss・back） */
  const stageOdds = (key, len, safe) => cached(`stageodds${key}${len}${!!safe}`, () => {
    const { cells, w } = stageWheel(key, len, safe), of = (k) => sum(w.filter((_, i) => cells[i] === k)) / FULL;
    return { miss: of('miss'), back: of('reverse'), hits: Object.keys(FS[key].hit).map((k) => [k, of(k)]) };
  });
  /** ステージの平均 H[連チャン数（rise 以上はまとめる）][残り回数][P] と、入った時点の平均 E[P]。点数は減らないので、P の大きいほうから1回で求まる。
   *  what は求めるもの：avg 点数、sq 点数の2乗、max 上限に達する確率、plus プラスで終わる確率、back 逆払いで終わる確率、run 連チャン数 */
  const stageWorth = (len, limit, what, safe) => cached(`stage${what}${len}${!!safe}/${limit}`, () => {
    const one = what === 'run' ? 1 : 0;
    const end = { avg: (P) => P, sq: (P) => P * P, max: (P) => (P >= limit ? 1 : 0), plus: () => 1, back: () => 0, run: () => 0 }[what], lost = { avg: (P) => -P, sq: (P) => P * P, back: () => 1 }[what] || (() => 0);      // lost は、逆払いになったとき
    const row = () => { const x = new Float64Array(limit + 1); x[limit] = end(limit); return x; };
    const H = Array.from({ length: FS.rise + 1 }, () => Array.from({ length: FS.left + 1 }, row)), E = row();
    const win = (key, P, t) => sum(stageOdds(key, len, safe).hits.map(([k, p]) => p * (one + H[Math.min(FS.rise, t)][FS.left][flipStep(P, false, k, limit).P])));
    for (let P = limit - 1; P > 0; P--) {
      for (let t = FS.rise; t > 0; t--) {
        const key = stageKey(t), { miss, back } = stageOdds(key, len, safe), sure = win(key, P, t + 1) + back * lost(P);
        H[t][0][P] = end(P);
        for (let left = 1; left <= FS.left; left++) H[t][left][P] = miss * H[t][left - 1][P] + sure;
      }
      E[P] = win('enter', P, 1);
    }
    return { H, E };
  });
  const stageMean = (g, what) => { const { H, E } = stageWorth(g.len, g.limit, what, !g.back), e = g.stage; return e.t ? H[Math.min(FS.rise, e.t)][e.left][g.P] : E[g.P]; };
  /** 次も当たる（残りの回数のうちに、逆払いになる前に、もう1度当たる）確率 */
  const flipNext = (g) => { const { miss, hits } = stageOdds(stageKey(g.stage.t), g.len, !g.back); return sum(hits.map((x) => x[1])) * sum(Array.from({ length: g.stage.left }, (_, i) => Math.pow(miss, i))); };      // 盤は連チャン数から決める（前の版の盤で MAX になった直後も、同じように求まる）
  /** ステージの結果：連チャン数と、そこで増えた点数（基準の何倍か） */
  const flipStage = (g) => (g.stage ? { n: g.stage.t, from: g.stage.from, to: g.P, super: g.stage.t >= FS.rise } : null);

  /** 負ける（盾がなければ没収か逆払いになる）確率 */
  const flipRisk = (g) => { const t = flipTable(g); return sum(t.w.filter((_, i) => t.cells[i] === 'lose' || t.cells[i] === 'reverse')) / FULL; };

  /* ---- 勝負盤の配分と、平均値・分散度の調整（連チャンと同じ方法） ---- */
  const FI = FC.item;
  const FLIP_ORDER = ['stop', ...Array.from({ length: FI.plus }, (_, i) => `+${i + 1}`), ...Array.from({ length: FI.multMax - FI.multMin + 1 }, (_, i) => `x${i + FI.multMin}`),
    ...Array.from({ length: FI.minus }, (_, i) => `-${i + 1}`), ...FI.over.map((n) => `/${n}`), 'shield', 'hot', 'lose', 'reverse'];
  const flipCan = (k) => FLIP_ORDER.includes(k);
  const flipLeast = (k) => (k === 'stop' ? FI.stop : FI.least);
  const flipItems = (s) => s.items || Object.keys(FC.fight).map((k) => ({ k, p: Math.round(FC.fight[k] * 10) }));
  const FLIP_JOY = { stop: 1, shield: 2, hot: 3, lose: 0, reverse: -1 };
  const flipJoy = (k) => (k in FLIP_JOY ? FLIP_JOY[k] : k[0] === '+' ? 1 + Math.log2(Number(k.slice(1)) + 1) / 2 : k[0] === 'x' ? 1 + Math.log2(Number(k.slice(1))) : 0.5);
  /** 勝負盤の各項目の出現率（合計1）。STOP は、固定していなくても下限より下げない */
  const flipChances = (s, a, b, c) => tilted(flipItems(s), s.pins, flipJoy, a, b, { k: 'stop', p: FI.stop / 1000 }, c);

  /** 勝負盤のマスごとの行き先。項目の種類と上限だけで決まるので、使い回す */
  const flipRoads = (ks, limit) => cached(`roads${limit}/${ks}`, () => {
    const from = [0, 0], to = [], item = [];
    for (let P = 1; P < limit; P++) {
      ks.forEach((k, i) => { if (/^[-+x/]/.test(k)) { to.push(flipStep(P, false, k, limit).P); item.push(i); } });
      from.push(to.length);
    }
    return { from: Int32Array.from(from), to: Int32Array.from(to), item: Int32Array.from(item) };
  });
  /** M(P, 盾)：続けて最後まで回したときの平均。値が変わらなくなるまで繰り返して求める。
   *  end は終わり方ごとの値 { stop(P), reverse(P), max, hot: P ごとの一覧 }（没収は0）。激アツに入ると、ステージの平均 hot[P] に置き換わる（盾の有無では変わらない）。
   *  end.count があれば、回すたびに 1 を足す（回す回数の平均。ステージの中は数えない）。
   *  計算しても P が変わらないマスと、盾の有無の行き来は、式を変形して先にまとめる */
  function flipWalk(odds, limit, end) {
    const chance = (k) => sum(odds.filter((x) => x.k === k).map((x) => x.p)), pStop = chance('stop'), pRev = chance('reverse'), pLost = chance('lose') + pRev, pShield = chance('shield'), pHot = chance('hot');
    const { from, to, item } = flipRoads(odds.map((x) => x.k), limit), p = Float64Array.from(odds.map((x) => x.p)), w = new Float64Array(to.length), again = Number(FC.again.slice(1));
    for (let e = 0; e < w.length; e++) w[e] = p[item[e]];
    const A = new Float64Array(limit + 1).fill(end.max), B = new Float64Array(limit + 1).fill(end.max);      // 盾なし、盾あり
    const fixed = new Float64Array(limit), pay = new Float64Array(limit), rest = new Float64Array(limit);
    for (let P = 1; P < limit; P++) {
      A[P] = B[P] = end.stop(P);
      fixed[P] = pStop * end.stop(P) + pHot * end.hot[P] + (end.count ? 1 : 0);
      pay[P] = pRev * end.reverse(P);
      rest[P] = 1;
      for (let e = from[P]; e < from[P + 1]; e++) if (to[e] === P) { rest[P] -= w[e]; w[e] = 0; }
    }
    const fine = 1e-12 * Math.max(1, Math.abs(end.max));
    for (let i = 0, gap = 1; gap > fine && i < 5000; i++) {
      gap = 0;
      for (let P = limit - 1; P > 0; P--) {
        let a = fixed[P] + pay[P], b = fixed[P];
        for (let e = from[P]; e < from[P + 1]; e++) { const q = w[e]; a += q * A[to[e]]; b += q * B[to[e]]; }
        b += pShield * B[Math.min(limit, P + again)];
        // a' = (a + 盾·b')/r、b' = (b + 負け·a')/r を、まとめて解く
        const r = rest[P], x = (a * r + pShield * b) / (r * r - pShield * pLost), y = (b + pLost * x) / r;
        gap = Math.max(gap, Math.abs(x - A[P]), Math.abs(y - B[P]));
        A[P] = x; B[P] = y;
      }
    }
    return [A, B];
  }
  /** スタート盤からの平均 */
  const fromStart = (M, limit) => { const t = fixedWheel('start'); return sum(t.cells.map((k, i) => (t.w[i] / FULL) * M[0][flipStep(0, false, k, limit).P])); };
  const flat = (limit, v) => cached(`flat${limit}/${v}`, () => new Float64Array(limit + 1).fill(v));
  const FLIP_ENDS = {
    avg: (n, len) => ({ stop: (P) => P, reverse: (P) => -P, max: n, hot: stageWorth(len, n, 'avg').E }),
    sq: (n, len) => ({ stop: (P) => P * P, reverse: (P) => P * P, max: n * n, hot: stageWorth(len, n, 'sq').E }),
    plus: (n, len) => ({ stop: () => 1, reverse: () => 0, max: 1, hot: stageWorth(len, n, 'plus').E }),
    max: (n, len) => ({ stop: () => 0, reverse: () => 0, max: 1, hot: stageWorth(len, n, 'max').E }),
    hot: (n) => ({ stop: () => 0, reverse: () => 0, max: 0, hot: flat(n, 1) }),
    run: (n, len) => ({ stop: () => 0, reverse: () => 0, max: 0, hot: stageWorth(len, n, 'run').E }),
    back: (n, len) => ({ stop: () => 0, reverse: () => 0, max: 0, hot: stageWorth(len, n, 'back').E }),
    turns: (n) => ({ stop: () => 0, reverse: () => 0, max: 0, hot: flat(n, 0), count: true }),
  };
  const flipMean = (odds, s, what) => fromStart(flipWalk(odds, s.limit, FLIP_ENDS[what](s.limit, s.len)), s.limit);
  const flipAvgAt = (s, a, b, c) => flipMean(flipChances(s, a, b, c), s, 'avg');
  /** 1ゲームで回す回数の平均。スタート盤の1回も数え、激アツステージの中は数えない */
  const flipTurnsAt = (s, a, b, c) => 1 + flipMean(flipChances(s, a, b, c), s, 'turns');
  const deviation = (avg, sq) => Math.sqrt(Math.max(0, sq - avg * avg));
  const flipKey = (s) => JSON.stringify([s.items, s.pins, s.limit, s.len]);
  const flipTune = tuner({
    name: 'flip', key: flipKey, near: 1e-9, fine: true, avgAt: flipAvgAt, turnsAt: flipTurnsAt,
    rises: (s) => !s.pins.length, grid: (s) => (s.pins.length ? GRID : [-TC.tilt, TC.tilt]),      // 固定した項目がなければ、両端だけで範囲がわかる
    sdAt: (s, a, b, c) => { const o = flipChances(s, a, b, c); return deviation(flipMean(o, s, 'avg'), flipMean(o, s, 'sq')); },
  });
  /** 今の設定の、勝負盤の出現率と成績（基準の何倍か）。quick はスライダーを動かしている間の表示用 */
  function flipStats(s, quick) {
    const run = () => {
      const x = flipTune.solve(s, quick), odds = flipChances(s, x.a, x.b, x.c), r = { odds };
      for (const k of Object.keys(FLIP_ENDS)) r[k] = flipMean(odds, s, k);
      return Object.assign(r, { sd: deviation(r.avg, r.sq), turns: 1 + r.turns, run: r.hot > 0 ? r.run / r.hot : null, back: r.hot > 0 ? r.back / r.hot : null });      // ステージに入ったときの、run: 平均連チャン数、back: 逆払いで終わる確率
    };
    return quick ? run() : cached(`fstats${s.avg}/${s.spread}/${s.turns}${flipKey(s)}`, run);
  }
  /** 勝負盤。約6%ごとに1マスへ分けて散らす。同じ項目が必ず隣り合うほど多くは分けない */
  const flipBoard = (s) => cached(`fboard${s.avg}/${s.spread}/${s.turns}${flipKey(s)}`, () => {
    const x = flipTune.solve(s);
    return layCells(flipChances(s, x.a, x.b, x.c), (units) => {
      const n = units.map((u) => Math.min(FC.split.max, Math.max(1, Math.round((u * 100) / FULL / FC.split.per))));
      return n.map((c) => Math.min(c, sum(n) - c));
    }, null, true);
  });
  /** 保存した勝負盤の、項目ごとの出現率 */
  const tableOdds = (g) => {
    const odds = [];
    g.table.cells.forEach((k, i) => { const x = odds.find((y) => y.k === k), p = g.table.w[i] / FULL; if (x) x.p += p; else odds.push({ k, p }); });
    return odds;
  };
  /** ゲームの今の状態からの平均（1人あたり、基準の何倍か）。保存した盤のマスの幅から計算し、抽選済みの結果は見ない */
  function flipOutlook(g) {
    if (g.stage) return stageMean(g, 'avg');
    const M = cached(`fworth${g.limit}${g.len}${!!g.back}${JSON.stringify(g.table)}`, () => {
      const odds = tableOdds(g);
      return flipWalk(odds, g.limit, Object.assign(FLIP_ENDS.avg(g.limit, g.len), { hot: stageWorth(g.len, g.limit, 'avg', !g.back).E }));
    });
    if (g.wheel === 'fight') return M[g.shield ? 1 : 0][g.P];
    const t = flipTable(g), next = g.wheel === 'hot' ? stageWorth(g.len, g.limit, 'avg', !g.back).H[1][FS.left] : M[0];
    return sum(t.cells.map((k, i) => (t.w[i] / FULL) * next[flipStep(g.P, false, k, g.limit).P]));
  }

  /** ゲームの今の状態から、どの P で終わるかの確率。win[P]：回した人が受け取る（STOP・MAX・ステージ終了）、back[P]：逆払い。残りは没収。
   *  今の状態に確率1を置き、1マスぶんずつ先へ配っていく。まだ終わっていない分が無視できるまで小さくなったら終わり（乱数は使わない）。
   *  求めるのは確率だけで、抽選済みの結果（pending）は見ない。同じ状態なら、前の計算を使い回す */
  const ends = new Map();
  function flipEnds(g) {
    const n = g.limit, e0 = g.stage, key = [n, g.len, !!g.back, g.wheel, g.P, !!g.shield, e0 ? `${Math.min(FS.rise, e0.t)}/${e0.left}` : '', g.table.cells, g.table.w].join();
    if (ends.has(key)) return ends.get(key);
    const row = () => new Float64Array(n + 1), win = row(), back = row(), hot = row();
    const S = Array.from({ length: FS.rise + 1 }, row);      // S[連チャン数][P]：ステージの中で、当たった直後（残り回数は満タン）の確率
    /** t 連チャン・残り left 回の状態にある確率 q を、次の当たりか終わりまで進める */
    const stage = (t, P, q, left) => {
      const { miss, back: lose, hits } = stageOdds(stageKey(t), g.len, !g.back);
      let tries = 0, last = 1;      // 当たらずに回す回数の合計と、残りを使い切る確率
      if (t) for (let i = 0; i < left; i++) { tries += last; last *= miss; } else { tries = 1; last = 0; }
      win[P] += q * last;
      back[P] += q * lose * tries;
      for (const [k, p] of hits) { const to = flipStep(P, false, k, n).P; (to >= n ? win : S[Math.min(FS.rise, t + 1)])[to] += q * p * tries; }
    };
    // 勝負盤：A 盾なし、B 盾あり
    const A = row(), B = row(), put = (M, P, q) => { (P >= n ? win : M)[Math.min(n, P)] += q; };
    if (e0) { if (e0.t) stage(Math.min(FS.rise, e0.t), g.P, 1, e0.left); else hot[g.P] = 1; }
    else if (g.wheel === 'fight') put(g.shield ? B : A, g.P, 1);
    else { const t = flipTable(g); t.cells.forEach((k, i) => put(g.wheel === 'start' ? A : S[1], flipStep(g.P, false, k, n).P, t.w[i] / FULL)); }
    const odds = tableOdds(g), { from, to, item } = flipRoads(odds.map((x) => x.k), n), of = (k) => sum(odds.filter((x) => x.k === k).map((x) => x.p)), again = Number(FC.again.slice(1));
    const pStop = of('stop'), pRev = of('reverse'), pLost = of('lose') + pRev, pShield = of('shield'), pHot = of('hot');
    for (let i = 0, live = sum([...A, ...B]); live > 1e-12 && i < 5000; i++) {
      for (let P = 1; P < n; P++) {
        const a = A[P], b = B[P];
        if (!(a || b)) continue;
        A[P] = B[P] = 0;
        let r = 1;
        for (let e = from[P]; e < from[P + 1]; e++) if (to[e] === P) r -= odds[item[e]].p;
        // この P に何回とどまるか（x 盾なし、y 盾あり）。P が変わらないマスと、盾の有無の行き来を、まとめて解く
        const x = (a * r + pLost * b) / (r * r - pShield * pLost), y = (b + pShield * x) / r;
        win[P] += pStop * (x + y);
        back[P] += pRev * x;
        hot[P] += pHot * (x + y);
        put(B, P + again, pShield * y);
        for (let e = from[P]; e < from[P + 1]; e++) if (to[e] !== P) { const p = odds[item[e]].p; put(A, to[e], p * x); put(B, to[e], p * y); }
      }
      live = sum([...A, ...B]);
    }
    // 激アツステージ。点数は減らないので、小さいほうから1回で求まる
    for (let P = 1; P < n; P++) if (hot[P]) stage(0, P, hot[P], 0);
    for (let t = 1; t <= FS.rise; t++) for (let P = 1; P < n; P++) if (S[t][P]) stage(t, P, S[t][P], FS.left);
    const tail = (x) => { for (let P = n - 1; P >= 0; P--) x[P] += x[P + 1]; return x; };      // P 以上で終わる確率にする
    const out = { win: tail(win), back: tail(back) };
    if (ends.size > 60) ends.clear();
    ends.set(key, out);
    return out;
  }
  /** このゲームで払う額が left を超える確率。rev：回す人の、逆払いでの支払い（1人分 × 払う人数 n） */
  function flipOver(g, left, n, rev) {
    const P = Math.max(1, Math.floor(left / (g.base * (rev ? n : 1))) + 1);
    return P > g.limit ? 0 : flipEnds(g)[rev ? 'back' : 'win'][P];
  }

  const flipLevel = (P) => FC.levels.filter((x) => P >= x).length;

  const newPerson = (id, name) => ({ id, name, sum: 0, out: false, top: 0 });      // top: 1ゲームの最高獲得
  /** from は、回す人と払う人を引き継ぐ、始める前のゲーム */
  function newFlipGame(settings, rotation, from) {
    return {
      id: newId(), winner: from ? from.winner : null, base: settings.base, limit: settings.limit,
      payers: from ? from.payers : [],      // 払う人の id。スタート盤を回すまでは選んでいる途中で、回すと確定する
      all: false,         // 総取りで始めたゲームの印
      table: flipBoard(settings),      // 勝負盤。途中で設定が変わっても、このゲームでは変わらない
      len: settings.len,               // 激アツの続きやすさ。これも、このゲームでは変わらない
      back: true,         // 激アツステージの盤に、逆払いがあるか。なかった頃に始めたゲームは false のまま、最後まで続ける
      wheel: 'start', P: 0, shield: false,
      stage: null,        // 激アツステージ { from: 入ったときの P, t: 連チャン数, left: 残り回数 }
      steps: [],          // 計算の履歴 { k: マス, P: 計算後, shield: 計算後の盾, guard, edge }
      cut: false,         // 長くなりすぎて、古い履歴を省いた印
      rotation: offBorder(rotation || 0, fixedWheel('start').w),
      pending: null,      // 回転前に保存する抽選結果 { id, wheel, index, cell, offset, omen: 予告 }
      finished: null,     // { result: 'stop'|'max'|'stage'|'lose'|'reverse'（前の版では 'take': 受け取り）, stage: ステージの結果, pay: 1人あたりの支払い, delta: 回した人の増減, rows: [[参加者の id, 名前, 増減]] }
    };
  }
  function newFlip() {
    const settings = Object.assign({}, FC.defaults);
    // people の out は、収支が残ったまま抜けた人。last は、取り消せる直前の1ゲーム { id, rows }
    return { settings, people: [newPerson(1, 'プレイヤー1'), newPerson(2, 'プレイヤー2')], next: 3, game: newFlipGame(settings), history: [], last: null, best: 0 };      // best: ステージの最高連チャン
  }
  const FLIP_PAY = ['pick', 'all'];      // 払う人：毎回選ぶ・総取り
  const flipOn = (g) => !g.finished && (!!g.pending || g.P > 0);
  const playing = (F) => F.people.filter((x) => !x.out);
  const withFlip = (save, patch) => Object.assign({}, save, { flip: Object.assign({}, save.flip, patch) });
  /** 回す人のほかの参加者の id */
  const flipOthers = (F, id) => playing(F).map((x) => x.id).filter((x) => x !== id);
  /** 払う人の id。始める前は、総取りか2人のゲームなら、ほかの参加者の全員。終わったあとは精算した人 */
  function flipPayers(F) {
    const g = F.game;
    if (g.finished) return g.finished.rows.map((r) => r[0]).filter((x) => x !== g.winner);
    if (g.winner === null || flipOn(g)) return g.payers;
    const rest = flipOthers(F, g.winner);
    return rest.length === 1 || F.settings.pay === 'all' ? rest : rest.filter((x) => g.payers.includes(x));
  }
  /** 次に選ぶもの。'winner'（回す人）・'payers'（払う人）・null（選ぶものはない） */
  function flipAsk(F) {
    const g = F.game;
    if (g.finished || flipOn(g)) return null;
    return g.winner === null ? 'winner' : F.settings.pay === 'all' || flipOthers(F, g.winner).length === 1 ? null : 'payers';
  }
  /** フリップに勝った人を選ぶ。最初の1回を回すまでは選び直せる。払う人は、前回のゲームの参加者のうち今もいる人を選んでおく */
  function pickFlip(save, id) {
    const F = save.flip, g = F.game;
    if (flipOn(g) || g.finished || !(id === null || (playing(F).length > 1 && playing(F).some((x) => x.id === id)))) return save;
    const rest = id === null ? [] : flipOthers(F, id), before = (F.history[0] && F.history[0].ids) || [];
    return withFlip(save, { game: Object.assign({}, g, { winner: id, payers: rest.length === 1 ? rest : rest.filter((x) => before.includes(x)) }) });
  }
  /** 払う人を選ぶ・外す。id の代わりに 'all' なら全員（もう全員なら、全員を外す） */
  function payFlip(save, id) {
    const F = save.flip, g = F.game;
    if (flipAsk(F) !== 'payers') return save;
    const rest = flipOthers(F, g.winner), now = flipPayers(F);
    if (id !== 'all' && !rest.includes(id)) return save;
    const payers = id === 'all' ? (now.length === rest.length ? [] : rest) : rest.filter((x) => now.includes(x) !== (x === id));
    return withFlip(save, { game: Object.assign({}, g, { payers }) });
  }

  /** 抽選して pending に入れる。払う人は、スタート盤の抽選と同時に確定する。回す人か払う人がいない・抽選済み・終了済みなら何もしない */
  function beginFlip(save, forcedIndex, wantOmen) {
    const was = save.flip.game, payers = flipPayers(save.flip);
    if (was.winner === null || was.pending || was.finished || !payers.length) return save;
    const g = was.P > 0 ? was : Object.assign({}, was, { payers, all: save.flip.settings.pay === 'all' });
    const { cells, w } = flipTable(g), forced = Number.isInteger(forcedIndex) && forcedIndex >= 0 && forcedIndex < w.length;
    const index = forced ? forcedIndex : drawIndex(w);
    const pending = { id: newId(), wheel: g.wheel, index, cell: cells[index], offset: randomOffset() };
    pending.omen = drawOmen(save.settings.omen, goodFlip(g.wheel, cells, g.shield), index, wantOmen);
    return withFlip(save, { game: Object.assign({}, g, { pending }) });
  }

  /** 履歴 h で回した人の id。記録がない古い履歴では、名前から探す */
  const flipWho = (F, h) => { if (Number.isInteger(h.who)) return h.who; const x = F.people.find((y) => y.name === h.name); return x ? x.id : null; };
  const withoutRun = (h) => { const x = Object.assign({}, h); delete x.who; delete x.run; return x; };
  /** 一番新しい履歴までに、同じ人が続けて回した回数 */
  function flipRun(F, past) {
    if (!past.length) return 0;
    const id = flipWho(F, past[0]);
    let n = 0;
    for (const h of past) { if (flipWho(F, h) !== id || id === null) break; if (Number.isInteger(h.run)) return n + h.run; n++; }
    return Math.max(1, n);
  }
  /** 精算。回した人の増減と、払う人の増減を足すと必ず0になる。選ばれなかった人は動かない */
  function settleFlip(F, g, result) {
    const list = F.people.filter((x) => x.id === g.winner || g.payers.includes(x.id)), others = list.length - 1, pay = result === 'lose' ? 0 : g.P * g.base, sign = result === 'reverse' ? -1 : 1;
    const e = flipStage(g), rows = list.map((x) => [x.id, x.name, pay ? (x.id === g.winner ? sign * pay * others : -sign * pay) : 0]);
    const delta = pay ? sign * pay * others : 0, who = list.find((x) => x.id === g.winner);
    const past = F.history.filter((h) => h.id !== g.id), run = past[0] && flipWho(F, past[0]) === g.winner ? flipRun(F, past) + 1 : 1;      // 同じ人が続けて回した回数
    const tops = rows.filter((r) => { const x = list.find((y) => y.id === r[0]); return x.top > 0 && r[2] > x.top; }).map((r) => r[0]);      // 最高獲得を更新した人。初めての獲得は、比べる記録がないので含まない
    return {
      game: Object.assign({}, g, { finished: Object.assign({ result, pay, delta, rows, run, tops }, e && { stage: e }) }),
      best: Math.max(F.best, e ? e.n : 0),
      // 直前の精算を取り消すために残していた、収支0の抜けた人は、ここで外す
      people: F.people.filter((x) => !x.out || x.sum !== 0).map((x) => { const r = rows.find((y) => y[0] === x.id); return r ? Object.assign({}, x, { sum: x.sum + r[2], top: Math.max(x.top, r[2]) }) : x; }),
      last: { id: g.id, rows: rows.map((r) => [r[0], r[2]]), tops: list.map((x) => [x.id, x.top]), best: F.best },
      history: [Object.assign({ id: g.id, result, name: who.name, P: g.P, pay, delta, n: list.length, ids: list.map((x) => x.id), payers: list.filter((x) => x !== who).map((x) => x.name), all: g.all, who: g.winner, run }, e && { stage: e })].concat(past).slice(0, FC.historySize),
    };
  }

  /** 抽選結果を1度だけ反映する。spinId が一致しなければ何もしない。outcome は演出に渡す内容 */
  function commitFlip(save, spinId) {
    const F = save.flip, g = F.game, p = g.pending;
    if (!p || p.id !== spinId) return { save, outcome: null };
    const on = isStage(p.wheel) || p.wheel === 'hot';      // hot は、ステージになる前の版で回していたゲーム。その結果が1連チャン目になる
    const r = on ? stageStep(g, p.cell) : flipStep(g.P, g.shield, p.cell, g.limit), stage = on ? r.stage : r.hot ? { from: r.P, t: 0, left: FS.left } : null, wheel = r.end ? g.wheel : stage ? stageKey(stage.t) : 'fight';
    const steps = p.cell === 'miss' ? g.steps : g.steps.concat({ k: p.cell, P: r.P, shield: r.shield, guard: r.guard, edge: r.edge });      // ハズレは、点数が変わらないので残さない
    const after = Object.assign({}, g, {
      pending: null, P: r.P, shield: r.shield, wheel, stage, steps: steps.slice(-FC.stepsMax), cut: g.cut || steps.length > FC.stepsMax,
      rotation: offBorder(stopAngle(p.index, p.offset, flipTable(g, p.wheel).w), flipTable(g, wheel).w),
    });
    const next = withFlip(save, r.end ? settleFlip(F, after, r.end) : { game: after });
    return { save: next, outcome: { cell: p.cell, index: p.index, step: r, before: g, after: next.flip.game } };
  }

  /** 精算を見終えたら、次のゲームへ */
  function clearFlip(save) {
    const F = save.flip;
    return F.game.finished ? withFlip(save, { game: newFlipGame(F.settings, F.game.rotation) }) : save;
  }

  /** 直前の1ゲームを取り消して、収支を元に戻す。1度だけ。ゲームの途中はできない */
  function undoFlip(save, gameId) {
    const F = save.flip, t = F.last;
    if (!t || t.id !== gameId || flipOn(F.game)) return save;
    const people = F.people.map((x) => { const r = t.rows.find((y) => y[0] === x.id), m = (t.tops || []).find((y) => y[0] === x.id); return r ? Object.assign({}, x, { sum: x.sum - r[1] }, m ? { top: m[1] } : {}) : x; }).filter((x) => !x.out || x.sum !== 0);
    return clearFlip(withFlip(save, { people, last: null, best: Number.isInteger(t.best) ? t.best : F.best, history: F.history.filter((h) => h.id !== t.id) }));
  }

  /** 全員の収支を0に戻す。ゲームの途中と、「収支」のセッション中はできない */
  function resetFlip(save) {
    if (flipOn(save.flip.game) || save.session) return save;
    return withFlip(save, { people: playing(save.flip).map((x) => Object.assign({}, x, { sum: 0 })), last: null });
  }

  /** 設定を反映する。始める前のゲームの盤は、新しい設定で作り直す */
  function withFlipSettings(save, s) {
    const g = save.flip.game;
    return withFlip(save, { settings: s, game: flipOn(g) || g.finished ? g : Object.assign(newFlipGame(s, g.rotation, g), { id: g.id }) });
  }
  /** 変更を当てた設定。平均値・分散度・平均連チャン数（turns。null は自動）は、1つを変えてもほかの指定値を保つ。items: null で、項目と固定を標準に戻す */
  function flipSettings(was, patch, quick) {
    const s = Object.assign({}, was);
    if (patch.base !== undefined && clampBase(patch.base) !== null) s.base = clampBase(patch.base);
    if (FC.limits.includes(patch.limit)) s.limit = patch.limit;
    if (FLIP_PAY.includes(patch.pay)) s.pay = patch.pay;
    if (isLen(patch.len)) s.len = patch.len;
    if (patch.items === null) { s.items = null; s.pins = []; }
    if (patch.avg === null || Number.isFinite(patch.avg)) s.avg = patch.avg;
    if (patch.turns === null || Number.isFinite(patch.turns)) s.turns = patch.turns;
    if (clampSpread(patch.spread) !== null) {
      s.spread = clampSpread(patch.spread);
      if (patch.avg === undefined && s.avg === null) s.avg = flipAvgAt(s, 0, 0);
    }
    return flipTune.normalize(s, quick);
  }
  /** 設定の変更。ゲームの途中は変えられない */
  const changeFlip = (save, patch) => (flipOn(save.flip.game) ? save : withFlipSettings(save, flipSettings(save.flip.settings, patch)));
  /** 勝負盤の項目を1つ編集する。できないときは save を変えず error を返す。操作は editChain と同じ。STOP は消せない */
  function editFight(save, op) {
    const s = Object.assign({}, save.flip.settings);
    if (flipOn(save.flip.game)) return { save, error: 'locked' };
    if (op.k === 'stop' && op.type === 'remove') return { save, error: 'stop' };
    const now = flipTune.solve(s);
    const r = editItems(op, flipItems(s), s.pins, {
      can: flipCan, max: FI.max, added: FI.added, least: flipLeast, order: FLIP_ORDER,
      rename: (k, to) => (/^[-+x/]/.test(k) && flipCan(k[0] + to) ? k[0] + to : null),
      now: (k) => flipChances(s, now.a, now.b, now.c).find((x) => x.k === k).p,
    });
    if (r.error) return { save, error: r.error };
    if (r.changed) s.items = r.items;
    s.pins = r.pins;
    // 出現率を打ち込んだときは、ほかの項目の比を保ち、平均値と平均連チャン数のほうを合わせる
    if (op.type === 'chance') {
      if (s.avg !== null || s.turns !== null) s.avg = flipAvgAt(s, now.a, now.b, now.c);
      if (s.turns !== null) s.turns = flipTurnsAt(s, now.a, now.b, now.c);
    }
    flipTune.normalize(s);
    if (now.b && (op.type === 'chance' || op.type === 'pin')) s.spread = flipTune.spreadFor(s, now.b);
    return { save: withFlipSettings(save, s), error: null };
  }

  /** 前後の空白と改行を除き、長すぎる名前は切る */
  const cleanName = (v) => [...String(v).replace(/\s+/g, ' ').trim()].slice(0, FC.people.name).join('').trim();
  /** 参加者を1つ編集する。できないときは save を変えず error を返す。ゲームの途中はできない。
   *  {type:'add'} {type:'remove',id} {type:'back',id} … 追加・抜ける・戻る　{type:'name',id,name} … 名前の変更
   *  収支が残っている人は、抜けても収支表に残す（合計が0のままになるように） */
  function editFlip(save, op) {
    const F = save.flip, now = playing(F), fail = (error) => ({ save, error }), who = F.people.find((x) => x.id === op.id);
    if (flipOn(F.game)) return fail('locked');
    if (save.session) return fail('session');      // セッション中の参加者は、「収支」で決める
    const done = (patch) => {
      const next = withFlip(save, patch), g = next.flip.game;
      if (g.winner === null || g.finished) return { save: next, error: null };
      // 抜けた人は払う人からも外す。回す人が抜けたら、両方を選び直す
      const rest = flipOthers(next.flip, g.winner), here = playing(next.flip).some((x) => x.id === g.winner);
      return { save: here ? withFlip(next, { game: Object.assign({}, g, { payers: g.payers.filter((x) => rest.includes(x)) }) }) : pickFlip(next, null), error: null };
    };
    if (op.type === 'add') {
      if (now.length >= FC.people.max) return fail('full');
      let n = 1;
      while (F.people.some((x) => x.name === `プレイヤー${n}`)) n++;
      return done({ people: F.people.concat(newPerson(F.next, `プレイヤー${n}`)), next: F.next + 1 });
    }
    if (!who) return fail('missing');
    const set = (patch) => F.people.map((x) => (x === who ? Object.assign({}, x, patch) : x));
    if (op.type === 'back') return !who.out ? fail('missing') : now.length >= FC.people.max ? fail('full') : done({ people: set({ out: false }) });
    if (op.type === 'remove') {
      if (who.out) return fail('missing');
      if (now.length <= FC.people.min) return fail('few');
      const keep = who.sum !== 0 || !!(F.last && F.last.rows.some((r) => r[0] === who.id && r[1] !== 0));
      return done({ people: keep ? set({ out: true }) : F.people.filter((x) => x !== who) });
    }
    const name = cleanName(op.name);
    if (!name) return fail('empty');
    if (F.people.some((x) => x !== who && x.name === name)) return fail('duplicate');
    return done({ people: set({ name }) });
  }

  /** few: セッション中は、アウトした人が抜けるので、1人以下でもよい */
  function sanitizeFlip(raw, few) {
    const F = newFlip(), int = Number.isSafeInteger, r = raw && typeof raw === 'object' ? raw : {}, s = r.settings || {};
    if (typeof s.base === 'number' && clampBase(s.base) !== null) F.settings.base = clampBase(s.base);
    if (FC.limits.includes(s.limit)) F.settings.limit = s.limit;
    if (FLIP_PAY.includes(s.pay)) F.settings.pay = s.pay;
    if (isLen(s.len)) F.settings.len = s.len;
    const list0 = (v) => Array.isArray(v) && v.length <= FI.max && v.every((x) => x && flipCan(x.k) && Number.isInteger(x.p) && x.p >= flipLeast(x.k)) && new Set(v.map((x) => x.k)).size === v.length;
    const copy = (v) => v.map((x) => ({ k: x.k, p: x.p }));
    if (list0(s.items) && s.items.length >= 2 && s.items.some((x) => x.k === 'stop') && sum(s.items.map((x) => x.p)) === 1000) F.settings.items = copy(s.items);
    const was = !(s.rev >= FC.defaults.rev);      // 激アツステージになる前の設定。出現率を固定していただけの人の盤も、前の標準のまま残す
    if (was && !F.settings.items && list0(s.pins) && s.pins.length) F.settings.items = wasItems('fight');
    if (list0(s.pins)) F.settings.pins = trimPins(flipItems(F.settings).map((x) => x.k), copy(s.pins), flipLeast);
    if (clampSpread(s.spread) !== null) F.settings.spread = clampSpread(s.spread);
    if (typeof s.avg === 'number' && Number.isFinite(s.avg)) F.settings.avg = s.avg;
    if (typeof s.turns === 'number' && Number.isFinite(s.turns)) F.settings.turns = s.turns;
    flipTune.normalize(F.settings);
    const list = Array.isArray(r.people) ? r.people : [], now = list.filter((x) => x && !x.out).length;
    const ok = list.every((x, i) => x && int(x.id) && x.id > 0 && typeof x.name === 'string' && x.name && cleanName(x.name) === x.name && int(x.sum) && typeof x.out === 'boolean'
      && list.findIndex((y) => y.id === x.id) === i && list.findIndex((y) => y.name === x.name) === i);
    if (ok && now >= (few ? 0 : FC.people.min) && now <= FC.people.max) {
      // 合計が0でない収支は壊れているので、全員0から始める
      const zero = sum(list.map((x) => x.sum)) === 0;
      F.people = list.map((x) => ({ id: x.id, name: x.name, sum: zero ? x.sum : 0, out: x.out, top: int(x.top) && x.top >= 0 ? x.top : -1 }));
      F.next = Math.max(int(r.next) ? r.next : 1, ...list.map((x) => x.id + 1));
    }
    const rowsOk = (v, n) => Array.isArray(v) && v.length >= FC.people.min && v.every((x) => Array.isArray(x) && x.length === n && int(x[0]) && int(x[n - 1])) && sum(v.map((x) => x[n - 1])) === 0;
    const ends = ['stop', 'max', 'stage', 'lose', 'reverse', 'take'];      // take は、受け取るボタンがあった頃の終わり方
    if (Array.isArray(r.history)) F.history = r.history.filter((h) => h && typeof h.id === 'string' && ends.includes(h.result) && typeof h.name === 'string' && [h.P, h.pay, h.delta, h.n].every(int)).slice(0, FC.historySize)
      .map((h) => {      // 払う人の記録がない古い履歴は、そのまま残す
        const ok = Array.isArray(h.ids) && h.ids.every(int) && Array.isArray(h.payers) && h.payers.every((x) => typeof x === 'string');
        if (ok || !('ids' in h || 'payers' in h)) return h;
        const x = Object.assign({}, h);
        delete x.ids; delete x.payers;
        return x;
      });
    // 最高獲得を記録していなかった頃は、残っている履歴の中から求める
    for (const x of F.people) if (x.top < 0) x.top = Math.max(0, ...F.history.map((h) => (h.name === x.name ? h.delta : h.result === 'reverse' && h.payers && h.payers.includes(x.name) ? h.pay : 0)));
    F.history = F.history.map((h) => (['who', 'run'].every((k) => !(k in h) || (int(h[k]) && h[k] > 0)) ? h : withoutRun(h)));
    F.history = F.history.map((h) => (!h.stage || okStage(h.stage) ? h : Object.assign({}, h, { stage: null })));
    F.best = int(r.best) && r.best > 0 ? r.best : Math.max(0, ...F.history.map((h) => (h.stage ? h.stage.n : 0)));
    if (r.last && typeof r.last.id === 'string' && rowsOk(r.last.rows, 2) && r.last.rows.every((x) => x[1] === 0 || F.people.some((y) => y.id === x[0]))) { F.last = { id: r.last.id, rows: r.last.rows }; if (Array.isArray(r.last.tops) && r.last.tops.every((x) => Array.isArray(x) && int(x[0]) && int(x[1]) && x[1] >= 0)) F.last.tops = r.last.tops; if (int(r.last.best) && r.last.best >= 0) F.last.best = r.last.best; }
    const good = validFlipGame(r.game, F, rowsOk, ends) ? r.game : null, old = good && (good.finished || flipOn(good));
    // 払う人を選べなかった頃のゲームは、ほかの参加者の全員が払う人として続ける。回す前なら、払う人を選ぶところから
    const paid = good && !good.payers ? Object.assign({}, good, { payers: old && !good.finished ? flipOthers(F, good.winner) : [], all: !!old }) : good, g = paid && toStage(paid, F.settings), t = g && g.table, same = !!t && Array.isArray(t.cells) && t.cells.every(flipCan) && t.cells.includes('stop') && validWidths(t.w, t.cells.length);
    // 盤を保存していなかった頃のゲームは、獲得予定・盾・回す人を引き継ぎ、今の設定の勝負盤で続ける
    F.game = !g ? newFlipGame(F.settings) : was && !old ? newFlipGame(F.settings, g.rotation, g) : same ? g : Object.assign({}, g, { table: flipBoard(F.settings) });
    const p = F.game.pending;
    if (p) {
      // 盤が変わっても、回転前に保存した結果のまま決まるようにする。そのマスがなくなっていれば、回す前に戻す
      const { cells } = flipTable(F.game, p.wheel), i = cells[p.index] === p.cell ? p.index : cells.indexOf(p.cell);
      if (i !== p.index) F.game = Object.assign({}, F.game, { pending: i < 0 ? null : Object.assign({}, p, { index: i }) });
      const q = F.game.pending;
      if (q && 'omen' in q && !validOmen(q.omen, goodFlip(q.wheel, [q.cell], F.game.shield)[0])) F.game = Object.assign({}, F.game, { pending: withoutOmen(q) });
    }
    const f = F.game.finished;
    if (f && !(int(f.run) && f.run > 0 && Array.isArray(f.tops) && f.tops.every(int))) F.game = Object.assign({}, F.game, { finished: Object.assign({}, f, { run: 1, tops: [] }) });
    if (!same && !F.game.pending) F.game = Object.assign({}, F.game, { rotation: offBorder(F.game.rotation, flipTable(F.game).w) });
    // 始める前のゲームは、いつも今の設定に合わせる
    if (!flipOn(F.game) && !F.game.finished && (F.game.base !== F.settings.base || F.game.limit !== F.settings.limit || F.game.len !== F.settings.len || !F.game.back)) F.game = newFlipGame(F.settings, F.game.rotation, F.game);
    return F;
  }
  /** 激アツが1回だけの盤だった頃のゲームを、ステージの決まりで続ける。回転中だったものは、保存済みの結果が1連チャン目になる（commitFlip）。盤へ移っただけなら、突入盤から始める */
  function toStage(g, settings) {
    const n = Object.assign({}, g, { len: isLen(g.len) ? g.len : settings.len, back: g.back === true, stage: g.stage || null });
    if (n.wheel !== 'hot' || n.pending || n.finished) return n;
    return Object.assign(n, { wheel: 'enter', stage: { from: n.P, t: 0, left: FS.left }, rotation: offBorder(n.rotation, stageWheel('enter', n.len, !n.back).w) });
  }
  function validFlipGame(g, F, rowsOk, ends) {
    if (!g || typeof g !== 'object' || typeof g.id !== 'string' || !FC.limits.includes(g.limit) || clampBase(g.base) !== g.base) return false;
    if (!FLIP_KEYS.includes(g.wheel) || typeof g.shield !== 'boolean' || typeof g.cut !== 'boolean' || !Number.isFinite(g.rotation)) return false;
    const paid = g.payers, rest = flipOthers(F, g.winner);      // paid がないのは、払う人を選べなかった頃のゲーム
    if (paid !== undefined && !(Array.isArray(paid) && typeof g.all === 'boolean' && new Set(paid).size === paid.length && paid.every((x) => g.finished || rest.includes(x)) && (paid.length || g.finished || !flipOn(g)))) return false;
    if (!Number.isInteger(g.P) || g.P < 0 || g.P > g.limit || (g.P === 0) !== (g.wheel === 'start')) return false;
    const e = g.stage, int = Number.isInteger;
    if (e ? !(int(e.from) && e.from > 0 && e.from <= g.P && int(e.t) && e.t >= 0 && int(e.left) && e.left >= (g.finished ? 0 : 1) && e.left <= FS.left && (g.finished || g.wheel === stageKey(e.t))) : isStage(g.wheel)) return false;
    if (!Array.isArray(g.steps) || g.steps.length > FC.stepsMax || (g.steps.length === 0) !== (g.P === 0)) return false;
    if (!g.steps.every((x) => x && typeof x.k === 'string' && Number.isInteger(x.P) && typeof x.shield === 'boolean')) return false;
    const f = g.finished, p = g.pending, here = playing(F).some((x) => x.id === g.winner);
    if (f) return !p && ends.includes(f.result) && [f.pay, f.delta].every(Number.isSafeInteger) && rowsOk(f.rows, 3) && f.rows.every((x) => typeof x[1] === 'string') && (!f.stage || okStage(f.stage));
    if (g.P >= g.limit || !(here || (g.winner === null && !p && g.P === 0))) return false;
    return !p || (typeof p.id === 'string' && p.wheel === g.wheel && Number.isInteger(p.index) && p.index >= 0 && typeof p.cell === 'string' && Math.abs(p.offset) < 0.5);
  }

  /* ---------------- 保存データ ----------------
   * 設定・履歴・記録・進行中ゲームを1つにまとめ、常に一括で書き込む。
   * 「結果の確定」と「合計への加算」がずれて保存されることを防ぐため。 */
  /** games・plus・sum は実績の集計用（集計を始めてからのゲームだけを数える） */
  /** sum はルーレット分だけ。all は報酬込みの [ゲーム数, 合計]。top は1ゲームの最高点（報酬込み。記録がなければ null）。stage は確変ステージの最高連チャン。shows は演出ごとの [出た回数, 確変に入った回数] */
  const newRecords = () => ({ total: 0, best: 0, games: 0, plus: 0, sum: 0, all: [0, 0], top: null, stage: 0, shows: Object.fromEntries(Object.keys(CONFIG.shows).map((k) => [k, [0, 0]])) });
  const isVolume = (v) => Number.isInteger(v) && v >= 0 && v < CONFIG.volumes;
  const isOmenStyle = (v) => typeof v === 'string' && Object.keys(CONFIG.omen).includes(v);
  const isShow = (k) => typeof k === 'string' && Object.keys(CONFIG.shows).includes(k);

  function newSave() {
    const settings = Object.assign({}, CONFIG.defaults);
    return { v: 1, settings, history: [], records: newRecords(), game: newGame(settings), rate: newRate(), flip: newFlip(), presets: emptyPresets(), view: 'chain', session: null, page: null, notice: null };      // session: 「収支」で開いているセッション、page: 'book' は「収支」を見ている印（中身は ledger.js が扱う）
         // notice: 1回だけ出すお知らせ。'stage' は、編集した確変の盤を標準に戻したこと
  }

  function clampBase(v) {
    const n = Math.floor(Number(v));
    if (!Number.isFinite(n)) return null;
    return Math.min(CONFIG.base.max, Math.max(CONFIG.base.min, n));
  }

  function clampBonus(v) {
    const n = Math.floor(Number(v));
    return Number.isFinite(n) ? Math.min(CONFIG.bonus.max, Math.max(CONFIG.bonus.min, n)) : null;
  }

  /** 抽選し、結果を pending に入れる。「確変?!」なら演出も選ぶ。分岐先は、タップしたときに commitSpin で決まる。すでに抽選済み・終了済みなら何もしない */
  function beginSpin(save, forcedIndex, wantOmen) {
    const g = save.game;
    if (g.pending || g.finished) return save;
    const w = tableOf(g).w, n = w.length;
    const forced = Number.isInteger(forcedIndex) && forcedIndex >= 0 && forcedIndex < n;
    const pending = {
      id: newId(),
      index: forced ? forcedIndex : drawIndex(w),
      offset: randomOffset(),
    };
    const game = Object.assign({}, g, { pending });
    if (waitsTap(game)) {
      Object.assign(pending, save.settings.vary ? drawShow(g.split) : { show: 'panel', split: g.split.slice(), plain: true });
      pending.slip = drawSlip(pending.show, save.settings.timing);
    }
    pending.omen = drawOmen(save.settings.omen, goodChain(wheelKey(g), tableOf(g).cells), pending.index, wantOmen);
    return Object.assign({}, save, { game });
  }

  /** 抽選結果を1度だけ反映する。spinId が一致しなければ何もしない。
   *  spot は「確変?!」でタップして決まった位置（0〜1）。必要なのに渡されなければ、確定せずに待つ */
  function commitSpin(save, spinId, spot) {
    const g = save.game, p = g.pending;
    if (!p || p.id !== spinId) return { save, outcome: null };
    const wait = waitsTap(g);
    if (wait && !Number.isFinite(spot)) return { save, outcome: null };
    const { show, split } = showOf(g), branch = wait ? branchAt(split, spot) : 0;
    const outcome = applyCell(Object.assign({}, g, { pending: null, shows: (g.shows || []).concat(wait ? show : []) }), p.index, branch);
    const steps = (g.steps || []).concat(outcome.as || outcome.cell);
    outcome.after.steps = steps.slice(-CONFIG.stepsMax);
    outcome.after.cut = !!g.cut || steps.length > CONFIG.stepsMax;
    outcome.after.rotation = stopAngle(p.index, p.offset, tableOf(g).w);
    if (g.old && !outcome.after.finished) Object.assign(outcome.after, onStage(outcome.after, save.settings));
    const next = Object.assign({}, save, { game: outcome.after });
    if (wait) {
      const [n, hit] = save.records.shows[show];
      next.records = Object.assign({}, save.records, { shows: Object.assign({}, save.records.shows, { [show]: [n + 1, hit + (branch === 0 ? 1 : 0)] }) });
    }
    const f = outcome.after.finished;
    if (f && !save.history.some((h) => h.id === g.id)) {
      const a = outcome.after;
      next.history = [{
        id: a.id, result: f.result, chain: a.chain, mult: a.mult, delta: f.delta,
        kakuhen: a.hadKakuhen, super: a.hadSuper, via: !!f.via, shows: a.shows,
        reward: f.reward, stake: a.bonus || 0, hold: a.hold || 'keep',      // 報酬分の増減と、賭けたときの条件
        stage: f.stage || null,
      }].concat(save.history).slice(0, CONFIG.historySize);
      const R = next.records || save.records, all = f.delta + f.reward;
      next.records = {
        total: R.total + all,
        best: Math.max(R.best, a.chain),
        games: R.games + 1, plus: R.plus + (f.delta > 0 ? 1 : 0), sum: R.sum + f.delta,
        all: [R.all[0] + 1, R.all[1] + all],
        shows: R.shows,
        top: R.top === null ? all : Math.max(R.top, all),
        stage: Math.max(R.stage, f.stage ? f.stage.n : 0),
      };
      // 自己ベスト。比べる記録がない最初のゲームには付けない
      const newBest = R.best > 0 && a.chain > R.best, newTop = R.top !== null && all > 0 && all > R.top;
      if (newBest || newTop) a.finished = Object.assign({}, f, newBest ? { newBest } : {}, newTop ? { newTop } : {});
    }
    return { save: next, outcome };
  }

  /** お知らせを見た */
  const readNotice = (save) => (save.notice ? Object.assign({}, save, { notice: null }) : save);

  function nextGame(save) {
    if (!save.game.finished) return save;
    return Object.assign({}, save, { game: newGame(save.settings, save.game.rotation) });
  }

  /** 設定を差し替える。ゲームの前なら、新しい盤面でゲームを作り直す */
  function withSettings(save, settings) {
    const next = Object.assign({}, save, { settings });
    if (!inProgress(save.game) && !save.game.finished) next.game = newGame(settings, save.game.rotation);
    return next;
  }

  /**
   * 設定変更。ゲーム途中は、ゲームの内容に関わる項目を無視する。
   * 分散度だけを変えたときは、今の平均点数を保つ。固定した項目の出現率は変わらない。
   * items: null で、項目・固定・分岐の割合を標準に戻す。編集は editChain と editSplit で行う。
   */
  function changeSettings(save, patch) {
    const p = Object.assign({}, patch);
    if (inProgress(save.game)) for (const k of ['base', 'bonus', 'hold', 'limit', 'kakuhen', 'avg', 'spread', 'items']) delete p[k];
    delete p.pins;
    delete p.split;
    if (p.items === null) { p.pins = {}; p.split = CONFIG.defaults.split; } else delete p.items;
    if ('base' in p) { p.base = clampBase(p.base); if (p.base === null) delete p.base; }
    if ('bonus' in p) { p.bonus = clampBonus(p.bonus); if (p.bonus === null) delete p.bonus; }
    if ('hold' in p && !CONFIG.hold.includes(p.hold)) delete p.hold;
    if ('timing' in p && !Object.keys(CONFIG.timing).includes(p.timing)) delete p.timing;
    if ('limit' in p && !CONFIG.limits.includes(p.limit)) delete p.limit;
    if ('volume' in p && !isVolume(p.volume)) delete p.volume;
    if ('omen' in p && !isOmenStyle(p.omen)) delete p.omen;
    if ('spread' in p) { p.spread = clampSpread(p.spread); if (p.spread === null) delete p.spread; }
    if ('avg' in p && p.avg !== null && !Number.isFinite(p.avg)) delete p.avg;
    if ('spread' in p && !('avg' in p) && save.settings.avg === null) p.avg = analyze(save.settings).avg;
    return withSettings(save, normalizeTuning(Object.assign({}, save.settings, p)));
  }

  function resetRecords(save) {
    return Object.assign({}, save, { records: newRecords() });
  }

  /** 報酬を「基準ポイントの0〜100倍」で保存していた頃の値か */
  const oldTimes = (v) => Number.isInteger(v) && v >= 0 && v <= 100;

  /** 連チャンと演出・音の設定 r を整えて、s.settings に入れる */
  function sanitizeChain(r, s) {
    for (const k of ['kakuhen', 'vary', 'vibrate', 'short', 'auto', 'climax']) {
      if (typeof r[k] === 'boolean') s.settings[k] = r[k];
    }
    if (isVolume(r.volume)) s.settings.volume = r.volume;
    else if (r.sound === false) s.settings.volume = 0;      // 音がオン・オフの2つだった頃の設定。オンは「中」になる
    if (isOmenStyle(r.omen)) s.settings.omen = r.omen;
    if (typeof r.timing === 'string' && Object.keys(CONFIG.timing).includes(r.timing)) s.settings.timing = r.timing;
    if (CONFIG.limits.includes(r.limit)) s.settings.limit = r.limit;
    if (typeof r.base === 'number' && clampBase(r.base) !== null) s.settings.base = clampBase(r.base);
    if (typeof r.bonus === 'number' && clampBonus(r.bonus) !== null) s.settings.bonus = clampBonus(r.bonus);
    else if (oldTimes(r.reward)) s.settings.bonus = s.settings.base * r.reward;      // 報酬を倍率で決めていた頃の形式
    if (CONFIG.hold.includes(r.hold)) s.settings.hold = r.hold;
    if (clampSpread(r.spread) !== null) s.settings.spread = clampSpread(r.spread);
    else if (Number.isFinite(r.rate)) s.settings.spread = clampSpread(r.rate <= 0.125 ? (r.rate - 0.05) / 0.0015 : 50 + (r.rate - 0.125) * 400);   // 旧形式：確変率 5〜25%
    const q = r.split;
    if (q && [q.reverse, q.zero].every((x) => Number.isInteger(x) && x >= 0) && q.reverse + q.zero <= 1000 - CONFIG.splitMin) s.settings.split = { reverse: q.reverse, zero: q.zero };
    sanitizeItems(r, s.settings);
    if (typeof r.avg === 'number' && Number.isFinite(r.avg)) s.settings.avg = r.avg;
    normalizeTuning(s.settings);
  }

  /* ---------------- 設定の保存と呼び出し ----------------
   * 3つのルーレットごとに、確率と点数に関わる設定だけを、名前を付けて保存する。presets[種類][番号] = null か { name, s: 設定 } */
  const PRESET_KEYS = {
    chain: ['base', 'limit', 'kakuhen', 'bonus', 'hold', 'avg', 'spread', 'items', 'pins', 'split', 'timing', 'rev'],
    rate: ['min', 'max', 'mean', 'spread', 'values', 'pins', 'step'],
    flip: ['base', 'limit', 'avg', 'spread', 'turns', 'items', 'pins', 'len', 'rev'],
  };
  const settingsOf = (save, view) => (view === 'chain' ? save.settings : save[view].settings);
  const emptyPresets = () => ({ chain: [null, null, null], rate: [null, null, null], flip: [null, null, null] });
  const presetName = (v) => [...String(v).replace(/\s+/g, ' ').trim()].slice(0, CONFIG.presets.name).join('').trim();
  /** 今の設定のうち、保存する分だけの写し */
  function presetOf(save, view) {
    const s = settingsOf(save, view), out = {};
    for (const k of PRESET_KEYS[view]) out[k] = s[k] === undefined ? null : JSON.parse(JSON.stringify(s[k]));
    return out;
  }
  /** 保存した設定を、今の形式に整えたもの。壊れた値は標準に戻る。保存しない設定（音・払う人のモードなど）は今のまま */
  function presetSettings(save, view, raw) {
    const now = settingsOf(save, view), part = {};
    for (const k of PRESET_KEYS[view]) part[k] = raw[k];
    if (view === 'rate') return sanitizeRate({ settings: part }).settings;
    if (view === 'flip') return Object.assign(sanitizeFlip({ settings: part }).settings, { pay: now.pay });
    const t = { settings: Object.assign({}, CONFIG.defaults) };
    sanitizeChain(part, t);
    for (const k of Object.keys(now)) if (!PRESET_KEYS.chain.includes(k)) t.settings[k] = now[k];
    return t.settings;
  }
  const isSlot = (i) => Number.isInteger(i) && i >= 0 && i < CONFIG.presets.max;
  const withPreset = (save, view, i, x) => Object.assign({}, save, { presets: Object.assign({}, save.presets, { [view]: save.presets[view].map((y, j) => (j === i ? x : y)) }) });
  const savePreset = (save, view, i, name) => (isSlot(i) ? withPreset(save, view, i, { name: presetName(name) || `設定${i + 1}`, s: presetOf(save, view) }) : save);
  const removePreset = (save, view, i) => (isSlot(i) ? withPreset(save, view, i, null) : save);
  /** ゲームの途中は呼び出せない */
  const presetLocked = (save, view) => (view === 'chain' ? inProgress(save.game) : view === 'flip' ? flipOn(save.flip.game) : !!save.rate.pending);
  function loadPreset(save, view, i) {
    const x = isSlot(i) && save.presets[view][i];
    if (!x || presetLocked(save, view)) return save;
    const s = presetSettings(save, view, x.s);
    return view === 'chain' ? withSettings(save, s) : view === 'rate' ? withRate(save, s) : withFlipSettings(save, s);
  }
  function sanitizePresets(raw) {
    const out = emptyPresets();
    for (const view of Object.keys(out)) {
      const v = raw && Array.isArray(raw[view]) ? raw[view] : [];
      out[view] = out[view].map((_, i) => { const x = v[i]; return x && typeof x.name === 'string' && presetName(x.name) === x.name && x.name && x.s && typeof x.s === 'object' && !Array.isArray(x.s) ? { name: x.name, s: x.s } : null; });
    }
    return out;
  }

  /** 壊れた保存データや古い形式でも動くように整える */
  function sanitize(raw) {
    const s = newSave();
    if (!raw || typeof raw !== 'object' || raw.v !== 1) return s;
    sanitizeChain(raw.settings || {}, s);
    if (raw.notice === 'stage' || editedStage(raw.settings)) s.notice = 'stage';
    s.presets = sanitizePresets(raw.presets);
    if (Array.isArray(raw.history)) {
      s.history = raw.history.filter((h) => h && typeof h.id === 'string'
        && ['stop', 'reverse', 'zero', 'complete'].includes(h.result)
        && [h.chain, h.mult, h.delta].every(Number.isFinite)).slice(0, CONFIG.historySize)
        .map((h) => ('shows' in h ? Object.assign({}, h, { shows: Array.isArray(h.shows) ? h.shows.filter(isShow).slice(0, 10) : [] }) : h))
        .map((h) => (Number.isFinite(h.reward) && Number.isFinite(h.stake) && CONFIG.hold.includes(h.hold) ? h : Object.assign({}, h, { reward: 0, stake: 0, hold: 'keep' })))      // 報酬ができる前の履歴は、ルーレット分だけ
        .map((h) => (!h.stage || okStage(h.stage) ? h : Object.assign({}, h, { stage: null })));
    }
    const rec = raw.records || {};
    if (Number.isFinite(rec.total)) s.records.total = rec.total;
    if (Number.isFinite(rec.best)) s.records.best = rec.best;
    if (Number.isInteger(rec.stage) && rec.stage > 0) s.records.stage = rec.stage;
    if ([rec.games, rec.plus, rec.sum].every(Number.isFinite) && rec.games >= rec.plus && rec.plus >= 0) {
      s.records.games = rec.games; s.records.plus = rec.plus; s.records.sum = rec.sum;
    }
    // 最高点を記録していなかった頃は、残っている履歴の中から求める
    if ('top' in rec) s.records.top = Number.isFinite(rec.top) ? rec.top : null;
    else if (s.history.length && s.records.games) s.records.top = Math.max(...s.history.map((h) => h.delta + h.reward));
    if (Array.isArray(rec.all) && rec.all.length === 2 && rec.all.every(Number.isFinite) && rec.all[0] >= 0) s.records.all = rec.all.slice();
    if (rec.shows && typeof rec.shows === 'object') for (const k of Object.keys(s.records.shows)) {
      const x = rec.shows[k];
      if (Array.isArray(x) && x.length === 2 && x.every((n) => Number.isInteger(n) && n >= 0) && x[1] <= x[0]) s.records.shows[k] = [x[0], x[1]];
    }
    s.rate = sanitizeRate(raw.rate);
    s.session = raw.session && typeof raw.session === 'object' ? raw.session : null;
    if (raw.page === 'book') s.page = 'book';
    s.flip = sanitizeFlip(raw.flip, !!s.session);
    if (raw.view === 'rate' || raw.view === 'flip') s.view = raw.view;
    let g = oldGame(raw.game);
    const had = !!(g && g.table && g.table.kakuhen && Array.isArray(g.table.kakuhen.cells) && g.table.kakuhen.cells.includes('kakuhen'));
    // 確変中の盤面に「確変?!」があった頃のゲーム：途中なら、そのマスを ×2 にして続ける
    if (had) g.table = Object.assign({}, g.table, { kakuhen: Object.assign({}, g.table.kakuhen, { cells: g.table.kakuhen.cells.map((c) => (c === 'kakuhen' ? 'x2' : c)) }) });
    // 確変がステージになる前のゲーム。まだ始めていなければ、新しい盤面にする
    const was = !!(g && typeof g === 'object' && g.table && !('stock' in g));
    if (was) g = fromLeft(g, s.settings);
    s.game = validGame(g) ? g : newGame(s.settings);
    if ((had || was) && !inProgress(s.game) && !s.game.finished) s.game = newGame(s.settings, s.game.rotation);
    // 分岐を追加する前の形式：途中のゲームは「必ず確変」のまま続け、まだ始めていなければ新しい盤面にする
    if (!s.game.split) {
      if (inProgress(s.game) || s.game.finished) s.game = Object.assign({}, s.game, { split: [1000, 0, 0] });
      else s.game = newGame(s.settings, s.game.rotation);
    }
    s.game = Object.assign({}, s.game, { shows: Array.isArray(s.game.shows) ? s.game.shows.filter(isShow).slice(0, 10) : [], steps: Array.isArray(s.game.steps) ? s.game.steps.filter(isStep).slice(-CONFIG.stepsMax) : [], cut: !!s.game.cut });
    // 報酬ができる前の形式：途中のゲームは報酬0のまま最後まで続け、まだ始めていなければ今の設定で作り直す
    if (oldTimes(s.game.reward) && s.game.bonus === undefined) s.game = Object.assign({}, s.game, { bonus: s.game.base * s.game.reward });      // 倍率で決めていた頃のゲームは、同じ額のまま続ける
    delete s.game.reward;
    if (!(Number.isInteger(s.game.bonus) && clampBonus(s.game.bonus) === s.game.bonus && CONFIG.hold.includes(s.game.hold))) {
      if (inProgress(s.game) || s.game.finished) s.game = Object.assign({}, s.game, { bonus: 0, hold: 'keep' });
      else s.game = newGame(s.settings, s.game.rotation);
    }
    if (s.game.finished && !Number.isFinite(s.game.finished.reward)) s.game.finished = Object.assign({}, s.game.finished, { reward: 0 });
    // 分岐先を回転前に決めていた頃の形式：タップで決めるので使わない
    const p = s.game.pending;
    if (p && ('branch' in p || !validShow(p))) s.game = Object.assign({}, s.game, { pending: { id: p.id, index: p.index, offset: p.offset } });
    const q = s.game.pending;
    if (q && 'omen' in q && !validOmen(q.omen, goodChain(wheelKey(s.game), tableOf(s.game).cells)[q.index])) s.game = Object.assign({}, s.game, { pending: withoutOmen(q) });
    return s;
  }

  /** 演出の記号と割合が正しくそろっているか。どちらかが壊れていれば、演出を選ぶ前の形式として扱う */
  const validShow = (p) => p.show === undefined || (typeof p.show === 'string' && Object.keys(CONFIG.shows).includes(p.show) && Array.isArray(p.split) && p.split.length === 3
    && p.split.every((x) => Number.isFinite(x) && x >= 0) && Math.abs(sum(p.split) - 1000) < 1e-6
    && (p.slip === undefined || (Number.isFinite(p.slip) && Math.abs(p.slip) <= 1)));

  const validWidths = (w, n) => Array.isArray(w) && w.length === n
    && w.every((x) => Number.isInteger(x) && x > 0) && sum(w) === FULL;

  /** ×0 を追加する前の形式で保存された、進行中のゲームを続きから遊べるようにする */
  function oldGame(g) {
    if (!g || typeof g !== 'object' || g.table) return g;
    const old = {
      normal: 'x2 stop kakuhen stop x2 stop x2 reverse', kakuhen: 'x2 stop x2 kakuhen x2 reverse x2 super',
      super: 'x2 x2 x2 x2 x2 x2 x2 stop', noKakuhen: 'x2 stop x2 stop x2 stop x2 reverse',
    }, table = {};
    for (const key of keysFor(g.kakuhen)) table[key] = { cells: old[key].split(' '), w: (g.odds && g.odds[key]) || equal(8) };
    const n = Object.assign({}, g, { table });
    delete n.odds;
    return n;
  }

  /** 止まったマスの記録として使える値か */
  const isStep = (k) => ORDER.includes(k) || ['saved', 'savedRev', 'revive2', 'double2'].includes(k);
  const okStage = (e) => !!e && [e.n, e.from, e.to].every((x) => Number.isInteger(x) && x >= 0) && typeof e.super === 'boolean';
  /** 確変と超確変の盤を、今の設定のものに替える。針が境界線上に来ないようにもする。stock は、少なくとも1個にする */
  function onStage(g, settings) {
    const t = makeTable(Object.assign({}, settings, { kakuhen: true })), table = Object.assign({}, g.table, { kakuhen: t.kakuhen, super: t.super }), on = g.mode !== 'normal';
    return { table, old: false, stock: on ? Math.max(CONFIG.stock.start, g.stock) : 0, rotation: on ? offBorder(g.rotation, table[g.mode].w) : g.rotation };
  }
  /** 確変が3スピンで終わっていた頃のゲームを、ステージの決まりで続ける。回転中と終わったあとは、前の版の盤のまま（old）にして、保存済みの結果を変えない */
  function fromLeft(g, settings) {
    const n = Object.assign({}, g, { stock: 0, stage: null, cut: false });
    delete n.left;
    if (!g.kakuhen || typeof g.mode !== 'string' || !Number.isInteger(g.chain) || !Number.isInteger(g.mult)) return n;
    if (g.mode !== 'normal') {
      // ステージに入る前の連チャン数と倍率を、止まったマスの記録から求める。記録がなければ、入ったときの ×2 の分だけ戻す
      const list = Array.isArray(g.steps) && g.steps.length === g.chain ? g.steps : null, at = list ? Math.max(list.lastIndexOf('kakuhen'), list.includes('kakuhen') ? -1 : list.indexOf('super')) : -1;
      n.stage = at >= 0 ? { chain: at, mult: list.slice(0, at).reduce((m, k) => m * (multOf(k) || 1), 1) } : g.mult % 2 || !g.chain ? { chain: g.chain, mult: g.mult } : { chain: g.chain - 1, mult: g.mult / 2 };
    }
    return g.finished || (g.pending && g.mode !== 'normal') ? Object.assign(n, { old: true }) : Object.assign(n, onStage(n, settings));
  }

  function validGame(g) {
    if (!g || typeof g !== 'object' || typeof g.id !== 'string') return false;
    if (!CONFIG.limits.includes(g.limit) || clampBase(g.base) !== g.base) return false;
    if (typeof g.kakuhen !== 'boolean' || !['normal', 'kakuhen', 'super'].includes(g.mode)) return false;
    if (!Number.isInteger(g.chain) || g.chain < 0 || g.chain > g.limit) return false;
    if (!Number.isInteger(g.mult) || g.mult < Math.pow(2, g.chain) || g.mult > Math.pow(IC.multMax, g.chain) || !Number.isFinite(g.rotation)) return false;
    if (!Number.isInteger(g.stock) || g.stock < 0 || g.stock > CONFIG.stock.max || (g.mode === 'normal' && g.stock)) return false;
    const e = g.stage;
    if (e !== null && !(e && Number.isInteger(e.chain) && e.chain >= 0 && e.chain <= g.chain && Number.isInteger(e.mult) && e.mult >= 1 && e.mult <= g.mult)) return false;
    if (!g.finished && (g.mode === 'normal') !== (e === null)) return false;
    if (!keysFor(g.kakuhen).every((k) => g.table[k] && Array.isArray(g.table[k].cells) && g.table[k].cells.every((c) => canUse(k, c) || (g.old === true && canUse('normal', c))) && validWidths(g.table[k].w, g.table[k].cells.length))) return false;
    if (g.split && !(Array.isArray(g.split) && g.split.length === 3 && g.split.every((x) => Number.isInteger(x) && x >= 0) && sum(g.split) === 1000)) return false;
    if (g.finished) return !g.pending && Number.isFinite(g.finished.delta) && (!g.finished.stage || okStage(g.finished.stage));
    if (g.chain >= g.limit) return false;
    const p = g.pending;
    return !p || (typeof p.id === 'string' && Number.isInteger(p.index) && p.index >= 0
      && p.index < tableOf(g).cells.length && Math.abs(p.offset) < 0.5);
  }

  return {
    CONFIG, multOf, canUse, randomInt, randomOffset, drawIndex, wheelKey, tableOf, continueRate,
    OMENS, omenTable, goodChain, goodFlip, goodShare, settingsOf, presetSettings, presetLocked, savePreset, loadPreset, removePreset, presetName,
    BRANCHES, splitOf, branchAt, showTable, showOf, drawSlip, randomSpot, waitsTap, cellGeo, pointerAt, analyze, rewardStats, outlook, totalIf, avgRange, editChain, editSplit,
    stopAngle, indexAt, spinEnd, spinEase, newGame, inProgress, applyCell, themeOf, expectedValue,
    rateTable, rateMeanRange, stepOf, changeRate, editRate, beginRate, commitRate, clearRate,
    flipTable, flipCell, flipStep, stageStep, stageWorth, stageKey, isStage, flipStage, flipNext, flipRisk, flipStats, flipEnds, flipOver, flipRange: flipTune.avgRange, flipSpreads: flipTune.works, flipTurnsRange: flipTune.turnsRange, flipOutlook, flipPayers, flipAsk, payFlip, flipCan, flipLeast, flipLevel, flipOn, pickFlip, beginFlip, commitFlip, clearFlip, undoFlip, resetFlip, flipSettings, changeFlip, editFlip, editFight, FLIP_ORDER,
    newSave, sanitize, beginSpin, commitSpin, nextGame, readNotice, stageOf, changeSettings, resetRecords, clampBase,
  };
});
