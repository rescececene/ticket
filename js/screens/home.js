// 처음 화면 — 공연 이름·날짜·장소, 조건 한 줄(실전 모드 · 1인 1매 · 시작 10초 뒤 오픈), 내 최고 기록, [연습 시작].
// 고르는 칸은 하나도 없어요(난이도 지옥 · 1장 · [연습 시작] 10초 뒤 오픈 고정). '연습용'은 위 띠 왼쪽에 작게 떠요.
// 시험 계약: 시작 [data-test="start"] → ctx.begin(...). 주소 ?diff= 가 있으면 그 난이도(시험용, 화면에는 안 보여요).
// 순위표: [연습 시작]을 누르면 js/board.js 의 startRun() 을 불러요(서버가 시작 시각을 적어요).
//   board.js 는 미리 동적 import 해 두고(try/catch), 없거나 실패하면 조용히 넘어가요(그 판은 순위 기록만 안 남아요).
//   startRun 은 기다리지 않아요 — 연습 시작을 막지 않아요.

import { bloom, posterTitle } from './open.js';
import { bestParts } from '../resultcard.js';
import { isPhoneLike } from '../device.js';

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

// 흐름 글은 실제 앱처럼 붙여 써요('…해주세요' — 12-05 검수)
const PC_TEXT = ['PC에서는 예매할 수 없습니다.', '모바일에서 이용해주세요.'].join(String.fromCharCode(10));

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
    // 12-04 사용자: "버튼이름 연습시작 을 실전 모드 시작 이라고 바꾸자"
    const start = h('button', { type: 'button', class: 'btn purple hm-start', 'data-test': 'start' }, '실전 모드 시작');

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
          h('p', { class: 'hm-rule' }, '실전 모드 · 1인 1매 · 시작 10초 뒤 오픈'), // 12-05 사용자 "통일": '지옥'과 '실전 모드' 두 이름이 섞여 보이던 것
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
      // PC 예매 불가(12-04 사용자: "pc일때는 예매불가라고 팝업" · "실제로도 예매 시작 작업안되고") — 실제 예매는 모바일 앱에서만 돼요.
      // 카운트다운·순위 서버 시작 기록 없이 창만 띄워요. 처음 화면은 PC 도 볼 수 있어요(순위표는 결과 화면에만 있어서 PC 는 못 봐요).
      // 로컬 시험(?test=1 + localhost)만 그래픽 칩 확인을 건너뛰어요(시험 브라우저는 PC 칩이라서). 공개 주소에서는 늘 봐요.
      const localTest = !!ctx.params.test && /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
      if (!isPhoneLike(navigator, { skipGpu: localTest })) {
        ctx.alert(PC_TEXT, { title: '예매 불가' });
        return;
      }
      started = true;
      startBoardRun(); // 순위표에 시작 알리기(기다리지 않아요)
      ctx.begin(); // 지옥 · 1장 · 누른 때부터 10초 뒤 오픈(고정, 주소 ?diff= 는 app.js 가 봐요)
    });
  },
  unmount() {},
};
