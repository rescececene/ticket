// 휴대폰인가(12-04 사용자: "pc일때는 예매불가라고 팝업" · "실제로도 예매 시작 작업안되고").
// 실제 예매는 모바일 앱에서만 돼요. 안드로이드·아이폰·아이패드(맥 글자 + 터치 2점 이상)면 휴대폰으로 쳐요.
// 그 밖(윈도우·맥 데스크톱·리눅스·크롬북)은 PC 예요 — 터치 화면 노트북도 PC. 정보가 없으면 막지 않아요.

/** nav: navigator 모양({ userAgent, maxTouchPoints }). 휴대폰(또는 태블릿)이면 true. */
export function isPhoneLike(nav = typeof navigator !== 'undefined' ? navigator : null) {
  const ua = nav && typeof nav.userAgent === 'string' ? nav.userAgent : '';
  if (!ua) return true;
  if (/Android|iPhone|iPad|iPod/i.test(ua)) return true;
  if (/Macintosh/i.test(ua) && Number(nav.maxTouchPoints) > 1) return true;
  return false;
}
