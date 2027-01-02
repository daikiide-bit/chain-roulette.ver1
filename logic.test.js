'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('./logic.js');

// 乱数は本物のまま、まとめて作っておいて1つずつ渡す（1つずつ作ると、100万ゲームのテストが遅くなる）
const real = globalThis.crypto, pool = new Uint32Array(16384);
let used = pool.length;
Object.defineProperty(globalThis, 'crypto', { configurable: true, value: { getRandomValues(a) {
  if (!(a instanceof Uint32Array) || a.length !== 1) return real.getRandomValues(a);
  if (used === pool.length) { real.getRandomValues(pool); used = 0; }
  a[0] = pool[used++];
  return a;
} } });

const FIRST = Object.assign({}, L.CONFIG.defaults);      // 初期設定
L.CONFIG.defaults.bonus = 0;      // 以前からのテストは、報酬0（ルーレットだけ）で変わらないことを確かめる。報酬のテストは最後にまとめる
const S = (o) => Object.assign({}, L.CONFIG.defaults, o);
const KEYS = Object.keys(L.CONFIG.wheels);
/** 標準の盤面 */
const TABLE = Object.assign({}, L.newGame(S()).table, L.newGame(S({ kakuhen: false })).table);
const share = (t, k) => t.w.reduce((a, w, i) => a + (t.cells[i] === k ? w : 0), 0) / 3600000;

/** マス名の列で1ゲーム進める */
function play(cells, settings) {
  let g = L.newGame(S(settings));
  let out = null;
  for (const c of cells) {
    assert.equal(g.finished, null, 'ゲーム終了後にスピンしている');
    const i = L.tableOf(g).cells.indexOf(c);
    assert.notEqual(i, -1, `${L.wheelKey(g)} に ${c} がない`);
    out = L.applyCell(g, i);
    g = out.after;
  }
  return { g, out };
}

test('標準の配分：分岐まで含めた確率。確変中の盤面に「確変?!」はない', () => {
  const expected = {        // 最終的に起こることの確率（%）
    normal: { stop: 41, x2: 32, kakuhen: 10.625, reverse: 10.25, zero: 6.125 },
    kakuhen: { stop: 42, x2: 37, double: 3, revive: 5, super: 8, reverse: 5 },
    super: { stop: 27, x2: 52, double: 12, revive: 6, reverse: 3 },
    noKakuhen: { stop: 35, x2: 50, reverse: 10, zero: 5 },
  };
  assert.deepEqual(KEYS.slice().sort(), Object.keys(expected).sort());
  const split = L.splitOf(S());
  assert.deepEqual(split, [625, 250, 125]);
  for (const k of KEYS) {
    const t = TABLE[k], hit = share(t, 'kakuhen');
    for (const c in expected[k]) {
      const n = L.BRANCHES.indexOf(c), p = (c === 'kakuhen' ? 0 : share(t, c)) + (n < 0 ? 0 : (hit * split[n]) / 1000);
      assert.ok(Math.abs(p * 100 - expected[k][c]) < 1e-9, `${k}/${c}`);
    }
    assert.deepEqual(t.cells, L.CONFIG.layout[k], '標準の並び順');
    assert.equal(t.w.reduce((a, b) => a + b), 3600000);
  }
  assert.equal(share(TABLE.normal, 'kakuhen'), 0.17);
  for (const k of KEYS) assert.equal(TABLE[k].cells.includes('kakuhen'), k === 'normal');
  const on = L.newGame(S()), off = L.newGame(S({ kakuhen: false })), at = (mode, stock) => L.continueRate(Object.assign({}, on, { mode, stock }));
  [[L.continueRate(on), 0.42625], [L.continueRate(off), 0.5], [at('kakuhen', 0), 0.53], [at('super', 0), 0.7]].forEach(([a, b]) => near(a, b, 1e-9));
  assert.deepEqual([at('kakuhen', 1), at('kakuhen', 2), at('super', 1)], [1, 1, 1], 'ストックがあれば必ず続く');
});

const SPOT = [0.3, 0.7, 0.95];      // 標準の割合（62.5 / 25 / 12.5）で、確変・逆払い・×0 になる位置
const KAKU = (s) => L.tableOf(s.game).cells.indexOf('kakuhen');
/**「確変?!」に止め、針を帯の上の位置 x で止める */
function branch(s, x) {
  s = L.beginSpin(Object.assign({}, s, { settings: Object.assign({}, s.settings, { vary: false }) }), KAKU(s));      // 演出で割合が変わらないようにする
  return L.commitSpin(s, s.game.pending.id, x);
}
test('「確変?!」：針を止めた位置で、確変・逆払い・×0 に決まり、正しく精算される', () => {
  let r = branch(L.newSave(), SPOT[0]);
  assert.deepEqual([r.outcome.cell, r.outcome.effects, r.save.game.mode, r.save.game.stock, r.save.game.mult, r.save.game.finished], ['kakuhen', ['kakuhenEntry'], 'kakuhen', 1, 2, null]);
  let s = L.newSave();
  r = L.beginSpin(s, L.tableOf(s.game).cells.indexOf('x2')); r = L.commitSpin(r, r.game.pending.id);
  r = branch(r.save, SPOT[1]);
  assert.deepEqual([r.outcome.effects, r.save.game.finished, r.save.records.total], [['reverse'], { result: 'reverse', delta: -200, reward: 0, via: true }, -200]);
  assert.equal(r.save.history[0].via, true);
  r = branch(L.nextGame(r.save), SPOT[2]);
  assert.deepEqual([r.outcome.effects, r.save.game.finished, r.save.records.total, r.save.game.hadKakuhen], [['zero'], { result: 'zero', delta: 0, reward: 0, via: true }, -200, false]);
  // 上限の直前なら、確変になった時点で COMPLETE
  s = L.newSave(); s.game = Object.assign({}, s.game, { chain: 6, mult: 64 });
  r = branch(s, SPOT[0]);
  assert.deepEqual([r.outcome.effects, r.save.game.finished.delta], [['complete'], 12800]);
});

test('「確変?!」：帯の幅と結果がぴったり対応する', () => {
  const split = [625, 250, 125];
  for (const [x, i] of [[-1, 0], [0, 0], [0.6249, 0], [0.6251, 1], [0.8749, 1], [0.8751, 2], [1, 2], [9, 2]]) assert.equal(L.branchAt(split, x), i, `${x}`);
  assert.equal(L.branchAt([990, 0, 10], 0.991), 2, '0% の分岐先は出ない');
  assert.equal(L.branchAt([500, 500, 0], 1), 1);
  assert.equal(L.branchAt([1000, 0, 0], 1), 0);
  const n = [0, 0, 0], N = 100000;
  for (let i = 0; i < N; i++) { const x = L.randomSpot(); assert.ok(x > 0 && x < 1); n[L.branchAt(split, x)]++; }
  n.forEach((x, i) => assert.ok(Math.abs(x / N - split[i] / 1000) < 0.01, `${n}`));
});

test('「確変?!」：針を止めるまで確定せず、再読込しても同じマスから再開する。確定は1度だけ', () => {
  const s0 = L.changeSettings(L.newSave(), { vary: false }), s = L.beginSpin(s0, KAKU(s0)), id = s.game.pending.id;
  assert.equal(L.waitsTap(s.game), true);
  assert.equal(L.waitsTap(L.beginSpin(L.newSave(), 0).game), false, 'ほかのマスでは待たない');
  for (const x of [undefined, null, NaN]) { const r = L.commitSpin(s, id, x); assert.equal(r.outcome, null); assert.equal(r.save, s); }
  const t = L.sanitize(JSON.parse(JSON.stringify(s)));
  assert.deepEqual(t.game.pending, s.game.pending);
  assert.equal(L.waitsTap(t.game), true);
  const r = L.commitSpin(t, id, SPOT[1]);
  assert.equal(r.save.records.total, -100);
  assert.equal(L.commitSpin(r.save, id, SPOT[0]).outcome, null, '二重に精算しない');
});

/* ---- 「確変?!」の演出の抽選 ---- */
const SHOWS = Object.keys(L.CONFIG.shows);
/** 「確変?!」に止まったところから n 回、演出を選んで、狙わずに止めた結果を数える */
function drawShows(split, n) {
  const s = L.newSave(), i = L.tableOf(s.game).cells.indexOf('kakuhen'), base = Object.assign({}, s, { game: Object.assign({}, s.game, { split }) });
  const by = Object.fromEntries(SHOWS.map((k) => [k, [0, 0, 0]])), all = [0, 0, 0];
  for (let c = 0; c < n; c++) {
    const p = L.beginSpin(base, i).game.pending, to = L.branchAt(p.split, L.randomSpot());
    by[p.show][to]++; all[to]++;
  }
  return { by, all: all.map((x) => x / n), of: (k) => by[k].reduce((a, b) => a + b, 0) / n, rate: (k) => by[k][0] / by[k].reduce((a, b) => a + b, 0) };
}

test('演出：標準の割合を100万回計算し、演出ごとの確変率と全体の割合が一致する', () => {
  const r = drawShows([625, 250, 125], 1000000);
  for (const [k, rate, share] of [['panel', 0.5, 0.5625], ['door', 0.69, 0.254], ['croon', 0.902, 0.153], ['notice', 1, 0.031]]) {
    near(r.rate(k), rate, 0.007, k); near(r.of(k), share, 0.003, k);
  }
  assert.equal(r.rate('notice'), 1);
  [0.625, 0.25, 0.125].forEach((p, i) => near(r.all[i], p, 0.003, L.BRANCHES[i]));
});

test('演出：確変40%・逆払い40%・×0 20% に変えても、全体の割合が設定と一致する', () => {
  const r = drawShows([400, 400, 200], 400000);
  [0.4, 0.4, 0.2].forEach((p, i) => near(r.all[i], p, 0.003, L.BRANCHES[i]));
});

test('演出：どんな割合でも、計算上の合計が設定と一致する。0% の分岐は出ない', () => {
  for (const split of [[625, 250, 125], [400, 400, 200], [700, 300, 0], [700, 0, 300], [10, 990, 0], [10, 0, 990], [999, 1, 0], [333, 334, 333]]) {
    const t = L.showTable(split);
    assert.deepEqual(t.map((x) => x.k), SHOWS);
    near(t.reduce((a, x) => a + x.w, 0), 1, 1e-12);
    split.forEach((p, i) => near(t.reduce((a, x) => a + (x.w * x.split[i]) / 1000, 0), p / 1000, 1e-12, `${split}`));
    for (const x of t) {
      near(x.split.reduce((a, b) => a + b, 0), 1000, 1e-9);
      for (const at of [0, 0.25, 0.5, 0.999999999999, 1, 2]) { const i = L.branchAt(x.split, at); assert.ok(i >= 0 && i < 3 && x.split[i] > 0, `${split} ${x.k} ${at}`); }
    }
  }
  const zero = drawShows([700, 0, 300], 20000), rev = drawShows([700, 300, 0], 20000);
  assert.equal(zero.all[1], 0); assert.equal(rev.all[2], 0);
});

test('演出：回転前に保存され、再読込しても変わらず、その割合で結果が決まる', () => {
  const seen = new Set();
  for (let c = 0; c < 400; c++) {
    const s = L.beginSpin(L.newSave(), KAKU(L.newSave())), p = s.game.pending, t = L.sanitize(JSON.parse(JSON.stringify(s)));
    seen.add(p.show);
    assert.deepEqual(t.game.pending, p);
    assert.equal(L.beginSpin(t).game.pending, t.game.pending, '選び直さない');
    const x = L.randomSpot(), r = L.commitSpin(t, p.id, x);
    assert.equal(r.outcome.cell, L.BRANCHES[L.branchAt(p.split, x)]);
    if (p.show === 'notice') assert.equal(r.outcome.cell, 'kakuhen');
  }
  assert.deepEqual([...seen].sort(), SHOWS.slice().sort());
  assert.equal(L.beginSpin(L.newSave(), 0).game.pending.show, undefined, 'ほかのマスには付かない');
});

test('演出：「パネルのみ」は設定の割合のまま。演出のない古い保存データや壊れたデータは、パネルで続ける', () => {
  const s0 = L.changeSettings(L.newSave(), { vary: false }), s = L.beginSpin(s0, KAKU(s0));
  assert.deepEqual(L.showOf(s.game), { show: 'panel', split: [625, 250, 125], plain: true, slip: s.game.pending.slip });
  assert.equal(L.sanitize(JSON.parse(JSON.stringify(s0))).settings.vary, false);
  const { id, index, offset } = s.game.pending;
  for (const bad of [{}, { show: 'none', split: [1000, 0, 0] }, { show: 'croon' }, { show: 'croon', split: [1, 2, 3] }, { show: 'door', split: [1100, -100, 0] }, { show: 'constructor', split: [1000, 0, 0] }, { branch: 1 }]) {
    const o = JSON.parse(JSON.stringify(s)); o.game.pending = Object.assign({ id, index, offset }, bad);
    const t = L.sanitize(o);
    assert.deepEqual(t.game.pending, { id, index, offset });
    assert.deepEqual(L.showOf(t.game), { show: 'panel', split: [625, 250, 125], plain: true, slip: 0 });
    assert.equal(L.commitSpin(t, id, 0.7).outcome.cell, 'reverse');
  }
});

test('演出：種類の設定は、平均点数と分散度の計算を変えない', () => {
  const a = L.analyze(S({})), b = L.analyze(S({ vary: false }));
  assert.deepEqual([a.avg, a.sd, a.plus], [b.avg, b.sd, b.plus]);
  for (const [limit, avg] of [[5, 3.3805], [7, 7.5414], [10, 32.2458]]) near(L.analyze(S({ limit })).avg, avg, 0.001);
});

/* ---- タップしてから止まるまでの「ずれ」 ---- */
const bounce = (s) => { const m = s - 2 * Math.floor(s / 2); return m <= 1 ? m : 2 - m; }, around = (s) => s - Math.floor(s);
const MOVE = { panel: { V: 2.4, pos: bounce }, door: { V: 1.5, pos: bounce }, croon: { V: 0.42, pos: around } };
/** n 回、aim(演出, 確変の区画の中心) の位置でタップする。D は、ずれがないときに aim がそのまま結果になるように 0 とみなす */
function aimed(timing, n, aim, split) {
  const s = L.changeSettings(L.newSave(), { timing }), i = KAKU(s), base = split ? Object.assign({}, s, { game: Object.assign({}, s.game, { split }) }) : s;
  const by = Object.fromEntries(SHOWS.map((k) => [k, [0, 0]])), all = [0, 0];
  for (let c = 0; c < n; c++) {
    const p = L.beginSpin(base, i).game.pending, m = MOVE[p.show];
    const x = m ? m.pos(aim(p.show, p.split[0] / 2000, m.V) + p.slip) : L.randomSpot(), hit = L.branchAt(p.split, x) === 0 ? 1 : 0;
    by[p.show][0]++; by[p.show][1] += hit; all[0]++; all[1] += hit;
  }
  return { all: all[1] / all[0], rate: (k) => by[k][1] / by[k][0] };
}
const gauss = () => Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(6.2831853 * Math.random());

test('ずれ：無作為にタップした100万回で、全体と演出ごとの確変率が変わらない', () => {
  const r = aimed('weak', 1000000, (k) => Math.random() * L.CONFIG.period[k]);
  near(r.all, 0.625, 0.003, '全体');
  for (const [k, rate] of [['panel', 0.5], ['door', 0.69], ['croon', 0.902]]) near(r.rate(k), rate, 0.007, k);
});

test('ずれ：「弱」で確変の中心を狙うと少し有利。「なし」では、どこを狙っても変わらない', () => {
  const weak = aimed('weak', 400000, (k, mid, V) => mid + gauss() * 0.05 * V).all;
  assert.ok(weak > 0.66 && weak < 0.72, `弱 ${weak}`);
  for (const at of [0, 0.25, 0.7, 1.2, 1.9]) near(aimed('none', 300000, () => at).all, 0.625, 0.005, `なし ${at}`);
  near(aimed('none', 300000, (k, mid) => mid).all, 0.625, 0.005, 'なし 中心');
  assert.ok(aimed('strong', 20000, (k, mid) => mid).all === 1, '強 は、いつも同じだけ進む');
});

test('ずれ：回転前に保存し、再読込しても変わらない。古い保存データは 0、壊れた値は捨てる', () => {
  const s0 = L.newSave();
  assert.equal(s0.settings.timing, 'weak');
  for (const [timing, r] of Object.entries(L.CONFIG.timing)) {
    const s1 = L.changeSettings(s0, { timing }), seen = {};
    for (let c = 0; c < 3000; c++) { const p = L.beginSpin(s1, KAKU(s1)).game.pending, w = ((L.CONFIG.period[p.show] || 0) * r) / 2; assert.ok(Math.abs(p.slip) <= w, `${timing} ${p.slip}`); seen[p.show] = Math.max(seen[p.show] || 0, Math.abs(p.slip)); if (c < 50) assert.deepEqual(L.sanitize(JSON.parse(JSON.stringify(L.beginSpin(s1, KAKU(s1))))).settings.timing, timing); }
    if (r) assert.ok(seen.panel > 0.95 * r, `${seen.panel}`);
  }
  const s = L.beginSpin(s0, KAKU(s0)), t = L.changeSettings(s, { timing: 'strong' });
  assert.deepEqual([t.settings.timing, t.game.pending], ['strong', s.game.pending], '変更は次のスピンから');
  assert.deepEqual(L.sanitize(JSON.parse(JSON.stringify(s))).game.pending, s.game.pending);
  const old = JSON.parse(JSON.stringify(s)); delete old.game.pending.slip;
  assert.deepEqual([L.showOf(L.sanitize(old).game).slip, L.sanitize(old).game.pending.show], [0, s.game.pending.show]);
  old.game.pending.slip = 'x'; assert.equal(L.sanitize(old).game.pending.show, undefined);
  assert.equal(L.changeSettings(s0, { timing: 'toString' }).settings.timing, 'weak');
});

test('記録：演出ごとの回数と確変に入った回数を数え、履歴にも残す。古いデータは 0 回、リセットで消える', () => {
  const zero = { panel: [0, 0], door: [0, 0], croon: [0, 0], notice: [0, 0] };
  let s = L.newSave(); assert.deepEqual(s.records.shows, zero);
  const put = (save, show, split, x) => { const b = L.beginSpin(save, KAKU(save)); b.game.pending = Object.assign({}, b.game.pending, { show, split, slip: 0 }); const r = L.commitSpin(b, b.game.pending.id, x); assert.equal(L.commitSpin(r.save, b.game.pending.id, x).outcome, null); return r.save; };
  s = put(s, 'croon', [900, 60, 40], 0.1);
  assert.deepEqual([s.records.shows.croon, s.game.shows, s.history.length], [[1, 1], ['croon'], 0]);
  s = Object.assign({}, s, { game: Object.assign({}, s.game, { mode: 'normal', stock: 0, stage: null }) });
  s = put(s, 'panel', [500, 300, 200], 0.99);
  assert.deepEqual([s.records.shows, s.history[0].shows, s.records.games], [Object.assign({}, zero, { croon: [1, 1], panel: [1, 0] }), ['croon', 'panel'], 1]);
  assert.deepEqual(L.sanitize(JSON.parse(JSON.stringify(s))), s);
  const old = JSON.parse(JSON.stringify(s)); delete old.records.shows; delete old.history[0].shows; delete old.game.shows;
  const t = L.sanitize(old); assert.deepEqual([t.records.shows, t.records.games, t.history.length, t.game.shows], [zero, 1, 1, []]);
  old.records.shows = { panel: [1, 5], door: 'x', croon: [3, 2], toString: [1, 1] }; old.history[0].shows = ['croon', '<b>', 3];
  assert.deepEqual([L.sanitize(old).records.shows, L.sanitize(old).history[0].shows], [Object.assign({}, zero, { croon: [3, 2] }), ['croon']]);
  assert.deepEqual(L.resetRecords(s).records.shows, zero);
});

test('「確変?!」：分岐の割合を変えられ、平均・継続率・盤面に反映される', () => {
  let s = L.editSplit(L.newSave(), 'reverse', 40).save;
  assert.deepEqual([s.settings.split, s.game.split], [{ reverse: 400, zero: 125 }, [475, 400, 125]]);
  checkChain(s, '分岐 40%');
  assert.ok(L.analyze(s.settings).avg < L.analyze(L.newSave().settings).avg);
  near(L.continueRate(s.game), 0.32 + 0.17 * 0.475, 1e-12);
  assert.equal(L.editSplit(s, 'zero', 59.1).error, 'split');
  assert.equal(L.editSplit(s, 'zero', -1).error, 'split');
  assert.equal(L.editSplit(s, 'zero', NaN).error, 'split');
  s = L.editSplit(s, 'zero', 59).save; checkChain(s, '確変1%');
  // 平均点数を指定しているときは、割合を変えても平均を保つ
  s = L.editSplit(L.changeSettings(L.newSave(), { avg: 5 }), 'reverse', 10).save;
  near(L.analyze(s.settings).avg, 5, 0.005); checkChain(s, '平均5');
  assert.deepEqual(L.sanitize(JSON.parse(JSON.stringify(s))).settings, s.settings);
  assert.deepEqual(L.changeSettings(s, { items: null, avg: null }).settings.split, { reverse: 250, zero: 125 }, '標準に戻す');
  // 逆払いも×0も 0% なら必ず確変で、分岐の演出は出さない
  s = L.editSplit(L.editSplit(L.newSave(), 'reverse', 0).save, 'zero', 0).save;
  const sure = L.beginSpin(s, KAKU(s));
  assert.equal(L.waitsTap(sure.game), false);
  assert.deepEqual(L.commitSpin(sure, sure.game.pending.id).outcome.effects, ['kakuhenEntry']);
  assert.equal(L.editSplit(L.beginSpin(s, 0), 'zero', 5).error, 'locked');
});

test('確変中の盤面に「確変?!」があった頃の保存データを引き継ぐ', () => {
  const raw = () => { const o = JSON.parse(JSON.stringify(L.newSave())); for (const k of ['stock', 'stage', 'cut']) delete o.game[k]; o.game.left = 0; delete o.settings.rev; return o; };
  const old = { cells: ['x2', 'stop', 'kakuhen', 'x2', 'zero', 'x2', 'kakuhen', 'reverse', 'x2', 'super'], w: [450000, 360000, 360000, 450000, 90000, 450000, 360000, 180000, 450000, 450000] };
  // 途中のゲームは、そのマスを ×2 にして続ける。回転前に決めていた分岐先は使わない。次からは、新しい盤のステージになる
  const o = raw();
  Object.assign(o.game, { mode: 'kakuhen', left: 2, chain: 2, mult: 4, pending: { id: 'p', index: 2, offset: 0.1, branch: { index: 1, offset: 0 } } });
  o.game.table.kakuhen = JSON.parse(JSON.stringify(old));
  const t = L.sanitize(o);
  assert.deepEqual([t.game.chain, t.game.pending, t.game.table.kakuhen.w], [2, { id: 'p', index: 2, offset: 0.1 }, old.w]);
  const r = L.commitSpin(t, 'p');
  assert.deepEqual([r.outcome.cell, r.save.game.mult, r.save.game.stock, r.save.game.table.kakuhen], ['x2', 8, 1, TABLE.kakuhen]);
  assert.equal(L.editChain(L.newSave(), 'kakuhen', { type: 'add', k: 'kakuhen' }).error, 'range');
});

/* ---- 確変ステージ ---- */
/** ステージになる前の版の保存データを作る */
const WAS = { kakuhen: { cells: ['x2', 'stop', 'x2', 'super', 'x2', 'zero', 'x2', 'reverse', 'x2'], w: [450000, 360000, 450000, 450000, 450000, 180000, 450000, 360000, 450000] }, super: { cells: ['x2', 'x2', 'x2', 'x2', 'x2', 'x2', 'x2', 'stop'], w: Array(8).fill(450000) },
  normal: { cells: ['x2', 'stop', 'kakuhen', 'x2', 'zero', 'stop', 'kakuhen', 'x2', 'reverse', 'stop'], w: [450000, 420000, 360000, 450000, 90000, 420000, 360000, 450000, 180000, 420000] } };
function before(game, settings) {
  const o = JSON.parse(JSON.stringify(L.newSave()));
  delete o.settings.rev; delete o.notice; Object.assign(o.settings, settings);
  for (const k of ['stock', 'stage', 'cut']) delete o.game[k];
  Object.assign(o.game, { left: 0, table: JSON.parse(JSON.stringify(WAS)) }, game);
  return o;
}
const go = (s, k, spot) => { const i = L.tableOf(s.game).cells.indexOf(k); assert.ok(i >= 0, k); const a = L.beginSpin(s, i), r = L.commitSpin(a, a.game.pending.id, spot); assert.deepEqual(L.sanitize(JSON.parse(JSON.stringify(r.save))), r.save, `${k} のあとの再読込`); go.out = r.outcome; return r.save; };

test('確変ステージ：ストック1個で始まり、STOP はストックを使って続く。ストックがないときの STOP で終わる', () => {
  let s = go(L.newSave(), 'kakuhen', 0.1);
  assert.deepEqual([s.game.mode, s.game.stock, s.game.mult, s.game.chain, s.game.stage], ['kakuhen', 1, 2, 1, { chain: 0, mult: 1 }]);
  s = go(s, 'stop');
  assert.deepEqual([go.out.effects, go.out.as, s.game.stock, s.game.mult, s.game.chain, s.game.finished], [['revival', 'noStock'], 'saved', 0, 2, 1, null]);
  s = go(s, 'revive'); assert.deepEqual([go.out.effects, s.game.stock, s.game.chain, s.game.mult], [['stockUp'], 1, 1, 2]);
  s = go(s, 'revive'); assert.deepEqual([s.game.stock, s.game.chain], [2, 1]);
  s = go(s, 'revive'); assert.deepEqual([go.out.effects, go.out.as, s.game.stock, s.game.chain, s.game.mult], [['chain'], 'revive2', 2, 2, 4], '2個のときは ×2 と同じ');
  s = go(s, 'super'); assert.deepEqual([go.out.effects, s.game.mode, s.game.stock, s.game.chain, s.game.mult], [['superEntry'], 'super', 2, 3, 8], 'ストックは2個まで');
  s = go(s, 'stop'); assert.deepEqual([go.out.effects, s.game.stock], [['revival'], 1]);
  s = go(s, 'double'); assert.deepEqual([go.out.effects, s.game.chain, s.game.mult], [['double'], 5, 32]);
  s = go(go(s, 'x2'), 'stop');
  assert.deepEqual([s.game.chain, s.game.stock], [6, 0]);
  const done = go(s, 'stop'), stage = { n: 6, from: 1, to: 64, super: true };
  assert.deepEqual([go.out.effects, done.game.finished, done.history[0].stage, done.records.stage], [['stageEnd', 'stop'], { result: 'stop', delta: 6400, reward: 0, stage }, stage, 6]);
  assert.deepEqual(done.game.steps, ['kakuhen', 'saved', 'revive', 'revive', 'revive2', 'super', 'saved', 'double', 'x2', 'saved', 'stop']);
  // ダブル：上限まで残り1回なら ×2・1回分。残り2回なら、そのまま上限に届く
  s = go(s, 'double'); assert.deepEqual([go.out.effects, go.out.as, s.game.finished.delta, s.game.chain, s.game.finished.stage.n], [['complete'], 'double2', 12800, 7, 7]);
  s = L.newSave(); s.game = Object.assign({}, s.game, { mode: 'super', stock: 1, stage: { chain: 0, mult: 1 }, chain: 5, mult: 32, hadSuper: true });
  s = go(s, 'double'); assert.deepEqual([go.out.effects, go.out.as, s.game.finished.delta], [['complete'], null, 12800]);
});

test('確変ステージ：逆払いは、ストックがあれば1個使って防ぐ。ないときは、倍率の分を失って終わる', () => {
  const at = (mode, stock, set) => { const s = L.changeSettings(L.newSave(), set || {}); s.game = Object.assign({}, s.game, { mode, stock, stage: { chain: 0, mult: 1 }, chain: 3, mult: 8, hadKakuhen: true, hadSuper: mode === 'super' }); return s; };
  for (const mode of ['kakuhen', 'super']) {
    let s = go(at(mode, 2), 'reverse');
    assert.deepEqual([go.out.effects, go.out.as, go.out.cell, s.game.mode, s.game.stock, s.game.mult, s.game.chain, s.game.finished], [['revival'], 'savedRev', 'reverse', mode, 1, 8, 3, null]);
    s = go(s, 'reverse'); assert.deepEqual([go.out.effects, s.game.stock], [['revival', 'noStock'], 0]);
    s = go(s, 'reverse');
    const stage = { n: 3, from: 1, to: 8, super: mode === 'super' };
    assert.deepEqual([go.out.effects, s.game.finished, s.history[0].stage, s.records.stage, s.records.total, s.game.steps], [['reverse'], { result: 'reverse', delta: -800, reward: 0, stage }, stage, 3, -800, ['savedRev', 'savedRev', 'reverse']]);
  }
  // 報酬を賭けているときは、報酬の分も支払う
  assert.deepEqual(['keep', 'bet'].map((hold) => go(at('kakuhen', 0, { bonus: 500, hold }), 'reverse').game.finished.reward), [500, -500]);
});

test('確変ステージ：×0は置けない。逆払いで終わるのは、ストックがないときだけ', () => {
  for (const key of ['kakuhen', 'super']) for (const k of ['zero', 'kakuhen']) assert.ok(!L.canUse(key, k) && L.editChain(L.newSave(), key, { type: 'add', k }).error === 'range');
  assert.ok(L.canUse('kakuhen', 'double') && L.canUse('super', 'revive') && !L.canUse('super', 'super') && !L.canUse('normal', 'double'));
  // 逆払いは、消すことも、もう一度足すこともできる
  for (const key of ['kakuhen', 'super']) { const a = editC(L.newSave(), key, { type: 'remove', k: 'reverse' }); assert.ok(!a.game.table[key].cells.includes('reverse')); checkChain(a, `${key} 逆払いを消す`); const b = editC(a, key, { type: 'add', k: 'reverse' }); assert.ok(share(b.game.table[key], 'reverse') > 0.005); checkChain(b, `${key} 逆払いを足す`); }
  let entered = 0, lost = 0;
  for (let n = 0; n < 30000; n++) {
    let s = L.newSave(), stock = 0; const m = n % 3;
    if (m) { s = L.beginSpin(s, KAKU(s)); s = L.commitSpin(s, s.game.pending.id, 0).save; }
    while (!s.game.finished) {
      stock = s.game.stock;
      s = L.beginSpin(s); s = L.commitSpin(s, s.game.pending.id, L.waitsTap(s.game) ? L.randomSpot() : undefined).save;
      assert.ok(s.game.stock >= 0 && s.game.stock <= 2 && s.game.chain <= 7 && (s.game.mode !== 'normal' || s.game.stock === 0));
    }
    const f = s.game.finished;
    if (!f.stage) continue;
    entered++; if (f.result === 'reverse') lost++;
    assert.ok(['stop', 'complete', 'reverse'].includes(f.result) && f.stage.n >= 1 && f.stage.to >= 2 * f.stage.from);
    assert.ok(f.result === 'reverse' ? f.delta === -s.game.base * s.game.mult && stock === 0 : f.delta > 0);
    if (f.result === 'stop') assert.equal(stock, 0);
  }
  assert.ok(entered > 20000); near(lost / entered, 0.0765, 0.008, '逆払いで終わる割合');
});

test('確変ステージ：平均・標準偏差・確率と、途中の平均が、別の方法で求めた値と一致する', () => {
  for (const [limit, avg, sd, plus, kakuhen, complete, e] of [[5, 3.3805, 8.2224, 75.02, 15.57, 6.66, 0.01], [7, 7.5414, 26.6015, 74.72, 15.62, 4.27, 0.01], [10, 32.2458, 166.9363, 74.55, 15.62, 2.6, 0.1]]) {
    const a = L.analyze(S({ limit }));
    near(a.avg, avg, 0.001); near(a.sd, sd, e / 10); near(a.plus * 100, plus, 0.1); near(a.kakuhen * 100, kakuhen, 0.01); near(a.complete * 100, complete, 0.01);
  }
  near(L.analyze(S()).minus * 100, 16.272, 0.01);
  const g = L.newGame(S()), at = (chain, mode, stock) => L.outlook(Object.assign({}, g, { chain, mode, stock }));
  near(at(1, 'kakuhen', 1), 19.1522, 0.001); near(at(3, 'kakuhen', 0), 4.0136, 0.001); near(at(2, 'super', 2), 24.6407, 0.001);
  for (const [spread, sd] of [[0, 24.968], [100, 32.624]]) { const a = L.analyze(L.changeSettings(L.newSave(), { spread }).settings); near(a.avg, 7.5414, 0.001); near(a.sd, sd, 0.005, `分散度${spread}`); }
  // 「確変なし」は、前の版のまま
  for (const [limit, avg, sd] of [[5, 2.25, 4.7103], [7, 2.75, 7.9922], [10, 3.5, 16.5]]) near(L.analyze(S({ limit, kakuhen: false })).avg, avg, 1e-9);
});

test('確変ステージ：前の版の途中のゲームを、ストック1個と新しい盤で引き継ぐ', () => {
  const steps = (...x) => ({ steps: x, chain: x.length, mult: 2 ** x.length });
  // 次のスピンを待っていた
  for (const mode of ['kakuhen', 'super']) {
    const s = L.sanitize(before(Object.assign({ mode, left: mode === 'super' ? 0 : 1, hadKakuhen: true }, steps('x2', 'kakuhen', 'x2'))));
    assert.deepEqual([s.game.mode, s.game.stock, s.game.chain, s.game.mult, s.game.stage, s.game.table[mode], s.game.table.normal], [mode, 1, 3, 8, { chain: 1, mult: 2 }, TABLE[mode], WAS.normal]);
    assert.deepEqual(L.sanitize(JSON.parse(JSON.stringify(s))), s);
    assert.equal(go(go(s, 'stop'), 'stop').game.finished.delta, 800);
  }
  // 記録がなければ、確変に入ったときの ×2 から数える
  assert.deepEqual(L.sanitize(before({ mode: 'kakuhen', left: 3, chain: 2, mult: 4, steps: [] })).game.stage, { chain: 1, mult: 2 });
  // 回転中：保存済みの結果のまま決まる。続いたら、次のスピンから新しい盤
  const spin = (k) => { const s = L.sanitize(before(Object.assign({ mode: 'kakuhen', left: 1, pending: { id: 'p', index: WAS.kakuhen.cells.indexOf(k), offset: 0.1, omen: null } }, steps('kakuhen', 'x2')))); assert.deepEqual(L.sanitize(JSON.parse(JSON.stringify(s))), s); assert.deepEqual(L.tableOf(s.game), WAS.kakuhen); return L.commitSpin(s, 'p').save.game; };
  assert.deepEqual([spin('stop').finished.delta, spin('reverse').finished.delta, spin('zero').finished.delta], [400, -400, 0]);
  for (const [k, mode] of [['x2', 'kakuhen'], ['super', 'super']]) { const g = spin(k); assert.deepEqual([g.mode, g.stock, g.chain, g.mult, g.table.kakuhen, g.table.super, !!g.old], [mode, 1, 3, 8, TABLE.kakuhen, TABLE.super, false]); assert.ok(Math.abs(L.pointerAt(g.rotation, L.tableOf(g).w).gap) > 0.1); }
  // 通常の回転中は、盤も結果もそのまま。確変に入ったら新しい盤
  let s = L.sanitize(before({ pending: { id: 'p', index: 2, offset: 0 } }));
  assert.deepEqual([L.tableOf(s.game), s.game.pending.index], [WAS.normal, 2]);
  s = L.commitSpin(s, 'p', 0).save; assert.deepEqual([s.game.stock, L.tableOf(s.game)], [1, TABLE.kakuhen]);
  // 終わったあとと、始める前
  s = L.sanitize(before(Object.assign({ mode: 'kakuhen', left: 1, finished: { result: 'stop', delta: 400, reward: 0 } }, steps('kakuhen', 'x2'))));
  assert.deepEqual([s.game.finished.delta, L.tableOf(s.game), L.nextGame(s).game.table.kakuhen], [400, WAS.kakuhen, TABLE.kakuhen]);
  assert.deepEqual(L.sanitize(before({})).game.table, L.newSave().game.table);
  assert.deepEqual(L.sanitize(before({ kakuhen: false, table: { noKakuhen: TABLE.noKakuhen } }, { kakuhen: false })).game.table, { noKakuhen: TABLE.noKakuhen });
});

test('確変ステージ：編集済みの盤は、確変と超確変だけを標準に戻して1回知らせる。通常の盤は残す', () => {
  const list = (o) => Object.keys(o).map((k) => ({ k, p: o[k] })), normal = list({ stop: 300, x2: 400, x3: 50, kakuhen: 150, reverse: 100 });
  const s = L.sanitize(before({}, { items: { normal, kakuhen: list({ stop: 100, x2: 900 }), super: list({ stop: 200, x2: 750, zero: 50 }) }, pins: { super: [{ k: 'stop', p: 200 }], normal: [{ k: 'x3', p: 50 }] } }));
  assert.deepEqual([s.notice, s.settings.items, s.settings.pins, s.settings.rev], ['stage', { normal }, { normal: [{ k: 'x3', p: 50 }] }, 2]);
  assert.deepEqual([s.game.table.kakuhen, s.game.table.super, L.sanitize(JSON.parse(JSON.stringify(s))).notice], [TABLE.kakuhen, TABLE.super, 'stage']);
  assert.equal(L.sanitize(JSON.parse(JSON.stringify(L.readNotice(s)))).notice, null, '見たら、もう出さない');
  assert.equal(L.sanitize(before({}, { items: { normal } })).notice, null, '通常の盤だけなら知らせない');
  // 出現率を固定していただけの通常の盤も、前の標準のまま残す
  const t = L.sanitize(before({}, { pins: { normal: [{ k: 'kakuhen', p: 200 }] } }));
  near(share(t.game.table.normal, 'stop'), 0.35, 1e-6); assert.equal(share(t.game.table.normal, 'kakuhen'), 0.2);
  // 新しい版で編集したものは残る。名前を付けて保存した前の版の設定も、同じように直す
  const e = editC(editC(L.newSave(), 'kakuhen', { type: 'remove', k: 'revive' }), 'super', { type: 'add', k: 'x3' });
  assert.deepEqual(L.sanitize(JSON.parse(JSON.stringify(e))).settings, e.settings); checkChain(e, '編集');
  const p = before({}); p.presets = { chain: [{ name: 'あ', s: { base: 200, limit: 5, kakuhen: true, avg: 6, items: { kakuhen: list({ stop: 100, x2: 900 }), normal } } }] };
  const q = L.loadPreset(L.sanitize(p), 'chain', 0);
  assert.deepEqual([q.settings.items, q.settings.base], [{ normal }, 200]); near(L.analyze(q.settings).avg, 6, 0.01);
});

test('「確変?!」：分岐を追加する前の保存データは、途中のゲームなら必ず確変のまま続けられる', () => {
  const strip = (s) => { const o = JSON.parse(JSON.stringify(s)); delete o.settings.split; delete o.game.split; return o; };
  const at = L.newSave().game.table.normal.cells.indexOf('kakuhen');
  const t = L.sanitize(strip(L.beginSpin(L.newSave(), at)));
  assert.deepEqual([t.game.split, L.waitsTap(t.game), t.settings.split], [[1000, 0, 0], false, { reverse: 250, zero: 125 }]);
  assert.deepEqual(L.commitSpin(t, t.game.pending.id).outcome.effects, ['kakuhenEntry']);
  assert.deepEqual(L.nextGame(Object.assign({}, t, { game: Object.assign({}, t.game, { pending: null, finished: { result: 'stop', delta: 0 } }) })).game.split, [625, 250, 125]);
  assert.deepEqual(L.sanitize(strip(L.newSave())).game.split, [625, 250, 125], 'まだ始めていなければ新しい盤面');
});

for (const k of KEYS) {
  test(`100万回の抽選が理論値の±0.3ポイント以内: ${k}`, () => {
    const t = TABLE[k], N = 1e6, slots = new Array(t.w.length).fill(0);
    for (let i = 0; i < N; i++) slots[L.drawIndex(t.w)]++;
    slots.forEach((n, i) => assert.ok(Math.abs(n / N - t.w[i] / 3600000) <= 0.003, `${k}/${i}`));
    for (const c of new Set(t.cells)) {
      const n = slots.reduce((a, x, i) => a + (t.cells[i] === c ? x : 0), 0);
      assert.ok(Math.abs(n / N - share(t, c)) <= 0.003, `${k}/${c}: ${n / N}`);
    }
  });
}

test('全配分・全マスで、停止角度が指すマスと結果が一致する', () => {
  const edge = 0.5 - L.CONFIG.stopMargin;
  for (const k of KEYS) {
    const { w } = TABLE[k];
    for (let i = 0; i < w.length; i++) {
      const offsets = [-edge, 0, edge];
      for (let j = 0; j < 200; j++) offsets.push(L.randomOffset());
      for (const off of offsets) {
        assert.ok(Math.abs(off) <= edge && edge < 0.5, '境界線上に止まる');
        assert.equal(L.indexAt(L.stopAngle(i, off, w), w), i);
        for (const start of [0, 17.3, 359.99]) {
          const end = L.spinEnd(start, i, off, w, 5);
          assert.equal(L.indexAt(end, w), i);
          assert.ok(end - start >= 1800 - 1e-6 && end - start < 2160 + 1e-6);
        }
      }
    }
  }
});

test('回転は逆戻りせず、最後の1秒で減速が強まる', () => {
  const T = 4, h = 0.01;
  let prev = 0;
  for (let t = h; t <= T + 1e-9; t += h) {
    const v = L.spinEase(t, T);
    assert.ok(v >= prev);
    prev = v;
  }
  assert.equal(L.spinEase(0, T), 0);
  assert.equal(L.spinEase(T, T), 1);
  const vel = (t) => (L.spinEase(t + h, T) - L.spinEase(t - h, T)) / (2 * h);
  const decel = (t) => (vel(t - h) - vel(t + h)) / (2 * h);
  assert.ok(decel(3.1) > decel(2.8) * 1.4);
  assert.ok(vel(3.98) < vel(0.3) * 0.01);
});

test('獲得額の計算例', () => {
  assert.equal(play(['x2', 'x2', 'stop']).g.finished.delta, 400);
  assert.equal(play(['x2', 'x2', 'x2', 'reverse']).g.finished.delta, -800);
  assert.equal(play(['kakuhen', 'x2', 'stop', 'stop']).g.finished.delta, 400);
  assert.equal(play(['stop']).g.finished.delta, 100);
  assert.equal(play(['reverse']).g.finished.delta, -100);
});

test('×0（帳消し）は、それまでの獲得予定を0にして終了する。負けにもプラスにも数えない', () => {
  for (const cells of [['zero'], ['x2', 'x2', 'zero']]) {
    const { g, out } = play(cells);
    assert.deepEqual([g.finished, out.effects], [{ result: 'zero', delta: 0, reward: 0 }, ['zero']]);
  }
  let s = L.newSave();
  for (const c of ['x2', 'zero']) { s = L.beginSpin(s, L.tableOf(s.game).cells.indexOf(c)); s = L.commitSpin(s, s.game.pending.id).save; }
  assert.deepEqual(s.records, { total: 0, best: 1, top: 0, games: 1, plus: 0, sum: 0, all: [1, 0], stage: 0, shows: { panel: [0, 0], door: [0, 0], croon: [0, 0], notice: [0, 0] } });
  assert.deepEqual([s.history[0].result, s.history[0].mult, s.history[0].delta], ['zero', 2, 0]);
  const re = L.sanitize(JSON.parse(JSON.stringify(s)));
  assert.deepEqual([re.history, re.game], [s.history, s.game]);
});

test('上限到達で自動確定し、COMPLETE演出だけが選ばれる', () => {
  for (const [limit, mult] of [[5, 32], [7, 128], [10, 1024]]) {
    const { g, out } = play(Array(limit).fill('x2'), { limit });
    assert.deepEqual(g.finished, { result: 'complete', delta: 100 * mult, reward: 0 });
    assert.equal(g.chain, limit);
    assert.deepEqual(out.effects, ['complete']);
  }
  const pre = Array(4).fill('x2');
  assert.deepEqual(play([...pre, 'kakuhen'], { limit: 5 }).out.effects, ['complete']);
  assert.deepEqual(play(['kakuhen', 'x2', 'x2', 'x2', 'super'], { limit: 5 }).out.effects, ['complete']);
});

test('連チャン突入は、最初の連チャンが黄のときだけ', () => {
  assert.deepEqual(play(['x2']).out.effects, ['chainEntry']);
  assert.deepEqual(play(['kakuhen']).out.effects, ['kakuhenEntry']);
  assert.deepEqual(play(['kakuhen', 'x2']).out.effects, ['chain']);
  assert.deepEqual(play(['x2', 'kakuhen']).out.effects, ['kakuhenEntry']);
});

test('全分岐の平均獲得額が仕様の表と一致', () => {
  const table = [[5, 3.3805, 2.25], [7, 7.5414, 2.75], [10, 32.2458, 3.5]];
  for (const [limit, on, off] of table) {
    const a = L.expectedValue({ limit, kakuhen: true }), b = L.expectedValue({ limit, kakuhen: false });
    assert.ok(Math.abs(a - on) <= 0.001, `上限${limit} 確変あり: ${a}`);
    assert.ok(Math.abs(b - off) <= 0.001, `上限${limit} 確変なし: ${b}`);
  }
});

test('二重抽選・二重加算が起きず、再読込しても同じ結果になる', () => {
  let save = L.beginSpin(L.newSave(), 1); // 1 = 緑
  assert.equal(L.beginSpin(save, 7), save, '抽選済みなら抽選し直さない');
  const reloaded = L.sanitize(JSON.parse(JSON.stringify(save)));
  assert.deepEqual(reloaded.game, save.game);

  const id = save.game.pending.id;
  const first = L.commitSpin(reloaded, id);
  assert.equal(first.save.records.total, 100);
  assert.equal(first.save.history.length, 1);
  assert.equal(L.indexAt(first.save.game.rotation, TABLE.normal.w), 1);
  const second = L.commitSpin(first.save, id);
  assert.equal(second.outcome, null);
  assert.equal(second.save, first.save);
  assert.equal(L.beginSpin(first.save), first.save, '終了したゲームは回せない');

  save = L.nextGame(first.save);
  assert.deepEqual([save.game.mode, save.game.chain, save.game.mult], ['normal', 0, 1]);
  assert.equal(save.records.total, 100);
});

test('ゲーム途中は基準ポイント・上限・確変設定を変えられない', () => {
  let s = L.changeSettings(L.newSave(), { base: 250, limit: 10, kakuhen: false });
  assert.deepEqual([s.game.base, s.game.limit, s.game.kakuhen], [250, 10, false]);
  s = L.beginSpin(s, 0);
  const locked = L.changeSettings(s, { base: 1, limit: 5, kakuhen: true, volume: 0 });
  assert.deepEqual([locked.settings.base, locked.settings.limit, locked.settings.kakuhen], [250, 10, false]);
  assert.equal(locked.settings.volume, 0);
  assert.equal(locked.game, s.game);
});

test('履歴は直近20件、壊れた保存データは初期化される', () => {
  let s = L.newSave();
  for (let i = 0; i < 25; i++) {
    s = L.beginSpin(s, L.tableOf(s.game).cells.indexOf(i % 2 ? 'stop' : 'reverse'));
    s = L.nextGame(L.commitSpin(s, s.game.pending.id).save);
  }
  assert.equal(s.history.length, 20);
  assert.equal(s.records.total, 12 * 100 - 13 * 100);
  for (const bad of [null, 1, {}, { v: 1, game: { id: 'x' }, history: 'a' }, { v: 1, settings: { base: 'NaN', limit: 99 } }]) {
    const r = L.sanitize(bad);
    assert.equal(r.settings.limit, 7);
    assert.equal(r.game.chain, 0);
  }
});

/* ---------------- 平均点数と分散度の調整・項目の編集 ---------------- */
const SPREADS = [0, 20, 50, 80, 100], near = (a, b, e, m) => assert.ok(Math.abs(a - b) <= e, `${m || ''} ${a} != ${b}`);
/** 盤面・成績・保存がそろっていることを確かめる */
function checkChain(s, name) {
  const t = s.game.table, a = L.analyze(s.settings);
  near(L.expectedValue(s.settings), a.avg, 1e-5 * (1 + Math.abs(a.avg)) + 1e-7 * a.sd, `${name}: 全分岐の計算と一致`);
  for (const key in t) {
    const { cells, w } = t[key], odds = a.odds[key];
    assert.equal(w.reduce((x, y) => x + y), 3600000, name);
    assert.ok(w.every((x) => Number.isInteger(x) && x > 0), name);
    assert.deepEqual([...new Set(cells)].sort(), odds.map((x) => x.k).sort(), name);
    for (const x of odds) {
      near(share(t[key], x.k), x.p, 2e-6, `${name}: ${key}/${x.k}`);
      assert.ok(x.p >= 0.005 - 1e-9, `${name}: ${key}/${x.k} ${x.p}`);
    }
    for (const x of (s.settings.pins[key] || [])) assert.equal(share(t[key], x.k), x.p / 1000, `${name}: 固定した出現率`);
  }
  const re = L.sanitize(JSON.parse(JSON.stringify(s)));
  assert.deepEqual([re.settings, re.game], [s.settings, s.game], `${name}: 再読込`);
}
const editC = (s, key, op) => { const r = L.editChain(s, key, op); assert.equal(r.error, null, JSON.stringify(op)); return r.save; };
const pOf = (s, key, k) => L.analyze(s.settings).odds[key].find((x) => x.k === k).p;

for (const limit of [5, 7, 10]) {
  test(`指定した平均点数になり、平均を保って分散度を上げると分散が増える: 上限${limit}`, () => {
    for (const kakuhen of [true, false]) for (const avg of [0.5, 2, 5, 8, 12]) {
      let prevSd = 0;
      for (const spread of SPREADS) {
        const s = L.changeSettings(L.newSave(), { limit, kakuhen, avg, spread });
        const a = L.analyze(s.settings);
        near(a.avg, avg, 0.001 * avg, `分散度${spread}`);
        assert.ok(a.sd > prevSd, `平均${avg} 分散度${spread}: ${a.sd} <= ${prevSd}`);
        prevSd = a.sd;
        checkChain(s, `${limit}/${avg}/${spread}`);
      }
    }
  });
}

test('項目を固定すると、分散度と平均点数を動かしてもその出現率は変わらず、残りだけが動く', () => {
  let s = editC(L.newSave(), 'normal', { type: 'pin', k: 'kakuhen', on: true });
  s = editC(s, 'normal', { type: 'chance', k: 'zero', percent: 8 });
  s = editC(s, 'kakuhen', { type: 'pin', k: 'super', on: true });
  const avg = L.analyze(s.settings).avg;
  let prev = 0;
  for (const spread of SPREADS) {
    const t = L.changeSettings(s, { spread }), a = L.analyze(t.settings);
    assert.deepEqual([pOf(t, 'normal', 'kakuhen'), pOf(t, 'normal', 'zero'), pOf(t, 'kakuhen', 'super')], [0.17, 0.08, 0.08]);
    near(a.avg, avg, 1e-3 * avg);
    assert.ok(a.sd > prev); prev = a.sd;
    checkChain(t, `固定 ${spread}`);
  }
  s = L.changeSettings(s, { avg: 3 });
  assert.equal(pOf(s, 'normal', 'kakuhen'), 0.17); near(L.analyze(s.settings).avg, 3, 0.003);
  // 固定する・外すだけでは、ほかの項目はほとんど動かない
  const before = L.analyze(L.changeSettings(s, { spread: 80 }).settings).odds.normal;
  s = editC(L.changeSettings(s, { spread: 80 }), 'normal', { type: 'pin', k: 'stop', on: true });
  L.analyze(s.settings).odds.normal.forEach((x, i) => near(x.p, before[i].p, 0.003, x.k));
  // すべて固定すると、動かせるものがなくなる
  for (const key of ['normal', 'kakuhen', 'super']) for (const x of L.analyze(s.settings).odds[key]) s = editC(s, key, { type: 'pin', k: x.k, on: true });
  checkChain(s, 'すべて固定');
  assert.equal(L.analyze(s.settings).spreadWorks, false);
});

test('項目の追加・削除・倍率の変更ができ、倍率は計算にも盤面にも反映される', () => {
  let s = editC(L.newSave(), 'normal', { type: 'add', k: 'x5' }); checkChain(s, '追加');
  near(pOf(s, 'normal', 'x5'), 0.05, 1e-9);
  s = editC(s, 'normal', { type: 'mult', k: 'x5', to: 3 }); checkChain(s, '倍率');
  s = editC(s, 'normal', { type: 'remove', k: 'zero' }); checkChain(s, '削除');
  s = editC(s, 'super', { type: 'add', k: 'x4' }); checkChain(s, '超確変に×4');
  const spin = (c) => { s = L.beginSpin(s, L.tableOf(s.game).cells.indexOf(c)); s = L.commitSpin(s, s.game.pending.id).save; };
  spin('x3'); spin('x2'); spin('x3');
  assert.deepEqual([s.game.mult, s.game.chain], [18, 3]);
  assert.deepEqual(L.sanitize(JSON.parse(JSON.stringify(s))).game, s.game, '2の累乗でない倍率でも再読込できる');
  assert.equal(L.editChain(s, 'normal', { type: 'remove', k: 'x3' }).error, 'locked');
  spin('stop');
  assert.equal(s.records.total, 1800);
  s = L.changeSettings(s, { items: null, avg: null, spread: 50 });
  assert.deepEqual(L.nextGame(s).game.table, L.newGame(S()).table, '標準に戻る');
  // 平均点数を指定してあれば、項目を変えても保つ
  s = L.changeSettings(L.newSave(), { avg: 4 });
  for (const op of [{ type: 'add', k: 'x3' }, { type: 'remove', k: 'reverse' }, { type: 'mult', k: 'x3', to: 4 }]) { s = editC(s, 'normal', op); near(L.analyze(s.settings).avg, 4, 0.004); }
});

test('できない編集は何も変えない', () => {
  const s = L.newSave();
  for (const [key, op, error] of [['normal', { type: 'add', k: 'zero' }, 'duplicate'], ['super', { type: 'add', k: 'zero' }, 'range'], ['super', { type: 'add', k: 'reverse' }, 'duplicate'], ['noKakuhen', { type: 'add', k: 'kakuhen' }, 'range'],
    ['normal', { type: 'add', k: 'x1' }, 'range'], ['normal', { type: 'mult', k: 'x2', to: 10 }, 'mult'], ['normal', { type: 'mult', k: 'x2', to: 2.5 }, 'mult'], ['normal', { type: 'mult', k: 'stop', to: 3 }, 'mult'],
    ['normal', { type: 'chance', k: 'stop', percent: 0 }, 'chance'], ['normal', { type: 'chance', k: 'stop', percent: 99 }, 'chance'], ['normal', { type: 'chance', k: 'stop', percent: NaN }, 'chance'],
    ['normal', { type: 'remove', k: 'x7' }, 'missing']]) {
    const r = L.editChain(s, key, op);
    assert.deepEqual([r.error, r.save === s], [error, true], JSON.stringify(op));
  }
});

test('でたらめに編集・固定しても、盤面・確率・平均がそろう', () => {
  let seed = 11;
  const rnd = (n) => { seed = (seed * 48271) % 2147483647; return seed % n; };
  for (let k = 0; k < 14; k++) {
    let s = L.changeSettings(L.newSave(), { limit: [5, 7, 10][k % 3], kakuhen: k % 4 > 0 });
    for (let i = 0; i < 14; i++) {
      const keys = Object.keys(s.game.table), key = keys[rnd(keys.length)], o = L.analyze(s.settings).odds[key], x = o[rnd(o.length)].k;
      const op = [{ type: 'add', k: ['x3', 'x5', 'x9', 'stop', 'zero', 'super', 'double', 'revive'][rnd(8)] }, { type: 'remove', k: x }, { type: 'mult', k: x, to: 2 + rnd(8) },
        { type: 'chance', k: x, percent: rnd(700) / 10 }, { type: 'chance', k: x, percent: null }, { type: 'pin', k: x, on: rnd(3) > 0 }][rnd(6)];
      s = rnd(4) ? L.editChain(s, key, op).save : L.changeSettings(s, rnd(2) ? { spread: rnd(101) } : { avg: rnd(300) / 20 });
      checkChain(s, `${k}-${i} ${key} ${JSON.stringify(op)}`);
    }
  }
});

test('調整後も、抽選の確率と停止位置がマスの幅と一致する', () => {
  let g = editC(L.changeSettings(L.newSave(), { avg: 2, spread: 90 }), 'normal', { type: 'add', k: 'x4' }).game;
  for (const k of Object.keys(g.table)) {
    const { w } = g.table[k], N = 3e5, n = Array(w.length).fill(0);
    for (let i = 0; i < N; i++) n[L.drawIndex(w)]++;
    n.forEach((x, i) => assert.ok(Math.abs(x / N - w[i] / 3600000) <= 0.005, `${k}/${i}`));
    assert.ok(Math.abs(w.reduce((s, _, i) => s + L.cellGeo(i, w).width, 0) - 360) < 1e-9);
    for (let i = 0; i < w.length; i++) for (let j = 0; j < 100; j++) {
      const off = j ? L.randomOffset() : 0.38;
      assert.equal(L.indexAt(L.spinEnd(17, i, off, w, 5), w), i);
    }
  }
});

test('調整はゲーム途中に変えられず、進行中のゲームは再読込しても同じ配分', () => {
  let s = L.changeSettings(L.newSave(), { spread: 80 });
  near(L.analyze(s.settings).avg, 7.5414, 0.01, '分散度だけ変えたら平均は保つ');
  s = L.changeSettings(s, { avg: 3 });
  s = L.beginSpin(s, 0);
  assert.deepEqual(L.changeSettings(s, { avg: 9, spread: 5, items: null }).settings, s.settings);
  assert.deepEqual(L.sanitize(JSON.parse(JSON.stringify(s))).game, s.game);
});

test('平均点数は選べる範囲に収まり、標準へ戻せる', () => {
  const std = L.newGame(S()).table;
  let s = L.changeSettings(L.newSave(), { avg: 1e9 });
  assert.equal(s.settings.avg, L.avgRange(s.settings).max);
  s = L.changeSettings(s, { limit: 5 });
  assert.ok(s.settings.avg <= L.avgRange(s.settings).max);
  s = L.changeSettings(s, { avg: null, spread: 50 });
  assert.deepEqual(s.game.table, std);
  s = L.changeSettings(L.changeSettings(s, { spread: 80 }), { spread: 50 });
  assert.equal(s.settings.avg, null, '元の分散度に戻すと標準の配分に戻る');
  for (const bad of ['x', NaN, Infinity]) assert.deepEqual(L.changeSettings(s, { avg: bad, spread: bad }).game.table, std);
});

test('×0 を追加する前の保存データを引き継ぐ（進行中のゲームは元の盤面のまま続ける）', () => {
  const now = JSON.parse(JSON.stringify(L.newSave()));
  const { table, ...game } = now.game;
  delete game.stock; delete game.stage;
  const old = Object.assign({}, now, { settings: { base: 250, limit: 5, kakuhen: true, sound: false, avg: 3, rate: 0.25 },
    game: Object.assign(game, { odds: null, chain: 1, mult: 2, mode: 'kakuhen', left: 3, pending: { id: 'p', index: 7, offset: 0.1 } }) });
  const r = L.sanitize(old);
  assert.deepEqual([r.settings.base, r.settings.limit, r.settings.avg, r.settings.spread, r.settings.volume], [250, 5, 3, 100, 0]);
  assert.deepEqual([r.game.id, r.game.pending.index, L.tableOf(r.game).cells.length], [old.game.id, 7, 8]);
  assert.equal(L.commitSpin(r, 'p').outcome.cell, 'super');
  assert.deepEqual([L.commitSpin(r, 'p').save.game.stock, L.tableOf(L.commitSpin(r, 'p').save.game).cells.includes('double')], [1, true]);
  delete old.settings.rate; delete old.settings.avg;
  assert.deepEqual([L.sanitize(old).settings.avg, L.sanitize(old).settings.spread], [null, 50]);
});

test('実績の集計：ゲーム数・プラス回数・平均。旧データは合計を保ったまま0から数える', () => {
  let s = L.newSave();
  for (const i of [1, 1, 5]) { s = L.beginSpin(s, i); s = L.nextGame(L.commitSpin(s, s.game.pending.id).save); }
  assert.deepEqual(s.records, { total: 100, best: 0, top: 100, games: 3, plus: 2, sum: 100, all: [3, 100], stage: 0, shows: { panel: [0, 0], door: [0, 0], croon: [0, 0], notice: [0, 0] } });
  const old = JSON.parse(JSON.stringify(s));
  old.records = { total: 5000, best: 4 };
  assert.deepEqual(L.sanitize(old).records, { total: 5000, best: 4, top: null, games: 0, plus: 0, sum: 0, all: [0, 0], stage: 0, shows: { panel: [0, 0], door: [0, 0], croon: [0, 0], notice: [0, 0] } });
});

test('自己ベストの更新は、過去の記録を超えたときだけ', () => {
  const run = (s, seq) => { for (const i of seq) { s = L.beginSpin(s, i); s = L.commitSpin(s, s.game.pending.id).save; } return s; };
  let s = run(L.newSave(), [0, 1]);
  assert.ok(!s.game.finished.newBest, '最初の記録は更新扱いにしない');
  s = run(L.nextGame(s), [0, 1]);
  assert.ok(!s.game.finished.newBest);
  s = run(L.nextGame(s), [0, 0, 1]);
  assert.equal(s.game.finished.newBest, true);
  assert.equal(L.sanitize(JSON.parse(JSON.stringify(s))).game.finished.newBest, true);
});

/* ---------------- レート決定ルーレット ---------------- */
const RATE_CASES = [[100, 1000], [1, 1000000], [500, 1500], [7, 112], [100, 1700], [1, 3], [1, 2], [2000, 50000]];
const FULL = 3600000;

test('レート：最低額・最高額を含み、平均値が一致し、分散度を上げるとばらつきが増える', () => {
  for (const [min, max] of RATE_CASES) {
    const r = L.rateMeanRange({ min, max, pins: [] });
    for (const f of [0, 0.25, 0.5, 0.75, 1]) {
      const mean = r.min + (r.max - r.min) * f;
      let prev = -1;
      for (const spread of [0, 25, 50, 75, 100]) {
        const t = L.rateTable({ min, max, mean, spread, pins: [] }), name = [min, max, mean, spread].join();
        assert.equal(t.values[0], min); assert.equal(t.values.at(-1), max);
        assert.ok(t.values.every((v, i) => v % min === 0 && (!i || v > t.values[i - 1])), name);
        assert.ok(t.values.length <= 16 && (max / min > 16 || t.values.length === max / min), name);
        assert.ok(Math.abs(t.mean - mean) <= (max - min) * 1e-4, `${name}: 平均 ${t.mean}`);
        assert.ok(t.values.length <= 2 || t.sd > prev, `${name}: ${t.sd} <= ${prev}`);
        prev = t.sd;
        assert.equal(t.w.reduce((a, b) => a + b), FULL);
        assert.ok(Math.min(...t.w) >= 0.0124 * FULL, `${name} ${t.w}`);
        assert.ok(t.slices.every((s, i) => s !== t.slices[(i + 1) % t.slices.length]), `${name} 同じ金額が隣り合う ${t.slices}`);
      }
    }
  }
});

test('レート：抽選の確率・停止位置・確定した金額が盤面と一致する', () => {
  for (const spread of [0, 50, 100]) {
    const s0 = L.changeRate(L.newSave(), { min: 100, max: 5000, mean: 900, spread }), t = s0.rate.table, N = 2e5;
    const hit = t.w.map(() => 0);
    for (let i = 0; i < N; i++) hit[L.drawIndex(t.w)]++;
    hit.forEach((n, i) => assert.ok(Math.abs(n / N - t.w[i] / FULL) < 0.006));
    t.w.forEach((_, i) => {
      const s = L.beginRate(s0, i), r = L.commitRate(s, s.rate.pending.id);
      assert.equal(r.result.value, t.values[t.slices[i]]);
      assert.equal(L.indexAt(r.save.rate.rotation, t.w), i);
    });
  }
});

test('レート：二重抽選・二重確定が起きず、再読込しても同じ結果。回転中は設定を変えられない', () => {
  let s = L.beginRate(L.newSave());
  assert.equal(L.beginRate(s), s);
  assert.equal(L.changeRate(s, { min: 5 }), s);
  const re = L.sanitize(JSON.parse(JSON.stringify(s)));
  assert.deepEqual(re.rate, s.rate);
  const a = L.commitRate(re, s.rate.pending.id);
  assert.equal(a.save.rate.history.length, 1);
  assert.equal(L.commitRate(a.save, s.rate.pending.id).result, null);
  assert.equal(L.beginRate(a.save), a.save, '結果を閉じるまで次は回せない');
  assert.deepEqual([a.save.records, a.save.history], [s.records, s.history], '連チャンの記録に影響しない');
});

test('レート：連チャンルーレットとは独立していて、互いに影響しない', () => {
  const rest = (s) => { const c = Object.assign({}, s); delete c.rate; return c; };
  const mid = L.beginSpin(L.newSave(), 0);
  for (const s0 of [L.newSave(), L.commitSpin(mid, mid.game.pending.id).save]) {      // 開始前と、連チャンの途中
    let s = L.changeRate(s0, { min: 500, max: 9000, mean: 2000, spread: 70 });
    s = L.beginRate(s); s = L.commitRate(s, s.rate.pending.id).save;
    assert.deepEqual(rest(s), rest(s0), 'レートを決めても、基準ポイント・ゲーム・記録・履歴は変わらない');
    const rate = s.rate;
    s = L.beginSpin(L.changeSettings(s, { base: 777, limit: 10 }), 0); s = L.commitSpin(s, s.game.pending.id).save;
    assert.equal(s.rate, rate, '連チャン側を動かしても、レート側は変わらない');
  }
});

test('レート：最低額と最高額の逆転・範囲外・壊れたデータを正しく直す', () => {
  const ok = (s) => { const r = s.rate.settings, m = L.rateMeanRange(r); return r.min < r.max && r.mean >= m.min && r.mean <= m.max; };
  let s = L.changeRate(L.newSave(), { min: 2000 });
  assert.deepEqual([s.rate.settings.min, s.rate.settings.max], [2000, 20000]);
  assert.ok(ok(s));
  for (const p of [{ max: 50 }, { min: 1e9 }, { max: -5 }, { mean: 1e9 }, { mean: -1 }, { spread: 999 }, { min: NaN, mean: 'x' }]) { s = L.changeRate(s, p); assert.ok(ok(s), JSON.stringify(p)); }
  for (const rate of [null, 3, { settings: { min: 5, max: 1 } }, { table: { w: [1] }, pending: { id: 'a', index: 0, offset: 0 } }]) {
    const r = L.sanitize(Object.assign(JSON.parse(JSON.stringify(L.newSave())), { rate }));
    assert.deepEqual([r.rate.settings.min, r.rate.settings.max, r.rate.pending], [100, 1000, null]);
  }
});

/* ---- 金額と確率の編集 ---- */
const edit = (s, op) => { const r = L.editRate(s, op); assert.equal(r.error, null, JSON.stringify(op)); return r.save; };
/** 盤面・設定・平均がそろっていることを確かめる */
function checkRate(s, name) {
  const r = s.rate.settings, t = L.rateTable(r), n = t.values.length, st = L.stepOf(r);
  assert.ok(t.values.every((v) => v % st === 0 && v <= 1e6), `${name}: ${st}刻み ${t.values}`);
  assert.deepEqual([r.min, r.max], [t.values[0], t.values.at(-1)], name);
  assert.deepEqual(s.rate.table, { values: t.values, slices: t.slices, w: t.w }, name);
  assert.ok(t.values.every((v, i) => Number.isInteger(v) && (!i || v > t.values[i - 1])), name);
  assert.equal(t.w.reduce((a, b) => a + b), FULL, name);
  assert.ok(t.w.every((w) => Number.isInteger(w) && w > 0), name);
  t.values.forEach((_, k) => assert.equal(t.w.filter((w, i) => t.slices[i] === k).reduce((a, b) => a + b, 0), t.units[k], name));
  if (n > 2) assert.ok(t.slices.every((k, i) => k !== t.slices[(i + 1) % t.slices.length]), `${name} ${t.slices}`);
  assert.ok(Math.abs(t.mean - r.mean) <= Math.max(0.001, (r.max - r.min) * 1e-6), `${name}: ${t.mean} ${r.mean}`);
  for (const x of r.pins) assert.equal(t.units[t.values.indexOf(x.k)], x.p * 3600, `${name}: 固定した出現率`);
  assert.ok(Math.min(...t.units) >= 5 * 3600 - 1, name);
  assert.deepEqual(L.sanitize(JSON.parse(JSON.stringify(s))).rate, s.rate, `${name}: 再読込`);
}

test('レート：金額は最低額刻み。最低額・最高額を変えると刻みも変わり、最高額は倍数にそろう', () => {
  const at = (p) => { const s = L.changeRate(L.newSave(), p); checkRate(s, JSON.stringify(p)); return s.rate.table.values; };
  assert.deepEqual(at({}), [100, 200, 300, 400, 500, 600, 700, 800, 900, 1000]);
  assert.deepEqual(at({ min: 250 }), [250, 500, 750, 1000]);
  assert.deepEqual(at({ min: 300 }), [300, 600, 900]);
  assert.deepEqual(at({ max: 1290 }).at(-1), 1200);
  assert.deepEqual(at({ min: 800 }), [800, 1600]);
  assert.deepEqual(at({ min: 50, max: 800 }).length, 16);
  assert.deepEqual(at({ max: 57 }), [5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55]);
  for (const p of [{ max: 1e6 }, { min: 7, max: 99999 }, { min: 999999 }, { min: 1, max: 1e6 }]) { const v = at(p); assert.ok(v.length >= 2 && v.length <= 16); }
});

test('レート：刻みがなかった頃の保存データ。回転中のスピンは元の盤面のまま決まり、そのあと新しい刻みになる', () => {
  const raw = (s) => JSON.parse(JSON.stringify(s)), v = [100, 140, 220, 350, 450, 650, 800, 1000], w = v.map(() => FULL / 8), slices = v.map((_, i) => i);
  const old = raw(L.newSave());
  old.rate.table = { values: v, slices, w }; old.rate.rotation = 10; delete old.rate.settings.step;
  const idle = L.sanitize(old); checkRate(idle, '自動');
  assert.deepEqual(idle.rate.table.values, [100, 200, 300, 400, 500, 600, 700, 800, 900, 1000]);
  old.rate.pending = { id: 'p', index: 1, offset: 0.1 };
  const spin = L.sanitize(old);
  assert.deepEqual([spin.rate.table.values, spin.rate.pending], [v, old.rate.pending]);
  const done = L.commitRate(spin, 'p');
  assert.equal(done.result.value, 140);
  const again = L.sanitize(raw(done.save));
  assert.deepEqual(again.rate.table.values, v, '結果の表示中');
  checkRate(L.clearRate(again), '閉じたあと');
  const hand = raw(L.newSave());
  delete hand.rate.table; Object.assign(hand.rate.settings, { values: [100, 140, 160, 350, 1000], pins: [{ k: 140, p: 200 }, { k: 1000, p: 50 }] }); delete hand.rate.settings.step;
  const h = L.sanitize(hand); checkRate(h, '手で決めた金額');
  assert.deepEqual([h.rate.table.values, h.rate.settings.step], [[100, 200, 400, 1000], 100]);
});

test('レート編集：金額を変更・追加・削除でき、刻みにそろい、平均値と分散度は保たれる', () => {
  let s = L.newSave();
  s = edit(s, { type: 'remove', value: 500 }); checkRate(s, '削除');
  s = edit(s, { type: 'value', from: 1000, to: 1200 }); checkRate(s, '変更');
  assert.deepEqual(s.rate.table.values, [100, 200, 300, 400, 600, 700, 800, 900, 1200]);
  const r = L.editRate(s, { type: 'add', value: 4980 }); s = r.save; checkRate(s, '追加');
  assert.equal(r.value, 5000, '刻みにそろえた金額を返す');
  assert.deepEqual([s.rate.settings.max, s.rate.settings.mean, s.rate.settings.spread], [5000, 400, 50]);
  for (const v of [900, 800, 700, 600]) s = edit(s, { type: 'remove', value: v });
  s = edit(s, { type: 'remove', value: 100 }); checkRate(s, '最低の金額を削除');
  assert.deepEqual([s.rate.table.values, L.stepOf(s.rate.settings)], [[200, 300, 400, 1200, 5000], 100], '削除しても刻みは変わらない');
  s = L.changeRate(s, { mean: 900, spread: 90 }); checkRate(s, '平均と分散');
  assert.deepEqual(s.rate.table.values, [200, 300, 400, 1200, 5000], '平均値を動かしても金額はそのまま');
  const low = edit(s, { type: 'value', from: 200, to: 150 }); checkRate(low, '最低の金額を書きかえ');
  assert.deepEqual([low.rate.table.values, L.stepOf(low.rate.settings)], [[150, 300, 450, 1200, 4950], 150]);
  const up = L.changeRate(s, { min: 250 }); checkRate(up, '最低額');
  assert.deepEqual(up.rate.table.values, [250, 500, 1250, 5000]);
  s = L.changeRate(s, { max: 1250 }); checkRate(s, '最高額');
  assert.deepEqual(s.rate.table.values, [200, 300, 400, 1200]);
  const auto = L.changeRate(s, { values: null }); checkRate(auto, '自動に戻す');
  assert.deepEqual([auto.rate.settings.values, auto.rate.table.values], [null, [200, 400, 600, 800, 1000, 1200]]);
});

const rp = (s) => L.rateTable(s.rate.settings).units.map((u) => Math.round(u / 360) / 100);
test('レート編集：入力した確率は固定され、残りで合計100%になる', () => {
  let s = edit(edit(L.newSave(), { type: 'remove', value: 900 }), { type: 'remove', value: 600 });
  const want = { 100: 30, 200: 20, 300: 15, 400: 12.5, 500: 10, 700: 7, 800: 5 };
  for (const v of Object.keys(want)) { s = edit(s, { type: 'chance', value: Number(v), percent: want[v] }); checkRate(s, v); }
  assert.deepEqual(rp(s), [30, 20, 15, 12.5, 10, 7, 5, 0.5], '順に入れた値がすべて残り、最後が自動で決まる');
  s = edit(s, { type: 'chance', value: 1000, percent: 10 }); checkRate(s, '固定が古いものから調整');
  assert.deepEqual(rp(s), [20.5, 20, 15, 12.5, 10, 7, 5, 10]);
  s = edit(s, { type: 'value', from: 1000, to: 3000 }); checkRate(s, '確率を保って金額変更');
  assert.deepEqual([rp(s).at(-1), s.rate.settings.pins.at(-1)], [10, { k: 3000, p: 100 }]);
  s = edit(s, { type: 'remove', value: 200 }); checkRate(s, '削除分は残りへ');
  s = edit(s, { type: 'add', value: 600 }); checkRate(s, '追加');
  s = edit(s, { type: 'chance', value: 3000, percent: null }); assert.ok(!s.rate.settings.pins.some((x) => x.k === 3000)); checkRate(s, '固定解除');
});

test('レート編集：固定した金額の確率を変えずに、平均値と分散度を動かせる', () => {
  let s = edit(L.newSave(), { type: 'chance', value: 1000, percent: 5 });
  const before = rp(s);
  s = edit(s, { type: 'pin', value: 300, on: true }); checkRate(s, '今の確率で固定');
  rp(s).forEach((x, i) => near(x, before[i], 0.6, '固定するだけでは、ほかはほとんど動かない'));
  const [a, b] = [rp(s)[2], rp(s)[9]], mean = s.rate.settings.mean;
  let prev = 0;
  for (const spread of SPREADS) {
    const t = L.changeRate(s, { spread }); checkRate(t, `分散度${spread}`);
    assert.deepEqual([rp(t)[2], rp(t)[9], t.rate.settings.mean], [a, b, mean]);
    const { sd } = L.rateTable(t.rate.settings); assert.ok(sd > prev, `${sd} <= ${prev}`); prev = sd;
  }
  s = L.changeRate(s, { mean: 300 }); checkRate(s, '平均値');
  assert.deepEqual([rp(s)[2], rp(s)[9], s.rate.settings.mean], [a, b, 300]);
  // 旧形式（確率の一覧）の保存データ
  const old = JSON.parse(JSON.stringify(L.newSave()));
  old.rate.settings = { min: 100, max: 900, mean: 480, spread: 50, values: [100, 500, 900], probs: [300, 450, 250], pins: [500] };
  delete old.rate.table;
  const r = L.sanitize(old); checkRate(r, '旧形式');
  assert.deepEqual(r.rate.settings.pins, [{ k: 500, p: 450 }]); near(rp(r)[0], 30, 0.2); near(rp(r)[2], 25, 0.2);
});

test('レート編集：できない編集は何も変えない。回転中は編集できない', () => {
  let s = L.newSave();
  for (const [op, error] of [[{ type: 'add', value: 100 }, 'duplicate'], [{ type: 'add', value: 0 }, 'range'], [{ type: 'add', value: NaN }, 'range'], [{ type: 'add', value: 2e6 }, 'range'],
    [{ type: 'value', from: 100, to: 200 }, 'duplicate'], [{ type: 'add', value: 140 }, 'step'], [{ type: 'value', from: 300, to: 420 }, 'step'], [{ type: 'value', from: 1, to: 5 }, 'missing'], [{ type: 'chance', value: 100, percent: 0 }, 'chance'],
    [{ type: 'chance', value: 100, percent: 97 }, 'chance'], [{ type: 'chance', value: 100, percent: NaN }, 'chance']]) {
    const r = L.editRate(s, op);
    assert.equal(r.error, error, JSON.stringify(op)); assert.equal(r.save, s);
  }
  for (let v = 2000; s.rate.table.values.length < 16; v += 100) s = edit(s, { type: 'add', value: v });
  checkRate(s, '16種類');
  assert.equal(L.editRate(s, { type: 'add', value: 9999 }).error, 'full');
  while (s.rate.table.values.length > 2) { s = edit(s, { type: 'remove', value: s.rate.table.values[1] }); checkRate(s, `${s.rate.table.values}`); }
  assert.equal(L.editRate(s, { type: 'remove', value: 100 }).error, 'few');
  s = edit(s, { type: 'chance', value: 100, percent: 99.5 }); checkRate(s, '99.5%');
  s = L.beginRate(s);
  assert.equal(L.editRate(s, { type: 'add', value: 7 }).error, 'locked');
});

test('レート編集：でたらめな順に編集しても、盤面・確率・平均がそろう', () => {
  let seed = 7;
  const rnd = (n) => { seed = (seed * 48271) % 2147483647; return seed % n; };
  for (let k = 0; k < 12; k++) {
    let s = L.newSave();
    for (let i = 0; i < 40; i++) {
      const v = s.rate.table.values, a = v[rnd(v.length)], big = 1 + rnd([50, 2000, 1000000][rnd(3)]);
      const op = [{ type: 'value', from: a, to: big }, { type: 'add', value: big }, { type: 'remove', value: a }, { type: 'chance', value: a, percent: rnd(600) / 10 }, { type: 'chance', value: a, percent: null }, { type: 'pin', value: a, on: rnd(3) > 0 }][rnd(6)];
      s = rnd(6) ? L.editRate(s, op).save : L.changeRate(s, [{ mean: big }, { spread: rnd(101) }, { min: big }, { max: big }][rnd(4)]);
      checkRate(s, `${k}-${i} ${JSON.stringify(op)}`);
    }
  }
});

test('アプリ化：sw.js の版が、配るファイルの中身と一致する', () => {
  const fs = require('node:fs'), path = require('node:path'), sw = fs.readFileSync(path.join(__dirname, 'sw.js'), 'utf8');
  const files = sw.match(/const FILES = (\[.*?\]);/)[1].match(/'[^']+'/g).map((f) => f.slice(1, -1)).filter((f) => f !== './'), h = require('node:crypto').createHash('sha256');
  for (const f of files) h.update(f).update(fs.readFileSync(path.join(__dirname, f)));
  const version = h.digest('hex').slice(0, 12);
  assert.equal(sw.match(/const VERSION = '(.*?)'/)[1], version, `ファイルを変えたら、sw.js の VERSION を '${version}' に書き換えてください`);
  const m = JSON.parse(fs.readFileSync(path.join(__dirname, 'manifest.webmanifest'), 'utf8'));
  for (const i of m.icons) assert.ok(files.includes(i.src), i.src);
});

test('画面の部品：id は重ならず、app.js が使う id はすべて index.html にある', () => {
  const fs = require('node:fs'), path = require('node:path'), read = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8');
  const html = read('index.html'), app = read('app.js');
  const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(ids.filter((x, i) => ids.indexOf(x) !== i), []);
  const made = [...app.matchAll(/id="([\w-]+)"|\.id = '([\w-]+)'/g)].map((m) => m[1] || m[2]);      // app.js が自分で作る部品
  const used = new Set([...app.matchAll(/\$\('([\w-]+)'\)/g)].map((m) => m[1]));
  assert.ok(used.size > 100);
  assert.deepEqual([...used].filter((x) => !ids.includes(x) && !made.includes(x)), []);
});

/* ---------------- デザインテーマ ---------------- */
test('デザイン: どのテーマと、でたらめなカスタムの3色でも、文字の明暗比が4.5以上', () => {
  const fs = require('node:fs'), path = require('node:path');
  const store = {}, root = {}, el = () => ({ dataset: {}, toggleAttribute() {} });
  const document = { createElement: el, documentElement: el(), head: { append() {} }, querySelector: () => null };
  const localStorage = { getItem: (k) => store[k] || null, setItem: (k, v) => { store[k] = v; } };
  new Function('window', 'document', 'localStorage', fs.readFileSync(path.join(__dirname, 'skin.js'), 'utf8'))(root, document, localStorage);
  const S = root.RouletteSkin, stops = (v) => v.match(/#[0-9a-f]{6}/gi) || [];
  const check = (name) => {
    const v = S.sample(S.id);
    const ok = (a, b) => { for (const c of stops(v[b])) assert.ok(S.contrast(v[a], c) >= 4.5, `${name} ${a} / ${b} ${S.contrast(v[a], c)}`); };
    for (const a of ['text', 'sub', 'strong', 'pale', 'lead', 'gold', 'good', 'bad']) for (const b of ['ink', 'panel', 'panel-hi', 'field']) ok(a, b);
    for (const [a, b] of [['spin-ink', 'spin-bg'], ['fast-ink', 'fast-bg'], ['on-tab', 'gold'], ['on-main', 'fast-on'], ['spin-kaku-ink', 'spin-kaku'], ['spin-super-ink', 'spin-super'], ['on-toast', 'toast']]) ok(a, b);
  };
  assert.deepEqual(S.list.map((x) => x.name), ['標準', '深海司令室', '重機ドック', 'ネオン街', '漆と金箔', 'カスタム']);
  for (const id of ['deep', 'dock', 'neon', 'urushi']) { S.set(id); check(id); assert.equal(JSON.parse(store[S.KEY]).id, id); }
  const any = ['#ffffff', '#000000', '#808080', '#ff0000', '#00ff00', '#0000ff', '#ffff00'];
  for (const bg of any) for (const main of any) for (const sub of any) { S.set('custom', { bg, main, sub }, false); check([bg, main, sub].join()); }
  assert.equal(JSON.parse(store[S.KEY]).id, 'urushi', '選んでいる途中の色は保存しない');
  S.set('std');
  assert.equal(S.sample('std').ink, '#060914');
});

/* ---------------- ルーレット前の報酬 ---------------- */
const close = (a, b, d, t) => assert.ok(Math.abs(a - b) <= d, `${t || ''} ${a} / ${b}`);
/** 終わり方 result・倍率 mult で精算した save を返す */
function ended(set, mult, result, via) {
  let s = L.changeSettings(L.newSave(), Object.assign({ base: 100, bonus: 1000, vary: false }, set));
  const n = Math.log2(mult);
  s = Object.assign({}, s, { game: Object.assign({}, s.game, { chain: n, mult }) });
  const c = L.tableOf(s.game).cells;
  if (result === 'complete') s.game.limit = n + 1;
  s = L.beginSpin(s, c.indexOf(via ? 'kakuhen' : result === 'complete' ? 'x2' : result));
  return L.commitSpin(s, s.game.pending.id, via ? (result === 'reverse' ? 0.7 : 0.95) : undefined).save;
}

test('報酬：初期値は1,000ポイント・守る。整数 0〜1億に収め、基準ポイントを変えても額は変わらない。ゲームの途中は変えられない', () => {
  assert.deepEqual([FIRST.bonus, FIRST.hold], [1000, 'keep']);
  let s = L.newSave();
  for (const [v, want] of [[2500, 2500], [-3, 0], [2e9, 1e8], [777.9, 777], ['abc', 777], [NaN, 777], [0, 0]]) { s = L.changeSettings(s, { bonus: v }); assert.equal(s.settings.bonus, want); assert.equal(s.game.bonus, want); }
  s = L.changeSettings(s, { hold: 'x' }); assert.equal(s.settings.hold, 'keep');
  s = L.changeSettings(s, { bonus: 1000, hold: 'bet' });
  s = L.changeSettings(s, { base: 30 });
  assert.deepEqual([s.settings.bonus, s.game.bonus], [1000, 1000]);
  s = L.beginSpin(s, 0);
  const t = L.changeSettings(s, { bonus: 50, hold: 'keep' });
  assert.deepEqual([t.settings.bonus, t.settings.hold, t.game.bonus, t.game.hold], [1000, 'bet', 1000, 'bet']);
});

test('報酬：守る・賭けるの点数。「確変?!」から分岐しても同じ。履歴・合計・集計が一致する', () => {
  const want = { keep: { stop: [200, 1000], complete: [400, 1000], zero: [0, 1000], reverse: [-200, 1000] }, bet: { stop: [200, 1000], complete: [400, 1000], zero: [0, 0], reverse: [-200, -1000] } };
  for (const hold of ['keep', 'bet']) for (const r in want[hold]) for (const via of r === 'zero' || r === 'reverse' ? [false, true] : [false]) {
    const s = ended({ hold }, 2, r, via), f = s.game.finished, h = s.history[0], [delta, reward] = want[hold][r], all = delta + reward;
    assert.deepEqual([f.result, f.delta, f.reward, !!f.via], [r, delta, reward, via], hold + r);
    assert.deepEqual([h.delta, h.reward, h.stake, h.hold], [delta, reward, 1000, hold]);
    assert.deepEqual([s.records.total, s.records.sum, s.records.all, s.records.games], [all, delta, [1, all], 1]);
    assert.equal(s.records.plus, delta > 0 ? 1 : 0, 'プラス率はルーレット分で数える');
    const g = Object.assign({}, s.game, { mult: 2 });
    if (r !== 'complete') assert.equal(L.totalIf(g, r), all, '札に出す合計と同じ');
    const again = L.sanitize(JSON.parse(JSON.stringify(s)));
    if (r !== 'complete') assert.deepEqual(again, s, '再読込しても変わらない');      // COMPLETE は、上限を2回に縮めて試している
  }
  assert.equal(Object.is(ended({ hold: 'bet', bonus: 0 }, 2, 'reverse').game.finished.reward, 0), true);
});

test('報酬：計算値が仕様の表と一致する', () => {
  const at = (set, mode) => { const g = L.newGame(S(Object.assign({ bonus: 1000 }, set))); return L.outlook(mode ? Object.assign(g, { chain: 1, mult: 2, mode, stock: mode === 'kakuhen' ? 1 : 0 }) : g); };
  for (const [hold, avg, sd, below, normal, kaku, five, ten] of [['keep', 17.5414, 26.6015, 0.5563, 19.8876, 48.3044, 13.3805, 42.2458], ['bet', 13.3865, 29.0635, 16.2722, 15.7542, 46.7071, 9.2819, 38.0558]]) {
    const r = L.rewardStats(S({ bonus: 1000, hold }));
    close(r.avg, avg, 1e-3); close(r.sd, sd, 1e-3); close(r.below * 100, below, 0.01);
    close(at({ hold }), avg, 1e-3); close(at({ hold }, 'normal'), normal, 1e-3); close(at({ hold }, 'kakuhen'), kaku, 1e-3);
    close(L.rewardStats(S({ bonus: 1000, hold, limit: 5 })).avg, five, 1e-3); close(L.rewardStats(S({ bonus: 1000, hold, limit: 10 })).avg, ten, 1e-3);
  }
  for (const hold of ['keep', 'bet']) for (const limit of L.CONFIG.limits) for (const kakuhen of [true, false]) {
    const s = S({ hold, limit, kakuhen }), a = L.analyze(s), r = L.rewardStats(s);
    assert.deepEqual([r.avg, r.sd], [a.avg, a.sd], '報酬0なら、ルーレットだけの値と完全に同じ');
    close(r.below, a.minus, 1e-12);
  }
});

test('報酬：全分岐を実際の精算でたどった平均・標準偏差・マイナスの確率と一致する', () => {
  const sets = [{}, { limit: 5, base: 7, bonus: 25 }, { kakuhen: false, bonus: 100 }, { spread: 90, avg: 2, bonus: 1, limit: 5 }, { base: 3, bonus: 2, limit: 5 }];
  for (const hold of ['keep', 'bet']) for (const set of sets) {
    const s = S(Object.assign({ base: 1, bonus: 10, hold }, set)), got = { avg: 0, sq: 0, below: 0 };
    let heads = new Map([['', [L.newGame(s), 1]]]);      // 同じ状態をまとめながら、1スピンずつ進める
    while (heads.size) {
      const next = new Map();
      for (const [g, p] of heads.values()) {
        const t = L.tableOf(g), once = new Map();
        t.cells.forEach((k, i) => { const x = once.get(k) || [i, 0]; x[1] += t.w[i] / 3600000; once.set(k, x); });
        for (const [k, [i, q]] of once) for (const [b, w] of k === 'kakuhen' ? g.split.map((x, n) => [n, x / 1000]) : [[0, 1]]) {
          if (!w) continue;
          const a = L.applyCell(g, i, b).after, P = p * q * w;
          if (a.finished) { const v = (a.finished.delta + a.finished.reward) / s.base; got.avg += P * v; got.sq += P * v * v; if (v < 0) got.below += P; continue; }
          if (P < 1e-13) continue;      // ストックの増減は続くほど起こりにくくなる
          const id = [a.chain, a.mode, a.stock, a.mult].join(), old = next.get(id);
          next.set(id, [a, P + (old ? old[1] : 0)]);
        }
      }
      heads = next;
    }
    const r = L.rewardStats(s);
    close(r.avg, got.avg, 1e-4, 'avg'); close(r.sd, Math.sqrt(got.sq - got.avg * got.avg), 1e-3, 'sd'); close(r.below, got.below, 1e-6, 'below');
  }
});

test('報酬：再読込・別タブ・連打で二重に加算されない', () => {
  let s = L.changeSettings(L.newSave(), { bonus: 1000, hold: 'keep', vary: false });
  s = L.beginSpin(s, L.tableOf(s.game).cells.indexOf('zero'));
  const id = s.game.pending.id, tab = L.sanitize(JSON.parse(JSON.stringify(s)));
  assert.deepEqual(tab.game, s.game);
  const a = L.commitSpin(s, id).save, b = L.commitSpin(L.sanitize(JSON.parse(JSON.stringify(a))), id), c = L.commitSpin(tab, id).save;
  assert.deepEqual([a.records.total, a.records.all], [1000, [1, 1000]]);
  assert.equal(b.outcome, null);
  assert.deepEqual([b.save.records, c.records], [a.records, a.records]);
  assert.equal(L.beginSpin(a), a);
  const n = L.nextGame(a);
  assert.equal(n.records.total, 1000);
  assert.equal(L.nextGame(n), n);
});

test('報酬：古い保存データ。合計と最高連チャンを保ち、途中のゲームは報酬0で最後まで遊べる', () => {
  const strip = (x) => { const s = JSON.parse(JSON.stringify(x)); for (const o of [s.settings, s.game]) { delete o.bonus; delete o.hold; } delete s.records.all; for (const h of s.history) { delete h.reward; delete h.stake; delete h.hold; } if (s.game.finished) delete s.game.finished.reward; return s; };
  L.CONFIG.defaults.bonus = 1000;
  try {
    const was = L.changeSettings(L.newSave(), { bonus: 0, vary: false });
    was.records = Object.assign({}, was.records, { total: 54321, best: 6, games: 9, plus: 5, sum: 1200 });
    was.history = [{ id: 'h', result: 'stop', chain: 1, mult: 2, delta: 200, kakuhen: false, super: false, via: false }];
    const fresh = L.sanitize(strip(was));
    assert.deepEqual([fresh.settings.bonus, fresh.settings.hold, fresh.game.bonus, fresh.game.hold], [1000, 'keep', 1000, 'keep']);
    assert.deepEqual([fresh.records.total, fresh.records.best, fresh.records.sum, fresh.records.all], [54321, 6, 1200, [0, 0]]);
    assert.deepEqual([fresh.history[0].delta, fresh.history[0].stake], [200, 0]);
    let mid = L.beginSpin(was, L.tableOf(was.game).cells.indexOf('x2'));
    mid = L.commitSpin(mid, mid.game.pending.id).save;
    for (const g of [mid, L.beginSpin(mid, L.tableOf(mid.game).cells.indexOf('stop'))]) {
      let s = L.sanitize(strip(g));
      assert.deepEqual([s.game.id, s.game.bonus, s.game.hold, s.settings.bonus], [g.game.id, 0, 'keep', 1000]);
      if (!s.game.pending) s = L.beginSpin(s, L.tableOf(s.game).cells.indexOf('stop'));
      s = L.commitSpin(s, s.game.pending.id).save;
      assert.deepEqual([s.game.finished.delta, s.game.finished.reward, s.records.total, s.records.all], [200, 0, 54521, [1, 200]]);
      const done = L.sanitize(strip(s));
      assert.deepEqual([done.game.finished.reward, done.records.total], [0, 54521]);
      assert.equal(L.nextGame(done).game.bonus, 1000);
    }
    for (const bad of [{ bonus: 'x' }, { bonus: 5e9 }, { bonus: 1.5 }, { hold: 'all' }, { hold: null }]) {
      const raw = JSON.parse(JSON.stringify(mid)); Object.assign(raw.game, bad); Object.assign(raw.settings, bad); raw.records.all = 'x';
      const s = L.sanitize(raw);
      assert.ok(Number.isInteger(s.settings.bonus) && s.settings.bonus <= 1e8 && L.CONFIG.hold.includes(s.settings.hold));
      assert.deepEqual([s.game.bonus, s.game.hold, s.records.all], [0, 'keep', [0, 0]]);
    }
  } finally { L.CONFIG.defaults.bonus = 0; }
});

test('報酬：倍率で保存していた頃のデータは、同じ額のポイントに換算する。途中のゲームと結果は変わらない', () => {
  const old = (x) => { const s = JSON.parse(JSON.stringify(x)); for (const o of [s.settings, s.game]) { o.reward = o.bonus / o.base; delete o.bonus; } return s; };
  for (const hold of ['keep', 'bet']) {
    let s = L.changeSettings(L.newSave(), { base: 250, bonus: 250 * 12, hold, vary: false });
    assert.deepEqual(L.sanitize(old(s)), s);
    s = L.beginSpin(s, L.tableOf(s.game).cells.indexOf('reverse'));
    const a = L.sanitize(old(s));
    assert.deepEqual(a, s, '回転中');
    const done = L.commitSpin(a, a.game.pending.id).save;
    assert.equal(done.records.total, hold === 'keep' ? 2750 : -3250);
    assert.deepEqual(L.sanitize(old(done)), done, '結果の表示中');
  }
});

for (const hold of ['keep', 'bet']) test(`100万ゲーム（${hold}）：無作為にタップした実際の精算の平均が、計算値の±0.15倍以内`, () => {
  let s = L.changeSettings(L.newSave(), { base: 1, bonus: 10, hold, timing: 'none' }), total = 0;
  const N = 1000000, r = L.rewardStats(s.settings);
  for (let n = 0; n < N; n++) {
    while (!s.game.finished) { s = L.beginSpin(s); s = L.commitSpin(s, s.game.pending.id, L.waitsTap(s.game) ? L.randomSpot() : undefined).save; }
    total += s.game.finished.delta + s.game.finished.reward;
    s = L.nextGame(s);
  }
  assert.deepEqual([s.records.total, s.records.all], [total, [N, total]]);
  close(total / N, r.avg, 0.15);
});

/* ---------------- フリップ ---------------- */
const F0 = (set, n) => { let s = L.newSave(); for (let i = 2; i < (n || 2); i++) s = L.editFlip(s, { type: 'add' }).save; return L.pickFlip(L.changeFlip(s, set || {}), 1); };
const boardOf = (s, key) => L.flipTable(s.flip.game, key);
/** 今の盤で、マス k に止める */
function flipTo(s, k) { const g = s.flip.game, i = boardOf(s).cells.indexOf(k); assert.notEqual(i, -1, `${g.wheel} に ${k} がない`); const a = L.beginFlip(s, i); return L.commitFlip(a, a.flip.game.pending.id).save; }
const flipRun = (s, ...list) => list.reduce(flipTo, s);
/** 途中の状態を直接作る */
const flipAt = (s, P, shield, wheel, stage) => Object.assign({}, s, { flip: Object.assign({}, s.flip, { game: Object.assign({}, s.flip.game, { payers: L.flipPayers(s.flip), all: s.flip.settings.pay === 'all', P, shield: !!shield, wheel: wheel || 'fight', stage: stage || null, steps: [{ k: '+1', P, shield: !!shield, guard: null, edge: null }] }) }) });
const sums = (s) => s.flip.people.map((x) => x.sum);
const keep = (s) => JSON.parse(JSON.stringify(s));
const reload = (s) => { const t = L.sanitize(keep(s)); assert.deepEqual(t, s, '再読込で変わらない'); return t; };

const FC = L.CONFIG.flip, fset = (o) => Object.assign({}, FC.defaults, o);
const ring = (t) => t.cells.every((k, i) => k !== t.cells[(i + 1) % t.cells.length]);

test('フリップ：どの盤の配分も仕様どおり。勝負盤は19マスで、同じ項目が隣り合わない', () => {
  const want = {
    start: { '+1': 35, '+2': 30, '+3': 20, '+5': 15 },
    fight: { stop: 21, '+1': 8, '+2': 12, '+3': 10, '+5': 6, x2: 7, x3: 3, x5: 2, '-2': 4, '/2': 4, shield: 3, hot: 4, lose: 11, reverse: 5 },
    hot1: { miss: 67, '+2': 10, '+3': 10, '+5': 6, x2: 4, reverse: 3 }, hot2: { miss: 60, '+3': 10, '+5': 13, '+10': 8, x2: 5, x3: 2, reverse: 2 },
  }, s = L.newSave();
  for (const key of Object.keys(want)) {
    const t = boardOf(s, key);
    assert.equal(t.w.reduce((a, b) => a + b), FULL, key);
    assert.equal(Object.values(want[key]).reduce((a, b) => a + b), 100);
    assert.deepEqual([...new Set(t.cells)].sort(), Object.keys(want[key]).sort());
    for (const k in want[key]) assert.ok(Math.abs(share(t, k) * 100 - want[key][k]) < 1e-9, `${key} ${k}`);
    assert.ok(ring(t), key);
  }
  const t = boardOf(s, 'fight'), n = (k) => t.cells.filter((x) => x === k).length;
  assert.deepEqual([t.cells.length, ...Object.keys(want.fight).map(n)], [19, 3, 1, 2, 2, 1, 1, 1, 1, 1, 1, 1, 1, 2, 1]);
  const risk = (wheel) => L.flipRisk(Object.assign({}, s.flip.game, { wheel }));
  assert.deepEqual(['start', 'fight', 'enter', 'hot1', 'hot2'].map((k) => Math.round(risk(k) * 1e6) / 1e6), [0, 0.16, 0, 0.03, 0.02]);
  // 激アツステージの盤。続きやすさを変えても、当たりの内訳は同じ割合のまま。当たりとハズレは交互で、逆払いは ×2 の隣。
  // 逆払いがなかった頃に始めたゲーム（back が false）では、逆払いの分がハズレになる
  for (const back of [true, false]) for (const [len, a, b] of [['short', 79, 72], ['std', 70, 62], ['long', 59, 51]]) for (const [key, other] of [['enter', 0], ['hot1', a], ['hot2', b]]) {
    const rev = !back || key === 'enter' ? 0 : key === 'hot1' ? 3 : 2, miss = other - rev;
    const x = L.flipTable(Object.assign({}, s.flip.game, { len, back }), key), hit = key === 'hot2' ? { '+3': 10, '+5': 13, '+10': 8, x2: 5, x3: 2 } : { '+2': 10, '+3': 10, '+5': 6, x2: 4 }, all = Object.values(hit).reduce((p, q) => p + q);
    assert.equal(x.w.reduce((p, q) => p + q), FULL); near(share(x, 'miss') * 100, miss, 1e-3); near(share(x, 'reverse') * 100, rev, 1e-3); assert.ok(ring(x));
    for (const k in hit) near(share(x, k), (hit[k] / all) * (1 - other / 100), 1e-5, `${len} ${key} ${k}`);
    assert.ok(x.cells.filter((k) => k !== 'reverse').every((k, i) => (key === 'enter' ? k !== 'miss' : (k === 'miss') === (i % 2 === 1))));
    if (rev) assert.deepEqual(x.cells.slice(x.cells.indexOf('reverse') - 1).slice(0, 3), ['x2', 'reverse', 'miss']);
  }
});

test('フリップ：標準の配分の平均・標準偏差・確率と、途中の期待値が、別の方法で求めた値と一致する', () => {
  for (const [len, limit, avg, sd, plus, hot, max] of [['std', 30, 4.4919, 8.952, 62.768, 9.6, 6.158], ['std', 50, 4.8587, 11.6363, 61.874, 9.82, 3.244], ['std', 100, 5.3049, 16.0761, 61.327, 9.95, 1.337], ['short', 100, 4.7286, 13.9583, 61.591, 9.95, 0.889], ['long', 100, 6.3891, 19.8004, 60.98, 9.95, 2.562]]) {
    const r = L.flipStats(fset({ len, limit }));
    near(r.avg, avg, 0.001); near(r.sd, sd, 0.001); near(r.plus * 100, plus, 0.002); near(r.hot * 100, hot, 0.006); near(r.max * 100, max, 0.006);
  }
  const g = L.newSave().flip.game, look = (wheel, P, shield, stage) => L.flipOutlook(Object.assign({}, g, { wheel, P, shield, stage: stage || null })), st = (t, left) => ({ from: 1, t, left });
  for (const [P, E] of [[5, 17.316], [10, 22.294], [20, 31.5987]]) for (const sh of [false, true]) near(look('enter', P, sh, st(0, 3)), E, 0.001, '盾の有無で変わらない');
  near(look('hot1', 10, false, st(1, 1)), 14.1619, 0.001); near(look('hot2', 20, true, st(3, 3)), 36.9562, 0.001); near(look('hot2', 20, false, st(9, 3)), 36.9562, 0.001);
  // 逆払いがなかった頃に始めたゲームは、前のまま
  const old = (wheel, P, stage) => L.flipOutlook(Object.assign({}, g, { back: false, wheel, P, stage }));
  near(old('enter', 10, st(0, 3)), 31.353, 0.001); near(old('hot1', 10, st(1, 1)), 17.626, 0.001); near(old('hot2', 20, st(3, 3)), 48.419, 0.001);
  near(look('start', 0, false), L.flipStats(fset()).avg, 1e-6);
  // 勝負盤の期待値は、1回先の期待値の平均と一致する（激アツは、突入した時点の平均）
  const t = g.table;
  for (const [P, sh] of [[7, false], [7, true], [60, false]]) near(look('fight', P, sh), t.cells.reduce((a, k, i) => {
    const x = L.flipStep(P, sh, k, 100), v = x.end === 'lose' ? 0 : x.end === 'reverse' ? -P : x.end ? x.P : x.hot ? look('enter', P, sh, st(0, 3)) : look('fight', x.P, x.shield);
    return a + (t.w[i] / FULL) * v;
  }, 0), 1e-6);
  // 平均連チャン数・途中で逆払いになる確率と、次も当たる確率
  for (const [len, n, back, a, b, c, d] of [['short', 2.0877, 12.983, 49.09, 61.32, 50.7, 62.68], ['std', 3.0388, 15.642, 63.57, 74.48, 65.7, 76.17], ['long', 4.6136, 19.132, 76.82, 84.77, 79.46, 86.73]]) {
    const r = L.flipStats(fset({ len })); near(r.run, n, 0.001); near(r.back * 100, back, 0.002); const p = (t, back) => L.flipNext({ wheel: L.stageKey(t), len, back, stage: st(t, 3) }) * 100;
    near(p(1, true), a, 0.01); near(p(3, true), b, 0.01); near(p(1, false), c, 0.01); near(p(3, false), d, 0.01);
  }
  assert.equal(L.flipStats(fset({ items: [{ k: 'stop', p: 500 }, { k: '+1', p: 500 }] })).run, null, '激アツがない盤');
});

test('フリップ：平均値と分散度を動かしたときの標準偏差が、決めた値と一致する', () => {
  const std = L.flipStats(fset()).avg;
  for (const [spread, sd] of [[0, 12.2927], [50, 16.0761], [100, 26.4997]]) { const r = L.flipStats(L.changeFlip(L.newSave(), { spread }).flip.settings); near(r.sd, sd, 0.001); near(r.avg, std, 1e-6); }
});

test('フリップ：分散度を0から100まで動かしても、平均はずれず、標準偏差は下がらず、固定した項目とSTOPの下限は守る', () => {
  const sets = [{ avg: 3 }, { avg: null }, { avg: 8 }, { avg: 30, limit: 50 }, { avg: -1, limit: 30 }, { avg: 6, pins: [{ k: 'lose', p: 100 }, { k: 'x2', p: 200 }] }, { avg: 5, pins: [{ k: 'stop', p: 50 }, { k: 'hot', p: 5 }] },
    { avg: 12, items: [{ k: 'stop', p: 300 }, { k: '+20', p: 200 }, { k: 'x9', p: 100 }, { k: '-5', p: 200 }, { k: '/3', p: 150 }, { k: 'reverse', p: 50 }] }];
  for (const set of sets) {
    let s = L.changeFlip(L.newSave(), { limit: set.limit || 100 });
    s = Object.assign({}, s, { flip: Object.assign({}, s.flip, { settings: Object.assign({}, s.flip.settings, { items: set.items || null, pins: set.pins || [] }) }) });
    s = L.changeFlip(s, { avg: set.avg });
    const avg = L.flipStats(s.flip.settings).avg;
    let last = -1;
    for (let spread = 0; spread <= 100; spread += 5) {
      const t = L.changeFlip(s, { spread }), q = t.flip.settings, r = L.flipStats(q), b = boardOf(t, 'fight');
      near(r.avg, avg, 1e-6); assert.ok(r.sd >= last * (L.flipSpreads(q) ? 1 : 1 - 2e-5) - 1e-9, `${JSON.stringify(set)} 分散度${spread}: ${last} → ${r.sd}`); last = r.sd;
      for (const x of set.pins || []) assert.equal(r.odds.find((y) => y.k === x.k).p, x.p / 1000);
      assert.ok(ring(b));
      for (const x of r.odds) { assert.ok(x.p >= (x.k === 'stop' ? 0.05 : 0.005) - 1e-9, `${x.k} ${x.p}`); near(share(b, x.k), x.p, 2e-6); }
    }
  }
});

test('フリップ：平均連チャン数を指定しても平均はずれず、分散度を上げるとばらつきが増える。選べる範囲は仕様どおり', () => {
  const std = L.flipStats(fset()).avg, board = L.newSave().flip.game.table;
  assert.equal(fset().turns, null); near(L.flipStats(fset()).turns, 3.49, 0.005);
  for (const [avg, turns] of [[std, 3], [std, 3.5], [std, 5], [3, 3]]) {
    const sd = [0, 50, 100].map((spread) => { const r = L.flipStats(fset({ avg, turns, spread })); near(r.avg, avg, 1e-6); near(r.turns, turns, 1e-6); return r.sd; });
    assert.ok(sd[0] < sd[1] && sd[1] < sd[2]);
  }
  const r = L.flipTurnsRange(fset());
  near(r.min, 2.55, 0.005); near(r.max, 5.83, 0.005);
  // 自動に戻すと、元の盤になる
  const s = L.changeFlip(L.newSave(), { turns: 4.5 });
  assert.notDeepEqual(s.flip.game.table, board); assert.deepEqual(L.changeFlip(s, { turns: null }).flip.game.table, board);
});

test('フリップ：平均値・分散度・平均連チャン数は、1つを動かしてもほかの指定値を保ち、範囲外は端に収まる', () => {
  const pinned = { pins: [{ k: 'lose', p: 120 }, { k: 'x2', p: 150 }] }, few = { items: [{ k: 'stop', p: 300 }, { k: '+20', p: 200 }, { k: 'x9', p: 100 }, { k: '-5', p: 200 }, { k: '/3', p: 150 }, { k: 'reverse', p: 50 }] };
  for (const set of [{}, pinned, few, { limit: 30 }]) {
    const start = L.newSave(), F = start.flip;
    let s = Object.assign({}, start, { flip: Object.assign({}, F, { settings: fset(set) }) });
    const check = (avg, turns, spread) => {
      const q = s.flip.settings, r = L.flipStats(q), b = boardOf(s, 'fight');
      near(r.avg, avg, 1e-6); near(r.turns, turns, 1e-6); assert.equal(q.spread, spread); assert.ok(ring(b));
      for (const x of set.pins || []) near(share(b, x.k), x.p / 1000, 2e-6);
      for (const x of r.odds) assert.ok(x.p >= (x.k === 'stop' ? 0.05 : 0.005) - 1e-9);
      return r.sd;
    };
    s = L.changeFlip(s, { avg: 6 });
    let r = L.flipTurnsRange(s.flip.settings);
    const turns = (r.min * 2 + r.max) / 3;
    s = L.changeFlip(s, { turns });
    let last = -1;
    for (const spread of [0, 15, 30, 50, 65, 80, 100]) { s = L.changeFlip(s, { spread }); const sd = check(6, turns, spread); assert.ok(sd >= last - 1e-9); last = sd; }
    s = L.changeFlip(s, { avg: 6.5 }); check(6.5, turns, 100);
    r = L.flipTurnsRange(s.flip.settings);
    s = L.changeFlip(s, { turns: 99 }); check(6.5, r.max, 100);
    s = L.changeFlip(s, { turns: -99 }); check(6.5, r.min, 100);
  }
  for (const turns of [NaN, Infinity, 'x', undefined]) assert.equal(L.changeFlip(L.newSave(), { turns }).flip.settings.turns, null);
});

test('フリップ：平均連チャン数の保存。ないときは自動。終わる項目をすべて固定すると動かせない', () => {
  const s = L.changeFlip(L.newSave(), { turns: 4.2, avg: 7, spread: 70 });
  assert.deepEqual(L.sanitize(JSON.parse(JSON.stringify(s))).flip, s.flip);
  const old = JSON.parse(JSON.stringify(L.newSave()));
  delete old.flip.settings.turns;
  assert.deepEqual(L.sanitize(old).flip.settings, fset()); assert.deepEqual(L.sanitize(old).flip.game.table, L.newSave().flip.game.table);
  for (const bad of ['4', {}, null, true]) { const x = JSON.parse(JSON.stringify(s)); x.flip.settings.turns = bad; assert.equal(L.sanitize(x).flip.settings.turns, null); }
  const all = fset({ pins: [{ k: 'stop', p: 220 }, { k: 'lose', p: 100 }, { k: 'reverse', p: 50 }] }), r = L.flipTurnsRange(all);
  assert.ok(r.max - r.min < 1e-6); near(r.min, L.flipStats(all).turns, 1e-6); near(L.flipStats(Object.assign({}, all, { turns: r.min })).avg, L.flipStats(all).avg, 1e-6);
  // 出現率を打ち込んでも、ほかの項目の比を保つ。標準に戻すと自動
  const e = L.editFight(s, { type: 'chance', k: '+3', percent: 20 });
  assert.equal(e.error, null); near(L.flipStats(e.save.flip.settings).turns, e.save.flip.settings.turns, 1e-6); near(share(boardOf(e.save, 'fight'), '+3'), 0.2, 2e-6);
  assert.deepEqual(L.changeFlip(s, { avg: null, spread: 50, turns: null, items: null }).flip.settings, fset());
});

test('フリップ：平均値は選べる範囲に収まる。上限を変えても指定した平均値を保つ', () => {
  let s = L.changeFlip(L.newSave(), { avg: 8 });
  near(L.flipStats(s.flip.settings).avg, 8, 1e-6);
  for (const limit of [30, 50, 100]) { s = L.changeFlip(s, { limit }); assert.equal(s.flip.settings.avg, 8); near(L.flipStats(s.flip.settings).avg, 8, 1e-6); near(L.flipOutlook(s.flip.game), 8, 1e-4); }
  const top = L.flipRange(fset({ limit: 30 })).max;
  s = L.changeFlip(L.changeFlip(s, { avg: 60 }), { limit: 30 });
  assert.equal(s.flip.settings.avg, top);
  assert.equal(L.changeFlip(s, { avg: -99 }).flip.settings.avg, L.flipRange(fset({ limit: 30 })).min);
  assert.ok(top < 30 && L.flipRange(fset()).min < 0);
  // 標準の平均に戻せば「指定なし」。分散度だけを動かしたときは、そのときの平均を保つ
  s = L.changeFlip(L.newSave(), { spread: 20 });
  near(s.flip.settings.avg, 5.3049, 0.001);
  assert.equal(L.changeFlip(s, { spread: 50 }).flip.settings.avg, null);
  for (const bad of [{ avg: NaN }, { avg: 'x' }, { spread: 'x' }, { spread: NaN }]) assert.deepEqual(L.changeFlip(s, bad).flip.settings, s.flip.settings);
  assert.equal(L.changeFlip(s, { spread: 500 }).flip.settings.spread, 100);
  s = L.changeFlip(L.editFight(s, { type: 'remove', k: 'hot' }).save, { avg: null, spread: 50, items: null });
  assert.deepEqual(s.flip.settings, fset()); assert.deepEqual(s.flip.game.table, L.newSave().flip.game.table);
});

test('フリップ：固定した項目がなければ、調整を強めるほど平均は上がり続ける（項目を変えても）', () => {
  // 平均値を範囲の全体で動かし、どこでも指定どおりになることで確かめる
  for (const items of [null, [['stop', 50], ['-5', 500], ['/3', 300], ['+20', 150]], [['stop', 400], ['+1', 300], ['-1', 300]], [['stop', 100], ['lose', 400], ['reverse', 400], ['x9', 100]], [['stop', 500], ['shield', 200], ['hot', 200], ['lose', 100]]]) {
    const s = fset({ items: items && items.map(([k, p]) => ({ k, p })) }), r = L.flipRange(s);
    for (let i = 1; i < 12; i++) { const avg = r.min + ((r.max - r.min) * i) / 12; near(L.flipStats(Object.assign({}, s, { avg })).avg, avg, 1e-6); }
  }
});

test('フリップ：勝負盤の項目の追加・削除・数字の変更・固定。STOPは消せず5%以上、最大16種類', () => {
  let s = L.newSave();
  const op = (o, error) => { const r = L.editFight(s, o); assert.equal(r.error, error || null, JSON.stringify(o)); if (error) assert.equal(r.save, s); s = reload(r.save); const t = boardOf(s, 'fight'); assert.equal(t.w.reduce((a, b) => a + b), FULL); assert.ok(ring(t), t.cells.join(' ')); };
  const kinds = () => L.flipStats(s.flip.settings).odds.map((x) => x.k), pc = (k) => L.flipStats(s.flip.settings).odds.find((x) => x.k === k).p * 100;
  op({ type: 'remove', k: 'stop' }, 'stop'); op({ type: 'add', k: 'x2' }, 'duplicate'); op({ type: 'remove', k: 'x9' }, 'missing');
  for (const k of ['+0', '+21', '-6', 'x1', 'x10', '/4', '/1', 'zero', '', undefined]) op({ type: 'add', k }, 'range');
  op({ type: 'add', k: '+20' }); near(pc('+20'), 5, 1e-9); near(pc('stop'), 21 * 0.95, 0.5);
  op({ type: 'add', k: '/3' }); op({ type: 'add', k: '-5' }, 'full'); assert.equal(kinds().length, 16);
  assert.deepEqual(kinds(), ['stop', '+1', '+2', '+3', '+5', '+20', 'x2', 'x3', 'x5', '-2', '/2', '/3', 'shield', 'hot', 'lose', 'reverse']);
  op({ type: 'mult', k: '+20', to: 7 }); assert.ok(kinds().includes('+7')); op({ type: 'mult', k: '+7', to: 5 }, 'duplicate'); op({ type: 'mult', k: '+7', to: 21 }, 'mult'); op({ type: 'mult', k: '/3', to: 4 }, 'mult'); op({ type: 'mult', k: 'lose', to: 2 }, 'mult');
  op({ type: 'chance', k: 'lose', percent: 20 }); near(pc('lose'), 20, 1e-9); op({ type: 'chance', k: 'lose', percent: 0.4 }, 'chance'); op({ type: 'chance', k: 'stop', percent: 4.9 }, 'chance'); op({ type: 'chance', k: 'x2', percent: 99 }, 'chance');
  op({ type: 'chance', k: 'stop', percent: 5 }); near(pc('stop'), 5, 1e-9);
  op({ type: 'pin', k: 'hot', on: true }); const hot = pc('hot');
  for (const set of [{ avg: 10 }, { spread: 90 }, { limit: 30 }, { avg: 2 }, { spread: 5 }]) { s = reload(L.changeFlip(s, set)); assert.deepEqual([pc('stop'), pc('lose'), pc('hot')].map((x) => x.toFixed(9)), [5, 20, hot].map((x) => x.toFixed(9))); }
  op({ type: 'pin', k: 'stop', on: false }); op({ type: 'chance', k: 'lose', percent: null }); assert.deepEqual(s.flip.settings.pins.map((x) => x.k), ['hot']);
  // STOP だけは残る。ほかを全部消しても2項目は必要
  for (const k of kinds().filter((x) => x !== 'stop').slice(1)) op({ type: 'remove', k });
  op({ type: 'remove', k: '+1' }, 'few'); assert.deepEqual(kinds(), ['stop', '+1']);
  // 固定だけで100%を超えるときは、古い固定から外す
  s = L.newSave(); op({ type: 'chance', k: 'x2', percent: 60 }); op({ type: 'chance', k: 'x3', percent: 50 }); assert.deepEqual(s.flip.settings.pins, [{ k: 'x3', p: 500 }]);
  const on = flipTo(L.pickFlip(s, 1), '+1');
  for (const o of [{ type: 'add', k: '+9' }, { type: 'pin', k: 'x2', on: true }]) assert.deepEqual(L.editFight(on, o), { save: on, error: 'locked' });
});

test('フリップ：ゲーム開始時の盤を保存し、途中では変わらない。次のゲームから新しい設定になる', () => {
  let s = L.changeFlip(F0(), { avg: 9, spread: 80 });
  const t = s.flip.game.table;
  s = reload(flipTo(s, '+3')); assert.equal(L.changeFlip(s, { avg: 3, spread: 0, limit: 30, items: null }), s);
  const moved = keep(s); Object.assign(moved.flip.settings, { avg: 3, spread: 50 });      // ほかの方法で設定だけが変わっても
  const u = L.sanitize(moved); assert.deepEqual(u.flip.game.table, t);
  const next = L.clearFlip(flipTo(u, 'stop')).flip.game.table;
  assert.notDeepEqual(next, t); near(share(next, 'stop'), L.flipStats(fset({ avg: 3 })).odds[0].p, 2e-6);
});

test('フリップ：マスの効果。下限1・÷2の切り上げ・上限・盾の重複', () => {
  const st = (P, sh, k, limit) => { const r = L.flipStep(P, sh, k, limit || 100); return [r.P, r.shield, r.end, r.guard, r.hot]; };
  assert.deepEqual(st(3, false, '+5'), [8, false, null, null, false]);
  assert.deepEqual(st(3, true, 'x3'), [9, true, null, null, false]);
  for (const [P, v] of [[1, 1], [2, 1], [3, 2], [7, 4], [8, 4]]) assert.equal(st(P, false, '/2')[0], v);
  for (const [P, v] of [[1, 1], [2, 1], [3, 1], [4, 2]]) assert.equal(st(P, false, '-2')[0], v);
  for (const limit of [30, 50, 100]) {
    assert.deepEqual(st(limit - 1, false, '+1', limit), [limit, false, 'max', null, false], 'ちょうど上限');
    assert.deepEqual(st(limit - 1, true, 'x5', limit), [limit, true, 'max', null, false], '上限を超える');
    assert.equal(st(limit - 2, false, '+1', limit)[2], null);
  }
  for (const k of ['lose', 'reverse']) { assert.deepEqual(st(8, false, k), [8, false, k, null, false]); assert.deepEqual(st(8, true, k), [8, false, null, k, false]); }
  for (const sh of [false, true]) assert.deepEqual(st(8, sh, 'stop'), [8, sh, 'stop', null, false], 'STOP は盾があっても終わる');
  assert.deepEqual(st(8, false, 'shield'), [8, true, null, null, false]);
  assert.deepEqual(st(8, true, 'shield'), [11, true, null, null, false], '盾の重複は＋3');
  for (const sh of [false, true]) assert.deepEqual(st(8, sh, 'hot'), [8, sh, null, null, true]);
  assert.deepEqual([['/2', 3], ['-2', 1], ['x5', 30], ['/2', 4], ['-2', 3]].map(([k, P]) => L.flipStep(P, false, k, 100).edge), ['up', 'low', 'high', null, null]);
});

test('フリップ：勝った人を選び、スタート盤を必ず回してから、STOPに止まるまで勝負盤を回す', () => {
  let s = L.newSave();
  assert.equal(L.beginFlip(s), s, '選ぶ前は回せない');
  assert.equal(L.pickFlip(s, 9), s);
  s = L.pickFlip(L.pickFlip(s, 1), 2);
  assert.equal(s.flip.game.winner, 2, '回す前は選び直せる');
  s = flipTo(s, '+3');
  assert.deepEqual([s.flip.game.P, s.flip.game.wheel], [3, 'fight']);
  assert.equal(L.pickFlip(s, 1), s, '回したあとは変えられない');
  s = flipRun(s, '+5', 'x2');
  assert.deepEqual(s.flip.game.steps.map((x) => [x.k, x.P]), [['+3', 3], ['+5', 8], ['x2', 16]]);
  assert.equal(L.clearFlip(s), s, '途中では次へ進めない');
  s = flipTo(s, 'stop');
  assert.deepEqual([s.flip.game.finished.result, s.flip.game.finished.pay, s.flip.game.finished.delta, sums(s)], ['stop', 1600, 1600, [-1600, 1600]]);
  assert.equal(L.beginFlip(s), s, '終わったゲームは回せない');
  const id = s.flip.game.id;
  s = L.clearFlip(s);
  assert.deepEqual([s.flip.game.winner, s.flip.game.P, s.flip.game.wheel], [null, 0, 'start']); assert.notEqual(s.flip.game.id, id);
  s = flipRun(L.pickFlip(s, 1), '+5', 'shield', 'stop');
  assert.deepEqual([s.flip.game.finished.result, sums(s)], ['stop', [-1100, 1100]], '盾を持っていても、STOP で終わる');
});

test('フリップ：盾は没収か逆払いを1回だけ防ぎ、獲得予定はそのまま。次は防げない', () => {
  for (const k of ['lose', 'reverse']) {
    let s = flipRun(F0(), '+5', 'shield');
    assert.deepEqual([s.flip.game.P, s.flip.game.shield], [5, true]);
    s = flipTo(s, 'shield');
    assert.deepEqual([s.flip.game.P, s.flip.game.shield], [8, true], '重複は＋3。盾は1つのまま');
    s = flipTo(s, k);
    assert.deepEqual([s.flip.game.P, s.flip.game.shield, s.flip.game.finished, s.flip.game.steps.at(-1).guard], [8, false, null, k]);
    s = flipTo(s, k);
    assert.deepEqual([s.flip.game.finished.result, sums(s)], [k, k === 'lose' ? [0, 0] : [-800, 800]]);
  }
});

test('激アツステージ：突入盤で必ず当たり、3回続けて外れるまで続く。3連チャンで超激アツに上がり、勝負盤には戻らない', () => {
  for (const sh of [false, true]) {
    const at = (s) => { const g = s.flip.game; return [g.P, g.wheel, g.stage.t, g.stage.left, g.shield]; };
    let s = reload(flipTo(flipAt(F0(), 8, sh), 'hot'));
    assert.deepEqual(at(s), [8, 'enter', 0, 3, sh]); assert.equal(L.flipStage(s.flip.game).n, 0);
    const go = (k, ...want) => { const a = reload(L.beginFlip(s, boardOf(s).cells.indexOf(k))), r = L.commitFlip(a, a.flip.game.pending.id); s = reload(r.save); if (want.length) assert.deepEqual(at(s), want.concat(sh), k); return r.outcome.step; };
    go('+3', 11, 'hot1', 1, 3);
    go('miss', 11, 'hot1', 1, 2); go('miss', 11, 'hot1', 1, 1);
    assert.deepEqual([go('+2', 13, 'hot1', 2, 3)].map((x) => [x.hit, x.last, x.up]), [[true, true, false]], '残り1回での当たり');
    go('miss', 13, 'hot1', 2, 2);
    assert.deepEqual([go('+5', 18, 'hot2', 3, 3)].map((x) => [x.last, x.up]), [[false, true]], '昇格。残りは3回に戻る');
    go('miss', 18, 'hot2', 3, 2); assert.equal(go('+10', 28, 'hot2', 4, 3).up, false);
    go('miss'); go('miss'); assert.equal(s.flip.game.finished, null);
    assert.equal(go('miss').end, 'stage');
    const g = s.flip.game, f = g.finished;
    assert.deepEqual([f.result, f.pay, f.delta, f.stage, sums(s)], ['stage', 2800, 2800, { n: 4, from: 8, to: 28, super: true }, [2800, -2800]]);
    assert.deepEqual([g.shield, s.flip.history[0].stage, s.flip.best, L.beginFlip(s)], [sh, f.stage, 4, s], '盾は使わない');
    assert.deepEqual(g.steps.map((x) => x.k), ['+1', 'hot', '+3', '+2', '+5', '+10'], 'ハズレは、計算の履歴に残さない');
    const u = reload(L.undoFlip(s, g.id)); assert.deepEqual([sums(u), u.flip.best], [[0, 0], 0], '取り消すと、最高連チャンも戻る');
    // 上限に達したら MAX
    for (const [wheel, k, stage] of [['enter', 'x2', { from: 60, t: 0, left: 3 }], ['hot1', 'x2', { from: 20, t: 2, left: 1 }], ['hot2', 'x3', { from: 20, t: 5, left: 2 }]]) {
      const m = reload(flipTo(flipAt(F0(), 60, sh, wheel, stage), k));
      assert.deepEqual([m.flip.game.finished.result, m.flip.game.finished.stage, sums(m)], ['max', { n: stage.t + 1, from: stage.from, to: 100, super: stage.t + 1 >= 3 }, [10000, -10000]]);
    }
  }
});

test('激アツステージ：逆払いに止まると、盾があっても、獲得予定の点数を払って終わる。突入盤にはない', () => {
  for (const sh of [false, true]) for (const [wheel, stage] of [['hot1', { from: 5, t: 2, left: 3 }], ['hot2', { from: 5, t: 6, left: 1 }]]) {
    const a = F0({}, 4), s0 = flipAt(Object.assign({}, a, { flip: Object.assign({}, a.flip, { game: Object.assign({}, a.flip.game, { payers: [2, 3] }) }) }), 20, sh, wheel, stage);
    const s = reload(flipTo(s0, 'reverse')), g = s.flip.game, f = g.finished, e = { n: stage.t, from: 5, to: 20, super: wheel === 'hot2' };
    assert.deepEqual([f.result, f.pay, f.delta, f.stage, sums(s)], ['reverse', 2000, -4000, e, [-4000, 2000, 2000, 0]]);
    assert.deepEqual([g.shield, g.P, g.steps.map((x) => x.k), s.flip.history[0].stage, s.flip.best], [sh, 20, ['+1', 'reverse'], e, stage.t]);
    assert.deepEqual(sums(reload(L.undoFlip(s, g.id))), [0, 0, 0, 0]);
  }
  assert.ok(!boardOf(L.newSave(), 'enter').cells.includes('reverse'));
});

test('激アツステージ：実際の処理で3万回入っても、点数は減らず、0以下で終わるのは逆払いだけ。収支の合計は0', () => {
  for (const [len, limit, n, back] of [['std', 100, 2, true], ['short', 30, 3, true], ['long', 50, 10, true], ['std', 100, 2, false]]) {
    const made = F0({ len, limit, pay: 'all' }, n), first = Object.assign({}, made, { flip: Object.assign({}, made.flip, { game: Object.assign({}, made.flip.game, { back }) }) });
    let lost = 0;
    for (let i = 0; i < 10000; i++) {
      const P = 1 + (i % (limit - 1)), key = flipAt(first, P, i % 2 === 0, 'enter', { from: P, t: 0, left: 3 });
      let s = key, misses = 0;
      while (!s.flip.game.finished) {
        const g = s.flip.game; s = L.beginFlip(s); const k = s.flip.game.pending.cell; s = L.commitFlip(s, s.flip.game.pending.id).save;
        const q = s.flip.game, out = k === 'miss' || k === 'reverse'; misses = k === 'miss' ? misses + 1 : k === 'reverse' ? misses : 0;
        assert.ok(q.P >= g.P && q.stage.from === P && (out ? q.P === g.P && q.stage.t === g.stage.t : q.P > g.P && q.stage.t === g.stage.t + 1));
        assert.equal(q.stage.left, 3 - misses); if (!q.finished) assert.equal(q.wheel, q.stage.t < 3 ? 'hot1' : 'hot2');
      }
      const f = s.flip.game.finished, rev = f.result === 'reverse';
      if (rev) lost++;
      assert.ok(['stage', 'max', 'reverse'].includes(f.result) && (rev ? back && f.delta < 0 && f.pay === s.flip.game.P * 100 : f.delta > 0) && f.stage.n >= 1 && f.stage.to > P); assert.equal(f.result === 'max', s.flip.game.P === limit);
      assert.equal(sums(s).reduce((a, b) => a + b), 0);
    }
    assert.equal(lost > 0, back);
  }
});

test('激アツの続きやすさ：平均値の指定を保つ。ゲームの途中は変えられず、始めたときのものを最後まで使う', () => {
  for (const spread of [50, 80]) {
    let s = L.changeFlip(L.newSave(), { avg: 7, spread });
    for (const len of FC.lens) { s = reload(L.changeFlip(s, { len })); assert.deepEqual([s.flip.settings.len, s.flip.settings.avg, s.flip.game.len], [len, 7, len]); near(L.flipStats(s.flip.settings).avg, 7, 1e-6); near(L.flipOutlook(s.flip.game), 7, 1e-4); }
  }
  const board = L.newSave().flip.game.table;
  for (const len of ['short', 'long']) assert.deepEqual(L.changeFlip(L.newSave(), { len }).flip.game.table, board, '平均値が自動なら、勝負盤は変わらない');
  for (const bad of ['x', null, 1]) assert.equal(L.changeFlip(L.newSave(), { len: bad }).flip.settings.len, 'std');
  const on = flipTo(F0({ len: 'long' }), '+5'); assert.equal(L.changeFlip(on, { len: 'short' }), on);
  const moved = keep(on); moved.flip.settings.len = 'short'; const t = L.sanitize(moved);
  assert.deepEqual([t.flip.game.len, t.flip.settings.len, L.clearFlip(flipTo(t, 'stop')).flip.game.len], ['long', 'short', 'short']);
  const p = L.savePreset(L.changeFlip(L.newSave(), { len: 'long' }), 'flip', 0, 'a'); assert.equal(L.loadPreset(L.changeFlip(p, { len: 'std' }), 'flip', 0).flip.settings.len, 'long');
});

test('激アツステージになる前の保存データを、途中・回転中・終了後・編集済みのどれからでも引き継ぐ', () => {
  const was = (s) => { const o = keep(s), F = o.flip; delete F.settings.len; delete F.settings.rev; delete F.best; delete F.game.len; delete F.game.back; delete F.game.stage; for (const h of F.history) delete h.stage; if (F.last) delete F.last.best; return o; };
  const hot = flipAt(F0({}, 3), 12, true, 'hot'); hot.flip.game.payers = [2];
  // 激アツ盤へ移っただけ：突入盤から
  let s = L.sanitize(was(hot)); reload(s);
  assert.deepEqual([s.flip.game.wheel, s.flip.game.stage, s.flip.game.P, s.flip.game.shield, s.flip.game.len], ['enter', { from: 12, t: 0, left: 3 }, 12, true, 'std']);
  assert.equal(s.flip.game.rotation >= 0, true); assert.equal(flipTo(s, '+5').flip.game.stage.t, 1);
  // 激アツ盤を回していた：保存した結果のまま、1連チャン目として残り3回から
  for (const [cell, index, P] of [['x2', 0, 24], ['+10', 1, 22], ['x5', -1, 60], ['+20', -1, 32]]) {
    const o = was(hot), cells = L.flipTable(o.flip.game, 'hot').cells; o.flip.game.pending = { id: 'p', wheel: 'hot', index: index < 0 ? cells.indexOf(cell) : cells.indexOf(cell), cell, offset: 0.1, omen: null };
    s = L.sanitize(o); reload(s); assert.deepEqual([s.flip.game.wheel, s.flip.game.pending.cell], ['hot', cell]);
    const a = reload(L.commitFlip(s, 'p').save).flip.game; assert.deepEqual([a.P, a.wheel, a.stage, a.shield], [P, 'hot1', { from: 12, t: 1, left: 3 }, true]);
  }
  const o = was(flipAt(F0(), 60, false, 'hot')); o.flip.game.pending = { id: 'p', wheel: 'hot', index: L.flipTable(o.flip.game, 'hot').cells.indexOf('x5'), cell: 'x5', offset: 0 };
  s = reload(L.commitFlip(L.sanitize(o), 'p').save); assert.deepEqual([s.flip.game.finished.result, s.flip.game.finished.stage], ['max', { n: 1, from: 60, to: 100, super: false }]); near(L.flipNext(s.flip.game), 1 - 0.7 ** 3, 1e-4);      // 逆払いのない、前の版の盤のまま
  // 勝負盤の途中：始めたときの盤のまま。盾なども変わらない
  const mid = was(flipAt(F0(), 9, true)), t = mid.flip.game.table = L.flipTable(L.changeFlip(L.newSave(), { avg: 9, spread: 80 }).flip.game, 'fight');
  s = reload(L.sanitize(mid)); assert.deepEqual([s.flip.game.table, s.flip.game.P, s.flip.game.shield, s.flip.game.stage], [t, 9, true, null]); assert.equal(flipTo(s, 'hot').flip.game.wheel, 'enter');
  // 終わったあと
  const done = was(flipTo(flipAt(F0(), 9), 'stop')); s = reload(L.sanitize(done)); assert.deepEqual([s.flip.game.finished, s.flip.history, s.flip.best], [done.flip.game.finished, done.flip.history, 0]);
  // 設定：標準のままなら新しい盤に、項目を編集した人はそのまま、出現率の固定だけの人は前の標準のまま
  const old = (set) => { const x = was(L.newSave()); Object.assign(x.flip.settings, set); return reload(L.sanitize(x)).flip; };
  assert.deepEqual([old({}).settings, old({}).game.table], [fset(), L.newSave().flip.game.table]);
  const items = [{ k: 'stop', p: 300 }, { k: 'x2', p: 500 }, { k: 'hot', p: 100 }, { k: 'lose', p: 100 }], e = old({ items });
  assert.deepEqual(e.settings, fset({ items })); for (const x of items) near(share(e.game.table, x.k), x.p / 1000, 1e-9);
  const pin = old({ pins: [{ k: 'hot', p: 20 }] }); near(L.flipStats(pin.settings).odds.find((x) => x.k === 'lose').p, 0.1, 1e-9); assert.equal(pin.settings.items.length, 14);
  // 壊れたステージ
  for (const bad of [{ from: 0, t: 1, left: 3 }, { from: 99, t: 1, left: 3 }, { from: 5, t: 3, left: 3 }, { from: 5, t: 1, left: 0 }, { from: 5, t: 1, left: 4 }, {}, 'x', null]) { const x = keep(flipAt(F0(), 20, false, 'hot1', { from: 5, t: 1, left: 2 })); x.flip.game.stage = bad; assert.equal(L.sanitize(x).flip.game.P, 0, JSON.stringify(bad)); }
});

test('激アツステージに逆払いがなかった頃のゲームは、盤も期待値もそのまま最後まで続ける', () => {
  const strip = (s) => { const o = keep(s); delete o.flip.game.back; return o; };
  for (const [wheel, stage] of [['enter', { from: 9, t: 0, left: 3 }], ['hot1', { from: 9, t: 1, left: 2 }], ['hot2', { from: 3, t: 4, left: 3 }], ['fight', null]]) {
    const s = reload(L.sanitize(strip(flipAt(F0(), 9, false, wheel, stage))));
    assert.deepEqual([s.flip.game.back, s.flip.game.wheel, s.flip.game.P], [false, wheel, 9]);
    if (wheel !== 'fight') assert.ok(!boardOf(s).cells.includes('reverse'));
  }
  // 回転中：同じマスに止まる。勝負盤から激アツに入っても、逆払いのない盤のまま
  const on = strip(flipAt(F0(), 9, false, 'hot1', { from: 9, t: 1, left: 1 })), cells = L.flipTable(Object.assign({}, on.flip.game, { back: false }), 'hot1').cells;
  cells.forEach((cell, index) => { const o = keep(on); o.flip.game.pending = { id: 'p', wheel: 'hot1', index, cell, offset: 0.2, omen: null }; const s = reload(L.sanitize(o)); assert.equal(s.flip.game.pending.index, index); const r = L.commitFlip(s, 'p'); assert.equal(r.outcome.cell, cell); reload(r.save); });
  const hot = flipTo(L.sanitize(strip(flipAt(F0(), 9))), 'hot'); assert.deepEqual([hot.flip.game.back, boardOf(hot, 'hot1').cells.includes('reverse')], [false, false]);
  // 次のゲームと、始める前のゲームは、新しい盤になる
  const end = flipTo(L.sanitize(strip(flipAt(F0(), 9))), 'stop'); assert.equal(L.clearFlip(end).flip.game.back, true);
  assert.deepEqual(L.sanitize(strip(L.newSave())).flip.game.back, true);
});

test('フリップ：上限に達したらMAXとして終わる', () => {
  for (const limit of [30, 50, 100]) {
    const s = flipTo(flipAt(F0({ limit, base: 70 }), limit - 1), 'x3');
    assert.deepEqual([s.flip.game.finished.result, s.flip.game.P, s.flip.game.finished.pay, sums(s)], ['max', limit, limit * 70, [limit * 70, -limit * 70]]);
  }
});

test('フリップ：2人・3人・10人のどの終わり方でも、収支の合計は0。取り消すと元に戻る', () => {
  for (const n of [2, 3, 10]) for (const end of ['stop', 'lose', 'reverse', 'max']) {
    let s = F0({ base: 300, pay: 'all' }, n);
    s = Object.assign({}, s, { flip: Object.assign({}, s.flip, { people: s.flip.people.map((x, i) => Object.assign({}, x, { sum: i ? 100 : -100 * (n - 1) })) }) });
    const was = sums(s);
    s = L.pickFlip(s, n); s = flipAt(s, end === 'max' ? 99 : 7);
    s = flipTo(s, end === 'max' ? '+1' : end);
    const f = s.flip.game.finished, P = end === 'max' ? 100 : 7, sign = end === 'lose' ? 0 : end === 'reverse' ? -1 : 1;
    assert.equal(f.result, end);
    assert.deepEqual([f.pay, f.delta], [Math.abs(sign) * P * 300, sign * P * 300 * (n - 1)].map((x) => x + 0), `${n}人 ${end}`);
    assert.deepEqual(sums(s), was.map((x, i) => x + sign * P * 300 * (i === n - 1 ? n - 1 : -1)));
    assert.equal(sums(s).reduce((a, b) => a + b), 0);
    assert.equal(f.rows.reduce((a, r) => a + r[2], 0), 0);
    reload(s);
    const id = s.flip.game.id, u = L.undoFlip(s, id);
    assert.deepEqual([sums(u), u.flip.last, u.flip.history, u.flip.game.finished], [was, null, [], null]);
    assert.equal(L.undoFlip(u, id), u, '取り消しは1度だけ');
    const next = L.undoFlip(L.clearFlip(s), id);
    assert.deepEqual(sums(next), was, '次へ進んだあとでも、回す前なら取り消せる');
    const on = flipTo(L.pickFlip(L.clearFlip(s), 1), '+1');
    assert.equal(L.undoFlip(on, id), on, 'ゲームの途中は取り消せない'); assert.equal(L.resetFlip(on), on);
    assert.deepEqual(sums(L.resetFlip(s)), was.map(() => 0));
    assert.equal(L.undoFlip(L.resetFlip(s), id).flip.people.every((x) => x.sum === 0), true, 'リセットのあとは取り消せない');
  }
});

test('フリップ：二重抽選・二重確定・二重精算が起きず、どの場面で再読込しても同じ結果', () => {
  let s = reload(F0({ base: 250, limit: 50, avg: 6, spread: 70, pay: 'all' }, 4));
  const begun = L.beginFlip(s);
  assert.equal(L.beginFlip(begun), begun);
  for (const t of [begun, reload(begun)]) {
    const r = L.commitFlip(t, begun.flip.game.pending.id);
    assert.equal(r.outcome.cell, begun.flip.game.pending.cell);
    assert.equal(L.commitFlip(r.save, begun.flip.game.pending.id).outcome, null);
    assert.deepEqual(reload(r.save).flip.game.P, r.save.flip.game.P);
  }
  s = reload(flipTo(s, '+5')); s = reload(flipTo(s, 'shield')); s = reload(L.beginFlip(s, boardOf(s).cells.indexOf('x3'))); s = reload(L.commitFlip(s, s.flip.game.pending.id).save);
  assert.deepEqual([s.flip.game.P, s.flip.game.shield], [15, true]);
  const spin = L.beginFlip(s);
  assert.equal(L.commitFlip(spin, 'x').save, spin, '別の抽選の確定は無視');
  const done = reload(flipTo(s, 'stop'));
  assert.equal(L.beginFlip(done), done);
  assert.deepEqual(sums(done), [15 * 250 * 3, -3750, -3750, -3750]);
  assert.equal(done.flip.history.length, 1);
  // 針の位置は、止まったマスの中
  for (const key of ['start', 'fight', 'enter', 'hot1', 'hot2']) boardOf(F0(), key).cells.forEach((k, i) => {
    const t = { enter: 0, hot1: 1, hot2: 3 }[key], a = L.beginFlip(flipAt(F0(), key === 'start' ? 0 : 5, false, key, t === undefined ? null : { from: 5, t, left: 3 }), i), p = a.flip.game.pending;
    const w = boardOf(a).w;
    assert.equal(L.indexAt(L.stopAngle(p.index, p.offset, w), w), i);
    assert.ok(Math.abs(p.offset) <= 0.5 - L.CONFIG.stopMargin);
  });
});

test('フリップ：ゲームの途中は、どの設定も変えられない', () => {
  let s = F0({ base: 200, limit: 30 });
  assert.deepEqual([s.flip.game.base, s.flip.game.limit, s.flip.game.winner], [200, 30, 1], '回す前なら反映され、選んだ人はそのまま');
  for (const t of [L.beginFlip(s), flipTo(s, '+2')]) {
    for (const op of [{ type: 'add' }, { type: 'remove', id: 2 }, { type: 'name', id: 1, name: 'A' }]) assert.deepEqual(L.editFlip(t, op), { save: t, error: 'locked' });
    assert.equal(L.changeFlip(t, { base: 5, limit: 100, avg: 9, spread: 10, turns: 3, items: null }), t);
  }
  for (const [v, want] of [[0, 1], [-5, 1], [2e9, 1e6], [12.7, 12], ['x', 12], [NaN, 12]]) { s = L.changeFlip(s, { base: v }); assert.equal(s.flip.settings.base, want); assert.equal(s.flip.game.base, want); }
  assert.equal(L.changeFlip(s, { limit: 77 }).flip.settings.limit, 30);
});

test('フリップ：参加者は2〜10人。名前の変更、収支が残った人の退出と復帰、合計は0のまま', () => {
  let s = L.newSave();
  const op = (o, error) => { const r = L.editFlip(s, o); assert.equal(r.error, error || null, JSON.stringify(o)); if (error) assert.equal(r.save, s); s = reload(r.save); assert.equal(sums(s).reduce((a, b) => a + b, 0), 0); };
  op({ type: 'remove', id: 1 }, 'few');
  op({ type: 'name', id: 1, name: '  たろう\n ' }); assert.equal(s.flip.people[0].name, 'たろう');
  op({ type: 'name', id: 2, name: 'たろう' }, 'duplicate'); op({ type: 'name', id: 2, name: '  ' }, 'empty'); op({ type: 'name', id: 99, name: 'a' }, 'missing');
  op({ type: 'name', id: 2, name: 'あいうえおかきくけこさしす' }); assert.equal(s.flip.people[1].name, 'あいうえおかきくけこ');
  op({ type: 'add' }); op({ type: 'add' });
  assert.deepEqual(s.flip.people.map((x) => x.id), [1, 2, 3, 4]);
  s = L.changeFlip(s, { pay: 'all' });
  s = L.pickFlip(s, 3); op({ type: 'remove', id: 3 }); assert.equal(s.flip.game.winner, null, '選んだ人が抜けたら選び直す');
  s = flipRun(L.pickFlip(s, 4), '+5', 'stop');
  s = L.clearFlip(s); assert.deepEqual(sums(s), [-500, -500, 1000]);
  op({ type: 'remove', id: 4 }); assert.deepEqual(s.flip.people.map((x) => [x.id, x.sum, x.out]), [[1, -500, false], [2, -500, false], [4, 1000, true]]);
  const id = s.flip.last.id, u = reload(L.undoFlip(s, id)); assert.deepEqual(u.flip.people.map((x) => [x.id, x.sum]), [[1, 0], [2, 0]], '取り消して0になった抜けた人は消える');
  const g = flipRun(L.pickFlip(s, 1), '+1', 'stop'); assert.deepEqual(sums(g), [-400, -600, 1000], '抜けた人は精算に入らない');
  op({ type: 'back', id: 4 }); assert.equal(s.flip.people[2].out, false); op({ type: 'back', id: 4 }, 'missing');
  while (s.flip.people.length < 10) op({ type: 'add' });
  op({ type: 'add' }, 'full');
  s = L.resetFlip(s); assert.ok(sums(s).every((x) => x === 0));
});

test('フリップ：保存データがない・壊れていても動き、合計は必ず0', () => {
  const base = keep(flipRun(F0({ base: 50, pay: 'all' }, 3), '+5', 'x2')), bad = (fn) => { const o = keep(base); fn(o.flip); return L.sanitize(o).flip; };
  const old = keep(base); delete old.flip;
  const fresh = L.sanitize(old);
  assert.deepEqual([fresh.flip.people.length, fresh.flip.settings, fresh.flip.game.P], [2, FC.defaults, 0]);
  const same = keep(base); delete same.flip; const back = keep(fresh); delete back.flip; assert.deepEqual(back, same, '連チャンとレートは変わらない');
  for (const fn of [(f) => { f.game.P = 5000; }, (f) => { f.game.wheel = 'x'; }, (f) => { f.game.winner = 9; }, (f) => { f.game.steps = 3; }, (f) => { f.game = null; }, (f) => { f.game.pending = { id: 1 }; }, (f) => { f.game.P = 0; }]) assert.equal(bad(fn).game.P, 0);
  assert.deepEqual(bad((f) => { f.people[0].sum = 7; }).people.map((x) => x.sum), [0, 0, 0]);
  for (const fn of [(f) => { f.people = f.people.slice(0, 1); }, (f) => { f.people[1].id = 1; }, (f) => { f.people[1].name = ''; }, (f) => { f.people = 'x'; }]) assert.equal(bad(fn).people.length, 2);
  for (const v of [null, 3, 'x', []]) assert.equal(L.sanitize(Object.assign(keep(base), { flip: v })).flip.game.P, 0);
  for (const fn of [(x) => { x.avg = 'x'; }, (x) => { x.spread = {}; }, (x) => { x.items = [{ k: 'stop', p: 1000 }]; }, (x) => { x.items = [{ k: '+1', p: 500 }, { k: '+2', p: 500 }]; }, (x) => { x.items = [{ k: 'stop', p: 49 }, { k: '+2', p: 951 }]; }, (x) => { x.items = 3; }, (x) => { x.pins = [{ k: 'x2', p: 1 }]; }, (x) => { x.pins = null; }]) {
    assert.deepEqual(bad((f) => fn(f.settings)).settings, base.flip.settings);
  }
  for (const t of [null, {}, { cells: ['stop'], w: [5] }, { cells: ['zero'], w: [FULL] }, { cells: ['+1'], w: [FULL] }]) { const g = bad((f) => { f.game.table = t; }).game; assert.deepEqual([g.P, g.table], [10, L.newSave().flip.game.table], '盤だけ壊れていたら、今の設定の盤で続ける'); }
  // 盤が変わっても、回転前に決めたマスのまま
  const at = (k) => boardOf(F0(), 'fight').cells.indexOf(k), s = L.beginFlip(flipAt(F0(), 5), at('x5')), moved = keep(s); moved.flip.game.pending.index = 0;
  assert.equal(L.sanitize(moved).flip.game.pending.index, at('x5'));
  moved.flip.game.pending.cell = 'x9'; assert.equal(L.sanitize(moved).flip.game.pending, null);
});

test('フリップ：受け取るボタンがあった頃の保存データを、選択中・回転中・終了後のどれからでも引き継ぐ', () => {
  const P = (id, name, sum) => ({ id, name, sum, out: false }), st = (k, p, shield) => ({ k, P: p, shield, guard: null, edge: null });
  const old = (game, settings) => L.sanitize(Object.assign(keep(L.newSave()), { flip: {
    settings: Object.assign({ base: 300, limit: 50, showAvg: true }, settings), people: [P(1, 'A', 3000), P(2, 'B', -1500), P(3, 'C', -1500)], next: 4,
    game: Object.assign({ id: 'g2', winner: 2, base: 300, limit: 50, wheel: 'fight', P: 6, shield: true, steps: [st('+3', 3, false), st('shield', 3, true), st('x2', 6, true)], cut: false, rotation: 315.4, pending: null, finished: null }, game),
    history: [{ id: 'g1', result: 'take', name: 'A', P: 5, pay: 1500, delta: 3000, n: 3 }], last: { id: 'g1', rows: [[1, 3000], [2, -1500], [3, -1500]] },
  } })), std = L.newSave().flip.game.table, same = (s) => { assert.deepEqual(s.flip.history[0].result, 'take'); assert.deepEqual(sums(s), [3000, -1500, -1500]); assert.deepEqual(s.flip.game.table, std); assert.deepEqual(s.flip.settings, fset({ base: 300, limit: 50 })); reload(s); };
  let s = old({}); same(s);
  assert.deepEqual([s.flip.game.P, s.flip.game.shield, s.flip.game.winner, s.flip.game.wheel], [6, true, 2, 'fight'], '選択中：そのまま勝負盤で続ける');
  assert.deepEqual(sums(flipTo(s, 'stop')), [1200, 2100, -3300]);
  // 昔の勝負盤の18マスのどれで回転中でも、保存した結果のまま終わる
  'lose +2 x2 /2 +5 x3 -2 +3 shield lose +1 x5 reverse +2 x2 +3 hot +5'.split(' ').forEach((cell, index) => {
    s = old({ shield: false, pending: { id: 'p', wheel: 'fight', index, cell, offset: 0.1 } }); same(s);
    const p = s.flip.game.pending, r = L.commitFlip(s, 'p'); assert.equal(std.cells[p.index], cell); assert.equal(r.outcome.cell, cell); assert.equal(r.save.flip.game.P, L.flipStep(6, false, cell, 50).P);
  });
  s = old({ wheel: 'hot', pending: { id: 'p', wheel: 'hot', index: 3, cell: '+20', offset: -0.2 } }); same(s); s = L.commitFlip(s, 'p').save; assert.deepEqual([s.flip.game.P, s.flip.game.wheel, s.flip.game.stage.t], [26, 'hot1', 1]);
  s = old({ wheel: 'start', P: 0, shield: false, steps: [], pending: { id: 'p', wheel: 'start', index: 3, cell: '+5', offset: 0 } }); same(s); assert.equal(L.commitFlip(s, 'p').save.flip.game.P, 5);
  s = old({ wheel: 'start', P: 0, shield: false, steps: [], winner: null }); same(s);
  s = old({ id: 'g1', winner: 1, P: 5, shield: false, steps: [st('+5', 5, false)], finished: { result: 'take', pay: 1500, delta: 3000, rows: [[1, 'A', 3000], [2, 'B', -1500], [3, 'C', -1500]] } }); same(s);
  assert.equal(s.flip.game.finished.result, 'take'); assert.deepEqual(sums(L.undoFlip(s, 'g1')), [0, 0, 0]); assert.equal(L.clearFlip(s).flip.game.wheel, 'start');
});

/* ---- 払う人 ---- */
const pays = (s) => L.flipPayers(s.flip), pay = (s, ...ids) => ids.reduce((a, id) => L.payFlip(a, id), s);
test('フリップ 払う人：4人・基準100・8倍で、払う人を2人選んだ場合と総取りの精算が仕様どおり', () => {
  const run = (set, end, ...ids) => flipTo(flipAt(pay(F0(set, 4), ...ids), 8), end);
  let s = run({}, 'stop', 2, 3);
  assert.deepEqual(sums(s), [1600, -800, -800, 0]);
  assert.deepEqual([s.flip.game.finished.pay, s.flip.game.finished.delta], [800, 1600]);
  assert.deepEqual(s.flip.game.finished.rows, [[1, 'プレイヤー1', 1600], [2, 'プレイヤー2', -800], [3, 'プレイヤー3', -800]], '回した人と払う人だけ');
  assert.deepEqual(s.flip.last.rows, [[1, 1600], [2, -800], [3, -800]]);
  const h = s.flip.history[0];
  assert.deepEqual([h.name, h.payers, h.ids, h.all, h.n], ['プレイヤー1', ['プレイヤー2', 'プレイヤー3'], [1, 2, 3], false, 3]);
  assert.deepEqual(sums(run({}, 'reverse', 2, 3)), [-1600, 800, 800, 0]);
  assert.deepEqual(sums(run({}, 'lose', 2, 3)), [0, 0, 0, 0]);
  s = run({ pay: 'all' }, 'stop');
  assert.deepEqual(sums(s), [2400, -800, -800, -800]); assert.equal(s.flip.history[0].all, true);
  assert.deepEqual(sums(run({ pay: 'all' }, 'reverse')), [-2400, 800, 800, 800]);
  assert.deepEqual(sums(flipTo(flipAt(pay(F0({}, 4), 4), 99), 'x2')), [10000, 0, 0, -10000], 'MAX。払う人は1人でもよい');
});

test('フリップ 払う人：参加者2〜10人、払う人1〜9人のすべての組み合わせで、増減の合計は0。取り消すと元に戻る', () => {
  let games = 0;
  for (let n = 2; n <= 10; n++) {
    const first = F0({ base: 130 }, n), was = first.flip.people.map((x, i) => (i ? 10 : -10 * (n - 1))), set = { people: first.flip.people.map((x, i) => Object.assign({}, x, { sum: was[i] })) };
    const ready = Object.assign({}, first, { flip: Object.assign({}, first.flip, set) });
    for (let w = 1; w <= n; w++) for (let m = 1; m < 1 << (n - 1); m++) for (const end of ['stop', 'reverse', 'lose', 'max']) {
      games++;
      const rest = ready.flip.people.map((x) => x.id).filter((x) => x !== w), ids = rest.filter((x, i) => m & (1 << i));
      let s = L.pickFlip(ready, w);
      if (n > 2) s = pay(s, ...ids);
      const a = flipTo(flipAt(s, end === 'max' ? 99 : 6), end === 'max' ? '+1' : end), d = sums(a).map((x, i) => x - was[i]), P = end === 'max' ? 100 : 6, k = end === 'lose' ? 0 : end === 'reverse' ? -1 : 1;
      assert.equal(d.reduce((x, y) => x + y), 0);
      assert.deepEqual(d, a.flip.people.map((x) => (x.id === w ? k * P * 130 * ids.length : ids.includes(x.id) ? -k * P * 130 : 0) + 0), `${n}人 回す人${w} 払う人${ids}`);
      assert.deepEqual(a.flip.game.finished.rows.map((r) => r[0]), ready.flip.people.map((x) => x.id).filter((x) => x === w || ids.includes(x)));
      assert.deepEqual(sums(L.undoFlip(a, a.flip.game.id)), was);
    }
  }
  assert.equal(games, 4 * [2, 3, 4, 5, 6, 7, 8, 9, 10].reduce((a, n) => a + n * (2 ** (n - 1) - 1), 0));
});

test('フリップ 払う人：1人以上選ぶまで回せず、スタート盤を回すと確定して変えられない', () => {
  let s = L.pickFlip(F0({}, 4), null);
  assert.equal(L.flipAsk(s.flip), 'winner'); assert.equal(L.payFlip(s, 2), s, '回す人が先');
  s = L.pickFlip(s, 1);
  assert.deepEqual([L.flipAsk(s.flip), pays(s)], ['payers', []]); assert.equal(L.beginFlip(s), s, '誰も選んでいない');
  for (const id of [1, 9, null]) assert.equal(L.payFlip(s, id), s, '回す人・いない人は選べない');
  s = pay(s, 3, 2); assert.deepEqual(pays(s), [2, 3]); s = pay(s, 3); assert.deepEqual(pays(s), [2], '押すたびに選ぶ・外す');
  s = pay(s, 'all'); assert.deepEqual(pays(s), [2, 3, 4]); s = pay(s, 'all'); assert.deepEqual(pays(s), []); s = pay(s, 2, 4);
  assert.deepEqual(pays(reload(s)), [2, 4], '選んでいる途中で再読込しても残る');
  for (const t of [L.beginFlip(s), flipTo(s, '+5'), L.beginFlip(flipTo(s, '+5'))]) {
    assert.deepEqual([t.flip.game.payers, pays(reload(t)), L.flipAsk(t.flip)], [[2, 4], [2, 4], null]);
    assert.equal(L.payFlip(t, 3), t); assert.equal(L.payFlip(t, 'all'), t); assert.equal(L.changeFlip(t, { pay: 'all' }), t); assert.equal(L.pickFlip(t, null), t);
  }
  s = L.pickFlip(s, null); assert.deepEqual([L.flipAsk(s.flip), pays(s)], ['winner', []], '選び直すと、回す人から');
});

test('フリップ 払う人：総取りと2人のときは、選ばずに、ほかの全員が払う人になる', () => {
  let s = L.pickFlip(F0({}, 2), 2);
  assert.deepEqual([L.flipAsk(s.flip), pays(s)], [null, [1]]); assert.equal(L.beginFlip(s).flip.game.all, false);
  s = L.changeFlip(s, { pay: 'all' }); assert.deepEqual([L.flipAsk(s.flip), pays(s), L.beginFlip(s).flip.game.all], [null, [1], true]);
  s = pay(F0({}, 4), 3);
  let all = L.changeFlip(s, { pay: 'all' }); assert.deepEqual([all.flip.game.winner, L.flipAsk(all.flip), pays(all)], [1, null, [2, 3, 4]], '払う人を選ぶ画面で切り替えても、回す人はそのまま');
  assert.deepEqual([L.flipAsk(L.changeFlip(all, { pay: 'pick' }).flip), pays(L.changeFlip(all, { pay: 'pick' }))], ['payers', [3]], '戻すと、選びかけのまま');
  all = L.editFlip(all, { type: 'add' }).save; assert.deepEqual(L.beginFlip(all).flip.game.payers, [2, 3, 4, 5], '確定するときの参加者から作る');
  assert.equal(L.changeFlip(s, { pay: 'x' }).flip.settings.pay, 'pick');
  for (const patch of [{ base: 500 }, { limit: 30 }, { avg: 8 }, { spread: 90 }]) assert.deepEqual(pays(L.changeFlip(s, patch)), [3], '設定を変えても選びかけは残る');
  assert.deepEqual(pays(L.editFight(s, { type: 'add', k: 'x4' }).save), [3]);
});

test('フリップ 払う人：前回の参加者のうち、今回の回す人以外で、今もいる人を最初から選んでおく', () => {
  let s = flipRun(pay(F0({}, 5), 2, 4), '+5', 'stop');
  s = L.clearFlip(s);
  const from = (x, id) => pays(L.pickFlip(x, id));
  assert.deepEqual([from(s, 1), from(s, 2), from(s, 3)], [[2, 4], [1, 4], [1, 2, 4]], '前回払った人が回す人になる場合も正しい');
  const gone = L.editFlip(s, { type: 'remove', id: 4 }).save;
  assert.deepEqual([from(gone, 1), from(gone, 3)], [[2], [1, 2]], '抜けた人は選ばない');
  assert.deepEqual(from(L.editFlip(gone, { type: 'back', id: 4 }).save, 1), [2, 4]);
  assert.deepEqual(from(L.undoFlip(s, s.flip.last.id), 1), [], '取り消したら、前回の記録もなくなる');
  assert.deepEqual(from(L.resetFlip(s), 1), [2, 4], '収支のリセットでは消えない');
  // 回す前に抜けた人は、払う人からも外す
  let t = pay(L.pickFlip(s, 1), 3); assert.deepEqual(pays(t), [2, 3, 4]);
  t = L.editFlip(t, { type: 'remove', id: 2 }).save; assert.deepEqual([t.flip.game.winner, pays(t), t.flip.game.payers], [1, [3, 4], [3, 4]]);
  t = L.editFlip(t, { type: 'remove', id: 1 }).save; assert.deepEqual([t.flip.game.winner, pays(t), L.flipAsk(t.flip)], [null, [], 'winner'], '回す人が抜けたら、両方を選び直す');
  t = L.pickFlip(t, 3); t = L.editFlip(t, { type: 'remove', id: 4 }).save; assert.deepEqual([pays(t), L.flipAsk(t.flip)], [[5], null], '2人になったら、残りの1人');
});

test('フリップ 払う人：払う人を選べなかった頃の保存データと、壊れたデータ', () => {
  const strip = (s) => { const o = keep(s), F = o.flip; delete F.settings.pay; delete F.game.payers; delete F.game.all; for (const h of F.history) { delete h.ids; delete h.payers; delete h.all; } return o; };
  const first = L.clearFlip(flipRun(F0({ pay: 'all' }, 4), '+5', 'stop')), on = flipRun(L.pickFlip(first, 2), '+3', 'x2');
  let s = L.sanitize(strip(on));
  assert.deepEqual([pays(s), s.flip.game.all, s.flip.game.P, s.flip.settings.pay], [[1, 3, 4], true, 6, 'pick'], '途中のゲームは、ほかの全員が払う人のまま');
  assert.deepEqual(sums(flipTo(s, 'stop')), [1500 - 600, -500 + 1800, -1100, -1100]);
  s = L.sanitize(strip(L.beginFlip(on))); assert.deepEqual(pays(s), [1, 3, 4]); assert.equal(L.commitFlip(s, s.flip.game.pending.id).outcome.cell, s.flip.game.pending.cell);
  s = L.sanitize(strip(L.pickFlip(first, 2))); assert.deepEqual([L.flipAsk(s.flip), pays(s)], ['payers', []], '回す前なら、払う人を選ぶところから');
  const done = strip(flipTo(on, 'stop')); s = L.sanitize(done);
  assert.deepEqual([pays(s), s.flip.history, s.flip.game.finished], [[1, 3, 4], done.flip.history, done.flip.game.finished], '終わったゲームと古い履歴はそのまま');
  assert.deepEqual(sums(L.undoFlip(s, s.flip.game.id)), [1500, -500, -500, -500]);
  for (const v of [[], [2], [9], [1, 1], ['1'], 'x', null]) { const o = keep(on); o.flip.game.payers = v; const r = L.sanitize(o).flip; assert.equal(r.game.P, 0, JSON.stringify(v)); assert.deepEqual(r.people, on.flip.people); }
  const o = keep(first); o.flip.history[0].ids = 'x'; o.flip.settings.pay = 3; const r = L.sanitize(o).flip; assert.deepEqual([r.history.length, 'ids' in r.history[0], r.settings.pay], [1, false, 'pick']);
});

test('フリップ：連チャンとレートとは独立していて、互いに影響しない', () => {
  const rest = (s) => { const c = Object.assign({}, s); delete c.flip; return c; };
  const a = L.beginSpin(L.beginRate(L.newSave()), 0);
  let s = L.pickFlip(L.changeFlip(a, { base: 777, limit: 30 }), 2);
  s = L.changeFlip(s, { avg: 7, spread: 20 }); s = L.editFight(s, { type: 'add', k: 'x4' }).save; s = flipRun(s, '+5', 'x2', 'stop'); s = L.resetFlip(L.undoFlip(L.clearFlip(s), s.flip.last.id)); s = L.editFlip(s, { type: 'add' }).save;
  assert.deepEqual(rest(s), rest(a));
  const f = s.flip;
  s = L.commitSpin(s, s.game.pending.id, 0.5).save; s = L.commitRate(s, s.rate.pending.id).save; s = L.changeRate(L.clearRate(s), { min: 50 }); s = L.changeSettings(s, { base: 5 }); s = L.resetRecords(s);
  assert.equal(s.flip, f);
});

test('フリップ：どの盤も、100万回の抽選の割合が配分の±0.2ポイント以内', () => {
  for (const key of ['start', 'fight', 'enter', 'hot1', 'hot2']) {
    const t = boardOf(L.newSave(), key), N = 1e6, n = t.w.map(() => 0);
    for (let i = 0; i < N; i++) n[L.drawIndex(t.w)]++;
    for (const k of new Set(t.cells)) near((t.cells.reduce((a, c, i) => a + (c === k ? n[i] : 0), 0) / N) * 100, share(t, k) * 100, 0.2, `${key} ${k}`);
  }
});

test('フリップ：実際の処理で100万ゲーム。平均5.30倍・激アツの平均連チャン3.04', () => {
  const N = 1e6, want = L.flipStats(fset()), first = F0({ base: 1 }), game = first.flip.game;
  let total = 0, plus = 0, max = 0, hot = 0, run = 0, back = 0;
  for (let i = 0; i < N; i++) {
    let s = first;
    while (!s.flip.game.finished) { s = L.beginFlip(s); s = L.commitFlip(s, s.flip.game.pending.id).save; }
    const f = s.flip.game.finished;
    total += f.delta; if (f.delta > 0) plus++; if (f.result === 'max') max++;
    if (f.stage) { hot++; run += f.stage.n; if (f.delta < 0) back++; assert.equal(f.delta < 0, f.result === 'reverse'); }
  }
  assert.equal(first.flip.game, game);
  near(total / N, want.avg, 0.07); near(run / hot, 3.039, 0.03); near(back / hot, want.back, 0.006); near((plus / N) * 100, want.plus * 100, 0.25); near((hot / N) * 100, want.hot * 100, 0.15); near((max / N) * 100, want.max * 100, 0.08);
});

/* ---------------- 予告 ---------------- */
const within = (a, b, d, m) => assert.ok(Math.abs(a - b) <= d, `${m}: ${a} と ${b}`);
const styled = (omen) => L.changeSettings(L.newSave(), { omen });
const good3 = () => { const s = styled('std'), g = s.game, f = s.flip.game; return {
  normal: L.goodShare(L.goodChain('normal', g.table.normal.cells), g.table.normal.w),
  kakuhen: L.goodShare(L.goodChain('kakuhen', g.table.kakuhen.cells), g.table.kakuhen.w),
  flip: L.goodShare(L.goodFlip('fight', f.table.cells, false), f.table.w),
}; };

test('予告：標準の盤での期待度が、決めた表と合う', () => {
  const q = good3(), want = { normal: [24, 51, 87, 100], kakuhen: [22, 49, 86, 100], flip: [25, 52, 88, 100] };
  within(q.normal, 0.17, 1e-9, '通常の良い結果'); within(q.kakuhen, 0.16, 1e-9, '確変中'); within(q.flip, 0.18, 1e-9, 'フリップ');
  for (const k in want) L.omenTable('std', q[k]).forEach((x, i) => within(x.rate * 100, want[k][i], 0.51, `${k} ${x.k}`));
  within(L.omenTable('sharp', q.normal)[0].rate * 100, 94, 0.5, 'メリハリ 通常'); within(L.omenTable('sharp', q.flip)[0].rate * 100, 94, 0.5, 'メリハリ フリップ');
  assert.deepEqual(L.omenTable('sharp', 0.2).map((x) => x.k), ['red', 'rainbow']);
  assert.deepEqual(L.omenTable('notice', 0.2).map((x) => [x.k, x.rate]), [['rainbow', 1]]);
  assert.deepEqual([L.omenTable('none', 0.2), L.omenTable('std', 0)], [[], []]);
});

test('予告：良い結果の決め方', () => {
  assert.deepEqual(L.goodChain('normal', ['stop', 'x2', 'x3', 'x9', 'kakuhen', 'super', 'zero', 'reverse']), [false, false, true, true, true, true, false, false]);
  assert.deepEqual(L.goodChain('super', ['x2', 'x5', 'stop', 'double', 'revive']), [false, true, false, true, true]);
  assert.deepEqual(L.goodFlip('fight', ['+4', '+5', '+20', 'x2', 'x3', 'shield', 'hot', '-5', '/2', 'stop', 'lose'], false), [false, true, true, false, true, true, true, false, false, false, false]);
  assert.deepEqual(L.goodFlip('fight', ['shield', 'hot'], true), [false, true]);      // 盾を持っていれば、盾のマスは＋3
  assert.deepEqual(L.goodFlip('start', ['+5'], false).concat(L.goodFlip('enter', ['x2', '+5'], false)), [false, false, false]);
  for (const key of ['hot1', 'hot2']) assert.deepEqual(L.goodFlip(key, ['+2', 'miss', 'x2', '+10', 'reverse'], false), [true, false, true, true, false], '激アツ中は、当たりすべて');
});

test('予告：スタート盤・突入盤・良い結果のない盤では出ない。回転前に保存し、再読込で変わらない', () => {
  const s = styled('std');
  for (let i = 0; i < 300; i++) {
    assert.equal(L.beginSpin(L.changeSettings(s, { kakuhen: false })).game.pending.omen, null);
    const f = L.pickFlip(s, 1);
    assert.equal(L.beginFlip(f).flip.game.pending.omen, null);
    assert.equal(L.beginFlip(Object.assign({}, f, { flip: Object.assign({}, f.flip, { game: Object.assign({}, f.flip.game, { P: 3, wheel: 'enter', stage: { from: 3, t: 0, left: 3 }, payers: [2] }) }) })).flip.game.pending.omen, null);
    const a = L.beginSpin(s);
    assert.deepEqual(L.sanitize(JSON.parse(JSON.stringify(a))).game.pending, a.game.pending);
    assert.equal(L.beginSpin(a), a);
  }
  assert.ok(!('omen' in L.beginRate(s).rate.pending));
});

test('予告：虹は良い結果だけ。保存データが壊れていても、虹を偽って出さない', () => {
  const s = styled('std'), cells = s.game.table.normal.cells, bad = cells.indexOf('x2'), good = cells.indexOf('kakuhen');
  assert.deepEqual(L.beginSpin(s, good, 'rainbow').game.pending.omen, { k: 'rainbow', late: false });
  assert.equal(L.beginSpin(s, bad, 'rainbow').game.pending.omen, null);
  assert.deepEqual(L.beginSpin(styled('notice'), good, 'rainbow').game.pending.omen, { k: 'rainbow', late: true });
  const a = JSON.parse(JSON.stringify(L.beginSpin(s, bad, 'red')));
  a.game.pending.omen.k = 'rainbow';
  assert.ok(!('omen' in L.sanitize(a).game.pending));
  for (const x of [1, 'red', {}, { k: 'pink', late: false }, { k: 'red' }]) { a.game.pending.omen = x; const r = L.sanitize(a).game.pending; assert.ok(!('omen' in r) && r.index === bad); }
  delete a.game.pending.omen;
  assert.equal(L.sanitize(a).game.pending.index, bad);      // 更新前の、回転中のデータ
});

test('予告：どのモードでも、同じ乱数なら止まるマスと位置は同じ', () => {
  const real = globalThis.crypto.getRandomValues, seed = Array.from({ length: 64 }, () => { const a = new Uint32Array(1); real.call(globalThis.crypto, a); return a[0]; });
  const run = (omen, from) => {
    const s = styled(omen), f = L.pickFlip(s, 1), g = Object.assign({}, f.flip.game, { P: 3, wheel: 'fight', payers: [2], steps: [{ k: '+3', P: 3, shield: false }] });
    let i = from;
    globalThis.crypto.getRandomValues = (a) => { a[0] = seed[i++ % 64]; return a; };
    try {
      const p = L.beginSpin(s).game.pending, q = L.beginFlip(Object.assign({}, f, { flip: Object.assign({}, f.flip, { game: g }) })).flip.game.pending;
      i = from + 20;      // 予告を引いた回数が違っても、フリップは同じ場所から比べる
      const r = L.beginFlip(Object.assign({}, f, { flip: Object.assign({}, f.flip, { game: g }) })).flip.game.pending;
      return [p.index, p.offset, p.show, p.slip, r.index, r.offset, !!q];
    } finally { globalThis.crypto.getRandomValues = real; }
  };
  for (let n = 0; n < 40; n++) { const a = run('std', n); for (const m of ['sharp', 'notice', 'none']) assert.deepEqual(run(m, n), a); }
});

/* ---------------- 結果の流れと記録 ---------------- */
test('連チャンの流れと自己ベスト', () => {
  let s = L.newSave();
  const go = (k, spot) => { const t = L.tableOf(s.game), a = L.beginSpin(s, t.cells.indexOf(k)); const r = L.commitSpin(a, a.game.pending.id, spot); s = r.save; return r.outcome; };
  go('x2'); go('kakuhen', 0.0001); go('x2'); go('stop'); go('stop');
  assert.deepEqual(s.game.steps, ['x2', 'kakuhen', 'x2', 'saved', 'stop']);
  assert.ok(!s.game.finished.newBest && !s.game.finished.newTop);      // 最初のゲームは比べる記録がない
  assert.equal(s.records.top, 800);
  s = L.nextGame(s); go('x2'); go('stop');
  assert.ok(!s.game.finished.newTop); assert.equal(s.records.top, 800);
  s = L.nextGame(s); for (let i = 0; i < 4; i++) go('x2'); go('stop');
  assert.ok(s.game.finished.newBest && s.game.finished.newTop); assert.equal(s.records.top, 1600);
  const old = JSON.parse(JSON.stringify(s)); delete old.records.top; delete old.game.steps;
  const r = L.sanitize(old);
  assert.equal(r.records.top, 1600); assert.deepEqual(r.game.steps, []);
  assert.equal(L.sanitize(JSON.parse(JSON.stringify(L.resetRecords(r)))).records.top, null);      // リセットしたあとは、履歴から作り直さない
});

test('フリップの連勝と最高獲得。選び直し・取り消しでも合う', () => {
  let s = L.editFlip(L.newSave(), { type: 'add' }).save;
  const fight = (k) => { const c = L.flipTable(s.flip.game).cells, a = L.beginFlip(s, c.indexOf(k)); s = L.commitFlip(a, a.flip.game.pending.id).save; };
  const game = (ids, ks) => { for (const id of ids) s = L.pickFlip(s, id); if (L.flipAsk(s.flip) === 'payers') s = L.payFlip(s, 'all'); if (!L.flipPayers(s.flip).length) s = L.payFlip(s, 'all'); ks.forEach(fight); const f = s.flip.game.finished; return f; };
  const next = () => { s = L.clearFlip(s); };
  let f = game([1], ['+2', 'stop']); assert.deepEqual([f.run, f.tops], [1, []]); next();
  f = game([2, null, 1], ['+5', 'stop']); assert.deepEqual([f.run, f.tops], [2, [1]]); next();
  assert.deepEqual(s.flip.people.map((x) => x.top), [1000, 0, 0]);
  const was = s;
  s = L.undoFlip(s, s.flip.last.id);
  assert.deepEqual(s.flip.people.map((x) => [x.sum, x.top]), [[400, 400], [-200, 0], [-200, 0]]);
  f = game([1], ['+1', 'stop']); assert.deepEqual([f.run, f.tops], [2, []]); next();
  f = game([1, 2], ['+1', 'stop']); assert.equal(f.run, 1); next();
  f = game([1], ['+3', 'lose']); assert.equal(f.run, 1); next();
  f = game([1], ['+1', 'reverse']); assert.deepEqual([f.run, f.tops], [2, []]);
  s = was;
  // 記録がなかった頃のデータ
  const old = JSON.parse(JSON.stringify(s));
  old.flip.people.forEach((x) => delete x.top); old.flip.history.forEach((h) => { delete h.who; delete h.run; }); delete old.flip.last.tops;
  s = L.sanitize(old);
  assert.deepEqual(s.flip.people.map((x) => x.top), [1000, 0, 0]);
  f = game([1], ['+1', 'stop']); assert.equal(f.run, 3);
});

/* ---------------- 設定の保存と呼び出し ---------------- */
test('設定の保存：呼び出すと、盤の配分と平均が保存時と一致する。保存しない設定は今のまま', () => {
  let s = L.newSave();
  s = L.editChain(s, 'normal', { type: 'add', k: 'x3' }).save;
  s = L.changeSettings(s, { base: 250, bonus: 300, hold: 'bet', limit: 10, avg: 1.7, spread: 64 });
  s = L.changeRate(s, { min: 200, max: 5000, mean: 1500, spread: 70 });
  s = L.changeFlip(s, { base: 300, limit: 50, avg: 4.2, spread: 61, turns: 3.4 });
  const see = (x) => JSON.stringify([x.game.table, x.game.base, x.game.bonus, L.analyze(x.settings).avg, x.rate.table, x.rate.settings, x.flip.game.table, x.flip.game.base, L.flipStats(x.flip.settings)]);
  const want = see(s);
  for (const v of ['chain', 'rate', 'flip']) s = L.savePreset(s, v, 1, `  ${v}の  長い長い長い名前  `);
  assert.equal(s.presets.chain[1].name, 'chainの 長い長い長');
  s = L.changeSettings(s, { items: null, avg: null, spread: 50, base: 100, bonus: 0, hold: 'keep', limit: 5, volume: 3, omen: 'sharp', kakuhen: false });
  s = L.changeRate(s, { min: 100, max: 1000, mean: 300, spread: 20 });
  s = L.changeFlip(s, { items: null, avg: null, turns: null, spread: 50, base: 100, limit: 100, pay: 'all' });
  assert.notEqual(see(s), want);
  s = L.sanitize(JSON.parse(JSON.stringify(s)));
  for (const v of ['chain', 'rate', 'flip']) s = L.loadPreset(s, v, 1);
  assert.equal(see(s), want);
  assert.deepEqual([s.settings.volume, s.settings.omen, s.flip.settings.pay], [3, 'sharp', 'all']);
  assert.equal(L.loadPreset(s, 'chain', 0), s);
  const mid = L.beginSpin(s); assert.equal(L.loadPreset(mid, 'chain', 1), mid);      // ゲームの途中は呼び出せない
  assert.equal(L.removePreset(s, 'chain', 1).presets.chain[1], null);
  const keys = JSON.stringify(s.presets);
  for (const k of ['volume', 'sound', 'vibrate', 'people', 'history', 'omen', 'pay']) assert.ok(!keys.includes(`"${k}"`), k);
});

test('設定の保存：壊れたデータは空きにし、呼び出すときに整える', () => {
  const s = JSON.parse(JSON.stringify(L.savePreset(L.newSave(), 'chain', 0, 'あ')));
  s.presets.rate = 'x'; s.presets.flip = [{ name: 3 }, { name: 'い', s: { base: -5, limit: 7, items: [1] } }, { name: 'う', s: [] }];
  const r = L.sanitize(s);
  assert.deepEqual([r.presets.chain[0].name, r.presets.rate, r.presets.flip[0], r.presets.flip[2]], ['あ', [null, null, null], null, null]);
  const t = L.loadPreset(r, 'flip', 1);
  assert.equal(t.flip.settings.limit, 100); assert.ok(t.flip.settings.base >= 1);
  const old = JSON.parse(JSON.stringify(L.newSave())); delete old.presets; old.settings.sound = true; delete old.settings.volume; delete old.settings.omen;
  const o = L.sanitize(old);
  assert.deepEqual([o.settings.volume, o.settings.omen, o.settings.climax, o.presets.chain], [2, 'std', true, [null, null, null]]);
  old.settings.sound = false; assert.equal(L.sanitize(old).settings.volume, 0);
});

test('フリップ 支払いが残りを超える確率：標準の目安・平均との一致・終わり方', () => {
  const g = L.newSave().flip.game, pc = (left, n, rev, o) => Math.round(L.flipOver(Object.assign({}, g, o), left, n || 1, !!rev) * 1000) / 10;
  assert.deepEqual([900, 2000, 4000].map((x) => pc(x)), [15.5, 6.6, 3.2]);
  assert.equal(pc(1e9), 0);                                  // 上限まで取っても届かない
  // 「P以上で終わる確率」を全部足すと、獲得の平均になる（標準は5.305倍）
  const e = L.flipEnds(g), sum = (a) => Array.from(a).slice(1).reduce((x, y) => x + y, 0);
  assert.ok(Math.abs(sum(e.win) - sum(e.back) - 5.305) < 0.0005 || Math.abs(sum(e.win) - 5.305) < 0.0005, `${sum(e.win)} ${sum(e.back)}`);
  for (const x of [e.win, e.back]) for (let P = 2; P < x.length; P++) assert.ok(x[P] <= x[P - 1] + 1e-12);
  // 盾があると続きやすく、獲得が残りを超えていれば、残りが小さいほど高い
  const at = { wheel: 'fight', P: 8, shield: false };
  assert.ok(pc(2000, 1, false, Object.assign({}, at, { shield: true })) > pc(2000, 1, false, at));
  assert.ok(pc(900, 1, false, at) >= pc(2000, 1, false, at) && pc(2000, 1, false, at) >= pc(4000, 1, false, at));
  // 回す人は、逆払いのときの「1人分×払う人数」で決まる
  assert.ok(pc(900, 3, true) > pc(900, 1, true));
  assert.equal(pc(3000, 3, true), pc(1000, 1, true));
});
