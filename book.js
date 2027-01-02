/*
 * book.js — 「収支」タブの画面。計算と保存の形は ledger.js にあり、ここは見せ方と操作だけを持つ。
 * app.js が host（保存データの受け渡し・確認の窓・シートなど）を渡して1回だけ呼ぶ。
 */
(function (root) {
  'use strict';

  root.RouletteBook = function (host) {
    const K = root.RouletteLedger, L = root.RouletteLogic, C = K.CONFIG, { $, fmt, signed, esc, fit, ask, toast, slideTo, motion } = host;
    const box = $('book'), nav = $('bookNav'), head = $('bookHead'), area = $('bookArea'), bar = $('bookBar'), modal = $('bookModal'), sheetBox = $('bookSheet');
    const KEY = `${host.key}.book`, store = { getItem: (k) => localStorage.getItem(k), setItem: (k, v) => localStorage.setItem(k, v) };
    const TABS = [['now', 'セッション'], ['list', '記録'], ['rank', '通算'], ['names', '名簿']];
    const BY = { app: 'アプリで精算', chip: 'チップで精算' };
    const MARK = { app: 'アプリ', chip: 'チップ' };
    const END = { stop: 'STOP', max: 'MAX', stage: '激アツ', lose: '没収', reverse: '逆払い' };
    const KIND = { in: 'バイイン', out: 'アウト' };
    const WARN = { low: '残りわずか', over: '上限に到達' };
    const TWICE = 'チップを渡したのにアプリで精算を選ぶと、二重に計算されます。';
    const KEEP = '記録は端末の中だけに保存されます。ブラウザのデータを消すと失われます。';
    const ERR = { store: 'この端末に保存できませんでした。入力は残っています', broken: '保管した記録を読めないため、書き込みを止めています', full: '記録がいっぱいで、これ以上追加できません', changed: '入力が変わりました。もう一度確かめてください' };
    const NAME_ERR = { empty: '名前を入れてください', duplicate: '同じ名前の人がいます', full: `名簿は${C.people.roster}人までです`, missing: 'その人は名簿にいません' };

    /* ---- 保管（名簿と終わったセッション）。使うときに読み、ほかのタブが変えていたら読み直す ---- */
    let book = null, raw, broken = false;
    function load() {
      let t = raw;
      try { t = store.getItem(KEY); } catch (e) { if (book) return book; t = null; }
      if (book && t === raw) return book;
      const b = K.readBook(t);
      broken = !b;
      raw = t;
      return book = b || K.newBook();
    }
    function write(fn) {
      const r = K.writeBook(store, KEY, fn);
      if (r.error) { broken = r.error === 'broken'; toast(ERR[r.error], true); return false; }
      book = r.book; raw = r.raw;
      return true;
    }

    /* 通算で選んだセッション。回すたびの保存とは別の、小さいキーに残す */
    const PICK = `${host.key}.pick`;
    let chosen = new Set();
    try { const x = JSON.parse(store.getItem(PICK)); if (Array.isArray(x)) chosen = new Set(x.filter((y) => typeof y === 'string')); } catch (e) { /* 読めないときは、選んでいない状態から */ }
    function choose(ids) {
      const has = new Set(load().list.map((r) => r.id));
      chosen = new Set([...ids].filter((x) => has.has(x)));
      try { store.setItem(PICK, JSON.stringify([...chosen])); } catch (e) { /* 保存できなくても、閉じるまでは使える */ }
    }

    /* 途中の画面の見せ方（'rows' 一覧・'cards' カード）。選ぶまでは人数で決め、選んだあとはそれを覚える */
    const VIEW = `${host.key}.view`;
    let shape = null;
    try { const x = store.getItem(VIEW); if (x === 'rows' || x === 'cards') shape = x; } catch (e) { /* 読めないときは、人数で決める */ }
    const shapeOf = (s) => shape || (s.players.length >= C.listFrom ? 'rows' : 'cards');

    const session = () => host.save.session;
    const day = (d) => d.replace(/-0?/g, '/');
    const clock = (t) => { const d = new Date(t); return `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`; };
    const tone = (n) => (n > 0 ? 'up' : n < 0 ? 'down' : '');
    const left = (n) => (n < 0 ? '−' : '') + fmt(n);      // 残りの額。増減ではないので、＋は付けない
    const money = (n, cls) => `<span class="${cls || ''} ${tone(n)}">${signed(n)}</span>`;
    const btn = (act, label, cls, data) => `<button type="button" class="${cls || 'plain'}" data-do="${act}"${data || ''}>${label}</button>`;
    const nameOf = () => K.nameIn(load());
    const todayOf = () => K.dayOf(new Date());

    let at = { p: 'now' }, form = null, picked = null, sheet = null, span = 'all', onlyFlip = false, lines = [], probe = null;

    /* ================================================================
     * 金額の入力。早押しは足し算、数字は打ち直し
     * ================================================================ */
    const QUICK = [1000, 3000, 5000, 10000];
    /** o: { value, extra: [名前, 押したとき], change(値か null) } */
    function makePad(o) {
      const el = document.createElement('div');
      let t = o.value === null || o.value === undefined ? '' : String(o.value), fresh = true;
      const key = (k, label, cls, name) => `<button type="button" data-k="${k}"${cls ? ` class="${cls}"` : ''}${name ? ` aria-label="${name}"` : ''}>${label}</button>`;
      el.className = 'bk-pad';
      el.innerHTML = `<div class="bk-quick">${QUICK.map((n) => key(`+${n}`, `+${fmt(n)}`)).join('')}</div><div class="bk-keys">${
        [1, 2, 3].map((n) => key(n, n)).join('')}${key('back', '⌫', 'fn', '1文字消す')}${[4, 5, 6].map((n) => key(n, n)).join('')}${key('clear', '消す', 'fn tall')}${[7, 8, 9].map((n) => key(n, n)).join('')}${
        key(0, 0)}${key('00', '00')}${key('000', '000')}${o.extra ? key('extra', o.extra[0], 'fn') : key('', '', 'none')}</div>`;
      const press = (k) => {
        if (k === 'extra') return o.extra[1]();
        let n = t;
        if (k === 'clear') n = '';
        else if (k === 'back') n = t.slice(0, -1);
        else if (k[0] === '+') n = String(Number(t || 0) + Number(k.slice(1)));
        else n = ((fresh ? '' : t) + k).replace(/^0+(?=\d)/, '');
        if (Number(n) > C.max) { host.nudge(el); return; }
        fresh = false;
        t = n;
        o.change(t === '' ? null : Number(t));
      };
      el.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b && b.dataset.k) press(b.dataset.k); });
      return { el, press, set(v) { t = v === null || v === undefined ? '' : String(v); fresh = true; } };
    }
    let typing = null;      // 開いている数字ボタン。キーボードの数字でも打てるようにする
    document.addEventListener('keydown', (e) => {
      if (!typing || !typing.el.isConnected || (!modal.hidden && box.contains(typing.el)) || e.metaKey || e.ctrlKey || e.altKey || /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) return;
      if (/^\d$/.test(e.key)) typing.press(e.key); else if (e.key === 'Backspace') { e.preventDefault(); typing.press('back'); }
    });
    /** 金額を1つ聞く。o: { title, ok, value, min, none: 「なし」も選べる, hint(値), fn(値) } */
    function askAmount(o) {
      const el = document.createElement('div');
      let v = o.value === undefined ? null : o.value, none = false;
      el.className = 'bk-ask';
      el.innerHTML = '<div class="bk-show"><p class="bk-num"><b></b></p><p class="bk-hint" aria-live="polite"></p></div>';
      const show = () => {
        const b = el.querySelector('b'), ok = none || K.amount(v, o.min || 0) !== null;
        b.textContent = none ? 'なし' : v === null ? '0' : fmt(v);
        b.classList.toggle('off', v === null && !none);
        fit(b.parentNode);
        el.querySelector('.bk-hint').textContent = (ok && o.hint && o.hint(none ? null : v)) || '';
        $('cYes').disabled = !ok;
      };
      const pad = makePad({ value: v, extra: o.none && ['なし', () => { none = true; v = null; pad.set(null); show(); }], change(x) { v = x; none = false; show(); } });
      el.append(pad.el);
      typing = pad;
      ask(o.title, el, o.ok, () => o.fn(none ? null : v), false, { calm: true, pad: true });
      show();
    }
    /** 名前を1つ聞く。使えない名前なら、理由を見せて聞き直す */
    function askName(title, value, ok, fn, note) {
      ask(title, note || `${C.people.name}文字まで`, ok, () => { const v = $('cName').value, bad = fn(v); if (bad) askName(title, v, ok, fn, bad); }, false, { calm: true, name: value });
    }

    /* ================================================================
     * 開いているセッションの操作。いつも最新の保存データに対して行う
     * ================================================================ */
    function act(fn, ...a) {
      host.fresh();
      const was = host.save, next = K.change(was, fn, ...a);
      if (next === was || next.session === was.session) return false;
      host.put(next);
      return true;
    }
    /* ---- 取り消し。バイインとアウトを、新しい順に UNDO 件まで1件ずつ戻せる ---- */
    const UNDO = 5, SHOW = 8000;
    let undos = [], undoOn = false, undoTimer = 0;      // { s: セッションの id, e: 入れたときの記録 }。新しい順
    /** 手で直した・消した記録は、取り消さない。ほかのタブで変わっていないかも、ここで確かめる */
    function undoable({ s, e }) {
      const x = session() && session().id === s && session().log.find((y) => y.n === e.n);
      return !!x && ['t', 'k', 'p', 'v'].every((k) => x[k] === e[k]);
    }
    const prune = () => { undos = undos.filter(undoable); };
    function showUndo() {
      undoOn = true;
      clearTimeout(undoTimer);
      undoTimer = setTimeout(() => { undoOn = false; drawUndo(); }, SHOW);
    }
    /** 今入れた記録を、取り消せるようにする */
    function snack() {
      prune();
      undos = [{ s: session().id, e: session().log.at(-1) }].concat(undos).slice(0, UNDO);
      showUndo();
    }
    const undoText = (e) => `${e.k === 'in' ? '＋バイイン' : 'アウト'} ${fmt(e.v)}`;
    function drawUndo() {
      const el = $('bookUndo'), was = el.hidden ? null : el.dataset.n;
      prune();
      el.hidden = !undoOn || !undos.length || at.p !== 'now';
      area.classList.toggle('snacked', !el.hidden);
      if (el.hidden) return;
      const { e } = undos[0], rest = undos.length - 1;
      el.dataset.n = e.n;
      el.innerHTML = `<span><b>${esc(session().players.find((x) => x.id === e.p).name)}</b><b>${undoText(e)}</b><small>${clock(e.t)}${rest ? `・ほかに${rest}件戻せます` : ''}</small></span>${btn('undo', '元に戻す', 'bk-undo')}`;
      if (was !== String(e.n)) motion(el, [{ opacity: was === null ? 0 : 0.35, transform: 'translateY(14px)' }, { opacity: 1, transform: 'none' }], 200);
    }

    /* ---- 連打よけ。「＋バイイン」を入れた人のボタンだけ、HOLD ミリ秒は受け付けない ---- */
    const HOLD = 800, held = new Map();      // 名簿の id → また押せるようになる時刻
    const holding = (pid) => performance.now() < (held.get(pid) || 0);
    const buyText = (pid) => (holding(pid) ? '✓ 追加' : `＋${shapeOf(session()) === 'rows' ? '' : 'バイイン '}<b>${fmt(session().buy)}</b>`);
    const buyBtn = (pid) => btn('buy', buyText(pid), `bk-buy${holding(pid) ? ' done' : ''}`, ` data-p="${pid}" data-fit="${shapeOf(session()) === 'rows' ? 8 : 10}"${holding(pid) ? ' aria-disabled="true"' : ''}`);
    function hold(pid) {
      held.set(pid, performance.now() + HOLD);
      setTimeout(() => {      // そのボタンだけを元に戻す。画面は作り直さない
        const x = session() && !holding(pid) && area.querySelector(`[data-do=buy][data-p="${pid}"]`);
        if (!x) return;
        x.innerHTML = buyText(pid);
        x.classList.remove('done');
        x.removeAttribute('aria-disabled');
        x.style.fontSize = '';
        fitAll(x.parentNode);
      }, HOLD + 20);
    }
    /** バイイン。上限を超えるときは、確かめてから入れる */
    function buyIn(pid, v) {
      host.fresh();
      const s = session(), x = s && s.players.find((y) => y.id === pid);
      if (!x) return render();
      const go = () => {
        if (!act(K.addIn, pid, v, Date.now())) { toast(ERR.full, true); return; }
        hold(pid);
        snack();
        refresh();
      };
      const over = K.overBy(s, pid, v), r = K.rowOf(s, pid);
      if (over) ask(`上限を${fmt(over)}点超えます`, `${x.name} の残りは${left(r.left)}点です。${fmt(v)}点のバイインを、そのまま追加できます。記録に「上限超過」の印が付きます。`, '追加する', go); else go();
    }
    const busyTell = (x) => `${x ? `${x.name} は、` : ''}フリップのゲーム中です。終わってからできます`;
    function cashOut(pid) {
      host.fresh();
      const s = session(), x = s && s.players.find((y) => y.id === pid);
      if (!x) return render();
      if (K.playingNow(host.save, pid)) return toast(busyTell(x), true);
      askAmount({
        title: `${x.name} のアウト`, ok: 'アウトする', hint: (v) => { const r = K.rowOf(session() || s, pid); return `収支 ${signed(r.net + v)}`; },
        fn(v) {
          if (K.playingNow(host.save, pid)) return toast(busyTell(x), true);
          if (!act(K.addOut, pid, v, Date.now())) return toast(ERR.full, true);
          snack();
          refresh();
        },
      });
    }

    /* ---- 1人の記録（セッション中と、保管した記録の両方で使う） ---- */
    const recordOf = (id) => load().list.find((r) => r.id === id);
    /** id が null なら開いているセッション、そうでなければ保管した記録 */
    const look = (id) => { if (id === null) return session(); const r = recordOf(id); return r ? K.unpack(r) : null; };
    /** 記録を変える。保管した記録は、確かめてから変える */
    function amend(id, title, fn, said) {
      if (id === null) return apply(id, fn, said);
      const now = look(id);
      if (!now || fn(now) === now) return;
      const lost = now.fix && !K.fixFits(fn(now)) ? '差が変わるので、補正は消えます。差の分け方は、もう一度選べます。' : '';
      ask('確定した記録を変えますか？', `${title}。収支と通算も変わります。${lost}`, '変える', () => apply(id, fn, lost ? `${said}。補正は消えました` : said));
    }
    function apply(id, fn, said) {
      if (id === null) { if (act(fn)) { prune(); toast(said); } }      // 直した記録と消した記録だけを、「元に戻す」から外す
      else if (write((b) => { const r = b.list.find((x) => x.id === id), s = r && K.unpack(r), n = s && fn(s); return !s || n === s ? b : K.putRecord(b, K.pack(n, r.t1)); })) toast(said);
      refresh();
    }
    /** フリップの精算方法を変える。変える前に、全員の収支がどう変わるかを見せる */
    function changeWay(id, n, v) {
      const live = id === null, fn = (s) => K.setBy(s, n, v), name = live ? null : nameOf(), body = () => {
        if (live) host.fresh();
        const s = look(id), z = s && fn(s);
        if (!s || z === s) return '';
        const after = new Map(K.tally(z).rows.map((x) => [x.id, x])), rows = K.tally(s).rows.map((x) => ({ x, y: after.get(x.id), d: after.get(x.id).net - x.net })), yet = live && rows.some(({ x, d }) => d && !x.gone);
        return `<ul class="bk-moves">${rows.filter((r) => r.d).concat(rows.filter((r) => !r.d)).map(({ x, y, d }) => `<li class="${d ? '' : 'same'}"><b>${esc(live ? x.name : name(x.id, x.name))}</b>${d ? money(d) : '<span>変わりません</span>'}${d ? `<small>${live && !x.gone ? 'アウト前' : `収支 ${signed(x.net)} → ${signed(y.net)}`}</small>` : ''}</li>`).join('')}</ul>
          <p class="note">${yet ? '「アウト前」の人は、アウトしたときの収支と負け可能額の残りが、この額だけ変わります。' : live ? '' : '確定した記録なので、通算も変わります。'}${v === 'app' ? TWICE : ''}</p>`;
      };
      const seen = body(), el = document.createElement('div');
      if (!seen) return refresh();
      el.innerHTML = seen;
      ask(`精算方法を「${MARK[v]}」に\n変えますか？`, el, '変える', () => { if (body() === seen) apply(id, fn, `${BY[v]}にしました`); else { toast(ERR.changed, true); refresh(); } }, false, { calm: live });
      fitAll(el);
    }

    /** 保管した記録の差を補正する（fix が null なら、補正をやめる） */
    function fixRecord(id, fix) {
      let bad = false;
      const ok = write((b) => {
        const r = b.list.find((x) => x.id === id), n = r && K.setFix(K.unpack(r), fix && fix.how, fix && fix.p, Date.now(), fix && fix.v);
        bad = !n;
        return n ? K.putRecord(b, K.pack(n, r.t1)) : b;
      });
      if (bad) toast(ERR.changed, true); else if (ok) { host.closeModals(); toast(fix ? '差を補正しました' : '補正をやめました'); }
      refresh();
    }

    /** 記録した額を直す。バイインを0にしたら、その記録を消す */
    function fixAmount(id, n) {
      const s = look(id), e = s && s.log.find((x) => x.n === n), x = e && s.players.find((y) => y.id === e.p);
      if (!x) return refresh();
      const name = id === null ? x.name : nameOf()(x.id, x.name), more = (v) => (e.k === 'in' && v > e.v ? K.overBy(look(id) || s, x.id, v - e.v) : 0);
      askAmount({
        title: `${name} の${KIND[e.k]}を直す`, ok: '直す', value: e.v,
        hint: (v) => (v === 0 && e.k === 'in' ? '0にすると、この記録を消します' : id === null && more(v) ? `上限を${fmt(more(v))}点超えます` : `直す前 ${fmt(e.v)}`),
        fn(v) {
          if (v === 0 && e.k === 'in') return amend(id, `${name} のバイイン ${fmt(e.v)} を消します`, (y) => K.removeEntry(y, n), '消しました');
          const go = () => amend(id, `${name} の${KIND[e.k]} ${fmt(e.v)} を ${fmt(v)} に直します`, (y) => K.editEntry(y, n, v), `${fmt(e.v)} → ${fmt(v)} に直しました`);
          if (id === null && more(v)) ask(`上限を${fmt(more(v))}点超えます`, `${name} のバイインを ${fmt(v)}点に、そのまま直せます。記録に「上限超過」の印が付きます。`, '直す', go); else go();
        },
      });
    }

    function personSheet(o) {
      const { id, p: pid } = o;
      const s = look(id), r = s && K.rowOf(s, pid);
      if (!r) return null;
      const live = id === null, name = live ? r.name : nameOf()(pid, r.name), key = live ? '' : ` data-id="${id}"`, who = ` data-p="${pid}"${key}`, names = (x) => { const y = s.players.find((z) => z.id === x); return live ? y.name : nameOf()(x, y.name); };
      const log = s.log.filter((e) => (e.k === 'flip' ? e.w === pid || e.o.includes(pid) : e.p === pid)), row = (e) => {
        const t = `<time>${clock(e.t)}</time>`, n = ` data-n="${e.n}"${who}`;
        if (e.k === 'limit') return `<li class="lim">${t}<span>負け可能額 ${e.from === null ? 'なし' : fmt(e.from)}→${e.to === null ? 'なし' : fmt(e.to)}</span></li>`;
        if (e.k === 'flip') {
          const all = K.flipRows(e), d = all.find((x) => x[0] === pid)[1], open = o.open === e.n, did = (x, v) => (x === e.w ? '回した' : v > 0 ? '受け取った' : v < 0 ? '払った' : '支払いなし');
          const more = open ? `<div class="bk-more"><ul>${all.map(([x, v]) => `<li><small>${did(x, v)}${v || x === e.w ? '人' : ''}</small><b>${esc(names(x))}</b>${money(v)}</li>`).join('')}</ul>
            <div class="seg bk-by" role="group" aria-label="精算方法">${['app', 'chip'].map((k) => `<button type="button" data-do="by" data-v="${k}"${n} aria-pressed="${e.by === k}">${BY[k]}</button>`).join('')}</div></div>` : '';
          return `<li class="flip"><button type="button" class="bk-flip" data-do="flip" data-n="${e.n}" aria-expanded="${open}">${t}<span>${did(pid, d)}<em class="${e.by}">${MARK[e.by]}</em><small>${END[e.r]}・${e.w === pid ? `<u>${e.o.length === 1 ? esc(names(e.o[0])) : `${e.o.length}人`}</u>が相手` : `<u>${esc(names(e.w))}</u>が回した`}</small></span><b data-fit>${money(d)}</b><i aria-hidden="true"></i></button>${more}</li>`;
        }
        return `<li class="io"><button type="button" class="bk-line" data-do="edit"${n}>${t}<span>${KIND[e.k]}</span><b>${fmt(e.v)}</b><i>直す</i></button>${btn('del', '×', 'bk-mini x', `${n} aria-label="この記録を消す"`)}${e.over ? `<em class="bk-over">上限超過 ${fmt(e.over)}</em>` : ''}</li>`;
      };
      const pick = (...k) => log.filter((e) => k.includes(e.k)).map(row).join(''), cash = pick('in', 'out'), flips = pick('flip'), limits = pick('limit');
      return {
        title: name,
        html: `<dl class="bk-four">${four(r, false, live)}</dl>${limitLine(r)}
          <h3>バイインとアウト</h3><ol class="bk-log">${cash || '<li class="empty">まだ記録がありません。</li>'}</ol>
          <div class="bk-two">${btn(live ? 'buyOther' : 'addIn', live ? '別の額でバイイン' : 'バイインを足す', 'plain', who)}${btn(live ? 'out' : 'addOut', live ? 'アウト' : 'アウトを足す', 'plain', who)}</div>
          ${flips ? `<h3>フリップ</h3><ol class="bk-log">${flips}</ol><p class="note">押すと、内訳と精算方法を出します。精算方法は、そのゲームの全員に反映します。</p>` : ''}
          ${r.fix ? `<h3>補正</h3><ol class="bk-log"><li><time>${clock(s.fix.t)}</time><span>差 ${fmt(K.tally(s).diff)}点の補正<small>${s.fix.how === 'one' ? 'この人につけた分' : '全員で均等に分けた分'}。収支に入っています</small></span><b>${money(r.fix)}</b></li></ol>` : ''}
          <h3>負け可能額</h3>${btn('limit', `負け可能額を変える（今は${r.limit === null ? 'なし' : fmt(r.limit)}）`, 'plain', who)}${limits ? `<ol class="bk-log">${limits}</ol>` : ''}
          ${live && !K.inUse(s, pid) && s.players.length > C.people.min ? btn('drop', 'セッションから外す', 'reset', who) : ''}`,
      };
    }
    /** バイイン・アウト・フリップ・収支の4つ。fix：記録のあるバイインとアウトは、押して直せるボタンにする。
     *  live：途中のセッション。アウトするまでは収支が決まらないので「—」にする */
    const four = (r, fix, live) => [['バイイン', fmt(r.in), '', 'in', r.ins], ['アウト', fmt(r.out), '', 'out', r.outs], ['フリップ', signed(r.flip), tone(r.flip)], live && !r.gone ? ['収支', '—', 'off'] : ['収支', signed(r.net), tone(r.net)]].map(([n, v, c, k, has]) => (fix && has
      ? `<div class="fix"><dt class="pen">${n}</dt><dd><button type="button" data-do="fix" data-k="${k}" data-p="${r.id}" aria-label="${n} ${v} を直す" data-fit>${v}</button></dd></div>`
      : `<div><dt>${n}</dt><dd class="${c || ''}" data-fit>${v}</dd></div>`)).join('');
    const limitLine = (r) => `${r.chip ? `<p class="note">チップで精算したフリップ ${signed(r.chip)}（アウトに含まれるので、収支には足していません）</p>` : ''}${r.left === null ? '' : `<p class="bk-rest ${r.level || ''}">負け可能額の残り <b>${left(r.left)}</b>／${fmt(r.limit)}${r.level ? `<em>${WARN[r.level]}</em>` : ''}</p>`}`;

    /* ================================================================
     * 画面
     * ================================================================ */
    const PAGES = {
      now() { return session() ? pageLive() : pageHome(); },
      start: pageStart, finish: pageFinish, list: pageList, wipe: pageWipe, one: pageOne, rank: pageRank, names: pageNames,
    };
    function render(keep) {
      load();
      const s = session();
      if (at.p === 'finish' && !s) at = { p: 'now' };
      if (at.p === 'start' && s) at = { p: 'now' };
      if ((at.p === 'one' && !recordOf(at.id)) || (at.p === 'wipe' && !load().list.length)) at = { p: 'list' };
      const top = keep ? area.scrollTop : 0, v = PAGES[at.p](), sub = !TABS.some((x) => x[0] === at.p);
      nav.hidden = sub;
      head.hidden = !sub;
      box.dataset.p = at.p === 'now' && s ? 'live' : at.p;
      for (const b of nav.children) b.setAttribute('aria-pressed', b.dataset.p === at.p);
      head.innerHTML = sub ? `${btn('back', '‹ 戻る', 'bk-back')}<h2>${v.title}</h2>` : '';
      typing = null;
      area.innerHTML = `${host.stored ? '' : '<p class="bk-alert">この端末に保存できていません。記録はこの画面の中だけに残っています。閉じる前に、画面を控えてください。</p>'}${broken ? `<div class="bk-alert">保管した記録を読めません。上書きしないように、書き込みを止めています。<div class="bk-two">${btn('copyRaw', '中身をコピー')}${btn('renew', '新しく始める')}</div></div>` : ''}${v.html}`;
      area.classList.toggle('rows', !!v.rows);
      if (v.pad) area.parentNode.dataset.pad = '1'; else delete area.parentNode.dataset.pad;
      $('bookPad').replaceChildren(...(v.pad ? [v.pad] : []));
      bar.innerHTML = v.bar || '';
      bar.hidden = !v.bar;
      if (v.after) v.after();
      fitAll(box);
      area.scrollTop = top;
      drawUndo();
      host.syncBack();
    }
    /** はみ出す数字と名前だけを縮める。先にまとめて測り、あとでまとめて変える。data-fit に数字があれば、その大きさまで縮める */
    function fitAll(el) {
      const least = (x) => Number(x.dataset.fit) || (x.tagName === 'DD' ? 1 : 10);
      for (const x of el.querySelectorAll('.seg')) slideTo(x);
      let wide = [...el.querySelectorAll('[data-fit]')].filter((x) => x.scrollWidth > x.clientWidth);
      // 端末によっては文字の幅が大きさどおりに縮まないので、入るまで何回か見直す。名前は読める大きさまでにして、それでも入らなければ「…」にする
      for (let i = 0; i < 4 && wide.length; i++) {
        const size = wide.map((x) => [x, parseFloat(getComputedStyle(x).fontSize) * (x.clientWidth / x.scrollWidth) * 0.98]);
        for (const [x, v] of size) if (v) x.style.fontSize = `${Math.max(least(x), Math.floor(v * 10) / 10)}px`;
        wide = wide.filter((x) => x.scrollWidth > x.clientWidth && parseFloat(x.style.fontSize) > Math.min(10, least(x)));
      }
    }
    function refresh() { render(true); if (sheet && !modal.hidden) drawSheet(true); }
    function go(p, more) { at = Object.assign({ p }, more); render(); motion(area, [{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], 200); }

    const askExport = () => (K.needExport(load()) ? `<div class="bk-tip">書き出していないセッションが${book.list.length - book.saved}回分あります。バックアップを残しておくと安心です。${btn('data', '書き出す', 'plain')}</div>` : '');
    function pageHome() {
      const last = load().list.at(-1);
      return {
        html: `<div class="bk-mid"><p class="bk-lead">身内のゲームの点数を、<br>セッションごとに記録します。</p><p class="note">バイインとアウトを入れると、収支と「誰が誰に何点渡すか」が出ます。フリップの結果は、自動で入ります。</p></div>
          ${askExport()}${last ? `<h3>前回のセッション</h3><ul class="bk-list">${row(last)}</ul>` : ''}<p class="note">${KEEP}</p>`,
        bar: btn('start', 'セッションを始める', 'spin'),
      };
    }

    /* ---- 途中 ---- */
    function pageLive() {
      const s = session(), t = K.tally(s), on = L.flipOn(host.save.flip.game), view = shapeOf(s), rows = view === 'rows';
      const tip = on && !(rows && K.counts(host.save)) ? `<p class="bk-tip slim">フリップのゲーム中です。${K.counts(host.save) ? '結果が決まると、ここに反映します' : 'セッションの前に始めたゲームなので、反映しません'}</p>` : '';
      return {
        rows,
        html: `<div class="bk-top2"><button type="button" class="bk-sum" data-do="session"><span><b data-fit>${esc(s.name) || 'セッション中'}</b><small>${rows && on && K.counts(host.save) ? '<em>フリップのゲーム中</em>' : `<span class="d">${day(s.date)}・</span><span class="t">${clock(s.start)}開始・</span>${s.players.length}人・${BY[s.by]}`}</small></span><i>設定 ›</i></button>
          <div class="seg bk-view" role="group" aria-label="見せ方">${[['rows', '一覧'], ['cards', 'カード']].map(([k, n]) => `<button type="button" data-do="view" data-v="${k}" aria-pressed="${view === k}">${n}</button>`).join('')}</div></div>
          ${rows ? `<p class="bk-line1" data-fit="8"><span>バイイン <b>${fmt(t.in)}</b></span><span>アウト <b>${fmt(t.out)}</b></span><span>場に残り <b class="${t.diff < 0 ? 'down' : ''}">${left(t.diff)}</b></span></p>${tip}${rowList(t)}`
            : `<dl class="bk-all"><div><dt>バイイン合計</dt><dd data-fit>${fmt(t.in)}</dd></div><div><dt>アウト合計</dt><dd data-fit>${fmt(t.out)}</dd></div><div><dt>場に残っている点数</dt><dd class="${t.diff < 0 ? 'down' : ''}" data-fit>${left(t.diff)}</dd></div></dl>${tip}
          <div class="bk-foot">${t.rows.some((r) => r.ins || r.outs) ? '<p class="note"><span class="pen"></span>バイインとアウトは、額を押すと直せます。</p>' : ''}<ul class="bk-cards">${t.rows.map(card).join('')}</ul></div>`}`,
        bar: `${btn('join', '途中参加', 'plain', s.players.length >= C.people.max ? ' disabled' : '')}${btn('finish', '終了する', 'plain bk-go')}`,
      };
    }
    function card(r) {
      const d = ` data-p="${r.id}"`;
      return `<li class="bk-card ${r.level || ''}${r.gone ? ' gone' : ''}">
          <button type="button" class="bk-top" data-do="who"${d}><b data-fit>${esc(r.name)}</b>${r.gone ? '<i>抜けた</i>' : ''}<span>${r.left === null ? '<small>上限なし</small>' : `<small>${r.level ? `<em>${WARN[r.level]}</em>` : '負け可能額の'}残り</small><b>${left(r.left)}</b>`}</span></button>
          <dl class="bk-four">${four(r, true, true)}</dl>
          <div class="bk-acts">${buyBtn(r.id)}${btn('buyOther', '別の額', 'plain', d)}${r.gone ? btn('who', '記録', 'plain', d) : btn('out', 'アウト', 'plain', d)}</div></li>`;
    }
    /** 一覧：1人1行。行を押すと、その人の画面が開く。アウトした人は下にまとめて、収支を出す */
    function rowList(t) {
      const line = (r) => `<li class="${r.level || ''}"><button type="button" data-do="who" data-p="${r.id}"><span class="nm"><b data-fit>${esc(r.name)}</b><small class="io"><span><i data-fit="8">バイイン ${fmt(r.in)}</i><i data-fit="8">フリップ ${signed(r.flip)}</i></span></small></span>
          <span class="rm">${r.left === null ? '<small>上限なし</small>' : `<small>${r.level ? `<em>${WARN[r.level]}</em>` : '残り'}</small><b>${left(r.left)}</b>`}</span>${r.gone ? `<span class="nt"><small>収支</small><b class="${tone(r.net) || 'zero'}" data-fit>${signed(r.net)}</b></span>` : ''}</button>${r.gone ? '' : buyBtn(r.id)}</li>`;
      const here = t.rows.filter((r) => !r.gone), gone = t.rows.filter((r) => r.gone);
      return `${here.length ? `<ul class="bk-rows">${here.map(line).join('')}</ul>` : ''}${gone.length ? `<h3 class="bk-gone">アウトした人（${gone.length}人）</h3><ul class="bk-rows gone">${gone.map(line).join('')}</ul>` : ''}`;
    }

    /* ---- 開始 ---- */
    function newForm() {
      const b = load(), last = b.list.at(-1), here = b.roster.filter((x) => !x.off), was = last ? last.p.map((x) => x[0]) : [], pick = was.filter((id) => here.some((x) => x.id === id)).slice(0, C.people.max);
      form = { date: todayOf(), name: '', buy: last ? last.b : C.buy, by: last ? last.s : 'app', first: true, pick, limits: {}, order: pick.concat(here.map((x) => x.id).filter((id) => !pick.includes(id))) };
    }
    const limitFor = (id) => (id in form.limits ? form.limits[id] : (load().roster.find((x) => x.id === id) || { limit: null }).limit);
    const limitText = (v) => (v === null ? '上限なし' : `上限 ${fmt(v)}`);
    const segBy = (v) => `<div class="seg wide" role="group" aria-label="フリップの精算方法">${['app', 'chip'].map((k) => `<button type="button" data-do="${form && at.p === 'start' ? 'formBy' : 'setBy'}" data-v="${k}" aria-pressed="${v === k}">${BY[k]}</button>`).join('')}</div><p class="note">${v === 'app' ? 'チップは動かさず、フリップの増減を収支に足します。' : 'その場でチップを渡します。アウトの額に含まれるので、収支には足しません。'}<br><b class="bk-red">${TWICE}</b></p>`;
    function pageStart() {
      const b = load(), n = form.pick.length, P = C.people, list = form.order.map((id) => b.roster.find((x) => x.id === id)).filter((x) => x && !x.off);
      form.pick = form.pick.filter((id) => list.some((x) => x.id === id));
      return {
        title: 'セッションを始める',
        html: `<div class="bk-two in"><label>日付<input id="bkDate" class="field" type="date" value="${form.date}"></label><label>名前（任意）<input id="bkName" class="field" type="text" maxlength="${C.title * 2}" autocomplete="off" enterkeyhint="done" value="${esc(form.name)}"></label></div>
          <div class="row"><span>1回のバイイン額</span>${btn('formBuy', fmt(form.buy), 'plain bk-val')}</div>
          <label class="row"><span>全員に最初のバイインを入れる</span><input type="checkbox" class="switch" id="bkFirst"${form.first ? ' checked' : ''}></label>
          <h3>フリップの精算方法</h3>${segBy(form.by)}
          <h3>参加者（${n}人・${P.min}〜${P.max}人）</h3>
          <ul class="bk-pick">${list.map((x) => { const on = form.pick.includes(x.id); return `<li><button type="button" data-do="pick" data-p="${x.id}" aria-pressed="${on}"><i class="ck" aria-hidden="true"></i><b data-fit>${esc(x.name)}</b></button>${on ? btn('formLimit', limitText(limitFor(x.id)), 'plain bk-val', ` data-fit data-p="${x.id}" aria-label="${esc(x.name)} の負け可能額 ${limitText(limitFor(x.id))}"`) : ''}</li>`; }).join('')}</ul>
          ${btn('formNew', '＋ 新しい人')}`,
        bar: btn('begin', `始める${n ? `（${n}人）` : ''}`, 'spin', n < P.min || n > P.max ? ' disabled' : ''),
      };
    }

    /* ---- 終了：まだアウトを入れていない人の額を、まとめて入れる ---- */
    function pageFinish() {
      const s = session(), t = K.tally(s), rest = t.rows.filter((r) => !r.gone), d = s.draft;
      if (!rest.some((r) => r.id === picked)) { const x = rest.find((r) => !(r.id in d)) || rest[0]; picked = x ? x.id : null; }
      const sum = rest.reduce((a, r) => a + (d[r.id] || 0), t.out);
      const pad = picked && makePad({
        value: d[picked], extra: ['次の人', () => { const i = rest.findIndex((r) => r.id === picked), ring = rest.slice(i + 1).concat(rest.slice(0, i)), x = ring.find((r) => !(r.id in session().draft)) || ring[0]; if (x) { picked = x.id; refresh(); } }],
        change(v) { act(K.setDraft, picked, v); paintFinish(); },
      });
      return {
        title: diffText(t.in, sum),
        html: `<p class="note">${rest.length ? 'まだアウトを入れていない人の額を入れます。0点なら0を押します。バイインの額は「戻る」で直せます。' : '全員アウト済みです。このまま確定できます。'}</p><ul class="bk-fin">${t.rows.map((r) => (r.gone ? `<li><span data-fit>${esc(r.name)}</span><small>アウト済み</small><b>${fmt(r.out)}</b></li>`
          : `<li><button type="button" data-do="fin" data-p="${r.id}" aria-pressed="${r.id === picked}"><span data-fit>${esc(r.name)}</span><small>${r.out ? `前のアウト ${fmt(r.out)}` : ''}</small><b class="${r.id in d ? '' : 'off'}">${r.id in d ? fmt(d[r.id]) : '未入力'}</b></button></li>`)).join('')}</ul>`,
        pad: pad && pad.el,
        bar: finishBar(t, rest, d, sum),
        after() { typing = pad || null; const x = area.querySelector('[aria-pressed=true]'); if (x) requestAnimationFrame(() => x.isConnected && x.scrollIntoView({ block: 'nearest' })); },
      };
    }
    const diffText = (a, z) => `<span class="bk-diff ${a === z ? 'good' : 'bad'}"><b>差 ${fmt(a - z)}点${a === z ? '' : `<small>アウトが${a > z ? '足りない' : '多い'}</small>`}</b><small>バイイン ${fmt(a)} − アウト ${fmt(z)}</small></span>`;
    /** 下のボタン。未入力が最後の1人になったら、差がちょうど0になる額を入れるボタンを出す（マイナスになるときは出さない） */
    function finishBar(t, rest, d, sum) {
      const none = rest.filter((r) => !(r.id in d)), x = none[0], v = t.in - sum, last = none.length === 1 && K.amount(v) !== null;
      return `${last ? btn('fillLast', `<small data-fit>${esc(x.name)}</small><span data-fit>残り${fmt(v)}点を入れる</span>`, 'plain bk-last', ` data-p="${x.id}" data-v="${v}"`) : ''}${btn('end', none.length ? `あと${none.length}人` : '確定する', 'spin', none.length ? ' disabled' : '')}`;
    }
    /** 数字を打つたびに、全部は作り直さない */
    function paintFinish() {
      const s = session();
      if (!s) return render();
      const t = K.tally(s), rest = t.rows.filter((r) => !r.gone), d = s.draft, sum = rest.reduce((a, r) => a + (d[r.id] || 0), t.out), b = area.querySelector('[aria-pressed=true] b');
      if (b) { b.textContent = picked in d ? fmt(d[picked]) : '未入力'; b.classList.toggle('off', !(picked in d)); }
      head.querySelector('h2').innerHTML = diffText(t.in, sum);
      bar.innerHTML = finishBar(t, rest, d, sum);
      fitAll(bar);
    }
    /** 確定する。fix は差の補正（K.finish を参照）。記録と補正は、1回の保存で一緒に書く */
    function settleUp(fix) {
      host.fresh();
      if (!session()) { host.closeModals(); return render(); }
      const r = K.finish(host.save, store, KEY, session().draft, Date.now(), fix);
      if (r.error === 'locked') return toast(busyTell(), true);
      if (r.error) { toast(ERR[r.error] || 'まだ入れていない人がいます', true); return refresh(); }
      book = r.book; raw = r.raw;
      undos = [];
      host.put(r.save);
      host.closeModals();
      go('one', { id: r.id, fresh: true });
    }
    function endSession() {
      host.fresh();
      const s = session();
      if (!s) return render();
      if (L.flipOn(host.save.flip.game)) return toast(busyTell(), true);
      const c = K.closed(s, s.draft, Date.now());
      if (!c) { toast('まだ入れていない人がいます', true); return render(); }
      if (K.tally(c).rest) openSheet('split', { id: null, how: null, p: null }); else settleUp(null);
    }

    /* ---- 終わったセッション ---- */
    /** 一覧の1行。on を渡すと、選ぶための行（チェック付き）になる */
    function row(r, act2 = 'one', on) {
      const t = K.review(r), top = t.rows[0], name = nameOf();
      return `<li><button type="button" data-do="${act2}" data-id="${r.id}"${on === undefined ? '' : ` aria-pressed="${on}"`}>${on === undefined ? '' : '<i class="ck" aria-hidden="true"></i>'}<span class="what"><b>${day(r.d)}<small>${t.rows.length}人</small></b>${r.n ? `<small>${esc(r.n)}</small>` : ''}${t.rest ? `<em>差 ${fmt(t.rest)}点</em>` : t.fix ? `<em class="ok">差 ${fmt(t.diff)}点を補正</em>` : ''}</span><span class="win"><small>${top.net > 0 ? `勝ち ${esc(name(top.id, top.name))}` : '勝った人なし'}</small>${money(top.net, 'n')}</span></button></li>`;
    }
    const rowsOf = (list, act2, set) => `<ul class="bk-list">${list.slice().reverse().map((r) => row(r, act2, set && set.has(r.id))).join('')}</ul>`;
    /** 1行を押すたびに、一覧を全部は作り直さない */
    function tick(b, set) {
      const { id } = b.dataset, on = !set.has(id);
      if (on) set.add(id); else set.delete(id);
      b.setAttribute('aria-pressed', on);
    }
    const allOf = (set) => { const list = load().list; return list.length > 0 && list.every((r) => set.has(r.id)) ? 'すべて外す' : 'すべて選ぶ'; };
    const flipAll = (set) => (allOf(set) === 'すべて外す' ? new Set() : new Set(load().list.map((r) => r.id)));
    function pageList() {
      const list = load().list;
      return {
        html: `${askExport()}${list.length ? `<p class="note">セッションを押すと、結果を見て直せます。</p>${rowsOf(list, 'one')}` : '<p class="note bk-none">まだ記録がありません。セッションを終えると、ここに残ります。</p>'}<p class="note">${KEEP}</p>`,
        bar: `${list.length ? btn('wipe', '選んで消す', 'reset') : ''}${btn('data', '書き出し・読み込み', 'plain')}`,
      };
    }
    /* ---- 記録を選んで消す ---- */
    const wipeBar = () => `${btn('wipeAll', allOf(at.sel), 'plain')}${btn('wipeGo', at.sel.size ? `${at.sel.size}件を消す` : '消す', 'reset', at.sel.size ? '' : ' disabled')}`;
    function pageWipe() {
      const list = load().list;
      at.sel = new Set([...at.sel].filter((id) => list.some((r) => r.id === id)));
      return { title: '消すセッションを選ぶ', html: `<p class="note">消したいセッションを押して選びます。</p>${rowsOf(list, 'wipeOne', at.sel)}`, bar: wipeBar() };
    }
    function pageOne() {
      const r = recordOf(at.id), t = K.review(r), name = nameOf(), who = (id) => esc(name(id, (t.rows.find((x) => x.id === id) || {}).name));
      const pays = t.rest ? null : K.settle(t.rows.map((x) => ({ id: x.id, v: x.net })));
      return {
        title: `${day(r.d)}${r.n ? `　${esc(r.n)}` : ''}`,
        html: `<p class="note"><span class="pen"></span>人を押すと、バイインとアウトを直せます。</p><ol class="bk-res">${t.rows.map((x, i) => `<li><button type="button" data-do="who" data-p="${x.id}" data-id="${r.id}"><i>${i + 1}</i><b data-fit>${who(x.id)}</b>${money(x.net, 'n')}<small>${[`<em class="pen">バイイン</em> ${fmt(x.in)}`, `<em class="pen">アウト</em> ${fmt(x.out)}`, ...(x.chip && !x.flip ? [] : [`フリップ ${signed(x.flip)}`]), ...(x.chip ? [`フリップ（チップ精算）${signed(x.chip)}`] : []), ...(x.fix ? [`補正 ${signed(x.fix)}`] : [])].map((y) => `<span>${y}</span>`).join('')}</small></button></li>`).join('')}</ol>
          ${t.fix ? `<button type="button" class="bk-sum bk-chose" data-do="split" data-id="${r.id}"><span><b>差 ${fmt(t.diff)}点を補正済み</b><small>${esc(K.fixText(r, name).replace(/^.*?点を、/, ''))}</small></span><i>選び直す ›</i></button>` : ''}
          ${pays ? `<h3>精算表${pays.length ? `（${pays.length}回）` : ''}</h3><ul class="bk-pay">${pays.map((x) => `<li><span data-fit>${who(x.from)}</span><i aria-label="から">→</i><span data-fit>${who(x.to)}</span><b>${fmt(x.v)}</b></li>`).join('') || '<li class="empty">渡す点数はありません。</li>'}</ul>`
            : `<div class="bk-alert"><b>差 ${fmt(t.diff)}点</b><br>バイイン合計${fmt(t.in)}、アウト合計${fmt(t.out)}です。アウトが${fmt(t.diff)}点${t.diff > 0 ? '足りない' : '多い'}ので、精算表を出せません。人を押して額を直すか、差の分け方を選ぶと、精算表が出ます。${btn('split', '差の分け方を選ぶ', 'plain', ` data-id="${r.id}"`)}</div>`}
          <div class="bk-two">${btn('oneHead', '日付と名前を直す')}${btn('oneDel', 'この記録を消す', 'reset')}</div>${at.fresh && K.needExport(book) ? askExport() : ''}`,
        bar: btn('copyOne', '結果をコピー', 'spin'),
      };
    }

    /* ---- 名簿 ---- */
    function pageNames() {
      const b = load(), on = b.roster.filter((x) => !x.off), off = b.roster.filter((x) => x.off);
      const li = (x) => `<li><button type="button" data-do="person" data-p="${x.id}"><b data-fit>${esc(x.name)}</b><small>${x.limit === null ? '負け可能額 なし' : `負け可能額 ${fmt(x.limit)}`}</small><i>›</i></button></li>`;
      return {
        html: `${on.length ? `<ul class="bk-names">${on.map(li).join('')}</ul>` : '<p class="note bk-none">まだ誰もいません。一緒に遊ぶ人を登録してください。</p>'}${off.length ? `<h3>非表示の人</h3><ul class="bk-names off">${off.map(li).join('')}</ul>` : ''}<p class="note">負け可能額は、セッションを始めるときに入る標準の値です。</p>`,
        bar: btn('newName', '＋ 新しい人', 'spin'),
      };
    }

    /* ---- 通算 ---- */
    function pageRank() {
      const list = K.during(load(), span, todayOf(), chosen), rank = K.ranking(list, onlyFlip), name = nameOf(), ids = rank.map((x) => x.id);
      lines = [0, 1, 2].map((i) => (ids.includes(lines[i]) ? lines[i] : null));
      if (!lines.some(Boolean)) lines = [0, 1, 2].map((i) => ids[i] || null);
      const seg = (act2, v, all, label) => `<div class="seg" role="group" aria-label="${label}">${all.map(([k, n]) => `<button type="button" data-do="${act2}" data-v="${k}" aria-pressed="${v === k}">${n}</button>`).join('')}</div>`;
      return {
        html: `<div class="bk-filter">${seg('span', span, [['all', 'すべて'], ['year', '今年'], ['month', '今月'], ['pick', '選ぶ']], '通算に入れるセッション')}${seg('kind', onlyFlip ? 'flip' : 'net', [['net', '収支'], ['flip', 'フリップだけ']], '数えるもの')}</div>
          ${span === 'pick' && load().list.length ? `<button type="button" class="bk-sum bk-chose" data-do="span" data-v="pick"><span><b>${list.length ? `選んだ${list.length}回のセッション` : 'セッションを選んでください'}</b>${list.length ? `<small>${[...new Set([list[0].d, list.at(-1).d])].map(day).join('〜')}</small>` : '<small>選んだセッションだけで、順位とグラフを出します</small>'}</span><i>${list.length ? '選び直す' : '選ぶ'} ›</i></button>` : ''}
          ${rank.length ? `<div id="bkChart" class="bk-chart"></div><h3>順位（${list.length}回のセッション）</h3><ol class="bk-rank">${rank.map((x, i) => { const k = lines.indexOf(x.id); return `<li><button type="button" data-do="line" data-p="${x.id}" aria-pressed="${k >= 0}"${k >= 0 ? ` data-c="${k}"` : ''}><i>${i + 1}</i><b data-fit>${esc(name(x.id, x.name))}</b>${money(x.sum, 'n')}<small>${[`${x.n}回${onlyFlip ? `・${x.games}ゲーム` : ''}`, `プラス ${Math.round(x.rate * 100)}%`, `平均 ${signed(Math.round(x.avg))}`, `最高 ${signed(x.max)}`, `最低 ${signed(x.min)}`].map((y) => `<span>${y}</span>`).join('')}</small></button></li>`; }).join('')}</ol><p class="note">人を押すと、グラフに出す人を選べます（${C.compare}人まで）。${onlyFlip ? 'フリップの増減を、精算方法に関係なく数えます。' : ''}終わっていないセッションは入りません。</p>` : `<p class="note bk-none">${span !== 'pick' || !load().list.length ? 'この期間の記録は、まだありません。' : onlyFlip && list.length ? '選んだセッションに、フリップの記録はありません。' : ''}</p>`}`,
        after() { if (rank.length) drawChart(list, name); },
      };
    }
    /** 通算収支の折れ線。凡例がそのまま、触れた回の数字になる。線は色と、点の形でも見分けられる */
    function drawChart(list, name) {
      const el = $('bkChart'), on = lines.map((id, k) => ({ id, k })).filter((x) => x.id), data = K.lines(list, on.map((x) => x.id), onlyFlip).map((x, i) => Object.assign(x, { k: on[i].k, v: [0].concat(x.pts.map((p) => p.v)) }));
      const W = Math.max(240, el.clientWidth), H = 176, n = list.length, all = data.flatMap((x) => x.v), lo = Math.min(0, ...all), hi = Math.max(0, ...all), step = nice((hi - lo || 1) / 3);
      const a = Math.floor(lo / step) * step, b = Math.max(Math.ceil(hi / step) * step, a + step), ticks = [];
      for (let y = a; y <= b + step / 2; y += step) ticks.push(y);
      const left = Math.max(...ticks.map((v) => signed(v).length)) * 6.6 + 8, R = 12, T = 10, B = 20;
      const X = (i) => left + ((W - left - R) * i) / n, Y = (v) => T + ((H - T - B) * (b - v)) / (b - a);
      const mark = (k, x, y) => (k === 0 ? `<circle cx="${x}" cy="${y}" r="4.5"/>` : k === 1 ? `<rect x="${x - 4.2}" y="${y - 4.2}" width="8.4" height="8.4"/>` : `<path d="M${x} ${y - 5.4}L${x + 5.2} ${y + 4}H${x - 5.2}Z"/>`);
      const key = (k) => `<svg viewBox="0 0 26 12" aria-hidden="true" data-c="${k}"><path class="ln" d="M0 6H26"/><g class="mk">${mark(k, 13, 6)}</g></svg>`;
      el.innerHTML = `<p class="bk-when"></p><ul class="bk-key">${data.map((x) => `<li>${key(x.k)}<span data-fit></span><b></b></li>`).join('')}</ul>
        <svg class="bk-plot" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" tabindex="0" role="img" aria-label="通算収支の折れ線グラフ。数字は下の順位にあります">
        ${ticks.map((v) => `<line class="${v === 0 ? 'zero' : 'grid'}" x1="${left}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}"/><text x="${left - 6}" y="${Y(v) + 4}" text-anchor="end">${signed(v) || 0}</text>`).join('')}
        <text x="${left}" y="${H - 4}">${day(list[0].d)}</text>${n > 1 ? `<text x="${W - R}" y="${H - 4}" text-anchor="end">${day(list.at(-1).d)}</text>` : ''}
        <line class="cross" y1="${T}" y2="${H - B}" hidden/>
        ${data.map((x) => `<g data-c="${x.k}"><path class="ln" d="${x.v.map((v, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)} ${Y(v).toFixed(1)}`).join('')}"/><g class="mk"></g></g>`).join('')}</svg>`;
      const svg = el.querySelector('.bk-plot'), cross = svg.querySelector('.cross');
      el.querySelectorAll('.bk-key span').forEach((x, i) => { x.textContent = name(data[i].id, ''); });
      const put = (i) => {      // i 回目までの通算。null なら最後
        const j = i === null ? n : i, r = list[j - 1];
        probe = i;
        el.querySelector('.bk-when').textContent = i === null ? `通算${onlyFlip ? 'のフリップ' : 'の収支'}（全${n}回）` : `${day(r.d)}${r.n ? `　${r.n}` : ''}（${j}回目まで）`;
        el.querySelectorAll('.bk-key b').forEach((x, k) => { x.textContent = signed(data[k].v[j]); x.className = tone(data[k].v[j]); });
        cross.toggleAttribute('hidden', i === null);
        cross.setAttribute('x1', X(j)); cross.setAttribute('x2', X(j));
        svg.querySelectorAll('g > .mk').forEach((x, k) => { x.innerHTML = mark(data[k].k, X(j), Y(data[k].v[j])); });
      };
      const near = (e) => { const q = svg.getBoundingClientRect(); return Math.min(n, Math.max(1, Math.round((((e.clientX - q.left) * W) / q.width - left) / ((W - left - R) / n)))); };
      svg.addEventListener('pointermove', (e) => put(near(e)));
      svg.addEventListener('pointerdown', (e) => put(near(e)));
      svg.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') put(null); });
      svg.addEventListener('blur', () => put(null));
      svg.addEventListener('keydown', (e) => { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (d) { e.preventDefault(); put(Math.min(n, Math.max(1, (probe === null ? n + (d < 0 ? 1 : 0) : probe) + d))); } });
      put(null);
    }
    function nice(v) { const p = Math.pow(10, Math.floor(Math.log10(v))), m = v / p; return Math.max(1, (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * p); }

    /* ================================================================
     * シート（下から出る画面）
     * ================================================================ */
    const pickBtns = () => `${btn('pickAll', allOf(chosen), 'plain')}${btn('pickDone', chosen.size ? `${chosen.size}回の通算を見る` : '閉じる', 'plain bk-go')}`;
    const pickFoot = () => { sheetBox.querySelector('.bk-foot2').innerHTML = pickBtns(); };
    const SHEETS = {
      pick() {
        const list = load().list;
        choose(chosen);
        return list.length ? { title: '通算に入れるセッション', html: `<p class="note">選んだセッションだけで、順位とグラフを出します。</p>${rowsOf(list, 'pickOne', chosen)}<div class="bk-two bk-foot2">${pickBtns()}</div>` } : null;
      },
      who: personSheet,
      /** 差の分け方。id が null なら終了の画面、そうでなければ保管した記録。how を選ぶと、確定の前に全員の補正額と補正後の収支を見せる */
      split(o) {
        const live = o.id === null, now = look(o.id), s = now && (live ? K.closed(now, now.draft, 0) : K.setFix(now, null)), t = s && K.tally(s), d = t && t.diff;
        if (!d) return null;
        const name = (x) => esc(live ? x.name : nameOf()(x.id, x.name)), gap = `${fmt(d)}点`;
        if (!o.how) {
          const way = (act2, title, text, cls, v) => `<li><button type="button" class="${cls || ''}" data-do="${act2}"${v ? ` data-v="${v}"` : ''}><b>${title}</b><small>${text}</small></button></li>`, off = now.fix;
          return {
            title: `差が${gap}あります`,
            html: `<p class="note">バイイン合計${fmt(t.in)}、アウト合計${fmt(t.out)}で、アウトが${gap}${d > 0 ? '足りません' : '多すぎます'}。どうするか選んでください。</p><ul class="bk-ways">
              ${live ? way('splitClose', '入力に戻る', '入れた額を確かめて直します') : ''}
              ${way('splitHow', '全員で均等に分ける', `${C.unit}点単位で${d > 0 ? '足します' : '引きます'}。余りは、収支の高い人から${C.unit}点ずつ`, '', 'even')}
              ${way('splitHow', '1人につける', `選んだ人の収支${d > 0 ? 'に足します' : 'から引きます'}`, '', 'one')}
              ${live ? way('splitOff', 'ずれたまま確定', `記録に「差 ${gap}」と残り、精算表は出ません`, 'warn') : off ? way('splitOff', '補正をやめる', `記録に「差 ${gap}」と残り、精算表は出ません`, 'warn') : ''}</ul>`,
          };
        }
        const one = o.how === 'one', fix = new Map(K.split(s, o.how, o.p)), rows = t.rows.slice().sort((a, b) => b.net - a.net), ready = fix.size > 0;
        o.v = [...fix];
        const cells = (x) => { const v = fix.get(x.id) || 0; return `<b>${name(x)}</b><span class="${tone(v)}" data-fit>${v ? signed(v) : '—'}</span><span class="n ${tone(x.net + v)}" data-fit>${signed(x.net + v)}</span>`; };
        return {
          title: one ? '1人につける' : '全員で均等に分ける',
          html: `<p class="note">${one ? `差 ${gap}をつける人を選んでください。` : `差 ${gap}を${t.rows.length}人で分けます。`}補正として記録に残ります。</p>
            <div class="bk-split"><p class="hd">${one ? '<i></i>' : ''}<span>名前</span><span>補正</span><span>補正後の収支</span></p><ul>${rows.map((x) => (one ? `<li><button type="button" data-do="splitWho" data-p="${x.id}" aria-pressed="${x.id === o.p}"><i class="ck" aria-hidden="true"></i>${cells(x)}</button></li>` : `<li><div>${cells(x)}</div></li>`)).join('')}</ul>
            <p class="ft">${one ? '<i></i>' : ''}<span>合計</span><span data-fit>${ready ? signed(d) : '—'}</span><span data-fit>${signed(t.rows.reduce((a, x) => a + x.net, 0) + (ready ? d : 0))}</span></p></div>
            <div class="bk-two bk-foot2">${btn('splitHow', '戻る', 'plain')}${btn('splitGo', ready ? (live ? 'この内容で確定' : 'この内容で補正') : '人を選ぶ', 'plain bk-go', ready ? '' : ' disabled')}</div>`,
        };
      },
      session() {
        const s = session();
        return s && {
          title: 'セッションの設定',
          html: `<div class="bk-two in"><label>日付<input id="bkDate" class="field" type="date" value="${s.date}"></label><label>名前（任意）<input id="bkName" class="field" type="text" maxlength="${C.title * 2}" autocomplete="off" enterkeyhint="done" value="${esc(s.name)}"></label></div>
            <div class="row"><span>1回のバイイン額</span>${btn('setBuy', fmt(s.buy), 'plain bk-val')}</div><h3>フリップの精算方法<small>（次のフリップから）</small></h3>${segBy(s.by)}<p class="note">記録したフリップの精算方法は、人のカードを押すと1ゲームずつ変えられます。</p>${btn('discard', 'このセッションを消す', 'reset')}`,
        };
      },
      head(o) {
        const r = recordOf(o.id);
        return r && { title: '日付と名前', html: `<div class="bk-two in"><label>日付<input id="bkDate" class="field" type="date" value="${r.d}"></label><label>名前（任意）<input id="bkName" class="field" type="text" maxlength="${C.title * 2}" autocomplete="off" enterkeyhint="done" value="${esc(r.n)}"></label></div>${btn('saveHead', '変える', 'plain bk-go')}` };
      },
      join() {
        const s = session(), b = load();
        if (!s) return null;
        const list = b.roster.filter((x) => !x.off && !s.players.some((y) => y.id === x.id)), full = s.players.length >= C.people.max;
        return { title: '途中参加', html: `<p class="note">${full ? `${C.people.max}人そろっています。` : `あと${C.people.max - s.players.length}人まで。負け可能額は、名簿の値が入ります。フリップは、次のゲームから選べます。`}</p>${full ? '' : `<ul class="bk-names">${list.map((x) => `<li><button type="button" data-do="joinOne" data-p="${x.id}"><b data-fit>${esc(x.name)}</b><small>${x.limit === null ? '上限なし' : `上限 ${fmt(x.limit)}`}</small><i>＋</i></button></li>`).join('')}</ul>${btn('joinNew', '＋ 新しい人')}`}` };
      },
      person(o) {
        const b = load(), x = b.roster.find((y) => y.id === o.p);
        if (!x) return null;
        const used = K.inList(b, x.id) || !!(session() && session().players.some((y) => y.id === x.id)), d = ` data-p="${x.id}"`;
        return {
          title: x.name,
          html: `${btn('rename', '名前を変える', 'plain', d)}${btn('baseLimit', `標準の負け可能額（今は${x.limit === null ? 'なし' : fmt(x.limit)}）`, 'plain', d)}
            ${x.off ? btn('show', '名簿に戻す', 'plain', d) : btn('hide', used ? '非表示にする' : '名簿から消す', 'reset', d)}<p class="note">${used ? '記録のある人は消せません。非表示にすると、参加者を選ぶ画面に出なくなります。過去の記録と通算には残ります。' : 'まだ記録がないので、消せます。'}</p>`,
        };
      },
      data() {
        const b = load();
        return {
          title: '書き出し・読み込み',
          html: `<p class="note">セッション${b.list.length}回、名簿${b.roster.length}人分です。${KEEP}</p>
            <h3>バックアップ（JSON）</h3><div class="bk-two"${canSave() ? '' : ' data-one'}>${canSave() ? btn('saveJson', 'ファイルに保存', 'plain') : ''}${btn('copyJson', '文字をコピー', 'plain')}</div>
            <h3>表計算用（CSV）</h3><div class="bk-two"${canSave() ? '' : ' data-one'}>${canSave() ? btn('saveCsv', 'ファイルに保存', 'plain') : ''}${btn('copyCsv', '文字をコピー', 'plain')}</div>
            <h3>読み込み（JSON）</h3><label class="plain bk-file">ファイルを選ぶ<input type="file" id="bkFile" accept=".json,application/json,text/plain"></label>
            <textarea id="bkPaste" class="field bk-paste" rows="3" placeholder="または、コピーした文字をここに貼り付け" aria-label="書き出した文字を貼り付け"></textarea>${btn('paste', '貼り付けた文字を読み込む')}<p id="bkMsg" class="bk-red note" aria-live="polite"></p><p class="note">今の記録に足します。同じセッションは重複しません。開いているセッションは、書き出しに入りません。</p>`,
        };
      },
    };
    function drawSheet(keep) {
      const v = SHEETS[sheet.k](sheet), box2 = modal.firstElementChild;
      if (!v) { if (!modal.hidden) host.closeModals(); return false; }
      const top = keep ? box2.scrollTop : 0, on = keep && sheetBox.contains(document.activeElement) && document.activeElement.dataset;
      $('bookTitle').textContent = v.title;
      sheetBox.innerHTML = v.html;
      const again = on && [...sheetBox.querySelectorAll(`[data-do="${on.do}"]`)].find((x) => x.dataset.n === on.n && x.dataset.p === on.p && x.dataset.v === on.v);
      if (again) again.focus({ preventScroll: true });      // 描き直しても、選んでいたボタンを見失わない
      fitAll(sheetBox);
      box2.scrollTop = top;
      return true;
    }
    function openSheet(k, more) {
      sheet = Object.assign({ k }, more);
      const was = modal.hidden;
      if (!drawSheet()) return;
      if (was) { host.openModal(modal); fitAll(sheetBox); }
      $('bookTitle').focus({ preventScroll: true });
    }

    /* ---- 書き出しと読み込み ---- */
    let files = null;      // Claude の中で開いているときに使える、ファイル保存の機能
    const framed = !!root.claude;
    if (framed && root.claude.use) Promise.resolve().then(() => root.claude.use('downloads')).then((d) => { files = d || null; if (sheet && sheet.k === 'data' && !modal.hidden) drawSheet(true); }).catch(() => {});
    /** ふつうのページとして開いているときは、ブラウザの保存を使う */
    const canSave = () => !!files || (!framed && root.top === root && 'download' in document.createElement('a'));
    const stamp = () => todayOf().replace(/-/g, '');
    async function saveFile(name, text, type) {
      try {
        if (files) { await files.save({ filename: name, data: new Blob([text], { type }) }); return true; }
        const f = new File([text], name, { type });
        // ホーム画面から開いた iPhone では、ふつうの保存だと画面が切り替わって戻れなくなるので、共有から保存する
        if (navigator.standalone === true && navigator.canShare && navigator.canShare({ files: [f] })) { await navigator.share({ files: [f] }); return true; }
        const a = document.createElement('a'), url = URL.createObjectURL(f);
        a.href = url; a.download = name;
        document.body.append(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 60000);
        return true;
      } catch (e) { if (!e || e.name !== 'AbortError') toast('保存できませんでした。「文字をコピー」を使ってください', true); return false; }
    }
    async function copyText(text, said) {
      let ok = false;
      try { await navigator.clipboard.writeText(text); ok = true; } catch (e) {
        const t = document.createElement('textarea');
        t.value = text; t.setAttribute('readonly', ''); t.className = 'sr'; t.style.userSelect = t.style.webkitUserSelect = 'text';
        document.body.append(t); t.focus({ preventScroll: true }); t.select(); t.setSelectionRange(0, text.length);
        try { ok = document.execCommand('copy'); } catch (x) { ok = false; }
        t.remove();
      }
      if (ok) { toast(said); return true; }
      const t = document.createElement('textarea');
      t.className = 'field bk-paste'; t.rows = 8; t.readOnly = true; t.value = text;
      t.addEventListener('focus', () => t.select());
      ask('コピーできませんでした', t, '', () => {}, true);
      return false;
    }
    const exported = () => { if (write((b) => Object.assign({}, b, { saved: b.list.length }))) refresh(); };
    const READ_ERR = { broken: 'ファイルが壊れているか、途中までしかありません。今の記録は変えていません。', other: 'このアプリの書き出しではありません。今の記録は変えていません。', version: '新しい版で書き出したファイルです。アプリを更新してから読み込んでください。' };
    function takeIn(text) {
      const r = K.readFile(text), say = (t) => { const m = $('bkMsg'); if (m) m.textContent = t; };
      say('');
      if (r.error) return say(READ_ERR[r.error]);
      const m = K.merge(load(), r.data);
      if (!m.add && !m.people) return say(`新しい記録はありません（${m.same}回分は、すでに入っています）。`);
      ask('読み込みますか？', `新しいセッション ${m.add}回、新しい人 ${m.people}人を足します。${m.same ? `すでにある${m.same}回は、そのまま残します。` : ''}今の記録は消えません。`, '読み込む', () => {
        let n = 0;
        if (write((b) => { const x = K.merge(b, r.data); n = x.add; return x.book; })) { toast(`${n}回分を読み込みました`); host.closeModals(); render(); }
      }, false, { calm: true });
    }

    /* ---- 名簿の編集 ---- */
    const usedBy = (b) => (id) => K.inList(b, id) || !!(session() && session().players.some((x) => x.id === id));
    /** 成功したら null、だめなら理由を返す */
    function roster(op, done) {
      let r = null;
      const ok = write((b) => { r = K.editRoster(b, op, usedBy(b)); return r.book; });
      if (!ok) return null;
      if (r.error === 'duplicate' && r.same.off && op.type === 'add') { roster({ type: 'back', id: r.same.id }, () => done(r.same.id)); toast(`非表示だった「${r.same.name}」を戻しました`); return null; }
      if (r.error) return NAME_ERR[r.error] || '変えられませんでした';
      done(r.id);
      return null;
    }
    const addPerson = (done) => askName('新しい人', '', '追加', (v) => roster({ type: 'add', name: v, limit: null }, done));
    const personOf = (id) => load().roster.find((x) => x.id === id);
    const joinIn = (id) => {
      host.fresh();
      const x = personOf(id), next = x && K.join(host.save, x);
      if (!next || next === host.save) return refresh();
      host.put(next);
      toast(`${x.name} が参加しました`);
      if (!modal.hidden) host.closeModals();
      render(true);
      area.scrollTop = area.scrollHeight;
    };

    /* ================================================================
     * 押したとき
     * ================================================================ */
    const DO = {
      back() { go(at.p === 'one' ? (at.fresh ? 'now' : 'list') : at.p === 'wipe' ? 'list' : 'now'); },
      start() { newForm(); go('start'); },
      undo() {
        const u = undos[0];
        if (!u) return;
        host.fresh();
        if (!undoable(u)) { refresh(); return toast('その記録は、もう変わっています', true); }      // 見えていたものと違う記録は、戻さない
        const name = session().players.find((x) => x.id === u.e.p).name;
        if (!act(K.removeEntry, u.e.n)) return refresh();
        toast(`${name} の ${undoText(u.e)} を取り消しました`);
        showUndo();
        refresh();
      },
      who(b) { openSheet('who', { id: b.dataset.id || null, p: b.dataset.p }); },
      buy(b) { const p = b.dataset.p; if (session() && !holding(p) && performance.now() - host.closedAt > 350) buyIn(p, session().buy); },      // 窓を閉じた指の2度目で、下のボタンを押さないように
      buyOther(b) { const p = b.dataset.p, x = session() && session().players.find((y) => y.id === p); if (x) askAmount({ title: `${x.name} のバイイン`, ok: '追加する', min: 1, hint: (v) => { const over = K.overBy(session() || { players: [], log: [] }, p, v); return over ? `上限を${fmt(over)}点超えます` : ''; }, fn: (v) => buyIn(p, v) }); },
      out(b) { cashOut(b.dataset.p); },
      addIn(b) { const { id, p } = b.dataset; askAmount({ title: 'バイインを足す', ok: '足す', min: 1, fn: (v) => amend(id, `バイイン ${fmt(v)} を足します`, (s) => K.addIn(s, p, v, Date.now()), '足しました') }); },
      addOut(b) { const { id, p } = b.dataset; askAmount({ title: 'アウトを足す', ok: '足す', fn: (v) => amend(id, `アウト ${fmt(v)} を足します`, (s) => K.addOut(s, p, v, Date.now()), '足しました') }); },
      limit(b) {
        const { id = null, p } = b.dataset, r = look(id) && K.rowOf(look(id), p);
        if (r) askAmount({ title: '負け可能額', ok: '変える', value: r.limit, min: 1, none: true, fn: (v) => amend(id, '負け可能額を変えます', (s) => K.setLimit(s, p, v, Date.now()), '負け可能額を変えました') });
      },
      edit(b) { fixAmount(b.dataset.id || null, Number(b.dataset.n)); },
      /** カードの額を押したとき。1件だけならその場で直し、何件もあるときは一覧から選ぶ */
      fix(b) {
        const { k, p } = b.dataset, s = session(), all = s ? s.log.filter((e) => e.k === k && e.p === p) : [];
        if (all.length === 1) fixAmount(null, all[0].n); else openSheet('who', { id: null, p });
      },
      del(b) {
        const { id = null } = b.dataset, n = Number(b.dataset.n), s = look(id), e = s && s.log.find((x) => x.n === n);
        if (!e) return;
        const title = `${KIND[e.k]} ${fmt(e.v)} を消します`;
        if (id === null) ask('この記録を消しますか？', title, '消す', () => amend(null, title, (x) => K.removeEntry(x, n), '消しました')); else amend(id, title, (x) => K.removeEntry(x, n), '消しました');
      },
      flip(b) { const n = Number(b.dataset.n); sheet.open = sheet.open === n ? null : n; drawSheet(true); },
      by(b) { const { id = null, v } = b.dataset; changeWay(id, Number(b.dataset.n), v); },
      drop(b) { host.fresh(); const next = K.drop(host.save, b.dataset.p); if (next !== host.save) { host.put(next); toast('セッションから外しました'); } host.closeModals(); render(true); },
      session() { openSheet('session'); },
      view(b) {
        shape = b.dataset.v;
        try { store.setItem(VIEW, shape); } catch (e) { /* 保存できなくても、閉じるまでは使える */ }
        render();
      },
      setBuy() {
        const old = session().buy;
        askAmount({
          title: '1回のバイイン額', ok: '決める', value: old, min: 1,
          fn(v) {
            act(K.setHead, { buy: v });
            refresh();
            const s = session(), same = v === old || !s ? [] : s.log.filter((e) => e.k === 'in' && e.v === old).map((e) => e.n);
            if (!same.length) return;
            const all = (x) => same.reduce((y, n) => K.editEntry(y, n, v), x), over = v > old ? K.tally(all(s)).rows.filter((r) => r.left !== null && r.left < 0).length : 0;
            ask('入力済みのバイインも\n直しますか？', `${fmt(old)}点で入れたバイインが${same.length}件あります。まとめて${fmt(v)}点に直せます。${over ? `${over}人が、負け可能額の上限を超えます。` : ''}`, `${same.length}件を直す`, () => amend(null, '', all, `${same.length}件を${fmt(v)}点に直しました`), false, { calm: true, no: ['そのまま'] });
          },
        });
      },
      setBy(b) { act(K.setHead, { by: b.dataset.v }); refresh(); },
      join() { openSheet('join'); },
      joinOne(b) { joinIn(b.dataset.p); },
      joinNew() { addPerson(joinIn); },
      finish() { if (L.flipOn(host.save.flip.game)) return toast(busyTell(), true); picked = null; go('finish'); },
      fin(b) { picked = b.dataset.p; refresh(); },
      end: endSession,
      fillLast(b) {      // 画面で見せた額と、今の差が同じときだけ入れる
        const { p, v } = b.dataset;
        act((s) => { const t = K.tally(s), rest = t.rows.filter((r) => !r.gone); return rest.every((r) => r.id === p ? !(p in s.draft) : r.id in s.draft) && t.in - rest.reduce((a, r) => a + (s.draft[r.id] || 0), t.out) === Number(v) ? K.setDraft(s, p, Number(v)) : s; });
        picked = p;
        refresh();
      },
      // 差の分け方
      split(b) { openSheet('split', { id: b.dataset.id, how: null, p: null }); },
      splitClose() { host.closeModals(); },
      splitHow(b) { openSheet('split', { id: sheet.id, how: b.dataset.v || null, p: null }); },
      splitWho(b) { sheet.p = b.dataset.p; drawSheet(true); },
      splitOff() { if (sheet.id === null) settleUp(null); else fixRecord(sheet.id, null); },
      splitGo() { const { id, how, p, v } = sheet; if (id === null) settleUp({ how, p, v }); else fixRecord(id, { how, p, v }); },
      // 開始の画面
      pick(b) {
        const id = b.dataset.p, on = form.pick.includes(id);
        if (!on && form.pick.length >= C.people.max) return toast(`${C.people.max}人までです`, true);
        form.pick = on ? form.pick.filter((x) => x !== id) : form.pick.concat(id);
        refresh();
      },
      formBuy() { askAmount({ title: '1回のバイイン額', ok: '決める', value: form.buy, min: 1, fn: (v) => { form.buy = v; refresh(); } }); },
      formBy(b) { form.by = b.dataset.v; refresh(); },
      formLimit(b) { const p = b.dataset.p; askAmount({ title: `${personOf(p).name} の負け可能額`, ok: '決める', value: limitFor(p), min: 1, none: true, fn: (v) => { form.limits[p] = v; refresh(); } }); },
      formNew() { addPerson((id) => { form.order = [id].concat(form.order.filter((x) => x !== id)); if (form.pick.length < C.people.max && !form.pick.includes(id)) form.pick.push(id); refresh(); }); },
      begin() {
        host.fresh();
        if (session()) return render();
        const b = load(), name = nameOf(), players = form.pick.map((id) => ({ id, name: name(id), limit: limitFor(id) })), next = K.start(host.save, Object.assign({}, form, { date: K.isDate(form.date) ? form.date : todayOf(), players, t: Date.now() }));
        if (next === host.save || !b) return;
        host.put(next);
        undos = [];
        go('now');
        if (!session().seated) toast('フリップの参加者は、次のゲームから替わります');
      },
      // 終わったセッション
      one(b) { go('one', { id: b.dataset.id }); },
      copyOne() { const r = recordOf(at.id); copyText(K.report(r, nameOf()), '結果をコピーしました'); },
      oneHead() { openSheet('head', { id: at.id }); },
      saveHead() {
        const id = sheet.id, d = $('bkDate').value, n = $('bkName').value;
        amend(id, '日付と名前を変えます', (s) => K.setHead(s, { date: d, name: n }), '変えました');
      },
      oneDel() {
        const id = at.id, r = recordOf(id);
        ask('この記録を消しますか？', `${day(r.d)}${r.n ? ` ${r.n}` : ''}（${r.p.length}人）を消します。通算からも消え、元に戻せません。`, '消す', () => { if (write((b) => K.removeRecord(b, id))) { toast('消しました'); go('list'); } });
      },
      wipe() { go('wipe', { sel: new Set() }); },
      wipeOne(b) { tick(b, at.sel); bar.innerHTML = wipeBar(); },
      wipeAll() { at.sel = flipAll(at.sel); refresh(); },
      wipeGo() {
        const ids = [...at.sel], list = load().list.filter((r) => at.sel.has(r.id)).reverse(), some = list.slice(0, 3).map((r) => `${day(r.d)}${r.n ? ` ${r.n}` : ''}（${r.p.length}人）`);
        if (!list.length) return refresh();
        ask(`${list.length}件の記録を消しますか？`, `${some.join('、')}${list.length > 3 ? `、ほか${list.length - 3}件` : ''}を消します。通算からも消え、元に戻せません。`, '消す', () => {
          if (!write((b) => ids.reduce((x, id) => K.removeRecord(x, id), b))) return;
          toast(`${list.length}件を消しました`);
          go('list');
        });
      },
      discard() {
        if (L.flipOn(host.save.flip.game)) return toast(busyTell(), true);
        const s = session(), cash = s.log.filter((e) => e.k === 'in' || e.k === 'out').length, flips = s.log.filter((e) => e.k === 'flip').length;
        ask('このセッションを消しますか？', `${cash || flips ? `${[cash && `バイインとアウト${cash}件`, flips && `フリップ${flips}ゲーム`].filter(Boolean).join('、')}の記録が消えます。` : ''}記録と通算には残らず、元に戻せません。フリップの参加者と収支は、始める前に戻ります。`, '消す', () => {
          host.fresh();
          const next = session() && session().id === s.id ? K.discard(host.save) : host.save;
          if (next === host.save) { if (session()) toast(busyTell(), true); return refresh(); }
          undos = [];
          host.put(next);
          host.closeModals();
          go('now');
          toast('セッションを消しました');
        });
      },
      // 通算
      span(b) { span = b.dataset.v; refresh(); if (span === 'pick' && load().list.length) openSheet('pick'); },
      pickOne(b) { tick(b, chosen); choose(chosen); pickFoot(); render(true); },
      pickAll() { choose(flipAll(chosen)); refresh(); },
      pickDone() { host.closeModals(); },
      kind(b) { onlyFlip = b.dataset.v === 'flip'; refresh(); },
      line(b) {
        const id = b.dataset.p, k = lines.indexOf(id), free = lines.indexOf(null);
        if (k >= 0) { if (lines.filter(Boolean).length < 2) return; lines[k] = null; } else if (free < 0) return toast(`グラフに出せるのは${C.compare}人までです`, true); else lines[free] = id;
        refresh();
      },
      // 名簿
      newName() { addPerson(() => { toast('追加しました'); render(true); }); },
      person(b) { openSheet('person', { p: b.dataset.p }); },
      rename(b) {
        const id = b.dataset.p;
        askName('名前を変える', personOf(id).name, '変える', (v) => roster({ type: 'name', id, name: v }, () => { act(K.rename, id, personOf(id).name); toast('名前を変えました'); refresh(); }));
      },
      baseLimit(b) { const id = b.dataset.p; askAmount({ title: '標準の負け可能額', ok: '決める', value: personOf(id).limit, min: 1, none: true, fn: (v) => { roster({ type: 'limit', id, limit: v }, () => toast('保存しました')); refresh(); } }); },
      hide(b) { const id = b.dataset.p; roster({ type: 'remove', id }, () => toast(personOf(id) ? '非表示にしました' : '消しました')); host.closeModals(); render(true); },
      show(b) { roster({ type: 'back', id: b.dataset.p }, () => toast('名簿に戻しました')); refresh(); },
      // 書き出し・読み込み
      data() { openSheet('data'); },
      async saveJson() { if (await saveFile(`roulette-${stamp()}.json`, K.exportJson(load(), new Date().toISOString()), 'application/json')) { toast('書き出しました'); exported(); } },
      async copyJson() { if (await copyText(K.exportJson(load(), new Date().toISOString()), 'コピーしました。メモなどに貼り付けて残してください')) exported(); },
      async saveCsv() { if (await saveFile(`roulette-${stamp()}.csv`, K.exportCsv(load()), 'text/csv')) toast('書き出しました'); },
      copyCsv() { copyText(K.exportCsv(load()).slice(1), 'コピーしました'); },
      paste() { takeIn($('bkPaste').value); },
      copyRaw() { copyText(String(raw), 'コピーしました'); },
      renew() { ask('新しく始めますか？', '読めない記録を消して、空の記録から始めます。元に戻せません。先に中身をコピーしてください。', '消して始める', () => { try { localStorage.removeItem(KEY); } catch (e) { /* 保存できない環境 */ } book = null; render(); }); },
    };
    const onClick = (e) => { const b = e.target.closest('[data-do]'); if (b && !b.disabled) DO[b.dataset.do](b); };
    box.addEventListener('click', onClick);
    sheetBox.addEventListener('click', onClick);
    nav.innerHTML = TABS.map(([p, n]) => `<button type="button" data-p="${p}">${n}</button>`).join('');
    nav.addEventListener('click', (e) => { const p = e.target.dataset.p; if (p && p !== at.p) go(p); });
    // 日付・名前・スイッチ。開始の画面では控えるだけ、途中ではすぐ保存する
    const onChange = (e) => {
      const { id, value } = e.target;
      if (id === 'bkFile') { const f = e.target.files[0]; if (f) f.text().then(takeIn, () => { $('bkMsg').textContent = READ_ERR.broken; }); e.target.value = ''; return; }
      if (at.p === 'start' && modal.hidden) { if (id === 'bkDate') form.date = value; else if (id === 'bkName') form.name = value; else if (id === 'bkFirst') form.first = e.target.checked; return; }
      if (sheet && sheet.k === 'session' && !modal.hidden && session()) {
        if (id === 'bkDate') { if (!K.isDate(value)) { e.target.value = session().date; return; } act(K.setHead, { date: value }); } else if (id === 'bkName') act(K.setHead, { name: value });
        render(true);
      }
    };
    for (const x of [box, sheetBox]) { x.addEventListener('change', onChange); x.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.tagName === 'INPUT' && !e.isComposing) e.target.blur(); }); }
    box.addEventListener('input', (e) => { if (at.p === 'start' && e.target.id === 'bkName') form.name = e.target.value; });

    /* ---- 初めて開いたとき：今のフリップの参加者を名簿に入れるか聞く ---- */
    function hello() {
      const b = load();
      if (b.began || broken || b.roster.length || session()) return;
      const names = [...new Set(host.save.flip.people.filter((x) => !x.out).map((x) => K.cleanName(x.name)).filter(Boolean))];
      const end = (add) => {
        write((x) => { let y = Object.assign({}, x, { began: true }); if (add) for (const n of names) y = K.editRoster(y, { type: 'add', name: n, limit: null }).book; return y; });
        if (add) toast(`${names.length}人を名簿に入れました`);
        render();
      };
      const body = document.createElement('div');
      body.innerHTML = `<b>${names.map(esc).join('・')}</b><br>あとから名前を変えたり、ほかの人を足したりできます。`;
      if (names.length) ask('フリップの参加者を\n名簿に入れますか？', body, '入れる', () => end(true), false, { calm: true, no: ['入れない', () => end(false)] });
    }

    return {
      /** 起動時：保管まで終わっていたのに残ったセッションを片付ける */
      tidy(save) { return save.session ? K.recover(save, load()) : save; },
      show() { box.hidden = false; render(); hello(); },
      hide() { box.hidden = true; host.syncBack(); },
      /** 開始・終了・詳細のように、「戻る」がある画面を開いているか */
      deep() { return !box.hidden && !head.hidden; },
      back() { if (!box.hidden && !head.hidden) DO.back(); },
      /** ほかのタブで変わったとき・戻ってきたとき */
      refresh() { if (!box.hidden) refresh(); },
      home() { at = { p: 'now' }; },
      resize() {
        if (box.hidden) return;
        if (at.p === 'rank') return render(true);      // グラフは幅に合わせて描き直す
        for (const r of [box, sheetBox]) { for (const x of r.querySelectorAll('[data-fit]')) x.style.fontSize = ''; fitAll(r); }
      },
      KEY,
    };
  };
})(window);
