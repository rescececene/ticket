// 통신 왕복 재기(12-04 사용자: "네트워크 지연 이런거 다 고려할수있나" · "lte, wifi 속도").
// 공연 상세(오픈 전 카운트다운)에서 순위 서버 GET /ping(204 · 저장소 안 씀)을 몇 번 차례로 불러 이 폰의 실제 왕복 시간을 재요.
// 대기 순번용 늦음의 '통신'(편도 = 왕복 ÷ 2)으로 써요 — js/screens/open.js.
//
// 쓰는 법
//   probeNet({ url, count = 3, timeoutMs = 1500, fetchImpl = fetch, now = () => performance.now(), signal })
//     → Promise<편도 ms | null>. 예외를 던지지 않아요.
//     한 번씩 차례로 불러요(주소 끝에 t=0,1,2… 를 붙여 캐시를 피해요). timeoutMs(실제 ms) 안에 답이 없으면 끊고 실패로 쳐요.
//     답이 오기만 하면(404 같은 상태여도) 왕복은 잰 거예요(서버는 204 를 줘요). CORS 로 막히거나 통신 오류면 실패예요.
//     편도 = 성공한 왕복들의 가운데 값(짝수 개면 가운데 둘의 평균) ÷ 2 를 반올림, 0~600 으로 잘라요. 다 실패면 null.
//     첫 요청은 연결을 새로 맺느라(DNS·TLS) 느린데, 가운데 값이라 한 번 튄 건 거의 안 타요.
//     signal(골라 쓰기): 끊기면(화면이 내려감) 거기서 멈추고 그때까지 잰 것으로 답해요.
//   pingUrl(location) → 잴 주소 | ''(안 재요)
//     순위 기록을 보내는 판에서만 재요. js/board.js 의 resolveApi · resolveRecord 와 같은 규칙이에요 — board.js 는 처음 화면이
//     늦게 불러오는 큰 모듈이라 공연 상세가 끌어오지 않게 규칙만 여기 작게 따로 뒀어요. 한쪽을 바꾸면 다른 쪽도 같이 바꿔요
//     (tests/netprobe.test.mjs 가 둘을 견줘요). 로컬 미리보기는 ?api= 가 없으면 '' 라서 바깥 요청이 없어요.
//
//   readNetCache(storage, nowMs) / writeNetCache(ms, storage, nowMs)
//     잰 값을 이 탭(sessionStorage 'tp-net')에 10분(NET_CACHE_MS) 동안 두고 다시 써요 — 연달아 여러 판 하면 처음 한 번만 재요.
//     (12-04 사용자: "db사용률 개선했잖아 지금어때?" → 순위 서버 요청 수를 아끼려고 3번만 재고 10분 재사용.) 저장소가 안 되면 그냥 다시 재요.
//
// 지키는 것: 쿠키·보낸 페이지 주소(referrer)는 보내지 않아요(board.js 와 같아요).

const DEFAULT_API = 'https://ticket-board.get943.workers.dev'; // board.js 의 DEFAULT_API 와 같아요
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]', '::1']);
const PING_PATH = '/ping';
const MAX_ONE_WAY_MS = 600; // 편도 최대(아주 느린 통신도 여기까지만 쳐요)
const DEFAULT_TIMEOUT_MS = 1500;
const DEFAULT_COUNT = 3; // 12-04: 5 → 3(서버 요청 아끼기)
export const NET_CACHE_MS = 10 * 60 * 1000; // 잰 값을 다시 쓰는 시간(10분)
const NET_CACHE_KEY = 'tp-net';

/** 10분 안에 잰 값이 있으면 그 편도(ms), 없거나 이상하면 null. 예외를 던지지 않아요. */
export function readNetCache(storage = typeof sessionStorage !== 'undefined' ? sessionStorage : null, nowMs = Date.now()) {
  try {
    const raw = storage && storage.getItem(NET_CACHE_KEY);
    if (!raw) return null;
    const v = JSON.parse(raw);
    const ms = Number(v && v.ms);
    const at = Number(v && v.at);
    if (!Number.isFinite(ms) || ms < 0 || ms > MAX_ONE_WAY_MS || !Number.isFinite(at)) return null;
    if (nowMs - at < 0 || nowMs - at > NET_CACHE_MS) return null;
    return Math.round(ms);
  } catch {
    return null;
  }
}

/** 잰 편도(ms)를 적어 둬요(10분 재사용). 저장소가 안 돼도 조용히 넘어가요. */
export function writeNetCache(ms, storage = typeof sessionStorage !== 'undefined' ? sessionStorage : null, nowMs = Date.now()) {
  try {
    if (storage && Number.isFinite(ms)) storage.setItem(NET_CACHE_KEY, JSON.stringify({ ms: Math.round(ms), at: nowMs }));
  } catch {
    /* 저장이 안 돼도 괜찮아요 — 다음 판에 다시 재요 */
  }
}

// ── 잴 주소(board.js 와 같은 규칙) ─────────────────────────────
const isLocal = (loc) => LOCAL_HOSTS.has(String((loc && loc.hostname) || '').toLowerCase());

function paramsOf(loc) {
  try {
    return new URLSearchParams((loc && loc.search) || '');
  } catch {
    return new URLSearchParams('');
  }
}

/** 순위 서버 주소 | ''(꺼짐) — board.js resolveApi 와 같아요. */
function apiOf(loc) {
  if (!isLocal(loc)) return DEFAULT_API;
  const raw = paramsOf(loc).get('api');
  if (raw == null) return '';
  const v = raw.trim();
  if (/^prod$/i.test(v)) return DEFAULT_API;
  try {
    const u = new URL(v);
    if ((u.protocol === 'http:' || u.protocol === 'https:') && !u.username && !u.password) {
      return `${u.origin}${u.pathname}`.replace(/\/+$/, '');
    }
  } catch {
    /* 틀린 주소 → 꺼짐 */
  }
  return '';
}

/** 시험용 주소 값(?fast · ?chaos=0 · ?test · ?screen · ?seed · ?diff)이 붙었나 — board.js hasTestParams 와 같아요. */
function hasTestParams(loc) {
  const q = paramsOf(loc);
  if (q.get('chaos') === '0') return true;
  if (q.has('fast') && q.get('fast') !== '1') return true;
  return ['test', 'screen', 'seed', 'diff'].some((k) => q.has(k));
}

/** 잴 주소: 이 페이지가 순위 기록을 보내면(board.js resolveRecord) 그 서버의 /ping, 아니면 ''. */
export function pingUrl(loc) {
  try {
    const api = apiOf(loc);
    if (!api) return '';
    if (!isLocal(loc) && hasTestParams(loc)) return '';
    return `${api}${PING_PATH}`;
  } catch {
    return '';
  }
}

// ── 재기 ─────────────────────────────────────────────────────
const GAVE_UP = Symbol('gave-up');
const TIMED_OUT = Symbol('timed out'); // 시간 초과(신호로 끊긴 것과 구별)

function median(list) {
  const a = list.slice().sort((x, y) => x - y);
  const m = Math.floor(a.length / 2);
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
}

/** 한 번 불러요 → 왕복 ms | null(통신 오류 · 시간 초과 · 끊김) */
async function once(target, timeoutMs, fetchImpl, now, signal) {
  let ac = null;
  try {
    ac = typeof AbortController === 'function' ? new AbortController() : null;
  } catch {
    ac = null;
  }
  const init = { cache: 'no-store', mode: 'cors', credentials: 'omit', referrerPolicy: 'no-referrer' };
  if (ac) init.signal = ac.signal;
  let timer = 0;
  let unlisten = null;
  // 시간 초과(또는 화면이 내려감)면 요청을 끊고 실패로 쳐요. 끊어도 안 멈추는 요청이 있어도 기다리지 않아요.
  let timedOut = false;
  const giveUp = new Promise((resolve) => {
    const quit = () => {
      try {
        if (ac) ac.abort();
      } catch {
        /* 괜찮아요 */
      }
      resolve(GAVE_UP);
    };
    timer = setTimeout(() => {
      timedOut = true;
      quit();
    }, timeoutMs);
    if (signal && typeof signal.addEventListener === 'function') {
      signal.addEventListener('abort', quit, { once: true });
      unlisten = () => signal.removeEventListener('abort', quit);
    }
  });
  try {
    const t0 = now();
    let req;
    try {
      req = Promise.resolve(fetchImpl(target, init));
    } catch (err) {
      req = Promise.reject(err);
    }
    req.catch(() => {}); // 끊은 뒤 늦게 온 거절이 '처리 안 된 거절'이 되지 않게
    const res = await Promise.race([req, giveUp]);
    if (res === GAVE_UP) return timedOut ? TIMED_OUT : null;
    const rtt = now() - t0;
    try {
      // 본문은 안 읽어요(204 는 본문이 없어요). 다른 답이면 본문을 버려 연결을 바로 돌려줘요.
      const body = res && res.body;
      if (body && typeof body.cancel === 'function') body.cancel().catch(() => {});
    } catch {
      /* 괜찮아요 */
    }
    return Number.isFinite(rtt) ? Math.max(0, rtt) : null;
  } catch {
    return null; // 통신 오류 · CORS 막힘 · 끊김
  } finally {
    clearTimeout(timer);
    if (unlisten) unlisten();
  }
}

/** 이 폰의 통신 편도(ms) 재기. 맨 위 설명을 봐요. → Promise<0~600 정수 | null> */
export async function probeNet({ url, count = DEFAULT_COUNT, timeoutMs = DEFAULT_TIMEOUT_MS, fetchImpl = fetch, now = () => performance.now(), signal = null } = {}) {
  try {
    if (typeof url !== 'string' || !url || typeof fetchImpl !== 'function' || typeof now !== 'function') return null;
    const n = Math.max(0, Math.floor(Number(count) || 0));
    const wait = Number.isFinite(Number(timeoutMs)) && Number(timeoutMs) > 0 ? Number(timeoutMs) : DEFAULT_TIMEOUT_MS;
    const rtts = [];
    let timeouts = 0;
    for (let i = 0; i < n; i++) {
      if (signal && signal.aborted) break;
      const target = `${url}${url.includes('?') ? '&' : '?'}t=${i}`;
      const rtt = await once(target, wait, fetchImpl, now, signal);
      if (rtt === TIMED_OUT) timeouts++;
      else if (rtt != null) rtts.push(rtt);
    }
    // 12-04 검토: 전부 시간 초과면 '아주 느림'(못 잰 걸로 치면 무작위가 돼서 오히려 유리해져요)
    if (!rtts.length && timeouts > 0 && timeouts === n && !(signal && signal.aborted)) return MAX_ONE_WAY_MS;
    // 한 번만 성공한 값은 안 믿어요(첫 요청은 연결 맺느라 느려서 부풀어요) — 두 번 이상이어야 써요
    if (rtts.length < Math.min(2, n)) return null;
    return Math.min(MAX_ONE_WAY_MS, Math.max(0, Math.round(median(rtts) / 2)));
  } catch {
    return null;
  }
}
