// 반응속도 기록판(12-09 사용자) — 실전 순위와 따로예요. 서버와 주고받기 + 기록판 그리기 + 이 기능의 모양(css)을 여기서 해요.
// 연습 화면(10번 누르기 · 결과)은 js/screens/react.js 예요.
//
// 서버 약속(순위 서버 ticket-board — 세 담당 공통)
//   POST {API}/react/finish {device, nick, times:[정수 ms 10개, 0~5000]}
//     → 200 {saved:true, avg_ms, best_ms, worst_ms, n:<전체 묶음 수>, pct:<상위 % 소수 한 자리>, board:{n, devices, top:[줄], me:줄|null}}
//     → 200 {saved:false, why:'pc'|'device'|'bad'|'limit'}   (bad = times 모양 틀림 · limit = 그 폰 하루 200묶음)
//   GET {API}/react/board?device=<토큰> → 200 {n, devices, top:[줄 최대 50], me:줄|null}   (일반예매 판 — REACT_SINCE 뒤에 낸 묶음만)
//   GET {API}/react/board?device=<토큰>&era=pre → 같은 모양   (선예매 판 — REACT_SINCE 전에 낸 묶음 · 얼어 있는 판)
//     12-10 23시 사용자 "반응속도 기록판은 안나눈거야?" → "아니야 0초에 바로열리는게아니니까 바꿔야해"
//     ([예매하기]가 정각 뒤 0~1초 무작위로 열리게 바뀌어서 옛 기록과 조건이 달라요 — docs/real-20261210.md 7번)
//     → 기록판 맨 위에 탭 [일반예매] [선예매]. 처음엔 늘 일반예매. 선예매 판은 처음 누를 때 한 번만 받아 이 판이 떠 있는 동안 기억하고, 보기만 해요(이름 바꾸기 없음).
//     /react/finish · /react/nick 답의 board · n · pct 는 일반예매 기준이에요.
//   줄 = {rank, nick, avg_ms, best_ms, worst_ms, me:boolean, badge:'admin'|null}
//        (폰마다 가장 좋은 평균 한 줄 · 평균 오름차순 · 같으면 먼저 낸 것)
//   POST {API}/react/nick {device, nick}   (12-09 사용자 "반응속도 기록판도 이름 작성되게") — 이 폰의 반응속도 기록 이름을 바꿔요
//     → 200 {saved:true, nick:<저장된 이름>, board:{n, devices, top:[줄], me:줄|null}}
//        (비속어 · 빈 이름은 거절하지 않고 '익명####' 으로 저장하고 saved:true — 답의 nick 을 그대로 보여 주고 'tp-nick' 에도 그 값)
//     → 200 {saved:false, why:'device'|'none'|'limit'}   (none = 이 폰 기록이 없음 · limit = 하루 20번 넘음)
// 서버 주소 · 기기 토큰 · 이름은 실전 순위(js/board.js)와 같은 것을 써요(API · RECORD · 'tp-device' · 'tp-nick').
// 로컬 미리보기(?api= 없음)는 아무 요청도 안 해요. 실패해도 예외를 던지지 않아요.
//
// 이름 바꾸기(renameBox): 실전 결과 화면의 [이름 바꾸기](js/board-view.js)와 같은 모양(bd-btn · bd-input — css/board.css) · 같은 말이에요.
//   결과 화면(react.js)은 '이름: ○○ [이름 바꾸기]' 한 줄, 기록판(mountReactBoard opts.onNick)은 내 줄 아래 [이름 바꾸기] 단추예요.
//   내 줄이 없으면(기록 없음) · onNick 이 없으면(로컬 미리보기 · PC) 단추가 없어요.
//
// 시험 계약(data-test): rboard · rboard-head · rboard-count · rboard-refresh · rboard-row(data-me="1|0", data-rank) ·
//   rboard-pin · rboard-empty · rboard-loading · rboard-error · rboard-retry · rboard-off · rboard-badge ·
//   탭: rx-era-gen(일반예매) · rx-era-pre(선예매) — 켜진 쪽이 aria-pressed="true". 기록판 [data-test="rboard"] 에 data-era="gen|pre"(선예매 탭 안도 같은 rboard-… 이름을 써요) ·
//   이름 바꾸기(접두사 = rboard | rx): {접두사}-nick(칸) · {접두사}-nick-name(이름 글 — 결과 화면만) · {접두사}-rename(단추) ·
//   {접두사}-nick-input · {접두사}-nick-save · {접두사}-nick-cancel · {접두사}-nick-hint(안내 · 오류) · {접두사}-nick-msg(바꾼 뒤 한 줄) · rboard-tools(내 줄 아래 단추 줄)

import { API, RECORD, ensureDevice, getNick, setNick, cleanNick, myBadge, NICK_MAX } from './board.js';
import { medalOf, TROPHY_SVG } from './board-view.js';
import { waitHuman } from './human.js';

export const ROUNDS = 10; // 한 묶음 = [예매하기] 10번
export const TIME_MAX = 5000; // 서버가 받는 한 회차 최대(ms)
const START_TIMEOUT = 5000; // 입장권 받기(12-10) — 이 안에 못 받으면 연습은 하되 기록은 안 남아요
const FINISH_TIMEOUT = 8000;
const BOARD_TIMEOUT = 8000;
const NICK_TIMEOUT = 8000;

// ── 숫자 글자 ───────────────────────────────────────────────
const n0 = (v) => Math.round(Number(v) || 0).toLocaleString('ko-KR');
const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/** 152 → '0.152' (초, 소수 셋째 자리) */
export function secText(ms) {
  const v = num(ms);
  return v == null ? '–' : (Math.max(0, Math.round(v)) / 1000).toFixed(3);
}

/** 152 → '0.152초' */
export function fmtSec(ms) {
  const v = num(ms);
  return v == null ? '–' : `${secText(v)}초`;
}

/** 서버 pct(상위 %) → '23.4%' (소수 한 자리) */
export function pctText(pct) {
  const v = num(pct);
  if (v == null) return '';
  return `${(Math.round(Math.min(100, Math.max(0, v)) * 10) / 10).toFixed(1)}%`;
}

/** '평균 상위 23.4% (지금까지 312번 중)' — 서버 답의 pct · n */
export function pctLine(pct, n) {
  const p = pctText(pct);
  if (!p) return '';
  const total = num(n);
  return total != null && total > 0 ? `평균 상위 ${p} (지금까지 ${n0(total)}번 중)` : `평균 상위 ${p}`;
}

/** 10번 기록 → { avg, best(가장 빠름), worst(가장 느림) } (ms 정수). 기록이 없으면 null. */
export function summarize(times) {
  const list = (Array.isArray(times) ? times : []).map(Number).filter((v) => Number.isFinite(v));
  if (!list.length) return null;
  const sum = list.reduce((a, b) => a + b, 0);
  return { avg: Math.round(sum / list.length), best: Math.min(...list), worst: Math.max(...list) };
}

/** 보낼 times 다듬기: 정수 ms, 0~5000. 10개가 아니면 null(보내지 않아요). */
export function cleanTimes(times) {
  if (!Array.isArray(times) || times.length !== ROUNDS) return null;
  const out = times.map((v) => Math.round(Number(v)));
  if (out.some((v) => !Number.isFinite(v))) return null;
  return out.map((v) => Math.min(TIME_MAX, Math.max(0, v)));
}

// ── 서버 답 다듬기 ───────────────────────────────────────────
const badgeOf = (v) => (v === 'admin' ? 'admin' : null);
const textOf = (v, max) => (typeof v === 'string' ? Array.from(v.replace(/\s+/g, ' ').trim()).slice(0, max).join('') : '');

function rowOf(r, i) {
  if (!r || typeof r !== 'object') return null;
  const avg = num(r.avg_ms);
  if (avg == null) return null;
  const rank = num(r.rank);
  return {
    rank: rank != null && rank >= 1 ? Math.round(rank) : i + 1,
    nick: textOf(r.nick, 20) || '익명',
    avg: Math.round(avg),
    best: num(r.best_ms),
    worst: num(r.worst_ms),
    me: r.me === true,
    badge: badgeOf(r.badge),
  };
}

/** 기록판 답 {n, devices, top, me} → 그리기 좋은 모양 | null(모양이 틀림) */
export function normBoard(d) {
  if (!d || typeof d !== 'object' || Array.isArray(d) || !Array.isArray(d.top)) return null;
  const top = d.top.slice(0, 50).map(rowOf).filter(Boolean);
  const me = d.me ? rowOf({ ...d.me, me: true }, top.length) : null;
  return { norm: true, n: Math.max(0, Math.round(num(d.n) ?? 0)), devices: Math.max(0, Math.round(num(d.devices) ?? 0)), top, me };
}

// ── 서버와 주고받기 ─────────────────────────────────────────
/** 기록을 남길 수 있는 곳인가: 'ok' | 'local'(로컬 미리보기 — ?api= 없음) | 'test'(공개 주소에 시험용 값) */
export function sendMode() {
  if (!API) return 'local';
  if (!RECORD) return 'test';
  return 'ok';
}

async function call(path, body, timeout) {
  if (!API) return { status: 0, data: null };
  let ac = null;
  try {
    ac = typeof AbortController === 'function' ? new AbortController() : null;
  } catch {
    ac = null;
  }
  const timer = ac ? setTimeout(() => ac.abort(), timeout) : 0;
  try {
    const init = { method: body ? 'POST' : 'GET', mode: 'cors', credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer' };
    if (ac) init.signal = ac.signal;
    if (body) {
      // 글자 본문(text/plain)이라 미리 묻는 요청(OPTIONS)이 없어요 — 실전 순위(board.js)와 같아요
      init.headers = { 'Content-Type': 'text/plain;charset=UTF-8' };
      init.body = JSON.stringify(body);
    }
    const res = await fetch(`${API}${path}`, init);
    let data = null;
    try {
      data = await res.json();
    } catch {
      data = null;
    }
    return { status: res.status, data: data && typeof data === 'object' && !Array.isArray(data) ? data : null };
  } catch {
    return { status: 0, data: null };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/** 12-10 긴급 — 묶음을 시작할 때 서버에서 입장권을 받아요(POST /react/start). 서버는 이 입장권을 준 때부터 기록을 낼 때까지 걸린 시간이
 *  10번을 실제로 하는 가장 짧은 시간보다 짧으면 기록을 안 남겨요(게임 없이 숫자만 보내는 것 막기). 그래서 1회차 화면은 이 답을 받은 뒤에 띄워요.
 *  → { kind: 'ok', tok } | { kind: 'refused', why } | { kind: 'fail' }  (보낼 수 없는 곳이면 { kind: 'skip', why: sendMode() }) */
export async function startReact() {
  const mode = sendMode();
  if (mode !== 'ok') return { kind: 'skip', why: mode };
  let device;
  try {
    device = ensureDevice();
  } catch {
    return { kind: 'fail' };
  }
  const ts = await waitHuman(6000); // 사람 확인 표(js/human.js) — 아직 없으면 6초까지 기다려요(1회차 앞 로딩 동안) · 꺼져 있으면 아무것도 안 넣어요
  const r = await call('/react/start', ts === undefined ? { device } : { device, ts }, START_TIMEOUT);
  const d = r.data;
  if (r.status !== 200 || !d) return { kind: 'fail' };
  if (d.ok === true && typeof d.tok === 'string' && /^[A-Za-z0-9_-]{16,64}$/.test(d.tok)) return { kind: 'ok', tok: d.tok };
  if (d.ok === false) return { kind: 'refused', why: textOf(d.why, 20) || 'bad' };
  return { kind: 'fail' };
}

/** 10번 기록 보내기(tok = startReact 가 받은 입장권) → { kind: 'saved', avg, best, worst, n, pct, board } | { kind: 'refused', why } | { kind: 'fail' }
 *  (보낼 수 없는 곳이면 { kind: 'skip', why: sendMode() } · 입장권이 없으면 { kind: 'skip', why: 'notok' }) */
export async function sendReact(times, tok) {
  const mode = sendMode();
  if (mode !== 'ok') return { kind: 'skip', why: mode };
  const clean = cleanTimes(times);
  if (!clean) return { kind: 'refused', why: 'bad' };
  if (typeof tok !== 'string' || !tok) return { kind: 'skip', why: 'notok' };
  let device;
  try {
    device = ensureDevice();
  } catch {
    return { kind: 'fail' };
  }
  const r = await call('/react/finish', { device, nick: getNick() || '', times: clean, tok }, FINISH_TIMEOUT);
  const d = r.data;
  if (r.status !== 200 || !d) return { kind: 'fail' };
  if (d.saved === true) {
    return { kind: 'saved', avg: num(d.avg_ms), best: num(d.best_ms), worst: num(d.worst_ms), n: num(d.n), pct: num(d.pct), board: normBoard(d.board) };
  }
  if (d.saved === false) return { kind: 'refused', why: textOf(d.why, 20) || 'bad' };
  return { kind: 'fail' };
}

/** 기록판 받기 → 그리기 좋은 모양 | null(서버가 안 됨 · 로컬 미리보기)
 *  extra.era 'pre' 면 선예매 판(GET /react/board?…&era=pre — 답 모양은 같아요). 없거나 'gen' · 모르는 값이면 일반예매(주소에 era 를 안 붙여요). */
export async function fetchReactBoard(extra) {
  if (!API) return null;
  const pre = !!extra && extra.era === 'pre';
  let device = '';
  try {
    device = ensureDevice();
  } catch {
    device = '';
  }
  const r = await call(`/react/board?device=${encodeURIComponent(device)}${pre ? '&era=pre' : ''}`, null, BOARD_TIMEOUT);
  return r.status === 200 ? normBoard(r.data) : null;
}

// ── 이름 바꾸기(/react/nick) — 실전 순위 칸(board-view.js)과 같은 규칙 · 같은 말 ─────────────
const NICK_OK = /^[가-힣ㄱ-ㅎㅏ-ㅣA-Za-z0-9 _]+$/u; // 서버 · 실전과 같은 규칙(한글·영문·숫자·공백·_)
export const NICK_HINT = '한글·영문·숫자 10자까지';
/** 서버가 안 바꿔 준 이유별 한 줄(none · limit 은 입력칸을 닫고 보여 줘요) */
export const NICK_WHY = Object.freeze({
  none: '아직 기록이 없어요(10번을 끝내면 이름을 바꿀 수 있어요)',
  limit: '오늘은 이름을 더 바꿀 수 없어요(하루 20번)',
});
/** device · 통신 실패 — 입력칸은 그대로 두고 안내 자리에 빨갛게 */
export const NICK_FAIL = '이름을 못 바꿨어요. 잠시 뒤 다시 해 주세요.';

/** 입력 글 다듬기(보내기 전): NFC · 빈칸 하나로 · 양끝 빈칸 제거 */
export function tidyNick(v) {
  let t = String(v == null ? '' : v);
  try {
    t = t.normalize('NFC');
  } catch {
    /* 그대로 */
  }
  return t.replace(/\s+/g, ' ').trim();
}

/** 입력 글 검사 → 오류 한 줄 | ''(괜찮음). 실전 [이름 바꾸기]와 같은 말이에요. */
export function nickError(v) {
  const raw = tidyNick(v);
  if (!raw) return '이름을 입력해 주세요.';
  if (Array.from(raw).length > NICK_MAX) return `${NICK_MAX}자까지 쓸 수 있어요.`;
  if (!NICK_OK.test(raw)) return '한글·영문·숫자만 쓸 수 있어요.';
  return '';
}

/** /react/nick 답 → { kind: 'saved', nick, board } | { kind: 'refused', why } | { kind: 'fail' } */
export function nickReply(status, d) {
  if (status !== 200 || !d || typeof d !== 'object' || Array.isArray(d)) return { kind: 'fail' };
  if (d.saved === true) return { kind: 'saved', nick: cleanNick(d.nick) || '', board: normBoard(d.board) };
  if (d.saved === false) return { kind: 'refused', why: textOf(d.why, 20) || 'device' };
  return { kind: 'fail' };
}

/** 답(sendReactNick) → 화면에 쓸 것: { ok: true, nick, msg } | { ok: false, msg, keep }  (keep = 입력칸을 그대로 둘지)
 *  raw = 보낸 이름. 서버가 바꿔 저장했으면(비속어 · 빈 이름 → '익명####') 실전과 같은 말로 알려 줘요. */
export function nickOutcome(res, raw) {
  const sent = tidyNick(raw);
  if (res && res.kind === 'saved') {
    const nick = res.nick || sent;
    return { ok: true, nick, msg: nick !== sent ? `쓸 수 없는 이름이라 바꿔서 저장했어요. 지금 이름: ${nick}` : '이름을 바꿨어요.' };
  }
  if (res && res.kind === 'refused' && NICK_WHY[res.why]) return { ok: false, msg: NICK_WHY[res.why], keep: false };
  return { ok: false, msg: NICK_FAIL, keep: true };
}

/** 이름 보내기 → nickReply 모양. 저장됐으면 답의 이름을 이 기기 'tp-nick' 에도 둬요(실전과 같은 열쇠 — 다음 실전 판 · 다음 반응 묶음도 이 이름).
 *  (보낼 수 없는 곳이면 { kind: 'skip', why: sendMode() }) */
export async function sendReactNick(nick) {
  const mode = sendMode();
  if (mode !== 'ok') return { kind: 'skip', why: mode };
  const t = cleanNick(nick);
  if (!t) return { kind: 'refused', why: 'bad' };
  let device;
  try {
    device = ensureDevice();
  } catch {
    return { kind: 'fail' };
  }
  const r = await call('/react/nick', { device, nick: t }, NICK_TIMEOUT);
  const out = nickReply(r.status, r.data);
  if (out.kind === 'saved') {
    if (!out.nick) out.nick = t;
    try {
      setNick(out.nick);
    } catch {
      /* 저장 못 해도 화면은 답의 이름으로 */
    }
  }
  return out;
}

// ── 모양(css) — 이 기능 전용. 처음 쓸 때 한 번만 <style> 로 붙여요(파일을 따로 받지 않아서 늦게 붙지 않아요) ──
const CSS = `
.screen-react{gap:0;padding:0 0 calc(var(--sp-8,32px) + env(safe-area-inset-bottom));background:#fff}
.screen-react .rx{display:flex;flex-direction:column;padding:20px var(--gutter,20px) 0}
.screen-react .rx-top{display:flex;align-items:baseline;justify-content:space-between;gap:12px}
.screen-react .rx-title{color:#111;font-size:21px;font-weight:800;line-height:30px;letter-spacing:-.03em}
.screen-react .rx-round{flex:none;color:#636366;font-size:16px;font-weight:600;font-variant-numeric:tabular-nums}
.screen-react .rx-round b{color:var(--purple,#7e38e4);font-weight:800}
.screen-react .rx-help{margin-top:8px;color:#55555b;font-size:15px;line-height:23px;text-wrap:pretty}
.screen-react .rx-stage{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;min-height:168px;margin-top:18px;padding:20px 16px;border-radius:14px;background:var(--bg-gray,#f0f1f3);text-align:center}
.screen-react .rx-status{color:#111;font-size:32px;font-weight:800;line-height:42px;letter-spacing:-.03em;font-variant-numeric:tabular-nums}
.screen-react .rx-stage.is-lit{background:var(--purple-soft,#f3ecfd)}
.screen-react .rx-stage.is-lit .rx-status{color:var(--purple,#7e38e4)}
.screen-react .rx-stage.is-done .rx-status{font-size:40px;line-height:48px}
.screen-react .rx-sub{min-height:22px;color:#636366;font-size:15px;line-height:22px}
.screen-react .rx-cells{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:6px;margin:18px 0 0;padding:0;list-style:none}
.screen-react .rx-cell{display:flex;flex-direction:column;align-items:center;gap:1px;padding:8px 2px 7px;border:1px solid var(--line,#ebebeb);border-radius:10px;background:#fff}
.screen-react .rx-cell span{color:#7a7a80;font-size:13px;line-height:18px}
.screen-react .rx-cell b{color:#111;font-size:16px;font-weight:700;line-height:22px;font-variant-numeric:tabular-nums}
.screen-react .rx-cell.is-now{border-color:var(--purple,#7e38e4);box-shadow:0 0 0 1px var(--purple,#7e38e4) inset}
.screen-react .rx-cell.is-empty b{color:#c4c4c4}
.screen-react .rx-cell.is-slow b{color:#b3261e}
.screen-open .rx-chip{position:absolute;top:11px;left:52px;z-index:1;display:inline-flex;align-items:center;height:32px;padding:0 12px;border-radius:999px;background:rgba(17,17,17,.55);color:#fff;font-size:14px;font-weight:600;line-height:1;letter-spacing:-.01em;white-space:nowrap;pointer-events:none}
.screen-open .rx-chip b{margin-left:4px;font-weight:800;font-variant-numeric:tabular-nums}
.screen-react .rx-sum{margin-top:18px;padding:20px 18px 18px;border-radius:14px;background:var(--bg-gray,#f0f1f3);text-align:center}
.screen-react .rx-sum-cap{color:#55555b;font-size:15px;font-weight:600}
.screen-react .rx-avg{display:block;margin-top:2px;color:#111;font-size:46px;font-weight:800;line-height:56px;letter-spacing:-.03em;font-variant-numeric:tabular-nums}
.screen-react .rx-bw{display:flex;justify-content:center;gap:18px;margin-top:8px;color:#55555b;font-size:16px;line-height:24px}
.screen-react .rx-bw b{color:#111;font-weight:700;font-variant-numeric:tabular-nums}
.screen-react .rx-pct{margin-top:12px;padding:13px 14px;border-radius:12px;background:var(--purple-soft,#f3ecfd);color:#4b1fa0;font-size:16px;font-weight:700;line-height:24px;text-align:center}
.screen-react .rx-note{margin-top:12px;padding:12px 14px;border-radius:12px;background:#f6f6f7;color:#55555b;font-size:15px;line-height:22px;text-align:center}
.screen-react .rx-note .btn{margin:10px auto 0}
.screen-react .rx-cells.is-result{margin-top:14px}
.screen-react .rx-acts{display:flex;flex-direction:column;gap:10px;margin-top:22px}
.screen-react .rx-acts .btn{min-height:50px;border-radius:8px;font-size:17px}
.screen-react .rx-acts .rx-two{display:flex;gap:10px}
.screen-react .rx-acts .rx-two .btn{flex:1 1 0;min-width:0}
.screen-react .rb-head{display:flex;align-items:center;justify-content:space-between;gap:10px;min-height:40px}
.screen-react .rb-eras{margin:8px calc(-1 * var(--gutter,20px)) 0}
.screen-react .rb-count{margin-top:14px;color:#111;font-size:16px;font-weight:700;line-height:24px}
.screen-react .rb-sub{margin-top:2px;color:#636366;font-size:14px;line-height:21px}
.screen-react .rb-refresh{flex:none;min-height:40px}
.screen-react .rb-card{margin-top:14px;border:1px solid var(--line,#ebebeb);border-radius:14px;overflow:hidden}
.screen-react .rb-table{width:100%;border-collapse:collapse;table-layout:fixed;font-size:15px;font-variant-numeric:tabular-nums}
.screen-react .rb-table col.c-rank{width:12%}
.screen-react .rb-table col.c-num{width:17%}
.screen-react .rb-table th{height:38px;padding:0 2px;background:#fafafb;color:#7a7a80;font-size:13px;font-weight:600;text-align:center;white-space:nowrap}
.screen-react .rb-table th.t-rank{text-align:center}
.screen-react .rb-table th.t-name{text-align:left;padding-left:6px}
.screen-react .rb-table td{height:48px;padding:0 2px;border-top:1px solid var(--line,#ebebeb);color:#4f535e;font-size:15px;text-align:center;white-space:nowrap}
.screen-react .rb-table td.t-rank{color:#8a8d94;font-weight:700;text-align:center}
.screen-react .rb-table td.t-name{padding:4px 2px 4px 6px;color:#222;text-align:left;white-space:normal}
.screen-react .rb-table td.t-avg{color:#111;font-weight:800}
.screen-react .rb-table tr[data-rank="1"] td.t-rank,.screen-react .rb-table tr[data-rank="2"] td.t-rank,.screen-react .rb-table tr[data-rank="3"] td.t-rank{color:#111;font-weight:800}
.screen-react .rb-table tr.is-me td{background:#f6f0fe}
.screen-react .rb-table tr.is-me td.t-rank{color:var(--purple,#7e38e4)}
.screen-react .rb-table tr.is-me td.t-name{color:#111;font-weight:700}
.screen-react .rb-nmrow{display:block;min-width:0;line-height:20px;overflow-wrap:anywhere}
.screen-react .rb-table tr.is-gold td{background:#fff5d6}
.screen-react .rb-table tr.is-silver td{background:#f0f2f5}
.screen-react .rb-table tr.is-bronze td{background:#fbe9da}
.screen-react .rb-medal{display:inline-flex;align-items:center;justify-content:center;width:26px;height:26px;border-radius:50%;font-size:14px;font-weight:800;line-height:1;box-shadow:inset 0 -2px 0 rgba(0,0,0,.14)}
.screen-react tr.is-gold .rb-medal{background:linear-gradient(180deg,#ffd960 0%,#e3a600 100%);color:#4a3300}
.screen-react tr.is-silver .rb-medal{background:linear-gradient(180deg,#f2f4f7 0%,#a9b2be 100%);color:#2d343d}
.screen-react tr.is-bronze .rb-medal{background:linear-gradient(180deg,#f2b583 0%,#b96a2e 100%);color:#3a1c06}
.screen-react .rb-trophy{display:inline-flex;width:17px;height:17px;margin-left:4px;vertical-align:-3px}
.screen-react .rb-trophy svg{display:block;width:100%;height:100%}
.screen-react tr.is-gold .rb-trophy{color:#e0a100}
.screen-react tr.is-silver .rb-trophy{color:#98a2af}
.screen-react tr.is-bronze .rb-trophy{color:#c0733a}
.screen-react .rb-table tr.is-me.is-medal td:first-child{box-shadow:inset 4px 0 0 var(--purple,#7e38e4)}
.screen-react .rb-badge{display:inline-block;margin-left:5px;padding:0 5px;border-radius:4px;background:#ffd43b;color:#3d2c00;font-size:11px;font-weight:800;line-height:17px;vertical-align:1px}
.screen-react .rb-pin-cap{padding:10px 12px 4px;border-top:6px solid #f3f3f5;color:#7a7a80;font-size:13px;font-weight:600}
.screen-react .rb-state{display:flex;flex-direction:column;align-items:center;gap:10px;padding:30px 16px;color:#55555b;font-size:15px;line-height:22px;text-align:center}
.screen-react .rb-unit{margin-top:8px;color:#8a8d94;font-size:13px;text-align:right;word-break:keep-all;text-wrap:balance}
.screen-react .rb-nick{--bd-ink:#111;--bd-ink-2:#4f535e;--bd-ink-3:#8a8d94;display:flex;flex-wrap:wrap;align-items:center;justify-content:flex-end;gap:8px 10px;min-width:0;text-align:left}
.screen-react .rb-nick.has-label{justify-content:space-between;margin-top:10px;padding:0 2px}
.screen-react .rb-nick.is-edit{display:block}
.screen-react .rb-nick-cur{min-width:0;color:#55555b;font-size:15px;line-height:22px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.screen-react .rb-nick-cur b{color:#111;font-weight:700}
.screen-react .rb-rename{flex:none}
.screen-react .rb-msg{flex:1 1 100%;margin:0;color:#55555b;font-size:14px;line-height:20px;text-align:left;white-space:normal}
.screen-react .rb-nick.is-edit .rb-msg{margin-top:8px}
.screen-react .rb-table tr.rb-tools td{height:auto;padding:0 10px 12px;border-top:0;text-align:right;white-space:normal}
`;

/** 이 기능의 모양을 한 번만 붙여요. */
export function ensureReactCss() {
  if (typeof document === 'undefined' || document.getElementById('react-css')) return;
  const st = document.createElement('style');
  st.id = 'react-css';
  st.textContent = CSS;
  document.head.append(st);
}

// ── 기록판 그리기 ────────────────────────────────────────────
function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? '' : String(v));
    }
  }
  for (const kid of kids.flat(Infinity)) {
    if (kid == null || kid === false || kid === '') continue;
    el.append(kid instanceof Node ? kid : String(kid));
  }
  return el;
}

/** [이름 바꾸기] 한 벌 — 결과 화면 · 기록판 공통. 실전 순위 칸(board-view.js)과 같은 모양(bd-btn · bd-input) · 같은 말이에요.
 *  opts.prefix  data-test 접두사 'rx'(결과 화면) | 'rboard'(기록판)
 *  opts.label   true 면 단추 앞에 '이름: ○○'(결과 화면)
 *  opts.nick    지금 보이는 이름(입력칸의 처음 값)  ·  opts.server  서버에 적힌 이름(같은 이름이면 보내지 않아요 · 없으면 nick)
 *  opts.onNick(이름) => Promise<sendReactNick 답>   [저장]
 *  opts.onSaved(답, 이름)   저장된 뒤(화면이 이름 · 기록판 줄을 답으로 다시 그려요)
 *  → { el, set({ nick, server }), close() } */
export function renameBox(opts = {}) {
  ensureReactCss();
  const p = opts.prefix || 'rx';
  const st = { nick: textOf(opts.nick, 20), server: textOf(opts.server, 20), edit: null, msg: '' };
  const box = h('div', { class: `rb-nick${opts.label ? ' has-label' : ''}`, 'data-test': `${p}-nick` });
  const hintId = `${p}-nick-hint`;

  function editor(e) {
    const input = h('input', {
      class: 'bd-input',
      type: 'text',
      'data-test': `${p}-nick-input`,
      maxlength: String(NICK_MAX),
      autocomplete: 'off',
      autocapitalize: 'off',
      autocorrect: 'off',
      spellcheck: 'false',
      enterkeyhint: 'done',
      'aria-label': '기록판에 보일 이름',
      'aria-describedby': hintId,
      placeholder: '이름',
      disabled: e.busy,
    });
    input.value = e.value;
    const hint = h('span', { class: `bd-hint${e.err ? ' is-err' : ''}`, id: hintId, 'data-test': `${p}-nick-hint`, 'aria-live': 'polite' }, e.err || NICK_HINT);
    input.addEventListener('input', () => {
      e.value = input.value;
      if (e.err) {
        e.err = '';
        hint.textContent = NICK_HINT;
        hint.classList.remove('is-err');
      }
    });
    input.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter' && !ev.isComposing && ev.keyCode !== 229) {
        ev.preventDefault();
        save();
      } else if (ev.key === 'Escape') {
        ev.preventDefault();
        cancel();
      }
    });
    return h(
      'div',
      { class: 'bd-edit' },
      input,
      h(
        'div',
        { class: 'bd-edit-foot' },
        hint,
        h(
          'span',
          { class: 'bd-edit-btns' },
          h('button', { type: 'button', class: 'bd-btn', 'data-test': `${p}-nick-cancel`, onclick: cancel, disabled: e.busy }, '취소'),
          h('button', { type: 'button', class: 'bd-btn is-dark', 'data-test': `${p}-nick-save`, onclick: save, disabled: e.busy }, e.busy ? '저장 중' : '저장'),
        ),
      ),
    );
  }

  function draw(focus = null) {
    const e = st.edit;
    box.classList.toggle('is-edit', !!e);
    const kids = [];
    if (e) kids.push(editor(e));
    else {
      if (opts.label) kids.push(h('span', { class: 'rb-nick-cur' }, '이름: ', h('b', { 'data-test': `${p}-nick-name` }, st.nick || '익명')));
      kids.push(h('button', { type: 'button', class: 'bd-btn rb-rename', 'data-test': `${p}-rename`, onclick: start }, '이름 바꾸기'));
    }
    if (st.msg) kids.push(h('p', { class: 'rb-msg', 'data-test': `${p}-nick-msg`, role: 'status' }, st.msg));
    box.replaceChildren(...kids);
    if (e && !e.busy && (focus === 'input' || focus === 'input-keep')) {
      const inp = box.querySelector('input');
      if (inp) {
        inp.focus({ preventScroll: true });
        if (focus === 'input') {
          try {
            inp.select();
          } catch {
            /* 괜찮아요 */
          }
        }
      }
    } else if (focus === 'rename') {
      const b = box.querySelector(`[data-test="${p}-rename"]`);
      if (b) b.focus({ preventScroll: true });
    }
  }

  function start() {
    if (typeof opts.onNick !== 'function') return;
    st.edit = { value: st.nick || '', err: '', busy: false };
    st.msg = '';
    draw('input');
  }

  function cancel() {
    if (!st.edit || st.edit.busy) return;
    st.edit = null;
    draw('rename');
  }

  async function save() {
    const e = st.edit;
    if (!e || e.busy) return;
    const raw = tidyNick(e.value);
    const err = nickError(raw);
    if (err) {
      e.err = err;
      draw('input-keep');
      return;
    }
    if (raw === (st.server || st.nick)) {
      // 서버에 적힌 이름 그대로면 보낼 게 없어요(실전과 같아요)
      st.edit = null;
      draw('rename');
      return;
    }
    e.value = raw;
    e.busy = true;
    draw();
    let res;
    try {
      res = await opts.onNick(raw);
    } catch {
      res = null;
    }
    if (st.edit !== e) return; // 그사이 닫혔어요(기록판을 새로 불러오는 등)
    const out = nickOutcome(res, raw);
    if (!out.ok) {
      if (out.keep) {
        e.busy = false;
        e.err = out.msg;
        draw('input-keep');
        return;
      }
      st.edit = null;
      st.msg = out.msg;
      draw('rename');
      return;
    }
    st.nick = out.nick;
    st.server = out.nick;
    st.edit = null;
    st.msg = out.msg;
    if (typeof opts.onSaved === 'function') {
      try {
        opts.onSaved(res, out.nick);
      } catch {
        /* 화면 쪽 문제는 여기서 막아요 */
      }
    }
    draw('rename');
  }

  draw();
  return {
    el: box,
    set(v) {
      const o = v && typeof v === 'object' ? v : { nick: v };
      if ('nick' in o) st.nick = textOf(o.nick, 20);
      if ('server' in o) st.server = textOf(o.server, 20);
      if (!st.edit) draw();
    },
    close() {
      st.edit = null;
      draw();
    },
    /** 이름을 저장하는 중인가(그동안은 기록판 탭을 안 바꿔요 — 저장 답을 놓치지 않게) */
    busy() {
      return !!(st.edit && st.edit.busy);
    },
  };
}

/** 기록판을 el 안에 그려요. data = normBoard 모양 | Promise | null (일반예매 판).
 *  opts.onRefresh: () => Promise<normBoard | null>   [새로고침] · [다시 시도] (자동으로 다시 부르지 않아요 — 손으로만 · 일반예매 탭)
 *  opts.onNick: (이름) => Promise<sendReactNick 답>   있으면 내 줄(me) 아래에 [이름 바꾸기](없으면 · 내 줄이 없으면 단추 없음 · 일반예매 탭에만)
 *  opts.onEra: (era) => Promise<normBoard | 서버 답 | null>   [선예매] 탭을 처음 누를 때(와 그 탭의 [다시 시도]). era 는 'pre'.
 *              없으면 fetchReactBoard({ era: 'pre' }) 를 스스로 불러요(화면 react.js 를 안 고쳐도 돼요).
 *  opts.eras: false 면 탭 없이 예전처럼 판 하나만 그려요
 *  → { el, update(data) }   (update 는 일반예매 판을 바꿔요) */
export function mountReactBoard(el, data, opts = {}) {
  ensureReactCss();
  const root = h('section', { class: 'rb', 'data-test': 'rboard', 'data-era': 'gen', 'aria-label': '반응속도 기록판' });
  el.append(root);
  let token = 0;
  let preToken = 0;
  let busy = false;
  let era = 'gen'; // 켜진 탭 — 처음엔 늘 일반예매('gen'), 누르면 선예매('pre')
  let gen = { phase: 'loading', d: null }; // 일반예매 판: loading · ready · error
  let pre = { phase: 'idle', d: null }; // 선예매 판: idle(아직 안 받음) · loading · ready · error — 한 번 받으면 이 판이 떠 있는 동안 기억해요
  const local = !API;
  const useEras = !local && opts.eras !== false;
  const fetchEra = typeof opts.onEra === 'function' ? opts.onEra : (e) => fetchReactBoard({ era: e });
  const nickBox =
    !local && typeof opts.onNick === 'function'
      ? renameBox({
          prefix: 'rboard',
          onNick: opts.onNick,
          onSaved(res, nick) {
            // 서버에 있는 내 이름이 바뀌었어요 → 기억해 둔 선예매 판은 버리고, 다음에 그 탭을 누를 때 한 번 다시 받아요(실전 기록판과 같아요)
            preToken += 1;
            pre = { phase: 'idle', d: null };
            // 답에 기록판이 있으면 그걸로 다시 그리고, 없으면 내 줄 이름만 바꿔요
            if (res && res.board) {
              set(res.board);
              return;
            }
            if (gen.phase === 'ready' && gen.d) {
              for (const r of gen.d.top) if (r.me) r.nick = nick;
              if (gen.d.me) gen.d.me.nick = nick;
              draw();
            }
          },
        })
      : null;

  const refreshBtn = () =>
    local || era === 'pre' || typeof opts.onRefresh !== 'function'
      ? null
      : h('button', { type: 'button', class: 'btn sub small rb-refresh', 'data-test': 'rboard-refresh', onclick: refresh, disabled: busy }, busy ? '불러오는 중' : '새로고침');

  /* 탭 둘 — [일반예매] [선예매]. 실전 기록판 탭(css/board.css 의 .bd-tabs · .bd-tab)과 같은 모양 · 같은 높이(48px)예요.
     켜진 쪽이 aria-pressed="true"(밑줄 · 굵은 글씨). 불러오는 중 · 못 불러옴일 때도 보여요. 로컬 미리보기는 판이 없어서 탭도 없어요. */
  function tabsEl() {
    if (!useEras) return null;
    const tab = (e, label) =>
      h('button', { type: 'button', class: 'bd-tab', 'data-test': `rx-era-${e}`, 'aria-pressed': String(era === e), onclick: () => pickEra(e) }, label);
    return h('div', { class: 'bd-tabs bd-eras rb-eras', role: 'group', 'aria-label': '기록 고르기' }, tab('gen', '대전'), tab('pre', '서울')); // 12-14: 대전 = REACT_SINCE(12-14 09:45) 뒤 묶음 · 서울 = 그 전 전부(선예매 + 일반예매 합침)
  }

  // 맨 위: 제목 + [새로고침](일반예매 탭만 — 선예매 판은 얼어 있어요) → 탭 → 그 탭의 묶음 수 · 사람 수
  function head(d) {
    const isPre = era === 'pre';
    const count = d ? `${isPre ? '서울 때' : '지금까지'} ${n0(d.n)}번 · ${n0(d.devices)}명` : `${isPre ? '서울 때' : '지금까지'} –번 · –명`;
    return [
      h('div', { class: 'rb-head' }, h('h1', { class: 'rx-title', 'data-test': 'rboard-head' }, '반응속도 기록판'), refreshBtn()),
      tabsEl(),
      h('p', { class: 'rb-count', 'data-test': 'rboard-count' }, count),
      h('p', { class: 'rb-sub' }, '폰마다 가장 좋은 평균 한 줄 · 평균이 빠른 순'),
    ];
  }

  function rowEl(r, adminMe) {
    const badge = r.badge === 'admin' || (r.me && adminMe) ? h('span', { class: 'rb-badge', 'data-test': 'rboard-badge' }, 'admin') : null;
    // 12-09 사용자 "1~3등은 금은동 표시랑 이름 옆에 트로피 · 배경도 금은동" — 실전 순위(board-view.js)와 같은 모양 · 같은 색
    const medal = medalOf(r.rank);
    const cls = [r.me ? 'is-me' : '', medal ? `is-medal is-${medal}` : ''].filter(Boolean).join(' ') || null;
    let trophy = null;
    if (medal) {
      trophy = h('span', { class: 'rb-trophy', 'data-test': 'rboard-trophy', 'aria-hidden': 'true' });
      trophy.innerHTML = TROPHY_SVG;
    }
    return h(
      'tr',
      { class: cls, 'data-test': 'rboard-row', 'data-me': r.me ? '1' : '0', 'data-rank': String(r.rank) },
      h('td', { class: 't-rank' }, medal ? h('span', { class: 'rb-medal', 'aria-label': `${r.rank}등` }, n0(r.rank)) : n0(r.rank)),
      // 12-10 사용자 "기록판 이름 다 표기되게" — 긴 이름은 … 대신 둘째 줄로. 트로피 · admin 표시는 이름 끝 글자 뒤에 이어 붙어요
      // (따로 세로 칸을 차지하면 1등 + admin + 10글자 이름이 360px 에서 5줄로 쪼개져서)
      h('td', { class: 't-name' }, h('span', { class: 'rb-nmrow' }, h('span', { class: 'rb-nm' }, r.nick), trophy, badge)),
      h('td', { class: 't-avg' }, secText(r.avg)),
      h('td', null, secText(r.best)),
      h('td', null, secText(r.worst)),
    );
  }

  // 내 줄 바로 아래 [이름 바꾸기] 줄(같은 연보라 바탕 — 실전 기록판처럼 내 줄 둘째 줄 오른쪽). 한 기록판에 한 번만 붙여요.
  function toolsRow() {
    return h('tr', { class: 'is-me rb-tools', 'data-test': 'rboard-tools' }, h('td', { colspan: '5' }, nickBox.el));
  }

  function table(rows, adminMe, tools) {
    const body = [];
    for (const r of rows) {
      body.push(rowEl(r, adminMe));
      if (tools && r.me && nickBox && !tools.done) {
        tools.done = true;
        body.push(toolsRow());
      }
    }
    return h(
      'table',
      { class: 'rb-table' },
      h('colgroup', null, h('col', { class: 'c-rank' }), h('col'), h('col', { class: 'c-num' }), h('col', { class: 'c-num' }), h('col', { class: 'c-num' })),
      h('thead', null, h('tr', null, h('th', { class: 't-rank', scope: 'col' }, '순위'), h('th', { class: 't-name', scope: 'col' }, '이름'), h('th', { scope: 'col' }, '평균'), h('th', { scope: 'col' }, '최고'), h('th', { scope: 'col' }, '최저'))),
      h('tbody', null, body),
    );
  }

  // 지금 켜진 탭의 판을 그려요. focus = 'tab' 이면 다시 그린 뒤 켜진 탭 단추에 초점(키보드 · 읽어 주기)
  function draw(focus = null) {
    const isPre = era === 'pre';
    const s = isPre ? pre : gen;
    const phase = s.phase;
    const d = phase === 'ready' ? s.d : null;
    if (nickBox && gen.phase === 'ready' && gen.d && gen.d.me) nickBox.set({ nick: getNick() || gen.d.me.nick, server: gen.d.me.nick });
    // 탭 단추에 초점이 있었으면 다시 그린 뒤에도 그 탭에 둬요
    let keepTab = focus === 'tab';
    if (!keepTab) {
      try {
        const act = document.activeElement;
        keepTab = !!act && root.contains(act) && /^rx-era-/.test(act.getAttribute('data-test') || '');
      } catch {
        keepTab = false;
      }
    }
    const kids = head(d);
    if (local) {
      kids.push(h('div', { class: 'rb-card' }, h('div', { class: 'rb-state', 'data-test': 'rboard-off' }, '로컬 미리보기에서는 기록판을 볼 수 없어요.')));
    } else if (phase === 'loading' || phase === 'idle') {
      kids.push(h('div', { class: 'rb-card' }, h('div', { class: 'rb-state', 'data-test': 'rboard-loading', role: 'status' }, '기록판을 불러오고 있어요')));
    } else if (phase === 'error') {
      // 선예매 탭의 [다시 시도]는 그 판만 다시 받아요(일반예매 탭은 onRefresh 가 있을 때만)
      const canRetry = isPre || typeof opts.onRefresh === 'function';
      kids.push(
        h(
          'div',
          { class: 'rb-card' },
          h(
            'div',
            { class: 'rb-state', 'data-test': 'rboard-error', role: 'alert' },
            isPre ? '서울 기록을 불러오지 못했어요' : '기록판을 불러오지 못했어요',
            canRetry ? h('button', { type: 'button', class: 'btn sub small', 'data-test': 'rboard-retry', onclick: isPre ? retryPre : refresh }, '다시 시도') : null,
          ),
        ),
      );
    } else {
      const adminMe = myBadge() === 'admin';
      const card = h('div', { class: 'rb-card' });
      // [이름 바꾸기] 줄은 일반예매 탭의 내 줄(목록 안 · 아래 '내 기록') 중 하나에만. 선예매 탭은 보기만 해요.
      const tools = isPre ? null : { done: false };
      if (d.top.length) card.append(table(d.top, adminMe, tools));
      else card.append(h('div', { class: 'rb-state', 'data-test': 'rboard-empty' }, isPre ? '서울 때 남긴 기록이 없어요.' : '아직 기록이 없어요. 첫 기록을 남겨 보세요.'));
      // 내 줄이 목록(최대 50줄)에 없으면 아래에 '내 기록'으로 붙여요
      if (d.me && !d.top.some((r) => r.me)) {
        card.append(h('div', { 'data-test': 'rboard-pin' }, h('p', { class: 'rb-pin-cap' }, '내 기록'), table([d.me], adminMe, tools)));
      }
      kids.push(card, h('p', { class: 'rb-unit' }, '단위: 초 · 최고 = 가장 빠른 한 번 · 최저 = 가장 느린 한 번'));
    }
    root.setAttribute('data-era', era);
    root.replaceChildren(...kids.filter(Boolean));
    if (keepTab) {
      const b = root.querySelector(`[data-test="rx-era-${era}"]`);
      if (b) b.focus({ preventScroll: true });
    }
  }

  // 일반예매 판 바꾸기(처음 · [새로고침] · 이름을 바꾼 뒤 · update)
  function set(next) {
    const my = ++token;
    if (nickBox) nickBox.close(); // 새로 그리면 입력칸은 닫아요(바꾼 뒤 한 줄은 남아요)
    if (local) {
      gen = { phase: 'off', d: null };
      draw();
      return;
    }
    if (next && typeof next.then === 'function') {
      gen = { phase: 'loading', d: null };
      draw();
      Promise.resolve(next)
        .catch(() => null)
        .then((v) => {
          if (my !== token || !root.isConnected) return;
          busy = false;
          const d = v && v.norm === true ? v : normBoard(v);
          gen = { phase: d ? 'ready' : 'error', d };
          draw();
        });
      return;
    }
    busy = false;
    const d = next && next.norm === true ? next : normBoard(next);
    gen = { phase: d ? 'ready' : 'error', d };
    draw();
  }

  function refresh() {
    if (busy || typeof opts.onRefresh !== 'function') return;
    busy = true;
    let p;
    try {
      p = opts.onRefresh();
    } catch {
      p = Promise.resolve(null);
    }
    set(Promise.resolve(p));
  }

  /** 선예매 판 받기 — 처음 누를 때 한 번(그리고 그 탭의 [다시 시도]). 받은 판은 이 기록판이 떠 있는 동안 기억해요(탭을 오가도 다시 안 불러요). */
  function loadPre() {
    const my = ++preToken;
    pre = { phase: 'loading', d: null };
    let p;
    try {
      p = fetchEra('pre');
    } catch {
      p = null;
    }
    Promise.resolve(p)
      .catch(() => null)
      .then((v) => {
        if (my !== preToken || !root.isConnected) return;
        const d = v && v.norm === true ? v : normBoard(v);
        pre = { phase: d ? 'ready' : 'error', d };
        if (era === 'pre') draw();
      });
  }

  function retryPre() {
    if (pre.phase !== 'error') return;
    loadPre();
    draw();
  }

  /** 탭 누르기 — 같은 탭이면 그대로. 이름을 저장하는 중에는 안 바꿔요(저장 답을 놓치지 않게). */
  function pickEra(next) {
    const e = next === 'pre' ? 'pre' : 'gen';
    if (!useEras || era === e || (nickBox && nickBox.busy())) return;
    era = e;
    if (nickBox) nickBox.close();
    if (era === 'pre' && pre.phase === 'idle') loadPre();
    draw('tab');
  }

  set(data);
  return { el: root, update: set };
}
