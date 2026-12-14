// 앱 뼈대예요. 화면을 등록하고, 화면 사이를 오가고(이동할 때마다 렉 연출을 거쳐요), 한 판의 상태를 들고 있어요.
//
// 화면 모듈 계약 — js/screens/<이름>.js
//   export default {
//     mount(el, ctx, data) { … }   // el: 비어 있는 화면 칸(#screen), data: ctx.go(이름, data) 로 넘긴 값
//     unmount() { … }              // 타이머·이벤트 정리(ctx.every / ctx.on / ctx.tap 으로 단 것은 저절로 정리돼요)
//   }
// 화면 이름: SCREENS(흐름 순서) + SIDE(흐름 밖 옆 화면 — 반응속도 연습 'react'). 이동: ctx.go(이름, data). 자세한 ctx 는 makeCtx() 위 설명을 봐요.
// 공통 부품(흰 카드 · 점 목록 · 알약 · 동그란 버튼 · 도구 줄 …)은 docs/ui-kit.md 를 봐요.
//
// 고정 설정(11-26 사용자): 난이도 지옥 · 1인 1매 · 오픈은 [연습 시작] 누른 10초 뒤(show.js FIXED). 처음 화면은 ctx.begin() 만 불러요.
//
// app.js 가 혼자 하는 일(화면은 신경 안 써도 돼요)
// - 맨 위 검은 띠: 흐름 화면(open~pay)에는 오른쪽 '나가기'만, 처음·결과 화면에는 왼쪽 작은 '연습용'만 보여요.
//   '나가기'를 누르면 연습을 그만두고 처음 화면으로 가요(로딩 중에도 눌려요).
// - 화면별 머문 시간(session.time), 지나온 길(session.trail), 화면 넘어갈 때 걸린 시간(session.loads, session.lagMs)
// - 화면이 그려지면 공연 이름 끝 '[겨울] 인 서울'을 줄이 안 바뀌는 한 덩이로 묶어요(keepTitle — 화면은 show.title 을 그대로 쓰면 돼요)
// - 새로고침하면 처음 화면이에요(12-05 사용자: "새로고침하면 맨 앞 페이지로"). 진행 중이던 판은 이어 가지 않아요.
// - 휴대폰 뒤로 가기: 공연 상세(오픈 대기) 화면에서는 처음 화면으로, 대기열 이후 화면에서는 대기열 맨 뒤로 밀려요.
//   (이때 queue 화면 data 는 { reason: 'back' })
// - 다른 앱에 다녀오기(화면 숨김): 대기열 화면에서 60초 넘게(흉내 시간) 나가 있었을 때만 돌아온 순간 대기 순서가 뒤로 밀려요
//   (sim.pushBack … force). 짧게 다녀오면 그대로예요. 나가 있는 동안 차례가 와도 돌아와야 날짜 화면으로 넘어가요.
//   미는 건 대기열 화면(queue.js)이 해요. app.js 는 먼저 흉내 시계를 맞추고, 화면이 안 밀었으면 대신 밀어요(두 번 밀리지 않아요).
// - 좌석 선택 제한 8분: 대기열을 지나 날짜 화면에 들어간 순간 sim.setDeadline(그 시각 + 8분). 시간이 지나면 어느 화면이든
//   "좌석 선택 시간이 초과되었습니다." [확인] → 결과(실패 이유 'timeout'). 그 창이 떠 있는 동안은 다른 예매 화면(TIMED)으로
//   넘어가지 않아요(go 가 막아요). 대기열로 밀려나면(뒤로 가기) 제한이 지워지고
//   다시 날짜 화면에 들어갈 때 새로 8분이에요. 남은 시간은 sim.deadline(ms) 을 보면 돼요.

import { clock } from './clock.js';
import { createRng, randomSeed } from './rng.js';
import * as hall from './hall.js';
import { sim } from './sim.js';
import { chaos } from './chaos.js';
import { store } from './store.js';
import { checkBuild } from './build.js';
import { isShut, isDone, isRealLocked } from './closing.js';
import { human, HUMAN_KEY, HUMAN_SRC } from './human.js';
import { API, RECORD } from './board.js';
import { isPhoneLike } from './device.js';
import * as ui from './ui.js';
import { SHOW, NOTES, DIFFS, DIFF_IDS, FIXED, GRADES, dateById } from './show.js';

/** 화면 이름(흐름 순서): 처음 → 공연 상세(예매하기) → 대기열 → 날짜·회차 → 보안문자 → 등급·구역 → 좌석 → 결제 → 결과. */
export const SCREENS = Object.freeze(['home', 'open', 'queue', 'date', 'captcha', 'zone', 'seat', 'pay', 'result']);
/** 한 판이 진행 중인 화면들(새로고침·뒤로 가기를 막는 곳, 위 띠에 '나가기'가 보이는 곳). */
export const FLOW = Object.freeze(['open', 'queue', 'date', 'captcha', 'zone', 'seat', 'pay']);
/** 실전 흐름 밖 옆 화면(12-09): 'react' = 반응속도 연습(회차마다 같은 화면을 다시 띄워요 — 실전 오픈 대기 화면 그대로) · 결과 · 기록판(js/screens/react.js).
 *  처음 화면에서 렉 없이 바로 가고, 휴대폰 뒤로 가기 · 결과 화면의 위 띠 '나가기' = 처음 화면(회차 화면은 공연 상세처럼 빈 띠 — 그림 위 ← 로 나가요).
 *  들어갈 때마다(결과 · 기록판 보기 빼고) 새 판 상태로 시작해요(렉 난수 · 기록이 지난 회차와 안 섞이게). */
export const SIDE = Object.freeze(['react']);

const LIVE_KEY = 'tp-ticket:live'; // 예전 '새로고침해도 이어 가기' 기록 — 지금은 안 쓰고, 남아 있으면 지워요(clearLive)

/** 좌석 선택 제한: 날짜 화면에 들어간 때부터 8분(실제 예매 앱 공지). */
const SELECT_LIMIT_MS = 8 * 60 * 1000;
/** 8분 제한이 걸리는 화면(대기열을 지난 예매 페이지). */
const TIMED = Object.freeze(['date', 'captcha', 'zone', 'seat', 'pay']);
const TIMEOUT_TEXT = '좌석 선택 시간이 초과되었습니다.';
/** 다른 앱에 이보다 오래(흉내 시간) 나가 있다 오면 대기 순서가 뒤로 밀려요. 잠깐 알림을 보고 오는 건 괜찮아요. */
const AWAY_LIMIT_MS = 60 * 1000;

const $app = document.getElementById('app');
const $screen = document.getElementById('screen');
const $barTag = document.getElementById('bar-tag');
const $quit = document.getElementById('bar-quit');

// ── 주소 장치(사람에게는 안 보여요) ─────────────────────────
const LOCAL_HOST = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
function readParams(search) {
  const q = new URLSearchParams(search);
  const num = (k) => {
    const v = q.get(k);
    if (v == null || v === '') return null;
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  };
  const fast = num('fast');
  const seed = num('seed');
  const screen = q.get('screen');
  const diff = q.get('diff');
  return Object.freeze({
    test: q.get('test') === '1', // 보안문자 답 등을 window.__test 에 내놓아요
    fast: fast && fast > 0 ? Math.min(fast, 1000) : 1, // 시간 N배 빠르게
    chaos: q.get('chaos') !== '0', // ?chaos=0 이면 렉 끄기
    // 그 화면으로 바로 가기 — 로컬 시험 주소에서만(12-04 검토: 공개 주소에 ?screen=open 을 붙이면 PC 막기를 건너뛰어서)
    screen: (SCREENS.includes(screen) || SIDE.includes(screen)) && LOCAL_HOST ? screen : null,
    seed: seed != null ? Math.floor(Math.abs(seed)) : null, // 같은 결과가 나오게
    diff: DIFF_IDS.includes(diff) ? diff : null, // (시험용) 난이도 — 없으면 고정값 지옥
    // 둘러보기(12-10 밤 사용자: "내가 안에 들어가서 화면 매진시간 상관없이 볼수있도록 페이지하나 띄워줘봐") — 공개 주소에서도 돼요:
    //   ?look=1 → 구역 화면부터 · ?look=1&zone=F3 → 그 구역 좌석 화면부터. 판매는 '오픈 12초 뒤' 모습에서 멈춰 있고(구역마다 1할 남짓 남음),
    //   매진 창 · 8분 제한이 없고, 빈자리를 누르면 늘 잡혀요. 기록은 어디에도 안 남아요(순위 서버 · 이 폰의 내 기록 모두 — board.js hasTestParams).
    look: q.get('look') === '1',
    lookZone: q.get('zone'),
  });
}
const params = readParams(location.search);

/** 이 판의 난이도: 시험용 주소 ?diff= 가 있으면 그것, 아니면 항상 지옥. */
const runDiff = () => params.diff ?? FIXED.diff;

// ── 한 판(세션) ────────────────────────────────────────────
let session = null;
let runNo = 0;
let chaosSeed = null; // 이 판 렉 난수 씨앗(시험용 window.__test.chaosSeed)

/** 세션 모양 — 화면들이 ctx.session 으로 읽고 써요. */
function newSession({ diff, seed, openAt }) {
  return {
    run: ++runNo, // 몇 번째 판
    diff, // 'hell'(고정) — 시험용 ?diff= 로만 'practice' | 'real'
    seed, // 이 판의 씨앗
    openMode: '10s', // (고정) [연습 시작] 10초 뒤 오픈
    hhmm: null, // (예전 값, 안 써요)
    openAt, // 오픈 시각(ms, clock 기준)
    count: FIXED.count, // 1인 1매(고정)
    createdAt: clock.now(),
    date: null, // 고른 날짜 id '0219' | '0220' | '0221'
    zone: null, // 지금 보고 있는(마지막으로 고른) 구역 id 'F1', 'B1', 'C1a' …
    seats: [], // 잡은(확보한) 좌석 id ['F1-2-5'] — sim.tryGrab 성공 뒤 좌석 화면이 넣어요(1인 1매라 하나)
    ticket: null, // 대기열 표(sim.joinQueue / joinEnd 가 준 것)
    gate: null, // 한 판 한 번 뽑기 자격(sim.gateState) — 새로고침해도 이어 가요(12-04)
    deadlineAt: null, // 좌석 선택 제한이 끝나는 시각(ms) — 날짜 화면에 들어갈 때 app.js 가 정해요(sim.deadline 과 같아요)
    log: {
      // 단계별 기록 — 그 화면이 채워요(ctx.log / ctx.bump)
      open: { lateMs: null, lagMs: 0, earlyTaps: 0 }, // 예매하기 누른 늦음(ms), 그때 렉, 미리 누른 횟수
      queue: { rank: null, pushedBack: 0 }, // 처음 대기 순번, 뒤로 밀린 횟수(나가기·새로고침·뒤로 가기)
      date: { dateId: null },
      captcha: { wrong: 0, refresh: 0 }, // 틀린 횟수, 새로고침 횟수
      zone: { tries: 0, empty: 0 }, // 구역 누른 횟수, 들어갔는데 다 나간 구역 수
      seat: { tries: 0, missed: 0 }, // 좌석 시도, 놓친(이미 선택된 좌석) 횟수
      pay: { result: null }, // 'ok' | 'timeout'
    },
    time: {}, // 화면별 머문 시간 합(ms) — app.js 가 채워요. 예) time.queue
    trail: [], // 지나온 길 [{ screen, at, until }] — app.js 가 채워요(결과 타임라인용)
    loads: [], // 화면 넘어갈 때 [{ from, to, at, ms }] — app.js 가 채워요
    lagMs: 0, // 화면 넘어갈 때 기다린 시간 합(ms) — app.js 가 채워요
    lags: {}, // 렉 종류별로 잃은 시간·횟수 { white: { ms, n }, … } — chaos(note)와 화면(ctx.lag)이 채워요
    outcome: null, // 끝: { ok, reason, at, totalMs } — ctx.finish 가 채워요
    saved: null, // 저장 결과: { isBest, best, prev } — ctx.finish 가 채워요
  };
}

function addLag(kind, ms = 0, n = 1) {
  if (!session || !kind) return;
  const L = session.lags[kind] || (session.lags[kind] = { ms: 0, n: 0 });
  L.ms += Math.max(0, Number(ms) || 0);
  L.n += Number(n) || 0;
}

/** 새 판 준비(이동은 안 해요). openAt 을 안 주면 지금부터 10초 뒤(고정). */
function setupRun({ diff = runDiff(), openAt = null, seed = null, endSec = null } = {}) {
  const d = DIFF_IDS.includes(diff) ? diff : FIXED.diff;
  const s = seed ?? params.seed ?? randomSeed();
  const at = openAt ?? clock.now() + FIXED.openDelayMs;
  dropTimeUp();
  session = newSession({ diff: d, seed: s, openAt: at });
  sim.init({ diff: d, seed: s, openAt: at, endSec });
  const chaosRng = createRng(s).fork('chaos'); // 렉 난수(같은 씨앗 = 같은 렉)
  chaosSeed = chaosRng.seed;
  chaos.config(d, { on: params.chaos, rng: chaosRng, clock, note: addLag });
  return session;
}

/** 처음 화면의 [연습 시작]: 새 판(지옥 · 1장 · 누른 때부터 10초 뒤 오픈)을 만들고 공연 상세(오픈 대기) 화면으로.
 *  예전처럼 { diff, openMode, hhmm, count } 를 넘겨도 무시해요(고정). */
function begin() {
  // 20:00 문 닫은 뒤(js/closing.js isShut)엔 실전 모드를 시작하지 않고 처음 화면(안내 카드)으로
  // (12-10 사용자 "실전연습도 링크해놔주자 8시까지는" — 19:30~20:00 안내 화면에서도 실전 연습은 돼요)
  if (isShut() || isDone() || isRealLocked()) return go('home'); // 12-14 공연장 · 좌석 발표 전엔 실전 모드 잠금
  setupRun({ diff: runDiff() });
  return go('open');
}

/** 끝내기: 결과를 정하고 저장한 뒤 결과 화면으로. */
function finish(ok, reason = '') {
  if (!session.outcome) {
    const t = clock.now();
    if (current) {
      session.time[current.name] = (session.time[current.name] || 0) + Math.max(0, t - current.enterAt);
      current.enterAt = t;
    }
    session.outcome = { ok: !!ok, reason: String(reason || ''), at: t, totalMs: Math.max(0, t - session.openAt) };
    const seats = (session.seats || []).slice(0, FIXED.count);
    if (params.look) session.saved = { isBest: false, best: store.best(session.diff), prev: store.best(session.diff) }; // 둘러보기 판은 내 기록에도 안 남겨요
    else session.saved = store.saveRun(store.makeRun(session, { seatLabels: seats.map((id) => hall.seatLabel(id)) }));
  }
  dropTimeUp(); // 화면이 먼저 끝냈으면(예: 결제 화면의 시간 초과 창) 줄 서 있던 '시간 초과' 창은 안 띄워요
  // 화면이 넘어가는 중이면 go 가 무시되지만, 넘어가던 이동이 결과 화면에 내려앉아요(go 안의 '이미 끝난 판' 확인).
  return go('result');
}

// ── 좌석 선택 제한 8분 ─────────────────────────────────────
let timeUp = null; // 떠 있는(또는 줄 서 있는) '좌석 선택 시간이 초과되었습니다.' 창

function dropTimeUp() {
  const m = timeUp;
  timeUp = null;
  if (m) m.close(null);
}

/** 대기열을 지나 날짜 화면에 들어온 순간부터 8분. */
function startDeadline(t) {
  sim.setDeadline(t + SELECT_LIMIT_MS);
  if (session) session.deadlineAt = sim.deadline;
}

/** 8분이 지났으면 어느 화면이든 안내 창 → [확인] → 결과(실패 'timeout'). 0.25초(실제 시간)마다, 그리고 다른 앱에서 돌아올 때 봐요.
 *  화면이 넘어가는 중(로딩)에는 기다렸다가 새 화면이 뜨면 띄워요. */
function checkDeadline() {
  if (timeUp || quitting || navigating || !session || session.outcome || !current) return;
  if (!TIMED.includes(current.name) || current.session !== session) return;
  const d = sim.deadline;
  if (d == null || clock.now() < d) return;
  const s = session;
  try {
    sim.releaseAll(clock.now()); // 시간이 지나 잡은 자리도 풀려요
  } catch (err) {
    console.error('[app] 잡은 자리를 놓다 오류가 났어요', err);
  }
  trace('timeout', current.name);
  const m = ui.alert(TIMEOUT_TEXT, { urgent: true });
  m.el.classList.add('app-timeout');
  timeUp = m;
  m.then((v) => {
    if (timeUp === m) timeUp = null;
    if (v == null || session !== s || s.outcome) return; // 코드로 닫혔어요(이미 끝났거나 나갔거나 새 판)
    finish(false, 'timeout');
  });
}

// ── 다른 앱에 다녀오기(화면 숨김) ─────────────────────────────
// 순서: ① window 잡는 단계(capture) — 화면 모듈보다 먼저: 숨은 때 적기 · 돌아오면 흉내 시계 맞추기
//       ② 화면 모듈(document) — 대기열 화면이 60초 규칙으로 밀어요(queue.js)
//       ③ window 거품 단계(bubble) — 화면 모듈이 다 돈 뒤: 대기열에서 60초 넘게 나가 있었는데 아무도 안 밀었으면 여기서 밀어요
//          (같은 규칙이 두 번 돌아 두 번 밀리는 일은 없어요). 시간 초과도 이때 봐요.
let away = null; // 숨은 때 { real: 실제 시각, sim: 흉내 시각, screen } — 돌아오면 지워요
let awayBack = null; // 막 돌아왔을 때 { ms, screen, ticket, tpb0 } — ③에서 마무리해요
let lastAway = null; // 마지막으로 다녀온 것 { ms, screen, pushed, by } (시험용)

/** 대기열 화면에서 오래 나가 있다 왔어요 → 순서가 뒤로 밀려요(그사이 차례가 왔어도 다시 줄을 서요). */
function pushBackAway() {
  if (!session || session.outcome || !current || current.name !== 'queue' || !session.ticket) return null;
  const r = sim.pushBack(session.ticket, clock.now(), undefined, { force: true });
  session.log.queue.pushedBack = (session.log.queue.pushedBack || 0) + 1;
  addLag('refresh', 0, 1);
  return r;
}

/** ① 화면 숨김·돌아옴을 화면 모듈보다 먼저 받아요. */
function onVisibility() {
  if (document.hidden) {
    if (!away) away = { real: Date.now(), sim: clock.now(), screen: current ? current.name : null };
    return;
  }
  if (!away) return;
  const a = away;
  away = null;
  // 휴대폰이 페이지를 재워 두면 흉내 시계가 덜 갔을 수 있어요 → 실제로 지난 만큼 맞춰요(화면 모듈이 재기 전에)
  const expect = a.sim + Math.max(0, Date.now() - a.real) * clock.fast;
  if (expect - clock.now() > 1000) clock.jumpTo(expect);
  const t = session ? session.ticket : null;
  awayBack = { ms: Math.max(0, clock.now() - a.sim), screen: a.screen, ticket: t, tpb0: t ? t.pushedBack || 0 : 0 };
  setTimeout(afterVisibility, 0); // 거품 단계가 안 오는 브라우저를 위한 예비(한 번만 돌아요)
}

/** ③ 화면 모듈이 다 돈 뒤 마무리해요. */
function afterVisibility() {
  const b = awayBack;
  awayBack = null;
  if (!b || document.hidden) return;
  const already = !!b.ticket && (b.ticket.pushedBack || 0) > b.tpb0; // 대기열 화면이 이미 밀었나
  const mine = !already && b.ms > AWAY_LIMIT_MS && b.screen === 'queue' ? pushBackAway() : null;
  if (already || mine) session.log.queue.away = (session.log.queue.away || 0) + 1;
  lastAway = { ms: Math.round(b.ms), screen: b.screen, pushed: already || !!mine, by: mine ? 'app' : already ? 'screen' : null };
  trace(lastAway.pushed ? 'away-pushed' : 'away-back', current ? current.name : null);
  checkDeadline();
}

// ── 새 판 확인(js/build.js) ─────────────────────────────────
// 화면을 띄워 둔 채 [다시 하기]만 누르면 옛 JS 가 남아요(12-08: 난이도를 바꿔도 옛 화면엔 안 닿았어요). 처음 화면으로 돌아올 때와
// 처음 화면인 채 다른 앱에 다녀왔을 때, 올라가 있는 판이 내 판과 다르면 한 번 다시 열어요. 1분에 한 번만 물어봐요.
let buildAskedAt = 0;
function lookForNewBuild() {
  if (!APP_VER || !current || current.name !== 'home' || Date.now() - buildAskedAt < 60000) return;
  buildAskedAt = Date.now();
  checkBuild({ mine: APP_VER, where: () => ({ screen: current ? current.name : null, running: navigating }) });
}

// ── 새로고침 → 처음 화면 ───────────────────────────────────
// 12-05 사용자: "새로고침하면 맨 앞 페이지로". 진행 중인 판은 이어 가지 않아요(나가기와 같아요).
// 예전 판(새로고침해도 이어 가던 때)이 남긴 기록이 sessionStorage 에 있으면 지워요.
function clearLive() {
  try {
    sessionStorage.removeItem(LIVE_KEY);
  } catch {
    /* 괜찮아요 */
  }
}

/** 대기열 맨 뒤로(뒤로 가기의 대가). 잡은 자리는 놓고, 날짜부터 다시 해요. */
function sendToEnd(reason) {
  const now = clock.now();
  sim.releaseAll(now);
  sim.setDeadline(null); // 8분 제한은 다시 날짜 화면에 들어갈 때 새로 시작해요
  session.deadlineAt = null;
  session.ticket = sim.joinEnd(now);
  session.log.queue.pushedBack = (session.log.queue.pushedBack || 0) + 1;
  session.date = null;
  session.zone = null;
  session.seats = [];
  addLag('refresh', 0, 1);
  return go('queue', { reason });
}

// ── 휴대폰 뒤로 가기 ───────────────────────────────────────
let guard = false;
function armGuard() {
  if (guard) return;
  try {
    history.pushState({ rtGuard: 1 }, '');
    guard = true;
  } catch {
    /* 못 막으면 그냥 둬요 */
  }
}
window.addEventListener('popstate', () => {
  if (!guard) return;
  guard = false;
  if (current && FLOW.includes(current.name)) {
    if (current.name === 'open') {
      onQuit();
      return;
    }
    armGuard();
    if (navigating || timeUp) return; // '시간 초과' 창이 떠 있으면 [확인]을 눌러야 해요
    sendToEnd('back');
  } else if (current && SIDE.includes(current.name)) {
    go('home'); // 반응속도 연습 · 기록판: 뒤로 가기 = 처음 화면
  } else if (navigating) {
    armGuard(); // 화면이 넘어가는 중(로딩)에 누른 뒤로 가기는 먹지 않아요
  } else {
    history.back(); // 처음·결과 화면에서는 그냥 나가요
  }
});

// ── 화면 파일 받기 ─────────────────────────────────────────
// 통신이 잠깐 끊겨 한 번 못 받아도 그 실패를 기억하지 않아요. 0.5초·1.5초 뒤 두 번 더 받아 보고, 다시 받을 땐 주소에 &r=번호 를
// 붙여요(브라우저는 못 받은 모듈 주소를 기억해서 같은 주소로는 다시 안 받아요). 그 파일 안의 import 는 그대로 index.html
// importmap 의 ?v= 주소라서 이미 받은 모듈을 같이 써요. 처음 미리 받기에서 끝내 못 받은 화면은 몇 초 뒤 몰래 다시 받아 둬요.
const loaded = {};
const RETRY_GAPS_MS = Object.freeze([500, 1500]); // 실제 시간
const PREFETCH_AGAIN_MS = Object.freeze([4000, 12000]); // 미리 받기가 끝내 실패하면 이만큼 뒤 다시(실제 시간)
const APP_VER = new URL(import.meta.url).searchParams.get('v') || '';
const badUrl = new Set(); // 보통 주소로 못 받은 화면(그 주소는 다시 받아도 실패가 돌아와요)
let retryNo = 0;

function importScreen(name) {
  if (!badUrl.has(name)) return import(`./screens/${name}.js`);
  const q = new URLSearchParams();
  if (APP_VER) q.set('v', APP_VER);
  q.set('r', String(++retryNo));
  return import(`./screens/${name}.js?${q}`);
}

async function fetchScreen(name) {
  let last = null;
  for (let i = 0; i <= RETRY_GAPS_MS.length; i++) {
    if (i > 0) await new Promise((r) => setTimeout(r, RETRY_GAPS_MS[i - 1]));
    try {
      const m = await importScreen(name);
      return m.default;
    } catch (err) {
      badUrl.add(name);
      last = err;
    }
  }
  throw last;
}

function loadScreen(name) {
  if (!loaded[name]) {
    const p = fetchScreen(name);
    loaded[name] = p;
    p.catch(() => {
      if (loaded[name] === p) delete loaded[name]; // 실패는 기억하지 않아요(다음에 다시 받아요)
    });
  }
  return loaded[name];
}

/** 처음 미리 받기. 끝내 못 받은 화면은 몇 초 뒤 몰래 다시 받아 둬요. */
function prefetchScreen(name, round = 0) {
  loadScreen(name).catch(() => {
    if (round < PREFETCH_AGAIN_MS.length) setTimeout(() => prefetchScreen(name, round + 1), PREFETCH_AGAIN_MS[round]);
  });
}

/** 화면 파일을 끝내 못 받았을 때: 안내 + [다시 시도]. 누르면 같은 화면을 다시 받아 그 자리에서 열어요(순번·좌석·8분 제한 그대로). */
function showLoadFail(entry, data) {
  const msg = ui.h('p', { style: { margin: '0', color: 'var(--text-2)', fontSize: 'var(--fs-m)', lineHeight: '1.5' } }, '화면을 불러오지 못했습니다.');
  const btn = ui.h('button', { type: 'button', class: 'btn sub small', 'data-test': 'screen-retry' }, '다시 시도');
  const box = ui.h(
    'div',
    {
      'data-test': 'screen-fail',
      role: 'alert',
      style: { display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '16px', minHeight: '60vh', padding: '0 16px', textAlign: 'center' },
    },
    msg,
    btn,
  );
  $screen.append(box);
  btn.addEventListener('click', async () => {
    if (btn.disabled || current !== entry) return;
    btn.disabled = true;
    const cover = ui.loading('');
    let mod = null;
    try {
      mod = await loadScreen(entry.name);
    } catch (err) {
      console.warn(`[app] ${entry.name} 화면 파일을 다시 받지 못했어요`, err);
    }
    cover.close();
    if (current !== entry) return; // 그사이 다른 화면으로 갔어요(나가기·시간 초과 등)
    if (!mod || typeof mod.mount !== 'function') {
      btn.disabled = false;
      return;
    }
    entry.mod = mod;
    $screen.replaceChildren();
    trace('retry-ok', entry.name);
    mountScreen(entry, data);
  });
}

function mountScreen(entry, data) {
  const { name, mod } = entry;
  try {
    const r = mod.mount($screen, makeCtx(entry), data);
    if (r && typeof r.then === 'function') r.then(() => keepTitle(entry), (err) => console.error(`[app] ${name} 화면을 그리다 오류가 났어요`, err));
  } catch (err) {
    console.error(`[app] ${name} 화면을 그리다 오류가 났어요`, err);
  }
  keepTitle(entry);
}

/** 공연 이름 끝 '[겨울] 인 서울'(show.js titleKeep)이 줄 사이에서 쪼개지지 않게 한 덩이로 묶어요 — 화면마다(처음 · 대기 ·
 *  날짜 · 구역 · 결제 …) 공연 이름을 그대로 써서 여기서 한꺼번에 해요. 그린 직후와 다음 그림 때(조금 늦게 그리는 화면) 두 번 봐요. */
function keepTitle(entry) {
  const run = () => {
    if (current !== entry) return;
    try {
      ui.keepTogether($screen, SHOW.titleKeep);
    } catch (err) {
      console.error('[app] 공연 이름을 묶다 오류가 났어요', err);
    }
  };
  run();
  requestAnimationFrame(run);
}

// ── 화면 이동 ──────────────────────────────────────────────

let current = null; // { name, mod, ac, enteredAt, enterAt, visit, session }
let navigating = false;
const visits = {};

/** '나가기'가 보이는 화면 — 실제 예매 페이지(대기열부터). 공연 상세(open)는 실제 앱처럼 '나가기' 없이 그림 위 ← 로 나가요. */
const QUIT_ON = Object.freeze(['queue', 'date', 'captcha', 'zone', 'seat', 'pay']);

/** 맨 위 검은 띠: 예매 페이지는 '나가기'만, 공연 상세는 빈 띠, 처음·결과 화면은 작은 '연습용'만.
 *  반응속도 연습의 회차 화면(react 에 data.view 없음)은 실전 공연 상세 그대로라 빈 띠예요(12-09 밤) — 결과 · 기록판(data.view)은 '나가기'(→ 처음 화면). */
function setBar(name, data) {
  const practiceRound = name === 'react' && !(data && data.view);
  $quit.hidden = !QUIT_ON.includes(name) && !(SIDE.includes(name) && !practiceRound);
  if ($barTag) $barTag.hidden = FLOW.includes(name) || practiceRound;
  $app.dataset.screen = name;
}

/** 렉 연출을 건너뛰는 이동: 처음 화면으로 가기(나가기), [연습 시작] → 공연 상세(오픈 시각이 '누른 때 + 10초'로 고정이라). */
const noLag = (from, to) => to === 'home' || SIDE.includes(to) || (from === 'home' && to === 'open');

/** 화면 이동. 이동 중에 또 부르면 무시하고 false. */
async function go(name, data) {
  if (!SCREENS.includes(name) && !SIDE.includes(name)) {
    console.error(`[app] 없는 화면 이름이에요: ${name}`);
    return false;
  }
  // 끝 인사(js/closing.js isDone)가 켜져 있으면 어느 화면을 열려 해도 처음 화면(큰 글)이에요 — 연습은 다 닫았어요(12-11)
  if (name !== 'home' && isDone()) {
    name = 'home';
    data = undefined;
  }
  // '좌석 선택 시간이 초과되었습니다.' 창이 떠 있으면(줄 서 있어도) 다른 예매 화면으로 안 넘어가요 — [확인]을 눌러 결과로 가요
  // (12-05 검수: 확인 중에 8분이 끝나도 좌석 · 결제 화면이 창 뒤로 넘어갔어요). 결과(finish) · 처음 화면(나가기)은 그대로예요.
  if (timeUp && TIMED.includes(name)) {
    trace('go-blocked', name);
    return false;
  }
  if (navigating) {
    trace('go-ignored', name);
    return false;
  }
  // 다른 앱에 나가 있는 동안(또는 막 돌아와 아직 확인 전) 차례가 와도 대기열에 그대로 있어요 — 돌아와서 넘어가요
  if (name === 'date' && current && current.name === 'queue' && (document.hidden || away)) return false;
  navigating = true;
  $app.dataset.busy = '1';
  const prev = current;
  const from = prev ? prev.name : null;
  if (prev) {
    const t = clock.now();
    const s = prev.session;
    s.time[prev.name] = (s.time[prev.name] || 0) + Math.max(0, t - prev.enterAt);
    s.trail.push({ screen: prev.name, at: prev.enteredAt, until: t });
    prev.ac.abort();
    try {
      if (prev.mod && prev.mod.unmount) prev.mod.unmount();
    } catch (err) {
      console.error(`[app] ${prev.name} 화면을 정리하다 오류가 났어요`, err);
    }
    current = null;
  }
  trace('leave', from);
  const t0 = clock.now();
  if (!noLag(from, name)) {
    try {
      await chaos.transition(from, name, $screen);
    } catch (err) {
      console.error('[app] 렉 연출 중 오류가 났어요', err);
    }
  }
  if (quitting) return false; // 로딩 중에 '나가기'를 눌렀어요 → 처음 화면으로 다시 열리는 중
  const waited = Math.max(0, clock.now() - t0);
  if (from && session) {
    session.lagMs += waited;
    session.loads.push({ from, to: name, at: t0, ms: waited });
  }

  let mod = null;
  for (;;) {
    // 넘어가는 사이에 판이 끝났으면(시간 초과 [확인] 등) 가던 화면 대신 결과 화면으로
    if (session && session.outcome && FLOW.includes(name)) {
      name = 'result';
      data = undefined;
    }
    // 미리 받아 둔 화면은 바로 와요. 다시 받는 중이라 늦으면 흰 로딩을 덮어요(진입 화면 ② 가 떠 있으면 그게 로딩이에요).
    let cover = null;
    const coverTimer = setTimeout(() => {
      if (!$screen.querySelector('.en-cover')) cover = ui.loading('');
    }, 150);
    try {
      mod = await loadScreen(name);
    } catch (err) {
      console.error(`[app] ${name} 화면 파일을 못 불러왔어요`, err);
    }
    clearTimeout(coverTimer);
    if (cover) cover.close();
    if (quitting) return false;
    if (!(session && session.outcome && FLOW.includes(name))) break;
  }

  $screen.replaceChildren();
  $screen.className = `screen screen-${name}`;
  $screen.dataset.screen = name;
  setBar(name, data);
  // 사람 확인(12-10 · js/human.js): 처음 · 결과 · 기록판 화면에서만 새 표를 받고 확인 칸을 보여 줘요(게임 화면을 가리지 않게)
  human.setSafe(name === 'home' || name === 'result' || (name === 'react' && !!data && (data.view === 'result' || data.view === 'board')));
  window.scrollTo(0, 0);
  visits[name] = (visits[name] || 0) + 1;
  // 반응속도 연습은 회차마다(들어갈 때마다) 새 판 상태(렉 난수 · 렉 기록이 지난 회차와 안 섞이게 — 오픈 시각은 react.js 가 회차마다 '지금 + 5초'로 정해요).
  // 결과 · 기록판(data.view)을 보러 갈 때는 그대로예요.
  if (SIDE.includes(name) && !(data && data.view)) setupRun({ diff: runDiff() });
  const now = clock.now();
  const entry = { name, mod, ac: new AbortController(), enteredAt: now, enterAt: now, visit: visits[name], session };
  // 대기열을 지나 날짜 화면에 들어온 순간부터 좌석 선택 8분(날짜 화면으로 되돌아온 건 그대로)
  if (name === 'date' && session && !session.outcome && !params.look && (from === 'queue' || sim.deadline == null)) startDeadline(now); // 둘러보기는 8분 제한이 없어요
  current = entry;
  navigating = false;
  delete $app.dataset.busy;
  if (FLOW.includes(name) || SIDE.includes(name)) armGuard();
  trace('enter', name);

  if (!mod || typeof mod.mount !== 'function') {
    trace('load-fail', name);
    showLoadFail(entry, data);
    return false;
  }
  mountScreen(entry, data);
  if (name === 'home' && from) lookForNewBuild(); // 한 판을 끝내고 돌아왔어요 → 그사이 새 판이 올라왔나
  return true;
}

/*
 * ctx — 화면마다 새로 만들어 mount(el, ctx, data) 에 넘겨요. 화면이 내려가면(ctx.signal 끊김) 아래 도우미가 저절로 멈춰요.
 *
 *   ctx.name                 지금 화면 이름
 *   ctx.session              한 판 상태(newSession 모양). 직접 읽고 써도 돼요.
 *   ctx.go(이름, data)        화면 이동(렉 연출을 거쳐요). 이 화면이 이미 내려갔으면 아무것도 안 해요.
 *   ctx.begin()              새 판 시작(지옥 · 1장 · 지금부터 10초 뒤 오픈 고정) → 'open' (처음 화면이 불러요)
 *   ctx.quit()               연습을 그만두고 처음 화면으로(위 띠 '나가기'와 같아요)
 *   ctx.finish(ok, reason)   끝내기 → 기록 저장 → 'result'. 실패 이유: 'soldout'(좌석이 다 팔림) · 'timeout'(8분 초과 — app.js 가 해요)
 *   ctx.log({ … })           session.log[이 화면] 에 합쳐 넣기
 *   ctx.bump('wrong', n=1)   session.log[이 화면].wrong += n
 *   ctx.lag(종류, ms, n=1)    렉으로 잃은 시간 적기 → session.lags[종류] (종류 이름은 chaos.labels)
 *   ctx.sim / chaos / clock / store / hall    공통 장치(같은 하나를 같이 써요)
 *   ctx.rng                  이 화면 전용 씨앗 난수(같은 씨앗이면 같은 순서)
 *   ctx.show / grades / notes / diffs / fixed / dateById   공연 정보·등급과 가격·안내 글·난이도·고정 설정(show.js)
 *   ctx.ui / h / svg / fmt / icon   화면 도우미와 공통 부품(ui.js, 목록은 docs/ui-kit.md)
 *   ctx.params               주소 장치 { test, fast, chaos, screen, seed, diff }
 *   ctx.test                 ?test=1 인가
 *   ctx.expose(key, value)   시험일 때만 window.__test[key] = value (보안문자 답: ctx.expose('captcha', 'ABCDEF'))
 *   ctx.signal / alive()     화면이 내려가면 끊기는 AbortSignal / 아직 이 화면인가
 *   ctx.sleep(ms)            흉내 시간 기다리기(화면이 내려가면 영영 안 끝나서 뒤 코드가 안 돌아요)
 *   ctx.after(ms, fn) / every(ms, fn)   흉내 시간 타이머. fn(지금 시각). 멈추는 함수를 돌려줘요.
 *   ctx.frame(fn)            매 화면 그림마다(requestAnimationFrame) fn(지금 시각)
 *   ctx.on(대상, 'click', fn, opts)   이벤트 달기(저절로 떼어져요). 렉 없이 바로 반응해요.
 *   ctx.tap(대상, fn)         렉 있는 누름(chaos.wrapTap). fn(ev, { tapAt, firedAt, lagMs }) — 예매 단추·좌석·결제에 써요.
 *   ctx.toast(글, { kind, ms })   아래 짙은 회색 작은 알림(누름을 막지 않아요 — 밑의 단추가 그대로 눌려요)
 *   ctx.modal({ title, body, actions })  알림창 → 누른 value 로 끝나는 Promise(화면이 내려가면 저절로 닫혀요)
 *   ctx.alert(글, { title, ok })        한 줄 알림창(예: '이미 선택된 좌석입니다.') → [확인]으로 끝나는 Promise
 *   ctx.loading(글)           검은 띠 아래 화면을 덮는 흰 로딩(글은 비워도 돼요) → { set(글), close() }
 */
function makeCtx(entry) {
  const signal = entry.ac.signal;
  const alive = () => current === entry && !signal.aborted;
  const onAbort = (fn) => signal.addEventListener('abort', fn, { once: true });
  const logOf = () => {
    const s = entry.session;
    if (!s.log[entry.name]) s.log[entry.name] = {};
    return s.log[entry.name];
  };
  return {
    name: entry.name,
    get session() {
      return session;
    },
    params,
    test: params.test,
    sim,
    chaos,
    clock,
    store,
    hall,
    show: SHOW,
    grades: GRADES,
    notes: NOTES,
    diffs: DIFFS,
    fixed: FIXED,
    dateById,
    ui,
    h: ui.h,
    svg: ui.svg,
    fmt: ui.fmt,
    icon: ui.icon,
    rng: createRng(entry.session.seed).fork(`${entry.name}#${entry.session.run}#${entry.visit}`),
    signal,
    alive,
    go: (name, data) => (alive() ? go(name, data) : Promise.resolve(false)),
    begin: () => (alive() ? begin() : Promise.resolve(false)),
    quit: () => (alive() ? onQuit() : undefined),
    finish: (ok, reason) => (alive() ? finish(ok, reason) : Promise.resolve(false)),
    log(fields) {
      return Object.assign(logOf(), fields);
    },
    bump(key, n = 1) {
      const L = logOf();
      L[key] = (Number(L[key]) || 0) + n;
      return L[key];
    },
    lag(kind, ms = 0, n = 1) {
      if (alive()) addLag(kind, ms, n);
    },
    expose(key, value) {
      if (params.test && window.__test) window.__test[key] = value;
    },
    sleep: (ms) => clock.sleep(ms, signal),
    after(ms, fn) {
      const stop = clock.after(ms, () => alive() && fn(clock.now()));
      onAbort(stop);
      return stop;
    },
    every(ms, fn) {
      const stop = clock.every(ms, () => alive() && fn(clock.now()));
      onAbort(stop);
      return stop;
    },
    frame(fn) {
      let id = 0;
      const loop = () => {
        if (!alive()) return;
        fn(clock.now());
        id = requestAnimationFrame(loop);
      };
      id = requestAnimationFrame(loop);
      const stop = () => cancelAnimationFrame(id);
      onAbort(stop);
      return stop;
    },
    on(target, type, fn, opts = {}) {
      target.addEventListener(type, fn, { ...opts, signal });
    },
    tap(target, fn) {
      const off = chaos.wrapTap(target, (ev, info) => (alive() ? fn(ev, info) : undefined));
      onAbort(() => off && off());
      return off;
    },
    toast: ui.toast,
    modal(opts) {
      const m = ui.modal(opts);
      onAbort(() => m.close(null));
      return m;
    },
    alert(text, opts) {
      const m = ui.alert(text, opts);
      onAbort(() => m.close(null));
      return m;
    },
    loading(text) {
      const l = ui.loading(text);
      onAbort(() => l.close());
      return l;
    },
  };
}

// ── ?screen=이름: 그 화면에서 바로 시작할 수 있게 앞 단계를 그럴듯하게 채워요(시험·개발용) ──
const DIRECT_END = Object.freeze({ vip: [50, 60], general: [66, 80] }); // 바로가기 판의 매진 초(오픈 뒤) — 12-07 저녁 값 그대로
function prepareDirect(name) {
  if (name === 'home' || SIDE.includes(name)) return;
  const now = clock.now();
  if (name === 'open') {
    setupRun({ openAt: now + FIXED.openDelayMs });
    return;
  }
  // 12-07 판매가 오픈 기준 고정 시계(sim abs: 10초 시작 · 바로가기 판은 아래 DIRECT_END 대로 1분 안팎 매진)라서 바로가기는 오픈 12초 뒤로 쳐요(30초면 시험할 빈자리가 거의 없어요)
  // 화면 한가운데로 바로 들어가는 판(날짜 · 보안문자 · 구역 · 좌석 · 결제 · 결과)은 느린 연습 시간표(DIRECT_END)로 팔려요 — 순위에 안 남는 시험 · 개발용이라
  // 난이도(sim PARAMS abs.endSec)를 당겨도 그 화면을 둘러볼 빈자리가 남아 있게요. 대기열 바로가기는 진짜 시간표 그대로예요.
  // 둘러보기(?look=1)는 진짜 시간표로 '오픈 12초 뒤' 모습을 만들어 그대로 멈춰요(아래 sim.lookAround) — 구역마다 1할 남짓 남은 모습
  setupRun({ openAt: now - (name === 'queue' ? 1500 : 12000), endSec: name === 'queue' || params.look ? null : DIRECT_END });
  const s = session;
  const late = 420;
  s.log.open.lateMs = late;
  s.ticket = sim.joinQueue(late, s.openAt + late);
  s.log.queue.rank = s.ticket.rank;
  if (name === 'queue') return;
  // 결제·결과 바로가기는 잡은 좌석이 있어야 볼 게 있어요 → 이번 판을 '붙는 판'으로 정하고(sim.forceLuck — 시험용) 좌석을 잡아요
  // (12-05 검수: 반응 0.42초 줄이라 대부분 떨어지는 판이 돼 '선택된 좌석이 없습니다.'만 떴어요). 다른 바로가기는 그대로 뽑기예요.
  if (name === 'pay' || name === 'result') sim.forceLuck(0, now);
  if (params.look) sim.lookAround(now); // 판매 멈춤 · 빈자리는 늘 잡힘
  else if (TIMED.includes(name)) startDeadline(now); // 날짜 화면부터는 좌석 선택 8분이 이미 돌고 있어요
  const at = SCREENS.indexOf(name);
  if (at > SCREENS.indexOf('date')) {
    s.date = SHOW.dates[0].id;
    s.log.date.dateId = s.date;
  }
  if (at > SCREENS.indexOf('zone')) {
    let best = hall.ZONES[0];
    for (const z of hall.ZONES) if (sim.leftByZone(s.date, z.id, now) > sim.leftByZone(s.date, best.id, now)) best = z;
    s.zone = params.look && hall.zoneById(params.lookZone) ? params.lookZone : best.id; // 둘러보기 ?zone=F3 → 그 구역부터
  }
  if (at > SCREENS.indexOf('seat')) {
    const free = sim.seatsOf(s.date, s.zone, now).filter((x) => !x.sold);
    for (const seat of free) {
      if (sim.tryGrab(s.date, [seat.id], now, 0).ok) {
        s.seats = [seat.id];
        break;
      }
    }
  }
  if (name === 'result') {
    // 보기용 기록(저장하지 않아요)
    s.time = { open: 9000, queue: 23400, date: 2100, captcha: 6400, zone: 1800, seat: 3500, pay: 4200 };
    s.lagMs = 9300;
    s.lags = { white: { ms: 4200, n: 1 }, stale: { ms: 6100, n: 1 }, sold: { ms: 0, n: 3 } };
    s.log.captcha.wrong = 1;
    s.log.seat.tries = 3;
    s.log.seat.missed = 2;
    s.outcome = { ok: s.seats.length > 0, reason: s.seats.length ? '' : '좌석을 잡지 못했어요', at: now, totalMs: 61234 };
    s.saved = { isBest: false, best: store.best(s.diff), prev: store.best(s.diff) };
  }
}

// ── 시험 장치(?test=1) ─────────────────────────────────────
function trace(kind, name) {
  if (params.test && window.__test) window.__test.trace.push({ t: Math.round(clock.now()), kind, name });
}

function setupTest() {
  window.__test = {
    get screen() {
      return current ? current.name : null;
    },
    get busy() {
      return navigating;
    },
    get session() {
      return session;
    },
    sim,
    clock,
    chaos,
    hall,
    store,
    ui,
    params,
    /** 마지막으로 다른 앱에 다녀온 것 { ms, screen, pushed, before, after } | null */
    get away() {
      return lastAway;
    },
    /** 좌석 선택 제한이 끝나는 시각(ms) | null */
    get deadline() {
      return sim.deadline;
    },
    /** 이번 판 렉 난수 씨앗 — 새로고침 없는 판은 createRng(seed).fork('chaos').seed, 새로고침마다 달라요 */
    get chaosSeed() {
      return chaosSeed;
    },
    /** 화면 방문 번호(새로고침해도 이어서 세요) — 화면 난수 ctx.rng 이름에 들어가요 */
    get visits() {
      return { ...visits };
    },
    go: (name, data) => go(name, data),
    captcha: null, // 보안문자 화면이 지금 답을 넣어요
    trace: [], // 화면 이동 기록
  };
}

// ── 위 띠의 '나가기' ───────────────────────────────────────
let quitting = false;

/** 연습을 그만두고 처음 화면으로(묻지 않고 바로 — 실제 앱의 '나가기'처럼). */
function onQuit() {
  if (quitting) return;
  dropTimeUp();
  if (session && !session.outcome) {
    try {
      sim.releaseAll(clock.now());
    } catch (err) {
      console.error('[app] 잡은 자리를 놓다 오류가 났어요', err);
    }
  }
  if (!navigating) {
    go('home');
    return;
  }
  // 화면이 넘어가는 중(긴 로딩 · 하얀 화면)이면 그 연출을 기다리지 않고 처음 화면으로 다시 열어요.
  quitting = true;
  const q = new URLSearchParams(location.search);
  q.delete('screen');
  const qs = q.toString();
  location.replace(`${location.pathname}${qs ? `?${qs}` : ''}`);
}

// ── 아래 고정 띠(.dock) 높이 → #app 의 --dock-h ─────────────
// 화면 아래 여백 · 떠 있는 알약 · 토스트가 띠 높이만큼 비켜 줘요(base.css). 띠가 없으면 변수를 지워요.
function watchDock() {
  let seen = null;
  const sync = () => {
    if (seen && seen.isConnected) $app.style.setProperty('--dock-h', `${Math.ceil(seen.getBoundingClientRect().height)}px`);
    else $app.style.removeProperty('--dock-h');
  };
  const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(sync) : null;
  const look = () => {
    const d = $screen.querySelector('.dock');
    if (d === seen) return;
    if (ro) ro.disconnect();
    seen = d;
    if (d && ro) ro.observe(d);
    sync();
  };
  new MutationObserver(look).observe($screen, { childList: true, subtree: true });
}

/** 사람 확인(12-10 · js/human.js) 켜기 — 기록을 보내는 곳(공개 주소 · 폰)에서만. 이 기기(localhost)에서는 ?human=mock 일 때만 켜요:
 *  시험 대본이 순위 서버 흉내 주소로 주는 흉내 파일을 받아서 바깥 요청이 없어요. PC 는 판을 시작할 수 없으니 안 켜요. */
function startHuman(anyDevice = false) {
  if (!API || !RECORD) return;
  let src = HUMAN_SRC;
  if (LOCAL_HOST) {
    if (new URLSearchParams(location.search).get('human') !== 'mock') return;
    src = `${API}/turnstile-stub.js`;
  }
  if (!anyDevice && !isPhoneLike(navigator, { skipGpu: params.test && LOCAL_HOST })) return;
  human.init({ src, sitekey: HUMAN_KEY });
}

// ── 시작 ───────────────────────────────────────────────────
function boot() {
  watchDock();
  clock.setFast(params.fast);
  if (params.test) setupTest();
  setupRun({ diff: runDiff() });
  for (const n of [...SCREENS, ...SIDE]) prefetchScreen(n);
  $quit.addEventListener('click', onQuit);
  // 화면 숨김: window 잡는 단계(capture)에서 화면 모듈보다 먼저, 거품 단계(bubble)에서 화면 모듈 다음에 받아요
  window.addEventListener('visibilitychange', onVisibility, true);
  window.addEventListener('visibilitychange', afterVisibility);
  window.addEventListener('visibilitychange', () => {
    if (!document.hidden) lookForNewBuild(); // 처음 화면인 채 오래 두었다 돌아왔어요
  });
  setInterval(checkDeadline, 250);
  clearLive(); // 새로고침하면 처음 화면(진행 중이던 판은 이어 가지 않아요 — 12-05)
  if (isDone()) {
    // 끝 인사: 바로 들어가기(?look · ?screen) 없이 처음 화면만. 롤링페이퍼(js/say.js)에 글을 붙일 때 쓰는 사람 확인은 PC 도 켜요
    startHuman(true);
    return void go('home');
  }
  startHuman();
  // 12-14 실전 모드 잠금(공연장 · 좌석 발표 전): 둘러보기(?look) · 바로가기(?screen)로도 예매 화면에 못 들어가요
  const start = isRealLocked() ? 'home' : params.look ? (hall.zoneById(params.lookZone) ? 'seat' : 'zone') : (params.screen ?? 'home');
  prepareDirect(start);
  go(start);
}

boot();
