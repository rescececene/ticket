// 순위 칸 화면 — 결과 화면 안에 '전체' 순위표 하나를 그려요(11-28 사용자 "오늘 순위 없애고 전체 순위로 통일" — 오늘 · 전체 탭 없음).
// 12-10 밤 사용자 "이 업데이트 이후 기록은 일반예매 기록으로 올려주고 기존 기록은 선예매 기록으로 남겨줘 기본 활성화는 일반예매로 되도록"
//   → 맨 위에 탭 둘 [일반예매] [선예매]. 처음엔 늘 일반예매(다시 열어도). 일반예매 = 지금까지 순위 칸 그대로.
//   선예매 = 지난 기록(GET /board?…&era=pre)의 전체 순위 — 처음 누를 때 한 번만 받아서 이 칸이 떠 있는 동안 기억해요(탭을 오가도 다시 안 불러요).
//   선예매 탭은 보기만 해요: 이번 판 등수 · [이름 바꾸기]는 일반예매 탭에만 있어요.
// 서버와 주고받기(기록 보내기 · 이름 보내기 · 다시 불러오기)는 js/board.js 몫이고, 여기는 그리기와 이름 입력만 해요.
// css/board.css 는 이 모듈이 처음 불릴 때 스스로 한 번만 붙여요(index.html 을 안 고쳐도 돼요).
//
// 쓰는 법(결과 화면에서 동적 import — 못 불러오면 순위 칸을 숨겨요):
//   const { mountBoard } = await import('../board-view.js');
//   const view = mountBoard(el, data, opts);
//   el    순위 칸을 넣을 요소. 그 안 맨 끝에 <section class="bd"> 하나를 그려요(흰 카드 모양은 board.css 가 줘요.
//         el 이 이미 .rs-card 면 카드 모양을 겹치지 않아요).
//   data  서버 답 그대로 — POST /run/finish · /run/nick 답(saved:false 거절 답 포함), 또는 GET /board 답.
//         Promise 를 넘기면 기다리는 동안 '불러오고 있어요'를 보여 줘요.
//         null · 오류 · 순위 목록이 없는 답이면 "순위를 불러오지 못했어요" + [다시 시도] 만 보여 줘요.
//   opts  ok      이번 판 성공 true · 실패 false (없으면 data 의 all.rank · today.rank 로 짐작해요)
//         nick    지금 내 이름(data 에 nick 이 없을 때 써요)
//         mySeat  이번 판 좌석 — 글('VIP F4구역 1열 2번') 또는 {grade, zone, row, num}(board.resultFromState(s).seat 그대로).
//                 내 줄이 목록에 안 보일 때 아래 '내 기록' 줄에 써요
//         onNick  (nick) => Promise<새 서버 답 | true | false>   [이름 바꾸기] → [저장]. 없으면 [이름 바꾸기]를 안 보여 줘요.
//                 새 서버 답이면 그걸로 다시 그려요. true(또는 아무것도 안 돌려줌)면 내 줄 이름만 바꿔요.
//                 false · null · 오류 · {saved:false} 면 입력칸을 그대로 두고 "이름을 바꾸지 못했어요"를 보여 줘요.
//         onRetry () => Promise<새 서버 답 | null>   [다시 시도]. 없으면 버튼 없이 글만 보여 줘요.
//         rows    접힌 상태에서 보일 줄 수(기본 10). 나머지는 [○명 더 보기]
//         onEra   (era) => Promise<GET /board?…&era=pre 답 | null>   [선예매] 탭을 처음 누를 때(와 그 탭의 [다시 시도]). era 는 'pre'.
//                 없으면 js/board.js 의 fetchBoard({ era: 'pre' }) 를 스스로 불러요(결과 화면을 안 고쳐도 돼요).
//         eras    false 면 탭 없이 예전처럼 순위표 하나만 그려요
//   돌려줌 { el, update(data), destroy() }  — update 에도 Promise 를 넘길 수 있어요.
//   board.js 와 붙이는 예:
//     const data = board.finishRun(board.resultFromState(session));   // Promise<순위 data | null>
//     mountBoard(slot, data, { ok, mySeat: seat, onNick: board.sendNick, onRetry: board.refreshBoard });
// 시험 계약(data-test): board · board-head · board-note · board-rate · board-row(data-me="1|0", data-rank) ·
//   board-pin · board-rename · board-nick-input · board-nick-save · board-nick-cancel · board-nick-hint · board-more ·
//   board-empty · board-msg · board-loading · board-error · board-retry · board-badge(이름 오른쪽 노란 'admin')
//   탭: era-gen(일반예매) · era-pre(선예매) — 켜진 쪽이 aria-pressed="true". 순위 칸 [data-test="board"] 에 data-era="gen|pre".
//   선예매 탭 안도 같은 이름(board-head · board-rate · board-row · board-pin · board-more · board-empty · board-loading · board-error · board-retry)을 써요.
// 주인 폰 표시: 줄의 badge === 'admin' 이면 이름 바로 오른쪽에 작은 노란 'admin'. 내 줄(me)은 data 맨 위 badge(또는 me.badge)나
//   이 기기에 저장된 localStorage 'tp-badge'(board.js 가 붙이기에 성공하면 적어요)가 'admin' 이어도 붙여요.

const ROWS_SHOWN = 10;
const ROWS_MAX = 100;
const NICK_MAX = 10;
const NICK_OK = /^[가-힣ㄱ-ㅎㅏ-ㅣA-Za-z0-9 _]+$/u; // 서버와 같은 규칙(한글·영문·숫자·공백·_)
const HINT = '한글·영문·숫자 10자까지';
// 이번 판 기록이 서버에 안 남은 이유(board.js 의 why). 'done'(이미 보낸 판 — 새로고침)은 남은 거라 빠져요.
const NOT_RECORDED = new Set(['nosid', 'device', 'expired', 'fast', 'limit', 'notsaved', 'human', 'seat']); // 'seat' = 성공인데 좌석이 배치도에 없음(12-10 — 진짜 판엔 안 생겨요) // 'limit' = 그 기기 하루 200판 넘음(서버 v2) · 'human' = 사람 확인이 안 됨(12-10)
export const HUMAN_NOTE = '사람 확인이 안 돼서 이번 기록은 순위에 남지 않았어요. 처음 화면 아래에 확인 칸이 뜨면 눌러 주세요.';

/* ───────── 자기 CSS 한 번만 붙이기 ───────── */
let cssReady = null;
function ensureCss() {
  if (cssReady) return cssReady;
  cssReady = new Promise((resolve) => {
    try {
      const has = [...document.querySelectorAll('link[rel~="stylesheet"]')].some((l) => /(?:^|\/)css\/board\.css(?:[?#]|$)/.test(l.getAttribute('href') || ''));
      if (has) return resolve();
      const here = new URL(import.meta.url);
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = new URL(`../css/board.css${here.search}`, here).href; // ?v= 가 붙어 불렸으면 CSS 에도 같은 ?v=
      link.setAttribute('data-board-css', '');
      const done = () => resolve();
      link.addEventListener('load', done, { once: true });
      link.addEventListener('error', done, { once: true });
      setTimeout(done, 2000); // 늦어도 2초 뒤엔 보여 줘요
      document.head.append(link);
    } catch {
      resolve();
    }
  });
  return cssReady;
}
if (typeof document !== 'undefined') ensureCss(); // import 되자마자 받기 시작해요(서버 답을 기다리는 동안 같이)

/* ───────── 선예매 판 받기(화면이 onEra 를 안 넘겼을 때) ─────────
 * js/board.js 를 그때 가서 불러요(index.html importmap 이 같은 ?v= 를 붙여 줘서 결과 화면이 쓰는 것과 같은 파일이에요). */
let boardMod = null;
function fetchEraSelf(era) {
  if (!boardMod) {
    boardMod = import('./board.js').catch(() => {
      boardMod = null; // 못 불러왔으면 [다시 시도] 때 다시 해 봐요
      return null;
    });
  }
  return boardMod.then((b) => (b && typeof b.fetchBoard === 'function' ? b.fetchBoard({ era }) : null));
}

/* ───────── 작은 도구 ───────── */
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

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function num(v) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v))) return Number(v);
  return null;
}

const n0 = (v) => Math.round(Number(v) || 0).toLocaleString('ko-KR');

/** 걸린 시간 글 — 결과 화면(resultcard.js 의 dur)과 같은 모양: 41.3초 · 1분 5.3초(초 앞에 0 을 안 붙여요 — 12-05 검수) */
export function dur(ms) {
  // 0.1초로 먼저 반올림해야 59.95초가 '60.0초'·'1분 60.0초'로 안 나와요
  const tenths = Math.round(Math.max(0, Number(ms) || 0) / 100);
  if (tenths < 600) return `${(tenths / 10).toFixed(1)}초`;
  const m = Math.floor(tenths / 600);
  const rest = (tenths - m * 600) / 10;
  return `${m}분 ${rest.toFixed(1)}초`;
}

function seatText(seat) {
  if (!seat) return '';
  if (typeof seat === 'string') return seat.trim();
  if (typeof seat !== 'object') return '';
  if (typeof seat.label === 'string' && seat.label.trim()) return seat.label.trim();
  const out = [];
  if (seat.grade) out.push(String(seat.grade));
  if (seat.zone) out.push(/구역$/.test(String(seat.zone)) ? String(seat.zone) : `${seat.zone}구역`);
  if (num(seat.row) != null) out.push(`${num(seat.row)}열`);
  if (num(seat.num) != null) out.push(`${num(seat.num)}번`);
  return out.join(' ');
}

function nickText(v) {
  return typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, 20) : '';
}

/** 표시: 'admin' 만, 나머지는 null */
const badgeOf = (v) => (v === 'admin' ? 'admin' : null);

// 12-09 사용자 "1~3등은 금은동 표시랑 이름 옆에 트로피 하나 · 배경도 금은동" — 반응속도 기록판(react-board.js)과 같은 모양
export const MEDAL = Object.freeze({ 1: 'gold', 2: 'silver', 3: 'bronze' });
/** 등수 → 'gold' | 'silver' | 'bronze' | null */
export const medalOf = (rank) => (Number.isInteger(rank) ? MEDAL[rank] || null : null);
/** 트로피(색은 CSS color — 금 · 은 · 동). 글자가 없는 그림이라 읽어 주기에서 빼요. */
export const TROPHY_SVG =
  '<svg viewBox="0 0 24 24" focusable="false" aria-hidden="true">' +
  '<path d="M7 5H4.8A1.8 1.8 0 0 0 3 6.8C3 9.4 4.9 11.3 7.6 11.6M17 5h2.2A1.8 1.8 0 0 1 21 6.8c0 2.6-1.9 4.5-4.6 4.8" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/>' +
  '<path d="M6.5 2.5h11V8a5.5 5.5 0 0 1-11 0z" fill="currentColor"/>' +
  '<rect x="10.8" y="13" width="2.4" height="4" fill="currentColor"/>' +
  '<rect x="7.5" y="16.6" width="9" height="2.4" rx="1" fill="currentColor"/>' +
  '<rect x="6" y="19.4" width="12" height="2.6" rx="1.1" fill="currentColor"/>' +
  '<path d="M9.2 4.6v3.1a3 3 0 0 0 1.5 2.6" fill="none" stroke="#fff" stroke-opacity=".6" stroke-width="1.3" stroke-linecap="round"/>' +
  '</svg>';
function trophyEl(cls, testId) {
  const el = h('span', { class: cls, 'data-test': testId, 'aria-hidden': 'true' });
  el.innerHTML = TROPHY_SVG;
  return el;
}

/** 이 기기가 주인 폰인가(board.js 가 붙이기에 성공하면 localStorage 'tp-badge' = 'admin'). 못 읽으면 false. */
function localAdmin() {
  try {
    return window.localStorage.getItem('tp-badge') === 'admin';
  } catch {
    return false;
  }
}

/* ───────── 서버 답 → 그리기 좋은 모양 ─────────
 * 순위는 실제 예매 시간(work_ms = 전체 − 렉) 순서예요. 줄의 ms 는 실제 예매 시간(크게), total 은 전체 시간(오른쪽에 작게).
 * 옛 서버 답처럼 work_ms 가 없으면 실제 = 전체로 봐요. */
function rowsOf(list) {
  if (!Array.isArray(list)) return [];
  return list
    .filter((r) => r && typeof r === 'object')
    .slice(0, ROWS_MAX)
    .map((r, i) => {
      const total = num(r.total_ms ?? r.totalMs);
      const ms = num(r.work_ms ?? r.workMs) ?? total;
      const rank = num(r.rank) ?? i + 1;
      return { rank, nick: nickText(r.nick), ms, total, seat: seatText(r.seat), me: r.me === true, badge: badgeOf(r.badge) };
    });
}

function meOf(m) {
  if (!m || typeof m !== 'object') return null;
  const rank = num(m.rank ?? m.rank_all);
  const total = num(m.total_ms ?? m.totalMs);
  const ms = num(m.work_ms ?? m.workMs) ?? total;
  return rank != null && ms != null ? { rank, ms, total, badge: badgeOf(m.badge) } : null;
}

/** 예매 성공률 숫자 { tries, okRuns } — 둘 다 있어야 해요(옛 서버 답엔 okRuns 가 없어서 그땐 null → 줄을 안 그려요) */
function tallyOf(t) {
  const tries = num(t && t.tries);
  const okRuns = num(t && (t.okRuns ?? t.ok_runs));
  return tries != null && okRuns != null && tries >= 0 && okRuns >= 0 ? { tries, okRuns: Math.min(okRuns, tries) } : null;
}

/** finish · nick 답: {saved, why, total_ms, work_ms, nick, nickChanged, today:{rank, of, tries, okCount, okRuns}, all:{tries, okRuns, of}, best, top:{today, all}}
 *  GET /board 답: {today:{tries, okCount, okRuns, of, top, me}, all:{of, tries, okRuns, top, me}} — 둘 다 받아요. 목록이 하나도 없으면 null. */
function normalize(d) {
  if (!d || typeof d !== 'object' || Array.isArray(d) || d.error) return null;
  const t = d.today && typeof d.today === 'object' ? d.today : {};
  const a = d.all && typeof d.all === 'object' ? d.all : {};
  const top = d.top && typeof d.top === 'object' ? d.top : {};
  const listToday = Array.isArray(t.top) ? t.top : Array.isArray(top.today) ? top.today : null;
  const listAll = Array.isArray(a.top) ? a.top : Array.isArray(top.all) ? top.all : null;
  if (!listToday && !listAll) return null;
  const best = d.best && typeof d.best === 'object' ? d.best : null;
  const okCount = num(t.okCount) ?? num(t.of);
  // 이 기기의 표시: finish · nick 답 맨 위 badge, GET /board 답이면 me.badge
  const myBadge = badgeOf(d.badge) || badgeOf(t.me && t.me.badge) || badgeOf(a.me && a.me.badge);
  return {
    badge: myBadge,
    saved: typeof d.saved === 'boolean' ? d.saved : null,
    why: typeof d.why === 'string' ? d.why : '',
    ok: typeof d.ok === 'boolean' ? d.ok : null,
    totalMs: num(d.total_ms ?? d.totalMs),
    workMs: num(d.work_ms ?? d.workMs) ?? num(d.total_ms ?? d.totalMs),
    nick: nickText(d.nick),
    today: {
      rank: num(t.rank),
      of: num(t.of) ?? okCount,
      okCount,
      tries: num(t.tries),
      tally: tallyOf(t),
      rows: rowsOf(listToday),
      me: meOf(t.me),
    },
    all: {
      rank: num(a.rank), // 이번 기록의 전체 등수(finish · nick 답만)
      of: num(a.of) ?? (best ? num(best.of) : null),
      tally: tallyOf(a),
      rows: rowsOf(listAll),
      me: meOf(a.me) || meOf(best),
    },
  };
}

/** 실제 예매 시간(크게) + 전체 시간(오른쪽에 작은 회색). 둘이 같아도(렉 0) 전체를 같이 보여 줘요. */
function timeEl(cls, ms, total) {
  return h('span', { class: cls }, h('b', { class: 'bd-work' }, dur(ms)), total != null ? h('span', { class: 'bd-total' }, `전체 ${dur(total)}`) : null);
}

/* ───────── 화면 ───────── */
export function mountBoard(el, data, opts = {}) {
  const o = opts && typeof opts === 'object' ? opts : {};
  const shown = Number.isInteger(o.rows) && o.rows > 0 ? o.rows : ROWS_SHOWN;
  const st = {
    phase: 'loading', // loading · ready · error
    d: null,
    open: false, // [더 보기] 펼침
    edit: null, // { value, err, busy }
    msg: '',
    nick: nickText(o.nick),
    era: 'gen', // 켜진 탭 — 처음엔 늘 일반예매('gen'), 누르면 선예매('pre')
    pre: { phase: 'idle', d: null }, // 선예매 판: idle(아직 안 받음) · loading · ready · error — 한 번 받으면 이 칸이 떠 있는 동안 기억해요
    openPre: false, // 선예매 탭의 [더 보기] 펼침
  };
  const useEras = o.eras !== false;
  const fetchEra = typeof o.onEra === 'function' ? o.onEra : fetchEraSelf;
  let alive = true;
  let token = 0;
  let preToken = 0;

  const root = h('section', { class: 'bd', 'data-test': 'board', 'data-era': 'gen', 'aria-label': '순위' });
  root.style.visibility = 'hidden'; // 모양(CSS)이 오기 전 맨 글자가 번쩍이지 않게
  ensureCss().then(() => {
    root.style.visibility = '';
  });
  if (el) {
    for (const old of el.querySelectorAll(':scope > .bd')) old.remove();
    el.append(root);
  }

  /* 상태 */
  const okOf = (d) =>
    typeof o.ok === 'boolean' ? o.ok : typeof d.ok === 'boolean' ? d.ok : d.all.rank != null || d.today.rank != null ? true : null;
  // 이번 판 기록이 안 남았어도 이름은 바꿀 수 있어요(board.js 가 이 기기에 저장 → 다음 판부터 그 이름)
  const canRename = () => typeof o.onNick === 'function' && !!st.d;
  // [이름 바꾸기]: 서버(11-28)가 그 판 + 오늘 최고 + 전체 최고 판(다른 날 기록이어도) 이름을 같이 바꿔서 전체 목록 내 줄도 새 이름이에요
  // 선예매 탭은 보기만 해요(이름 바꾸기는 일반예매 탭에서)
  const renameHere = () => canRename() && st.era === 'gen';
  /** 지금 켜진 탭의 판 */
  const curD = () => (st.era === 'pre' ? st.pre.d : st.d);
  // 내가 주인 폰인가: 서버 답(맨 위 badge · me.badge) 또는 이 기기에 저장된 'tp-badge'
  const meAdmin = () => (!!curD() && curD().badge === 'admin') || localAdmin();

  function set(next, minWait = 0) {
    const my = ++token;
    st.edit = null;
    if (next && typeof next.then === 'function') {
      st.phase = 'loading';
      draw();
      Promise.all([Promise.resolve(next).catch(() => null), sleep(minWait)]).then(([v]) => {
        if (alive && my === token) accept(v);
      });
      return;
    }
    accept(next);
  }

  function accept(v) {
    const d = normalize(v);
    st.d = d;
    st.phase = d ? 'ready' : 'error';
    if (d && d.nick) st.nick = d.nick;
    draw();
  }

  /* 맨 위 한 줄 — 전체 등수 · 실제 예매 시간(크게) · 전체 시간(작은 회색)
   * 이번 판 전체 등수(all.rank = 다른 사람들 전체 최고 기록 사이에서 이번 기록 자리)가 있으면 그것, 없으면 내 전체 최고 기록 자리 */
  function headline(d) {
    const a = d.all;
    const okN = a.of ?? 0;
    const note = d.saved === false && NOT_RECORDED.has(d.why) ? (d.why === 'human' ? HUMAN_NOTE : '이번 기록은 순위에 남지 않았어요.') : '';
    const ok = okOf(d);
    // 12-05 검수: 도전 수(번)는 바로 아래 성공률 줄이 보여 줘요 — 맨 위 줄에는 사람 수(명)만 둬서 '명'과 '번'이 섞이지 않게
    // 12-07 사용자: "'이번엔 실패 · 성공한 사람 15명'이 무슨 말인지 잘 이해가 안 돼" → 이번 판 결과와 지금까지 성공한 사람 수가 따로 읽히게
    const people = `지금까지 성공한 사람 ${n0(okN)}명`;
    if (ok === false) return { parts: ['이번 판은 실패', people], note };
    const mine = a.rank != null && d.workMs != null ? { rank: a.rank, ms: d.workMs, total: d.totalMs } : a.me;
    if (mine) {
      const parts = [`전체 ${n0(Math.max(okN, mine.rank))}명 중 ${n0(mine.rank)}등`, `실제 ${dur(mine.ms)}`];
      if (mine.total != null) parts.push({ text: `전체 ${dur(mine.total)}`, cls: 'is-sub' });
      return { parts, note };
    }
    return { parts: [people], note };
  }

  /* 선예매 탭 맨 위 한 줄 — 선예매 때 내 최고 기록 자리(있으면), 없으면 그때 성공한 사람 수. 이번 판 이야기는 안 해요(이번 판은 일반예매 기록) */
  function headlinePre(d) {
    const a = d.all;
    const okN = a.of ?? 0;
    if (a.me) {
      const parts = [`서울 때 ${n0(Math.max(okN, a.me.rank))}명 중 ${n0(a.me.rank)}등`, `실제 ${dur(a.me.ms)}`];
      if (a.me.total != null) parts.push({ text: `전체 ${dur(a.me.total)}`, cls: 'is-sub' });
      return { parts, note: '' };
    }
    return { parts: [`서울 때 성공한 사람 ${n0(okN)}명`], note: '' };
  }

  /** 조각들을 한 줄 글로: 조각마다 줄이 안 바뀌고(nowrap), 구분 점 '·'는 다음 조각 맨 앞에 붙어요 —
   *  좁은 폰에서 줄이 바뀌어도 점이 줄 끝에 홀로 남지 않아요(12-05 검수). 조각 사이 빈칸에서만 줄이 바뀌어요. */
  function joinParts(el, parts, partCls) {
    parts.forEach((p, i) => {
      const obj = p && typeof p === 'object' && !(p instanceof Node) ? p : null;
      const body = obj ? obj.text : p;
      if (i) el.append(' ');
      el.append(h('span', { class: `${partCls}${obj && obj.cls ? ` ${obj.cls}` : ''}` }, i ? '· ' : null, body));
    });
    return el;
  }

  /* 예매 성공률 한 줄 — "전체 예매 성공률 35% · 도전 268번 · 성공 95번" (선예매 탭은 그 판의 전체 숫자로 "선예매 성공률 …") */
  function rateEl(d, pre = false) {
    const tl = d.all.tally;
    if (!tl) return null;
    const pct = tl.tries > 0 ? `${Math.round((tl.okRuns / tl.tries) * 100)}%` : '–';
    const main = [document.createTextNode(pre ? '서울 예매 성공률 ' : '전체 예매 성공률 '), h('b', null, pct)];
    return joinParts(h('p', { class: 'bd-rate', 'data-test': 'board-rate' }), [{ text: main, cls: 'bd-rate-main' }, `도전 ${n0(tl.tries)}번`, `성공 ${n0(tl.okRuns)}번`], 'bd-rate-part');
  }

  /* 내 줄이 목록에 안 보일 때 아래에 붙이는 줄(목록은 사람마다 전체 최고 기록이라 '내 최고 기록') */
  function pinFor(d, all, view) {
    if (view.some((r) => r.me)) return null;
    const cap = '내 최고 기록';
    const hidden = all.find((r) => r.me);
    if (hidden) return { ...hidden, cap };
    if (d.all.me) {
      // 이번 판이 내 최고 기록이면 이번 판 좌석도 같이
      const thisRun = d.all.rank != null && d.workMs != null && d.workMs === d.all.me.ms;
      return { rank: d.all.me.rank, nick: st.nick, ms: d.all.me.ms, total: d.all.me.total, seat: thisRun ? seatText(o.mySeat) : '', me: true, cap };
    }
    // 순위에 기록이 없어도 이름은 바꿀 수 있게(다음 판부터 그 이름으로 남아요)
    if (renameHere() && st.nick) return { rank: null, nick: st.nick, ms: null, total: null, seat: '', me: true, cap: '내 이름', bare: true };
    return null;
  }

  function rowEl(r) {
    const editing = r.me && st.edit && renameHere();
    const medal = r.bare ? null : medalOf(r.rank); // 1~3등 금 · 은 · 동(12-09)
    const li = h('li', {
      class: `bd-row${r.me ? ' is-me' : ''}${editing ? ' is-edit' : ''}${r.ms == null ? ' no-time' : ''}${r.bare ? ' is-bare' : ''}${medal ? ` is-medal is-${medal}` : ''}`,
      'data-test': 'board-row',
      'data-me': r.me ? '1' : '0',
      'data-rank': r.rank != null ? String(r.rank) : '',
    });
    const rankTxt = r.rank != null ? n0(r.rank) : r.bare ? '나' : '–';
    li.append(h('span', { class: `bd-rank${rankTxt.length >= 4 ? ' is-wide' : ''}`, 'aria-label': r.rank != null ? `${r.rank}등` : r.bare ? '나' : '순위 없음' }, rankTxt));
    if (editing) {
      li.append(editor());
      return li;
    }
    // 주인 폰 표시: 이름 바로 오른쪽 노란 'admin'(이름이 길면 이름만 … 으로 줄고 표시는 그대로 보여요)
    const badge = r.badge === 'admin' || (r.me && meAdmin()) ? h('span', { class: 'bd-badge', 'data-test': 'board-badge' }, 'admin') : null;
    // 1~3등은 이름 바로 오른쪽에 트로피(금 · 은 · 동) — admin 표시보다 앞
    li.append(h('span', { class: 'bd-name' }, h('span', { class: 'bd-nick' }, r.nick || '익명'), medal ? trophyEl('bd-trophy', 'board-trophy') : null, badge));
    // '나' 표시는 등수 아래에 둬요(이름 칸을 좁히지 않게)
    if (r.me && !r.bare) li.append(h('span', { class: 'bd-me' }, '나'));
    if (r.ms != null) li.append(timeEl('bd-time', r.ms, r.total));
    if (r.seat) li.append(h('span', { class: 'bd-seat' }, r.seat));
    if (r.me && renameHere()) {
      li.append(h('button', { type: 'button', class: 'bd-btn bd-rename', 'data-test': 'board-rename', onclick: startEdit }, '이름 바꾸기'));
    }
    return li;
  }

  function editor() {
    const e = st.edit;
    const input = h('input', {
      class: 'bd-input',
      type: 'text',
      'data-test': 'board-nick-input',
      maxlength: String(NICK_MAX),
      autocomplete: 'off',
      autocapitalize: 'off',
      autocorrect: 'off',
      spellcheck: 'false',
      enterkeyhint: 'done',
      'aria-label': '순위표에 보일 이름',
      'aria-describedby': 'bd-hint',
      placeholder: '이름',
      disabled: e.busy,
    });
    input.value = e.value;
    const hint = h('span', { class: `bd-hint${e.err ? ' is-err' : ''}`, id: 'bd-hint', 'data-test': 'board-nick-hint', 'aria-live': 'polite' }, e.err || HINT);
    input.addEventListener('input', () => {
      e.value = input.value;
      if (e.err) {
        e.err = '';
        hint.textContent = HINT;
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
          h('button', { type: 'button', class: 'bd-btn', 'data-test': 'board-nick-cancel', onclick: cancel, disabled: e.busy }, '취소'),
          h('button', { type: 'button', class: 'bd-btn is-dark', 'data-test': 'board-nick-save', onclick: save, disabled: e.busy }, e.busy ? '저장 중' : '저장'),
        ),
      ),
    );
  }

  /* 맨 위 탭 둘 — [일반예매] [선예매]. 켜진 쪽이 aria-pressed="true"(밑줄 · 굵은 글씨). 불러오는 중 · 못 불러옴일 때도 보여요. */
  function tabsEl() {
    if (!useEras) return null;
    const tab = (era, label) =>
      h('button', { type: 'button', class: 'bd-tab', 'data-test': `era-${era}`, 'aria-pressed': String(st.era === era), onclick: () => pickEra(era) }, label);
    return h('div', { class: 'bd-tabs bd-eras', role: 'group', 'aria-label': '기록 고르기' }, tab('gen', '대전'), tab('pre', '서울')); // 12-14 사용자 "기존 일반예매 · 선예매는 서울로 합쳐서 탭 · 지금은 대전 탭": 대전 = 지금부터(BOARD_SINCE) · 서울 = 선예매 + 일반예매 합침(PRE_SINCE 12-08 00:32 ~)
  }

  function loadingEl() {
    return h(
      'div',
      { class: 'bd-state', 'data-test': 'board-loading', role: 'status' },
      h('span', { class: 'bd-spin', 'aria-hidden': 'true' }),
      h('span', { class: 'bd-state-sub' }, '순위를 불러오고 있어요'),
    );
  }

  function errorEl(text, canRetry) {
    return h(
      'div',
      { class: 'bd-state', 'data-test': 'board-error', role: 'alert' },
      h('p', { class: 'bd-state-text' }, text),
      canRetry ? h('button', { type: 'button', class: 'bd-btn bd-retry', 'data-test': 'board-retry', onclick: retry }, '다시 시도') : null,
    );
  }

  /** 순위표 한 벌(맨 위 한 줄 · 성공률 줄 · 목록 · 더 보기 · 내 줄) — pre 면 선예매 판 */
  function readyEls(d, pre) {
    const hl = pre ? headlinePre(d) : headline(d);
    // 조각마다 줄이 안 바뀌고, 점은 다음 조각 맨 앞('· 실제 36.8초') — 좁은 폰에서도 줄 끝에 점만 남지 않아요(12-05 검수)
    const head = joinParts(h('h2', { class: 'bd-head', 'data-test': 'board-head' }), hl.parts, 'bd-head-part');

    const all = d.all.rows;
    const open = pre ? st.openPre : st.open;
    const view = open ? all : all.slice(0, shown);
    const panel = h('div', { class: 'bd-panel', id: 'bd-panel' });
    const rate = rateEl(d, pre);
    if (rate) panel.append(rate);
    if (all.length) {
      panel.append(h('ol', { class: 'bd-list', 'aria-label': pre ? '서울 전체 순위' : '전체 순위' }, view.map(rowEl)));
    } else {
      panel.append(h('p', { class: 'bd-empty', 'data-test': 'board-empty' }, pre ? '서울 때 성공한 사람이 없어요.' : '아직 성공한 사람이 없어요.'));
    }
    if (all.length > shown) {
      panel.append(
        h(
          'button',
          { type: 'button', class: 'bd-more', 'data-test': 'board-more', 'aria-expanded': String(open), onclick: toggleMore },
          open ? '접기' : `${n0(all.length - view.length)}명 더 보기`,
        ),
      );
    }
    const pin = pinFor(d, all, view);
    if (pin) {
      panel.append(h('div', { class: 'bd-pin', 'data-test': 'board-pin' }, h('p', { class: 'bd-pin-cap' }, pin.cap), h('ol', { class: 'bd-list' }, rowEl(pin))));
    }

    return [
      head,
      hl.note ? h('p', { class: 'bd-note', 'data-test': 'board-note' }, hl.note) : null,
      panel,
      !pre && st.msg ? h('p', { class: 'bd-msg', 'data-test': 'board-msg', role: 'status' }, st.msg) : null,
    ];
  }

  function body() {
    if (st.era === 'pre') {
      // 선예매 탭: 그 판의 '전체' 순위만(이번 판 등수 · 이름 바꾸기 없음)
      if (st.pre.phase === 'ready') return readyEls(st.pre.d, true);
      if (st.pre.phase === 'error') return [errorEl('서울 기록을 불러오지 못했어요', true)];
      return [loadingEl()];
    }
    if (st.phase === 'loading') return [loadingEl()];
    if (st.phase === 'error') return [errorEl('순위를 불러오지 못했어요', typeof o.onRetry === 'function')];
    return readyEls(st.d, false);
  }

  function build() {
    return [tabsEl(), ...body()].filter(Boolean);
  }

  function draw(focus = null) {
    if (!alive) return;
    // 탭 단추에 초점이 있었으면 다시 그린 뒤에도 그 탭에 둬요(키보드 · 읽어 주기)
    let keepTab = null;
    try {
      const act = document.activeElement;
      const t = act && root.contains(act) ? act.getAttribute('data-test') || '' : '';
      if (/^era-/.test(t)) keepTab = t;
    } catch {
      keepTab = null;
    }
    root.setAttribute('data-era', st.era);
    root.replaceChildren(...build());
    if (keepTab && !focus) {
      const b = root.querySelector(`[data-test="${keepTab}"]`);
      if (b) b.focus({ preventScroll: true });
    }
    if (st.edit && !st.edit.busy) {
      const inp = root.querySelector('[data-test="board-nick-input"]');
      if (inp && focus === 'input') {
        inp.focus({ preventScroll: true });
        try {
          inp.select();
        } catch {
          /* 괜찮아요 */
        }
      } else if (inp && focus === 'input-keep') {
        inp.focus({ preventScroll: true });
      }
    }
    if (focus === 'rename') {
      const b = root.querySelector('[data-test="board-rename"]');
      if (b) b.focus({ preventScroll: true });
    }
  }

  /* 하는 일 */
  function toggleMore() {
    const pre = st.era === 'pre';
    if (pre) st.openPre = !st.openPre;
    else st.open = !st.open;
    const open = pre ? st.openPre : st.open;
    st.edit = null;
    draw();
    const b = root.querySelector('[data-test="board-more"]');
    if (b) {
      b.focus({ preventScroll: true });
      if (!open && typeof b.scrollIntoView === 'function') b.scrollIntoView({ block: 'nearest' });
    }
  }

  /** 선예매 판 받기 — 처음 누를 때 한 번(그리고 그 탭의 [다시 시도]). 받은 판은 이 칸이 떠 있는 동안 기억해요. */
  function loadPre(minWait = 0) {
    const my = ++preToken;
    st.pre = { phase: 'loading', d: null };
    let p;
    try {
      p = fetchEra('pre');
    } catch {
      p = null;
    }
    Promise.all([Promise.resolve(p).catch(() => null), sleep(minWait)]).then(([v]) => {
      if (!alive || my !== preToken) return;
      const d = normalize(v);
      st.pre = { phase: d ? 'ready' : 'error', d };
      if (st.era === 'pre') draw();
    });
  }

  /** 탭 누르기 — 같은 탭이면 그대로. 이름을 저장하는 중에는 안 바꿔요(저장 답을 놓치지 않게). */
  function pickEra(era) {
    if (!useEras || st.era === era || (st.edit && st.edit.busy)) return;
    st.era = era === 'pre' ? 'pre' : 'gen';
    st.edit = null;
    if (st.era === 'pre' && st.pre.phase === 'idle') loadPre();
    draw();
    const b = root.querySelector(`[data-test="era-${st.era}"]`);
    if (b) b.focus({ preventScroll: true });
  }

  function startEdit() {
    if (!canRename()) return;
    st.edit = { value: st.nick || '', err: '', busy: false };
    st.msg = '';
    draw('input');
  }

  function cancel() {
    if (!st.edit || st.edit.busy) return;
    st.edit = null;
    draw('rename');
  }

  function patchNick(nick) {
    for (const list of [st.d.today.rows, st.d.all.rows]) for (const r of list) if (r.me) r.nick = nick;
    st.d.nick = nick;
  }

  async function save() {
    const e = st.edit;
    if (!e || e.busy) return;
    const raw = String(e.value || '').normalize('NFC').replace(/\s+/g, ' ').trim();
    const err = !raw ? '이름을 입력해 주세요.' : [...raw].length > NICK_MAX ? '10자까지 쓸 수 있어요.' : !NICK_OK.test(raw) ? '한글·영문·숫자만 쓸 수 있어요.' : '';
    if (err) {
      e.err = err;
      draw('input-keep');
      return;
    }
    if (raw === st.nick) {
      st.edit = null;
      draw('rename');
      return;
    }
    e.value = raw;
    e.busy = true;
    draw();
    const my = token;
    let res;
    try {
      res = await o.onNick(raw);
    } catch {
      res = false;
    }
    if (!alive || my !== token || st.edit !== e) return; // 그사이 새 답으로 다시 그렸으면 그대로 둬요
    const isObj = !!res && typeof res === 'object';
    // 이번 판 기록이 없어 이 기기에만 저장됨(board.js why 'notsaved') — 순위표 줄은 그대로, 다음 판부터 이 이름
    const localOnly = isObj && res.saved === false && res.why === 'notsaved';
    const failed = res === false || res === null || (isObj && res.saved === false && !localOnly);
    if (failed) {
      e.busy = false;
      e.err = '이름을 바꾸지 못했어요. 다시 해 주세요.';
      draw('input-keep');
      return;
    }
    const sent = isObj ? nickText(res.nick) : '';
    const finalNick = sent || raw;
    if (isObj && !localOnly) {
      const nd = normalize(res);
      if (nd) st.d = nd;
    }
    if (!localOnly) {
      patchNick(finalNick);
      // 서버에 있는 내 이름이 바뀌었어요 → 기억해 둔 선예매 판은 버리고, 다음에 그 탭을 누를 때 한 번 다시 받아요
      preToken++;
      st.pre = { phase: 'idle', d: null };
      st.openPre = false;
    }
    st.nick = finalNick;
    st.edit = null;
    st.msg =
      finalNick !== raw
        ? `쓸 수 없는 이름이라 바꿔서 저장했어요. 지금 이름: ${finalNick}`
        : localOnly
          ? '이름을 바꿨어요. 다음 판부터 이 이름으로 순위에 남아요.'
          : '이름을 바꿨어요.';
    draw('rename');
  }

  function retry() {
    if (st.era === 'pre') {
      // 선예매 탭의 [다시 시도] — 그 판만 다시 받아요
      if (st.pre.phase !== 'error') return;
      loadPre(450);
      draw();
      return;
    }
    if (st.phase !== 'error' || typeof o.onRetry !== 'function') return;
    let p;
    try {
      p = o.onRetry();
    } catch {
      p = null;
    }
    st.msg = '';
    set(Promise.resolve(p), 450); // 잠깐이라도 '불러오고 있어요'를 보여 줘요(눌렀는데 아무 일 없는 것처럼 안 보이게)
  }

  set(data);

  return {
    el: root,
    update(next) {
      if (alive) set(next);
    },
    destroy() {
      alive = false;
      token++;
      root.remove();
    },
  };
}

export default mountBoard;
