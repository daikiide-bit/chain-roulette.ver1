/*
 * skin.js — デザインテーマの色の表と、その適用。
 * 画面が出る前に読み込み、色の変数（CSS）と演出の色（app.js が読む fx）を、同じ表から作る。
 * ゲームの記録とは別に、端末へ保存する。抽選・確率・精算には関わらない。
 */
(function (root) {
  'use strict';

  /* ---------------- 標準の色 ----------------
   * 組（色を変えるときのまとまり）→ 役割（CSS の変数 --名前）→ 標準の値 */
  const BASE = {
    // 背景・面・線
    bg: {
      ink: '#060914', line: '#2b3a66', 'bg-chain': 'radial-gradient(120% 70% at 50% 58%, #1a2750 0%, #0b1228 48%, #05070f 100%)', glass: 'rgba(8, 13, 32, .6)',
      'glass-hi': 'rgba(8, 13, 32, .65)', pip: 'rgba(130, 150, 210, .22)', 'glass-stats': 'rgba(6, 10, 26, .62)', 'key-bg': 'linear-gradient(180deg, #2a3353, #1c2440)',
      'key-shadow': '0 6px 0 #10162b, inset 0 0 0 2px rgba(255, 255, 255, .14)', 'off-shadow': '0 6px 0 #10162b, inset 0 0 0 2px rgba(255, 255, 255, .08)',
      hair: 'rgba(110, 130, 190, .25)', 'hair-lo': 'rgba(110, 130, 190, .22)', card: 'linear-gradient(180deg, #16224a, #090f24)', inset: 'rgba(6, 10, 26, .55)',
      panel: '#0f1733', field: '#070c1d', edge: '#4a5c95', track: '#3a4670', 'panel-hi': '#18224a',
      'table-head': '#0d1530', 'panel-ask': '#141f46',
    },
    // 文字
    text: {
      mask: 'rgba(6, 9, 20, .62)', text: '#eef2ff', sub: '#a3b0d6', 'key-ink': '#b9c4e8', 'off-ink': '#8a93b3', pale: '#cfd8ea', strong: '#fff', 'pin-ink': '#7281b0', hint: '#8391bd',
      'pick-sub': '#bfe8d0', 'pair-ink': '#e8eefc',
    },
    // 目立たせる文字
    lead: {
      lead: '#ffe08a', 'lock-ink': '#ffe3a0', 'item-ink': '#f7b51d',
    },
    // 文字の影
    halo: {
      'num-shadow': 'drop-shadow(0 2px 0 rgba(0, 0, 0, .55))', halo: '#000',
    },
    // 良い・悪いを示す文字と枠（色合いは保つ）
    own: {
      good: '#8df5b4', bad: '#ff8490', 'edge-off': '#8d9bbd', 'card-bad': 'linear-gradient(180deg, #45101f, #120610)', 'reset-ink': '#ffb3ba', 'reset-edge': '#7d3340',
      warn: '#ff9aa5', focus: '#8fd0ff',
    },
    // メインの色
    main: {
      gold: '#f3c04b', 'fr-a': '#fff0b8', 'fr-b': '#d79a21', 'fr-c': '#6d4406', 'fr-glow': 'rgba(243, 192, 75, .35)', rule: 'rgba(243, 192, 75, .4)',
      'rule-lo': 'rgba(243, 192, 75, .25)', bulb: '#fffbe6', 'spin-shadow': '0 6px 0 #7c4c05, 0 10px 22px rgba(0, 0, 0, .55), inset 0 0 0 2px rgba(255, 255, 255, .45)',
      'fast-glow': '0 6px 0 #7c4c05, 0 0 20px rgba(255, 205, 80, .85), inset 0 0 0 2px rgba(255, 255, 255, .6)',
      'spin-press': '0 1px 0 #7c4c05, inset 0 0 0 2px rgba(255, 255, 255, .45)', 'rule-hi': 'rgba(243, 192, 75, .5)', 'lock-bg': 'rgba(243, 192, 75, .13)',
      'switch-on': '#d99a1e', 'chip-edge': '#fff3c4', 'shield-fill': '#b97a0c', 'rule-max': 'rgba(243, 192, 75, .6)', 'ptr-a': '#fff3c4', 'ptr-b': '#f0b429',
      'ptr-c': '#8a5a08',
    },
    // メインの色の上の文字
    onmain: {
      'on-tab': '#241400', 'hub-star': '#060914', 'spin-ink': '#2b1700', 'fast-ink': '#2b1700', 'on-main': '#2b1700', 'ptr-line': '#2a1800',
    },
    // 演出の中のメインの色（暗転の上に出すので、いつも明るい）
    show: {
      'max-a': 'rgba(255, 196, 60, .55)', 't-gold-fill': 'linear-gradient(180deg, #fffbe0 12%, #ffd65a 44%, #c97c06 52%, #ffe388 78%, #fff6cf)', 't-gold-in': '#4a1c00',
      't-gold-out': '#ffd45c', 't-gold-aura': 'rgba(255, 170, 20, 1)', 'fx-lead': '#ffe08a', 'fx-lead-glow': 'rgba(255, 180, 40, .9)', 'fx-more': '#fff3a8',
      mark: '#ffe95c', 'mark-glow': 'rgba(255, 226, 80, .9)', 'mark-hi': '#fffbd0', 'mark-lo': 'rgba(255, 233, 92, .16)',
      coin: 'radial-gradient(ellipse at 50% 42%, #fff6c9 0%, #f9cf5e 42%, #d08d14 72%, #ffe38a 74%, #f3c04b 100%)', 'coin-lo': '#8a5606', 'coin-edge': '#4a2c00',
      'coin-rim': '#6d4304', 'cell-hi': '#ffe7a3', 'metal-1': '#fff9dc', 'metal-3': '#f7c548', 'metal-5': '#a5680a', 'metal-7': '#5d3a04', rivet: '#e9d49a',
      'metal-8': '#3b2a0a', 'metal-4': '#c58d25', 'metal-9': '#241600', 'metal-6': '#7a4a08', 'metal-2': '#ffe9a8', 'metal-4b': '#b97a1c', 'metal-1b': '#fff3c9',
      'metal-3b': '#d0932a', 'metal-7b': '#5f3a05', 'metal-8b': '#3b2206', 'metal-7c': '#5b3303',
    },
    // 演出の中の、メインの色の上の線
    showink: {
      'mark-ink': '#2b1700',
    },
    // メインの色で塗る面
    fill: {
      'spin-bg': 'linear-gradient(180deg, #fff2bd, #f7c548 46%, #e39a15 54%, #f9cf5e)', 'fast-bg': 'linear-gradient(180deg, #fff2bd, #f7c548)',
      'fast-on': 'linear-gradient(180deg, #fff2bd, #f7c548)', tag: '#ffe08a',
    },
    // 大きな数字
    numbers: {
      'num-grad': 'linear-gradient(180deg, #fff6d6 15%, #f7c64f 48%, #b87812 52%, #ffe08a 85%)',
    },
    // 連チャンのランプ
    lamp: {
      'pip-on': 'linear-gradient(90deg, #ffe58f, #f39b1d)', 'pip-glow': '0 0 8px rgba(255, 180, 50, .8)', 'bulb-b': '#fffbe6',
    },
    // 針の玉
    gem: {
      gem: '#e8203a', 'gem-line': '#5c0010', 'gem-hi': '#ffc3cb',
    },
    // 確変
    kaku: {
      'frk-a': '#f1d7ff', 'frk-b': '#a645f5', 'frk-c': '#3d0c78', 'frk-glow': 'rgba(180, 80, 255, .7)',
      'bg-kaku': 'radial-gradient(110% 75% at 50% 58%, #7a2bd6 0%, #34106b 45%, #0b0318 100%)', 'max-b': 'rgba(190, 70, 255, .6)', 'chip-kaku': '#6a1fc0',
      'chip-kaku-edge': '#d9a6ff', 'spin-kaku-shadow': '0 6px 0 #370a68, 0 10px 22px rgba(0, 0, 0, .55), inset 0 0 0 2px rgba(255, 255, 255, .45)',
      't-kakuhen-fill': 'linear-gradient(180deg, #fff 12%, #ecbcff 42%, #a62cf4 52%, #f0c8ff 82%)', 't-kakuhen-in': '#2a0055', 't-kakuhen-out': '#d88cff',
      't-kakuhen-aura': 'rgba(170, 50, 255, 1)', 'door-glow': 'radial-gradient(circle, #fff 4%, #d38bff 22%, rgba(150, 50, 255, .75) 42%, transparent 70%)',
      'dish-glow': 'radial-gradient(circle, #fff 4%, rgba(200, 120, 255, .9) 20%, transparent 66%)',
    },
    // 確変の SPIN
    kakufill: {
      'spin-kaku': 'linear-gradient(180deg, #a85fe6, #7f22d4 36%, #5f0fac 54%, #9240e0)',
    },
    // 確変の色の上の文字
    onkaku: {
      'on-kaku': '#fff', 'spin-kaku-ink': '#fff',
    },
    // 超確変
    super: {
      'frs-glow': 'rgba(255, 255, 255, .5)', 'chip-super': 'linear-gradient(90deg, #ff9db5, #ffd48a, #fdf49a, #a4f2bb, #9edcff, #cbb8ff, #ffb0ee)',
      'frame-super': 'conic-gradient(#ff4d79, #ff9d3c, #ffe95c, #4fe38a, #48c4ff, #8d74ff, #f56bf0, #ff4d79)',
      'spin-super': 'linear-gradient(90deg, #ff8fab, #ffc46e, #fbf07a, #86ecA6, #82d2ff, #b9a3ff, #ff9dea)',
      'spin-super-shadow': '0 6px 0 #4b3a78, 0 10px 22px rgba(0, 0, 0, .55), inset 0 0 0 2px rgba(255, 255, 255, .6)',
      't-super-fill': 'linear-gradient(100deg, #ff2f68, #ff8b1f 20%, #ffe53b 38%, #35dd77 54%, #2bb4ff 70%, #8357ff 85%, #ff50d8)', 't-super-in': '#fff',
      't-super-out': '#1b0b38', 't-super-aura': 'rgba(255, 255, 255, .95)',
    },
    // 超確変の色の上の文字
    onsuper: {
      'on-super': '#160a24', 'spin-super-ink': '#1c0b2c',
    },
    // 激アツ
    hot: {
      'frh-a': '#ffe7a0', 'frh-b': '#ff6a1a', 'frh-c': '#6a1200', 'frh-glow': 'rgba(255, 90, 20, .85)',
      'bg-hot': 'radial-gradient(110% 75% at 50% 58%, #b0340a 0%, #5a1005 46%, #160402 100%)',
      'frh2-a': '#fff3b0', 'frh2-b': '#ffb31a', 'frh2-c': '#7a0a00', 'frh2-glow': 'rgba(255, 190, 40, .8)', 'bg-hot2': 'repeating-conic-gradient(#6a0a00 0 7.5deg, #9c2400 7.5deg 15deg)',      // 超激アツ
      't-hot-fill': 'linear-gradient(180deg, #fffbe0 10%, #ffc23a 40%, #f0430a 55%, #ffb25a)', 't-hot-in': '#4a0c00', 't-hot-out': '#ff8a2b',
      't-hot-aura': 'rgba(255, 90, 10, 1)',
    },
    // レートの画面
    rate: {
      'frr-a': '#f2fbff', 'frr-b': '#6fb3cf', 'frr-c': '#1c4a63', 'frr-glow': 'rgba(110, 200, 235, .5)',
      'bg-rate': 'radial-gradient(110% 75% at 50% 58%, #14566b 0%, #0a2740 48%, #050a16 100%)',
    },
    // フリップの画面
    flip: {
      'bg-flip': 'radial-gradient(110% 75% at 50% 58%, #12583a 0%, #083223 48%, #04100c 100%)', pick: '#11402c', 'pick-off-edge': '#4a6b5c', 'pick-off': '#0b2519',
      'pick-on': '#1b7049', 'pick-foot': 'rgba(4, 16, 11, .82)',
    },
    // フリップの枠と文字
    flipe: {
      'pick-edge': '#4fbf85', 'check-off': '#7f9f90', 'go-ink': '#bff7d4',
    },
    // フリップの盤の外枠
    flipf: {
      'frf-a': '#fff6d2', 'frf-b': '#c9a24a', 'frf-c': '#4a3510', 'frf-glow': 'rgba(70, 210, 130, .45)',
    },
    // 連チャンの段階：始まり・金
    stage: {
      'bg-start': 'radial-gradient(80% 45% at 50% 100%, rgba(243, 176, 45, .38), transparent 70%)',
      'bg-gold': 'radial-gradient(100% 60% at 50% 100%, rgba(255, 190, 40, .55), transparent 72%), radial-gradient(90% 26% at 50% 0%, rgba(255, 200, 70, .3), transparent 75%)',
    },
    // 連チャンの段階：炎
    fire: {
     
      'bg-fire': 'radial-gradient(110% 62% at 50% 104%, rgba(255, 98, 10, .78), rgba(200, 24, 0, .3) 52%, transparent 78%), radial-gradient(80% 22% at 50% 0%, rgba(255, 70, 0, .35), transparent 75%)',
      'glow-fire': 'rgba(255, 100, 10, .95)', 't-fire-fill': 'linear-gradient(180deg, #fff6b0 10%, #ffbf1e 42%, #ff4a00 70%, #c40d00)', 't-fire-in': '#450500',
      't-fire-out': '#ff7a1a', 't-fire-aura': 'rgba(255, 70, 0, 1)',
    },
    // 連チャンの段階：雷
    thunder: {
     
      'bg-thunder': 'radial-gradient(110% 40% at 50% 0%, rgba(90, 190, 255, .55), transparent 72%), radial-gradient(110% 45% at 50% 104%, rgba(40, 90, 255, .5), transparent 75%)',
      'glow-thunder': 'rgba(90, 190, 255, .95)', 't-thunder-fill': 'linear-gradient(180deg, #fff 18%, #aee6ff 46%, #2f8bff 56%, #d8f3ff)', 't-thunder-in': '#001a52',
      't-thunder-out': '#69c8ff', 't-thunder-aura': 'rgba(60, 150, 255, 1)',
    },
    // 連チャンの段階：極み
    plat: {
     
      'bg-kiwami': 'radial-gradient(70% 45% at 50% 56%, rgba(255, 255, 255, .42), transparent 75%), radial-gradient(120% 40% at 50% 0%, rgba(255, 236, 180, .5), transparent 75%), radial-gradient(120% 40% at 50% 104%, rgba(255, 236, 180, .5), transparent 75%)',
      'glow-kiwami': 'rgba(255, 250, 225, 1)', 't-kiwami-fill': 'linear-gradient(180deg, #fff 14%, #f1ead6 42%, #9d9072 52%, #fffdf4 80%)', 't-kiwami-in': '#1c1608',
      't-kiwami-out': '#fff6d8', 't-kiwami-aura': 'rgba(255, 255, 255, 1)', cutin: 'linear-gradient(90deg, #1a1508, #54492c 20%, #0b0a06 50%, #54492c 80%, #1a1508)',
      'cutin-edge': '#fff3c8', 'cutin-glow': 'rgba(255, 246, 210, .9)', 'card-top': '#fff6d8', 'card-top-glow': 'rgba(255, 244, 205, .5)', 'dot-top': '#ffe9a8',
    },
    // 暗転と、盤の下地
    deep: {
      'frame-edge': 'rgba(0, 0, 0, .35)', board: '#0a0f22', 'fx-band': 'rgba(3, 5, 14, .88)', 'fx-band-kaku': 'rgba(10, 0, 18, .88)', scrim: 'rgba(3, 5, 14, .8)',
      shade: 'rgba(2, 4, 12, .72)', 'shade-hi': 'rgba(2, 4, 12, .78)', 'cell-line': '#1a1206', meter: '#0b0f1c', 'dish-pit': '#05010a',
    },
    // 確変・段階クルーンの暗い色
    kakudim: {
      'title-edge': '#2a0b4a', 'dish-box': '#3b1060', 'dish-box-lo': '#15041f', dish: '#12061e', 'dish-foot': '#1c0a2c', 'dish-hole': '#0b0212',
    },
    // お知らせ
    toast: {
      toast: '#a4f2bb',
    },
    // お知らせの文字
    ontoast: {
      'on-toast': '#10240f',
    },
    // 選択欄の矢印
    arrow: {
     
      arrow: 'url("data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' viewBox=\'0 0 12 8\' fill=\'none\' stroke=\'%23b9c4e8\' stroke-width=\'2\' stroke-linecap=\'round\' stroke-linejoin=\'round\'%3E%3Cpath d=\'M1 1.5l5 5 5-5\'/%3E%3C/svg%3E")',
    },
  };
  /** 演出の光・粒子・暗転の色（app.js が読む） */
  const FX = {
    show: { gold: ['#ffd24a', '#fff1b5', '#ffab1f'], haloGold: '#ffe9a8', flashGold: '#ffe28a', ringGold: '#fff1b5', emberGold: '#ffb52b', emberLow: '#7a3d00', lead: '#ffe08a', orbTop: '#c79a3a', goldMid: '#f3c04b' },
    stockfx: { gem: ['#ff5fa8', '#ffd0e6', '#ffe27a'] },
    kaku: { kaku: ['#c56bff', '#f1d3ff', '#8a2cff'], crackKaku: '#a53dff', shardKaku: '#dca3ff', plateKaku: '#170530', flashKaku: '#c884ff', ringKaku: '#e9c4ff' },
    super: { rainbow: ['#ff4d79', '#ff9d3c', '#ffe95c', '#4fe38a', '#48c4ff', '#8d74ff', '#f56bf0'] },
    fire: { fire: ['#ffcf3a', '#ff7a14', '#ff3b00'], flashFire: '#ff7a14' },
    thunder: { thunder: ['#9fdcff', '#4a9dff', '#ffffff'], bolt2: '#59b4ff', bolt: '#58b0ff', bolt3: '#8fd0ff', flashBolt: '#bfe4ff' },
    plat: { plat: ['#ffffff', '#fff3cf', '#e6dcc0'], flashPlat: '#fffbe8', flashTop: '#fffdf2', ringPlat: '#fff3cf' },
    superbg: { superBg: ['#c22753', '#c5701c', '#b7a21d', '#22a35c', '#1f8fc4', '#5a45d6', '#b234b4'] },
    thunderdim: { dimBolt: '#000a24' },
    flipdim: { dimFlip: '#00170d' },
    bgdim: { dimMinus: '#060b18', dimShield: '#021022', dimLow: '#00121c', dimTop: '#0b0a16' },
    kakudim: { dimSuper: '#05000f', dimKaku: '#1b0038', dimKaku2: '#08000f', dimKaku3: '#0b0018', dimKaku4: '#06000c', fillPanel: '#3a1270', fillCroon: '#3b1060', fillNotice: '#2a0b4a' },
    maindim: { dimGold2: '#140a00', dimGold: '#120a00', dimGold3: '#2a1d00', dimPlat: '#0b0904' },
    hotdim: { dimHot: '#1a0300', dimHot2: '#3a0a00' },
    hot: { crackHot: '#ff7a1a', plateHot: '#2a0700', shardHot: '#ffb25a', flashHot: '#ffb347', ringHot: '#ffd08a' },
  };

  /* ---------------- テーマ ----------------
   * bg・main・sub: 背景・メイン・サブ。kaku・hot: 確変・激アツで画面をおおう色。
   * tint: ふだんの背景の明るいところ [連チャン, レート, フリップ]、rate・flip: 盤の外枠の色（レート、フリップ）。
   * bolt: 雷の段階の色、spin7: 超確変の7色。voice: 音色（app.js の SFX が読む） */
  const LIST = [
    { id: 'std', name: '標準', bg: '#060914', main: '#f3c04b', sub: '#e8203a' },
    { id: 'deep', name: '深海司令室', bg: '#03141a', main: '#2fd6c3', sub: '#ff8a5c', kaku: '#1590f0', hot: '#ff6a3a', tint: ['#0c4652', '#0d3b60', '#0a5046'], rate: '#7cb9ee', flip: '#e7a273', bolt: '#7fe3ff',
      spin7: ['#2fd6c3', '#86efa0', '#e9f27a', '#ffc76f', '#ff8a5c', '#9a9cff', '#4cc4ff'], art: 'sonar' },
    { id: 'dock', name: '重機ドック', bg: '#14171c', main: '#9fb4c8', sub: '#ff8c3a', kaku: '#2f86ea', hot: '#ff6416', tint: ['#39434f', '#2c4a56', '#4a4334'], rate: '#8fc0c9', flip: '#e39a5b', bolt: '#9fd2ff',
      spin7: ['#ffd98a', '#ff9f45', '#f0656f', '#b07be0', '#5b97ff', '#55cbd8', '#d3dfe9'], art: 'plate' },
    { id: 'neon', name: 'ネオン街', bg: '#0d0618', main: '#ff4fa3', sub: '#38e1ff', kaku: '#c42bff', hot: '#ff3a4e', tint: ['#44126a', '#123f74', '#0d4f57'], rate: '#8c86ff', flip: '#38e1ff', bolt: '#7ceaff',
      spin7: ['#ff4fa3', '#ff8f4a', '#fff05a', '#55ffa6', '#38e1ff', '#8077ff', '#e965ff'], art: 'street' },
    { id: 'urushi', name: '漆と金箔', bg: '#120607', main: '#d9a441', sub: '#c8382e', kaku: '#de3a22', hot: '#ff8b1a', tint: ['#48141a', '#3f2b10', '#1f3b2c'], rate: '#ead7a8', flip: '#d2503f', bolt: '#fff0b0',
      spin7: ['#f2c653', '#ffb489', '#f793b0', '#bda6f7', '#86c8f2', '#93e6c6', '#e7ef9e'], art: 'wave' },
    { id: 'custom', name: 'カスタム' },
  ];

  /* ---------------- 色の計算（OKLCH：明るさ・鮮やかさ・色相） ---------------- */
  const COLOR = /#[0-9a-f]{3,8}\b|rgba?\([^)]*\)/gi;
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const lin = (v) => (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
  const gam = (v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055);
  /** '#…' か 'rgb(…)' → [r, g, b（0〜1）, 不透明度] */
  function parse(c) {
    if (c[0] === '#') { const h = c.length < 6 ? c.slice(1).replace(/./g, '$&$&') : c.slice(1); return [0, 2, 4].map((i) => parseInt(h.substr(i, 2), 16) / 255).concat(1); }
    const v = c.match(/[\d.]+/g).map(Number);
    return [v[0] / 255, v[1] / 255, v[2] / 255, v[3] === undefined ? 1 : v[3]];
  }
  const hex = (rgb) => `#${rgb.slice(0, 3).map((v) => Math.round(clamp(v, 0, 1) * 255).toString(16).padStart(2, '0')).join('')}`;
  function toLch([r, g, b]) {
    [r, g, b] = [lin(r), lin(g), lin(b)];
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
    return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, Math.hypot(A, B), (Math.atan2(B, A) * 180) / Math.PI];
  }
  function toRgb([L, C, H]) {
    const a = C * Math.cos((H * Math.PI) / 180), b = C * Math.sin((H * Math.PI) / 180);
    const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
    return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s].map((v) => gam(Math.max(0, v)));
  }
  /** 画面に出せる色になるまで鮮やかさを下げて、'#…' にする */
  function lch(L, C, H) {
    L = clamp(L, 0, 1);
    for (let c = C; ; c -= 0.004) { const v = toRgb([L, Math.max(0, c), H]); if (c <= 0 || v.every((x) => x <= 1.002)) return hex(v); }
  }
  const lum = (c) => { const v = typeof c === 'string' ? parse(c) : c; return 0.2126 * lin(v[0]) + 0.7152 * lin(v[1]) + 0.0722 * lin(v[2]); };
  /** 明暗比（1〜21） */
  const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const turn = (h) => ((h + 540) % 360) - 180;
  const stops = (v) => v.match(COLOR) || [];
  const recolor = (v, f) => v.replace(COLOR, (c) => { const p = parse(c), q = f(toLch(p)); return p[3] === 1 ? q : `rgba(${parse(q).slice(0, 3).map((x) => Math.round(x * 255))}, ${p[3]})`; });
  /** 標準の色の並びの感じを保ったまま、from が to になるように動かす。明るい側と暗い側の端はそのまま */
  function shift(from, to) {
    const [l0, c0, h0] = toLch(parse(from)), [l1, c1, h1] = toLch(parse(to));
    return ([L, C, H]) => lch(L <= l0 ? (L * l1) / l0 : 1 - ((1 - L) * (1 - l1)) / (1 - l0), C * clamp(c1 / c0, 0, 1.6), C < 0.01 ? h1 : h1 + turn(H - h0) * 0.45);
  }
  /** fg を、どの bg の上でも明暗比 want 以上になるまで、明るく（暗く）する */
  function legible(fg, bgs, want) {
    const ok = (c) => bgs.every((b) => contrast(c, b) >= want);
    if (ok(fg)) return fg;
    const [L, C, H] = toLch(parse(fg)), up = bgs.reduce((a, b) => a + lum(b), 0) / bgs.length < 0.18;
    for (let i = 1; i <= 60; i++) { const c = lch(up ? L + ((1 - L) * i) / 60 : L * (1 - i / 60), C * (1 - i / 75), H); if (ok(c)) return c; }
    return up ? '#ffffff' : '#000000';
  }
  /** 塗り面の側を、文字 ink が明暗比 want 以上で読めるまで動かす */
  const fillFor = (v, ink, want) => recolor(v, (x) => legible(lch(...x), [ink], want));

  /* ---------------- 標準の表から、テーマの色を作る ---------------- */
  /** カスタムの3色を、使える形に直す。中くらいの明るさの背景は、文字が読めるように明るい側か暗い側へ寄せる */
  function customSkin({ bg, main, sub }) {
    let [L, C, H] = toLch(parse(bg));
    if (L > 0.33 && L < 0.86) L = L < 0.6 ? 0.33 : 0.86;
    const ground = lch(L, C, H), light = L > 0.6, fit = (c, want) => { const r = legible(c, [ground, lch(light ? L - 0.1 : L + 0.1, C, H)], want); return r; };
    const m = fit(main, 4.5), s = fit(sub, 4.5), [ml, mc, mh] = toLch(parse(m)), [, sc, sh] = toLch(parse(s)), vivid = (c, h, l) => lch(l, Math.max(c, 0.03), h), sweep = Math.max(0.05, Math.min(0.16, Math.max(mc, sc)));
    const mid = (h, c) => lch(light ? L - 0.1 : L + 0.11, Math.min(c * 0.35, 0.05), h);
    return { id: 'custom', bg: ground, main: m, sub: s, light, kaku: vivid(mc * 1.1, mh, 0.58), hot: vivid(sc * 1.1, sh, 0.66), tint: [mid(mh, mc), mid(mh + 40, mc), mid(sh, sc)], rate: lch(ml, mc * 0.5, mh), flip: s, bolt: vivid(mc, mh, 0.86),
      spin7: Array.from({ length: 7 }, (_, i) => lch(0.8, sweep, mh + (i * 360) / 7)) };
  }
  /** 明るい背景でも、暗転の上に出す演出の色は明るくする */
  const glow = (c) => { const [L, C, H] = toLch(parse(c)); return L >= 0.68 ? c : lch(0.76, Math.max(C, 0.02), H); };

  function build(skin) {
    const p = skin.id === 'custom' ? customSkin(skin) : skin, [bl, bc, bh] = toLch(parse(p.bg)), [l0, c0] = toLch(parse(BASE.bg.ink)), light = !!p.light, k = clamp(bc / c0, 0, p.art ? 1.7 : 1);
    const surface = ([L, C, H]) => lch(light ? bl - (L - l0) * 0.62 : bl + ((L - l0) * (1 - bl)) / (1 - l0), C * k * (light ? 0.5 : 1), bh + turn(H - 272) * 0.1);
    const words = ([L, C]) => lch(light ? 1.02 - L * 0.9 : L, Math.min(C * k, 0.045), bh);

    // 背景の丸い光。中心 a から外へ b、c。mode: 確変や激アツ（はっきり明るくする）
    const halo = (c, mode) => { const [L, C, H] = toLch(parse(c)); return light ? [lch(mode ? 0.82 : bl - 0.07, mode ? Math.min(C, 0.13) : Math.min(C, 0.05), H), lch(mode ? 0.9 : bl - 0.02, C * (mode ? 0.45 : 0.3), H), p.bg]
      : [mode ? lch(Math.min(L, 0.5), C, H) : c, lch(mode ? 0.28 : bl + 0.045, mode ? C * 0.62 : Math.max(bc, C * 0.45), H), lch(Math.min(bl, mode ? 0.12 : 0.11), bc, bh)]; };
    const disc = (size, [a, b, c], m) => `radial-gradient(${size} at 50% 58%, ${a} 0%, ${b} ${m}%, ${c} 100%)`;
    const bright = glow(p.main), side = glow(p.sub), pale = (c, w) => { const [L, C, H] = toLch(parse(c)); return lch(L + (1 - L) * w, C * (1 - w * 0.8), H); };
    const main = shift('#f3c04b', p.main), show = shift('#f3c04b', bright), kaku = shift('#a13cf0', p.kaku), hot = shift('#ff6a1a', p.hot), dark = (c) => { const [, C, H] = toLch(parse(c)); return ([L, x]) => lch(L, x * clamp(C / 0.2, 0.15, 1.1), H); };
    const six = ['#ff4d79', '#ff9d3c', '#ffe95c', '#4fe38a', '#48c4ff', '#8d74ff', '#f56bf0'].map((c) => toLch(parse(c))[2]);
    // 超確変の虹は、色相の近いところにある7色の1つへ置き換える
    const rainbow = ([L, C, H]) => { if (C < 0.02) return lch(L, C, H); const i = six.reduce((m, h, j) => (Math.abs(turn(h - H)) < Math.abs(turn(six[m] - H)) ? j : m), 0), [, x, h] = toLch(parse(p.spin7[i])); return lch(L, Math.min(C, x), h); };
    const map = {
      bg: surface, text: words, lead: shift('#f3c04b', light ? p.main : pale(p.main, 0.35)), halo: ([L, C, H]) => (light ? '#ffffff' : lch(L, C, H)), own: ([L, C, H]) => (light ? lch(1.05 - L * 0.72, C * 1.2, H) : lch(L, C, H)),
      main, fill: main, numbers: main, show, lamp: shift('#f3b02d', side), gem: shift('#e8203a', p.sub), onmain: main, showink: show,
      kaku, kakufill: kaku, onkaku: null, super: rainbow, onsuper: dark(p.kaku), hot,
      rate: shift('#6fb3cf', p.rate), flip: shift('#12583a', p.tint[2]), flipe: shift('#4fbf85', pale(p.tint[2], 0.5)), flipf: shift('#c9a24a', p.flip),
      stage: shift('#ffbe28', bright), fire: shift('#ff620a', side), thunder: shift('#4a9dff', glow(p.bolt)), plat: shift('#fff3cf', pale(bright, 0.82)),
      deep: dark(p.bg), kakudim: dark(p.kaku), toast: shift('#a4f2bb', pale(bright, 0.45)), ontoast: dark(p.main), arrow: null,
      superbg: null, thunderdim: dark(p.bolt), flipdim: dark(p.tint[2]), bgdim: dark(p.bg), maindim: dark(p.main), hotdim: dark(p.hot),
    };
    const vars = {}, fx = {}, put = (from, to) => { for (const g in from) for (const n in from[g]) { const v = from[g][n], f = map[g] || ((x) => lch(...x)); to[n] = Array.isArray(v) ? v.map((c) => recolor(c, f)) : recolor(v, f); } };
    put(BASE, vars); put(FX, fx);
    fx.rainbow = p.spin7.slice();
    fx.superBg = p.spin7.map((c) => { const [L, C, H] = toLch(parse(c)); return lch(light ? 0.86 : Math.min(L, 0.62), light ? C * 0.6 : Math.max(C, 0.05) * 0.95, H); });
    Object.assign(vars, {
      mask: `rgba(${parse(p.bg).slice(0, 3).map((x) => Math.round(x * 255))}, .74)`, ink: p.bg, gold: p.main, 'bg-chain': disc('120% 70%', halo(p.tint[0]), 48), 'bg-rate': disc('110% 75%', halo(p.tint[1]), 48), 'bg-flip': disc('110% 75%', halo(p.tint[2]), 48),
      'bg-kaku': disc('110% 75%', halo(p.kaku, true), 46), 'bg-hot': disc('110% 75%', halo(p.hot, true), 46), 'bg-hot2': `repeating-conic-gradient(${halo(p.hot, true)[1]} 0 7.5deg, ${(([, C, H]) => lch(light ? 0.85 : 0.34, C * (light ? 0.6 : 0.75), H))(toLch(parse(p.hot)))} 7.5deg 15deg)`,
      'frame-super': `conic-gradient(${[...p.spin7, p.spin7[0]].join(', ')})`,
      arrow: BASE.arrow.arrow.replace('%23b9c4e8', `%23${words(toLch(parse('#b9c4e8'))).slice(1)}`),
    });

    // 文字が読めるかを確かめ、足りなければ明るさを直す
    const WANT = 4.6, solid = ['ink', 'panel', 'panel-hi', 'panel-ask', 'field', 'table-head'].map((n) => vars[n]).concat(stops(vars.card)), near = (n) => stops(vars[n]).slice(1);
    const under = [...solid, ...['bg-chain', 'bg-rate', 'bg-flip'].flatMap((n) => stops(vars[n])), ...near('bg-kaku'), ...near('bg-hot')];
    for (const n of ['text', 'sub', 'pale', 'strong', 'lead', 'item-ink', 'pair-ink', 'good', 'bad']) vars[n] = legible(vars[n], under, light && n === 'lead' ? 6.5 : WANT);
    for (const n of ['hint', 'pin-ink', 'warn', 'reset-ink', 'lock-ink', 'go-ink']) vars[n] = legible(vars[n], solid, WANT);
    const picks = ['pick', 'pick-off', 'pick-on'];
    for (const n of picks) vars[n] = recolor(vars[n], (x) => legible(lch(...x), [vars.text, vars.lead], WANT));
    vars['pick-sub'] = legible(vars['pick-sub'], picks.map((n) => vars[n]), WANT);
    vars['num-grad'] = recolor(vars['num-grad'], (x) => legible(lch(...x), [vars.ink, ...near('bg-kaku'), stops(vars['bg-chain'])[0]], 3.2));
    // 塗り面の上の文字は、濃い色と白のうち、読みやすいほうにする
    const inkOn = (c, hue) => { const [, C, H] = toLch(parse(hue)), d = lch(0.16, Math.min(C, 0.05), H); return contrast(d, c) >= contrast('#ffffff', c) ? d : '#ffffff'; };
    const onMain = light ? '#ffffff' : lch(0.16, Math.min(toLch(parse(p.main))[1], 0.05), toLch(parse(p.main))[2]);      // メインの色は背景から浮く明るさなので、その上の文字は背景と同じ側の色になる
    for (const n of ['on-main', 'on-tab', 'spin-ink', 'fast-ink']) vars[n] = onMain;
    for (const n of ['spin-bg', 'fast-bg', 'fast-on', 'tag']) vars[n] = fillFor(vars[n], onMain, light ? 6 : WANT);
    vars.gold = legible(vars.gold, [...solid, onMain], 5);
    vars['switch-on'] = vars.gold; vars['hub-star'] = onMain;
    vars['on-kaku'] = vars['spin-kaku-ink'] = inkOn(p.kaku, p.kaku); vars['chip-kaku'] = fillFor(vars['chip-kaku'], vars['on-kaku'], WANT); vars['spin-kaku'] = fillFor(vars['spin-kaku'], vars['on-kaku'], vars['on-kaku'] === '#ffffff' ? 6.5 : WANT);
    for (const n of ['chip-super', 'spin-super']) vars[n] = fillFor(`linear-gradient(90deg, ${p.spin7.join(', ')})`, '#160a24', WANT);
    vars['on-super'] = vars['spin-super-ink'] = '#160a24';
    for (const [n, from] of [['spin-lip', 'spin-shadow'], ['fast-lip', 'fast-glow'], ['key-lip', 'key-shadow'], ['kaku-lip', 'spin-kaku-shadow'], ['super-lip', 'spin-super-shadow']]) vars[n] = stops(vars[n === 'key-lip' ? 'key-shadow' : from])[0];      // ボタンの厚みの色
    vars.toast = fillFor(vars.toast, vars['on-toast'], WANT);
    if (light) for (const n in vars) if (/shadow$|glow$/.test(n)) vars[n] = vars[n].replace(/rgba\(0, 0, 0, \.[4-9]\d?\)/g, 'rgba(0, 0, 0, .2)');
    if (p.art) Object.assign(vars, ART[p.art](p, vars));
    return { vars, fx, light };
  }

  /* ---------------- 模様と質感 ----------------
   * どれも自作の図形。SVG と CSS のグラデーションだけで作り、動かさない。--art: 背景、--ring・--ring-cut: 盤の外枠の質感と形、
   * --cut: ボタンの形、--hub・--hub-cut: 中央の飾り。画面の 58% の高さ（盤の中心）を、絵の中心に合わせる */
  const W = 400, H = 860, CX = 200, CY = 499;
  const svg = (w, h, body, more) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" ${more || 'preserveAspectRatio="xMidYMid slice"'}>${body}</svg>`)}")`;
  const n1 = (x) => Math.round(x * 10) / 10;
  /** いつも同じ絵になる乱数 */
  const dice = (seed) => () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; };
  const around = (n, f) => Array.from({ length: n }, (_, i) => f((i / n) * Math.PI * 2, i));
  /** 円を、向きごとの半径（%）で形づくる */
  const ringCut = (n, r) => `polygon(${around(n, (a, i) => { const k = r(a, i); return `${(50 + Math.sin(a) * k).toFixed(2)}% ${(50 - Math.cos(a) * k).toFixed(2)}%`; }).join(', ')})`;
  const fade = (c, a) => { const v = parse(c); return `rgba(${v.slice(0, 3).map((x) => Math.round(x * 255))}, ${a})`; };
  const tone = (c, dl, kc) => { const [L, C, H2] = toLch(parse(c)); return lch(L + dl, C * (kc === undefined ? 1 : kc), H2); };

  const back = (v) => `${v} 50% 58% / cover no-repeat`;

  const ART = {
    /** 深海司令室：ソナーの同心円、等深線、計器の目盛り */
    sonar(p) {
      const m = p.main, line = (r, o, w, dash) => `<circle cx="${CX}" cy="${CY}" r="${r}" stroke-opacity="${o}" stroke-width="${w || 1}"${dash ? ` stroke-dasharray="${dash}"` : ''}/>`;
      const depth = (x, y, r0, n, ph) => Array.from({ length: n }, (_, k) => `<path d="M${around(40, (a) => { const r = (r0 + k * 17) * (1 + 0.2 * Math.sin(2 * a + ph) + 0.11 * Math.sin(3 * a + ph * 2 + k * 0.12) + 0.05 * Math.sin(5 * a)); return `${n1(x + Math.cos(a) * r)} ${n1(y + Math.sin(a) * r)}`; }).join('L')}Z" stroke-opacity="${(0.3 - k * 0.028).toFixed(2)}"/>`).join('');
      const scale = (x, d) => Array.from({ length: 86 }, (_, i) => `M${x} ${i * 10}h${d * (i % 10 ? (i % 5 ? 5 : 9) : 15)}`).join('');
      const body = `<g fill="none" stroke="${m}"><path d="M${CX} ${CY}L${CX - 70} ${CY - 560}H${CX + 90}Z" fill="${m}" fill-opacity=".05" stroke="none"/>`
        + [70, 130, 190, 250, 310, 370, 440, 520].map((r, i) => line(r, 0.26 - i * 0.02)).join('') + line(222, 0.28, 7, `1.2 ${n1((222 * 2 * Math.PI) / 72 - 1.2)}`) + line(340, 0.22, 10, `1.4 ${n1((340 * 2 * Math.PI) / 36 - 1.4)}`)
        + `<path d="${around(12, (a) => `M${n1(CX + Math.cos(a) * 190)} ${n1(CY + Math.sin(a) * 190)}L${n1(CX + Math.cos(a) * 620)} ${n1(CY + Math.sin(a) * 620)}`).join('')}" stroke-opacity=".12"/></g>`
        + `<g fill="none" stroke="${p.bolt}" stroke-width="1">${depth(30, 120, 24, 8, 0.6)}${depth(372, 742, 20, 8, 2.1)}</g><path d="${scale(0, 1)}${scale(W, -1)}" stroke="${m}" stroke-opacity=".42" fill="none"/>`;
      return {
        art: back(svg(W, H, body)), 'ring-cut': `polygon(${around(32, (a) => [[-0.014, 50], [-0.012, 48.9], [0.012, 48.9], [0.014, 50], [0.06, 50], [0.1, 50], [0.14, 50]].map(([d, k]) => `${(50 + Math.sin(a + 0.098 + d) * k).toFixed(2)}% ${(50 - Math.cos(a + 0.098 + d) * k).toFixed(2)}%`).join(', ')).join(', ')})`,
        ring: `radial-gradient(closest-side, transparent 88.4%, rgba(0, 0, 0, .6) 88.6% 89.6%, transparent 90% 97%, ${fade(p.main, 0.9)} 97.2% 98%, transparent 98.2%), repeating-conic-gradient(from 5.2deg, rgba(0, 0, 0, .5) 0 .85deg, transparent .85deg 11.25deg)`,
        'hub-cut': 'circle(50%)', hub: `radial-gradient(closest-side, transparent 24%, ${tone(p.bg, 0.02)} 26% 42%, transparent 44% 66%, ${tone(p.bg, 0.02)} 68% 84%, transparent 86%), conic-gradient(from -4deg, ${tone(p.bg, 0.02)} 8deg, transparent 8deg 90deg, ${tone(p.bg, 0.02)} 90deg 98deg, transparent 98deg 180deg, ${tone(p.bg, 0.02)} 180deg 188deg, transparent 188deg 270deg, ${tone(p.bg, 0.02)} 270deg 278deg, transparent 278deg)`,
      };
    },
    /** 重機ドック：鋼板の継ぎ目、リベット、圧力計 */
    plate(p) {
      const seam = (d) => `<path d="${d}" stroke="#000" stroke-opacity=".62" stroke-width="3"/><path d="${d}" transform="translate(1.6 1.8)" stroke="#fff" stroke-opacity=".13" stroke-width="1.2"/>`;
      const rivet = (x, y) => `<circle cx="${x}" cy="${y}" r="4" fill="#000" fill-opacity=".5"/><circle cx="${x}" cy="${y}" r="3.1" fill="${p.main}" fill-opacity=".34"/><circle cx="${x - 0.9}" cy="${y - 1}" r="1.1" fill="#fff" fill-opacity=".45"/>`;
      const row = (y, x0) => Array.from({ length: 12 }, (_, i) => rivet(x0 + i * 36, y)).join('');
      const meter = (x, y, r, at) => `<circle cx="${x}" cy="${y}" r="${r + 6}" fill="${p.main}" fill-opacity=".2"/><circle cx="${x}" cy="${y}" r="${r}" fill="#000" fill-opacity=".42" stroke="${p.main}" stroke-opacity=".5" stroke-width="2"/><path d="${Array.from({ length: 19 }, (_, i) => { const a = (-225 + i * 15) * (Math.PI / 180), k = i % 3 ? 0.84 : 0.72; return `M${n1(x + Math.cos(a) * r * 0.94)} ${n1(y + Math.sin(a) * r * 0.94)}L${n1(x + Math.cos(a) * r * k)} ${n1(y + Math.sin(a) * r * k)}`; }).join('')}" stroke="${p.main}" stroke-opacity=".6"/>`
        + `<path d="M${n1(x + Math.cos(0.1) * r * 0.9)} ${n1(y + Math.sin(0.1) * r * 0.9)}A${n1(r * 0.9)} ${n1(r * 0.9)} 0 0 1 ${n1(x + Math.cos(0.785) * r * 0.9)} ${n1(y + Math.sin(0.785) * r * 0.9)}" stroke="${p.sub}" stroke-opacity=".8" stroke-width="3"/><path d="M${x} ${y}L${n1(x + Math.cos(at) * r * 0.78)} ${n1(y + Math.sin(at) * r * 0.78)}" stroke="${p.sub}" stroke-opacity=".85" stroke-width="2.4"/><circle cx="${x}" cy="${y}" r="3.6" fill="${p.main}" fill-opacity=".6"/>`;
      const body = `<g fill="none">${seam('M0 196H400')}${seam('M0 356H400')}${seam('M0 668H400')}${seam('M118 0V196M286 196V356M64 356V668M336 356V668M206 668V860')}</g>`
        + row(182, 2) + row(370, 2) + row(682, 2) + [0, 1, 2, 3, 4, 5, 6].map((i) => rivet(50, 396 + i * 42) + rivet(350, 396 + i * 42)).join('') + `<g fill="none" stroke-linecap="round">${meter(388, 412, 34, -2.2)}${meter(14, 636, 40, -0.9)}</g>`;
      const shine = (a) => `linear-gradient(112deg, transparent 30%, rgba(255, 255, 255, ${a}) 44% 50%, transparent 64%)`;
      const C = Math.SQRT2 - 1, k = (1 - C) * 50, oct = [[k, 0], [100 - k, 0], [100, k], [100, 100 - k], [100 - k, 100], [k, 100], [0, 100 - k], [0, k]], bolts = around(8, (a) => [50 + Math.sin(a + 0.3927) * 50.2, 50 - Math.cos(a + 0.3927) * 50.2].map((v) => v.toFixed(1)));
      return {
        art: `${back(svg(W, H, body))}, repeating-linear-gradient(91deg, rgba(255, 255, 255, .022) 0 1px, transparent 1px 3px, rgba(0, 0, 0, .05) 3px 4px, transparent 4px 7px)`,
        'ring-cut': `polygon(${oct.map(([x, y]) => `${x.toFixed(2)}% ${y.toFixed(2)}%`).join(', ')})`,
        ring: `${bolts.map(([x, y]) => `radial-gradient(circle at ${x}% ${y}%, rgba(255, 255, 255, .55) 0 .5%, rgba(20, 24, 30, .55) .9% 1.7%, rgba(0, 0, 0, .8) 1.9% 2.2%, transparent 2.4%)`).join(', ')}, radial-gradient(closest-side, transparent 88%, rgba(0, 0, 0, .65) 88.2% 90%, transparent 90.4%), repeating-linear-gradient(100deg, rgba(255, 255, 255, .07) 0 1px, transparent 1px 3px), repeating-conic-gradient(from 22.1deg, rgba(0, 0, 0, .6) 0 .8deg, transparent .8deg 45deg)`,
        cut: 'polygon(14px 0, calc(100% - 14px) 0, 100% 14px, 100% calc(100% - 14px), calc(100% - 14px) 100%, 14px 100%, 0 calc(100% - 14px), 0 14px)',
        plate: `repeating-linear-gradient(135deg, ${p.sub} 0 6px, #16120e 6px 12px) left / 7px 100% no-repeat, repeating-linear-gradient(135deg, ${p.sub} 0 6px, #16120e 6px 12px) right / 7px 100% no-repeat, ${shine(0.32)}`,
        'hub-cut': 'polygon(25% 6%, 75% 6%, 100% 50%, 75% 94%, 25% 94%, 0 50%)', hub: `radial-gradient(closest-side, ${p.sub} 30%, #16120e 34% 46%, ${tone(p.bg, 0.03)} 50%)`,
      };
    },
    /** ネオン街：夜の看板、濡れた路面の反射 */
    street(p) {
      const R = dice(77), tube = (c, d, w) => `<g fill="none" stroke="${c}" stroke-linejoin="round" stroke-linecap="round"><path d="${d}" stroke-width="${w + 8}" stroke-opacity=".09"/><path d="${d}" stroke-width="${w + 3.5}" stroke-opacity=".2"/><path d="${d}" stroke-width="${w}" stroke-opacity=".62"/></g>`;
      const box = (x, y, w, h, r) => `M${x + r} ${y}h${w - r * 2}a${r} ${r} 0 0 1 ${r} ${r}v${h - r * 2}a${r} ${r} 0 0 1 ${-r} ${r}h${-(w - r * 2)}a${r} ${r} 0 0 1 ${-r} ${-r}v${-(h - r * 2)}a${r} ${r} 0 0 1 ${r} ${-r}z`;
      const a = p.main, b = p.sub, c = p.bolt, v = p.kaku, wall = (x, y, w, h) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#000" fill-opacity=".28"/>`;
      const signs = wall(0, 346, 56, 274) + wall(346, 346, 54, 274)
        + tube(a, box(5, 358, 36, 84, 8), 2) + tube(b, 'M14 374h18M14 387h18M14 400h11M23 414a7 7 0 1 1 -.1 0', 2) + tube(v, box(4, 456, 32, 56, 5), 2) + tube(c, 'M10 502l6-15 5 8 8-24M10 468h11', 2) + tube(b, box(6, 544, 36, 36, 18), 2) + tube(a, 'M15 562l7 7 11-16', 2.4)
        + tube(b, box(360, 356, 35, 88, 8), 2) + tube(a, 'M369 371h17l-8.5 13zM369 394h17M369 407h17M377.500 418l7 7-7 7-7-7z', 2) + tube(a, box(366, 458, 30, 42, 6), 2) + tube(b, 'M372 488c3-15 15-15 18 0M381 469v8', 2) + tube(c, box(360, 538, 28, 62, 14), 2) + tube(v, 'M367 557h14M367 569h14M367 581h14', 2.4);
      const wires = `<path d="M0 60Q200 128 400 44M0 92Q190 150 400 84M0 128Q220 168 400 118" fill="none" stroke="#000" stroke-opacity=".5" stroke-width="1.6"/>`;
      // 路面：看板の色を縦に伸ばし、水平の細い切れ目を入れる
      const wet = [[29, a, 46], [372, b, 44], [80, v, 22], [322, c, 22], [150, a, 30], [252, b, 34], [200, v, 26]].map(([x, k, w], i) => `<rect x="${x - w / 2}" y="${622 + i * 4}" width="${w}" height="${190 - i * 9}" rx="${w / 2}" fill="url(#w${i})"/>`).join('');
      const cuts = Array.from({ length: 34 }, (_, i) => `<rect x="${n1(R() * 360 - 20)}" y="${n1(630 + Math.pow(i / 34, 1.3) * 226)}" width="${n1(50 + R() * 130)}" height="${n1(1 + (i / 34) * 2.2)}" rx="1" fill="#000" fill-opacity=".34"/>`).join('');
      const grads = [[a], [b], [v], [c], [a], [b], [v]].map(([k], i) => `<linearGradient id="w${i}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${k}" stop-opacity="0"/><stop offset=".16" stop-color="${k}" stop-opacity="${i < 4 ? 0.4 : 0.17}"/><stop offset="1" stop-color="${k}" stop-opacity="0"/></linearGradient>`).join('');
      const glass = (k, deep) => `linear-gradient(180deg, ${tone(k, deep, 0.5)}, ${tone(p.bg, 0.05)} 46%, ${tone(p.bg, 0.01)} 54%, ${tone(k, deep, 0.5)})`, lamp = (k) => `inset 0 0 0 2px ${k}, inset 0 0 0 3px ${fade('#ffffff', 0.5)}, inset 0 0 20px ${fade(k, 0.55)}, 0 0 20px ${fade(k, 0.55)}`;
      const ink = tone(p.main, 0.24, 0.35), ink2 = tone(p.sub, 0.12, 0.45), ink3 = tone(p.kaku, 0.36, 0.3);
      return {
        art: back(svg(W, H, `<defs>${grads}</defs>${wires}${signs}<path d="M0 620H400" stroke="#000" stroke-opacity=".55" stroke-width="5"/>${wet}${cuts}`)),
        'ring-cut': 'circle(50%)',
        'ring-base': `radial-gradient(closest-side, ${tone(p.bg, 0.03)}, ${tone(p.bg, -0.02)})`, 'ring-side': p.sub,
        'spin-ink': ink, 'spin-bg': glass(p.main, -0.42), 'spin-shadow': lamp(p.main), 'spin-press': lamp(tone(p.main, 0.1)), 'spin-kaku': glass(p.kaku, -0.36), 'spin-kaku-ink': ink3, 'spin-kaku-shadow': lamp(tone(p.kaku, 0.08)),
        'fast-ink': ink2, 'fast-bg': glass(p.sub, -0.52), 'fast-glow': lamp(p.sub), 'key-bg': `linear-gradient(180deg, ${tone(p.bg, 0.09)}, ${tone(p.bg, 0.03)})`, 'key-shadow': `inset 0 0 0 2px ${fade(p.sub, 0.45)}`, 'off-shadow': `inset 0 0 0 2px ${fade(p.main, 0.35)}`,
        'hub-cut': 'polygon(50% 0, 100% 50%, 50% 100%, 0 50%)', hub: `linear-gradient(${p.bg}, ${p.bg}) center / 46% 46% no-repeat, linear-gradient(135deg, ${p.main}, ${p.sub})`,
      };
    },
    /** 漆と金箔：黒漆のつや、金箔の粒、波の文様 */
    wave(p) {
      const R = dice(4711), S = 34, gold = [p.main, tone(p.main, 0.12), tone(p.main, -0.1)];
      const leaf = (x, y, s, o) => { const n = 4 + Math.floor(R() * 3), q = R() * 6; return `<path d="M${Array.from({ length: n }, (_, i) => { const a = q + (i / n) * 6.28, r = s * (0.55 + R() * 0.6); return `${n1(x + Math.cos(a) * r)} ${n1(y + Math.sin(a) * r * 0.8)}`; }).join('L')}Z" fill="${gold[Math.floor(R() * 3)]}" fill-opacity="${o.toFixed(2)}"/>`; };
      // 波：うろこのように重なる半円。下の段に隠れる部分を除いて、弧だけを描く
      const over = [[S, S / 2], [-S, S / 2], [0, S], [2 * S, S], [-2 * S, S]], arcs = [1, 0.78, 0.56, 0.34].map((k) => { let d = '', on = false; for (let a = -180; a <= 0; a += 4) { const x = Math.cos((a * Math.PI) / 180) * S * k, y = Math.sin((a * Math.PI) / 180) * S * k, hid = over.some(([u, v]) => Math.hypot(x - u, y - v) < S * 0.995); d += hid ? '' : `${on ? 'L' : 'M'}${n1(x)} ${n1(y)}`; on = !hid; } return d; }).join('');
      const tile = `<pattern id="n" width="${2 * S}" height="${S}" patternUnits="userSpaceOnUse"><g fill="none" stroke="${p.main}" stroke-width="1.3">${[[0, 0], [2 * S, 0], [S, S / 2], [0, S], [2 * S, S], [S, S * 1.5]].map(([x, y]) => `<path d="${arcs}" transform="translate(${x} ${y})"/>`).join('')}</g></pattern>`;
      const veil = (id, x, y, r, o) => `<radialGradient id="${id}" gradientUnits="userSpaceOnUse" cx="${x}" cy="${y}" r="${r}"><stop offset="0" stop-color="#fff" stop-opacity="${o}"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient><mask id="m${id}"><rect width="${W}" height="${H}" fill="url(#${id})"/></mask>`;
      const dust = Array.from({ length: 150 }, () => { const side = R() < 0.5, t = R(), x = side ? Math.pow(R(), 2.2) * 120 : W - Math.pow(R(), 2.2) * 120; return leaf(x, 90 + t * 740, 0.9 + Math.pow(R(), 4) * 7.5, 0.22 + R() * 0.5); }).join('');
      const sheen = `<linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset=".2" stop-color="#fff" stop-opacity="0"/><stop offset=".3" stop-color="#fff" stop-opacity=".075"/><stop offset=".36" stop-color="#fff" stop-opacity=".02"/><stop offset=".62" stop-color="#fff" stop-opacity="0"/><stop offset=".7" stop-color="#fff" stop-opacity=".05"/><stop offset=".76" stop-color="#fff" stop-opacity="0"/></linearGradient>`;
      const flakes = Array.from({ length: 70 }, () => leaf(R() * 200, R() * 80, 1 + Math.pow(R(), 3) * 9, 0.3 + R() * 0.45)).join(''), foil = Array.from({ length: 46 }, () => leaf(R() * 200, R() * 80, 4 + R() * 15, 1).replace(/fill="[^"]*" fill-opacity="[^"]*"/, () => `fill="#fff" fill-opacity="${(0.05 + R() * 0.17).toFixed(2)}"`)).join('');
      return {
        art: back(svg(W, H, `<defs>${tile}${veil('a', 400, 860, 420, 0.5)}${veil('b', 0, 300, 250, 0.3)}${sheen}</defs><rect width="${W}" height="${H}" fill="url(#g)"/><rect width="${W}" height="${H}" fill="url(#n)" mask="url(#ma)"/><rect width="${W}" height="${H}" fill="url(#n)" mask="url(#mb)"/>${dust}`)),
        'fr-a': tone(p.bg, 0.3, 1.4), 'fr-b': tone(p.bg, 0.05, 1.3), 'fr-c': '#050202', 'fr-glow': fade(p.main, 0.3),
        'ring-cut': ringCut(192, (a) => 48.6 + 1.4 * Math.sqrt(Math.abs(Math.cos(a * 8)))),
        ring: `radial-gradient(closest-side, transparent 88.2%, ${p.main} 88.4% 89.3%, transparent 89.6% 96%, ${tone(p.main, 0.1)} 96.3% 97.1%, transparent 97.4%), ${svg(200, 80, flakes)} 0 0 / 50% auto`,
        cut: 'polygon(9px 0, calc(100% - 9px) 0, calc(100% - 9px) 9px, 100% 9px, 100% calc(100% - 9px), calc(100% - 9px) calc(100% - 9px), calc(100% - 9px) 100%, 9px 100%, 9px calc(100% - 9px), 0 calc(100% - 9px), 0 9px, 9px 9px)',
        plate: `${svg(200, 80, foil, 'preserveAspectRatio="none"')} 0 0 / 200px 80px`,
        'hub-cut': ringCut(60, (a) => 50 * (0.62 + 0.38 * Math.sqrt(Math.abs(Math.cos(a * 2.5))))), hub: `radial-gradient(closest-side, ${p.main} 16%, #140506 18% 26%, ${p.sub} 30%, #7a160f 92%)`,
      };
    },
  };

  /* ---------------- 音色 ----------------
   * wave: 元の波形 → [置きかえる波形, 音量の倍率]、pitch: 高さの倍率、over: 重ねる倍音 [波形, 高さの倍率, 音量, 長さ（元の音に対する割合。1以下）]、air: 風切り音などの高さの倍率 */
  const VOICE = {
    deep: { wave: { sine: ['sine', 1], triangle: ['sine', 1.15], sawtooth: ['triangle', 1.5], square: ['sine', 1.6] }, pitch: 0.891, over: ['sine', 2.005, 0.22, 1], air: 0.55 },
    dock: { wave: { sine: ['triangle', 0.95], triangle: ['triangle', 1], sawtooth: ['square', 0.6], square: ['square', 1] }, pitch: 0.794, over: ['sine', 2.76, 0.42, 0.55], air: 0.78 },
    neon: { wave: { sine: ['triangle', 0.9], triangle: ['sawtooth', 0.42], sawtooth: ['sawtooth', 0.85], square: ['sawtooth', 0.9] }, pitch: 1, over: ['sawtooth', 1.007, 0.22, 1], air: 1.25 },
    urushi: { wave: { sine: ['sine', 1], triangle: ['triangle', 0.95], sawtooth: ['triangle', 1.7], square: ['triangle', 1.6] }, pitch: 1.122, over: ['triangle', 3.01, 0.3, 0.4], air: 0.9 },
  };

  /* ---------------- 適用と保存 ---------------- */
  const KEY = 'chain-roulette.skin', NEW = { bg: '#10182c', main: '#6fd08c', sub: '#ff9f6b' }, rgb6 = (c) => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c);
  const clean = (c) => { const o = {}; for (const k in NEW) o[k] = rgb6(c && c[k]) ? c[k].toLowerCase() : NEW[k]; return o; };
  const known = (id) => LIST.some((x) => x.id === id), made = new Map();
  const style = document.createElement('style'), page = document.documentElement;
  document.head.append(style);
  const now = { id: 'std', custom: clean(), fx: null, light: false };
  /** テーマの色の一式。標準は表のとおり。同じ色は作り直さない */
  function colors(id, custom) {
    const key = id === 'custom' ? Object.values(custom).join() : id;
    if (!made.has(key)) {
      if (made.size > 40) made.clear();
      const flat = (t) => Object.assign({}, ...Object.values(t));
      made.set(key, id === 'std' ? { vars: flat(BASE), fx: flat(FX), light: false } : build(id === 'custom' ? Object.assign({ id }, custom) : LIST.find((x) => x.id === id)));
    }
    return made.get(key);
  }
  function apply() {
    const c = colors(now.id, now.custom);
    now.fx = c.fx; now.light = c.light;
    style.textContent = `:root{${Object.keys(c.vars).map((k) => `--${k}:${c.vars[k]}`).join(';')}}`;
    page.dataset.skin = now.id;
    page.toggleAttribute('data-light', now.light);
    const bar = document.querySelector('meta[name=theme-color]');
    if (bar) bar.content = c.vars.ink;
  }
  function read() {
    let v = null;
    try { v = JSON.parse(localStorage.getItem(KEY)); } catch (e) { /* 保存が使えない端末では、標準で始める */ }
    now.id = v && known(v.id) ? v.id : 'std';
    now.custom = clean(v && v.custom);
    apply();
  }
  /** デザインを変える。keep が false なら、保存はしない（色を選んでいる途中） */
  function set(id, custom, keep) {
    if (known(id)) now.id = id;
    if (custom) now.custom = clean(custom);
    apply();
    if (keep === false) return;
    try { localStorage.setItem(KEY, JSON.stringify({ id: now.id, custom: now.custom })); } catch (e) { /* 保存できなくても、この画面では使える */ }
  }
  read();

  root.RouletteSkin = {
    KEY, list: LIST.map((x) => ({ id: x.id, name: x.name })), set, read, contrast,
    get id() { return now.id; }, get custom() { return Object.assign({}, now.custom); }, get fx() { return now.fx; }, get light() { return now.light; },
    /** 音色。標準とカスタムは null（元の音のまま） */
    get voice() { return VOICE[now.id] || null; },
    /** 見本のカードに使う色 */
    sample(id) { const v = colors(id, now.custom).vars; return v; },
  };
})(window);
