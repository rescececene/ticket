// 기록 저장이에요. 이 기기 안(localStorage)에만 저장해요.
// 사생활 보호 창처럼 저장이 막혀 있으면 조용히 메모리에만 두고, 앱은 그대로 돌아가요.
//
// 한 판 기록(run) 모양 — 처음 화면(최고 기록)과 결과 화면이 같이 써요:
//   { v: 1, at: 저장한 실제 시각(ms), diff, ok, reason,
//     totalMs: 오픈 → 끝까지,  lateMs: 예매하기 누른 늦음,  rank: 처음 대기 순번,
//     queueMs, dateMs, captchaMs, zoneMs, seatMs, payMs: 화면별 머문 시간,
//     lagMs: 화면이 넘어갈 때 렉으로 기다린 시간 합,
//     lags: { 렉 종류: { ms, n } } (어디서 몇 초 잃었는지 — chaos.labels 로 이름),
//     captchaWrong, seatTries, seatMissed, count: 1 | 2,
//     date: '0219', zone: 'F1', seats: ['F1-2-5', 'F1-2-6'], seatLabels: ['F1구역 2열 5번', …], adjacent: 2장이 붙은 자리(연석)인가 }
// 최고 기록 = 성공한 판 가운데 실제 예매 시간(전체 − 렉)이 가장 짧은 판(난이도별 하나). 순위 서버와 같은 기준이에요.

const PREFIX = 'tp-ticket:';
const memory = new Map();
const MAX_RUNS = 30;
// 새 버전(11-27 좋은 좌석·연타 막기 패치)부터 내 기록을 새로 시작해요 — 예전 버전 기록은 안 읽어요(지우지는 않음)
const RUNS_KEY = 'runs-2';
const BEST_KEY = 'best-2';

function readRaw(key) {
  try {
    const v = window.localStorage.getItem(PREFIX + key);
    if (v !== null) return v;
  } catch {
    /* 저장소를 못 써요 → 메모리 */
  }
  return memory.has(key) ? memory.get(key) : null;
}

function writeRaw(key, text) {
  memory.set(key, text);
  try {
    window.localStorage.setItem(PREFIX + key, text);
    return true;
  } catch {
    return false;
  }
}

function removeRaw(key) {
  memory.delete(key);
  try {
    window.localStorage.removeItem(PREFIX + key);
  } catch {
    /* 괜찮아요 */
  }
}

const ms = (v) => (Number.isFinite(v) ? Math.round(v) : 0);

/** a 가 b 보다 좋은 기록인가. */
/** 실제 예매 시간(ms) = 전체 − 렉으로 잃은 시간. 순위 서버·resultcard.js workMs 와 같은 식(렉은 전체의 80% · 전체 − 10초까지만). */
export function runWork(r) {
  const t = Math.max(0, Math.round(Number(r && r.totalMs) || 0));
  const lag = Math.max(0, Math.round(Number(r && r.lagMs) || 0));
  return t - Math.max(0, Math.min(lag, Math.floor((t * 4) / 5), t - 10000));
}

export function isBetter(a, b) {
  if (!a || !a.ok) return false;
  if (!b || !b.ok) return true;
  return runWork(a) < runWork(b);
}

export const store = {
  /** 값 읽기(JSON). 없거나 깨졌으면 fallback. */
  get(key, fallback = null) {
    const raw = readRaw(key);
    if (raw == null) return fallback;
    try {
      return JSON.parse(raw);
    } catch {
      return fallback;
    }
  },

  /** 값 쓰기(JSON). 기기에 저장됐으면 true. */
  set(key, value) {
    try {
      return writeRaw(key, JSON.stringify(value));
    } catch {
      return false;
    }
  },

  remove(key) {
    removeRaw(key);
  },

  /** 처음 화면에서 마지막으로 고른 것: { diff, openMode, hhmm, count }. 처음 온 사람은 지옥·다음 정각 분·1장. */
  prefs() {
    const p = store.get('prefs', {});
    return { diff: 'hell', openMode: 'minute', hhmm: '20:00', count: 1, ...(p && typeof p === 'object' ? p : {}) };
  },

  setPrefs(patch) {
    store.set('prefs', { ...store.prefs(), ...patch });
  },

  /** 지난 판들(새것부터, 최대 30개). diff 를 주면 그 난이도만. */
  runs(diff = null) {
    const all = store.get(RUNS_KEY, []);
    if (!Array.isArray(all)) return [];
    return diff ? all.filter((r) => r && r.diff === diff) : all;
  },

  /** 난이도별 최고 기록(run) | null. */
  best(diff) {
    const b = store.get(BEST_KEY, {});
    return (b && typeof b === 'object' && b[diff]) || null;
  },

  /** 한 판을 저장해요. → { isBest: 새 최고 기록인가, best: 지금 최고 기록, prev: 전 최고 기록 } */
  saveRun(run) {
    const runs = store.runs();
    runs.unshift(run);
    store.set(RUNS_KEY, runs.slice(0, MAX_RUNS));
    const all = store.get(BEST_KEY, {});
    const bestAll = all && typeof all === 'object' ? all : {};
    const prev = bestAll[run.diff] || null;
    const isBest = isBetter(run, prev);
    if (isBest) {
      bestAll[run.diff] = run;
      store.set(BEST_KEY, bestAll);
    }
    return { isBest, best: isBest ? run : prev, prev };
  },

  /** 지금까지 몇 판 했고 몇 판 성공했나(이 기기, 최근 30판 안에서). diff 를 주면 그 난이도만. → { runs, wins } */
  tally(diff = null) {
    const list = store.runs(diff).filter((r) => r && typeof r === 'object');
    return { runs: list.length, wins: list.filter((r) => r.ok).length };
  },

  /** 성공한 판 가운데 가장 좋은 자리를 잡은 판(score(run) 이 큰 것) | null. score: run → 0~1 숫자(결과 화면이 넘겨요). */
  bestSeatRun(diff, score) {
    if (typeof score !== 'function') return null;
    let top = null;
    let topScore = -Infinity;
    for (const r of store.runs(diff)) {
      if (!r || !r.ok || !Array.isArray(r.seats) || !r.seats.length) continue;
      const v = Number(score(r));
      if (Number.isFinite(v) && v > topScore) {
        top = r;
        topScore = v;
      }
    }
    return top;
  },

  /** 세션 → 한 판 기록(run). app.js 가 끝날 때 불러요(seatLabels·adjacent 는 hall 로 만들어 넘겨요). */
  makeRun(session, { seatLabels = [], adjacent = false } = {}) {
    const t = session.time || {};
    const L = session.log || {};
    const o = session.outcome || {};
    return {
      v: 1,
      at: Date.now(),
      diff: session.diff,
      ok: !!o.ok,
      reason: o.reason || '',
      totalMs: ms(o.totalMs),
      lateMs: L.open && Number.isFinite(L.open.lateMs) ? Math.round(L.open.lateMs) : null,
      rank: L.queue && Number.isFinite(L.queue.rank) ? L.queue.rank : null,
      queueMs: ms(t.queue),
      dateMs: ms(t.date),
      captchaMs: ms(t.captcha),
      zoneMs: ms(t.zone),
      seatMs: ms(t.seat),
      payMs: ms(t.pay),
      lagMs: ms(session.lagMs),
      lags: session.lags && typeof session.lags === 'object' ? session.lags : {},
      captchaWrong: (L.captcha && L.captcha.wrong) || 0,
      seatTries: (L.seat && L.seat.tries) || 0,
      seatMissed: (L.seat && L.seat.missed) || 0,
      count: session.count || 1,
      date: session.date || null,
      zone: session.zone || null,
      seats: Array.isArray(session.seats) ? session.seats.slice() : [],
      seatLabels,
      adjacent: !!adjacent,
    };
  },
};

export default store;
