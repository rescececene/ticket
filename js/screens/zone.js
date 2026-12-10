// 구역 고르기 — 12-10 밤 사용자가 보낸 진짜 구역 화면대로(설계서 docs/real-20261210.md 3번).
//   회색 바탕(#898989) · 좌석 화면과 같은 회색 도구 줄(← · [잔여좌석보기 | 좌석가격보기] · ↻) · 흰 판 안 배치도(hall.drawHall 그대로).
//   공연 이름 줄 · '좌석등급' 단추 · 구역 단추 · 범례는 없어요(진짜에 없어요). 구역은 그림에서 바로 눌러요 → 'seat'.
// 시험 계약: 구역 조각마다 [data-test="zone"][data-zone="<조각 id>"][data-left="지금 화면에 반영된(늦은) 남은 자리 수"] — 숫자는 화면에 안 보여요.
//   왼쪽 동그란 ← [data-test="zone-back"] '날짜 다시 선택' → 'date'(날짜 화면이 다시 보안문자를 거쳐요).
//   [data-test="left-view"] 잔여좌석보기 · [data-test="price-view"] 좌석가격보기(좌석 화면과 같은 작은 창 — 이 날짜 전체 기준),
//   [data-test="map-refresh"] ↻ (짧은 '잠시만 기다려주세요.' 뒤 data-left 를 지금 것으로).
//   매진 창 '매진되었습니다.' [확인] [data-test="modal-soldout"] → ctx.finish(false, 'soldout').
//   없앤 것(12-10): [data-test="grade"] · [data-test="zone-chip"] · 등급 고르기 · 범례 · 공연 이름 줄.
// 막지 않기(설계서 ★★★ 3): 남은 자리가 0으로 보여도 회색으로 막거나 '좌석이 없다'는 창을 띄우지 않고 언제나 좌석 배치도로 들어가요.
//   구역은 늘 공식 등급색이에요(실제 앱은 잔여석 안내를 안 해요). 색 · 글자는 hall.drawHall 이 그린 그대로 둬요.
//   다만 그 날짜가 진짜 매진(좌석 화면과 같은 판정)이면 이 화면에서도 바로 "매진되었습니다." → 결과예요
//   (12-04 사용자: "자리 다팔리면 바로 매진되었습니다 떠야지" — 12-05 검수 A4-9). 구역을 누르고 넘어가길 기다리는 중이어도 창이 먼저예요.
// 렉: 12-10 사용자 "렉은 거의 없더라 렉은없애줘" → 지금은 chaos.reactionDelay('soft' · 'zone') 가 0 이에요. 0 이면 번쩍임 없이 바로 그려요
//   (배치도 '테두리만 → 칠하기' 연출도 건너뛰어요). 렉이 다시 켜지면(0 보다 크면) 예전처럼 테두리만 보이다 칠해지고,
//   칠해지기 전에 누른 구역은 버리지 않고 칠해지자마자 넘어가요(12-07 밤 "터치 안 됨은 없도록, 대신 렉은 있게").
//   남은 자리(data-left)는 chaos.reactionDelay('count') 만큼 옛날 정보(몇 초마다 한꺼번에 바뀜) — ↻ 를 누르면 지금 것으로.

const STEADY_MS = 10000; // 좌석 화면(seat.js)과 같은 진짜 매진 기준 — 이만큼 넘게 남아 있을 자리가 하나도 없으면 매진
const LOAD_MIN_MS = 50; // ↻ 로딩이 이보다 짧으면 '잠시만 기다려주세요.' 덮개를 안 띄워요(번쩍이지 않게)

export default {
  mount(el, ctx) {
    const { h, ui, hall, sim, chaos, fmt, grades } = ctx;
    const s = ctx.session;
    const date = ctx.dateById(s.date) || ctx.show.dates[0];
    if (!s.date) s.date = date.id;

    let painted = false;
    let early = null; // 배치도가 칠해지기 전에 마지막으로 누른 구역 — 버리지 않고 칠해지자마자 넘겨요
    let busy = false; // 구역을 눌러 넘어가는 중 · ↻ 로딩 중
    let ending = false; // "매진되었습니다."를 띄웠나
    const left = new Map(); // 조각 id → 화면에 반영된 남은 자리 수

    // ── 회색 도구 줄(좌석 화면과 같은 공통 부품: ui.toolbar · ui.round · ui.seg)
    const back = ui.round('back', { label: '날짜 다시 선택', test: 'zone-back' });
    const segs = ui.seg(['잔여좌석보기', '좌석가격보기'], { tests: ['left-view', 'price-view'] });
    const [leftView, priceView] = segs.buttons;
    const reload = ui.round('refresh', { label: '구역 새로고침', test: 'map-refresh' });
    const tool = ui.toolbar(back, segs.el, reload);
    tool.classList.add('zn-tool');

    // ── 흰 판 안 배치도. 칠하기 렉이 0 이면 처음부터 칠해진 채로 그려요(번쩍임 없음)
    const paintWait = Math.max(0, Number(chaos.reactionDelay('soft')) || 0);
    const slowPaint = paintWait >= 16;
    const map = hall.drawHall(ctx.svg, { outline: slowPaint });
    const board = h('div', { class: 'zn-board' }, map.el);

    el.append(tool, h('div', { class: 'zn-stage' }, board));

    // 남은 자리 수는 시험용 data-left 에만 적어요(화면엔 안 보여요 — 0이어도 회색으로 막지 않아요)
    function refresh() {
      for (const { z, g } of map.zones.values()) g.dataset.left = String(left.get(z.id) ?? 0);
    }

    let shownAt = -Infinity; // 화면에 반영된 남은 자리 정보의 시각(몇 초마다 한꺼번에 바뀌고, 거꾸로 가지 않아요)
    const load = (at) => {
      shownAt = Math.max(shownAt, at);
      for (const z of hall.ZONES) left.set(z.id, sim.leftByZone(s.date, z.id, shownAt));
      refresh();
    };
    const update = (t) => load(t - chaos.reactionDelay('count'));
    update(ctx.clock.now());
    ctx.every(2000, update);

    // ── 그 날짜가 진짜 매진이면 바로 "매진되었습니다." [확인] → 결과(실패 'soldout') — 좌석 화면(seat.js soldOutNow)과 같은 판정
    const soldOutNow = (t) => t >= sim.sellOutAt(s.date) && sim.realLeft(s.date, t, { before: 0, keepMs: STEADY_MS }) === 0;
    async function endSoldOut() {
      ending = true;
      // 12-07: '매진되었습니다.' 아래 작은 한 줄(멤버 말투 — ctx.show.soldoutLines). 시험은 첫 줄(.modal-body)만 읽어요.
      const lines = (ctx.show && ctx.show.soldoutLines) || [];
      const say = lines.length ? lines[Math.floor(ctx.rng.next() * lines.length)] : '';
      const body = document.createDocumentFragment();
      body.append(h('p', { class: 'modal-body' }, '매진되었습니다.'));
      if (say) body.append(h('p', { class: 'modal-line', 'data-test': 'soldout-line' }, say));
      const v = await ctx.modal({ body, actions: [{ label: '확인', value: 'soldout', main: true }], className: 'st-alert' });
      if (v === 'soldout') ctx.finish(false, 'soldout');
    }
    const watchSold = (t) => {
      if (ending || !ctx.alive()) return;
      if (soldOutNow(t)) endSoldOut();
    };
    watchSold(ctx.clock.now()); // 들어올 때 이미 매진이면 들어오자마자 떠요
    ctx.every(1000, watchSold);

    // 렉이 켜져 있을 때만: 배치도는 테두리만 먼저 보이다 조금 뒤 칠해져요. 칠해지기 전에 누른 구역은 기억했다가 칠해지자마자 넘어가요.
    const doPaint = () => {
      painted = true;
      if (slowPaint) map.paint(true);
      if (early) {
        const id = early;
        early = null;
        enter(id);
      }
    };
    if (slowPaint) {
      ctx.after(paintWait, () => {
        if (paintWait >= 50) ctx.lag('paint', paintWait, 1); // 0.05초 안쪽은 결과 화면에 '0.0초' 줄이 생기니 안 적어요
        doPaint();
      });
    } else doPaint();

    // 남은 자리가 0으로 보여도 막지 않고 언제나 좌석 배치도로 들어가요(설계서 ★★★ 3). 휠체어 조각도 그 좌석 화면으로 가요(민트 · 별도 예매).
    async function enter(zoneId) {
      if (busy || ending) return;
      // 배치도가 아직 안 칠해졌으면 누름을 기억했다가 칠해지자마자 넘어가요(늦게 먹힐 뿐 버려지지 않아요 — 12-07 밤)
      if (!painted) {
        early = zoneId;
        return;
      }
      const z = hall.zoneById(zoneId);
      if (!z) return;
      ctx.bump('tries');
      busy = true;
      const wait = chaos.reactionDelay('zone');
      if (wait > 0) {
        ctx.lag('tap', wait, 1);
        await ctx.sleep(wait);
      }
      if (ending) return; // 기다리는 사이 매진 창이 떴어요 — 넘어가지 않아요([확인] → 결과)
      s.zone = z.id;
      const ok = await ctx.go('seat');
      if (!ok && ctx.alive()) busy = false; // 다른 이동과 겹쳐 못 갔으면 다시 누를 수 있게
    }

    // ← 날짜 다시 선택(보안문자 ← 와 같아요 — 렉 없이 바로). 구역을 누르고 넘어가는 중이거나 매진 창이 떠 있으면 무시해요.
    ctx.on(back, 'click', () => {
      if (busy || ending) return;
      ctx.go('date');
    });

    ctx.tap(map.el, (ev) => {
      const g = ev.target.closest('[data-zone]');
      if (g) enter(g.dataset.zone);
    });
    ctx.on(map.el, 'keydown', (ev) => {
      if (ev.key !== 'Enter' && ev.key !== ' ') return;
      const g = ev.target.closest('[data-zone]');
      if (!g) return;
      ev.preventDefault();
      enter(g.dataset.zone);
    });

    // ── ↻ 지금 것으로(좌석 화면 ↻ 와 같아요 — 내가 고른 행동이라 로딩 시간은 렉으로 빼지 않고 횟수만 적어요)
    ctx.on(reload, 'click', async () => {
      if (busy || ending) return;
      busy = true;
      const wait = Math.max(0, Number(chaos.reactionDelay('refresh')) || 0);
      if (wait >= LOAD_MIN_MS) {
        const l = ctx.loading('잠시만 기다려주세요.');
        await ctx.sleep(wait);
        l.close();
        ctx.lag('remap', 0, 1);
      }
      busy = false;
      if (!ctx.alive()) return;
      load(ctx.clock.now());
      watchSold(ctx.clock.now()); // 진짜 매진이면 바로 "매진되었습니다."
    });

    // ── 잔여좌석보기 / 좌석가격보기(좌석 화면과 같은 작은 창 · 같은 글). 구역 화면에서는 이 날짜 전체 기준이에요.
    ctx.on(leftView, 'click', () => {
      if (ending) return;
      const n = sim.leftByGrade(s.date, shownAt);
      const body = h(
        'div',
        { class: 'st-body' },
        // 휠체어석은 앱에서 안 팔아서(별도 예매) 숫자 대신 '별도 예매'(12-05)
        h('dl', { class: 'st-list' }, ['vip', 'general', 'wheel'].flatMap((id) => [h('dt', h('i', { class: 'st-dot', 'data-grade': id }), grades[id].label), h('dd', id === 'wheel' ? '별도 예매' : fmt.seats(n[id]))])),
      );
      ctx.modal({ title: '잔여좌석', body, actions: [{ label: '확인', value: 'ok', main: true }], closable: true, className: 'st-pop' });
    });
    ctx.on(priceView, 'click', () => {
      if (ending) return;
      const body = h(
        'div',
        { class: 'st-body' },
        h(
          'dl',
          { class: 'st-list' },
          ['vip', 'general'].flatMap((id) => [h('dt', h('i', { class: 'st-dot', 'data-grade': id }), grades[id].label), h('dd', fmt.won(grades[id].price))]),
        ),
        h('p', { class: 'st-small' }, '※ 휠체어석 등급별 가격도 일반 좌석과 동일합니다.'),
      );
      ctx.modal({ title: '좌석가격', body, actions: [{ label: '확인', value: 'ok', main: true }], closable: true, className: 'st-pop' });
    });
  },
  unmount() {},
};
