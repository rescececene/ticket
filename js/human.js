// 사람 확인(12-10) — 기록을 남기는 판을 시작할 때, 브라우저가 받아 둔 '확인 표'(한 번 쓰는 글자)를 순위 서버에 같이 보내요.
//   12-10 새벽: 게임을 하지 않고 프로그램으로 숫자만 보내 기록판 1위에 오른 일이 있었어요. 순위 서버가 '브라우저 밖 프로그램'이 보낸 시작을
//   가려낼 수 있게, Cloudflare 의 사람 확인(Turnstile)을 붙여요. 대부분은 아무것도 안 보이고 뒤에서 끝나요.
//   확인이 꼭 필요하다고 판단된 접속에만 체크 칸이 하나 뜨는데, 게임을 가리지 않게 처음 · 결과 화면에서만 보여 줘요.
//
// 쓰는 법(app.js · board.js · react-board.js):
//   human.init({ src, sitekey })  앱이 뜰 때 한 번 — 기록을 보내는 곳(공개 주소 · 폰)에서만 불러요. 안 부르면 아무 일도 안 해요.
//   human.setSafe(true|false)     화면이 바뀔 때 — 처음 · 결과 · 기록판 화면이면 true(이때만 새 표를 받고 확인 칸을 보여 줘요).
//   takeHuman()                   시작 요청에 넣을 값: 표(글자) | '!wait'(아직 못 받음) | '!blocked'(파일을 못 받음) | '!error' | '!unsupported'
//                                 | undefined(꺼져 있음 — 요청에 아무것도 안 넣어요). 표는 한 번 주면 버려요(서버에서도 한 번만 쓸 수 있어요).
//   waitHuman(ms)                 표가 올 때까지 ms 까지 기다렸다가 takeHuman() 과 같은 값(12-10 낮 — 순위 서버가 확인 안 된 시작을 막아서,
//                                 막 열자마자 누른 사람도 표를 실어 보내게). 이미 표가 있거나 막힘 · 오류 · 지원 안 됨이면 바로.
// 표는 5분짜리라 4분 30초가 지나면 안 보내고, 다음에 안전한 화면에 왔을 때 새로 받아요(저절로 다시 받지 않아요 — 게임 중에 확인 칸이 뜨지 않게).

export const HUMAN_KEY = '0x4AAAAAAGn5whRqzCHCBrDe'; // 공개용 사이트 열쇠(비밀 열쇠는 순위 서버에만 있어요)
export const HUMAN_SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
export const FRESH_MS = 270_000;
const LOAD_TRIES = 3; // 파일 받기는 세 번까지(처음 + 안전한 화면에 다시 올 때 두 번)

const CSS = `
#hm-box{position:fixed;left:0;right:0;bottom:0;z-index:70;visibility:hidden;pointer-events:none}
#hm-box.is-on{visibility:visible;pointer-events:auto;background:#fff;border-top:1px solid #e3e5ea;box-shadow:0 -8px 28px rgba(0,0,0,.16);
  padding:16px 16px calc(16px + env(safe-area-inset-bottom,0px))}
#hm-box .hm-say{display:none;margin:0 0 12px;font-size:16px;line-height:1.45;font-weight:700;color:#222;word-break:keep-all}
#hm-box.is-on .hm-say{display:block}
#hm-box .hm-slot{max-width:420px;margin:0 auto}
`;

/** doc · win · now 를 넣어 만들어요(시험은 흉내를 넣어요). */
export function createHuman({ doc, win, now = () => Date.now(), later = (fn, ms) => setTimeout(fn, ms) } = {}) {
  let st = 'off'; // off | loading | pending | ready | blocked | error | unsupported
  let token = null;
  let tokenAt = 0;
  let widgetId = null;
  let running = false; // 확인이 도는 중(다시 시작하지 않아요)
  let safe = false; // 처음 · 결과 · 기록판 화면
  let needsUser = false; // 체크 칸을 눌러야 하는 확인
  let box = null;
  let slot = null;
  let cfg = null;
  let loads = 0;

  const fresh = () => !!token && now() - tokenAt < FRESH_MS;
  const paint = () => {
    if (box) box.classList.toggle('is-on', needsUser && safe);
  };

  function render() {
    const t = win && win.turnstile;
    if (!t || typeof t.render !== 'function') {
      st = 'blocked';
      return;
    }
    try {
      running = true;
      st = 'pending';
      widgetId = t.render(slot, {
        sitekey: cfg.sitekey,
        appearance: 'interaction-only',
        'refresh-expired': 'never',
        theme: 'light',
        size: 'flexible',
        callback: (tok) => {
          token = typeof tok === 'string' && tok ? tok : null;
          tokenAt = now();
          running = false;
          needsUser = false;
          st = token ? 'ready' : 'error';
          paint();
        },
        'error-callback': () => {
          token = null;
          running = false;
          st = 'error';
          return true; // 오류를 여기서 받았어요(서비스가 콘솔에 경고를 안 남겨요)
        },
        'expired-callback': () => {
          token = null;
          if (st === 'ready') st = 'pending';
        },
        'timeout-callback': () => {
          needsUser = false;
          running = false;
          paint();
        },
        'unsupported-callback': () => {
          token = null;
          running = false;
          st = 'unsupported';
        },
        'before-interactive-callback': () => {
          needsUser = true;
          paint();
        },
        'after-interactive-callback': () => {
          needsUser = false;
          paint();
        },
      });
    } catch {
      running = false;
      st = 'error';
    }
  }

  function load() {
    loads += 1;
    st = 'loading';
    const s = doc.createElement('script');
    s.src = cfg.src;
    s.async = true;
    s.onload = () => render();
    s.onerror = () => {
      st = 'blocked';
    };
    doc.head.append(s);
  }

  const api = {
    /** 앱이 뜰 때 한 번. src = 확인 서비스 파일 주소 · sitekey = 공개용 사이트 열쇠 */
    init({ src, sitekey } = {}) {
      if (st !== 'off' || !doc || !win || !src || !sitekey) return;
      cfg = { src, sitekey };
      const style = doc.createElement('style');
      style.textContent = CSS;
      doc.head.append(style);
      box = doc.createElement('div');
      box.id = 'hm-box';
      box.setAttribute('data-test', 'human-box');
      const say = doc.createElement('p');
      say.className = 'hm-say';
      say.textContent = '사람인지 확인이 필요해요. 아래 칸을 한 번 눌러 주세요.';
      slot = doc.createElement('div');
      slot.className = 'hm-slot';
      box.append(say, slot);
      doc.body.append(box);
      load();
    },

    /** 시작 요청에 넣을 값(맨 위 설명). 표는 한 번 주면 버려요. */
    take() {
      if (st === 'off') return undefined;
      if (fresh()) {
        const t = token;
        token = null;
        st = 'pending';
        return t;
      }
      if (token) {
        token = null; // 오래된 표
        st = 'pending';
      }
      if (st === 'blocked') return '!blocked';
      if (st === 'error') return '!error';
      if (st === 'unsupported') return '!unsupported';
      return '!wait';
    },

    /** 화면이 바뀔 때: 안전한 화면(처음 · 결과 · 기록판)이면 확인 칸을 보여 줄 수 있고, 쓸 표가 없으면 새로 받아요. */
    setSafe(v) {
      safe = !!v;
      paint();
      if (!safe || st === 'off') return;
      if (st === 'blocked') {
        if (loads < LOAD_TRIES) load();
        return;
      }
      if (widgetId == null || running || fresh() || st === 'unsupported') return;
      try {
        token = null;
        running = true;
        st = 'pending';
        win.turnstile.reset(widgetId);
      } catch {
        running = false;
        st = 'error';
      }
    },

    get state() {
      return st;
    },
    /** 확인 칸이 지금 보이나(시험용) */
    get boxShown() {
      return needsUser && safe;
    },

    /** 표를 받는 중이라 시작 전에 기다려야 하나(꺼짐 · 표 있음 · 막힘 · 오류 · 지원 안 됨이면 false) */
    get needsWait() {
      return (st === 'loading' || st === 'pending') && !fresh();
    },

    /** 시작 전 기다리기(12-10 낮 — 막기를 켠 뒤): 표가 오거나 기다릴 게 없어질 때까지. 확인 칸(눌러야 하는 확인)이 뜨면 onUser() 를 한 번 부르고
     *  userMaxMs 까지 기다려요(사람이 누를 시간), 아니면 maxMs 까지. 표는 가져가지 않아요(시작 요청이 take 로 가져가요). */
    ready({ maxMs = 8000, userMaxMs = 90_000, onUser = null } = {}) {
      const t0 = now();
      let asked = false;
      return new Promise((resolve) => {
        const tick = () => {
          if (!api.needsWait) return resolve();
          if (needsUser && !asked) {
            asked = true;
            try {
              if (onUser) onUser();
            } catch {
              /* 안내를 못 바꿔도 기다리기는 그대로 */
            }
          }
          if (now() - t0 >= (asked ? userMaxMs : maxMs)) return resolve();
          later(tick, 100);
        };
        tick();
      });
    },

    /** 표가 올 때까지 maxMs 까지 기다려요 → take() 와 같은 값(꺼져 있으면 undefined) */
    wait(maxMs = 0) {
      const t0 = now();
      return new Promise((resolve) => {
        const tick = () => {
          if (st === 'off') return resolve(undefined);
          const done = fresh() || st === 'blocked' || st === 'error' || st === 'unsupported' || now() - t0 >= maxMs;
          if (done) return resolve(api.take());
          later(tick, 100);
        };
        tick();
      });
    },
  };
  return api;
}

const G = globalThis;
/** 이 페이지의 사람 확인(init 을 부르기 전에는 꺼져 있어요). */
export const human = createHuman({ doc: G.document, win: G.window });
export const takeHuman = () => human.take();
export const waitHuman = (ms) => human.wait(ms);
