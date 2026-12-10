// 오픈 대기 = 공연 상세 화면(사용자가 보낸 실제 앱 화면 구조 그대로).
//   위 큰 그림(멤버 사진 대신 보라 수채 그림 + 공연 이름, 왼쪽 위 ←, 오른쪽 위 ↻)
//   → 탭 공연 정보 · 가격 정보 · 유의사항(가격 정보: 공식 배치도 · 가격표 · 휠체어 안내)
//   → 맨 아래 고정 [예매하기]. 시계·카운트다운·안내 줄은 없어요(실제 앱처럼).
//
// 시험 계약
//   [data-test="book"]   예매하기. 열리기 전엔 .is-off + aria-disabled="true"(회색이지만 눌리고, 누르면 '예매 오픈 전입니다.')
//   [data-test="reload"] 그림 위 오른쪽 ↻. 'openStuck' 이면 이걸 눌러야 열려요(정각 뒤에 누른 ↻ 만 풀려요).
//   [data-test="detail-back"] 그림 위 왼쪽 ← (연습 그만하기 — 공연 상세에는 위 띠 '나가기'가 없어요)
//   탭 [data-test="tab-info" | "tab-price" | "tab-notice"]
//   '예매 대기' 시트(설계서 ★★★ 8번, js/screens/waitsheet.js): [data-test="wait-sheet"] · "티켓 예매하기" [data-test="wait-book"](꺼짐 disabled, 켜짐 .is-ready) · X [data-test="wait-close"]
//   아래 띠 체크 칸 [data-test="agree"](js/screens/agree.js, 처음부터 체크 — 풀면 '필수 항목에 동의해주세요.'). 붙이는 법은 docs/waitsheet-notes.md
// 하는 일
//   정각 + chaos.reactionDelay('unlock') 에 단추가 살아나요(chaos.roll('openStuck') 이면 ↻ 전까지 회색).
//   누르면 → sim.joinQueue → session.ticket → ① 이동 화면 → ② 불러오기 화면(entry.js, 설계서 ★★★ 5번)
//     → 대기 시간(처음 앞 사람 수 ÷ 초당 빠지는 수)이 3초 이하면 'date', 아니면 'queue'. 렉 기록('unlock'·'stuck')은 chaos 가 적어요.
//     ①② 렉: chaos.reactionDelay('entryStall')(① 막대 멈칫) · ('entryLoad')(② 더 걸림). ①②에 머문 시간은 순번을 안 바꿔요.
//   대기 순번용 늦음(설계서 ★★★ 9번 ④ · 12-04) = 내 반응 + min(0.3초, 0.15 × max(0, 단추가 늦게 열린 시간 − 0.8초)) + (통신 − 0.04초), 0 아래로 안 감
//     - 내 반응(reactMs): 서버가 내 단추를 연 때(openedAt) 뒤, 누름이 처리되기 전 마지막 누름까지(12-04 광클 허용 · js/taps.js).
//       openedAt = 정각 + chaos 'unlock' 지연(unlockAt). 화면이 그보다 늦게 그려졌어도(새로고침·다른 앱에 가 있었음·느린 폰)
//       unlockAt 이라 그 시간은 내 반응에 들어가요. 먹통('새로고침해야 열림')은 ↻·새로고침으로 푼 순간, 저절로 풀렸으면 그 시각.
//       unlockAt·openedAt 은 session.log.open 에 적어 두고 새로고침 뒤에도 그대로 써요.
//     - 단추가 늦게 열린 시간(btnLateMs): 공식 오픈 시각 → 서버가 내 단추를 연 때('새로고침해야 열림'도 여기에 들어가요).
//       다른 사람들도 비슷하게 겪어서, 보통(0.8초)보다 더 늦게 열린 만큼의 일부(15%, 많아야 0.3초)만 쳐요(12-04).
//     - 하얀 화면·로딩·단추가 늦게 먹힌 시간은 누른 뒤의 일이라 넣지 않아요.
//     - 통신(netMs): 이 폰의 실제 편도(12-04 사용자: "네트워크 지연 이런거 다 고려할수있나" · "lte, wifi 속도"). 오픈 전 카운트다운 동안
//       순위 서버 /ping 을 5번 재서 가운데 왕복 ÷ 2(js/netprobe.js → session.log.open.netProbeMs, netSource 'probe').
//       순위 기록을 보내는 판에서만 재요. 못 쟀으면(로컬 시험·다 실패·아직 재는 중) 보통값 근처 0.03~0.05초 무작위(netSource 'random'). 순번에는 (통신 − 0.04초)를 ±0.01초까지만 쳐요(12-04 검토).
//   남기는 것: session.openInfo = { btnLateMs, reactMs, netMs, netSource } (결과 화면 '버튼 늦게 열림'·'내 반응' · 대기 화면 '통신'),
//     session.log.open = { lateMs(= 내 반응), reactMs, btnLateMs, netMs, netSource, netProbeMs, rankLateMs, lagMs, unlockAt, openedAt, stuckUntil }.
//   보장은 없어요(12-04 사용자). 내 반응(켜진 뒤 마지막 누름)은 순번에만 들어가요.
//   서버 시간 띠(12-09 밤 사용자 "실전 모드 들어가면 상단에 떠야지"): 이 화면 맨 위(큰 그림보다 위, 화면 폭 그대로)에 js/srvclock.js 띠가 떠요
//     — 맨 위 빈 자리 <div class="dt-srvclock" data-srvclock>. 2분마다 다시 맞춰요. 화면이 내려갈 때(← · ① 이동 화면으로 갈 때) destroy().
//
// 연습 모드(12-09 밤 사용자 "반응속도 화면 실제 화면처럼 팝업도 다 띄워 두고") — data.practice 가 있으면 반응속도 연습 한 회차예요(js/screens/react.js 가 불러요):
//   data.practice = { openAt, onOpen(openedAt), onTap({ openedAt, firedAt, tapAt, reactMs, taps, lagMs }) }
//   그림 · 탭 · 시트 · 동의 · 오픈 전 처리 · 렉 · 마지막 누름 규칙은 실전과 같은 코드예요. 다른 점은 이것뿐:
//     오픈 시각 = data.practice.openAt(회차마다 화면이 뜬 때 + 5초) · 'openStuck'(↻ 눌러야 열림) 안 걸림 · 통신 재기 안 함 ·
//     누름이 처리되면 sim.joinQueue · ① 이동 화면 대신 onTap 만 부르고 끝. ← 는 그대로 ctx.quit()(처음 화면).
//
// 다른 화면도 쓰는 것: export function bloom(svg, opts) — 보라 수채 그림(SVG). 처음 화면·대기열 아래 띠가 같이 써요.

import { runEntryTransition, entryDurations, clearEntry } from './entry.js';
import { mountWaitSheet } from './waitsheet.js';
import { createTapLog } from '../taps.js';
import { makeAgree } from './agree.js';
import { probeNet, pingUrl, readNetCache, writeNetCache } from '../netprobe.js';
import { mountServerClock } from '../srvclock.js';

// 서버 시계 띠를 다시 맞추는 간격(기본 1분 → 2분): 띄워 둔 사람 한 명이 1분에 5번씩 부르면 예매 당일 순위 서버 하루 한도(10만 요청)에 부담이라서.
// 2분 사이 어긋남은 15ms 안쪽이에요.
const CLOCK_SYNC_MS = 120000;

// ── 보라 수채 그림 ────────────────────────────────────────────
let artNo = 0;

/** 보라 수채 그림(SVG 하나). 바깥 파일 없이 SVG 필터로만 그려요.
 *  svg: ctx.svg. shade: 'both'(위아래 어둡게, 공연 상세 큰 그림) | 'bottom' | 'none'. */
export function bloom(svg, { shade = 'both' } = {}) {
  const id = `bloom${++artNo}`;
  const W = 390;
  const H = 236;
  const root = svg('svg', { class: 'bloom', viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'xMidYMid slice', 'aria-hidden': 'true', focusable: 'false' });
  const stops = (list) => list.map(([o, c, a]) => svg('stop', { offset: o, 'stop-color': c, 'stop-opacity': a }));
  const defs = svg(
    'defs',
    // 물감 가장자리가 들쭉날쭉하게
    svg(
      'filter',
      { id: `${id}-wc`, x: '-25%', y: '-25%', width: '150%', height: '150%', 'color-interpolation-filters': 'sRGB' },
      svg('feTurbulence', { type: 'fractalNoise', baseFrequency: '0.012 0.019', numOctaves: '4', seed: '17', result: 'n' }),
      svg('feDisplacementMap', { in: 'SourceGraphic', in2: 'n', scale: '46', xChannelSelector: 'R', yChannelSelector: 'G', result: 'd' }),
      svg('feGaussianBlur', { in: 'd', stdDeviation: '0.9' }),
    ),
    svg('filter', { id: `${id}-wc2`, x: '-25%', y: '-25%', width: '150%', height: '150%', 'color-interpolation-filters': 'sRGB' },
      svg('feTurbulence', { type: 'fractalNoise', baseFrequency: '0.02 0.028', numOctaves: '3', seed: '4', result: 'n' }),
      svg('feDisplacementMap', { in: 'SourceGraphic', in2: 'n', scale: '30', xChannelSelector: 'G', yChannelSelector: 'R', result: 'd' }),
      svg('feGaussianBlur', { in: 'd', stdDeviation: '0.6' }),
    ),
    // 번진 바탕
    svg('filter', { id: `${id}-soft`, x: '-40%', y: '-40%', width: '180%', height: '180%' }, svg('feGaussianBlur', { stdDeviation: '20' })),
    // 종이 결
    svg(
      'filter',
      { id: `${id}-grain`, x: '0', y: '0', width: '100%', height: '100%', 'color-interpolation-filters': 'sRGB' },
      svg('feTurbulence', { type: 'fractalNoise', baseFrequency: '0.8', numOctaves: '2', seed: '9', stitchTiles: 'stitch', result: 'g' }),
      svg('feColorMatrix', { in: 'g', type: 'matrix', values: '0 0 0 0 0.40  0 0 0 0 0.34  0 0 0 0 0.74  0 0 0 0.55 -0.16' }),
    ),
    svg('linearGradient', { id: `${id}-top`, x1: '0', y1: '0', x2: '0', y2: '1' }, stops([['0', '#121214', '1'], ['0.16', '#121214', '0.55'], ['0.38', '#121214', '0']])),
    svg('linearGradient', { id: `${id}-bot`, x1: '0', y1: '0', x2: '0', y2: '1' }, stops([['0.62', '#000', '0'], ['0.86', '#000', '0.55'], ['1', '#000', '0.96']])),
  );
  root.append(
    defs,
    svg('rect', { width: W, height: H, fill: '#cfc7f1' }),
    // 넓게 번진 색(흰 기운 · 보라 기운)
    svg(
      'g',
      { filter: `url(#${id}-soft)` },
      svg('ellipse', { cx: 40, cy: 150, rx: 120, ry: 110, fill: '#f3f0fd' }),
      svg('ellipse', { cx: 360, cy: 70, rx: 120, ry: 75, fill: '#f1eefc' }),
      svg('ellipse', { cx: 205, cy: 140, rx: 150, ry: 85, fill: '#9384e4' }),
      svg('ellipse', { cx: 372, cy: 190, rx: 70, ry: 80, fill: '#d9d3f6' }),
    ),
    // 물감 자국(가장자리가 조금 진해요)
    svg(
      'g',
      { filter: `url(#${id}-wc)` },
      svg('ellipse', { cx: 196, cy: 136, rx: 132, ry: 74, fill: '#8a7ae0', 'fill-opacity': '0.78' }),
      svg('ellipse', { cx: 196, cy: 136, rx: 132, ry: 74, fill: 'none', stroke: '#6b58cc', 'stroke-width': '2.2', 'stroke-opacity': '0.32' }),
      svg('ellipse', { cx: 300, cy: 112, rx: 70, ry: 60, fill: '#a99def', 'fill-opacity': '0.7' }),
      svg('ellipse', { cx: 120, cy: 186, rx: 92, ry: 42, fill: '#7564d6', 'fill-opacity': '0.5' }),
    ),
    svg(
      'g',
      { filter: `url(#${id}-wc2)` },
      svg('ellipse', { cx: 34, cy: 118, rx: 64, ry: 96, fill: '#fbfaff', 'fill-opacity': '0.72' }),
      svg('ellipse', { cx: 372, cy: 52, rx: 74, ry: 46, fill: '#ffffff', 'fill-opacity': '0.6' }),
      svg('ellipse', { cx: 382, cy: 158, rx: 40, ry: 60, fill: '#ece8fb', 'fill-opacity': '0.7' }),
      svg('ellipse', { cx: 236, cy: 104, rx: 56, ry: 34, fill: '#7b68da', 'fill-opacity': '0.42' }),
    ),
    svg('rect', { width: W, height: H, filter: `url(#${id}-grain)` }),
  );
  if (shade === 'both') root.append(svg('rect', { width: W, height: H, fill: `url(#${id}-top)` }));
  if (shade === 'both' || shade === 'bottom') root.append(svg('rect', { width: W, height: H, fill: `url(#${id}-bot)` }));
  return root;
}

/** 그림 위 공연 이름(가운데). */
export function posterTitle(h, show) {
  const m = /^(.*?)\s*(\[.+\])\s*(.*)$/.exec(show.title || '');
  const top = m ? m[1] : '';
  const name = m ? m[2] : show.title;
  const tail = m ? m[3] : '';
  return h('div', { class: 'poster-title' }, top && h('p', { class: 'poster-sub' }, top), h('p', { class: 'poster-name' }, name), tail && h('p', { class: 'poster-sub' }, tail));
}

// ── 아이콘(그림 위 흰 선 아이콘) ───────────────────────────────
function lineIcon(svg, kind) {
  const s = svg('svg', { viewBox: '0 0 24 24', width: '24', height: '24', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.8', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true', focusable: 'false' });
  if (kind === 'back') s.append(svg('path', { d: 'M20 12H4.5M10.5 5.5 4 12l6.5 6.5' }));
  else s.append(svg('path', { d: 'M19.2 12.6a7.3 7.3 0 1 1-2.1-5.3' }), svg('path', { d: 'M19.6 4.6v4.2h-4.2' }));
  return s;
}

// ── 공식 좌석 배치도(가격 정보 탭) ─────────────────────────────
// 그림은 hall.drawHall(구역 고르기 화면과 같은 공식 배치도)을 그대로 써요. 여기서는 누를 수 없게 하고, 공식 그림처럼
// 왼쪽 아래 범례(VIP석 · 일반석 · 휠체어석)를 더하고, 흰 카드 전체가 보이게 조금 넓혀요.
// 12-10 밤: 배치도가 진짜 예매 화면 좌표(가로 약 1000 — js/hall.js)로 바뀌어서 보이는 범위 · 범례 자리도 그 좌표예요.
const MAP_BOX = '10 0 1020 800';
const LEGEND = Object.freeze([
  ['vip', 'VIP석', '#ad78d7'],
  ['general', '일반석', '#7580cc'],
  ['wheel', '휠체어석', '#a8efd4'],
]);

function priceMap(svg, hall) {
  let map = null;
  try {
    map = typeof hall.drawHall === 'function' ? hall.drawHall(svg, { label: '좌석 배치도' }).el : null;
  } catch (err) {
    console.warn('[open] 배치도를 그리지 못했어요', err);
    map = null;
  }
  if (!map) map = svg('svg', {});
  map.setAttribute('viewBox', MAP_BOX);
  map.setAttribute('class', 'dt-map');
  map.setAttribute('role', 'img');
  map.setAttribute('aria-label', '좌석 배치도: 무대 앞 플로어 VIP석 F1~F4, 양옆 1층 B·D 구역과 2층 A·E 구역, 뒤쪽 C 구역');
  // 공연 상세의 배치도는 보기만 해요(구역 고르기 화면의 단추 표시를 떼요)
  for (const g of map.querySelectorAll('[data-test="zone"]')) {
    g.removeAttribute('data-test');
    g.removeAttribute('role');
    g.removeAttribute('tabindex');
    g.removeAttribute('aria-label');
    g.setAttribute('pointer-events', 'none');
  }
  const colors = hall.MAP_COLORS || {};
  LEGEND.forEach(([grade, label, color], i) => {
    const y = 612 + i * 46; // 왼쪽 아래 빈 자리(2층 A4 아래)
    map.append(svg('circle', { cx: 58, cy: y, r: 12.5, fill: colors[grade] || color }), svg('text', { x: 84, y: y + 9, class: 'm-legend', style: 'font-size: 26px' }, label));
  });
  return map;
}

// ── 화면 ─────────────────────────────────────────────────────
const DEFAULT_TAB = 1; // 가격 정보(사용자가 보낸 화면 그대로)

// 대기 순번용 늦음(설계서 ★★★ 2번)
const BTN_SHARE = 0.15; // 단추가 늦게 열린 시간 가운데 내 늦음으로 치는 몫
const BTN_CAP_MS = 300; // 그 몫의 최대
// 12-04(0.01초 단위로 갈리는 지옥): 보통 늦음(0.8초)까지는 모두가 겪는 거라 순번에 안 쳐요. 그보다 늦게 열린 만큼만 몫(15%)을 쳐요.
const BTN_FREE_MS = 800;
const NET_FALLBACK = [30, 50]; // 못 쟀을 때 통신(ms) — 보정(tests/calibrate.mjs)과 같은 범위
// 12-04 검토: 잰 통신은 '어느 데이터센터로 연결되느냐'(예: 로스앤젤레스 편도 0.075초)가 대부분이라, 순번에는 ±0.01초까지만 쳐요(화면 표시는 잰 값 그대로).
const NET_TERM_MAX = 10;
// 12-04: 통신은 보통(편도 0.04초)과의 차이만 순번에 쳐요 — 와이파이가 빠르면 조금 앞, LTE 가 느리면 조금 뒤(tests/calibrate.mjs 와 같게)
const NET_TYPICAL_MS = 40;
// 화면 그림 한 장(60Hz 약 16.7ms). 화면이 평소처럼 그리고 있었으면(바로 앞 그림 + 한 장 안에 단추를 켰으면) 켠 그림 시각을
// 열린 때로 쳐서 예전과 같아요. 그보다 늦게 그려졌으면(새로고침·다른 앱에 가 있음·느린 폰 멈칫) 서버가 연 때예요.
// 0 으로 하면 언제나 서버가 연 때예요.
const FRAME_GRACE_MS = 17;
// 대기 시간이 이 안이면 대기 화면 없이 바로 날짜 화면(설계서 ★★★ 5번 ③)
const SKIP_QUEUE_MS = 3000;

function dots(ymd) {
  return String(ymd || '').replace(/-/g, '.');
}

export default {
  mount(el, ctx, data) {
    const { h, svg, chaos, clock } = ctx;
    const s = ctx.session;
    const show = ctx.show;
    const fromRefresh = !!(data && data.reason === 'refresh');
    // 연습 모드(맨 위 설명): 오픈 시각은 react.js 가 정한 때(화면이 뜬 때 + 5초). 이 판 세션은 연습 전용(app.js 가 들어올 때마다 새로 만들어요).
    const practice = data && data.practice && typeof data.practice.onTap === 'function' ? data.practice : null;
    if (practice && Number.isFinite(practice.openAt)) s.openAt = practice.openAt;
    // 새로고침해도 이어지게 session.log.open 에 적어 두는 값: unlockAt(서버가 여는 때) · stuckUntil(먹통이 저절로 풀리는 때) · openedAt(단추가 열린 때)
    const L = s.log.open || (s.log.open = {});
    const kept = (v) => (fromRefresh && typeof v === 'number' && Number.isFinite(v) ? v : null);
    const keptUnlock = kept(L.unlockAt);
    const keptStuck = kept(L.stuckUntil);
    const keptOpened = kept(L.openedAt); // 새로고침 전에 이미 열려 있었으면 그때

    // 서버가 실제로 여는 때(기기 시계 정각보다 늦어요). 처음 정한 값을 그대로 써요(새로고침으로 다시 뽑지 않게).
    const unlockAt = keptUnlock != null && keptUnlock >= s.openAt ? keptUnlock : s.openAt + Math.max(0, Number(chaos.reactionDelay('unlock')) || 0);
    L.unlockAt = unlockAt;
    // 처음 화면이 뽑은 '정각 버튼 지연'은 chaos 가 이 화면을 떠날 때 적는데, 새로고침하면 그 기록이 없어져요 → 한 번만 대신 적어요
    if (keptUnlock != null && unlockAt > s.openAt && !L.unlockNoted) {
      ctx.lag('unlock', unlockAt - s.openAt, 1);
      L.unlockNoted = true;
    }
    // '새로고침해야 열리는' 렉
    let stuck = !fromRefresh && !practice && !!chaos.roll('openStuck'); // 연습은 '새로고침해야 열림'이 없어요(연습을 망쳐서)
    // 먹통이어도 늦어도 5초 안에는 저절로 풀려요(11-27 사용자: "5초 안에 뜨게 해 줘"). ↻ 를 누르면 그 전에 바로 풀려요.
    const stuckUntil = s.openAt + 3000 + Math.round(ctx.rng.next() * 2000);
    if (stuck) L.stuckUntil = stuckUntil;
    // 서버가 이 사람에게 단추를 연 때 — 내 반응(reactMs)은 여기서부터 재요(화면이 늦게 그려진 시간도 내 반응에 들어가요).
    //   보통 unlockAt. 먹통을 ↻(또는 브라우저 새로고침)로 풀었으면 풀린 순간, 저절로 풀렸으면 stuckUntil.
    let serverAt = unlockAt;
    if (keptOpened != null) serverAt = keptOpened;
    else if (keptStuck != null) serverAt = Math.max(unlockAt, Math.min(clock.now(), keptStuck)); // 먹통 중 새로고침 → 다시 뜬 때(저절로 풀릴 때가 먼저면 그때)
    if (fromRefresh) L.stuckUntil = null; // 새로고침하면 먹통은 풀려요(다음 새로고침은 보통 판처럼)
    let openedAt = null; // 단추가 살아난 때(= 서버가 연 때)
    let pressed = false;
    let reloading = false;

    // 통신 재기(12-04 사용자: "lte, wifi 속도") — 오픈 전 카운트다운 동안 이 폰에서 순위 서버까지 실제 왕복을 한 번 재 둬요(js/netprobe.js).
    // 순위 기록을 보내는 판에서만 재요(로컬 미리보기는 ?api= 가 없으면 안 재서 바깥 요청이 없어요).
    // session.log.open.netProbeMs 에 적어 두고, 새로고침해도 이미 잰 값이 있으면 다시 안 재요. 누른 뒤에 끝나면 안 써요.
    if (!practice && !Number.isFinite(L.netProbeMs)) {
      const pingAt = pingUrl(location);
      // 12-04: 10분 안에 이 탭에서 잰 값이 있으면 다시 안 재요(순위 서버 요청 아끼기 — js/netprobe.js readNetCache)
      const cached = pingAt ? readNetCache() : null;
      if (cached != null) {
        L.netProbeMs = cached;
      } else if (pingAt) {
        probeNet({ url: pingAt, signal: ctx.signal })
          .then((ms) => {
            if (ms == null || !ctx.alive()) return; // 화면을 떠나며 끊긴 값은 버려요(12-04 검토)
            writeNetCache(ms);
            if (pressed) return;
            L.netProbeMs = ms;
          })
          .catch(() => {});
      }
    }

    // ── 위 큰 그림 ──
    const back = h('button', { type: 'button', class: 'dt-icon dt-back', 'data-test': 'detail-back', 'aria-label': '뒤로' }, lineIcon(svg, 'back'));
    const reload = h('button', { type: 'button', class: 'dt-icon dt-reload', 'data-test': 'reload', 'aria-label': '새로고침' }, lineIcon(svg, 'refresh'));
    const hero = h('div', { class: 'dt-hero' }, bloom(svg), posterTitle(h, show), back, reload);

    // ── 탭 ──
    const TABS = [
      ['info', '공연 정보'],
      ['price', '가격 정보'],
      ['notice', '유의사항'],
    ];
    const tabBtns = TABS.map(([id, label]) => h('button', { type: 'button', role: 'tab', id: `dt-tab-${id}`, 'aria-controls': `dt-panel-${id}`, 'data-test': `tab-${id}` }, label));
    const tabs = h('div', { class: 'tabs dt-tabs', role: 'tablist' }, tabBtns);

    const first = show.dates[0];
    const last = show.dates[show.dates.length - 1];
    const period = `${dots(first.ymd)} (${first.day}) ~ ${dots(last.ymd)} (${last.day})`;
    const infoRows = [
      ['공연명', show.title],
      ['공연기간', period],
      ['공연장소', show.venue],
      ['공연시간', show.time || '미정'],
      ['예매제한', '1인 1매'],
    ];
    const panelInfo = h(
      'section',
      { class: 'dt-panel', id: 'dt-panel-info', role: 'tabpanel', 'aria-labelledby': 'dt-tab-info' },
      h('dl', { class: 'dt-card dt-info' }, infoRows.map(([k, v]) => h('div', { class: 'dt-info-row' }, h('dt', k), h('dd', v)))),
    );

    const won = (n) => `₩${ctx.fmt.num(n)}`;
    const ptable = h(
      'table',
      { class: 'ptable dt-ptable' },
      h('colgroup', h('col', { class: 'c1' }), h('col'), h('col', { class: 'c3' })),
      h('thead', h('tr', h('th', { scope: 'col' }, '구성'), h('th', { 'aria-hidden': 'true' }), h('th', { scope: 'col' }, '가격'))),
      h(
        'tbody',
        h('tr', h('td', 'VIP'), h('td'), h('td', { class: 'won' }, won(ctx.grades.vip.price))),
        h('tr', h('td', '일반'), h('td'), h('td', { class: 'won' }, won(ctx.grades.general.price))),
      ),
    );
    const panelPrice = h(
      'section',
      { class: 'dt-panel', id: 'dt-panel-price', role: 'tabpanel', 'aria-labelledby': 'dt-tab-price' },
      h('div', { class: 'dt-card dt-mapcard' }, priceMap(svg, ctx.hall)),
      h('div', { class: 'dt-card dt-pricecard' }, ptable, h('p', { class: 'dt-pnote' }, '※ 휠체어석 등급별 가격도 일반 좌석과 동일합니다.')),
    );

    const notices = [
      '본 공연은 1인 1매까지 예매 가능합니다.',
      '예매대기가 불가한 상품입니다.',
      '본 공연은 잔여석 안내서비스를 제공하지 않습니다.',
      '휠체어석 등급별 가격도 일반 좌석과 동일합니다.',
      `티켓 오픈: ${show.openDate || '12월 10일(목) 오후 8시'}`, // 12-04 사용자: "시간도 진짜처럼 12월 10일(목) 오후 8시 인것처럼" — 12/10 21시 뒤엔 12월 11일(금)(js/show.js, 12-05)
    ];
    const panelNotice = h(
      'section',
      { class: 'dt-panel', id: 'dt-panel-notice', role: 'tabpanel', 'aria-labelledby': 'dt-tab-notice' },
      h('div', { class: 'dt-card dt-notice' }, h('h3', '예매 유의사항'), h('ul', notices.map((t) => h('li', t)))),
    );
    const panels = [panelInfo, panelPrice, panelNotice];

    const selectTab = (i) => {
      tabBtns.forEach((b, k) => {
        b.setAttribute('aria-selected', String(k === i));
        b.tabIndex = k === i ? 0 : -1;
      });
      panels.forEach((p, k) => (p.hidden = k !== i));
    };
    selectTab(DEFAULT_TAB);

    // ── 맨 아래 고정 [예매하기] ──
    const book = h('button', { type: 'button', class: 'btn purple dt-book is-off', 'data-test': 'book', 'aria-disabled': 'true' }, '예매하기');
    const snack = h('p', { class: 'dt-snack', role: 'status', 'aria-live': 'polite' });
    const agree = makeAgree({ checked: true }); // 설계서 ★★★ 8번: 처음부터 체크
    const dock = h('div', { class: 'dock dt-dock' }, snack, agree.el, book);

    const page = h('div', { class: 'dt' }, hero, tabs, h('div', { class: 'dt-body' }, panels));
    // 서버 시간 띠 자리(12-09 밤) — 맨 위(큰 그림보다 위). 띠는 아래에서 mountServerClock 이 붙여요.
    const clockSlot = h('div', { class: 'dt-srvclock', 'data-srvclock': '' });
    el.append(clockSlot, page, dock);

    // 서버 시계 띠 — 로컬 미리보기(순위 서버 주소 없음)면 띠 안에 '서버 시간 없음'만 떠요. 무엇이 잘못돼도 화면은 그대로예요.
    // 화면이 내려갈 때(ctx.signal 끊김 — ← · 뒤로 가기 · 연습 다음 회차)와 ① 이동 화면으로 갈 때 멈춰요(요청 안 나가게).
    let serverClock = null;
    try {
      serverClock = mountServerClock(clockSlot, { syncEveryMs: CLOCK_SYNC_MS });
    } catch {
      serverClock = null;
    }
    const stopClock = () => {
      const sc = serverClock;
      serverClock = null;
      try {
        if (sc) sc.destroy();
      } catch {
        /* 멈추기에 실패해도 화면 이동은 그대로 */
      }
    };
    ctx.signal.addEventListener('abort', stopClock, { once: true });

    // 설계서 ★★★ 8번: 공연 상세가 뜨면 '예매 대기' 시트가 처음부터 떠 있어요(오픈 전일 때만). 붙이는 법은 docs/waitsheet-notes.md
    const sheet = mountWaitSheet(el, {
      openAt: s.openAt,
      clock,
      signal: ctx.signal,
      tap: ctx.tap, // 시트 단추도 렉 있는 누름(chaos.js 가 '먹통'으로 봐요)
      isAgreed: agree.isAgreed,
      onTap: (info) => press(info),
      onRawTap: (at) => taps.note(at),
      open: clock.now() < s.openAt,
    });

    // ── 동작 ──
    tabBtns.forEach((b, i) => ctx.on(b, 'click', () => selectTab(i)));

    // 위 띠 '나가기'와 같아요(그만할지 묻기)
    const quit = () => {
      if (typeof ctx.quit === 'function') ctx.quit();
      else document.getElementById('bar-quit')?.click();
    };
    ctx.on(back, 'click', quit);

    // 렉 기록('정각 버튼 지연'·'새로고침해야 열림')은 chaos 가 이 화면을 떠날 때 적어요.
    // t: 단추를 실제로 켠 화면 그림 시각. 서버가 연 때보다 늦게 그려졌어도(새로고침·다른 앱·느린 폰) 서버가 연 때로 적어요.
    // 평소처럼 바로 앞 그림 + 한 장(FRAME_GRACE_MS) 안에 켰으면 켠 때 그대로예요(보장 기준이 예전과 같게).
    let lastFrame = -Infinity; // 단추를 켤 수 있던 바로 앞 그림 시각(↻ 로 하얀 동안 · 다른 앱에 가 있던 동안은 없어요)
    const openBook = (t) => {
      openedAt = keptOpened != null ? Math.min(keptOpened, t) : Math.min(t, Math.max(serverAt, lastFrame + FRAME_GRACE_MS));
      L.openedAt = openedAt;
      book.classList.remove('is-off');
      book.setAttribute('aria-disabled', 'false');
      sheet.setReady(true); // 시트 "티켓 예매하기"도 같은 때 살아나요('새로고침해야 열림'이면 ↻ 뒤 같이)
      if (practice && typeof practice.onOpen === 'function') practice.onOpen(openedAt); // 연습: 3초 안에 안 누름을 react.js 가 재요
    };
    const tryUnlock = (t) => {
      if (stuck && !reloading && t >= stuckUntil) {
        stuck = false;
        L.stuckUntil = null; // 풀렸어요(이 뒤 새로고침은 보통 판처럼)
        serverAt = Math.max(unlockAt, stuckUntil); // 저절로 풀린 때(그 뒤 그린 때가 아니라)
        if (typeof chaos.openedNow === 'function') chaos.openedNow(serverAt);
      }
      if (openedAt == null && !reloading && !stuck && t >= serverAt) openBook(t);
    };
    tryUnlock(clock.now());
    ctx.frame((t) => {
      tryUnlock(t);
      if (!reloading) lastFrame = t;
    });

    let snackTimer = 0;
    const say = (msg) => {
      snack.textContent = msg;
      snack.classList.add('is-on');
      clearTimeout(snackTimer);
      snackTimer = setTimeout(() => snack.classList.remove('is-on'), 1600);
    };
    ctx.signal.addEventListener('abort', () => clearTimeout(snackTimer), { once: true });

    // ↻: 화면을 다시 받아요(하얗게 → 다시 그려짐). 서버가 이미 열렸으면 막혀 있던 단추가 풀려요.
    ctx.on(reload, 'click', async () => {
      if (reloading || pressed) return;
      reloading = true;
      const cover = ctx.loading('');
      const wait = ctx.rng.range(350, 1000) + Math.max(0, Number(chaos.reactionDelay('refresh')) || 0) * 0.5;
      await ctx.sleep(wait);
      cover.close();
      reloading = false;
      selectTab(DEFAULT_TAB);
      window.scrollTo(0, 0);
      // 정각 뒤에 다시 받은 화면은 제대로 살아나요(서버가 아직이면 서버가 열 때). 정각 전 ↻ 는 그대로예요.
      // 먹통을 ↻ 로 풀었으면 다시 뜬 순간부터 재요(렉이라 내 탓이 아니에요). 먹통이 아니면 ↻ 에 쓴 시간도 내 반응이에요.
      const t = clock.now();
      if (t >= s.openAt && stuck) {
        stuck = false;
        L.stuckUntil = null;
        serverAt = Math.max(unlockAt, t);
      }
      tryUnlock(t);
      if (t < s.openAt) sheet.open(); // 오픈 전에 다시 받은 화면은 시트가 다시 떠요(오픈 뒤엔 안 떠요)
    });

    // 광클 허용 · 마지막 누름 기준(12-04 사용자: "실제처럼 광클가능하게" · "마지막누름으로", NOL "연타시 마지막 터치로 대기번호")
    // 아래 띠·시트 단추의 모든 누름을 렉 없이 바로 적어요(ctx.tap 보다 먼저 달아서 같은 click 에서 먼저 돌아요).
    // 누름이 처리되는 순간(firedAt)까지, 켜진 뒤 누른 것 가운데 마지막이 내 반응이에요(js/taps.js).
    // 렉으로 첫 터치가 버려져 다시 눌렀거나, '먹통' 동안 또 눌렀으면 그 마지막 누름이 기준이라 손해예요(실전처럼).
    const taps = createTapLog();
    book.dataset.mash = 'last'; // 광클해도 chaos 가 렉을 더 늘리지 않아요(대가는 순번 하나로)
    ctx.on(book, 'click', (ev) => {
      if (pressed || reloading || !agree.isAgreed()) return;
      taps.note(clock.eventTime(ev));
    });

    // 아래 띠 [예매하기]
    ctx.tap(book, (ev, info) => {
      if (pressed || reloading) return;
      const openAtTap = openedAt != null && info.tapAt >= openedAt;
      if (!openAtTap) {
        ctx.bump('earlyTaps');
        if (clock.now() < s.openAt) sheet.open(); // 오픈 전: X 로 닫았던 '예매 대기' 시트가 다시 떠요
        else say('예매 오픈 전입니다.'); // 정각은 지났는데 아직 회색(늦게 열림·먹통)
        return;
      }
      if (!agree.isAgreed()) {
        say('필수 항목에 동의해주세요.');
        return;
      }
      press({ ...info, source: 'dock' });
    });

    // 시트 "티켓 예매하기"와 아래 띠 [예매하기]가 같이 쓰는 처리(반응 = 살아난 순간 → 처리 전 마지막 누름)
    function press(info) {
      if (pressed || reloading || openedAt == null || !(info.tapAt >= openedAt)) return;
      pressed = true;
      book.classList.add('is-wait');
      const firedAt = Number.isFinite(info.firedAt) ? info.firedAt : clock.now();
      const last = taps.counted(openedAt, Math.max(firedAt, info.tapAt));
      const tapAt = last ? last.at : info.tapAt;
      // 대기 순번용 늦음 = 내 반응 + 늦게 열린 몫(0.8초 넘는 만큼의 15%, 많아야 0.3초) + (통신 − 보통 0.04초)(위 설명)
      const reactMs = Math.round(Math.max(0, tapAt - openedAt));
      if (practice) {
        // 연습(맨 위 설명): 순번 · 통신 · ① 이동 화면 없이 내 반응만 넘기고 끝(다음 회차는 react.js 가 띄워요)
        practice.onTap({ openedAt, firedAt, tapAt, reactMs, taps: last ? last.taps : 1, lagMs: info.lagMs, via: info.source });
        return;
      }
      const btnLateMs = Math.round(Math.max(0, openedAt - s.openAt));
      // 통신: 오픈 전에 잰 이 폰의 실제 편도(js/netprobe.js), 못 쟀으면 0.03~0.05초 무작위. 순번엔 보통(0.04초)과의 차이를 ±0.01초까지만.
      // 무작위 값은 언제나 뽑아요(잰 값을 써도 같은 씨앗이면 뒤 난수 순서가 같게).
      const randomNetMs = Math.round(ctx.rng.range(NET_FALLBACK[0], NET_FALLBACK[1]));
      const netSource = Number.isFinite(L.netProbeMs) ? 'probe' : 'random';
      const netMs = netSource === 'probe' ? Math.max(0, Math.round(L.netProbeMs)) : randomNetMs;
      const btnPartMs = Math.min(BTN_CAP_MS, Math.round(BTN_SHARE * Math.max(0, btnLateMs - BTN_FREE_MS)));
      const netTermMs = Math.max(-NET_TERM_MAX, Math.min(NET_TERM_MAX, netMs - NET_TYPICAL_MS));
      const rankLateMs = Math.max(0, reactMs + btnPartMs + netTermMs);
      s.openInfo = { btnLateMs, reactMs, netMs, netSource, taps: last ? last.taps : 1 };
      ctx.log({ lateMs: reactMs, reactMs, btnLateMs, netMs, netSource, rankLateMs, lagMs: info.lagMs, via: info.source, taps: last ? last.taps : 1 });
      // 서버가 받은 때는 단추가 반응한 때(firedAt)예요. 보장은 없어요(12-04 — 빨라도 좌석 경쟁에서 질 수 있어요).
      s.ticket = ctx.sim.joinQueue(rankLateMs, info.firedAt, { reactMs });
      s.log.queue.rank = s.ticket.rank;
      goIn();
    }

    // [예매하기] 뒤: ① 이동 화면 → ② 불러오기 화면 → 대기 3초 이하면 날짜 화면, 아니면 대기 화면(설계서 ★★★ 5번)
    async function goIn() {
      stopClock(); // ① 이동 화면이 띠까지 덮어요 → 서버 시계는 여기서 멈춰요(요청 안 나가게)
      const base = entryDurations(() => ctx.rng.next(), false); // 보통: ① 1~3초 · ② 0.5~2초
      const stallMs = chaos.on ? Math.max(0, Number(chaos.reactionDelay('entryStall')) || 0) : 0;
      // 12-07 밤 "없앴던 억까들 최대 0~0.5초로 조정해서 다시 넣어줘 · 터치 안 됨은 없도록, 대신 렉은 있게": 단추는 정각에 바로 열리고(눌러도 안 먹는 때 없음),
      // 누른 뒤 ② 불러오기 화면이 0~0.5초 더 걸려요(soft). 순번은 안 바뀌어요.
      const softMs = chaos.on ? Math.max(0, Number(chaos.reactionDelay('soft')) || 0) : 0;
      if (softMs >= 50) ctx.lag('load', softMs, 0);
      const loadMs = (chaos.on ? Math.max(0, Number(chaos.reactionDelay('entryLoad')) || 0) : 0) + softMs;
      const dur = { aMs: base.aMs + stallMs, stallAt: stallMs > 0 ? 0.35 + 0.45 * ctx.rng.next() : null, stallMs, bMs: base.bMs + loadMs };
      let shown = false;
      try {
        shown = await runEntryTransition(el, { ...dur, signal: ctx.signal, onQuit: quit });
      } catch (err) {
        console.error('[open] 진입 화면을 보여 주다 오류가 났어요', err);
        shown = true; // 진입 화면이 없어도 예매는 이어 가요
      }
      if (!shown || !ctx.alive()) return;
      // ③ 순번은 누른 순간 정해졌어요. ①②에 머문 사이에도 대기열은 빠져요(그사이 차례가 왔으면 대기 화면 없이).
      const drain = Math.max(1, Number(ctx.sim.params.drainPerSec) || 1);
      const skip = (Math.max(0, Number(s.ticket.ahead0) || 0) / drain) * 1000 <= SKIP_QUEUE_MS || ctx.sim.queueAt(s.ticket, clock.now()).done;
      ctx.log({ skipQueue: skip });
      const went = await ctx.go(skip ? 'date' : 'queue');
      // 다른 이동(나가기 등)과 겹쳐 못 갔으면 다시 누를 수 있게
      if (!went && ctx.alive()) {
        clearEntry(el);
        pressed = false;
        book.classList.remove('is-wait');
      }
    }
  },
  unmount() {},
};
