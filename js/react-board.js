// 반응속도 기록판(12-09 사용자) — 실전 순위와 따로예요. 서버와 주고받기 + 기록판 그리기 + 이 기능의 모양(css)을 여기서 해요.
// 연습 화면(10번 누르기 · 결과)은 js/screens/react.js 예요.
//
// 서버 약속(순위 서버 ticket-board — 세 담당 공통)
//   POST {API}/react/finish {device, nick, times:[정수 ms 10개, 0~5000]}
//     → 200 {saved:true, avg_ms, best_ms, worst_ms, n:<전체 묶음 수>, pct:<상위 % 소수 한 자리>, board:{n, devices, top:[줄], me:줄|null}}
//     → 200 {saved:false, why:'pc'|'device'|'bad'|'limit'}   (bad = times 모양 틀림 · limit = 그 폰 하루 200묶음)
//   GET {API}/react/board?device=<토큰> → 200 {n, devices, top:[줄 최대 50], me:줄|null}
//   줄 = {rank, nick, avg_ms, best_ms, worst_ms, me:boolean, badge:'admin'|null}
//        (폰마다 가장 좋은 평균 한 줄 · 평균 오름차순 · 같으면 먼저 낸 것)
// 서버 주소 · 기기 토큰 · 이름은 실전 순위(js/board.js)와 같은 것을 써요(API · RECORD · 'tp-device' · 'tp-nick').
// 로컬 미리보기(?api= 없음)는 아무 요청도 안 해요. 실패해도 예외를 던지지 않아요.
//
// 시험 계약(data-test): rboard · rboard-head · rboard-count · rboard-refresh · rboard-row(data-me="1|0", data-rank) ·
//   rboard-pin · rboard-empty · rboard-loading · rboard-error · rboard-retry · rboard-off · rboard-badge

import { API, RECORD, ensureDevice, getNick, myBadge } from './board.js';

export const ROUNDS = 10; // 한 묶음 = [예매하기] 10번
export const TIME_MAX = 5000; // 서버가 받는 한 회차 최대(ms)
const FINISH_TIMEOUT = 8000;
const BOARD_TIMEOUT = 8000;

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

/** 10번 기록 보내기 → { kind: 'saved', avg, best, worst, n, pct, board } | { kind: 'refused', why } | { kind: 'fail' }
 *  (보낼 수 없는 곳이면 { kind: 'skip', why: sendMode() }) */
export async function sendReact(times) {
  const mode = sendMode();
  if (mode !== 'ok') return { kind: 'skip', why: mode };
  const clean = cleanTimes(times);
  if (!clean) return { kind: 'refused', why: 'bad' };
  let device;
  try {
    device = ensureDevice();
  } catch {
    return { kind: 'fail' };
  }
  const r = await call('/react/finish', { device, nick: getNick() || '', times: clean }, FINISH_TIMEOUT);
  const d = r.data;
  if (r.status !== 200 || !d) return { kind: 'fail' };
  if (d.saved === true) {
    return { kind: 'saved', avg: num(d.avg_ms), best: num(d.best_ms), worst: num(d.worst_ms), n: num(d.n), pct: num(d.pct), board: normBoard(d.board) };
  }
  if (d.saved === false) return { kind: 'refused', why: textOf(d.why, 20) || 'bad' };
  return { kind: 'fail' };
}

/** 기록판 받기 → 그리기 좋은 모양 | null(서버가 안 됨 · 로컬 미리보기) */
export async function fetchReactBoard() {
  if (!API) return null;
  let device = '';
  try {
    device = ensureDevice();
  } catch {
    device = '';
  }
  const r = await call(`/react/board?device=${encodeURIComponent(device)}`, null, BOARD_TIMEOUT);
  return r.status === 200 ? normBoard(r.data) : null;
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
.screen-react .rx-dock .rx-book{min-height:50px;border-radius:8px;font-size:17px}
.screen-react .rx-snack{position:absolute;left:50%;bottom:calc(100% + 12px);max-width:calc(100% - 32px);padding:10px 16px;border-radius:8px;background:rgba(34,34,36,.9);color:#fff;font-size:14px;line-height:1.45;white-space:nowrap;opacity:0;transform:translateX(-50%);transition:opacity .15s;pointer-events:none}
.screen-react .rx-snack.is-on{opacity:1}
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
.screen-react .rb-head{display:flex;align-items:flex-end;justify-content:space-between;gap:10px}
.screen-react .rb-count{margin-top:4px;color:#111;font-size:16px;font-weight:700;line-height:24px}
.screen-react .rb-sub{margin-top:2px;color:#636366;font-size:14px;line-height:21px}
.screen-react .rb-refresh{flex:none;min-height:40px}
.screen-react .rb-card{margin-top:14px;border:1px solid var(--line,#ebebeb);border-radius:14px;overflow:hidden}
.screen-react .rb-table{width:100%;border-collapse:collapse;table-layout:fixed;font-variant-numeric:tabular-nums}
.screen-react .rb-table col.c-rank{width:38px}
.screen-react .rb-table col.c-num{width:60px}
.screen-react .rb-table th{height:38px;padding:0 4px;background:#fafafb;color:#7a7a80;font-size:13px;font-weight:600;text-align:right}
.screen-react .rb-table th.t-rank{text-align:center}
.screen-react .rb-table th.t-name{text-align:left;padding-left:2px}
.screen-react .rb-table td{height:48px;padding:0 4px;border-top:1px solid var(--line,#ebebeb);color:#222;font-size:15px;text-align:right;white-space:nowrap}
.screen-react .rb-table td.t-rank{color:#8a8d94;font-weight:700;text-align:center}
.screen-react .rb-table td.t-name{padding-left:2px;text-align:left;overflow:hidden;text-overflow:ellipsis}
.screen-react .rb-table td.t-avg{color:#111;font-weight:800}
.screen-react .rb-table tr[data-rank="1"] td.t-rank,.screen-react .rb-table tr[data-rank="2"] td.t-rank,.screen-react .rb-table tr[data-rank="3"] td.t-rank{color:#111;font-weight:800}
.screen-react .rb-table tr.is-me td{background:#f6f0fe}
.screen-react .rb-table tr.is-me td.t-rank{color:var(--purple,#7e38e4)}
.screen-react .rb-table tr.is-me td.t-name{color:#111;font-weight:700}
.screen-react .rb-badge{display:inline-block;margin-left:5px;padding:0 5px;border-radius:4px;background:#ffd43b;color:#3d2c00;font-size:11px;font-weight:800;line-height:17px;vertical-align:1px}
.screen-react .rb-pin-cap{padding:10px 12px 4px;border-top:6px solid #f3f3f5;color:#7a7a80;font-size:13px;font-weight:600}
.screen-react .rb-state{display:flex;flex-direction:column;align-items:center;gap:10px;padding:30px 16px;color:#55555b;font-size:15px;line-height:22px;text-align:center}
.screen-react .rb-unit{margin-top:8px;color:#8a8d94;font-size:13px;text-align:right}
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

/** 기록판을 el 안에 그려요. data = normBoard 모양 | Promise | null.
 *  opts.onRefresh: () => Promise<normBoard | null>   [새로고침] · [다시 시도] (자동으로 다시 부르지 않아요 — 손으로만)
 *  → { el, update(data) } */
export function mountReactBoard(el, data, opts = {}) {
  ensureReactCss();
  const root = h('section', { class: 'rb', 'data-test': 'rboard', 'aria-label': '반응속도 기록판' });
  el.append(root);
  let token = 0;
  let busy = false;
  const local = !API;

  const refreshBtn = () =>
    local || typeof opts.onRefresh !== 'function'
      ? null
      : h('button', { type: 'button', class: 'btn sub small rb-refresh', 'data-test': 'rboard-refresh', onclick: refresh, disabled: busy }, busy ? '불러오는 중' : '새로고침');

  function head(d) {
    return h(
      'div',
      { class: 'rb-head' },
      h(
        'div',
        null,
        h('h1', { class: 'rx-title', 'data-test': 'rboard-head' }, '반응속도 기록판'),
        h('p', { class: 'rb-count', 'data-test': 'rboard-count' }, d ? `지금까지 ${n0(d.n)}번 · ${n0(d.devices)}명` : '지금까지 –번 · –명'),
        h('p', { class: 'rb-sub' }, '폰마다 가장 좋은 평균 한 줄 · 평균이 빠른 순'),
      ),
      refreshBtn(),
    );
  }

  function rowEl(r, adminMe) {
    const badge = r.badge === 'admin' || (r.me && adminMe) ? h('span', { class: 'rb-badge', 'data-test': 'rboard-badge' }, 'admin') : null;
    return h(
      'tr',
      { class: r.me ? 'is-me' : null, 'data-test': 'rboard-row', 'data-me': r.me ? '1' : '0', 'data-rank': String(r.rank) },
      h('td', { class: 't-rank' }, n0(r.rank)),
      h('td', { class: 't-name' }, r.nick, badge),
      h('td', { class: 't-avg' }, secText(r.avg)),
      h('td', null, secText(r.best)),
      h('td', null, secText(r.worst)),
    );
  }

  function table(rows, adminMe) {
    return h(
      'table',
      { class: 'rb-table' },
      h('colgroup', null, h('col', { class: 'c-rank' }), h('col'), h('col', { class: 'c-num' }), h('col', { class: 'c-num' }), h('col', { class: 'c-num' })),
      h('thead', null, h('tr', null, h('th', { class: 't-rank', scope: 'col' }, '순위'), h('th', { class: 't-name', scope: 'col' }, '이름'), h('th', { scope: 'col' }, '평균'), h('th', { scope: 'col' }, '최고'), h('th', { scope: 'col' }, '최저'))),
      h('tbody', null, rows.map((r) => rowEl(r, adminMe))),
    );
  }

  function draw(phase, d) {
    const kids = [head(phase === 'ready' ? d : null)];
    if (local) {
      kids.push(h('div', { class: 'rb-card' }, h('div', { class: 'rb-state', 'data-test': 'rboard-off' }, '로컬 미리보기에서는 기록판을 볼 수 없어요.')));
    } else if (phase === 'loading') {
      kids.push(h('div', { class: 'rb-card' }, h('div', { class: 'rb-state', 'data-test': 'rboard-loading', role: 'status' }, '기록판을 불러오고 있어요')));
    } else if (phase === 'error') {
      kids.push(
        h(
          'div',
          { class: 'rb-card' },
          h(
            'div',
            { class: 'rb-state', 'data-test': 'rboard-error', role: 'alert' },
            '기록판을 불러오지 못했어요',
            typeof opts.onRefresh === 'function' ? h('button', { type: 'button', class: 'btn sub small', 'data-test': 'rboard-retry', onclick: refresh }, '다시 시도') : null,
          ),
        ),
      );
    } else {
      const adminMe = myBadge() === 'admin';
      const card = h('div', { class: 'rb-card' });
      if (d.top.length) card.append(table(d.top, adminMe));
      else card.append(h('div', { class: 'rb-state', 'data-test': 'rboard-empty' }, '아직 기록이 없어요. 첫 기록을 남겨 보세요.'));
      // 내 줄이 목록(최대 50줄)에 없으면 아래에 '내 기록'으로 붙여요
      if (d.me && !d.top.some((r) => r.me)) {
        card.append(h('div', { 'data-test': 'rboard-pin' }, h('p', { class: 'rb-pin-cap' }, '내 기록'), table([d.me], adminMe)));
      }
      kids.push(card, h('p', { class: 'rb-unit' }, '단위: 초 · 최고 = 가장 빠른 한 번 · 최저 = 가장 느린 한 번'));
    }
    root.replaceChildren(...kids);
  }

  function set(next) {
    const my = ++token;
    if (local) {
      draw('off', null);
      return;
    }
    if (next && typeof next.then === 'function') {
      draw('loading', null);
      Promise.resolve(next)
        .catch(() => null)
        .then((v) => {
          if (my !== token || !root.isConnected) return;
          busy = false;
          const d = v && v.norm === true ? v : normBoard(v);
          draw(d ? 'ready' : 'error', d);
        });
      return;
    }
    busy = false;
    const d = next && next.norm === true ? next : normBoard(next);
    draw(d ? 'ready' : 'error', d);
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

  set(data);
  return { el: root, update: set };
}
