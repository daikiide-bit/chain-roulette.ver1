/*
 * app.js — 画面・回転・演出・音
 * 結果の計算と保存は logic.js が行い、ここでは「確定済みの結果をどう見せるか」だけを扱う。
 */
(function () {
  'use strict';

  /* アップデート履歴（新しい順）。更新したら、先頭に [日付, 見出し, 内容] を足す。見出しはホームに出るので12文字くらいまで */
  const UPDATES = [
    ['2027/1/2', '「収支」の改善', [
      'セッション中の画面に「一覧」を追加。10人でも、残りとバイインのボタンを1画面で見渡せる。「カード」といつでも切り替えられる',
      '収支は、アウトした人だけに出すようにした。途中は「場に残っている点数」を表示',
      '同じ人に続けて2回バイインが入らないようにした。「元に戻す」は5件まで、新しい順に戻せる',
      'フリップの支払いの注意を、「残りを超える確率」に変更。今の獲得予定・盾・激アツから正確に計算する',
      '最後の1人のアウトは、「残り○点を入れる」で差がちょうど0になる額を入れられる',
      '終わるときに差が残ったら、全員で均等に分けるか、1人につけるかを選べる。分けた額は「補正」として残り、精算表も出る。終わったセッションでも選べる',
      '個人の画面のフリップを1行ずつに整理。押すと内訳が出て、精算方法を変える前に、全員の収支がどう変わるかを確認できる',
    ]],
    ['2027/1/2', '記録の削除と選択', [
      '「収支」の「記録」に「選んで消す」を追加。いらないセッションを、いくつでもまとめて消せる',
      '「通算」に「選ぶ」を追加。選んだセッションだけで、順位・グラフ・フリップの通算を出せる。選んだ内容は、次に開いたときも残る',
      '間違えて始めたセッションを、セッションの「設定」から消せるようにした',
    ]],
    ['2027/1/2', 'バイイン額の修正', [
      '「収支」で入れたバイインとアウトの額を、カードの数字を押すだけで直せるようにした。直せる所には鉛筆の印を表示',
      'セッションの設定で「1回のバイイン額」を変えたとき、入力済みのバイインもまとめて直せるようにした',
      '終わったセッションでも、人を押すとすぐにバイインとアウトの一覧が出て、額を直せる',
      'バイインを直して負け可能額を超えるときも、確認を出して「上限超過」の印を付ける',
    ]],
    ['2027/1/2', '「収支」タブ', [
      '身内のゲームの点数を、セッションごとに記録する「収支」タブを追加。最大10人のバイイン、アウト、収支をまとめて残せる',
      'セッション中は、フリップの結果が自動で入る。フリップで取り消すと、収支も一緒に戻る',
      'フリップの精算は、「アプリで精算」と「チップで精算」から選べる。1ゲームずつ、あとからでも切り替えられる',
      '人ごとに負け可能額を決められる。残りを、フリップで人を選ぶ画面にも表示',
      '終わると、「誰が誰に何点渡すか」を最も少ない回数で表示。結果は文章でコピーできる',
      '通算の順位と折れ線グラフ、全記録の書き出しと読み込み（JSON・CSV）',
      '画面の幅がせまいときは、「遊び方」「履歴」「設定」を「メニュー」にまとめた',
    ]],
    ['2027/1/2', '不具合の修正', [
      'スマホで、設定・履歴・遊び方などの右端（「閉じる」など）が切れることがあったのを修正',
      '倍率が大きくなると、画面の外へはみ出していたのを修正',
      '設定の「合計の平均」が隣の数字と重なっていたのと、保存した設定の「今の設定」の印が切れていたのを修正',
      '針が止まった直後に、マスの名前と下の数字が一瞬重なっていたのを修正',
      '参加者が多いときと横画面で、結果の下のボタンが画面の外に出ていたのを修正',
      '遊んでいる途中で端末に保存できなくなると（空き容量がないときなど）、「回転中」のまま進まなくなっていたのを修正。保存できないことも1回だけ知らせる',
      'ホーム画面から開いたアプリは、画面を離れている間に新しい版へ切り替わる（遊んでいる途中では切り替わらない）',
    ]],
    ['2027/1/2', 'ステージに逆払い', [
      '確変・超確変ステージと、激アツ・超激アツステージの盤に「逆払い」を追加',
      '連チャンでは、復活ストックがあれば逆払いも1回防いで続く。ないときに止まると、倍率の分を失って終わる',
      'フリップでは、止まると獲得予定の点数を払って終わる。突入盤にはないので、1回目は必ず当たる',
      'STOPとハズレの一部を逆払いに替えたので、続く確率と1回ごとに当たる率は今までと同じ',
      'ステージ名の横に、次に逆払いに止まる確率を表示',
      '途中だったゲームと、編集済みの確変・超確変の盤は今までのまま。編集済みの盤には、設定の「項目を追加」で逆払いを足せる',
      'フリップの履歴で、「ステージ終了」の行の文字が重なっていたのを修正',
    ]],
    ['2027/1/2', 'ステージを大改良', [
      '連チャンの「確変」を、負けのない確変ステージに変更。復活ストックがあれば、STOPに止まっても続く',
      '新しいマス「ダブル」（倍率4倍・連チャン2回分）と「復活＋1」を追加。超確変に止まると、さらに続きやすい超確変ステージへ',
      'フリップの「激アツ」を、入った時点で受け取りが確定する激アツステージに変更。当たるたびに残りが3回に戻り、3連チャンで超激アツステージへ',
      'フリップの設定に「激アツの続きやすさ」（短め・標準・長め）を追加',
      'ステージ中は自動で回り続ける。結果と履歴に、ステージの連チャン数と増えた分を表示。最高連チャンも記録',
      'フリップの勝負盤の標準の出現率を変更（項目を編集済みの盤はそのまま）',
      '赤の予告の文字を「大チャンス」に変更',
    ]],
    ['2027/1/2', '回転中の予告を追加', [
      '回り始めに、盤が青・緑・赤・虹に光ってヒントを出す。この順に期待できる（結果と確率は変わらない）',
      '「演出モード」を追加。標準・メリハリ・告知・予告なしから選べる',
      '止まる直前に、針が指しているマスの名前を大きく表示',
      '弱い結果は短く、強い結果は大きく。高速再生中も、見せ場だけは通常の速さで見せる',
      '結果画面に、止まったマスの流れ・自己ベスト・連勝・最高獲得を表示',
      '設定に名前を付けて、ルーレットごとに3つまで保存できる',
      '音量を4段階に変更。上のボタンを大きくし、人の選択を画面の下半分でできるように',
    ]],
    ['2027/1/2', 'マスをタップで説明', ['回す前に盤のマスをタップすると、出る確率・効果・止まったときの点数が出る', 'フリップの「盾なし」の表示をなくし、盾を持っている間だけ「盾あり」と表示。防げる没収と逆払いのマスには、盾の印が付く', 'フリップに、何回目かを表示', '設定と遊び方に目次を追加。押すと、その項目まで移る', '標準デザインの読みにくい文字の色を修正。遊んでいる間は、画面が自動で暗くならない（対応端末のみ）']],
    ['2027/1/2', '高速再生とデザイン', ['SPINの右に「▶︎▶︎」を追加。オンの間は自動で回り、回転と演出が短くなる。途中でいつでも切り替えられる', 'フリップの設定に「平均連チャン数」を追加', '設定にデザインを追加。深海司令室・重機ドック・ネオン街・漆と金箔と、3色を選べるカスタム']],
    ['2027/1/2', '払う人を選べるように', ['フリップで、点数を払う人を毎回選べる（前回の参加者を最初から選択）', '選ばずに回せる「総取りモード」を追加。ほかの全員が払う', '回す人と払う人を盤の上に表示。結果と履歴にも払う人を表示', '連チャンの結果画面から、1回のタップでフリップへ移れる']],
    ['2027/1/2', 'フリップをSTOP制に', ['「受け取る」ボタンをなくし、勝負盤のSTOPで終わる形に変更', '勝負盤の平均値・分散度・項目・出現率を設定で変更できる', '自動再スピンをフリップでも使える', 'SPINボタンに「今の期待値」を表示']],
    ['2027/1/1', 'フリップを追加', ['ポーカーのフリップで勝った人が回し、負けた人が点数を払うルーレット', '「受け取る」か「もう1回」を選びながら、獲得予定を増やす', '2〜10人の収支表、直前の1ゲームの取り消し', 'レートで決まった金額を、フリップの基準ポイントに使える']],
    ['2027/1/1', '報酬とレートの設定を変更', ['ルーレット前の報酬を、倍率ではなくポイントで入力する形に変更', 'レートの金額を最低額刻みに変更（最低100なら100、200、300…）', 'ホームにアップデート履歴を追加']],
    ['2027/1/1', 'ルーレット前の報酬を追加', ['報酬とルーレットを合わせた合計と期待値を表示', '報酬の扱いを「守る」「賭ける」から選択']],
    ['2027/1/1', '「確変?!」の4演出を改善', ['連打突破に鉄の蓋を追加。最後の一撃で結果が見える', 'タップの影響の強さを選べる設定を追加', '演出ごとの回数と確変率を記録']],
    ['2027/1/1', '「確変?!」が4種類の演出に', ['パネル・連打突破・段階クルーン・確定告知', 'ホーム画面に追加して、アプリのように遊べるように']],
    ['2026/12/31', '「確変?!」と分岐を追加', ['確変・逆払い・×0のどれかに分岐', 'タップした位置で結果が決まる']],
    ['2026/12/31', '×0（帳消し）と項目の編集を追加', ['項目の種類・倍率・出現率を変更できる', '出現率を固定したまま分散度を動かせる']],
    ['2026/12/31', 'レート決定ルーレットを追加', ['最低額・最高額・平均値・分散度を設定できる', '金額ごとの確率を変更できる']],
    ['2026/12/31', '平均点数と分散度の調整を追加', ['遊び方と記録の画面も追加']],
    ['2026/12/31', '公開', ['連チャンルーレットの最初の版']],
  ];
  const L = window.RouletteLogic, K = window.RouletteLedger;
  const $ = (id) => document.getElementById(id);
  const Skin = window.RouletteSkin;
  let TINT = Skin.fx;      // 今のデザインの、演出の色
  const DEBUG = new URLSearchParams(location.search).get('debug') === '1';
  // デバッグ中は保存先ごと分けて、通常の履歴・記録・進行中ゲームに触れないようにする
  const STORE_KEY = DEBUG ? 'chain-roulette.debug' : 'chain-roulette';
  // ホーム画面のアイコンから、アプリとして開いているか
  const APP = window.top === window && (navigator.standalone === true || window.matchMedia('(display-mode: standalone)').matches);
  const SPIN_TIME = 4, SPIN_TIME_SHORT = 2.6, SHORT_RATE = 1.9;
  /* 高速再生。spin: 回転の秒数、show: ふつうの演出の倍率、big: 見せ場（BIG）の倍率、wait: 次のスピンまでの秒数 */
  const FAST = { spin: 1.2, show: 4, big: 2.5, wait: 0.15 };
  const BIG = ['branch', 'kakuhenEntry', 'superEntry', 'revival', 'stageEnd', 'flHot', 'flRise', 'flBack', 'flStageEnd', 'complete', 'flMax'];
  /** 高速中でも通常の速さに戻す見せ場。×5 以上で続くときも含む（ステージの中は、BIG だけ） */
  const stageLost = (name, c) => /^(reverse|flReverse)$/.test(name) && !!c.before && !!c.before.stage;      // ステージが逆払いで終わった
  const isClimax = (name, c) => BIG.includes(name) || stageLost(name, c) || (['chain', 'chainEntry', 'flMul'].includes(name) && Number(String(c.cell).slice(1)) >= 5 && !(c.before.mode && c.before.mode !== 'normal'));
  /* ボーナスステージ（連チャンの確変・超確変、フリップの激アツ・超激アツ）。設定に関係なく自動で回し続ける。
   * spin: 回転の秒数、turns: 回転数、wait: 次のスピンまでの秒数（miss: 激アツのハズレのあと） */
  const STAGE = { spin: 2, turns: 3, wait: 0.4, miss: 0.12, call: 0.8 };
  const STAGE_NAME = { kakuhen: '確変ステージ', super: '超確変ステージ', hot: '激アツステージ', hot2: '超激アツステージ' };      // キーは、背景と音の種類（body の data-mode）
  const MILES = [5, 10];      // 激アツで、専用の演出を出す連チャン数
  /* 回転中の予告。k は logic.js の OMENS。at: 回し始めてから出すまでの秒数、late: 止まる何秒前に出すか（告知モード） */
  const OMEN = { at: 0.3, late: 1, name: { blue: '青', green: '緑', red: '赤', rainbow: '虹' }, word: { blue: '', green: 'チャンス', red: '大チャンス', rainbow: '確定' }, buzz: { blue: 15, green: [30, 40, 30], red: [90, 40, 90, 40, 200], rainbow: [60, 30, 60, 30, 60, 30, 280] } };
  const OMEN_NOTE = {
    std: '青・緑・赤・虹の予告が出ます。この順に、良い結果になりやすくなります。',
    sharp: '青と緑は出ません。赤か虹が出たときだけ熱くなります。',
    notice: '止まる約1秒前に、虹だけが出ます。出れば良い結果が確定です。',
    none: '予告を出しません。',
  };
  const CALL_TIME = 1.2;      // 止まる何秒前から、針が指すマスの名前を出すか

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const fmt = (n) => Math.abs(n).toLocaleString('ja-JP');
  const signed = (n) => (n > 0 ? '+' : n < 0 ? '−' : '') + fmt(n);
  const pct = (r) => String(Math.round(r * 1000) / 10) + '%';
  const clamp01 = (x) => Math.min(1, Math.max(0, x));
  const rnd = (a, b) => a + Math.random() * (b - a);   // 見た目専用。抽選には使わない
  const pick = (a) => a[(Math.random() * a.length) | 0];

  /** 1行に収まらない数字を、枠の幅まで縮める */
  function fit(el) {
    el.style.fontSize = '';
    const room = el.clientWidth, need = el.scrollWidth;
    if (room && need > room) el.style.fontSize = `${Math.floor(parseFloat(getComputedStyle(el).fontSize) * (room / need) * 0.98 * 10) / 10}px`;
  }
  /** 倍率：桁が多くて1行に入らないときは、文字の大きさ（--ms）を幅に合わせて縮める */
  function fitMult() {
    const b = $('mult'), box = b.parentNode, x = b.previousElementSibling;
    box.style.removeProperty('--ms');
    const room = box.clientWidth - x.offsetWidth - 8, need = b.offsetWidth;
    if (room > 0 && need > room) box.style.setProperty('--ms', `${Math.floor(parseFloat(getComputedStyle(b).fontSize) * (room / need))}px`);
  }
  const counting = {};
  const fitted = new Set();      // 幅に合わせて縮める数字。閉じている画面の中では測れないので、開いたときに測り直す
  function setNum(id, t) { const el = $(id); counting[id] = null; fitted.add(el); (el.querySelector('span') || el).textContent = t; fit(el); }
  /** カウントアップ：from から to まで数字を動かす。大きさは最終の数字で決めておき、途中では測り直さない */
  function countNum(id, from, to) {
    setNum(id, signed(to));
    if (reduced.matches || from === to) return;
    const el = $(id).querySelector('span') || $(id), me = counting[id] = {};
    let t = 0;
    const step = (dt) => {
      if (counting[id] !== me) { tasks.delete(step); return; }      // 途中で新しい数字が入った
      t += dt / 0.5;
      const u = 1 - Math.pow(1 - clamp01(t), 3);
      el.textContent = signed(t >= 1 ? to : Math.round(from + (to - from) * u));
      if (t >= 1) tasks.delete(step);
    };
    step(0);
    addTask(step);
  }

  /* ---- 操作に応える小さな動き。位置と透明度だけを動かし、画面の描き直しを起こさない ---- */
  function motion(el, frames, ms, easing) { if (!reduced.matches && el.animate) el.animate(frames, { duration: ms, easing: easing || 'cubic-bezier(.2,.8,.2,1)' }); }
  /** シェイク：受け付けられない入力を知らせる */
  function nudge(el) { motion(el, [0, -7, 6, -4, 2, 0].map((x) => ({ transform: `translateX(${x}px)` })), 320, 'ease-out'); }
  /** トースト：保存などの結果を短く知らせる */
  let toastTimer = 0;
  function toast(t, bad) {
    const el = $('toast'), ng = bad || !stored;
    el.textContent = stored || bad ? t : 'この端末に保存できませんでした。閉じると元に戻ります';
    el.classList.toggle('bad', ng);
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), ng ? 3200 : 1600);
  }
  /** スライドタブ：選択中の色を、押した項目まで滑らせる */
  function slideTo(box) {
    const b = [...box.children], i = b.findIndex((x) => x.getAttribute('aria-pressed') === 'true');
    box.style.setProperty('--n', b.length);
    box.style.setProperty('--i', Math.max(0, i));
  }
  /** 演出の文字が画面幅に収まる大きさ（--u 単位）。max は希望の大きさ */
  function fitSize(t, max) {
    const em = [...t].reduce((n, c) => n + (/[0-9+]/.test(c) ? 0.64 : c === ',' ? 0.32 : 1), 0);
    return Math.min(max, 94 / em);
  }

  /* ================================================================
   * 保存
   * ================================================================ */
  let lastRaw = null, stored = true, warned = false;      // lastRaw: 端末に入っているはずの内容（読み書きできたものだけ）
  function readDisk() {
    try { return localStorage.getItem(STORE_KEY); } catch (e) { return lastRaw; }
  }
  function parse(raw) {
    try { return K.tidy(L.sanitize(JSON.parse(raw))); } catch (e) { return L.newSave(); }
  }
  let save = parse(lastRaw = readDisk());
  let view = save.view;       // 'chain'・'rate'・'flip'。タブごとに持ち、別タブの切り替えには影響されない
  let page = save.page;       // 'book' は、ルーレットの上に「収支」を重ねているとき。view は変えないので、戻ると続きから遊べる
  function persist() {
    save.view = view;
    save.page = page;
    const raw = JSON.stringify(save);
    // 保存できない環境でもプレイは続ける。lastRaw を進めると、端末に残った古い記録を別タブの続きと取り違えて巻き戻る
    try { localStorage.setItem(STORE_KEY, raw); lastRaw = raw; stored = true; } catch (e) { stored = false; if (!warned) { warned = true; toast(''); } }
  }
  /** 別タブが先に進めていたら、その内容を採用する。採用したら true */
  function adoptDisk() {
    const raw = readDisk();
    if (raw === null || raw === lastRaw) return false;
    lastRaw = raw;
    save = parse(raw);
    return true;
  }

  /* ================================================================
   * 時計：すべての動きを1つの rAF ループで進める。
   * 画面が隠れている間は止まり、戻ると続きから再開する。
   * ================================================================ */
  const tasks = new Set();
  let rafId = 0, lastTs = 0;
  function wake() {
    if (!rafId) { lastTs = 0; rafId = requestAnimationFrame(frame); }
  }
  function frame(ts) {
    const dt = lastTs ? Math.min(0.1, (ts - lastTs) / 1000) : 0;
    lastTs = ts;
    for (const t of [...tasks]) if (tasks.has(t)) t(dt);
    const busy = FX.tick(dt, dt * warp());
    if (fast) retime();
    rafId = tasks.size || busy ? requestAnimationFrame(frame) : 0;
  }
  function addTask(fn) { tasks.add(fn); wake(); return fn; }

  /* ---- 高速再生 ----
   * 変えるのは「1コマで進める時間の量」だけ。回転の終点・回転数・抽選の結果には触れない。
   * 毎コマ warp() を読むので、途中で切り替えても位置は飛ばず、速さだけが変わる。保存はしない（再読込でオフに戻る） */
  let fast = false, pace = FAST.show;      // pace: いま動いている回転・演出を、高速のときに進める倍率
  let slow = false;      // 見せ場の間。高速中でも通常の速さにする（高速のオン・オフと、自動で進むことは変わらない）
  const warp = () => (fast && !slow && phase !== 'result' ? pace : 1);
  function setSlow(on) {
    slow = on;
    $('fast').classList.toggle('slow', on && fast);
    $('fast').querySelector('b').textContent = on && fast ? '見せ場' : '高速';
    retime();
  }
  /** CSS と motion の動きも同じ速さにする。くり返す動き（電球や点滅）は、ちらつかないように元の速さのまま */
  function retime() {
    if (!document.getAnimations) return;
    const r = warp();
    for (const m of document.getAnimations()) {
      const e = m.effect, el = e && e.target;
      if (m.playbackRate !== r && el && el.closest('#app, #fxText, #dim') && e.getComputedTiming().iterations !== Infinity) m.playbackRate = r;
    }
  }
  /** ボタンを SPIN の右の空きに重ねる。画面の揺れ（#app の transform）には影響されない */
  const fastBox = { x: 0, y: 0 };      // 演出の文字と盤を置くときに、ここへ重ならないようにする
  function placeFast() {
    const s = $('fastSlot'), app = $('app'), b = $('fast');
    fastBox.x = app.offsetLeft + s.offsetLeft; fastBox.y = app.offsetTop + s.offsetTop;
    Object.assign(b.style, { left: `${fastBox.x}px`, top: `${fastBox.y}px`, width: `${s.offsetWidth}px`, height: `${s.offsetHeight}px` });
  }
  function setFast(on) {
    fast = on;
    $('fast').setAttribute('aria-pressed', on);
    setSlow(slow);
    if (phase !== 'idle') return;      // 回転中と演出中は、速さだけが変わる
    if (!on) { if (!save.settings.auto && !staged()) stopAuto(); return; }
    // 待っているときは、その場で回し始める。レートは1回で終わるので、速さだけを変える
    if (view === 'rate' || covered() || flipStep()) return;
    readyAt = 0;
    startSpin();
  }

  /* ================================================================
   * 音（Web Audio で合成）
   * ================================================================ */
  const SFX = (() => {
    let ac = null, comp = null, master = null, bus = null, noiseBuf = null;
    /* 音量。0: なし、1: 小、2: 中、3: 大。どの音も同じ上限（CAP）に収めてから、最後に音量を掛ける */
    const VOLUME = [0, 0.45, 1, 1.8], CAP = 0.5, LINE = 0.8;
    const live = () => ac && ac.state === 'running' && save.settings.volume > 0;
    /** 回転音・決定音・当たりの音だけ、デザインに合わせて音色を変える（長さとタイミングは変えない）。v: skin.js の voice */
    let v = null;
    const voiced = (fn) => (...a) => { v = Skin.voice; try { fn(...a); } finally { v = null; } };
    /** 高速中は、音も演出と同じ割合で短くする（次のスピンに重ならないように） */
    const brief = (sec) => (fast ? Math.max(sec / warp(), Math.min(sec, 0.05)) : sec);

    function unlock() {
      if (!save.settings.volume) return;
      if (!ac) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        try { ac = new AC(); } catch (e) { return; }
        comp = ac.createDynamicsCompressor();
        const cap = ac.createWaveShaper(), knee = CAP * 0.7;      // knee までは元のまま、そこから CAP へなめらかに抑える
        cap.curve = Float32Array.from({ length: 2049 }, (_, i) => { const x = i / 1024 - 1, y = Math.abs(x); return Math.sign(x) * (y <= knee ? y : knee + (CAP - knee) * Math.tanh((y - knee) / (CAP - knee))); });
        master = ac.createGain();
        volume();
        comp.connect(cap); cap.connect(master); master.connect(ac.destination);
        newBus();
        noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
        const d = noiseBuf.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      }
      if (ac.state !== 'running') resume();
    }
    function resume() { if (ac) { const p = ac.resume(); if (p) p.catch(() => {}); } }
    function suspend() { if (ac) { const p = ac.suspend(); if (p) p.catch(() => {}); } }
    function newBus() { bus = ac.createGain(); bus.gain.value = LINE; bus.connect(comp); sounding = burst = -1; eased = false; }
    /** 設定の音量に合わせる */
    function volume() { if (master) { if (ac.currentTime) master.gain.setTargetAtTime(VOLUME[save.settings.volume], ac.currentTime, 0.02); else master.gain.value = VOLUME[save.settings.volume]; } }
    /* 無音のあとに鳴る強い音は、半分の大きさから 0.16 秒かけて元の大きさにする（急に最大の音にしない）。
     * sounding: 鳴っている音が終わる時刻、burst: 無音のあと最初に鳴り始めた時刻、eased: その場面で抑えたか */
    let sounding = -1, burst = -1, eased = false;
    function easeIn(vol, t, len) {
      if (t > sounding + 0.2) { burst = t; eased = false; }
      if (vol >= 0.45 && !eased && t <= burst + 0.05) {
        eased = true;
        bus.gain.cancelScheduledValues(t);
        bus.gain.setValueAtTime(LINE * 0.5, t);
        bus.gain.linearRampToValueAtTime(LINE, t + 0.16);
      }
      sounding = Math.max(sounding, t + len);
    }

    /** 鳴っている音をすべて切り、無音にする */
    function silence() {
      if (!ac) return;
      const old = bus, t = ac.currentTime;
      old.gain.setValueAtTime(old.gain.value, t);
      old.gain.linearRampToValueAtTime(0, t + 0.03);
      setTimeout(() => old.disconnect(), 80);
      newBus();
    }
    function env(vol, at, dur, attack) {
      const g = ac.createGain(), t = ac.currentTime + at;
      easeIn(vol, t, dur);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(vol, t + attack);
      g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(dur, attack + 0.01));
      g.connect(bus);
      return g;
    }
    function tone(f, dur, o) {
      if (!live()) return;
      o = Object.assign({ type: 'sine', vol: 0.3, at: 0, attack: 0.005 }, o);
      if (fast) { dur = brief(dur); o.at /= warp(); o.attack /= warp(); }
      const play = (type, k, vol, len) => {
        const t = ac.currentTime + o.at, osc = ac.createOscillator();
        osc.type = type;
        osc.frequency.setValueAtTime(f * k, t);
        if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to * k, t + dur);
        osc.connect(env(vol, o.at, len, o.attack));
        osc.start(t); osc.stop(t + len + 0.05);
      };
      if (!v) { play(o.type, 1, o.vol, dur); return; }
      const [type, k] = v.wave[o.type];
      play(type, v.pitch, o.vol * k, dur);
      if (o.vol > 0.06) play(v.over[0], v.pitch * v.over[1], o.vol * v.over[2], dur * v.over[3]);      // 重ねる倍音
    }
    function noise(dur, o) {
      if (!live()) return;
      o = Object.assign({ type: 'bandpass', f: 1000, q: 1, vol: 0.3, at: 0, attack: 0.004 }, o);
      if (fast) { dur = brief(dur); o.at /= warp(); o.attack /= warp(); }
      const t = ac.currentTime + o.at, src = ac.createBufferSource(), fl = ac.createBiquadFilter();
      src.buffer = noiseBuf;
      const k = v ? v.air : 1;
      fl.type = o.type; fl.Q.value = o.q;
      fl.frequency.setValueAtTime(o.f * k, t);
      if (o.to) fl.frequency.exponentialRampToValueAtTime(o.to * k, t + dur);
      src.connect(fl); fl.connect(env(o.vol, o.at, dur, o.attack));
      src.start(t, Math.random()); src.stop(t + dur + 0.05);
    }
    const semi = (n) => 392 * Math.pow(2, n / 12);
    const chord = (notes, dur, o) => notes.forEach((n, i) => tone(semi(n), dur, Object.assign({}, o, { at: (o.at || 0) + i * (o.gap || 0) })));

    function ready(fn) {
      if (live()) { fn(); return; }
      if (!ac || !save.settings.volume) return;
      const born = performance.now(), p = ac.resume();
      if (p) p.then(() => { if (live() && performance.now() - born < 400) fn(); }).catch(() => {});
    }

    const kit = {
      unlock, silence, resume, suspend, volume,
      /** 音量を選んだときの見本 */
      sample() { ready(voiced(() => { chord([7, 12, 19], 0.4, { type: 'triangle', vol: 0.24, gap: 0.07 }); tone(110, 0.3, { to: 60, vol: 0.4 }); })); },
      /* 予告の音。青は小さな2音、緑は明るく上がる4音、赤は低い打撃と緊張した和音、虹は鐘の呼びかけ（ほかの場面では使わない） */
      omen(k) {
        if (k === 'blue') { tone(semi(12), 0.3, { vol: 0.13 }); tone(semi(19), 0.42, { vol: 0.11, at: 0.08 }); } else if (k === 'green') chord([7, 11, 14, 19], 0.34, { type: 'triangle', vol: 0.19, gap: 0.06 });
        else if (k === 'red') {
          for (const at of [0, 0.19]) { tone(118, 0.34, { to: 48, vol: 0.6, at }); noise(0.16, { type: 'lowpass', f: 1500, to: 200, vol: 0.3, at }); }
          chord([0, 3, 6, 12], 0.75, { type: 'sawtooth', vol: 0.06, at: 0.2 }); tone(semi(18), 0.6, { type: 'triangle', to: semi(24), vol: 0.13, at: 0.22 });
        } else {
          [24, 31, 26, 36].forEach((n, i) => { tone(semi(n), 0.95, { vol: 0.15, at: i * 0.13, attack: 0.008 }); tone(semi(n) * 2.41, 0.4, { vol: 0.045, at: i * 0.13 }); });
          chord([0, 7, 14, 19], 1.5, { type: 'triangle', vol: 0.11, attack: 0.35 }); noise(0.9, { type: 'highpass', f: 5200, vol: 0.05, attack: 0.5 });
        }
      },
      tick(slow) { noise(0.03, { type: 'highpass', f: 2600, vol: 0.22 + slow * 0.2 }); tone(1500, 0.035, { type: 'square', to: 700, vol: 0.07 + slow * 0.09 }); },
      // 最初のタップでは、音の有効化が終わるのを待ってから鳴らす
      start() { ready(voiced(() => { noise(0.7, { f: 300, to: 2600, q: 0.8, vol: 0.28, attack: 0.15 }); tone(150, 0.4, { type: 'triangle', to: 420, vol: 0.2 }); })); },
      tension(d) { tone(49, d, { to: 65, vol: 0.34, attack: d * 0.8 }); tone(98, d, { type: 'triangle', to: 131, vol: 0.09, attack: d * 0.85 }); noise(d, { f: 500, to: 1500, q: 0.7, vol: 0.05, attack: d * 0.9 }); },
      // 釘に当たる音、皿を転がる音、確定告知だけの音
      pin(i) { tone(2300 + i * 260, 0.16, { vol: 0.16 }); tone(3650 + i * 310, 0.09, { type: 'triangle', vol: 0.09 }); noise(0.02, { type: 'highpass', f: 5000, vol: 0.14 }); },
      roll(u) { noise(0.05, { f: 900 - u * 350, q: 2.5, vol: 0.16 }); tone(330 - u * 90, 0.05, { type: 'triangle', vol: 0.06 }); },
      premium() { [0, 7, 12, 16, 19, 24, 28, 31].forEach((n, i) => { tone(semi(n), 0.5, { type: 'triangle', vol: 0.2, at: i * 0.06 }); tone(semi(n + 12), 0.8, { vol: 0.07, at: i * 0.06 + 0.02 }); }); chord([12, 19, 24, 28], 1.4, { type: 'sawtooth', vol: 0.06, at: 0.5 }); tone(55, 1.2, { to: 40, vol: 0.5 }); },
      riser(d) { tone(38, d, { type: 'sawtooth', to: 150, vol: 0.32, attack: d * 0.85 }); tone(57, d, { to: 230, vol: 0.35, attack: d * 0.85 }); noise(d, { f: 160, to: 2200, vol: 0.2, attack: d * 0.9 }); },
      impact(p) { tone(170, 0.9, { to: 30, vol: 0.75 * p }); tone(90, 0.5, { type: 'triangle', to: 40, vol: 0.4 * p }); noise(0.6, { type: 'lowpass', f: 2400, to: 120, vol: 0.55 * p }); },
      heart(p) { for (const [at, v] of [[0, 1], [0.17, 0.7]]) { tone(72, 0.17, { to: 38, vol: 0.95 * v * (p || 1), at }); tone(140, 0.05, { to: 70, vol: 0.2 * v, at }); } },
      crack() { for (let i = 0; i < 5; i++) noise(0.04, { type: 'highpass', f: rnd(1800, 5200), vol: rnd(0.15, 0.4), at: rnd(0, 0.16) }); tone(420, 0.06, { type: 'square', to: 120, vol: 0.12 }); },
      shatter() { noise(0.55, { type: 'highpass', f: 3000, vol: 0.5 }); for (let i = 0; i < 12; i++) tone(rnd(1900, 6200), rnd(0.12, 0.45), { vol: rnd(0.03, 0.09), at: rnd(0, 0.35) }); },
      flip(i) { tone(520 * Math.pow(2, i / 12), 0.07, { type: 'triangle', vol: 0.2 }); noise(0.03, { f: 2200, vol: 0.12 }); },
      // 連チャン数に応じて音程が上がる
      chain(n) { const b = n * 2; chord([b, b + 4, b + 7, b + 12, b + 16], 0.32, { type: 'triangle', vol: 0.24, gap: 0.055 }); chord([b + 12, b + 24], 0.7, { vol: 0.09, at: 0.26 }); },
      fanfare(b) { chord([b, b + 5, b + 9, b + 12], 0.22, { type: 'sawtooth', vol: 0.09, gap: 0.09 }); chord([b + 2, b + 6, b + 9, b + 14], 1.1, { type: 'sawtooth', vol: 0.075, at: 0.42 }); chord([b + 14, b + 21], 1.3, { vol: 0.1, at: 0.42 }); },
      shimmer() { for (let i = 0; i < 18; i++) tone(semi([0, 4, 7, 11, 14, 19][i % 6] + 12 * ((i / 6) | 0)), 0.9, { vol: 0.07, at: i * 0.05, attack: 0.02 }); },
      fire() { noise(0.9, { f: 220, to: 900, q: 0.6, vol: 0.55, attack: 0.12 }); noise(0.5, { type: 'highpass', f: 3500, vol: 0.08, at: 0.1 }); },
      thunder() { noise(0.08, { type: 'highpass', f: 1800, vol: 0.55 }); noise(1.0, { type: 'lowpass', f: 900, to: 70, vol: 0.75, at: 0.03 }); },
      down() { tone(520, 0.8, { type: 'triangle', to: 90, vol: 0.28 }); noise(0.6, { f: 1500, to: 200, vol: 0.12 }); },
      win(p) { chord([0, 4, 7, 12, 16, 19].slice(0, 4 + Math.min(2, p)), 0.4, { type: 'triangle', vol: 0.22, gap: 0.075 }); chord([12, 16, 19], 0.9 + p * 0.1, { vol: 0.1, at: 0.45 }); },
      // フリップ：硬貨、盾、受け止める音。drive は獲得予定の段階が上がるほど厚くなる、回転中の音（結果とは関係なく一定の間隔で鳴る）
      coin(i) { tone(1750 + (i % 6) * 130, 0.16, { type: 'triangle', vol: 0.15 }); tone(2900 + (i % 6) * 170, 0.1, { vol: 0.08 }); noise(0.02, { type: 'highpass', f: 5200, vol: 0.1 }); },
      shield() { chord([0, 7, 12, 19], 0.9, { type: 'triangle', vol: 0.17, gap: 0.05 }); tone(semi(31), 1.1, { vol: 0.08, at: 0.16 }); noise(0.25, { type: 'highpass', f: 4200, vol: 0.12 }); },
      guard() { tone(880, 0.5, { type: 'square', to: 830, vol: 0.1 }); tone(1480, 0.7, { type: 'triangle', to: 1440, vol: 0.2 }); tone(2210, 0.5, { vol: 0.12 }); noise(0.12, { type: 'highpass', f: 2600, vol: 0.4 }); },
      drive(level, k) {
        tone(level > 2 ? 82 : 70, 0.2, { to: 42, vol: 0.3 + level * 0.1 });
        if (level > 1) tone(semi([-12, -5, 0, -5][k % 4]), 0.16, { type: 'triangle', vol: 0.11 });
        if (level > 2) tone(semi([12, 16, 19, 24][k % 4]), 0.14, { type: 'triangle', vol: 0.08, at: 0.05 });
      },
      // ステージ：回転中に流れる音。kind で音色を変え、連チャン n が増えるほど高くする。k は何拍目か
      groove(kind, n, k) {
        const up = Math.min(14, n), i = k % 8, p = 1 + up * 0.03;
        if (kind === 'hot' || kind === 'hot2') {      // 激アツ：太鼓。超激アツは、裏拍と金管が加わる
          const big = kind === 'hot2', drum = (at, v) => { tone(150 * Math.pow(2, up / 30), 0.2, { to: 52, vol: 0.42 * v, at }); noise(0.05, { type: 'lowpass', f: 900, to: 200, vol: 0.18 * v, at }); };
          drum(0, i === 0 || i === 3 || i === 6 ? 1 : 0.45); if (big && k % 2) drum(0.125, 0.6);
          tone(semi([0, 0, 7, 5, 0, 10, 7, 5][i] + (big ? 2 : -5) + up), 0.17, { type: 'sawtooth', vol: 0.055 * p });
          if (big && k % 4 === 0) chord([2, 9, 14].map((x) => x + up), 0.3, { type: 'sawtooth', vol: 0.04 * p });
        } else if (kind === 'super') {
          tone(semi([0, 4, 7, 12, 16, 19, 16, 12][i] + up), 0.24, { type: 'triangle', vol: 0.13 * p }); tone(semi([12, 16, 19, 24][k % 4] + up), 0.3, { vol: 0.05 * p, at: 0.07 });
          if (k % 2 === 0) tone(98 * Math.pow(2, up / 24), 0.22, { to: 62, vol: 0.34 });
        } else {
          tone(semi([-12, -9, -5, 0, 3, 0, -5, -9][i] + up), 0.2, { type: 'triangle', vol: 0.15 * p });
          if (k % 2 === 0) tone(78 * Math.pow(2, up / 24), 0.22, { to: 48, vol: 0.32 });
        }
      },
      /** 復活ストック：ガラスの鈴のような音 */
      stock() { chord([12, 19, 24, 31], 0.7, { vol: 0.13, gap: 0.05, attack: 0.008 }); tone(semi(36), 0.9, { vol: 0.05, at: 0.2 }); noise(0.3, { type: 'highpass', f: 5600, vol: 0.06, attack: 0.06 }); },
      /** 激アツのハズレ：ランプが1つ消える */
      miss() { tone(330, 0.13, { type: 'triangle', to: 150, vol: 0.17 }); noise(0.05, { type: 'lowpass', f: 700, vol: 0.14 }); },
      count(u) { tone(900 + u * 900, 0.03, { type: 'square', vol: 0.04 }); },
      lose(p) { tone(233, 1.1, { type: 'sawtooth', to: 55, vol: 0.2 + p * 0.02 }); tone(247, 1.1, { type: 'sawtooth', to: 52, vol: 0.16 }); tone(60, 1.3, { to: 28, vol: 0.6 }); },
    };
    for (const k of ['tick', 'chain', 'fanfare', 'shimmer', 'win', 'premium', 'coin', 'shield', 'omen', 'groove', 'stock']) kit[k] = voiced(kit[k]);
    return kit;
  })();

  function vibrate(pattern) {
    if (!save.settings.vibrate || !navigator.vibrate) return;
    if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return;   // 未操作では許可されない
    if (fast && pattern) pattern = [].concat(pattern).map((ms) => Math.max(8, Math.round(ms / warp())));
    try { navigator.vibrate(pattern); } catch (e) { /* 非対応端末では何もしない */ }
  }

  /* ================================================================
   * ルーレット盤
   * ================================================================ */
  const CELLS = {
    stop:    { label: 'STOP', size: 31, fill: 'cStop', ink: '#fff', edge: '#00381d' },
    x:       { label: '×2', size: 50, fill: 'cDouble', ink: '#3a1d00', edge: '#ffeeb0' },
    kakuhen: { label: '確変?!', lines: ['確変', '?!'], size: 40, fill: 'cKaku', ink: '#fff', edge: '#2c0060' },
    super:   { label: '超確変', size: 31, fill: 'cSuper', ink: '#fff', edge: '#170a30' },
    reverse: { label: '逆払い', size: 30, fill: 'cRev', ink: '#fff', edge: '#4c0008' },
    zero:    { label: '×0', size: 46, fill: 'cZero', ink: '#fff', edge: '#10172a' },
    double:  { label: 'ダブル', size: 31, fill: 'cTwice', ink: '#fff', edge: '#5a1400' },
    revive:  { label: '復活＋1', size: 27, fill: 'cRevive', ink: '#fff', edge: '#56002f' },
  };
  /** 項目の見た目。×N は同じ金色で、数字だけ変える */
  const cellOf = (k) => CELLS[k] || Object.assign({}, CELLS.x, { label: `×${k[1]}` });
  /* 復活ストックの印（不死鳥の炎）。盾とは形も色も変える */
  const GEM = '<svg viewBox="0 0 40 46" aria-hidden="true"><path class="o" d="M22 1C24 10 36 15 36 29C36 39 29 45 20 45C11 45 4 39 4 29C4 21 9 17 12 10C13.500 15 15.500 17.500 18 18C21 13 20 7 22 1Z"/><path class="i" d="M20.500 23C23 28 28 30 28 36C28 40.500 24.500 43 20 43C15.500 43 12 40.500 12 36C12 31 17.500 28.500 20.500 23Z"/></svg>';
  $('stock').innerHTML = `<span>復活</span>${GEM.repeat(L.CONFIG.stock.max)}`;
  const itemName = (k) => (k === 'zero' ? '×0（帳消し）' : cellOf(k).label);
  // レートの金額は、低い順に青→緑→金→橙。最高額だけ虹色
  const RATE_COLORS = [['#0c2350', '#2458b8', '#5f95ee'], ['#07384a', '#1286ab', '#4cc4e4'], ['#053f36', '#0f9478', '#44d3b2'],
    ['#2c4205', '#6c9a16', '#aed84d'], ['#6d4500', '#d9971a', '#ffd257'], ['#6b2200', '#df5a14', '#ff9a4d']];
  const RATE_RAINBOW = 'linear-gradient(90deg, #ff4d79, #ffe95c, #4fe38a, #48c4ff, #f56bf0)';
  const rateTier = (i, n) => (i === n - 1 ? -1 : Math.min(5, Math.floor((i / Math.max(1, n - 1)) * 6)));
  function rateFace(values, i) {
    const t = rateTier(i, values.length), label = fmt(values[i]);
    return { label, em: [...label].reduce((n, c) => n + (c === ',' ? 0.32 : 0.62), 0), fill: t < 0 ? 'cSuper' : `cRate${t}`, ink: '#fff', edge: '#0a1024' };
  }

  // フリップのマス。足すマスは値が大きいほど明るい色
  const FLIP_FACE = { miss: ['cZero', '#dfe6fa'], stop: ['cStop', '#fff', '#00381d'], lose: ['cLose'], reverse: ['cRev', '#fff', '#4c0008'], shield: ['cShield', '#04243f', '#e6f6ff'], hot: ['cHot', '#fff', '#5a1000'] };
  function flipColor(k) {
    const n = Number(k.slice(1));
    if (FLIP_FACE[k]) return FLIP_FACE[k];
    if (k[0] === '+') return [`cRate${n < 3 ? n - 1 : n < 5 ? 2 : n < 15 ? 3 : 4}`];
    return k[0] !== 'x' ? ['cZero'] : n === 2 ? ['cDouble', '#3a1d00', '#ffeeb0'] : n < 5 ? ['cRate5'] : ['cSuper'];
  }
  const FLIP_WORD = { miss: 'ハズレ', stop: 'STOP', lose: '没収', reverse: '逆払い', shield: '盾', hot: '激アツ' };
  const SHIELD_D = 'M20 3 36 8.500v13.500c0 10-6.500 17-16 21-9.500-4-16-11-16-21V8.500Z';
  /** マス k の文字。足す・引くは、基準ポイントを掛けた実際の点数で書く */
  const flipText = (k, base) => FLIP_WORD[k] || (k[0] === '+' ? `+${fmt(k.slice(1) * base)}` : k[0] === '-' ? `−${fmt(k.slice(1) * base)}` : `${k[0] === 'x' ? '×' : '÷'}${k.slice(1)}`);
  function flipFace(k, base, shield) {
    const c = L.flipCell(k, shield), label = flipText(c, base), [fill, ink, edge] = flipColor(k);
    return { label, slim: true, em: [...label].reduce((n, x) => n + (x === ',' ? 0.32 : /[0-9+]/.test(x) ? 0.62 : 1), 0), fill, ink: ink || '#fff', edge: edge || '#0a1024', guard: shield && (k === 'lose' || k === 'reverse') };      // guard：盾で防げるマスの印
  }

  /** 先頭以外の一番広いマスを割って n 枚にする（先頭を割ると、盤の向きの基準がずれるため） */
  function splitTo(t, n) {
    const cells = t.cells.slice(), w = t.w.slice();
    while (cells.length < n) {
      let i = 1;
      for (let j = 2; j < w.length; j++) if (w[j] > w[i]) i = j;
      const half = Math.floor(w[i] / 2);
      cells.splice(i, 0, cells[i]); w.splice(i, 1, half, w[i] - half);
    }
    return { cells, w };
  }

  const wheel = (() => {
    const box = $('wheel');
    let key = '', rot = 0, flips = [], cells = [], weights = [];
    // 当たりマスの強調は、盤に重ねた2枚（ほかを暗くする・当たりを光らせる）の透明度だけで行い、盤は描き直さない
    const cover = ['shade', 'lit'].map((name) => {
      const el = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      el.setAttribute('viewBox', '-200 -200 400 400'); el.setAttribute('class', name); el.setAttribute('aria-hidden', 'true');
      return el;
    });

    /** 半角 half（度）の扇形 */
    function sector(half) {
      const a = (half * Math.PI) / 180, r = 196, x = Math.sin(a) * r, y = -Math.cos(a) * r;
      return `M0 0L${-x} ${y}A${r} ${r} 0 ${half > 90 ? 1 : 0} 1 ${x} ${y}Z`;
    }
    /** マスの幅に合わせて文字を縮め、細いマスでは縦書きにする */
    function label(c, half) {
      const chord = (y) => 2 * y * Math.tan((Math.min(half, 60) * Math.PI) / 180);
      if (c.slim) {       // 細いマスが多い盤：縁に寄せて、横書きと外向きのうち大きく入るほうを使う
        // 文字の見た目の高さ（数字は全角より低い）と縁取りの分だけを、内側の端の幅に収める。縁いっぱいまで外へ寄せて、できるだけ大きくする
        const tan = Math.tan((Math.min(half, 60) * Math.PI) / 180), tall = /[^0-9+,×÷−]/.test(c.label) ? 1 : 0.82, across = Math.min(40, (chord(140) * 0.84) / c.em), along = Math.min(36, (2 * tan * 187) / (tall * 1.02 + 2 * tan * c.em), 138 / c.em);
        const at = (size, y) => `y="${y}" font-size="${size}" fill="${c.ink}" stroke="${c.edge}" stroke-width="${Math.min(6, size * (half < 5 ? 0.15 : 0.2))}"`;
        const in0 = across >= along ? 140 - across * 0.2 : 187 - c.em * along, s = Math.min(30, chord(in0 - 20) * 0.86) / 40, up = in0 - 8 - s * 23;      // 文字の内側の空き。狭すぎるマスには印を出さない
        const mark = c.guard && s > 0.16 && up > 48 ? `<path transform="translate(0 ${-up}) scale(${s}) translate(-20 -23)" d="${SHIELD_D}" fill="url(#cGuard)" stroke="#fff" stroke-width="4"/>` : '';
        return (across >= along ? `<text ${at(across, -140)}>${c.label}</text>` : `<text transform="rotate(-90)" x="${187 - (c.em * along) / 2}" ${at(along, along * 0.36)}>${c.label}</text>`) + mark;
      }
      if (c.em) {       // 金額：横書きと、中心から外へ向かう向きの、大きく入るほうを使う
        const across = Math.min(36, (chord(136) * 0.84) / c.em), along = Math.min(34, chord(112) * 0.8, 112 / c.em);
        const at = (size, y) => `y="${y}" font-size="${size}" fill="${c.ink}" stroke="${c.edge}" stroke-width="${Math.min(6, size * 0.2)}"`;
        return across >= along ? `<text ${at(across, -136)}>${c.label}</text>` : along < 4 ? '' : `<text transform="rotate(-90)" x="125" ${at(along, along * 0.36)}>${c.label}</text>`;
      }
      const k = Math.min(1, chord(134) / 105), t = c.lines ? [...c.lines[0], c.lines[1]] : [...c.label];      // 縦書きでは「?!」を1文字ぶんにまとめる
      const attr = (size) => `font-size="${size}" fill="${c.ink}" stroke="${c.edge}" stroke-width="${Math.min(6, size * 0.2)}"`;
      if (c.lines) {      //「確変?!」は改行せず1行で。収まらない細いマスだけ縦書き
        const one = Math.min(c.size, (chord(150) * 0.88) / 3.1);
        if (one >= 19) return `<text y="-148" ${attr(one)}>${c.label}</text>`;
      }
      if (k >= 0.66 && !c.lines) return `<text y="-134" ${attr(c.size * k)}>${c.label}</text>`;
      if (/^×\d$/.test(c.label)) return label(Object.assign({}, c, { slim: true, em: 1.62 }), half);      // 細い「×2」「×0」は、縦に積まずに外向きへ寝かせて大きくする
      const size = Math.min(27, chord(118) * 0.92);
      return `<text ${attr(size)}>${t.map((ch, i) => `<tspan x="0" y="${-172 + size * 0.85 + i * size * 1.02}">${ch}</tspan>`).join('')}</text>`;
    }
    function face(type, half) {
      const c = typeof type === 'object' ? type : cellOf(type), d = sector(half);
      return `<path d="${d}" fill="url(#${c.fill})" stroke="var(--cell-line)" stroke-width="3"/>`
        + `<path d="${d}" fill="none" stroke="var(--cell-hi)" stroke-opacity=".75" stroke-width="1"/>`
        + label(c, half);
    }
    const geo = (i) => L.cellGeo(i, weights);
    const COLORS = {
      cStop: ['#04542b', '#0ea75c', '#2fd483'], cDouble: ['#a86100', '#f7b51d', '#ffe06a'], cKaku: ['#3a0a80', '#8f2fea', '#c783ff'], cZero: ['#1a2238', '#56627f', '#9aa7c6'],
      cRev: ['#5c0410', '#d3152f', '#ff5367'], cLose: ['#07080e', '#23263a', '#4b5070'], cShield: ['#0b4f86', '#56b4f2', '#d3f0ff'], cTwice: ['#7a1a00', '#f2600c', '#ffc04a'], cRevive: ['#6b003c', '#e8277f', '#ff93c4'], cHot: ['#6d0a00', '#f2480c', '#ffc42e'],
    };
    RATE_COLORS.forEach((c, i) => { COLORS[`cRate${i}`] = c; });
    /** マスの色を、暗い地の上で読める明るさまで白に寄せる */
    function bright(c) {
      let v = [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)), hex = c;
      for (let i = 0; i < 20 && Skin.contrast(hex, '#080b18') < 7.5; i++) { v = v.map((x) => x + (255 - x) * 0.08); hex = `#${v.map((x) => Math.round(x).toString(16).padStart(2, '0')).join('')}`; }
      return hex;
    }
    const grad = (id, stops) => `<radialGradient id="${id}" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="196">${stops.map((s, i) => `<stop offset="${s[0]}" stop-color="${s[1]}"/>`).join('')}</radialGradient>`;
    const DEFS = '<defs>'
      + Object.keys(COLORS).map((k) => grad(k, COLORS[k].map((c, i) => [[0.2, k === 'cDouble' || k === 'cHot' ? 0.65 : 0.7, 1][i], c]))).join('')
      + '<linearGradient id="cGuard" x2="0" y2="1"><stop stop-color="#8fd6ff"/><stop offset="1" stop-color="#1a78c9"/></linearGradient>'
      + '<linearGradient id="cSuper" gradientUnits="userSpaceOnUse" x1="-75" x2="75" y1="0" y2="0">'
      + ['#ff3b6b', '#ff9a2e', '#ffe23d', '#39d97c', '#35b6ff', '#8b62ff', '#f55be4'].map((c, i) => `<stop offset="${i / 6}" stop-color="${c}"/>`).join('')
      + '</linearGradient></defs>';

    /** ゲーム g の配分を表示する。k を渡すと、g のモードではなくその盤面にする */
    function show(g, k) {
      const name = k || L.wheelKey(g), t = L.tableOf(g, name);
      mount(name + t.cells + t.w, t.cells, t.w);
    }
    /** レート決定ルーレットの盤面 t を表示する */
    function showRate(t) {
      mount(['rate', t.values, t.slices, t.w].join(), t.slices.map((i) => rateFace(t.values, i)), t.w);
    }
    /** フリップの盤 name を表示する。盾を持っているときは、盾のマスが別の効果に変わり、防げるマスに印が付く。激アツステージでは盾を使わない */
    function showFlip(g, name) {
      const t = L.flipTable(g, name), { base } = g, shield = g.shield && !L.isStage(name || g.wheel);
      mount(['flip', name || g.wheel, base, shield, t.cells, t.w].join(), t.cells.map((k) => flipFace(k, base, shield)), t.w);
    }
    function mount(sig, list, w) {
      if (key !== sig) {
        key = sig;
        cells = list.slice();
        weights = w.slice();
        box.innerHTML = `<svg viewBox="-200 -200 400 400" role="img" aria-label="ルーレット">${DEFS}`
          + cells.map((c, i) => `<g class="cell" data-c="${c.label || c}" transform="rotate(${geo(i).center})"><g class="flip">${face(c, geo(i).width / 2)}</g></g>`).join('')
          + '</svg>';
        flips = [...box.querySelectorAll('.flip')];
        box.append(...cover);
      }
      flips.forEach((f) => { f.removeAttribute('transform'); f.style.opacity = ''; });
      unfocus();
    }
    /** 裏返し演出の間だけ、マスの幅をなめらかに変える */
    function layout(w) {
      weights = w; key = '';
      flips.forEach((f, i) => {
        const g = geo(i);
        f.parentNode.setAttribute('transform', `rotate(${g.center})`);
        f.innerHTML = face(cells[i], g.width / 2);
      });
    }
    function set(r) { rot = r; box.style.transform = `rotate(${r}deg)`; }
    function unfocus() { box.classList.remove('focus'); }

    return {
      show, showRate, showFlip, set, unfocus, layout, geo,
      /** マスを n 枚まで増やす。見た目の位置は変えず、広いマスを同じ項目の2枚に割る */
      grow(n) { if (cells.length < n) { const t = splitTo({ cells, w: weights }, n); mount('', t.cells, t.w); } },
      get rot() { return rot; },
      get cells() { return cells; },
      /** 各マスの名前と、暗い地に書くときの色（虹色のマスは null） */
      /** 札の背景。マスと同じ色にする */
      paint: (fill) => (fill === 'cSuper' ? 'linear-gradient(90deg, #d6336c, #a8730c, #12824a, #1f66c8, #8a35c9)' : `linear-gradient(180deg, ${COLORS[fill][fill === 'cDouble' ? 2 : 1]}, ${COLORS[fill][fill === 'cDouble' ? 1 : 0]})`),
      names: () => cells.map((c) => { const f = typeof c === 'object' ? c : cellOf(c); return { label: f.label, color: f.fill === 'cSuper' ? null : bright(COLORS[f.fill][2]) }; }),
      get weights() { return weights; },
      focus(i) {
        const g = geo(i);
        [[180, 180 - g.width / 2], [0, g.width / 2]].forEach(([turn, half], k) => { cover[k].innerHTML = `<path transform="rotate(${g.center + turn})" d="${sector(half)}"/>`; });
        box.classList.add('focus');
      },
      hide(i) { flips[i].style.opacity = '0'; },
      scale(i, s) { flips[i].setAttribute('transform', `scale(${s} 1)`); },
      swap(i, type) {
        cells[i] = type; key = '';            // 裏返し中は配分名なし。show() で必ず正しい盤面に揃う
        flips[i].innerHTML = face(type, geo(i).width / 2);
        flips[i].style.opacity = '';
        flips[i].parentNode.dataset.c = type;
      },
      center() { const r = $('frame').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, r: r.width / 2 }; },
    };
  })();
  // 電球は1つおきに2枚へ分け、点滅は枚ごとの透明度だけで行う（描き直しが起きない）
  document.querySelectorAll('.bulbs').forEach((el, k) => {
    el.innerHTML = Array.from({ length: 16 }, (_, i) => {
      const a = ((i * 2 + k) / 32) * Math.PI * 2;
      return `<circle cx="${Math.sin(a) * 187}" cy="${-Math.cos(a) * 187}" r="4.2"/>`;
    }).join('');
  });

  /* ---- 回転中の予告と、止まる直前のマスの名前 ----
   * どちらも見せるだけ。停止位置・回転の速さには触れない */
  const omen = {
    show(k) {
      $('omenWord').textContent = OMEN.word[k];
      document.body.dataset.omen = k;
      SFX.omen(k); vibrate(OMEN.buzz[k]);
      if (OMEN.word[k]) motion($('omenWord'), [{ transform: 'translateX(-50%) scale(2.1)', opacity: 0 }, { transform: 'translateX(-50%) scale(.94)', opacity: 1, offset: 0.7 }, { transform: 'translateX(-50%)' }], 300, 'ease-out');
      $('live').textContent = `予告 ${OMEN.name[k]}${OMEN.word[k] ? ` ${OMEN.word[k]}` : ''}`;
    },
    clear() { delete document.body.dataset.omen; },
  };
  const call = {
    /** 置き場所：縦画面は数字の段から針の先まで、横画面は数字の段 */
    place() {
      const el = $('call'), s = document.querySelector(`.hud.${view}-only .stats`).getBoundingClientRect(), a = $('app').getBoundingClientRect(), f = $('frame').getBoundingClientRect(), side = s.left >= f.right;
      const low = side ? $('spin').getBoundingClientRect().top - 8 : f.top + f.height / 2 - f.width * 0.598;
      this.w = s.width; this.h = Math.max(40, Math.min(side ? 110 : 120, low - s.top));
      Object.assign(el.style, { left: `${s.left - a.left}px`, top: `${s.top - a.top}px`, width: `${this.w}px`, height: `${this.h}px` });
    },
    open(x) { this.on = true; $('call').classList.remove('out'); this.place(); this.set(x); document.body.classList.add('calling'); },
    set(x) {
      if (!this.on) return;
      this.now = x;
      const el = $('call'), b = el.firstElementChild, em = [...x.label].reduce((n, c) => n + (/[0-9+]/.test(c) ? 0.64 : c === ',' ? 0.32 : /[A-Z]/.test(c) ? 0.76 : 1.02), 0);
      b.innerHTML = `<span>${x.label}</span>`;
      b.style.fontSize = `${Math.min((this.h - 12) * 0.82, (this.w - 44) / em).toFixed(1)}px`;
      el.classList.toggle('many', !x.color);
      b.style.setProperty('--c', x.color || '#fff');
    },
    /** 止まった：名前を一度大きくして、演出の文字と入れ替わる */
    stop() {
      if (!this.on) return;
      motion($('call').firstElementChild, [{ transform: 'none' }, { transform: 'scale(1.16)', offset: 0.45 }, { transform: 'none' }], 280, 'ease-out');
      let t = 0;
      const wait = addTask((dt) => { t += dt * warp(); if (t >= 0.5 || !this.on) { tasks.delete(wait); this.close(); } });
    },
    /** 名前が消えてから、下の数字を戻す（重なって見えないように） */
    close() {
      if (!this.on) return;
      this.on = false;
      $('call').classList.add('out');
      let t = 0;
      const wait = addTask((dt) => { t += dt; if (this.on) tasks.delete(wait); else if (t >= 0.1) { tasks.delete(wait); document.body.classList.remove('calling'); } });
    },
  };

  /** 超確変の回る虹。256px の絵を拡大して回すので、大きな面を持たずに済む */
  function paintSuper() {
    const cx = $('bgSuper').getContext('2d'), n = 360;
    const cs = [...TINT.superBg, TINT.superBg[0]].map((c) => [1, 3, 5].map((i) => parseInt(c.substr(i, 2), 16)));
    cx.setTransform(1, 0, 0, 1, 128, 128); cx.clearRect(-128, -128, 256, 256);
    for (let i = 0; i < n; i++) {
      const u = (i / n) * 7, k = Math.floor(u), c = cs[k].map((v, j) => Math.round(v + (cs[k + 1][j] - v) * (u - k)));
      const a = (i / n) * 6.2832 - 1.5708, b = a + 0.035;      // 少し重ねて継ぎ目を消す
      cx.fillStyle = `rgb(${c})`;
      cx.beginPath(); cx.moveTo(0, 0); cx.lineTo(Math.cos(a) * 190, Math.sin(a) * 190); cx.lineTo(Math.cos(b) * 190, Math.sin(b) * 190); cx.fill();
    }
    const g = cx.createRadialGradient(0, 0, 0, 0, 0, 108);
    const veil = Skin.light ? '255,255,255' : '5,5,16';
    g.addColorStop(0, `rgba(${veil},.15)`); g.addColorStop(1, `rgba(${veil},.82)`);
    cx.fillStyle = g; cx.fillRect(-128, -128, 256, 256);
  }
  paintSuper();

  /* ================================================================
   * デザインの切り替え（色の表と保存は skin.js）
   * 色の変数と、演出の色の表を差し替えるだけ。盤の線・止まる位置・時間には触れないので、回転中や演出中でも変えられる
   * ================================================================ */
  function useSkin() {
    TINT = Skin.fx;
    paintSuper();
    renderSkins();
  }
  function renderSkins() {
    if ($('settingsModal').hidden) return;
    const list = $('skinList'), look = ['bg-chain', 'art', 'ring', 'ring-cut', 'gold', 'fr-a', 'fr-b', 'fr-c', 'hub-star', 'spin-bg'];
    if (!list.children.length) list.innerHTML = Skin.list.map((x) => `<button type="button" data-id="${x.id}"><i class="sw"><i></i><b></b></i><span>${x.name}</span></button>`).join('');
    for (const b of list.children) {
      const { id } = b.dataset, sw = b.firstElementChild, key = id === 'custom' ? Object.values(Skin.custom).join() : id;
      b.setAttribute('aria-pressed', String(id === Skin.id));
      if (sw.dataset.key === key) continue;
      const c = Skin.sample(id);
      sw.dataset.key = key;
      for (const n of look) sw.style.setProperty(`--${n}`, c[n] || 'none');
    }
    $('skinCustom').hidden = Skin.id !== 'custom';
    for (const el of $('skinCustom').querySelectorAll('input')) if (el !== document.activeElement || Skin.id !== 'custom') el.value = Skin.custom[el.dataset.c];
  }

  /* ================================================================
   * Canvas 効果
   * ================================================================ */
  // 演出の光と粒子の色。デザインに合わせて変わるものは TINT（skin.js の表）から読む。下の3つは意味のある色なので変えない
  const RAINBOW = ['#ff4d79', '#ff9d3c', '#ffe95c', '#4fe38a', '#48c4ff', '#8d74ff', '#f56bf0'],      // 期待度「虹」
    GREEN = ['#5af09a', '#d3ffe2', '#ffe37a'], RED = ['#ff4055', '#ff8a93', '#a30018'];

  const FX = (() => {
    const cv = $('fx'), cx = cv.getContext('2d');
    let MAX = 620, scale = 1.5, slow = 0;
    let W = 0, H = 0, items = [], parts = [], dirty = false, shakeAmp = 0, lastFlash = -9, now = 0, ambT = 0, quiet = false, paused = false;
    const glows = {};

    function resize() {
      const d = Math.min(scale, window.devicePixelRatio || 1);
      W = window.innerWidth; H = window.innerHeight;
      cv.width = Math.round(W * d); cv.height = Math.round(H * d);
      cx.setTransform(d, 0, 0, d, 0, 0);
      items = []; parts = [];
    }
    function glow(color) {
      if (!glows[color]) {
        const c = document.createElement('canvas'); c.width = c.height = 64;
        const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
        r.addColorStop(0, '#fff'); r.addColorStop(0.22, color); r.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = r; g.fillRect(0, 0, 64, 64);
        glows[color] = c;
      }
      return glows[color];
    }
    const quota = (n) => Math.min(Math.round(n * (reduced.matches ? 0.3 : 1) * (fast ? 0.4 : 1)), MAX - parts.length);
    function part(p) { parts.push(p); }

    function burst(o) {
      for (let i = quota(o.n); i > 0; i--) {
        const a = o.dir === undefined ? rnd(0, 6.283) : o.dir + rnd(-1, 1) * (o.spread || 0.5), v = o.speed * rnd(0.25, 1);
        part({ k: 0, x: o.x, y: o.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: o.g === undefined ? 260 : o.g, drag: o.drag || 1.6, s: rnd(0.4, 1) * (o.size || 12), t: 0, life: o.life * rnd(0.55, 1), c: pick(o.colors) });
      }
    }
    function confetti(n, colors) {
      for (let i = quota(n); i > 0; i--) {
        part({ k: 1, x: rnd(0, W), y: rnd(-H * 0.5, -10), vx: rnd(-30, 30), vy: rnd(150, 330), g: 40, drag: 0.1, s: rnd(6, 11), t: 0, life: rnd(2.2, 3.6), c: pick(colors), r: rnd(0, 6), w: rnd(4, 11) });
      }
    }
    /** t:経過, life:寿命 を持つ描画物。draw(u 0〜1, item) */
    function item(life, draw, back) { items.push({ t: 0, life, draw, back: !!back }); wake(); }

    function ring(x, y, color, max, life, width) {
      item(life || 0.7, (u) => {
        const e = 1 - Math.pow(1 - u, 3);
        cx.globalAlpha = 1 - u; cx.strokeStyle = color; cx.lineWidth = (width || 26) * (1 - u) + 1;
        cx.beginPath(); cx.arc(x, y, Math.max(1, e * max), 0, 6.283); cx.stroke();
      });
    }
    function rays(x, y, colors, life, alpha) {
      const n = 14, R = Math.hypot(W, H);
      item(life, (u, it) => {
        const a0 = reduced.matches ? 0 : it.t * 0.35;
        cx.globalAlpha = (alpha || 0.3) * Math.min(1, u * 8, (1 - u) * 3);
        for (let i = 0; i < n; i++) {
          const a = a0 + (i / n) * 6.283;
          cx.fillStyle = colors[i % colors.length];
          cx.beginPath(); cx.moveTo(x, y);
          cx.lineTo(x + Math.cos(a) * R, y + Math.sin(a) * R);
          cx.lineTo(x + Math.cos(a + 0.2) * R, y + Math.sin(a + 0.2) * R);
          cx.fill();
        }
      }, true);
    }
    /** 中央から広がる光 */
    function orb(x, y, colors, from, to, life, alpha) {
      const im = document.createElement('canvas'); im.width = im.height = 256;       // 最初に1枚だけ描き、毎コマは拡大するだけにする
      const c2 = im.getContext('2d'), g = c2.createRadialGradient(128, 128, 0, 128, 128, 128);
      g.addColorStop(0, '#fff');
      colors.forEach((c, i) => g.addColorStop(0.18 + (0.7 * i) / colors.length, c));
      g.addColorStop(1, 'rgba(0,0,0,0)');
      c2.fillStyle = g; c2.fillRect(0, 0, 256, 256);
      item(life, (u) => {
        const r = Math.max(1, from + (to - from) * u);
        cx.globalAlpha = (alpha || 0.9) * Math.min(1, u * 5, (1 - u) * 5);
        cx.drawImage(im, x - r, y - r, r * 2, r * 2);
      }, true);
    }
    function bolt(x1, y1, x2, y2, color) {
      const lines = [];
      const path = (ax, ay, bx, by, dev, depth) => {
        let pts = [[ax, ay], [bx, by]];
        for (let d = dev; d > 4; d /= 2) {
          const q = [pts[0]];
          for (let i = 1; i < pts.length; i++) {
            const p = pts[i - 1], n = pts[i];
            q.push([(p[0] + n[0]) / 2 + rnd(-d, d), (p[1] + n[1]) / 2 + rnd(-d, d) * 0.4], n);
          }
          pts = q;
        }
        lines.push([pts, depth]);
        if (depth < 1) for (let i = 0; i < 3; i++) { const p = pick(pts); path(p[0], p[1], p[0] + rnd(-90, 90), p[1] + rnd(50, 150), 26, depth + 1); }
      };
      path(x1, y1, x2, y2, Math.hypot(x2 - x1, y2 - y1) * 0.16, 0);
      item(0.42, (u) => {
        const a = 1 - u;
        for (const [pts, depth] of lines) {
          for (const [w, c, al] of [[16, color, 0.16], [6, color, 0.5], [2.2, '#fff', 1]]) {
            cx.globalAlpha = a * al; cx.strokeStyle = c; cx.lineWidth = w / (depth + 1);
            cx.beginPath(); pts.forEach((p, i) => (i ? cx.lineTo(p[0], p[1]) : cx.moveTo(p[0], p[1]))); cx.stroke();
          }
        }
      });
    }

    /* ひび割れと破片は同じ網目を使うので、ひびの線どおりに砕ける */
    function mesh(x, y, spokes) {
      const R = Math.hypot(Math.max(x, W - x), Math.max(y, H - y)) * 1.12;
      const rs = [0.07, 0.18, 0.34, 0.56, 1].map((k) => k * R), P = [];
      const base = Array.from({ length: spokes }, (_, s) => ((s + rnd(-0.32, 0.32)) / spokes) * 6.283);
      for (const r of rs) P.push(base.map((a) => { const q = r * rnd(0.84, 1.16), b = a + rnd(-0.09, 0.09); return [x + Math.cos(b) * q, y + Math.sin(b) * q]; }));
      const edges = [], polys = [];
      for (let s = 0; s < spokes; s++) {
        const n = (s + 1) % spokes;
        edges.push([[x, y], P[0][s], 0]);
        polys.push([[x, y], P[0][s], P[0][n]]);
        for (let r = 0; r < rs.length; r++) {
          if (r) { edges.push([P[r - 1][s], P[r][s], r]); polys.push([P[r - 1][s], P[r][s], P[r][n], P[r - 1][n]]); }
          if (Math.random() < 0.55) edges.push([P[r][s], P[r][n], r + 0.6]);
        }
      }
      return { x, y, R, edges, polys, n: rs.length };
    }
    function cracks(m, color, dur, hold) {
      const it = { off: false }, g = cx.createRadialGradient(m.x, m.y, 0, m.x, m.y, m.R * 0.75);
      g.addColorStop(0, color); g.addColorStop(1, 'rgba(0,0,0,0)');
      item(dur + hold, (u, self) => {
        if (it.off) return;
        const p = clamp01(self.t / dur) * (m.n + 1), a = Math.min(1, self.t / dur);
        cx.globalAlpha = 0.5 * a * a; cx.fillStyle = g; cx.fillRect(0, 0, W, H);
        for (const [w, c, al] of [[15, color, 0.16], [6, color, 0.5], [1.8, '#fff', 0.95]]) {
          cx.globalAlpha = al; cx.strokeStyle = c; cx.lineWidth = w; cx.beginPath();
          for (const [A, B, ord] of m.edges) {
            const k = clamp01(p - ord);
            if (k > 0) { cx.moveTo(A[0], A[1]); cx.lineTo(A[0] + (B[0] - A[0]) * k, A[1] + (B[1] - A[1]) * k); }
          }
          cx.stroke();
        }
      });
      return () => { it.off = true; };
    }
    function fling(polys, x, y, fill, edge, speed, life) {
      if (reduced.matches) return;
      const list = polys.map((p) => {
        const mx = p.reduce((s, q) => s + q[0], 0) / p.length, my = p.reduce((s, q) => s + q[1], 0) / p.length;
        const d = Math.hypot(mx - x, my - y) || 1, v = speed * rnd(0.5, 1.25);
        return { p: p.map((q) => [q[0] - mx, q[1] - my]), mx, my, vx: ((mx - x) / d) * v, vy: ((my - y) / d) * v - 90, w: rnd(-5, 5) };
      });
      item(life, (u, it) => {
        const t = it.t;
        for (const s of list) {
          cx.save();
          cx.translate(s.mx + s.vx * t, s.my + s.vy * t + 620 * t * t);
          cx.rotate(s.w * t); cx.scale((1 + t * 0.9) * Math.cos(s.w * t * 0.8), 1 + t * 0.9);
          cx.beginPath(); s.p.forEach((q, i) => (i ? cx.lineTo(q[0], q[1]) : cx.moveTo(q[0], q[1]))); cx.closePath();
          cx.globalCompositeOperation = 'source-over';
          cx.globalAlpha = 0.86 * (1 - u * u); cx.fillStyle = fill; cx.fill();
          cx.globalAlpha = 1 - u; cx.strokeStyle = edge; cx.lineWidth = 1.6; cx.stroke();
          cx.restore();
        }
      });
    }
    /** ルーレットの1マスを砕く */
    function breakCell(i) {
      const c = wheel.center(), g = wheel.geo(i), a = ((wheel.rot + g.center) * Math.PI) / 180, polys = [];
      const pt = (r, b) => [c.x + Math.sin(b) * r * c.r * 0.85, c.y - Math.cos(b) * r * c.r * 0.85];
      const h = (g.width * Math.PI) / 360, rr = [0.08, 0.35, 0.58, 0.8, 1];
      for (let r = 1; r < rr.length; r++) for (let s = 0; s < 4; s++) {
        const b0 = a - h + (s / 4) * 2 * h, b1 = b0 + h / 2;
        polys.push([pt(rr[r - 1], b0), pt(rr[r], b0), pt(rr[r], b1)], [pt(rr[r - 1], b0), pt(rr[r], b1), pt(rr[r - 1], b1)]);
      }
      fling(polys, ...pt(0.6, a), '#d3152f', '#ffb0b8', 260, 1.1);
      const o = pt(0.62, a);
      burst({ x: o[0], y: o[1], n: 60, speed: 420, colors: RED, life: 0.8, size: 14 });
      ring(o[0], o[1], '#ff5367', 160, 0.5, 14);
    }

    /** 点滅は最大でも約2.2回/秒に制限する。now は実際の時間なので、高速再生でも変わらない */
    function flash(color, a, dur) {
      if (reduced.matches || now - lastFlash < 0.45) return;
      lastFlash = now;
      const el = $('flash'), max = a === undefined ? 0.85 : a;
      let t = 0;
      el.style.background = color; el.style.opacity = max;
      const task = addTask((dt) => {
        t += (dt * warp()) / (dur || 0.4);
        el.style.opacity = max * Math.pow(1 - clamp01(t), 2);
        if (t >= 1) tasks.delete(task);
      });
    }
    /** 揺れを、演出の画面にも伝える */
    let extra = null;
    function also(el) { if (extra) extra.style.transform = ''; extra = el; }
    function shake(a) { if (!reduced.matches) { shakeAmp = Math.max(shakeAmp, fast ? a * 0.45 : a); wake(); } }

    /** 連チャンテーマごとの常時効果（ルーレット外周の炎など） */
    function ambient(dt) {
      const th = document.body.dataset.theme;
      if (reduced.matches || (th !== 'fire' && th !== 'thunder' && th !== 'kiwami')) return false;
      ambT += dt;
      const step = th === 'fire' ? 0.0042 : th === 'thunder' ? 0.75 : 0.05;
      if (ambT < step) return true;
      const c = wheel.center();
      for (let k = Math.min(12, Math.floor(ambT / step)); k > 0; k--) {
        const a = rnd(0, 6.283), R = c.r * 0.985, x = c.x + Math.cos(a) * R, y = c.y + Math.sin(a) * R;
        if (th === 'fire' && parts.length < MAX - 150) part({ k: 0, x, y, vx: Math.cos(a) * 14 + rnd(-10, 10), vy: Math.sin(a) * 10 - rnd(50, 120), g: -70, drag: 0.8, s: rnd(26, 56), t: 0, life: rnd(0.35, 0.75), c: pick(TINT.fire) });
        if (th === 'kiwami' && parts.length < MAX - 150) part({ k: 0, x: c.x + Math.cos(a) * R * rnd(0.98, 1.2), y: c.y + Math.sin(a) * R * rnd(0.98, 1.2), vx: 0, vy: rnd(-40, -12), g: 0, drag: 0.5, s: rnd(6, 20), t: 0, life: rnd(0.5, 1.2), c: pick(TINT.plat) });
        if (th === 'thunder') { const b = a + rnd(0.5, 0.9); bolt(x, y, c.x + Math.cos(b) * R, c.y + Math.sin(b) * R, TINT.bolt2); }
      }
      ambT = 0;
      return true;
    }

    /** 常時効果を止める・戻す。止めるときは、残っている粒子を 0.3 秒で消す */
    function calm(on) {
      if (on && !quiet) for (const p of parts) p.f = 0.3;
      quiet = on;
      wake();
    }
    /** 粒子も揺れも、今の形のまま完全に止める */
    function pause(on) {
      paused = on;
      if (on) { shakeAmp = 0; $('app').style.transform = ''; if (extra) extra.style.transform = ''; }
      wake();
    }
    /** 重い端末では、次の演出から解像度と粒子数を下げる（演出の途中では変えない） */
    function adapt() {
      if (slow > 18 && scale > 1) { scale = 1; MAX = 340; resize(); }
      slow = 0;
    }

    /** real: 実際に過ぎた時間、dt: 絵を進める時間（高速再生では長くなる） */
    function tick(real, dt) {
      now += real;
      if (paused) return false;
      if (parts.length > 60 && real > 0.024) slow++;
      const amb = !quiet && ambient(real);
      if (shakeAmp > 0) {
        shakeAmp *= Math.exp(-5.2 * dt);
        if (shakeAmp < 0.4) shakeAmp = 0;
        const move = shakeAmp && `translate(${rnd(-1, 1) * shakeAmp}px,${rnd(-1, 1) * shakeAmp}px) rotate(${rnd(-1, 1) * shakeAmp * 0.05}deg)`;
        $('app').style.transform = move || '';
        if (extra) extra.style.transform = move || '';
      }
      const drawn = dirty;
      if (dirty) { cx.globalAlpha = 1; cx.globalCompositeOperation = 'source-over'; cx.clearRect(0, 0, W, H); dirty = false; }
      if (items.length || parts.length) {
        dirty = true;
        const run = (back) => {
          for (const it of items) if (it.back === back) { it.t += dt; if (it.t < it.life) { cx.globalCompositeOperation = 'lighter'; it.draw(it.t / it.life, it); } }
        };
        run(true);
        cx.globalCompositeOperation = 'lighter';
        for (const p of parts) if (!p.k) { step(p, dt); if (p.t < p.life) { const u = 1 - p.t / p.life, s = p.s * (0.4 + 0.6 * u); cx.globalAlpha = Math.min(1, u * 1.6) * (p.f === undefined ? 1 : p.f / 0.3); cx.drawImage(glow(p.c), p.x - s / 2, p.y - s / 2, s, s); } }
        cx.globalCompositeOperation = 'source-over';
        for (const p of parts) if (p.k) {
          step(p, dt);
          if (p.t < p.life) {
            const c = Math.cos(p.t * p.w), r = p.r + p.t * 1.5;
            cx.globalAlpha = Math.min(1, (1 - p.t / p.life) * 3) * (p.f === undefined ? 1 : p.f / 0.3); cx.fillStyle = p.c;
            const ax = Math.cos(r) * p.s * 0.5, ay = Math.sin(r) * p.s * 0.5, bx = -Math.sin(r) * p.s * 0.8 * c, by = Math.cos(r) * p.s * 0.8 * c;
            cx.beginPath(); cx.moveTo(p.x - ax - bx, p.y - ay - by); cx.lineTo(p.x + ax - bx, p.y + ay - by); cx.lineTo(p.x + ax + bx, p.y + ay + by); cx.lineTo(p.x - ax + bx, p.y - ay + by); cx.fill();
          }
        }
        run(false);
        items = items.filter((i) => i.t < i.life);
        parts = parts.filter((p) => p.t < p.life);
      }
      if (drawn !== dirty) cv.style.visibility = dirty ? 'visible' : 'hidden';
      return amb || dirty || shakeAmp > 0;
    }
    function step(p, dt) {
      p.t += dt;
      if (p.f !== undefined && (p.f -= dt) <= 0) p.t = p.life;
      const d = Math.exp(-p.drag * dt);
      p.vx *= d; p.vy = p.vy * d + p.g * dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
    }
    function clear() { items = []; parts = []; shakeAmp = 0; paused = false; $('app').style.transform = ''; $('flash').style.opacity = 0; dirty = true; wake(); }

    resize();
    return { resize, adapt, tick, burst, confetti, ring, rays, orb, bolt, mesh, cracks, fling, breakCell, flash, shake, also, calm, pause, clear, get W() { return W; }, get H() { return H; } };
  })();

  /* ================================================================
   * 画面表示
   * ================================================================ */
  const minus = (n) => (n < 0 ? '−' : '') + fmt(n);
  /** 報酬込みの合計 */
  const totalOf = (f) => f.delta + (f.reward || 0);
  /** 今の期待値：SPIN を押せるときだけ見せる。回転中と演出中は隠し、先に結果がわからないようにする */
  function renderHope() {
    const flip = view === 'flip', g = flip ? save.flip.game : save.game, on = (view === 'chain' || (flip && flipPay().length > 0)) && (phase === 'idle' ? !g.finished && !g.pending : phase === 'spinning' && staged());      // ステージ中は回転中も出す。値は回す前の状態のもので、結果のヒントにはならない
    $('hope').hidden = !on;
    if (on) setNum('hope', `今の期待値 ${flip && flipPay().length > 1 ? '1人あたり ' : ''}${signed(points(flip ? L.flipOutlook(g) : L.outlook(g), g.base))}点`);
  }
  let shownMult = 1;
  /** 今見ているルーレットが、ボーナスステージの途中か */
  const staged = () => (view === 'chain' ? save.game.mode !== 'normal' && !save.game.finished : view === 'flip' && !!flipOnStage(save.flip.game) && !save.flip.game.finished);
  /** ステージの光。連チャンするほど強くする。last は、激アツの残り1回で、背景を暗くする */
  function glow(n, last) { $('bgStage').style.opacity = n ? Math.min(0.85, 0.25 + n * 0.08) : 0; document.body.classList.toggle('last', !!last); }
  /** ステージ名の横の札。次に負けることがなければ safe の文字、あれば逆払いに止まる確率を赤で出す */
  function sureChip(el, t, safe) {
    const p = t.w.reduce((x, w, i) => x + (t.cells[i] === 'reverse' ? w : 0), 0) / t.w.reduce((x, w) => x + w, 0);
    el.textContent = safe || `逆払い ${pct(p)}`;
    el.classList.toggle('risk', !safe);
  }
  const hasReverse = (t) => t.cells.includes('reverse');
  function renderHud(g) {
    const on = g.mode !== 'normal', lost = !!g.finished && g.finished.result === 'zero';
    document.body.dataset.mode = g.mode;
    document.body.dataset.theme = L.themeOf(g.chain);
    $('modeLabel').textContent = STAGE_NAME[g.mode] || (g.kakuhen ? '通常モード' : '通常モード（確変なし）');
    $('sure').hidden = $('stock').hidden = !on;
    $('total').parentNode.hidden = on;      // ステージ中は、合計の場所に復活ストックの数を出す
    if (on) {
      sureChip($('sure'), L.tableOf(g), (g.stock || !hasReverse(L.tableOf(g))) && '負けなし');
      $('stock').setAttribute('aria-label', `復活ストック ${g.stock}個`);
      [...$('stock').querySelectorAll('svg')].forEach((x, i) => x.classList.toggle('on', i < g.stock));
    }
    glow(on && g.stage ? L.stageOf(g).n : 0);
    $('mult').textContent = lost ? '0' : g.mult.toLocaleString('ja-JP');
    if (g.mult > shownMult) { $('mult').parentNode.classList.remove('pop'); void $('mult').offsetWidth; $('mult').parentNode.classList.add('pop'); }
    const before = shownMult;
    shownMult = g.mult;
    $('mult').parentNode.classList.toggle('long', g.mult >= 1000);
    fitMult();
    $('chain').textContent = `${g.chain}回`;
    // 獲得予定：ルーレット前の報酬があるときは、報酬込みの合計と、その内訳
    const W = g.bonus || 0, f = W ? g.finished : null;
    if (f) setNum('points', signed(totalOf(f)));
    else if (!lost && g.mult > before) countNum('points', W + g.base * before, W + g.base * g.mult);
    else setNum('points', lost ? '0' : signed(W + g.base * g.mult));
    $('app').classList.toggle('has-reward', W > 0);
    $('pointsOf').hidden = !W;
    if (W) setNum('pointsOf', f ? `報酬${minus(f.reward)}${f.delta < 0 ? '−' : '＋'}ルーレット${fmt(f.delta)}` : `報酬${fmt(W)}＋ルーレット${fmt(g.base * g.mult)}`);
    setNum('rateName', !on ? '継続率' : g.stock ? '次も' : '次も続く確率');
    setNum('rate', on && g.stock ? '必ず続く' : pct(L.continueRate(g)));
    const pips = $('pips');
    if (pips.childElementCount !== g.limit) pips.innerHTML = '<i></i>'.repeat(g.limit);
    [...pips.children].forEach((p, i) => p.classList.toggle('on', i < g.chain));
    wake();
  }

  /** 保存済みの状態に、画面を完全に揃える */
  function renderAll() {
    closeTip();
    if (view === 'rate') { renderRate(); wheel.showRate(save.rate.table); renderChrome(); return; }
    if (view === 'flip') { const f = save.flip.game; renderFlip(f); if (!f.finished) showFlipWheel(f); renderChrome(); return; }
    const g = save.game;
    renderHud(g);
    if (!g.finished) wheel.show(g);
    renderChrome();
    showNotice();
  }

  /* ---- 盤のマスをタップしたときの説明。待っているときだけ出し、抽選・保存・進行には触れない ---- */
  let tipped = -1;      // 説明を出しているマスの番号
  function closeTip() {
    if (tipped < 0) return;
    tipped = -1;
    $('tip').hidden = true;
    document.body.classList.remove('tipping');
    wheel.unfocus();
  }
  /** マス i の [色, 名前, 出る確率, 同じマスの数, 効果, 今の獲得予定がどうなるか] */
  function aboutCell(i) {
    const to = (from, next, note) => `${from} → ${next}${note || ''}`;
    if (view === 'rate') {
      const { values, slices, w } = save.rate.table, v = slices[i], all = w.reduce((x, y) => x + y, 0), p = (ok) => w.reduce((x, y, j) => x + (ok(slices[j]) ? y : 0), 0) / all, t = rateTier(v, values.length);
      return [t < 0 ? RATE_RAINBOW : RATE_COLORS[t][1], fmt(values[v]), p((x) => x === v), slices.filter((x) => x === v).length, `レートが${fmt(values[v])}に決まる`, `${fmt(values[v])}以上が出る確率 ${pct(p((x) => x >= v))}`];
    }
    const flip = view === 'flip', g = flip ? save.flip.game : save.game, t = flip ? L.flipTable(g) : L.tableOf(g), k = t.cells[i];
    const p = t.w.reduce((x, y, j) => x + (t.cells[j] === k ? y : 0), 0) / t.w.reduce((x, y) => x + y, 0), n = t.cells.filter((x) => x === k).length;
    if (flip) {
      const c = L.flipCell(k, g.shield), point = fmt(Number(k.slice(1)) * g.base), now = `+${fmt(g.P * g.base)}`, r = L.flipStep(g.P, g.shield, k, g.limit);
      const what = r.guard ? '盾で防げる（盾は消える）' : c !== k ? `盾のマス。盾を持っている間は${flipText(c, g.base)}になる`
        : { stop: '今の獲得予定で確定して終わる', lose: '獲得予定がなくなり、0点で終わる', reverse: '回した人が払って終わる', shield: '没収か逆払いを1回だけ防ぐ', hot: `激アツステージに入る。${g.back ? '没収とSTOPはなくなる' : '負けはなくなる'}` }[k]
        || (!g.P ? `獲得予定が+${point}で始まる` : { '+': `獲得予定に${point}を足す`, '-': `獲得予定から${point}を引く`, x: `獲得予定を${k.slice(1)}倍にする`, '/': `獲得予定を${k.slice(1)}で割る` }[k[0]]);
      const after = !g.P ? '' : r.end === 'stop' ? `${now}で確定` : r.end === 'lose' ? to(now, 0) : r.end === 'reverse' ? to(now, `−${fmt(g.P * g.base)}`) : r.P === g.P && !r.edge ? `${now}のまま`
        : to(now, `+${fmt(r.P * g.base)}`, r.end === 'max' ? '（MAX）' : { low: '（下限）', up: '（切り上げ）' }[r.edge]);
      return [flipTint(k), flipText(c, g.base), p, n, what, after];
    }
    const now = signed(L.totalIf(g, 'stop')), ends = k === 'stop' || k === 'reverse' || k === 'zero', next = ends ? null : L.applyCell(g, i, 0).after, full = next && next.finished;
    const what = { stop: '獲得予定を受け取って終わる', reverse: '基準ポイント × 倍率を失って終わる', zero: 'ルーレットの点数が0になって終わる', super: '倍率2倍で、超確変ステージへ', double: '倍率4倍、連チャン2回分', revive: '復活ストックが1個増えて続く' }[k]
      || (k === 'kakuhen' ? (g.split ? ['確変', '逆払い', '×0'].map((x, j) => `${x}\u00a0${pct(g.split[j] / 1000)}`).join('・') : '倍率2倍で、確変ステージへ') : `倍率が${L.multOf(k)}倍になり、もう一回`);
    return [ITEM_COLOR[itemClass(k)], cellOf(k).label, p, n, what, k === 'stop' ? `${now}で確定` : to((k === 'kakuhen' ? '確変なら ' : '') + now, signed(L.totalIf(ends ? g : next, full ? 'complete' : ends ? k : 'stop')), full ? '（COMPLETE）' : '')];
  }
  function tapWheel(e) {
    if (phase !== 'idle' || autoTask || staged() || covered() || performance.now() < readyAt || (view === 'flip' && flipStep())) return;
    const o = wheel.center(), x = e.clientX - o.x, y = e.clientY - o.y, d = Math.hypot(x, y) / o.r, turn = (Math.atan2(x, -y) * 180) / Math.PI;
    const i = $('tip').contains(e.target) || d < 0.2 || d > 0.88 ? -1 : L.pointerAt(wheel.rot - turn, wheel.weights).index, same = i === tipped;
    closeTip();
    if (i < 0 || same) return;
    const [color, name, p, n, what, after] = aboutCell(i), tip = $('tip'), [head, a, b] = tip.children;
    head.children[0].style.background = color; head.children[1].textContent = name; head.children[2].textContent = `${n > 1 ? `${n}か所で` : '確率'} ${pct(p)}`;
    a.textContent = what; b.textContent = after;
    tipped = i;
    tip.classList.toggle('low', y < 0);      // 押したマスを隠さないよう、盤の反対側の半分に出す
    tip.hidden = false;
    document.body.classList.add('tipping');
    wheel.focus(i);
    fit(head.children[1]); fit(b);
    motion(tip, [{ opacity: 0, transform: 'scale(.94)' }, { opacity: 1, transform: 'none' }], 160);
    $('live').textContent = `${name}、確率 ${pct(p)}。${what}。${after}`;
  }

  /** SPIN ボタン：押せるかどうか・文字・今の期待値。フリップでは、払う人が決まるまで押せない */
  function renderTurn() {
    placeFast();
    const g = save.game, flip = view === 'flip';
    $('spin').disabled = phase !== 'idle' || (flip && !save.flip.game.finished && !flipPay().length);
    setNum('spinLabel', phase === 'spinning' || staged() ? '回転中' : flip ? flipLabel() : view === 'rate' ? 'レートを決める' : phase === 'idle' && g.chain > 0 && !g.finished ? 'もう一回!' : 'SPIN');
    renderHope();
  }
  function renderChrome() {
    const g = save.game, s = save.settings, locked = L.inProgress(g), rate = view === 'rate', flip = view === 'flip';
    for (const [id, v] of [['tabChain', 'chain'], ['tabRate', 'rate'], ['tabFlip', 'flip']]) { $(id).setAttribute('aria-pressed', view === v && !page); $(id).disabled = phase !== 'idle'; }
    $('tabBook').setAttribute('aria-pressed', page === 'book'); $('tabBook').disabled = phase !== 'idle';
    slideTo($('tabChain').parentNode);
    renderPresets();
    $('rateSettings').disabled = !!save.rate.pending;
    $('sTitle').textContent = rate ? '設定（レート決定）' : flip ? '設定（フリップ）' : '設定';
    $('hTitle').textContent = rate ? 'レートの履歴' : flip ? '収支と履歴' : '履歴と記録';
    renderRateTune(save.rate.settings);
    setNum('total', signed(save.records.total));
    renderFlipChrome(flip);
    renderTurn();
    $('lockNote').hidden = !locked;
    $('gameSettings').disabled = locked;
    if (document.activeElement !== $('base')) $('base').value = s.base;
    if (document.activeElement !== $('reward')) $('reward').value = s.bonus;
    for (const b of $('holdSeg').children) b.setAttribute('aria-pressed', b.dataset.v === s.hold);
    $('holdNote').textContent = s.hold === 'bet' ? '負けると報酬も失う' : '負けても失わない';
    slideTo($('holdSeg'));
    for (const b of $('limitSeg').children) b.setAttribute('aria-pressed', Number(b.dataset.v) === s.limit);
    for (const b of $('kakuSeg').children) b.setAttribute('aria-pressed', (b.dataset.v === '1') === s.kakuhen);
    for (const b of $('varySeg').children) b.setAttribute('aria-pressed', (b.dataset.v === '1') === s.vary);
    slideTo($('limitSeg')); slideTo($('kakuSeg')); slideTo($('varySeg'));
    for (const [id, v] of [['timingSeg', s.timing], ['omenSeg', s.omen], ['volumeSeg', String(s.volume)]]) {
      for (const b of $(id).children) b.setAttribute('aria-pressed', b.dataset.v === v);
      slideTo($(id));
    }
    $('omenNote').textContent = OMEN_NOTE[s.omen];
    renderTune(s);
    for (const i of document.querySelectorAll('[data-set]')) i.checked = s[i.dataset.set];
    if (DEBUG) renderDebug();
  }

  /* ---------------- レート決定ルーレットの表示 ---------------- */
  const mean2 = (v) => (Math.round(v * 100) / 100).toLocaleString('ja-JP');
  function renderRate() {
    const R = save.rate, s = R.settings, last = R.result || R.history[0], shown = phase === 'idle' || phase === 'result';
    document.body.dataset.mode = 'normal';
    document.body.dataset.theme = 'none';
    glow(0);
    $('rateNow').textContent = shown && last ? fmt(last.value) : '?';
    fit($('rateNow').parentNode);
    $('rateSub').textContent = !shown ? '回転中' : last ? '前回決まったレート' : 'まだ決まっていません';
    setNum('rateLo', fmt(s.min)); setNum('rateMean', mean2(s.mean)); setNum('rateHi', fmt(s.max));
  }

  function renderRateTune(s) {
    const t = L.rateTable(s), r = L.rateMeanRange(s), total = t.units.reduce((a, b) => a + b, 0);
    for (const [id, v] of [['rMin', s.min], ['rMax', s.max], ['rMean', Math.round(s.mean * 100) / 100]]) if (document.activeElement !== $(id)) $(id).value = v;
    $('rMeanRange').value = Math.round((1000 * (s.mean - r.min)) / (r.max - r.min || 1));
    $('rMeanRange').setAttribute('aria-valuetext', mean2(s.mean));
    $('rMean').disabled = $('rMeanRange').disabled = r.max - r.min < 1e-6;
    $('rMeanMin').textContent = mean2(r.min);
    $('rMeanMax').textContent = mean2(r.max);
    $('rSpread').value = s.spread;
    $('rSpreadOut').textContent = Math.round(s.spread);
    $('rSd').textContent = `±${mean2(t.sd >= 100 ? Math.round(t.sd) : t.sd)}`;
    $('rAbove').textContent = pct(t.units.reduce((a, u, i) => a + (t.values[i] >= s.mean ? u : 0), 0) / total);
    renderRateRows(s, t, total);
  }

  function renderRateRows(s, t, total) {
    const n = t.values.length, max = L.CONFIG.rate.maxSteps;
    rateList.render(t.values.map((v, i) => {
      const k = rateTier(i, n);
      return { id: String(v), num: fmt(v), name: fmt(v), p: t.units[i] / total, pinned: s.pins.some((x) => x.k === v), color: k < 0 ? RATE_RAINBOW : RATE_COLORS[k][1] };
    }));
    const st = L.stepOf(s), all = Math.floor(s.max / st);
    $('rateCount').textContent = `${fmt(st)}刻み・${n}種類（最大${max}）`;
    $('rateThin').hidden = !!s.values || all <= max;
    $('rateThin').textContent = `すべて並べると${fmt(all)}種類になるため、${fmt(st)}の倍数から${n}種類を選んでいます。`;
    $('rateNew').disabled = $('rateAdd').disabled = n >= max;
    $('rateAuto').disabled = !s.values;
    $('rSpread').disabled = !t.spreadWorks;
    $('rateStuck').hidden = t.spreadWorks;
  }

  const LOCK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path class="shackle" d="M8 11V7a4 4 0 0 1 8 0v4"/><rect class="body" x="5" y="11" width="14" height="9" rx="2"/></svg>';
  /** 項目の一覧（両方のルーレットで共通）。行は id で対応づけて使い回し、入力中の欄は書きかえない。
   *  on.number(id, 数) は変更後の id（できなければ null）を返す。on.chance / on.pin / on.remove も編集を実行する */
  function itemList(ul, on) {
    let discard = false;      // 削除する行の、入力途中の数字を捨てている間
    const rowOf = (id) => [...ul.children].find((li) => li.dataset.v === id);
    function fill(li, x, few, top, force) {
      const num = li.querySelector('.amt'), pc = li.querySelector('.pc'), bar = li.querySelector('i'), pin = li.querySelector('.pin'), del = li.querySelector('.del');
      if (num && (force || num !== document.activeElement)) num.value = x.num;
      if (force || pc !== document.activeElement) pc.value = (100 * x.p).toFixed(1);
      pc.classList.toggle('pinned', x.pinned);
      bar.style.background = x.color; bar.style.transform = `scaleX(${x.p / top})`;
      pin.setAttribute('aria-pressed', x.pinned);
      pin.setAttribute('aria-label', `${x.name} の出現率を固定`);
      if (num) num.setAttribute('aria-label', on.numberLabel(x.name));
      pc.setAttribute('aria-label', `${x.name} の出現率（%）`);
      del.setAttribute('aria-label', `${x.name} を削除`);
      del.disabled = few || !!x.keep;
    }
    let rows = [];
    function render(list, force) {
      rows = list;
      const old = new Map([...ul.children].map((li) => [li.dataset.v, li])), top = Math.max(...list.map((x) => x.p));
      // FLIP：行が増減したら、残る行を前の位置から滑らせて詰める
      const moved = ul.offsetParent && (old.size !== list.length || list.some((x) => !old.has(x.id)));
      const from = moved ? new Map([...old].map(([id, li]) => [id, li.offsetTop])) : null;
      for (const [id, li] of old) if (!list.some((x) => x.id === id)) li.remove();
      list.forEach((x, i) => {
        let li = old.get(x.id);
        if (!li) {
          li = document.createElement('li');
          li.dataset.v = x.id;
          li.innerHTML = (x.num === null ? x.label : `<span class="num">${x.prefix || on.prefix}<input class="field amt" type="text" inputmode="numeric" autocomplete="off"></span>`)
            + `<div class="rate-bar"><i></i></div><button type="button" class="pin">${LOCK}</button>`
            + '<input class="field pc" type="text" inputmode="decimal" autocomplete="off"><span class="unit">%</span><button type="button" class="del">×</button>';
        }
        if (ul.children[i] !== li) ul.insertBefore(li, ul.children[i] || null);
        fill(li, x, list.length <= 2, top, force);
      });
      if (moved) {
        const go = [...ul.children].map((li) => [li, from.has(li.dataset.v) ? from.get(li.dataset.v) - li.offsetTop : null]);      // 先にまとめて測る
        for (const [li, dy] of go) {
          if (dy === null) motion(li, [{ opacity: 0, transform: 'translateX(-14px)' }, { opacity: 1, transform: 'none' }], 260);
          else if (dy) motion(li, [{ transform: `translateY(${dy}px)` }, { transform: 'none' }], 260);
        }
      }
    }
    ul.addEventListener('change', (e) => {
      if (discard) return;
      const li = e.target.closest('li'), id = li.dataset.v, x = readNumber(e.target);
      let ok = true;
      if (e.target.classList.contains('amt')) {
        // 並びが変わっても同じ行として扱えるように、先に新しい id を付けておく
        const to = on.idOf(x, id);
        if (x !== null && to !== id) {
          if (to !== null && !rowOf(to)) li.dataset.v = to;
          if (!(ok = on.number(id, x))) li.dataset.v = id;
        }
      } else ok = on.chance(id, x);
      render(rows, true);
      if (!ok) nudge(e.target);
    });
    ul.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') e.target.blur(); });
    ul.addEventListener('focusin', (e) => { if (e.target.tagName === 'INPUT') e.target.select(); });
    ul.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      const li = b.closest('li'), el = document.activeElement, del = b.classList.contains('del');
      // 別の欄が入力中なら先に確定し、消す行の入力は捨てる
      if (el && el.tagName === 'INPUT') { discard = del && li.contains(el); el.blur(); discard = false; }
      if (del) on.remove(li.dataset.v); else on.pin(li.dataset.v, b.getAttribute('aria-pressed') !== 'true');
    });
    return { render };
  }

  function renderRateHistory() {
    $('rateHistory').innerHTML = save.rate.history.map((h) => `<li><span class="r">${h.rank === h.of - 1 ? '最高額' : h.rank === 0 ? '最低額' : 'レート決定'}</span>`
      + `<span class="d">${fmt(h.value)}</span><span class="m">確率 ${pct(h.chance)}</span></li>`).join('')
      || '<li class="empty">まだ履歴がありません。レートを1回決めるとここに残ります。</li>';
  }

  /* ---------------- フリップの表示 ---------------- */
  const FLIP_NAME = { start: 'スタート盤', fight: '勝負盤', enter: '突入盤', hot1: '激アツ盤', hot2: '超激アツ盤' };
  /** 激アツステージの状態 { from, t: 連チャン数, left: 残り }。wheel が hot なのは、ステージになる前の版で回していたゲーム */
  const flipOnStage = (g) => g.stage || (g.wheel === 'hot' ? { from: g.P, t: 0, left: L.CONFIG.flip.stage.left } : null);
  const flipMode = (g) => (g.finished || !flipOnStage(g) ? 'normal' : g.wheel === 'hot2' ? 'hot2' : 'hot');
  const FLIP_END = { stop: 'STOP', take: '受け取り', max: 'MAX', stage: 'ステージ終了', lose: '没収', reverse: '逆払い' };
  /** t 連チャン・残り3回のときに、次も当たる確率 */
  const nextAt = (t, len) => L.flipNext({ len, back: true, stage: { t, left: L.CONFIG.flip.stage.left } });
  const LEN_NAME = { short: '短め', std: '標準', long: '長め' };      // 激アツの続きやすさ
  const FLIP_THEME = ['none', 'fire', 'thunder', 'kiwami'];
  const SHIELD = '<svg viewBox="0 0 40 46" aria-hidden="true"><path d="' + SHIELD_D + '"/></svg>';
  const esc = (t) => String(t).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);      // 名前は自由に入力できるので、文字として表示する
  const times = (v) => `${(Math.round(v * 100) / 100).toLocaleString('ja-JP')}倍`;
  /** 払う人の id と、次に選ぶもの。演出の途中では、見せてよいところまでの g を渡す */
  /** セッションの人の今の数字を、フリップの番号で引けるようにする。セッションがないとき（入れ替える前も）は null */
  const seats = () => { const s = save.session; if (!s || !s.seated) return null; const r = K.tally(s).rows; return new Map(s.players.map((x, i) => [x.fid, r[i]])); };
  const LEFT = { low: '残りわずか', over: '上限に到達' }, leftText = (r) => (r.left === null ? '上限なし' : `${r.level ? LEFT[r.level] : '残り'} ${r.left < 0 ? '−' : ''}${fmt(r.left)}`);
  /** 名前を並べる。多いときは人数だけにする */
  const whoList = (names) => (names.length < 3 && names.join('').length < 11 ? names.join('・') : `${names.length}人`);
  const flipPay = (g) => L.flipPayers(g ? Object.assign({}, save.flip, { game: g }) : save.flip);
  const flipStep = () => (view === 'flip' && phase === 'idle' ? L.flipAsk(save.flip) : null);
  const flipName = (id) => { const g = save.flip.game, x = save.flip.people.find((y) => y.id === id) || (g.finished && g.finished.rows.map((r) => ({ id: r[0], name: r[1] })).find((y) => y.id === id)); return x ? x.name : ''; };
  /** 盤の上の「A が回す ／ 払う人：B・C」。入りきらないときは人数だけにして、押すと名前を全部見せる */
  function renderPair(g) {
    const el = $('flPair'), ids = flipPay(g), who = `${esc(flipName(g.winner))} が回す ／ `, names = ids.map((x) => esc(flipName(x))).join('・');
    const all = g.finished || L.flipOn(g) ? g.all : save.flip.settings.pay === 'all';
    el.style.fontSize = '';
    el.disabled = true;
    if (g.winner === null) { el.innerHTML = ''; return; }
    el.innerHTML = `${who}払う人：${all ? '<u>全員（総取り）</u>' : names || '未選択'}`;
    if (!all && el.scrollWidth > el.clientWidth + 1) el.innerHTML = `${who}<u>払う人：${ids.length}人</u>`;
    fit(el);
    el.disabled = !el.querySelector('u');
  }
  function tellPair() { const g = save.flip.game, ids = flipPay(); if (ids.length) ask(`払う人（${ids.length}人）`, `${ids.map(flipName).join('・')}\n回す人：${flipName(g.winner)}`, '', () => {}, true); }
  /** 右上の「盾あり」を押したとき。盾がなくなったら、札ごと消える */
  $('flShield').innerHTML = `${SHIELD}<b>盾<span>あり</span></b>`;
  const tellShield = () => ask('盾あり', '次に没収か逆払いに止まっても、1回だけ防ぎます。防ぐと盾は消え、獲得予定はそのまま続きます。\nSTOPでは、盾があっても終わります。激アツステージの中では使えません。', '', () => {}, true);
  const showFlipWheel = (g) => wheel.showFlip(g);
  /** 残り回数のランプ。消えるときは、しぼむ動きを付ける */
  $('flLamps').innerHTML = '<i></i>'.repeat(L.CONFIG.flip.stage.left);
  function lamps(left) {
    [...$('flLamps').children].forEach((x, i) => { const on = i < left; x.classList.toggle('out', !on && x.classList.contains('on')); x.classList.toggle('on', on); });
    $('flLamps').classList.toggle('one', left === 1);
    $('flLamps').setAttribute('aria-label', `残り${left}回`);
  }

  /** 計算の履歴を1つずつの文字にする。300 → +500 → ×2 の、矢印の間 */
  function flipParts(g) {
    const list = g.steps.map((x, i) => {
      const had = i > 0 && g.steps[i - 1].shield;
      if (x.guard) return `${FLIP_WORD[x.guard]}を盾で防いだ`;
      if (!i && !g.cut) return fmt(x.P * g.base);
      const c = L.flipCell(x.k, had);
      return flipText(c, g.base) + ({ low: '(下限)', high: '(上限)', up: '(切上げ)' }[x.edge] || '');
    });
    return g.cut ? ['…', ...list] : list;
  }
  /** 式を1行に入れる。長いときは、古いほうから省く */
  function setCalc(el, g, head) {
    el.style.fontSize = '';
    const list = flipParts(g), f = g.finished, sum = f && (f.result === 'lose' || f.result === 'reverse') ? (f.result === 'lose' ? ' ＝ 0' : ` ＝ −${fmt(f.pay)}`) : list.length > 1 ? ` ＝ ${fmt(g.P * g.base)}` : '';
    for (let i = 0; i < list.length; i++) {
      el.textContent = (head || '') + (i ? '… → ' : '') + list.slice(i).join(' → ') + sum;
      if (el.scrollWidth <= el.clientWidth + 1) break;
    }
  }

  /** フリップの状態。演出の途中では、見せてよいところまでの g を渡す */
  function renderFlip(g) {
    const F = save.flip, n = flipPay(g).length, on = g.P > 0, step = flipStep(), before = !on && !g.pending && phase === 'idle', lost = !!g.finished && (g.finished.result === 'lose' || g.finished.result === 'reverse');
    const mode = flipMode(g), e = mode === 'normal' ? null : flipOnStage(g);
    document.body.dataset.mode = mode;
    document.body.dataset.theme = lost ? 'none' : e ? 'fire' : FLIP_THEME[L.flipLevel(g.P)];
    glow(e ? Math.max(1, e.t) : 0, e && e.t && e.left === 1);
    $('flNext').textContent = e ? STAGE_NAME[mode] : g.finished ? '終了' : `${g.cut ? '' : `${g.steps.length + 1}回目　`}${FLIP_NAME[g.wheel]}`;
    $('flSure').hidden = !e;
    if (e) { const t = L.flipTable(g); sureChip($('flSure'), t, !g.back ? '受け取り確定' : !hasReverse(t) && '必ず当たる'); }
    $('flStats').classList.toggle('on-stage', !!e);
    // 盾は、持っている間だけ出す。激アツステージでは使わないので出さない
    const held = g.shield && !g.finished && !e, fresh = held && phase === 'effect' && $('flShield').hidden;
    $('flShield').hidden = !held;
    if (fresh) motion($('flShield'), [{ opacity: 0, transform: 'scale(1.9)' }, { opacity: 1, transform: 'scale(.92)', offset: 0.6 }, { opacity: 1, transform: 'none' }], 360);
    $('flNow').textContent = !on ? '?' : lost ? (g.finished.result === 'lose' ? '0' : `−${fmt(g.P * g.base)}`) : `+${fmt(g.P * g.base)}`;
    $('flMode').hidden = !before;
    $('flNow').parentNode.hidden = before;      // 回す前は、払う人のモードの切り替えを出す
    fit($('flNow').parentNode);
    $('flRepick').hidden = !before || !!step;
    if (on) setCalc($('flSub'), g, n > 1 ? '1人あたり　' : '');
    else { $('flSub').textContent = step === 'winner' ? '引き分けのときは回さず、フリップをやり直し' : step === 'payers' ? '参加して負けた人を選ぶ' : before ? '回したあとは、変更できません' : ''; fit($('flSub')); }
    const risk = L.flipRisk(g), guard = g.shield && risk > 0;
    const cells = e
      ? [e.t ? ['当たり', `${e.t}連チャン`] : ['盤', FLIP_NAME.enter], ['残り', ''], ['次も当たる確率', pct(e.t ? L.flipNext(g) : 1)]]
      : on
      ? [['倍率', `${fmt(g.P)}倍`], [g.finished ? '受け取り' : 'STOPで受け取り', lost ? '—' : `+${fmt(g.P * g.base * n)}`], ['次に負ける確率', g.finished ? '—' : guard ? '盾で1回\n防げる' : pct(risk)]]
      : [['基準', fmt(g.base)], ['参加者', `${F.people.filter((x) => !x.out).length}人`], ['上限', `${g.limit}倍`]];
    cells.forEach(([name, v], i) => { const id = 'fl' + 'ABC'[i]; $(id + 'Name').textContent = name; $(id).classList.toggle('two', v.includes('\n')); setNum(id, v); });
    $('flLamps').hidden = !e;
    if (e) lamps(e.left);
    $('flSession').hidden = !save.session;
    renderRisk(step === 'winner' ? [] : K.chances(save, g));
    renderPair(g);
    renderPick(step);
    wake();
  }
  /* このゲームの支払いが、負け可能額の残りを超える確率。高い人から出し、押すと全員分を見せる。操作は止めない */
  const RISK = K.CONFIG.risk;
  let risks = [];
  /** 切り捨てで表示する（5%や20%に届いていないのに、届いたように見せない）。fine：小数1桁まで */
  const riskText = (p, fine) => (fine ? (p && p < 0.001 ? '0.1%未満' : `${Math.floor(p * 1000) / 10}%`) : `${Math.floor(p * 100)}%`);
  const riskMark = (p, fine) => `<em class="${p >= RISK.red ? 'hi' : p >= RISK.show ? 'lo' : ''}">${riskText(p, fine)}</em>`;
  function renderRisk(all) {
    const el = $('flOver'), list = all.filter((x) => x.p >= RISK.show), one = list[0], rest = list.length - RISK.names;
    risks = all;
    el.hidden = !one;
    $('app').classList.toggle('risked', !!one);
    if (!one) return;
    el.innerHTML = list.length < 2 ? `<span><b>${esc(one.name)}</b><i>残り${fmt(one.left)}を超える確率</i></span>${riskMark(one.p)}`
      : `<span><i>残りを超える確率</i><span class="who">${list.slice(0, RISK.names).map((x) => `<b>${esc(x.name)}</b>${riskMark(x.p)}`).join('')}${rest > 0 ? `<i>ほか${rest}人</i>` : ''}</span></span>`;
  }
  function tellRisk() {
    const box = document.createElement('div');
    box.innerHTML = `<ul class="fl-overs">${risks.map((x) => `<li><b>${esc(x.name)}${x.spin ? '<small>回す人・逆払いのとき</small>' : ''}</b><span>残り ${fmt(x.left)}</span>${riskMark(x.p, true)}</li>`).join('')}</ul><p class="note">このゲームの支払いが、負け可能額の残りを超える確率です。1回まわすたびに計算し直します。超えても、そのまま続けられます。</p>`;
    ask('残りを超える確率', box, '', () => {}, true);
  }
  $('flOver').addEventListener('click', tellRisk);
  /** 回す人と払う人を選ぶ画面。名前の一覧は、顔ぶれが変わったときだけ作り直す */
  function renderPick(step) {
    const F = save.flip, pay = step === 'payers', ul = $('flPickList');
    $('app').classList.toggle('picking', !!step);
    $('flPick').hidden = !step;
    if (!step) return;
    const list = F.people.filter((x) => !x.out && !(pay && x.id === F.game.winner)), ids = flipPay(), T = seats(), key = step + innerWidth + JSON.stringify(list) + (T ? [...T.values()].map(leftText) : '');
    $('flPickName').textContent = pay ? '払う人をタップ（複数可）' : list.length < 2 ? '2人以上いると回せます（アウトした人は出ません）' : 'フリップで勝った人をタップ';
    $('flPick').classList.toggle('many', list.length > (pay ? 4 : 6));
    if (ul.dataset.key !== key) {
      ul.dataset.key = key;
      ul.innerHTML = list.map((x) => `<button type="button" data-id="${x.id}"><b>${esc(x.name)}</b><small>${pay ? '<i class="ck" aria-hidden="true"></i>' : ''}${T ? `<span class="lv-${T.get(x.id).level}">${leftText(T.get(x.id))}</span>` : signed(x.sum)}</small></button>`).join('');
      for (const b of ul.querySelectorAll('b, small')) fit(b);
    }
    $('flPayFoot').hidden = !pay;
    if (!pay) return;
    for (const b of ul.children) b.setAttribute('aria-pressed', ids.includes(Number(b.dataset.id)));
    $('flPayCount').textContent = `払う人：${ids.length}人`;
    $('flPayAll').setAttribute('aria-pressed', ids.length === list.length);
  }
  const flipLabel = () => { const g = save.flip.game; return phase !== 'idle' ? '' : g.winner === null ? '勝った人を選ぶ' : !flipPay().length ? '払う人を選ぶ' : `${FLIP_NAME[g.wheel]}を回す`; };

  /** フリップのボタンと設定 */
  function renderFlipChrome(flip) {
    const F = save.flip, g = F.game, s = F.settings, lock = L.flipOn(g);
    $('flLock').hidden = !lock;
    $('flipSettings').disabled = lock;
    if (document.activeElement !== $('flBase')) $('flBase').value = s.base;
    for (const b of $('flLimitSeg').children) b.setAttribute('aria-pressed', Number(b.dataset.v) === s.limit);
    slideTo($('flLimitSeg'));
    for (const b of $('flLenSeg').children) b.setAttribute('aria-pressed', b.dataset.v === s.len);
    slideTo($('flLenSeg'));
    for (const seg of document.querySelectorAll('.fl-pay-seg')) { for (const b of seg.children) b.setAttribute('aria-pressed', b.dataset.v === s.pay); slideTo(seg); }
    if (flip && !$('settingsModal').hidden) renderFlipTune(s);
    renderPeople();
  }

  /** 項目の名前。足す・引くは、基準ポイントの何倍かで書く */
  const flipItem = (k) => flipText(k, 1).replace('+', '＋');
  const FLIP_KIND = { '+': '足す', x: '掛ける', '-': '引く', '/': '割る' };
  const FLIP_TINT = { miss: '#6f7d9e', stop: '#17b868', lose: '#5d6a8b', reverse: '#e8203a', shield: '#7cc8f5', hot: 'linear-gradient(180deg, #ff9a2e, #c92a00)', '-': '#6f7d9e', '/': '#6f7d9e' };
  const flipTint = (k) => { const c = flipColor(k)[0]; return FLIP_TINT[k] || FLIP_TINT[k[0]] || (c === 'cSuper' ? RATE_RAINBOW : c === 'cDouble' ? '#f7b51d' : RATE_COLORS[Number(c.slice(5))][1]); };
  const FLIP_CHIP = { stop: 'b-stop', lose: 'b-flose', reverse: 'b-reverse', shield: 'b-fshield', hot: 'b-fhot' };
  let spreadTimer = 0;
  /** 平均値・平均連チャン数・分散度・勝負盤の項目。quick はスライダーを動かしている間で、分散度の両端を調べ直さない */
  function renderFlipTune(s, quick) {
    const a = L.flipStats(s, quick), r = L.flipRange(s), avg = points(a.avg, s.base), stuck = r.max - r.min < 1e-6, n = a.odds.length, max = L.CONFIG.flip.item.max;
    if (document.activeElement !== $('flAvg')) $('flAvg').value = avg;
    $('flAvgRange').disabled = $('flAvg').disabled = stuck;
    $('flAvgRange').value = stuck ? 500 : toPos(a.avg, r);
    $('flAvgRange').setAttribute('aria-valuetext', `${signed(avg)}点、基準の${times(a.avg)}`);
    $('flAvgTimes').textContent = `基準の${minus2(a.avg)}倍`;
    $('flAvgMin').textContent = signed(points(r.min, s.base));
    $('flAvgMax').textContent = signed(points(r.max, s.base));
    // 平均連チャン数。「自動」のときは、今の回数を表示するだけ
    const tr = L.flipTurnsRange(s, quick), turns = a.turns.toFixed(2), fixed = tr.max - tr.min < 1e-6, auto = s.turns === null;
    if (document.activeElement !== $('flTurns')) $('flTurns').value = turns;
    $('flTurnsRange').disabled = $('flTurns').disabled = $('flTurnsAuto').disabled = fixed && auto;
    $('flTurnsRange').value = fixed ? 500 : Math.round(1000 * clamp01((a.turns - tr.min) / (tr.max - tr.min)));
    $('flTurnsRange').setAttribute('aria-valuetext', `${turns}回${auto ? '（自動）' : ''}`);
    $('flTurnsNow').textContent = auto ? `自動で${turns}回` : `${turns}回に指定`;
    $('flTurnsAuto').setAttribute('aria-pressed', auto);
    $('flTurnsMin').textContent = `${tr.min.toFixed(2)}回`;
    $('flTurnsMax').textContent = `${tr.max.toFixed(2)}回`;
    $('flTurnsStuck').hidden = !fixed;
    $('flSpread').value = s.spread;
    $('flSpreadOut').textContent = Math.round(s.spread);
    clearTimeout(spreadTimer);
    if (!quick) spreadTimer = setTimeout(() => { const ok = L.flipSpreads(s); $('flSpread').disabled = !ok; $('flStuck').hidden = ok; }, 280);      // 開く動きや操作の邪魔をしない
    $('flTuneReset').disabled = s.avg === null && s.spread === 50 && auto && !s.items && !s.pins.length;
    $('flStPlus').textContent = pct(a.plus);
    $('flStSd').innerHTML = `±${fmt(points(a.sd, s.base))}<small>基準の${minus2(a.sd)}倍</small>`;
    $('flStHot').textContent = `${(a.hot * 100).toFixed(2)}%`;
    $('flStMax').textContent = `${(a.max * 100).toFixed(2)}%`;
    const next = (t) => pct(nextAt(t, s.len)), rise = L.CONFIG.flip.stage.rise;
    $('flRun').textContent = a.run === null ? '今の勝負盤には、激アツがありません。' : `ステージの平均は${a.run.toFixed(2)}連チャン。次も当たる確率は${next(1)}、${rise}連チャンからは${next(rise)}。途中で逆払いになる確率は${pct(a.back)}です。`;
    $('flStTop').innerHTML = `${fmt(s.base * s.limit)}<small>基準${fmt(s.base)} × 上限${s.limit}倍</small>`;
    const p = (k) => a.odds.reduce((x, o) => x + (o.k === k ? o.p : 0), 0);
    $('flRisk').textContent = `盾がないとき負ける確率 ${pct(p('lose') + p('reverse'))}`;
    $('flBar').innerHTML = a.odds.map((o) => `<i style="flex-grow:${o.p};background:${flipTint(o.k)}"></i>`).join('');
    flipList.render(a.odds.map((o) => ({
      id: o.k, num: FLIP_KIND[o.k[0]] ? o.k.slice(1) : null, prefix: flipItem(o.k)[0], name: flipItem(o.k), p: o.p, pinned: o.pinned, color: flipTint(o.k), keep: o.k === 'stop',
      label: `<span class="chip ${FLIP_CHIP[o.k]}">${flipItem(o.k)}</span>`,
    })));
    $('flKinds').textContent = `${n}項目（最大${max}）`;
    const groups = new Map();
    for (const k of L.FLIP_ORDER) if (!a.odds.some((o) => o.k === k)) { const g = FLIP_KIND[k[0]] || '特別なマス'; groups.set(g, (groups.get(g) || '') + `<option value="${k}">${flipItem(k)}</option>`); }
    const html = [...groups].map(([g, list]) => `<optgroup label="${g}">${list}</optgroup>`).join('');
    if ($('flNew').dataset.sig !== html) { $('flNew').dataset.sig = html; $('flNew').innerHTML = html; }
    $('flNew').disabled = $('flAddItem').disabled = n >= max;
  }

  function renderPeople() {
    const s = save.session;      // セッション中の参加者は「収支」で決める
    $('flInSession').hidden = !s;
    $('flPeople').hidden = $('flAdd').hidden = $('flPeopleNote').hidden = !!s;
    const F = save.flip, on = F.people.filter((x) => !x.out), R = L.CONFIG.flip.people, ul = $('flPeople'), key = JSON.stringify(F.people);
    $('flCount').textContent = `${on.length}人（${R.min}〜${R.max}人）`;
    $('flAdd').disabled = on.length >= R.max;
    if (ul.dataset.key === key && ul.childElementCount) return;      // 入力中の欄を作り直さない
    ul.dataset.key = key;
    ul.innerHTML = F.people.map((x) => (x.out
      ? `<li class="gone" data-id="${x.id}"><b>${esc(x.name)}（抜けた人）</b><span>${signed(x.sum)}</span><button type="button" class="back" aria-label="${esc(x.name)} を戻す">戻す</button></li>`
      : `<li data-id="${x.id}"><input class="field" type="text" maxlength="${R.name * 2}" autocomplete="off" enterkeyhint="done" value="${esc(x.name)}" aria-label="参加者の名前"><span>${signed(x.sum)}</span><button type="button" class="del" aria-label="${esc(x.name)} を外す"${on.length <= R.min ? ' disabled' : ''}>×</button></li>`)).join('');
  }

  /** 収支表の数字は省略しない。桁が多いほど小さくして、残りの幅を名前に使う */
  function sizeTable(body) {
    const n = Math.max(...[...body.querySelectorAll('td')].map((x) => x.textContent.length));
    body.parentNode.style.setProperty('--n', `${n <= 7 ? 16 : n <= 9 ? 14 : n <= 11 ? 12 : 11}px`);
    for (const x of body.querySelectorAll('th')) { x.style.fontSize = ''; for (let s = 13; s >= 10 && x.scrollWidth > x.clientWidth; s--) x.style.fontSize = `${s}px`; }
  }
  const flipStageName = (e) => STAGE_NAME[e.super ? 'hot2' : 'hot'];
  const upDown = (n) => (n > 0 ? 'up' : n < 0 ? 'down' : '');
  function renderFlipHistory() {
    const F = save.flip, lock = L.flipOn(F.game);
    $('flBest').textContent = F.best ? `${F.best}連チャン` : '−';
    $('flSums').innerHTML = F.people.map((x) => `<tr${x.out ? ' class="gone"' : ''}><th scope="row">${esc(x.name)}${x.out ? '（抜けた人）' : ''}</th><td>${x.top ? fmt(x.top) : '−'}</td><td class="${upDown(x.sum)}">${signed(x.sum)}</td></tr>`).join('');
    sizeTable($('flSums'));
    $('flSumAll').textContent = signed(F.people.reduce((a, x) => a + x.sum, 0));
    $('flUndo2').disabled = lock || !F.last;
    $('flReset').disabled = lock || !!save.session;
    $('flHistoryLock').hidden = !lock && !save.session;
    $('flHistoryLock').textContent = lock ? '取り消しとリセットは、ゲームが終わるとできます。' : 'セッション中の、フリップだけの収支です。リセットは、セッションが終わるとできます。';
    // 払う人の記録がない古い履歴は、人数だけを出す
    $('flipHistory').innerHTML = F.history.map((h) => `<li class="${h.result === 'stage' ? 'hotEnd' : h.result}"><span class="r cut">${FLIP_END[h.result]}　${esc(h.name)}</span><span class="d">${signed(h.delta)}</span><span class="m">${h.P}倍${h.pay ? `　1人あたり${fmt(h.pay)}` : ''}${h.payers ? (h.all ? '　総取り' : '') : `　${h.n}人`}</span>${h.stage ? `<span class="m st">${flipStageName(h.stage)} ${Number(h.stage.n)}連チャン　<i>${fmt(h.stage.from)}倍→${fmt(h.stage.to)}倍</i></span>` : ''}${h.payers ? `<span class="m pair"><i>回した人：${esc(h.name)}</i>　<i>払う人（${h.payers.length}人）：</i>${h.payers.map((x, i) => `<i>${esc(x)}${i < h.payers.length - 1 ? '・' : ''}</i>`).join('')}</span>` : ''}</li>`).join('')
      || '<li class="empty">まだ履歴がありません。1ゲーム終わるとここに残ります。</li>';
  }

  function showFlipResult() {
    const F = save.flip, g = F.game, f = g.finished, who = (F.people.find((x) => x.id === g.winner) || {}).name || (f.rows.find((r) => r[0] === g.winner) || [0, ''])[1];
    const n = f.rows.length - 1, S = save.session, booked = !!S && S.log.some((e) => e.g === g.id), T = booked ? seats() : null;      // セッション中の合計（x.sum）は、そのセッションのフリップの増減だけを足したもの
    phase = 'result';
    renderBooked(f, T);
    $('flipResult').dataset.r = f.result;
    $('flTitle').textContent = f.result === 'max' ? `MAX　上限${g.limit}倍に到達` : f.result === 'stop' ? 'STOP　獲得予定で確定' : f.result === 'stage' ? 'ステージ終了　獲得予定で確定' : f.result === 'take' ? '受け取り' : f.result === 'lose' ? '没収　0点で終了' : `逆払い　${n < 2 ? '相手' : g.all ? '全員' : `${n}人`}に支払い`;
    $('flWho').innerHTML = `回した人（${esc(who)}）の増減${f.run > 1 ? `<span class="badge n">${f.run}連勝</span>` : ''}`;
    $('flRows').innerHTML = f.rows.map(([id, name, d]) => { const x = F.people.find((y) => y.id === id), t = x ? x.sum : 0; return `<tr${id === g.winner ? ' class="who"' : ''}><th scope="row"><span class="tag${id === g.winner ? '">回' : ' pay">払'}</span>${(f.tops || []).includes(id) ? '<span class="tag top" aria-label="最高獲得を更新">★<b>最高</b></span>' : ''}${esc(x ? x.name : name)}</th><td class="${upDown(d)}">${signed(d)}</td><td>${signed(t)}</td></tr>`; }).join('')
      // 選ばれなかった人と、収支が残っている抜けた人は「—」
      + F.people.filter((x) => (!x.out || x.sum !== 0) && !f.rows.some((r) => r[0] === x.id)).map((x) => `<tr class="${x.out ? 'gone' : 'off'}"><th scope="row"><span class="tag none">払</span>${esc(x.name)}</th><td>—</td><td>${signed(x.sum)}</td></tr>`).join('');
    $('flSumName').textContent = T ? 'フリップ合計' : '合計';
    $('flSumName').parentNode.querySelector('b').textContent = T ? 'セッション' : '収支表';
    $('flTopNote').hidden = !(f.tops || []).length;
    $('flUndo').disabled = !F.last || F.last.id !== g.id;
    $('flipResult').hidden = false;
    sizeTable($('flRows'));
    fit($('flTitle'));
    fit($('flWho'));
    setNum('flDelta', signed(f.delta));
    setNum('flPay', fmt(f.pay));
    setCalc($('flCalc'), g);
    const e = f.stage;
    $('flStage').hidden = !e;
    if (e) { $('flStage').innerHTML = `<b>${flipStageName(e)}</b><span>${e.n}連チャン</span><span>${fmt(e.from * g.base)}→${fmt(e.to * g.base)}</span>`; fit($('flStage')); }
    for (const el of $('flBooked').children) if (!el.hidden) fit(el);
    $('flRows').parentNode.parentNode.scrollTop = 0;
    $('live').textContent = `${FLIP_END[f.result]}。${who} ${signed(f.delta)}、1人あたりの支払い ${fmt(f.pay)}、払う人 ${n}人`;
    readyAt = performance.now() + 350;
    renderAll();
    updateInert();
    $('flipAgain').focus({ preventScroll: true });
  }

  /** セッションに反映したことと、この精算で負け可能額を超えた人を知らせる。T がないのは、反映していないとき */
  function renderBooked(f, T) {
    const box = $('flBooked'), [b, p] = box.children, app = T && save.session.log.at(-1).by === 'app';
    box.hidden = !save.session;
    if (!save.session) return;
    b.textContent = T ? `セッションに反映しました${app ? '' : '（チップで精算）'} ›` : 'セッションの前に始めたので、反映していません ›';
    const over = app ? f.rows.filter((r) => r[2] < 0 && T.get(r[0]).left !== null && T.get(r[0]).left < 0).map((r) => T.get(r[0]).name) : [];
    p.hidden = !over.length;
    p.textContent = `${whoList(over)}が、負け可能額を超えました`;
  }

  function showRateResult() {
    const R = save.rate.result;
    phase = 'result';
    $('rateResult').dataset.r = R.rank === R.of - 1 ? 'complete' : 'rate';
    $('rrTitle').textContent = R.rank === R.of - 1 ? '最高額のレートに決定' : 'レート決定';
    $('rrChance').textContent = `この金額が出る確率は ${pct(R.chance)} でした`;
    $('rateResult').hidden = false;
    setNum('rrValue', fmt(R.value));
    $('live').textContent = `レート ${fmt(R.value)} に決定`;
    readyAt = performance.now() + 350;
    renderAll();
    updateInert();
    $('rateAgain').focus({ preventScroll: true });
  }

  /* ---------------- 平均点数と分散度合い ----------------
   * 項目は盤面ごとに編集する。スライダーを動かしている間は仮の設定で表示だけ更新し、離したときに保存する */
  const WHEEL_NAME = { normal: '通常', kakuhen: '確変', super: '超確変', noKakuhen: '通常' };
  let editKey = 'normal';      // 項目を編集している盤面
  const CURVE = 2.4;      // 平均の範囲は上に長いので、低い側を細かく動かせるようにする
  const toAvg = (pos, r) => r.min + (r.max - r.min) * Math.pow(pos / 1000, CURVE);
  const toPos = (avg, r) => Math.round(1000 * Math.pow(clamp01((avg - r.min) / (r.max - r.min)), 1 / CURVE));
  const minus2 = (v) => (v < 0 ? '−' : '') + (Math.round(Math.abs(v) * 100) / 100).toLocaleString('ja-JP');
  const points = (ratio, base) => { const v = ratio * base, k = base < 100 ? 10 : 1; return Math.round(v * k) / k + 0; };

  function renderTune(s) {
    const a = L.analyze(s), r = L.avgRange(s), avg = points(a.avg, s.base), stuck = r.max - r.min < 1e-6;
    if (document.activeElement !== $('avg')) $('avg').value = avg;
    $('avgRange').disabled = $('avg').disabled = stuck;
    $('avgRange').value = stuck ? 500 : toPos(a.avg, r);
    $('avgRange').setAttribute('aria-valuetext', `${signed(avg)}点`);
    $('avgMin').textContent = signed(points(r.min, s.base));
    $('avgMax').textContent = signed(points(r.max, s.base));
    $('rateRange').disabled = !a.spreadWorks;
    $('rateRange').value = s.spread;
    $('rateOut').textContent = `${Math.round(s.spread)}`;
    $('chainStuck').hidden = a.spreadWorks;
    $('tuneReset').disabled = s.avg === null && s.spread === 50 && !s.items && !Object.keys(s.pins).length
      && ['reverse', 'zero'].every((k) => s.split[k] === L.CONFIG.defaults.split[k]);
    $('stPlus').textContent = pct(a.plus);
    setNum('stSd', `±${fmt(points(a.sd, s.base))}`);
    $('stKaku').textContent = pct(a.kakuhen);
    $('stComp').textContent = pct(a.complete);
    renderWithReward(s, a);
    renderChainItems(s, a);
  }
  /** 報酬込みの期待値。内訳の足し算が合うように、失う分は丸めたあとの差で出す */
  function renderWithReward(s, a) {
    const r = L.rewardStats(s), at = (x) => points(x, s.base), had = s.bonus, avg = at(r.avg), only = at(a.avg), loss = at(had / s.base + a.avg) - avg;
    $('wrTimes').textContent = `基準の${minus2(r.avg)}倍`;      // 右の文字を先に入れて、残りの幅に合わせる
    setNum('wrAvg', `${signed(avg)}点`);
    $('wrParts').hidden = $('wrVs').hidden = !s.bonus;
    $('wrParts').innerHTML = `<span>報酬 ${signed(had)}</span><span>ルーレットの平均 ${signed(only)}</span>${s.hold === 'bet' ? `<span>報酬を失うことで下がる量 −${fmt(loss)}</span>` : ''}`;
    setNum('wrSd', `±${fmt(at(r.sd))}`);
    $('wrBelow').textContent = `${(r.below * 100).toFixed(2)}%`;
    for (const [id, how] of [['wrKeep', 'keep'], ['wrBet', 'bet']]) {
      setNum(id, signed(at(L.rewardStats(s, how).avg)));
      $(id).parentNode.classList.toggle('on', how === s.hold);
    }
  }

  const itemClass = (k) => (/^x/.test(k) ? 'x' : k);
  const ITEM_COLOR = { stop: '#17b868', x: '#f7b51d', kakuhen: '#9a3df0', super: RATE_RAINBOW, reverse: '#e8203a', zero: '#6f7d9e', double: '#f2600c', revive: '#e8277f' };
  function renderChainItems(s, a) {
    const keys = Object.keys(a.odds);
    if (!keys.includes(editKey)) editKey = keys[0];
    const odds = a.odds[editKey], IC = L.CONFIG.item;
    $('wheelSeg').hidden = keys.length < 2;
    if ($('wheelSeg').dataset.sig !== keys.join()) {
      $('wheelSeg').dataset.sig = keys.join();
      $('wheelSeg').innerHTML = keys.map((k) => `<button type="button" data-v="${k}">${WHEEL_NAME[k]}</button>`).join('');
    }
    for (const b of $('wheelSeg').children) b.setAttribute('aria-pressed', b.dataset.v === editKey);
    slideTo($('wheelSeg'));
    const split = L.splitOf(s), go = odds.reduce((x, o) => x + (o.k === 'kakuhen' ? (o.p * split[0]) / 1000 : L.multOf(o.k) ? o.p : 0), 0);
    $('oddsBars').innerHTML = `<div class="odds"><p><b>${WHEEL_NAME[editKey]}ルーレット</b><span>${editKey === 'kakuhen' || editKey === 'super' ? 'ストックなしで続く確率' : '継続率'} ${pct(go)}</span></p>`
      + `<div class="bar">${odds.map((o) => `<i style="flex-grow:${o.p};background:${ITEM_COLOR[itemClass(o.k)]}"></i>`).join('')}</div></div>`;
    chainList.render(odds.map((o) => ({
      id: o.k, num: /^x/.test(o.k) ? o.k[1] : null, name: itemName(o.k), p: o.p, pinned: o.pinned, color: ITEM_COLOR[itemClass(o.k)],
      label: `<span class="chip b-${itemClass(o.k)}">${cellOf(o.k).label}</span>`,
    })));
    $('chainCount').textContent = `${odds.length}項目（最大${IC.max}）`;
    const rest = [...L.CONFIG.addable[editKey], 'x2', 'x3', 'x4', 'x5', 'x6', 'x7', 'x8', 'x9'].filter((k) => !odds.some((o) => o.k === k));
    const html = rest.map((k) => `<option value="${k}">${itemName(k)}</option>`).join('');
    if ($('chainNew').dataset.sig !== html) { $('chainNew').dataset.sig = html; $('chainNew').innerHTML = html; }
    $('chainNew').disabled = $('chainAdd').disabled = odds.length >= IC.max;
    //「確変?!」の分岐の割合
    $('splitBox').hidden = !keys.some((k) => a.odds[k].some((o) => o.k === 'kakuhen'));
    L.BRANCHES.forEach((k, i) => {
      const li = $('splitBox').querySelector(`li[data-v="${k}"]`), el = li.querySelector('.pc');
      li.querySelector('i').style.transform = `scaleX(${split[i] / Math.max(...split)})`;
      if (el !== document.activeElement) el.value = (split[i] / 10).toFixed(1);
    });
  }

  const SHOW_NAME = { panel: ['青', 'パネル'], door: ['緑', '連打突破'], croon: ['赤', '段階クルーン'], notice: ['虹', '確定告知'] };
  const RESULT_NAME = { stop: 'STOP', reverse: '逆払い', zero: '×0 帳消し', complete: 'COMPLETE' };
  /** 終わり方の名前。報酬も失ったときは、それがわかる文にする */
  const endName = (r, W, hold) => (W && hold === 'bet' && LOST_TOO[r]) || RESULT_NAME[r];
  const LOST_TOO = { zero: '×0 報酬ごと帳消し', reverse: '報酬ごと逆払い' };
  const badges = (k, s) => (k ? '<span class="badge k">確変</span>' : '') + (s ? '<span class="badge s">超確変</span>' : '');

  function renderRecords() {
    const R = save.records, s = save.settings, a = L.analyze(s);
    setNum('recTotal', signed(R.total));
    $('recBest').textContent = `${R.best}回`; setNum('recTop', R.top === null ? '−' : signed(R.top));
    $('recStage').textContent = R.stage ? `${R.stage}回` : '−';
    setNum('recGames', `${fmt(R.games)}回`);
    setNum('recAvg', R.games ? signed(Math.round(R.sum / R.games)) : '—');
    setNum('recAll', R.all[0] ? signed(Math.round(R.all[1] / R.all[0])) : '—');
    $('recPlus').textContent = R.games ? pct(R.plus / R.games) : '—';
    $('recShows').innerHTML = Object.entries(R.shows).map(([k, [n, hit]]) => `<li data-k="${k}"><b>${SHOW_NAME[k][0]}</b><span>${SHOW_NAME[k][1]}</span><span>確変 <i>${n ? pct(hit / n) : '—'}</i></span><small>${fmt(n)}回出て、${fmt(hit)}回確変</small></li>`).join('');
    $('recTheory').textContent = `今の設定での計算値は、${s.bonus ? `報酬込みの平均${signed(points(L.rewardStats(s).avg, s.base))}点・ルーレットだけの` : ''}平均${signed(points(a.avg, s.base))}点・プラス率${pct(a.plus)}です。`;
  }

  /** ステージの結果：名前、連チャン数、そこで増えた倍率 */
  const stageSaid = (e) => `${STAGE_NAME[e.super ? 'super' : 'kakuhen']} ${Number(e.n)}連チャン　×${fmt(e.from)}→×${fmt(e.to)}`;
  function renderHistory() {
    $('historyList').innerHTML = save.history.map((h) => `<li class="${h.result}${h.result !== 'stop' && h.stake && totalOf(h) > 0 ? ' kept' : ''}"><span class="r">${endName(h.result, h.stake, h.hold)}${badges(h.kakuhen, h.super)}${h.shows && h.shows.length ? `<span class="sh" role="img" aria-label="確変?!の演出 ${h.shows.map((k) => SHOW_NAME[k][1]).join('、')}">${h.shows.map((k) => `<b data-k="${k}">${SHOW_NAME[k][0]}</b>`).join('')}</span>` : ''}</span>`
      + `<span class="d">${signed(totalOf(h))}${h.stake ? `<small>ルーレット ${signed(h.delta)}</small>` : ''}</span><span class="m">${h.via === true ? '確変?!から　' : ''}${Number(h.chain)}連チャン　×${fmt(h.mult)}</span>${h.stage ? `<span class="m st">${stageSaid(h.stage)}</span>` : ''}</li>`).join('')
      || '<li class="empty">まだ履歴がありません。1ゲーム終わるとここに残ります。</li>';
  }

  /** 止まったマスを順に並べる。「確変?!」から逆払い・×0 になったときは、分岐の前も書く。長いときは最後が見える位置から */
  function showFlow(g) {
    const box = $('resFlow'), f = g.finished, k = g.steps.slice(), wins = k.reduce((n, x) => n + (/^(stop|zero|reverse|saved|savedRev|revive)$/.test(x) ? 0 : x === 'double' ? 2 : 1), 0);
    const say = { kakuhen: '確変', saved: 'STOP→復活', savedRev: '逆払い→復活', revive2: '復活＋1→×2', double2: 'ダブル→×2' }, as = { saved: 'revive', savedRev: 'revive', revive2: 'revive', double2: 'double' };      // ストックや上限で、効果が変わったマス
    const list = k.map((x) => say[x] || cellOf(x).label), cls = k.map((x) => as[x] || x);
    if (f.via && k.length) { list.splice(-1, 0, '確変?!'); cls.splice(-1, 0, 'kakuhen'); }
    if (f.result === 'complete') { list.push('COMPLETE'); cls.push('super'); }
    const cut = g.cut || wins < g.chain;      // 更新前に途中まで遊んでいたゲームは、そこまでの流れが残っていない
    box.hidden = !list.length;
    box.firstElementChild.innerHTML = (cut ? '<li class="more">…</li>' : '') + list.map((t, i) => { const c = cellOf(cls[i]); return `<li><b style="color:${c.ink};background:${wheel.paint(c.fill)}">${esc(t)}</b></li>`; }).join('');
    const long = box.scrollWidth > box.clientWidth + 1;
    if (long) box.tabIndex = 0; else box.removeAttribute('tabindex');
    box.setAttribute('aria-label', `今回の流れ ${list.join('、')}`);
    flowEnd();
  }
  function flowEnd() { const b = $('resFlow'); b.scrollLeft = b.scrollWidth; flowEdge(); }
  function flowEdge() { const b = $('resFlow'); b.classList.toggle('l', b.scrollLeft > 2); b.classList.toggle('r', b.scrollLeft < b.scrollWidth - b.clientWidth - 2); }

  function showResult() {
    const g = save.game, f = g.finished, W = g.bonus || 0, all = totalOf(f), lost = W > 0 && g.hold === 'bet' && !!LOST_TOO[f.result], kept = W > 0 && !lost && !!LOST_TOO[f.result];
    phase = 'result';
    $('result').dataset.r = f.result;
    $('resTitle').textContent = f.result === 'complete' ? `COMPLETE　${g.limit}連チャン達成` : f.result === 'stop' ? '獲得ポイント' : (f.via ? '確変?! → ' : '') + (lost ? LOST_TOO[f.result].replace(' ', '　') : f.result === 'zero' ? (kept ? '×0　ルーレット分 帳消し' : '×0　帳消し') : kept && all > 0 ? '逆払い　報酬は残った!' : '逆払い');
    $('result').toggleAttribute('data-kept', kept && all > 0);
    $('result').classList.toggle('has-reward', W > 0);
    $('resSplit').hidden = !W;
    $('resTotalName').textContent = W ? '合計ポイント' : '合計';
    $('resRewardName').textContent = lost ? (f.result === 'zero' ? `報酬（${fmt(W)}を失った）` : '報酬（失った）') : 'ルーレット前の報酬';
    $('resChain').textContent = `${g.chain}回`;
    $('resBest').hidden = !(f.newBest || f.newTop);
    $('resBest').lastElementChild.textContent = [f.newTop && '最高点', f.newBest && '最高連チャン'].filter(Boolean).join('・');
    $('result').hidden = false;
    fit($('resTitle'));
    $('resStage').hidden = !f.stage;
    if (f.stage) { $('resStage').innerHTML = `<b>${STAGE_NAME[f.stage.super ? 'super' : 'kakuhen']}</b><span>${f.stage.n}連チャン</span><span>×${fmt(f.stage.from)}→×${fmt(f.stage.to)}</span>`; fit($('resStage')); }
    showFlow(g);
    if (W) { setNum('resReward', signed(f.reward)); setNum('resRoulette', signed(f.delta)); setNum('resSum', signed(all)); }
    setNum('resDelta', signed(all));      // 幅を測るため、表示してから入れる
    setNum('resMult', f.result === 'zero' ? '×0' : `×${fmt(g.mult)}`);
    countNum('resTotal', save.records.total - all, save.records.total);
    $('live').textContent = `${endName(f.result, W, g.hold)} ${W ? `合計 ${signed(all)}ポイント。報酬 ${signed(f.reward)}、ルーレット ${signed(f.delta)}` : `${signed(f.delta)}ポイント`}`;
    readyAt = performance.now() + 350;    // スキップの連打で誤って次へ進まないように
    renderAll();
    updateInert();
    $('again').focus({ preventScroll: true });
  }

  /* ================================================================
   * 演出の部品
   * ================================================================ */
  const layer = $('fxText');
  const text = {
    /** 奥から飛び出す巨大文字。sizes は --u 単位 */
    title(lines, cls, sizes) {
      const d = document.createElement('div');
      d.className = `title ${cls}`;
      lines.forEach((t, i) => {
        const l = this.line(t, cls);
        l.style.animationDelay = `${i * 0.13}s`;
        d.append(l);
      });
      layer.append(d);
      lines.forEach((t, i) => fitLine(d.children[i], sizes[i] || sizes[0]));
      document.body.classList.add('fx-title');      // 下の文字と重ならないように、数値と盤を引っ込める
      return d;
    },
    line(t, cls) {
      const l = document.createElement('div');
      l.className = `t-line ${cls}`;
      for (const c of ['s2', 's1', 'f']) { const s = document.createElement('span'); s.className = c; s.textContent = t; l.append(s); }
      return l;
    },
    /** 文字を小さくして画面の上へ移す。盤は見せ、数値は隠したままにする */
    up(d) { d.classList.add('up'); document.body.classList.add('fx-up'); },
    info(big, small) {
      const d = document.createElement('div');
      d.className = 'info';
      const b = document.createElement('div'); b.className = 'big'; b.textContent = big; d.append(b);
      if (small && small.length) { const s = document.createElement('div'); s.className = 'sm'; for (const t of small) { const e = document.createElement('span'); e.textContent = t; s.append(e); } d.append(s); }
      layer.append(d);
      // 1行に入らないときだけ小さくし、高速再生のボタンにかかるときだけ左へずらす
      const W = layer.clientWidth, room = fastBox.x - 8 - W * 0.02;
      let wide = 0;
      for (const x of d.children) {
        x.style.width = 'max-content';
        const k = room / x.offsetWidth;
        if (k < 1) x.style.fontSize = `${parseFloat(getComputedStyle(x).fontSize) * k * 0.99}px`;
        wide = Math.max(wide, x.offsetWidth);
      }
      const over = (W + wide) / 2 - (fastBox.x - 8);
      if (over > 0) d.style.paddingRight = `${over * 2}px`;
      return d;
    },
    cutin() { const d = document.createElement('div'); d.className = 'cutin'; layer.append(d); },
    callout(t, cls) {
      const d = this.title([t], cls, [Math.min(15, fitSize(t, 15) * 0.86)]);
      d.className = 'callout';
      document.body.classList.remove('fx-title');
      let sec = 0;
      const task = addTask((dt) => { sec += dt * warp(); if (sec >= 0.95) { tasks.delete(task); d.remove(); } });
    },
    clear() { layer.textContent = ''; document.body.classList.remove('fx-title', 'fx-up', 'fx-crack'); },
  };
  /** 端末のフォントで実際の幅を測り、縁取りと傾きを含めて画面に収まる大きさにする。数字は一番広い 8 で測る */
  function fitLine(l, size) {
    const f = l.lastElementChild, t = f.textContent;
    l.style.fontSize = `calc(var(--u) * ${size})`;
    f.textContent = t.replace(/\d/g, '8');
    const w = f.offsetWidth + parseFloat(getComputedStyle(l).fontSize) * 0.3, k = Math.min(1, (layer.clientWidth * 0.97) / w);
    f.textContent = t;
    if (k < 1) l.style.fontSize = `calc(var(--u) * ${(size * k).toFixed(3)})`;
    l.fit = { size, len: t.length };
  }
  const setLine = (titleEl, i, t) => {
    const l = titleEl.children[i];
    for (const s of l.children) s.textContent = t;
    if (t.length !== l.fit.len && !l.fit.keep) fitLine(l, l.fit.size);
  };
  /** 数字を動かしている間、大きさを今のまま変えない */
  const keepSize = (titleEl, i, t) => { titleEl.children[i].fit.keep = true; setLine(titleEl, i, t); };

  function dim(color, a, sec) {
    const el = $('dim');
    el.style.transitionDuration = `${sec || 0}s`;
    el.style.backgroundColor = color;
    el.style.opacity = a;
  }
  function freeze(on, hush) {
    $('app').classList.toggle('frozen', on);
    $('app').classList.toggle('hush', on && hush !== false);
  }

  /* ---------------- タイムライン ----------------
   * 演出は「結果を保存し終えた後」にだけ再生する見た目の処理（「確変?!」だけは、タップした瞬間に c.decide で保存する）。
   * 途中でスキップしても cleanup が確定済みの状態へ画面を揃える。 */
  let active = null;
  /** lead は、前の演出が前置きを済ませているときに飛ばす秒数 */
  function play(name, c, lead) {
    FX.adapt();
    return new Promise((done) => {
      const cues = [], spans = [];
      pace = BIG.includes(name) || stageLost(name, c) ? FAST.big : FAST.show;
      setSlow(save.settings.climax && isClimax(name, c));
      let t = lead || 0, over = false;
      let hold = null;       // タップを待つ所。sec で時間を止めて fn を毎回呼ぶ。タップするか fn が true を返すと、続きが流れる
      const safe = (fn, a) => { try { fn(a); } catch (e) { console.error(`演出 ${name}`, e); } };
      let mash = null, guard = 250;
      const at = (sec, fn) => { cues.push({ sec, fn }); cues.sort((a, b) => a.sec - b.sec); };
      const during = (from, len, fn) => spans.push({ from, len, fn, end: false });
      let total = 0;
      const more = {
        /** hold のあと、sec までのタップを fn に渡す（その間はスキップにならない） */
        press(sec, fn) { mash = { sec, fn }; if (!hold) $('skip').classList.add('stop'); },
        /** 結果が決まってから続きを組み立てる演出が、終わりの時刻を決める */
        end(sec) { total = sec; },
      };
      safe(() => { total = EFFECTS[name](c, at, during, (sec, fn, o) => { hold = Object.assign({ sec, fn, held: 0, label: 'タップで止める', guard: 250 }, o); }, more) || 0; });

      const task = addTask((dt) => {
        const step = dt * (fast && !slow ? pace : save.settings.short ? SHORT_RATE : 1);      // 速さは毎コマ読む
        t += step;
        if (hold && t >= hold.sec) {
          t = hold.sec;
          if (!hold.held) { $('skip').classList.add('stop'); $('skip').setAttribute('aria-label', hold.label); }
          hold.held += dt;
        }
        if (mash && !hold && t >= mash.sec) { mash = null; born = performance.now(); guard = 900; unlabel(); }      // 勢いで続いた連打を、スキップにしない
        if (mash && !hold && fast && (mash.wait = (mash.wait || 0) + step) >= 0.28) { mash.wait = 0; safe(mash.fn); }      // 高速中は、連打も自動で進める
        while (cues.length && cues[0].sec <= t) safe(cues.shift().fn);
        for (const s of spans) if (!s.end && t >= s.from) { const u = clamp01((t - s.from) / s.len); if (u >= 1) s.end = true; safe(s.fn, u); }
        if (hold && hold.held) { let end = false; safe(() => { end = hold.fn(dt * warp()); }); if (end) release(); return; }
        if (t >= total) finish(false);
      });
      function release() {
        const { guard: g, done } = hold;
        guard = g;
        hold = null;
        born = performance.now();
        if (!mash) unlabel();
        if (done) safe(done);      // 次のコマを待たず、触れたその場で確定する
      }
      function unlabel() {
        $('skip').classList.remove('stop');
        $('skip').removeAttribute('aria-label');
      }
      function finish(skipped) {
        if (over) return;
        over = true;
        tasks.delete(task);
        active = null;
        setSlow(false);
        call.close();
        $('skip').hidden = true;
        document.body.classList.remove('fx-on');
        FX.also(null);
        stage = null;
        unlabel();
        if (name !== 'branch' || skipped || !link) text.clear();      // ひびが入った画面は、次の演出が始まるまで残す
        if (name !== 'branch' || skipped) dim('#000', 0, skipped ? 0 : 0.2);      // 分岐のあとは、暗いまま結果の演出へつなぐ
        freeze(false);
        if (skipped) { SFX.silence(); FX.clear(); link = null; }
        if (name !== 'branch') FX.calm(false);
        // この演出が見せるべき最終状態へ揃える
        if (c.finish) c.finish();
        else {
          const v = c.views[name] || c.after;
          renderHud(v);
          wheel.show(v, v.finished ? c.key : undefined);
        }
        done();
      }
      let born = performance.now();
      active = {
        /** タップを演出に渡す。受け取るものがなければ false */
        stop() {
          if (hold) { if (hold.held < 0.2) return false; release(); return true; }
          if (mash) { safe(mash.fn); return true; }
          return false;
        },
        skip() {
          if (hold) { if (!hold.held) t = hold.sec; else this.stop(); }      // 前置きだけ飛ばす。針はタップで止める
          else if (mash) this.stop();
          else if (performance.now() - born > guard) finish(true);
        },
      };
      $('skip').classList.remove('stop');
      $('skip').hidden = false;
      document.body.classList.add('fx-on');
    });
  }

  /** マスを1枚ずつ裏返して別の配分へ変える */
  function flipWheel(during, from, g, gap, startIndex) {
    // 盤面によってマスの数が違うので、多いほうに揃えてから裏返す。終わると show() が本来の盤面に戻す
    const goal = L.tableOf(g), n = Math.max(goal.cells.length, wheel.cells.length), { cells: next, w: to } = splitTo(goal, n);
    let start = null;
    during(from, (n - 1) * gap + 0.22, (u) => {
      if (!start) { wheel.grow(n); start = wheel.weights.slice(); }
      if (start.length === n && start.some((x, i) => x !== to[i])) wheel.layout(to.map((x, i) => start[i] + (x - start[i]) * u));
    });
    for (let k = 0; k < n; k++) {
      const i = (startIndex + k) % n;
      let swapped = false;
      during(from + k * gap, 0.22, (u) => {
        if (u >= 0.5 && !swapped) { swapped = true; wheel.swap(i, next[i]); SFX.flip(k); }
        wheel.scale(i, Math.max(0.02, Math.abs(Math.cos(u * Math.PI))));
      });
    }
  }
  /* ---- フリップの演出の部品。毎コマ動かすのは transform と opacity だけ ---- */
  const coinsOf = (P) => (P ? Math.min(15, Math.round(2 + 13 * Math.log(P) / Math.log(100))) : 0);
  const U = () => Math.min(FX.W / 100, FX.H * 0.0062, 6);      // CSS の --u と同じ
  /** 数字の下に積む硬貨。n 枚を3列に置く */
  function coinPile(n) {
    const box = document.createElement('div'), u = U();
    box.className = 'coins';
    const list = Array.from({ length: n }, (_, i) => {
      const el = document.createElement('i'), x = [0, -17, 17][i % 3] * u, y = -Math.floor(i / 3) * 2.7 * u;
      el.style.zIndex = i;
      box.append(el);
      const c = { el, x, y, set(dx, dy, turn, a) { el.style.transform = `translate(${x + dx}px, ${y + dy}px) rotate(${turn}deg)`; el.style.opacity = a; } };
      c.set(0, 0, 0, 1);
      return c;
    });
    layer.append(box);
    return { u, list };
  }
  /** el と同じ見た目のかけらを作り、元を隠して飛び散らせる */
  function breakEl(el, cols, rows) {
    el.style.visibility = 'hidden';
    if (reduced.matches) return () => {};
    const r = el.getBoundingClientRect(), box = document.createElement('div'), list = [];
    box.className = 'shards';
    Object.assign(box.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` });
    const at = (i, n, other) => (i === 0 ? -14 : i === n ? 114 : (i / n) * 100 + Math.sin(i * 7.3 + other * 4.1) * (22 / n));
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      const c = el.cloneNode(true), pt = (i, j) => `${at(i, cols, j)}% ${at(j, rows, i)}%`;
      c.style.visibility = ''; c.style.animation = 'none';
      c.style.clipPath = c.style.webkitClipPath = `polygon(${pt(x, y)}, ${pt(x + 1, y)}, ${pt(x + 1, y + 1)}, ${pt(x, y + 1)})`;
      c.style.transformOrigin = `${((x + 0.5) / cols) * 100}% ${((y + 0.5) / rows) * 100}%`;
      box.append(c);
      list.push({ c, vx: ((x + 0.5) / cols - 0.5) * rnd(260, 520) + rnd(-40, 40), vy: -rnd(60, 260), w: rnd(-260, 260) });
    }
    layer.append(box);
    return (u, sec) => {
      const t = u * sec;
      for (const k of list) { k.c.style.transform = `translate(${k.vx * t}px, ${k.vy * t + 620 * t * t}px) rotate(${k.w * t}deg)`; k.c.style.opacity = 1 - u * u; }
      if (u >= 1) box.remove();
    };
  }
  function shieldEl() {
    const d = document.createElement('div');
    d.className = 'fl-guard';
    d.innerHTML = '<svg viewBox="0 0 40 46" aria-hidden="true"><defs><linearGradient id="gS" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="var(--metal-1)"/><stop offset=".45" stop-color="var(--metal-3)"/><stop offset="1" stop-color="var(--metal-5)"/></linearGradient></defs><path d="M20 1.500 37.500 7.500v14.500c0 11-7.200 18.500-17.500 22.500-10.300-4-17.500-11.500-17.500-22.500V7.500Z" fill="var(--metal-7)"/><path d="M20 4 35 9.200v12.800c0 9.500-6 16-15 19.700-9-3.700-15-10.200-15-19.700V9.200Z" fill="url(#gS)"/><path d="M20 8.500v28.500c-6.600-3.200-11-8.100-11-15V12.200Z" fill="#fff" opacity=".28"/><path d="m20 13 2.600 5.400 5.900.8-4.300 4.100 1 5.900-5.200-2.800-5.200 2.800 1-5.900-4.300-4.100 5.900-.8Z" fill="var(--coin-rim)"/></svg>';
    layer.append(d);
    return d;
  }
  /* 演出の強さ。0 弱（1.0秒まで。閃光と揺れなし）、1 中（1.6秒まで）、2 強（2.8秒まで。始まる前に HUSH 秒の静止と無音） */
  const HUSH = 0.3;
  const hush = (at, c) => { at(0, () => { SFX.silence(); freeze(true); wheel.focus(c.index); }); at(HUSH, () => freeze(false)); };
  /** 獲得予定の大きな段階（10倍・30倍・50倍）を超えた瞬間の盛り上げ。計算の注記も、ここでまとめて1回だけ出す */
  function levelUp(c, at, T, power) {
    const v = L.flipLevel(c.after.P), e = flipEdge(c);
    if (v <= L.flipLevel(c.before.P)) { if (e) at(T, () => text.info(e)); return; }
    at(T, () => {
      const x = FX.W / 2, y = FX.H / 2, cols = [TINT.gold, TINT.fire, TINT.thunder, TINT.rainbow][v];
      document.body.dataset.theme = FLIP_THEME[v];
      if (power) { FX.flash(cols[0], 0.3 + v * 0.1, 0.45); FX.shake(5 + v * 4); FX.rays(x, y, cols, 1.2, 0.14 + v * 0.03); }
      FX.ring(x, y, cols[0], 420 + v * 90, 0.8, 24); FX.confetti(30 + v * 30, cols);
      SFX.fanfare(v * 3); if (power) (v === 1 ? SFX.fire : v === 2 ? SFX.thunder : SFX.shimmer)(); vibrate(power ? [50, 30, 50, 30, 60 + v * 50] : 60);
      text.info(`${L.CONFIG.flip.levels[v - 1]}倍突破!`, e ? [e] : []);
    });
  }
  const flipEdge = (c) => ({ low: '1倍より下にはならない', up: '端数は切り上げ', high: `上限${c.after.limit}倍` }[c.step && c.step.edge]);

  const multChange = (c) => `×${fmt(c.before.mult)} → ×${fmt(c.after.mult)}`;
  /** ステージに入った：負けになるマスのうち、次の盤にはないものを砕く */
  function sweep(g) {
    const bad = wheel.cells.map((t, i) => ((t === 'reverse' || t === 'zero') && !L.tableOf(g).cells.includes(t) ? i : -1)).filter((i) => i >= 0);
    bad.forEach((i) => { FX.breakCell(i); wheel.hide(i); });
    if (bad.length) { SFX.shatter(); FX.shake(10); vibrate(70); }
  }
  /** 復活ストックの大きな印。盾の印と同じく、真ん中に置く */
  function gemEl() {
    const d = document.createElement('div');
    d.className = 'fl-guard gem';
    d.innerHTML = GEM;
    layer.append(d);
    return d;
  }
  /** 0（報酬があるときは報酬の額 start）から target まで数える */
  function countUp(during, from, len, el, line, target, start) {
    let lastTick = -1;
    during(from, len, (u) => {
      const e = 1 - Math.pow(1 - u, 3), k = Math.floor(u * 18);
      setLine(el(), line, (target < 0 ? '−' : '+') + fmt(Math.round((start || 0) + (target - (start || 0)) * e)));
      if (k !== lastTick) { lastTick = k; SFX.count(u); }
    });
  }
  /** 金額の桁数に合わせた文字サイズ */
  const moneySize = (n) => Math.min(30, 150 / (signed(n).length + 0.5));

  /* ================================================================
   * 演出本体。戻り値は長さ（秒）
   * ================================================================ */
  /* ================================================================
   *「確変?!」の4つの演出（青：パネル、緑：連打突破、赤：段階クルーン、虹：確定告知）
   * 演出の種類と割合は、回転前に logic.js が選んで保存してある。ここでは見せ方だけを決める。
   * 結果は 0〜1 の位置 x が1つだけで決まる。x は「タップした瞬間の位置 s」＋「移動量 D」＋「ずれ slip」。
   * slip は毎回違い、回転前に logic.js が選んで保存してある（設定の「タイミングの影響」）。
   * ================================================================ */
  const BRANCH_TEXT = ['確変', '逆払い', '×0'], BRANCH_COLOR = ['#c884ff', '#ff2a44', '#aab6cf'];
  const INTRO = 1.2;      // 導入の長さ。このあと盤面が出て、タップを待つ
  /** 往復する針：折り返しをほどいた道のり s を、帯の上の位置 0〜1 に直す */
  const bounce = (s) => { const m = s - 2 * Math.floor(s / 2); return m <= 1 ? m : 2 - m; };
  /** 回る皿：1周を 0〜1 として直す */
  const around = (s) => s - Math.floor(s);
  const easeOut = (u, n) => 1 - Math.pow(1 - u, n || 3);

  /** 結果の区画の線上に見えないよう、表示する位置だけを内側へわずかに寄せる */
  function clearOf(split, i, x) {
    const from = split.slice(0, i).reduce((a, b) => a + b, 0) / 1000, w = split[i] / 1000, m = Math.min(0.016, w * 0.4);
    return Math.min(from + w - m, Math.max(from + m, x));
  }
  const svgText = (t, attr) => `<text ${attr}>${t}</text>`;
  const TITLE_COLORS = {      // [上, 中, 境, 下, 内側の縁, 外側の縁]
    blue: ['#fff', '#a9dcff', '#1f74ff', '#cbeaff', '#04194d', '#5fb4ff'],
    green: ['#fff', '#a5f7c1', '#0da552', '#d0ffde', '#00331a', '#4fe58e'],
    red: ['#fff', '#ffb0a6', '#e30f2c', '#ffd3cb', '#3d0008', '#ff5266'],
  };
  /** 「確変?!」の巨大文字を1枚の SVG で作る。色を変えるときは、重ねた別の1枚の透明度を切り替える */
  function titleSvg(t, color, id) {
    const c = TITLE_COLORS[color], grad = c
      ? `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset=".1" stop-color="${c[0]}"/><stop offset=".44" stop-color="${c[1]}"/><stop offset=".53" stop-color="${c[2]}"/><stop offset=".85" stop-color="${c[3]}"/></linearGradient>`
      : `<linearGradient id="${id}">${RAINBOW.map((k, i) => `<stop offset="${i / 6}" stop-color="${k}"/>`).join('')}</linearGradient>`;
    const [inner, outer] = c ? [c[4], c[5]] : ['#fff', 'var(--title-edge)'];
    return `<svg class="sv-t" data-c="${color}"><defs>${grad}</defs><g transform="skewX(-7)" font-size="100">`
      + svgText(t, `stroke="${outer}" stroke-width="19" fill="${outer}"`) + svgText(t, `stroke="${inner}" stroke-width="10" fill="${inner}"`) + svgText(t, `fill="url(#${id})"`) + '</g></svg>';
  }

  /** 演出の画面を作る。大きさはここで1回だけ測り、毎コマの処理では測らない */
  let stage = null;
  function makeStage(g, split, colors, sh) {
    const { w: bw, h: bh, html } = sh;
    const el = document.createElement('div');
    el.className = 'sv';
    const worth = [`×${fmt(g.mult)}→×${fmt(g.mult * 2)}`, ...(g.bonus ? ['reverse', 'zero'].map((r) => `合計${signed(L.totalIf(g, r))}`) : [`−${fmt(g.base * g.mult)}`, '0点になる'])];
    el.innerHTML = `<div class="sv-title">${colors.map((c, i) => titleSvg('確変?!', c, `svT${i}`)).join('')}<b class="sv-heat"></b></div>`
      + (html ? `<div class="sv-window"><div class="sv-board">${html}</div></div><b class="sv-ask"></b><div class="sv-stakes">${split.map((p, i) => (p > 0 ? `<span class="b-${L.BRANCHES[i]}">${BRANCH_TEXT[i]}\n${worth[i]}</span>` : '')).join('')}</div>` : '');
    layer.append(el);
    const title = el.firstElementChild, svgs = [...title.querySelectorAll('svg')], heat = title.querySelector('.sv-heat');
    const box = svgs[0].querySelector('g').getBBox(), pad = 15, vb = [box.x - pad - box.height * 0.02, box.y - pad * 0.4, box.width + pad * 2.4, box.height + pad * 0.8];
    svgs.forEach((s) => s.setAttribute('viewBox', vb.join(' ')));
    const board = el.querySelector('.sv-board'), ask = el.querySelector('.sv-ask'), stakes = el.querySelector('.sv-stakes');
    const v = { el, title, svgs, heat, board, ask, stakes };
    /** 題字を画面の中央に大きく置く */
    v.place = () => {
      const cs = getComputedStyle($('app')), W = v.W = FX.W, H = v.H = FX.H, wide = v.wide = W > H && H < 560;
      el.classList.toggle('wide', wide);
      v.safeT = parseFloat(cs.paddingTop) || 0; v.safeB = Math.max(12, parseFloat(cs.paddingBottom) || 0);
      // 横画面では、飛び出す動き（1.32倍）のときも、高速再生のボタンにかからない大きさにする
      const tw = v.tw = Math.min(W * 0.92, H * (wide ? 1.5 : 0.62), 560, wide ? Math.max(fastBox.x - 8 - W / 2, ((fastBox.y - 6 - H * 0.42) * vb[2]) / vb[3]) / 0.66 : 560), th = v.th = (tw * vb[3]) / vb[2];
      v.ty = H * (wide ? 0.42 : 0.44) - th / 2;
      Object.assign(title.style, { left: `${(W - tw) / 2}px`, top: `${v.ty}px`, width: `${tw}px`, height: `${th}px` });
      heat.style.fontSize = `${th * 0.36}px`;
    };
    /** 題字を上へ移し、盤面を出す。縦画面：上から 題字・盤面・指示・かかっているもの。横画面：左に文字、右に盤面 */
    v.open = () => {
      const { W, H, wide, safeT, safeB, tw, th } = v, col = wide ? W * 0.44 : W, small = wide ? Math.min(84, H * 0.22) : Math.min(100, H * (sh.tight ? 0.09 : 0.13)), k = Math.min(small / th, (col - 24) / tw);
      v.opened = true;
      title.style.transform = `translate(${(col - W) / 2}px,${safeT + (wide ? 14 : 6) + (th * k) / 2 - (v.ty + th / 2)}px) scale(${k})`;
      const top = safeT + 12 + th * k * (heat.textContent ? 1.5 : 1), foot = H - safeB - 22, stakeH = 46, askH = wide ? 52 : Math.min(48, H * 0.08);
      // 高速再生のボタンにかからないように、札はその左に、盤面と指示はその上（横画面では左か上の広いほう）に置く
      const stakeW = (wide ? col : Math.min(W, fastBox.x + 4)) - 24, low = Math.min(foot - stakeH - 8, fastBox.y - 6);
      Object.assign(stakes.style, { left: '12px', width: `${stakeW}px`, top: `${foot - stakeH}px`, maxWidth: '460px', marginLeft: `${Math.max(0, (stakeW - 460) / 2)}px` });
      const fits = (r) => Math.min((r.w - 10) / (bw * (sh.zoom || 1)), r.h / (bh * (wide ? sh.zoom || 1 : 1)), 1.35);
      const room = wide ? [{ x: col, y: safeT + 8, w: fastBox.x - 8 - col, h: foot - safeT - 8 }, { x: col, y: safeT + 8, w: W - col - 12, h: fastBox.y - safeT - 16 }].sort((a, b) => fits(b) - fits(a))[0] : { x: 0, y: top, w: W, h: low - askH - top };
      const s = v.k = fits(room);
      v.roomW = room.w;
      v.x = room.x + (room.w - bw * s) / 2;
      v.y = room.y + (room.h - bh * s) * (wide ? 0.5 : 0.45);
      Object.assign(board.style, { left: `${v.x}px`, top: `${v.y}px`, width: `${bw}px`, height: `${bh}px` });
      // 指示は、縦画面では盤面のすぐ下、横画面では左の列の中央
      const y = wide ? top + 8 + (foot - stakeH - top - 8 - askH) / 2 : Math.min(low - askH, v.y + bh * s + (H - bh * s) * 0.03);
      Object.assign(ask.style, { left: 0, width: `${col}px`, top: `${y}px`, height: `${askH}px`, lineHeight: `${askH}px`, fontSize: `${Math.min(askH * 0.78, col * 0.09, (col * 0.9) / sh.ask.length)}px` });
      v.zoom(1, bw / 2, bh / 2);
      for (const n of stakes.children) fit(n);
    };
    /** 画面の向きや大きさが変わったとき */
    v.again = () => { title.style.transition = 'none'; title.style.transform = ''; v.place(); if (v.opened) v.open(); if (v.lifted) v.lift(); };
    v.place();
    /** 盤面の拡大。ox, oy は拡大の中心（盤面の座標） */
    v.zoom = (z, ox, oy) => { if (reduced.matches) z = 1; v.view((1 - z) * ox * v.k, (1 - z) * oy * v.k, z); };
    /** カメラ。盤面の高さ cy を、盤面があった場所の中央に映す */
    v.look = (z, cy) => { if (reduced.matches) { z = 1; cy = bh / 2; } v.view((bw / 2) * (1 - z) * v.k, (bh / 2 - cy * z) * v.k, z); };
    v.view = (x, y, z) => { v.cam = { x, y, z }; board.style.transform = `translate(${x}px,${y}px) scale(${v.k * z})`; };
    /** 盤面が、点 (px, py) へ吸い込まれて消える */
    v.suck = (u, from, px, py) => { const z = from.z * (1 - u), d = (from.z - z) * v.k; v.view(from.x + px * d, from.y + py * d, z); };
    /** 盤面の座標を、今映っている画面の座標へ */
    v.at = (x, y) => ({ x: v.x + v.cam.x + x * v.k * v.cam.z, y: v.y + v.cam.y + y * v.k * v.cam.z });
    /** 指示の文字を、題字があった画面の上へ移す（縦画面） */
    v.lift = () => { v.lifted = true; if (!v.wide) ask.style.top = `${v.safeT + v.H * 0.035}px`; board.parentNode.style.clipPath = v.wide ? '' : `inset(0 0 ${v.H - fastBox.y + 8}px 0)`; };      // 拡大した盤面を、札と高速再生のボタンがある下の段には出さない
    v.say = (t, cls) => { ask.className = `sv-ask ${cls || ''}`; ask.textContent = t; if (cls) { void ask.offsetWidth; ask.classList.add('pop'); } };
    return v;
  }

  /** 円や扇の一部。a0, a1 は1周を1とした角度（右が0、時計回り） */
  function wedge(r0, r1, a0, a1) {
    const p = (r, a) => `${(Math.cos(a * 6.28319) * r).toFixed(2)} ${(Math.sin(a * 6.28319) * r).toFixed(2)}`, big = a1 - a0 > 0.5 ? 1 : 0;
    if (a1 - a0 > 0.9999) return `${wedge(r0, r1, a0, a0 + 0.5)}${wedge(r0, r1, a0 + 0.5, a0 + 0.9998)}`;
    return `M${p(r1, a0)}A${r1} ${r1} 0 ${big} 1 ${p(r1, a1)}L${p(r0, a1)}A${r0} ${r0} 0 ${big} 0 ${p(r0, a0)}Z`;
  }
  /** ひび。(x, y) から外へ伸びる n 本の折れ線 */
  function crackPath(x, y, n, len, turn0) {
    let d = '';
    for (let i = 0; i < n; i++) {
      let a = (turn0 || 0) + ((i + rnd(-0.3, 0.3)) / n) * 6.283, px = x, py = y;
      d += `M${x} ${y}`;
      for (let k = 0; k < 4; k++) { a += rnd(-0.5, 0.5); px += Math.cos(a) * len * 0.25; py += Math.sin(a) * len * 0.25; d += `L${px.toFixed(1)} ${py.toFixed(1)}`; if (k === 1) d += `l${(Math.cos(a + 0.9) * len * 0.2).toFixed(1)} ${(Math.sin(a + 0.9) * len * 0.2).toFixed(1)}M${px.toFixed(1)} ${py.toFixed(1)}`; }
    }
    return d;
  }

  /* 各演出は { w, h, html, colors, ask, label, V, D, pos, move, run } を返す。
   * V: 位置 s が1秒に進む量、D: タップしてから止まるまでに進む量（これに slip を足す）、pos: s を 0〜1 の位置に直す式 */
  const SHOWS = {
    /* ---- 青：パネル。光の枠が滑って止まる ---- */
    panel(split, c, slip) {
      // 同じ速さで流れ続け（1.02 + slip）、最後の T 秒でブレーキがかかる。ずれの分だけ、ブレーキの始まりが変わる
      const w = 330, h = 232, V = reduced.matches ? 1.2 : 2.4, T = 1.6, SLOW = (V * T) / 2, D = 1.02 + SLOW;
      let from = 0, seg = -1, v, cards, mark, x = 0;
      const html = split.map((p, i) => {
        if (!p) return '';
        const cw = (p / 1000) * w, left = from, wide = i < 2 ? (cw < 62 ? 0 : cw / (i ? 3.4 : 2.5)) : cw / 1.7, size = Math.min(34, wide || cw * 0.62);
        from += cw;
        return `<div class="pn b-${L.BRANCHES[i]}${wide ? '' : ' tall'}" data-i="${i}" style="left:${left}px;width:${cw}px;font-size:${size}px">${size < 9 ? '' : BRANCH_TEXT[i]}</div>`;
      }).join('') + '<div class="pn-mark"></div>';
      const move = (s) => {
        x = bounce(s);
        mark.style.transform = `translateX(${x * w}px)`;
        const i = L.branchAt(split, x);
        if (i !== seg) { seg = i; SFX.tick(0.5); }
      };
      return {
        w, h, html, V, D, pos: bounce, ask: 'タップでSTOP!', label: 'タップで光の枠を止める', zoom: 1.1,
        init(stage) { v = stage; cards = [...v.board.querySelectorAll('.pn')]; mark = v.board.querySelector('.pn-mark'); },
        move,
        run(s, x0, hit, at, during, R, reveal, close) {
          const x1 = clearOf(split, hit, x0), goal = s + D + slip + (x1 - x0) * (Math.floor(s + D + slip) % 2 ? -1 : 1);      // 補正は、同じ速さで流れる距離に入れておく
          const brake = Math.max(0, (goal - s - SLOW) / V), stop = R + brake + T;
          during(R, brake + T, (u) => { const t = u * (brake + T); move(u >= 1 ? goal : t < brake ? s + V * t : goal - SLOW * Math.pow(1 - (t - brake) / T, 2)); });
          at(stop - 0.6, () => { SFX.silence(); SFX.heart(1); vibrate(40); });
          at(stop - 0.2, () => { SFX.heart(1.2); vibrate(60); });
          during(stop - 0.6, 0.6, (u) => v.zoom(1 + 0.1 * u, w / 2, h / 2));
          const card = cards.find((n) => Number(n.dataset.i) === hit), cw = (split[hit] / 1000) * w, left = (split.slice(0, hit).reduce((a, b) => a + b, 0) / 1000) * w, px = x1 * w, y = 125;
          // 止まった針が札に突き刺さり、そこからひびが入る。このあと同じ点から、画面全体が割れる
          at(stop + 0.08, () => {
            for (const n of cards) if (n !== card) n.style.opacity = 0.16;
            card.classList.add('hit');
            mark.classList.add('stab');
            reveal(v.at(px, y));
            if (hit < 2) { card.insertAdjacentHTML('beforeend', `<svg class="pn-crack" viewBox="0 0 ${cw} 200"><path d="${crackPath(px - left, 100, 9, 90)}"/></svg>`); SFX.crack(); }
          });
          close(stop + 0.62, px, y);
        },
      };
    },
  };
  /* ---- 緑：連打突破。1打目のあと鉄の蓋が閉じ、最後の一撃で蓋ごと割れて、止まった針が見える ---- */
  SHOWS.door = (split, c, slip) => {
    const w = 320, h = 344, V = reduced.matches ? 0.7 : 1.5, D = reduced.matches ? 0.9 : 1.45, MASH = 1.8, STAGES = 7;
    const DX = 42, DY = 4, DW = 236, DH = 262;      // 扉の位置と大きさ
    const SHUT = 0.6, CLOSE = 0.16, TOTAL = STAGES - 2;      // 蓋が閉じ始める時刻、閉じる長さ、蓋に入るひびの数
    let v, meter, needle, door, cracks, glow, lid, dents, stage = 0, bonus = 0, seg = -1, from = 0;
    const parts = split.map((p, i) => {
      if (!p) return '';
      const a = 0.5 + from / 2000, b = a + p / 2000, m = (a + b) / 2, arc = (b - a) * 6.283 * 100, n = i < 2 ? 2 + i : 1.6, size = Math.min(26, (arc * 0.86) / n);
      from += p;
      const t = size < 10 ? '' : svgText(BRANCH_TEXT[i], `x="0" y="${size * 0.36}" font-size="${size}" fill="#fff" stroke="#1a0a24" stroke-width="4" transform="rotate(${m * 360 + 90}) translate(0 -98)"`);
      return `<path class="dr-q" data-i="${i}" d="${wedge(66, 130, a, b)}" fill="${['#9a3df0', '#e8203a', '#5d6a8b'][i]}" stroke="#fff" stroke-width="3"/>${t}`;
    }).join('');
    const rivet = (x, y) => `<circle cx="${x}" cy="${y}" r="4.5" fill="var(--rivet)" stroke="var(--metal-8)" stroke-width="1.5"/>`;
    const leaf = (x) => `<rect x="${x}" y="20" width="104" height="238" fill="url(#dA)" stroke="#0b1410" stroke-width="3"/>`
      + [36, 118, 200].map((y) => `<rect x="${x + 10}" y="${y}" width="84" height="${y > 190 ? 48 : 70}" fill="url(#dB)" stroke="#0b1410" stroke-width="2.5"/><path d="M${x + 12} ${y + 2}h80" stroke="#9fd9b8" stroke-opacity=".6" stroke-width="2"/>`).join('');
    const doorSvg = `<svg class="dr" viewBox="0 0 ${DW} ${DH}"><defs><linearGradient id="dA" x1="0" x2="1"><stop offset="0" stop-color="#3c6a55"/><stop offset=".5" stop-color="#1f4637"/><stop offset="1" stop-color="#15332a"/></linearGradient><linearGradient id="dB" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stop-color="#173a2d"/><stop offset="1" stop-color="#2d5a47"/></linearGradient><linearGradient id="dC" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stop-color="var(--fr-a)"/><stop offset=".5" stop-color="var(--metal-4)"/><stop offset="1" stop-color="var(--fr-c)"/></linearGradient></defs>`
      + `<path d="M0 ${DH}V24L24 0H${DW - 24}L${DW} 24V${DH}Z" fill="url(#dC)" stroke="var(--metal-9)" stroke-width="3"/>${leaf(14)}${leaf(118)}`
      + `<rect x="8" y="98" width="${DW - 16}" height="20" fill="url(#dC)" stroke="var(--metal-9)" stroke-width="2"/><rect x="8" y="180" width="${DW - 16}" height="18" fill="url(#dC)" stroke="var(--metal-9)" stroke-width="2"/>`
      + [20, 60, 100, 136, 176, 216].map((x) => rivet(x, 108) + rivet(x, 189)).join('') + `<circle cx="118" cy="148" r="26" fill="url(#dC)" stroke="var(--metal-9)" stroke-width="3"/><path d="M118 132l5 11 12 1-9 8 3 12-11-6-11 6 3-12-9-8 12-1z" fill="var(--metal-9)"/></svg>`;
    const HUB = 172;      // 叩き始めたあとの、針の軸の高さ。ひびは全部ここから伸びる
    const html = `<div class="dr-glow"></div>${doorSvg}<svg class="dr-crack" viewBox="0 0 ${DW} ${DH}">${Array.from({ length: STAGES }, (_, i) => { const d = crackPath(118, HUB - DY, 3, 105 + i * 16, i * 0.9 + 0.5); return `<g opacity="0"><path d="${d}" stroke="#07120d" stroke-width="7"/><path d="${d}" stroke="#eafff2" stroke-width="2.4"/></g>`; }).join('')}</svg>`
      + `<div class="dr-meter"><svg viewBox="-140 -140 280 156"><path d="${wedge(0, 138, 0.49, 1.01)}" fill="var(--meter)" stroke="var(--fx-lead)" stroke-width="3"/>${parts}<circle r="17" fill="var(--fx-lead)" stroke="var(--mark-ink)" stroke-width="4"/></svg><i></i>`
      + `<svg class="dr-lid" viewBox="-140 -140 280 156"><defs><linearGradient id="dL" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stop-color="#c3cbd8"/><stop offset=".45" stop-color="#6d7686"/><stop offset=".6" stop-color="#8d97a8"/><stop offset="1" stop-color="#3b424f"/></linearGradient></defs><path d="M-139 15V0A139 139 0 0 1 139 0V15Z" fill="url(#dL)" stroke="#11151d" stroke-width="3"/><path d="M-112 0A112 112 0 0 1 112 0M-60 0A60 60 0 0 1 60 0" fill="none" stroke="#1d232d" stroke-opacity=".6" stroke-width="4"/>${Array.from({ length: 9 }, (_, i) => { const a = Math.PI * (1 + (i + 0.5) / 9); return `<circle cx="${(Math.cos(a) * 125).toFixed(1)}" cy="${(Math.sin(a) * 125).toFixed(1)}" r="5" fill="#dfe5ee" stroke="#1d232d" stroke-width="2"/>`; }).join('')}${svgText('?!', 'y="-66" font-size="40" fill="#1d232d"')}`
      + `<g fill="none" stroke-linejoin="round">${Array.from({ length: TOTAL }, (_, i) => { const d = crackPath(rnd(-30, 30), rnd(-85, -45), 3, 60 + i * 9, i * 1.3); return `<g opacity="0"><path d="${d}" stroke="#0c0f15" stroke-width="5"/><path d="${d}" stroke="#f4f8ff" stroke-width="1.8"/></g>`; }).join('')}</g></svg></div>`;
    const turn = (x) => { needle.style.transform = `rotate(${x * 180 - 90}deg)`; };
    const move = (s) => {
      const x = bounce(s), i = L.branchAt(split, x);
      turn(x);
      if (i !== seg) { seg = i; SFX.tick(0.5); }
    };
    const crack = (n, P) => {
      while (stage < Math.min(STAGES, n)) {
        cracks[stage++].setAttribute('opacity', 1);
        if (stage > STAGES - TOTAL) dents[stage - 1 - STAGES + TOTAL].setAttribute('opacity', 1);
        const k = stage / STAGES;
        SFX.crack(); SFX.impact((0.3 + 0.45 * k) * P); FX.shake((4 + 9 * k) * P); vibrate(25 + 45 * k);
        motion(door, [{ transform: `scale(${1 - 0.02 - 0.03 * k})` }, { transform: 'none' }], 130);
      }
      motion(meter, [{ scale: 0.9 }, { scale: 1 }], 130);
      glow.style.opacity = 0.1 + 0.4 * (stage / STAGES);
    };
    return {
      w, h, html, V, D, pos: bounce, ask: '叩け!', label: 'タップで扉を叩く', press: MASH, move,
      init(stage0) { v = stage0; const b = v.board; meter = b.querySelector('.dr-meter'); needle = meter.querySelector('i'); door = b.querySelector('.dr'); cracks = [...b.querySelectorAll('.dr-crack g')]; glow = b.querySelector('.dr-glow'); lid = b.querySelector('.dr-lid'); dents = [...lid.querySelectorAll('g > g')]; },
      /** 2打目以降。ひびと音だけで、結果は変わらない */
      tap(P) { bonus++; SFX.impact(0.25 * P); vibrate(20); FX.shake(4); v.pulse(); crack(stage + (bonus % 2), P); },
      run(s, x0, hit, at, during, R, reveal, close, P, press) {
        const x1 = clearOf(split, hit, x0), H = R + MASH, revive = hit === 0 && (c.revive === undefined ? c.want === undefined && Math.random() < 0.15 : c.revive);
        const blow = H + 0.4, open = blow + (revive ? 1.25 : 0), K = reduced.matches ? 0.9 : 2;      // open: 蓋と扉が割れる時刻、K: 叩かれて走る針の速さ
        v.say('叩け!'); v.pulse = () => motion(v.ask, [{ transform: 'scale(1.35)' }, { transform: 'none' }], 120);
        crack(1, P);
        // 針が見えるのは、蓋が閉じるまで。閉じたあとで止まる位置に置き、割れるまで見せない
        during(R, SHUT + CLOSE, (u) => { if (u < 1) move(s + K * u * (SHUT + CLOSE)); else turn(x1); });
        during(R + SHUT, CLOSE, (u) => { lid.style.opacity = reduced.matches ? u : 1; if (!reduced.matches) lid.style.transform = `rotate(${180 * (1 - u * u)}deg)`; });
        at(R + SHUT + CLOSE, () => { SFX.impact(0.5); SFX.pin(0); FX.shake(6); vibrate(35); });
        during(R, 0.2, (u) => { meter.style.transform = `translateY(${(HUB - 236) * u}px) scale(${1 - 0.3 * u})`; });      // メーターが扉の錠前になる
        for (let i = 1; i < STAGES - 1; i++) at(R + (i / (STAGES - 1)) * MASH, () => crack(i + 1, P));      // 叩かなくても進む
        at(H, () => { SFX.silence(); v.say(''); });
        at(blow, () => { crack(STAGES, P); SFX.impact(1.1 * P); SFX.thunder(); FX.shake(17 * P); vibrate(120); });
        if (revive) {
          at(blow + 0.12, () => { press(open, () => { SFX.impact(0.3 * P); vibrate(30); FX.shake(5); }); SFX.silence(); v.el.classList.add('dark'); glow.style.opacity = 0; });
          at(blow + 0.5, () => { SFX.heart(1.2); vibrate([50, 80, 50]); });
          at(blow + 0.8, () => { v.say('もう一撃!', 'more'); SFX.riser(0.4); });
          at(open - 0.02, () => v.el.classList.remove('dark'));
        }
        // 針の先。止まったここから、扉と画面が割れる
        const a = (0.5 + x1 / 2) * 6.28319, px = w / 2 + Math.cos(a) * 98 * 0.7, py = HUB + Math.sin(a) * 98 * 0.7;
        at(open, () => {
          // 蓋と扉が同時に割れて飛び散る
          const P0 = (r, k) => { const b = Math.PI * (1 + k / 6), q = v.at(w / 2 + Math.cos(b) * r * 0.7, HUB + Math.sin(b) * r * 0.7); return [q.x, q.y]; };
          const D0 = (i, j) => { const q = v.at(DX + (DW * i) / 4, DY + (DH * j) / 4); return [q.x, q.y]; }, lids = [], doors = [], m = v.at(w / 2, HUB - 40);
          for (let k = 0; k < 6; k++) lids.push([P0(0, k), P0(75, k), P0(75, k + 1)], [P0(75, k), P0(139, k), P0(139, k + 1), P0(75, k + 1)]);
          for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) doors.push([D0(i, j), D0(i + 1, j), D0(i, j + 1)], [D0(i + 1, j), D0(i + 1, j + 1), D0(i, j + 1)]);
          document.body.classList.add('fx-crack');
          FX.fling(doors, m.x, m.y, '#1f4637', TINT.lead, 430, 0.8); FX.fling(lids, m.x, m.y, '#7b8596', '#f4f8ff', 560, 0.8);
          SFX.shatter();
          lid.style.opacity = door.style.opacity = 0; cracks[0].ownerSVGElement.style.opacity = 0;
          for (const q of meter.querySelectorAll('.dr-q')) if (Number(q.dataset.i) !== hit) q.style.opacity = 0.18;
          v.board.classList.add(['good', 'bad', 'off'][hit]);
          glow.style.opacity = hit === 2 ? 0 : 1;
          reveal(v.at(px, py));
          if (hit < 2) SFX.crack();
        });
        close(open + 0.5, px, py);
      },
    };
  };

  /* ---- 赤：段階クルーン。玉が皿を回って手前の穴に落ち、筒を通って次の皿へ出る ---- */
  SHOWS.croon = (split, c, slip) => {
    const FRONT = 0.25, HR = 60, HOLES = 8;      // FRONT: 玉が落ちる向き（手前）、HR: 穴の位置（皿の半径を100とする）、HOLES: 皿1枚の穴のおよその数
    const [pk, pr, pz] = split, pass = pk + pr, two = pr > 0 && pz > 0, w = 320, h = two ? 474 : 420;
    const FALL = 0.7, O1 = two ? 1.1 : 2.5, DROP = 0.62, O2 = 2.6, V = reduced.matches ? 0.25 : 0.42, D = V * (FALL + O1);
    // 皿ごとの区画。[割合, 文字, 皿の色, 穴のふちの色]。片方の割合が 0 なら皿は1つ
    const K = [pk, '確変', '#8a2be2', '#f0d4ff'], REV = [pr, '逆払い', '#d3152f', '#ffc9ce'], ZERO = [pz, '×0', '#3a4463', '#c3cce0'];
    const dishes = two ? [{ y: 186, rx: 130, ry: 74, list: [[pass, '通過', '#0b7f9e', '#c9f6ff'], ZERO] }, { y: 376, rx: 122, ry: 68, list: [K, REV] }]
      : [{ y: 290, rx: 142, ry: 88, list: [K, pr > 0 ? REV : ZERO] }];
    for (const d of dishes) {
      const all = d.list.reduce((a, q) => a + q[0], 0);
      d.split = d.list.map((q) => (q[0] / all) * 1000);
      d.count = d.split.map((p) => Math.max(1, Math.round((p / 1000) * HOLES)));      // 区画の広さに合わせた穴の数。区画の中に等間隔で並べる
    }
    /** 皿 d の区画 q で、位置 x から一番近い穴。{ j: 何番目, a: 皿の上の向き } */
    const holeOf = (d, q, x) => {
      const from = q ? d.split[0] / 1000 : 0, f = d.split[q] / 1000, n = d.count[q], j = Math.min(n - 1, Math.max(0, Math.floor(((x - from) / f) * n)));
      return { j, a: from + ((j + 0.5) / n) * f };
    };
    const dishSvg = (d) => {
      let a = 0, face = '', holes = '';
      d.list.forEach(([, t, color, lip], q) => {
        const f = d.split[q] / 1000, n = d.count[q], arc = (f / n) * 6.283, r = Math.max(6, Math.min(14, arc * HR * 0.4)), size = Math.min(18, (arc * 86 * 0.92) / (t.length === 3 ? 2.9 : t === '×0' ? 1.5 : 2.1));
        face += `<path class="cr-s" d="${wedge(30, 98, a, a + f)}" fill="${color}" stroke="#fff" stroke-width="${f > 0.99 ? 0 : 2}"/>`;
        for (let j = 0; j < n; j++) {
          holes += `<g class="cr-h" data-h="${q}-${j}" transform="rotate(${(a + ((j + 0.5) / n) * f) * 360 - 90})"><g transform="translate(0 ${HR})"><circle class="cr-on" r="${r + 8}" fill="#fff"/><circle r="${r + 3}" fill="${lip}"/><circle r="${r}" fill="var(--dish-pit)"/><path d="M${-r * 0.8} ${r * 0.35}A${r} ${r} 0 0 0 ${r * 0.8} ${r * 0.35}" fill="none" stroke="${lip}" stroke-opacity=".45" stroke-width="2"/></g>`
            + `${size < 7 ? '' : svgText(t, `y="${86 + size * 0.36}" font-size="${size}" fill="#fff" stroke="#0c0414" stroke-width="3.5"`)}</g>`;
        }
        a += f;
      });
      return `<svg class="cr-dish" viewBox="-100 -100 200 200" style="left:${160 - d.rx}px;top:${d.y - d.rx}px;width:${d.rx * 2}px;height:${d.rx * 2}px"><circle r="99" fill="var(--dish)"/>${face}${holes}<circle r="27" fill="url(#crM)" stroke="var(--fx-lead)" stroke-width="3"/><path d="M0 -21L5 -5 21 0 5 5 0 21 -5 5 -21 0 -5 -5Z" fill="var(--metal-7c)" fill-opacity=".7"/></svg>`;
    };
    // 釘。玉は毎回同じ釘に当たって、1つ目の皿の奥の決まった場所へ入る
    const first = dishes[0], top = first.y - first.ry - 22, rows = two ? 3 : 6, ENTRY = 0.69;
    const pins = Array.from({ length: rows }, (_, r) => Array.from({ length: r % 2 ? 6 : 7 }, (_, i) => [160 + (i - (r % 2 ? 2.5 : 3)) * 36, 42 + ((top - 42) * r) / (rows - 1)]));
    const ang = (a) => [Math.cos(a * 6.28319), Math.sin(a * 6.28319)], on = (d, a, r) => { const q = ang(a); return [160 + q[0] * d.rx * r, d.y + q[1] * d.ry * r]; };
    const route = [[160, 16], ...pins.map((l, r) => (r % 2 ? [149, l[2][1] - 10] : r % 4 ? [131, l[2][1] - 10] : [167, l[3][1] - 10])), on(first, ENTRY, 0.93)];
    /** 0〜1周のうち、向き a から b までの余り */
    const rest = (a, b) => around(b - a);
    const bowl = (d) => `<ellipse cx="160" cy="${d.y + 15}" rx="${d.rx + 9}" ry="${d.ry + 9}" fill="var(--dish-foot)"/><ellipse cx="160" cy="${d.y + 6}" rx="${d.rx + 8}" ry="${d.ry + 8}" fill="url(#crG)" stroke="var(--metal-8b)" stroke-width="2"/><ellipse cx="160" cy="${d.y}" rx="${d.rx + 2}" ry="${d.ry + 2}" fill="var(--dish-hole)"/>`;
    const neck = first.y + first.ry;      // 1つ目の皿の手前のふち。その下に、次の皿へ玉を送る筒を付ける
    const back = `<svg class="cr-back" viewBox="0 0 ${w} ${h}"><defs><linearGradient id="crG" x1="0" x2="1"><stop offset="0" stop-color="var(--metal-6)"/><stop offset=".25" stop-color="var(--metal-2)"/><stop offset=".5" stop-color="var(--metal-4b)"/><stop offset=".75" stop-color="var(--metal-1b)"/><stop offset="1" stop-color="var(--fr-c)"/></linearGradient><radialGradient id="crM" cx=".35" cy=".3"><stop offset="0" stop-color="var(--metal-1b)"/><stop offset=".5" stop-color="var(--metal-3b)"/><stop offset="1" stop-color="var(--metal-7b)"/></radialGradient><linearGradient id="crP" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="var(--dish-box)"/><stop offset="1" stop-color="var(--dish-box-lo)"/></linearGradient></defs>`
      + `<rect x="3" y="3" width="${w - 6}" height="${h - 6}" rx="26" fill="url(#crP)" stroke="url(#crG)" stroke-width="6"/>`
      + `<path d="M146 6h28v16l-6 8h-16l-6-8z" fill="url(#crG)" stroke="var(--metal-8b)" stroke-width="2"/>`
      + pins.flat().map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3.6" fill="url(#crM)" stroke="var(--mark-ink)" stroke-width="1"/>`).join('')
      + (two ? `<path d="M112 ${neck}h96l-27 31v9h-42v-9z" fill="url(#crG)" stroke="var(--metal-8b)" stroke-width="2"/><ellipse cx="160" cy="${neck + 40}" rx="20" ry="5" fill="var(--dish-pit)" stroke="var(--metal-2)" stroke-width="2"/>` : '')
      + dishes.map(bowl).join('') + '</svg>';
    const html = `${back}${dishes.map(dishSvg).join('')}<svg class="cr-mark" viewBox="0 0 30 24" style="left:146px;top:${neck + 2}px;width:28px;height:22px"><path d="M15 2L27 21H3Z" fill="var(--mark)" stroke="var(--mark-ink)" stroke-width="3"/></svg><div class="cr-glow"></div><div class="cr-ball"></div>`;
    let v, ball, els, glow, spin2 = Math.random(), idle = 0, seg = -1;
    const tilt = (n, a) => { els[n].style.transform = `scaleY(${dishes[n].ry / dishes[n].rx}) rotate(${a * 360}deg)`; };
    const put = (p, k) => { ball.style.transform = `translate(${p[0]}px,${p[1]}px) scale(${k === undefined ? 1 : k})`; };
    const W2 = reduced.matches ? -0.12 : -0.2, smooth = (u) => u * u * (3 - 2 * u), mix = (a, b, u) => a + (b - a) * u;
    return {
      w, h, html, V, D, pos: around, ask: 'タップで玉を落とす!', label: 'タップで玉を落とす', tight: true,
      init(stage) { v = stage; ball = v.board.querySelector('.cr-ball'); els = [...v.board.querySelectorAll('.cr-dish')]; glow = v.board.querySelector('.cr-glow'); },
      /** s は「1つ目の皿の、手前（▲）にある位置」。皿が回ると進む */
      move(s, dt) {
        idle += dt; tilt(0, FRONT - s);
        if (two) tilt(1, spin2 += W2 * dt);
        put([160, 15 + (reduced.matches ? 0 : Math.abs(Math.sin(idle * 5)) * -3)]);
        const i = L.branchAt([...first.split, 0], around(s));
        if (i !== seg) { seg = i; SFX.tick(0.3); }
      },
      run(s, x0, hit, at, during, R, reveal, close, P) {
        const q1 = two ? (hit === 2 ? 1 : 0) : (hit ? 1 : 0), h1 = holeOf(first, q1, x0), LAND = FALL + O1, T1 = R + LAND;
        // ずれの分だけ、皿の回る速さを最初から少し変える（g は 0→1。なめらかに変わり始め、あとは一定）。皿が止まったり戻ったりするときは、1周先の同じ位置にする
        const RAMP = 0.25, g = (u) => (u < RAMP ? (u * u) / (2 * RAMP) : u - RAMP / 2) / (1 - RAMP / 2), more = 1 / (1 - RAMP / 2) / LAND;
        const skew = V + slip * more < 0.08 ? slip + 1 : slip, spot = (t) => s + V * t + skew * g(t / LAND);
        // 玉は、止まる位置 x0 から一番近い穴へ転がる。皿の奥の、いつも同じ所から回り始める
        const extra1 = (two ? 1 : 2) + rest(FRONT - spot(FALL) + h1.a, ENTRY), step = (route.length - 1) / FALL;
        for (let i = 1; i < route.length - 1; i++) at(R + i / step, () => { SFX.pin(i); FX.shake(1.5); });
        at(R + FALL, () => { SFX.pin(0); SFX.impact(0.3); });
        const ticks = (from, len, extra, pow) => { for (let n = 1; n < extra * 3; n++) at(from + len * (1 - Math.pow(1 - n / (extra * 3), 1 / (pow || 2.4))), () => SFX.roll(n / (extra * 3))); };
        ticks(R + FALL, O1, extra1);
        /** 皿 d の上を回る玉。a は皿の向き、goal は落ちる穴の向き。最後は穴のほうへ寄っていく */
        const orbit = (d, a, goal, extra, u, pow) => put(on(d, a + goal + extra * Math.pow(1 - u, pow || 2.4), 0.93 - (0.93 - HR / 100) * Math.pow(clamp01((u - 0.7) / 0.3), 2)));
        during(R, LAND, (u) => {
          const t = u * LAND, a = FRONT - spot(t);
          tilt(0, a);
          if (t < FALL) {
            const k = Math.min(route.length - 1.0001, t * step), i = Math.floor(k), f = k - i, A = route[i], B = route[i + 1], hop = i ? 9 : 0;
            put([A[0] + (B[0] - A[0]) * f, A[1] + (B[1] - A[1]) * f * f - hop * 4 * f * (1 - f) * (1 - f)]);
          } else orbit(first, a, h1.a, extra1, (t - FALL) / O1);
        });
        /* カメラ：玉がいる皿を大きく映し、玉と一緒に次の皿へ下りる */
        const Z = dishes.map((d) => Math.min(1.6, (v.roomW - 6) / (2 * (d.rx + 10) * v.k), v.wide ? 1.2 : 9));
        at(R + 0.15, () => { v.el.classList.add('near'); v.lift(); v.say(two ? '「通過」の穴へ!' : '「確変」の穴へ!', 'aim'); });
        during(R + 0.15, 0.7, (u) => { const e = smooth(u); v.look(mix(1, Z[0], e), mix(h / 2, first.y, e)); });
        const push = (z, d, t) => during(t - 0.9, 0.9, (u) => v.look(z * (1 + 0.07 * u), d.y));
        const hearts = (t) => { at(t - 0.7, () => { SFX.silence(); SFX.heart(1); vibrate(40); }); at(t - 0.25, () => { SFX.heart(1.25); vibrate(60); }); };
        /** 玉が n 枚目の皿の穴に落ちる。落ちた穴だけを光らせ、ほかを暗くする。dir(u) は落ちている間の皿の向き */
        const sink = (t, n, q, hole, dir) => {
          const d = dishes[n];
          during(t, 0.24, (u) => { const p = on(d, dir(u) + hole.a, HR / 100); tilt(n, dir(u)); put([p[0], p[1] + 5 * u], 1 - 0.5 * u); ball.style.opacity = 1 - clamp01((u - 0.55) / 0.45); });
          at(t + 0.06, () => { els[n].querySelector(`[data-h="${q}-${hole.j}"]`).classList.add('on'); els[n].classList.add('done'); SFX.pin(2); SFX.impact(0.5); });
        };
        /** 最後の発表。落ちた穴から光があふれ、同じ穴から画面が割れる */
        const finale = (t, n, q, hole, dir) => {
          const d = dishes[n], p = on(d, dir(1) + hole.a, HR / 100);
          sink(t, n, q, hole, dir);
          at(t + 0.2, () => {
            const o = v.at(p[0], p[1]);
            glow.className = `cr-glow r${hit}`; glow.style.left = `${p[0] - 120}px`; glow.style.top = `${p[1] - 120}px`;
            reveal(o);
            if (hit === 0) { FX.burst({ x: o.x, y: o.y, n: 25, speed: 760 * P, colors: TINT.kaku, life: 1, size: 15, dir: -1.57, spread: 0.35 }); FX.rays(o.x, o.y, TINT.kaku, 0.9, 0.28); }
          });
          during(t + 0.2, 0.35, (u) => { glow.style.opacity = easeOut(u) * (hit === 2 ? 1 : 0.85); });
          close(t + 0.85, p[0], p[1]);
        };
        const end1 = FRONT - spot(LAND), slow = (u) => end1 - (V + skew * more) * 0.08 * easeOut(u);      // 玉が落ちるとき、皿も止まる
        hearts(T1); push(Z[0], first, T1);
        if (!two || hit === 2) {      // 皿が1つのとき、または1つ目の皿で×0に落ちたとき
          if (two) during(R, LAND, (u) => tilt(1, spin2 + W2 * u * LAND));
          finale(T1, 0, q1, h1, slow);
          return;
        }
        const T2 = T1 + DROP, d2 = dishes[1], h2 = holeOf(d2, hit, x0 / (pass / 1000)), ENDT = LAND + DROP + O2;
        // 2つ目の皿の始まりの向きは毎回ばらばら。落ちるときに穴が手前へ来るよう、回る速さだけを最初から少し変える
        const adj = around(FRONT - h2.a - spin2 - W2 * ENDT + 0.5) - 0.5, turn = (t) => spin2 + W2 * t + adj * smooth(t / ENDT);
        during(R, ENDT, (u) => tilt(1, turn(u * ENDT)));
        sink(T1, 0, 0, h1, slow);
        at(T1 + 0.1, () => { v.say('通過!', 'more'); SFX.chain(4); FX.flash('#9ceeff', 0.4, 0.3); FX.shake(8 * P); vibrate([40, 30, 60]); const p = on(first, slow(1) + h1.a, HR / 100), o = v.at(p[0], p[1]); FX.burst({ x: o.x, y: o.y, n: 20, speed: 380, colors: TINT.gold, life: 0.7, size: 12 }); });
        during(T1 + 0.16, 0.56, (u) => { const e = smooth(u); v.look(mix(Z[0] * 1.07, Z[1], e), mix(first.y, d2.y, e)); });
        // 筒の口から出て、2つ目の皿の奥のふちへ落ちる
        const mouth = [160, neck + 42], land = on(d2, 0.75, 0.93);
        during(T1 + 0.36, DROP - 0.36, (u) => { ball.style.opacity = 1; put([mouth[0], mouth[1] + (land[1] - mouth[1]) * u * u], 0.8 + 0.2 * u); });
        at(T1 + 0.36, () => SFX.pin(1));
        at(T2, () => { SFX.pin(0); SFX.impact(0.25); });
        at(T2 + 0.35, () => v.say('「確変」の穴へ!', 'aim'));
        const extra2 = 2 + rest(turn(LAND + DROP) + h2.a, 0.75);
        ticks(T2, O2, extra2, 2.9);
        during(T2, O2, (u) => orbit(d2, turn(LAND + DROP + u * O2), h2.a, extra2, u, 2.9));
        hearts(T2 + O2); push(Z[1], d2, T2 + O2);
        const end2 = turn(ENDT);
        finale(T2 + O2, 1, hit, h2, (u) => end2 + W2 * 0.08 * easeOut(u));
      },
    };
  };

  /* ---- 虹：確定告知。タップを待たず、必ず確変 ---- */
  SHOWS.notice = (split, c) => ({
    w: 0, h: 0, colors: ['blue'],
    play(e) {
      const { at, P } = e;
      at(0, () => c.decide(L.randomSpot()));      // ほかの演出と同じ手順で、位置を渡して保存する
      at(0.3, () => {
        e.start(); e.step(0);
        const v = e.v, box = v.svgs[0], q = document.createElement('div');
        // 「確変」と「?!」を別々に動かせるよう、同じ絵を2枚に分けて重ねる
        q.className = 'sv-part'; q.innerHTML = box.outerHTML; v.title.append(q);
        q.firstChild.querySelectorAll('text').forEach((t) => { t.innerHTML = '<tspan visibility="hidden">確変</tspan>?!'; });
        box.querySelectorAll('text').forEach((t) => { t.innerHTML = '確変<tspan visibility="hidden">?!</tspan>'; });
        v.part = q;
      });
      at(0.62, () => { SFX.silence(); FX.pause(true); e.v.el.classList.add('still'); });      // 約0.5秒、完全に止まる
      at(1.12, () => {
        FX.pause(false);
        const v = e.v, W = FX.W, H = FX.H, r = v.part.firstChild.lastElementChild.getBoundingClientRect(), x0 = r.left + r.width * 0.64, y0 = r.top, w = r.width * 0.36, h = r.height, polys = [];
        for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) { const a = [x0 + (w * i) / 3, y0 + (h * j) / 4], b = [a[0] + w / 3, a[1]], d = [a[0], a[1] + h / 4]; polys.push([a, b, d], [b, [b[0], d[1]], d]); }
        FX.fling(polys, x0 + w / 2, y0 + h / 2, '#1f74ff', '#d8f0ff', 420, 0.9);
        v.el.classList.remove('still');
        v.part.style.opacity = 0; v.svgs[0].style.opacity = 0;
        v.title.insertAdjacentHTML('beforeend', titleSvg('確変!!', 'rainbow', 'svR'));
        v.title.lastElementChild.setAttribute('viewBox', v.svgs[0].getAttribute('viewBox'));
        dim(TINT.dimKaku3, 0.86, 0.05);
        FX.flash('#fff', 0.95, 0.6); FX.shake(20 * P); SFX.shatter(); SFX.premium(); SFX.impact(1.1 * P); vibrate([150, 40, 150, 40, 320]);
        FX.rays(W / 2, H * 0.44, RAINBOW, 1.5, 0.36);
        RAINBOW.slice(0, 5).forEach((k, i) => FX.ring(W / 2, H * 0.44, k, 300 + i * 70, 0.6 + i * 0.1, 18));
        FX.burst({ x: W / 2, y: H * 0.44, n: 56, speed: 760 * P, colors: RAINBOW, life: 1.2, size: 17 });
      });
      at(1.4, () => FX.confetti(40, RAINBOW));
      e.close(2.05, () => ({ x: FX.W / 2, y: FX.H * 0.44 }), 0);
    },
  });

  /** 割れた破片の色（演出ごとの背景に合わせる） */
  const fillOf = (show) => ({ panel: TINT.fillPanel, door: '#1f4637', croon: TINT.fillCroon, notice: TINT.fillNotice }[show]);
  /** 分岐の演出が残したひび { o: 起点, m: 網目, off: ひびを消す, fill }。次の演出は、これを割って始まる */
  let link = null;
  const breakLink = (k, edge, speed) => { k.off(); SFX.shatter(); FX.fling(k.m.polys, k.o.x, k.o.y, k.fill, edge, speed, 1.15); };

  /** 盤を丸ごと裏返す。横に縮みきったところで、ゲーム g の盤に替える */
  function turnOver(at, T, g) {
    const o = wheel.center();
    at(T, () => { SFX.flip(0); motion($('frame'), [{ transform: 'none' }, { transform: 'scale(.02, 1.06)', offset: 0.75 }, { transform: 'scale(.02, 1.06)' }], 280, 'ease-in'); });
    at(T + 0.21, () => { wheel.showFlip(g); SFX.flip(7); SFX.impact(0.5); motion($('frame'), [{ transform: 'scale(.02, 1.06)' }, { transform: 'scale(1.05)', offset: 0.7 }, { transform: 'none' }], 330, 'ease-out'); FX.ring(o.x, o.y, TINT.shardHot, 420, 0.6, 22); });
  }
  /* 激アツの当たりに共通：見出し（連チャン数と点数）、点数が積み上がる動き、注記 */
  function winTitle(c, cls, big, small) {
    const n = `${c.after.stage.t}連チャン`, to = fmt(c.after.P * c.after.base), t = text.title([n, to], cls, [fitSize(n, big), fitSize(to, small)]);
    t.children[1].className = 't-line c-gold';
    keepSize(t, 1, fmt(c.before.P * c.before.base));
    return t;
  }
  function pileUp(c, during, from, len, title) {
    const base = c.after.base, a = c.before.P, b = c.after.P, n1 = Math.max(3, coinsOf(b)), n0 = Math.min(coinsOf(a), n1 - 3);
    let pile = null, tick = -1;
    during(from, len, (u) => {
      if (!pile) { pile = coinPile(n1); pile.list.slice(n0).forEach((x) => x.set(0, 0, 0, 0)); }
      setLine(title(), 1, fmt(Math.round((a + (b - a) * u) * base)));
      for (let i = n0; i < n1; i++) { const v = clamp01((u * (n1 - n0 + 2) - (i - n0)) / 2), h = reduced.matches ? 0 : Math.pow(1 - v, 2); pile.list[i].set(0, -h * 40 * pile.u, 0, Math.min(1, v * 4)); }
      const q = Math.floor(u * 7); if (q !== tick) { tick = q; SFX.coin(q); }
    });
  }
  function winNote(c) {
    const v = L.flipLevel(c.after.P), up = v > L.flipLevel(c.before.P), e = flipEdge(c);
    text.info(up ? `${L.CONFIG.flip.levels[v - 1]}倍突破!` : flipText(c.cell, c.after.base), [...(e ? [e] : []), ...(c.step.end || c.step.up ? [] : [`残り${c.after.stage.left}回${c.after.stage.t > 1 ? 'に戻る' : 'から'}`])]);
  }

  const EFFECTS = {
    /* ---- フリップ：＋。硬貨が1枚ずつ積み上がり、数字が増える ---- */
    flAdd(c, at, during) {
      const base = c.before.base, from = c.before.P * base, to = c.after.P * base, k = L.flipCell(c.cell, c.before.shield), add = Math.min(9, 2 + Math.round(Math.sqrt(c.after.P - c.before.P) * 1.5)), n1 = Math.max(add, coinsOf(c.after.P)), n0 = from ? Math.min(coinsOf(c.before.P), n1 - add) : 0;
      const plus = Number(k.slice(1)), power = plus >= 5 ? 2 : plus >= 3 ? 1 : 0, T = [0.12, 0.2, HUSH][power], len = Math.min([0.34, 0.6, 0.9][power], 0.3 + (n1 - n0) * 0.06), x0 = FX.W / 2, y0 = FX.H / 2;
      const op = !from ? 'スタート' : k !== c.cell ? `盾 → ${flipText(k, base)}` : flipText(k, base);
      let title, pile;
      if (power === 2) hush(at, c); else at(0, () => wheel.focus(c.index));
      at(T, () => {
        wheel.unfocus(); dim(TINT.dimFlip, 0.74, 0.15); vibrate(power === 2 ? [50, 30, 80] : 30);
        if (power === 2) { FX.flash(TINT.gold[0], 0.45, 0.4); FX.shake(8); SFX.impact(0.7); SFX.chain(3); FX.ring(x0, y0, TINT.gold[0], 480, 0.75, 26); }
        title = text.title([op, fmt(to)], 'c-gold', [fitSize(op, 13), fitSize(fmt(to), 32)]);
        keepSize(title, 1, fmt(from));
        title.children[0].className = 't-line c-green';
        pile = coinPile(n1);
        pile.list.slice(n0).forEach((x) => x.set(0, 0, 0, 0));
      });
      let tick = -1;
      during(T + 0.12, len + 0.12, (u) => { setLine(title, 1, fmt(Math.round(from + (to - from) * u))); const q = Math.floor(u * 12); if (q !== tick) { tick = q; SFX.count(u); } });
      for (let i = n0; i < n1; i++) {
        let down = false;
        during(T + 0.12 + (i - n0) * (len / (n1 - n0)), 0.24, (u) => {
          const x = pile.list[i], h = reduced.matches ? 0 : u < 0.72 ? 1 - Math.pow(u / 0.72, 2) : 0.1 * Math.sin(((u - 0.72) / 0.28) * Math.PI);
          x.set(0, -h * 46 * pile.u, 0, Math.min(1, u * 5));
          if (!down && u >= 0.72) { down = true; SFX.coin(i); }
        });
      }
      const end = T + 0.24 + len;
      at(end, () => {
        FX.burst({ x: x0, y: y0 + 30 * pile.u, n: [20, 36, 60][power] + (n1 - n0) * 8, speed: 380 + power * 90, colors: TINT.gold, life: 0.8, size: 12, dir: -1.57, spread: 1.3 });
        if (power === 2) { FX.shake(10); SFX.impact(0.6); SFX.fanfare(2); FX.rays(x0, y0, TINT.gold, 1.3, 0.2); FX.confetti(60, TINT.gold); vibrate([60, 30, 110]); }
      });
      levelUp(c, at, power === 2 ? end + 0.1 : T + 0.25, power);
      return [0.97, Math.min(1.57, end + 0.55), Math.min(2.77, end + 1)][power];
    },

    /* ---- フリップ：×。今の数字と倍率がぶつかり、大きな数字になって飛び出す。倍率が高いほど強い ---- */
    flMul(c, at, during) {
      const base = c.before.base, from = fmt(c.before.P * base), to = fmt(c.after.P * base), by = flipText(c.cell, base), p = by === '×2' ? 0 : by === '×3' ? 1 : 2, T = p ? HUSH : 0.14, HIT = T + (p ? 0.55 : 0.42);
      const cols = [TINT.gold, TINT.fire, TINT.rainbow][p], cls = ['c-gold', 'c-red', 'c-super'][p], x = FX.W / 2, y = FX.H / 2;
      let a, b, u0;
      if (p) hush(at, c); else at(0, () => wheel.focus(c.index));
      at(T, () => {
        wheel.unfocus(); dim(p === 2 ? TINT.dimSuper : TINT.dimGold2, 0.78 + p * 0.06, 0.15); SFX.riser(HIT - T);
        document.body.classList.add('fx-title');
        u0 = U();
        [a, b] = [[from, 'c-gold', Math.min(17, fitSize(from, 90) * 0.41)], [by, cls, 20 + p * 1.5]].map(([t, k, size]) => { const d = document.createElement('div'), l = text.line(t, k); d.className = 'fl-piece'; l.style.animation = 'none'; l.style.fontSize = `calc(var(--u) * ${size})`; d.append(l); layer.append(d); return d; });
      });
      during(T, HIT - T, (u) => {      // 少し引いてから、加速してぶつかる
        const e = reduced.matches ? 0 : u < 0.62 ? -0.2 * Math.sin((u / 0.62) * 1.57) : -0.2 + 1.2 * Math.pow((u - 0.62) / 0.38, 2);
        a.style.transform = `translate(${-(24 - 16 * e) * u0}px, -50%)`; b.style.transform = `translate(${(25 - 17 * e) * u0}px, -50%)`;
        a.style.opacity = b.style.opacity = Math.min(1, u * 6);
        if (u >= 1) { a.remove(); b.remove(); }
      });
      at(HIT, () => {
        FX.flash(p === 2 ? '#fff' : cols[0], 0.55 + p * 0.14, 0.45); FX.shake(8 + p * 8); SFX.impact(0.7 + p * 0.25); SFX.chain(2 + p * 3); vibrate(p ? [60, 30, 60, 30, 80 + p * 60] : 70);
        FX.ring(x, y, cols[0], 420 + p * 140, 0.75, 24 + p * 10); if (p) FX.ring(x, y, '#fff', 300 + p * 90, 0.9, 14);
        FX.burst({ x, y, n: 110 + p * 80, speed: 580 + p * 130, colors: cols, life: 1.2 + p * 0.2, size: 14 + p * 2 });
        if (p) FX.rays(x, y, cols, 1.3 + p * 0.5, 0.18 + p * 0.06);
        if (p === 2) { SFX.fanfare(5); SFX.shimmer(); FX.confetti(110, TINT.rainbow); for (const q of [0.15, 0.85]) FX.bolt(FX.W * q, 0, x, y, TINT.bolt3); }
        const t = text.title([`${from} ${by}`, to], cls, [fitSize(`${from} ${by}`, 10), fitSize(to, 34 + p * 4)]);
        t.children[0].className = 't-line c-gold';
      });
      if (p) at(HIT + 0.32, () => { FX.shake(5 + p * 4); SFX.impact(0.45); FX.burst({ x, y, n: 60 * p, speed: 480, colors: cols, life: 1, size: 13 }); });
      levelUp(c, at, HIT + (p ? 0.5 : 0.3), p ? 2 : 1);
      return [1.57, 2.4, 2.77][p];
    },

    /* ---- フリップ：−、÷2。積んだ硬貨が崩れて減る ---- */
    flDown(c, at, during) {
      const base = c.before.base, from = c.before.P * base, to = c.after.P * base, n0 = Math.max(from === to ? 2 : 4, coinsOf(c.before.P)), n1 = from === to ? n0 : Math.min(coinsOf(c.after.P), n0 - 3), T = 0.1, D = T + 0.14;
      let title, pile, fall;
      at(0, () => wheel.focus(c.index));
      at(T, () => {
        wheel.unfocus(); dim(TINT.dimMinus, 0.78, 0.15);
        title = text.title([flipText(c.cell, base), fmt(from)], 'c-gold', [14, fitSize(fmt(from), 32)]);
        keepSize(title, 1, fmt(from));
        title.children[0].className = 't-line c-gray';
        pile = coinPile(n0);
        fall = pile.list.slice(n1).map((x, i) => ({ x, vx: (Math.sign(x.x) || (i % 2 ? 1 : -1)) * rnd(14, 42), vy: -rnd(8, 34), w: rnd(-420, 420) }));
      });
      at(D, () => { SFX.down(); vibrate(30); title.children[1].className = 't-line c-gray'; title.children[1].style.animation = 'none'; for (let i = 0; i < Math.min(5, n0 - n1); i++) SFX.coin(i); });
      during(D, 0.5, (u) => {
        const t = u * 0.5;
        for (const k of fall) k.x.set(reduced.matches ? 0 : k.vx * t * pile.u, reduced.matches ? 0 : (k.vy * t + 150 * t * t) * pile.u, reduced.matches ? 0 : k.w * t, 1 - u * u);
        setLine(title, 1, fmt(Math.round(to + (from - to) * Math.pow(1 - u, 2))));
      });
      at(D + 0.05, () => { const e = flipEdge(c); if (e) text.info(e); });
      return 0.97;
    },

    /* ---- フリップ：盾の獲得。金の盾が数字の前に現れ、数字の上で構える ---- */
    flShield(c, at, during) {
      const T = HUSH, x = FX.W / 2, y = FX.H / 2;
      let el;
      hush(at, c);
      at(T, () => { wheel.unfocus(); dim(TINT.dimShield, 0.78, 0.15); text.title([fmt(c.after.P * c.after.base)], 'c-gold', [fitSize(fmt(c.after.P * c.after.base), 30)]); });
      at(T + 0.25, () => {
        el = shieldEl(); SFX.shield(); SFX.impact(0.45); vibrate([40, 40, 110]); FX.flash(TINT.haloGold, 0.5, 0.45); FX.shake(7);
        FX.ring(x, y, TINT.flashGold, 380, 0.8, 26); FX.rays(x, y, TINT.gold, 1.5, 0.2); FX.burst({ x, y, n: 90, speed: 460, colors: [...TINT.gold, TINT.thunder[0]], life: 1, size: 13 });
        text.info('盾を獲得', ['没収か逆払いを1回だけ防ぐ']);
      });
      during(T + 0.25, 0.3, (u) => { el.style.opacity = Math.min(1, u * 3); el.style.transform = `translate(-50%, -50%) scale(${2.1 - 1.1 * (1 - Math.pow(1 - u, 3))})`; });
      during(T + 0.85, 0.3, (u) => { const e = u * u * (3 - 2 * u); el.style.transform = `translate(-50%, ${-50 - 78 * e}%) scale(${1 - 0.28 * e})`; });
      return T + 1.95;
    },

    /* ---- フリップ：盾の発動。没収・逆払いを受け止めて砕け、数字は残る ---- */
    flGuard(c, at, during) {
      const rev = c.cell === 'reverse', x = FX.W / 2, y = FX.H / 2, cols = rev ? RED : ['#9a8cff', '#5b4fd0', '#cfd8ea'], HIT = 0.4, v = fmt(c.after.P * c.after.base);
      let el, title, move = () => {};
      at(0, () => wheel.focus(c.index));
      at(0.1, () => { FX.calm(true); dim(rev ? '#3a0009' : '#000', 0.9, 0.12); wheel.unfocus(); title = text.title([v], 'c-gold', [fitSize(v, 30)]); el = shieldEl(); SFX.shield(); });
      during(0.1, 0.18, (u) => { el.style.opacity = Math.min(1, u * 2); el.style.transform = `translate(-50%, -50%) scale(${1.5 - 0.5 * u})`; });
      at(HIT, () => {
        SFX.guard(); SFX.impact(1); FX.flash(rev ? '#ff2a44' : '#b9b0ff', 0.7, 0.45); FX.shake(18); vibrate([90, 40, 160]);
        FX.ring(x, y, cols[0], 520, 0.7, 34); FX.burst({ x, y, n: 150, speed: 680, colors: cols, life: 1, size: 15 });
      });
      during(HIT, 0.26, (u) => { if (!reduced.matches) el.style.transform = `translate(calc(-50% + ${Math.sin(u * 26) * (1 - u) * 9}px), -50%) scale(${1 + 0.1 * Math.sin(u * 3.14)})`; });
      at(HIT + 0.27, () => {
        SFX.shatter(); SFX.crack(); FX.calm(false); move = breakEl(el, 4, 4);
        FX.burst({ x, y, n: 110, speed: 520, colors: TINT.gold, life: 1, size: 13, g: 420 });
        title.remove();
        title = text.title(['防いだ!', v], 'c-gold', [22, fitSize(v, 26)]);
        SFX.win(2); text.info('獲得予定はそのまま', ['盾は消えた']);
        renderFlip(c.after);
      });
      during(HIT + 0.28, 0.75, (u) => move(u, 0.75));
      return 1.57;
    },

    /* ---- フリップ：激アツステージ突入。確変突入を短くした流れで、盤が突入盤に裏返る ---- */
    flHot(c, at) {
      const o = wheel.center(), m = FX.mesh(o.x, o.y, 12), T = 0.8;
      let title, off = () => {};
      at(0, () => { SFX.silence(); freeze(true); wheel.focus(c.index); });
      at(0.38, () => { dim(TINT.dimHot, 0.74, 0.3); off = FX.cracks(m, TINT.crackHot, 0.34, 0.3); SFX.crack(); vibrate(30); });
      at(0.58, () => { SFX.crack(); SFX.crack(); vibrate(40); });
      at(T, () => {
        off(); freeze(false); wheel.unfocus(); dim(TINT.dimHot2, 0.5, 0); SFX.shatter(); FX.fling(m.polys, o.x, o.y, TINT.plateHot, TINT.shardHot, 520, 1.1);
        FX.flash(TINT.flashHot, 0.9, 0.5); FX.shake(18); vibrate([60, 30, 60, 30, 200]); SFX.impact(1); SFX.fanfare(4); SFX.fire();
        document.body.dataset.mode = 'hot'; glow(1);
        FX.rays(o.x, o.y, TINT.fire, 1.3, 0.26); FX.ring(o.x, o.y, TINT.ringHot, 620, 0.8, 36);
        FX.burst({ x: o.x, y: o.y, n: 170, speed: 720, colors: TINT.fire, life: 1.4, size: 17 });
        title = text.title([STAGE_NAME.hot, '突入'], 'c-hot', [fitSize(STAGE_NAME.hot, 15), 36]);
      });
      at(T + 0.7, () => { text.up(title); dim(TINT.dimHot2, 0, 0.25); });
      turnOver(at, T + 0.76, c.after);
      at(T + 1.2, () => { SFX.chain(5); if (c.after.back) text.info('1回目は必ず当たる', ['没収とSTOPはない', '逆払いだけに注意']); else text.info('受け取り確定', ['負けなし', '1回目は必ず当たる']); });
      return T + 2.1;
    },

    /* ---- 激アツの当たり（1.2秒）：連チャン数と、積み上がる点数。続くほど強くする ---- */
    flWin(c, at, during) {
      const n = c.after.stage.t, p = Math.min(1, (n - 1) / 9), cols = flipMode(c.before) === 'hot2' ? [...TINT.gold, ...TINT.fire] : TINT.fire, x = FX.W / 2, y = FX.H / 2, T = 0.08;
      let title;
      at(0, () => wheel.focus(c.index));
      at(T, () => {
        wheel.unfocus(); dim(TINT.dimHot2, 0.66, 0.1); SFX.chain(n); SFX.impact(0.4 + 0.5 * p); if (n > 2) SFX.fire(); vibrate([40, 25, 50 + n * 8]);
        FX.flash(cols[0], 0.3 + 0.3 * p, 0.35); FX.shake(5 + 9 * p); FX.ring(x, y, cols[0], 380 + 240 * p, 0.6, 24); FX.burst({ x, y, n: 70 + Math.round(130 * p), speed: 540 + 220 * p, colors: cols, life: 0.9, size: 14 });
        if (n > 3) FX.rays(x, y, cols, 1, 0.12 + 0.12 * p);
        title = winTitle(c, 'c-hot', 27, 30);
      });
      pileUp(c, during, T + 0.12, 0.5, () => title);
      at(T + 0.3, () => winNote(c));
      return 1.2;
    },

    /* ---- 激アツの5連・10連（1.7秒・2.1秒）。5連は雷、10連は虹 ---- */
    flMile(c, at, during) {
      const n = c.after.stage.t, top = n >= MILES[1], cols = top ? TINT.rainbow : TINT.thunder, x = FX.W / 2, y = FX.H / 2, T = HUSH;
      let title;
      hush(at, c);
      at(T, () => {
        wheel.unfocus(); dim(top ? TINT.dimSuper : TINT.dimBolt, 0.8, 0.08); text.cutin(); title = winTitle(c, top ? 'c-super' : 'c-thunder', 29, 30);
        SFX.chain(n); SFX.impact(1.1); SFX.fanfare(top ? 7 : 4); if (top) SFX.shimmer(); else SFX.thunder(); vibrate([80, 30, 80, 30, 200]);
        FX.flash(top ? '#fff' : TINT.flashBolt, 0.85, 0.5); FX.shake(20); FX.rays(x, y, cols, 1.5, 0.28); FX.ring(x, y, cols[0], 680, 0.8, 38); FX.burst({ x, y, n: top ? 260 : 170, speed: 820, colors: cols, life: 1.3, size: 17 });
        for (const q of top ? [] : [0.12, 0.5, 0.88]) FX.bolt(FX.W * q, -10, x + rnd(-40, 40), y, TINT.bolt);
      });
      if (top) at(T + 0.35, () => FX.confetti(120, TINT.rainbow));
      pileUp(c, during, T + 0.2, 0.6, () => title);
      at(T + 0.5, () => winNote(c));
      return T + (top ? 1.8 : 1.4);
    },

    /* ---- 激アツのハズレ（0.3秒）：ランプが1つ消えるだけ ---- */
    flMiss(c, at) { at(0, () => { lamps(c.after.stage.left); SFX.miss(); vibrate(15); }); return 0.3; },

    /* ---- 残り1回 ---- */
    flLast(c, at) {
      at(0, () => { dim('#000', 0.72, 0.15); SFX.heart(1.1); vibrate([50, 90, 40]); text.title(['ラスト', '1回'], 'c-hot', [20, 34]); });
      at(0.5, () => { SFX.heart(1.2); vibrate([50, 90, 40]); });
      return 1;
    },

    /* ---- 残り1回での当たり（2.5秒）：闇と心音 → 炎の中から復活 ---- */
    flBack(c, at, during) {
      const n = c.after.stage.t, x = FX.W / 2, y = FX.H / 2, HIT = 0.72, to = fmt(c.after.P * c.after.base);
      let title;
      at(0, () => { SFX.silence(); FX.calm(true); freeze(true); wheel.focus(c.index); dim('#000', 0.94, 0.25); });
      at(0.34, () => { SFX.heart(1.3); SFX.riser(HIT - 0.34); vibrate([60, 90, 50]); FX.orb(x, y, TINT.fire, 30, 460, 0.38, 0.9); });
      at(HIT, () => {
        freeze(false); FX.calm(false); wheel.unfocus(); glow(n); dim(TINT.dimHot2, 0.72, 0.06);
        SFX.impact(1.3); SFX.fanfare(6); SFX.fire(); SFX.chain(n + 3); FX.flash('#fff', 0.95, 0.55); FX.shake(26); vibrate([120, 40, 120, 40, 320]);
        FX.rays(x, y, [...TINT.fire, ...TINT.gold], 1.9, 0.34); for (const [i, k] of [TINT.fire[0], '#fff', TINT.fire[1]].entries()) FX.ring(x, y, k, 420 + i * 110, 0.7 + i * 0.12, 32 - i * 6);
        FX.burst({ x, y, n: 300, speed: 920, colors: [...TINT.fire, ...TINT.gold], life: 1.6, size: 19, g: 160 });
        title = text.title(['復活!!', `${n}連チャン`, to], 'c-hot', [33, 17, fitSize(to, 25)]);
        title.children[2].className = 't-line c-gold';
        keepSize(title, 2, fmt(c.before.P * c.before.base));
      });
      for (let i = 0; i < 5; i++) at(HIT + 0.1 + i * 0.12, () => { for (let k = 0; k < 6; k++) FX.burst({ x: ((k + Math.random()) / 6) * FX.W, y: FX.H + 10, n: 4, speed: 800, colors: TINT.fire, life: 0.95, size: 60, g: -160, dir: -1.57, spread: 0.3 }); });
      during(HIT + 0.4, 0.6, (u) => setLine(title, 2, fmt(Math.round((c.before.P + (c.after.P - c.before.P) * u) * c.after.base))));
      at(HIT + 0.55, () => { winNote(c); FX.confetti(90, TINT.gold); SFX.impact(0.5); });
      return HIT + 1.8;
    },

    /* ---- 3連チャン：超激アツステージへ。盤がもう一度裏返る ---- */
    flRise(c, at) {
      const o = wheel.center(), T = 0.7, cols = [...TINT.gold, ...TINT.fire];
      let title;
      at(0, () => { SFX.silence(); freeze(true); dim('#000', 0.96, 0.08); });
      at(0.25, () => { SFX.heart(1.3); SFX.riser(T - 0.25); vibrate([60, 80, 60]); FX.orb(o.x, o.y, cols, 30, 560, 0.45, 0.95); });
      at(T, () => {
        freeze(false); dim(TINT.dimHot2, 0.5, 0.1); document.body.dataset.mode = 'hot2'; glow(c.after.stage.t);
        FX.flash('#fff', 0.95, 0.6); FX.shake(24); vibrate([120, 40, 120, 40, 320]); SFX.impact(1.3); SFX.fanfare(7); SFX.fire(); SFX.thunder();
        FX.rays(o.x, o.y, cols, 1.9, 0.34); cols.slice(0, 5).forEach((k, i) => FX.ring(o.x, o.y, k, 380 + i * 70, 0.7 + i * 0.09, 22));
        FX.burst({ x: o.x, y: o.y, n: 300, speed: 880, colors: cols, life: 1.7, size: 18, g: 160 });
        title = text.title(['超激アツ', 'ステージ'], 'c-hot', [25, 21]);
      });
      at(T + 0.35, () => FX.confetti(90, TINT.gold));
      at(T + 0.9, () => { text.up(title); dim(TINT.dimHot2, 0, 0.25); });
      turnOver(at, T + 0.96, c.after);
      at(T + 1.4, () => { SFX.chain(8); text.info(`残り${c.after.stage.left}回から`, ['当たりが大きくなる', '終わるまで続く']); });
      return T + 2.35;
    },

    /* ---- 激アツステージの終わり：連チャン数と、増えた点数を見せてから、精算へ ---- */
    flStageEnd(c, at) {
      const e = L.flipStage(c.after), b = c.after.base, x = FX.W / 2, y = FX.H / 2, name = `${STAGE_NAME[e.super ? 'hot2' : 'hot']}終了`, cols = e.super ? [...TINT.gold, ...TINT.fire] : TINT.fire, T = HUSH;
      hush(at, c);
      at(T, () => {
        wheel.unfocus(); dim(TINT.dimHot2, 0.84, 0.15); FX.flash(cols[0], 0.5, 0.45); FX.shake(8); SFX.impact(0.8); SFX.fanfare(Math.min(7, e.n)); vibrate([60, 30, 110]);
        text.title([name, `${e.n}連チャン`], 'c-hot', [fitSize(name, 12), e.n > 9 ? 20 : 23]);
        text.info(`+${fmt(e.from * b)} → +${fmt(e.to * b)}`, [`${fmt((e.to - e.from) * b)}点増えた`]);
        FX.ring(x, y, cols[0], 460, 0.7, 24); FX.burst({ x, y, n: 90 + e.n * 12, speed: 520, colors: cols, life: 1.1, size: 15 });
      });
      return T + 1.35;
    },

    /* ---- フリップ：没収。無音のあと、数字が砕けて0になる ---- */
    flLose(c, at, during) {
      const v = fmt(c.after.P * c.after.base), p = L.flipLevel(c.after.P), x = FX.W / 2, y = FX.H / 2, HIT = 1.3;
      let title, move = () => {};
      at(0, () => { SFX.silence(); freeze(true); wheel.focus(c.index); });
      at(0.45, () => { FX.calm(true); dim('#000', 0.94, 0.4); });
      at(0.7, () => { freeze(false); wheel.unfocus(); title = text.title([v], 'c-gold', [fitSize(v, 32)]); });
      at(HIT, () => {
        SFX.crack(); SFX.shatter(); SFX.impact(0.7 + p * 0.15); FX.flash('#cfd8ea', 0.5, 0.4); FX.shake(10 + p * 4); vibrate([120, 50, 160]);
        move = breakEl(title.children[0], 6, 2);
        FX.burst({ x, y, n: 90 + p * 40, speed: 480, colors: [TINT.lead, '#cfd8ea', '#8d9bbd'], life: 1.1, size: 13, g: 480 });
      });
      during(HIT + 0.01, 0.8, (u) => move(u, 0.8));
      at(HIT + 0.5, () => { SFX.down(); SFX.impact(0.4); document.body.dataset.theme = 'none'; const t = text.title(['没収', '0'], 'c-gray', [17, 44]); layer.prepend(t); });
      return HIT + 1.75;
    },

    /* ---- フリップ：逆払い・MAX。連チャンの逆払い・COMPLETE と同じ演出に、フリップの点数を渡す ---- */
    flReverse(c, at, during) {
      const f = c.after.finished, n = f.rows.length - 1;
      const end = EFFECTS.reverse({ index: c.index, after: { mult: c.after.P, finished: { delta: f.delta } } }, at, during);
      at(1.75, () => text.info(n > 1 ? `1人に${fmt(f.pay)} × ${n}人` : `${fmt(f.pay)} を支払う`, [`回した人が、${n < 2 ? '相手' : c.after.all ? 'ほかの全員' : `払う人だった${n}人`}に払う`]));
      return Math.max(end, 2.9);
    },
    flMax(c, at, during) {
      const g = c.after, f = g.finished, n = f.rows.length - 1;
      at(3.5, () => { if (n > 1) text.info(`1人から${fmt(f.pay)} × ${n}人`); });
      return EFFECTS.complete({ index: c.index, lines: ['MAX', `${fmt(g.P)}倍`], hud() { renderFlip(g); }, after: { mult: g.P, chain: 6, finished: { delta: f.delta } } }, at, during);
    },

    /* ---- フリップ：STOP。獲得予定で確定する。紙吹雪と、精算のカウントアップ ---- */
    flTake(c, at, during) {
      const g = c.after, f = g.finished, p = L.flipLevel(g.P), n = f.rows.length - 1, x = FX.W / 2, y = FX.H / 2, len = 0.7 + p * 0.2, cols = p ? [...TINT.gold, ...TINT.rainbow] : [...GREEN, ...TINT.gold];
      let title;
      at(0, () => {
        dim('#00200f', 0.74, 0.15); SFX.win(p * 2); SFX.impact(0.35 + p * 0.2); vibrate(p ? [60, 40, 60, 40, 120] : 60); FX.flash('#5af09a', 0.35 + p * 0.1, 0.4);
        FX.ring(x, y, '#5af09a', 340 + p * 90, 0.7, 20 + p * 5); FX.confetti(90 + p * 60, cols); FX.burst({ x, y, n: 60 + p * 45, speed: 480 + p * 90, colors: cols, life: 1.2, size: 14 });
        if (p) { FX.rays(x, y, p > 1 ? TINT.gold : GREEN, 1.4 + p * 0.3, 0.14 + p * 0.03); FX.shake(p * 4); }
        const head = f.result === 'stage' ? '獲得確定' : 'STOP';
        title = text.title([head, '+0'], 'c-green', [15, moneySize(f.delta)]);
      });
      countUp(during, 0.25, len, () => title, 1, f.delta);
      at(0.25 + len, () => { SFX.coin(4); if (p) SFX.fanfare(p * 2); if (n > 1) text.info(`1人から${fmt(f.pay)} × ${n}人`); });
      for (let i = 0; i < p * 2; i++) at(0.55 + i * 0.3, () => { FX.burst({ x: rnd(0.1, 0.9) * FX.W, y: rnd(0.12, 0.45) * FX.H, n: 55, speed: 400, colors: [pick(TINT.rainbow), '#fff'], life: 1.1, size: 13 }); SFX.impact(0.25); });
      return 0.25 + len + 0.95 + p * 0.15;
    },
    /* ---- レート決定。金額が高いほど派手、最高額は専用の虹色 ---- */
    rate(c, at, during) {
      const R = c.result, o = wheel.center(), top = R.rank === R.of - 1, hi = !top && R.rank / (R.of - 1) >= 0.55;
      const cols = top ? TINT.rainbow : hi ? TINT.gold : TINT.thunder, T = top ? 0.9 : 0.5, value = fmt(R.value);
      let title;
      at(0, () => { SFX.silence(); freeze(true); wheel.focus(c.index); });
      if (top) at(0.4, () => { dim('#000', 0.9, 0.35); SFX.riser(0.5); });
      at(T, () => {
        freeze(false); wheel.unfocus(); dim(top ? TINT.dimSuper : hi ? TINT.dimGold : TINT.dimLow, top ? 0.6 : 0.5, 0.12);
        FX.flash(top ? '#fff' : cols[0], top ? 0.9 : hi ? 0.6 : 0.35, 0.45); FX.shake(top ? 20 : hi ? 10 : 4);
        SFX.impact(top ? 1.1 : hi ? 0.8 : 0.5); SFX.chain(R.rank + 1);
        if (top) { SFX.fanfare(5); SFX.shimmer(); FX.confetti(150, TINT.rainbow); }
        if (top || hi) FX.rays(o.x, o.y, cols, top ? 2.4 : 1.6, top ? 0.32 : 0.22);
        vibrate(top ? [100, 40, 100, 40, 260] : hi ? [60, 30, 90] : 50);
        FX.ring(o.x, o.y, cols[0], top ? 700 : 440, 0.8, top ? 40 : 24);
        FX.burst({ x: o.x, y: o.y, n: top ? 280 : hi ? 150 : 70, speed: top ? 860 : hi ? 640 : 460, colors: cols, life: 1.4, size: 16 });
        title = text.title([top ? '最高額' : 'レート決定', '0'], top ? 'c-super' : hi ? 'c-gold' : 'c-thunder', [top ? 24 : 17, fitSize(value, 34)]);
      });
      let k = -1;
      during(T + 0.1, 0.8, (u) => {
        const n = Math.floor(u * 14);
        setLine(title, 1, fmt(Math.round(R.value * (1 - Math.pow(1 - u, 3)))));
        if (n !== k) { k = n; SFX.count(u); }
      });
      return T + (top ? 2.6 : 1.9);
    },

    /* ---- 連チャン突入（2.2秒）：静寂 → 暗転と低音 → 閃光 → 巨大文字 → 倍率 ---- */
    chainEntry(c, at) {
      const o = wheel.center();
      let title;
      at(0, () => { SFX.silence(); freeze(true); wheel.focus(c.index); });
      at(0.3, () => { dim('#000', 0.93, 0.45); SFX.riser(0.55); FX.orb(o.x, o.y, [TINT.emberGold, TINT.emberLow], 20, o.r * 0.9, 0.55, 0.5); });
      at(0.85, () => {
        dim(TINT.dimGold, 0.62, 0.15); freeze(false); wheel.unfocus();
        FX.flash(TINT.flashGold, 0.95, 0.5); FX.shake(17); vibrate([90, 40, 180]);
        SFX.impact(1); SFX.fanfare(0);
        FX.rays(o.x, o.y, TINT.gold, 1.6, 0.26);
        FX.ring(o.x, o.y, TINT.ringGold, 620, 0.8, 40); FX.ring(o.x, o.y, TINT.emberGold, 420, 1, 16);
        FX.burst({ x: o.x, y: o.y, n: 190, speed: 760, colors: TINT.gold, life: 1.6, size: 17 });
        title = text.title(['連チャン', '突入'], 'c-gold', [22.5, 38]);
      });
      at(1.1, () => FX.confetti(60, TINT.gold));
      at(1.5, () => {
        text.up(title); dim(TINT.dimGold, 0.2, 0.25);
        renderHud(c.after); SFX.chain(1); text.info(multChange(c));
        FX.burst({ x: o.x, y: FX.H * 0.86, n: 50, speed: 380, colors: TINT.gold, life: 0.9, size: 13, dir: -1.57, spread: 1.2 });
      });
      return 2.17;
    },

    /* ----「確変?!」：静止 → 青い巨大文字 → 緑・赤へ昇格 → 盤面 → タップ → 発表 ---- */
    branch(c, at, during, hold, more) {
      link = null;
      FX.calm(true);      // 盤面が戻るまで、炎や稲妻を出さない（戻すのは、次の演出が盤面を見せるとき）
      const { show, split, plain, slip } = L.showOf(c.before), sh = SHOWS[show](split, c, slip), go = sh.D + slip, level = { door: 1, croon: 2 }[show] || 0;
      const colors = ['blue', 'green', 'red'].slice(0, level + 1), P = 1 + Math.min(6, Math.log2(c.before.mult)) * 0.09;      // P: 倍率が高いほど強くする
      const heat = plain ? '' : split[0] >= 800 ? '大チャンス' : split[0] >= 600 ? 'チャンス' : '';
      let v, s = L.randomSpot() * 2, auto = Infinity;
      const start = () => {
        v = makeStage(c.before, split, colors, sh);
        document.body.classList.add('fx-title');
        FX.also(v.el);
        stage = v;
      };
      /** 結末。止まった点 o から画面全体へひびが広がり、次の演出がその同じひびで割れるところから始まる。×0 は、その点へ吸い込まれて消える */
      const close = (t, o, hit) => {
        if (hit === 2) {
          let from, p;
          during(t, 0.36, (u) => { if (!from) { from = v.cam; p = o(); SFX.down(); } v.suck(u * u * 0.97, from, p.x, p.y); v.board.style.opacity = 1 - u * u; });
          more.end(t + 0.38);
          return;
        }
        at(t, () => {
          const q = o(), m = FX.mesh(q.x, q.y, 13);
          document.body.classList.add('fx-crack');      // ひびを、演出の画面より手前に出す
          link = { o: q, m, off: FX.cracks(m, hit ? '#ff1f3d' : TINT.crackKaku, 0.4, 0.9), fill: fillOf(show) };
          SFX.crack(); FX.shake(6); vibrate(40);
        });
        at(t + 0.2, () => { SFX.crack(); SFX.crack(); FX.shake(9); vibrate(40); });
        more.end(t + 0.45);
      };
      at(0, () => { SFX.silence(); freeze(true); wheel.focus(c.index); });
      const step = (i) => {
        dim(['#000a1f', '#00150a', '#1c0006'][i], 0.93, i ? 0 : 0.12);
        FX.flash(['#5fb4ff', '#4fe58e', '#ff5266'][i], 0.4 + i * 0.15, 0.3); FX.shake(8 + i * 6); SFX.impact(0.5 + i * 0.3); vibrate(i ? [40 + i * 30, 30, 60 + i * 30] : 50);
        v.svgs.forEach((n, k) => { n.style.opacity = k === i ? 1 : 0; });
        if (i) { SFX.chain(i * 3); motion(v.title, [{ transform: `scale(${1.12 + i * 0.08})` }, { transform: 'none' }], 240); }
      };
      if (show === 'notice') { sh.play({ at, start, step, P, close, get v() { return v; } }); return 2.5; }
      at(0.3, () => { start(); step(0); sh.init(v); });
      for (let i = 1; i <= level; i++) at(0.3 + i * 0.28, () => step(i));
      if (heat) at(0.36 + level * 0.28, () => { v.heat.textContent = heat; v.heat.classList.add('on', `h${level}`); SFX.shimmer(); });
      at(INTRO, () => {
        document.body.classList.add('fx-up');
        v.open(); v.el.classList.add('open'); v.say(sh.ask); sh.move(s, 0);
      });
      /** 自動で止める位置：先に無作為な位置を選び、そこに決まるタイミングを返す */
      const aim = () => {
        let spot = L.randomSpot();
        if (c.want !== undefined) spot = (split.slice(0, c.want).reduce((a, b) => a + b, 0) + split[c.want] * (0.2 + 0.6 * spot)) / 1000;      // デバッグの場面再生だけ、見たい結果の中から選ぶ
        const least = s + sh.V * (c.want === undefined ? 1.2 : 0.5) + go, e = 2 * Math.floor(least / 2);
        return (sh.pos === around ? Math.ceil(least - spot) + spot : [e + spot, e + 2 - spot, e + 2 + spot].find((n) => n >= least)) - go;
      };
      if (sh.press) more.press(INTRO + sh.press, () => sh.tap(P));
      hold(INTRO, (dt) => {
        // 自動再スピンか高速再生の間だけ、自動で止める。止まる前にオフにすると、タップ待ちに戻る
        if (!autoOn() && c.want === undefined) auto = Infinity; else if (auto === Infinity) auto = aim();
        const to = s + sh.V * dt;
        sh.move(s = Math.min(to, auto), dt);
        return to >= auto;
      }, { label: sh.label, guard: 600, done() {
        const x = sh.pos(s + go), hit = c.decide(x), color = BRANCH_COLOR[hit];
        SFX.impact(0.45); vibrate(45);
        v.say('');
        sh.run(s, x, hit, at, during, INTRO, (o) => {
          v.say(['確変!', '逆払い', '×0'][hit], `r${hit}`);
          v.el.classList.add('told'); v.stakes.querySelector(`.b-${L.BRANCHES[hit]}`).classList.add('won');
          FX.flash(color, Math.min(0.9, 0.5 * P), 0.35); FX.shake((hit ? 9 : 13) * P); SFX.impact(0.75 * P); vibrate(hit ? [90, 40, 60] : [70, 30, 70, 30, 160]);
          if (hit === 0) SFX.fanfare(1 + Math.round(P * 2)); else if (hit === 1) SFX.lose(P); else SFX.down();
          FX.ring(o.x, o.y, color, 320 * P, 0.6, 22);
          FX.burst({ x: o.x, y: o.y, n: Math.min(75, Math.round((hit ? 50 : 60) * P)), speed: 480 * P, colors: [color, '#fff'], life: 0.9, size: 13 });
        }, (t, px, py) => close(t, () => (hit === 2 ? { x: px, y: py } : v.at(px, py)), hit), P, more.press);
      } });
      return Infinity;
    },

    /* ---- 確変ステージ突入（2.5〜2.8秒）：脈打つ紫 → ひび → 粉砕 → 負けになるマスが砕ける → 裏返り ---- */
    kakuhenEntry(c, at, during) {
      const k = c.link, o = k ? k.o : wheel.center(), m = k ? k.m : FX.mesh(o.x, o.y, 13), T = k ? HUSH : 0.6;      // k: 分岐の演出で入ったひびを、画面ごと HUSH 秒止めてから割る
      let title, off = () => {};
      if (k) at(0, () => SFX.silence()); else at(0, () => { SFX.silence(); freeze(true); wheel.focus(c.index); });
      if (!k) at(0.3, () => { dim(TINT.dimKaku2, 0.72, 0.25); off = FX.cracks(m, TINT.crackKaku, 0.28, 0.4); SFX.crack(); vibrate(30); });
      if (!k) at(0.46, () => { SFX.crack(); SFX.crack(); vibrate(40); });
      at(T, () => {
        if (k) text.clear();
        off(); freeze(false); wheel.unfocus(); dim(TINT.dimKaku, 0.5, 0);
        if (k) breakLink(k, TINT.shardKaku, 520); else { SFX.shatter(); FX.fling(m.polys, o.x, o.y, TINT.plateKaku, TINT.shardKaku, 520, 1.15); }
        FX.flash(TINT.flashKaku, 0.9, 0.5); FX.shake(18); vibrate([60, 30, 60, 30, 200]);
        SFX.impact(1); SFX.fanfare(3);
        document.body.dataset.mode = 'kakuhen';
        FX.rays(o.x, o.y, TINT.kaku, 1.3, 0.26); FX.ring(o.x, o.y, TINT.ringKaku, 620, 0.8, 36);
        FX.burst({ x: o.x, y: o.y, n: 170, speed: 720, colors: TINT.kaku, life: 1.4, size: 17 });
        title = text.title(['確変ステージ', '突入'], 'c-kakuhen', [15, 40]);
      });
      at(T + 0.62, () => { text.up(title); dim(TINT.dimKaku, 0, 0.2); FX.calm(false); });
      at(T + 0.7, () => sweep(c.after));
      flipWheel(during, T + 0.88, c.after, 0.05, c.index);
      at(T + 1.35, () => { renderHud(c.after); SFX.chain(c.after.chain + 2); SFX.stock(); text.info(multChange(c), [`復活ストック${c.after.stock}個`, hasReverse(L.tableOf(c.after)) ? 'STOPも逆払いも防ぐ' : '負けなし']); });
      return T + 2.2;
    },

    /* ---- 超確変ステージへの昇格（4.3秒）：完全な闇 → 心音 → 虹 → 盤が裏返る ---- */
    superEntry(c, at, during) {
      const o = wheel.center();
      let title;
      at(0, () => { SFX.silence(); freeze(true); dim('#000', 1, 0.04); });
      at(0.8, () => { SFX.heart(1); vibrate([50, 90, 40]); FX.orb(o.x, o.y, TINT.rainbow, 8, 110, 0.55, 0.75); });
      at(1.25, () => { SFX.heart(1.2); vibrate([70, 80, 60]); FX.orb(o.x, o.y, TINT.rainbow, 60, 620, 0.6, 0.95); });
      at(1.75, () => {
        freeze(false); dim(TINT.dimSuper, 0.55, 0.12); document.body.dataset.mode = 'super';
        FX.flash('#fff', 0.95, 0.6); FX.shake(24); vibrate([120, 40, 120, 40, 320]);
        SFX.impact(1.2); SFX.fanfare(5); SFX.shimmer();
        FX.rays(o.x, o.y, TINT.rainbow, 2.1, 0.34);
        TINT.rainbow.forEach((col, i) => FX.ring(o.x, o.y, col, 380 + i * 60, 0.7 + i * 0.09, 20));
        FX.burst({ x: o.x, y: o.y, n: 340, speed: 900, colors: TINT.rainbow, life: 2, size: 19, g: 180 });
        title = text.title(['超確変', 'ステージ'], 'c-super', [31, 21]);
      });
      at(2.15, () => FX.confetti(120, TINT.rainbow));
      at(2.5, () => { text.up(title); dim(TINT.dimSuper, 0, 0.2); });
      at(2.65, () => sweep(c.after));
      flipWheel(during, 2.95, c.after, 0.045, c.index);
      at(3.45, () => { renderHud(c.after); SFX.chain(c.after.chain + 4); SFX.stock(); text.info(multChange(c), [...(c.after.stock > c.before.stock ? ['復活ストック＋1'] : []), '終わるまで続く']); });
      return 4.35;
    },

    /* ---- 連チャン継続（×2 は1.1〜1.5秒、×3以上は静止してから大きく見せて2.3〜2.7秒） ---- */
    chain(c, at) {
      const g = c.after, n = g.chain, o = wheel.center(), th = L.themeOf(n);
      const label = `${n}連チャン`, sub = `×${fmt(g.mult)}`, v = c.views.chain, sizes = [19.5, fitSize(sub, 36)], by = L.multOf(c.cell), big = by >= 3, H = big ? HUSH : 0.12, more = big ? 1.1 : 0;
      if (big) {
        hush(at, c);
        const cols = by >= 5 ? TINT.rainbow : TINT.fire;
        at(H, () => {
          FX.flash(cols[0], 0.7, 0.45); FX.shake(13); SFX.impact(1); SFX.fanfare(n); vibrate([70, 30, 70, 30, 180]);
          FX.rays(o.x, o.y, cols, 1.9, 0.26); FX.ring(o.x, o.y, cols[0], 620, 0.85, 36);
          text.info(`×${by}!`, [multChange(c)]);
        });
        at(H + 0.4, () => { FX.confetti(by >= 5 ? 130 : 80, cols); SFX.impact(0.5); FX.shake(7); if (by >= 5) SFX.shimmer(); });
      } else at(0, () => { wheel.focus(c.index); });
      at(H, () => { wheel.unfocus(); renderHud(v); SFX.chain(n); if (c.as === 'revive2') text.info('ストックは満杯', ['×2と同じ']); });
      if (th === 'fire') {
        at(H, () => {
          dim(TINT.dimHot, 0.45, 0.12); SFX.fire(); SFX.impact(0.6); FX.shake(8); vibrate([40, 30, 70]);
          FX.flash(TINT.flashFire, 0.45, 0.35);
          FX.ring(o.x, o.y, TINT.flashFire, 420, 0.6, 30);
          text.title([label, sub], 'c-fire', sizes);
        });
        for (let i = 0; i < 6; i++) at(H + i * 0.1, () => {
          for (let k = 0; k < 7; k++) FX.burst({ x: ((k + Math.random()) / 7) * FX.W, y: FX.H + 10, n: 4, speed: 760, colors: TINT.fire, life: 0.95, size: 60, g: -160, dir: -1.57, spread: 0.3 });
        });
        return 1.35 + more;
      }
      if (th === 'thunder') {
        const strike = (p) => {
          const x = rnd(0.1, 0.9) * FX.W, a = rnd(0, 6.283);
          FX.bolt(x, -10, o.x + Math.cos(a) * o.r * 0.9, o.y + Math.sin(a) * o.r * 0.9, TINT.bolt);
          FX.bolt(FX.W - x, -10, FX.W - x + rnd(-60, 60), FX.H, TINT.bolt);
          FX.flash(TINT.flashBolt, 0.6 * p, 0.3); FX.shake(17 * p); SFX.thunder(); vibrate([80, 30, 40]);
        };
        at(H, () => { dim(TINT.dimBolt, 0.6, 0.08); strike(1); text.title([label, sub], 'c-thunder', sizes); FX.burst({ x: o.x, y: o.y, n: 110, speed: 800, colors: TINT.thunder, life: 0.8, size: 13 }); });
        at(H + 0.5, () => strike(0.8));
        return 1.4 + more;
      }
      if (th === 'kiwami') {
        at(H, () => {
          dim(TINT.dimPlat, 0.6, 0.08); FX.flash(TINT.flashPlat, 0.9, 0.45); FX.shake(16); SFX.impact(1); SFX.shimmer(); vibrate([60, 30, 60, 30, 140]);
          text.cutin(); text.title([label, sub], 'c-kiwami', sizes);
          FX.rays(o.x, o.y, TINT.plat, 1.4, 0.3); FX.ring(o.x, o.y, '#fff', 620, 0.8, 40);
          FX.burst({ x: o.x, y: o.y, n: 300, speed: 900, colors: TINT.plat, life: 1.4, size: 18 });
        });
        at(H + 0.38, () => FX.confetti(70, TINT.plat));
        return 1.5 + more;
      }
      at(H, () => {
        dim(TINT.dimGold, 0.4, 0.1); FX.ring(o.x, o.y, TINT.gold[0], 380, 0.6, 24); FX.shake(5); vibrate([35, 25, 50]);
        FX.burst({ x: o.x, y: o.y, n: 130, speed: 640, colors: TINT.gold, life: 1.1, size: 15 });
        text.title([label, sub], 'c-gold', sizes);
      });
      return 1.15 + more;
    },

    /* ---- ダブル（2.0秒）：倍率が2回続けて跳ね上がる ---- */
    double(c, at) {
      const g = c.after, b = c.before, mid = Object.assign({}, g, { mult: b.mult * 2, chain: b.chain + 1 }), o = wheel.center(), x = FX.W / 2, y = FX.H / 2, A = HUSH, B = A + 0.55, last = `×${fmt(g.mult)}`;
      let title;
      hush(at, c);
      at(A, () => {
        wheel.unfocus(); dim(TINT.dimGold2, 0.7, 0.12); renderHud(mid); SFX.chain(mid.chain); SFX.impact(0.7); FX.shake(9); vibrate([60, 30, 70]); FX.flash(TINT.gold[0], 0.5, 0.35);
        FX.ring(o.x, o.y, TINT.gold[0], 420, 0.6, 26); FX.burst({ x, y, n: 110, speed: 600, colors: TINT.gold, life: 1, size: 15 });
        title = text.title(['ダブル!', last], 'c-gold', [21, fitSize(last, 36)]);
        title.children[0].className = 't-line c-fire';
        keepSize(title, 1, `×${fmt(mid.mult)}`);
      });
      at(B, () => {
        keepSize(title, 1, last); title.children[1].className = 't-line c-fire'; motion(title.children[1], [{ transform: 'scale(1.7)' }, { transform: 'scale(.94)', offset: 0.6 }, { transform: 'none' }], 300, 'ease-out');
        renderHud(g); SFX.chain(g.chain + 2); SFX.impact(1); SFX.fanfare(g.chain); FX.shake(16); vibrate([80, 30, 140]); FX.flash(TINT.fire[0], 0.7, 0.45);
        FX.rays(x, y, TINT.fire, 1.4, 0.24); FX.ring(x, y, TINT.fire[0], 620, 0.8, 36); FX.burst({ x, y, n: 190, speed: 760, colors: [...TINT.fire, ...TINT.gold], life: 1.3, size: 17 });
        text.info(`${g.chain}連チャン`, [multChange(c)]);
      });
      at(B + 0.3, () => FX.confetti(70, TINT.gold));
      return B + 1.15;
    },

    /* ---- 復活（1.6秒）：暗くなって無音 → ストックが砕けて光る。逆払いを防いだときは、赤い闇から ---- */
    revival(c, at, during) {
      const g = c.after, x = FX.W / 2, y = FX.H / 2, rain = g.mode === 'super', rev = c.cell === 'reverse', cols = rain ? TINT.rainbow : TINT.gem, HIT = 0.72, left = g.stock ? `ストック残り${g.stock}個` : 'ストックなし';
      let el, move = () => {};
      at(0, () => { SFX.silence(); FX.calm(true); freeze(true); wheel.focus(c.index); dim(rev ? '#3a0009' : '#000', 0.94, 0.25); });
      at(0.36, () => { el = gemEl(); SFX.heart(1); vibrate([50, 80, 40]); });
      during(0.36, 0.3, (u) => { el.style.opacity = Math.min(1, u * 1.6); el.style.transform = `translate(-50%, -50%) scale(${1.25 - 0.25 * u})`; });
      at(HIT, () => {
        freeze(false); FX.calm(false); wheel.unfocus(); dim(rain ? TINT.dimSuper : TINT.dimKaku, 0.66, 0.1); move = breakEl(el, 4, 4); renderHud(g);
        SFX.shatter(); SFX.impact(1); SFX.fanfare(4); SFX.stock(); FX.flash('#fff', 0.85, 0.5); FX.shake(17); vibrate([80, 30, 80, 30, 180]);
        FX.rays(x, y, cols, 1.2, 0.28); FX.ring(x, y, cols[0], 640, 0.8, 36); FX.burst({ x, y, n: 190, speed: 720, colors: cols, life: 1.1, size: 16 });
        text.title(['復活!'], rain ? 'c-super' : 'c-kakuhen', [34]);
        if (rev) FX.burst({ x, y, n: 90, speed: 620, colors: RED, life: 1, size: 14, g: 420 });
        text.info(rev ? '逆払いを防いだ' : left, [...(rev ? [left] : []), `×${fmt(g.mult)}のまま続く`]);
      });
      during(HIT + 0.01, 0.7, (u) => move(u, 0.7));
      return 1.6;
    },

    /* ---- ストックがなくなった ---- */
    noStock(c, at) {
      at(0, () => { dim(TINT.dimKaku4, 0.78, 0.12); SFX.heart(1); vibrate([50, 90, 40]); text.title(['次のSTOPで', '終了'], 'c-kakuhen', [14, 26]); if (hasReverse(L.tableOf(c.after))) text.info('逆払いは負け', [`${signed(L.totalIf(c.after, 'reverse'))}で終わる`]); });
      at(0.55, () => { SFX.heart(1.1); vibrate([50, 90, 40]); });
      return 1.05;
    },

    /* ---- 復活＋1：ストックの印が現れ、上の枠に収まる ---- */
    stockUp(c, at, during) {
      const g = c.after, x = FX.W / 2, y = FX.H / 2, T = 0.12, L0 = T + 0.5, LAND = L0 + 0.28;
      let el, to;
      at(0, () => wheel.focus(c.index));
      at(T, () => {
        wheel.unfocus(); dim(TINT.dimKaku, 0.7, 0.12); el = gemEl(); SFX.stock(); SFX.impact(0.45); vibrate([40, 30, 70]); FX.shake(5);
        FX.ring(x, y, TINT.gem[0], 420, 0.65, 26); FX.burst({ x, y, n: 90, speed: 500, colors: TINT.gem, life: 0.9, size: 14 });
        text.info('復活＋1', ['倍率と連チャン数はそのまま']);
        const s = $('stock').querySelectorAll('svg')[g.stock - 1].getBoundingClientRect(), b = el.getBoundingClientRect();
        to = { x: s.left + s.width / 2 - (b.left + b.width / 2), y: s.top + s.height / 2 - (b.top + b.height / 2), k: s.width / b.width };
      });
      during(T, 0.24, (u) => { el.style.opacity = Math.min(1, u * 3); el.style.transform = `translate(-50%, -50%) scale(${1.5 - 0.5 * (1 - Math.pow(1 - u, 3))})`; });
      during(L0, LAND - L0, (u) => { const e = reduced.matches ? 0 : u * u; el.style.transform = `translate(calc(-50% + ${to.x * e}px), calc(-50% + ${to.y * e}px)) scale(${1 + (to.k - 1) * e})`; if (u >= 1) el.remove(); });
      at(LAND, () => { renderHud(g); dim('#000', 0, 0.15); SFX.chain(g.chain + 1); motion($('stock'), [{ transform: 'scale(1.5)' }, { transform: 'none' }], 260); });
      return 1.35;
    },

    /* ---- ステージ終了：何連チャンしたかを見せてから、STOP の演出へ ---- */
    stageEnd(c, at) {
      const e = L.stageOf(c.after), x = FX.W / 2, y = FX.H / 2, rain = c.before.mode === 'super', cols = rain ? TINT.rainbow : TINT.kaku, name = `${STAGE_NAME[c.before.mode]}終了`, T = HUSH;
      hush(at, c);
      at(T, () => {
        wheel.unfocus(); dim(rain ? TINT.dimSuper : TINT.dimKaku, 0.84, 0.15); FX.flash(cols[0], 0.5, 0.45); FX.shake(8); SFX.impact(0.8); SFX.fanfare(Math.min(7, e.n)); vibrate([60, 30, 110]);
        text.title([name, `${e.n}連チャン`], rain ? 'c-super' : 'c-kakuhen', [fitSize(name, 12), e.n > 9 ? 20 : 23]);
        text.info(`×${fmt(e.from)} → ×${fmt(e.to)}`);
        FX.ring(x, y, cols[0], 460, 0.7, 24); FX.burst({ x, y, n: 90 + e.n * 12, speed: 520, colors: cols, life: 1.1, size: 15 });
      });
      return T + 1.35;
    },

    /* ---- COMPLETE（5秒） ---- */
    complete(c, at, during) {
      const words = c.lines || ['COMPLETE', `×${fmt(c.after.mult)}`], g = c.after, o = wheel.center(), mx = FX.W / 2, my = FX.H / 2;
      let title;
      at(0, () => { SFX.silence(); freeze(true); wheel.focus(c.index); });
      if (c.link) at(0.41, () => breakLink(c.link, TINT.shardKaku, 520));
      at(0.45, () => { dim('#000', 0.96, 0.4); SFX.riser(0.85); FX.orb(o.x, o.y, [TINT.ringPlat, TINT.orbTop], 10, 420, 0.95, 0.8); });
      at(1.3, () => {
        freeze(false); (c.hud || renderHud)(g); dim(TINT.dimTop, 0.88, 0.1);
        FX.flash(TINT.flashTop, 1, 0.7); FX.shake(26); vibrate([150, 50, 150, 50, 400]);
        SFX.impact(1.3); SFX.fanfare(7); SFX.shimmer();
        FX.rays(mx, my, [TINT.ringPlat, TINT.goldMid, '#ffffff'], 3.6, 0.3);
        FX.ring(mx, my, '#fff', 800, 1, 50); FX.ring(mx, my, TINT.goldMid, 560, 1.2, 24);
        FX.burst({ x: mx, y: my, n: 330, speed: 980, colors: [...TINT.plat, ...TINT.gold], life: 2, size: 19, g: 160 });
        title = text.title([...words, '+0'], 'c-kiwami', [words[0].length > 4 ? 17.5 : 30, fitSize(words[1], 34), moneySize(totalOf(g.finished))]);
        title.children[2].className = 't-line c-gold';
        title.children[2].style.visibility = 'hidden';
      });
      at(2.1, () => { title.children[2].style.visibility = ''; });
      countUp(during, 2.1, 1.3, () => title, 2, totalOf(g.finished), g.finished.reward);
      for (let i = 0; i < 6; i++) at(1.9 + i * 0.42, () => {
        const x = rnd(0.12, 0.88) * FX.W, y = rnd(0.1, 0.5) * FX.H;
        FX.burst({ x, y, n: 70, speed: 430, colors: [pick(TINT.rainbow), '#fff', TINT.lead], life: 1.3, size: 14 });
        FX.ring(x, y, TINT.ringPlat, 130, 0.5, 8); SFX.impact(0.35); SFX.chain(g.chain + i);
      });
      at(3.4, () => { SFX.fanfare(12); FX.confetti(150, [...TINT.gold, ...TINT.plat]); FX.shake(10); vibrate(200); });
      return 5;
    },

    /* ---- ストップ ---- */
    stop(c, at, during) {
      const g = c.after, p = Math.log2(g.mult), o = wheel.center();
      const T = 0.35, len = 0.8 + p * 0.09;
      let title;
      at(0, () => { wheel.focus(c.index); });
      at(T, () => {
        wheel.unfocus(); dim('#00200f', 0.6, 0.12); FX.flash('#5af09a', 0.35 + p * 0.05, 0.4); SFX.win(p); SFX.impact(0.35 + p * 0.07);
        FX.ring(o.x, o.y, '#5af09a', 340 + p * 50, 0.7, 18 + p * 3); FX.confetti(70 + p * 45, [...GREEN, ...(p >= 3 ? TINT.rainbow : [])]);
        FX.burst({ x: o.x, y: o.y, n: 50 + p * 28, speed: 480 + p * 60, colors: GREEN, life: 1.2, size: 14 });
        if (p >= 2) FX.rays(o.x, o.y, p >= 5 ? TINT.gold : GREEN, 1.4 + p * 0.1, 0.14 + p * 0.02);
        if (p >= 3) FX.shake(p * 2);
        vibrate(p >= 3 ? [60, 40, 60, 40, 120] : 60);
        title = text.title(['STOP', '+0'], 'c-green', [16 + p, moneySize(totalOf(g.finished))]);
      });
      countUp(during, T + 0.15, len, () => title, 1, totalOf(g.finished), g.finished.reward);
      for (let i = 0; i < p - 2; i++) at(T + 0.35 + i * 0.24, () => {
        FX.burst({ x: rnd(0.1, 0.9) * FX.W, y: rnd(0.12, 0.45) * FX.H, n: 55, speed: 400, colors: [pick(TINT.rainbow), '#fff'], life: 1.1, size: 13 }); SFX.impact(0.25);
      });
      return T + len + 0.85;
    },

    /* ---- 逆払い ---- */
    /* ---- ×0：積み上げた獲得予定が崩れて0になる ---- */
    zero(c, at, during) {
      const g = c.after, W = g.bonus || 0, had = W + g.base * g.mult, left = totalOf(g.finished), words = !W ? ['帳消し'] : [g.hold === 'bet' ? '報酬ごと' : 'ルーレット分', '帳消し'], p = Math.min(10, Math.log2(g.mult)), o = wheel.center(), len = 0.7 + p * 0.05, T = 1.0;
      let title;
      at(0, () => { SFX.silence(); freeze(true); wheel.focus(c.index); });
      at(0.45, () => { FX.calm(true); dim('#0a0f1c', 0.86, 0.3); SFX.heart(1); vibrate(50); });
      at(T, () => {
        freeze(false); wheel.unfocus(); SFX.down(); SFX.impact(0.5); FX.flash('#cfd8ea', 0.4, 0.4); FX.shake(5 + p);
        FX.ring(o.x, o.y, '#9fb0d4', 420, 0.8, 24);
        title = text.title([...words, signed(had)], 'c-gray', W ? [14, 20, moneySize(had)] : [22, moneySize(had)]);
      });
      let k = -1;
      during(T + 0.35, len, (u) => {
        const n = Math.floor(u * 12);
        setLine(title, words.length, signed(u >= 1 ? left : Math.round(left + (had - left) * Math.pow(1 - u, 2))));
        if (n !== k) { k = n; SFX.count(1 - u); }
      });
      at(T + 0.35 + len, () => {
        SFX.shatter(); FX.shake(8 + p); vibrate([90, 40, 60]); renderHud(g);
        FX.burst({ x: o.x, y: o.y, n: 70 + p * 18, speed: 420 + p * 30, colors: ['#cfd8ea', '#8d9bbd', '#56627f'], life: 1.2, size: 14, g: 460 });
      });
      return T + 0.35 + len + 0.95;
    },
    reverse(c, at, during) {
      const g = c.after, W = g.bonus || 0, lost = W > 0 && g.hold === 'bet', all = totalOf(g.finished), paid = lost ? all : g.finished.delta, p = Math.log2(g.mult), k = c.link, o = k ? k.o : wheel.center(), m = k ? k.m : FX.mesh(o.x, o.y, 8 + Math.round(p)), T = k ? 0 : 1.25;
      let title, off = () => {};
      if (!k) at(0, () => { SFX.silence(); freeze(true); wheel.focus(c.index); });
      if (!k) at(0.5, () => { FX.calm(true); dim('#3a0009', 0.86, 0.35); SFX.heart(1.1); vibrate(50); });
      if (!k) at(0.85, () => { off = FX.cracks(m, '#ff1f3d', 0.4, 0.9 + p * 0.1); SFX.crack(); SFX.crack(); FX.shake(5 + p); });
      at(T, () => {
        freeze(false); wheel.unfocus(); SFX.lose(p); SFX.impact(0.6 + p * 0.07); FX.flash('#ff2a44', 0.35 + p * 0.06, 0.45); FX.shake(8 + p * 2.4);
        vibrate(p >= 3 ? [200, 60, 200, 60, 300] : [160, 50, 120]);
        FX.burst({ x: o.x, y: o.y, n: 50 + p * 34, speed: 460 + p * 70, colors: RED, life: 1.3, size: 14 + p, g: 420 });
        if (k) { dim('#4a000c', 0.8, 0); breakLink(k, '#ff6a7c', 420 + p * 40); } else if (p >= 2) { off(); SFX.shatter(); dim('#4a000c', 0.8, 0); FX.fling(m.polys, o.x, o.y, '#22030a', '#ff6a7c', 380 + p * 40, 1.2); }
        title = lost ? text.title(['報酬ごと', '逆払い', signed(paid)], 'c-red', [14, 20 + p * 0.6, moneySize(paid)]) : text.title(['逆払い', signed(paid)], 'c-red', [22 + p, moneySize(paid)]);
      });
      for (let i = 0; i < p - 3; i++) at(T + 0.35 + i * 0.3, () => { FX.shake(8 + p); SFX.impact(0.5); FX.burst({ x: rnd(0.1, 0.9) * FX.W, y: rnd(0.2, 0.8) * FX.H, n: 50, speed: 380, colors: RED, life: 0.9, size: 15 }); });
      const end = T + 1.2 + p * 0.09;
      if (!W || lost) return end;
      // 報酬を守っているとき：ルーレットのマイナスを見せたあと、報酬と合わせた合計を出す
      at(end, () => {
        title.remove();
        title = text.title(['合計', signed(all), ...(all > 0 ? ['報酬は残った!'] : [])], all > 0 ? 'c-gold' : all < 0 ? 'c-red' : 'c-gray', [13, moneySize(all), 12]);
        if (all > 0) title.children[2].style.visibility = 'hidden';
        SFX.count(1); SFX.impact(0.3);
      });
      if (all > 0) at(end + 0.6, () => {
        title.children[2].style.visibility = ''; dim(TINT.dimGold3, 0.8, 0.3); SFX.win(1); vibrate(60);
        FX.burst({ x: o.x, y: o.y, n: 70, speed: 430, colors: TINT.gold, life: 1.1, size: 14 });
      });
      return end + (all > 0 ? 1.7 : 1.1);
    },
  };

  /** 1スピン分の演出を順に再生する */
  /** 分岐の直後は、静止して暗くなるまでの前置きを省く（秒） */
  const AFTER_BRANCH = { zero: 0.45, complete: 0.4, kakuhenEntry: 0.3, reverse: 0.5 };      // 確変と逆払いは、ふつうはひび（link）から直接始まる。ここの値は、分岐をスキップしたとき
  async function playAll(outcome, afterBranch) {
    const c = Object.assign({ views: {}, link: afterBranch ? link : null }, outcome);
    c.views.chain = outcome.after;
    let lead = (afterBranch && AFTER_BRANCH[outcome.effects[0]]) || 0;
    if (c.link && /kakuhenEntry|reverse/.test(outcome.effects[0])) lead = 0;
    if (c.link && outcome.effects[0] !== 'kakuhenEntry') text.clear();
    for (const name of outcome.effects) { await play(name, c, lead); lead = 0; }
    link = null;
  }

  /* ================================================================
   * ゲーム進行。phase: idle → spinning → effect → idle / result
   * ================================================================ */
  let phase = 'idle', readyAt = 0, autoTask = null;

  function stopAuto() { if (autoTask) { tasks.delete(autoTask); autoTask = null; } }

  function startSpin() {
    if (phase !== 'idle' || covered()) return;
    stopAuto();
    keepAwake();
    if (view === 'flip') { spinFlip(); return; }
    if (adoptDisk()) { enter(); if (phase !== 'idle') return; }
    if (view === 'rate') {
      if (save.rate.pending || save.rate.result) return;
      save = L.beginRate(save, DEBUG ? takeForced() : undefined);
      persist();
      runRate();
      return;
    }
    if (save.game.finished || save.game.pending) return;
    // 抽選と保存を先に済ませてから回す
    save = L.beginSpin(save, takeForced(), takeOmen());
    persist();
    runSpin();
  }

  function runSpin() {
    const p = save.game.pending, w = L.tableOf(save.game).w;
    phase = 'spinning';
    text.clear();
    renderAll();
    rotate(p, w, () => settle(p.id), 0, staged() && { kind: save.game.mode, n: save.game.stage ? L.stageOf(save.game).n : 1 });
  }

  function runRate() {
    const p = save.rate.pending;
    phase = 'spinning';
    text.clear();
    renderAll();
    rotate(p, save.rate.table.w, () => settleRate(p.id));
  }

  /* ---- フリップの進行 ---- */
  const flipNow = () => { const g = save.flip.game; return [g.id, g.steps.length, g.stage && [g.stage.t, g.stage.left], g.winner, !!g.pending, !!g.finished, flipPay()].join(); };
  /** 別タブが先に進めていたら、その状態に合わせる。見ていた場面と同じときだけ、押した操作を続ける */
  function sameFlip() {
    const was = flipNow();
    if (!adoptDisk()) return true;
    enter();
    return phase === 'idle' && flipNow() === was;
  }
  /** スタート盤・勝負盤・激アツ盤のどれでも同じ。抽選と保存を先に済ませてから回す */
  function spinFlip() {
    if (phase !== 'idle' || covered() || performance.now() < readyAt || !sameFlip()) return;
    stopAuto();
    const next = K.beginFlip(save, takeForced(), takeOmen());
    if (next === save) return;
    save = next;
    persist();
    runFlip();
  }
  function runFlip() {
    const g = save.flip.game, p = g.pending;
    phase = 'spinning';
    text.clear();
    renderAll();
    const e = flipOnStage(g);
    rotate(p, L.flipTable(g, p.wheel).w, () => settleFlip(p.id), e ? 0 : L.flipLevel(g.P), e && { kind: flipMode(g), n: Math.max(1, e.t), last: e.t > 0 && e.left === 1 });
  }
  async function settleFlip(spinId) {
    if (adoptDisk()) { const p = save.flip.game.pending; if (!p || p.id !== spinId) return enter(); }
    const r = K.commitFlip(save, spinId);      // セッション中なら、その記録も同じ1回の保存に入る
    save = r.save;
    persist();
    if (!r.outcome) return enter();
    phase = 'effect';
    renderChrome0();
    await playFlip(r.outcome);
    endFlip(r.outcome.before.wheel, r.outcome.step.hit === false && r.outcome.after.stage.left > 1);
  }
  const autoOn = () => save.settings.auto || fast;
  function endFlip(was, miss) {
    const g = save.flip.game;
    if (g.finished) { showFlipResult(); return; }
    phase = 'idle';
    if (was !== g.wheel && g.wheel !== 'enter' && g.wheel !== 'hot2') motion($('frame'), [{ opacity: 0, transform: 'scale(.9)' }, { opacity: 1, transform: 'none' }], 260);      // 別の盤に替わった
    readyAt = performance.now() + 350;      // 演出を飛ばす連打で、そのまま次を回してしまわないように
    wheel.set(g.rotation);
    renderAll();
    if (!modalOpen() && [document.body, $('skip'), $('spin')].includes(document.activeElement)) $('spin').focus({ preventScroll: true });
    $('live').textContent = `獲得予定 ${fmt(g.P * g.base)}。${g.stage ? `${g.stage.t}連チャン。残り${g.stage.left}回` : `${g.shield ? '盾あり。' : ''}次は${FLIP_NAME[g.wheel]}`}`;
    armAuto(false, miss ? STAGE.miss : undefined);
  }
  /** マスに合った演出を選ぶ。上限に達したときは、計算の演出のあとに MAX を出す */
  async function playFlip(o) {
    const s = o.step || {}, go = (name, lead, g) => play(name, Object.assign({ finish() { renderFlip(g || o.after); } }, o), lead);
    if (s.hit !== undefined) return playStage(o, go);
    if (s.end === 'stop') return go('flTake');
    if (s.end === 'lose') return go('flLose');
    if (s.end === 'reverse') return go('flReverse');
    if (s.guard) return go('flGuard');
    if (s.hot) return go('flHot');
    const k = L.flipCell(o.cell, o.before.shield);
    await go(k === 'shield' ? 'flShield' : k[0] === '+' ? 'flAdd' : k[0] === 'x' ? 'flMul' : 'flDown');
    if (s.end === 'max') await go('flMax', 0.44);
  }
  /** 激アツステージの演出。終わりが決まったあとも、精算の演出が始まるまでは、ステージの画面のままにする */
  async function playStage(o, go) {
    if (o.step.end === 'reverse') return go('flReverse');
    const s = o.step, n = o.after.stage.t, mile = MILES.includes(n), now = Object.assign({}, o.after, { finished: null });
    if (!s.hit) {
      await go('flMiss', 0, now);
      if (!s.end) { if (o.after.stage.left === 1) await go('flLast'); return; }
      await go('flStageEnd', 0, now);
      return go('flTake');
    }
    if (s.up) now.wheel = 'hot1';      // 上がる演出までは、前の盤のまま
    if (s.last) await go('flBack', 0, now);
    if (mile) await go('flMile', 0, now); else if (!s.last) await go('flWin', 0, now);
    if (s.end === 'max') return go('flMax', 0.44);
    if (s.up) return go('flRise');
  }
  function pickWinner(id) {
    if (view !== 'flip' || phase !== 'idle' || covered() || !sameFlip()) return;
    save = L.pickFlip(save, id);
    persist();
    renderAll();
    if (id === null) return;
    if (flipStep() === 'payers') {
      motion($('flPick'), [{ opacity: 0, transform: 'translateX(24px)' }, { opacity: 1, transform: 'none' }], 220);
      $('live').textContent = `${flipName(id)} が回します。払う人を選んでください`;
      readyAt = performance.now() + 250;      // 名前の2度押しで、払う人まで選んでしまわないように
      $('flPickList').firstElementChild.focus({ preventScroll: true });
      return;
    }
    motion($('frame'), [{ opacity: 0.14, transform: 'scale(.94)' }, { opacity: 1, transform: 'none' }], 300);
    $('spin').focus({ preventScroll: true });
  }
  /** 払う人を選ぶ・外す。id は人の番号か 'all'（全員） */
  function pickPayer(id) {
    if (flipStep() !== 'payers' || covered() || performance.now() < readyAt || !sameFlip()) return;
    save = L.payFlip(save, id);
    persist();
    renderFlip(save.flip.game);
    renderTurn();
  }
  function flipAgain() {
    if (phase !== 'result' || performance.now() < readyAt || covered()) return;
    adoptDisk();
    save = K.clearFlip(save);
    persist();
    enter();
  }
  /** 直前の1ゲームの取り消し。確認してから、1度だけ戻す */
  function askUndo() {
    adoptIfIdle();
    const F = save.flip, t = F.last, h = t && F.history.find((x) => x.id === t.id);
    if (!t || L.flipOn(F.game)) return;
    ask('直前の1ゲームを\n取り消しますか？', `${h ? `${h.name} の${FLIP_END[h.result]}（${signed(h.delta)}）を取り消し、` : ''}全員の収支をその前に戻します。${save.session && save.session.log.some((e) => e.g === t.id) ? 'セッションの記録も一緒に消えます。' : ''}元に戻せません。`, '取り消す', () => {
      adoptIfIdle();
      const next = K.undoFlip(save, t.id);
      if (next === save) return;
      save = next;
      persist();
      enter();
      if (modalOpen()) renderFlipHistory();
      toast('直前の1ゲームを取り消しました');
    });
  }
  function askReset() {
    if (L.flipOn(save.flip.game)) return;
    ask('収支をリセットしますか？', '全員の収支を0に戻します。元に戻せません。履歴は残ります。', 'リセット', () => {
      adoptIfIdle();
      const next = L.resetFlip(save);
      if (next === save) return;
      save = next;
      persist();
      renderFlipHistory();
      if (phase === 'result') showFlipResult(); else renderAll();
      toast('収支をリセットしました');
    });
  }

  /** 決まっている停止位置 p まで回し、止まったら done を呼ぶ。level が高いほど、回転中の音を厚くする。stage はステージの種類と連チャン数 */
  function rotate(p, w, done, level, stage) {
    const T = stage ? STAGE.spin : save.settings.short ? SPIN_TIME_SHORT : SPIN_TIME;      // 終点と回転数は、ここで決めたまま変えない
    const from = wheel.rot % 360, to = L.spinEnd(from, p.index, p.offset, w, stage ? STAGE.turns : save.settings.short ? 3 : 5), early = stage ? STAGE.call : CALL_TIME;
    const names = wheel.names(), hint = p.omen || null;
    let t = 0, last = L.indexAt(from, w), kick = 0, tense = false, beat = 0, next = 0.25, heard = 0, passed = 0, told = !hint, named = false;
    pace = T / FAST.spin;
    omen.clear(); call.close(); setSlow(false);
    if (fast) SFX.silence();      // 前の演出の音を、次のスピンに残さない
    SFX.start(); vibrate(20);
    const task = addTask((real) => {
      const dt = real * warp();
      t += dt; heard += real; passed += real;
      const u = L.spinEase(t, T), rot = from + (to - from) * u;
      wheel.set(rot);
      const at = L.pointerAt(rot, w), s = at.index;
      // 予告は、決まった結果のヒントを色で見せるだけ。赤と虹は、色が出たあとだけ通常の速さに戻す
      if (!told && t < T && (hint.late ? t >= T - OMEN.late : passed >= OMEN.at)) {
        told = true;
        omen.show(hint.k);
        if (save.settings.climax && !stage && (hint.k === 'red' || hint.k === 'rainbow')) setSlow(true);      // ステージ中は、予告では遅くしない
      }
      if (!named && t >= T - early && t < T) { named = true; call.open(names[s]); } else if (named && s !== last) call.set(names[s]);
      if (!tense && t >= T - 1.05) { tense = true; $('app').classList.add('tense'); SFX.tension(1.1); }
      if (level && !tense && t >= next) { next += (0.54 - level * 0.08) * (fast ? 2 : 1); SFX.drive(level, beat++); }
      if (stage && t >= next && t < T - 0.3) { next += fast ? 0.5 : 0.25; if (!stage.last) SFX.groove(stage.kind, stage.n, beat); else if (beat % 4 === 0) SFX.heart(1); beat++; }
      kick *= Math.exp(-14 * dt);
      if (s !== last) { last = s; kick = 1; if (!fast || heard > 0.05) { heard = 0; SFX.tick(clamp01(t / T)); } if (t > T - 1.2) vibrate(8); }
      // 境界のピンが針を押し、通過した瞬間に弾かれる
      const reach = Math.min(5, at.width * 0.11), push = at.gap < reach ? 1 - at.gap / reach : 0;
      setNeedle(reduced.matches ? 0 : Math.max(kick, push) * -20);
      if (t >= T) {
        tasks.delete(task);
        wheel.set(L.stopAngle(p.index, p.offset, w));
        setNeedle(0);
        $('app').classList.remove('tense');
        if (named) call.set(names[p.index]);
        call.stop(); omen.clear(); setSlow(false);
        done();
      }
    });
  }
  let needle = 0;
  function setNeedle(deg) {
    if (Math.abs(deg) < 0.05) deg = 0;
    if (deg !== needle) { needle = deg; $('pointer').style.transform = `rotate(${deg}deg)`; }
  }

  async function settleRate(spinId) {
    if (adoptDisk()) { const p = save.rate.pending; if (!p || p.id !== spinId) return enter(); }
    const index = save.rate.pending ? save.rate.pending.index : 0, r = L.commitRate(save, spinId);
    save = r.save;
    persist();
    if (!r.result) return enter();
    phase = 'effect';
    renderChrome0();
    await play('rate', { result: r.result, index, finish: () => { phase = 'result'; renderRate(); wheel.showRate(save.rate.table); } });
    showRateResult();
  }

  async function settle(spinId) {
    // 別タブがこのスピンを先に確定していたら、加算せずその状態に合わせる
    if (adoptDisk()) { const p = save.game.pending; if (!p || p.id !== spinId) return enter(); }
    const g = save.game, ask = L.waitsTap(g);
    let r = { outcome: null };
    phase = 'effect';
    renderChrome0();
    if (ask) {
      //「確変?!」：タップした瞬間に結果が決まり、その場で保存する
      await play('branch', { before: g, after: g, index: g.pending.index, views: {}, decide(x) {
        if (adoptDisk() && !(save.game.pending && save.game.pending.id === spinId)) return L.branchAt(L.showOf(g).split, x);      // 別タブが先に確定していた
        r = L.commitSpin(save, spinId, x);
        save = r.save;
        persist();
        return L.branchAt(L.showOf(g).split, x);
      } });
    } else {
      r = L.commitSpin(save, spinId);
      save = r.save;
      persist();
    }
    if (!r.outcome) { FX.calm(false); return enter(); }
    $('live').textContent = `${r.outcome.cell === 'kakuhen' ? '確変' : itemName(r.outcome.cell)}${/^saved/.test(r.outcome.as) ? 'を復活ストックで防いだ。' : ''}${r.outcome.cell === 'zero' ? '' : ` 倍率${save.game.mult}倍`}${staged() ? `、復活ストック${save.game.stock}個` : ''}`;
    await playAll(r.outcome, ask);
    if (save.game.finished) { showResult(); return; }
    phase = 'idle';
    renderAll();
    // 無効化で外れたフォーカスを戻し、キーボードだけで続けられるようにする
    if (!modalOpen() && [document.body, $('skip'), $('spin')].includes(document.activeElement)) $('spin').focus({ preventScroll: true });
    callAgain();
  }
  /** 演出が始まる前に、合計などで結果が先に見えないよう SPIN だけ更新する */
  function renderChrome0() { $('spin').disabled = true; $('hope').hidden = true; if (!STAGE_NAME[document.body.dataset.mode]) $('spinLabel').textContent = 'SPIN'; }

  function callAgain() {
    if (!fast && !staged()) text.callout('もう一回!', 'c-gold');
    armAuto();
  }
  /* 2つのタブが同時に自動で回すと、抽選が2回になる。先に名乗り、少し待っても自分のままなら回す */
  const TURN_KEY = `${STORE_KEY}.turn`;
  let solo = false;      // 名乗れない（保存できない）環境では、待たずに回す
  function claim(id) { try { localStorage.setItem(TURN_KEY, id); solo = false; } catch (e) { solo = true; } }
  function claimed(id) {
    try {
      if (localStorage.getItem(TURN_KEY) !== id) return solo;
      localStorage.removeItem(TURN_KEY);
    } catch (e) { /* 同上 */ }
    return true;
  }
  /** 次のスピンを自動で始める。sec は、間の秒数の指定。calm は、画面を切り替えた直後など、高速中でもふつうの長さだけ待つとき */
  function armAuto(calm, sec) {
    stopAuto();
    // 1回目は必ず自分で回す。フリップでは、回す人を選ぶ前と次のゲームには進まない
    const going = () => autoOn() || staged();      // ステージ中は、設定に関係なく自動で回し続ける
    if (!going() || phase !== 'idle' || !(view === 'chain' ? save.game.chain : view === 'flip' && save.flip.game.P)) return;
    let t = 0, mine = null, due = 0;
    autoTask = addTask((dt) => {
      if (covered()) { t = 0; mine = null; return; }      // 設定や履歴を見ている間は待つ
      t += dt;
      const wait = calm ? 0.8 : Math.min(sec === undefined ? 9 : sec, fast ? FAST.wait : staged() ? STAGE.wait : 0.8);
      if (t < wait - 0.1) return;
      if (!mine) { mine = `${Math.random()}`; claim(mine); due = Math.max(wait, t + 0.08); }
      if (t < due) return;
      if (!claimed(mine)) { t = 0; mine = null; return; }
      stopAuto();
      if (!going()) return;
      readyAt = 0;      // 連打よけの待ち時間は、自動のときには要らない
      startSpin();
    });
  }

  /** 更新で盤を標準に戻したことを、連チャンの画面で1回だけ知らせる。回転や演出の途中なら、終わってから */
  function showNotice() {
    if (!save.notice || asked || covered() || (phase !== 'idle' && phase !== 'result') || save.game.pending) return;
    save = L.readNotice(save);
    persist();
    ask('確変の盤が変わりました', '確変と超確変が、復活ストックのあるボーナスステージになりました。編集していた確変と超確変の盤だけを、新しい標準に戻しました。通常の盤の編集は、そのまま残っています。', '', null, true);
  }

  /** 保存データから画面を組み立てる（起動時・別タブの変更時）。未確定の抽選があれば続きから回す */
  function enter() {
    stopAuto();
    const g = save.game;
    phase = 'idle';
    document.body.dataset.view = view;
    document.body.classList.toggle('on-book', page === 'book');
    $('result').hidden = $('rateResult').hidden = $('flipResult').hidden = true;
    updateInert();
    if (page) { renderAll(); book.show(); return; }      // 途中の抽選は、ルーレットに戻ってから回す
    book.hide();
    if (view === 'rate') {
      wheel.set(save.rate.rotation);
      renderAll();
      if (save.rate.result) showRateResult();
      else if (save.rate.pending) runRate();
      return;
    }
    if (view === 'flip') {
      const f = save.flip.game;
      wheel.set(f.rotation);
      renderAll();
      if (f.finished) showFlipResult();
      else if (f.pending) runFlip();
      else armAuto(true);
      return;
    }
    wheel.show(g);
    wheel.set(g.rotation);
    shownMult = g.mult;
    renderAll();
    if (g.finished) showResult();
    else if (g.pending) runSpin();
    else if (staged()) armAuto(true);
  }

  /** 「収支」を開く。ルーレットはそのまま残し、上に重ねる */
  function openBook() {
    if ((phase !== 'idle' && phase !== 'result') || modalOpen() || page) return;
    text.clear();
    adoptDisk();
    page = 'book';
    persist();
    book.home();
    enter();
    motion($('book'), [{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], 240);
  }

  /** 3つの独立したルーレットを切り替える。ゲームの途中でも、戻れば続きから遊べる */
  function setView(v) {
    if ((phase !== 'idle' && phase !== 'result') || modalOpen() || (view === v && !page)) return;
    text.clear();
    adoptDisk();
    if (page) { page = null; if (view === v) { persist(); enter(); return; } }      // 収支から元の画面へ：結果が出ていれば、もう一度見せる
    // 見終えた結果は閉じ、戻ったときにすぐ回せるようにする（途中のゲームは変わらない）
    save = view === 'rate' ? L.clearRate(save) : view === 'flip' ? K.clearFlip(save) : L.nextGame(save);
    view = v;
    persist();
    enter();
    if (fast && view === 'chain') armAuto(true);      // 途中のゲームに戻ったら、続きから自動で回す
    // クロスフェード：新しい盤と数字を、少し奥から浮かび上がらせる
    motion(document.querySelector('.stage'), [{ opacity: 0, transform: 'scale(.94)' }, { opacity: 1, transform: 'none' }], 320);
    motion(document.querySelector(`.hud.${v}-only`), [{ opacity: 0, transform: 'translateY(-8px)' }, { opacity: 1, transform: 'none' }], 260);
  }
  function rateAgain() {
    if (phase !== 'result' || performance.now() < readyAt || covered()) return;
    adoptDisk();
    save = L.clearRate(save);
    persist();
    enter();
    if (phase === 'idle') $('spin').focus({ preventScroll: true });
  }
  function again() {
    if (phase !== 'result' || performance.now() < readyAt || covered()) return;
    adoptDisk();
    save = L.nextGame(save);
    persist();
    enter();
    if (phase === 'idle') $('spin').focus({ preventScroll: true });
  }

  /* ================================================================
   * 設定・履歴・入力
   * ================================================================ */
  const modals = [$('helpModal'), $('historyModal'), $('settingsModal'), $('newsModal'), $('bookModal')];
  let opener = null, asked = null, backTimer = 0, moving = false;
  const sheetOpen = () => modals.some((m) => !m.hidden);
  /** アプリとして開いているときは、端末の「戻る」で手前の画面から閉じる。重なっている画面の数だけ履歴を積み、続けて開け閉めしたときは最後に1回だけそろえる */
  function syncBack() {
    if (!APP) return;
    clearTimeout(backTimer);
    backTimer = setTimeout(() => {
      if (moving) return;      // 戻り終わってから、もう一度そろえる
      const now = (history.state && history.state.depth) || 0, want = (asked ? 1 : 0) + (sheetOpen() ? 1 : 0) + (book.deep() ? 1 : 0);
      for (let i = now + 1; i <= want; i++) history.pushState({ depth: i }, '');
      if (want < now) { moving = true; history.go(want - now); }
    }, 0);
  }
  function modalOpen() { return !!asked || sheetOpen(); }
  /** ルーレットを操作できないとき：設定などを開いているか、「収支」を見ている */
  function covered() { return page === 'book' || modalOpen(); }
  function updateInert() {
    const m = modalOpen();
    if (m) closeTip();
    $('app').inert = m || !$('result').hidden || !$('rateResult').hidden || !$('flipResult').hidden;
    $('result').inert = $('rateResult').inert = $('flipResult').inert = m;
    for (const x of modals) if (!x.hidden) x.inert = !!asked;
    $('fast').hidden = m || page === 'book' || $('app').inert;      // 結果と設定などの画面では隠す
    document.body.classList.toggle('asking', !!asked && !sheetOpen());
  }
  /** 取り消せない操作の前に確かめる。ok を押したときだけ fn を実行する */
  /** opt.name：名前の入力欄を出し、その値で始める。opt.calm：消えるものがない確認（赤くしない）。opt.pad：数字ボタンを入れる。opt.no：[ボタンの名前, 断ったときの処理] */
  function ask(title, body, ok, fn, tell, opt) {
    if (asked) return;
    const o = opt || {};
    $('confirm').classList.toggle('calm', !!o.calm);
    $('confirm').classList.toggle('pad', !!o.pad);
    $('cYes').disabled = false;
    $('cNameRow').hidden = o.name === undefined;
    $('cName').value = o.name || '';
    $('confirm').classList.toggle('tell', !!tell);      // tell：知らせるだけで、ボタンは「閉じる」だけ
    $('cYes').hidden = !!tell;
    $('cNo').textContent = tell ? '閉じる' : o.no ? o.no[0] : 'やめる';
    asked = { fn, no: o.no && o.no[1], back: document.activeElement };
    $('cTitle').textContent = title; if (body instanceof Node) $('cBody').replaceChildren(body); else $('cBody').textContent = body; $('cYes').textContent = ok;
    $('confirm').hidden = false;
    syncBack();
    updateInert();
    $('cNo').focus({ preventScroll: true });
  }
  let closedAt = -1e9;      // 確認の窓かシートを、最後に閉じた時刻
  function answer(yes) {
    if (!asked || (yes && $('cYes').disabled)) return;
    closedAt = performance.now();
    const { fn, no, back } = asked;
    asked = null;
    $('confirm').hidden = true;
    syncBack();
    updateInert();
    if (back && back.isConnected) back.focus({ preventScroll: true });
    if (yes) fn(); else if (no) no();
  }
  function openModal(m) {
    opener = document.activeElement;
    adoptIfIdle();
    renderChrome();
    m.classList.remove('closing');
    m.inert = false;
    m.firstElementChild.style.transform = '';
    m.firstElementChild.style.removeProperty('--y');
    m.hidden = false;
    syncBack();
    if (m === $('historyModal')) { renderRateHistory(); renderFlipHistory(); renderRecords(); renderHistory(); disarmReset(); }
    if (m === $('helpModal')) renderOmenHelp();
    if (m === $('helpModal')) { $('helpSplit').textContent = pct(save.game.split[0] / 1000); $('helpLimit').textContent = save.game.limit; $('helpReward').textContent = save.settings.bonus ? `${fmt(save.settings.bonus)}ポイント・「${save.settings.hold === 'bet' ? '賭ける' : '守る'}」` : '0（ルーレットだけ）'; renderShows(); renderFlipHelp(); }
    $('soundRow').dataset.jump = view === 'rate' ? '演出・音' : '';
    if (m === $('settingsModal')) { renderSkins(); renderPresets(); }
    if (m === $('settingsModal') && view === 'flip') { $('flFightMsg').textContent = $('flMsg').textContent = ''; renderFlipTune(save.flip.settings); }
    for (const el of fitted) if (m.contains(el)) fit(el);
    m.firstElementChild.scrollTop = 0;
    renderJump(m);
    if (m === $('helpModal') && (page || view !== 'chain')) jumpTo(m, page ? '収支' : view === 'flip' ? 'フリップ' : 'レート', true);      // 今の画面の説明から見せる
    updateInert();
    m.querySelector('.close').focus({ preventScroll: true });
  }
  /* ---- 設定と遊び方の目次。見えている見出し（data-jump）だけを並べ、押すとそこまで送る ---- */
  const jumpList = (m) => [...m.querySelectorAll('[data-jump]')].filter((x) => x.dataset.jump && x.getClientRects().length);
  const jumpTop = (m) => m.querySelector('.jump').getBoundingClientRect().bottom;
  let jumpHold = 0;      // 押したあとの送りが終わるまで、目印を動かさない
  function renderJump(m) {
    const nav = m.querySelector('.jump');
    if (!nav) return;
    nav.innerHTML = jumpList(m).map((x) => `<button type="button">${x.dataset.jump}</button>`).join('');
    jumpHold = 0;
    markJump(m);
  }
  function markJump(m, name) {
    const sheet = m.firstElementChild, list = jumpList(m), line = jumpTop(m) + 24, end = sheet.scrollTop + sheet.clientHeight >= sheet.scrollHeight - 4 && sheet.scrollTop > 0;
    const at = name ? list.findIndex((x) => x.dataset.jump === name) : end ? list.length - 1 : Math.max(0, list.findLastIndex ? list.findLastIndex((x) => x.getBoundingClientRect().top <= line) : list.filter((x) => x.getBoundingClientRect().top <= line).length - 1);
    [...m.querySelector('.jump').children].forEach((b, i) => { if ((b.getAttribute('aria-current') === 'true') !== (i === at)) b.setAttribute('aria-current', i === at); });
  }
  function jumpTo(m, name, now) {
    const sheet = m.firstElementChild, x = jumpList(m).find((y) => y.dataset.jump === name);
    if (!x) return;
    markJump(m, name);
    jumpHold = performance.now() + 700;
    sheet.scrollTo({ top: sheet.scrollTop + x.getBoundingClientRect().top - jumpTop(m) - 8, behavior: now || reduced.matches ? 'auto' : 'smooth' });
  }

  /* ---- 設定の保存と呼び出し。今のルーレットの3つの枠だけを見せる ---- */
  const PRE_FOR = { chain: '連チャン', rate: 'レート', flip: 'フリップ' };
  /** 主な値 [名前, 表示]。最初の3つは、違いがなくても確認に出す */
  const PRE_MAIN = {
    chain: (s) => [['平均点数', minus2(points(L.analyze(s).avg, s.base))], ['分散度', `${Math.round(s.spread)}`], ['連チャン上限', `${s.limit}回`], ['基準ポイント', fmt(s.base)], ['ルーレット前の報酬', fmt(s.bonus)]],
    rate: (s) => [['平均値', mean2(s.mean)], ['分散度', `${Math.round(s.spread)}`], ['最高額', fmt(s.max)], ['最低額', fmt(s.min)]],
    flip: (s) => { const t = L.flipStats(s); return [['平均値', minus2(points(t.avg, s.base))], ['分散度', `${Math.round(s.spread)}`], ['上限', `${s.limit}倍`], ['基準ポイント', fmt(s.base)], ['平均連チャン数', `${t.turns.toFixed(2)}回`]]; },
  };
  const PRE_MORE = {
    chain: [['kakuhen', '確変のあり・なし'], ['hold', '報酬の扱い'], ['items', '項目と出現率'], ['pins', '項目の固定'], ['split', '「確変?!」の分岐'], ['timing', 'タイミングの影響']],
    rate: [['values', '金額と確率'], ['pins', '金額の固定']],
    flip: [['items', '項目と出現率'], ['pins', '項目の固定']],
  };
  const presetNow = (i) => L.presetSettings(save, view, save.presets[view][i].s);
  function presetState(i) {      // 今の設定と同じか
    const a = L.presetSettings(save, view, L.settingsOf(save, view)), b = presetNow(i);
    return JSON.stringify(a) === JSON.stringify(b);
  }
  function renderPresets() {
    if ($('settingsModal').hidden) return;
    const lock = phase === 'effect' || phase === 'spinning' || L.presetLocked(save, view), list = save.presets[view];
    $('preFor').textContent = `${PRE_FOR[view]}・3つまで`;
    $('preLock').hidden = !lock || !list.some(Boolean);
    const html = list.map((x, i) => {
      if (!x) return `<li data-i="${i}"><span class="free">${i + 1}　空き</span><span class="do"><button type="button" class="put">今の設定を保存</button></span></li>`;
      const m = PRE_MAIN[view](presetNow(i));
      return `<li data-i="${i}"><span class="who"><b>${esc(x.name)}</b><small>${presetState(i) ? '<i>今の設定</i>' : ''}${m.slice(0, 3).map(([k, v]) => `${k.replace(/^(平均|連チャン上限|最高額).*/, (t) => (t[0] === '平' ? '平均' : t[0] === '連' ? '上限' : '最高'))}${v}`).join('・')}</small></span>`
        + `<span class="do"><button type="button" class="load"${lock ? ' disabled' : ''} aria-label="「${esc(x.name)}」を呼び出す">呼び出す</button><button type="button" class="put" aria-label="「${esc(x.name)}」に上書き">上書き</button><button type="button" class="del" aria-label="「${esc(x.name)}」を削除">削除</button></span></li>`;
    }).join('');
    if ($('preList').dataset.h !== html) { $('preList').innerHTML = html; $('preList').dataset.h = html; }
  }
  /** from から to への違いの表 */
  function presetDiff(from, to) {
    const a = PRE_MAIN[view](from), b = PRE_MAIN[view](to), d = document.createDocumentFragment(), dl = document.createElement('dl'), p = document.createElement('p');
    dl.className = 'diff';
    dl.innerHTML = a.map(([k, v], i) => (v === b[i][1] ? (i < 3 ? `<div class="same"><dt>${k}</dt><dd>${v}（同じ）</dd></div>` : '') : `<div><dt>${k}</dt><dd><s>${v} →</s> ${b[i][1]}</dd></div>`)).join('');
    const more = PRE_MORE[view].filter(([k]) => JSON.stringify(from[k]) !== JSON.stringify(to[k])).map((x) => x[1]);
    p.textContent = more.length ? `ほかに変わるもの：${more.join('・')}` : a.every((x, i) => x[1] === b[i][1]) ? '今の設定と同じです。' : '';
    d.append(dl, p);
    return d;
  }
  function presetBrief(m) { const d = document.createDocumentFragment(); for (const x of m.slice(0, 3)) { const s = document.createElement('span'); s.className = 'brief'; s.textContent = x.join(' '); d.append(s); } return d; }
  function onPreset(e) {
    const t = e.target.closest('button'), i = t ? Number(t.closest('li').dataset.i) : -1, v = view;
    if (!t || t.disabled) return;
    adoptIfIdle();
    const x = save.presets[v][i], done = (next, said) => { if (view !== v) return; adoptIfIdle(); save = next(); persist(); renderPresets(); toast(said); };
    if (t.classList.contains('put')) {
      const now = L.settingsOf(save, v), name = () => $('cName').value;
      if (!x) ask('今の設定を保存', presetBrief(PRE_MAIN[v](now)), '保存', () => done(() => L.savePreset(save, v, i, name()), '設定を保存しました'), false, { name: `設定${i + 1}`, calm: true });
      else ask(`「${x.name}」\nに上書きしますか？`, presetDiff(presetNow(i), L.presetSettings(save, v, now)), '上書き', () => done(() => L.savePreset(save, v, i, name()), '設定を上書きしました'), false, { name: x.name });
    } else if (!x) renderPresets();      // 別のタブで消えていた
    else if (t.classList.contains('del')) ask(`「${x.name}」\nを削除しますか？`, '保存した設定だけを消します。今の設定・履歴・収支は変わりません。', '削除', () => done(() => L.removePreset(save, v, i), '保存した設定を削除しました'));
    else ask(`「${x.name}」\nを呼び出しますか？`, presetDiff(L.settingsOf(save, v), presetNow(i)), '呼び出す', () => {
      if (view !== v) return;
      adoptIfIdle();
      const next = L.loadPreset(save, v, i), ok = next !== save;      // 別のタブでゲームが始まっていたら、呼び出さない
      save = next;
      if (v === 'rate') showRateChange(); else if (v === 'flip') showFlipChange(); else { persist(); if (phase === 'idle') { renderAll(); wheel.set(save.game.rotation); } else renderChrome(); }
      renderPresets();
      toast(ok ? `「${x.name}」を呼び出しました` : '呼び出しは、ゲームが終わるとできます');
    }, false, { calm: true });
  }

  /** 遊び方：演出ごとの確変率を、今の分岐の設定から計算して並べる */
  function renderShows() {
    const g = save.game, names = SHOW_NAME, way = save.settings.timing;
    $('helpShows').innerHTML = L.showTable(g.split).map((x) => `<li data-k="${x.k}"><b>${names[x.k][0]}</b><span>${names[x.k][1]}</span><span>確変 <i>${(x.split[0] / 10).toFixed(1)}%</i></span><small>出る割合 ${(x.w * 100).toFixed(1)}%</small></li>`).join('');
    $('helpPlain').hidden = save.settings.vary;
    $('helpTiming').textContent = { none: 'タップしてから止まるまでに進む量は毎回ばらばらなので、どこでタップしても割合は変わりません。', weak: 'タップしてから止まるまでに進む量は、毎回少し変わります。狙うと少しだけ有利です。', strong: 'タップしてから止まるまでに進む量は毎回同じなので、タイミングを狙えます。' }[way] + '（設定の「タイミングの影響」で変えられます）';
  }
  /** 遊び方：予告ごとの期待度（良い結果になる割合）を、今の設定の出現率から計算して並べる */
  function renderOmenHelp() {
    const s = save.settings, style = s.omen, odds = L.analyze(s).odds;
    const share = (list, good) => L.goodShare(good(list.map((o) => o.k)), list.map((o) => o.p));
    const col = [s.kakuhen ? 'normal' : 'noKakuhen', 'kakuhen', 'super'].map((k) => (odds[k] ? share(odds[k], (c) => L.goodChain(k, c)) : 0)), hot = L.flipTable({ len: save.flip.settings.len, back: true }, 'hot1');
    col.push(share(L.flipStats(save.flip.settings).odds, (c) => L.goodFlip('fight', c, false)), L.goodShare(L.goodFlip('hot1', hot.cells), hot.w));
    const t = col.map((q) => L.omenTable(style, q)), off = style === 'none', name = $('omenSeg').querySelector(`[data-v=${style}]`).textContent;
    $('helpOmen').hidden = off;
    $('helpOmenCap').textContent = `期待度（良い結果になる割合）。小さい字は出る確率。今の設定と「${name}」モードで計算`;
    $('helpOmen').tBodies[0].innerHTML = L.OMENS.filter((k) => t.some((x) => x.some((y) => y.k === k))).map((k) => `<tr><th scope="row"><i class="om-dot" data-omen="${k}"><u></u></i>${OMEN.name[k]}</th>`
      + t.map((x) => { const y = x.find((z) => z.k === k); return y ? `<td><b>${Math.round(y.rate * 100)}%</b><small>${(y.p * 100).toFixed(1)}%</small></td>` : '<td>−</td>'; }).join('') + '</tr>').join('');
    $('helpOmenOff').textContent = off ? '今は「予告なし」なので、予告は出ません。' : `予告が出ないときに良い結果になる割合は、${col.map((q, i) => { const on = t[i].reduce((x, y) => x + y.p, 0), hit = t[i].reduce((x, y) => x + y.p * y.rate, 0); return q ? `${['通常中', '確変中', '超確変中', '勝負盤', '激アツ中'][i]}${Math.round(((q - hit) / (1 - on)) * 100)}%` : ''; }).filter(Boolean).join('・')}です。勝負盤は盾を持っていないとき、激アツは激アツ盤の値です。`;
  }
  /** 遊び方：フリップの各盤の確率と平均を、設定データから計算して並べる */
  function renderFlipHelp() {
    const s = save.flip.settings, st = L.flipStats(s), add = (m, k, p) => m.set(k, (m.get(k) || 0) + p);
    $('helpGuard').textContent = flipItem(L.CONFIG.flip.again) + '（基準の倍数）';
    $('helpFlipLimit').textContent = s.limit;
    $('helpFlipAvg').textContent = `${signed(points(st.avg, s.base))}点（基準の${minus2(st.avg)}倍）`;
    $('helpFlipPlus').textContent = pct(st.plus);
    $('helpFlipTurns').textContent = `${st.turns.toFixed(2)}回`;
    const next = (t) => pct(nextAt(t, s.len));
    $('helpNext').textContent = `${next(1)}、${L.CONFIG.flip.stage.rise}連チャンからは${next(L.CONFIG.flip.stage.rise)}`;
    $('helpRun').textContent = `${(st.run === null ? L.stageWorth(s.len, s.limit, 'run').E[1] : st.run).toFixed(2)}連チャン`;
    $('helpBack').textContent = pct(st.back === null ? L.stageWorth(s.len, s.limit, 'back').E[1] : st.back);
    $('helpFlipRisk').textContent = pct(st.odds.reduce((x, o) => x + (o.k === 'lose' || o.k === 'reverse' ? o.p : 0), 0));
    $('helpFlipOdds').innerHTML = Object.keys(FLIP_NAME).map((k) => {
      const odds = new Map();
      if (k === 'fight') for (const o of st.odds) add(odds, o.k, o.p);
      else { const t = L.flipTable({ len: s.len, back: true }, k), all = t.w.reduce((x, y) => x + y, 0); t.cells.forEach((c, i) => add(odds, c, t.w[i] / all)); }
      return `<div class="fl-odds"><b>${FLIP_NAME[k]}</b><p>${[...odds].map(([c, p]) => `<span>${flipItem(c)}<i>${pct(p)}</i></span>`).join('')}</p></div>`;
    }).join('') + '<p class="note">＋と−の数字は、基準ポイントの何倍かです。盤には、基準を掛けた実際の点数が出ます。</p>';
  }
  function closeModals() {
    if (!sheetOpen() || asked) return;
    closedAt = performance.now();
    syncBack();
    // 入力中の数字を確定させてから閉じる
    const el = document.activeElement;
    if (el && el.tagName === 'INPUT' && el.closest('.modal')) el.blur();
    modals.forEach((m) => {
      if (m.hidden) return;
      m.hidden = true;                 // 操作の上ではすぐ閉じ、見た目だけ下へ送り出す
      if (reduced.matches) return;
      m.inert = true;
      m.classList.add('closing');
      setTimeout(() => m.classList.remove('closing'), 220);
    });
    updateInert();
    if (opener && opener.isConnected) ($('tools').contains(opener) && $('openMenu').offsetWidth ? $('openMenu') : opener).focus({ preventScroll: true });
  }
  function adoptIfIdle() { if ((phase === 'idle' || phase === 'result') && adoptDisk()) enter(); }

  function change(patch, said) {
    adoptIfIdle();
    $('chainMsg').textContent = $('splitMsg').textContent = '';
    save = L.changeSettings(save, patch);
    persist();
    if (phase === 'idle') { renderAll(); wheel.set(view === 'rate' ? save.rate.rotation : save.game.rotation); } else renderChrome();
    toast(said || '保存しました');
  }
  function changeRate(patch, said) {
    adoptIfIdle();
    const was = save.rate.settings.max;
    save = L.changeRate(save, patch);
    $('rateMsg').textContent = '';
    showRateChange();
    const s = save.rate.settings, moved = (patch.max !== undefined || patch.min !== undefined) && s.max !== (patch.max === undefined ? was : patch.max);
    toast(said || (moved ? `最高額を ${fmt(L.stepOf(s))}刻みの ${fmt(s.max)} にしました` : '保存しました'));
  }
  function showRateChange() {
    persist();
    if (phase === 'idle') { renderAll(); wheel.set(save.rate.rotation); } else { renderRate(); renderChrome(); }
  }

  /* ---- 金額と確率の一覧の編集 ---- */
  const RATE_ERRORS = {
    range: () => `金額は ${fmt(L.CONFIG.rate.min)}〜${fmt(L.CONFIG.rate.max)} の数字で入力してください`,
    duplicate: () => '同じ金額がすでにあります',
    step: () => `金額は${fmt(L.stepOf(save.rate.settings))}刻みです。一番近い金額は、すでにあります`,
    full: () => `金額は${L.CONFIG.rate.maxSteps}種類までです`,
    few: () => '金額は2種類以上必要です',
    chance: () => { const m = L.CONFIG.rate.least / 10; return `出現率は ${m}〜${(100 - m * (save.rate.table.values.length - 1)).toFixed(1)} の数字で入力してください`; },
  };
  /** 1,000 や全角数字も読み取る。空なら null、数字でなければ NaN */
  function readNumber(el) {
    const t = el.value.normalize('NFKC').replace(/[,、\s%]/g, '');
    return t === '' ? null : Number(t);
  }
  /** 項目の編集を知らせる文。両方のルーレットで共通 */
  function editSaid(op, name) {
    const n = name(op.k === undefined ? op.value : op.k);
    if (op.type === 'add') return `${n} を追加しました`;
    if (op.type === 'remove') return `${n} を削除しました`;
    if (op.type === 'pin') return op.on ? `${n} の出現率を固定しました` : `${n} の固定を外しました`;
    if (op.type === 'chance') return op.percent === null ? `${n} の固定を外しました` : `${n} を ${op.percent}% で固定しました`;
    return '保存しました';
  }
  function editRate(op) {
    adoptIfIdle();
    const r = L.editRate(save, op);
    save = r.save;
    showRateChange();
    $('rateMsg').textContent = r.error && RATE_ERRORS[r.error] ? RATE_ERRORS[r.error]() : '';
    if (!r.error) {
      const want = op.type === 'add' ? op.value : op.type === 'value' ? op.to : r.value, near = r.value !== want;      // 刻みにそろえた金額を知らせる
      toast(near ? `${fmt(L.stepOf(save.rate.settings))}刻みの ${fmt(r.value)} に${op.type === 'add' ? 'して追加' : ''}しました` : editSaid(op, (v) => fmt(v)));
    }
    return !r.error;
  }
  const rateList = itemList($('rateBars'), {
    prefix: '',
    numberLabel: (name) => `金額 ${name}`,
    idOf: (x) => (Math.round(x) > 0 ? String(Math.round(x)) : null),
    number: (id, x) => editRate({ type: 'value', from: Number(id), to: x }),
    chance: (id, percent) => editRate({ type: 'chance', value: Number(id), percent }),
    pin: (id, on) => editRate({ type: 'pin', value: Number(id), on }),
    remove: (id) => editRate({ type: 'remove', value: Number(id) }),
  });

  /* ---- 連チャンの項目の編集 ---- */
  const CHAIN_ERRORS = {
    mult: () => `倍率は ${L.CONFIG.item.multMin}〜${L.CONFIG.item.multMax} の整数で入力してください`,
    duplicate: () => '同じ項目がすでにあります',
    full: () => `項目は${L.CONFIG.item.max}個までです`,
    few: () => '項目は2つ以上必要です',
    locked: () => 'ゲームの途中は変更できません',
    chance: () => { const m = L.CONFIG.item.least / 10, n = L.analyze(save.settings).odds[editKey].length; return `出現率は ${m}〜${(100 - m * (n - 1)).toFixed(1)} の数字で入力してください`; },
  };
  function editChain(op) {
    adoptIfIdle();
    const r = L.editChain(save, editKey, op);
    save = r.save;
    persist();
    if (phase === 'idle') { renderAll(); wheel.set(save.game.rotation); } else renderChrome();
    $('chainMsg').textContent = r.error && CHAIN_ERRORS[r.error] ? CHAIN_ERRORS[r.error]() : '';
    if (!r.error) toast(editSaid(op, itemName));
    return !r.error;
  }
  const chainList = itemList($('chainItems'), {
    prefix: '×',
    numberLabel: (name) => `${name} の倍率`,
    idOf: (x) => (Number.isInteger(x) && x >= 2 && x <= 9 ? `x${x}` : null),
    number: (id, x) => editChain({ type: 'mult', k: id, to: x }),
    chance: (id, percent) => editChain({ type: 'chance', k: id, percent }),
    pin: (id, on) => editChain({ type: 'pin', k: id, on }),
    remove: (id) => editChain({ type: 'remove', k: id }),
  });
  for (const k of ['reverse', 'zero']) {
    const el = $('splitBox').querySelector(`li[data-v="${k}"] input`);
    el.addEventListener('change', () => {
      adoptIfIdle();
      const x = readNumber(el), t = L.editSplit(save, k, x === null ? NaN : x), max = 100 - (L.CONFIG.splitMin + save.settings.split[k === 'reverse' ? 'zero' : 'reverse']) / 10;
      save = t.save;
      persist();
      if (phase === 'idle') { renderAll(); wheel.set(save.game.rotation); } else renderChrome();
      el.value = (save.settings.split[k] / 10).toFixed(1);
      $('splitMsg').textContent = t.error === 'split' ? `${itemName(k)}は 0〜${max.toFixed(1)} の数字で入力してください` : '';
      if (t.error) nudge(el); else toast(`${itemName(k)}への分岐を ${el.value}% にしました`);
    });
    el.addEventListener('keydown', (e) => { if (e.key === 'Enter') el.blur(); });
    el.addEventListener('focusin', () => el.select());
  }
  $('chainAdd').addEventListener('click', () => editChain({ type: 'add', k: $('chainNew').value }));
  $('wheelSeg').addEventListener('click', (e) => {
    if (!e.target.dataset.v) return;
    editKey = e.target.dataset.v;
    $('chainMsg').textContent = '';
    renderTune(save.settings);
    $('wheelSeg').querySelector('[aria-pressed=true]').focus({ preventScroll: true });
  });

  function addAmount() {
    const x = readNumber($('rateNew'));
    if (x === null) { $('rateMsg').textContent = '追加する金額を入力してください'; nudge($('rateNew')); return; }
    if (editRate({ type: 'add', value: x })) $('rateNew').value = ''; else nudge($('rateNew'));
  }
  $('rateAdd').addEventListener('click', addAmount);
  $('rateNew').addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) addAmount(); });
  $('rateAuto').addEventListener('click', () => changeRate({ values: null }, '金額と確率を自動に戻しました'));
  /** 平均値スライダーの位置 → 金額。範囲に合わせて切りのよい刻みにする */
  function sliderMean() {
    const s = save.rate.settings, r = L.rateMeanRange(s), v = r.min + ((r.max - r.min) * Number($('rMeanRange').value)) / 1000;
    const p = (r.max - r.min) / 200, st = p < 1 ? (r.max - r.min >= 20 ? 1 : 0.01) : Math.pow(10, Math.floor(Math.log10(p)));
    return Math.round(v / st) * st;
  }
  for (const [id, key] of [['rMin', 'min'], ['rMax', 'max'], ['rMean', 'mean']]) {
    $(id).addEventListener('change', () => {
      if ($(id).value !== '') changeRate({ [key]: Number($(id).value) });
      const v = save.rate.settings[key];
      $(id).value = Math.round(v * 100) / 100;
    });
    $(id).addEventListener('keydown', (e) => { if (e.key === 'Enter') $(id).blur(); });
  }
  /** スライダーを動かしている間の表示は、1コマに1回だけ更新する。離したら予約を捨て、確定した値で描く */
  let drawing = 0;
  const live = (id, draw, commit) => {
    $(id).addEventListener('input', () => { cancelAnimationFrame(drawing); drawing = requestAnimationFrame(draw); });
    $(id).addEventListener('change', () => { cancelAnimationFrame(drawing); commit(); });
  };
  const draftRate = (patch) => renderRateTune(L.changeRate(save, patch).rate.settings);
  live('rMeanRange', () => draftRate({ mean: sliderMean() }), () => changeRate({ mean: sliderMean() }));
  live('rSpread', () => draftRate({ spread: Number($('rSpread').value) }), () => changeRate({ spread: Number($('rSpread').value) }));
  $('rateReset').addEventListener('click', () => changeRate(Object.assign({}, L.CONFIG.rate.defaults), '標準の設定に戻しました'));
  $('tabChain').addEventListener('click', () => setView('chain'));
  $('tabRate').addEventListener('click', () => setView('rate'));
  $('resFlow').addEventListener('scroll', flowEdge, { passive: true });
  if (window.ResizeObserver) new ResizeObserver(flowEnd).observe($('resFlow').firstElementChild);      // 画面の向きなどで幅が変わっても、最後が見えるように
  $('resRate').addEventListener('click', () => setView('rate'));
  $('resFlip').addEventListener('click', () => { if (performance.now() >= readyAt) setView('flip'); });      // 連チャンの点数は持ち込まず、画面だけを切り替える
  $('rrChain').addEventListener('click', () => setView('chain'));
  $('rateAgain').addEventListener('click', rateAgain);

  /* ---- フリップの操作 ---- */
  const FLIP_ERRORS = {
    locked: () => 'ゲームの途中は変更できません',
    full: () => `参加者は${L.CONFIG.flip.people.max}人までです`,
    few: () => `参加者は${L.CONFIG.flip.people.min}人以上必要です`,
    empty: () => '名前を入力してください',
    duplicate: () => '同じ名前の人がいます',
    session: () => 'セッション中の参加者は、「収支」で変えます',
  };
  function changeFlip(patch, said) {
    adoptIfIdle();
    $('flFightMsg').textContent = '';
    const now = L.changeFlip(save, patch), locked = now === save;      // 別のタブでゲームが始まっていた
    save = now;
    showFlipChange();
    toast(locked ? FIGHT_ERRORS.locked() : said || '保存しました');
  }
  function showFlipChange() {
    persist();
    if (phase === 'idle') { renderAll(); if (view === 'flip') wheel.set(save.flip.game.rotation); } else renderChrome();
  }
  function editFlip(op, said) {
    adoptIfIdle();
    const r = L.editFlip(save, op);
    save = r.save;
    $('flMsg').textContent = r.error && FLIP_ERRORS[r.error] ? FLIP_ERRORS[r.error]() : '';
    if (r.error) return false;
    showFlipChange();
    toast(said);
    return true;
  }
  /* ---- 勝負盤の調整 ---- */
  const FIGHT_ERRORS = {
    mult: (k) => `${flipItem(k)[0]}の数字は ${{ '+': `1〜${L.CONFIG.flip.item.plus}`, '-': `1〜${L.CONFIG.flip.item.minus}`, x: `${L.CONFIG.flip.item.multMin}〜${L.CONFIG.flip.item.multMax}`, '/': L.CONFIG.flip.item.over.join('か') }[k[0]]} の整数で入力してください`,
    duplicate: () => '同じ項目がすでにあります',
    full: () => `項目は${L.CONFIG.flip.item.max}種類までです`,
    few: () => '項目は2つ以上必要です',
    stop: () => 'STOPは削除できません',
    locked: () => 'ゲームの途中は変更できません',
    chance: (k) => { const low = (x) => L.flipLeast(x) / 10, rest = L.flipStats(save.flip.settings).odds.reduce((a, o) => a + (o.k === k ? 0 : low(o.k)), 0); return `${flipItem(k)} の出現率は ${low(k)}〜${(100 - rest).toFixed(1)} の数字で入力してください`; },
  };
  function editFight(op) {
    adoptIfIdle();
    const r = L.editFight(save, op);
    save = r.save;
    showFlipChange();
    $('flFightMsg').textContent = r.error && FIGHT_ERRORS[r.error] ? FIGHT_ERRORS[r.error](op.k) : '';
    if (!r.error) toast(editSaid(op, flipItem));
    return !r.error;
  }
  const flipList = itemList($('flItems'), {
    prefix: '',
    numberLabel: (name) => `${name} の数字`,
    idOf: (x, id) => (L.flipCan(id[0] + x) ? id[0] + x : null),
    number: (id, x) => editFight({ type: 'mult', k: id, to: x }),
    chance: (id, percent) => editFight({ type: 'chance', k: id, percent }),
    pin: (id, on) => editFight({ type: 'pin', k: id, on }),
    remove: (id) => editFight({ type: 'remove', k: id }),
  });
  $('flAddItem').addEventListener('click', () => editFight({ type: 'add', k: $('flNew').value }));
  const draftFlip = (patch) => renderFlipTune(L.flipSettings(save.flip.settings, patch, true), true);
  const flipAvg = () => toAvg(Number($('flAvgRange').value), L.flipRange(save.flip.settings));
  live('flAvgRange', () => draftFlip({ avg: flipAvg() }), () => changeFlip({ avg: flipAvg() }));
  live('flSpread', () => draftFlip({ spread: Number($('flSpread').value) }), () => changeFlip({ spread: Number($('flSpread').value) }));
  $('flAvg').addEventListener('change', () => {
    if ($('flAvg').value !== '') changeFlip({ avg: Number($('flAvg').value) / save.flip.settings.base });
    $('flAvg').value = points(L.flipStats(save.flip.settings).avg, save.flip.settings.base);
  });
  $('flAvg').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('flAvg').blur(); });
  const flipTurns = () => { const r = L.flipTurnsRange(save.flip.settings); return r.min + ((r.max - r.min) * Number($('flTurnsRange').value)) / 1000; };
  live('flTurnsRange', () => draftFlip({ turns: flipTurns() }), () => changeFlip({ turns: flipTurns() }));
  $('flTurns').addEventListener('change', () => {
    if ($('flTurns').value !== '') changeFlip({ turns: Number($('flTurns').value) });
    $('flTurns').value = L.flipStats(save.flip.settings).turns.toFixed(2);
  });
  $('flTurns').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('flTurns').blur(); });
  // 「自動」を外すと、今の回数をそのまま指定値にする
  $('flTurnsAuto').addEventListener('click', () => { const s = save.flip.settings; changeFlip({ turns: s.turns === null ? L.flipStats(s).turns : null }); });
  $('flTuneReset').addEventListener('click', () => changeFlip({ avg: null, spread: 50, turns: null, items: null }, '標準の配分に戻しました'));
  $('tabFlip').addEventListener('click', () => setView('flip'));
  $('tabBook').addEventListener('click', openBook);
  $('flSession').addEventListener('click', openBook);
  $('flBooked').firstElementChild.addEventListener('click', () => { if (performance.now() >= readyAt) openBook(); });
  $('flToBook').addEventListener('click', () => { closeModals(); openBook(); });
  $('flPickList').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) (flipStep() === 'payers' ? pickPayer : pickWinner)(Number(b.dataset.id)); });
  $('flPayAll').addEventListener('click', () => pickPayer('all'));
  $('flPair').addEventListener('click', tellPair);
  $('flShield').addEventListener('click', tellShield);
  for (const seg of document.querySelectorAll('.fl-pay-seg')) {
    seg.innerHTML = '<button type="button" data-v="pick">毎回選ぶ</button><button type="button" data-v="all">総取り</button>';
    seg.addEventListener('click', (e) => { const v = e.target.dataset.v; if (v && v !== save.flip.settings.pay) changeFlip({ pay: v }, v === 'all' ? '総取り：ほかの全員が払います' : '払う人を毎回選びます'); });
  }
  for (const id of ['flRepick', 'flBack']) $(id).addEventListener('click', () => pickWinner(null));
  $('flipAgain').addEventListener('click', flipAgain);
  $('flUndo').addEventListener('click', askUndo);
  $('flUndo2').addEventListener('click', askUndo);
  $('flReset').addEventListener('click', askReset);
  $('cNo').addEventListener('click', () => answer(false));
  $('cYes').addEventListener('click', () => answer(true));
  $('cName').addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); answer(true); } });
  $('preList').addEventListener('click', onPreset);
  $('flLimitSeg').innerHTML = L.CONFIG.flip.limits.map((n) => `<button type="button" data-v="${n}">${n}倍</button>`).join('');
  $('flLenSeg').innerHTML = L.CONFIG.flip.lens.map((k) => `<button type="button" data-v="${k}">${LEN_NAME[k]}</button>`).join('');
  $('flLenSeg').addEventListener('click', (e) => { const v = e.target.dataset.v; if (v) changeFlip({ len: v }); });
  $('flLimitSeg').addEventListener('click', (e) => { const v = e.target.dataset.v; if (v) changeFlip({ limit: Number(v) }); });
  $('flBase').addEventListener('change', () => {
    const v = L.clampBase($('flBase').value === '' ? NaN : $('flBase').value);
    if (v !== null) changeFlip({ base: v });
    $('flBase').value = save.flip.settings.base;
  });
  $('flBase').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('flBase').blur(); });
  $('flAdd').addEventListener('click', () => { if (editFlip({ type: 'add' }, '参加者を追加しました')) $('flPeople').lastElementChild.scrollIntoView({ block: 'nearest' }); });
  $('flPeople').addEventListener('change', (e) => {
    const id = Number(e.target.closest('li').dataset.id), now = save.flip.people.find((x) => x.id === id).name;
    if (e.target.value.trim() !== now && !editFlip({ type: 'name', id, name: e.target.value }, '名前を変えました')) nudge(e.target);
    const el = $('flPeople').querySelector(`li[data-id="${id}"] input`), x = save.flip.people.find((y) => y.id === id);
    if (el && x) el.value = x.name;
  });
  $('flPeople').addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing && e.target.tagName === 'INPUT') e.target.blur(); });
  $('flPeople').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const id = Number(b.closest('li').dataset.id), name = save.flip.people.find((x) => x.id === id).name;
    if (b.classList.contains('back')) editFlip({ type: 'back', id }, `${name} が戻りました`); else editFlip({ type: 'remove', id }, `${name} を外しました`);
  });
  /** レートで決まった金額を、フリップの基準ポイントにする */
  $('rrFlip').addEventListener('click', () => {
    if (phase !== 'result' || view !== 'rate' || performance.now() < readyAt || covered()) return;
    adoptDisk();
    const R = save.rate.result;
    if (!R) return enter();
    if (L.flipOn(save.flip.game)) { nudge($('rrFlip')); toast('フリップの途中は、基準ポイントを変えられません'); return; }
    save = L.changeFlip(K.clearFlip(save), { base: R.value });
    setView('flip');
    toast(`基準ポイントを ${fmt(save.flip.settings.base)} にしました`);
  });

  function disarmReset() { $('reset').classList.remove('arm'); $('reset').textContent = '記録をリセット'; }

  $('limitSeg').innerHTML = L.CONFIG.limits.map((n) => `<button type="button" data-v="${n}">${n}回</button>`).join('');
  $('limitSeg').addEventListener('click', (e) => { const v = e.target.dataset.v; if (v) change({ limit: Number(v) }); });
  $('omenSeg').addEventListener('click', (e) => { const v = e.target.dataset.v; if (v) change({ omen: v }, '次のスピンから変わります'); });
  $('volumeSeg').addEventListener('click', (e) => {
    const v = Number(e.target.dataset.v);
    if (!e.target.dataset.v) return;
    SFX.silence();
    change({ volume: v });
    if (v) { SFX.unlock(); SFX.volume(); setTimeout(() => SFX.sample(), 60); }
  });
  $('timingSeg').addEventListener('click', (e) => { const v = e.target.dataset.v; if (v) change({ timing: v }, '次のスピンから変わります'); });
  $('varySeg').addEventListener('click', (e) => { const v = e.target.dataset.v; if (v) change({ vary: v === '1' }); });
  $('kakuSeg').addEventListener('click', (e) => { const v = e.target.dataset.v; if (v) change({ kakuhen: v === '1' }); });
  $('base').addEventListener('change', () => {
    const v = L.clampBase($('base').value === '' ? NaN : $('base').value);
    if (v !== null) change({ base: v });
    $('base').value = save.settings.base;
  });
  // 打っている間も、期待値の表示はすぐ更新する
  $('reward').addEventListener('input', () => { if ($('reward').value !== '') draft({ bonus: Number($('reward').value) }); });
  $('reward').addEventListener('change', () => {
    change($('reward').value === '' ? {} : { bonus: Number($('reward').value) });
    $('reward').value = save.settings.bonus;
  });
  $('reward').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('reward').blur(); });
  $('holdSeg').addEventListener('click', (e) => { const v = e.target.dataset.v; if (v) change({ hold: v }); });
  $('base').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('base').blur(); });
  const draft = (patch) => renderTune(L.changeSettings(save, patch).settings);
  const sliderAvg = () => toAvg(Number($('avgRange').value), L.avgRange(save.settings));
  live('avgRange', () => draft({ avg: sliderAvg() }), () => change({ avg: sliderAvg() }));
  live('rateRange', () => draft({ spread: Number($('rateRange').value) }), () => change({ spread: Number($('rateRange').value) }));
  $('avg').addEventListener('change', () => {
    if ($('avg').value !== '') change({ avg: Number($('avg').value) / save.settings.base });
    $('avg').value = points(L.analyze(save.settings).avg, save.settings.base);
  });
  $('avg').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('avg').blur(); });
  $('tuneReset').addEventListener('click', () => change({ avg: null, spread: 50, items: null }, '標準の配分に戻しました'));
  for (const i of document.querySelectorAll('[data-set]')) {
    i.addEventListener('change', () => {
      change({ [i.dataset.set]: i.checked });
      if (i.dataset.set === 'auto') armAuto();      // 連チャンの途中でオンにしたら、設定を閉じたあとに回り始める
      if (i.dataset.set === 'vibrate' && i.checked) vibrate(40);
    });
  }
  $('vibeNote').hidden = !!navigator.vibrate;
  $('reset').addEventListener('click', () => {
    if (!$('reset').classList.contains('arm')) { $('reset').classList.add('arm'); $('reset').textContent = 'もう一度押すと、合計と最高連チャンを0に戻します'; return; }
    adoptIfIdle();
    save = L.resetRecords(save);
    persist();
    disarmReset();
    renderChrome();
    renderRecords();
    if (phase === 'result') setNum('resTotal', signed(save.records.total));
    toast('記録をリセットしました');
  });

  $('spin').addEventListener('click', startSpin);
  $('frame').addEventListener('click', tapWheel);
  document.addEventListener('pointerdown', (e) => { if (tipped >= 0 && !$('frame').contains(e.target)) closeTip(); });
  $('fast').addEventListener('click', () => setFast(!fast));
  $('again').addEventListener('click', again);
  // 針は、指が触れた瞬間に止める。同じタップの click で続きまで飛ばさない
  let stopped = false;
  $('skip').addEventListener('pointerdown', () => { stopped = !!active && active.stop(); });
  $('skip').addEventListener('click', () => { if (stopped) stopped = false; else if (active) active.skip(); });
  $('newsLine').textContent = `${UPDATES[0][0].slice(5)}　${UPDATES[0][1]}`;
  $('newsList').innerHTML = UPDATES.map(([date, title, items]) => `<li><time>${date}</time><b>${title}</b><ul>${items.map((t) => `<li>${t}</li>`).join('')}</ul></li>`).join('');
  $('openNews').addEventListener('click', () => openModal($('newsModal')));
  $('openHelp').addEventListener('click', () => openModal($('helpModal')));
  const openTools = (on) => { $('tools').classList.toggle('open', on); $('openMenu').setAttribute('aria-expanded', on); };
  $('openMenu').addEventListener('click', () => openTools(!$('tools').classList.contains('open')));
  document.addEventListener('pointerdown', (e) => { if (!e.target.closest('#tools, #openMenu')) openTools(false); }, { passive: true });
  $('tools').addEventListener('click', () => openTools(false));
  for (const id of ['openHistory', 'resHistory', 'rrHistory', 'flHistory']) $(id).addEventListener('click', () => openModal($('historyModal')));
  for (const id of ['openSettings', 'resSettings', 'rrSettings', 'flSettings']) $(id).addEventListener('click', () => openModal($('settingsModal')));
  for (const m of modals) m.addEventListener('click', (e) => { if (e.target === m || e.target.hasAttribute('data-close')) closeModals(); });
  // ボトムシート：見出しを下へ引いて閉じる（画面の中央に出る PC では使わない）
  const centered = window.matchMedia('(min-width: 700px) and (min-height: 640px)');
  for (const m of modals) {
    const sheet = m.firstElementChild, head = sheet.querySelector('.sheet-head');
    let y0 = null, y = 0, t0 = 0;
    head.addEventListener('pointerdown', (e) => {
      if (centered.matches || e.button || e.target.closest('button')) return;
      y0 = e.clientY; y = 0; t0 = e.timeStamp;
      head.setPointerCapture(e.pointerId);
      sheet.classList.add('drag');
    });
    head.addEventListener('pointermove', (e) => {
      if (y0 === null) return;
      y = Math.max(0, e.clientY - y0);
      sheet.style.transform = `translateY(${y}px)`;
    });
    const drop = (e) => {
      if (y0 === null) return;
      y0 = null;
      sheet.classList.remove('drag');
      if (e.type === 'pointerup' && (y > 110 || (y > 30 && y / Math.max(1, e.timeStamp - t0) > 0.6))) { sheet.style.setProperty('--y', `${y}px`); closeModals(); }
      else sheet.style.transform = '';
    };
    head.addEventListener('pointerup', drop);
    head.addEventListener('pointercancel', drop);
  }
  for (const m of [$('settingsModal'), $('helpModal')]) {
    let due = false;
    m.querySelector('.jump').addEventListener('click', (e) => { if (e.target.tagName === 'BUTTON') jumpTo(m, e.target.textContent); });
    m.firstElementChild.addEventListener('scroll', () => {
      if (due || performance.now() < jumpHold) return;
      due = true;
      requestAnimationFrame(() => { due = false; if (!m.hidden) markJump(m); });
    }, { passive: true });
  }
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && asked) answer(false);
    else if (e.key === 'Escape' && modalOpen()) closeModals();
    else if (e.key === 'Escape' && $('tools').classList.contains('open')) { openTools(false); $('openMenu').focus(); }
    else if ((e.key === ' ' || e.key === 'Enter') && active && !modalOpen() && !e.repeat && ![$('skip'), $('fast')].includes(document.activeElement)) { e.preventDefault(); active.skip(); }
  });

  /* 遊んでいる間は、画面が自動で暗くならないようにする。最後の操作（自動で回る間は最後の回転）から AWAKE 分で元に戻す。
   * 使えない端末では何もしない。画面を離れるとブラウザが解除し、戻って操作するとまた有効になる */
  const AWAKE = 3;
  let awake = null, asking = false, awakeTo = 0;
  async function keepAwake() {
    awakeTo = Date.now() + AWAKE * 60000;
    if (!navigator.wakeLock || awake || asking || document.hidden) return;
    asking = true;
    try {
      const k = awake = await navigator.wakeLock.request('screen');
      const check = () => { if (awake !== k) return; if (Date.now() >= awakeTo) k.release(); else setTimeout(check, awakeTo - Date.now() + 50); };
      k.addEventListener('release', () => { if (awake === k) awake = null; });
      check();
    } catch (e) { awake = null; /* 電池が少ないときなどは断られる */ }
    asking = false;
  }
  for (const ev of ['click', 'keydown']) document.addEventListener(ev, keepAwake, { passive: true });

  // 音は最初の操作で有効化。iOS では中断から戻ったときも次の操作で復帰する
  for (const ev of ['pointerup', 'touchend', 'click', 'keydown']) document.addEventListener(ev, SFX.unlock, { capture: true, passive: true });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { SFX.suspend(); if (navigator.vibrate) vibrate(0); }
    else { SFX.resume(); lastTs = 0; adoptIfIdle(); }
  });
  window.addEventListener('storage', (e) => {
    if (e.key === STORE_KEY || e.key === null) adoptIfIdle();
    if (e.key === book.KEY || e.key === null) book.refresh();
    if (e.key === Skin.KEY || e.key === null) { Skin.read(); useSkin(); }
  });
  $('skinList').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b && b.dataset.id !== Skin.id) { Skin.set(b.dataset.id); useSkin(); } });
  {
    // カスタムの色。選んでいる間は1コマに1回だけ反映し、決まったら保存する
    let due = false;
    const pickColors = (keep) => { const c = Skin.custom; for (const el of $('skinCustom').querySelectorAll('input')) c[el.dataset.c] = el.value; Skin.set('custom', c, keep); useSkin(); };
    $('skinCustom').addEventListener('input', () => { if (due) return; due = true; requestAnimationFrame(() => { due = false; if (Skin.id === 'custom') pickColors(false); }); });
    $('skinCustom').addEventListener('change', () => pickColors(true));
  }
  // 数字のフォントは端末ごとに上下の位置が違うので、測って中央に合わせる（倍率の上が欠けないように）
  try {
    const x = document.createElement('canvas').getContext('2d');
    x.font = `900 100px ${getComputedStyle(document.documentElement).getPropertyValue('--num')}`;
    const m = x.measureText('8'), dy = (m.actualBoundingBoxAscent - m.fontBoundingBoxAscent + m.fontBoundingBoxDescent) / 200;
    if (Math.abs(dy) < 0.3) document.documentElement.style.setProperty('--num-dy', dy.toFixed(3));
  } catch (e) { /* 測れない端末ではそのまま */ }
  window.addEventListener('resize', () => { book.resize(); FX.resize(); placeFast(); if (call.on) { call.place(); call.set(call.now); } if (stage) stage.again(); for (const el of fitted) if (el.clientWidth) fit(el);
    fitMult(); fit($('spinLabel')); fit($('resTitle'));
    fit($('rateNow').parentNode);
    if (view === 'flip') {
      for (const id of ['flA', 'flB', 'flC', 'flTitle', 'flDelta', 'flPay']) fit($(id));
      fit($('flNow').parentNode);
      renderPair(save.flip.game);
      renderPick(flipStep());
      if (save.flip.game.P) { if (phase === 'idle') setCalc($('flSub'), save.flip.game, flipPay().length > 1 ? '1人あたり　' : ''); if (phase === 'result') setCalc($('flCalc'), save.flip.game); }
    }
    wake(); });
  document.addEventListener('dblclick', (e) => e.preventDefault());

  /* ================================================================
   * ホーム画面に追加して、アプリのように使う
   * 自分のページ（http・https）に置いたときだけ働く。ファイルを直接開いたとき・ほかのページの枠の中では何もしない
   * ================================================================ */
  if (APP) {
    history.replaceState(null, '');
    window.addEventListener('popstate', () => {
      if (moving) moving = false; else if (asked) answer(false); else if (sheetOpen()) closeModals(); else book.back();
      syncBack();
    });
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});      // 端末の空き容量が減っても、記録を消されにくくする
  }
  if (document.documentElement.dataset.app && /^https?:$/.test(location.protocol) && window.top === window) {
    const link = document.createElement('link');
    link.rel = 'manifest'; link.href = 'manifest.webmanifest';
    document.head.append(link);
    if (navigator.serviceWorker) {
      // 切り替わったら読み込み直す。開いたままのアプリに、古い画面が残らないようにする。ゲームは保存済みなので続きから始まる
      let owner = navigator.serviceWorker.controller, stale = false;
      const renew = () => { if (stale && stored && !fast && !staged() && !covered() && (phase === 'idle' || phase === 'result')) { stale = false; location.reload(); } };
      navigator.serviceWorker.addEventListener('controllerchange', () => { if (owner) stale = true; owner = navigator.serviceWorker.controller; if (document.hidden) renew(); });
      document.addEventListener('visibilitychange', renew);
      navigator.serviceWorker.register('sw.js').then((reg) => {
        // 新しい版は裏で保存しておき、画面を離れたときに切り替える（遊んでいる途中では変えない）
        document.addEventListener('visibilitychange', () => {
          if (document.hidden) { if (reg.waiting) reg.waiting.postMessage('update'); } else reg.update().catch(() => {});
        });
      }).catch(() => { /* 使えない環境では、ふつうのページとして動く */ });
    }
    if (!APP) {
      const ios = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
      let ask = null;
      if (ios) { $('installRow').hidden = false; $('installNote').textContent = '共有ボタンから「ホーム画面に追加」を選ぶと、アプリのように全画面で開き、通信がなくても遊べます'; }
      window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); ask = e; $('installRow').hidden = $('install').hidden = false; });
      window.addEventListener('appinstalled', () => { $('installRow').hidden = true; });
      $('install').addEventListener('click', () => { if (ask) { ask.prompt(); ask = null; $('installRow').hidden = true; } });
    }
  }

  /* ================================================================
   * デバッグ（?debug=1 のときだけ）
   * ================================================================ */
  let renderDebug = () => {}, takeForced = () => undefined, takeOmen = () => undefined;
  if (DEBUG) {
    /** ステージの途中：chain 連チャン、ストック stock 個 */
    const IN = (chain, stock, mode) => ({ chain, mode: mode || 'kakuhen', stock, stage: { chain: 0, mult: 1 }, hadKakuhen: true, hadSuper: mode === 'super' });
    // [表示名, 演出名, 開始時の状態, 止まるマス, 溜めの種類]
    const SCENES = [
      ['連チャン突入', 'chainEntry', { chain: 0 }, 'x2'],
      ['確変突入', 'kakuhenEntry', { chain: 0 }, 'kakuhen'],
      ['超確変へ昇格', 'superEntry', IN(2, 1), 'super'],
      ...[['panel', 'パネル'], ['door', '連打'], ['croon', 'クルーン']].flatMap(([k, n]) => BRANCH_TEXT.map((t, i) => [`${n} → ${t}`, 'branch', { chain: i + 1 }, 'kakuhen', { show: k, want: i }])),
      ['連打 → 復活', 'branch', { chain: 3 }, 'kakuhen', { show: 'door', want: 0, revive: true }],
      ['確定告知', 'branch', { chain: 3 }, 'kakuhen', { show: 'notice' }],
      // '*' は、そのマスに止まったときの演出を、順にすべて再生する
      ['復活', 'revival', IN(3, 2), 'stop'], ['復活（逆払い）', 'revival', IN(3, 2), 'reverse'], ['次のSTOPで終了', 'noStock', IN(3, 1), 'stop'], ['ダブル', 'double', IN(2, 1), 'double'], ['復活＋1', 'stockUp', IN(2, 0), 'revive'], ['ステージ終了', 'stageEnd', IN(6, 0), 'stop'],
      ...[['kakuhen', '確変'], ['super', '超確変']].flatMap(([mode, n]) => [['×2', 1, 'x2'], ['ダブル', 1, 'double'], ['復活＋1', 1, 'revive'], ['復活＋1（満杯）', 2, 'revive'], ['STOP 残り2', 2, 'stop'], ['STOP 残り1', 1, 'stop'], ['STOP 残り0', 0, 'stop'], ['逆払い 残り2', 2, 'reverse'], ['逆払い 残り1', 1, 'reverse'], ['逆払い 残り0', 0, 'reverse'], ...(mode === 'kakuhen' ? [['超確変', 1, 'super']] : [])].map(([t, stock, k]) => [`${n}｜${t}`, '*', IN(4, stock, mode), k])),
      ['ダブル（残り1回）', '*', IN(9, 1), 'double'],
      ['2連（金）', 'chain', { chain: 1 }, 'x2'],
      ['3連（炎）', 'chain', { chain: 2 }, 'x2'],
      ['5連（雷）', 'chain', { chain: 4 }, 'x2'],
      ['7連（極）', 'chain', { chain: 6 }, 'x2'],
      ['×3で突入', 'chainEntry', { chain: 0 }, 'x3'], ['×3で2連', 'chain', { chain: 1 }, 'x3'], ['×5で3連', 'chain', { chain: 2 }, 'x5'], ['×3で7連', 'chain', { chain: 6 }, 'x3'],
      ['COMPLETE', 'complete', { chain: 6, limit: 7 }, 'x2'],
      ['STOP ×1', 'stop', { chain: 0 }, 'stop'],
      ['STOP ×64', 'stop', { chain: 6 }, 'stop'],
      ['×0 ×1', 'zero', { chain: 0 }, 'zero'],
      ['×0 ×64', 'zero', { chain: 6 }, 'zero'],
      ['逆払い ×1', 'reverse', { chain: 0 }, 'reverse'],
      ['逆払い ×64', 'reverse', { chain: 6 }, 'reverse'],
    ];
    const root = $('debug');
    root.hidden = false;
    $('debugBadge').hidden = false;
    root.innerHTML = '<details><summary>DEBUG</summary><div class="body">'
      + '<label>モード<select id="dMode"><option value="normal">通常</option><option value="kakuhen">確変</option><option value="super">超確変</option></select></label>'
      + '<label>復活ストック<select id="dLeft"><option>0</option><option>1</option><option>2</option></select></label>'
      + '<label>連チャン数<select id="dChain"></select></label>'
      + '<label>フリップ 獲得予定<select id="dP"></select></label>'
      + '<label>フリップ 盾<select id="dShield"><option value="">なし</option><option value="1">あり</option></select></label>'
      + '<label>フリップ 次の盤<select id="dWheel"><option value="fight">勝負盤</option><option value="enter">突入盤</option><option value="hot1">激アツ盤</option><option value="hot2">超激アツ盤</option></select></label>'
      + `<label>激アツ 連チャン数<select id="dTurn">${Array.from({ length: 13 }, (_, i) => `<option>${i}</option>`).join('')}</select></label>`
      + '<label>激アツ 残り<select id="dRest"><option>3</option><option>2</option><option>1</option></select></label>'
      + '<label>次に止まるマス<select id="dNext"></select></label>'
      + `<label>次の予告<select id="dOmen"><option value="">抽選どおり</option>${L.OMENS.map((k) => `<option value="${k}">${OMEN.name[k]}</option>`).join('')}<option value="-">なし</option></select></label>`
      + '<label>演出モード<select id="dStyle"><option value="std">標準</option><option value="sharp">メリハリ</option><option value="notice">告知</option><option value="none">予告なし</option></select></label>'
      + '<button type="button" id="dGo">この指定で回す</button>'
      + '<p style="margin-top:8px">演出の単独再生</p><div class="btns"></div></div></details>';
    SCENES.forEach((s, i) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = s[0]; b.dataset.i = i; root.querySelector('.btns').append(b); });

    // レート演出の単独再生（レート画面のときだけ）
    for (const [name, pos] of [['レート 低', 0], ['レート 高', 0.7], ['レート 最高額', 1]]) {
      const b = document.createElement('button');
      b.type = 'button'; b.textContent = name; b.dataset.rate = '1';
      b.addEventListener('click', async () => {
        if (phase !== 'idle' || view !== 'rate') return;
        const t = save.rate.table, n = t.values.length, rank = Math.round(pos * (n - 1)), index = t.slices.indexOf(rank);
        phase = 'effect';
        root.querySelector('details').open = false;
        renderAll();
        wheel.set(L.stopAngle(index, 0.12, t.w));
        await play('rate', { result: { value: t.values[rank], rank, of: n, chance: 0 }, index, finish() {} });
        phase = 'idle';
        wheel.set(save.rate.rotation);
        renderAll();
      });
      root.querySelector('.btns').append(b);
    }

    /* ---- フリップ：全マスの効果と、全演出の単独再生（フリップ画面のときだけ） ---- */
    const DP = [1, 2, 3, 5, 8, 10, 15, 20, 29, 30, 49, 50, 99];
    $('dP').innerHTML = `<option value="0">スタート前</option>${DP.map((n) => `<option value="${n}">${n}倍</option>`).join('')}`;
    /** 獲得予定 P・盾・盤を指定した、途中のゲーム。激アツステージの盤は、連チャン数 t と残り left も渡す（from: 入ったときの獲得予定） */
    const flipAt = (P, shield, wheelName, t, left) => {
      if (P && L.isStage(wheelName)) { const n = wheelName === 'enter' ? 0 : wheelName === 'hot1' ? Math.min(2, Math.max(1, t || 1)) : Math.max(3, t || 3); return Object.assign(flipAt(P, shield), { wheel: wheelName, stage: { from: n ? Math.max(1, Math.round(P / 3)) : P, t: n, left: n ? left || 3 : 3 } }); }
      const g = save.flip.game;
      const here = save.flip.people.filter((x) => !x.out).map((x) => x.id), winner = g.winner || here[0], paid = flipPay();
      return Object.assign({}, g, { winner, payers: paid.length ? paid : here.filter((x) => x !== winner), back: true, P, shield: !!P && !!shield, wheel: P ? wheelName || 'fight' : 'start', stage: null, steps: P ? [{ k: '+1', P, shield: !!shield, guard: null, edge: null }] : [], cut: false, pending: null, finished: null });
    };
    const withGame = (g) => Object.assign({}, save, { flip: Object.assign({}, save.flip, { game: g }) });
    const applyFlip = () => {
      if (phase !== 'idle' || view !== 'flip') return;
      stopAuto();
      const P = Math.min(Number($('dP').value), save.flip.settings.limit - 1);
      save = withGame(Object.assign(flipAt(P, $('dShield').value, $('dWheel').value, Number($('dTurn').value), Number($('dRest').value)), { base: save.flip.settings.base, limit: save.flip.settings.limit }));
      persist();
      renderAll();
      armAuto(true);
    };
    for (const id of ['dP', 'dShield', 'dWheel', 'dTurn', 'dRest']) $(id).addEventListener('change', applyFlip);
    // [表示名, 獲得予定, 盾, 盤, 止まるマス, 連チャン数, 残り]
    const FLIPS = [
      ...['+1', '+2', '+3', '+5'].map((k) => [`スタート ${k}`, 0, 0, 'start', k]),
      ...['+1', '+2', '+3', '+5', '-2', '/2', 'x2', 'x3', 'x5'].map((k) => [`${k.replace('x', '×').replace('/', '÷').replace('-', '−')}`, 8, 0, 'fight', k]),
      ['−2（下限）', 1, 0, 'fight', '-2'], ['÷2（切り上げ）', 5, 0, 'fight', '/2'],
      ['盾の獲得', 8, 0, 'fight', 'shield'], ['盾の重複', 8, 1, 'fight', 'shield'], ['盾で没収を防ぐ', 8, 1, 'fight', 'lose'], ['盾で逆払いを防ぐ', 8, 1, 'fight', 'reverse'],
      ['激アツ突入', 8, 0, 'fight', 'hot'], ['激アツ突入（盾あり）', 8, 1, 'fight', 'hot'],
      ...['+2', '+3', '+5', 'x2'].map((k) => [`突入盤 ${k.replace('x', '×')}`, 8, 0, 'enter', k]),
      ...['miss', '+2', '+3', '+5', 'x2', 'reverse'].map((k) => [`激アツ盤 ${flipText(k, 1)}`, 10, 0, 'hot1', k, 1, 3]),
      ['残り1回になる', 10, 0, 'hot1', 'miss', 1, 2], ['残り1回で当たり', 12, 0, 'hot1', '+5', 1, 1], ['3連チャンで昇格', 15, 0, 'hot1', '+3', 2, 3], ['残り1回で当たって昇格', 15, 0, 'hot1', 'x2', 2, 1],
      ...['miss', '+3', '+5', '+10', 'x2', 'x3', 'reverse'].map((k) => [`超激アツ盤 ${flipText(k, 1)}`, 20, 0, 'hot2', k, 3, 3]),
      ['超激アツ 残り1回で当たり', 24, 0, 'hot2', '+10', 7, 1], ['5連チャン', 24, 0, 'hot2', '+5', 4, 3], ['10連チャン', 52, 0, 'hot2', '+10', 9, 2],
      ['ステージ終了（激アツ）', 13, 1, 'hot1', 'miss', 2, 1], ['ステージ終了（超激アツ）', 68, 0, 'hot2', 'miss', 12, 1], ['ステージでMAX', 60, 0, 'hot2', 'x2', 6, 2],
      ['10倍突破', 8, 0, 'fight', '+3'], ['30倍突破', 15, 0, 'fight', 'x2'], ['50倍突破', 20, 0, 'fight', 'x3'],
      ['没収 8倍', 8, 0, 'fight', 'lose'], ['没収 50倍', 50, 0, 'fight', 'lose'], ['逆払い 2倍', 2, 0, 'fight', 'reverse'], ['逆払い 50倍', 50, 0, 'fight', 'reverse'],
      ['MAX', 50, 0, 'fight', 'x5'], ['STOP 3倍', 3, 0, 'fight', 'stop'], ['STOP 12倍（盾あり）', 12, 1, 'fight', 'stop'], ['STOP 60倍', 60, 0, 'fight', 'stop'],
    ];
    FLIPS.forEach(([name, P, shield, w, cell, t, left]) => {
      const b = document.createElement('button');
      b.type = 'button'; b.textContent = name; b.dataset.flip = '1';
      b.addEventListener('click', async () => {
        if (phase !== 'idle' || view !== 'flip') return;
        stopAuto();
        // 保存データには触れず、仮のゲームで再生する
        const real = save, g = Object.assign(flipAt(P, shield, w, t, left), { limit: 100, back: true, table: L.newSave().flip.game.table }), index = L.flipTable(g).cells.indexOf(cell);
        const a = L.beginFlip(withGame(g), index), o = L.commitFlip(a, a.flip.game.pending.id).outcome;
        phase = 'effect';
        root.querySelector('details').open = false;
        renderFlip(g); showFlipWheel(g); renderChrome();
        wheel.set(L.stopAngle(index, 0.12, L.flipTable(g).w));
        await playFlip(o);
        save = real;
        phase = 'idle';
        wheel.set(save.flip.game.rotation);
        renderAll();
        if (staged()) armAuto(true);
      });
      root.querySelector('.btns').append(b);
    });

    let nextKey = '';
    renderDebug = () => {
      const g = save.game, off = phase !== 'idle', rate = view === 'rate', flip = view === 'flip', t = save.rate.table, f = L.flipTable(save.flip.game), key = flip ? `flip${save.flip.game.wheel}${save.flip.game.base}${f.cells}` : rate ? `rate${t.values}|${t.slices}` : L.wheelKey(g) + L.tableOf(g).cells;
      $('dMode').value = g.mode;
      $('dLeft').value = g.stock;
      if ($('dChain').options.length !== g.limit) $('dChain').innerHTML = Array.from({ length: g.limit }, (_, i) => `<option>${i}</option>`).join('');
      $('dChain').value = g.chain;
      if (nextKey !== key) {      // 配分が変わったときだけ作り直す
        nextKey = key;
        $('dNext').innerHTML = '<option value="">抽選どおり</option>' + (flip ? f.cells.map((k) => flipText(k, save.flip.game.base)) : rate ? t.slices.map((k) => fmt(t.values[k])) : L.tableOf(g).cells.map(itemName)).map((n, i) => `<option value="${i}">${i}：${n}</option>`).join('');
      }
      const P = save.flip.game.P;
      if (P && ![...$('dP').options].some((x) => Number(x.value) === P)) $('dP').insertAdjacentHTML('beforeend', `<option value="${P}">${P}倍</option>`);
      $('dP').value = P; $('dShield').value = save.flip.game.shield ? '1' : ''; $('dWheel').value = L.isStage(save.flip.game.wheel) ? save.flip.game.wheel : 'fight';
      const e = save.flip.game.stage; $('dTurn').value = Math.min(12, e ? e.t : 0); $('dRest').value = e ? e.left : 3;
      for (const el of root.querySelectorAll('select, button')) {      // 今見ているルーレットのものだけ使える
        const of = el.dataset.rate ? 'rate' : el.dataset.flip || ['dP', 'dShield', 'dWheel', 'dTurn', 'dRest'].includes(el.id) ? 'flip' : 'chain', mine = el.id === 'dNext' || (['dOmen', 'dStyle', 'dGo'].includes(el.id) ? view !== 'rate' : of === view);
        el.disabled = off || !mine;
        (el.tagName === 'BUTTON' ? el : el.parentNode).hidden = !mine;
      }
      $('dStyle').value = save.settings.omen;
      $('dLeft').disabled = off || view !== 'chain' || g.mode === 'normal';
    };
    // 指定は1スピン限り
    takeForced = () => {
      const v = $('dNext').value, k = $('dOmen').value;
      $('dNext').value = '';
      // 虹は良い結果のときだけ。マスの指定が合わなければ、良い結果のマスの中から選ぶ
      if (k === 'rainbow' && view !== 'rate') {
        const f = save.flip.game, t = view === 'flip' ? L.flipTable(f) : L.tableOf(save.game), good = view === 'flip' ? L.goodFlip(f.wheel, t.cells, f.shield) : L.goodChain(L.wheelKey(save.game), t.cells);
        const can = good.map((x, i) => (x ? i : -1)).filter((i) => i >= 0);
        if (can.length && !good[v === '' ? -1 : Number(v)]) return pick(can);
      }
      return v === '' ? undefined : Number(v);
    };
    takeOmen = () => { const k = $('dOmen').value; $('dOmen').value = ''; return k || undefined; };
    $('dStyle').addEventListener('change', () => change({ omen: $('dStyle').value }));
    $('dGo').addEventListener('click', () => { if (phase !== 'idle' || flipStep()) return; root.querySelector('details').open = false; readyAt = 0; startSpin(); });

    const apply = () => {
      if (phase !== 'idle') return;
      const mode = $('dMode').value, was = save.game.mode, chain = Math.max(mode === 'normal' ? 0 : 1, Number($('dChain').value));
      stopAuto();
      save = Object.assign({}, save, { game: Object.assign({}, save.game, {
        mode, chain, mult: Math.pow(2, chain), stock: mode === 'normal' ? 0 : was === 'normal' ? 1 : Number($('dLeft').value), stage: mode === 'normal' ? null : { chain: 0, mult: 1 }, steps: [],
        kakuhen: save.game.kakuhen || mode !== 'normal', hadKakuhen: mode !== 'normal', hadSuper: mode === 'super',
      }) });
      persist();
      renderAll();
      armAuto(true);
    };
    for (const id of ['dMode', 'dLeft', 'dChain']) $(id).addEventListener('change', apply);

    root.querySelector('.btns').addEventListener('click', async (e) => {
      if (phase !== 'idle' || !e.target.dataset.i) return;
      const [, name, state, cell, o2] = SCENES[e.target.dataset.i];
      stopAuto();
      phase = 'effect';
      root.querySelector('details').open = false;
      renderChrome();
      // 保存データには触れず、仮のゲームで再生する
      const g = Object.assign(L.newGame(Object.assign({}, save.settings, { limit: 10, kakuhen: true, items: /x[35]/.test(cell) ? { normal: [{ k: 'stop', p: 500 }, { k: cell, p: 500 }] } : null, pins: {}, split: L.CONFIG.defaults.split, avg: null, spread: 50 })), state);
      g.mult = Math.pow(2, g.chain);
      const index = L.tableOf(g).cells.indexOf(cell), o = L.applyCell(g, index);
      const start = name === 'noStock' ? o.after : g;
      wheel.show(g); wheel.set(L.stopAngle(index, 0.12, L.tableOf(g).w)); shownMult = start.mult;
      renderHud(start);
      const c = Object.assign({ views: { chain: o.after } }, o);
      if (name === 'branch') {
        let to = 0;
        const { split } = L.showTable(g.split).find((x) => x.k === o2.show), at = Object.assign({}, g, { pending: { show: o2.show, split, slip: L.drawSlip(o2.show, save.settings.timing) } });
        await play(name, { before: at, after: g, index, want: o2.want, revive: !!o2.revive, views: {}, decide(x) { to = L.branchAt(split, x); return to; } });
        await playAll(L.applyCell(g, index, to), true);
      } else if (name === '*') await playAll(o);
      else await play(name, c);
      phase = 'idle';
      wheel.show(save.game); wheel.set(save.game.rotation); shownMult = save.game.mult;
      renderAll();
    });
  }

  /* ---- 収支（book.js） ---- */
  const book = window.RouletteBook({
    get save() { return save; }, get stored() { return stored; }, get closedAt() { return closedAt; }, key: STORE_KEY, $, fmt, signed, esc, fit, ask, toast, nudge, slideTo, motion, openModal, closeModals, syncBack,
    fresh: adoptIfIdle,
    put(next) { save = next; persist(); renderChrome(); },
  });
  save = book.tidy(save);
  persist();
  enter();
})();
