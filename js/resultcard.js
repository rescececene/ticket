// 결과 정리와 '결과 이미지'예요. 결과 화면(screens/result.js)이 불러요.
//
//   const sum = summarize(session, { labels: chaos.labels, store })   // 화면·이미지가 같이 쓰는 정리본
//   const canvas = drawCard(sum)                                       // 1000px 폭 그림(글자 34px 이상)
//   await saveCard(canvas, '파일이름.png')                              // 아이폰은 공유 창(사진에 저장), 나머지는 내려받기
//   seatRank('F1-2-5') → { score, label, topPct }                      // 잡은 자리가 얼마나 좋은 자리인가
//   reasonInfo('timeout') → { kind: 'timeout', text: '좌석 선택 시간 8분이 지났어요' }  // 실패 이유 → 쉬운 말
//   adviceLines(sum) → ['들어갔을 때 이미 42%가 팔려 있었어요. …']             // 결과 화면 맨 위 '다음엔 이렇게' 한두 줄
//   순위를 받으면 sum.board = finishRun 결과({ all: { rank, of } … }) → drawCard 가 '전체 ○명 중 ○등' 한 줄을 넣어요.
//
// 바깥 파일을 하나도 안 불러요(글꼴도 기기 기본). 그림은 이 기기 안에서만 만들어요.

import { ZONES, SEATS, STAGE, VIEW, zoneById, parseSeatId, seatById, seatLabel } from './hall.js';
import { SHOW, GRADES } from './show.js';
import { workOf, runTimes } from './store.js';
import { shownRank } from './sim.js';

/** 좌석 선택 제한(ms) — 날짜 화면에 들어간 순간부터 8분(app.js SELECT_LIMIT_MS 와 같아요). */
export const SELECT_LIMIT_MS = 8 * 60 * 1000;

// ── 잡은 자리 좋은 정도 ───────────────────────────────────────
// 설계서 '명당 점수'(1 이 가장 좋음): 같은 묶음 안에서는 앞 열일수록 높아요.
const BANDS = [
  { ids: ['F1', 'F2'], hi: 1.0, lo: 0.94 },
  { ids: ['F3', 'F4'], hi: 0.92, lo: 0.66 },
  { ids: ['B1', 'D1'], hi: 0.74, lo: 0.64 },
  { ids: ['G', 'H'], hi: 0.7, lo: 0.64 },
  { ids: ['C2a'], hi: 0.62, lo: 0.57 },
  { ids: ['B2', 'D2', 'C1a', 'C3a'], hi: 0.56, lo: 0.46 },
  { ids: ['A1', 'A2', 'A3', 'A4', 'E1', 'E2', 'E3', 'E4', 'C1b', 'C2b', 'C3b'], hi: 0.48, lo: 0.3 },
  { ids: ['B1w', 'D1w'], hi: 0.2, lo: 0.2 },
];

let scoreCache = null;

function buildScores() {
  const out = new Float32Array(SEATS.length).fill(0.3);
  for (const band of BANDS) {
    // 같은 이름(C1a·C1b 처럼 층이 나뉜 구역)끼리 열 범위를 이어서 재요
    const span = {};
    for (const id of band.ids) {
      const z = zoneById(id);
      if (!z) continue;
      const last = z.rowStart + z.rows.length - 1;
      const sp = span[z.group] || (span[z.group] = { min: z.rowStart, max: last });
      sp.min = Math.min(sp.min, z.rowStart);
      sp.max = Math.max(sp.max, last);
    }
    for (const id of band.ids) {
      const z = zoneById(id);
      if (!z) continue;
      const sp = span[z.group];
      for (let k = 0; k < z.count; k++) {
        const s = SEATS[z.first + k];
        const t = sp.max > sp.min ? (s.row - sp.min) / (sp.max - sp.min) : 0;
        const width = z.rows[s.row - z.rowStart] || 1;
        const side = width > 1 ? Math.abs(s.num - (width + 1) / 2) / ((width - 1) / 2) : 0;
        // 같은 열이면 가운데가 아주 조금 더 좋아요(순서만 가르는 정도)
        out[z.first + k] = band.hi - (band.hi - band.lo) * t - side * 0.004;
      }
    }
  }
  return out;
}

function scores() {
  if (!scoreCache) {
    // 배치도(hall.js)에 좌석마다 명당 점수(want)가 있으면 그걸 써요(sim 이 파는 순서와 같아요). 없으면 위 표로 계산.
    const have = SEATS.length > 0 && SEATS.every((s) => Number.isFinite(s.want));
    scoreCache = have ? Float32Array.from(SEATS, (s) => s.want) : buildScores();
  }
  return scoreCache;
}

/** 좌석 아이디 → { score: 0~1(1 이 명당), label: '최고 명당' …, topPct: 전체 좌석 중 상위 몇 %, wheel } | null */
export function seatRank(seatId) {
  const s = seatById(seatId);
  if (!s) return null;
  const all = scores();
  const mine = all[s.idx];
  let better = 0;
  for (let i = 0; i < all.length; i++) if (all[i] > mine) better++;
  const topPct = Math.max(1, Math.ceil(((better + 1) / all.length) * 100));
  const z = zoneById(s.zone);
  const wheel = !!z && z.grade === 'wheel';
  let label;
  if (wheel) label = '휠체어석';
  else if (mine >= 0.9) label = '최고 명당';
  else if (mine >= 0.72) label = '명당';
  else if (mine >= 0.58) label = '좋은 자리';
  else if (mine >= 0.45) label = '괜찮은 자리';
  else label = '먼 자리';
  return { score: mine, label, topPct, wheel };
}

/** 잡은 자리 '상위 ○%' 글 — 50% 이하일 때만('상위 85%'는 거의 꼴찌라는 뜻이라 헷갈려요). 넘거나 휠체어석이면 ''. */
export function seatPctText(rank) {
  if (!rank || rank.wheel) return '';
  const p = Number(rank.topPct);
  return Number.isFinite(p) && p >= 1 && p <= 50 ? `상위 ${Math.round(p)}%` : '';
}

/** 결과 이미지 알약 글: '명당 · 상위 12%' · '먼 자리'. 휠체어석은 좌석 이름에 이미 '휠체어석'이 있어서 ''(안 그려요). */
export function seatPill(rank) {
  if (!rank || rank.wheel) return '';
  const pct = seatPctText(rank);
  return pct ? `${rank.label} · ${pct}` : rank.label || '';
}

/** 한 판 기록(run)의 자리 점수(최고 기록용). 자리가 없으면 -1. */
export function runSeatScore(run) {
  const id = run && Array.isArray(run.seats) ? run.seats[0] : null;
  const s = id ? seatById(id) : null;
  return s ? scores()[s.idx] : -1;
}

// ── 단계별 시간(타임라인) ─────────────────────────────────────
// 색은 앱에서 그 단계를 떠올리게 하는 색이에요(대기열 남색 글 · 보안문자 짙은 회색 단추 · 좌석 연두 칸 · 결제 보라 단추).
// 붙어 있는 단계끼리 잘 갈리게 골랐어요.
export const PHASES = Object.freeze([
  { key: 'open', label: '예매하기', color: '#c9b3ff', screens: ['open'] },
  { key: 'queue', label: '대기열', color: '#4450c8', screens: ['queue'] },
  { key: 'date', label: '날짜', color: '#12a5a0', screens: ['date'] },
  { key: 'captcha', label: '보안문자', color: '#4c505c', screens: ['captcha'] },
  { key: 'seat', label: '좌석', color: '#8dc63f', screens: ['zone', 'seat'] },
  { key: 'pay', label: '결제', color: '#7e38e4', screens: ['pay'] },
]);
export const LOAD = Object.freeze({ key: 'load', label: '화면 넘어갈 때 기다림', color: '#c9ccd3' });
/** 예매하기 단계를 둘로 나눈 조각(session.openInfo): 버튼이 늦게 열린 시간 · 열린 뒤 내가 누르기까지. */
export const OPEN_PARTS = Object.freeze([
  { key: 'btnLate', label: '버튼 늦게 열림', color: '#d9ccf6', fine: true },
  { key: 'react', label: '내 반응', color: '#a77ff0', fine: true },
]);
const ALL_PARTS = [...OPEN_PARTS, ...PHASES, LOAD];
/** 조각 이름 → { key, label, color, fine? } (fine: 짧아서 소수 둘째 자리까지 보여요) */
export function phaseInfo(key) {
  return ALL_PARTS.find((p) => p.key === key) || LOAD;
}

const num0 = (v) => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Math.max(0, Number(v)));

/** 예매하기 누른 때의 두 숫자 → { btnLateMs, reactMs, netMs } (모르면 null).
 *  open.js 가 남긴 session.openInfo 가 기준이고, 없으면 log.open(btnLateMs · reactMs · 예전 lateMs)과 렉 '버튼 늦게 열림'으로 채워요. */
export function openFacts(s) {
  const oi = s && s.openInfo && typeof s.openInfo === 'object' ? s.openInfo : null;
  const L = (s && s.log) || {};
  const lo = L.open || {};
  let btnLateMs = oi ? num0(oi.btnLateMs) : null;
  let reactMs = oi ? num0(oi.reactMs) : null;
  let netMs = oi ? num0(oi.netMs) : null;
  // 새로고침하면 openInfo 는 없어도 log.open 에 같은 값이 남아 있어요(open.js 가 둘 다 적어요)
  if (btnLateMs == null) btnLateMs = num0(lo.btnLateMs);
  if (reactMs == null) reactMs = num0(lo.reactMs);
  if (netMs == null) netMs = num0(lo.netMs);
  if (reactMs == null) reactMs = num0(lo.lateMs);
  if (btnLateMs == null && reactMs != null) {
    const lg = (s && s.lags) || {};
    const u = num0(lg.unlock && lg.unlock.ms) || 0;
    const st = num0(lg.stuck && lg.stuck.ms) || 0;
    btnLateMs = u + st;
  }
  return { btnLateMs, reactMs, netMs };
}

const phaseOf = (screen) => {
  const p = PHASES.find((x) => x.screens.includes(screen));
  return p ? p.key : null;
};

/** 세션 → { total, segs: [{ key, start, end }](오픈부터 ms), sums: { key: ms } } */
export function timeline(s) {
  const o = s.outcome || {};
  const t0 = Number(s.openAt) || 0;
  const t1 = Number.isFinite(o.at) ? o.at : t0 + (Number(o.totalMs) || 0);
  let raw = [];
  for (const e of s.trail || []) {
    const key = phaseOf(e && e.screen);
    if (!key) continue;
    const a = Math.max(e.at, t0);
    const b = Math.min(e.until, t1);
    if (b > a) raw.push({ key, start: a - t0, end: b - t0 });
  }
  for (const l of s.loads || []) {
    if (!l || !(l.ms > 0)) continue;
    const a = Math.max(l.at, t0);
    const b = Math.min(l.at + l.ms, t1);
    if (b > a) raw.push({ key: LOAD.key, start: a - t0, end: b - t0 });
  }
  if (!raw.length) raw = fallbackSegs(s);
  raw.sort((x, y) => x.start - y.start);
  let segs = [];
  for (const r of raw) {
    const last = segs[segs.length - 1];
    if (last && last.key === r.key && r.start - last.end < 60) last.end = Math.max(last.end, r.end);
    else segs.push({ ...r });
  }
  segs = splitOpen(segs, openFacts(s));
  const sums = {};
  for (const g of segs) sums[g.key] = (sums[g.key] || 0) + (g.end - g.start);
  const end = segs.length ? segs[segs.length - 1].end : 0;
  const total = Math.max(1, Number(o.totalMs) || 0, end);
  return { total, segs, sums };
}

/** 오픈 직후 '예매하기' 조각을 [버튼 늦게 열림][내 반응][나머지 예매하기]로 나눠요(첫 조각이 오픈 순간부터일 때만). */
function splitOpen(segs, facts) {
  const i = segs.findIndex((g) => g.key === 'open');
  if (i < 0 || facts.reactMs == null) return segs;
  const g = segs[i];
  if (g.start > 60) return segs;
  const len = g.end - g.start;
  const late = Math.min(len, facts.btnLateMs || 0);
  let react = Math.min(len - late, facts.reactMs);
  let rest = len - late - react;
  if (rest < 60) {
    // 남은 조각이 아주 짧으면 막대에서만 '내 반응'에 붙여요(목록 숫자는 openInfo 그대로)
    react += rest;
    rest = 0;
  }
  const parts = [];
  let at = g.start;
  if (late >= 1) parts.push({ key: 'btnLate', start: at, end: (at += late) });
  if (react >= 1) parts.push({ key: 'react', start: at, end: (at += react) });
  if (rest >= 1) parts.push({ key: 'open', start: at, end: g.end });
  if (!parts.length) return segs;
  parts[parts.length - 1].end = g.end;
  return [...segs.slice(0, i), ...parts, ...segs.slice(i + 1)];
}

/** 짧은 조각(버튼 늦게 열림·내 반응)은 10초 안이면 '0.32초', 넘으면 보통 시간 글('41.6초'). */
const fine = (ms) => (ms < 10000 ? sec2(ms) : dur(ms));

/** 타임라인 목록 줄(화면·이미지가 같이 써요): [{ key, label, color, ms, text }] — 흐름 순서.
 *  '버튼 늦게 열림'·'내 반응'은 오픈 기록(openFacts)이 있으면 늘 둘 다 보여요(숫자는 기록 그대로). 나머지는 0 인 것을 빼요. */
export function legendRows(tl, facts = null) {
  const rows = [];
  const f = facts && facts.reactMs != null ? facts : null;
  if (f) {
    const late = f.btnLateMs || 0;
    rows.push({ ...OPEN_PARTS[0], ms: late, text: late < 5 ? '없음' : fine(late) });
    rows.push({ ...OPEN_PARTS[1], ms: f.reactMs, text: f.reactMs < 10000 ? sec3(f.reactMs) : dur(f.reactMs) });
  }
  for (const p of [...(f ? [] : OPEN_PARTS), ...PHASES, LOAD]) {
    const ms = tl.sums[p.key] || 0;
    // 0.05초도 안 되는 줄은 '0.0초'로만 보여서 빼요(예: 화면 넘어갈 때 기다림 0.0초)
    if (!(ms > 0) || (!p.fine && ms < 50) || (p.key === 'open' && f && ms < 50)) continue;
    // '내 반응' 바로 아래라 헷갈리지 않게: 누른 뒤 사이트가 넘어가기까지 기다린 시간
    rows.push({ key: p.key, label: p.key === 'open' && f ? '누른 뒤 기다림' : p.label, color: p.color, ms, text: p.fine ? fine(ms) : dur(ms) });
  }
  return rows;
}

/** 지나온 길 기록이 없을 때(?screen=result 같은 시험) 화면별 머문 시간으로 그럴듯하게 늘어놓아요. */
function fallbackSegs(s) {
  const t = s.time || {};
  const L = s.log || {};
  const parts = [
    ['open', L.open && Number.isFinite(L.open.lateMs) ? L.open.lateMs : 0],
    ['queue', t.queue || 0],
    ['date', t.date || 0],
    ['captcha', t.captcha || 0],
    ['seat', (t.zone || 0) + (t.seat || 0)],
    ['pay', t.pay || 0],
  ].filter(([, ms]) => ms > 0);
  const loadEach = parts.length > 1 ? (Number(s.lagMs) || 0) / (parts.length - 1) : 0;
  const out = [];
  let at = 0;
  parts.forEach(([key, ms], i) => {
    if (i > 0 && loadEach > 0) {
      out.push({ key: LOAD.key, start: at, end: at + loadEach });
      at += loadEach;
    }
    out.push({ key, start: at, end: at + ms });
    at += ms;
  });
  return out;
}

// ── 렉으로 잃은 것 ───────────────────────────────────────────
const LABEL_FIX = { sold: '이미 선택된 좌석', bounce: '결제 튕김' };

/** session.lags → [{ kind, label, ms, n }] (잃은 시간이 큰 것부터) */
export function lagRows(s, labels = {}) {
  const out = [];
  for (const [kind, v] of Object.entries(s.lags || {})) {
    const ms = Math.max(0, Number(v && v.ms) || 0);
    const n = Math.max(0, Number(v && v.n) || 0);
    if (!ms && !n) continue;
    out.push({ kind, label: LABEL_FIX[kind] || labels[kind] || kind, ms, n });
  }
  const missed = (s.log && s.log.seat && s.log.seat.missed) || 0;
  if (missed > 0 && !out.some((r) => r.kind === 'sold')) out.push({ kind: 'sold', label: LABEL_FIX.sold, ms: 0, n: missed });
  out.sort((a, b) => b.ms - a.ms || b.n - a.n);
  return out;
}

/** 0.1초 단위로 반올림한 ms(화면에 보이는 숫자 그대로). */
const tenthMs = (ms) => Math.round(Math.max(0, Number(ms) || 0) / 100) * 100;

/** '렉 때문에 잃은 시간' 합계(ms) = 줄마다 보이는 숫자(0.1초 단위)의 합 — 보이는 줄을 더하면 이 숫자가 돼요.
 *  (실제 예매 시간 계산은 반올림 전 합 sum.lagMs 그대로예요.) */
export function lagShownMs(rows) {
  return (rows || []).reduce((a, r) => a + tenthMs(r && r.ms), 0);
}

/** 결과 이미지에 그릴 렉 줄: max(7)줄까지는 그대로, 넘으면 앞 (max − 1)줄 + 나머지를 합친 '그 밖' 한 줄(○초 · ○번).
 *  그래서 보이는 줄의 합이 늘 빨간 합계(lagShownMs)와 같아요(12-05 검수: 예전엔 6줄만 그려서 합이 안 맞았어요). */
export function cardLagRows(rows, max = 7) {
  const list = Array.isArray(rows) ? rows : [];
  if (list.length <= max) return list;
  const keep = list.slice(0, Math.max(0, max - 1));
  const rest = list.slice(keep.length);
  return [...keep, { kind: 'etc', label: '그 밖', ms: lagShownMs(rest), n: rest.reduce((a, r) => a + Math.max(0, Number(r.n) || 0), 0) }];
}

// ── 글자 ────────────────────────────────────────────────────
export function dur(ms) {
  // 0.1초 단위로 먼저 반올림해요(59.95초가 '60.0초', 479.95초가 '7분 60.0초'로 보이지 않게 — 순위 칸 글과 같아요)
  // 분·초를 한글로 쓸 때는 초 앞에 0 을 안 붙여요('1분 1.2초' — 12-05 검수, 순위 칸 board-view.js dur 와 같은 글)
  const t = Math.round(Math.max(0, Number(ms) || 0) / 100);
  if (t < 600) return `${(t / 10).toFixed(1)}초`;
  const m = Math.floor(t / 600);
  const rest = (t - m * 600) / 10;
  return `${m}분 ${rest.toFixed(1)}초`;
}

/** 실제 예매 시간(ms) = 전체 − 렉으로 잃은 시간. 순위 서버와 같은 식이에요(store.js workOf 하나를 같이 써요):
 *  뺄 수 있는 렉은 전체의 60% · (전체 − 10초)까지만(0 아래면 0). 대기열에서 기다린 시간은 렉이 아니라 그대로 들어가요. */
export function workMs(totalMs, lagMs) {
  return workOf(totalMs, lagMs);
}

/** 내 최고 기록 글 조각 — 처음 화면·결과 화면·결과 이미지가 같은 글: { work: '실제 45.1초', total: '(전체 1분 27.2초)' } | null(시간을 모르는 판).
 *  화면에서는 두 조각 사이에서만 줄이 바뀌게 따로 감싸요. */
export function bestParts(run) {
  const t = runTimes(run);
  return t ? { work: `실제 ${dur(t.work)}`, total: `(전체 ${dur(t.total)})` } : null;
}

/** 내 최고 기록 한 줄: '실제 45.1초 (전체 1분 27.2초)'. 시간을 모르면 ''. */
export function bestText(run) {
  const p = bestParts(run);
  return p ? `${p.work} ${p.total}` : '';
}

/** 결과 화면·결과 이미지에 보일 시간 { work: 실제 예매 시간, total: 전체 시간 }.
 *  순위 서버가 이 판을 저장하고 돌려준 값(sum.serverTime)이 있으면 그걸, 없으면 이 기기에서 잰 전체 − 렉(같은 식). */
export function timeOf(sum) {
  const st = sum && sum.serverTime;
  if (st && Number.isFinite(st.work) && Number.isFinite(st.total)) return { work: st.work, total: st.total };
  const total = (sum && Number(sum.totalMs)) || 0;
  return { work: workMs(total, sum && sum.lagMs), total };
}

/** 내 반응 → '0.234초'(0.001초까지 — 12-04 사용자 "0.01단위가 가장작은거같아") */
export function sec3(ms) {
  return `${(Math.round(Math.max(0, Number(ms) || 0)) / 1000).toFixed(3)}초`;
}

/** 짧은 시간(반응 등) → '0.32초' */
export function sec2(ms) {
  return `${(Math.max(0, Number(ms) || 0) / 1000).toFixed(2)}초`;
}

/** 실패 이유(app.js·화면이 넘긴 값) → { kind: 'timeout' | 'soldout' | 'other' | 'none', text: 결과 화면에 보일 쉬운 말 }.
 *  'timeout' = 좌석 선택 제한 8분이 지남, 'soldout' = 매진. 예전 글(…초과되었습니다, …매진됐어요, …팔렸어요)도 같은 뜻으로 읽어요. */
export function reasonInfo(reason) {
  const r = String(reason || '').trim();
  if (!r) return { kind: 'none', text: '좌석을 잡지 못했어요' };
  if (r === 'timeout' || /시간.*(초과|지났)/.test(r)) return { kind: 'timeout', text: '좌석 선택 시간 8분이 지났어요' };
  if (r === 'soldout' || /매진|팔렸|남은 (좌석|자리)가 없/.test(r)) return { kind: 'soldout', text: '매진됐어요' }; // '매진'이 이미 '모두 팔림'(12-05 겹말 고침)
  if (/^[a-z][a-z0-9_-]*$/i.test(r)) return { kind: 'other', text: '좌석을 잡지 못했어요' }; // 모르는 이름표는 영어로 보이지 않게
  return { kind: 'other', text: r };
}

export function lagValue(r) {
  if (r.ms > 0) return r.n > 1 ? `${dur(r.ms)} · ${r.n}번` : dur(r.ms);
  return `${r.n}번`;
}

export function dateText(dateId) {
  const d = SHOW.dates.find((x) => x.id === dateId);
  return d ? `${d.ymd.replace(/-/g, '.')} (${d.day}) ${SHOW.round || '1회'}` : '';
}

// ── 처음 대기 순서 ───────────────────────────────────────────
/** 화면에 보인 '처음 대기 순서'(1부터) | null.
 *  대기 화면이 처음 그린 숫자(log.queue.firstShown — queue.js 가 적어요)가 있으면 그것(12-05 검수: 결과 숫자가 화면에서 본 적 없는
 *  더 큰 숫자였어요). 대기 화면을 건너뛴 판은 [예매하기]를 누른 순간 순번의 0.15배(shownRank — 12-06). 순위 서버 queue_rank(board.js)와 같아요. */
export function queueShownOf(s) {
  const q = (s && s.log && s.log.queue) || {};
  const first = q.firstShown;
  if (typeof first === 'number' && Number.isFinite(first) && first >= 1) return Math.round(first);
  return Number.isFinite(q.rank) ? shownRank(q.rank) : null;
}

// ── 다음엔 이렇게(결과 화면 맨 위 한두 줄) ─────────────────────
/** 예매율(0~1) → 화면 정수 %. 대기 화면(queue.js ratePct)과 같은 규칙: 하나라도 팔렸으면 0% 가 아니고, 다 안 팔렸으면 99% 까지. */
function soldPct(share) {
  const x = Math.max(0, Math.min(1, Number(share) || 0));
  if (x >= 1) return 100;
  if (x > 0 && x < 0.005) return 1;
  return Math.min(99, Math.round(x * 100));
}

const HAND_PHASES = Object.freeze(['date', 'captcha', 'seat', 'pay']); // 들어간 뒤 내 손으로 하는 단계
const PLACE = Object.freeze({ date: '날짜 화면에서', captcha: '보안문자 화면에서', seat: '좌석 화면에서', pay: '결제 화면에서' });
const FAST_REACT_MS = 100; // 이보다 빠른 반응이면 '반응을 줄이라'는 말은 하지 않아요(12-08 저녁 200 → 100: 자리가 31~35초에 빠져서 0.1~0.2초 반응은 대기 순서부터 늦어요)

/** 결과 화면 맨 위 '다음엔 이렇게' 한두 줄(해요체). 숫자는 이 판 기록(정리본)에서만 가져와요.
 *  매진: 들어갔을 때 팔린 비율(sum.entrySold) + 이번 정각 반응(반응이 0.2초 안이면 반응 대신 들어간 뒤 날짜 · 보안문자 시간) · 8분 초과: 8분이 언제부터인지 + 가장 오래 머문 화면 ·
 *  성공: 대기열 통과 뒤 걸린 시간(날짜 · 보안문자 · 좌석 · 결제 — 12-10 사용자: '들어간 뒤 손 시간'이 무슨 말인지 모르겠어 → 이 말로) · 보안문자를 틀렸으면 마지막으로 틀린 정답과 친 글(sum.captchaMiss). */
export function adviceLines(sum) {
  if (!sum) return [];
  const out = [];
  const sums = (sum.tl && sum.tl.sums) || {};
  if (sum.ok) {
    // 아래 '단계별 시간' 목록과 같은 숫자(0.1초 단위)끼리 더해요
    const parts = HAND_PHASES.map((k) => ({ k, ms: tenthMs(sums[k]) })).filter((p) => p.ms > 0);
    if (parts.length) {
      const all = parts.reduce((a, p) => a + p.ms, 0);
      out.push(`대기열 통과 뒤 걸린 시간 ${dur(all)}(${parts.map((p) => `${phaseInfo(p.k).label} ${dur(p.ms)}`).join(' · ')})`);
    }
  } else if (sum.reasonKind === 'soldout') {
    const pct = sum.entrySold == null ? 0 : soldPct(sum.entrySold);
    const react = sum.open && sum.open.reactMs != null ? sec3(sum.open.reactMs) : null;
    const first = pct > 0 ? `들어갔을 때 이미 ${pct}%가 팔려 있었어요. ` : '';
    // 반응이 0.1초 안인데 매진이면 승부는 반응이 아니라 대기열 통과 뒤 걸린 시간이에요(12-08 저녁: 자리 대부분이 오픈 30~35초에 나가서 반응이 0.1초 안이어도 3판 중 2판은 놓쳐요)
    const fast = react && Number(sum.open.reactMs) < FAST_REACT_MS;
    if (fast) {
      const hand = tenthMs(sums.date) + tenthMs(sums.captcha);
      out.push(`${first}반응(${react})은 빨랐으니 대기열 통과 뒤 ${hand > 0 ? `날짜 · 보안문자(이번 ${dur(hand)})를` : '날짜 · 보안문자를'} 더 빨리 넘기는 게 가장 커요.`);
    } else out.push(`${first}정각 반응${react ? `(이번 ${react})` : ''}을 줄이는 게 가장 커요.`);
  } else if (sum.reasonKind === 'timeout') {
    // 실패 이유 줄('좌석 선택 시간 8분이 지났어요')을 되풀이하지 않고, 8분이 언제부터인지와 가장 오래 머문 화면을 알려 줘요
    let top = null;
    for (const k of HAND_PHASES) if (tenthMs(sums[k]) > 0 && (!top || sums[k] > sums[top])) top = k;
    out.push(`8분은 날짜 화면에 들어간 순간부터 시작돼요.${top ? ` 이번엔 ${PLACE[top]} ${dur(sums[top])} 머물렀어요.` : ''}`);
  }
  const w = sum.captchaMiss;
  if (w && w.answer) out.push(`보안문자 정답 ${w.answer} · 친 글 ${w.typed || '없음'}`);
  return out;
}

/** 보안문자 마지막 오답 { answer, typed } | null — log.captcha.wrongs(보안문자 화면이 적어요)가 있을 때만. */
function captchaMissOf(L) {
  const list = L && L.captcha && Array.isArray(L.captcha.wrongs) ? L.captcha.wrongs : [];
  const clean = (v) => (typeof v === 'string' ? v.replace(/\s+/g, '').slice(0, 12) : '');
  for (let i = list.length - 1; i >= 0; i--) {
    const w = list[i];
    if (!w || typeof w !== 'object') continue;
    const answer = clean(w.answer);
    if (answer) return { answer, typed: clean(w.typed) };
  }
  return null;
}

// ── 정리본 ──────────────────────────────────────────────────
/** 결과 화면과 결과 이미지가 같이 쓰는 정리본.
 *  soldShare: (t) => 0~1 예매율(sim.soldShare) — 주면 들어갔을 때(날짜 화면에 들어간 때 = deadlineAt − 8분) 팔린 비율을 entrySold 에 적어요. */
export function summarize(s, { labels = {}, store = null, soldShare = null } = {}) {
  const o = s.outcome || { ok: false, reason: '', totalMs: 0 };
  const L = s.log || {};
  let entrySold = null;
  if (typeof soldShare === 'function' && Number.isFinite(s.deadlineAt)) {
    try {
      const v = Number(soldShare(s.deadlineAt - SELECT_LIMIT_MS));
      entrySold = Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : null;
    } catch {
      entrySold = null;
    }
  }
  const seatId = (s.seats || [])[0] || null;
  let seat = null;
  if (seatId) {
    const p = parseSeatId(seatId);
    const z = p && zoneById(p.zone);
    if (z) {
      const grade = GRADES[z.grade] || GRADES.general;
      seat = { id: seatId, label: seatLabel(seatId), zone: z, grade: grade.label, gradeId: z.grade, price: z.price, rank: seatRank(seatId) };
    }
  }
  const tl = timeline(s);
  const lags = lagRows(s, labels);
  const lagMs = lags.reduce((a, r) => a + r.ms, 0);
  const saved = s.saved || {};
  const tally = store && typeof store.tally === 'function' ? store.tally(s.diff) : null;
  const lastPhase = [...tl.segs].reverse().find((g) => g.key !== LOAD.key);
  const why = reasonInfo(o.reason);
  return {
    ok: !!o.ok,
    reason: o.reason || '',
    reasonKind: o.ok ? null : why.kind,
    why: o.ok ? '' : why.text,
    open: openFacts(s),
    board: null, // 순위 서버 답(finishRun) — 결과 화면이 받으면 채워요
    serverTime: null, // 순위 서버가 잰 { work: 실제 예매 시간, total: 전체 } — 받으면 결과 화면이 채워요(timeOf)
    totalMs: Number(o.totalMs) || 0,
    diff: s.diff,
    date: dateText(s.date),
    seat,
    tl,
    lags,
    lagMs,
    lastPhase: lastPhase ? PHASES.find((p) => p.key === lastPhase.key) || (OPEN_PARTS.some((p) => p.key === lastPhase.key) ? PHASES[0] : null) : null,
    lateMs: L.open && Number.isFinite(L.open.lateMs) ? L.open.lateMs : null,
    rank: L.queue && Number.isFinite(L.queue.rank) ? L.queue.rank : null,
    queueShown: queueShownOf(s), // 화면에 보인 처음 대기 순서(1부터)
    entrySold, // 들어갔을 때(날짜 화면) 예매율 0~1 | null
    captchaMiss: captchaMissOf(L), // 보안문자 마지막 오답 { answer, typed } | null
    captchaWrong: (L.captcha && L.captcha.wrong) || 0,
    seatTries: (L.seat && L.seat.tries) || 0,
    seatMissed: (L.seat && L.seat.missed) || 0,
    isBest: !!saved.isBest,
    best: saved.best || null,
    prev: saved.prev || null,
    tally,
    at: Date.now(),
  };
}

/** 순위 서버 답 → '전체 ○명 중 ○등' (성공한 판이고 이번 판 전체 등수 all.rank 를 받았을 때만, 아니면 '').
 *  11-28 '오늘' 순위를 없애고 전체 순위 하나로 통일했어요. */
export function boardLine(sum) {
  const a = sum && sum.ok && sum.board && sum.board.all;
  if (!a || a.rank == null) return '';
  const rank = Number(a.rank);
  const of = Number(a.of);
  if (!Number.isFinite(rank) || rank < 1) return '';
  if (Number.isFinite(of) && of >= rank) return `전체 ${of.toLocaleString('ko-KR')}명 중 ${rank.toLocaleString('ko-KR')}등`;
  return `전체 ${rank.toLocaleString('ko-KR')}등`;
}

// ── 결과 이미지(캔버스) ──────────────────────────────────────
const FONT = '"Apple SD Gothic Neo", "Malgun Gothic", "Noto Sans KR", sans-serif';
const C = {
  ink: '#111214',
  ink2: '#4f535e',
  ink3: '#636366', // 아래 띠(#f5f5f7) 위 '연습 기록이에요' 글도 대비 4.5:1 넘게(예전 #8b9099 는 2.9:1)
  rule: '#e6e6ea',
  paper: '#ffffff',
  paper2: '#f5f5f7',
  pp: '#7e38e4',
  ppSoft: '#f3ecfd',
  bad: '#e8344e',
};
const W = 1000;
const PAD = 64;

function font(px, weight = 700) {
  return `${weight} ${px}px ${FONT}`;
}

function roundRect(g, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  g.beginPath();
  g.moveTo(x + rr, y);
  g.arcTo(x + w, y, x + w, y + h, rr);
  g.arcTo(x + w, y + h, x, y + h, rr);
  g.arcTo(x, y + h, x, y, rr);
  g.arcTo(x, y, x + w, y, rr);
  g.closePath();
}

/** 좌석 이름을 두 줄로: ['1층 B1구역 휠체어석', '1열 1번'] — 구역 이름과 열·번호 사이에서 나눠요. */
function seatLabelLines(seat) {
  const label = String((seat && seat.label) || '');
  const zn = seat && seat.zone && seat.zone.name ? String(seat.zone.name) : '';
  if (zn && label.startsWith(zn) && label.length > zn.length) return [zn, label.slice(zn.length).trim()];
  const i = label.lastIndexOf(' ', Math.ceil(label.length / 2));
  return i > 0 ? [label.slice(0, i), label.slice(i + 1)] : [label];
}

/** 글자가 maxW 보다 길면 줄여요(…). */
function fit(g, text, maxW) {
  if (g.measureText(text).width <= maxW) return text;
  let t = text;
  while (t.length > 1 && g.measureText(`${t}…`).width > maxW) t = t.slice(0, -1);
  return `${t}…`;
}

function stripes(g, x, y, w, h, color) {
  g.save();
  g.beginPath();
  g.rect(x, y, w, h);
  g.clip();
  g.strokeStyle = color;
  g.lineWidth = 6;
  for (let k = -h; k < w + h; k += 16) {
    g.beginPath();
    g.moveTo(x + k, y + h);
    g.lineTo(x + k + h, y);
    g.stroke();
  }
  g.restore();
}

/** 미니 배치도(무대 + 구역, 내 구역은 보라, 내 자리는 점). */
function drawMap(g, x, y, w, sum) {
  const vx = VIEW.x;
  const vy = VIEW.y;
  const vw = VIEW.w;
  const vh = VIEW.h;
  const k = w / vw;
  const h = vh * k;
  g.save();
  g.translate(x, y);
  g.scale(k, k);
  g.translate(-vx, -vy);
  const poly = (pts) => {
    g.beginPath();
    pts.forEach(([px, py], i) => (i ? g.lineTo(px, py) : g.moveTo(px, py)));
    g.closePath();
  };
  poly(STAGE.poly);
  g.fillStyle = '#d9cff7';
  g.fill();
  const mine = sum.seat ? sum.seat.zone : null;
  for (const z of ZONES) {
    // 구역 하나가 조각 여러 개일 수 있어요(B1 은 세모 둘 — 12-10 진짜 좌석 자료)
    for (const piece of z.polys || [z.poly]) {
      poly(piece);
      g.fillStyle = mine && z.id === mine.id ? C.pp : '#e9e9ee'; // 내 구역만 보라(같은 이름의 다른 층 구역은 안 칠해요)
      g.fill();
      g.lineWidth = 3;
      g.strokeStyle = '#ffffff';
      g.stroke();
    }
  }
  // 무대 글자 'STAGE'(결과 화면 그림과 같은 흰 굵은 글자) — 그림 글자 34px 이상 규칙대로 실제 크기 34px(배치도 비율 k 로 나눠요)
  g.font = font(Math.ceil(34 / k), 800);
  g.fillStyle = '#ffffff';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(STAGE.label || 'STAGE', STAGE.cx, STAGE.cy);
  if (sum.seat) {
    const s = seatById(sum.seat.id);
    if (s) {
      g.beginPath();
      g.arc(s.x, s.y, 13, 0, Math.PI * 2);
      g.fillStyle = '#ffffff';
      g.fill();
      g.lineWidth = 7;
      g.strokeStyle = C.ink;
      g.stroke();
    }
  }
  g.restore();
  return h;
}

/** 정리본 → 1000px 폭 캔버스. 글자는 모두 34px 이상이에요. */
export function drawCard(sum, { diffLabel = '' } = {}) {
  const canvas = document.createElement('canvas');
  const g = canvas.getContext('2d');
  const inner = W - PAD * 2;
  // 높이를 먼저 재요(같은 순서로 두 번: 재기 → 그리기)
  const plan = (draw) => {
    let y = 0;
    // 맨 위 검은 띠 — 제목은 자르지 않아요('연습' 글자가 늘 보이게): 40px 에서 34px 까지 줄여 보고, 그래도 길면 두 줄
    const title = `${SHOW.name} 예매 연습`;
    const titleW = inner - 170; // 오른쪽 '연습용' 자리
    let tSize = 40;
    g.font = font(tSize, 800);
    while (tSize > 34 && g.measureText(title).width > titleW) g.font = font((tSize -= 2), 800);
    const titleLines = g.measureText(title).width > titleW ? [SHOW.name, '예매 연습'] : [title];
    const bandH = titleLines.length > 1 ? 172 : 132;
    if (draw) {
      g.fillStyle = C.ink;
      g.fillRect(0, 0, W, bandH);
      g.fillStyle = '#ffffff';
      g.textBaseline = 'middle';
      g.textAlign = 'left';
      if (titleLines.length > 1) {
        g.fillText(fit(g, titleLines[0], titleW), PAD, bandH / 2 - 24);
        g.fillText(fit(g, titleLines[1], titleW), PAD, bandH / 2 + 24);
      } else {
        g.fillText(title, PAD, bandH / 2);
      }
      g.font = font(34, 700);
      const tag = '연습용';
      const tw = g.measureText(tag).width + 36;
      roundRect(g, W - PAD - tw, bandH / 2 - 27, tw, 54, 27);
      g.fillStyle = 'rgba(255,255,255,0.16)';
      g.fill();
      g.fillStyle = '#ffffff';
      g.textAlign = 'center';
      g.fillText(tag, W - PAD - tw / 2, bandH / 2 + 1);
    }
    y = bandH + 64;

    // 성공·실패
    const mapW = 300;
    const textW = sum.ok && sum.seat ? inner - mapW - 32 : inner;
    const topY = y;
    if (draw) {
      g.textAlign = 'left';
      g.textBaseline = 'alphabetic';
      g.font = font(92, 800);
      g.fillStyle = sum.ok ? C.pp : C.ink;
      g.fillText(sum.ok ? '예매 성공' : '예매 실패', PAD, y + 84);
    }
    y += 84 + 36;
    if (sum.ok && sum.seat) {
      // 좌석 이름은 자르지 않아요(열·번호가 핵심): 46px 에서 36px 까지 줄여 보고, 그래도 길면 두 줄(구역 / 열·번호) — 제목과 같은 방식
      let sSize = 46;
      g.font = font(sSize, 800);
      while (sSize > 36 && g.measureText(sum.seat.label).width > textW) g.font = font((sSize -= 2), 800);
      const seatLines = g.measureText(sum.seat.label).width > textW ? seatLabelLines(sum.seat) : [sum.seat.label];
      const lineH = Math.round(sSize * 1.22);
      if (draw) {
        g.fillStyle = C.ink;
        seatLines.forEach((t, i) => g.fillText(fit(g, t, textW), PAD, y + 40 + i * lineH));
      }
      y += 40 + (seatLines.length - 1) * lineH + 22;
      // 휠체어석은 좌석 이름에 이미 '휠체어석'이 있어서 둘째 줄은 날짜만(12-05 검수: 이름 · 등급 줄 · 알약에 세 번 나왔어요)
      const wheel = sum.seat.gradeId === 'wheel' || !!(sum.seat.rank && sum.seat.rank.wheel);
      if (draw) {
        g.font = font(36, 600);
        g.fillStyle = C.ink2;
        g.fillText(fit(g, wheel ? sum.date : `${sum.date} · ${sum.seat.grade}`, textW), PAD, y + 34);
      }
      y += 34 + 30;
      const pill = seatPill(sum.seat.rank); // '명당 · 상위 12%' · '먼 자리'(상위 %는 50% 이하만) · 휠체어석은 ''
      if (pill) {
        if (draw) {
          g.font = font(36, 800);
          const pw = Math.min(textW, g.measureText(pill).width + 44);
          roundRect(g, PAD, y, pw, 64, 32);
          g.fillStyle = C.ppSoft;
          g.fill();
          g.fillStyle = C.pp;
          g.textBaseline = 'middle';
          g.fillText(fit(g, pill, pw - 44), PAD + 22, y + 33);
          g.textBaseline = 'alphabetic';
        }
        y += 64;
      }
      const mapH = draw ? drawMap(g, W - PAD - mapW, topY + 8, mapW, sum) : (VIEW.h / VIEW.w) * mapW;
      y = Math.max(y, topY + 8 + mapH);
    } else {
      const why = sum.why || reasonInfo(sum.reason).text;
      if (draw) {
        g.font = font(40, 700);
        g.fillStyle = C.ink2;
        g.fillText(fit(g, why, inner), PAD, y + 38);
      }
      y += 38;
      if (sum.lastPhase) {
        y += 20;
        if (draw) {
          g.font = font(36, 600);
          g.fillStyle = C.ink3;
          g.fillText(`${sum.lastPhase.label} 단계까지 갔어요`, PAD, y + 34);
        }
        y += 34;
      }
      // 실패한 판은 '실제 예매 시간'(성공한 판의 순위 기준)을 크게 안 보여요 — 작게 '걸린 시간 ○'(전체 시간) 한 줄(12-05 검수)
      y += 20;
      if (draw) {
        g.font = font(36, 600);
        g.fillStyle = C.ink3;
        g.fillText(`걸린 시간 ${dur(timeOf(sum).total)}`, PAD, y + 34);
      }
      y += 34;
    }
    y += 56;

    // 총 걸린 시간
    if (draw) {
      g.fillStyle = C.rule;
      g.fillRect(PAD, y, inner, 2);
    }
    y += 2 + 40;
    if (sum.ok && draw) {
      // 실제 예매 시간(전체 − 렉)을 크게, 그 오른쪽에 전체 시간을 작은 회색으로 — 순위도 실제 예매 시간으로 정해요
      const tm = timeOf(sum);
      g.font = font(36, 700);
      g.fillStyle = C.ink2;
      const label = '실제 예매 시간';
      g.fillText(label, PAD, y + 36);
      const labelW = g.measureText(label).width;
      g.textAlign = 'right';
      g.font = font(34, 600);
      g.fillStyle = C.ink3;
      const sub = `전체 ${dur(tm.total)}`;
      g.fillText(sub, W - PAD, y + 56);
      const subW = g.measureText(sub).width;
      // 아주 긴 시간이어도 이름 글자와 겹치지 않게 큰 숫자만 줄여요
      const room = inner - labelW - subW - 18 - 24;
      let size = 72;
      g.font = font(size, 800);
      while (size > 44 && g.measureText(dur(tm.work)).width > room) g.font = font((size -= 4), 800);
      g.fillStyle = C.ink;
      g.fillText(dur(tm.work), W - PAD - subW - 18, y + 56);
      g.textAlign = 'left';
    }
    if (sum.ok) y += 72 + 36;
    const rankLine = boardLine(sum);
    if (rankLine) {
      if (draw) {
        roundRect(g, PAD, y, inner, 84, 16);
        g.fillStyle = C.ppSoft;
        g.fill();
        g.font = font(40, 800);
        g.fillStyle = C.pp;
        g.textBaseline = 'middle';
        g.fillText(fit(g, rankLine, inner - 56), PAD + 28, y + 44);
        g.textBaseline = 'alphabetic';
      }
      y += 84 + 36;
    }

    // 타임라인 막대
    const barH = 64;
    if (draw) {
      roundRect(g, PAD, y, inner, barH, 14);
      g.save();
      g.clip();
      g.fillStyle = C.paper2;
      g.fillRect(PAD, y, inner, barH);
      for (const seg of sum.tl.segs) {
        if (seg.key === LOAD.key && seg.end - seg.start < 50) continue; // 아주 짧은 기다림은 가는 줄만 남아서 빼요
        const x0 = PAD + (seg.start / sum.tl.total) * inner;
        const x1 = PAD + (seg.end / sum.tl.total) * inner;
        const w = Math.max(2, x1 - x0);
        if (seg.key === LOAD.key) {
          g.fillStyle = LOAD.color;
          g.fillRect(x0, y, w, barH);
          stripes(g, x0, y, w, barH, 'rgba(255,255,255,0.7)');
        } else {
          g.fillStyle = phaseInfo(seg.key).color;
          g.fillRect(x0, y, w, barH);
        }
      }
      g.restore();
    }
    y += barH + 28;

    // 단계별 시간 목록
    const legend = legendRows(sum.tl, sum.open);
    for (const p of legend) {
      if (draw) {
        if (p.key === LOAD.key) {
          roundRect(g, PAD, y + 10, 36, 36, 8);
          g.fillStyle = LOAD.color;
          g.fill();
          g.save();
          roundRect(g, PAD, y + 10, 36, 36, 8);
          g.clip();
          stripes(g, PAD, y + 10, 36, 36, 'rgba(255,255,255,0.7)');
          g.restore();
        } else {
          roundRect(g, PAD, y + 10, 36, 36, 8);
          g.fillStyle = p.color;
          g.fill();
        }
        g.font = font(36, 600);
        g.fillStyle = C.ink2;
        g.fillText(p.label, PAD + 56, y + 42);
        g.font = font(36, 800);
        g.fillStyle = C.ink;
        g.textAlign = 'right';
        g.fillText(p.text, W - PAD, y + 42);
        g.textAlign = 'left';
      }
      y += 58;
    }
    y += 32;

    // 렉으로 잃은 것 — 줄이 7개가 넘으면 여섯 줄 + '그 밖 ○초 · ○번' 한 줄(보이는 줄의 합 = 빨간 합계, 12-05 검수)
    if (sum.lags.length) {
      const lagShown = lagShownMs(sum.lags);
      if (draw) {
        g.fillStyle = C.rule;
        g.fillRect(PAD, y, inner, 2);
      }
      y += 2 + 40;
      if (draw) {
        g.font = font(40, 800);
        g.fillStyle = C.ink;
        g.fillText('렉 때문에 잃은 시간', PAD, y + 38);
        if (lagShown > 0) {
          g.textAlign = 'right';
          g.fillStyle = C.bad;
          g.fillText(dur(lagShown), W - PAD, y + 38);
          g.textAlign = 'left';
        }
      }
      y += 38 + 26;
      for (const r of cardLagRows(sum.lags)) {
        if (draw) {
          g.font = font(36, 600);
          g.fillStyle = C.ink2;
          g.fillText(fit(g, r.label, inner - 300), PAD, y + 40);
          g.font = font(36, 800);
          g.fillStyle = C.ink;
          g.textAlign = 'right';
          g.fillText(lagValue(r), W - PAD, y + 40);
          g.textAlign = 'left';
        }
        y += 58;
      }
      y += 32;
    }

    // 내 기록
    if (draw) {
      g.fillStyle = C.rule;
      g.fillRect(PAD, y, inner, 2);
    }
    y += 2 + 40;
    const bestVal = sum.best && sum.best.ok ? bestText(sum.best) : '';
    const bestLine = `${diffLabel ? `${diffLabel} ` : ''}최고 기록${bestVal ? '' : ' 아직 없음'}`;
    if (draw) {
      g.font = font(38, 700);
      g.fillStyle = C.ink;
      g.fillText(fit(g, bestLine, inner - (sum.isBest ? 230 : 0)), PAD, y + 38);
      if (sum.isBest) {
        g.font = font(34, 800);
        const tag = '새 기록';
        const tw = g.measureText(tag).width + 40;
        roundRect(g, W - PAD - tw, y - 6, tw, 56, 28);
        g.fillStyle = C.pp;
        g.fill();
        g.fillStyle = '#ffffff';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText(tag, W - PAD - tw / 2, y + 23);
        g.textAlign = 'left';
        g.textBaseline = 'alphabetic';
      }
    }
    y += 38;
    if (bestVal) {
      // 결과 화면 맨 위·순위 칸 맨 위 줄과 같은 숫자 · 같은 말
      y += 22;
      if (draw) {
        g.font = font(38, 800);
        g.fillStyle = C.ink;
        g.fillText(fit(g, bestVal, inner), PAD, y + 38);
      }
      y += 38;
    }
    if (sum.tally && sum.tally.runs > 0) {
      y += 22;
      if (draw) {
        g.font = font(36, 600);
        g.fillStyle = C.ink2;
        g.fillText(`지금까지 ${sum.tally.runs}번 중 ${sum.tally.wins}번 성공`, PAD, y + 36);
      }
      y += 36;
    }
    y += 56;

    // 아래 띠
    if (draw) {
      g.fillStyle = C.paper2;
      g.fillRect(0, y, W, 120);
      g.font = font(34, 600);
      g.fillStyle = C.ink3;
      g.textBaseline = 'middle';
      const d = new Date(sum.at);
      const day = `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`;
      g.fillText(fit(g, `진짜 예매가 아닌 연습 기록이에요 · ${day}`, inner), PAD, y + 60);
      g.textBaseline = 'alphabetic';
    }
    y += 120;
    return Math.ceil(y);
  };

  g.font = font(36);
  const height = plan(false);
  canvas.width = W;
  canvas.height = height;
  g.fillStyle = C.paper;
  g.fillRect(0, 0, W, height);
  plan(true);
  return canvas;
}

/** 캔버스 → PNG Blob(바로, 동기). 아이폰 공유 창은 누른 순간에 바로 불러야 해서 기다리지 않고 만들어요. */
export function canvasBlob(canvas) {
  const url = canvas.toDataURL('image/png');
  const bin = atob(url.slice(url.indexOf(',') + 1));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: 'image/png' });
}

function isIOS() {
  const ua = navigator.userAgent || '';
  return /iP(hone|ad|od)/.test(ua) || (/Macintosh/.test(ua) && (navigator.maxTouchPoints || 0) > 1);
}

/** 그림 저장. 아이폰은 공유 창(→ '이미지 저장'), 나머지는 내려받기.
 *  → 'shared' | 'downloaded' | 'cancelled' */
export async function saveCard(blob, name) {
  let file = null;
  try {
    file = new File([blob], name, { type: 'image/png' });
  } catch {
    file = null;
  }
  if (file && isIOS() && navigator.canShare && navigator.share) {
    let can = false;
    try {
      can = navigator.canShare({ files: [file] });
    } catch {
      can = false;
    }
    if (can) {
      try {
        await navigator.share({ files: [file] });
        return 'shared';
      } catch (err) {
        if (err && err.name === 'AbortError') return 'cancelled';
        // 공유가 막혔으면 내려받기로
      }
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.rel = 'noopener';
  a.style.display = 'none';
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  return 'downloaded';
}

/** 파일 이름: 컨갤콘서트_예매연습_1126_2015.png */
export function cardName(at = Date.now()) {
  const d = new Date(at);
  const p = (n) => String(n).padStart(2, '0');
  return `컨갤콘서트_예매연습_${p(d.getMonth() + 1)}${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}.png`;
}
