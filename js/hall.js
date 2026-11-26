// 올림픽홀 배치도 데이터예요. 구역 모양·이름·등급은 공식 좌석 배치도(11-26 사용자가 보낸 예매 앱 화면)를 따라 그렸어요.
// 구역별 열·좌석 수는 발표가 없어서 면적 비율로 나눈 흉내예요(합계 약 3,000석). 화면에 '공식 좌석 수'라고 쓰지 않아요.
// 좌석 지도 담당이 그림을 다듬어도 되지만, 아래 '데이터 모양'(필드 이름과 뜻, 좌석 아이디 규칙)은 계약이에요.
//
// 좌표: 공식 배치도 그림(850×760) 좌표 그대로예요 → <svg viewBox="70 14 710 662"> (viewBox() 가 이 글자를 줘요). 위가 무대.
//
// 구역(ZONES 한 칸)
//   id        'B1a'  같은 이름 구역이 두 조각이면 a(무대 쪽)·b, 휠체어석 조각은 w
//   group     'B1'   공식 구역 이름(조각들이 같이 써요)
//   name      '1층 B1구역'   short 'B1'(배치도에 쓰는 글자, 휠체어석은 '')
//   tier      'floor' 플로어 | '1f' 1층 | '2f' 2층 | 'back' 플로어 뒤 C 구역(층 표시 없음)
//   grade     'vip' | 'general' | 'wheel'      price 187000 | 143000 (휠체어석은 일반석과 같아요)
//   pref      0~1 명당 정도(0이 가장 좋아요 → sim 이 먼저 팔아요)
//   rowStart  첫 열 번호. 조각 b 는 a 다음 번호부터 이어져요(예: B1a 1~16열, B1b 17~30열)
//   rows      [열마다 좌석 수]  rows[i] 는 (rowStart + i)열. 1열이 위(무대 쪽)
//   rowY, rowX, dx   좌석 위치: i 번째 열의 n 번 좌석 = (rowX[i] + (n − 1) × dx, rowY[i])  (그림 좌표)
//   poly      [[x, y], …] 구역 테두리   cx, cy: 글자 놓을 자리
//   first, count     SEATS 안에서 이 구역 좌석 범위
//   want      [맨 앞 열 점수, 맨 뒤 열 점수] 명당 점수(1 이 가장 좋아요 → sim 이 먼저 팔아요). 설계서 확인 목록 그대로.
// 좌석(SEATS 한 칸): { id: 'B1b-17-3', zone: 'B1b', row: 17, num: 3, idx, x, y, want }   want: 그 좌석 명당 점수(0~1, 1 이 가장 좋음)
// 좌석 아이디 규칙: '<구역 id>-<열>-<번호>'. 열은 rowStart 부터, 번호는 열마다 왼쪽부터 1, 2, 3 …

import { GRADES } from './show.js';

/** 배치도 SVG 보이는 범위(그림 좌표). */
export const VIEW = Object.freeze({ x: 70, y: 14, w: 710, h: 662 });

/** '<svg viewBox>' 에 넣을 글자. */
export function viewBox() {
  return `${VIEW.x} ${VIEW.y} ${VIEW.w} ${VIEW.h}`;
}

function rect(x, y, w, h) {
  return [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
}
function deepFreeze(o) {
  if (o && typeof o === 'object' && !Object.isFrozen(o)) {
    Object.values(o).forEach(deepFreeze);
    Object.freeze(o);
  }
  return o;
}

// ── 좌석이 아닌 그림(공식 배치도에 있는 것만) ───────────────
/** 무대(맨 위). 공식 그림의 'STAGE'. */
export const STAGE = deepFreeze({ poly: rect(243, 22, 365, 144), cx: 425, cy: 94, label: 'STAGE' });
/** 무대에서 이어지는 둥근 길(돌출 무대). 원 둘레(가운데 반지름 r, 두께 width)로 그려요. 위쪽은 무대에 가려져요. */
export const RUNWAY = deepFreeze({ cx: 425, cy: 191.3, r: 100.6, width: 19.2 });
/** 둥근 길 아래 가운데 둥근 무대. */
export const CENTER_STAGE = deepFreeze({ cx: 425, cy: 302, r: 32.7 });
/** 플로어 바탕(연한 칸). 공식 그림의 'FLOOR' 글자 자리 = lx, ly. */
export const FLOOR_AREA = deepFreeze({ poly: rect(307, 166, 237, 357), radius: 8, label: 'FLOOR', lx: 425, ly: 506 });
/** 콘솔(좌석 아님). */
export const CONSOLE = deepFreeze({ poly: rect(328, 463, 195, 28), cx: 425, cy: 477, label: 'CONSOLE' });
/** 층 표시 동그라미(공식 그림의 2F·1F 그대로). A·E 열은 2층, B·D 열은 1층. 글자(STAGE·FLOOR·CONSOLE·2F·1F)도 공식 그림 그대로예요. */
export const TIER_MARKS = deepFreeze([
  { x: 95.6, y: 213, label: '2F' },
  { x: 220.5, y: 213, label: '1F' },
  { x: 629.5, y: 213, label: '1F' },
  { x: 754.4, y: 213, label: '2F' },
]);
/** 공식 배치도 색(범례 VIP 보라 · 일반 남보라 · 휠체어 민트, 무대·콘솔·플로어 바탕·층 동그라미). 흰 바탕 화면 기준. */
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
const RAW = [
  { id: 'F1', group: 'F1', name: 'F1구역', short: 'F1', tier: 'floor', grade: 'vip', pref: 0, rowStart: 1,
    rows: [11, 11, 11, 10, 10, 9, 9, 8, 2],
    rowY: [191.2, 197.8, 204.4, 210.9, 217.5, 224.1, 230.6, 237.2, 243.8],
    rowX: [355.9, 355.8, 356, 359.7, 360.9, 365.2, 367.1, 372.3, 377.8], dx: 5.7,
    poly: [[350, 185], [419, 185], [419, 244], [395, 245], [380, 248], [375.9, 250], [370.9, 245.3], [366.2, 240.3], [362.1, 234.8], [358.4, 229], [355.3, 222.8], [352.8, 216.5], [350.8, 209.9], [349.4, 203.1], [350, 185]], label: [387, 216] },
  { id: 'F2', group: 'F2', name: 'F2구역', short: 'F2', tier: 'floor', grade: 'vip', pref: 0, rowStart: 1,
    rows: [11, 11, 11, 10, 10, 9, 9, 8, 2],
    rowY: [191.2, 197.8, 204.4, 210.9, 217.5, 224.1, 230.6, 237.2, 243.8],
    rowX: [437, 437.1, 436.9, 438.9, 437.8, 439.1, 437.2, 437.7, 466.4], dx: 5.7,
    poly: [[500, 185], [500.6, 203.1], [499.2, 209.9], [497.2, 216.5], [494.7, 222.8], [491.6, 229], [487.9, 234.8], [483.8, 240.3], [479.1, 245.3], [474.1, 250], [470, 248], [455, 245], [431, 244], [431, 185], [500, 185]], label: [463, 216] },
  { id: 'F3', group: 'F3', name: 'F3구역', short: 'F3', tier: 'floor', grade: 'vip', pref: 0.1, rowStart: 1,
    rows: [2, 4, 6, 6, 6, 7, 8, 9, 10, 12, 14, 14, 14, 14, 14, 14, 14, 14, 14, 14, 14, 10, 10],
    rowY: [299.6, 306.1, 312.7, 319.3, 325.8, 332.4, 339, 345.5, 352.1, 358.7, 365.2, 371.8, 378.3, 384.9, 391.5, 398, 404.6, 411.2, 417.7, 424.3, 430.9, 437.4, 444],
    rowX: [333.9, 333.7, 333.6, 334.7, 335.7, 334.4, 333.6, 333.5, 334.7, 335.6, 335.8, 335.8, 335.8, 335.9, 335.9, 335.9, 335.9, 335.9, 335.9, 335.9, 335.9, 333.8, 333.8], dx: 5.7,
    poly: [[328, 287], [368.6, 310.9], [370.6, 320], [374.1, 328.5], [379, 336.4], [385, 343.5], [392.2, 349.4], [400.1, 354.1], [408.8, 357.4], [417.9, 359.4], [418, 434], [391, 434], [391, 450], [328, 450]], label: [372, 394] },
  { id: 'F4', group: 'F4', name: 'F4구역', short: 'F4', tier: 'floor', grade: 'vip', pref: 0.1, rowStart: 1,
    rows: [2, 4, 6, 6, 6, 7, 8, 9, 10, 12, 14, 14, 14, 14, 14, 14, 14, 14, 14, 14, 14, 10, 10],
    rowY: [299.6, 306.1, 312.7, 319.3, 325.8, 332.4, 339, 345.5, 352.1, 358.7, 365.2, 371.8, 378.3, 384.9, 391.5, 398, 404.6, 411.2, 417.7, 424.3, 430.9, 437.4, 444],
    rowX: [510.4, 499.1, 487.9, 486.8, 485.7, 481.3, 476.4, 470.8, 463.9, 451.6, 439.9, 439.9, 439.9, 439.9, 439.9, 439.9, 439.9, 439.9, 439.9, 439.9, 439.9, 464.8, 464.8], dx: 5.7,
    poly: [[522, 450], [459, 450], [459, 434], [432, 434], [432.1, 359.4], [441.2, 357.4], [449.9, 354.1], [457.8, 349.4], [465, 343.5], [471, 336.4], [475.9, 328.5], [479.4, 320], [481.4, 310.9], [522, 287]], label: [478, 394] },
  { id: 'B1w', group: 'B1', name: '1층 B1구역 휠체어석', short: '', tier: '1f', grade: 'wheel', pref: 0.3, rowStart: 1,
    rows: [2, 2, 2],
    rowY: [245.5, 253.5, 261.5],
    rowX: [265, 265, 265], dx: 6,
    poly: [[259, 232], [285, 257], [285, 275], [251, 241]], label: [268, 253.5] },
  { id: 'B1a', group: 'B1', name: '1층 B1구역', short: 'B1', tier: '1f', grade: 'general', pref: 0.3, rowStart: 1,
    rows: [3, 5, 7, 10, 11, 12, 12, 11, 10, 9, 8, 7, 6, 4, 3, 2],
    rowY: [255.3, 261.8, 268.4, 275, 281.5, 288.1, 294.7, 301.2, 307.8, 314.3, 320.9, 327.5, 334, 340.6, 347.2, 353.7],
    rowX: [244, 238.2, 232.3, 223.6, 219, 213.6, 213.6, 213.7, 213.3, 212.8, 212.4, 212, 211.6, 214, 213.5, 213.1], dx: 5.7,
    poly: [[250, 242], [284, 276], [284, 298], [215, 367], [206, 358], [206, 284]], label: [242, 297.5] },
  { id: 'B1b', group: 'B1', name: '1층 B1구역', short: 'B1', tier: '1f', grade: 'general', pref: 0.3, rowStart: 17,
    rows: [1, 2, 3, 4, 5, 7, 8, 9, 8, 7, 6, 4, 3, 2],
    rowY: [327.8, 334.4, 341, 347.5, 354.1, 360.7, 367.2, 373.8, 380.3, 386.9, 393.5, 400, 406.6, 413.2],
    rowX: [278.1, 272, 265.8, 259.6, 253.4, 244.3, 238.1, 231.9, 237.8, 243.8, 249.9, 258.8, 264.9, 271], dx: 5.7,
    poly: [[284, 314], [284, 419], [275, 427], [223, 374]], label: [261, 377.5] },
  { id: 'B2a', group: 'B2', name: '1층 B2구역', short: 'B2', tier: '1f', grade: 'general', pref: 0.5, rowStart: 1,
    rows: [2, 3, 4, 6, 7, 8, 9, 8, 7, 5, 4, 3, 2, 1],
    rowY: [396.8, 403.4, 410, 416.5, 423.1, 429.7, 436.2, 442.8, 449.3, 455.9, 462.5, 469, 475.6, 482.2],
    rowX: [213.3, 213.7, 214, 211.5, 211.9, 212.3, 212.4, 211.9, 211.4, 213.8, 213.3, 212.8, 212.3, 211.9], dx: 5.7,
    poly: [[215, 383], [267, 436], [206, 496], [206, 392]], label: [231, 438] },
  { id: 'B2b', group: 'B2', name: '1층 B2구역', short: 'B2', tier: '1f', grade: 'general', pref: 0.5, rowStart: 15,
    rows: [2, 3, 4, 6, 7, 8, 9, 10, 9, 7, 5, 3],
    rowY: [456.4, 463, 469.5, 476.1, 482.7, 489.2, 495.8, 502.3, 508.9, 515.5, 522, 528.6],
    rowX: [271.1, 265, 258.8, 249.8, 243.7, 237.6, 231.4, 225.3, 230.7, 237, 242.4, 247.8], dx: 5.7,
    poly: [[275, 443], [284, 452], [284, 513], [253, 542], [215, 503]], label: [255.5, 501.5] },
  { id: 'D1w', group: 'D1', name: '1층 D1구역 휠체어석', short: '', tier: '1f', grade: 'wheel', pref: 0.3, rowStart: 1,
    rows: [2, 2, 2],
    rowY: [245.5, 253.5, 261.5],
    rowX: [579, 579, 579], dx: 6,
    poly: [[599, 241], [565, 275], [565, 257], [591, 232]], label: [582, 253.5] },
  { id: 'D1a', group: 'D1', name: '1층 D1구역', short: 'D1', tier: '1f', grade: 'general', pref: 0.3, rowStart: 1,
    rows: [3, 5, 7, 10, 11, 12, 12, 11, 10, 9, 8, 7, 6, 4, 3, 2],
    rowY: [255.3, 261.8, 268.4, 275, 281.5, 288.1, 294.7, 301.2, 307.8, 314.3, 320.9, 327.5, 334, 340.6, 347.2, 353.7],
    rowX: [594.6, 589, 583.4, 575, 573.9, 573.6, 573.6, 579.2, 585.3, 591.5, 597.6, 603.8, 609.9, 618.9, 625, 631.2], dx: 5.7,
    poly: [[644, 284], [644, 358], [635, 367], [566, 298], [566, 276], [600, 242]], label: [610, 297.5] },
  { id: 'D1b', group: 'D1', name: '1층 D1구역', short: 'D1', tier: '1f', grade: 'general', pref: 0.3, rowStart: 17,
    rows: [1, 2, 3, 4, 5, 7, 8, 9, 8, 7, 6, 4, 3, 2],
    rowY: [327.8, 334.4, 341, 347.5, 354.1, 360.7, 367.2, 373.8, 380.3, 386.9, 393.5, 400, 406.6, 413.2],
    rowX: [571.9, 572.3, 572.8, 573.3, 573.8, 571.4, 571.9, 572.4, 572.3, 571.9, 571.5, 574, 573.7, 573.3], dx: 5.7,
    poly: [[627, 374], [575, 427], [566, 419], [566, 314]], label: [590, 377.5] },
  { id: 'D2a', group: 'D2', name: '1층 D2구역', short: 'D2', tier: '1f', grade: 'general', pref: 0.5, rowStart: 1,
    rows: [2, 3, 4, 6, 7, 8, 9, 8, 7, 5, 4, 3, 2, 1],
    rowY: [396.8, 403.4, 410, 416.5, 423.1, 429.7, 436.2, 442.8, 449.3, 455.9, 462.5, 469, 475.6, 482.2],
    rowX: [631, 624.9, 618.8, 609.9, 603.8, 597.8, 591.9, 598.1, 604.3, 613.4, 619.6, 625.8, 632, 638.1], dx: 5.7,
    poly: [[644, 392], [644, 496], [583, 436], [635, 383]], label: [619, 438] },
  { id: 'D2b', group: 'D2', name: '1층 D2구역', short: 'D2', tier: '1f', grade: 'general', pref: 0.5, rowStart: 15,
    rows: [2, 3, 4, 6, 7, 8, 9, 10, 9, 7, 5, 3],
    rowY: [456.4, 463, 469.5, 476.1, 482.7, 489.2, 495.8, 502.3, 508.9, 515.5, 522, 528.6],
    rowX: [573.2, 573.6, 574, 571.6, 572, 572.5, 572.9, 573.3, 573.7, 578.7, 584.7, 590.8], dx: 5.7,
    poly: [[635, 503], [597, 542], [566, 513], [566, 452], [575, 443]], label: [595, 501.5] },
  { id: 'C1a', group: 'C1', name: 'C1구역', short: 'C1', tier: 'back', grade: 'general', pref: 0.5, rowStart: 1,
    rows: [10, 11, 12, 13, 12, 11],
    rowY: [549.4, 555.9, 562.5, 569.1, 575.6, 582.2],
    rowX: [302.1, 295.9, 289.6, 283.4, 289.6, 295.7], dx: 5.7,
    poly: [[306, 537], [313, 544], [360, 544], [360, 588], [292, 588], [273, 569]], label: [325, 567.5] },
  { id: 'C1b', group: 'C1', name: 'C1구역', short: 'C1', tier: 'back', grade: 'general', pref: 0.7, rowStart: 7,
    rows: [2, 4, 20, 21, 20, 19, 17, 16, 15, 14, 13],
    rowY: [592.5, 599, 605.6, 612.2, 618.7, 625.3, 631.8, 638.4, 645, 651.5, 658.1],
    rowX: [258.7, 252.7, 244.7, 239.6, 245.6, 251.6, 260.5, 266.5, 272.5, 278.5, 284.5], dx: 5.7,
    poly: [[262, 580], [280, 599], [360, 599], [360, 664], [281, 664], [230, 611]], label: [325, 626] },
  { id: 'C2a', group: 'C2', name: 'C2구역', short: 'C2', tier: 'back', grade: 'general', pref: 0.4, rowStart: 1,
    rows: [16, 16, 16, 16, 16],
    rowY: [552.9, 559.4, 566, 572.6, 579.1],
    rowX: [382.2, 382.2, 382.2, 382.2, 382.2], dx: 5.7,
    poly: [[374, 544], [476, 544], [476, 588], [374, 588]], label: [425, 567.5] },
  { id: 'C2b', group: 'C2', name: 'C2구역', short: 'C2', tier: 'back', grade: 'general', pref: 0.6, rowStart: 6,
    rows: [16, 16, 16, 16, 16, 16, 16],
    rowY: [606.3, 612.9, 619.4, 626, 632.6, 639.1, 645.7],
    rowX: [382.2, 382.2, 382.2, 382.2, 382.2, 382.2, 382.2], dx: 5.7,
    poly: [[374, 599], [476, 599], [476, 653], [374, 653]], label: [425, 626] },
  { id: 'C3a', group: 'C3', name: 'C3구역', short: 'C3', tier: 'back', grade: 'general', pref: 0.5, rowStart: 1,
    rows: [10, 11, 12, 13, 12, 11],
    rowY: [549.4, 555.9, 562.5, 569.1, 575.6, 582.2],
    rowX: [496.5, 497, 497.6, 498.1, 497.6, 497.2], dx: 5.7,
    poly: [[577, 569], [558, 588], [490, 588], [490, 544], [537, 544], [544, 537]], label: [523, 567.5] },
  { id: 'C3b', group: 'C3', name: 'C3구역', short: 'C3', tier: 'back', grade: 'general', pref: 0.7, rowStart: 7,
    rows: [2, 4, 20, 21, 20, 19, 17, 16, 15, 14, 13],
    rowY: [592.5, 599, 605.6, 612.2, 618.7, 625.3, 631.8, 638.4, 645, 651.5, 658.1],
    rowX: [585.6, 580.1, 496.8, 496.2, 495.9, 495.6, 498.2, 497.9, 497.6, 497.3, 497], dx: 5.7,
    poly: [[620, 611], [569, 664], [490, 664], [490, 599], [570, 599], [588, 580]], label: [523, 626] },
  { id: 'A2', group: 'A2', name: '2층 A2구역', short: 'A2', tier: '2f', grade: 'general', pref: 0.6, rowStart: 1,
    rows: [17, 17, 17, 17, 17, 17, 17, 17, 17, 17],
    rowY: [255, 261.5, 268.1, 274.7, 281.2, 287.8, 294.3, 300.9, 307.5, 314],
    rowX: [86.8, 86.8, 86.8, 86.8, 86.8, 86.8, 86.8, 86.8, 86.8, 86.8], dx: 5.7,
    poly: [[81, 248], [184, 248], [184, 321], [81, 321]], label: [132.5, 286] },
  { id: 'A3', group: 'A3', name: '2층 A3구역', short: 'A3', tier: '2f', grade: 'general', pref: 0.7, rowStart: 1,
    rows: [17, 17, 17, 17, 17, 17, 17, 17, 17, 17],
    rowY: [339, 345.5, 352.1, 358.7, 365.2, 371.8, 378.3, 384.9, 391.5, 398],
    rowX: [86.8, 86.8, 86.8, 86.8, 86.8, 86.8, 86.8, 86.8, 86.8, 86.8], dx: 5.7,
    poly: [[81, 332], [184, 332], [184, 405], [81, 405]], label: [132.5, 370] },
  { id: 'A4', group: 'A4', name: '2층 A4구역', short: 'A4', tier: '2f', grade: 'general', pref: 0.7, rowStart: 1,
    rows: [17, 17, 17, 17, 17, 17, 16, 15, 14, 12, 11],
    rowY: [422.7, 429.2, 435.8, 442.4, 448.9, 455.5, 462.1, 468.6, 475.2, 481.8, 488.3],
    rowX: [86.8, 86.8, 86.8, 86.8, 86.8, 86.8, 91.5, 97.9, 104.4, 113.6, 120.1], dx: 5.7,
    poly: [[81, 416], [184, 416], [184, 495], [118, 495], [81, 461]], label: [132.5, 456.5] },
  { id: 'E2', group: 'E2', name: '2층 E2구역', short: 'E2', tier: '2f', grade: 'general', pref: 0.6, rowStart: 1,
    rows: [17, 17, 17, 17, 17, 17, 17, 17, 17, 17],
    rowY: [255, 261.5, 268.1, 274.7, 281.2, 287.8, 294.3, 300.9, 307.5, 314],
    rowX: [671.8, 671.8, 671.8, 671.8, 671.8, 671.8, 671.8, 671.8, 671.8, 671.8], dx: 5.7,
    poly: [[769, 321], [666, 321], [666, 248], [769, 248]], label: [715, 286] },
  { id: 'E3', group: 'E3', name: '2층 E3구역', short: 'E3', tier: '2f', grade: 'general', pref: 0.7, rowStart: 1,
    rows: [17, 17, 17, 17, 17, 17, 17, 17, 17, 17],
    rowY: [339, 345.5, 352.1, 358.7, 365.2, 371.8, 378.3, 384.9, 391.5, 398],
    rowX: [671.8, 671.8, 671.8, 671.8, 671.8, 671.8, 671.8, 671.8, 671.8, 671.8], dx: 5.7,
    poly: [[769, 405], [666, 405], [666, 332], [769, 332]], label: [715, 369.5] },
  { id: 'E4', group: 'E4', name: '2층 E4구역', short: 'E4', tier: '2f', grade: 'general', pref: 0.7, rowStart: 1,
    rows: [17, 17, 17, 17, 17, 17, 16, 15, 14, 12, 11],
    rowY: [422.7, 429.2, 435.8, 442.4, 448.9, 455.5, 462.1, 468.6, 475.2, 481.8, 488.3],
    rowX: [671.8, 671.8, 671.8, 671.8, 671.8, 671.8, 672.8, 672.1, 671.4, 673.5, 672.8], dx: 5.7,
    poly: [[769, 461], [732, 495], [666, 495], [666, 416], [769, 416]], label: [715.5, 456.5] },
];

/** 명당 점수(1 이 가장 좋아요): 조각마다 [맨 앞 열, 맨 뒤 열]. 설계서 확인 목록 그대로예요.
 *  F1·F2 1.00→0.94, F3·F4 0.92→0.66, B1·D1 0.74→0.64, C2 앞줄 0.62→0.57, B2·D2·C1·C3 앞줄 0.56→0.46,
 *  2층·C 뒷줄 0.45→0.30(무대에 가까운 A2·E2 가 앞), 휠체어 0.20.
 *  같은 이름의 조각끼리 점수 범위가 같으면(B1a·B1b 처럼) 이름 전체 열(1~30열)에 걸쳐 나눠요. */
const WANT = {
  F1: [1.0, 0.94], F2: [1.0, 0.94],
  F3: [0.92, 0.66], F4: [0.92, 0.66],
  B1a: [0.74, 0.64], B1b: [0.74, 0.64], D1a: [0.74, 0.64], D1b: [0.74, 0.64],
  C2a: [0.62, 0.57],
  B2a: [0.56, 0.46], B2b: [0.56, 0.46], D2a: [0.56, 0.46], D2b: [0.56, 0.46], C1a: [0.56, 0.46], C3a: [0.56, 0.46],
  C2b: [0.45, 0.38], A2: [0.45, 0.4], E2: [0.45, 0.4],
  A3: [0.4, 0.35], E3: [0.4, 0.35], C1b: [0.42, 0.3], C3b: [0.42, 0.3],
  A4: [0.35, 0.3], E4: [0.35, 0.3],
  B1w: [0.2, 0.2], D1w: [0.2, 0.2],
};

/** 좌석 지도(격자)에서 세로 통로가 지나는 자리: 이름 → [왼쪽부터 몇 칸 뒤] */
const AISLES = { F3: [7], F4: [7], C2: [8] };

function wantSpan(z) {
  // 점수 범위가 같은 같은 이름 조각들의 첫 열~끝 열
  const w = WANT[z.id];
  let lo = z.rowStart;
  let hi = z.rowStart + z.rows.length - 1;
  for (const o of RAW) {
    if (o.group !== z.group || o.grade !== z.grade) continue;
    const v = WANT[o.id];
    if (!v || v[0] !== w[0] || v[1] !== w[1]) continue;
    lo = Math.min(lo, o.rowStart);
    hi = Math.max(hi, o.rowStart + o.rows.length - 1);
  }
  return [lo, hi];
}

const seats = [];
const zones = RAW.map((z) => {
  const first = seats.length;
  const w = WANT[z.id] || [0.3, 0.3];
  const [lo, hi] = wantSpan(z);
  z.rows.forEach((count, i) => {
    const row = z.rowStart + i;
    const rowPart = hi > lo ? (row - lo) / (hi - lo) : 0; // 앞 열 0 ~ 뒤 열 1
    const mid = (count + 1) / 2;
    for (let n = 1; n <= count; n++) {
      const x = Math.round((z.rowX[i] + (n - 1) * z.dx) * 10) / 10;
      const side = count > 1 ? Math.abs(n - mid) / (mid - 1 || 1) : 0; // 가운데 0 ~ 끝 1
      const want = Math.round((w[0] - (w[0] - w[1]) * rowPart - 0.01 * side) * 1000) / 1000;
      seats.push({ id: `${z.id}-${row}-${n}`, zone: z.id, row, num: n, idx: seats.length, x, y: z.rowY[i], want });
    }
  });
  const price = GRADES[z.grade === 'wheel' ? 'general' : z.grade].price;
  return { ...z, want: w, price, cx: z.label[0], cy: z.label[1], first, count: seats.length - first };
});

/** 모든 구역(플로어 → 1층 왼쪽 → 1층 오른쪽 → C → 2층). */
export const ZONES = deepFreeze(zones);
/** 모든 좌석(구역 순서대로, 구역 안에서는 앞 열 왼쪽부터). */
export const SEATS = deepFreeze(seats);
/** 하루치 전체 좌석 수. */
export const TOTAL_SEATS = SEATS.length;
/** 공식 구역 이름 목록(배치도 순서): ['F1', 'F2', 'F3', 'F4', 'B1', …] */
export const GROUPS = Object.freeze([...new Set(ZONES.map((z) => z.group))]);

const zoneMap = new Map(ZONES.map((z) => [z.id, z]));
const seatMap = new Map(SEATS.map((s) => [s.id, s.idx]));

/** 'B1a' → 구역(없으면 null). */
export function zoneById(id) {
  return zoneMap.get(id) || null;
}

/** 'B1' → 그 이름의 조각들(휠체어석 조각 포함). */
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

/** 'B1b-17-3' → { zone: 'B1b', row: 17, num: 3 } (틀린 모양이면 null). */
export function parseSeatId(id) {
  const m = /^([A-Z][A-Za-z0-9]*)-(\d+)-(\d+)$/.exec(String(id || ''));
  return m ? { zone: m[1], row: Number(m[2]), num: Number(m[3]) } : null;
}

/** 'B1b-17-3' → '1층 B1구역 17열 3번'. */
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
  return !!p && !!q && p.zone === q.zone && p.row === q.row && Math.abs(p.num - q.num) === 1;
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

/** 좌석 지도에 같이 보여 줄 조각들: 같은 이름(group)의 조각들(휠체어석 빼고). 휠체어석 조각이면 그 조각만. */
export function mapPieces(zoneId) {
  const z = zoneById(zoneId);
  if (!z) return [];
  if (z.grade === 'wheel') return [z];
  return ZONES.filter((p) => p.group === z.group && p.grade !== 'wheel');
}

/** 등급 → 그 등급 구역 이름 목록(배치도 순서). 'general' 엔 휠체어석이 안 들어가요. */
export function groupsOfGrade(grade) {
  return [...new Set(ZONES.filter((z) => z.grade === grade).map((z) => z.group))];
}

/** 좌석 지도(격자) 모양. 배치도의 좌석 위치(x)를 칸 번호로 바꿔서, 줄마다 들쭉날쭉한 모양이 배치도와 같게 해요.
 *  → { group, wheel, cols, aisles: [칸 경계…], rows: [{ zone, row, gap(앞 조각과 사이 통로), seats: [{ id, num, col }] }] } */
export function seatGrid(zoneId) {
  const pieces = mapPieces(zoneId);
  if (!pieces.length) return null;
  const dx = pieces[0].dx;
  let minX = Infinity;
  for (const p of pieces) for (let k = 0; k < p.count; k++) minX = Math.min(minX, SEATS[p.first + k].x);
  const rows = [];
  let cols = 0;
  pieces.forEach((p, pi) => {
    let k = p.first;
    p.rows.forEach((count, i) => {
      const out = [];
      for (let n = 1; n <= count; n++, k++) {
        const s = SEATS[k];
        const col = Math.max(0, Math.round((s.x - minX) / dx));
        cols = Math.max(cols, col + 1);
        out.push({ id: s.id, num: s.num, col });
      }
      rows.push({ zone: p.id, row: p.rowStart + i, gap: pi > 0 && i === 0, seats: out });
    });
  });
  const z = zoneById(zoneId);
  return { group: z.group, wheel: z.grade === 'wheel', cols, aisles: z.grade === 'wheel' ? [] : (AISLES[z.group] || []).slice(), rows };
}

/** 공식 배치도를 SVG 로 그려요(구역 고르기 화면·공연 상세 가격 정보 탭이 같이 써요).
 *  svg: 요소 만드는 함수(ui.svg). → { el: <svg>, zones: Map(조각 id → { z, g, shape, text }), paint(on) }
 *  구역마다 <g data-test="zone" data-zone="B1a"> 하나(누를 수 있게 role=button). 색은 CSS 변수 없이 공식 색을 바로 칠해요.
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
  const ring = svg('circle', { cx: RUNWAY.cx, cy: RUNWAY.cy, r: RUNWAY.r, fill: 'none', 'stroke-width': RUNWAY.width });
  paintable.push({ node: ring, color: C.stage, stroke: true });
  ring.setAttribute('stroke', C.stage);
  const stage = svg('polygon', { points: pointsAttr(STAGE.poly) });
  fillOf(stage, C.stage);
  const center = svg('circle', { cx: CENTER_STAGE.cx, cy: CENTER_STAGE.cy, r: CENTER_STAGE.r });
  fillOf(center, C.stage);
  const con = svg('polygon', { points: pointsAttr(CONSOLE.poly) });
  fillOf(con, C.console);
  const stageText = svg('text', { x: STAGE.cx, y: STAGE.cy + 13, 'text-anchor': 'middle', fill: C.label, 'font-size': 38, 'font-weight': 800, 'pointer-events': 'none' }, STAGE.label);
  const conText = svg('text', { x: CONSOLE.cx, y: CONSOLE.cy + 6, 'text-anchor': 'middle', fill: C.label, 'font-size': 16, 'font-weight': 700, 'pointer-events': 'none' }, CONSOLE.label);
  el.append(
    floor,
    ring,
    stage,
    stageText,
    center,
  );
  const zones = new Map();
  for (const z of ZONES) {
    const shape = svg('polygon', { points: pointsAttr(z.poly) });
    fillOf(shape, C[z.grade]);
    const g = svg('g', { 'data-test': 'zone', 'data-zone': z.id, 'data-grade': z.grade, role: 'button', tabindex: '0', 'aria-label': z.name, class: 'hall-zone' }, shape);
    let text = null;
    if (z.short) {
      text = svg('text', { x: z.cx, y: z.cy + 8, 'text-anchor': 'middle', fill: C.label, 'font-size': 23, 'font-weight': 700, 'pointer-events': 'none' }, z.short);
      g.append(text);
    }
    el.append(g);
    zones.set(z.id, { z, g, shape, text });
  }
  el.append(
    con,
    conText,
    svg('text', { x: F.lx, y: F.ly + 5, 'text-anchor': 'middle', fill: C.floorText, 'font-size': 13, 'font-weight': 700, 'pointer-events': 'none' }, F.label),
    ...TIER_MARKS.map((m) =>
      svg('g', { 'pointer-events': 'none' },
        svg('circle', { cx: m.x, cy: m.y, r: 12.5, fill: C.mark }),
        svg('text', { x: m.x, y: m.y + 5, 'text-anchor': 'middle', fill: '#ffffff', 'font-size': 13, 'font-weight': 700 }, m.label)),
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
    for (const { text } of zones.values()) if (text) text.setAttribute('fill', on ? C.label : '#c2c2cc');
    for (const t of [stageText, conText]) t.setAttribute('fill', on ? C.label : '#c2c2cc');
  };
  if (outline) paint(false);
  return { el, zones, paint };
}
