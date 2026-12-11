// 처음 화면 — 공연 이름·날짜·장소, 조건 한 줄(실전 모드 · 1인 1매 · 시작 10초 뒤 오픈), 내 최고 기록, [연습 시작].
// 고르는 칸은 하나도 없어요(난이도 지옥 · 1장 · [연습 시작] 10초 뒤 오픈 고정). '연습용'은 위 띠 왼쪽에 작게 떠요.
// 시험 계약: 시작 [data-test="start"] → ctx.begin(...). 주소 ?diff= 가 있으면 그 난이도(시험용, 화면에는 안 보여요).
//   반응속도 연습 [data-test="react-start"] → 'react' · 반응속도 기록판 보기 [data-test="react-board-link"] → 'react' { view: 'board' }
//   서버 시계 띠는 여기 없어요(12-09 밤 사용자 "실전 모드 들어가면 상단에 떠야지") — 오픈 대기 화면(open.js) · 반응속도 연습 화면 맨 위에 떠요.
// 순위표: [연습 시작]을 누르면 js/board.js 의 startRun() 을 불러요(서버가 시작 시각을 적어요).
//   board.js 는 미리 동적 import 해 두고(try/catch), 없거나 실패하면 조용히 넘어가요(그 판은 순위 기록만 안 남아요).
//   startRun 은 기다리지 않아요 — 연습 시작을 막지 않아요.

import { bloom, posterTitle } from './open.js';
import { bestParts } from '../resultcard.js';
import { isPhoneLike, PRACTICE_PC_TEXT } from '../device.js';
import { human } from '../human.js';
import { isClosed, msUntilClosed, closingCard, isShut, CLOSED_FOOT, SHUT_FOOT, isDone, DONE_LINES } from '../closing.js';

function dots(ymd) {
  return String(ymd || '').replace(/-/g, '.');
}

/** 순위표 모듈(js/board.js) — 한 번만 불러 두고 같이 써요. 없으면 null. */
let boardMod = null;
function loadBoard() {
  if (!boardMod) {
    try {
      boardMod = import('../board.js').catch(() => null);
    } catch {
      boardMod = Promise.resolve(null);
    }
  }
  return boardMod;
}

/** [연습 시작] 때 순위표에 시작을 알려요. 무엇이 잘못돼도 연습은 그대로 시작해요. */
function startBoardRun() {
  loadBoard()
    .then((m) => {
      try {
        if (m && typeof m.startRun === 'function') {
          const r = m.startRun();
          if (r && typeof r.catch === 'function') r.catch(() => {});
        }
      } catch {
        /* 순위표가 안 돼도 연습은 돼요 */
      }
    })
    .catch(() => {});
}

/** 12-10 낮: 순위 서버가 사람 확인이 안 된 시작을 막아서, 확인 표를 받는 중이면 시작 전에 잠깐 기다려요(보통 0초 — 처음 화면에서 미리 받아 둬요).
 *  확인 칸(눌러야 하는 확인)이 뜨면 로딩 글로 알려 주고 누를 때까지 기다려요(90초까지). 꺼져 있거나(로컬 · PC) 확인이 안 되는 브라우저면 바로 시작해요. */
export const HUMAN_WAIT_TEXT = '사람 확인 중이에요…';
export const HUMAN_USER_TEXT = '기록을 남기려면 아래 확인 칸을 눌러주세요.';
async function humanGate(ctx, go) {
  if (!human.needsWait) {
    go();
    return;
  }
  const cover = ctx.loading(HUMAN_WAIT_TEXT);
  try {
    await human.ready({ maxMs: 8000, userMaxMs: 90_000, onUser: () => cover.set(HUMAN_USER_TEXT) });
  } finally {
    cover.close();
  }
  if (ctx.alive()) go();
}

// 흐름 글은 실제 앱처럼 붙여 써요('…해주세요' — 12-05 검수)
const PC_TEXT = ['PC에서는 예매할 수 없습니다.', '모바일에서 이용해주세요.'].join(String.fromCharCode(10));
// 반응속도 연습 PC 창 글(PRACTICE_PC_TEXT)은 device.js 에 있어요 — 반응속도 화면(react.js)도 같은 글을 써요

/** 진짜 예매 안내 화면(js/closing.js) — 포스터 · 공연 이름 · 기간 · 장소는 그대로, 그 밑에 보라 안내 카드(20:00까지 남은 시간)와
 *  '반응속도 연습' 글 링크 하나(12-10 사용자: "반응속도 기록판 보기 대신 반응속도 연습만 가능하게 링크").
 *  12-10 18:2x 사용자 "반응속도연습 왼쪽에 실전연습도 링크해놔주자 8시까지는" — 그 왼쪽에 '실전 연습'(20:00 문 닫을 때 둘 다 숨김). */
function mountClosed(el, ctx, period) {
  const { h, svg, show } = ctx;
  const card = closingCard(h);
  const foot = h('p', { class: 'cl-foot', 'data-test': 'closing-foot' }, CLOSED_FOOT);
  const real = h('button', { type: 'button', class: 'cl-link', 'data-test': 'start' }, '실전 연습');
  const practice = h(
    'button',
    {
      type: 'button',
      class: 'cl-link',
      'data-test': 'react-start',
    },
    '반응속도 연습',
  );
  const links = h('div', { class: 'cl-links' }, real, practice);
  el.append(
    h('div', { class: 'hm-hero' }, bloom(svg, { shade: 'bottom' }), posterTitle(h, show)),
    h(
      'div',
      { class: 'hm-body' },
      h('h1', { class: 'hm-title' }, show.title),
      h('dl', { class: 'hm-meta' }, h('dt', '공연기간'), h('dd', period), h('dt', '공연장소'), h('dd', show.venue)),
      card.el,
      links,
      foot,
    ),
  );
  // 20:00(문 닫음)이 되면 실전 연습 · 반응속도 연습 링크를 숨기고 밑 글을 바꿔요
  let shut = false;
  const shutNow = () => {
    if (shut || !isShut()) return;
    shut = true;
    links.hidden = true;
    links.style.display = 'none';
    foot.textContent = SHUT_FOOT;
  };
  shutNow();
  // 남은 시간: 0.25초마다 보고 글이 바뀔 때만 고쳐요(1초 간격이면 초 경계와 어긋나 한 칸씩 건너뛰어 보여요)
  const id = setInterval(() => {
    if (!ctx.alive()) return;
    card.tick();
    shutNow();
  }, 250);
  ctx.signal.addEventListener('abort', () => clearInterval(id), { once: true });

  let started = false;
  ctx.on(practice, 'click', () => {
    if (started || shut) return;
    const localTest = !!ctx.params.test && /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
    if (!isPhoneLike(navigator, { skipGpu: localTest })) {
      ctx.alert(PRACTICE_PC_TEXT, { title: '연습 불가' });
      return;
    }
    started = true;
    humanGate(ctx, () => ctx.go('react'));
  });
  // 실전 연습 — 보통 처음 화면의 [실전 모드 시작]과 똑같이(PC 막기 · 사람 확인 · 순위표 시작 알림 → 공연 상세)
  loadBoard();
  ctx.on(real, 'click', () => {
    if (started || shut) return;
    const localTest = !!ctx.params.test && /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
    if (!isPhoneLike(navigator, { skipGpu: localTest })) {
      ctx.alert(PC_TEXT, { title: '예매 불가' });
      return;
    }
    started = true;
    humanGate(ctx, () => {
      startBoardRun();
      ctx.begin();
    });
  });
}

/** 한마디 남기기(12-11) — 쓰는 쪽지 한 장 + 붙은 쪽지들. 글은 textContent 로만 넣어요(태그로 안 읽혀요).
 *  시험 계약: 칸 [data-test="say"] · 쓰는 곳 [data-test="say-input"] · [data-test="say-send"] · 알림 [data-test="say-msg"] · 쪽지 [data-test="say-note"] */
function mountPaper(el, ctx) {
  const { h } = ctx;
  // 12-11 사용자 "너무 대놓고 써달라는거같아" — 쓰는 칸은 접어 둬요: 쪽지들 맨 앞의 빈 자리(+) 하나. 누르면 그 자리에서 쪽지가 펴져요.
  //   '써 보세요' 같은 권하는 글 · 빈 칸 안내 글은 없어요.
  const input = h('textarea', { class: 'rp-input', 'data-test': 'say-input', rows: '2', maxlength: '40', 'aria-label': '글 쓰기', enterkeyhint: 'send' });
  const count = h('span', { class: 'rp-count' }, '0/40');
  const cancel = h('button', { type: 'button', class: 'rp-cancel', 'data-test': 'say-cancel' }, '닫기');
  const send = h('button', { type: 'submit', class: 'rp-send', 'data-test': 'say-send' }, '붙이기');
  const msg = h('p', { class: 'rp-msg', 'data-test': 'say-msg', role: 'status' }, '');
  const form = h('form', { class: 'rp-note rp-write', novalidate: '', hidden: '' }, input, h('div', { class: 'rp-row' }, count, h('span', { class: 'rp-btns' }, cancel, send)), msg);
  const open = h('button', { type: 'button', class: 'rp-add', 'data-test': 'say-open', 'aria-label': '글 남기기' }, '+');
  const slot = h('li', { class: 'rp-slot' }, open, form);
  const board = h('ul', { class: 'rp-board', 'data-test': 'say-board' }, slot);
  const more = h('button', { type: 'button', class: 'rp-more', 'data-test': 'say-more', hidden: '' }, '더 보기');
  const paper = h('section', { class: 'rp', 'data-test': 'say', hidden: '', 'aria-label': '남긴 글' }, board, more); // 제목은 없어요(12-11 사용자 "롤링페이퍼 라곤하진말자")
  el.append(paper);

  import('../say.js')
    .then((say) => {
      if (!ctx.alive() || !say.SAY_ON) return;
      paper.hidden = false;
      const notes = new Map(); // id → li
      let oldest = 0;
      let busy = false;
      const make = (x, fresh) => {
        const look = say.noteLook(x.id);
        const li = h('li', { class: `rp-note c${look.color} t${look.tape}${fresh ? ' is-new' : ''}`, 'data-test': 'say-note', 'data-id': String(x.id), style: { '--tilt': `${look.tilt}deg` } });
        li.textContent = x.t;
        return li;
      };
      const sync = () => {};
      /** 첫 장(새 글 100개): 없던 글은 위에 붙이고, 그 범위에서 사라진 글(숨긴 글)은 떼요 */
      const first = async () => {
        const d = await say.fetchSay(0);
        if (!d || !ctx.alive()) return;
        const ids = new Set(d.list.map((x) => x.id));
        const low = d.list.length ? d.list[d.list.length - 1].id : 0;
        for (const [id, li] of notes) {
          if (id >= low && !ids.has(id)) {
            li.remove();
            notes.delete(id);
          }
        }
        const add = d.list.filter((x) => !notes.has(x.id)).sort((a, b) => a.id - b.id);
        for (const x of add) {
          const li = make(x, notes.size > 0);
          notes.set(x.id, li);
          slot.after(li);
        }
        if (!oldest) {
          oldest = low;
          more.hidden = !d.more;
        }
        sync();
      };
      first();
      const timer = setInterval(() => {
        if (ctx.alive() && !document.hidden) first();
      }, 30_000);
      ctx.signal.addEventListener('abort', () => clearInterval(timer), { once: true });

      ctx.on(more, 'click', async () => {
        if (busy || !oldest) return;
        busy = true;
        const d = await say.fetchSay(oldest);
        busy = false;
        if (!d || !ctx.alive()) return;
        for (const x of d.list) {
          if (notes.has(x.id)) continue;
          const li = make(x, false);
          notes.set(x.id, li);
          board.append(li);
        }
        if (d.list.length) oldest = d.list[d.list.length - 1].id;
        more.hidden = !d.more;
      });

      const size = () => {
        count.textContent = `${[...input.value].length}/${say.SAY_MAX}`;
      };
      ctx.on(input, 'input', () => {
        if (input.value.includes('\n')) input.value = input.value.replace(/\n+/g, ' ');
        size();
        msg.textContent = '';
      });
      // 엔터 = 붙이기(줄바꿈은 없어요). 한글을 조합하는 중의 엔터는 그대로 둬요
      ctx.on(input, 'keydown', (e) => {
        if (e.key === 'Enter' && !e.isComposing) {
          e.preventDefault();
          form.requestSubmit();
        }
      });
      const fold = (shut) => {
        form.hidden = shut;
        open.hidden = !shut;
        slot.classList.toggle('is-open', !shut);
        if (shut) msg.textContent = '';
        else input.focus();
      };
      ctx.on(open, 'click', () => fold(false));
      ctx.on(cancel, 'click', () => fold(true));
      let sending = false;
      ctx.on(form, 'submit', async (e) => {
        e.preventDefault();
        if (sending) return;
        sending = true;
        send.disabled = true;
        msg.textContent = '';
        const r = await say.sendSay(input.value);
        if (!ctx.alive()) return;
        sending = false;
        send.disabled = false;
        if (!r.ok) {
          msg.textContent = r.text;
          return;
        }
        input.value = '';
        size();
        fold(true);
        if (!notes.has(r.id)) {
          const li = make(r, true);
          notes.set(r.id, li);
          slot.after(li);
          sync();
        }
      });
    })
    .catch(() => {});
}

export default {
  mount(el, ctx) {
    const { h, svg, show, store } = ctx;
    const diff = ctx.params.diff || 'hell';
    const best = store.best(diff); // 실제 예매 시간(전체 − 렉)이 가장 짧은 성공 판 — 순위와 같은 기준
    const bp = best ? bestParts(best) : null;

    const first = show.dates[0];
    const last = show.dates[show.dates.length - 1];
    const period = `${dots(first.ymd)} (${first.day}) ~ ${dots(last.ymd).slice(5)} (${last.day})`;

    // '실제 ○ (전체 ○)' — 결과 화면 맨 위 · 순위 칸 · 결과 이미지와 같은 숫자 · 같은 말
    const bestVal = bp
      ? h('b', { class: 'num', 'data-test': 'best' }, h('span', { class: 'hm-best-work' }, bp.work), ' ', h('span', { class: 'hm-best-all' }, bp.total))
      : h('b', { class: 'hm-none', 'data-test': 'best' }, '아직 없어요');
    const bestSeat = best && Array.isArray(best.seatLabels) && best.seatLabels[0] ? h('p', { class: 'hm-best-seat' }, best.seatLabels[0]) : null;
    // 12-04 사용자: "버튼이름 연습시작 을 실전 모드 시작 이라고 바꾸자"
    const start = h('button', { type: 'button', class: 'btn purple hm-start', 'data-test': 'start' }, '실전 모드 시작');
    // 12-09 사용자: [실전 모드 시작] 밑 '반응속도 연습'(같은 폭 · 보조 모양) + 그 밑 작은 '반응속도 기록판 보기'(js/screens/react.js)
    // PC 는 연습을 못 열어요(아래 click — 기록판 · 결과 화면 단추와 화면 입구는 react.js 가 막아요). 모양은 공통 단추(btn sub) + 여기 몇 줄이라 css 파일을 안 고쳐요.
    const practice = h('button', { type: 'button', class: 'btn sub hm-start hm-react', 'data-test': 'react-start', style: { marginTop: '10px' } }, '반응속도 연습');
    const reactBoard = h(
      'button',
      {
        type: 'button',
        class: 'hm-react-board',
        'data-test': 'react-board-link',
        style: { alignSelf: 'center', minHeight: '44px', marginTop: '4px', padding: '0 14px', border: '0', background: 'none', color: '#55555b', fontSize: '15px', textDecoration: 'underline', textUnderlineOffset: '3px' },
      },
      '반응속도 기록판 보기',
    );

    // 끝 인사(js/closing.js isDone) — 큰 글 세 줄 + 그 밑 한마디 남기기(js/say.js). 연습 · 기록판 링크는 하나도 없어요.
    if (isDone()) {
      el.classList.add('is-done');
      el.append(
        h(
          'div',
          { class: 'dn-wrap', 'data-test': 'done' },
          h('p', { class: 'dn-line dn-a' }, DONE_LINES[0]),
          h('p', { class: 'dn-line dn-b' }, DONE_LINES[1]),
          h('p', { class: 'dn-line dn-c' }, DONE_LINES[2]),
        ),
      );
      mountPaper(el, ctx);
      return;
    }
    // 진짜 예매 안내가 켜져 있으면(js/closing.js) 안내 카드 화면으로 — 실전 모드 단추 · 기록 칸 · 기록판 보기 없이
    if (isClosed()) {
      mountClosed(el, ctx, period);
      return;
    }

    el.append(
      h('div', { class: 'hm-hero' }, bloom(svg, { shade: 'bottom' }), posterTitle(h, show)),
      h(
        'div',
        { class: 'hm-body' },
        h('h1', { class: 'hm-title' }, show.title),
        h('dl', { class: 'hm-meta' }, h('dt', '공연기간'), h('dd', period), h('dt', '공연장소'), h('dd', show.venue)),
        h(
          'div',
          { class: 'hm-box' },
          h('p', { class: 'hm-rule' }, '실전 모드 · 1인 1매 · 시작 10초 뒤 오픈'), // 12-05 사용자 "통일": '지옥'과 '실전 모드' 두 이름이 섞여 보이던 것
          h('div', { class: 'hm-best' }, h('span', '내 최고 기록'), bestVal),
          bestSeat,
        ),
        start,
        practice,
        reactBoard,
        h('p', { class: 'hm-foot' }, ctx.notes.practice),
      ),
    );

    loadBoard(); // 누르는 순간 바로 부를 수 있게 미리 받아 둬요

    let started = false;
    // 안내가 켜질 시각이 되면 띄워 둔 처음 화면도 안내 화면으로 다시 그려요(누르고 들어가는 중이면 그대로 둬요)
    const closeIn = msUntilClosed();
    if (closeIn != null && closeIn < 12 * 3600 * 1000) {
      const tid = setTimeout(() => {
        if (ctx.alive() && !started) ctx.go('home');
      }, closeIn + 50);
      ctx.signal.addEventListener('abort', () => clearTimeout(tid), { once: true });
    }
    // 12-09 사용자 "반응속도도 PC 안 되게 막아줘" — 실전과 같은 가리기(기록판 보기는 PC 도 돼요)
    ctx.on(practice, 'click', () => {
      if (started) return;
      const localTest = !!ctx.params.test && /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
      if (!isPhoneLike(navigator, { skipGpu: localTest })) {
        ctx.alert(PRACTICE_PC_TEXT, { title: '연습 불가' });
        return;
      }
      started = true;
      humanGate(ctx, () => ctx.go('react'));
    });
    ctx.on(reactBoard, 'click', () => {
      if (!started) ctx.go('react', { view: 'board' });
    });
    ctx.on(start, 'click', () => {
      if (started) return;
      // PC 예매 불가(12-04 사용자: "pc일때는 예매불가라고 팝업" · "실제로도 예매 시작 작업안되고") — 실제 예매는 모바일 앱에서만 돼요.
      // 카운트다운·순위 서버 시작 기록 없이 창만 띄워요. 처음 화면은 PC 도 볼 수 있어요(순위표는 결과 화면에만 있어서 PC 는 못 봐요).
      // 로컬 시험(?test=1 + localhost)만 그래픽 칩 확인을 건너뛰어요(시험 브라우저는 PC 칩이라서). 공개 주소에서는 늘 봐요.
      const localTest = !!ctx.params.test && /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
      if (!isPhoneLike(navigator, { skipGpu: localTest })) {
        ctx.alert(PC_TEXT, { title: '예매 불가' });
        return;
      }
      started = true;
      // 사람 확인 표가 오면(보통 바로) 시작 — 오픈 10초는 그때부터예요
      humanGate(ctx, () => {
        startBoardRun(); // 순위표에 시작 알리기(기다리지 않아요)
        ctx.begin(); // 지옥 · 1장 · 누른 때부터 10초 뒤 오픈(고정, 주소 ?diff= 는 app.js 가 봐요)
      });
    });
  },
  unmount() {},
};
