// 새 판 확인 — 화면을 띄워 둔 채(새로고침 없이) [다시 하기]만 누르면 옛 JS 가 그대로 남아요.
//   12-08: 난이도를 바꿔도 띄워 둔 옛 화면에는 안 닿았어요(어젯밤 쉬운 판으로 계속 성공하는 기기 → 전체 성공률이 안 내려감).
//   → 처음 화면으로 돌아올 때(또는 처음 화면인 채 다른 앱에 다녀왔을 때) 지금 올라가 있는 판(index.html 의 app.js?v=)을 가볍게 확인해서,
//     내 판과 다르면 한 번만 다시 열어요. 예매 중 · 결과 화면에서는 안 해요(판이 끊기지 않게). 통신이 안 되면 가만히 있어요.
//   다시 열 때는 주소에 ?b=<새 판> 을 붙여요 — 그냥 새로고침하면 브라우저 · 서버가 받아 둔 옛 index.html(10분)이 다시 올 수 있어요.
//   같은 판으로는 한 번만: 그래도 옛 판이 오면 되풀이하지 않아요.

const TRY_KEY = 'tp-build-try';

/** index.html 글에서 올라가 있는 판(app.js 의 ?v= 값). 못 찾으면 null. */
export function liveVersion(html) {
  const m = /js\/app\.js\?v=([0-9]{8}[a-z0-9]*)/.exec(String(html ?? ''));
  return m ? m[1] : null;
}

/** 주소에 ?b=<새 판> 을 붙여 다시 열어요(다른 주소 값 · # 은 그대로). */
function openFresh(live) {
  const loc = globalThis.location;
  const q = new URLSearchParams(loc.search);
  q.set('b', live);
  loc.replace(`${loc.pathname}?${q}${loc.hash || ''}`);
}

/** 다시 열까. mine = 내 판 · live = 올라가 있는 판 · tried = 이미 다시 열어 본 판 · screen = 지금 화면 · running = 판이 시작됐나 */
export function shouldReload({ mine, live, tried = null, screen, running = false }) {
  return !!mine && !!live && live !== mine && tried !== live && screen === 'home' && !running;
}

/** 올라가 있는 판을 확인하고, 다르면 다시 열어요 → 다시 열었으면 true.
 *  where() → { screen, running }(답이 온 뒤의 지금 화면 — 그사이 [연습 시작]을 눌렀으면 안 해요). reload(새 판) 이 다시 여는 일을 해요.
 *  시험에서는 fetchFn · store · reload 를 갈아 끼워요. */
export async function checkBuild({ mine, fetchFn, store, where, reload, now = Date.now, path } = {}) {
  if (!mine) return false;
  try {
    const f = fetchFn || globalThis.fetch;
    const st = store || globalThis.sessionStorage;
    const res = await f(`${path ?? globalThis.location.pathname}?t=${now()}`, { cache: 'no-store' });
    if (!res || !res.ok) return false;
    const live = liveVersion(await res.text());
    const here = where ? where() : { screen: 'home', running: false };
    if (!shouldReload({ mine, live, tried: st.getItem(TRY_KEY), screen: here.screen, running: here.running })) return false;
    st.setItem(TRY_KEY, live);
    (reload || openFresh)(live);
    return true;
  } catch {
    return false; // 통신이 안 되거나 저장소를 못 쓰면 그대로 둬요
  }
}
