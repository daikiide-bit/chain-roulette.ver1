'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('./logic.js');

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
    normal: { stop: 35, x2: 37.5, kakuhen: 12.5, reverse: 10, zero: 5 },
    kakuhen: { stop: 10, x2: 62.5, super: 12.5, reverse: 10, zero: 5 },
    super: { stop: 12.5, x2: 87.5 },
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
  assert.equal(share(TABLE.normal, 'kakuhen'), 0.2);
  for (const k of KEYS) assert.equal(TABLE[k].cells.includes('kakuhen'), k === 'normal');
  const on = L.newGame(S()), off = L.newGame(S({ kakuhen: false }));
  assert.deepEqual([L.continueRate(on), L.continueRate(on, 'kakuhen'), L.continueRate(on, 'super'), L.continueRate(off)], [0.5, 0.75, 0.875, 0.5]);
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
  assert.deepEqual([r.outcome.cell, r.outcome.effects, r.save.game.mode, r.save.game.left, r.save.game.mult, r.save.game.finished], ['kakuhen', ['kakuhenEntry'], 'kakuhen', 3, 2, null]);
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
  for (const [limit, avg] of [[5, 3.716], [7, 7.814], [10, 31.468]]) near(L.analyze(S({ limit })).avg, avg, 0.001);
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
  s = Object.assign({}, s, { game: Object.assign({}, s.game, { mode: 'normal', left: 0 }) });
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
  near(L.continueRate(s.game), 0.375 + 0.2 * 0.475, 1e-12);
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
  const raw = () => JSON.parse(JSON.stringify(L.newSave()));
  const old = { cells: ['x2', 'stop', 'kakuhen', 'x2', 'zero', 'x2', 'kakuhen', 'reverse', 'x2', 'super'], w: [450000, 360000, 360000, 450000, 90000, 450000, 360000, 180000, 450000, 450000] };
  // 途中のゲームは、そのマスを ×2 にして続ける。回転前に決めていた分岐先は使わない
  let o = raw();
  Object.assign(o.game, { mode: 'kakuhen', left: 2, chain: 2, mult: 4, pending: { id: 'p', index: 2, offset: 0.1, branch: { index: 1, offset: 0 } } });
  o.game.table.kakuhen = JSON.parse(JSON.stringify(old));
  let t = L.sanitize(o);
  assert.deepEqual([t.game.chain, t.game.pending, t.game.table.kakuhen.w], [2, { id: 'p', index: 2, offset: 0.1 }, old.w]);
  const r = L.commitSpin(t, 'p');
  assert.deepEqual([r.outcome.cell, r.save.game.mult, r.save.game.left], ['x2', 8, 1]);
  // まだ始めていなければ、新しい盤面にする
  o = raw(); o.game.table.kakuhen = old;
  assert.deepEqual(L.sanitize(o).game.table.kakuhen, L.newSave().game.table.kakuhen);
  // 編集した項目は、出現率を分岐の割合で振り分ける。固定は「確変?!」の分だけ外す
  o = raw();
  o.settings.items = { kakuhen: [{ k: 'stop', p: 100 }, { k: 'x2', p: 500 }, { k: 'kakuhen', p: 200 }, { k: 'reverse', p: 200 }] };
  o.settings.pins = { kakuhen: [{ k: 'kakuhen', p: 200 }, { k: 'stop', p: 100 }] };
  t = L.sanitize(o);
  assert.deepEqual(t.settings.items.kakuhen, [{ k: 'stop', p: 100 }, { k: 'x2', p: 650 }, { k: 'reverse', p: 250 }]);
  assert.deepEqual(t.settings.pins, { kakuhen: [{ k: 'stop', p: 100 }] });
  o.settings.items = { kakuhen: [{ k: 'stop', p: 300 }, { k: 'kakuhen', p: 700 }] };
  assert.deepEqual(L.sanitize(o).settings.items.kakuhen, [{ k: 'stop', p: 300 }, { k: 'x2', p: 700 }]);
  assert.equal(L.editChain(L.newSave(), 'kakuhen', { type: 'add', k: 'kakuhen' }).error, 'range');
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
  assert.equal(play(['kakuhen', 'x2', 'stop']).g.finished.delta, 400);
  assert.equal(play(['stop']).g.finished.delta, 100);
  assert.equal(play(['reverse']).g.finished.delta, -100);
});

test('×0（帳消し）は、それまでの獲得予定を0にして終了する。負けにもプラスにも数えない', () => {
  for (const cells of [['zero'], ['x2', 'x2', 'zero'], ['kakuhen', 'x2', 'zero']]) {
    const { g, out } = play(cells);
    assert.deepEqual([g.finished, out.effects], [{ result: 'zero', delta: 0, reward: 0 }, ['zero']]);
  }
  let s = L.newSave();
  for (const c of ['x2', 'zero']) { s = L.beginSpin(s, L.tableOf(s.game).cells.indexOf(c)); s = L.commitSpin(s, s.game.pending.id).save; }
  assert.deepEqual(s.records, { total: 0, best: 1, games: 1, plus: 0, sum: 0, all: [1, 0], shows: { panel: [0, 0], door: [0, 0], croon: [0, 0], notice: [0, 0] } });
  assert.deepEqual([s.history[0].result, s.history[0].mult, s.history[0].delta], ['zero', 2, 0]);
  const re = L.sanitize(JSON.parse(JSON.stringify(s)));
  assert.deepEqual([re.history, re.game], [s.history, s.game]);
});

test('確変突入後、黄に3回止まると通常へ戻る（上限10回）', () => {
  const o = { limit: 10 };
  const seen = [];
  for (let n = 0; n <= 3; n++) {
    const { g } = play(['kakuhen', ...Array(n).fill('x2')], o);
    seen.push([g.mode, g.left, g.mult, g.chain]);
  }
  assert.deepEqual(seen, [['kakuhen', 3, 2, 1], ['kakuhen', 2, 4, 2], ['kakuhen', 1, 8, 3], ['normal', 0, 16, 4]]);
  assert.deepEqual(play(['kakuhen', 'x2', 'x2'], o).out.effects, ['chain', 'last']);
  assert.deepEqual(play(['kakuhen', 'x2', 'x2', 'x2'], o).out.effects, ['chain', 'kakuhenEnd']);
});

test('確変が終わって通常に戻ったあとは、もう一度確変に入れる', () => {
  const { g, out } = play(['kakuhen', 'x2', 'x2', 'x2', 'kakuhen'], { limit: 10 });
  assert.deepEqual([g.mode, g.left, out.effects], ['kakuhen', 3, ['kakuhenEntry']]);
});

test('超確変は残り回数に関係なく移行し、終了まで続き、逆払いが出ない', () => {
  for (const n of [0, 1, 2]) {
    const { g, out } = play(['kakuhen', ...Array(n).fill('x2'), 'super'], { limit: 10 });
    assert.equal(g.mode, 'super');
    assert.deepEqual(out.effects, ['superEntry']);
  }
  assert.ok(!('reverse' in L.CONFIG.wheels.super) && !L.canUse('super', 'reverse'), '超確変には逆払いを追加することもできない');
  // 超確変に入った後の全分岐を調べる
  const walk = (g) => {
    if (g.finished) return assert.notEqual(g.finished.result, 'reverse');
    assert.equal(g.mode, 'super');
    L.tableOf(g).cells.forEach((_, i) => walk(L.applyCell(g, i).after));
  };
  walk(play(['kakuhen', 'super'], { limit: 7 }).g);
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
  assert.deepEqual(play(['kakuhen', 'x2', 'x2', 'x2', 'kakuhen'], { limit: 5 }).out.effects, ['complete']);
});

test('連チャン突入は、最初の連チャンが黄のときだけ', () => {
  assert.deepEqual(play(['x2']).out.effects, ['chainEntry']);
  assert.deepEqual(play(['kakuhen']).out.effects, ['kakuhenEntry']);
  assert.deepEqual(play(['kakuhen', 'x2']).out.effects, ['chain']);
  assert.deepEqual(play(['x2', 'kakuhen']).out.effects, ['kakuhenEntry']);
});

test('全分岐の平均獲得額が仕様の表と一致', () => {
  const table = [[5, 3.716, 2.25], [7, 7.814, 2.75], [10, 31.468, 3.5]];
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
  const locked = L.changeSettings(s, { base: 1, limit: 5, kakuhen: true, sound: false });
  assert.deepEqual([locked.settings.base, locked.settings.limit, locked.settings.kakuhen], [250, 10, false]);
  assert.equal(locked.settings.sound, false);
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
  near(L.expectedValue(s.settings), a.avg, 1e-5 * (1 + Math.abs(a.avg)), `${name}: 全分岐の計算と一致`);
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
    assert.deepEqual([pOf(t, 'normal', 'kakuhen'), pOf(t, 'normal', 'zero'), pOf(t, 'kakuhen', 'super')], [0.2, 0.08, 0.125]);
    near(a.avg, avg, 1e-3 * avg);
    assert.ok(a.sd > prev); prev = a.sd;
    checkChain(t, `固定 ${spread}`);
  }
  s = L.changeSettings(s, { avg: 3 });
  assert.equal(pOf(s, 'normal', 'kakuhen'), 0.2); near(L.analyze(s.settings).avg, 3, 0.003);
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
  s = editC(s, 'super', { type: 'add', k: 'zero' }); checkChain(s, '超確変に×0');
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
  for (const [key, op, error] of [['normal', { type: 'add', k: 'zero' }, 'duplicate'], ['super', { type: 'add', k: 'reverse' }, 'range'], ['noKakuhen', { type: 'add', k: 'kakuhen' }, 'range'],
    ['normal', { type: 'add', k: 'x1' }, 'range'], ['normal', { type: 'mult', k: 'x2', to: 10 }, 'mult'], ['normal', { type: 'mult', k: 'x2', to: 2.5 }, 'mult'], ['normal', { type: 'mult', k: 'stop', to: 3 }, 'mult'],
    ['normal', { type: 'chance', k: 'stop', percent: 0 }, 'chance'], ['normal', { type: 'chance', k: 'stop', percent: 99 }, 'chance'], ['normal', { type: 'chance', k: 'stop', percent: NaN }, 'chance'],
    ['super', { type: 'remove', k: 'x2' }, 'few'], ['normal', { type: 'remove', k: 'x7' }, 'missing']]) {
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
      const op = [{ type: 'add', k: ['x3', 'x5', 'x9', 'stop', 'zero', 'super'][rnd(6)] }, { type: 'remove', k: x }, { type: 'mult', k: x, to: 2 + rnd(8) },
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
  near(L.analyze(s.settings).avg, 7.814, 0.01, '分散度だけ変えたら平均は保つ');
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
  const old = Object.assign({}, now, { settings: { base: 250, limit: 5, kakuhen: true, sound: false, avg: 3, rate: 0.25 },
    game: Object.assign(game, { odds: null, chain: 1, mult: 2, mode: 'kakuhen', left: 3, pending: { id: 'p', index: 7, offset: 0.1 } }) });
  const r = L.sanitize(old);
  assert.deepEqual([r.settings.base, r.settings.limit, r.settings.avg, r.settings.spread, r.settings.sound], [250, 5, 3, 100, false]);
  assert.deepEqual([r.game.id, r.game.pending.index, L.tableOf(r.game).cells.length], [old.game.id, 7, 8]);
  assert.equal(L.commitSpin(r, 'p').outcome.cell, 'super');
  delete old.settings.rate; delete old.settings.avg;
  assert.deepEqual([L.sanitize(old).settings.avg, L.sanitize(old).settings.spread], [null, 50]);
});

test('実績の集計：ゲーム数・プラス回数・平均。旧データは合計を保ったまま0から数える', () => {
  let s = L.newSave();
  for (const i of [1, 1, 8]) { s = L.beginSpin(s, i); s = L.nextGame(L.commitSpin(s, s.game.pending.id).save); }
  assert.deepEqual(s.records, { total: 100, best: 0, games: 3, plus: 2, sum: 100, all: [3, 100], shows: { panel: [0, 0], door: [0, 0], croon: [0, 0], notice: [0, 0] } });
  const old = JSON.parse(JSON.stringify(s));
  old.records = { total: 5000, best: 4 };
  assert.deepEqual(L.sanitize(old).records, { total: 5000, best: 4, games: 0, plus: 0, sum: 0, all: [0, 0], shows: { panel: [0, 0], door: [0, 0], croon: [0, 0], notice: [0, 0] } });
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
  const at = (set, mode) => { const g = L.newGame(S(Object.assign({ bonus: 1000 }, set))); return L.outlook(mode ? Object.assign(g, { chain: 1, mult: 2, mode, left: mode === 'kakuhen' ? 3 : 0 }) : g); };
  for (const [hold, avg, sd, below, normal, kaku, five, ten] of [['keep', 17.814, 28.026, 1.6, 20.563, 38.823, 13.716, 41.468], ['bet', 12.63, 31.116, 20.74, 15.443, 32.707, 8.715, 36.217]]) {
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
          const id = [a.chain, a.mode, a.left, a.mult].join(), old = next.get(id);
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
