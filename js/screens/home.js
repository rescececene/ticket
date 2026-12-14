// 처음 화면 — 공연 이름·날짜·장소, 조건 한 줄(실전 모드 · 1인 1매 · 시작 10초 뒤 오픈), 내 최고 기록, [연습 시작].
// 고르는 칸은 하나도 없어요(난이도 지옥 · 1장 · [연습 시작] 10초 뒤 오픈 고정). '연습용'은 위 띠 왼쪽에 작게 떠요.
// 시험 계약: 시작 [data-test="start"] → ctx.begin(...). 주소 ?diff= 가 있으면 그 난이도(시험용, 화면에는 안 보여요).
//   반응속도 연습 [data-test="react-start"] → 'react' · 반응속도 기록판 보기 [data-test="react-board-link"] → 'react' { view: 'board' }
//   서버 시계 띠는 여기 없어요(12-09 밤 사용자 "실전 모드 들어가면 상단에 떠야지") — 오픈 대기 화면(open.js) · 반응속도 연습 화면 맨 위에 떠요.
// 순위표: [연습 시작]을 누르면 js/board.js 의 startRun() 을 불러요(서버가 시작 시각을 적어요).
//   board.js 는 미리 동적 import 해 두고(try/catch), 없거나 실패하면 조용히 넘어가요(그 판은 순위 기록만 안 남아요).
//   startRun 은 기다리지 않아요 — 연습 시작을 막지 않아요.

import { bloom, posterTitle } from './open.js';
import { dDayText, nextDDayChange } from '../show.js';
import { bestParts } from '../resultcard.js';
import { isPhoneLike, PRACTICE_PC_TEXT } from '../device.js';
import { human } from '../human.js';
import { isClosed, msUntilClosed, closingCard, isShut, CLOSED_FOOT, SHUT_FOOT, isDone, DONE_LINES, isRealLocked, REAL_LOCKED_TEXT } from '../closing.js';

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

/** 글자 단위로 나누기(이모지 묶음이 안 깨지게 — Intl.Segmenter 가 없으면 코드 포인트로) */
function graphemes(t) {
  try {
    if (typeof Intl !== 'undefined' && Intl.Segmenter) return Array.from(new Intl.Segmenter('ko', { granularity: 'grapheme' }).segment(t), (g) => g.segment);
  } catch {
    /* 아래로 */
  }
  return Array.from(t);
}

/** 낙서 벽(12-11 밤 · 식당 벽 낙서처럼) — 벽 아무 데나 누르면 그 자리에 바로 써요. 안내 글 · 단추 이름 · 쓰는 칸은 없어요.
 *  자리 단위는 벽 폭의 1/1000(css --u = 한 단위의 px). 벽은 글이 내려갈수록 아래로 길어져요. 글은 textContent 로만 넣어요.
 *  시험 계약: 벽 [data-test="say"] · 글 [data-test="say-note"] · 쓰는 중인 칸 [data-test="say-input"] · 다 썼음 [data-test="say-send"] · 알림 [data-test="say-msg"] */
function mountWall(el, ctx) {
  const { h } = ctx;
  const wall = h('div', { class: 'gw', 'data-test': 'say', hidden: '' });
  el.append(wall);

  import('../say.js')
    .then((say) => {
      if (!ctx.alive() || !say.SAY_ON) return;
      wall.hidden = false;
      const notes = new Map(); // id → { el, y }
      let maxY = 0;
      const unit = () => {
        wall.style.setProperty('--u', `${wall.clientWidth / 1000}px`);
      };
      const grow = () => {
        wall.style.setProperty('--h', String(Math.max(1900, maxY + 900)));
      };
      unit();
      grow();
      if (typeof ResizeObserver === 'function') {
        const ro = new ResizeObserver(unit);
        ro.observe(wall);
        ctx.signal.addEventListener('abort', () => ro.disconnect(), { once: true });
      } else ctx.on(window, 'resize', unit);

      const put = (x, fresh) => {
        if (notes.has(x.id)) return;
        const look = say.scribbleLook(x.id);
        const p = h('p', {
          class: `gw-t f${look.font}${look.thick ? ' is-thick' : ''}${fresh ? ' is-new' : ''}`,
          'data-test': 'say-note',
          'data-id': String(x.id),
          'aria-label': x.t,
          style: { '--x': String(Math.min(x.x, 1000 - Math.min(560, look.size * 4))), '--y': String(x.y), '--s': String(look.size), '--r': `${look.tilt}deg`, '--k': `${look.slant}deg`, '--o': String(look.fade), color: look.ink },
        });
        // 막 써갈긴 글씨: 글자마다 조금씩 돌고 오르내려요. 낱말은 한 덩어리로 줄이 바뀌어요. 글자는 textContent 로만 넣어요
        let i = 0;
        for (const part of String(x.t).split(/(\s+)/)) {
          if (!part) continue;
          if (/^\s+$/.test(part)) {
            p.append(document.createTextNode(' '));
            continue;
          }
          const word = document.createElement('span');
          word.className = 'gw-w';
          for (const ch of graphemes(part)) {
            const j = say.charJitter(x.id, i++);
            const c = document.createElement('span');
            c.className = 'gw-c';
            c.style.setProperty('--cr', `${j.r}deg`);
            c.style.setProperty('--cy', `${j.y}em`);
            c.style.setProperty('--cs', String(j.s));
            c.textContent = ch;
            word.append(c);
          }
          p.append(word);
        }
        notes.set(x.id, { el: p, y: x.y });
        wall.append(p);
        if (x.y > maxY) {
          maxY = x.y;
          grow();
        }
      };
      /** 새 글 쪽부터 받아요. 첫 장은 30초마다 다시 봐서 새 글을 더하고, 그 범위에서 사라진 글(숨긴 글)은 지워요 */
      const first = async (isBoot) => {
        const d = await say.fetchSay(0);
        if (!d || !ctx.alive()) return null;
        const ids = new Set(d.list.map((x) => x.id));
        const low = d.list.length ? d.list[d.list.length - 1].id : 0;
        for (const [id, n] of notes) {
          if (id >= low && !ids.has(id)) {
            n.el.remove();
            notes.delete(id);
          }
        }
        for (const x of d.list) put(x, !isBoot);
        return d;
      };
      (async () => {
        let d = await first(true);
        // 옛 글도 이어서 다 받아요(100개씩 · 20번까지)
        for (let i = 0; d && d.more && d.list.length && i < 20 && ctx.alive(); i++) {
          d = await say.fetchSay(d.list[d.list.length - 1].id);
          if (d) for (const x of d.list) put(x, false);
        }
      })();
      const timer = setInterval(() => {
        if (ctx.alive() && !document.hidden) first(false);
      }, 30_000);
      ctx.signal.addEventListener('abort', () => clearInterval(timer), { once: true });

      // 쓰기: 벽을 누른 자리에 글 칸이 생겨요. 엔터(보내기) 또는 ✓ 로 끝내요. 빈 채로 다른 데를 누르면 그리로 옮겨 가요
      let ed = null; // { box, input, ok, msg, x, y }
      let sending = false;
      const close = () => {
        if (ed) ed.box.remove();
        ed = null;
      };
      const openAt = (x, y) => {
        const px = Math.max(20, Math.min(x, 470));
        const py = Math.max(60, y);
        if (!ed) {
          const input = h('input', { class: 'gw-input', 'data-test': 'say-input', type: 'text', maxlength: '40', enterkeyhint: 'send', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', 'aria-label': '낙서 쓰기' });
          const ok = h('button', { type: 'button', class: 'gw-ok', 'data-test': 'say-send', 'aria-label': '다 썼어요' }, '✓');
          const msg = h('p', { class: 'gw-msg', 'data-test': 'say-msg', role: 'status' }, '');
          const box = h('div', { class: 'gw-edit' }, h('div', { class: 'gw-line' }, input, ok), msg);
          ed = { box, input, ok, msg, x: px, y: py };
          wall.append(box);
          const done = async () => {
            if (sending || !ed) return;
            const cur = ed;
            if (!cur.input.value.trim()) return close();
            sending = true;
            cur.ok.disabled = true;
            cur.msg.textContent = '';
            const r = await say.sendSay(cur.input.value, { x: cur.x, y: cur.y });
            sending = false;
            if (!ctx.alive() || ed !== cur) return;
            cur.ok.disabled = false;
            if (!r.ok) {
              cur.msg.textContent = r.text;
              return;
            }
            close();
            put(r, true);
          };
          input.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' && !e.isComposing) {
              e.preventDefault();
              done();
            } else if (e.key === 'Escape') close();
          });
          input.addEventListener('input', () => {
            if (ed) ed.msg.textContent = '';
          });
          ok.addEventListener('click', (e) => {
            e.stopPropagation();
            done();
          });
          box.addEventListener('click', (e) => e.stopPropagation());
        }
        ed.x = px;
        ed.y = py;
        ed.box.style.setProperty('--x', String(px));
        ed.box.style.setProperty('--y', String(py));
        ed.input.focus({ preventScroll: true });
      };
      ctx.on(wall, 'click', (e) => {
        if (sending) return;
        const r = wall.getBoundingClientRect();
        if (!r.width) return;
        openAt(((e.clientX - r.left) / r.width) * 1000, ((e.clientY - r.top) / r.width) * 1000);
      });
    })
    .catch(() => {});
}

/** 낙서 벽 화면(12-14 — 처음 화면 '낙서 벽' 링크): 보라 바탕 그대로 · 맨 위 [← 처음으로] 하나 · 그 밑 낙서 벽(mountWall). 안내 글 없음.
 *  시험 계약: [data-test="wall-view"] · 돌아가기 [data-test="wall-back"] */
function mountWallView(el, ctx) {
  const { h } = ctx;
  el.classList.add('is-done');
  const back = h('button', { type: 'button', class: 'wv-back', 'data-test': 'wall-back' }, '← 처음으로');
  el.append(h('div', { class: 'wv-top', 'data-test': 'wall-view' }, back));
  ctx.on(back, 'click', () => ctx.go('home'));
  mountWall(el, ctx);
}

export default {
  mount(el, ctx, data) {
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
    // 12-14 사용자 "아직 실전은 막아줘": 공연장 · 좌석 발표 전엔 회색 단추(눌리지 않음) + 한 줄
    const locked = isRealLocked();
    const start = locked
      ? h('button', { type: 'button', class: 'btn purple hm-start is-locked', 'data-test': 'start-locked', disabled: '', 'aria-disabled': 'true' }, '실전 모드 시작')
      : h('button', { type: 'button', class: 'btn purple hm-start', 'data-test': 'start' }, '실전 모드 시작');
    const lockedNote = locked ? h('p', { class: 'hm-locked', 'data-test': 'start-locked-note' }, REAL_LOCKED_TEXT) : null;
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

    // 12-14 사용자 "낙서 벽은 링크로만": 처음 화면 맨 밑 작은 글 링크 → 낙서 벽 화면(data.view 'wall')
    const wallLink = h(
      'button',
      {
        type: 'button',
        class: 'hm-react-board hm-wall-link',
        'data-test': 'wall-link',
        style: { alignSelf: 'center', minHeight: '44px', marginTop: '0', padding: '0 14px', border: '0', background: 'none', color: '#8a8a8f', fontSize: '14px', textDecoration: 'underline', textUnderlineOffset: '3px' },
      },
      '낙서 벽',
    );
    if (data && data.view === 'wall') {
      mountWallView(el, ctx);
      return;
    }
    // 끝 인사(js/closing.js isDone) — 큰 글 세 줄 + 그 밑 낙서 벽(js/say.js). 연습 · 기록판 링크는 하나도 없어요.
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
      mountWall(el, ctx);
      return;
    }
    // 진짜 예매 안내가 켜져 있으면(js/closing.js) 안내 카드 화면으로 — 실전 모드 단추 · 기록 칸 · 기록판 보기 없이
    if (isClosed()) {
      mountClosed(el, ctx, period);
      return;
    }

    // 12-14 사용자 "[D-Day] 3월 6일까지 카운팅": 포스터 글 밑에 공연 첫날까지 'D-82'(당일 D-DAY · 지나면 없음) — 한국 자정에 저절로 바뀌어요
    const poster = posterTitle(h, show);
    const dday = h('p', { class: 'poster-dday', 'data-test': 'dday' }, '');
    poster.append(dday);
    const drawDDay = () => {
      const t = dDayText();
      dday.textContent = t || '';
      dday.hidden = !t;
      if (!t) return;
      const tid = setTimeout(() => {
        if (ctx.alive()) drawDDay();
      }, Math.max(1000, nextDDayChange() - Date.now() + 500));
      ctx.signal.addEventListener('abort', () => clearTimeout(tid), { once: true });
    };
    drawDDay();
    el.append(
      h('div', { class: 'hm-hero' }, bloom(svg, { shade: 'bottom' }), poster),
      h(
        'div',
        { class: 'hm-body' },
        h('h1', { class: 'hm-title' }, show.title),
        h('dl', { class: 'hm-meta' }, h('dt', '공연기간'), h('dd', show.periodNote || period), h('dt', '공연장소'), h('dd', show.venue), ...(show.others ? [h('dt', '다른 지역'), h('dd', show.others)] : [])), // 12-14 periodNote(비면 dates) · 다른 지역(광주 · 부산 미정)
        h(
          'div',
          { class: 'hm-box' },
          h('p', { class: 'hm-rule' }, '실전 모드 · 1인 1매 · 시작 10초 뒤 오픈'), // 12-05 사용자 "통일": '지옥'과 '실전 모드' 두 이름이 섞여 보이던 것
          h('div', { class: 'hm-best' }, h('span', '내 최고 기록'), bestVal),
          bestSeat,
        ),
        start,
        lockedNote,
        practice,
        reactBoard,
        wallLink,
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
    ctx.on(wallLink, 'click', () => {
      if (!started) ctx.go('home', { view: 'wall' });
    });
    ctx.on(start, 'click', () => {
      if (started || locked) return;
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
