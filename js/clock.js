// 시계예요. 화면에 보이는 시각, 오픈 시각 계산, 기다리기를 모두 여기서 해요.
//
// - ?fast=N 이면 시간이 N배 빨리 흘러요(시험용). 이 앱의 모든 ms 는 이 '흉내 시각' 기준이에요.
// - 렉·대기처럼 '시간이 걸리는 일'은 꼭 clock.sleep / after / every(또는 ctx.sleep …)로 기다려요.
//   setTimeout 을 바로 쓰면 ?fast 가 안 먹어서 시험이 느려져요.
// - 사람이 읽는 시간(토스트가 떠 있는 시간 같은 것)은 실제 시간으로 둬도 돼요.

let fast = 1;
let wall0 = Date.now();
let perf0 = performance.now();
const MIN_REAL_TICK = 16; // every() 가 실제로 이보다 자주 돌지는 않아요(ms)

function now() {
  return wall0 + (performance.now() - perf0) * fast;
}

export const clock = {
  /** 지금 배수(?fast). 보통 1. */
  get fast() {
    return fast;
  },

  /** 배수를 바꿔요. 바꾸는 순간에도 시각이 튀지 않아요. (앱이 시작할 때 한 번 불러요) */
  setFast(n) {
    const cur = now();
    fast = Number.isFinite(n) && n > 0 ? n : 1;
    wall0 = cur;
    perf0 = performance.now();
  },

  /** 지금 시각(ms, Date.now() 와 같은 기준. fast=1 이면 기기 시계 그대로). */
  now,

  /** 지금 시각을 t 로 옮겨요. app.js 가 새로고침 뒤 ?fast 시험 판을 이어 갈 때만 써요. */
  jumpTo(t) {
    if (!Number.isFinite(t)) return;
    wall0 = t;
    perf0 = performance.now();
  },

  /** performance.now() 값 → 흉내 시각. */
  fromPerf(p) {
    return wall0 + (p - perf0) * fast;
  },

  /** 이벤트가 실제로 일어난 시각(터치한 순간). 이상하면 지금 시각. */
  eventTime(ev) {
    const p = performance.now();
    const ts = ev && typeof ev.timeStamp === 'number' ? ev.timeStamp : NaN;
    return clock.fromPerf(ts > 0 && ts <= p + 1 && p - ts < 10000 ? ts : p);
  },

  /** 흉내 ms → 실제로 기다릴 ms. */
  toReal(ms) {
    return Math.max(0, ms) / fast;
  },

  /** ms(흉내 시간) 기다려요. signal 이 끊기면(화면이 내려가면) 영영 안 끝나요 → 뒤 코드가 안 돌아요. */
  sleep(ms, signal) {
    return new Promise((resolve) => {
      if (signal && signal.aborted) return;
      const id = setTimeout(resolve, Math.max(0, ms) / fast);
      if (signal) signal.addEventListener('abort', () => clearTimeout(id), { once: true });
    });
  },

  /** ms 뒤에 한 번. 돌려준 함수를 부르면 취소. */
  after(ms, fn) {
    const id = setTimeout(fn, Math.max(0, ms) / fast);
    return () => clearTimeout(id);
  },

  /** ms 마다 계속. 돌려준 함수를 부르면 멈춤. */
  every(ms, fn) {
    const id = setInterval(fn, Math.max(MIN_REAL_TICK, Math.max(0, ms) / fast));
    return () => clearInterval(id);
  },

  // ── 오픈 시각 ─────────────────────────────────────────────

  /** 다음 정각 분(초가 00). lead(ms)보다 적게 남았으면 그다음 분. */
  nextMinute(lead = 15000, from = now()) {
    let t = Math.ceil((from + 1) / 60000) * 60000;
    while (t - from < lead) t += 60000;
    return t;
  },

  /** sec 초 뒤. */
  inSeconds(sec = 10, from = now()) {
    return from + sec * 1000;
  },

  /** 'HH:MM' → 오늘 그 시각(이미 지났으면 내일). 잘못 쓴 글이면 null. */
  atHHMM(hhmm, from = now()) {
    const m = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm || '').trim());
    if (!m) return null;
    const hh = Number(m[1]);
    const mm = Number(m[2]);
    if (hh > 23 || mm > 59) return null;
    const d = new Date(from);
    d.setHours(hh, mm, 0, 0);
    if (d.getTime() <= from) d.setDate(d.getDate() + 1);
    return d.getTime();
  },

  /** 처음 화면에서 고른 오픈 방식 → 오픈 시각(ms).
   *  mode: 'minute'(다음 정각 분) | '10s'(10초 뒤) | 'custom'(hhmm 직접) */
  openAt(mode, hhmm = null, from = now()) {
    if (mode === 'custom') return clock.atHHMM(hhmm, from) ?? clock.nextMinute(15000, from);
    if (mode === 'minute') return clock.nextMinute(15000, from);
    return clock.inSeconds(10, from);
  },

  /** 화면에 보일 시각 조각(기기 지역 시간). */
  parts(ms = now()) {
    const d = new Date(ms);
    return { h: d.getHours(), m: d.getMinutes(), s: d.getSeconds(), ms: d.getMilliseconds() };
  },
};

export default clock;
