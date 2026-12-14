// 공연 정보예요. 실제 정보만 적어요: 공연 이름·날짜·장소·좌석 배치도·등급(VIP·일반·휠체어)·가격·1인 1매·예매 오픈 일시.
// 발표 안 된 것(공연 시간)은 '미정'이에요. 여기 없는 사실을 화면에 지어내지 않아요.

// ── 판 안에서 보이는 시각(12-04 사용자: "시간도 진짜처럼 12월 10일(목) 오후 8시 인것처럼 해줘") ──
// 오픈 시각(연습 시작 + 10초)이 화면에서는 실제 선예매 오픈 2026-12-10 20:00:00(한국 시간)처럼 보여요.
// 보여 주기만 바꿔요 — 안쪽 계산·순위 서버·새로고침 이어 가기는 실제 시계 그대로예요.
// 결과 이미지·기록의 날짜(resultcard.js · board.js)도 실제 날짜 그대로예요.

// 12-05 사용자 "추천": 12/10 선예매가 끝난 뒤(한국 시간 12월 10일 오후 9시부터)는 12/11 일반 예매 연습이라 '12월 11일(금) 오후 8시'로 보여요.
const SWITCH_TO_GENERAL = Date.UTC(2026, 11, 10, 12, 0, 0); // 2026-12-10 21:00 한국 시간

/** 지금(nowMs, 실제 시계) 연습에 보일 오픈 일시 → { label: 시트 글, date: 유의사항 · 공연 정보 글, kst: 그 시각(ms) }. */
// 12-14 대전 · 광주 · 부산 판: 예매 오픈 일시가 발표 전이라 label 은 ''(시트는 '곧 티켓 예매가 시작됩니다.') · date 는 '추후 공지'.
//   kst 는 보이는 시계의 기준이라 서울 일반 예매 때 값을 그대로 둬요(화면엔 안 보여요). 일정이 나오면 여기만 고쳐요.
export const OPEN_TBA = Object.freeze({ label: '', date: '추후 공지', kst: Date.UTC(2026, 11, 11, 11, 0, 0) });
export function openFor(nowMs) {
  if (OPEN_TBA) return OPEN_TBA;
  return Number(nowMs) >= SWITCH_TO_GENERAL
    ? { label: '12월 11일 오후 8시', date: '12월 11일(금) 오후 8시', kst: Date.UTC(2026, 11, 11, 11, 0, 0) } // 일반 예매
    : { label: '12월 10일 오후 8시', date: '12월 10일(목) 오후 8시', kst: Date.UTC(2026, 11, 10, 11, 0, 0) }; // 팬클럽 선예매
}
const OPEN_NOW = openFor(Date.now());

/** 시트 글·유의사항에 보이는 오픈 일시. kstText(SHOW_OPEN_KST) 와 같아야 해요. */
export const SHOW_OPEN_LABEL = OPEN_NOW.label;

/** 보이는 오픈 = 2026-12-10(또는 12/10 21시 뒤엔 12-11) 20:00:00 한국 시간(= 11:00 UTC), ms. */
export const SHOW_OPEN_KST = OPEN_NOW.kst;

/** 판 안의 시각 t(ms, 연습 시계) → 화면에 보일 시각(ms). 오픈 순간(openAt)이 SHOW_OPEN_KST 가 돼요. */
export function shownTime(t, openAt) {
  return SHOW_OPEN_KST + (Number(t) - Number(openAt));
}

const KST_OFFSET_MS = 9 * 3600 * 1000; // 한국은 서머타임이 없어서 늘 UTC+9 예요
const DOW = '일월화수목금토';

/** 시각(ms) → 한국 시간 조각 { y, mo, d, dow, h, m, s, ms }. 기기 시간대와 상관없어요(뉴욕 폰도 한국 시각). */
export function kstParts(ms) {
  const d = new Date(Number(ms) + KST_OFFSET_MS);
  return {
    y: d.getUTCFullYear(),
    mo: d.getUTCMonth() + 1,
    d: d.getUTCDate(),
    dow: DOW[d.getUTCDay()],
    h: d.getUTCHours(),
    m: d.getUTCMinutes(),
    s: d.getUTCSeconds(),
    ms: d.getUTCMilliseconds(),
  };
}

/** 시각(ms) → 한국 시간 글 "12월 10일 오후 8시"(분·초가 있으면 "오후 8시 1분 5초", 초만 0이면 "오후 8시 1분"). */
export function kstText(ms) {
  const p = kstParts(ms);
  let t = `${p.mo}월 ${p.d}일 ${p.h < 12 ? '오전' : '오후'} ${p.h % 12 === 0 ? 12 : p.h % 12}시`;
  if (p.m || p.s) t += ` ${p.m}분`;
  if (p.s) t += ` ${p.s}초`;
  return t;
}

// ── 공연 이름의 [D-○○](12-14 사용자 "[D-Day] 3월 6일까지 카운팅" → "[D-day]에서 day를 숫자로") ──
//   공연 첫날(FIRST_YMD · 한국 날짜)까지 남은 날을 이름 안에 넣어요: '[D-82] 인 대전' · 당일 '[D-DAY]' · 지난 뒤엔 '[D-Day]'.
//   페이지를 열 때 한 번 정해요(처음 화면으로 돌아오거나 새 판을 받을 때 다시 열리니 날은 그때 맞춰져요).
const FIRST_YMD = '2027-03-06';
const DAY_MS = 24 * 3600 * 1000;
/** 공연 첫날(dates[0] · 한국 날짜)까지 남은 날 글(12-14 사용자 "[D-Day] 3월 6일까지 카운팅"): 'D-82' · 당일 'D-DAY' · 지난 뒤 null.
 *  날짜만 세요(한국 시간 자정 기준 · 기기 시간대와 상관없어요). 다음에 글이 바뀌는 때(ms)는 nextDDayChange. */
export function dDayText(now = Date.now(), first = FIRST_YMD) {
  const [y, mo, d] = String(first.ymd || first).split('-').map(Number);
  const target = Date.UTC(y, mo - 1, d) - KST_OFFSET_MS; // 그날 한국 0시
  const p = kstParts(now);
  const today = Date.UTC(p.y, p.mo - 1, p.d) - KST_OFFSET_MS;
  const days = Math.round((target - today) / DAY_MS);
  if (days < 0) return null;
  return days === 0 ? 'D-DAY' : `D-${days}`;
}

/** 다음 한국 자정(ms) — D-day 글을 그때 다시 그려요. */
export function nextDDayChange(now = Date.now()) {
  const p = kstParts(now);
  return Date.UTC(p.y, p.mo - 1, p.d + 1) - KST_OFFSET_MS;
}

/** 이름에 들어가는 글자: 'D-82' · 'D-DAY' · 지난 뒤 'D-Day' */
export function dName(now = Date.now()) {
  return dDayText(now) || 'D-Day';
}
export const D_NAME = dName();

export const SHOW = Object.freeze({
  // 12-14 사용자 "일정 다시 떴다 · 오픈 준비해": 서울은 매진 · 대전 · 광주 · 부산 확정(일정 · 장소 추후 공지) → 공연 이름을 세 도시로, 날짜는 연습용 임시(3/19~21)
  // 12-14 사용자 "[D-day]를 대전으로 바꿔 주고 나머지 지역은 미정으로" — 대전 2027.03.06(토)~07(일) 대전컨벤션센터(사용자 제공) · 광주 · 부산 미정
  title: `2027 아이돌 컨텐츠 갤러리 콘서트 [${D_NAME}] 인 대전`, // 12-09 사용자 "타이틀에 겨울을 D-Day 로 바꾸자" · 12-14 숫자로(D_NAME)
  // 공연 이름에서 줄이 바뀌면 안 되는 끝부분(title 끝과 같아야 해요). 화면이 그려지면 app.js 가 이 글을 한 덩이(<span class="nobr">)로
  // 묶어서, 줄은 '콘서트' 뒤에서만 바뀌어요(12-05 검수: '[겨울 :' / '눈송이]' · '인' / '서울'처럼 쪼개졌어요).
  // 줄바꿈 안 되는 빈칸(U+00A0)으로는 안 돼요 — 사파리(웹킷)는 keep-all 에서 괄호·쌍점 옆을 줄바꿈 자리로 써서 '[ / 겨울'처럼 쪼개고
  // 다음 줄 맨 앞에 빈칸이 남아요(12-05 시험으로 확인).
  titleKeep: `[${D_NAME}] 인 대전`,
  // 매진 창 아래 작은 한 줄(12-07 사용자: "매진 뜰 때 각 멤버별 말투 특징 가지고 … 콘서트 안 올 거야 같은 문장" ·
  // "멤버 이름은 안 쓰고 말투만" · "부정적인 언어는 쓰면 안 돼 — 무섭노 같은"). 멤버 이름 · 팬덤 이름 · 본명 없이 말투만. 화면마다 하나를 골라요.
  // 12-08 사용자 "매진 때 멤버들 대사 넣을래" → 12-07 에 뽑은 15줄(다섯 멤버의 말투 · 세 줄씩). 화면엔 이름 없이 대사만 보여요.
  soldoutLines: Object.freeze([
    '오늘은 매진입니다. 다음에도 잘 부탁드립니다.',
    '마, 니 우리 안 보고 싶나?',
    '와이리 빨리 팔립니까 표가. 다음엔 기다린데이',
    '너도 아쉽지? 나도! 그니까 다음엔 꼭 와요',
    '콘서트 안 오면 나 삐질 거지롱~ 알았죠?',
    '지금은 전반전이에요. 후반전 가면 무조건 이겨!',
    '벌써 끝났어어엉.. 다음엔 와 줄 거지!!?',
    '괜찮아, 다음엔 더 더 더 빨리 오면 돼!',
    'またねー！ 다음 판에서 꼭 만나자',
    '다음 기회는 그립감이 좋을 거예요. 꼭 잡자구요!',
    '아깝다아!!!!!! 다음 판 기대해 봐요오!!',
    '다음 공연 나랑 같이 볼 사람!',
    '내는 원래 다시 와 주는 사람을 사랑해~',
    '표가 다 나갔다고라고라??? 다음엔 일찍 일루와여',
    '다음에도 많이많이 놀러 와용!!',
  ]),
  name: '아이돌 컨텐츠 갤러리 콘서트',
  artist: '아이돌 컨텐츠 갤러리',
  venue: '대전컨벤션센터', // 12-14 (좌석 배치도는 아직 올림픽홀 — 실전 모드는 잠겨 있어요)
  city: '대전',
  others: '광주 · 부산 미정', // 처음 화면 '다른 지역' 칸(12-14 사용자 "나머지 지역은 미정으로")
  time: '미정', // 공연 시간 — 발표 전
  round: '1회', // 회차 줄에 보일 이름(공연 시간이 발표 전이라 시간 대신)
  month: '2027.03', // 날짜 화면 달력 위 글자
  periodNote: '', // 비면 처음 화면 '공연기간'은 dates 로 만들어요
  openDate: OPEN_NOW.date, // 예매 오픈 일시 — 실제 공지 그대로(12/10 21시 전엔 '12월 10일(목) 오후 8시' 선예매, 뒤엔 '12월 11일(금) 오후 8시' 일반 예매)
  limit: '1인 1매', // 실제 예매 규칙
  priceNote: '※ 휠체어석 등급별 가격도 일반 좌석과 동일합니다.', // 공식 가격표 아래 글 그대로
  dates: Object.freeze([
    // 12-14 대전 공연 이틀(사용자 제공 · 12-14)
    Object.freeze({ id: '0306', ymd: '2027-03-06', label: '3월 6일 (토)', short: '3/6 (토)', day: '토' }),
    Object.freeze({ id: '0307', ymd: '2027-03-07', label: '3월 7일 (일)', short: '3/7 (일)', day: '일' }),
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
  unknown: '공연 시간은 아직 발표 전이라 미정이에요.',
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
