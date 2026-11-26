// 오픈 전 '예매 대기' 시트(설계서 맨 앞 8번) — 공연 상세 위로 아래에서 올라오는 시트예요.
//   제목 "예매 대기" + 오른쪽 위 X
//   "M월 D일 오후 h시 m분 s초부터 티켓 예매가 시작됩니다."
//   "티켓 예매까지 00:10 남았습니다."(mm:ss 만 파랑 굵게, 0 이면 00:00)
//   흰 상자 안 글머리표 두 줄, 맨 아래 넓은 "티켓 예매하기"(꺼짐 = 회색·안 눌림, 켜짐 = 보라)
// 꾸밈은 css/waitsheet.css(이름은 ws- 로 시작). 이 파일이 처음 불릴 때 <link> 를 한 번만 붙여요(?v= 그대로).
// 붙이는 법은 docs/waitsheet-notes.md 에 있어요.
//
// mountWaitSheet(root, opts) → { setReady(bool), open(), close(), isOpen(), destroy(), el, say(글) }
//   root       시트를 넣을 요소(보통 #screen). 시트는 화면에 고정돼서 휴대폰 틀을 덮어요.
//   openAt     오픈 시각(ms, 연습 시계 기준) — 글과 남은 시간을 여기서 만들어요
//   clock      ctx.clock(없으면 js/clock.js). now()·eventTime() 을 써서 ?fast=N 이 먹어요.
//   onTap(info) 살아난 "티켓 예매하기"를 누르면 불러요.
//              info = { tapAt, firedAt, lagMs, readyAt, source: 'sheet' }
//              tapAt = 단추가 살아난 뒤 처음 누른 때(연습 시계, 렉으로 늦게 먹혀도 처음 누른 때)
//   onClose()  사람이 X(또는 Esc)로 닫았을 때만 불러요(close() 로 닫을 때는 안 불러요)
//   isAgreed() 체크 칸 상태. false 면 누를 때 "필수 항목에 동의해주세요."만 띄우고 onTap 을 안 불러요.
//   signal     AbortSignal — 끊기면 destroy()
//   tap        (골라 씀) ctx.tap — 주면 렉 있는 누름(chaos.wrapTap)으로 받아요. 없으면 바로 반응해요.
//   open       false 면 닫힌 채로 만들어요(기본: 바로 떠요)
//
// 시험 이름: [data-test="wait-sheet"] 시트 · [data-test="wait-book"] 티켓 예매하기 · [data-test="wait-close"] X
//   시트 묶음(.ws-root)에 data-state="open" | "closed" 가 붙어요. 닫히면 0.2초쯤 뒤 hidden 이 돼요.
//   단추: 꺼짐 = disabled, 켜짐 = .is-ready

import { clock as baseClock } from '../clock.js';

const CSS_ID = 'waitsheet-css';
let cssReady = null;

/** css/waitsheet.css 를 한 번만 붙여요(이 파일 주소의 ?v= 를 그대로). */
function ensureCss() {
  if (cssReady) return cssReady;
  let link = document.getElementById(CSS_ID);
  if (link && link.sheet) return (cssReady = Promise.resolve());
  if (!link) {
    const search = new URL(import.meta.url).search;
    link = document.createElement('link');
    link.id = CSS_ID;
    link.rel = 'stylesheet';
    link.href = new URL(`../../css/waitsheet.css${search}`, import.meta.url).href;
    document.head.append(link);
  }
  cssReady = new Promise((resolve) => {
    link.addEventListener('load', resolve, { once: true });
    link.addEventListener('error', resolve, { once: true });
  });
  return cssReady;
}

// 공연 상세가 이 파일을 불러올 때 미리 붙여 둬요
if (typeof document !== 'undefined') ensureCss();

const NOTES = Object.freeze([
  '본 공연은 공연 회차별 1인 1매까지 티켓 예매가 가능합니다.',
  '본 공연 티켓은 회원만 구매 가능하며, 구매 시 계정당 동시 1명만 접속 가능합니다.(한 계정당 여러 개의 디바이스로 동시 접속 불가)',
]);
const NEED_AGREE = '필수 항목에 동의해주세요.';
const SNACK_MS = 1600; // 사람이 읽는 시간이라 실제 시간이에요
const CLOSE_MS = 220; // 내려가는 움직임이 끝나고 숨기기까지(실제 시간)

let sheetNo = 0;

function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
}

const SVG_NS = 'http://www.w3.org/2000/svg';
function svgEl(tag, attrs) {
  const n = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs || {})) n.setAttribute(k, String(v));
  return n;
}

/** X 아이콘(가는 선). */
function closeIcon() {
  const s = svgEl('svg', { viewBox: '0 0 24 24', width: 24, height: 24, fill: 'none', stroke: 'currentColor', 'stroke-width': 2, 'stroke-linecap': 'round', 'aria-hidden': 'true', focusable: 'false' });
  s.append(svgEl('path', { d: 'M5 5l14 14M19 5 5 19' }));
  return s;
}

/** 오픈 시각 → "11월 26일 오후 9시 31분 47초"(0분 0초면 "오후 7시", 0초면 "오후 9시 31분"). */
export function openAtText(ms) {
  const d = new Date(ms);
  const h = d.getHours();
  const m = d.getMinutes();
  const s = d.getSeconds();
  let t = `${d.getMonth() + 1}월 ${d.getDate()}일 ${h < 12 ? '오전' : '오후'} ${h % 12 === 0 ? 12 : h % 12}시`;
  if (m || s) t += ` ${m}분`;
  if (s) t += ` ${s}초`;
  return t;
}

/** 남은 ms → "mm:ss"(올림, 0 아래는 00:00). */
export function leftText(ms) {
  const sec = Math.max(0, Math.ceil((Number(ms) || 0) / 1000));
  const mm = Math.floor(sec / 60);
  const ss = sec % 60;
  return `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
}

export function mountWaitSheet(root, opts = {}) {
  const clk = opts.clock && typeof opts.clock.now === 'function' ? opts.clock : baseClock;
  const openAt = Number.isFinite(Number(opts.openAt)) ? Number(opts.openAt) : clk.now();
  const onTap = typeof opts.onTap === 'function' ? opts.onTap : null;
  const onClose = typeof opts.onClose === 'function' ? opts.onClose : null;
  const isAgreed = typeof opts.isAgreed === 'function' ? opts.isAgreed : () => true;
  const signal = opts.signal || null;
  const tap = typeof opts.tap === 'function' ? opts.tap : null;
  const onEarlyTap = typeof opts.onEarlyTap === 'function' ? opts.onEarlyTap : null; // 켜지기 전에 누르면(연타 세기)
  const acceptTap = typeof opts.acceptTap === 'function' ? opts.acceptTap : () => true; // 연타 잠금 중이면 false
  const eventTime = (ev) => (typeof clk.eventTime === 'function' ? clk.eventTime(ev) : clk.now());

  const ac = new AbortController(); // 이 시트가 단 이벤트를 한 번에 떼요
  const no = ++sheetNo;
  let dead = false;
  let opened = false;
  let ready = false;
  let readyAt = null; // 단추가 살아난 때(연습 시계)
  let firstTapAt = null; // 살아난 뒤 처음 누른 때(렉 없이 바로 적어요)
  let raf = 0;
  let hideTimer = 0;
  let snackTimer = 0;
  let offTap = null;
  let lastLeft = '';
  const blocked = new WeakSet(); // 동의 안 됨 · 꺼짐 상태에서 들어온 누름(렉으로 늦게 와도 버려요)

  // ── 만들기 ──
  const wrap = el('div', 'ws-root');
  wrap.dataset.state = 'closed';
  wrap.hidden = true;
  const back = el('div', 'ws-back');
  back.setAttribute('aria-hidden', 'true');

  const sheet = el('section', 'ws-sheet');
  sheet.dataset.test = 'wait-sheet';
  sheet.setAttribute('role', 'dialog');
  sheet.setAttribute('aria-modal', 'true');
  sheet.tabIndex = -1;
  const titleId = `ws-title-${no}`;
  sheet.setAttribute('aria-labelledby', titleId);

  const title = el('h2', 'ws-title', '예매 대기');
  title.id = titleId;
  const x = el('button', 'ws-x');
  x.type = 'button';
  x.dataset.test = 'wait-close';
  x.setAttribute('aria-label', '닫기');
  x.append(closeIcon());
  const head = el('div', 'ws-head');
  head.append(title, x);

  const when = el('p', 'ws-when', `${openAtText(openAt)}부터 티켓 예매가 시작됩니다.`);
  const count = el('b', 'ws-count', leftText(openAt - clk.now()));
  count.dataset.test = 'wait-count';
  const left = el('p', 'ws-left');
  left.append('티켓 예매까지 ', count, ' 남았습니다.');

  const box = el('ul', 'ws-box');
  for (const t of NOTES) box.append(el('li', null, t));

  const snack = el('p', 'ws-snack');
  snack.setAttribute('role', 'status');
  snack.setAttribute('aria-live', 'polite');
  const btn = el('button', 'ws-book', '티켓 예매하기');
  btn.type = 'button';
  btn.dataset.test = 'wait-book';
  btn.setAttribute('aria-disabled', 'true'); // 꺼져도 눌림은 받아요(연타를 세려고). 넘어가지는 않아요
  btn.classList.add('is-off');
  const foot = el('div', 'ws-foot');
  foot.append(snack, btn);

  sheet.append(head, when, left, box, foot);
  wrap.append(back, sheet);
  (root || document.body).append(wrap);

  // ── 남은 시간(화면 그림마다, 글이 바뀔 때만 고쳐요) ──
  const paint = () => {
    const t = leftText(openAt - clk.now());
    if (t !== lastLeft) {
      lastLeft = t;
      count.textContent = t;
    }
  };
  const loop = () => {
    raf = 0;
    if (dead || !opened) return;
    paint();
    raf = requestAnimationFrame(loop);
  };
  const startLoop = () => {
    paint();
    if (!raf) raf = requestAnimationFrame(loop);
  };
  const stopLoop = () => {
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
  };

  // ── 짧은 안내(단추 바로 위) ──
  const say = (msg) => {
    if (dead) return;
    snack.textContent = msg;
    snack.classList.add('is-on');
    clearTimeout(snackTimer);
    snackTimer = setTimeout(() => snack.classList.remove('is-on'), SNACK_MS);
  };

  // ── 열고 닫기 ──
  function open() {
    if (dead || opened) return;
    opened = true;
    clearTimeout(hideTimer);
    wrap.hidden = false;
    void wrap.offsetWidth; // 아래에서 올라오게(처음 자리를 한 번 그린 뒤 바꿔요)
    wrap.dataset.state = 'open';
    wrap.removeAttribute('aria-hidden');
    startLoop();
    try {
      sheet.focus({ preventScroll: true });
    } catch {
      /* 초점을 못 줘도 괜찮아요 */
    }
  }

  function close() {
    if (dead || !opened) return;
    opened = false;
    stopLoop();
    wrap.dataset.state = 'closed';
    wrap.setAttribute('aria-hidden', 'true');
    snack.classList.remove('is-on');
    if (sheet.contains(document.activeElement)) document.activeElement.blur();
    clearTimeout(hideTimer);
    hideTimer = setTimeout(() => {
      if (!opened && !dead) wrap.hidden = true;
    }, CLOSE_MS);
  }

  const userClose = () => {
    if (!opened) return;
    close();
    if (onClose) onClose();
  };

  function setReady(v) {
    if (dead) return;
    const on = !!v;
    if (on === ready) return;
    ready = on;
    btn.setAttribute('aria-disabled', on ? 'false' : 'true');
    btn.classList.toggle('is-off', !on);
    btn.classList.toggle('is-ready', on);
    if (on) {
      readyAt = clk.now();
      firstTapAt = null;
    } else {
      readyAt = null;
      firstTapAt = null;
    }
  }

  function destroy() {
    if (dead) return;
    dead = true;
    opened = false;
    stopLoop();
    clearTimeout(hideTimer);
    clearTimeout(snackTimer);
    ac.abort();
    if (offTap) offTap();
    wrap.remove();
  }

  // ── 동작 ──
  const on = (target, type, fn) => target.addEventListener(type, fn, { signal: ac.signal });
  on(x, 'click', userClose);
  on(document, 'keydown', (ev) => {
    if (opened && ev.key === 'Escape') userClose();
  });
  // 뒤쪽(어두운 곳)을 눌러도 닫히지 않아요. 스크롤도 뒤로 새지 않게 막아요.
  on(back, 'touchmove', (ev) => ev.preventDefault());
  on(back, 'wheel', (ev) => ev.preventDefault());

  // 1) 렉 없이 바로: 처음 누른 때를 적고, 동의가 풀려 있으면 안내만 띄워요(이 순서가 렉 있는 누름보다 먼저예요)
  on(btn, 'click', (ev) => {
    if (!ready || !opened) {
      blocked.add(ev);
      if (opened && !ready && onEarlyTap) onEarlyTap(eventTime(ev));
      return;
    }
    if (!isAgreed()) {
      blocked.add(ev);
      say(NEED_AGREE);
      return;
    }
    const at = eventTime(ev);
    if (firstTapAt == null && readyAt != null && at >= readyAt && acceptTap(at)) firstTapAt = at;
  });

  // 2) 실제로 넘어가는 누름(ctx.tap 을 주면 렉이 걸려요)
  const handle = (ev, info) => {
    if (dead || (ev && blocked.has(ev)) || !ready || !onTap) return undefined;
    const raw = info && Number.isFinite(info.tapAt) ? info.tapAt : eventTime(ev);
    if (!acceptTap(raw)) return undefined; // 연타 잠금 중
    const tapAt = firstTapAt != null && firstTapAt <= raw ? firstTapAt : raw;
    const firedAt = info && Number.isFinite(info.firedAt) ? info.firedAt : clk.now();
    return onTap({ tapAt, firedAt, lagMs: Math.max(0, firedAt - raw), readyAt, source: 'sheet' });
  };
  if (tap) offTap = tap(btn, handle) || null;
  else on(btn, 'click', (ev) => handle(ev, null));

  if (signal) {
    if (signal.aborted) destroy();
    else signal.addEventListener('abort', destroy, { once: true });
  }
  if (!dead && opts.open !== false) open();

  return {
    setReady,
    open,
    close,
    isOpen: () => opened && !dead,
    destroy,
    el: sheet,
    say,
  };
}
