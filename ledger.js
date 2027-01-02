/*
 * ledger.js — 「収支」の計算と保存の形。画面にも抽選にも触れない、純粋な関数だけを置く。
 *
 * ・開いているセッションは save.session（ルーレットと同じ保存データ）。フリップの精算と同じ1回の保存で書き込む
 * ・終わったセッションと名簿は book（別の保存データ）。セッションは短い形（pack）で持つ
 * ・収支 ＝ アウト合計 − バイイン合計 ＋ フリップの増減（アプリで精算した分だけ）
 * ・終わったセッションの差（バイイン合計 − アウト合計）を分けたときは、「補正」を別の記録として持ち、収支に足す
 */
(function (root, make) {
  if (typeof module === 'object' && module.exports) module.exports = make(require('./logic.js'));
  else root.RouletteLedger = make(root.RouletteLogic);
})(typeof self !== 'undefined' ? self : this, function (L) {
  'use strict';

  const CONFIG = {
    people: { min: 2, max: 10, name: 10, roster: 200 },
    max: 9999999,             // 1回に入れられる金額
    buy: 3000,                // 1回のバイイン額の初期値
    low: 0.2,                 // 残りが負け可能額のこの割合以下で「残りわずか」
    title: 20,                // セッションの名前の文字数
    log: 3000,                // 1セッションに手で入れられる記録の上限
    rows: 20000,              // 読み込むときに認める、1セッションの記録の上限（フリップの分を含む）
    listFrom: 5,              // 途中の画面を、最初から一覧で見せる人数
    remind: 10,               // 書き出していないセッションがこの数になったら、書き出しを勧める
    unit: 100,                // 差を全員で分けるときの、1人分の単位
    compare: 3,               // グラフで比べられる人数
    risk: { show: 0.05, red: 0.2, names: 2 },      // フリップの支払いが残りを超える確率：出す下限、赤にする下限、1度に出す人数
  };

  const isInt = Number.isSafeInteger, has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  const sum = (a) => a.reduce((x, y) => x + y, 0);
  const isObj = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
  const isId = (x) => typeof x === 'string' && /^[\w-]{1,40}$/.test(x);
  const isDate = (x) => typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x) && !Number.isNaN(Date.parse(x));
  const MODES = ['app', 'chip'];
  const RESULTS = ['stop', 'max', 'stage', 'lose', 'reverse'];

  function newId(n) {
    const b = new Uint8Array(n);
    (typeof crypto !== 'undefined' ? crypto : require('node:crypto').webcrypto).getRandomValues(b);
    return [...b].map((x) => 'abcdefghijkmnpqrstuvwxyz23456789'[x & 31]).join('');
  }
  const cut = (v, n) => [...String(v === undefined || v === null ? '' : v).replace(/\s+/g, ' ').trim()].slice(0, n).join('').trim();
  const cleanName = (v) => cut(v, CONFIG.people.name);
  const cleanTitle = (v) => cut(v, CONFIG.title);
  /** 入力された金額。使えない値は null */
  function amount(v, min) {
    const n = typeof v === 'number' ? v : typeof v === 'string' && /^\d+$/.test(v) ? Number(v) : NaN;
    return isInt(n) && n >= (min || 0) && n <= CONFIG.max ? n : null;
  }
  const limitOf = (v) => (v === null || v === undefined || v === '' ? null : amount(v, 1));
  const pad2 = (n) => String(n).padStart(2, '0');
  const dayOf = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;

  /* ================================================================
   * 1つのセッション
   * { id, date, name, buy: 1回のバイイン額, by: フリップの精算方法, start, next: 次の記録の番号,
   *   players: [{ id: 名簿の id, name, limit: 負け可能額か null, fid: フリップでの番号 }],
   *   log: 記録, draft: 終了の画面で入力中のアウト, seated: フリップの参加者を入れ替えたか, kept: 入れ替える前の参加者 }
   *   fix: 補正か null { t, how: 'even' 全員で均等・'one' 1人, v: [[名簿の id, 額]] }。終わったセッションだけが持つ
   * 記録 … { n, t, k: 'in'|'out', p, v, over: 上限を超えた額 } { n, t, k: 'limit', p, from, to }
   *         { n, t, k: 'flip', g: ゲームの id, w: 回した人, o: [払った人], pay: 回した人が1人から受け取る額（逆払いは負）, r: 結果, by }
   * ================================================================ */
  const player = (x) => ({ id: x.id, name: x.name, limit: limitOf(x.limit) });
  const put = (s, e) => Object.assign({}, s, { log: s.log.concat(Object.assign({ n: s.next }, e)), next: s.next + 1 });
  const entry = (s, n) => s.log.find((e) => e.n === n);
  const member = (s, pid) => s.players.find((x) => x.id === pid);

  /** 1ゲームの増減。回した人と払った人を足すと、必ず0になる */
  const flipRows = (e) => [[e.w, e.pay * e.o.length]].concat(e.o.map((p) => [p, 0 - e.pay]));

  /** 残りの段階：'over' 上限に到達・'low' 残りわずか・null */
  const levelOf = (left, limit) => (limit === null ? null : left <= 0 ? 'over' : left <= limit * CONFIG.low ? 'low' : null);

  /** 全員の今の数字。flip: アプリで精算した増減、chip: チップで精算した増減（収支には足さない）、fix: 差の補正、gone: アウトして抜けている */
  function tally(s) {
    const rows = s.players.map((x) => ({ id: x.id, name: x.name, limit: x.limit, in: 0, out: 0, ins: 0, outs: 0, flip: 0, chip: 0, fix: 0, games: 0, gone: false, over: 0 }));
    const at = new Map(rows.map((r) => [r.id, r]));
    for (const e of s.log) {
      if (e.k === 'flip') for (const [p, d] of flipRows(e)) { const r = at.get(p); r[e.by === 'chip' ? 'chip' : 'flip'] += d; r.games++; }
      else if (e.k === 'in') { const r = at.get(e.p); r.in += e.v; r.ins++; r.gone = false; if (e.over) r.over++; }
      else if (e.k === 'out') { const r = at.get(e.p); r.out += e.v; r.outs++; r.gone = true; }
    }
    if (s.fix) for (const [p, v] of s.fix.v) at.get(p).fix += v;
    for (const r of rows) {
      const own = r.out - r.in + r.flip;
      r.net = own + r.fix;
      r.used = -own;      // 補正は、負け可能額の残りには数えない
      r.left = r.limit === null ? null : r.limit - r.used;
      r.level = levelOf(r.left, r.limit);
    }
    return { rows, in: sum(rows.map((r) => r.in)), out: sum(rows.map((r) => r.out)), fix: sum(rows.map((r) => r.fix)), get diff() { return this.in - this.out; }, get rest() { return this.diff - this.fix; } };      // rest: 補正しても残っている差
  }
  const rowOf = (s, pid) => tally(s).rows.find((r) => r.id === pid);
  /** v を追加でバイインすると、上限を何点超えるか。超えないとき（上限なしも）は 0 */
  function overBy(s, pid, v) { const r = rowOf(s, pid); return r.left === null ? 0 : Math.max(0, v - r.left); }

  function addIn(s, pid, v, t) {
    if (!member(s, pid) || amount(v, 1) === null || s.log.length >= CONFIG.log) return s;
    const over = overBy(s, pid, v);
    return put(s, Object.assign({ t, k: 'in', p: pid, v }, over && { over }));
  }
  function addOut(s, pid, v, t) {
    if (!member(s, pid) || amount(v) === null || s.log.length >= CONFIG.log) return s;
    const draft = Object.assign({}, s.draft);
    delete draft[pid];
    return Object.assign(put(s, { t, k: 'out', p: pid, v }), { draft });
  }
  /** 入力した記録の金額を直す。増やして上限を超えたら「上限超過」の印を付け、印のある記録は超えた分を直して、超えなくなれば消す */
  function editEntry(s, n, v) {
    const e = entry(s, n);
    if (!e || (e.k !== 'in' && e.k !== 'out') || amount(v, e.k === 'in' ? 1 : 0) === null || e.v === v) return s;
    const x = Object.assign({}, e, { v });
    const over = e.k !== 'in' ? 0 : e.over ? Math.max(0, e.over + v - e.v) : v > e.v ? overBy(s, e.p, v - e.v) : 0;
    if (over) x.over = over; else delete x.over;
    return Object.assign({}, s, { log: s.log.map((y) => (y === e ? x : y)) });
  }
  function removeEntry(s, n) {
    const e = entry(s, n);
    return e && (e.k === 'in' || e.k === 'out') ? Object.assign({}, s, { log: s.log.filter((y) => y !== e) }) : s;
  }
  /** 負け可能額を変える。変えた時刻と前後の額を残す */
  function setLimit(s, pid, limit, t) {
    const x = member(s, pid), to = limitOf(limit);
    if (!x || (limit !== null && to === null) || x.limit === to) return s;
    return Object.assign(put(s, { t, k: 'limit', p: pid, from: x.limit, to }), { players: s.players.map((y) => (y === x ? Object.assign({}, x, { limit: to }) : y)) });
  }
  /** フリップ1ゲームの精算方法を切り替える */
  function setBy(s, n, by) {
    const e = entry(s, n);
    return e && e.k === 'flip' && MODES.includes(by) && e.by !== by ? Object.assign({}, s, { log: s.log.map((y) => (y === e ? Object.assign({}, e, { by }) : y)) }) : s;
  }
  function setDraft(s, pid, v) {
    const draft = Object.assign({}, s.draft), x = member(s, pid) ? amount(v) : null;
    if (x === null) delete draft[pid]; else draft[pid] = x;
    return Object.assign({}, s, { draft });
  }
  const rename = (s, id, name) => (member(s, id) ? Object.assign({}, s, { players: s.players.map((x) => (x.id === id ? Object.assign({}, x, { name }) : x)) }) : s);
  const setHead = (s, o) => Object.assign({}, s, isDate(o.date) ? { date: o.date } : null, o.name !== undefined ? { name: cleanTitle(o.name) } : null, amount(o.buy, 1) !== null ? { buy: o.buy } : null, MODES.includes(o.by) ? { by: o.by } : null);
  const inUse = (s, pid) => s.log.some((e) => (e.k === 'flip' ? e.w === pid || e.o.includes(pid) : e.p === pid && e.k !== 'limit'));

  /** まだアウトを入れていない人 */
  const waiting = (s) => tally(s).rows.filter((r) => !r.gone);

  /* ================================================================
   * 差の補正：バイイン合計とアウト合計の差を、全員か1人の収支に足して、合計を0にする
   * ================================================================ */
  const HOWS = ['even', 'one'];
  const bare = (s) => (s.fix ? Object.assign({}, s, { fix: null }) : s);
  /** 差の分け方 [[名簿の id, 額]]。even は unit 点単位で均等に分け、余りは収支の高い人から unit 点ずつ、unit 点未満は収支が1位の人に付ける。one は pid の1人に付ける */
  function split(s, how, pid) {
    const t = tally(bare(s)), d = t.diff, n = t.rows.length, U = CONFIG.unit, a = Math.abs(d), many = Math.floor(a / U);
    if (how === 'one') return d && member(s, pid) ? [[pid, d]] : [];
    return t.rows.slice().sort((x, y) => y.net - x.net).map((r, i) => [r.id, Math.sign(d) * (Math.floor(many / n) * U + (i < many % n ? U : 0) + (i ? 0 : a % U))]).filter((x) => x[1]);
  }
  /** 補正を付ける（how が null なら外す）。seen は、画面で見せた分け方。今の分け方と違っていたら null を返す */
  function setFix(s, how, pid, t, seen) {
    if (how === null) return bare(s);
    const v = HOWS.includes(how) ? split(s, how, pid) : [];
    return !v.length || (seen && JSON.stringify(seen) !== JSON.stringify(v)) ? null : Object.assign({}, s, { fix: { t, how, v } });
  }
  /** 補正が、今の差とちょうど合っているか。記録を直して差が変わったら、補正は使えない */
  const fixFits = (s) => { const t = tally(bare(s)); return !!s.fix && t.diff !== 0 && sum(s.fix.v.map((x) => x[1])) === t.diff; };

  /* ================================================================
   * 精算表：渡す回数が最も少ない組み合わせ
   * 合計が0になる組に、できるだけ細かく分ける。k 人の組は k−1 回で精算できるので、組が多いほど回数が減る。
   * 10人以下なので、組み分けをすべて調べる。
   * ================================================================ */
  function settle(list) {
    const v = list.filter((x) => x.v !== 0), n = v.length;
    if (sum(v.map((x) => x.v)) !== 0 || n > 16) return null;
    const size = 1 << n, total = new Array(size).fill(0), best = new Int8Array(size), from = new Int8Array(size);
    for (let m = 1; m < size; m++) {
      const low = 31 - Math.clz32(m & -m);
      total[m] = total[m & (m - 1)] + v[low].v;
      best[m] = -1;
      for (let i = 0; i < n; i++) if (m >> i & 1) { const b = best[m ^ (1 << i)]; if (b > best[m]) { best[m] = b; from[m] = i; } }
      if (total[m] === 0) best[m]++;
    }
    // 組を取り出す：合計が0に戻ったところが、組の切れ目
    const groups = [];
    for (let m = size - 1, g = []; m; ) {
      const i = from[m];
      g.push(v[i]);
      m ^= 1 << i;
      if (total[m] === 0) { groups.push(g); g = []; }
    }
    const out = [];
    for (const g of groups) {
      const a = g.map((x) => ({ id: x.id, v: x.v }));
      for (;;) {
        const give = a.reduce((x, y) => (y.v < x.v ? y : x)), take = a.reduce((x, y) => (y.v > x.v ? y : x));
        if (!give.v) break;
        const k = Math.min(-give.v, take.v);
        out.push({ from: give.id, to: take.id, v: k });
        give.v += k; take.v -= k;
      }
    }
    return out.sort((x, y) => y.v - x.v);
  }

  /* ================================================================
   * 保存データの中のセッション（save.session）
   * ================================================================ */
  const withSession = (save, s) => (s === save.session ? save : Object.assign({}, save, { session: s }));
  const withFlip = (save, patch) => Object.assign({}, save, { flip: Object.assign({}, save.flip, patch) });
  /** セッションを1つの関数で変える。フリップの参加者にも反映する */
  const change = (save, fn, ...a) => (save.session ? seat(withSession(save, fn(save.session, ...a))) : save);

  /** o: { date, name, buy, by, players: [{ id, name, limit }], first: 全員に最初のバイインを入れる, t } */
  function start(save, o) {
    const P = CONFIG.people, list = o.players.map(player), t = o.t;
    if (save.session || list.length < P.min || list.length > P.max || new Set(list.map((x) => x.id)).size !== list.length) return save;
    let s = { id: newId(12), date: isDate(o.date) ? o.date : dayOf(new Date(t)), name: cleanTitle(o.name), buy: amount(o.buy, 1) || CONFIG.buy, by: MODES.includes(o.by) ? o.by : 'app', start: t, next: 1, players: [], log: [], draft: {}, seated: false, kept: null };
    let fid = save.flip.next;
    s.players = list.map((x) => Object.assign(x, { fid: fid++ }));
    if (o.first) for (const x of s.players) s = addIn(s, x.id, s.buy, t);
    return seat(Object.assign(withFlip(save, { next: fid }), { session: s }));
  }
  /** 途中参加。全部で10人まで */
  function join(save, x) {
    const s = save.session;
    if (!s || member(s, x.id) || s.players.length >= CONFIG.people.max) return save;
    const fid = save.flip.next;
    return seat(Object.assign(withFlip(save, { next: fid + 1 }), { session: Object.assign({}, s, { players: s.players.concat(Object.assign(player(x), { fid })) }) }));
  }
  /** まだ何も記録していない人を外す */
  function drop(save, pid) {
    const s = save.session;
    if (!s || !member(s, pid) || inUse(s, pid) || s.players.length <= CONFIG.people.min || playingNow(save, pid)) return save;
    const draft = Object.assign({}, s.draft);
    delete draft[pid];
    return seat(Object.assign({}, save, { session: Object.assign({}, s, { players: s.players.filter((x) => x.id !== pid), log: s.log.filter((e) => e.p !== pid), draft }) }));
  }

  /* ---- フリップとの連携 ---- */
  /** フリップの参加者を、セッションの参加者にそろえる。ゲームの途中と結果の表示中はそのままにし、次のゲームから変える */
  function seat(save) {
    const s = save.session, F = save.flip, g = F.game;
    if (!s || L.flipOn(g) || g.finished) return save;
    const sums = new Map(s.players.map((x) => [x.id, 0]));
    for (const e of s.log) if (e.k === 'flip') for (const [p, d] of flipRows(e)) sums.set(p, sums.get(p) + d);
    const gone = new Map(tally(s).rows.map((r) => [r.id, r.gone]));
    const people = s.players.map((x) => { const was = s.seated && F.people.find((y) => y.id === x.fid); return { id: x.fid, name: x.name, sum: sums.get(x.id), out: gone.get(x.id), top: was ? was.top : 0 }; });
    if (s.seated && JSON.stringify(people) === JSON.stringify(F.people)) return save;
    const here = people.filter((x) => !x.out).map((x) => x.id), ok = here.length > 1 && here.includes(g.winner);
    const next = withFlip(save, { people, last: s.seated ? F.last : null, game: Object.assign({}, g, ok ? { payers: g.payers.filter((x) => here.includes(x)) } : { winner: null, payers: [] }) });
    return s.seated ? next : Object.assign(next, { session: Object.assign({}, s, { seated: true, kept: F.people }) });
  }
  /** セッションが終わったら、始める前の参加者と収支に戻す。終わったセッションの分は取り消せない */
  function unseat(save) {
    const s = save.session, next = L.clearFlip(Object.assign({}, save, { session: null }));
    if (!s || !s.seated) return Object.assign({}, save, { session: null });      // 入れ替える前に終わったときは、フリップはそのまま
    return withFlip(next, { people: s.kept, last: null, game: Object.assign({}, next.flip.game, { winner: null, payers: [] }) });
  }
  /** このゲームはセッションに反映するか */
  const counts = (save) => !!save.session && save.flip.game.session === save.session.id;
  const pidOf = (s, fid) => { const x = s.players.find((y) => y.fid === fid); return x ? x.id : null; };
  /** 途中のゲームで、回す人か払う人になっているか */
  function playingNow(save, pid) {
    const g = save.flip.game, x = save.session && member(save.session, pid);
    return !!x && L.flipOn(g) && counts(save) && (g.winner === x.fid || g.payers.includes(x.fid));
  }

  /** 最初の1回を回すときに、どのセッションで始めたかをゲームに残す */
  function beginFlip(save, index, omen) {
    const first = save.flip.game.P === 0, next = L.beginFlip(save, index, omen), s = save.session;
    return next === save || !first || !s || !s.seated ? next : withFlip(next, { game: Object.assign({}, next.flip.game, { session: s.id }) });
  }
  /** 抽選結果の反映。精算したときは、セッションの記録も同じ保存データに入れる。同じゲームは1度だけ */
  function commitFlip(save, spinId) {
    const r = L.commitFlip(save, spinId), g = r.save.flip.game, f = g.finished;
    if (!r.outcome || !f || !counts(r.save)) return r;
    return Object.assign(r, { save: withSession(r.save, record(r.save.session, g)) });
  }
  function record(s, g) {
    if (s.log.some((e) => e.g === g.id)) return s;
    const f = g.finished, w = pidOf(s, g.winner), o = f.rows.filter((r) => r[0] !== g.winner).map((r) => pidOf(s, r[0]));
    if (w === null || !o.length || o.includes(null)) return s;
    return put(s, { t: Date.now(), k: 'flip', g: g.id, w, o, pay: f.delta / o.length, r: f.result, by: s.by });
  }
  const clearFlip = (save) => seat(L.clearFlip(save));
  /** 直前の1ゲームの取り消し。セッションの記録も一緒に消す */
  function undoFlip(save, gameId) {
    const next = L.undoFlip(save, gameId), s = next.session;
    if (next === save || !s) return next;
    return seat(withSession(next, Object.assign({}, s, { log: s.log.filter((e) => e.g !== gameId) })));
  }

  /** このゲームの支払いが、負け可能額の残りを超える確率。高い順に { id, name, left, p, spin: 回す人か }。
   *  払う人は1人分の支払い、回す人は逆払いになったときの「1人分 × 払う人数」で計算する。上限のない人と、すでに上限に到達した人は入れない。
   *  g は画面に見せている状態。結果の演出が終わるまでは回す前のままなので、そのゲームの反映より前の残りで計算する */
  function chances(save, g) {
    const s = save.session, now = save.flip.game;
    if (!s || !s.seated || s.by !== 'app' || g.finished || g.winner === null || ((g.P > 0 || L.flipOn(now) || now.finished) && !counts(save))) return [];
    const payers = L.flipPayers(Object.assign({}, save.flip, { game: g })), n = payers.length;
    if (!n) return [];
    const at = new Map(tally(Object.assign({}, s, { log: s.log.filter((e) => e.g !== g.id) })).rows.map((r) => [r.id, r]));
    return [g.winner].concat(payers).map((fid, i) => ({ r: at.get(pidOf(s, fid)), spin: !i })).filter(({ r }) => r && r.left !== null && r.level !== 'over')
      .map(({ r, spin }) => ({ id: r.id, name: r.name, left: r.left, spin, p: L.flipOver(g, r.left, n, spin) })).sort((a, b) => b.p - a.p);
  }

  /* ================================================================
   * 保管：終わったセッションの短い形
   * { id, d: 日付, n: 名前, b: 1回のバイイン額, s: 精算方法, t0: 開始, t1: 終了, p: [[名簿の id, 名前, 負け可能額]], g: 記録 }
   *   c: 差の補正 [秒, 分け方, [[人, 額]]]。補正したときだけある（前の版と、前の版で書き出したファイルにはない）
   * 記録 … ['i', 秒, 人, 額, 超過] ['o', 秒, 人, 額] ['l', 秒, 人, 前, 後] ['f', 秒, 人, [払った人], 額, 結果, 精算]
   * ================================================================ */
  const KEY = { in: 'i', out: 'o', limit: 'l', flip: 'f' };
  function pack(s, end) {
    const at = new Map(s.players.map((x, i) => [x.id, i])), sec = (t) => Math.round((t - s.start) / 1000);
    return Object.assign({
      id: s.id, d: s.date, n: s.name, b: s.buy, s: s.by, t0: s.start, t1: end, p: s.players.map((x) => [x.id, x.name, x.limit]),
      g: s.log.map((e) => (e.k === 'flip' ? ['f', sec(e.t), at.get(e.w), e.o.map((x) => at.get(x)), e.pay, RESULTS.indexOf(e.r), MODES.indexOf(e.by)]
        : e.k === 'limit' ? ['l', sec(e.t), at.get(e.p), e.from, e.to] : [KEY[e.k], sec(e.t), at.get(e.p), e.v].concat(e.over ? [e.over] : []))),
    }, fixFits(s) && { c: [sec(s.fix.t), HOWS.indexOf(s.fix.how), s.fix.v.map(([p, v]) => [at.get(p), v])] });      // 差と合わなくなった補正は、ここで消える
  }
  function unpack(r) {
    const id = (i) => r.p[i][0];
    return {
      id: r.id, date: r.d, name: r.n, buy: r.b, by: r.s, start: r.t0, end: r.t1, next: r.g.length + 1, draft: {}, seated: false, kept: null,
      fix: r.c ? { t: r.t0 + r.c[0] * 1000, how: HOWS[r.c[1]], v: r.c[2].map(([i, v]) => [id(i), v]) } : null,
      players: r.p.map(([x, name, limit]) => ({ id: x, name, limit })),
      log: r.g.map((e, i) => {
        const x = { n: i + 1, t: r.t0 + e[1] * 1000 };
        if (e[0] === 'f') return Object.assign(x, { k: 'flip', g: `${i}`, w: id(e[2]), o: e[3].map(id), pay: e[4], r: RESULTS[e[5]], by: MODES[e[6]] });
        if (e[0] === 'l') return Object.assign(x, { k: 'limit', p: id(e[2]), from: e[3], to: e[4] });
        return Object.assign(x, { k: e[0] === 'i' ? 'in' : 'out', p: id(e[2]), v: e[3] }, e[4] && { over: e[4] });
      }),
    };
  }
  function okRecord(r) {
    if (!isObj(r) || !isId(r.id) || !isDate(r.d) || typeof r.n !== 'string' || cleanTitle(r.n) !== r.n || amount(r.b, 1) === null || !MODES.includes(r.s) || !isInt(r.t0) || !isInt(r.t1)) return false;
    const N = Array.isArray(r.p) ? r.p.length : 0, P = CONFIG.people, lim = (x) => x === null || amount(x, 1) !== null;
    if (N < P.min || N > P.max || !r.p.every((x) => Array.isArray(x) && x.length === 3 && isId(x[0]) && typeof x[1] === 'string' && x[1] && cleanName(x[1]) === x[1] && lim(x[2]))) return false;
    if (new Set(r.p.map((x) => x[0])).size !== N || !Array.isArray(r.g) || r.g.length > CONFIG.rows) return false;
    const under = (i, n) => isInt(i) && i >= 0 && i < n, who = (i) => under(i, N);
    return r.g.every((e) => Array.isArray(e) && isInt(e[1]) && who(e[2]) && (
      e[0] === 'i' ? amount(e[3], 1) !== null && (e.length === 4 || (e.length === 5 && isInt(e[4]) && e[4] > 0))
        : e[0] === 'o' ? e.length === 4 && amount(e[3]) !== null
          : e[0] === 'l' ? e.length === 5 && lim(e[3]) && lim(e[4])
            : e[0] === 'f' && e.length === 7 && Array.isArray(e[3]) && e[3].length > 0 && e[3].every((i) => who(i) && i !== e[2]) && new Set(e[3]).size === e[3].length && isInt(e[4]) && under(e[5], RESULTS.length) && under(e[6], MODES.length)));
  }
  /** 補正の形が正しく、差とちょうど合っているか */
  function okFix(r) {
    const { c } = r, N = r.p.length;
    if (!Array.isArray(c) || c.length !== 3 || !isInt(c[0]) || !(c[1] in HOWS) || !Array.isArray(c[2]) || !c[2].length) return false;
    if (!c[2].every((x) => Array.isArray(x) && x.length === 2 && isInt(x[0]) && x[0] >= 0 && x[0] < N && isInt(x[1]) && x[1] !== 0) || new Set(c[2].map((x) => x[0])).size !== c[2].length) return false;
    return sum(c[2].map((x) => x[1])) === sum(r.g.map((e) => (e[0] === 'i' ? e[3] : e[0] === 'o' ? -e[3] : 0)));
  }
  /** 使えない補正だけを外す。記録そのものは残し、差があるままの記録として読む */
  const noBadFix = (r) => { if (r.c === undefined || okFix(r)) return r; const x = Object.assign({}, r); delete x.c; return x; };
  /** 決まった項目だけを写す（読み込んだファイルの、知らない項目は持ち込まない） */
  const copyRecord = (r) => Object.assign({ id: r.id, d: r.d, n: r.n, b: r.b, s: r.s, t0: r.t0, t1: r.t1, p: r.p.map((x) => x.slice()), g: r.g.map((e) => e.map((x) => (Array.isArray(x) ? x.slice() : x))) }, r.c && { c: [r.c[0], r.c[1], r.c[2].map((x) => x.slice())] });

  /* ---- 名簿と保管 ----
   * { v: 1, roster: [{ id, name, limit, off: 非表示 }], list: [短い形], saved: 最後に書き出したときの id の数, began: フリップの参加者を取り込むか聞いたか } */
  const newBook = () => ({ v: 1, roster: [], list: [], saved: 0, began: false });
  const byTime = (a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : a.t0 - b.t0);
  const okPerson = (x) => isObj(x) && isId(x.id) && typeof x.name === 'string' && !!x.name && cleanName(x.name) === x.name && (x.limit === null || amount(x.limit, 1) !== null);
  const people = (list) => { const out = []; for (const x of Array.isArray(list) ? list : []) if (okPerson(x) && !out.some((y) => y.id === x.id || y.name === x.name)) out.push({ id: x.id, name: x.name, limit: x.limit, off: !!x.off }); return out; };
  const records = (list) => { const ids = new Set(); return (Array.isArray(list) ? list : []).filter((r) => okRecord(r) && !ids.has(r.id) && ids.add(r.id)).map(noBadFix); };
  /** 保存してあった book を読む。使えない部分だけを除く。全体が読めないときは null */
  function readBook(raw) {
    if (raw === null || raw === undefined) return newBook();
    let x;
    try { x = JSON.parse(raw); } catch (e) { return null; }
    if (!isObj(x) || x.v !== 1 || !Array.isArray(x.roster) || !Array.isArray(x.list)) return null;
    const list = records(x.list).sort(byTime);
    return withNames({ v: 1, roster: people(x.roster), list, saved: isInt(x.saved) && x.saved >= 0 ? Math.min(x.saved, list.length) : 0, began: !!x.began });
  }
  /** 記録にある人は、必ず名簿にもいるようにする */
  function withNames(b) {
    const roster = b.roster.slice(), ids = new Set(roster.map((x) => x.id));
    for (const r of b.list) for (const [id, name, limit] of r.p) if (!ids.has(id)) { ids.add(id); roster.push({ id, name: freeName(roster, name), limit, off: true }); }
    return roster.length === b.roster.length ? b : Object.assign({}, b, { roster });
  }
  function freeName(roster, name) {
    for (let i = 1; ; i++) { const t = i < 2 ? name : `${[...name].slice(0, CONFIG.people.name - String(i).length).join('')}${i}`; if (!roster.some((x) => x.name === t)) return t; }
  }

  /** 名簿の編集。できないときは error を返す。recorded は、記録のある人か調べる関数 */
  function editRoster(b, op, recorded) {
    const fail = (error) => ({ book: b, error }), done = (roster, id) => ({ book: Object.assign({}, b, { roster }), error: null, id }), who = b.roster.find((x) => x.id === op.id);
    if (op.type === 'remove') {
      if (!who) return fail('missing');
      return recorded(op.id) ? done(b.roster.map((x) => (x === who ? Object.assign({}, x, { off: true }) : x))) : done(b.roster.filter((x) => x !== who));
    }
    if (op.type === 'back') return who ? done(b.roster.map((x) => (x === who ? Object.assign({}, x, { off: false }) : x))) : fail('missing');
    if (op.type === 'limit') { const v = limitOf(op.limit); return !who ? fail('missing') : op.limit !== null && v === null ? fail('limit') : done(b.roster.map((x) => (x === who ? Object.assign({}, x, { limit: v }) : x))); }
    const name = cleanName(op.name);
    if (!name) return fail('empty');
    const same = b.roster.find((x) => x.name === name && x !== who);
    if (same) return Object.assign(fail('duplicate'), { same });
    if (op.type === 'add') {
      if (b.roster.length >= CONFIG.people.roster) return fail('full');
      const id = newId(8);
      return done(b.roster.concat({ id, name, limit: limitOf(op.limit), off: false }), id);
    }
    return who ? done(b.roster.map((x) => (x === who ? Object.assign({}, x, { name }) : x))) : fail('missing');
  }
  const inList = (b, pid) => b.list.some((r) => r.p.some((x) => x[0] === pid));
  const nameIn = (b) => { const m = new Map(b.roster.map((x) => [x.id, x.name])); return (id, old) => m.get(id) || old || '？'; };

  /** 保管に入れる。同じ id があれば入れ替える（重複しない） */
  const putRecord = (b, r) => withNames(Object.assign({}, b, { list: b.list.filter((x) => x.id !== r.id).concat(r).sort(byTime) }));
  const removeRecord = (b, id) => { const list = b.list.filter((x) => x.id !== id); return Object.assign({}, b, { list, saved: Math.min(b.saved, list.length) }); };

  /**
   * 保管を書き換える。最新を読んでから変え、書いたあとに読み直して確かめる。
   * 読めない・空きがないときは、何も変えずに error を返す。読めない記録の上には書かない。
   */
  function writeBook(store, key, fn) {
    let raw;
    try { raw = store.getItem(key); } catch (e) { return { book: null, error: 'store' }; }
    const was = readBook(raw);
    if (!was) return { book: null, error: 'broken' };
    const book = fn(was);
    if (book === was) return { book: was, raw, error: null };
    const text = JSON.stringify(book);
    try { store.setItem(key, text); if (store.getItem(key) !== text) return { book: was, raw, error: 'store' }; } catch (e) { return { book: was, raw, error: 'store' }; }
    return { book, raw: text, error: null };
  }
  /** まだアウトしていない人に、入力した額のアウトを入れた形。入れていない人がいるときは null */
  function closed(s, outs, t) {
    let next = s;
    for (const r of waiting(s)) { const v = amount(outs[r.id]); if (v === null) return null; next = addOut(next, r.id, v, t); }
    return next;
  }
  /** 終わりにする。先に保管へ書き、確かめてから、開いているセッションを消す。error のときは save を変えない。
   *  fix { how, p, v } は差の補正。v は画面で見せた分け方で、今の入力と合わないときは 'changed' を返す。記録と補正は、1回の保存で一緒に書く */
  function finish(save, store, key, outs, t, fix) {
    const s = save.session, fail = (error) => ({ save, error });
    if (!s || L.flipOn(save.flip.game)) return fail('locked');
    let next = closed(s, outs, t);
    if (!next) return fail('empty');
    if (waiting(next).length) return fail('full');
    if (fix) { next = setFix(next, fix.how, fix.p, t, fix.v); if (!next) return fail('changed'); }
    const w = writeBook(store, key, (b) => putRecord(b, pack(next, t)));
    return w.error ? fail(w.error) : { save: unseat(Object.assign({}, save, { session: next })), book: w.book, raw: w.raw, id: s.id, error: null };
  }
  /** 開いているセッションを、記録に残さずに消す。フリップの参加者と収支は、始める前に戻す */
  const discard = (save) => (!save.session || L.flipOn(save.flip.game) ? save : unseat(save));
  /** 保管まで終わったのに、開いたまま残ったセッション（消す前に閉じられたとき）を片付ける */
  const recover = (save, b) => (save.session && !L.flipOn(save.flip.game) && b.list.some((r) => r.id === save.session.id) ? unseat(save) : save);

  /* ---- 集計 ---- */
  const memo = new WeakMap();
  /** 短い形のままの集計。収支の順に並べる */
  function review(r) {
    if (memo.has(r)) return memo.get(r);
    const t = tally(unpack(r)), x = { rows: t.rows.slice().sort((a, b) => b.net - a.net), in: t.in, out: t.out, diff: t.diff, fix: t.fix, rest: t.rest, flips: r.g.filter((e) => e[0] === 'f').length };
    memo.set(r, x);
    return x;
  }
  /** 通算に入れるセッション。期間：'all' すべて・'year' 今年・'month' 今月、'pick' 選んだ id（ids）だけ */
  const during = (b, span, today, ids) => (span === 'all' ? b.list : span === 'pick' ? b.list.filter((r) => ids.has(r.id)) : b.list.filter((r) => r.d.startsWith(today.slice(0, span === 'year' ? 4 : 7))));
  /** 通算。flip を true にすると、フリップだけの増減（精算方法によらない）で数える */
  function ranking(list, flip) {
    const m = new Map();
    for (const r of list) for (const x of review(r).rows) {
      if (flip && !x.games) continue;
      const v = flip ? x.flip + x.chip : x.net;
      if (!m.has(x.id)) m.set(x.id, { id: x.id, name: x.name, sum: 0, n: 0, plus: 0, max: -Infinity, min: Infinity, games: 0 });
      const y = m.get(x.id);
      y.sum += v; y.n++; y.plus += v > 0; y.max = Math.max(y.max, v); y.min = Math.min(y.min, v); y.games += x.games;
    }
    return [...m.values()].map((y) => Object.assign(y, { rate: y.plus / y.n, avg: y.sum / y.n })).sort((a, b) => b.sum - a.sum || b.n - a.n);
  }
  /** 通算収支の折れ線。全員で同じ横軸（セッションの順）にし、出ていない回は前の値のまま */
  function lines(list, ids, flip) {
    return ids.map((id) => {
      let v = 0;
      return { id, pts: list.map((r) => { const x = review(r).rows.find((y) => y.id === id), here = !!x && (!flip || x.games > 0); if (here) v += flip ? x.flip + x.chip : x.net; return { v, here }; }) };
    });
  }

  /* ---- 書き出しと読み込み ---- */
  const needExport = (b) => b.list.length - b.saved >= CONFIG.remind;
  const exportJson = (b, at) => JSON.stringify({ app: 'chain-roulette', kind: 'ledger', v: 1, at, roster: b.roster, list: b.list });
  /** 表計算ソフトで式として読まれないようにする */
  const cell = (v) => { const t = String(v); return typeof v === 'number' ? t : `"${(/^[=+\-@\t]/.test(t) ? `'${t}` : t).replace(/"/g, '""')}"`; };
  function exportCsv(b) {
    const name = nameIn(b), rows = [['日付', 'セッション', '名前', 'バイイン', 'アウト', 'フリップ（アプリで精算）', 'フリップ（チップで精算）', '収支', '負け可能額', 'セッションの差', '差の補正（収支に含む）']];
    for (const r of b.list) { const t = review(r); for (const x of t.rows) rows.push([r.d, r.n, name(x.id, x.name), x.in, x.out, x.flip, x.chip, x.net, x.limit === null ? '' : x.limit, t.diff, x.fix]); }
    return '\ufeff' + rows.map((x) => x.map(cell).join(',')).join('\r\n') + '\r\n';
  }
  /** 読み込むファイルを調べる。1つでもおかしければ、何も読み込まない */
  function readFile(text) {
    let x;
    try { x = JSON.parse(String(text).replace(/^\ufeff/, '')); } catch (e) { return { error: 'broken' }; }
    if (!isObj(x) || x.app !== 'chain-roulette' || x.kind !== 'ledger') return { error: 'other' };
    if (x.v !== 1) return { error: 'version' };
    if (!Array.isArray(x.roster) || !Array.isArray(x.list)) return { error: 'broken' };
    const roster = people(x.roster), list = records(x.list);
    if (roster.length !== x.roster.length || list.length !== x.list.length) return { error: 'broken' };
    return { error: null, data: withNames({ v: 1, roster, list: list.map(copyRecord), saved: 0, began: true }) };
  }
  /** 今の記録に足す。同じ id のセッションは、今あるほうを残す。同じ名前の人は、同じ人としてまとめる */
  function merge(b, x) {
    const ids = new Set(b.list.map((r) => r.id)), to = new Map(), roster = b.roster.slice();
    let fresh = 0;
    for (const p of x.roster) {
      const same = roster.find((y) => y.id === p.id) || roster.find((y) => y.name === p.name);
      if (same) to.set(p.id, same.id); else { roster.push(p); fresh++; }
    }
    const add = x.list.filter((r) => !ids.has(r.id)).map((r) => Object.assign({}, r, { p: r.p.map(([id, name, limit]) => [to.get(id) || id, name, limit]) }));
    // まとめた結果、1つのセッションに同じ人が2人になるものは、元の id のまま入れる
    const safe = add.map((r, i) => (new Set(r.p.map((y) => y[0])).size === r.p.length ? r : x.list.filter((y) => !ids.has(y.id))[i]));
    const book = withNames({ v: 1, roster, list: b.list.concat(safe).sort(byTime), saved: b.saved, began: true });
    return { book, add: add.length, same: x.list.length - add.length, people: fresh };
  }

  /* ---- 結果の文章 ---- */
  const num = (n) => Math.abs(n).toLocaleString('ja-JP'), signed = (n) => (n > 0 ? '+' : n < 0 ? '−' : '') + num(n);
  /** 補正の説明：差を、だれに付けたか */
  function fixText(r, name) {
    const { fix, players } = unpack(r), x = fix && players.find((y) => y.id === fix.v[0][0]);
    return fix ? `差 ${num(review(r).diff)}点を、${fix.how === 'one' ? `${name(x.id, x.name)}につけて` : '全員で均等に分けて'}補正しました` : '';
  }
  function report(r, name) {
    const t = review(r), pays = t.rest ? null : settle(t.rows.map((x) => ({ id: x.id, v: x.net }))), who = (id) => name(id, (t.rows.find((x) => x.id === id) || {}).name);
    const out = [`${r.d.replace(/-/g, '/')}${r.n ? `　${r.n}` : ''}（${t.rows.length}人）`, ''];
    t.rows.forEach((x, i) => out.push(`${i + 1}. ${who(x.id)}　${signed(x.net)}（バイイン${num(x.in)}・アウト${num(x.out)}${x.flip ? `・フリップ${signed(x.flip)}` : ''}${x.chip ? `・チップ精算のフリップ${signed(x.chip)}` : ''}${x.fix ? `・補正${signed(x.fix)}` : ''}）`));
    out.push('');
    if (t.fix) out.push(fixText(r, name), '');
    if (t.rest) out.push(`差 ${num(t.diff)}点（バイイン合計${num(t.in)}、アウト合計${num(t.out)}）`);
    else if (!pays.length) out.push('精算はありません');
    else { out.push('精算'); for (const x of pays) out.push(`${who(x.from)} → ${who(x.to)}　${num(x.v)}`); }
    return out.join('\n');
  }

  /* ================================================================
   * 保存データの確認
   * ================================================================ */
  function okSession(s) {
    if (!isObj(s) || !Array.isArray(s.players) || !Array.isArray(s.log) || !isInt(s.start) || !isInt(s.next) || typeof s.seated !== 'boolean') return false;
    const ids = new Set(s.players.map((x) => x && x.id)), n = s.log.map((e) => e && e.n), fids = s.players.map((x) => x && x.fid);
    if (!s.players.every((x) => isObj(x) && isInt(x.fid) && x.fid > 0) || new Set(fids).size !== fids.length) return false;
    if (!n.every((x) => isInt(x) && x > 0 && x < s.next) || new Set(n).size !== n.length) return false;
    if (!s.log.every((e) => isInt(e.t) && (e.k === 'flip' ? typeof e.g === 'string' && ids.has(e.w) && Array.isArray(e.o) && e.o.every((x) => ids.has(x)) : has(KEY, e.k) && ids.has(e.p)))) return false;
    if (s.seated && !(Array.isArray(s.kept) && s.kept.length >= CONFIG.people.min && s.kept.every((x) => isObj(x) && isInt(x.id) && typeof x.name === 'string' && isInt(x.sum)))) return false;
    return okRecord(pack(s, s.start));
  }
  /** 読み込んだ保存データの、セッションの部分を整える。壊れていれば、セッションをなくして元の参加者に戻す */
  function tidy(save) {
    const s = save.session;
    if (!s) return s === null ? save : Object.assign({}, save, { session: null });
    if (!okSession(s)) {
      const back = isObj(s) && Array.isArray(s.kept) && s.kept.length >= CONFIG.people.min && sum(s.kept.map((x) => (isObj(x) && isInt(x.sum) ? x.sum : NaN))) === 0;
      return Object.assign({}, save, { session: null }, back && !L.flipOn(save.flip.game) && !save.flip.game.finished ? { flip: L.sanitize(Object.assign({}, save, { session: null, flip: Object.assign({}, save.flip, { people: s.kept, last: null }) })).flip } : null);
    }
    const draft = {};
    if (isObj(s.draft)) for (const x of s.players) if (amount(s.draft[x.id]) !== null && typeof s.draft[x.id] === 'number') draft[x.id] = s.draft[x.id];
    return seat(Object.assign({}, save, { session: Object.assign({}, s, { draft }) }));
  }

  return {
    CONFIG, cleanName, cleanTitle, amount, limitOf, isDate, dayOf,
    tally, rowOf, overBy, levelOf, flipRows, addIn, addOut, editEntry, removeEntry, setLimit, setBy, setDraft, setHead, rename, inUse, waiting, split, setFix, fixFits, closed, fixText, settle,
    start, join, drop, change, seat, unseat, counts, playingNow, chances, beginFlip, commitFlip, clearFlip, undoFlip, tidy,
    pack, unpack, newBook, readBook, writeBook, finish, discard, recover, editRoster, inList, nameIn, putRecord, removeRecord, review, during, ranking, lines,
    needExport, exportJson, exportCsv, readFile, merge, report,
  };
});
