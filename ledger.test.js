/* ledger.test.js — 「収支」の計算と保存のテスト。node --test で実行する */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const L = require('./logic.js'), K = require('./ledger.js');

const T0 = new Date(2027, 0, 2, 20, 0).getTime();
const four = (limit) => ['A', 'B', 'C', 'D'].map((x) => ({ id: `id-${x}`, name: x, limit: limit === undefined ? 5000 : limit }));
const id = (x) => `id-${x}`;
const open = (o, save) => K.start(save || L.newSave(), Object.assign({ date: '2027-01-02', buy: 3000, by: 'app', players: four(), first: true, t: T0 }, o));
const nets = (s) => Object.fromEntries(K.tally(s).rows.map((r) => [r.name, r.net]));
const copy = (x) => JSON.parse(JSON.stringify(x));
/** 保存して読み直す（再読込と同じ） */
const reload = (save) => K.tidy(L.sanitize(copy(save)));
/** 1回だけ、そのマスに止める */
function hit(save, cell) {
  const i = L.flipTable(save.flip.game).cells.indexOf(cell);
  assert.ok(i >= 0, `${save.flip.game.wheel} に ${cell} がない`);
  const a = K.beginFlip(save, i);
  assert.notEqual(a, save);
  return K.commitFlip(a, a.flip.game.pending.id).save;
}
/** who が回し、pay が払う。cells の順に止める */
function flip(save, who, pay, cells) {
  const f = (x) => save.session.players.find((y) => y.name === x).fid;
  let s = K.change(L.changeFlip(save, { pay: 'pick' }), (x) => x);
  s = L.pickFlip(s, f(who));
  for (const x of s.session.players) if (x.name !== who && s.flip.game.payers.includes(x.fid) !== pay.includes(x.name)) s = L.payFlip(s, x.fid);
  assert.deepEqual(L.flipPayers(s.flip).slice().sort(), pay.map(f).sort());
  for (const c of cells) s = hit(s, c);
  return s;
}
/** 例の表：A だけ2回バイインし、A がフリップで B と C から 800 ずつ受け取る */
function example(by) {
  let s = open({ by });
  s = K.change(s, K.addIn, id('A'), 3000, T0 + 1000);
  s = flip(s, 'A', ['B', 'C'], ['+5', '+3', 'stop']);      // 100点 × 8倍
  return K.clearFlip(s);
}
const OUT = { A: 9500, B: 1500, C: 4000, D: 0 };
const close = (save) => Object.keys(OUT).reduce((s, x) => K.change(s, K.addOut, id(x), OUT[x], T0 + 9000), save);

test('収支：例の表と一致する（アプリで精算）', () => {
  const s = close(example('app')).session, t = K.tally(s);
  assert.deepEqual(t.rows.map((r) => [r.name, r.in, r.out, r.flip, r.net]), [['A', 6000, 9500, 1600, 5100], ['B', 3000, 1500, -800, -2300], ['C', 3000, 4000, -800, 200], ['D', 3000, 0, 0, -3000]]);
  assert.equal(t.rows.reduce((a, r) => a + r.net, 0), 0);
  assert.equal(t.diff, 0);
  assert.deepEqual(K.settle(t.rows.map((r) => ({ id: r.name, v: r.net }))), [{ from: 'D', to: 'A', v: 3000 }, { from: 'B', to: 'A', v: 2100 }, { from: 'B', to: 'C', v: 200 }]);
});

test('収支：例の表と一致する（チップで精算）。あとから1ゲームずつ切り替えても同じ', () => {
  const want = { A: 3500, B: -1500, C: 1000, D: -3000 };
  const s = close(example('chip')).session;
  assert.deepEqual(nets(s), want);
  assert.deepEqual(K.tally(s).rows.map((r) => [r.flip, r.chip]), [[0, 1600], [0, -800], [0, -800], [0, 0]]);
  const a = close(example('app')).session, e = a.log.find((x) => x.k === 'flip');
  assert.deepEqual(nets(K.setBy(a, e.n, 'chip')), want);
  assert.deepEqual(nets(K.setBy(K.setBy(a, e.n, 'chip'), e.n, 'app')), nets(a));
});

test('負け可能額：アウト前の B は残り1,200点。3,000点の追加は1,800点超え、そのまま追加できて印が付く', () => {
  const s = example('app').session;
  assert.equal(K.rowOf(s, id('B')).left, 1200);
  assert.equal(K.overBy(s, id('B'), 3000), 1800);
  assert.equal(K.overBy(s, id('B'), 1200), 0);
  const n = K.addIn(s, id('B'), 3000, T0);
  assert.equal(n.log.at(-1).over, 1800);
  assert.equal(K.rowOf(n, id('B')).left, -1800);
  assert.equal(K.rowOf(n, id('B')).over, 1);
  assert.equal(K.rowOf(s, id('A')).left, 5000 - 6000 + 1600);      // フリップで勝った分だけ増える
  const c = example('chip').session;
  assert.equal(K.rowOf(c, id('B')).left, 2000);      // チップで精算した分は入れない
});

test('負け可能額：20%以下で残りわずか、0以下で上限に到達。なしなら何も出さない', () => {
  assert.deepEqual([1001, 1000, 1, 0, -1].map((x) => K.levelOf(x, 5000)), [null, 'low', 'low', 'over', 'over']);
  assert.equal(K.levelOf(null, null), null);
  const s = open({ players: four(null) }).session;
  assert.equal(K.rowOf(s, id('A')).left, null);
  assert.equal(K.overBy(s, id('A'), 9999999), 0);
  // 途中で変えた時刻と、前後の額を残す
  const a = K.setLimit(s, id('A'), 8000, T0 + 5000), b = K.setLimit(a, id('A'), null, T0 + 6000);
  assert.deepEqual(b.log.slice(-2).map((e) => [e.k, e.p, e.from, e.to, e.t - T0]), [['limit', id('A'), null, 8000, 5000], ['limit', id('A'), 8000, null, 6000]]);
  assert.equal(K.rowOf(a, id('A')).left, 5000);
  assert.equal(K.setLimit(s, id('A'), 0, T0), s);
  assert.equal(K.setLimit(s, id('A'), null, T0), s);
});

test('フリップ：STOP・没収・逆払い・激アツ・MAX のどれでも、増減の合計が0で、フリップの収支とも一致する', () => {
  const ways = {
    stop: ['+5', 'stop'], lose: ['+5', 'lose'], reverse: ['+5', 'x2', 'reverse'], stage: ['+5', 'hot', '+5', 'miss', 'miss', 'miss'], max: ['+5', 'x5', 'x5'], stageBack: ['+5', 'hot', 'x2', 'reverse'],
  };
  for (const [k, cells] of Object.entries(ways)) {
    const s = flip(open(k === 'max' ? { } : {}, L.changeFlip(L.newSave(), { limit: k === 'max' ? 30 : 100 })), 'A', ['B', 'C', 'D'], cells), e = s.session.log.at(-1), g = s.flip.game;
    assert.ok(g.finished, k);
    assert.equal(e.k, 'flip');
    assert.equal(e.r, k === 'stageBack' ? 'reverse' : k);
    assert.equal(K.flipRows(e).reduce((a, x) => a + x[1], 0), 0, k);
    assert.deepEqual(K.flipRows(e).map((x) => x[1]).sort(), g.finished.rows.map((x) => x[2]).sort(), k);
    assert.equal(K.tally(s.session).rows.reduce((a, r) => a + r.flip, 0), 0, k);
    for (const r of K.tally(s.session).rows) assert.equal(r.flip, s.flip.people.find((x) => x.name === r.name).sum, k);
  }
});

test('フリップ：取り消すと、セッションの収支と残りも元に戻る。1度だけ', () => {
  const was = open(), done = flip(was, 'B', ['A', 'D'], ['+5', 'x2', 'stop']);
  assert.notDeepEqual(nets(done.session), nets(was.session));
  const back = K.undoFlip(done, done.flip.game.id);
  assert.deepEqual(K.tally(back.session).rows, K.tally(was.session).rows);
  assert.ok(back.flip.people.every((x) => x.sum === 0));
  assert.equal(K.undoFlip(back, done.flip.game.id), back);
  assert.ok(!back.session.log.some((e) => e.k === 'flip'));
});

test('フリップ：同じ結果を2度反映しても、再読込を挟んでも、別のタブが先に進めても、記録は1つ', () => {
  let s = L.pickFlip(open(), open().session.players[0].fid);
  s = L.changeFlip(s, { pay: 'all' });
  s = hit(s, '+5');
  const i = L.flipTable(s.flip.game).cells.indexOf('stop'), a = reload(K.beginFlip(s, i)), p = a.flip.game.pending.id;
  const one = K.commitFlip(a, p).save, two = K.commitFlip(one, p);
  assert.equal(two.outcome, null);
  assert.equal(two.save, one);
  assert.equal(one.session.log.filter((e) => e.k === 'flip').length, 1);
  // 精算の直後の再読込
  const r = reload(one);
  assert.deepEqual(r.session, one.session);
  assert.deepEqual(reload(r), r);
  assert.equal(K.commitFlip(r, p).save.session.log.length, one.session.log.length);
  // 精算とセッションの記録は、同じ保存データに入っている
  assert.ok(one.flip.game.finished && one.session.log.at(-1).g === one.flip.game.id);
});

test('フリップ：でたらめに遊んでも、セッションの増減・フリップの収支・残りが、いつも合う', () => {
  let s = L.changeFlip(open(), { pay: 'all' });
  for (let n = 0; n < 400; n++) {
    const here = s.flip.people.filter((x) => !x.out);
    s = L.pickFlip(s, here[n % here.length].id);
    while (!s.flip.game.finished) { s = K.beginFlip(s); s = K.commitFlip(s, s.flip.game.pending.id).save; if (n % 7 === 0) s = reload(s); }
    if (n % 5 === 0) s = K.undoFlip(s, s.flip.game.id);
    else s = K.clearFlip(s);
    if (n === 100) s = K.change(s, K.addOut, id('D'), 500, T0);
    if (n === 200) s = K.change(s, K.addIn, id('D'), 3000, T0);
    if (n === 300) s = K.join(s, { id: 'id-E', name: 'E', limit: null });
    const t = K.tally(s.session).rows;
    assert.equal(t.reduce((a, r) => a + r.flip, 0), 0);
    for (const r of t) assert.equal(r.flip, s.flip.people.find((x) => x.name === r.name).sum, `${n} ${r.name}`);
  }
  assert.equal(s.session.log.filter((e) => e.k === 'flip').length, 320);
});

test('フリップ：参加者がセッションの人にそろい、終わると元に戻る。元の収支も残る', () => {
  let was = L.editFlip(L.newSave(), { type: 'name', id: 1, name: 'もとの人' }).save;
  was = L.pickFlip(was, 1);
  was = hit(hit(was, '+5'), 'stop');
  const kept = copy(was.flip.people);
  assert.deepEqual(kept.map((x) => x.sum), [500, -500]);
  let s = open({}, L.clearFlip(was));
  assert.deepEqual(s.flip.people.map((x) => [x.name, x.sum, x.out]), ['A', 'B', 'C', 'D'].map((x) => [x, 0, false]));
  assert.equal(s.flip.game.winner, null);
  assert.equal(L.editFlip(s, { type: 'add' }).error, 'session');
  assert.equal(L.resetFlip(s), s);
  s = K.clearFlip(flip(s, 'A', ['B'], ['+5', 'stop']));
  const end = K.unseat(s);
  assert.equal(end.session, null);
  assert.deepEqual(end.flip.people, kept);
  assert.equal(end.flip.last, null);      // 終わったセッションの分は取り消せない
  assert.deepEqual(reload(end), end);
  // 番号は使い回さない：前の人の続きの「連勝」と取り違えない
  const again = open({}, end);
  assert.ok(Math.min(...again.flip.people.map((x) => x.id)) > Math.max(...s.flip.people.map((x) => x.id)));
});

test('フリップ：セッションの前に始めたゲームは反映しない。終わったあと、次のゲームから参加者が替わる', () => {
  let s = hit(L.pickFlip(L.newSave(), 1), '+5');
  s = open({}, s);
  assert.equal(s.session.seated, false);
  assert.deepEqual(s.flip.people.map((x) => x.name), ['プレイヤー1', 'プレイヤー2']);
  s = reload(s);
  s = hit(s, 'stop');
  assert.ok(s.flip.game.finished);
  assert.ok(!s.session.log.some((e) => e.k === 'flip'));
  s = K.clearFlip(s);
  assert.equal(s.session.seated, true);
  assert.deepEqual(s.flip.people.map((x) => x.name), ['A', 'B', 'C', 'D']);
  assert.deepEqual(K.unseat(s).flip.people.map((x) => [x.name, x.sum]), [['プレイヤー1', 500], ['プレイヤー2', -500]]);
});

test('フリップ：抜けた人は選べず、途中参加の人は次のゲームから選べる。ゲーム中の人は分かる', () => {
  let s = K.change(open(), K.addOut, id('D'), 2000, T0);
  assert.deepEqual(s.flip.people.filter((x) => !x.out).map((x) => x.name), ['A', 'B', 'C']);
  s = L.changeFlip(s, { pay: 'all' });
  s = hit(L.pickFlip(s, s.flip.people[0].id), '+5');
  assert.equal(K.playingNow(s, id('B')), true);
  assert.equal(K.playingNow(s, id('D')), false);
  s = K.join(s, { id: 'id-E', name: 'E', limit: 3000 });
  assert.equal(s.flip.people.length, 4);      // ゲームの途中では変えない
  s = K.clearFlip(hit(s, 'stop'));
  assert.deepEqual(s.flip.people.filter((x) => !x.out).map((x) => x.name), ['A', 'B', 'C', 'E']);
  // もう一度バイインすると、また選べる
  s = K.change(s, K.addIn, id('D'), 3000, T0);
  assert.deepEqual(s.flip.people.filter((x) => !x.out).map((x) => x.name), ['A', 'B', 'C', 'D', 'E']);
  // 1人しか残っていないときは、回せない。再読込しても元の参加者に化けない
  for (const x of ['A', 'B', 'C', 'D']) s = K.change(s, K.addOut, id(x), 0, T0);
  assert.equal(L.pickFlip(s, s.flip.people.find((x) => x.name === 'E').id), s);
  assert.deepEqual(reload(s), s);
});

test('セッション：途中参加・再バイイン・名前の変更・記録の修正と削除のあとも、計算が正しい', () => {
  let s = K.change(open(), K.addOut, id('A'), 7000, T0);
  s = K.change(s, K.addIn, id('A'), 2000, T0);
  s = K.join(s, { id: 'id-E', name: 'E', limit: 3000 });
  s = K.change(s, K.addIn, 'id-E', 3000, T0);
  s = K.change(s, K.rename, id('A'), 'あたらしい');
  assert.equal(s.flip.people[0].name, 'あたらしい');
  let r = K.rowOf(s.session, id('A'));
  assert.deepEqual([r.name, r.in, r.out, r.net, r.gone, r.left], ['あたらしい', 5000, 7000, 2000, false, 7000]);
  const e = s.session.log.find((x) => x.k === 'out');
  r = K.rowOf(K.editEntry(s.session, e.n, 500), id('A'));
  assert.deepEqual([r.out, r.net, r.left], [500, -4500, 500]);
  // 最後のバイインを消すと、アウトしたあとの状態に戻る
  const last = s.session.log.filter((x) => x.p === id('A') && x.k === 'in').at(-1);
  r = K.rowOf(K.removeEntry(s.session, last.n), id('A'));
  assert.deepEqual([r.in, r.gone, r.net], [3000, true, 4000]);
  // 直したあと上限を超えていなければ、印も消える
  let o = K.addIn(open().session, id('B'), 3000, T0);
  const x = o.log.at(-1);
  assert.equal(x.over, 1000);
  assert.equal(K.editEntry(o, x.n, 2500).log.at(-1).over, 500);
  assert.equal('over' in K.editEntry(o, x.n, 2000).log.at(-1), false);
  // 印のない記録も、増やして上限を超えたら印が付き、戻せば消える
  const one = K.addIn(Object.assign({}, o, { log: [] }), x.p, 3000, 1), up = K.editEntry(one, one.log[0].n, 8000), room = K.rowOf(one, x.p).left;
  assert.equal(up.log[0].over, 5000 - room);
  assert.equal('over' in K.editEntry(up, up.log[0].n, 3000).log[0], false);
  // 使えない値では変わらない
  for (const v of [0, -1, 1.5, NaN, 10000000, '12a', null]) assert.equal(K.editEntry(o, x.n, v), o, `${v}`);
  // 記録のない人だけを外せる
  assert.equal(K.drop(s, id('B')), s);
  const j = K.join(s, { id: 'id-F', name: 'F', limit: null });
  assert.equal(K.drop(j, 'id-F').session.players.length, 5);
  // 10人まで
  let m = open();
  for (let i = 0; i < 12; i++) m = K.join(m, { id: `x${i}`, name: `x${i}`, limit: null });
  assert.equal(m.session.players.length, 10);
});

test('セッション：開始の条件。参加者は2〜10人で、同時に1つだけ', () => {
  const save = L.newSave();
  assert.equal(open({ players: four().slice(0, 1) }, save), save);
  assert.equal(open({ players: four().concat(four()) }, save), save);
  const s = open({ first: false, buy: 5000, name: ' 新年会  2027 ' }, save);
  assert.deepEqual([s.session.log.length, s.session.buy, s.session.name], [0, 5000, '新年会 2027']);
  assert.equal(open({}, s), s);
  assert.equal(K.start(save, { players: four(), t: T0 }).session.date, '2027-01-02');
});

test('終了：0点の入力と未入力を区別する。差があっても確定でき、記録に残る', () => {
  let s = K.change(example('app'), K.setDraft, id('D'), 0);
  s = K.change(s, K.setDraft, id('A'), 9300);
  assert.deepEqual(s.session.draft, { 'id-D': 0, 'id-A': 9300 });
  assert.deepEqual(reload(s).session.draft, s.session.draft);
  assert.deepEqual(K.waiting(s.session).map((r) => r.name), ['A', 'B', 'C', 'D']);
  s = K.change(s, K.addOut, id('A'), 9300, T0);
  assert.deepEqual(K.waiting(s.session).map((r) => r.name), ['B', 'C', 'D']);
  for (const x of ['B', 'C', 'D']) s = K.change(s, K.addOut, id(x), OUT[x], T0);
  const r = K.pack(s.session, T0 + 99000), b = K.putRecord(K.newBook(), r);
  assert.equal(K.review(r).diff, 200);
  assert.match(K.report(r, K.nameIn(b)), /差 200点/);
  // 確定したあとに直すと、差がなくなり精算表が出る
  const u = K.unpack(r), e = u.log.find((x) => x.k === 'out'), fixed = K.pack(K.editEntry(u, e.n, 9500), r.t1);
  assert.equal(K.review(fixed).diff, 0);
  assert.match(K.report(fixed, K.nameIn(b)), /D → A　3,000\nB → A　2,100\nB → C　200/);
  assert.equal(K.putRecord(b, fixed).list.length, 1);
});

/** 端末の保存場所の代わり。full のときは書けない */
const shelf = (full) => ({ at: new Map(), full, getItem(k) { return this.at.has(k) ? this.at.get(k) : null; }, setItem(k, v) { if (this.full) throw new Error('full'); this.at.set(k, v); } });

test('終了：先に保管へ書いてから閉じる。書けないときは何も消さない。途中で閉じられても二重にならない', () => {
  const s = example('app'), d = shelf(true);
  assert.equal(K.finish(s, d, 'b', { [id('A')]: 9500 }, T0).error, 'empty');      // 入れていない人がいる
  const outs = Object.fromEntries(Object.entries(OUT).map(([x, v]) => [id(x), v]));
  const bad = K.finish(s, d, 'b', outs, T0);
  assert.deepEqual([bad.error, bad.save], ['store', s]);
  d.full = false;
  const ok = K.finish(s, d, 'b', outs, T0);
  assert.deepEqual([ok.error, ok.save.session, ok.id], [null, null, s.session.id]);
  assert.deepEqual(ok.save.flip.people.map((x) => x.name), ['プレイヤー1', 'プレイヤー2']);
  const b = K.readBook(d.getItem('b'));
  assert.deepEqual(K.review(b.list[0]).rows.map((r) => [r.name, r.net]), [['A', 5100], ['C', 200], ['B', -2300], ['D', -3000]]);
  // 保管へ書いた直後に閉じられた：開いたセッションが残っていても、片付けるだけで増えない
  const r = K.recover(reload(s), b);
  assert.equal(r.session, null);
  assert.equal(K.recover(ok.save, b), ok.save);
  const other = open();
  assert.equal(K.recover(other, b), other);
  assert.equal(K.putRecord(b, b.list[0]).list.length, 1);
  // フリップのゲーム中は終われない
  const on = hit(L.pickFlip(L.changeFlip(s, { pay: 'all' }), s.flip.people[0].id), '+5');
  assert.equal(K.finish(on, d, 'b', outs, T0).error, 'locked');
});

test('保管：読めない中身の上には書かない', () => {
  const d = shelf();
  d.setItem('b', '{"v":1,"ros');
  const w = K.writeBook(d, 'b', (b) => Object.assign({}, b, { began: true }));
  assert.equal(w.error, 'broken');
  assert.equal(d.getItem('b'), '{"v":1,"ros');
});

test('保管：短い形にして戻しても同じ。壊れた記録は受け付けない', () => {
  let s = close(example('app'));
  s = K.change(s, K.setLimit, id('C'), null, T0 + 10000);
  s = K.change(s, K.addIn, id('B'), 3000, T0 + 11000);
  const r = K.pack(s.session, T0 + 99000), back = K.unpack(r);
  assert.deepEqual(K.pack(back, r.t1), r);
  assert.deepEqual(K.tally(back).rows, K.tally(s.session).rows);
  const ok = (x) => K.readBook(JSON.stringify({ v: 1, roster: [], list: [x], saved: 0, began: true })).list.length === 1;
  assert.ok(ok(r));
  const bad = [(x) => { x.g[0][3] = -5; }, (x) => { x.g[0][2] = 9; }, (x) => { x.p[0][0] = '<b>'; }, (x) => { x.d = '2027-13-40'; }, (x) => { x.p[1] = x.p[0]; }, (x) => { x.g.push(['f', 1, 0, [0], 5, 0, 0]); }, (x) => { x.g.push(['f', 1, 0, [1], 5, 'length', 0]); }, (x) => { x.g.push(['?', 1, 0, 5]); }, (x) => { x.p[0][1] = '長い名前の長い名前の人'; }, (x) => { x.s = 'cash'; }];
  for (const f of bad) { const x = copy(r); f(x); assert.ok(!ok(x), f.toString()); }
});

test('名簿：名前は10文字まで・重複なし。記録のある人は消さずに非表示にする。名前を変えても記録とつながる', () => {
  let b = K.newBook();
  const add = (name, limit) => { const r = K.editRoster(b, { type: 'add', name, limit: limit === undefined ? null : limit }); b = r.book; return r; };
  const a = add(' 山田　太郎 ', 5000).id;
  assert.deepEqual(b.roster[0], { id: a, name: '山田 太郎', limit: 5000, off: false });
  assert.equal(add('山田 太郎').error, 'duplicate');
  assert.equal(add('   ').error, 'empty');
  const z = add('あいうえおかきくけこさし').id;
  assert.equal(b.roster[1].name, 'あいうえおかきくけこ');
  assert.equal(K.editRoster(b, { type: 'name', id: z, name: '山田 太郎' }).error, 'duplicate');
  const s = open({ players: b.roster.map((x) => ({ id: x.id, name: x.name, limit: x.limit })) });
  b = K.putRecord(b, K.pack(s.session, T0));
  const rec = (x) => K.inList(b, x);
  b = K.editRoster(b, { type: 'remove', id: a }, rec).book;
  assert.deepEqual([b.roster.length, b.roster[0].off], [2, true]);
  b = K.editRoster(b, { type: 'name', id: a, name: '山田' }).book;
  assert.equal(K.nameIn(b)(a, '山田 太郎'), '山田');
  assert.match(K.report(b.list[0], K.nameIn(b)), /山田　/);
  const n = add('記録なし').id;
  assert.equal(K.editRoster(b, { type: 'remove', id: n }, rec).book.roster.length, 2);
});

test('精算表：でたらめな収支でも、合計が合い、渡す回数が総当たりの最少と同じ', () => {
  // 別のやり方：合計0の組の数を、部分集合を総当たりして数える
  const least = (v) => {
    const n = v.length, t = [...Array(1 << n).keys()].map((m) => v.reduce((a, x, i) => a + (m >> i & 1 ? x : 0), 0)), best = Array(1 << n).fill(-99);
    best[0] = 0;
    for (let m = 1; m < 1 << n; m++) for (let k = m; k; k = (k - 1) & m) if (t[k] === 0 && best[m ^ k] + 1 > best[m]) best[m] = best[m ^ k] + 1;
    return n - best[(1 << n) - 1];
  };
  const rnd = (n) => Math.floor(Math.random() * n);
  for (let i = 0; i < 400; i++) {
    const n = 2 + rnd(9), v = Array.from({ length: n - 1 }, () => (rnd(9) - 4) * 100);
    v.push(0 - v.reduce((a, b) => a + b, 0));
    const r = K.settle(v.map((x, j) => ({ id: j, v: x }))), after = v.slice();
    for (const p of r) { assert.ok(p.v > 0 && p.from !== p.to); after[p.from] += p.v; after[p.to] -= p.v; }
    assert.ok(after.every((x) => x === 0), v.join());
    assert.equal(r.length, least(v.filter((x) => x)), v.join());
  }
  assert.equal(K.settle([{ id: 1, v: 5 }, { id: 2, v: -4 }]), null);
  assert.deepEqual(K.settle([{ id: 1, v: 0 }, { id: 2, v: 0 }]), []);
});

/** 10人・n セッションの保管 */
function many(n) {
  let b = K.newBook();
  for (let i = 0; i < 10; i++) b = K.editRoster(b, { type: 'add', name: `参加者の名前その${i}`, limit: 5000 }).book;
  const list = [];
  for (let i = 0; i < n; i++) {
    const t = new Date(2025, 0, 1 + i * 2, 20).getTime(), P = b.roster.map((x) => x.id);
    let s = K.start(L.newSave(), { date: K.dayOf(new Date(t)), name: `第${i + 1}回`, buy: 3000, by: 'app', players: b.roster, first: true, t }).session;
    for (let k = 0; k < 20; k++) s = K.addIn(s, P[(i + k) % 10], 3000, t + k * 60000);
    for (let k = 0; k < 40; k++) s = Object.assign({}, s, { next: s.next + 1, log: s.log.concat({ n: s.next, t: t + k * 90000, k: 'flip', g: `g${k}`, w: P[k % 10], o: [P[(k + 1) % 10], P[(k + 3) % 10]], pay: ((i * k) % 9 - 4) * 100, r: 'stop', by: 'app' }) });
    for (let k = 0; k < 10; k++) s = K.addOut(s, P[k], k === (i % 10) ? 90000 : 0, t + 9e6);
    list.push(K.pack(s, t + 9e6));
  }
  return Object.assign({}, b, { list });
}

test('書き出しと読み込み：空の端末で読み込むと、全記録が同じになる。同じ id は重複しない', () => {
  const b = many(12), f = K.readFile(K.exportJson(b, '2027-01-02T00:00:00Z'));
  assert.equal(f.error, null);
  const m = K.merge(K.newBook(), f.data);
  assert.deepEqual([m.add, m.same, m.people], [12, 0, 10]);
  assert.deepEqual(m.book.list, b.list);
  assert.deepEqual(m.book.roster, b.roster);
  const two = K.merge(m.book, f.data);
  assert.deepEqual([two.add, two.same, two.people], [0, 12, 0]);
  assert.deepEqual(two.book.list, b.list);
  // 別の端末で登録し直した同じ名前の人は、同じ人にまとめる
  const c = K.editRoster(K.newBook(), { type: 'add', name: '参加者の名前その3', limit: null }), z = K.merge(c.book, f.data);
  assert.equal(z.book.roster.length, 10);
  assert.equal(K.ranking(z.book.list).find((x) => x.id === c.id).n, 12);
  // 今ある記録は変えない
  const edited = Object.assign({}, b, { list: b.list.map((r, i) => (i ? r : Object.assign({}, r, { n: '直した' }))) });
  assert.equal(K.merge(edited, f.data).book.list[0].n, '直した');
});

test('読み込み：壊れたファイルと別のファイルは、はっきり断る', () => {
  const good = JSON.parse(K.exportJson(many(2), ''));
  const err = (x) => K.readFile(typeof x === 'string' ? x : JSON.stringify(x)).error;
  assert.equal(err(good), null);
  assert.equal(err('{"app":"chain'), 'broken');
  assert.equal(err(''), 'broken');
  assert.equal(err('[]'), 'other');
  assert.equal(err({ app: 'x' }), 'other');
  assert.equal(err(Object.assign({}, good, { v: 2 })), 'version');
  const one = copy(good);
  one.list[1].g[0][3] = 'x';
  assert.equal(err(one), 'broken');
  const dup = copy(good);
  dup.list[1] = dup.list[0];
  assert.equal(err(dup), 'broken');
  const extra = copy(good);
  extra.list[0].evil = '<script>';
  assert.equal('evil' in K.readFile(JSON.stringify(extra)).data.list[0], false);
});

test('CSV：見出しと人数分の行。名前が式として読まれない', () => {
  let b = K.editRoster(K.newBook(), { type: 'add', name: '=1+1', limit: null }).book;
  b = K.editRoster(b, { type: 'add', name: 'カンマ,"と', limit: 5000 }).book;
  const s = open({ players: b.roster, name: '新年会' }).session, csv = K.exportCsv(K.putRecord(b, K.pack(s, T0)));
  const rows = csv.replace('\ufeff', '').trim().split('\r\n');
  assert.ok(csv.startsWith('\ufeff"日付","セッション","名前","バイイン","アウト"'));
  assert.deepEqual(rows.slice(1), ['"2027-01-02","新年会","\'=1+1",3000,0,0,0,-3000,"",6000,0', '"2027-01-02","新年会","カンマ,""と",3000,0,0,0,-3000,5000,6000,0']);
  assert.ok(rows[0].endsWith('"セッションの差","差の補正（収支に含む）"'));      // 今までの列の並びは変えず、補正は最後に足す
});

test('通算：順位・期間・フリップだけ・折れ線。終わっていないセッションは入らない', () => {
  const a = close(example('app')).session, c = close(example('chip')).session;
  let b = K.newBook();
  for (const [s, d, i] of [[a, '2026-12-30', 'r1'], [c, '2027-01-02', 'r2'], [a, '2027-02-01', 'r3']]) b = K.putRecord(b, K.pack(Object.assign({}, s, { id: i, date: d }), T0));
  assert.deepEqual(b.roster.map((x) => [x.name, x.off]), [['A', true], ['B', true], ['C', true], ['D', true]]);      // 記録の人は、名簿にも必ずいる
  const r = K.ranking(K.during(b, 'all', '2027-01-15'));
  assert.deepEqual(r.map((x) => [x.name, x.sum, x.n, x.plus, x.max, x.min]), [['A', 13700, 3, 3, 5100, 3500], ['C', 1400, 3, 3, 1000, 200], ['B', -6100, 3, 0, -1500, -2300], ['D', -9000, 3, 0, -3000, -3000]]);
  assert.equal(r[0].avg, 13700 / 3);
  assert.deepEqual(['all', 'year', 'month'].map((x) => K.during(b, x, '2027-01-15').map((y) => y.id)), [['r1', 'r2', 'r3'], ['r2', 'r3'], ['r2']]);
  assert.deepEqual(K.ranking(b.list, true).map((x) => [x.name, x.sum, x.n, x.games]), [['A', 4800, 3, 3], ['C', -2400, 3, 3], ['B', -2400, 3, 3]]);      // 精算方法によらない
  assert.deepEqual(K.lines(b.list, [id('A'), id('D')]).map((x) => x.pts.map((p) => p.v)), [[5100, 8600, 13700], [-3000, -6000, -9000]]);
});

test('書き出しの勧め：書き出していないセッションが10になったら出る', () => {
  const b = many(10);
  assert.equal(K.needExport(b), true);
  assert.equal(K.needExport(Object.assign({}, b, { saved: 1 })), false);
  assert.equal(K.removeRecord(Object.assign({}, b, { saved: 10 }), b.list[0].id).saved, 9);
});

test('10人・300セッション：保管の大きさと、読み込み・集計の時間', () => {
  const b = many(300), raw = JSON.stringify(b), t0 = performance.now(), x = K.readBook(raw), t1 = performance.now();
  K.ranking(x.list); K.lines(x.list, x.roster.slice(0, 3).map((y) => y.id));
  const t2 = performance.now();
  assert.equal(x.list.length, 300);
  assert.ok(raw.length < 1500000, `${raw.length}文字`);
  assert.ok(t1 - t0 < 400 && t2 - t1 < 400, `読み込み${(t1 - t0).toFixed(0)}ms 集計${(t2 - t1).toFixed(0)}ms`);
});

test('更新前の保存データ：設定・履歴・フリップの収支が残る。セッションがなければ、フリップの動きは同じ', () => {
  let s = L.changeFlip(L.newSave(), { base: 250, limit: 50, pay: 'all' });
  s = L.editFlip(s, { type: 'add' }).save;
  s = hit(hit(L.pickFlip(s, 1), '+5'), 'stop');
  const old = copy(s);
  delete old.session; delete old.page;
  const r = reload(old);
  assert.deepEqual([r.flip, r.settings, r.history, r.records, r.session, r.page], [s.flip, s.settings, s.history, s.records, null, null]);
  // セッションがないときは、logic.js の関数と同じ結果になる
  let a = L.pickFlip(L.clearFlip(r), 2);
  assert.equal(K.clearFlip(r).flip.people, r.flip.people);
  const same = (x, y) => { const f = (z) => { const c = copy(z); delete c.flip.game.id; return c; }; assert.deepEqual(f(x), f(y)); };
  same(K.clearFlip(r), L.clearFlip(r));
  const k = K.beginFlip(a, 0);
  assert.equal('session' in k.flip.game, false);
  assert.deepEqual(K.commitFlip(k, k.flip.game.pending.id), L.commitFlip(k, k.flip.game.pending.id));
  same(K.undoFlip(r, r.flip.last.id), L.undoFlip(r, r.flip.last.id));
});

test('壊れたセッションは開かず、元の参加者に戻す', () => {
  const s = open({}, L.editFlip(L.newSave(), { type: 'name', id: 1, name: 'もとの人' }).save);
  for (const f of [(x) => { x.session.log[0].v = 'x'; }, (x) => { x.session.players = 5; }, (x) => { x.session.log[0].p = 'だれ'; }]) {
    const x = copy(s);
    f(x);
    const r = reload(x);
    assert.equal(r.session, null);
    assert.deepEqual(r.flip.people.map((y) => y.name), ['もとの人', 'プレイヤー2']);
  }
  assert.equal(reload(Object.assign(copy(s), { session: 'x' })).session, null);
});

test('フリップの支払いが残りを超える確率：払う人は1人分、回す人は逆払いの人数分。上限なしと到達済みは入れない', () => {
  const near = (a, b, d) => assert.ok(Math.abs(a - b) <= d, `${a} と ${b}`);
  const at = (limits, o) => {
    let s = L.changeFlip(open(Object.assign({ players: four().map((x, i) => Object.assign({}, x, { limit: limits[i] })) }, o)), { base: 100, limit: 100, pay: 'all' });
    return L.pickFlip(s, s.flip.people[0].id);
  };
  // バイイン 3,000 のあと、残りは A 1,000、B 900、C 2,000、D 4,000
  const s = at([4000, 3900, 5000, 7000]), r = K.chances(s, s.flip.game), p = Object.fromEntries(r.map((x) => [x.name, x.p]));
  assert.deepEqual(r.map((x) => [x.name, x.left, x.spin]).sort(), [['A', 1000, true], ['B', 900, false], ['C', 2000, false], ['D', 4000, false]]);
  near(p.B, 0.15, 0.01); near(p.C, 0.065, 0.005); near(p.D, 0.03, 0.005);
  assert.equal(p.A, L.flipOver(s.flip.game, 1000, 3, true));      // 回す人：逆払いで、1人分 × 3人
  assert.ok(r.every((x, i) => !i || r[i - 1].p >= x.p));
  // 上限なしと、上限に到達した人は出さない。チップで精算するとき・人を選ぶ前・セッションがないときは、だれも出さない
  const u = at([null, 3000, 2500, 3001]);
  assert.deepEqual(K.chances(u, u.flip.game).map((x) => x.name), ['D']);
  const chip = at([4000, 4000, 4000, 4000], { by: 'chip' });
  assert.deepEqual(K.chances(chip, chip.flip.game), []);
  const none = L.pickFlip(s, null);
  assert.deepEqual(K.chances(none, none.flip.game), []);
  assert.deepEqual(K.chances(L.newSave(), L.newSave().flip.game), []);
  // 回すたびに変わる。最後の1回は、精算を記録したあとでも、回す前の g なら前の残りのまま
  const spin = (x, k) => { const c = L.flipTable(x.flip.game).cells.indexOf(k), y = K.beginFlip(x, c); return K.commitFlip(y, y.flip.game.pending.id).save; };
  const up = spin(s, '+5'), more = K.chances(up, up.flip.game), end = spin(up, 'stop');
  assert.ok(more.find((x) => x.name === 'B').p > p.B);
  assert.ok(end.session.log.some((e) => e.k === 'flip'));
  assert.deepEqual(K.chances(end, up.flip.game), more);
  assert.deepEqual(K.chances(end, end.flip.game), []);
});

test('通算は、選んだセッションだけでも出せる。消した記録は数えない', () => {
  const ppl = ['A', 'B'].map((name) => ({ id: `id${name}xx`, name, limit: null, off: false }));
  let b = K.newBook();
  b = Object.assign({}, b, { roster: ppl });
  [1000, 200, -500].forEach((v, i) => {
    let s = K.start(L.newSave(), { date: `2027-01-0${i + 1}`, name: '', buy: 3000, by: 'app', players: ppl, first: true, t: i + 1 });
    s = K.change(s, K.addOut, ppl[0].id, 3000 + v, 5); s = K.change(s, K.addOut, ppl[1].id, 3000 - v, 5);
    b = K.putRecord(b, K.pack(s.session, 9));
  });
  const ids = b.list.map((r) => r.id), sum = (x, set) => { const r = K.ranking(K.during(x, 'pick', '2027-01-05', new Set(set)), false).find((y) => y.id === ppl[0].id); return r ? r.sum : null; };
  assert.equal(sum(b, ids), 700);
  assert.equal(sum(b, [ids[0], ids[2]]), 500);
  assert.equal(sum(b, [ids[1]]), 200);
  assert.equal(sum(b, []), null);
  const less = K.removeRecord(b, ids[0]);
  assert.equal(sum(less, ids), -300);      // 消した id が選んだ中に残っていてもよい
  assert.deepEqual(K.readBook(JSON.stringify(less)), less);
});

test('開いているセッションを消すと、フリップは始める前に戻る。ゲーム中は消せない', () => {
  const was = L.newSave(), ppl = ['A', 'B', 'C'].map((name) => ({ id: `id${name}xx`, name, limit: null }));
  const s = K.start(was, { date: '2027-01-02', name: '', buy: 3000, by: 'app', players: ppl, first: true, t: 1 });
  const gone = K.discard(s);
  assert.equal(gone.session, null);
  assert.deepEqual(gone.flip.people, was.flip.people);
  assert.equal(K.discard(was), was);
  const on = K.beginFlip(L.changeFlip(L.pickFlip(s, s.session.players[0].fid), { pay: 'all' }), 0);
  assert.ok(L.flipOn(on.flip.game));
  assert.equal(K.discard(on), on);
});

/* ---- 差の補正 ---- */
/** n 人が buy ずつ入れて、outs の額でアウトした、終える前のセッション（アウトは draft） */
const ending = (buys, outs) => {
  const players = buys.map((_, i) => ({ id: `id${i}xx`, name: `人${i}`, limit: 5000, off: false }));
  let s = K.start(L.newSave(), { date: '2027-01-02', name: '', buy: 3000, by: 'app', players, first: false, t: 1e12 });
  buys.forEach((v, i) => { s = K.change(s, K.addIn, players[i].id, v, 1e12); });
  outs.forEach((v, i) => { s = K.change(s, K.setDraft, players[i].id, v); });
  return s;
};
const settled = (s, fix, st) => { const c = K.closed(s.session, s.session.draft, 2e12), v = fix && K.split(c, fix.how, fix.p); return K.finish(s, st || drawer(), 'k', s.session.draft, 2e12, fix && Object.assign({ v }, fix)); };
function drawer(init) { const m = new Map(init ? [['k', init]] : []); return { m, getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) }; }

test('差を全員で均等に分ける：100点単位。余りは収支の高い人から、100点未満は1位の人。合計は0', () => {
  // バイイン 39,000・アウト 30,700（差 8,300）を10人で
  const buys = [3000, 3000, 3000, 3000, 3000, 3000, 3000, 6000, 6000, 6000], outs = [9000, 200, 5000, 0, 3000, 1000, 500, 7000, 4000, 1000];
  assert.equal(buys.reduce((a, b) => a + b), 39000); assert.equal(outs.reduce((a, b) => a + b), 30700);
  const r = settled(ending(buys, outs), { how: 'even' }), t = K.review(r.book.list[0]);
  assert.equal(t.diff, 8300); assert.equal(t.rest, 0);
  assert.deepEqual(t.rows.map((x) => x.fix), [900, 900, 900, 800, 800, 800, 800, 800, 800, 800]);      // 収支の高い順
  assert.deepEqual(t.rows.slice(0, 3).map((x) => x.name), ['人0', '人2', '人7']);
  assert.equal(t.rows.reduce((a, x) => a + x.net, 0), 0);
  assert.ok(K.settle(t.rows.map((x) => ({ id: x.id, v: x.net }))).length > 0);
  // アウトが多すぎるとき：同じ分け方で引く
  const m = K.review(settled(ending([3000, 3000, 3000], [5000, 3000, 1750]), { how: 'even' }).book.list[0]);
  assert.equal(m.diff, -750);
  assert.deepEqual(m.rows.map((x) => [x.name, x.fix]), [['人0', -350], ['人1', -200], ['人2', -200]]);
  assert.equal(m.rows.reduce((a, x) => a + x.net, 0), 0);
  // 1人に付ける
  const o = K.review(settled(ending([3000, 3000, 3000], [5000, 3000, 1750]), { how: 'one', p: 'id1xx' }).book.list[0]);
  assert.deepEqual(o.rows.map((x) => x.fix), [0, -750, 0]);
  assert.equal(o.rest, 0);
});

test('差の分け方は、どんな人数と差でも合計が差と同じになる', () => {
  let x = 7;
  const rnd = (n) => { x = (x * 48271) % 2147483647; return x % n; };
  for (let i = 0; i < 400; i++) {
    const n = 2 + rnd(9), s = ending(Array.from({ length: n }, () => 1 + rnd(9000)), Array.from({ length: n }, () => rnd(9000))), c = K.closed(s.session, s.session.draft, 5), d = K.tally(c).diff;
    const v = K.split(c, 'even'), a = v.map((y) => Math.abs(y[1]));
    assert.equal(v.reduce((p, y) => p + y[1], 0), d);
    assert.ok(v.every((y) => Math.sign(y[1]) === Math.sign(d)));
    if (d) { const k = K.setFix(c, 'even', null, 5); assert.equal(K.tally(k).rows.reduce((p, y) => p + y.net, 0), 0); assert.ok(Math.max(...a) - (a.length < n ? 0 : Math.min(...a)) < 200); }
  }
});

test('補正は別の記録として残る。バイイン・アウト・負け可能額の残りは変わらず、書き出して読んでも同じ', () => {
  const s = ending([3000, 3000], [1000, 4500]), r = settled(s, { how: 'even' }), rec = r.book.list[0], u = K.unpack(rec);
  assert.deepEqual(rec.g.filter((e) => e[0] !== 'i' && e[0] !== 'o'), []);
  assert.deepEqual(u.fix, { t: 2e12, how: 'even', v: [['id1xx', 300], ['id0xx', 200]] });
  const a = K.rowOf(u, 'id0xx');
  assert.deepEqual([a.in, a.out, a.fix, a.net, a.left], [3000, 1000, 200, -1800, 3000]);      // 残り＝5,000−2,000
  assert.deepEqual(K.pack(u, rec.t1), rec);
  const back = K.readFile(K.exportJson(r.book, 'x'));
  assert.equal(back.error, null);
  assert.deepEqual(back.data.list[0], rec);
  assert.deepEqual(K.readBook(JSON.stringify(r.book)).list[0], rec);
  assert.ok(K.exportCsv(r.book).split('\r\n')[1].endsWith('"",500,300') || K.exportCsv(r.book).split('\r\n')[1].endsWith('5000,500,300'));
  const text = K.report(rec, K.nameIn(r.book));
  assert.ok(text.includes('補正+200') && text.includes('差 500点を、全員で均等に分けて補正しました') && text.includes('精算'));
  assert.equal(K.ranking(r.book.list, false)[0].sum, 1800);
});

test('確定した記録を直して差が変わると、補正は消える。差が変わらなければ残る', () => {
  const rec = settled(ending([3000, 3000], [1000, 4500]), { how: 'one', p: 'id0xx' }).book.list[0], u = K.unpack(rec), out = u.log.find((e) => e.k === 'out');
  const cut = K.pack(K.editEntry(u, out.n, 1200), rec.t1);
  assert.equal(cut.c, undefined);
  assert.equal(K.review(cut).rest, 300);
  const again = K.pack(K.setFix(K.unpack(cut), 'even', null, 2e12), rec.t1);
  assert.equal(K.review(again).rest, 0);
  assert.deepEqual(K.pack(K.setHead(K.setLimit(u, 'id0xx', 9000, 2e12), { name: '変えた' }), rec.t1).c, rec.c);
  assert.equal(K.pack(K.setFix(u, null), rec.t1).c, undefined);
});

test('補正のない古い記録も読める。壊れた補正は、それだけを外して記録は残す', () => {
  const rec = settled(ending([3000, 3000], [1000, 4500]), null).book.list[0];
  assert.equal('c' in rec, false);
  assert.equal(K.review(rec).rest, 500);
  const book = (r) => JSON.stringify(Object.assign(K.newBook(), { roster: [], list: [r] }));
  assert.deepEqual(K.readBook(book(rec)).list, [rec]);
  for (const c of [5, [], [0, 0, []], [0, 0, [[0, 400]]], [0, 2, [[0, 500]]], [0, 0, [[9, 500]]], [0, 0, [[0, 250], [0, 250]]], [0, 0, [[0, 500.5]]], null]) assert.deepEqual(K.readBook(book(Object.assign({}, rec, { c }))).list, [rec]);
  assert.equal(K.readBook(book(Object.assign({}, rec, { c: [0, 1, [[0, 500]]] }))).list[0].c[2][0][1], 500);
});

test('補正の確定は1回の保存で行う。見せた分け方と入力が違うときは確定しない。2度押しても1件', () => {
  const s = ending([3000, 3000], [1000, 4500]), st = drawer(), v = K.split(K.closed(s.session, s.session.draft, 5), 'even');
  const other = K.change(s, K.setDraft, 'id0xx', 1100);
  const no = K.finish(other, st, 'k', other.session.draft, 2e12, { how: 'even', v });
  assert.equal(no.error, 'changed'); assert.equal(no.save, other); assert.equal(st.m.size, 0);
  const ok = K.finish(s, st, 'k', s.session.draft, 2e12, { how: 'even', v });
  assert.equal(ok.error, null); assert.equal(ok.save.session, null);
  assert.equal(K.finish(ok.save, st, 'k', {}, 2e12, { how: 'even', v }).error, 'locked');
  // 保管まで書いたあと、消す前に閉じられたとき：開いたままのセッションは片付き、記録は1件のまま
  const list = K.readBook(st.getItem('k')).list;
  assert.equal(list.length, 1); assert.ok(list[0].c);
  assert.equal(K.recover(s, K.readBook(st.getItem('k'))).session, null);
});
