// 공연 정보예요. 실제 정보만 적어요: 공연 이름·날짜·장소·좌석 배치도·등급(VIP·일반·휠체어)·가격·1인 1매.
// 발표 안 된 것(공연 시간·예매 오픈 일시)은 '미정'이에요. 여기 없는 사실을 화면에 지어내지 않아요.

export const SHOW = Object.freeze({
  title: '2027 아이돌 컨텐츠 갤러리 콘서트 [겨울 : 눈송이] 인 서울',
  name: '아이돌 컨텐츠 갤러리 콘서트',
  artist: '아이돌 컨텐츠 갤러리',
  venue: '올림픽공원 올림픽홀',
  city: '서울',
  time: '미정', // 공연 시간 — 발표 전
  round: '1회', // 회차 줄에 보일 이름(공연 시간이 발표 전이라 시간 대신)
  month: '2027.02', // 날짜 화면 달력 위 글자
  openDate: '미정', // 예매 오픈 일시 — 발표 전(12월 중)
  limit: '1인 1매', // 실제 예매 규칙
  priceNote: '※ 휠체어석 등급별 가격도 일반 좌석과 동일합니다.', // 공식 가격표 아래 글 그대로
  dates: Object.freeze([
    Object.freeze({ id: '0219', ymd: '2027-02-19', label: '2월 19일 (금)', short: '2/19 (금)', day: '금' }),
    Object.freeze({ id: '0220', ymd: '2027-02-20', label: '2월 20일 (토)', short: '2/20 (토)', day: '토' }),
    Object.freeze({ id: '0221', ymd: '2027-02-21', label: '2월 21일 (일)', short: '2/21 (일)', day: '일' }),
  ]),
});

/** 좌석 등급(공식 배치도 범례 그대로). 색은 base.css 의 --grade-vip / --grade-general / --grade-wheel.
 *  휠체어석 가격은 그 자리 등급(일반석) 가격과 같아요. */
export const GRADES = Object.freeze({
  vip: Object.freeze({ id: 'vip', label: 'VIP석', price: 187000, color: 'var(--grade-vip)' }),
  general: Object.freeze({ id: 'general', label: '일반석', price: 143000, color: 'var(--grade-general)' }),
  wheel: Object.freeze({ id: 'wheel', label: '휠체어석', price: 143000, color: 'var(--grade-wheel)' }),
});

/** 처음·결과 화면에만 쓰는 안내 글(해요체). 흐름 화면에는 설명 글을 넣지 않아요(실제 앱처럼). */
export const NOTES = Object.freeze({
  practice: '진짜 예매가 아니라 연습이에요. 결제나 개인정보 입력은 전혀 없어요.',
  unknown: '공연 시간과 예매 오픈 일시는 아직 발표 전이라 미정이에요.',
});

/** 난이도(화면에는 안 보이는 내부 설정). 사람에게 보이는 건 지옥 하나뿐이에요. 숫자는 sim.js 의 PARAMS. */
export const DIFFS = Object.freeze({
  practice: Object.freeze({ id: 'practice', label: '연습', desc: '사람이 적고 렉도 약해요' }),
  real: Object.freeze({ id: 'real', label: '실전', desc: '실제 예매 날처럼 붐비고 렉이 있어요' }),
  hell: Object.freeze({ id: 'hell', label: '지옥', desc: '사람도 렉도 아주 심해요' }),
});

export const DIFF_IDS = Object.freeze(['practice', 'real', 'hell']);

/** 고정 설정(11-26 사용자: "난이도 무조건 지옥 매수 1장 오픈시간은 10초뒤로 고정").
 *  diff: 난이도(시험용 주소 ?diff= 만 바꿀 수 있어요), count: 매수, openDelayMs: [연습 시작] 누른 뒤 오픈까지(흉내 시간). */
export const FIXED = Object.freeze({ diff: 'hell', count: 1, openDelayMs: 10000 });

/** 처음 난이도(= 고정 난이도). */
export const DEFAULT_DIFF = FIXED.diff;

/** 매수 — 1인 1매라 1장뿐이에요. */
export const COUNTS = Object.freeze([1]);

/** '0219' → 날짜 정보(없으면 null). */
export function dateById(id) {
  return SHOW.dates.find((d) => d.id === id) || null;
}
