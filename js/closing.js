// 진짜 예매 안내 화면(12-10 사용자: "쿠팡플레이로 가라고 화면 바꿀거" · 고른 모양 D1 = 보라 카드 + "20:00까지 남은 시간").
//   켜져 있으면 처음 화면의 [실전 모드 시작] 자리에 보라 안내 카드가 뜨고 실전 모드를 못 시작해요(app.js begin 도 막아요).
//   반응속도 연습은 그대로 돼요(사용자: "반응속도 기록판 보기 대신 반응속도 연습만 가능하게 링크").
//   예매처 이름은 원래 사이트에 안 써요 — 이 안내 카드 글에만 사용자가 정해서 써요(시험 tests/test_requirements.py 가 이 파일만 봐줘요).
//
// 켜고 끄기: CLOSED_FROM(이 시각부터 켜짐 · null = 끔). 남은 시간은 OPEN_AT 까지예요.
// 남은 시간은 폰 시계(Date.now()) 기준이에요 — 서버 시각을 부르면 오래 띄워 둔 화면마다 순위 서버를 불러 하루 한도를 써요.
// 로컬 미리보기는 주소에 ?closed=1 이 있을 때만 켜져요(다른 시험은 그대로 돌게).

// 12-10 18:2x 사용자 "19시부터 띄우자" — 19:30 → 19:00
// 12-10 21:2x 사용자 "서버 다시켜줘" — 다시 열어요: 안내 화면 끔(null). 다시 켜려면 시각을 넣어요.
export const CLOSED_FROM = null;
export const OPEN_AT = Date.parse('2026-12-10T20:00:00+09:00');

const pad = (n) => String(n).padStart(2, '0');

function isLocal(loc) {
  try {
    return /^(localhost|127\.0\.0\.1|\[::1\]|::1)$/i.test(loc.hostname);
  } catch {
    return false;
  }
}

/** 안내 화면이 켜져 있나. */
export function isClosed(now = Date.now(), loc = globalThis.location, from = CLOSED_FROM) {
  if (loc && isLocal(loc)) {
    try {
      return new URLSearchParams(loc.search || '').get('closed') === '1';
    } catch {
      return false;
    }
  }
  return from != null && Number.isFinite(from) && now >= from;
}

/** 켜질 때까지 남은 ms(이미 켜졌거나 꺼 둔 판 · 로컬이면 null) — 띄워 둔 처음 화면을 그 시각에 다시 그려요. */
export function msUntilClosed(now = Date.now(), loc = globalThis.location, from = CLOSED_FROM) {
  if ((loc && isLocal(loc)) || from == null || !Number.isFinite(from) || now >= from) return null;
  return from - now;
}

/** 남은 시간 글: '12:34' · 한 시간 넘으면 '1:02:03' · 다 됐으면 null(초는 올려서 — 0.2초 남아도 '00:01'). */
export function leftText(ms) {
  if (!(ms > 0)) return null;
  const s = Math.ceil(ms / 1000);
  const hh = Math.floor(s / 3600);
  const mm = Math.floor((s % 3600) / 60);
  const ss = s % 60;
  return hh > 0 ? `${hh}:${pad(mm)}:${pad(ss)}` : `${pad(mm)}:${pad(ss)}`;
}

// 12-10 사용자 "20시에 서버 닫는 거까지 예약" · "3번"(사이트를 아예 내림) — 20:00 에 사이트 · 순위 서버가 같이 닫혀요.
//   그 전엔 밑 작은 글로 알려 주고, 20:00 이 되면 반응속도 연습 링크를 숨겨요(새로 열면 주소가 '페이지 없음').
// 12-10 19:06 사용자 "아니다 7시 55분에 종료된다고 써줘" · "실제로도 7시 55분에 꺼줘 서버도" — 20:00 → 19:55
//   (안내 카드의 '20:00까지 남은 시간'은 진짜 예매 시각이라 그대로)
// 12-10 21:2x 사용자 "서버 다시켜줘" — 문 닫기 끔(null).
export const SHUT_AT = null;
export const CLOSED_FOOT = '연습 사이트는 19:55에 문을 닫아요.';
export const SHUT_FOOT = '연습 사이트는 문을 닫았어요.';

/** 문을 닫았나(SHUT_AT 지났나 · null = 안 닫음). */
export function isShut(now = Date.now(), shutAt = SHUT_AT) {
  return shutAt != null && Number.isFinite(shutAt) && now >= shutAt;
}

/** 보라 안내 카드 → { el, tick() } — tick() 이 남은 시간 글을 고쳐요(바뀔 때만). */
export function closingCard(h, now = () => Date.now(), openAt = OPEN_AT) {
  const label = h('span', { class: 'cl-label' }, '20:00까지 남은 시간');
  const num = h('b', { class: 'cl-num', 'data-test': 'closing-left' }, '');
  const el = h(
    'div',
    { class: 'cl-card', 'data-test': 'closing' },
    h('span', { class: 'cl-pill' }, '연습 끝'),
    h('p', { class: 'cl-head' }, '지금 바로', h('br'), h('em', '쿠팡플레이'), '로', h('br'), '가세요'),
    h('p', { class: 'cl-sub' }, '연습한 대로만 하면 돼요.'),
    h('div', { class: 'cl-row' }, label, num),
  );
  let last = '';
  const tick = () => {
    const t = leftText(openAt - now());
    const key = t || 'open';
    if (key === last) return;
    last = key;
    if (t) {
      label.textContent = '20:00까지 남은 시간';
      num.textContent = t;
      el.removeAttribute('data-open');
    } else {
      label.textContent = '20:00 예매';
      num.textContent = '열렸어요!';
      el.setAttribute('data-open', '1');
    }
  };
  tick();
  return { el, tick };
}

// ── 끝 인사 화면(12-11 사용자: "예매사이트 이제 모든 갤러여러분 티켓팅 수고하셨습니다로 대문짝만하게 해줘 그리고 연습링크 다없애고") ──
//   켜져 있으면 처음 화면이 큰 글 한 장뿐이에요 — 실전 모드 · 반응속도 연습 · 기록판 링크가 하나도 없고,
//   주소로 바로 들어와도(?look=1 · 옛 화면의 [다시 하기]) 이 화면으로 와요(app.js go · begin · boot 가 막아요).
//   끄려면 DONE_FROM 을 null 로. 로컬 미리보기는 주소에 ?done=1 이 있을 때만 켜져요(다른 시험은 그대로 돌게).
// 12-14 사용자 "일정 다시 떴다 · 오픈 준비해"(대전 · 광주 · 부산 확정) — 끝 인사 끔(null). 낙서 벽은 처음 화면 작은 링크로 남겨요(home.js view 'wall').
export const DONE_FROM = null;
export const DONE_LINES = Object.freeze(['모든 갤러 여러분', '티켓팅', '수고하셨습니다']);

/** 끝 인사 화면이 켜져 있나. */
export function isDone(now = Date.now(), loc = globalThis.location, from = DONE_FROM) {
  if (loc && isLocal(loc)) {
    try {
      return new URLSearchParams(loc.search || '').get('done') === '1';
    } catch {
      return false;
    }
  }
  return from != null && Number.isFinite(from) && now >= from;
}

// ── 실전 모드 잠금(12-14 사용자 "아직 실전은 막아줘 콘서트 좌석이나 지역별로 안 떴잖아") ──
//   대전 · 광주 · 부산 공연장 · 좌석 배치도가 발표 전이라 실전 모드만 막아요(반응속도 연습 · 기록판 · 낙서 벽은 그대로).
//   처음 화면의 [실전 모드 시작]은 눌리지 않는 회색 단추 + 한 줄 안내, app.js begin 도 막아요(?look=1 · 옛 화면의 [다시 하기]).
//   풀려면 REAL_LOCKED 를 false 로. 로컬 미리보기는 주소에 ?locked=1 이 있을 때만 잠겨요(시험은 그대로 돌게).
export const REAL_LOCKED = true;
export const REAL_LOCKED_TEXT = '공연장 · 좌석이 나오면 열려요';

/** 실전 모드가 잠겨 있나. */
export function isRealLocked(loc = globalThis.location, locked = REAL_LOCKED) {
  if (loc && isLocal(loc)) {
    try {
      return new URLSearchParams(loc.search || '').get('locked') === '1';
    } catch {
      return false;
    }
  }
  return !!locked;
}
