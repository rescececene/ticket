// 반응속도 연습(12-09 사용자) — 처음 화면 '반응속도 연습' 단추 → [예매하기]만 10번 → 평균 · 최고 · 최저 + 서버 기록 중 상위 몇 %
// → '반응속도 기록판'(실전 순위와 따로 — 그리기 · 서버 주고받기는 js/react-board.js).
//
// 한 회차: 2~4초 무작위 카운트다운('3초 뒤 열려요' — 남은 시간은 올림한 정수 초만, 소수점 없이) → 0 에 [예매하기]가 실전과 같은
//   모양으로 켜져요(회색 → 보라). 맨 아래 고정 띠 · 같은 크기라 엄지 자리도 실전과 같아요.
// 내 반응 = 실전 [예매하기](open.js)와 같은 규칙: 켜진 때(openedAt) 뒤, 누름이 처리되기(firedAt) 전 마지막 누름(js/taps.js).
//   firedAt 도 실전처럼 렉 있는 누름(ctx.tap → chaos.wrapTap, 단추 이름 data-test="book" · data-mash="last")이 정해요 —
//   그래서 실전 '내 반응'과 숫자를 견줄 수 있어요. 연타 OK(대가는 마지막 누름). 켜지기 전 누름은 안 쳐요('예매 오픈 전입니다.').
//   켜진 때도 open.js 처럼 정해요: 화면이 평소처럼 그리고 있었으면 켠 그림 시각, 멈칫했으면 켜질 예정이던 때.
//   켜진 뒤 3초 안에 안 누르면 그 회차는 3.000초(3초를 넘는 기록도 3.000초로 쳐요).
// 10회 뒤 결과 → POST /react/finish(폰 · 공개 주소만). PC 는 연습은 되지만 기록은 안 보내요('PC 기록은 남지 않아요').
//   로컬 미리보기(?api= 없음)도 안 보내요. 서버 실패면 [다시 보내기].
//
// 화면 길(app.js): 'react' 는 실전 흐름 밖 옆 화면이에요. data { view: 'board', board? } 면 기록판, 아니면 연습.
//   뒤로 가기 · 위 띠 '나가기' = 처음 화면. 새로고침 = 처음 화면(기존 규칙).
// 시험 계약(data-test): react(연습 화면) · rx-round · rx-status · rx-sub · rx-cell(data-i, data-ms) · book(연습 [예매하기]) ·
//   rx-result · rx-avg · rx-best · rx-worst · rx-pct · rx-note · rx-resend · rx-again · rx-board · rx-home · (기록판은 react-board.js)
//   ?test=1 이면 window.__test.react = { times, phase, round, openedAt, sent }

import { createTapLog } from '../taps.js';
import { isPhoneLike } from '../device.js';
import { ROUNDS, summarize, fmtSec, secText, pctLine, sendReact, sendMode, fetchReactBoard, mountReactBoard, ensureReactCss } from '../react-board.js';

export const TIMEOUT_MS = 3000; // 켜진 뒤 이 안에 안 누르면 그 회차 3.000초
export const COUNT_MIN = 2000; // 카운트다운 2~4초(무작위)
export const COUNT_MAX = 4000;
const FIRST_MS = 800; // 화면이 뜨고 첫 카운트다운까지
const GAP_MS = 1300; // 회차 기록을 보여 주고 다음 카운트다운까지
const FRAME_GRACE_MS = 17; // open.js 와 같아요(그림 한 장)
const HARD_WAIT_MS = 6000; // 눌렀는데 처리가 끝내 안 오면(만일) 켜진 때부터 이만큼 뒤에 그 누름으로 끝내요

/** 남은 시간(ms) → '3초 뒤 열려요'. 남은 시간은 올림한 정수 초만(2.01초 → 3초 · 2초 → 2초 · 0.2초 → 1초). 0 이하면 ''. */
export function countdownText(leftMs) {
  const v = Number(leftMs);
  if (!(v > 0)) return '';
  return `${Math.max(1, Math.ceil(v / 1000 - 1e-9))}초 뒤 열려요`;
}

/** 한 회차 내 반응(ms) — 실전 [예매하기]와 같은 규칙(js/taps.js): 켜진 때(openedAt) 뒤, 처리(firedAt) 전 마지막 누름.
 *  켜지기 전 누름 · 처리된 뒤 누름은 안 쳐요. 칠 누름이 없으면 처리한 누름(fallbackTapAt, 켜진 뒤일 때)을, 그것도 없으면 3000.
 *  3000 을 넘으면 3000(안 누른 것보다 나쁘지 않게). */
export function roundMs(taps, openedAt, firedAt, fallbackTapAt = null) {
  const log = createTapLog();
  for (const t of taps || []) log.note(t);
  const last = Number.isFinite(firedAt) && Number.isFinite(openedAt) ? log.counted(openedAt, firedAt) : null;
  const at = last ? last.at : Number.isFinite(fallbackTapAt) && fallbackTapAt >= openedAt ? fallbackTapAt : null;
  if (at == null) return TIMEOUT_MS;
  return Math.min(TIMEOUT_MS, Math.max(0, Math.round(at - openedAt)));
}

const REFUSED = Object.freeze({
  pc: 'PC 기록은 남지 않아요.',
  limit: '오늘은 이 폰으로 기록을 더 남길 수 없어요(하루 200번까지).',
});

export default {
  mount(el, ctx, data) {
    ensureReactCss();
    if (data && data.view === 'board') boardView(el, ctx, data);
    else practice(el, ctx);
  },
  unmount() {},
};

/** 아래 단추 줄: [반응속도 연습] · [처음으로] (기록판 화면) */
function boardView(el, ctx, data) {
  const { h } = ctx;
  const wrap = h('div', { class: 'rx rx-boardview' });
  el.append(wrap);
  const first = data && data.board ? data.board : fetchReactBoard();
  mountReactBoard(wrap, first, { onRefresh: () => fetchReactBoard() });
  const again = h('button', { type: 'button', class: 'btn purple', 'data-test': 'rx-again' }, '반응속도 연습');
  const home = h('button', { type: 'button', class: 'btn sub', 'data-test': 'rx-home' }, '처음으로');
  wrap.append(h('div', { class: 'rx-acts' }, again, home));
  ctx.on(again, 'click', () => ctx.go('react'));
  ctx.on(home, 'click', () => ctx.go('home'));
}

function practice(el, ctx) {
  const { h, clock } = ctx;
  const times = new Array(ROUNDS).fill(null);
  let round = 0;
  let phase = 'ready'; // ready(첫 카운트다운 전) · wait(카운트다운) · lit(켜짐) · done(이 회차 끝) · end(결과)
  let litAt = Infinity; // 켜질 예정인 때
  let openedAt = null; // 켜진 때
  let tapTimes = []; // 이 회차 누름(흉내 ms)
  let lastFrame = -Infinity;
  let roundDone = null;
  let sent = null; // 서버 답
  let lastBoard = null;

  const test = {
    times,
    get phase() {
      return phase;
    },
    get round() {
      return round;
    },
    get openedAt() {
      return openedAt;
    },
    get sent() {
      return sent;
    },
  };
  ctx.expose('react', test);

  // ── 화면 ──
  const roundEl = h('p', { class: 'rx-round', 'data-test': 'rx-round' });
  const status = h('p', { class: 'rx-status', 'data-test': 'rx-status', 'aria-live': 'polite' }, '곧 시작해요');
  const sub = h('p', { class: 'rx-sub', 'data-test': 'rx-sub' }, '');
  const stage = h('div', { class: 'rx-stage' }, status, sub);
  const cells = times.map((_, i) => h('li', { class: 'rx-cell is-empty', 'data-test': 'rx-cell', 'data-i': String(i + 1) }, h('span', `${i + 1}회`), h('b', '–')));
  const grid = h('ol', { class: 'rx-cells', 'aria-label': '회차별 기록' }, cells);
  const page = h(
    'div',
    { class: 'rx', 'data-test': 'react' },
    h('div', { class: 'rx-top' }, h('h1', { class: 'rx-title' }, '반응속도 연습'), roundEl),
    h('p', { class: 'rx-help' }, '[예매하기]가 보라색으로 바뀌면 바로 누르세요. 모두 10번이에요.'),
    h('p', { class: 'rx-help' }, '연타해도 돼요. 실전처럼 켜진 뒤 마지막으로 누른 때로 재요.'),
    stage,
    grid,
  );
  // 실전 공연 상세의 맨 아래 [예매하기]와 같은 단추(같은 렉 · 마지막 누름 규칙)
  const book = h('button', { type: 'button', class: 'btn purple rx-book is-off', 'data-test': 'book', 'aria-disabled': 'true' }, '예매하기');
  book.dataset.mash = 'last';
  const snack = h('p', { class: 'rx-snack', role: 'status', 'aria-live': 'polite' });
  const dock = h('div', { class: 'dock rx-dock' }, snack, book);
  el.append(page, dock);

  const setRound = (i) => {
    roundEl.replaceChildren(h('b', String(Math.min(ROUNDS, i + 1))), ` / ${ROUNDS}`);
    cells.forEach((c, k) => c.classList.toggle('is-now', k === i && phase !== 'end'));
  };
  setRound(0);

  let snackTimer = 0;
  const say = (msg) => {
    snack.textContent = msg;
    snack.classList.add('is-on');
    clearTimeout(snackTimer);
    snackTimer = setTimeout(() => snack.classList.remove('is-on'), 1400);
  };
  ctx.signal.addEventListener('abort', () => clearTimeout(snackTimer), { once: true });

  const setBook = (on) => {
    book.classList.toggle('is-off', !on);
    book.setAttribute('aria-disabled', on ? 'false' : 'true');
  };

  const fillCell = (cell, ms) => {
    cell.classList.remove('is-empty', 'is-now');
    cell.classList.toggle('is-slow', ms >= TIMEOUT_MS);
    cell.dataset.ms = String(ms);
    cell.querySelector('b').textContent = secText(ms);
  };

  // ── 누름 ──
  // 모든 누름을 렉 없이 바로 적어요(ctx.tap 보다 먼저 달아서 같은 click 에서 먼저 돌아요 — open.js 와 같아요)
  ctx.on(book, 'click', (ev) => {
    if (phase === 'wait' || phase === 'lit') tapTimes.push(clock.eventTime(ev));
  });
  // 렉 있는 누름: 처리되는 순간(firedAt)까지 켜진 뒤 누른 것 가운데 마지막이 이 회차 기록
  ctx.tap(book, (ev, info) => {
    if (phase === 'wait' || phase === 'ready') {
      say('예매 오픈 전입니다.');
      return;
    }
    if (phase !== 'lit' || openedAt == null || !(info.tapAt >= openedAt)) return;
    const firedAt = Number.isFinite(info.firedAt) ? info.firedAt : clock.now();
    endRound(roundMs(tapTimes, openedAt, Math.max(firedAt, info.tapAt), info.tapAt), false);
  });

  function light(t) {
    openedAt = Math.min(t, Math.max(litAt, lastFrame + FRAME_GRACE_MS));
    phase = 'lit';
    setBook(true);
    stage.classList.remove('is-done');
    // 켜지는 신호는 실전처럼 [예매하기] 단추 색뿐이에요 — 가운데 칸 글('열렸어요')이나 칸 색을 같이 바꾸면 단추보다 큰 신호가 되어
    // 실전보다 빨리 눌러져요(12-09 총괄). 글은 마지막 '1초 뒤 열려요' 그대로 두고, 누른 뒤에 기록으로 바뀌어요.
    sub.textContent = '';
  }

  function endRound(ms, timedOut) {
    if (phase !== 'lit') return;
    phase = 'done';
    setBook(false);
    stage.classList.remove('is-lit');
    stage.classList.add('is-done');
    status.textContent = fmtSec(ms);
    sub.textContent = timedOut ? '3초 안에 안 눌러서 3초로 쳐요' : `${round + 1}회 기록`;
    const r = roundDone;
    roundDone = null;
    if (r) r(ms);
  }

  // 그림마다: 카운트다운 글자 · 켜기 · 3초 넘음
  ctx.frame((t) => {
    if (phase === 'wait') {
      if (t >= litAt) light(t);
      else {
        const txt = countdownText(litAt - t);
        if (status.textContent !== txt) status.textContent = txt;
      }
    } else if (phase === 'lit' && openedAt != null) {
      const since = t - openedAt;
      if (since >= TIMEOUT_MS) {
        // 켜진 뒤 누른 게 있으면 그 누름이 처리될 때까지 기다려요(렉). 끝내 안 오면 HARD_WAIT_MS 에 그 누름으로.
        const pending = tapTimes.some((at) => at >= openedAt);
        if (!pending) endRound(TIMEOUT_MS, true);
        else if (since >= HARD_WAIT_MS) endRound(roundMs(tapTimes, openedAt, t), false);
      }
    }
    lastFrame = t;
  });

  function playRound(i) {
    return new Promise((resolve) => {
      roundDone = resolve;
      round = i;
      tapTimes = [];
      openedAt = null;
      stage.classList.remove('is-lit', 'is-done');
      litAt = clock.now() + ctx.rng.range(COUNT_MIN, COUNT_MAX);
      phase = 'wait';
      setRound(i);
      status.textContent = countdownText(litAt - clock.now());
      sub.textContent = '';
    });
  }

  async function run() {
    await ctx.sleep(FIRST_MS);
    for (let i = 0; i < ROUNDS; i++) {
      const ms = await playRound(i);
      times[i] = ms;
      fillCell(cells[i], ms);
      await ctx.sleep(GAP_MS);
    }
    showResult();
  }

  // ── 결과 ──
  function showResult() {
    phase = 'end';
    dock.remove();
    cells.forEach((c) => c.classList.remove('is-now'));
    grid.classList.add('is-result');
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
        h('b', { class: 'rx-avg', 'data-test': 'rx-avg' }, fmtSec(s.avg)),
        h('p', { class: 'rx-bw' }, h('span', '최고 ', h('b', { 'data-test': 'rx-best' }, fmtSec(s.best))), h('span', '최저 ', h('b', { 'data-test': 'rx-worst' }, fmtSec(s.worst)))),
      ),
      server,
      grid,
      h('div', { class: 'rx-acts' }, again, h('div', { class: 'rx-two' }, boardBtn, home)),
    );
    page.replaceWith(res);
    window.scrollTo(0, 0);
    ctx.on(again, 'click', () => ctx.go('react'));
    ctx.on(boardBtn, 'click', () => ctx.go('react', { view: 'board', board: lastBoard }));
    ctx.on(home, 'click', () => ctx.go('home'));
    send(server);
  }

  const note = (box, text, extra = null) => box.replaceChildren(h('p', { class: 'rx-note', 'data-test': 'rx-note' }, text, extra));

  let sending = false;
  async function send(box) {
    if (sending || (sent && sent.kind === 'saved')) return;
    // PC 는 기록을 안 보내요(실전 [실전 모드 시작]과 같은 기준 — 로컬 시험 ?test=1 은 그래픽 칩만 건너뛰어요)
    const localTest = !!ctx.params.test && /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
    if (!isPhoneLike(navigator, { skipGpu: localTest })) {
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
    sending = true;
    note(box, '기록을 보내고 있어요…');
    let r;
    try {
      r = await sendReact(times);
    } catch {
      r = { kind: 'fail' };
    }
    sending = false;
    if (!ctx.alive()) return;
    sent = r;
    if (r.kind === 'saved') {
      lastBoard = r.board || null;
      const line = pctLine(r.pct, r.n);
      box.replaceChildren(h('p', { class: 'rx-pct', 'data-test': 'rx-pct' }, line || '기록을 남겼어요.'));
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

  run();
}
