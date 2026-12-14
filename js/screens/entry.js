// 진입 화면 두 장 — 공연 상세 [예매하기] 뒤에 차례로 보여요(설계서 ★★★ 5번).
//   ① 이동 화면: 흰 바탕, 위쪽에 공연 글자 로고, 아주 얇은 파란 막대가 왼쪽부터 차요(렉이면 중간에서 멈칫).
//      실제 캡처에 검은 위 띠가 없어서 띠까지 덮어요.
//   ② 불러오기 화면: 검은 위 띠(+ '나가기') 아래를 회색이 덮고, 가운데 아이폰식 회색 막대 스피너와 두 줄 글.
// 꾸밈은 css/entry.css(이름은 en- 로 시작). 이 파일이 처음 불릴 때 <link> 를 한 번만 붙여요(?v= 그대로).
//
// 쓰는 법(공연 상세 화면에서):
//   import { runEntryTransition, entryDurations } from './entry.js';
//   const ok = await runEntryTransition(el, { ...entryDurations(() => ctx.rng.next(), lag), signal: ctx.signal, onQuit: () => ctx.quit() });
//   if (!ok) return; // 중간에 멈췄어요(화면이 내려감)
//   ctx.go(...);    // ② 는 그대로 남아 있다가 다음 화면이 #screen 을 비울 때 같이 사라져요(깜빡임 없게)
//
// runEntryTransition(root, opts) → Promise<boolean>  끝까지 보이면 true, opts.signal 로 멈추면 false(덮개는 지워요)
//   root      덮개를 넣을 요소(보통 #screen). 덮개는 화면에 고정돼서 스크롤과 상관없이 휴대폰 틀을 덮어요.
//   aMs       ① 이동 화면 시간(흉내 ms, 멈칫 포함)
//   stallAt   0~1 — 막대가 이 지점에서 멈칫해요(없으면 안 멈춰요)
//   stallMs   멈칫하는 시간(흉내 ms, aMs 안에 들어가요)
//   bMs       ② 불러오기 화면 시간(흉내 ms)
//   signal    AbortSignal — 끊기면 바로 멈추고 덮개를 지워요
//   onQuit    주면 ② 위 띠에 '나가기'가 보이고, 누르면 이걸 불러요(보통 () => ctx.quit())
//   keep      false 면 끝날 때 덮개를 지워요(기본: ② 를 남겨 둬요 — 못 넘어가면 clearEntry(root) 로 지워요)
// entryDurations(rng, lag) → { aMs, stallAt, stallMs, bMs }
//   보통: ① 1~3초 · ② 0.5~2초. lag 이면 ① 3~7초(중간 멈칫 1.5~4초 포함) · ② 2~5초.
//   rng: 0 이상 1 미만을 내는 함수(또는 next() 가 있는 씨앗 난수).
// 시간은 모두 흉내 시간이라 ?fast=N 이 먹어요(clock.toReal).

import { clock } from '../clock.js';
import { D_NAME } from '../show.js';

const CSS_ID = 'entry-css';
let cssReady = null;

/** css/entry.css 를 한 번만 붙여요(이 파일 주소의 ?v= 를 그대로). */
function ensureCss() {
  if (cssReady) return cssReady;
  let link = document.getElementById(CSS_ID);
  if (link && link.sheet) return (cssReady = Promise.resolve());
  if (!link) {
    const search = new URL(import.meta.url).search;
    link = document.createElement('link');
    link.id = CSS_ID;
    link.rel = 'stylesheet';
    link.href = new URL(`../../css/entry.css${search}`, import.meta.url).href;
    document.head.append(link);
  }
  cssReady = new Promise((resolve) => {
    link.addEventListener('load', resolve, { once: true });
    link.addEventListener('error', resolve, { once: true });
  });
  return cssReady;
}

// 공연 상세 화면이 이 파일을 불러올 때 미리 붙여 둬요([예매하기]를 누를 즈음엔 다 받아져 있게)
if (typeof document !== 'undefined') ensureCss();

const clamp01 = (x) => Math.min(1, Math.max(0, x));

/** ms(흉내 시간) 기다려요. 끝나면 true, signal 이 끊기면 바로 false. */
function wait(ms, signal) {
  return new Promise((resolve) => {
    if (signal && signal.aborted) {
      resolve(false);
      return;
    }
    const onAbort = () => {
      clearTimeout(id);
      resolve(false);
    };
    const id = setTimeout(() => {
      if (signal) signal.removeEventListener('abort', onAbort);
      resolve(true);
    }, clock.toReal(ms));
    if (signal) signal.addEventListener('abort', onAbort, { once: true });
  });
}

/** 지금 상태가 화면에 한 번 그려진 다음 프레임까지 기다려요(rAF 두 번). 배치를 억지로 다시 재지 않아요(싼 폰 끊김).
 *  화면이 숨어 있으면(그림이 안 그려져요) 바로 가요. 혹시 rAF 가 끝내 안 오면 1초(실제 시간) 뒤 그냥 가요. */
function nextPaint() {
  return new Promise((resolve) => {
    if (typeof document !== 'undefined' && document.hidden) {
      resolve();
      return;
    }
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      clearTimeout(id);
      resolve();
    };
    const id = setTimeout(finish, 1000);
    requestAnimationFrame(() => requestAnimationFrame(finish));
  });
}

function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
}

/** 공연 글자 로고(그림 파일 없이 글자로만). */
function logo() {
  const box = el('div', 'en-logo');
  box.setAttribute('role', 'img');
  box.setAttribute('aria-label', `2027 아이돌 컨텐츠 갤러리 콘서트 [${D_NAME}] 인 대전`);
  box.append(el('span', 'en-logo-top', '2027 아이돌 컨텐츠 갤러리 콘서트'), el('span', 'en-logo-main', D_NAME), el('span', 'en-logo-sub', '인 대전'));
  for (const c of box.children) c.setAttribute('aria-hidden', 'true');
  return box;
}

/** ① 이동 화면. */
function moveView() {
  const fill = el('i', 'en-fill');
  const track = el('div', 'en-track');
  track.setAttribute('aria-hidden', 'true');
  track.append(fill);
  const view = el('div', 'en-move');
  view.dataset.test = 'entry-move';
  view.append(
    logo(),
    track,
    el('p', 'en-move-title', '티켓 예매를 위해 이동 중입니다'),
    el('p', 'en-move-desc', '잠시만 기다리시면 티켓 예매 페이지로 이동합니다.\n대기자가 많을 경우 대기열로 진입하게 됩니다.'),
  );
  return { view, fill };
}

/** ② 불러오기 화면. onQuit 이 있으면 위 띠에 '나가기'. */
function loadView(onQuit) {
  const view = el('div', 'en-load');
  view.dataset.test = 'entry-load';
  const bar = el('div', 'bar en-bar');
  if (typeof onQuit === 'function') {
    const quit = el('button', 'bar-quit', '나가기');
    quit.type = 'button';
    quit.dataset.test = 'entry-quit';
    quit.addEventListener('click', () => onQuit(), { once: true });
    bar.append(quit);
  }
  const spin = el('div', 'en-spinner');
  spin.setAttribute('aria-hidden', 'true');
  for (let i = 0; i < 8; i++) spin.append(el('i'));
  const body = el('div', 'en-load-body');
  body.setAttribute('role', 'status');
  body.append(spin, el('p', 'en-load-title', '예매 화면을 불러오는 중입니다.'), el('p', 'en-load-accent', '조금만 기다려주세요.'));
  view.append(bar, body);
  return view;
}

/** 막대를 p(0~1)까지 ms(흉내 시간) 동안 채워요. */
function fillTo(fill, p, ms) {
  fill.style.transitionDuration = `${Math.round(clock.toReal(ms))}ms`;
  fill.style.transform = `scaleX(${clamp01(p)})`;
}

export async function runEntryTransition(root, opts = {}) {
  const { signal = null, onQuit = null, keep = true } = opts;
  const aMs = Math.max(0, Number(opts.aMs) || 0);
  const bMs = Math.max(0, Number(opts.bMs) || 0);
  let stallMs = Math.max(0, Number(opts.stallMs) || 0);
  const hasStall = opts.stallAt != null && Number.isFinite(Number(opts.stallAt)) && stallMs > 0;
  stallMs = hasStall ? Math.min(stallMs, aMs * 0.9) : 0;
  const stallAt = hasStall ? Math.min(0.95, Math.max(0.05, Number(opts.stallAt))) : null;
  if (!root || (signal && signal.aborted)) return false;

  // 글꼴·색이 안 붙은 채로 비치지 않게(보통은 이미 받아져 있어요). 너무 늦으면 그냥 가요.
  await Promise.race([ensureCss(), new Promise((r) => setTimeout(r, 1200))]);
  if (signal && signal.aborted) return false;

  const cover = el('div', 'en-cover');
  cover.dataset.test = 'entry';
  const move = moveView();
  cover.append(move.view);
  root.append(cover);
  const drop = () => cover.remove();
  if (signal) signal.addEventListener('abort', drop, { once: true });
  const stop = () => {
    drop();
    return false;
  };

  // ① 이동 화면 — 0% 막대가 한 번 그려진 다음 프레임부터 차기 시작해요(처음 0% 가 보이게)
  cover.dataset.step = 'move';
  await nextPaint();
  if (signal && signal.aborted) return stop();
  const run = Math.max(0, aMs - stallMs);
  if (hasStall) {
    const t1 = run * stallAt;
    fillTo(move.fill, stallAt, t1);
    if (!(await wait(t1, signal))) return stop();
    cover.dataset.stall = '1';
    if (!(await wait(stallMs, signal))) return stop();
    delete cover.dataset.stall;
    const t2 = run - t1;
    fillTo(move.fill, 1, t2);
    if (!(await wait(t2, signal))) return stop();
  } else {
    fillTo(move.fill, 1, run);
    if (!(await wait(run, signal))) return stop();
  }

  // ② 불러오기 화면
  cover.dataset.step = 'load';
  cover.replaceChildren(loadView(onQuit));
  if (!(await wait(bMs, signal))) return stop();

  if (signal) signal.removeEventListener('abort', drop);
  if (keep === false) drop();
  else cover.dataset.step = 'done';
  return true;
}

/** 남아 있는 진입 화면 덮개를 지워요(끝난 뒤 다른 화면으로 못 갔을 때 등). root 를 안 주면 문서 전체에서. */
export function clearEntry(root = document) {
  for (const n of root.querySelectorAll('.en-cover')) n.remove();
}

export function entryDurations(rng, lag = false) {
  const next = typeof rng === 'function' ? rng : rng && typeof rng.next === 'function' ? () => rng.next() : Math.random;
  const pick = (lo, hi) => Math.round(lo + (hi - lo) * clamp01(Number(next()) || 0));
  if (!lag) return { aMs: pick(1000, 3000), stallAt: null, stallMs: 0, bMs: pick(500, 2000) };
  const aMs = pick(3000, 7000);
  const stallMs = pick(1500, Math.min(4000, aMs - 1000));
  const stallAt = Math.round((0.35 + 0.45 * clamp01(Number(next()) || 0)) * 100) / 100;
  return { aMs, stallAt, stallMs, bMs: pick(2000, 5000) };
}
