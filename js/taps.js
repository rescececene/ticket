// [예매하기] 누름 기록 — 마지막 누름 기준(12-04 사용자: "실제처럼 광클가능하게" · "마지막누름으로").
// 실제 예매처(NOL 등)는 연타하면 마지막 터치로 대기번호를 받아요. 그래서 단추가 켜진 뒤 누름이 처리되기(firedAt)
// 전까지 누른 것 가운데 마지막이 내 반응이에요. 켜지기 전 누름·처리된 뒤 누름은 안 쳐요.

/** 누름 기록 하나를 만들어요.
 *  note(at)                  누른 때(흉내 ms)를 적어요.
 *  counted(openedAt, firedAt) → { at: 칠 누름(마지막), taps: 켜진 뒤 처리 전까지 누른 횟수 } | 없으면 null */
export function createTapLog() {
  const taps = [];
  return {
    note(at) {
      if (Number.isFinite(at)) taps.push(at);
    },
    counted(openedAt, firedAt) {
      let last = null;
      let n = 0;
      for (const at of taps) {
        if (at < openedAt || at > firedAt) continue;
        n++;
        if (last == null || at > last) last = at;
      }
      return last == null ? null : { at: last, taps: n };
    },
  };
}
