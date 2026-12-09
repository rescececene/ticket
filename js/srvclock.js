// 서버 시간 띠 — 오픈 대기 화면(공연 상세 · 반응속도 연습도 같은 화면) 맨 위 검은 띠에 '서버 시간 HH:MM:SS.mmm'(밀리초까지 다)과 [크게].
// (12-09 사용자: "서버시간은 다 보여주고" · 고른 모양 = 맨 위 띠 · 12-09 밤 "실전 모드 들어가면 상단에 떠야지" → 처음 화면에서 빼고 오픈 대기 화면으로)
//
// 어떻게 맞추나
//   순위 서버가 5분에 한 번 예매처 서버에 시각을 몇 번 나눠 물어 밀리초까지 맞춰 둬요(off = 예매처 시각 − 순위 서버 시계, err = ± ms).
//   이 폰은 순위 서버 GET {API}/time 을 5번 차례로 불러, 왕복이 가장 짧은 표본으로 폰 → 순위 서버 차이(offB)를 재요.
//     offB = 서버 now − (보낸 때 + 받은 때) / 2
//   보이는 시각 = 벽시계 + offB + off,  오차 = 왕복 / 2 + err
//   벽시계는 performance.now() 기준이에요(기기 시계가 조금 튀어도 숫자가 흔들리지 않게).
//   60초마다, 그리고 화면이 다시 보일 때(visibilitychange · pageshow) 다시 맞춰요(숨어 있을 땐 안 불러요).
//   폰이 잠들었다 깨면 performance.now() 가 잠든 만큼 멈춰 있을 수 있어요 → 숨었다 보일 때 기기 시계와 1초 넘게 어긋나 있으면
//   그만큼 기기 시계를 믿어 바로 고치고(다시 맞추는 동안 틀린 시각이 안 보이게), 보이는 채로 기기 시계만 튀면 숫자는 그대로 둬요.
//   연습 시계(js/clock.js · ?fast)와는 상관없어요 — 진짜 시각만 써요.
//
// 쓰는 법
//   import { mountServerClock } from '../srvclock.js';
//   const sc = mountServerClock(div);   // div 안에 띠를 그리고 맞추기 · 흘러가기를 시작해요 → { destroy, resync, snapshot }
//   sc.destroy();                       // 화면이 내려갈 때(요청 끊기 · 큰 시계 덮개 지우기 · 화면 켜 두기 풀기)
//                                       //   띠가 문서에서 빠지면(화면이 #screen 을 비움) 스스로도 멈춰요
//   opts.api          순위 서버 주소. 안 주면 js/netprobe.js pingUrl 과 같은 규칙이에요
//                     (공개 사이트 = 진짜 서버 · 시험 주소 값이 붙은 공개 주소 = 꺼짐 · 로컬 미리보기는 ?api= 가 없으면 꺼짐 → 바깥 요청 0).
//                     '' 이면 꺼짐(조용한 상태 '로컬 미리보기 · 서버 시간 없음').
//   opts.safeTop      true | false | 'auto'(기본). 띠가 페이지 맨 위에 있으면 아이폰 위 안전 영역(safe-area-inset-top)만큼 띄워요.
//                     처음 화면처럼 검은 위 띠(.bar) 아래에 붙이면 'auto' 가 알아서 안 띄워요.
//   opts.syncEveryMs  다시 맞추는 간격(기본 60000 — 시험용)
//   opts.fetchImpl    fetch 대신 쓸 함수(시험용)
//   sc.resync()       지금 다시 맞추기 → Promise
//   sc.snapshot()     { state: 'off'|'sync'|'ok'|'fail', shown(보이는 시각 ms | null), offB, off, err, diff(보이는 시각 − 기기 시계) }
//
// 서버 약속: GET {API}/time → 200 {ok:true, now, off, err, at} | {ok:false, now, off:0, err:null}
//   ok:false 거나 통신이 안 되면 '서버 시간을 못 받았어요 [다시]'. 한 번 맞춘 뒤에 다시 맞추기가 실패하면 앞의 값을 그대로 써요.
//
// 시험용 순수 함수: pickSample · offsetOf · fmtClock · fmtDate · diffText · errText · apiFrom
// 꾸밈은 이 파일 안 <style id="sc-css"> 한 번(이름은 sc- 로 시작). 쿠키 · 보낸 페이지 주소(referrer)는 보내지 않아요.
// 숫자는 매 프레임(밀리초 글자가 바뀔 때만) 바꿔요. 숫자 칸 · 큰 시계 덮개는 따로 그려요(will-change) — 바로 아래 포스터 그림
// (open.js bloom: 무거운 SVG 필터)을 숫자가 바뀔 때마다 다시 그리지 않게.

import { pingUrl } from './netprobe.js';

const TIME_PATH = '/time';
const SAMPLE_COUNT = 5;
// 12-09 밤: 2.5초 → 4.5초 — 순위 서버는 Worker 마다 처음 한 번 예매처 시각을 재느라 2~2.5초 걸려요(폰 통신이 느리면 그보다 길어서 다 끊겼어요)
const REQ_TIMEOUT_MS = 4500; // 한 번 부를 때 이만큼 답이 없으면 끊어요
// 12-09 밤: 최근에 맞춘 값을 다른 띠(다음 화면 · 반응속도 연습 다음 회차)도 같이 써요 — 회차마다 5번씩 새로 불러 한 묶음에 50번 넘게 나갔어요(순위 서버 하루 10만 번 한도).
//   맞춘 값 = '예매처 시각 − 기기 시계(Date.now())'라 띠마다 따로 재지 않아도 돼요. 이 나이 안이면 다시 안 불러요.
const SHARED_FRESH_MS = 2 * 60 * 1000;
/** 마지막으로 맞춘 값(모듈 하나 — 같은 페이지의 모든 띠가 같이 써요): { dev(예매처 시각 − Date.now() 의 순위 서버 쪽 몫 = offB − syncSkew), off, err, at(Date.now()) } */
let shared = null;
const SYNC_EVERY_MS = 60 * 1000;
const VIS_GAP_MS = 3000; // 화면이 다시 보여도 맞춘 지 이만큼 안 됐으면 또 부르지 않아요(탭을 빨리 넘길 때 요청 아끼기)
const JUMP_MS = 1000; // 기기 시계와 벽시계가 이만큼 넘게 어긋나면 '튐'으로 봐요
const DIFF_EVERY_MS = 1000; // '내 폰보다 …' 글은 1초에 한 번만 다시 계산해요(경계에서 깜빡이지 않게)
const KST_MS = 9 * 3600 * 1000; // 한국 시간(서머타임 없음)
const DAY_MS = 24 * 3600 * 1000;
const DOW = '일월화수목금토';
const DASH_HMS = '--:--:--';
const DASH_MS = '.---';

const fin = (v) => typeof v === 'number' && Number.isFinite(v);
const pad = (n, w = 2) => String(n).padStart(w, '0');

// ── 시험용 순수 함수 ─────────────────────────────────────────

/** 순위 서버 주소 | ''(꺼짐) — netprobe.js pingUrl 과 같은 규칙(그 주소에서 /ping 만 뺀 것). */
export function apiFrom(loc) {
  try {
    const p = pingUrl(loc);
    return p ? p.replace(/\/ping$/, '') : '';
  } catch {
    return '';
  }
}

/** 표본 [{ t0(보낸 때), t1(받은 때), now(서버 시각) … }] 가운데 왕복(t1 − t0)이 가장 짧은 것 | null. 같으면 앞의 것. */
export function pickSample(samples) {
  if (!Array.isArray(samples)) return null;
  let best = null;
  for (const s of samples) {
    if (!s || s.ok === false || !fin(s.t0) || !fin(s.t1) || !fin(s.now) || s.t1 < s.t0) continue;
    if (!best || s.t1 - s.t0 < best.t1 - best.t0) best = s;
  }
  return best;
}

/** 폰 → 순위 서버 차이(ms): 서버 now − (보낸 때 + 받은 때) / 2. 표본이 이상하면 null. */
export function offsetOf(sample) {
  if (!sample || !fin(sample.t0) || !fin(sample.t1) || !fin(sample.now)) return null;
  return sample.now - (sample.t0 + sample.t1) / 2;
}

function kst(ms) {
  return Math.floor(ms) + KST_MS;
}

/** 시각(ms) → 한국 시간 'HH:MM:SS.mmm'(밀리초 세 자리, 버림). 기기 시간대와 상관없어요. 숫자가 아니면 '--:--:--.---'. */
export function fmtClock(ms) {
  if (!fin(ms)) return DASH_HMS + DASH_MS;
  const d = ((kst(ms) % DAY_MS) + DAY_MS) % DAY_MS;
  const h = Math.floor(d / 3600000);
  const m = Math.floor(d / 60000) % 60;
  const s = Math.floor(d / 1000) % 60;
  return `${pad(h)}:${pad(m)}:${pad(s)}.${pad(d % 1000, 3)}`;
}

/** 시각(ms) → 한국 날짜 '12월 9일(수)'. 숫자가 아니면 ''. */
export function fmtDate(ms) {
  if (!fin(ms)) return '';
  const t = new Date(kst(ms));
  return `${t.getUTCMonth() + 1}월 ${t.getUTCDate()}일(${DOW[t.getUTCDay()]})`;
}

const secText = (cs) => `${Math.floor(cs / 100)}.${pad(cs % 100)}초`;

/** 보이는 시각 − 기기 시계(ms) → '내 폰보다 0.31초 빠름' · '… 느림' · 0.005초 안이면 '내 폰과 같아요'. 숫자가 아니면 ''. */
export function diffText(ms) {
  if (!fin(ms)) return '';
  const cs = Math.round(Math.abs(ms) / 10); // 0.01초 단위로 반올림
  if (cs === 0) return '내 폰과 같아요';
  return `내 폰보다 ${secText(cs)} ${ms > 0 ? '빠름' : '느림'}`;
}

/** 오차(ms) → '±0.03초'(0.01초 단위로 올림, 가장 작게 ±0.01초). 숫자가 아니면 ''. */
export function errText(ms) {
  if (!fin(ms) || ms < 0) return '';
  return `±${secText(Math.max(1, Math.ceil(ms / 10 - 1e-9)))}`;
}

// ── 꾸밈(한 번만) ───────────────────────────────────────────
const CSS_ID = 'sc-css';
const NUM_FONT = '-apple-system, BlinkMacSystemFont, "SF Pro Display", "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';
const CSS = `
.sc-strip{--sc-top:0px;display:block;box-sizing:border-box;width:100%;padding:calc(7px + var(--sc-top)) 10px 9px 16px;background:#111;color:#fff;
  font-family:var(--font,-apple-system,BlinkMacSystemFont,"Apple SD Gothic Neo","Malgun Gothic",sans-serif);line-height:1.2;
  -webkit-text-size-adjust:100%;text-size-adjust:100%;-webkit-user-select:none;user-select:none}
.sc-strip.sc-safe{--sc-top:env(safe-area-inset-top,0px)}
.sc-row{display:flex;align-items:center;gap:10px;min-height:40px}
.sc-label{flex:none;font-size:14px;font-weight:600;color:#a9aab1;letter-spacing:-0.01em;white-space:nowrap}
.sc-time{flex:1 1 auto;min-width:0;overflow:hidden;font-family:${NUM_FONT};font-size:clamp(22px,7.2vw,28px);font-weight:700;
  font-variant-numeric:tabular-nums;font-feature-settings:"tnum" 1;letter-spacing:0;white-space:nowrap;color:#fff;will-change:transform}
.sc-strip:not([data-state="ok"]) .sc-time{color:#55565c}
.sc-btn{flex:none;position:relative;display:inline-flex;align-items:center;justify-content:center;height:32px;margin:0;padding:0 13px;
  border:1px solid #47474e;border-radius:999px;background:transparent;color:#fff;font:inherit;font-size:14px;font-weight:600;
  letter-spacing:-0.01em;white-space:nowrap;cursor:pointer;-webkit-tap-highlight-color:transparent;touch-action:manipulation}
.sc-btn::after{content:"";position:absolute;inset:-7px -5px}
.sc-btn:active{background:#26262b}
.sc-btn:disabled{opacity:.35;cursor:default}
.sc-btn[hidden]{display:none}
.sc-sub{display:flex;align-items:center;gap:8px;height:26px;margin-top:1px;font-size:14px;color:#9b9ca3;letter-spacing:-0.01em;
  font-variant-numeric:tabular-nums;white-space:nowrap;overflow:hidden}
.sc-note{overflow:hidden;text-overflow:ellipsis}
.sc-strip[data-state="fail"] .sc-note{color:#d6d7db}
.sc-sub .sc-btn{height:26px;padding:0 11px;font-size:13px}
.sc-big{position:fixed;inset:0;z-index:1000;display:flex;flex-direction:column;align-items:center;justify-content:center;box-sizing:border-box;
  padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px);
  background:#000;color:#fff;text-align:center;touch-action:none;overscroll-behavior:contain;will-change:transform;
  font-family:var(--font,-apple-system,BlinkMacSystemFont,"Apple SD Gothic Neo","Malgun Gothic",sans-serif);
  -webkit-text-size-adjust:100%;text-size-adjust:100%;-webkit-user-select:none;user-select:none}
.sc-big p{margin:0}
.sc-big-label{font-size:16px;font-weight:600;color:#8e8f96;letter-spacing:-0.01em}
.sc-big-date{margin-top:8px!important;font-size:20px;font-weight:600;color:#d0d1d6;letter-spacing:-0.01em}
.sc-big-time{margin:14px 0 16px!important;font-family:${NUM_FONT};font-size:min(16.5vw,24vh,150px);font-weight:700;line-height:1;
  font-variant-numeric:tabular-nums;font-feature-settings:"tnum" 1;letter-spacing:-0.01em;white-space:nowrap}
.sc-big-ms{font-size:.6em;color:#d0d1d6}
.sc-big-sub{font-size:15px;color:#9b9ca3;letter-spacing:-0.01em;font-variant-numeric:tabular-nums}
.sc-big .sc-close{position:absolute;left:50%;bottom:calc(26px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);
  min-width:168px;height:52px;padding:0 24px;border:1px solid #3c3c42;border-radius:999px;background:#1b1b1f;color:#fff;
  font:inherit;font-size:17px;font-weight:600;cursor:pointer;-webkit-tap-highlight-color:transparent;touch-action:manipulation}
.sc-big .sc-close:active{background:#2a2a30}
`;

function ensureCss() {
  try {
    if (document.getElementById(CSS_ID)) return;
    const st = document.createElement('style');
    st.id = CSS_ID;
    st.textContent = CSS;
    (document.head || document.documentElement).append(st);
  } catch {
    /* 꾸밈이 없어도 시계는 돌아요 */
  }
}

function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
}

/** 글자가 바뀔 때만 바꿔요(매 프레임 같은 글자를 다시 쓰지 않게). */
function put(node, v) {
  if (node && node.__sc !== v) {
    node.__sc = v;
    node.textContent = v;
  }
}

function isLocalHost() {
  try {
    return /^(localhost|127\.0\.0\.1|\[::1\]|::1)$/i.test(location.hostname);
  } catch {
    return false;
  }
}

// ── 띠 ──────────────────────────────────────────────────────

/** container 안에 서버 시간 띠를 그리고 맞추기 · 흘러가기를 시작해요. 맨 위 설명을 봐요. → { destroy, resync, snapshot } */
export function mountServerClock(container, opts = {}) {
  const o = opts && typeof opts === 'object' ? opts : {};
  const none = { destroy() {}, resync: () => Promise.resolve(), snapshot: () => ({ state: 'none', shown: null }) };
  if (!container || typeof document === 'undefined' || typeof container.append !== 'function') return none;
  ensureCss();

  const api =
    o.api != null ? String(o.api).trim().replace(/\/+$/, '') : apiFrom(typeof location !== 'undefined' ? location : null);
  const fetchImpl = typeof o.fetchImpl === 'function' ? o.fetchImpl : typeof fetch === 'function' ? (u, i) => fetch(u, i) : null;
  const every = fin(o.syncEveryMs) && o.syncEveryMs >= 200 ? o.syncEveryMs : SYNC_EVERY_MS;
  const raf = typeof requestAnimationFrame === 'function' ? requestAnimationFrame : (f) => setTimeout(() => f(), 16);
  const caf = typeof cancelAnimationFrame === 'function' ? cancelAnimationFrame : clearTimeout;

  // performance.now() 기준 벽시계(기기 시계가 바뀌어도 이건 고르게 흘러요)
  const mono = () => (typeof performance !== 'undefined' && typeof performance.now === 'function' ? performance.now() : Date.now());
  const base = Date.now() - mono();
  const wall = () => base + mono();

  // ── 화면 조각 ──
  const root = el('div', 'sc-strip');
  root.dataset.test = 'srvclock';
  const label = el('span', 'sc-label', '서버 시간');
  const time = el('span', 'sc-time');
  time.dataset.test = 'srvclock-time';
  time.setAttribute('role', 'timer');
  time.setAttribute('aria-live', 'off');
  const hms = el('span', 'sc-hms');
  const msp = el('span', 'sc-ms');
  time.append(hms, msp);
  const bigBtn = el('button', 'sc-btn sc-big-btn', '크게');
  bigBtn.type = 'button';
  bigBtn.dataset.test = 'srvclock-big';
  bigBtn.setAttribute('aria-label', '서버 시간 크게 보기');
  const row = el('div', 'sc-row');
  row.append(label, time, bigBtn);
  const note = el('span', 'sc-note');
  note.dataset.test = 'srvclock-note';
  const retry = el('button', 'sc-btn sc-retry', '다시');
  retry.type = 'button';
  retry.dataset.test = 'srvclock-retry';
  retry.hidden = true;
  const sub = el('div', 'sc-sub');
  sub.dataset.test = 'srvclock-sub';
  sub.append(note, retry);
  root.append(row, sub);
  container.append(root);

  // ── 상태 ──
  let state = 'sync';
  let offB = null; // 폰(벽시계) → 순위 서버(ms)
  let off = 0; // 예매처 → 순위 서버 차이(서버가 잰 값)
  let err = null; // 보이는 시각의 ± ms
  let syncSkew = 0; // 맞춘 때의 (기기 시계 − 벽시계)
  let hiddenSince = false; // 맞춘 뒤 화면이 숨은 적이 있나(잠들었다 깸을 가려요)
  let stale = false; // 튐을 고친 뒤 다시 맞추는 중
  let syncing = null; // 진행 중인 맞추기 Promise
  let lastSyncStart = -Infinity; // 벽시계
  let gen = 0;
  let current = null; // 진행 중인 요청의 AbortController
  let timer = 0;
  let frameId = 0;
  let destroyed = false;
  let seenConnected = false;
  let diffAt = -Infinity;
  let diffMs = null;
  let topChecks = 0;
  // 큰 시계
  let big = null; // { root, hms, ms, date, sub, close }
  let wake = null; // 화면 켜 두기(Wake Lock)

  const shownNow = () => (offB == null ? null : wall() + offB + off);

  function setNote(text, withRetry) {
    put(note, text);
    retry.hidden = !withRetry;
  }

  function subText(now) {
    if (stale) return '시계를 다시 맞추는 중…';
    if (diffMs == null || now - diffAt >= DIFF_EVERY_MS) {
      const s = shownNow();
      diffMs = s == null ? null : s - Date.now();
      diffAt = now;
    }
    const parts = [diffText(diffMs), errText(err)].filter(Boolean);
    return parts.join(' · ');
  }

  function setState(s) {
    state = s;
    root.dataset.state = s;
    bigBtn.hidden = s === 'off';
    bigBtn.disabled = s !== 'ok';
    if (s === 'off') setNote(isLocalHost() ? '로컬 미리보기 · 서버 시간 없음' : '시험 주소 · 서버 시간 없음', false);
    else if (s === 'sync') setNote('서버 시간을 맞추는 중…', false);
    else if (s === 'fail') setNote('서버 시간을 못 받았어요', true);
    else diffAt = -Infinity;
    paint();
    if (s === 'ok') loop();
  }

  /** 기기 시계와 벽시계가 1초 넘게 어긋났나 보고 고쳐요. 숨었다 보인 뒤면(잠듦) 기기 시계를 믿고, 보이는 채면 숫자는 그대로. */
  function checkJump() {
    if (offB == null) return;
    const d = Date.now() - wall() - syncSkew;
    if (!(Math.abs(d) > JUMP_MS)) return;
    if (hiddenSince) {
      offB += d; // 잠든 동안 performance.now() 가 멈춰 있던 만큼 — 다시 맞출 때까지 기기 시계로 이어 가요
      stale = true;
    }
    syncSkew += d;
    diffAt = -Infinity;
    sync(true);
  }

  function paint() {
    if (destroyed) return;
    const now = wall();
    if (state === 'ok') checkJump();
    const shown = state === 'ok' ? shownNow() : null;
    let h = DASH_HMS;
    let m = DASH_MS;
    if (shown != null) {
      const t = fmtClock(shown);
      h = t.slice(0, 8);
      m = t.slice(8);
    }
    put(hms, h);
    put(msp, m);
    if (state === 'ok') put(note, subText(now));
    if (big) {
      put(big.hms, h);
      put(big.ms, m);
      put(big.date, shown == null ? '' : fmtDate(shown));
      put(big.sub, state === 'ok' ? subText(now) : note.textContent || '');
    }
  }

  /** 띠가 문서에 붙은 적이 있는데 지금은 빠졌으면(화면이 #screen 을 비움) 스스로 멈추고 false. */
  function alive() {
    if (destroyed) return false;
    if (root.isConnected) seenConnected = true;
    else if (seenConnected) {
      destroy();
      return false;
    }
    return true;
  }

  function frame() {
    frameId = 0;
    if (!alive()) return;
    paint();
    if (state === 'ok') frameId = raf(frame);
  }

  function loop() {
    if (!frameId && !destroyed) frameId = raf(frame);
  }

  // ── 맞추기 ──
  async function once(i) {
    let ac = null;
    try {
      ac = typeof AbortController === 'function' ? new AbortController() : null;
    } catch {
      ac = null;
    }
    current = ac;
    const tm = ac ? setTimeout(() => ac.abort(), REQ_TIMEOUT_MS) : 0;
    try {
      const init = { method: 'GET', cache: 'no-store', mode: 'cors', credentials: 'omit', referrerPolicy: 'no-referrer' };
      if (ac) init.signal = ac.signal;
      const url = `${api}${TIME_PATH}?t=${Date.now().toString(36)}${i}`;
      const t0 = wall();
      const res = await fetchImpl(url, init);
      const t1 = wall(); // 답 머리가 온 때(본문 읽는 시간은 안 쳐요)
      if (!res || !res.ok) return null;
      const d = await res.json();
      if (!d || typeof d !== 'object') return null;
      if (d.ok !== true) return { ok: false };
      // 이상한 값(초 단위 · 엉뚱한 해)은 안 믿어요
      if (!fin(d.now) || d.now < 1.5e12 || d.now > 4.1e12 || !fin(d.off) || Math.abs(d.off) > 3600 * 1000) return null;
      const e = fin(d.err) && d.err >= 0 ? Math.min(d.err, 60000) : 0;
      return { ok: true, t0, t1, now: d.now, off: d.off, err: e, at: fin(d.at) ? d.at : null };
    } catch {
      return null; // 통신 오류 · 시간 초과 · CORS 막힘 · JSON 아님
    } finally {
      if (tm) clearTimeout(tm);
      if (current === ac) current = null;
    }
  }

  function schedule() {
    clearTimeout(timer);
    if (destroyed || !api) return;
    timer = setTimeout(() => {
      timer = 0;
      if (!alive()) return;
      if (typeof document !== 'undefined' && document.hidden) schedule(); // 숨어 있으면 안 불러요(보일 때 맞춰요)
      else sync(true);
    }, every);
  }

  /** 5번 차례로 불러 맞춰요. force 가 아니면 맞춘 지 3초 안엔 다시 안 불러요. */
  function sync(force = false) {
    if (destroyed || !api || !fetchImpl) return Promise.resolve();
    if (syncing) return syncing;
    if (!force && wall() - lastSyncStart < VIS_GAP_MS) return Promise.resolve();
    lastSyncStart = wall();
    const my = ++gen;
    if (state !== 'ok') setState('sync');
    syncing = (async () => {
      const samples = [];
      for (let i = 0; i < SAMPLE_COUNT; i++) {
        if (destroyed || my !== gen) return;
        const s = await once(i);
        if (s && s.ok) samples.push(s);
      }
      if (destroyed || my !== gen) return;
      const best = pickSample(samples);
      if (best) {
        offB = offsetOf(best);
        off = best.off;
        err = (best.t1 - best.t0) / 2 + best.err;
        syncSkew = Date.now() - wall();
        shared = { dev: offB - syncSkew, off, err, at: Date.now() }; // 다음 띠가 같이 써요(SHARED_FRESH_MS 안)
        hiddenSince = typeof document !== 'undefined' && document.hidden;
        stale = false;
        diffAt = -Infinity;
        if (state !== 'ok') setState('ok');
      } else if (state !== 'ok') {
        setState('fail');
      } else if (stale) {
        stale = false; // 다시 맞추기는 실패 — 기기 시계로 이어 간 값을 그대로 써요
        diffAt = -Infinity;
      }
    })()
      .catch(() => {})
      .finally(() => {
        if (my === gen) syncing = null;
        if (!destroyed && my === gen) schedule();
      });
    return syncing;
  }

  // ── 큰 시계 ──
  async function lockOn() {
    try {
      if (!big || wake || document.visibilityState !== 'visible') return;
      const wl = typeof navigator !== 'undefined' ? navigator.wakeLock : null;
      if (!wl || typeof wl.request !== 'function') return;
      const s = await wl.request('screen');
      if (!big || destroyed || wake) {
        Promise.resolve(s && s.release && s.release()).catch(() => {});
        return;
      }
      wake = s;
      if (s && typeof s.addEventListener === 'function') {
        s.addEventListener('release', () => {
          if (wake === s) wake = null;
        });
      }
    } catch {
      /* 화면 켜 두기가 안 되는 폰 — 조용히 넘어가요 */
    }
  }

  function lockOff() {
    const s = wake;
    wake = null;
    try {
      if (s && typeof s.release === 'function') Promise.resolve(s.release()).catch(() => {});
    } catch {
      /* 괜찮아요 */
    }
  }

  function onKey(e) {
    if (big && (e.key === 'Escape' || e.key === 'Esc')) {
      e.preventDefault();
      closeBig();
    }
  }

  function openBig() {
    if (big || destroyed || state !== 'ok') return;
    const wrap = el('div', 'sc-big');
    wrap.dataset.test = 'srvclock-bigview';
    wrap.setAttribute('role', 'dialog');
    wrap.setAttribute('aria-modal', 'true');
    wrap.setAttribute('aria-label', '서버 시간 크게 보기');
    const lb = el('p', 'sc-big-label', '서버 시간');
    const date = el('p', 'sc-big-date');
    date.dataset.test = 'srvclock-big-date';
    const t = el('p', 'sc-big-time');
    t.dataset.test = 'srvclock-big-time';
    t.setAttribute('role', 'timer');
    t.setAttribute('aria-live', 'off');
    const h = el('span', 'sc-big-hms');
    const m = el('span', 'sc-big-ms');
    t.append(h, m);
    const s = el('p', 'sc-big-sub');
    s.dataset.test = 'srvclock-big-sub';
    const close = el('button', 'sc-close', '닫기');
    close.type = 'button';
    close.dataset.test = 'srvclock-close';
    close.addEventListener('click', closeBig);
    wrap.append(lb, date, t, s, close);
    big = { root: wrap, hms: h, ms: m, date, sub: s, close };
    document.body.append(wrap);
    document.addEventListener('keydown', onKey);
    paint();
    loop();
    try {
      close.focus({ preventScroll: true });
    } catch {
      /* 괜찮아요 */
    }
    lockOn();
  }

  function closeBig() {
    if (!big) return;
    const b = big;
    big = null;
    document.removeEventListener('keydown', onKey);
    lockOff();
    b.root.remove();
    try {
      if (bigBtn.isConnected) bigBtn.focus({ preventScroll: true });
    } catch {
      /* 괜찮아요 */
    }
  }

  // ── 이벤트 ──
  function onVis() {
    if (destroyed) return;
    if (document.hidden) {
      hiddenSince = true;
      return;
    }
    if (state === 'ok') checkJump(); // 깨어난 바로 그 프레임부터 바른 시각이 보이게
    if (big) lockOn(); // 숨으면 화면 켜 두기가 풀려요 → 다시
    paint();
    loop();
    sync(false);
  }

  function onShow(e) {
    if (e && e.persisted) {
      hiddenSince = true; // 뒤로 가기 캐시에서 돌아왔어요(그동안 멈춰 있었어요)
      onVis();
    }
  }

  function onHide() {
    hiddenSince = true;
  }

  function destroy() {
    if (destroyed) return;
    destroyed = true;
    gen += 1;
    if (frameId) caf(frameId);
    frameId = 0;
    clearTimeout(timer);
    try {
      if (current) current.abort();
    } catch {
      /* 괜찮아요 */
    }
    document.removeEventListener('visibilitychange', onVis);
    if (typeof window !== 'undefined') {
      window.removeEventListener('pageshow', onShow);
      window.removeEventListener('pagehide', onHide);
    }
    closeBig();
    root.remove();
  }

  /** 띠가 페이지 맨 위에 있으면 아이폰 위 안전 영역만큼 띄워요('auto'). */
  function checkTop() {
    if (destroyed) return;
    const want = o.safeTop;
    if (want === true || want === false) {
      root.classList.toggle('sc-safe', want);
      return;
    }
    if (!root.isConnected) {
      if (++topChecks < 30) raf(checkTop);
      return;
    }
    seenConnected = true;
    try {
      const top = root.getBoundingClientRect().top + (window.scrollY || window.pageYOffset || 0);
      root.classList.toggle('sc-safe', top <= 1);
    } catch {
      /* 괜찮아요 */
    }
  }

  bigBtn.addEventListener('click', openBig);
  retry.addEventListener('click', () => sync(true));
  document.addEventListener('visibilitychange', onVis);
  if (typeof window !== 'undefined') {
    window.addEventListener('pageshow', onShow);
    window.addEventListener('pagehide', onHide);
  }
  checkTop();

  if (!api || !fetchImpl) setState('off');
  else if (shared && Date.now() - shared.at >= 0 && Date.now() - shared.at < Math.min(SHARED_FRESH_MS, every)) {
    // 방금(2분 안) 다른 띠가 맞춘 값이 있으면 그대로 써요 — 요청 0번. 다음 맞추기는 그 값이 맞춰진 때부터 every 뒤
    syncSkew = Date.now() - wall();
    offB = shared.dev + syncSkew;
    off = shared.off;
    err = shared.err;
    lastSyncStart = wall() - (Date.now() - shared.at);
    setState('ok');
    clearTimeout(timer);
    timer = setTimeout(() => {
      timer = 0;
      if (!alive()) return;
      if (typeof document !== 'undefined' && document.hidden) schedule();
      else sync(true);
    }, Math.max(1000, every - (Date.now() - shared.at)));
  } else {
    setState('sync');
    sync(true);
  }

  return {
    destroy,
    resync: () => sync(true),
    snapshot: () => {
      const shown = state === 'ok' ? shownNow() : null;
      return { state, shown, offB, off, err, diff: shown == null ? null : shown - Date.now(), stale, big: !!big };
    },
  };
}
