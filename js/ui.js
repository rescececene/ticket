// 화면 도우미예요: 요소 만들기(h, svg), 아이콘, 실제 화면 공통 부품(진행 막대 · 점 목록 · 알약 · 동그란 버튼 ·
// 두 칸 버튼 · 도구 줄 · 떠 있는 알약 · 아래 고정 띠 · 탭), 한 덩이로 묶기(keepTogether), 토스트, 가운데 창(modal · alert), 로딩 덮개,
// 뼈대 칸, 숫자·시간 글자.
// 상태를 들고 있지 않아서 어디서 불러도 돼요. 모양(css)은 base.css 의 공통 부품을 써요. 목록과 쓰는 법: docs/ui-kit.md
//
//   h('button', { class: 'btn', 'data-test': 'next', type: 'button' }, '다음')
//   h('p', '글자만')                       // 둘째 자리에 바로 글자나 요소를 넣어도 돼요
//   svg('polygon', { points: '0,0 10,0 10,10' })

const SVG_NS = 'http://www.w3.org/2000/svg';

function setProps(el, props, isSvg) {
  if (!props) return;
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k === 'class' || k === 'className') {
      if (isSvg) el.setAttribute('class', v);
      else el.className = v;
    } else if (k === 'text') el.textContent = v;
    else if (k === 'html') el.innerHTML = v;
    else if (k === 'style' && typeof v === 'object') {
      for (const [sk, sv] of Object.entries(v)) {
        if (sk.startsWith('--')) el.style.setProperty(sk, sv);
        else el.style[sk] = sv;
      }
    } else if (k === 'dataset' && typeof v === 'object') Object.assign(el.dataset, v);
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (v === true) el.setAttribute(k, '');
    else el.setAttribute(k, String(v));
  }
}

function addKids(el, kids) {
  for (const kid of kids.flat(Infinity)) {
    if (kid == null || kid === false || kid === true) continue;
    el.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
  }
}

function split(props, kids) {
  if (props == null || typeof props !== 'object' || props instanceof Node || Array.isArray(props)) {
    return [null, [props, ...kids]];
  }
  return [props, kids];
}

/** HTML 요소 만들기. */
export function h(tag, props, ...kids) {
  const [p, k] = split(props, kids);
  const el = document.createElement(tag);
  setProps(el, p, false);
  addKids(el, k);
  return el;
}

/** SVG 요소 만들기. */
export function svg(tag, props, ...kids) {
  const [p, k] = split(props, kids);
  const el = document.createElementNS(SVG_NS, tag);
  setProps(el, p, true);
  addKids(el, k);
  return el;
}

// ── 아이콘(글자색을 따라가는 선 그림) ─────────────────────────

const ICONS = {
  back: [['path', { d: 'M20.6 12H3.6' }], ['path', { d: 'M11 4.6 3.6 12l7.4 7.4' }]],
  refresh: [['path', { d: 'M19.2 13.2A7.3 7.3 0 1 1 17 6.9' }], ['path', { d: 'M17.6 3.6v3.9h-3.9' }]],
  sound: [['path', { d: 'M3.6 9h3.8l5-4.2v14.4l-5-4.2H3.6z' }], ['path', { d: 'M15.6 8.7a4.6 4.6 0 0 1 0 6.6' }], ['path', { d: 'M18.3 6a8.4 8.4 0 0 1 0 12' }]],
  check: [['path', { d: 'm5.5 12.5 4.2 4.2 8.8-9.2' }]],
  'check-circle': [['circle', { cx: 12, cy: 12, r: 8.6 }], ['path', { d: 'm8.3 12.2 2.6 2.6 5-5.2' }]],
  chevron: [['path', { d: 'm9.5 6 6 6-6 6' }]],
  play: [['path', { d: 'M7.5 5.2v13.6L18.5 12z' }]],
  'play-circle': [['circle', { cx: 12, cy: 12, r: 8.6 }], ['path', { d: 'M10.2 8.6v6.8l5.3-3.4z' }]],
  dot: [['rect', { x: 8.5, y: 8.5, width: 7, height: 7, rx: 1, fill: 'currentColor', stroke: 'none' }]],
  close: [['path', { d: 'M6 6l12 12M18 6 6 18' }]],
  cast: [['path', { d: 'M3.5 9V6.5a1 1 0 0 1 1-1h15a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H14' }], ['path', { d: 'M3.5 12.5a6 6 0 0 1 6 6' }], ['path', { d: 'M3.5 16a2.5 2.5 0 0 1 2.5 2.5' }]],
};

const ICON_LABELS = { back: '뒤로', refresh: '새로고침', sound: '소리로 듣기', close: '닫기' };

/** 아이콘 svg 하나. name: back · refresh · sound · check · check-circle · chevron · play · play-circle · dot · close · cast
 *  size 를 주면 그 크기(px), 아니면 css 가 정해요(부품 안에서는 부품이 크기를 정해요). */
export function icon(name, { size = null, stroke = 1.8 } = {}) {
  const shapes = ICONS[name] || ICONS.dot;
  const el = svg('svg', {
    viewBox: '0 0 24 24',
    width: size,
    height: size,
    fill: 'none',
    stroke: 'currentColor',
    'stroke-width': stroke,
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
    'aria-hidden': 'true',
    focusable: 'false',
    class: `ic ic-${name}`,
  });
  for (const [tag, attrs] of shapes) el.append(svg(tag, attrs));
  return el;
}

// ── 실제 화면 공통 부품(모양은 base.css, 목록은 docs/ui-kit.md) ──────────

const clamp01 = (v) => Math.min(1, Math.max(0, Number(v) || 0));

/** 회색 막대 위 파란 점(대기열 진행 막대). p: 0~1 → { el, set(p) } */
export function track(p = 0) {
  const el = h('div', { class: 'track', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': '100' }, h('i', { class: 'track-dot' }));
  const set = (v) => {
    const x = clamp01(v);
    el.style.setProperty('--p', x.toFixed(4));
    el.setAttribute('aria-valuenow', String(Math.round(x * 100)));
  };
  set(p);
  return { el, set };
}

/** 줄 하나 긋고 '이름 … 굵은 값'(현재 대기인원 … 9,608명). → { el, set(값) } */
export function kvLine(label, value = '') {
  const b = h('b', value);
  const el = h('div', { class: 'kv-line' }, h('span', label), b);
  return {
    el,
    set(v) {
      b.textContent = v;
    },
  };
}

/** 작은 회색 점 목록 안내. lines: 글 배열. dark: 진한 회색(보안문자 아래). */
export function dots(lines, { dark = false } = {}) {
  return h('ul', { class: dark ? 'dots dark' : 'dots' }, (lines || []).map((t) => h('li', t)));
}

/** 회색 안내 띠(아이콘 + 작은 글 줄들). lines: [[아이콘 이름 | null, 글], …]. bleed: 화면 끝까지 꽉 채우기. */
export function notice(lines, { bleed = false } = {}) {
  return h(
    'div',
    { class: bleed ? 'notice bleed' : 'notice' },
    (lines || []).map((line) => {
      const [ic, text] = Array.isArray(line) ? line : [null, line];
      return h('p', { class: 'notice-line' }, ic ? icon(ic) : null, h('span', text));
    }),
  );
}

/** 보라 알약 버튼 '선택 >'. */
export function pill(label, { test = null, icon: ic = 'chevron' } = {}) {
  return h('button', { type: 'button', class: 'pill', 'data-test': test }, label, ic ? icon(ic, { stroke: 2 }) : null);
}

/** 작은 연보라 알약 '✓ 안심예매'(누르는 단추 아님). */
export function chip(label, ic = 'check-circle') {
  return h('span', { class: 'chip' }, ic ? icon(ic, { stroke: 2 }) : null, label);
}

/** 동그란 짙은 회색 아이콘 버튼(← · ↻ · 소리). */
export function round(ic, { label = '', test = null, small = false } = {}) {
  return h('button', { type: 'button', class: small ? 'round sm' : 'round', 'aria-label': label || ICON_LABELS[ic] || ic, 'data-test': test }, icon(ic, { stroke: 1.3 }));
}

/** 짙은 회색 둥근 두 칸 버튼 [잔여좌석보기 | 좌석가격보기]. → { el, buttons } */
export function seg(labels, { tests = [] } = {}) {
  const buttons = (labels || []).map((t, i) => h('button', { type: 'button', 'data-test': tests[i] || null }, t));
  return { el: h('div', { class: 'seg', role: 'group' }, buttons), buttons };
}

/** 회색 도구 줄. 비운 자리(null)는 같은 폭으로 비워 둬서 가운데가 가운데에 있어요. */
export function toolbar(left = null, center = null, right = null) {
  const ph = () => h('span', { class: 'toolbar-ph', 'aria-hidden': 'true' });
  return h('div', { class: 'toolbar' }, left || ph(), center || h('span'), right || ph());
}

/** 떠 있는 청록 알약 '원하는 좌석이 없다면? ▷'(휴대폰 틀 오른쪽 아래). 화면 칸(#screen) 안에 넣어요. */
export function floatPill(label, { test = null } = {}) {
  return h('button', { type: 'button', class: 'float-pill', 'data-test': test }, h('span', label), h('span', { class: 'float-pill-ic' }, icon('play', { stroke: 2 })));
}

/** 화면 맨 아래 고정 띠. 화면 칸(#screen) 안에 넣어요(화면이 바뀌면 같이 사라져요).
 *  띠 높이는 app.js 가 재서 #app 의 --dock-h 로 알려 줘요 → 화면 아래 여백 · 떠 있는 알약 · 토스트가 그만큼 비켜 줘요. */
export function dock(...kids) {
  return h('div', { class: 'dock' }, ...kids);
}

/** 탭(공연 정보 · 가격 정보 · 유의사항). → { el, buttons, select(i) } — 누를 때 바꾸는 건 화면이 해요. */
export function tabs(labels, selected = 0, { tests = [] } = {}) {
  const buttons = (labels || []).map((t, i) => h('button', { type: 'button', role: 'tab', 'aria-selected': String(i === selected), 'data-test': tests[i] || null }, t));
  const select = (i) => buttons.forEach((b, k) => b.setAttribute('aria-selected', String(k === i)));
  return { el: h('div', { class: 'tabs', role: 'tablist' }, buttons), buttons, select };
}

/** root 안 글에서 phrase 를 찾아 줄이 안 바뀌는 한 덩이(<span class="nobr">)로 묶어요. 이미 묶인 곳은 건너뛰어요. 묶은 수를 돌려줘요.
 *  예) 공연 이름 끝 '[겨울 : 눈송이] 인 서울'(show.js titleKeep — 화면이 그려질 때 app.js 가 불러요).
 *  글자(textContent)는 그대로라 글을 읽는 시험·화면 읽기 프로그램에는 차이가 없어요. */
export function keepTogether(root, phrase) {
  if (!root || !phrase) return 0;
  const hits = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const n = walker.currentNode;
    const p = n.parentElement;
    if (!p || p.namespaceURI !== 'http://www.w3.org/1999/xhtml' || p.closest('.nobr')) continue; // 그림(svg) 글 · 이미 묶인 글은 그대로
    if (n.nodeValue && n.nodeValue.includes(phrase)) hits.push(n);
  }
  for (const n of hits) {
    const text = n.nodeValue;
    const i = text.indexOf(phrase);
    const rest = text.slice(i + phrase.length);
    const frag = document.createDocumentFragment();
    if (i > 0) frag.append(text.slice(0, i));
    frag.append(h('span', { class: 'nobr' }, phrase));
    if (rest) frag.append(rest);
    n.replaceWith(frag);
  }
  return hits.length;
}

// ── 숫자·시간 글자 ───────────────────────────────────────────

const pad = (n, w = 2) => String(Math.floor(Math.abs(n))).padStart(w, '0');

export const fmt = {
  /** 12345 → '12,345' */
  num: (n) => Math.round(Number(n) || 0).toLocaleString('ko-KR'),
  /** 12345 → '12,345명' */
  people: (n) => `${fmt.num(n)}명`,
  /** 120 → '120석' */
  seats: (n) => `${fmt.num(n)}석`,
  /** 187000 → '187,000원' */
  won: (n) => `${fmt.num(n)}원`,
  /** 352 → '0.35초' (늦음처럼 짧은 시간) */
  sec: (ms, digits = 2) => `${(Math.max(0, Number(ms) || 0) / 1000).toFixed(digits)}초`,
  /** 12300 → '12.3초', 65000 → '1분 05초' */
  dur(ms) {
    const s = Math.max(0, Number(ms) || 0) / 1000;
    if (s < 60) return `${s.toFixed(1)}초`;
    const m = Math.floor(s / 60);
    return `${m}분 ${pad(s - m * 60)}초`;
  },
  /** 시각 → '20:00:00.000' (큰 시계) */
  clock(ms) {
    const d = new Date(ms);
    return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}.${pad(d.getMilliseconds(), 3)}`;
  },
  /** 시각 → '20:00:00' */
  hms(ms) {
    const d = new Date(ms);
    return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  },
  /** 시각 → '20:00' */
  hm(ms) {
    const d = new Date(ms);
    return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  },
  /** 남은 시간 → '1:02:03' / '02:03' / '9.5초' (10초 아래는 소수 하나) */
  countdown(ms) {
    const left = Math.max(0, Number(ms) || 0);
    if (left < 10000) return `${(Math.floor(left / 100) / 10).toFixed(1)}초`;
    const total = Math.ceil(left / 1000);
    const hh = Math.floor(total / 3600);
    const mm = Math.floor((total % 3600) / 60);
    const ss = total % 60;
    return hh > 0 ? `${hh}:${pad(mm)}:${pad(ss)}` : `${pad(mm)}:${pad(ss)}`;
  },
};

// ── 토스트 ─────────────────────────────────────────────────

/** 아래쪽에 잠깐 뜨는 알림. kind: 'info' | 'good' | 'warn' | 'bad'. ms 는 실제 시간이에요.
 *  누름을 막지 않아요(base.css .toast pointer-events: none) — 알림 밑의 단추·체크 칸이 그대로 눌리고, 알림은 ms 뒤 저절로 사라져요. */
export function toast(text, { ms = 2200, kind = 'info' } = {}) {
  const box = document.getElementById('toasts');
  if (!box) return null;
  const el = h('div', { class: `toast is-${kind}`, role: kind === 'bad' ? 'alert' : 'status', 'data-test': 'toast' }, text);
  box.append(el);
  while (box.children.length > 3) box.firstElementChild.remove();
  setTimeout(() => {
    el.classList.add('out');
    setTimeout(() => el.remove(), 220);
  }, ms);
  return el;
}

// ── 가운데 창 ───────────────────────────────────────────────
// 창은 한 번에 하나만 떠요. 창이 떠 있는 동안 새로 부른 창은 줄을 서고, 앞 창이 닫히면 잠깐 뒤에 차례로 떠요.
// (창 두 개가 겹치면 아래 창의 [확인]이 위 창에 가려 안 눌려요. 그런 일이 없게 해요.)
// 같은 글의 창이 이미 떠 있거나 줄에 있으면 새로 띄우지 않고 그 창을 같이 기다려요(같은 안내가 두 번 연달아 뜨지 않게).

const NEXT_GAP_MS = 180; // 앞 창이 닫히고 다음 창이 뜨기까지(실제 시간) — 연달아 누르다 다음 창이 저절로 닫히지 않게
let openBox = null; // 지금 떠 있는 창(아래 modal 의 m)
const waitLine = []; // 차례를 기다리는 창들
let gapUntil = 0;
let gapTimer = 0;

function presentModal(m) {
  openBox = m;
  (document.getElementById('layer') || document.body).append(m.back);
  if (m.mainBtn) queueMicrotask(() => m.mainBtn.isConnected && m.mainBtn.focus({ preventScroll: true }));
}

/** 떠 있는 창이 없으면 줄 맨 앞 창을 띄워요. */
function pumpModals() {
  // 누가 창을 코드로 바로 떼어 냈으면 닫힌 것으로 쳐요(안 그러면 뒤 창이 영영 못 떠요). close() 가 다시 불러요.
  if (openBox && !openBox.back.isConnected) return openBox.close(null);
  if (openBox || !waitLine.length) return undefined;
  const wait = gapUntil - performance.now();
  if (wait > 0) {
    if (!gapTimer) {
      gapTimer = setTimeout(() => {
        gapTimer = 0;
        pumpModals();
      }, Math.ceil(wait));
    }
    return undefined;
  }
  presentModal(waitLine.shift());
  return undefined;
}

/** 가운데 창을 띄워요(다른 창이 떠 있으면 그 창이 닫힌 뒤에 떠요). kind: '' | 'good' | 'warn' | 'bad' → class 'is-<kind>'.
 *  누른 단추의 value 로 끝나는 Promise 를 돌려줘요(밖을 눌러 닫거나 코드로 닫으면 null).
 *  돌려준 값에 .el(창 상자 — 줄을 서 있는 동안에도 있어요)과 .close(value)(코드로 닫기 — 줄에 있으면 줄에서 빠져요)가 붙어 있어요.
 *  actions: [{ label, value, main }] — main 은 굵은 단추(시험 대본이 이걸 눌러요)
 *  body: 글자나 요소. closable: 바깥을 누르면 닫히나. className: 창에 더할 class.
 *  urgent: 줄 맨 앞에 서요(떠 있는 창은 그대로 두고, 그 창이 닫히면 바로 다음에 떠요). 예) 좌석 선택 시간 초과
 *  단추마다 data-test="modal-<value>", 창에는 data-test="modal" 이 붙어요. */
export function modal({ title = '', body = '', actions = [{ label: '확인', value: 'ok', main: true }], closable = false, className = '', kind = '', urgent = false } = {}) {
  // 같은 글·같은 단추의 창이 이미 떠 있거나 줄에 있으면 그 창을 돌려줘요
  const key = typeof body === 'string' || body == null ? JSON.stringify([title, body || '', (actions || []).map((a) => [a.label, a.value]), kind, className]) : null;
  if (key) {
    const same = [openBox, ...waitLine].find((x) => x && x.key === key && !x.done);
    if (same) return same.result;
  }

  let settle;
  const result = new Promise((resolve) => {
    settle = resolve;
  });
  const box = h('div', { class: `modal ${kind ? `is-${kind}` : ''} ${className}`.replace(/\s+/g, ' ').trim(), role: 'dialog', 'aria-modal': 'true', 'data-test': 'modal' });
  if (title) box.append(h('h2', { class: 'modal-title' }, title));
  if (body) box.append(typeof body === 'string' ? h('p', { class: 'modal-body' }, body) : body);
  const back = h('div', { class: 'modal-back' }, box);
  const m = { key, back, mainBtn: null, result, done: false, close };
  function close(value = null) {
    if (m.done) return;
    m.done = true;
    const i = waitLine.indexOf(m);
    if (i >= 0) waitLine.splice(i, 1);
    if (openBox === m) {
      openBox = null;
      gapUntil = performance.now() + NEXT_GAP_MS;
    }
    back.remove();
    settle(value);
    pumpModals();
  }
  if (actions && actions.length) {
    const row = h('div', { class: 'modal-actions' });
    for (const a of actions) {
      const b = h('button', { type: 'button', class: a.main ? 'btn' : 'btn sub', 'data-test': `modal-${a.value}`, 'data-main': a.main ? '1' : null }, a.label);
      b.addEventListener('click', () => close(a.value));
      if (a.main) m.mainBtn = b;
      row.append(b);
    }
    box.append(row);
  }
  if (closable) back.addEventListener('click', (e) => e.target === back && close(null));
  if (urgent) waitLine.unshift(m);
  else waitLine.push(m);
  pumpModals();
  result.el = box;
  result.close = close;
  return result;
}

/** 한 줄 알림창(실제 앱 말투로: '이미 선택된 좌석입니다.'). [확인]을 누르면 끝나는 Promise(.el · .close 붙음).
 *  화면 안에서는 ctx.alert 를 쓰면 화면이 바뀔 때 저절로 닫혀요. urgent 는 modal 과 같아요. */
export function alert(text, { title = '', ok = '확인', kind = '', urgent = false } = {}) {
  return modal({ title, body: text, kind, urgent, actions: [{ label: ok, value: 'ok', main: true }] });
}

/** 창 상태(시험·확인용): { open: 떠 있는 창이 있나, waiting: 줄 선 창 수 } */
export function modalState() {
  return { open: !!(openBox && openBox.back.isConnected), waiting: waitLine.length };
}

// ── 로딩 덮개 · 뼈대 칸 ─────────────────────────────────────

/** 빙글빙글 하나. */
export function spinner(big = false) {
  return h('div', { class: big ? 'spinner big' : 'spinner', 'aria-hidden': 'true' });
}

/** 검은 띠 아래 화면 전체를 덮는 로딩(흰 덮개 + 회색 빙글빙글). 글은 비워도 돼요. → { el, set(글자), close() }
 *  into 를 주면 그 요소 안을 덮어요(그 요소는 position: relative 여야 해요). */
export function loading(text = '', { into = null } = {}) {
  const host = into || document.getElementById('layer') || document.body;
  const label = h('p', { class: 'loading-text' }, text);
  const el = h('div', { class: 'loading', role: 'status', 'aria-live': 'polite', 'data-test': 'loading' }, spinner(true), label);
  host.append(el);
  return {
    el,
    set(t) {
      label.textContent = t;
    },
    close() {
      el.remove();
    },
  };
}

/** 옅은 회색 뼈대 칸(반짝임). kind: 'line' | 'title' | 'box' | 'block'(단추 크기) | 'circle'. style: 글자나 객체. */
export function skel(kind = 'line', style = null) {
  return h('div', { class: `skel skel-${kind}`, 'aria-hidden': 'true', style });
}

/** 흔한 화면 뼈대 한 벌(제목·줄·상자·단추). 렉 연출에서 '내용이 늦게 채워지는' 자리에 써요. */
export function skelPage() {
  return h('div', { class: 'skel-page', 'aria-hidden': 'true' }, skel('title'), skel('line'), skel('line', 'width:72%'), skel('box'), skel('box', 'height:88px'), skel('block'));
}
