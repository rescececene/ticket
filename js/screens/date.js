// 날짜·회차 고르기 — 실제 예매 앱의 '날짜 선택' 화면 그대로예요(설계서 ★★ ② 캡처).
//   어두운 사진 띠(점 넷 · 공연 이름 · 장소) → 달력 2027.02(19·20·21만 고를 수 있어요, 고른 날은 보라 동그라미)
//   → 회색 안내 띠 두 줄 → 회차 줄 "1회" + 보라 알약 [선택 >].
//   잔여석 숫자는 어디에도 안 보여요(실제 안내 "본 공연은 잔여석 안내서비스를 제공하지 않습니다." 그대로).
//
// 시험 계약
//   날짜 칸 [data-test="date"][data-date="0219|0220|0221"][data-left="남은 자리 수"] — data-left 는 사람에게 안 보이는 값이에요.
//   회차 줄 [선택 >] [data-test="next"] — 날짜를 고르면 생겨요. 매진이어도 회색 '매진'으로 막지 않고 언제나 보안문자로 넘어가요
//   (설계서 ★★★ 3: 날짜·등급·구역 어디서도 막지 않고 좌석 배치도까지 들어가요). 매진 안내는 좌석 화면이 해요("매진되었습니다.").
// 렉(극한의 현장감)
//   고를 수 있는 날이 늦게 살아나요(paint) · 날짜를 누르면 회차 줄이 늦게 떠요(date) · [선택 >]은 늦게 먹혀요(ctx.tap).

const WEEK = ['일', '월', '화', '수', '목', '금', '토'];
const SLIDES = 4; // 사진 띠에서 넘어가는 그림 수(점 넷)
const LATE_PAINT = 0.4; // 고를 수 있는 날이 늦게 살아날 확률(렉이 켜져 있을 때)

export default {
  mount(el, ctx) {
    const { h, ui, sim, chaos, show } = ctx;
    const s = ctx.session;
    const [y, m] = show.dates[0].ymd.split('-').map(Number);
    const byDay = new Map(show.dates.map((d) => [Number(d.ymd.slice(8, 10)), d]));
    const ageMs = () => (chaos.on ? Math.max(0, Number(chaos.reactionDelay('count')) || 0) : 0); // 몇 초마다 한꺼번에 바뀌는 옛날 정보

    let picked = null; // 고른 날짜 id
    let painted = false; // 고를 수 있는 날이 살아났나
    let early = null; // 살아나기 전에 마지막으로 누른 날 — 버리지 않고 살아나자마자 골라요
    let busy = false; // [선택 >] 처리 중
    let token = 0; // 날짜를 여러 번 누르면 마지막 것만
    let pill = null;

    // ── 어두운 사진 띠 ──────────────────────────────
    const hero = h(
      'section',
      { class: 'dt-hero', 'aria-label': '공연 사진' },
      h('div', { class: 'dt-track', 'aria-hidden': 'true' }, [...Array(SLIDES).keys(), 0].map((k) => h('div', { class: `dt-slide dt-slide-${k}` }))),
      h('div', { class: 'dt-dots', 'aria-hidden': 'true' }, [...Array(SLIDES)].map(() => h('i'))),
      h('p', { class: 'dt-title' }, show.title),
      h('p', { class: 'dt-venue' }, show.venue),
    );

    // ── 달력 ────────────────────────────────────────
    const firstDow = new Date(y, m - 1, 1).getDay();
    const lastDay = new Date(y, m, 0).getDate();
    const grid = h('div', { class: 'dt-days is-loading', role: 'group', 'aria-label': `${y}년 ${m}월` });
    const opens = [];
    for (let i = 0; i < firstDow; i++) grid.append(h('span', { class: 'dt-day', 'aria-hidden': 'true' }));
    for (let day = 1; day <= lastDay; day++) {
      const sun = (firstDow + day - 1) % 7 === 0;
      const d = byDay.get(day);
      const num = h('span', { class: 'dt-num' }, String(day));
      if (!d) {
        grid.append(h('span', { class: sun ? 'dt-day is-sun' : 'dt-day', 'aria-hidden': 'true' }, num));
        continue;
      }
      const btn = h(
        'button',
        { type: 'button', class: sun ? 'dt-day is-open is-sun' : 'dt-day is-open', 'data-test': 'date', 'data-date': d.id, 'data-left': '0', 'aria-pressed': 'false', 'aria-disabled': 'true', 'aria-label': d.label },
        num,
      );
      grid.append(btn);
      opens.push({ d, btn, left: 0 });
    }
    const cal = h(
      'section',
      { class: 'dt-cal' },
      h('p', { class: 'dt-month' }, show.month || `${y}.${String(m).padStart(2, '0')}`),
      h('div', { class: 'dt-week', 'aria-hidden': 'true' }, WEEK.map((w) => h('span', w))),
      grid,
    );

    // ── 회색 안내 띠 · 회차 줄 ───────────────────────
    const notice = ui.notice([
      ['play-circle', '예매대기가 불가한 상품입니다.'],
      ['dot', '본 공연은 잔여석 안내서비스를 제공하지 않습니다.'],
    ]);
    notice.classList.add('dt-notice');
    const rounds = h('div', { class: 'dt-rounds' });

    el.append(hero, cal, notice, rounds);

    // ── 남은 자리(몇 초 늦은 정보) — 시험용 data-left 에만 적어요(화면엔 안 보이고, 막지도 않아요) ──
    const update = (t) => {
      const view = t - ageMs();
      for (const o of opens) {
        o.left = sim.leftByDate(o.d.id, view);
        o.btn.dataset.left = String(o.left);
      }
    };

    // ── 날짜 고르기 ─────────────────────────────────
    const showRound = () => {
      pill = ui.pill('선택', { test: 'next' });
      rounds.replaceChildren(h('div', { class: 'dt-round' }, h('span', { class: 'dt-round-name' }, show.round || '1회'), pill));
    };

    const choose = async (id, instant) => {
      picked = id;
      for (const o of opens) o.btn.setAttribute('aria-pressed', String(o.d.id === id));
      const my = ++token;
      pill = null;
      rounds.replaceChildren();
      // 회차 목록이 늦게 와요(chaos 가 잃은 시간을 스스로 적어요)
      const wait = instant || !chaos.on ? 0 : Math.max(0, Number(chaos.reactionDelay('date')) || 0);
      if (wait > 0) {
        rounds.append(h('div', { class: 'dt-round is-wait' }, h('div', { class: 'spinner dt-spin', 'aria-hidden': 'true' })));
        await ctx.sleep(wait);
        if (my !== token) return;
      }
      showRound();
    };

    ctx.on(grid, 'click', (ev) => {
      const btn = ev.target.closest('button[data-test="date"]');
      if (!btn || busy) return;
      // 달력이 아직 안 살아났으면 누른 날을 기억했다가 살아나자마자 골라요(늦게 먹힐 뿐 버려지지 않아요 — 12-07 밤 "터치 안 됨은 없도록, 대신 렉은 있게")
      if (!painted) {
        if (opens.some((o) => o.d.id === btn.dataset.date)) early = btn.dataset.date;
        return;
      }
      if (btn.dataset.date === picked) return; // 이미 고른 날을 또 누르면 그대로(회차 줄을 다시 불러오지 않아요)
      choose(btn.dataset.date, false);
    });

    // ── [선택 >] — 매진이어도 막지 않아요(좌석 화면에서 "매진되었습니다."를 보여 줘요) ──
    ctx.tap(rounds, (ev) => {
      const b = ev.target.closest('[data-test="next"]');
      if (!b || b !== pill || busy || !picked) return;
      busy = true;
      const id = picked;
      s.date = id;
      ctx.log({ dateId: id });
      ctx.go('captcha').then((ok) => {
        if (!ok && ctx.alive()) busy = false; // 다른 이동과 겹쳐 못 갔으면 다시 누를 수 있게
      });
    });

    // ── 늦게 살아나는 달력 ───────────────────────────
    update(ctx.clock.now());
    ctx.every(1000, update);
    (async () => {
      // 가끔 달력은 떴는데 고를 수 있는 날이 늦게 살아나요(그동안 눌러도 안 먹어요). 잃은 시간은 chaos 가 적어요.
      const ms = chaos.on && ctx.rng.chance(LATE_PAINT) ? Math.max(0, Number(chaos.reactionDelay('paint')) || 0) : 0;
      if (ms > 0) {
        // '터치 안 됨'·접속자 많음 창이 있으면 그게 끝난 뒤부터 세요(두 렉이 겹쳐 두 번 빠지지 않게 — 12-05 검수 A4-6)
        await chaos.whenCalm();
        await ctx.sleep(ms);
      }
      painted = true;
      grid.classList.remove('is-loading');
      for (const o of opens) o.btn.removeAttribute('aria-disabled');
      if (early) choose(early, false);
      else if (s.date && opens.some((o) => o.d.id === s.date)) choose(s.date, true);
      update(ctx.clock.now());
    })();
  },
  unmount() {},
};
