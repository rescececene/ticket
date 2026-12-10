// 올림픽홀 배치도 · 좌석 데이터예요.
// 12-10 밤부터 **진짜 예매 화면 그대로**예요: 사용자가 12-10 진짜 예매 때 찍어 보낸 구역 화면 1장 + 구역별 좌석 화면 30장에서
// 구역 모양(배치도 조각)과 열 · 좌석 수(2,764석 = VIP 678 + 일반 2,086 · 구역 24개 · 휠체어 12석 따로)를 그대로 옮겼어요("실제 구역별 좌석이야" · "전부 진짜처럼").
// (그 전에는 구역 모양만 공식 배치도를 따르고 열 · 좌석 수는 면적으로 나눈 흉내였어요 — 2,996석.)
// 화면에 '공식 좌석 수'라고 쓰지 않아요. 아래 '데이터 모양'(필드 이름과 뜻, 좌석 아이디 규칙)은 계약이에요.
//
// 좌표: 진짜 구역 화면 사진의 배치도 그림 좌표(가로 약 1000)예요 → <svg viewBox="24 4 992 784"> (viewBox() 가 이 글자를 줘요). 위가 무대.
//
// 구역(ZONES 한 칸) = 진짜 구역 하나 = 좌석 화면 하나
//   id        'B1' · 'C1a'(1층 C1 = 104) · 'C1b'(2층 C1 = 205) · 휠체어석은 'B1w' · 'D1w'
//   group     'C1'   공식 구역 이름(C1a · C1b 가 같이 써요 · 순위 서버에 보내는 이름)
//   code      '104'  진짜 예매 화면의 구역 번호(좌석 화면 머리글 '* 104 구역의 좌석 배치도 입니다.')
//   name      '1층 C1구역'   short 'C1'(배치도 · 줄 이름에 쓰는 글자, 휠체어석은 '')
//   tier      'floor' 플로어 | '1f' 1층 | '2f' 2층
//   grade     'vip' | 'general' | 'wheel'      price 187000 | 143000 (휠체어석은 일반석과 같아요)
//   pref      0~1 명당 정도(0이 가장 좋아요)
//   rowStart  첫 열 번호(B1 · D1 은 2 · 2층 C 는 6 — 진짜 화면 그대로)
//   rows      [열마다 좌석 수]  rows[i] 는 (rowStart + i)열. 첫 열이 위(무대 쪽 — 진짜 배치도 안내 "구역 내 상단이 무대와 가까운 쪽입니다")
//   segs      [열마다 [[시작 칸, 좌석 수], …]]  한 줄이 두 덩어리로 나뉜 구역(B1 · C1 …)은 덩어리가 둘 · 칸은 그 구역 격자의 왼쪽부터 0
//   cols      그 구역 격자의 칸 수      breakAfter  이 열 뒤에 빈 줄 하나(2층 A · E 는 7 · 없으면 null)
//   polys     [[[x, y], …], …] 배치도 조각들(B1 은 세모 둘)   poly = polys[0]   labels [[x, y], …] 조각마다 글자 자리   cx, cy = labels[0]
//   first, count     SEATS 안에서 이 구역 좌석 범위
//   want      [맨 앞 열 점수, 맨 뒤 열 점수] 명당 점수(1 이 가장 좋아요 → sim 이 먼저 팔아요)
// 좌석(SEATS 한 칸): { id: 'B1-9-12', zone: 'B1', row: 9, num: 12, col: 15, idx, x, y, want }
//   num: 그 줄 왼쪽부터 1, 2, 3 …(덩어리를 넘어 이어 세요)   col: 격자 칸(0부터 — 덩어리 사이는 건너뛰어요)
//   x, y: 배치도 그림 위 자리(결과 화면 작은 배치도의 점 — 구역 조각 안에 들어가게 맞춘 어림 자리)
// 좌석 아이디 규칙: '<구역 id>-<열>-<번호>'

import { GRADES } from './show.js';

/** 배치도 SVG 보이는 범위(그림 좌표). */
export const VIEW = Object.freeze({ x: 24, y: 4, w: 992, h: 784 });

/** <svg viewBox> 에 넣을 글자. */
export function viewBox() {
  return `${VIEW.x} ${VIEW.y} ${VIEW.w} ${VIEW.h}`;
}

function rect(x, y, w, h) {
  return [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
}
function deepFreeze(o) {
  if (o && typeof o === 'object' && !Object.isFrozen(o)) {
    Object.freeze(o);
    for (const k of Object.keys(o)) deepFreeze(o[k]);
  }
  return o;
}

/** 무대(맨 위 큰 네모). */
export const STAGE = deepFreeze({ poly: rect(350, 18, 345, 102), cx: 522, cy: 69, label: 'STAGE' });
/** 돌출 무대 길(F1 · F2 를 감싸는 고리 — 옆으로 조금 넓은 타원 · 위쪽은 무대 뒤에 숨어요). r 은 옛 코드용(가로 반지름). */
export const RUNWAY = deepFreeze({ cx: 517, cy: 166, rx: 141, ry: 128, r: 141, width: 18 });
/** 가운데 둥근 무대. */
export const CENTER_STAGE = deepFreeze({ cx: 521, cy: 275, r: 50, label: 'STAGE' });
/** 플로어 바탕(연한 네모). */
export const FLOOR_AREA = deepFreeze({ poly: rect(372, 112, 298, 434), radius: 10, label: 'FLOOR', lx: 521, ly: 537 });
/** 콘솔. */
export const CONSOLE = deepFreeze({ poly: rect(425, 483, 192, 42), cx: 521, cy: 504, label: 'CONSOLE' });
/** 층 표시(진짜 배치도의 1F · 2F 글자 자리). */
export const TIER_MARKS = deepFreeze([
  { x: 104, y: 72, label: '2F' },
  { x: 254, y: 72, label: '1F' },
  { x: 786, y: 72, label: '1F' },
  { x: 935, y: 72, label: '2F' },
  { x: 521, y: 638, label: '1F' },
  { x: 521, y: 768, label: '2F' },
]);
/** 배치도 색(VIP 보라 · 일반 남보라 · 휠체어 민트, 무대·콘솔·플로어 바탕·층 동그라미). 흰 바탕 화면 기준.
 *  (진짜 화면은 일반석 초록 · VIP 보라예요 — 12-10 사용자가 색은 고르지 않아서 예전 색 그대로 둬요.) */
export const MAP_COLORS = Object.freeze({
  vip: '#ad78d7',
  general: '#7580cc',
  wheel: '#a8efd4',
  stage: '#8a67d1',
  console: '#83a3d5',
  floor: '#f2effd',
  mark: '#8ea6dd',
  label: '#ffffff',
  floorText: '#9a9aa6',
});

/** 층 이름. */
export const TIER_LABELS = Object.freeze({ floor: '플로어', '1f': '1층', '2f': '2층', back: '' });

// ── 구역 ─────────────────────────────────────────────────
// 줄 자료 한 칸: [첫 열, 끝 열, [시작 칸, 좌석 수], …] → 그 열들이 모두 같은 모양(진짜 좌석 화면 사진에서 칸을 세어 옮겼어요)
// 조각(polys)은 진짜 구역 화면 사진에서 색 덩어리 테두리를 따 온 좌표예요.
const RAW = [
  // ── 플로어(VIP)
  { id: 'F1', group: 'F1', code: '001', name: 'F1구역', short: 'F1', tier: 'floor', grade: 'vip', pref: 0, want: [1.0, 0.94],
    polys: [[[417, 130], [426, 183], [444, 210], [454, 216], [511, 209], [511, 130]]], labels: [[467, 166]],
    seats: [[1, 3, [0, 14]], [4, 5, [1, 13]], [6, 6, [2, 12]], [7, 7, [4, 10]]] },
  { id: 'F2', group: 'F2', code: '002', name: 'F2구역', short: 'F2', tier: 'floor', grade: 'vip', pref: 0, want: [1.0, 0.94],
    polys: [[[530, 130], [530, 209], [591, 215], [605, 201], [618, 175], [624, 130]]], labels: [[574, 166]],
    seats: [[1, 3, [0, 14]], [4, 5, [0, 13]], [6, 6, [0, 12]], [7, 7, [0, 10]]] },
  { id: 'F3', group: 'F3', code: '003', name: 'F3구역', short: 'F3', tier: 'floor', grade: 'vip', pref: 0.1, want: [0.92, 0.66],
    polys: [[[386, 229], [386, 468], [464, 468], [466, 443], [515, 443], [515, 334], [490, 333], [465, 321], [442, 296], [426, 259]]], labels: [[449, 388]],
    seats: [[1, 1, [0, 3]], [2, 3, [0, 6]], [4, 4, [0, 7]], [5, 5, [0, 8]], [6, 6, [0, 10]], [7, 7, [0, 12]], [8, 16, [0, 19]], [17, 18, [0, 13]]] },
  { id: 'F4', group: 'F4', code: '004', name: 'F4구역', short: 'F4', tier: 'floor', grade: 'vip', pref: 0.1, want: [0.92, 0.66],
    polys: [[[658, 229], [616, 259], [602, 292], [581, 317], [562, 329], [534, 333], [534, 443], [583, 443], [585, 468], [658, 468]]], labels: [[596, 388]],
    seats: [[1, 1, [16, 3]], [2, 3, [13, 6]], [4, 4, [12, 7]], [5, 5, [11, 8]], [6, 6, [9, 10]], [7, 7, [7, 12]], [8, 16, [0, 19]], [17, 18, [6, 13]]] },
  // ── 1층 왼쪽
  { id: 'G', group: 'G', code: '101', name: '1층 G구역', short: 'G', tier: '1f', grade: 'general', pref: 0.35, want: [0.7, 0.64],
    polys: [[[262, 97], [205, 97], [205, 219], [221, 204], [221, 148], [262, 145]]], labels: [[234, 119]],
    seats: [[1, 1, [0, 1]], [2, 2, [0, 2]], [3, 3, [0, 4]], [4, 4, [0, 6]], [5, 5, [0, 12], [13, 2]], [6, 6, [1, 11], [13, 3]]] },
  { id: 'B1w', group: 'B1', code: '102', name: '1층 B1구역 휠체어석', short: '', tier: '1f', grade: 'wheel', pref: 0.3, want: [0.2, 0.2],
    polys: [[[298, 170], [308, 170], [308, 226], [298, 226]]], labels: [[303, 198]],
    seats: [[1, 3, [0, 2]]] },
  { id: 'B1', group: 'B1', code: '102', name: '1층 B1구역', short: 'B1', tier: '1f', grade: 'general', pref: 0.3, want: [0.74, 0.64],
    polys: [[[297, 170], [265, 170], [205, 234], [205, 318], [223, 338], [307, 255], [307, 227], [297, 224]], [[305, 271], [233, 348], [306, 424]]],
    labels: [[251, 246], [282, 346]],
    seats: [[2, 2, [2, 6]], [3, 3, [0, 9]], [4, 5, [0, 10]], [6, 6, [0, 10], [11, 2]], [7, 7, [0, 10], [11, 4]], [8, 8, [0, 10], [11, 6]], [9, 9, [2, 8], [11, 7]],
      [10, 10, [3, 7], [11, 9]], [11, 11, [5, 5], [11, 11]], [12, 12, [7, 3], [11, 12]], [13, 13, [8, 2], [11, 13]]] },
  { id: 'B2', group: 'B2', code: '103', name: '1층 B2구역', short: 'B2', tier: '1f', grade: 'general', pref: 0.5, want: [0.56, 0.46],
    polys: [[[204, 336], [203, 476], [269, 406]], [[279, 414], [204, 492], [266, 558], [306, 517], [306, 443]]],
    labels: [[226, 404], [264, 486]],
    seats: [[1, 1, [0, 13], [14, 2]], [2, 2, [1, 12], [14, 4]], [3, 3, [3, 10], [14, 6]], [4, 4, [5, 8], [14, 7]], [5, 5, [6, 7], [14, 9]], [6, 6, [8, 5], [14, 10]],
      [7, 7, [10, 3], [14, 10]], [8, 8, [12, 1], [14, 10]], [9, 9, [14, 10]]] },
  // ── 1층 오른쪽
  { id: 'H', group: 'H', code: '109', name: '1층 H구역', short: 'H', tier: '1f', grade: 'general', pref: 0.35, want: [0.7, 0.64],
    polys: [[[781, 97], [780, 144], [821, 147], [821, 204], [837, 219], [837, 97]]], labels: [[809, 119]],
    seats: [[1, 1, [15, 1]], [2, 2, [13, 3]], [3, 3, [12, 4]], [4, 4, [10, 6]], [5, 5, [1, 2], [4, 11]], [6, 6, [0, 3], [4, 10]]] },
  { id: 'D1w', group: 'D1', code: '108', name: '1층 D1구역 휠체어석', short: '', tier: '1f', grade: 'wheel', pref: 0.3, want: [0.2, 0.2],
    polys: [[[733, 171], [743, 171], [743, 226], [733, 226]]], labels: [[738, 198]],
    seats: [[1, 3, [0, 2]]] },
  { id: 'D1', group: 'D1', code: '108', name: '1층 D1구역', short: 'D1', tier: '1f', grade: 'general', pref: 0.3, want: [0.74, 0.64],
    polys: [[[745, 171], [744, 226], [733, 228], [733, 252], [817, 340], [837, 320], [837, 237], [775, 172]], [[733, 271], [734, 425], [808, 348]]],
    labels: [[790, 246], [759, 346]],
    seats: [[2, 2, [16, 6]], [3, 3, [15, 9]], [4, 5, [14, 10]], [6, 6, [11, 2], [14, 10]], [7, 7, [9, 4], [14, 10]], [8, 8, [7, 6], [14, 10]], [9, 9, [6, 7], [14, 8]],
      [10, 10, [4, 9], [14, 7]], [11, 11, [2, 11], [14, 5]], [12, 12, [1, 12], [14, 3]], [13, 13, [0, 13], [14, 2]]] },
  { id: 'D2', group: 'D2', code: '107', name: '1층 D2구역', short: 'D2', tier: '1f', grade: 'general', pref: 0.5, want: [0.56, 0.46],
    polys: [[[837, 336], [770, 405], [837, 474]], [[760, 414], [733, 443], [733, 517], [772, 558], [837, 492]]],
    labels: [[815, 404], [777, 486]],
    seats: [[1, 1, [8, 2], [11, 13]], [2, 2, [6, 4], [11, 12]], [3, 3, [4, 6], [11, 10]], [4, 4, [3, 7], [11, 8]], [5, 5, [1, 9], [11, 7]], [6, 6, [0, 10], [11, 5]],
      [7, 7, [0, 10], [11, 3]], [8, 8, [0, 10], [11, 1]], [9, 9, [0, 10]]] },
  // ── 1층 뒤(C 1~5열)
  { id: 'C1a', group: 'C1', code: '104', name: '1층 C1구역', short: 'C1', tier: '1f', grade: 'general', pref: 0.5, want: [0.56, 0.46],
    polys: [[[384, 549], [359, 615], [442, 615], [442, 549]], [[361, 536], [315, 580], [348, 613], [374, 548]]],
    labels: [[406, 580], [346, 574]],
    seats: [[1, 1, [2, 2], [8, 8]], [2, 2, [2, 2], [7, 9]], [3, 3, [1, 3], [6, 10]], [4, 4, [0, 4], [6, 10]], [5, 5, [0, 4], [5, 11]]] },
  { id: 'C2a', group: 'C2', code: '105', name: '1층 C2구역', short: 'C2', tier: '1f', grade: 'general', pref: 0.4, want: [0.62, 0.57],
    polys: [[[458, 551], [458, 615], [585, 615], [585, 550]]], labels: [[522, 580]],
    seats: [[1, 5, [0, 18]]] },
  { id: 'C3a', group: 'C3', code: '106', name: '1층 C3구역', short: 'C3', tier: '1f', grade: 'general', pref: 0.5, want: [0.56, 0.46],
    polys: [[[603, 550], [603, 615], [683, 615], [658, 550]], [[679, 537], [668, 548], [694, 613], [726, 579]]],
    labels: [[636, 580], [696, 574]],
    seats: [[1, 1, [0, 8], [12, 2]], [2, 2, [0, 9], [12, 2]], [3, 3, [0, 10], [12, 3]], [4, 4, [0, 10], [12, 4]], [5, 5, [0, 11], [12, 4]]] },
  // ── 2층 뒤(C 6열~)
  { id: 'C1b', group: 'C1', code: '205', name: '2층 C1구역', short: 'C1', tier: '2f', grade: 'general', pref: 0.7, want: [0.42, 0.3],
    polys: [[[352, 662], [320, 745], [442, 745], [442, 661]], [[304, 633], [250, 683], [310, 743], [343, 659]]],
    labels: [[388, 702], [299, 684]],
    seats: [[6, 6, [0, 4], [8, 13]], [7, 7, [1, 3], [7, 14]], [8, 8, [1, 3], [6, 15]], [9, 9, [1, 3], [5, 16]], [10, 10, [0, 4], [5, 16]], [11, 11, [5, 16]], [12, 12, [8, 13]]] },
  { id: 'C2b', group: 'C2', code: '206', name: '2층 C2구역', short: 'C2', tier: '2f', grade: 'general', pref: 0.6, want: [0.45, 0.38],
    polys: [[[458, 662], [458, 745], [585, 745], [585, 661]]], labels: [[522, 701]],
    seats: [[6, 11, [0, 18]]] },
  { id: 'C3b', group: 'C3', code: '207', name: '2층 C3구역', short: 'C3', tier: '2f', grade: 'general', pref: 0.7, want: [0.42, 0.3],
    polys: [[[603, 662], [603, 745], [723, 744], [692, 661]], [[739, 633], [701, 658], [736, 742], [795, 682]]],
    labels: [[655, 702], [745, 684]],
    seats: [[6, 6, [0, 13], [17, 4]], [7, 7, [0, 14], [17, 3]], [8, 8, [0, 15], [17, 3]], [9, 9, [0, 16], [17, 3]], [10, 10, [0, 16], [17, 4]], [11, 11, [0, 16]], [12, 12, [0, 12]]] },
  // ── 2층 왼쪽
  { id: 'A1', group: 'A1', code: '201', name: '2층 A1구역', short: 'A1', tier: '2f', grade: 'general', pref: 0.55, want: [0.48, 0.43], breakAfter: 7,
    polys: [[[42, 97], [42, 190], [165, 190], [165, 97]]], labels: [[104, 141]],
    seats: [[1, 8, [0, 10]], [9, 9, [4, 6]]] },
  { id: 'A2', group: 'A2', code: '202', name: '2층 A2구역', short: 'A2', tier: '2f', grade: 'general', pref: 0.6, want: [0.45, 0.4], breakAfter: 7,
    polys: [[[42, 203], [42, 295], [165, 295], [165, 203]]], labels: [[104, 246]],
    seats: [[1, 10, [0, 12]]] },
  { id: 'A3', group: 'A3', code: '203', name: '2층 A3구역', short: 'A3', tier: '2f', grade: 'general', pref: 0.7, want: [0.4, 0.35], breakAfter: 7,
    polys: [[[42, 308], [42, 391], [165, 391], [165, 308]]], labels: [[104, 347]],
    seats: [[1, 10, [0, 12]]] },
  { id: 'A4', group: 'A4', code: '204', name: '2층 A4구역', short: 'A4', tier: '2f', grade: 'general', pref: 0.7, want: [0.35, 0.3], breakAfter: 7,
    polys: [[[42, 403], [42, 496], [165, 496], [165, 403]]], labels: [[104, 447]],
    seats: [[1, 7, [0, 14]], [8, 8, [0, 10]], [9, 9, [0, 6]]] },
  // ── 2층 오른쪽
  { id: 'E1', group: 'E1', code: '211', name: '2층 E1구역', short: 'E1', tier: '2f', grade: 'general', pref: 0.55, want: [0.48, 0.43], breakAfter: 7,
    polys: [[[873, 97], [873, 190], [996, 190], [996, 97]]], labels: [[935, 141]],
    seats: [[1, 8, [0, 10]], [9, 9, [0, 6]]] },
  { id: 'E2', group: 'E2', code: '210', name: '2층 E2구역', short: 'E2', tier: '2f', grade: 'general', pref: 0.6, want: [0.45, 0.4], breakAfter: 7,
    polys: [[[873, 203], [873, 295], [996, 295], [996, 203]]], labels: [[935, 246]],
    seats: [[1, 10, [0, 12]]] },
  { id: 'E3', group: 'E3', code: '209', name: '2층 E3구역', short: 'E3', tier: '2f', grade: 'general', pref: 0.7, want: [0.4, 0.35], breakAfter: 7,
    polys: [[[873, 308], [873, 391], [996, 391], [996, 308]]], labels: [[935, 347]],
    seats: [[1, 10, [0, 12]]] },
  { id: 'E4', group: 'E4', code: '208', name: '2층 E4구역', short: 'E4', tier: '2f', grade: 'general', pref: 0.7, want: [0.35, 0.3], breakAfter: 7,
    polys: [[[873, 403], [873, 496], [996, 496], [996, 403]]], labels: [[935, 447]],
    seats: [[1, 7, [0, 14]], [8, 8, [4, 10]], [9, 9, [8, 6]]] },
];

// ── 좌석 만들기 ───────────────────────────────────────────
/** 점이 조각 안에 있나(짝홀 규칙). */
function inside(poly, x, y) {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}
const centerOf = (poly) => [poly.reduce((a, p) => a + p[0], 0) / poly.length, poly.reduce((a, p) => a + p[1], 0) / poly.length];

/** 격자 자리(칸 · 줄) → 배치도 그림 위 자리. 구역 조각들의 테두리 네모 안에 고르게 펴고, 조각 밖이면 가장 가까운 조각의 글자 자리 쪽으로 당겨요
 *  (글자 자리는 늘 조각 안이에요 — ㄱ자 조각 G · H 는 꼭짓점 평균이 조각 밖이라 글자 자리를 써요 · 12-10 검토). */
function placeOnMap(z, col, rowIdx, cols, nRows) {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const poly of z.polys) {
    for (const [px, py] of poly) {
      x0 = Math.min(x0, px);
      y0 = Math.min(y0, py);
      x1 = Math.max(x1, px);
      y1 = Math.max(y1, py);
    }
  }
  let x = x0 + ((col + 0.5) / cols) * (x1 - x0);
  let y = y0 + ((rowIdx + 0.5) / nRows) * (y1 - y0);
  if (!z.polys.some((p) => inside(p, x, y))) {
    let best = null;
    z.polys.forEach((poly, pi) => {
      const lab = z.labels && z.labels[pi];
      const c = lab && inside(poly, lab[0], lab[1]) ? lab : centerOf(poly);
      const d = (c[0] - x) ** 2 + (c[1] - y) ** 2;
      if (!best || d < best.d) best = { c, d, poly };
    });
    for (let k = 1; k <= 10; k++) {
      const nx = x + ((best.c[0] - x) * k) / 10;
      const ny = y + ((best.c[1] - y) * k) / 10;
      if (inside(best.poly, nx, ny) || k === 10) {
        x = nx;
        y = ny;
        break;
      }
    }
  }
  return [Math.round(x * 10) / 10, Math.round(y * 10) / 10];
}

const seats = [];
const zones = RAW.map((raw) => {
  const first = seats.length;
  const w = raw.want || [0.3, 0.3];
  // 줄 자료 펴기: [첫 열, 끝 열, 덩어리…] → 열마다 덩어리들
  const lines = [];
  for (const [from, to, ...segs] of raw.seats) for (let r = from; r <= to; r++) lines.push({ row: r, segs });
  lines.sort((a, b) => a.row - b.row);
  const rowStart = lines[0].row;
  const lastRow = lines[lines.length - 1].row;
  const cols = Math.max(...lines.map((l) => Math.max(...l.segs.map(([c, n]) => c + n))));
  const rows = lines.map((l) => l.segs.reduce((a, [, n]) => a + n, 0));
  const z = { ...raw, polys: raw.polys, rowStart, rows, segs: lines.map((l) => l.segs), cols, breakAfter: raw.breakAfter ?? null };
  delete z.seats;
  lines.forEach((l, i) => {
    const count = rows[i];
    const rowPart = lastRow > rowStart ? (l.row - rowStart) / (lastRow - rowStart) : 0; // 앞 열 0 ~ 뒤 열 1
    const mid = (count + 1) / 2;
    let n = 0;
    for (const [c0, cnt] of l.segs) {
      for (let k = 0; k < cnt; k++) {
        n += 1;
        const col = c0 + k;
        const side = count > 1 ? Math.abs(n - mid) / (mid - 1 || 1) : 0; // 가운데 0 ~ 끝 1
        const want = Math.round((w[0] - (w[0] - w[1]) * rowPart - 0.01 * side) * 1000) / 1000;
        const [x, y] = placeOnMap(z, col, i, cols, lines.length);
        seats.push({ id: `${z.id}-${l.row}-${n}`, zone: z.id, row: l.row, num: n, col, idx: seats.length, x, y, want });
      }
    }
  });
  const price = GRADES[z.grade === 'wheel' ? 'general' : z.grade].price;
  return { ...z, poly: z.polys[0], want: w, price, cx: z.labels[0][0], cy: z.labels[0][1], first, count: seats.length - first };
});

/** 모든 구역(플로어 → 1층 왼쪽 → 1층 오른쪽 → 1층 뒤 → 2층 뒤 → 2층 왼쪽 → 2층 오른쪽). */
export const ZONES = deepFreeze(zones);
/** 모든 좌석(구역 순서대로, 구역 안에서는 앞 열 왼쪽부터). */
export const SEATS = deepFreeze(seats);
/** 하루치 전체 좌석 수(휠체어석 포함). */
export const TOTAL_SEATS = SEATS.length;
/** 공식 구역 이름 목록(배치도 순서): ['F1', 'F2', 'F3', 'F4', 'G', 'B1', …] */
export const GROUPS = Object.freeze([...new Set(ZONES.map((z) => z.group))]);

const zoneMap = new Map(ZONES.map((z) => [z.id, z]));
const seatMap = new Map(SEATS.map((s) => [s.id, s.idx]));

/** 'B1' → 구역(없으면 null). */
export function zoneById(id) {
  return zoneMap.get(id) || null;
}

/** 'C1' → 그 이름의 구역들(C1a · C1b — 휠체어석 조각 포함). */
export function zonesOfGroup(group) {
  return ZONES.filter((z) => z.group === group);
}

/** 좌석 아이디 → SEATS 번호(없으면 -1). */
export function seatIndex(id) {
  const i = seatMap.get(id);
  return i === undefined ? -1 : i;
}

/** 좌석 아이디 → 좌석(없으면 null). */
export function seatById(id) {
  const i = seatIndex(id);
  return i < 0 ? null : SEATS[i];
}

/** (구역 id, 열, 번호) → 좌석 아이디. */
export function seatId(zoneId, row, num) {
  return `${zoneId}-${row}-${num}`;
}

/** 'C1b-7-3' → { zone: 'C1b', row: 7, num: 3 } (틀린 모양이면 null). */
export function parseSeatId(id) {
  const m = /^([A-Z][A-Za-z0-9]*)-(\d+)-(\d+)$/.exec(String(id || ''));
  return m ? { zone: m[1], row: Number(m[2]), num: Number(m[3]) } : null;
}

/** 'C1b-7-3' → '2층 C1구역 7열 3번'. */
export function seatLabel(id) {
  const p = parseSeatId(id);
  const z = p && zoneById(p.zone);
  return z ? `${z.name} ${p.row}열 ${p.num}번` : '';
}

/** 구역의 좌석들(SEATS 조각). */
export function seatsOfZone(zoneId) {
  const z = zoneById(zoneId);
  return z ? SEATS.slice(z.first, z.first + z.count) : [];
}

/** (옛것) 두 좌석이 나란히 붙었나. 1인 1매라 쓸 일이 없어요 — app.js·result.js 가 아직 불러서 남겨 뒀어요. */
export function isAdjacent(a, b) {
  const p = parseSeatId(a);
  const q = parseSeatId(b);
  if (!p || !q || p.zone !== q.zone || p.row !== q.row) return false;
  const sa = seatById(a);
  const sb = seatById(b);
  return !!sa && !!sb && Math.abs(sa.col - sb.col) === 1;
}

/** poly → SVG points 글자 "x,y x,y …". */
export function pointsAttr(poly) {
  return poly.map((p) => `${p[0]},${p[1]}`).join(' ');
}

/** 좌석 명당 점수(0~1, 1 이 가장 좋아요). 없는 좌석은 0. */
export function seatWant(id) {
  const s = seatById(id);
  return s ? s.want : 0;
}

/** 좌석 화면 하나가 보여 주는 구역 조각들 — 12-10 진짜 좌석 자료부터는 구역 한 칸 = 좌석 화면 하나라 늘 그 구역 하나예요. */
export function mapPieces(zoneId) {
  const z = zoneById(zoneId);
  return z ? [z] : [];
}

/** 구역 화면에 처음 들어갔을 때 보이는 가로 끝(그림 좌표). 진짜 화면은 배치도 그림이 화면보다 커서(599px — 393 폭 폰) 왼쪽 끝부터 여기까지만 보이고,
 *  그 오른쪽 구역(1층 H · D1 · D2 · 2층 E1~E4)은 옆으로 밀어야 보여요(12-10 23:10 사용자 사진 "오른쪽으로 땡겨야 이화면떠"). = -24 + 393 ÷ 0.5512 */
export const FIRST_VIEW_RIGHT = 689;

/** 그 구역이 처음 화면 밖(오른쪽)에 있나 — 조각이 모두 처음 보이는 범위의 오른쪽에 있을 때만 true. */
export function needsDrag(zoneId) {
  const z = zoneById(zoneId);
  return !!z && z.polys.every((poly) => Math.min(...poly.map((q) => q[0])) >= FIRST_VIEW_RIGHT);
}

/** 등급 → 그 등급 구역 이름 목록(배치도 순서). 'general' 엔 휠체어석이 안 들어가요. */
export function groupsOfGrade(grade) {
  return [...new Set(ZONES.filter((z) => z.grade === grade).map((z) => z.group))];
}

/** 좌석 지도(격자) 모양 — 진짜 좌석 화면의 칸 그대로(한 줄이 두 덩어리면 사이 칸이 비어요).
 *  → { group(줄 이름에 쓰는 구역 이름 'A1' · 'C1' · 휠체어면 'B1'), code('201'), wheel, cols, aisles: [],
 *      rows: [{ zone, row, gap(이 줄 앞에 빈 줄 하나), seats: [{ id, num, col }] }] } */
export function seatGrid(zoneId) {
  const z = zoneById(zoneId);
  if (!z) return null;
  const rows = [];
  let k = z.first;
  z.rows.forEach((count, i) => {
    const row = z.rowStart + i;
    const out = [];
    for (let n = 0; n < count; n++, k++) out.push({ id: SEATS[k].id, num: SEATS[k].num, col: SEATS[k].col });
    rows.push({ zone: z.id, row, gap: z.breakAfter != null && row === z.breakAfter + 1, seats: out });
  });
  return { group: z.grade === 'wheel' ? z.group : z.short, code: z.code, wheel: z.grade === 'wheel', cols: z.cols, aisles: [], rows };
}

/** 배치도를 SVG 로 그려요(구역 고르기 화면·공연 상세 가격 정보 탭이 같이 써요).
 *  svg: 요소 만드는 함수(ui.svg). → { el: <svg>, zones: Map(구역 id → { z, g, shape, shapes, text, texts }), paint(on) }
 *  구역마다 <g data-test="zone" data-zone="B1"> 하나(누를 수 있게 role=button) — 그 안에 조각(polygon)이 1개 이상, 조각마다 구역 이름(+ 구역 번호) 글자.
 *  shape = 첫 조각 · text = 첫 글자(없으면 null). 색은 CSS 변수 없이 배치도 색을 바로 칠해요.
 *  opts.outline: true 면 처음엔 회색 테두리만(늦게 칠해지는 연출) → paint(true) 로 칠해요. */
export function drawHall(svg, { outline = false, label = '올림픽홀 좌석 배치도' } = {}) {
  const C = MAP_COLORS;
  const el = svg('svg', { viewBox: viewBox(), role: 'group', 'aria-label': label, class: 'hall-map' });
  const F = FLOOR_AREA;
  const fx = F.poly[0][0];
  const fy = F.poly[0][1];
  const paintable = [];
  const fillOf = (node, color) => {
    paintable.push({ node, color });
    node.setAttribute('fill', color);
  };
  const floor = svg('rect', { x: fx, y: fy, width: F.poly[1][0] - fx, height: F.poly[2][1] - fy, rx: F.radius });
  fillOf(floor, C.floor);
  const ring = svg('ellipse', { cx: RUNWAY.cx, cy: RUNWAY.cy, rx: RUNWAY.rx, ry: RUNWAY.ry, fill: 'none', 'stroke-width': RUNWAY.width });
  paintable.push({ node: ring, color: C.stage, stroke: true });
  ring.setAttribute('stroke', C.stage);
  const stage = svg('polygon', { points: pointsAttr(STAGE.poly) });
  fillOf(stage, C.stage);
  const center = svg('circle', { cx: CENTER_STAGE.cx, cy: CENTER_STAGE.cy, r: CENTER_STAGE.r });
  fillOf(center, C.stage);
  const con = svg('polygon', { points: pointsAttr(CONSOLE.poly) });
  fillOf(con, C.console);
  const stageText = svg('text', { x: STAGE.cx, y: STAGE.cy + 17, 'text-anchor': 'middle', fill: C.label, 'font-size': 50, 'font-weight': 800, 'pointer-events': 'none' }, STAGE.label);
  const centerText = svg('text', { x: CENTER_STAGE.cx, y: CENTER_STAGE.cy + 7, 'text-anchor': 'middle', fill: C.label, 'font-size': 20, 'font-weight': 800, 'pointer-events': 'none' }, CENTER_STAGE.label);
  const conText = svg('text', { x: CONSOLE.cx, y: CONSOLE.cy + 8, 'text-anchor': 'middle', fill: C.label, 'font-size': 22, 'font-weight': 700, 'pointer-events': 'none' }, CONSOLE.label);
  el.append(floor, ring, stage, stageText);
  const zones = new Map();
  const zoneTexts = [];
  for (const z of ZONES) {
    const shapes = z.polys.map((poly) => {
      const shape = svg('polygon', { points: pointsAttr(poly) });
      fillOf(shape, C[z.grade]);
      return shape;
    });
    const g = svg('g', { 'data-test': 'zone', 'data-zone': z.id, 'data-grade': z.grade, role: 'button', tabindex: '0', 'aria-label': z.name, class: 'hall-zone' }, ...shapes);
    const texts = [];
    if (z.short) {
      z.labels.forEach(([lx, ly], i) => {
        // 작은 조각(둘째 조각이 쐐기 모양인 C1 · C3)과 좁은 G · H 는 이름만 작게, 나머지는 이름 + 구역 번호
        const small = (i > 0 && /^C[13]/.test(z.id)) || z.id === 'G' || z.id === 'H';
        const name = svg('text', { x: lx, y: ly + (small ? 8 : 2), 'text-anchor': 'middle', fill: C.label, 'font-size': small ? 22 : 30, 'font-weight': 700, 'pointer-events': 'none' }, z.short);
        g.append(name);
        texts.push(name);
        if (!small) {
          const code = svg('text', { x: lx, y: ly + 24, 'text-anchor': 'middle', fill: C.label, 'font-size': 19, 'font-weight': 600, 'pointer-events': 'none', opacity: 0.92 }, z.code);
          g.append(code);
          texts.push(code);
        }
      });
    }
    el.append(g);
    zoneTexts.push(...texts);
    zones.set(z.id, { z, g, shape: shapes[0], shapes, text: texts[0] || null, texts });
  }
  el.append(
    center,
    centerText,
    con,
    conText,
    svg('text', { x: F.lx, y: F.ly + 6, 'text-anchor': 'middle', fill: C.floorText, 'font-size': 18, 'font-weight': 700, 'pointer-events': 'none' }, F.label),
    ...TIER_MARKS.map((m) =>
      svg('g', { 'pointer-events': 'none' },
        svg('circle', { cx: m.x, cy: m.y, r: 15, fill: C.mark }),
        svg('text', { x: m.x, y: m.y + 6, 'text-anchor': 'middle', fill: '#ffffff', 'font-size': 16, 'font-weight': 700 }, m.label)),
    ),
  );
  const paint = (on) => {
    for (const p of paintable) {
      if (p.stroke) p.node.setAttribute('stroke', on ? p.color : '#d9d9e0');
      else {
        p.node.setAttribute('fill', on ? p.color : '#ffffff');
        p.node.setAttribute('stroke', on ? 'none' : '#d3d3db');
        p.node.setAttribute('stroke-width', on ? 0 : 1.5);
      }
    }
    for (const t of zoneTexts) t.setAttribute('fill', on ? C.label : '#c2c2cc');
    for (const t of [stageText, centerText, conText]) t.setAttribute('fill', on ? C.label : '#c2c2cc');
  };
  if (outline) paint(false);
  return { el, zones, paint };
}
