// 기록 저장이에요. 이 기기 안(localStorage)에만 저장해요.
// 사생활 보호 창처럼 저장이 막혀 있으면 조용히 메모리에만 두고, 앱은 그대로 돌아가요.
//
// 한 판 기록(run) 모양 — 처음 화면(최고 기록)과 결과 화면이 같이 써요:
//   { v: 2, at: 저장한 실제 시각(ms), diff, ok, reason,
//     totalMs: 오픈 → 끝까지,  lateMs: 예매하기 누른 늦음,  rank: 처음 대기 순번,
//     queueMs, dateMs, captchaMs, zoneMs, seatMs, payMs: 화면별 머문 시간,
//     lagMs: 렉으로 잃은 시간 합 = lags 의 ms 합(순위 서버에 보내는 값과 같아요),
//     loadMs: 그중 화면이 넘어갈 때 기다린 시간 합(참고용),
//     lags: { 렉 종류: { ms, n } } (어디서 몇 초 잃었는지 — chaos.labels 로 이름),
//     srv: { work, total } — 순위 서버가 이 판을 저장하고 잰 시간(받았을 때만 · 결과 화면이 적어요). 있으면 이 값을 보여요,
//     captchaWrong, seatTries, seatMissed, count: 1 | 2,
//     date: '0219', zone: 'F1', seats: ['F1-2-5', 'F1-2-6'], seatLabels: ['F1구역 2열 5번', …], adjacent: 2장이 붙은 자리(연석)인가 }
//   v: 1(11-28 전) 판은 lagMs 가 '화면 넘어갈 때 기다린 시간'뿐이었어요 → 지우지 않고, 읽을 때 저장된 lags 로 다시 셈해요
//   (lags 가 없거나 모양이 이상하면 예전 lagMs 그대로).
// 실제 예매 시간 = 전체 − 렉(뺄 수 있는 렉은 전체의 60% · 전체 − 10초까지). 순위 서버와 같은 식이에요.
// 최고 기록 = 성공한 판 가운데 실제 예매 시간이 가장 짧은 판(난이도별 하나, 같으면 먼저 한 판). 읽을 때마다 이 기준으로 다시 골라요.

const PREFIX = 'tp-ticket:';
const memory = new Map();
const MAX_RUNS = 30;
// 새 버전(11-27 좋은 좌석·연타 막기 패치)부터 내 기록을 새로 시작해요 — 예전 버전 기록은 안 읽어요(지우지는 않음)
// 12-04 사용자: "기존 기록 다숨기기해줘" — 실전 모드(광클·보장 없음·성공률 식)부터 내 기록을 새로 시작해요(예전 runs-2·best-2 는 지우지 않고 안 읽어요)
// 12-08 0시 반 사용자: "지금 사이트에서 보이는 기록 초기화해 줘, DB 삭제는 하지 말고" — 순위 서버 BOARD_SINCE 와 함께 내 기록도 새로 시작(runs-3 · best-3 · tally-3 은 지우지 않고 안 읽어요)
const RUNS_KEY = 'runs-4';
const BEST_KEY = 'best-4';
// 12-05 검수: '지금까지 ○번 중 ○번 성공'이 30판에서 멈췄어요(목록은 최근 30판만 둬서) → 난이도별로 따로 세요 { hell: { runs, wins } }.
// 이 칸이 없던 기기는 처음 저장할 때 목록에서 세고 시작해요.
const TALLY_KEY = 'tally-4';

/** { runs, wins } 모양이 맞으면 정수로, 아니면 null. */
function tallyOk(v) {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
  const runs = Number(v.runs);
  const wins = Number(v.wins);
  if (!Number.isInteger(runs) || !Number.isInteger(wins) || runs < 0 || wins < 0 || wins > runs) return null;
  return { runs, wins };
}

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

const WORK_MIN_MS = 10000; // 렉을 빼도 실제 예매 시간은 이보다 짧아지지 않아요(전체가 이보다 길 때)

/** 렉으로 뺄 수 있는 시간(ms): 렉 그대로, 다만 전체의 60% · (전체 − 10초)를 넘지 않아요(0 아래면 0). 순위 서버 lagOff 와 같은 식. */
export function lagOff(totalMs, lagMs) {
  const t = Math.max(0, Math.round(Number(totalMs) || 0));
  const lag = Math.max(0, Math.round(Number(lagMs) || 0));
  return Math.max(0, Math.min(lag, Math.floor((t * 3) / 5), t - WORK_MIN_MS));
}

/** 실제 예매 시간(ms) = 전체 − 뺄 수 있는 렉. 결과 화면·결과 이미지(resultcard.js workMs)도 이 함수를 써요. */
export function workOf(totalMs, lagMs) {
  const t = Math.max(0, Math.round(Number(totalMs) || 0));
  return t - lagOff(t, lagMs);
}

/** 렉 목록 { 종류: { ms, n } } → 잃은 시간 합(ms). 순위 서버에 보내는 값(board.js lagTotal)과 같아요. 목록 모양이 아니면 null. */
export function lagSum(lags) {
  if (!lags || typeof lags !== 'object' || Array.isArray(lags)) return null;
  let sum = 0;
  for (const v of Object.values(lags)) {
    const n = Number(v && v.ms);
    if (Number.isFinite(n) && n > 0) sum += n;
  }
  return Math.round(sum);
}

/** 한 판 기록 → { work: 실제 예매 시간, total: 전체 시간 }(ms) | null(시간을 모르는 판).
 *  순위 서버가 잰 값(srv)이 있으면 그걸(순위 칸과 같은 숫자), 없으면 이 기기에서 잰 전체 − 렉(lags 합으로 다시 셈). */
export function runTimes(r) {
  if (!r || typeof r !== 'object') return null;
  const sv = r.srv;
  if (sv && typeof sv === 'object') {
    const total = Math.round(Number(sv.total));
    const work = Math.round(Number(sv.work));
    if (Number.isFinite(total) && Number.isFinite(work) && total > 0 && work >= 0 && work <= total) return { work, total };
  }
  const total = Number(r.totalMs);
  if (!Number.isFinite(total) || total <= 0) return null;
  let lag = lagSum(r.lags);
  if (lag == null) lag = Number.isFinite(Number(r.lagMs)) ? Math.max(0, Number(r.lagMs)) : 0; // 아주 옛 판: 예전 값 그대로
  return { work: workOf(total, lag), total: Math.round(total) };
}

/** 실제 예매 시간(ms) — 시간을 모르는 판은 Infinity(최고 기록이 될 수 없어요). */
export function runWork(r) {
  const t = runTimes(r);
  return t ? t.work : Infinity;
}

/** a 가 b 보다 좋은 기록인가(성공 · 실제 예매 시간이 더 짧음. 같으면 b 가 앞). */
export function isBetter(a, b) {
  const ta = a && a.ok === true ? runTimes(a) : null;
  if (!ta) return false;
  const tb = b && b.ok === true ? runTimes(b) : null;
  if (!tb) return true;
  return ta.work < tb.work;
}

/** 판 목록에서 세기 → { runs, wins }. diff 를 주면 그 난이도만. */
function countRuns(list, diff = null) {
  const rs = (Array.isArray(list) ? list : []).filter((r) => r && typeof r === 'object' && (!diff || r.diff === diff));
  return { runs: rs.length, wins: rs.filter((r) => r.ok).length };
}

/** 같은 판인가(저장 시각 · 난이도 · 전체 시간이 같으면). */
const sameRun = (a, b) => !!a && !!b && typeof a === 'object' && typeof b === 'object' && a.at === b.at && a.diff === b.diff && a.totalMs === b.totalMs;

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

  /** 난이도별 최고 기록(run) | null. 최고 기록 칸(best-2)과 지난 판들(runs-2) 가운데 실제 예매 시간이 가장 짧은 성공 판을
   *  읽을 때마다 다시 골라요(예전 기준으로 골라 둔 판도 새 기준으로 다시 봐요). */
  best(diff) {
    const all = store.get(BEST_KEY, {});
    let top = all && typeof all === 'object' && !Array.isArray(all) && all[diff] && typeof all[diff] === 'object' ? all[diff] : null;
    if (top && !(top.ok === true && runTimes(top))) top = null;
    const runs = store.runs(diff);
    for (let i = runs.length - 1; i >= 0; i--) if (isBetter(runs[i], top)) top = runs[i]; // 오래된 판부터 — 같으면 먼저 한 판
    return top;
  },

  /** 한 판을 저장해요. → { isBest: 새 최고 기록인가, best: 지금 최고 기록, prev: 전 최고 기록, run: 저장한 판 } */
  saveRun(run) {
    const prev = store.best(run.diff); // 저장 전, 지금 기준으로 다시 고른 최고 기록
    const runs = store.runs();
    // 지금까지 센 판 수(30판 목록 밖까지) — 칸이 없거나 깨졌으면 저장 전 목록에서 세고 이어 가요
    const counts = store.get(TALLY_KEY, {});
    const tallyAll = counts && typeof counts === 'object' && !Array.isArray(counts) ? counts : {};
    const before = tallyOk(tallyAll[run.diff]) || countRuns(runs, run.diff);
    runs.unshift(run);
    store.set(RUNS_KEY, runs.slice(0, MAX_RUNS));
    tallyAll[run.diff] = { runs: before.runs + 1, wins: before.wins + (run.ok ? 1 : 0) };
    store.set(TALLY_KEY, tallyAll);
    const isBest = isBetter(run, prev);
    const top = isBest ? run : prev;
    const all = store.get(BEST_KEY, {});
    const bestAll = all && typeof all === 'object' && !Array.isArray(all) ? all : {};
    // 최고 기록 칸이 지금 기준의 최고 기록과 다르면(새 기록 · 예전 기준으로 골라 뒀던 판) 바꿔 적어요 — 30판 밖으로 밀려나도 남게
    if (top && !sameRun(bestAll[run.diff], top)) {
      bestAll[run.diff] = top;
      store.set(BEST_KEY, bestAll);
    }
    return { isBest, best: top, prev, run };
  },

  /** 순위 서버가 이 판(저장 시각 at · 난이도)을 저장하고 잰 시간을 적어 둬요 — 처음 화면·결과 화면 '내 최고 기록'이 순위 칸과 같은 숫자가 돼요.
   *  → 지금 최고 기록(run) | null. 값이 이상하면 아무것도 안 바꿔요. */
  setServerTime(at, diff, { work, total } = {}) {
    const w = Math.round(Number(work));
    const t = Math.round(Number(total));
    if (!Number.isFinite(w) || !Number.isFinite(t) || t <= 0 || w < 0 || w > t) return store.best(diff);
    const srv = { work: w, total: t };
    const runs = store.runs();
    let hit = false;
    for (const r of runs) {
      if (r && typeof r === 'object' && r.at === at && r.diff === diff) {
        r.srv = srv;
        hit = true;
      }
    }
    if (hit) store.set(RUNS_KEY, runs);
    const all = store.get(BEST_KEY, {});
    const bestAll = all && typeof all === 'object' && !Array.isArray(all) ? all : null;
    if (bestAll && bestAll[diff] && typeof bestAll[diff] === 'object' && bestAll[diff].at === at) {
      bestAll[diff].srv = srv;
      store.set(BEST_KEY, bestAll);
    }
    return store.best(diff);
  },

  /** 한 판 기록 → { work, total } | null (runTimes 와 같아요 — 화면들이 ctx.store.times 로 써요). */
  times(run) {
    return runTimes(run);
  },

  /** 지금까지 몇 판 했고 몇 판 성공했나(이 기기). diff 를 주면 그 난이도만. → { runs, wins }
   *  따로 세는 칸(tally-4)이 있으면 그 값(30판 넘어도 계속 늘어요), 없으면 예전처럼 최근 30판 목록에서 세요. */
  tally(diff = null) {
    const fromList = countRuns(store.runs(), diff);
    const counts = store.get(TALLY_KEY, null);
    if (!counts || typeof counts !== 'object' || Array.isArray(counts)) return fromList;
    let runs = 0;
    let wins = 0;
    let any = false;
    for (const [d, v] of Object.entries(counts)) {
      if (diff && d !== diff) continue;
      const t = tallyOk(v);
      if (!t) continue;
      runs += t.runs;
      wins += t.wins;
      any = true;
    }
    // 목록보다 적게 셀 수는 없어요(다른 창에서 같이 저장했을 때 등)
    return any ? { runs: Math.max(runs, fromList.runs), wins: Math.max(wins, fromList.wins) } : fromList;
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
    const lags = session.lags && typeof session.lags === 'object' && !Array.isArray(session.lags) ? session.lags : {};
    return {
      v: 2,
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
      lagMs: lagSum(lags) || 0, // 렉 합 — 순위 서버에 보내는 값과 같아요
      loadMs: ms(session.lagMs), // 그중 화면 넘어갈 때 기다린 시간
      lags,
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
