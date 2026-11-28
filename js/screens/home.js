// 처음 화면 — 공연 이름·날짜·장소, 조건 한 줄(지옥 난이도 · 1인 1매 · 시작 10초 뒤 오픈), 내 최고 기록, [연습 시작].
// 고르는 칸은 하나도 없어요(난이도 지옥 · 1장 · [연습 시작] 10초 뒤 오픈 고정). '연습용'은 위 띠 왼쪽에 작게 떠요.
// 시험 계약: 시작 [data-test="start"] → ctx.begin(...). 주소 ?diff= 가 있으면 그 난이도(시험용, 화면에는 안 보여요).
// 순위표: [연습 시작]을 누르면 js/board.js 의 startRun() 을 불러요(서버가 시작 시각을 적어요).
//   board.js 는 미리 동적 import 해 두고(try/catch), 없거나 실패하면 조용히 넘어가요(그 판은 순위 기록만 안 남아요).
//   startRun 은 기다리지 않아요 — 연습 시작을 막지 않아요.

import { bloom, posterTitle } from './open.js';
import { bestParts } from '../resultcard.js';

function dots(ymd) {
  return String(ymd || '').replace(/-/g, '.');
}

/** 순위표 모듈(js/board.js) — 한 번만 불러 두고 같이 써요. 없으면 null. */
let boardMod = null;
function loadBoard() {
  if (!boardMod) {
    try {
      boardMod = import('../board.js').catch(() => null);
    } catch {
      boardMod = Promise.resolve(null);
    }
  }
  return boardMod;
}

/** [연습 시작] 때 순위표에 시작을 알려요. 무엇이 잘못돼도 연습은 그대로 시작해요. */
function startBoardRun() {
  loadBoard()
    .then((m) => {
      try {
        if (m && typeof m.startRun === 'function') {
          const r = m.startRun();
          if (r && typeof r.catch === 'function') r.catch(() => {});
        }
      } catch {
        /* 순위표가 안 돼도 연습은 돼요 */
      }
    })
    .catch(() => {});
}

export default {
  mount(el, ctx) {
    const { h, svg, show, store } = ctx;
    const diff = ctx.params.diff || 'hell';
    const best = store.best(diff); // 실제 예매 시간(전체 − 렉)이 가장 짧은 성공 판 — 순위와 같은 기준
    const bp = best ? bestParts(best) : null;

    const first = show.dates[0];
    const last = show.dates[show.dates.length - 1];
    const period = `${dots(first.ymd)} (${first.day}) ~ ${dots(last.ymd).slice(5)} (${last.day})`;

    // '실제 ○ (전체 ○)' — 결과 화면 맨 위 · 순위 칸 · 결과 이미지와 같은 숫자 · 같은 말
    const bestVal = bp
      ? h('b', { class: 'num', 'data-test': 'best' }, h('span', { class: 'hm-best-work' }, bp.work), ' ', h('span', { class: 'hm-best-all' }, bp.total))
      : h('b', { class: 'hm-none', 'data-test': 'best' }, '아직 없어요');
    const bestSeat = best && Array.isArray(best.seatLabels) && best.seatLabels[0] ? h('p', { class: 'hm-best-seat' }, best.seatLabels[0]) : null;
    const start = h('button', { type: 'button', class: 'btn purple hm-start', 'data-test': 'start' }, '연습 시작');

    el.append(
      h('div', { class: 'hm-hero' }, bloom(svg, { shade: 'bottom' }), posterTitle(h, show)),
      h(
        'div',
        { class: 'hm-body' },
        h('h1', { class: 'hm-title' }, show.title),
        h('dl', { class: 'hm-meta' }, h('dt', '공연기간'), h('dd', period), h('dt', '공연장소'), h('dd', show.venue)),
        h(
          'div',
          { class: 'hm-box' },
          h('p', { class: 'hm-rule' }, '지옥 난이도 · 1인 1매 · 시작 10초 뒤 오픈'),
          h('div', { class: 'hm-best' }, h('span', '내 최고 기록'), bestVal),
          bestSeat,
        ),
        start,
        h('p', { class: 'hm-foot' }, ctx.notes.practice),
      ),
    );

    loadBoard(); // 누르는 순간 바로 부를 수 있게 미리 받아 둬요

    let started = false;
    ctx.on(start, 'click', () => {
      if (started) return;
      started = true;
      startBoardRun(); // 순위표에 시작 알리기(기다리지 않아요)
      ctx.begin(); // 지옥 · 1장 · 누른 때부터 10초 뒤 오픈(고정, 주소 ?diff= 는 app.js 가 봐요)
    });
  },
  unmount() {},
};
