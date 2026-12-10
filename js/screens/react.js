// 반응속도 연습(12-09 사용자) — 처음 화면 '반응속도 연습' 단추 → 실전 오픈 대기 화면 그대로 10번 → 평균 · 최고 · 최저 + 서버 기록 중 상위 몇 %
// → '반응속도 기록판'(실전 순위와 따로 — 그리기 · 서버 주고받기는 js/react-board.js).
//
// 12-09 밤 사용자 "반응속도 화면 실제 화면처럼 팝업도 다 띄워 두고, 속도는 나중에 보여 주는 걸로" · "10초가 아니라 5초로":
//   한 회차 = 실전 '공연 상세(오픈 대기)' 화면(js/screens/open.js — 큰 그림 · 탭 · 맨 아래 [예매하기])과 그 위 '예매 대기' 시트(waitsheet.js —
//   오픈 일시 글 · '티켓 예매까지 00:05 남았습니다' · 동의 체크 · [티켓 예매하기] 회색 → 오픈에 보라)가 실전과 똑같이 떠요(open.js 를 연습 모드 data.practice 로 불러요).
//   오픈 시각 = 회차마다 화면이 뜬 때 + 5초(PRACTICE_OPEN_MS — 실전 모드는 10초 그대로). 켜진 뒤 처리 전 마지막 누름(js/taps.js · 렉 포함)이 내 반응 —
//   실전 [예매하기]와 같은 코드가 재요. 켜진 뒤 3초 안에 안 누르면 그 회차는 3.000초(TIMEOUT_MS). 회차 중엔 속도를 안 보여 줘요.
//   누르면(실전에선 ① 이동 화면으로 가는 순간) ① 이동 화면 모양을 0.4~0.8초만 보여 주고 다음 회차의 오픈 대기 화면으로 가요.
//   실전 화면과 다른 표시는 큰 그림 위 ← 옆 작은 칩 '반응속도 연습 3/10' 하나뿐이에요.
//   나가기: 그림 위 ←(실전과 같이 ctx.quit → 처음 화면) · 휴대폰 뒤로 가기(app.js SIDE 규칙) · 새로고침 = 처음 화면.
// 10회 뒤 결과 화면 → POST /react/finish(폰 · 공개 주소만). PC 는 연습 회차부터 못 열어요(12-09 처음 화면 단추 · 12-10 기록판 · 결과 단추와 화면 입구도 —
//   practiceOk · pcBlocked). 그래도 결과 화면까지 오면 기록은 안 보내요('PC 기록은 남지 않아요').
//   로컬 미리보기(?api= 없음)도 안 보내요. 서버 실패면 [다시 보내기].
// 12-09 사용자 "반응속도 기록판도 이름 작성되게 해줘": 기록을 남긴 결과 화면의 '평균 상위 ○%' 줄 아래 '이름: ○○ [이름 바꾸기]' 한 줄(react-board.js renameBox —
//   실전 결과 화면의 [이름 바꾸기]와 같은 모양 · 같은 말) · 기록판 내 줄 아래에도 [이름 바꾸기]. 이름은 localStorage 'tp-nick'(실전과 같은 열쇠), 없으면 서버 답 내 줄 이름.
//   [저장] → POST /react/nick → 답으로 이름 · 기록판을 다시 그리고 'tp-nick' 에 답의 이름을 둬요. 로컬 미리보기 · PC(기록이 없으니)에선 단추가 없어요.
//
// 화면 길(app.js): 'react' 는 실전 흐름 밖 옆 화면이에요. 회차마다 ctx.go('react', { round, times }) 로 같은 화면을 새로 띄워요(ctx 신호가 회차마다 새로 —
//   open.js 의 그림 · 시트 · 타이머가 깨끗이 정리돼요). app.js 가 들어올 때마다 새 판 상태(setupRun)를 만들고, 회차 화면은 공연 상세처럼 위 띠가 비어 있어요.
//   data { view: 'board', board? } 면 기록판, { view: 'result', times } 면 결과, 아니면 연습 회차(data.round · data.times 가 없으면 1회차부터).
// 시험 계약(data-test): 회차 화면은 open.js 와 같아요(book · wait-sheet · wait-book · wait-count · wait-close · agree · detail-back · reload …) + rx-round(칩) ·
//   결과 rx-result · rx-avg · rx-best · rx-worst · rx-pct · rx-note · rx-resend · rx-again · rx-board · rx-home · rx-cell(data-i, data-ms) · (기록판은 react-board.js)
//   이름 바꾸기(결과 화면 · 기록을 남긴 뒤만): rx-nick · rx-nick-name · rx-rename · rx-nick-input · rx-nick-save · rx-nick-cancel · rx-nick-hint · rx-nick-msg (기록판은 rboard-…)
//   ?test=1 이면 window.__test.react = { times, phase('wait' | 'lit' | 'done' | 'end'), round(0부터), openedAt, shownAt, openAt, sent }

import openScreen from './open.js';
import { runEntryTransition } from './entry.js';
import { isPhoneLike, PRACTICE_PC_TEXT } from '../device.js';
import { ROUNDS, summarize, fmtSec, secText, pctLine, sendReact, startReact, sendMode, fetchReactBoard, mountReactBoard, ensureReactCss, sendReactNick, renameBox } from '../react-board.js';
import { getNick } from '../board.js';
import { human } from '../human.js';

export const TIMEOUT_MS = 3000; // 켜진 뒤 이 안에 안 누르면 그 회차 3.000초
export const PRACTICE_OPEN_MS = 5000; // 회차마다 화면이 뜬 때부터 오픈까지(실전 모드는 10초 — show.js FIXED.openDelayMs)
const HARD_WAIT_MS = 6000; // 눌렀는데 처리가 끝내 안 오면(만일) 켜진 때부터 이만큼 뒤에 그 누름으로 끝내요
const ENTRY_MIN_MS = 400; // 누른 뒤 ① 이동 화면 모양을 잠깐(실전은 1~3초 + ② 불러오기)
const ENTRY_MAX_MS = 800;

/** 한 회차 기록(ms)으로 다듬기: 0 아래는 0, 3초를 넘으면 3000(안 누른 것보다 나쁘지 않게), 정수. */
export function clampRound(ms) {
  const v = ms == null || ms === '' ? NaN : Number(ms);
  if (!Number.isFinite(v)) return TIMEOUT_MS;
  return Math.min(TIMEOUT_MS, Math.max(0, Math.round(v)));
}

const REFUSED = Object.freeze({
  pc: 'PC 기록은 남지 않아요.',
  limit: '오늘은 이 폰으로 기록을 더 남길 수 없어요(하루 200번까지).',
  // 12-10 긴급 — 게임 없이 숫자만 보내는 것 막기(서버가 입장권 · 걸린 시간 · 기록 모양을 봐요)
  old: '사이트가 새로 바뀌었어요. 새로고침한 뒤 다시 해 주세요.',
  fast: '정상 게임 시간보다 빨리 끝난 기록이라 남기지 않았어요.',
  odd: '사람 손으로 나오기 어려운 기록이라 남기지 않았어요.',
  done: '이미 남긴 기록이에요.',
  expired: '시작한 지 30분이 넘어서 기록을 남기지 못했어요.',
  nosid: '기록 확인에 실패했어요. 처음부터 다시 해 주세요.',
  device: '기록 확인에 실패했어요. 처음부터 다시 해 주세요.',
});
const NO_TICKET = '서버와 연결이 안 돼서 이번 기록은 남기지 못했어요.';
const NO_HUMAN = '사람 확인이 안 돼서 이번 기록은 남지 않았어요. 처음 화면 아래에 확인 칸이 뜨면 눌러 주세요.';

/** 이 화면이 폰인가(실전 [실전 모드 시작]과 같은 기준 — 로컬 시험 ?test=1 은 그래픽 칩만 건너뛰어요) */
function phoneHere(ctx) {
  const localTest = !!ctx.params.test && /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  return isPhoneLike(navigator, { skipGpu: localTest });
}

/** 연습 회차로 가도 되나(12-10 사용자 "기록판보고 반응속도 연습으로 넘어가면 pc에서 되는데?"): PC 막기가 처음 화면 단추(home.js)에만 있어서
 *  기록판 아래 [반응속도 연습] · 결과 화면 [다시 하기]로는 PC 도 회차가 열렸어요. 연습 회차로 가는 단추는 모두 이걸 거쳐요 —
 *  PC 면 처음 화면과 같은 '연습 불가' 창만 띄우고 지금 화면 그대로 false. */
function practiceOk(ctx) {
  if (phoneHere(ctx)) return true;
  ctx.alert(PRACTICE_PC_TEXT, { title: '연습 불가' });
  return false;
}

/** 화면 입구 막기: 단추 말고 다른 길(앞으로 생길 단추 · 로컬 ?screen=react 등)로 PC 에서 연습 회차가 열려도 회차를 안 띄워요.
 *  빈 화면 위에 '연습 불가' 창 → [확인] → 처음 화면. 입장권(/react/start)도 안 받아요. */
function pcBlocked(ctx) {
  Promise.resolve(ctx.alert(PRACTICE_PC_TEXT, { title: '연습 불가' })).then(() => {
    if (ctx.alive()) ctx.go('home');
  });
}

/** 이름을 바꿀 수 있는 곳인가: 기록을 보낼 수 있는 곳(공개 주소 · 기록 켜짐) + 폰. 로컬 미리보기 · PC 는 기록이 없으니 단추를 안 보여 줘요. */
function canRename(ctx) {
  return sendMode() === 'ok' && phoneHere(ctx);
}

export default {
  mount(el, ctx, data) {
    ensureReactCss();
    if (data && data.view === 'board') boardView(el, ctx, data);
    else if (data && data.view === 'result' && Array.isArray(data.times) && data.times.length === ROUNDS) resultView(el, ctx, data.times, data.tok, data.noTok);
    else if (!phoneHere(ctx)) pcBlocked(ctx); // 여기부터는 연습 회차 — PC 는 어느 길로 와도 막아요(12-10)
    else if (needTicket(ctx, data)) ticketStep(el, ctx);
    else practiceRound(el, ctx, data);
  },
  unmount() {},
};

/** 1회차 앞에서 입장권을 받아야 하나(12-10 긴급): 기록을 보낼 수 있는 곳(공개 주소 · 폰)이고 아직 안 받아 봤을 때(data.tok 이 아예 없음).
 *  받아 봤으면 data.tok 은 글자(입장권) 또는 null(못 받음)이에요. */
function needTicket(ctx, data) {
  const round = data && Number.isInteger(data.round) ? data.round : 0;
  if (round !== 0 || (data && data.tok !== undefined)) return false;
  return sendMode() === 'ok' && phoneHere(ctx);
}

/** 12-10 긴급: 1회차 앞 — 서버에서 입장권을 받은 뒤에 1회차 화면을 띄워요(react-board.js startReact).
 *  서버가 '입장권을 준 때 ~ 기록을 받은 때'로 걸린 시간을 재서, 답을 받기 전에 1회차를 시작하면 통신이 느린 폰의 진짜 기록이 '너무 빠름'으로 버려질 수 있어요.
 *  못 받으면(통신 실패 · 5초) 연습은 그대로 하고 결과 화면에 '이번 기록은 남기지 못했어요'. */
function ticketStep(el, ctx) {
  ctx.expose('react', { times: [], phase: 'ticket', round: 0, openedAt: null, sent: null });
  const cover = typeof ctx.loading === 'function' ? ctx.loading('') : null;
  human.setSafe(true); // 12-10 낮: 사람 확인 표가 없으면 새로 받고, 체크 칸이 꼭 필요하면 이 로딩 위에 보여 줘요(1회차가 뜨면 app.js 가 다시 숨겨요)
  const ask = () => {
    try {
      if (cover) cover.set('기록을 남기려면 아래 확인 칸을 눌러 주세요.');
    } catch {
      /* 글을 못 바꿔도 기다리기는 그대로 */
    }
  };
  const done = (r) => {
    try {
      if (cover) cover.close();
    } catch {
      /* 덮개 닫기에 실패해도 그대로 */
    }
    if (!ctx.alive()) return;
    ctx.go('react', { round: 0, tok: r && r.kind === 'ok' ? r.tok : null, noTok: r && r.kind === 'refused' ? r.why : null });
  };
  // 확인 칸이 뜨면 누를 때까지(90초까지) 기다렸다가 입장권을 받아요([다시 하기]로 바로 온 때도)
  human
    .ready({ maxMs: 6000, userMaxMs: 90_000, onUser: ask })
    .then(() => (ctx.alive() ? startReact() : null))
    .then(done, () => done(null));
}

/** 아래 단추 줄: [반응속도 연습] · [처음으로] (기록판 화면) */
function boardView(el, ctx, data) {
  const { h } = ctx;
  const wrap = h('div', { class: 'rx rx-boardview' });
  el.append(wrap);
  const first = data && data.board ? data.board : fetchReactBoard();
  // 내 줄 아래 [이름 바꾸기](12-09) — 로컬 미리보기 · PC 는 없어요
  mountReactBoard(wrap, first, { onRefresh: () => fetchReactBoard(), onNick: canRename(ctx) ? (v) => sendReactNick(v) : undefined });
  const again = h('button', { type: 'button', class: 'btn purple', 'data-test': 'rx-again' }, '반응속도 연습');
  const home = h('button', { type: 'button', class: 'btn sub', 'data-test': 'rx-home' }, '처음으로');
  wrap.append(h('div', { class: 'rx-acts' }, again, home));
  ctx.on(again, 'click', () => {
    if (practiceOk(ctx)) ctx.go('react');
  });
  ctx.on(home, 'click', () => ctx.go('home'));
}

/** 한 회차 — 실전 오픈 대기 화면(open.js)을 연습 모드로 띄워요. */
function practiceRound(el, ctx, data) {
  const { h, clock } = ctx;
  const round = data && Number.isInteger(data.round) && data.round >= 0 && data.round < ROUNDS ? data.round : 0;
  const times = new Array(ROUNDS).fill(null);
  if (data && Array.isArray(data.times)) data.times.forEach((v, i) => (times[i] = i < round && Number.isFinite(v) ? v : null));
  const tok = data && typeof data.tok === 'string' && data.tok ? data.tok : null; // 이 묶음의 입장권(12-10) — 회차마다 넘기고 결과 화면이 서버에 내요
  const noTok = data && typeof data.noTok === 'string' ? data.noTok : null; // 입장권을 못 받은 이유(서버가 안 줌 — 'human' 등)
  const shownAt = clock.now();
  const openAt = shownAt + PRACTICE_OPEN_MS; // 이 회차 오픈 시각(open.js 가 세션 오픈 시각으로 써요)
  let openedAt = null; // 단추가 켜진 때(open.js 가 알려 줘요)
  let done = false;
  const rawTaps = []; // 켜진 뒤 '3초 안에 안 누름'을 가릴 누름 기록(렉으로 처리가 늦어도 누른 건 기다려요)

  ctx.expose('react', {
    times,
    get phase() {
      return done ? 'done' : openedAt == null ? 'wait' : 'lit';
    },
    round,
    get openedAt() {
      return openedAt;
    },
    shownAt,
    openAt,
    sent: null,
  });

  // 실전 공연 상세의 꾸밈(css/home.css 는 .screen-open 아래로만 써요). 시험 · app.js 의 화면 이름(data-screen="react")은 그대로예요.
  el.classList.remove('screen-react');
  el.classList.add('screen-open');

  // 모든 누름(아래 띠 · 시트, 렉 없이 바로)을 적어 둬요 — 켜진 뒤 누른 게 있으면 3초가 지나도 그 처리(open.js press)를 기다려요
  ctx.on(
    el,
    'click',
    (ev) => {
      const t = ev.target instanceof Element ? ev.target.closest('[data-test="book"], [data-test="wait-book"]') : null;
      if (t && !done) rawTaps.push(clock.eventTime(ev));
    },
    { capture: true },
  );

  openScreen.mount(el, ctx, {
    practice: {
      openAt,
      onOpen: (at) => {
        if (openedAt == null) openedAt = at;
      },
      onTap: (info) => finish(info.reactMs),
    },
  });

  // 실전 화면에 없는 표시는 이 칩 하나: 큰 그림 위 ← 옆 '반응속도 연습 3/10'(글자 14px 이상 — css 는 react-board.js)
  const hero = el.querySelector('.dt-hero');
  if (hero) hero.append(h('span', { class: 'rx-chip', 'data-test': 'rx-round' }, '반응속도 연습 ', h('b', `${round + 1}/${ROUNDS}`)));

  // 켜진 뒤 3초 안에 안 누르면 3.000초. 누른 게 있으면 그 처리를 기다리고, 끝내 안 오면 HARD_WAIT_MS 에 그 마지막 누름으로.
  ctx.frame((t) => {
    if (done || openedAt == null) return;
    const since = t - openedAt;
    if (since < TIMEOUT_MS) return;
    const pending = rawTaps.filter((at) => at >= openedAt);
    if (!pending.length) finish(TIMEOUT_MS);
    else if (since >= HARD_WAIT_MS) finish(Math.max(...pending) - openedAt);
  });

  async function finish(ms) {
    if (done) return;
    done = true;
    times[round] = clampRound(ms);
    const next = round + 1;
    // 실전에선 여기서 ① 이동 화면으로 가요 — 그 모양을 잠깐만 보여 주고 넘어가요(속도는 10번 뒤에)
    const shown = ms < TIMEOUT_MS ? await runEntryTransition(el, { aMs: Math.round(ctx.rng.range(ENTRY_MIN_MS, ENTRY_MAX_MS)), bMs: 0, keep: false, signal: ctx.signal }) : true;
    if (!shown || !ctx.alive()) return;
    if (next >= ROUNDS) ctx.go('react', { view: 'result', times: times.slice(), tok, noTok });
    else ctx.go('react', { round: next, times: times.slice(), tok, noTok });
  }
}

/** 10회 뒤 결과: 평균 · 최고 · 최저 · 상위 % · 10회 칸 · [다시 하기] [기록판] [처음으로] */
function resultView(el, ctx, times, tok, noTok) {
  const { h } = ctx;
  let sent = null; // 서버 답
  let lastBoard = null;
  ctx.expose('react', {
    times,
    phase: 'end',
    round: ROUNDS,
    openedAt: null,
    get sent() {
      return sent;
    },
  });

  const cells = times.map((ms, i) => {
    const v = clampRound(ms);
    return h('li', { class: `rx-cell${v >= TIMEOUT_MS ? ' is-slow' : ''}`, 'data-test': 'rx-cell', 'data-i': String(i + 1), 'data-ms': String(v) }, h('span', `${i + 1}회`), h('b', secText(v)));
  });
  const grid = h('ol', { class: 'rx-cells is-result', 'aria-label': '회차별 기록' }, cells);
  const s = summarize(times);
  const server = h('div', { 'data-test': 'rx-server' });
  const again = h('button', { type: 'button', class: 'btn purple', 'data-test': 'rx-again' }, '다시 하기');
  const boardBtn = h('button', { type: 'button', class: 'btn sub', 'data-test': 'rx-board' }, '기록판');
  const home = h('button', { type: 'button', class: 'btn sub', 'data-test': 'rx-home' }, '처음으로');
  const res = h(
    'div',
    { class: 'rx', 'data-test': 'rx-result' },
    h('div', { class: 'rx-top' }, h('h1', { class: 'rx-title' }, '반응속도 연습 결과')),
    h(
      'div',
      { class: 'rx-sum' },
      h('p', { class: 'rx-sum-cap' }, '10번 평균'),
      h('b', { class: 'rx-avg', 'data-test': 'rx-avg' }, fmtSec(s ? s.avg : null)),
      h('p', { class: 'rx-bw' }, h('span', '최고 ', h('b', { 'data-test': 'rx-best' }, fmtSec(s ? s.best : null))), h('span', '최저 ', h('b', { 'data-test': 'rx-worst' }, fmtSec(s ? s.worst : null)))),
    ),
    server,
    grid,
    h('div', { class: 'rx-acts' }, again, h('div', { class: 'rx-two' }, boardBtn, home)),
  );
  el.append(res);
  ctx.on(again, 'click', () => {
    if (practiceOk(ctx)) ctx.go('react');
  });
  ctx.on(boardBtn, 'click', () => ctx.go('react', { view: 'board', board: lastBoard }));
  ctx.on(home, 'click', () => ctx.go('home'));

  const note = (box, text, extra = null) => box.replaceChildren(h('p', { class: 'rx-note', 'data-test': 'rx-note' }, text, extra));

  let sending = false;
  async function send(box) {
    if (sending || (sent && sent.kind === 'saved')) return;
    // PC 는 기록을 안 보내요(실전 [실전 모드 시작]과 같은 기준)
    if (!phoneHere(ctx)) {
      sent = { kind: 'skip', why: 'pc' };
      note(box, 'PC 기록은 남지 않아요.');
      return;
    }
    const mode = sendMode();
    if (mode !== 'ok') {
      sent = { kind: 'skip', why: mode };
      note(box, mode === 'local' ? '로컬 미리보기라 기록을 안 보냈어요.' : '시험용 주소라 기록을 안 보냈어요.');
      return;
    }
    // 12-10 긴급: 시작할 때 입장권을 못 받았으면(통신 실패) 서버가 기록을 안 받아요 → 보내지 않고 알려요
    if (typeof tok !== 'string' || !tok) {
      sent = { kind: 'skip', why: noTok === 'human' ? 'human' : 'notok' };
      note(box, noTok === 'human' ? NO_HUMAN : NO_TICKET);
      return;
    }
    sending = true;
    note(box, '기록을 보내고 있어요…');
    let r;
    try {
      r = await sendReact(times, tok);
    } catch {
      r = { kind: 'fail' };
    }
    sending = false;
    if (!ctx.alive()) return;
    sent = r;
    if (r.kind === 'saved') {
      lastBoard = r.board || null;
      const line = pctLine(r.pct, r.n);
      // '평균 상위 ○%' 줄 아래 '이름: ○○ [이름 바꾸기]' — 이름은 'tp-nick', 없으면 서버 답 내 줄 이름(익명####), 없으면 '익명'
      const meNick = r.board && r.board.me ? r.board.me.nick : '';
      const nickBox = renameBox({
        prefix: 'rx',
        label: true,
        nick: getNick() || meNick || '익명',
        server: meNick,
        onNick: (v) => sendReactNick(v),
        onSaved(res, nick) {
          if (!ctx.alive()) return;
          // [기록판]이 바로 새 이름으로 보이게: 답의 기록판, 없으면 들고 있던 기록판의 내 줄만
          if (res && res.board) lastBoard = res.board;
          else if (lastBoard) {
            for (const row of lastBoard.top) if (row.me) row.nick = nick;
            if (lastBoard.me) lastBoard.me.nick = nick;
          }
        },
      });
      box.replaceChildren(h('p', { class: 'rx-pct', 'data-test': 'rx-pct' }, line || '기록을 남겼어요.'), nickBox.el);
      return;
    }
    if (r.kind === 'refused' && REFUSED[r.why]) {
      note(box, REFUSED[r.why]);
      return;
    }
    const retry = h('button', { type: 'button', class: 'btn sub small', 'data-test': 'rx-resend' }, '다시 보내기');
    ctx.on(retry, 'click', () => send(box));
    note(box, '기록을 못 보냈어요.', retry);
  }

  send(server);
}
