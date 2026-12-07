// 대기열 — 실제 앱 대기 화면(설계서 ★★★ 4번 새 캡처) 그대로예요(흰 바탕).
//   큰 두 줄 제목("접속 인원이 많아 대기 중입니다." 검정 / "조금만 기다려주세요." 보라) · 회색 공연 이름(두 줄까지)
//   → 흰 카드(나의 대기순서 · 아주 큰 숫자 · 굵은 보라 막대 · 옅은 줄 · 현재 대기인원 · 예매율 ⓘ) → 회색 점 목록 두 줄.
//
// 시험 계약(누를 것은 예매율 옆 ? 하나뿐이에요. 차례가 오면 저절로 'date' 로 넘어가요)
//   [data-test="queue-ahead"]     큰 숫자: 글자는 나의 대기순서(앞 사람 수 + 1), data-ahead 에 앞 사람 수
//   [data-test="queue-bar"]       막대. data-p = 보라가 찬 정도(0.02~1 = 1 − 지금 순번 ÷ 처음 순번)
//   [data-test="queue-waiting"]   현재 대기인원('12,345명'), data-n 에 숫자
//   [data-test="queue-rate"]      예매율('37%'), data-rate 에 0~100 정수(= sim.soldShare 를 % 로)
//   [data-test="queue-rate-help"] 예매율 옆 ? — 누르면 말풍선 [data-test="queue-rate-tip"] 이 열리고 다시 누르면 닫혀요
//
// 하는 일
//   1초 + chaos.reactionDelay('queueTick')(들쭉날쭉)마다 순번을 물어요. chaos.queueHiccup(t) 이 true 면 그때는 숫자를
//   안 바꿔요(멈칫). 렉이 꺼져 있으면(?chaos=0) 1초마다. 숫자는 늘 진하게 보여요(흐려지는 깜빡임 없음 — css/queue.css).
//   차례가 오면(멈칫과 상관없이) 바로 'date' 로 가요. 들어올 때 이미 차례면 바로 가요.
//   다른 앱에 갔다 와도 60초 안이면 그대로예요. 60초 넘게 나가 있었으면 sim.pushBack(… force)으로 뒤로 밀려요(재접속).
//   뒤로 가기는 app.js 가 맨 뒤로 보내 줘요(data.reason 'back'). 새로고침은 처음 화면으로 가요(12-05). 안내 글은 따로 안 띄워요(실제 화면처럼).
//   '대기열 멈칫' 렉 기록은 chaos.queueHiccup 이 숫자가 한참 멈출 때 'queue' 로 바로 적어요.
//   '현재 대기인원' = sim.queueAt 의 crowd(같은 시각이면 누구에게나 같음 — 처음 그린 때 5천 아래(3,600~4,800)에서 시작해 내 차례가 거의 올 때 5만 — 내 기다림에 맞춰 늘기만 해요(12-07, crowdFor). 내 순번보다 작게는 안 보여요).

const POLL_MS = 1000; // 순번을 다시 묻는 기본 간격(흉내 시간)
const RETRY_MS = 300; // 다른 이동과 겹쳐 못 넘어갔을 때 다시 해 보는 간격
const AWAY_MS = 60000; // 이보다 오래 다른 앱에 가 있었으면 뒤로 밀려요
const BAR_MIN = 0.02; // 막대 최소(2%)
const TIP_TEXT = '전체 좌석 중 예매된 좌석 비율이에요.';

/** 예매율(0~1) → 화면 정수 %. 다 안 팔렸으면 99% 를 넘지 않고, 하나라도 팔렸으면 0% 로 내리지 않아요(0.5% 아래도 1% — 12-05 검수).
 *  결과 화면 '들어갔을 때 이미 ○%가 팔려 있었어요'(resultcard.js soldPct)도 같은 규칙이에요. */
export function ratePct(share) {
  const x = Math.max(0, Math.min(1, Number(share) || 0));
  if (x >= 1) return 100;
  if (x > 0 && x < 0.005) return 1;
  return Math.min(99, Math.round(x * 100));
}

import { shownRank, shownWaiting, crowdFor } from '../sim.js';
export default {
  mount(el, ctx) {
    const { h, fmt, sim, clock, chaos, show } = ctx;
    const s = ctx.session;
    if (!s.ticket) s.ticket = sim.joinQueue(s.log.open.lateMs ?? 1000, clock.now());
    const ticket = s.ticket;
    if (s.log.queue.rank == null) s.log.queue.rank = ticket.rank;

    // ── 그리기 ──
    const num = h('p', { class: 'q-num num', 'data-test': 'queue-ahead' }, '');
    const fill = h('i', { class: 'q-fill' });
    const bar = h('div', { class: 'q-bar', 'data-test': 'queue-bar', role: 'progressbar', 'aria-label': '대기 진행', 'aria-valuemin': '0', 'aria-valuemax': '100' }, fill);
    const waiting = h('b', { class: 'q-val num', 'data-test': 'queue-waiting' }, '');
    const rate = h('b', { class: 'q-val num', 'data-test': 'queue-rate' }, '');
    const help = h('button', { type: 'button', class: 'q-help', 'data-test': 'queue-rate-help', 'aria-label': '예매율 설명', 'aria-expanded': 'false', 'aria-controls': 'q-tip' }, '?');
    const tip = h('span', { class: 'q-tip', id: 'q-tip', role: 'tooltip', 'data-test': 'queue-rate-tip', hidden: true }, TIP_TEXT);

    // 12-04 사용자: "반응(초) 띄어줘" "대기열에서" · "0.01단위가 가장작은거같아" → 0.001초까지 — 순번을 정한 내 반응(켜진 뒤 마지막 누름, open.js)
    // 12-04 사용자: "lte, wifi 속도" — 통신을 이 폰에서 실제로 쟀으면(open.js netSource 'probe') 뒤에 ' · 통신 0.042초'(편도)를 붙여요
    // 새로고침으로 이어 온 판은 openInfo 가 비어 있어요 → 결과 화면처럼 기록(log.open)에서 채워요(12-04 검토)
    const lo = s.log && s.log.open;
    const oi = s.openInfo || (lo && Number.isFinite(lo.reactMs) ? lo : null);
    const reactMs = oi && Number.isFinite(oi.reactMs) ? oi.reactMs : null;
    const netMs = oi && oi.netSource === 'probe' && Number.isFinite(oi.netMs) ? oi.netMs : null;
    const sec = (ms) => (Math.round(ms) / 1000).toFixed(3);
    const reactLine = reactMs == null ? null : h('p', { class: 'q-react num', 'data-test': 'queue-react' }, `내 반응 ${sec(reactMs)}초${netMs == null ? '' : ` · 통신 ${sec(netMs)}초`}`);

    el.append(
      h('div', { class: 'head q-head' }, h('p', { class: 'head-title' }, '접속 인원이 많아 대기 중입니다.'), h('p', { class: 'head-accent' }, '조금만 기다려주세요.'), h('p', { class: 'head-desc' }, show.title)),
      h(
        'section',
        { class: 'card q-card', 'aria-label': '나의 대기순서' },
        h('p', { class: 'q-label' }, '나의 대기순서'),
        num,
        bar,
        h(
          'div',
          { class: 'q-rows' },
          h('div', { class: 'q-row' }, h('span', { class: 'q-key' }, '현재 대기인원'), waiting),
          h('div', { class: 'q-row' }, h('span', { class: 'q-key' }, '예매율', h('span', { class: 'q-help-wrap' }, help, tip)), rate),
        ),
        reactLine,
      ),
      h('ul', { class: 'dots q-dots' }, h('li', '잠시만 기다려주시면, 예매하기 페이지로 연결됩니다.'), h('li', '새로고침 하거나 재접속 하시면 대기순서가 초기화 되어 대기시간이 더 길어집니다.')),
      // 11-27 사용자: "대기열은 연습이니 너무 신경 쓰지 말고 과정을 연습하는 거라고 띄우고 싶어"
      h('p', { class: 'q-practice', 'data-test': 'queue-practice' }, '대기열 숫자는 연습이니 신경 쓰지 말고, 예매 과정에 익숙해져 보세요!'),
    );

    let crowdFrom = null; // '현재 대기인원' 시작점 — 이 화면을 처음 그린 때(흉내 ms)
    let crowdTop = 0; // 지금까지 보인 가장 큰 값(뒤로 밀려도 줄지 않게)
    const render = (st, t) => {
      const ahead = st.ahead;
      const mine = ahead + 1; // 나의 대기순서
      const first = Math.max(1, (Number(ticket.ahead0) || 0) + 1); // 처음 순번
      const p = Math.max(BAR_MIN, Math.min(1, 1 - mine / first));
      const shown = shownRank(ahead) ?? mine; // 보이는 순번(실제의 0.15배 — 12-06)
      num.textContent = fmt.num(shown);
      num.dataset.ahead = String(ahead);
      // 처음 그린 숫자를 적어 둬요 → 결과 화면 '처음 대기 순서' · 순위 서버 queue_rank 가 이 숫자(12-05 검수: 결과가 화면에서 본 적 없는
      // [예매하기] 순간 순번이라 3~7% 컸어요). 새로고침·뒤로 가기로 다시 와도 log 는 이어져서 처음 값 그대로예요.
      // 대기 화면을 건너뛴 판(open.js skipQueue)이나, 들어오자마자 차례라 기다리지 않은 판은 안 적어요 → 결과는 누른 순간 순번(예전 그대로).
      const q = s.log.queue;
      if (q.firstShown == null && !st.done && !(s.log.open && s.log.open.skipQueue)) q.firstShown = shown;
      fill.style.width = `${(p * 100).toFixed(2)}%`;
      bar.dataset.p = p.toFixed(3);
      bar.setAttribute('aria-valuenow', String(Math.round(p * 100)));
      // 12-07: 처음 그린 때 5천 아래(3,600~4,800) → 내 기다림의 92%가 지나면 5만 — 시간에 고르게 · 줄지 않게(sim crowdFor)
      if (crowdFrom == null) crowdFrom = t;
      crowdTop = Math.max(crowdTop, crowdFor(t, crowdFrom, st.entryAt, ticket.rank));
      const people = shownWaiting({ ...st, crowd: crowdTop });
      if (q.firstWaiting == null && !st.done && !(s.log.open && s.log.open.skipQueue)) q.firstWaiting = people; // 처음 그린 '현재 대기인원'(시험이 봐요)
      waiting.textContent = fmt.people(people);
      waiting.dataset.n = String(people);
      const pct = ratePct(sim.soldShare(t));
      rate.textContent = `${pct}%`;
      rate.dataset.rate = String(pct);
    };

    // ── 예매율 ? 말풍선(누르면 열리고, 다시 누르면 닫혀요. 다른 곳을 눌러도 닫혀요) ──
    const setTip = (open) => {
      tip.hidden = !open;
      help.setAttribute('aria-expanded', String(open));
      help.classList.toggle('is-on', open);
    };
    ctx.on(help, 'click', (ev) => {
      ev.stopPropagation();
      setTip(tip.hidden);
    });
    ctx.on(document, 'click', (ev) => {
      if (!tip.hidden && !tip.contains(ev.target)) setTip(false);
    });

    // ── 순번 묻기 ──
    let leaving = false;
    const goNext = () => {
      if (leaving) return;
      leaving = true;
      ctx.go('date').then((ok) => {
        if (ok || !ctx.alive()) return;
        leaving = false; // 다른 이동 중이었으면 조금 뒤 다시
        ctx.after(RETRY_MS, poll);
      });
    };

    function schedule() {
      const extra = chaos.on ? Math.max(0, Number(chaos.reactionDelay('queueTick')) || 0) : 0;
      ctx.after(POLL_MS + extra, poll);
    }

    function poll() {
      if (leaving) return;
      if (document.hidden) {
        schedule(); // 나가 있는 동안은 묻지 않아요(돌아오면 이어서)
        return;
      }
      const t = clock.now();
      const st = sim.queueAt(ticket, t);
      if (st.done) {
        render(st, t);
        goNext();
        return;
      }
      // 멈칫이면 숫자 그대로. '터치 안 됨'으로 멈춘 동안도 그대로였다가 풀리면 한꺼번에 바뀌어요.
      if (!chaos.frozen && !chaos.queueHiccup(t)) render(st, t);
      schedule();
    }

    const t0 = clock.now();
    const st0 = sim.queueAt(ticket, t0);
    render(st0, t0);
    if (st0.done && !document.hidden) goNext();
    else schedule();

    // ── 다른 앱에 갔다 오기: 60초 넘게 나가 있었을 때만 뒤로 밀려요(잠깐 알림 보는 건 괜찮아요) ──
    let hiddenAt = document.hidden ? clock.now() : null;
    ctx.on(document, 'visibilitychange', () => {
      if (leaving) return;
      const t = clock.now();
      if (document.hidden) {
        if (hiddenAt == null) hiddenAt = t;
        return;
      }
      const away = hiddenAt == null ? 0 : t - hiddenAt;
      hiddenAt = null;
      if (away > AWAY_MS) {
        // 오래 나가 있었으면 재접속으로 봐요 — 그사이 차례가 왔어도 다시 줄을 서요(보장도 없어져요)
        sim.pushBack(ticket, t, undefined, { force: true });
        ctx.bump('pushedBack');
        ctx.lag('refresh', 0, 1);
      }
      const st = sim.queueAt(ticket, t);
      render(st, t);
      if (st.done) goNext();
    });
  },
  unmount() {},
};
