// 좌석 배치도 — 설계서 ★★ ④ 그대로(흰 바탕).
//   회색 도구 줄: 왼쪽 동그란 ← · 가운데 [잔여좌석보기 | 좌석가격보기] · 오른쪽 동그란 ↻
//   "* F1 구역의 좌석 배치도 입니다." → 왼쪽 "F1구역 1열" 줄 이름 + 작은 네모 칸(살 수 있는 자리 연두 · 팔린 자리 옅은 회색), 통로 간격, 가로 밀기
//   오른쪽 아래 청록 "원하는 좌석이 없다면? ▷" → 다른 구역 선택 / 자동배정
//   연두 칸을 누르면 선택 표시 + 아래에 좌석 정보·[좌석선택완료] 띠가 올라와요. 1인 1매라 한 자리만.
// 시험 계약: 좌석마다 [data-test="seat"][data-seat="F1-2-5"][data-sold="0|1"](화면에 보이는 대로), 고른 좌석엔 [data-mine="1"],
//   [data-test="next"][data-quick="1"] 좌석선택완료(고르기 전엔 .is-off), [data-test="back"] ← 구역 다시 고르기 → 'zone',
//   [data-test="map-refresh"] ↻, [data-test="left-view"] 잔여좌석보기, [data-test="price-view"] 좌석가격보기,
//   [data-test="more"] 원하는 좌석이 없다면? → 창의 [data-test="modal-zone"] 다른 구역 · [data-test="modal-auto"] 자동배정(→ '이런 거에 의존하지 마세요..ㅠㅠ' 안내만, 배정은 안 해요).
//   '이미 선택된 좌석입니다.'는 ctx.modal(확인 단추 main).
// 렉(설계서 '극한의 현장감' 4·5·6·9):
//   - 지도는 (지금 − chaos.reactionDelay('stale')) 때 모습이에요. 몇 초마다 한꺼번에 툭 바뀌고, 늘 몇 초 늦어요
//     → 비어 보여도 이미 팔린 자리가 있어요. 실제로 기다린 시간은 아니라서 렉 기록은 횟수만(ctx.lag('stale', 0, 1)).
//   - ↻ 누르면 chaos.reactionDelay('refresh') 만큼 로딩 뒤 최신(조금 전)으로. 내가 고른 행동이라 로딩 시간은 렉으로 빼지 않고
//     횟수만 적어요(ctx.lag('remap', 0, 1) — 결과 화면 '좌석 새로고침').
//   - 칸은 회색 테두리만 먼저 보이고 chaos.reactionDelay('paint') 뒤 아무 칸이나 무작위로 조각조각 칠해져요(11-27 사용자: "위에서부터 로딩되는 거 좀 그러네, 랜덤으로").
//     아직 안 칠해진 칸은 눌러도 반응이 없어요(칠해진 칸만 눌려요). '터치 안 됨'·접속자 많음 창이 있으면 칠하기는 그게 끝난 뒤부터예요(chaos.whenCalm).
//   - '터치 안 됨'(chaos.frozen) 동안은 지도도 안 바뀌어요(풀리면 다음 차례에 한꺼번에).
//   - 좌석을 누르면 chaos.reactionDelay('seat')(0.06~0.13초) 뒤 sim.check → 실패면 '이미 선택된 좌석입니다.'
//     그사이 또 누르면(광클) 조금 더 늦어져요(한 번에 0.08초 · 최대 0.16초). 늦음이 0.2초 넘을 때만 '버튼 늦게 먹힘'으로 적어요.
//     이 화면에서 확인을 통과한 칸은 기억해 둬요(↻ 전까지) — 풀었다 다시 고르면 새로 판정하지 않아요(내 자리에 이선좌가 안 떠요).
//     고른 지 0.4초 안에 같은 칸을 또 누른 건 광클로 보고 풀지 않아요.
//   - [좌석선택완료](짧은 누름 — 첫 터치 무시·누를 때 멈춤 없음) → 서버 확인 chaos.reactionDelay('confirm')(0.15~1.5초)
//     — 0.3초 넘을 때만 '잠시만 기다려주세요.' 덮개 → sim.tryGrab → 성공하면 session.seats · session.heldAt → 'pay'(넘어갈 때 덮개 없음).
//     확인 중에 좌석 선택 8분이 끝났으면(tryGrab 'timeout') 이선좌 창 없이 그대로 — 시간 초과 창은 app.js 가 띄워요.
// 진짜 매진(그 날짜가 다 팔렸고, 한동안 남아 있을 자리가 하나도 없음)이어도 막지 않고 이 화면에 들어와요(★★★ 3).
//   - 그 날짜가 다 팔리면 바로 "매진되었습니다." [확인]([data-test="modal-soldout"]) → ctx.finish(false, 'soldout').
//     들어올 때 이미 매진이면 들어오자마자 떠요(12-04 사용자: "자리 다팔리면 바로 매진되었습니다 떠야지").
//     예전의 '옛 배치도 연두 칸 몇 개 · 3번 실패 · 20초 기다리기'는 없앴어요 — 매진인데 연두로 보이는 가짜 칸은 없어요.
//   - 늦은 지도(최대 십몇 초 옛 정보)가 따라잡기를 기다리지 않아요. 창을 띄우기 전에 지도를 지금 것으로 한 번에 다시 그려요
//     — 창 뒤에 연두 칸이 남아 '자리가 보이는데 매진?'이 되지 않게(12-05 검수 A2-2). 1초마다 · ↻ 뒤 · 실패 창을 닫은 뒤에 봐요.
//   - 좌석을 고른 채여도 진짜 매진이면 고른 칸을 풀고 바로 띄워요(고른 칸은 아직 내 자리가 아니에요 — 잡기는 [좌석선택완료] 때).
//     누르고 기다리는 중·확인 중·다른 창이 떠 있으면 끝난 뒤에 띄워요.
// 기록: ctx.bump('tries') 시도, ctx.bump('missed') 놓침, ctx.lag('sold', 0, 1) 이선좌 횟수, 들어왔는데 빈자리가 없으면 session.log.zone.empty += 1,
//   자리를 잡으면 session.heldAt = 잡은 시각(흉내 시각 ms).

const CELL = 20; // 칸 크기(px)
const GAP = 4; // 칸 사이
const AISLE = 12; // 통로 더 띄우기
const PITCH = CELL + GAP;
const STEADY_MS = 10000; // 이만큼 넘게 남아 있을 자리가 하나도 없으면 진짜 매진(몇 초짜리 풀린 표는 안 쳐요) — 진짜 매진이면 기다리지 않고 바로 "매진되었습니다."
const MASH_MS = 80; // 좌석 광클 벌(한 번에) — 최대 두 번까지(0.16초). 예전 0.35초 × 4번은 좌석 늦음(0.06~0.13초)의 몇 배였어요(12-05 검수 A4-2)
const MASH_KEEP_MS = 400; // 고른 지 이만큼 안에 같은 칸을 또 누르면 광클로 보고 풀지 않아요(12-05 검수 A6-1)
const TAP_LAG_MS = 200; // 누름 늦음이 이만큼 넘을 때만 '버튼 늦게 먹힘'으로 적어요(다른 단추와 같은 기준 — 12-05 검수 A4-5)
const CONFIRM_COVER_MS = 300; // [좌석선택완료] 확인이 이보다 짧으면 '잠시만 기다려주세요.' 덮개를 안 띄워요(번쩍이지 않게 — 12-05 검수 A4-1)

export default {
  mount(el, ctx) {
    const { h, hall, sim, clock, chaos, fmt, grades } = ctx;
    const s = ctx.session;
    const zone = hall.zoneById(s.zone) || hall.ZONES[0];
    s.zone = zone.id;
    const pieces = hall.mapPieces(zone.id);
    const grid = hall.seatGrid(zone.id);
    const gradeOf = (zid) => {
      const z = hall.zoneById(zid);
      return z.grade === 'wheel' ? 'wheel' : z.grade;
    };

    let mapAt = 0; // 지도에 보이는 정보의 시각
    let picked = null; // 고른 좌석 id(1인 1매)
    let pickedAt = -Infinity; // 고른 시각(흉내 ms) — 이보다 MASH_KEEP_MS 안에 같은 칸을 또 누르면 광클
    const passed = new Set(); // 이 화면에서 sim.check 를 통과한 칸(↻ 로 지도를 새로 받을 때까지) — 다시 고르면 새로 판정하지 않아요
    let pending = null; // 눌러 놓고 반응을 기다리는 좌석
    let extraTaps = 0; // 기다리는 사이 더 누른 횟수(광클)
    let busy = false;
    let popup = false; // '이미 선택된 좌석입니다.' 같은 창이 떠 있나
    let ending = false; // "매진되었습니다."를 띄웠나
    const known = new Set(); // 눌러 봐서 팔린 걸 안 좌석(지도를 새로 받기 전까지 회색)
    const cells = new Map(); // 좌석 id → 단추
    const rowEls = [];

    /** 진짜 매진: 그 날짜가 한 번 다 팔렸고, 지금 STEADY_MS 넘게 남아 있을 자리가 하나도 없어요(몇 초짜리 풀린 표만 가끔). */
    const soldOutNow = (t) => t >= sim.sellOutAt(s.date) && sim.realLeft(s.date, t, { before: 0, keepMs: STEADY_MS }) === 0;

    // ── 회색 도구 줄(공통 부품: ui.toolbar · ui.round · ui.seg)
    const { ui } = ctx;
    const back = ui.round('back', { label: '구역 다시 선택', test: 'back' });
    const segs = ui.seg(['잔여좌석보기', '좌석가격보기'], { tests: ['left-view', 'price-view'] });
    const [leftView, priceView] = segs.buttons;
    const refresh = ui.round('refresh', { label: '좌석 새로고침', test: 'map-refresh' });
    const tool = ui.toolbar(back, segs.el, refresh);
    tool.classList.add('st-tool');

    // ── 안내 한 줄
    const zoneName = grid.wheel ? `${grid.group} 구역 휠체어석` : `${grid.group} 구역`;
    const notice = h('p', { class: 'st-notice' }, h('span', { class: 'st-star' }, '*'), ' ', h('b', zoneName), '의 좌석 배치도 입니다.');

    // ── 좌석 격자
    const aisleBefore = (col) => grid.aisles.filter((a) => col >= a).length;
    const width = grid.cols * PITCH - GAP + grid.aisles.length * AISLE;
    const gridEl = h('div', { class: 'st-grid', role: 'group', 'aria-label': `${zoneName} 좌석` });
    for (const r of grid.rows) {
      const label = grid.wheel ? `휠체어석 ${r.row}열` : `${grid.group}구역 ${r.row}열`;
      const box = h('div', { class: 'st-cells', style: { width: `${width}px` } });
      for (const seat of r.seats) {
        const b = h('button', {
          type: 'button',
          class: 'st-seat is-wait',
          'data-test': 'seat',
          'data-seat': seat.id,
          'data-sold': '0',
          'aria-label': `${label} ${seat.num}번`,
          style: { left: `${seat.col * PITCH + aisleBefore(seat.col) * AISLE}px` },
        });
        cells.set(seat.id, b);
        box.append(b);
      }
      const row = h('div', { class: `st-row${r.gap ? ' is-gap' : ''}` }, h('span', { class: 'st-rl' }, label), box);
      rowEls.push(row);
      gridEl.append(row);
    }
    const scroller = h('div', { class: 'st-scroll' }, gridEl);

    // ── 원하는 좌석이 없다면? / 아래 띠(고르면 올라와요)
    const more = ui.floatPill('원하는 좌석이 없다면?', { test: 'more' });
    const seatName = h('p', { class: 'st-seatname' });
    const seatGrade = h('span', { class: 'st-gradechip' });
    const seatPrice = h('b', { class: 'st-price' });
    // data-quick: 짧은 누름(chaos.wrapTap — 첫 터치 무시·누르는 순간 멈춤·연타로 늘이기 없음, 12-05 검수 A4-1)
    const next = h('button', { type: 'button', class: 'btn purple is-off', 'data-test': 'next', 'data-quick': '1' }, '좌석선택완료');
    const info = h('div', { class: 'st-info' }, seatName, h('p', { class: 'st-gp' }, seatGrade, seatPrice));
    let sheet = null; // 아래 띠(ui.dock) — 고를 때마다 새로 붙여서 띠 높이가 알약 자리에 반영돼요

    el.append(tool, notice, scroller, more);

    // ── 그리기
    const isSoldShown = (id, st) => known.has(id) || st.sold;
    let paintRank = new Map(); // 칸마다 칠해지는 차례(지도를 받을 때마다 무작위로 섞어요)
    let paintOrder = []; // 칠해지는 차례대로 좌석 id
    let paintedCount = 0; // 지금까지 칠해진 칸 수(차례가 이보다 앞인 칸만 칠해져 보여요)
    let mapGen = 0; // 지도를 새로 받을 때마다 1 씩(지난 지도의 칠하기 타이머가 새 지도를 칠하지 않게)
    const paintedAt = new Map(); // 좌석 id → 칠해진 시각(흉내 ms). 이보다 앞서 누른 건 무시해요.
    function shuffleRanks() {
      const ids = [];
      for (const r of grid.rows) for (const seat of r.seats) ids.push(seat.id);
      for (let i = ids.length - 1; i > 0; i--) {
        const j = Math.floor(ctx.rng.next() * (i + 1));
        [ids[i], ids[j]] = [ids[j], ids[i]];
      }
      paintOrder = ids;
      paintRank = new Map(ids.map((id, i) => [id, i]));
      return ids.length;
    }
    /** 차례 upto 앞까지 칠해요. 새로 칠해진 칸은 칠해진 시각을 적어 둬요(그때부터 눌려요). */
    function paintUpTo(upto) {
      const n = Math.min(paintOrder.length, upto);
      if (n > paintedCount) {
        const t = clock.now();
        for (let i = paintedCount; i < n; i++) paintedAt.set(paintOrder[i], t);
        paintedCount = n;
      }
      paint();
    }
    function paint() {
      const states = new Map();
      for (const p of pieces) for (const st of sim.seatsOf(s.date, p.id, mapAt)) states.set(st.id, st);
      let free = 0;
      for (const r of grid.rows) {
        for (const seat of r.seats) {
          const on = (paintRank.get(seat.id) ?? 0) < paintedCount;
          const b = cells.get(seat.id);
          const st = states.get(seat.id);
          // "매진되었습니다."를 띄운 뒤엔 모두 회색(몇 초짜리 풀린 표가 그 순간 비어 있어도 — 창과 지도가 맞게)
          // 휠체어석은 앱에서 안 팔아요(실제로는 별도 예매 — 12-05 사용자 "추천" · "장애인석은 색깔도 다르게") → 늘 살 수 없는 칸이고, 색은 민트(구역 배치도 범례와 같아요)
          const wheel = !!grid.wheel;
          const sold = wheel || (picked !== seat.id && (ending || !st || isSoldShown(seat.id, st)));
          b.dataset.sold = sold ? '1' : '0';
          if (wheel) b.dataset.wheel = '1';
          b.classList.toggle('is-wait', !on);
          b.classList.toggle('is-sold', sold && !wheel);
          b.classList.toggle('is-wheel', wheel);
          if (picked === seat.id) b.dataset.mine = '1';
          else delete b.dataset.mine;
          b.setAttribute('aria-pressed', String(picked === seat.id));
          if (!sold) free++;
        }
      }
      return free;
    }

    function showSheet() {
      const on = !!picked;
      next.classList.toggle('is-off', !on);
      if (!on) {
        if (sheet) sheet.remove();
        sheet = null;
        return;
      }
      if (!sheet) {
        sheet = ui.dock(info, next);
        sheet.classList.add('st-sheet');
        el.append(sheet);
      }
      const z = hall.zoneById(hall.parseSeatId(picked).zone);
      const g = grades[gradeOf(z.id)];
      seatName.textContent = hall.seatLabel(picked);
      seatGrade.textContent = g.label;
      seatGrade.dataset.grade = g.id;
      seatPrice.textContent = fmt.won(z.price);
    }

    /** 지도 새로 받기: at 때 모습, 칠하기는 wait 뒤 무작위 칸부터 조금씩. hold(Promise)를 주면 그게 풀린 뒤부터 wait 를 세요. */
    function loadMap(at, wait, hold = null) {
      mapAt = at;
      known.clear();
      passed.clear(); // 새 지도 — 확인을 통과했던 칸도 다시 판정해요
      if (picked && sim.isSold(s.date, picked, mapAt)) picked = null;
      paintedCount = 0;
      paintedAt.clear();
      const gen = ++mapGen;
      const total = shuffleRanks();
      const free = paint();
      showSheet();
      if (wait <= 0 && !chaos.on) {
        paintUpTo(total);
      } else {
        // 무작위 조각 8~24번에 나눠 칠해요(다 칠해지기까지 대략 1.2초, 조각마다 들쭉날쭉 — 11-27 사용자: "다 채워지기까지 1.2초 정도")
        const start = () => {
          if (gen !== mapGen || !ctx.alive()) return;
          const steps = Math.max(8, Math.min(24, Math.round(total / 25)));
          const span = 1200; // 흉내 ms
          let acc = 0;
          for (let k = 1; k <= steps; k++) {
            acc += (span / steps) * (0.6 + ctx.rng.next() * 0.8);
            const upto = k === steps ? total : Math.round(((total * k) / steps) * (0.85 + ctx.rng.next() * 0.3));
            ctx.after(wait + acc, () => {
              if (gen === mapGen) paintUpTo(upto);
            });
          }
        };
        if (hold) hold.then(start);
        else start();
      }
      return free;
    }

    const stale = chaos.reactionDelay('stale');
    // 지도가 몇 초 옛날 정보예요(사례 16). 기다린 시간이 아니라서 횟수만 적어요(구역↔좌석을 오가도 순위 시간이 줄지 않게).
    if (stale > 0) ctx.lag('stale', 0, 1);
    const enterAt = clock.now();
    // 좌석 화면을 처음 본 때 — 떨어지는 판이면 그때부터 남은 자리가 빨리 빠져요(sim.seatView, 12-04 밤). 새로고침 대비로 바로 적어 둬요.
    if (sim.seatView(enterAt)) ctx.save();
    const paintWait = chaos.reactionDelay('paint');
    // '터치 안 됨'·접속자 많음 창이 있으면 칠하기는 그게 끝난 뒤부터예요(멈춘 앱은 그리지도 않아요 — 두 렉이 동시에 흘러 두 번 빠지지 않게, 12-05 검수 A4-6)
    const calm = chaos.whenCalm();
    if (loadMap(enterAt - stale, paintWait, calm) === 0) s.log.zone.empty = (s.log.zone.empty || 0) + 1;
    // 늦게 칠해진 시간은 칠하기가 시작될 때 적어요 — 그 전에 ←로 나가거나 ↻를 누르면 안 적어요(기다리지 않은 시간이 렉으로 빠지지 않게)
    const firstMap = mapGen;
    if (paintWait > 0) calm.then(() => ctx.after(paintWait, () => mapGen === firstMap && ctx.lag('paint', paintWait, 1)));

    // ── 진짜 매진이면 바로: "매진되었습니다." [확인] → 결과(실패 'soldout')
    async function endSoldOut() {
      ending = true;
      busy = true;
      // 창 뒤 지도도 지금 것으로 한 번에(칠하기 기다림 없이) — 늦은 지도에 연두 칸이 남은 채로 창이 뜨지 않게(12-05 검수 A2-2)
      mapAt = clock.now();
      known.clear();
      mapGen++; // 남은 조각 칠하기 · 늦게 칠해진 시간 적기는 그만
      paintUpTo(paintOrder.length);
      showSheet();
      const v = await ctx.modal({ body: '매진되었습니다.', actions: [{ label: '확인', value: 'soldout', main: true }], className: 'st-alert' });
      if (v === 'soldout') ctx.finish(false, 'soldout');
    }
    /** t 때 진짜 매진이면 바로 "매진되었습니다."를 띄워요(늦은 지도에 빈자리가 보여도 기다리지 않아요).
     *  아직 아니면 그냥 돌아가요 — 1초마다 · ↻ 뒤 · 실패 창을 닫은 뒤에 다시 불러요. */
    function watchSold(t) {
      if (ending || !ctx.alive()) return; // 이미 띄웠거나, 화면이 내려간 뒤(실패 창이 떠 있을 때 나가기·뒤로 가기)면 안 띄워요
      if (!soldOutNow(t)) return;
      if (pending || busy || popup) return; // 누르고 기다리는 중·확인 중·창이 떠 있으면 끝난 뒤에
      if (picked) {
        // 고른 칸은 아직 내 자리가 아니에요(잡기는 [좌석선택완료] 때) — 다 팔렸으면 풀고 바로 매진 창(12-05 검수 A6-4)
        known.add(picked);
        passed.delete(picked);
        picked = null;
      }
      endSoldOut();
    }
    watchSold(enterAt); // 들어올 때 이미 매진이면 들어오자마자 떠요

    // 몇 초마다 서버에서 (조금 늦은) 새 정보가 와요 → 칸이 한꺼번에 툭 바뀌어요. 시간은 거꾸로 가지 않아요.
    ctx.every(1000, (t) => {
      if (chaos.frozen) return; // 멈춘 동안은 지도도 그대로예요(풀리면 다음 차례에 한꺼번에)
      const at = t - chaos.reactionDelay('stale');
      if (at > mapAt + 1) {
        mapAt = at;
        paint();
      }
      watchSold(t);
    });

    /** 실패 창(실제 앱 말투). [확인]으로 닫은 뒤 매진인지 바로 다시 봐요(진짜 매진이면 "매진되었습니다."). */
    const failPopup = async (text) => {
      popup = true; // (이 창이 떠 있는 동안 watchSold 가 "매진되었습니다."를 겹쳐 띄우지 않게)
      await ctx.modal({ body: text, actions: [{ label: '확인', value: 'ok', main: true }], className: 'st-alert' });
      popup = false;
      watchSold(clock.now());
    };
    const soldPopup = async () => {
      ctx.bump('missed');
      ctx.lag('sold', 0, 1);
      await failPopup('이미 선택된 좌석입니다.');
    };

    // ── 좌석 누르기
    ctx.tap(gridEl, async (ev, info) => {
      const b = ev.target.closest('[data-seat]');
      if (!b) return;
      const id = b.dataset.seat;
      // 아직 안 칠해진 칸(회색 테두리만)은 눌러도 반응이 없어요 — 칠해진 뒤에 누른 것만 받아요(내가 고른 칸은 언제든 풀 수 있어요)
      const shownAt = paintedAt.get(id);
      if (picked !== id && (shownAt == null || shownAt > info.tapAt)) return;
      if (pending) {
        extraTaps++;
        return;
      }
      if (busy || popup) return;
      if (picked === id) {
        if (info.tapAt - pickedAt < MASH_KEEP_MS) return; // 고르자마자 또 누른 건 광클 — 풀지 않아요(12-05 검수 A6-1)
        picked = null;
        paint();
        showSheet();
        return;
      }
      if (b.dataset.wheel === '1') {
        // 휠체어석: 고르지 않고 안내만(12-05 사용자 "추천")
        popup = true;
        await ctx.modal({ body: '휠체어석은 별도 예매 좌석입니다.', actions: [{ label: '확인', value: 'ok', main: true }], className: 'st-alert' });
        popup = false;
        watchSold(clock.now());
        return;
      }
      if (b.dataset.sold === '1') return;
      // 이 화면에서 이미 확인을 통과한 칸을 다시 고르면 새로 판정하지 않아요 — 풀었다 다시 고른 내 칸에 '이미 선택된 좌석입니다.'가
      // 뜨지 않게(실제 앱은 내 선택을 풀었다 다시 잡을 뿐이에요 — 12-05 검수 A6-1). 그사이 정말 남이 샀으면 아래 보통 길로 판정해요.
      if (passed.has(id) && !sim.isSold(s.date, id, info.tapAt)) {
        picked = id;
        pickedAt = clock.now();
        paint();
        showSheet();
        return;
      }
      pending = id;
      extraTaps = 0;
      ctx.bump('tries');
      const wait = chaos.reactionDelay('seat');
      if (wait > 0) await ctx.sleep(wait);
      const extra = Math.min(2, extraTaps) * MASH_MS; // 광클하면 조금 더 늦어져요(최대 0.16초)
      if (extra > 0) await ctx.sleep(extra);
      // 0.2초 넘게 늦었을 때만 '버튼 늦게 먹힘'(지금 좌석 늦음 0.06~0.13초는 '버퍼링 없이'로 정한 값이라 렉이 아니에요)
      if (wait + extra >= TAP_LAG_MS) ctx.lag('tap', wait + extra, 1);
      const res = sim.check(s.date, id, info.tapAt, clock.now() - info.tapAt);
      pending = null;
      if (res.ok) {
        passed.add(id);
        picked = id;
        pickedAt = clock.now();
        paint();
        showSheet();
        return;
      }
      known.add(id);
      passed.delete(id);
      if (picked === id) picked = null;
      paint();
      showSheet();
      await soldPopup();
    });

    // ── [좌석선택완료] — 짧은 누름(data-quick) → 서버 확인(짧아요) → 결제
    ctx.tap(next, async (ev, info) => {
      if (!picked) return ctx.toast('좌석을 선택해주세요.');
      if (busy || pending) return;
      busy = true;
      const id = picked;
      // 확인은 0.15~1.5초(12-04 밤 사용자 "결제화면 버퍼링 거의없이"). 0.3초 안이면 덮개를 안 띄워요(번쩍이지 않게) — 덮개가 뜬 확인만 렉으로 적어요.
      const wait = chaos.reactionDelay('confirm');
      const l = wait >= CONFIRM_COVER_MS ? ctx.loading('잠시만 기다려주세요.') : null;
      await ctx.sleep(wait);
      if (l) {
        l.close();
        ctx.lag('confirm', wait, 1);
      }
      const res = sim.tryGrab(s.date, id, info.tapAt, clock.now() - info.tapAt);
      if (res.ok) {
        s.seats = res.seats;
        s.heldAt = clock.now();
        ctx.go('pay');
        return;
      }
      if (res.reason === 'timeout') {
        // 확인 중에 좌석 선택 8분이 끝났어요 — 이선좌 창 없이 그대로(시간 초과 창은 app.js 가 띄워요, 12-05 검수 A6-2)
        busy = false;
        return;
      }
      known.add(id);
      passed.delete(id);
      picked = null;
      paint();
      showSheet();
      busy = false;
      await soldPopup();
    });

    // ── ↻ 최신으로
    ctx.on(refresh, 'click', async () => {
      if (busy || pending) return;
      busy = true;
      const wait = chaos.reactionDelay('refresh');
      const l = ctx.loading('잠시만 기다려주세요.');
      await ctx.sleep(wait);
      l.close();
      if (wait > 0) ctx.lag('remap', 0, 1); // 내가 고른 행동이라 로딩 시간은 렉으로 빼지 않아요(횟수만 — '좌석 새로고침')
      busy = false;
      loadMap(Math.max(mapAt, clock.now() - chaos.reactionDelay('stale')), chaos.reactionDelay('paint') * 0.4);
      watchSold(clock.now()); // 진짜 매진이면 바로 "매진되었습니다."
    });

    // ── 잔여좌석보기 / 좌석가격보기(작은 창)
    ctx.on(leftView, 'click', () => {
      const n = sim.leftByGrade(s.date, mapAt);
      const body = h(
        'div',
        { class: 'st-body' },
        // 휠체어석은 앱에서 안 팔아서(별도 예매) 숫자 대신 '별도 예매'(12-05)
        h('dl', { class: 'st-list' }, ['vip', 'general', 'wheel'].flatMap((id) => [h('dt', h('i', { class: 'st-dot', 'data-grade': id }), grades[id].label), h('dd', id === 'wheel' ? '별도 예매' : fmt.seats(n[id]))])),
      );
      ctx.modal({ title: '잔여좌석', body, actions: [{ label: '확인', value: 'ok', main: true }], closable: true, className: 'st-pop' });
    });
    ctx.on(priceView, 'click', () => {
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

    // ── 원하는 좌석이 없다면? → 다른 구역 / 자동배정
    ctx.on(more, 'click', async () => {
      if (busy || pending) return;
      const v = await ctx.modal({
        title: '원하는 좌석이 없다면?',
        body: '다른 구역을 선택하거나 자동배정을 이용해주세요.',
        actions: [
          { label: '다른 구역 선택', value: 'zone' },
          { label: '자동배정', value: 'auto', main: true },
        ],
        closable: true,
        className: 'st-pop',
      });
      if (v === 'zone') return ctx.go('zone');
      if (v !== 'auto' || busy) return;
      // 자동배정은 해 주지 않아요 — 직접 고르는 연습(11-26 사용자: "자동 자리 배정 클릭하면 '이런 거에 의존하지 마세요..ㅠㅠ' 띄워 줘")
      ctx.bump('auto');
      await ctx.alert('이런 거에 의존하지 마세요..ㅠㅠ');
    });

    ctx.on(back, 'click', () => {
      if (!busy && !pending) ctx.go('zone');
    });
  },
  unmount() {},
};
