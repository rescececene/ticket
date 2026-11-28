// 좌석 배치도 — 설계서 ★★ ④ 그대로(흰 바탕).
//   회색 도구 줄: 왼쪽 동그란 ← · 가운데 [잔여좌석보기 | 좌석가격보기] · 오른쪽 동그란 ↻
//   "* F1 구역의 좌석 배치도 입니다." → 왼쪽 "F1구역 1열" 줄 이름 + 작은 네모 칸(살 수 있는 자리 연두 · 팔린 자리 옅은 회색), 통로 간격, 가로 밀기
//   오른쪽 아래 청록 "원하는 좌석이 없다면? ▷" → 다른 구역 선택 / 자동배정
//   연두 칸을 누르면 선택 표시 + 아래에 좌석 정보·[좌석선택완료] 띠가 올라와요. 1인 1매라 한 자리만.
// 시험 계약: 좌석마다 [data-test="seat"][data-seat="F1-2-5"][data-sold="0|1"](화면에 보이는 대로), 고른 좌석엔 [data-mine="1"],
//   [data-test="next"] 좌석선택완료(고르기 전엔 .is-off), [data-test="back"] ← 구역 다시 고르기 → 'zone',
//   [data-test="map-refresh"] ↻, [data-test="left-view"] 잔여좌석보기, [data-test="price-view"] 좌석가격보기,
//   [data-test="more"] 원하는 좌석이 없다면? → 창의 [data-test="modal-zone"] 다른 구역 · [data-test="modal-auto"] 자동배정(→ '이런 거에 의존하지 마세요..ㅠㅠ' 안내만, 배정은 안 해요).
//   '이미 선택된 좌석입니다.'는 ctx.modal(확인 단추 main).
// 렉(설계서 '극한의 현장감' 4·5·6·9):
//   - 지도는 (지금 − chaos.reactionDelay('stale')) 때 모습이에요. 몇 초마다 한꺼번에 툭 바뀌고, 늘 몇 초 늦어요
//     → 비어 보여도 이미 팔린 자리가 있어요. 실제로 기다린 시간은 아니라서 렉 기록은 횟수만(ctx.lag('stale', 0, 1)).
//   - ↻ 누르면 chaos.reactionDelay('refresh') 만큼 로딩 뒤 최신(조금 전)으로. 내가 고른 행동이라 로딩 시간은 렉으로 빼지 않고
//     횟수만 적어요(ctx.lag('remap', 0, 1) — 결과 화면 '좌석 새로고침').
//   - 칸은 회색 테두리만 먼저 보이고 chaos.reactionDelay('paint') 뒤 아무 칸이나 무작위로 조각조각 칠해져요(11-27 사용자: "위에서부터 로딩되는 거 좀 그러네, 랜덤으로").
//     아직 안 칠해진 칸은 눌러도 반응이 없어요(칠해진 칸만 눌려요). '터치 안 됨'으로 멈춰 있으면 칠하기는 멈춤이 풀린 뒤부터예요.
//   - '터치 안 됨'(chaos.frozen) 동안은 지도도 안 바뀌어요(풀리면 다음 차례에 한꺼번에).
//   - 좌석을 누르면 chaos.reactionDelay('seat') 뒤 sim.check → 실패면 '이미 선택된 좌석입니다.' 그사이 또 누르면(광클) 더 늦어져요.
//   - [좌석선택완료] → '잠시만 기다려 주세요.'(chaos.reactionDelay('confirm')) → sim.tryGrab → 성공하면 session.seats · session.heldAt → 'pay'.
// 보장(설계서 ★★★ 0·3): 보장 판(session.ticket.guard — 기준 반응은 open.js 가 정해요, 지금 설계서는 0.35초 안)이면 들어오는 순간 sim.ensureFree 로 이 구역에 진짜 남은 자리를 채워요.
//   풀어 주는 자리는 '지도 늦음(stale)'보다 먼저 풀린 것으로 적어서, 늦은 지도에도 연두로 보여요.
// 진짜 매진(그 날짜가 다 팔렸고, 한동안 남아 있을 자리가 하나도 없음)이어도 막지 않고 이 화면에 들어와요(★★★ 3).
//   - 거의 다 회색이고, 옛 배치도라 연두로 보이는 칸이 몇 개 있어요(방금까지 남아 있던 자리). 누르면 '이미 선택된 좌석입니다.'
//   - 그렇게 3번 실패하거나 매진 상태로 20초가 지나면 "매진되었습니다." [확인]([data-test="modal-soldout"]) → ctx.finish(false, 'soldout').
//   - 좌석을 고르는 중·확인 중·다른 창이 떠 있으면 끝난 뒤에 띄워요.
//   - ← 로 다른 구역에 가도 같은 날짜의 매진 기록(session.soldOutSeen = { date, since, fails })은 이어져요(새 화면은 적어도 8초).
// 기록: ctx.bump('tries') 시도, ctx.bump('missed') 놓침, ctx.lag('sold', 0, 1) 이선좌 횟수, 들어왔는데 빈자리가 없으면 session.log.zone.empty += 1,
//   자리를 잡으면 session.heldAt = 잡은 시각(흉내 시각 ms).

const CELL = 20; // 칸 크기(px)
const GAP = 4; // 칸 사이
const AISLE = 12; // 통로 더 띄우기
const PITCH = CELL + GAP;
const SOLD_TRIES = 3; // 매진일 때 이만큼 실패하면 "매진되었습니다."
const SOLD_WAIT = 20000; // 매진 상태로 이만큼(흉내 ms) 지나면 "매진되었습니다."
const SOLD_MIN_STAY = 8000; // 다른 구역으로 옮겨 와도 새 좌석 화면은 적어도 이만큼은 보여 줘요(매진 기록은 이어져요)
const STEADY_MS = 10000; // 이만큼 넘게 남아 있을 자리가 하나도 없으면 진짜 매진(몇 초짜리 풀린 표는 안 쳐요)
const GHOSTS = [3, 6]; // 매진일 때 옛 배치도에 연두로 남아 보이는 칸 수(최소, 최대)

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
    let pending = null; // 눌러 놓고 반응을 기다리는 좌석
    let extraTaps = 0; // 기다리는 사이 더 누른 횟수(광클)
    let busy = false;
    let popup = false; // '이미 선택된 좌석입니다.' 같은 창이 떠 있나
    let soldSince = null; // 진짜 매진을 처음 본 때
    let soldFails = 0; // 매진인 동안 실패한 횟수
    let ending = false; // "매진되었습니다."를 띄웠나
    const known = new Set(); // 눌러 봐서 팔린 걸 안 좌석(지도를 새로 받기 전까지 회색)
    const ghosts = new Set(); // 매진인데 옛 배치도라 연두로 보이는 좌석(누르거나 ↻ 하면 회색)
    const cells = new Map(); // 좌석 id → 단추
    const rowEls = [];
    const pieceIds = pieces.map((p) => p.id);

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
    const next = h('button', { type: 'button', class: 'btn purple is-off', 'data-test': 'next' }, '좌석선택완료');
    const info = h('div', { class: 'st-info' }, seatName, h('p', { class: 'st-gp' }, seatGrade, seatPrice));
    let sheet = null; // 아래 띠(ui.dock) — 고를 때마다 새로 붙여서 띠 높이가 알약 자리에 반영돼요

    el.append(tool, notice, scroller, more);

    // ── 그리기
    const isSoldShown = (id, st) => known.has(id) || (st.sold && !ghosts.has(id));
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
          const sold = picked !== seat.id && (!st || isSoldShown(seat.id, st));
          b.dataset.sold = sold ? '1' : '0';
          b.classList.toggle('is-wait', !on);
          b.classList.toggle('is-sold', sold);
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

    /** 지도 새로 받기: at 때 모습, 칠하기는 wait 뒤 무작위 칸부터 조금씩. */
    function loadMap(at, wait) {
      mapAt = at;
      known.clear();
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
      }
      return free;
    }

    /** 매진일 때 옛 배치도에 남아 보이는 칸: 이 구역에서 가장 늦게 팔린(마지막까지 남아 있던) 자리 몇 개. */
    function pickGhosts(t) {
      const sold = [];
      for (const id of pieceIds) for (const st of sim.seatsOf(s.date, id, t)) if (st.sold && !st.mine) sold.push(st);
      if (!sold.length) return;
      sold.sort((a, b) => b.soldAt - a.soldAt);
      const n = Math.min(sold.length, GHOSTS[0] + Math.floor(ctx.rng.next() * (GHOSTS[1] - GHOSTS[0] + 1)));
      const pool = sold.slice(0, Math.min(sold.length, n * 3));
      while (ghosts.size < n && pool.length) {
        const k = Math.floor(ctx.rng.next() * pool.length);
        ghosts.add(pool[k].id);
        pool.splice(k, 1);
      }
    }

    const stale = chaos.reactionDelay('stale');
    // 지도가 몇 초 옛날 정보예요(사례 16). 기다린 시간이 아니라서 횟수만 적어요(구역↔좌석을 오가도 순위 시간이 줄지 않게).
    if (stale > 0) ctx.lag('stale', 0, 1);
    const enterAt = clock.now();
    // 보장: 보장 판(session.ticket.guard)이고 새로고침·뒤로 가기를 안 했으면 이 구역에 진짜 남은 자리가 있게 해요(없으면 풀린 표로 채워요).
    // 풀린 때를 지도 늦음보다 앞으로 잡아서(before) 늦은 지도에도 연두로 보여요.
    if (s.ticket && s.ticket.guard) sim.ensureFree(s.date, pieceIds, enterAt, { before: Math.max(3000, stale + 1000) });
    if (soldOutNow(enterAt)) pickGhosts(enterAt - stale);
    const paintWait = chaos.reactionDelay('paint');
    // '터치 안 됨'으로 멈춰 있으면 칠하기는 멈춤이 풀린 뒤부터예요(멈춘 앱은 그리지도 않아요 — 두 렉이 겹쳐 두 번 빠지지 않게)
    const paintHold = chaos.frozenLeft();
    if (loadMap(enterAt - stale, paintHold + paintWait) === 0) s.log.zone.empty = (s.log.zone.empty || 0) + 1;
    // 늦게 칠해진 시간은 칠하기가 시작될 때 적어요 — 그 전에 ←로 나가거나 ↻를 누르면 안 적어요(기다리지 않은 시간이 렉으로 빠지지 않게)
    const firstMap = mapGen;
    if (paintWait > 0) ctx.after(paintHold + paintWait, () => mapGen === firstMap && ctx.lag('paint', paintWait, 1));

    // ── 진짜 매진이면: 3번 실패하거나 20초 → "매진되었습니다." [확인] → 결과(실패 'soldout')
    async function endSoldOut() {
      ending = true;
      busy = true;
      const v = await ctx.modal({ body: '매진되었습니다.', actions: [{ label: '확인', value: 'soldout', main: true }], className: 'st-alert' });
      if (v === 'soldout') ctx.finish(false, 'soldout');
    }
    function watchSold(t) {
      if (ending) return;
      if (!soldOutNow(t)) {
        soldSince = null;
        soldFails = 0;
        s.soldOutSeen = null;
        return;
      }
      if (soldSince == null) {
        // 구역을 옮겨 다녀도(← → 다른 구역) 같은 날짜의 매진 기록은 이어져요. 새 좌석 화면에선 적어도 SOLD_MIN_STAY 는 볼 수 있게.
        const prev = s.soldOutSeen && s.soldOutSeen.date === s.date ? s.soldOutSeen : null;
        soldSince = prev ? Math.max(prev.since, t - SOLD_WAIT + SOLD_MIN_STAY) : t;
        soldFails = prev ? Math.min(prev.fails, SOLD_TRIES - 1) : 0;
      }
      s.soldOutSeen = { date: s.date, since: soldSince, fails: soldFails };
      if (picked || pending || busy || popup) return; // 고르는 중·확인 중·창이 떠 있으면 끝난 뒤에
      if (soldFails >= SOLD_TRIES || t - soldSince >= SOLD_WAIT) endSoldOut();
    }
    watchSold(enterAt);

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

    /** 실패 창(실제 앱 말투). 매진인 동안의 실패는 세어 두었다가 3번이면 "매진되었습니다."로 가요. */
    const failPopup = async (text) => {
      popup = true; // (아래 watchSold 가 여기서 "매진되었습니다."를 먼저 띄우지 않게)
      const now = clock.now();
      if (soldOutNow(now)) {
        if (soldSince == null) watchSold(now); // 매진 기록 시작(이어 가기)
        soldFails++;
        if (s.soldOutSeen) s.soldOutSeen.fails = soldFails;
      }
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
        picked = null;
        paint();
        showSheet();
        return;
      }
      if (b.dataset.sold === '1') return;
      pending = id;
      extraTaps = 0;
      ctx.bump('tries');
      const wait = chaos.reactionDelay('seat');
      if (wait > 0) {
        ctx.lag('tap', wait, 1);
        await ctx.sleep(wait);
      }
      if (extraTaps > 0) {
        const extra = Math.min(4, extraTaps) * 350; // 광클하면 더 늦어져요
        ctx.lag('tap', extra, 0);
        await ctx.sleep(extra);
      }
      const res = sim.check(s.date, id, info.tapAt, clock.now() - info.tapAt);
      pending = null;
      if (res.ok) {
        picked = id;
        paint();
        showSheet();
        return;
      }
      known.add(id);
      if (picked === id) picked = null;
      paint();
      showSheet();
      await soldPopup();
    });

    // ── [좌석선택완료]
    ctx.tap(next, async (ev, info) => {
      if (!picked) return ctx.toast('좌석을 선택해 주세요.');
      if (busy || pending) return;
      busy = true;
      const id = picked;
      const l = ctx.loading('잠시만 기다려 주세요.');
      const wait = chaos.reactionDelay('confirm');
      await ctx.sleep(wait);
      l.close();
      if (wait > 0) ctx.lag('confirm', wait, 1);
      const res = sim.tryGrab(s.date, id, info.tapAt, clock.now() - info.tapAt);
      if (res.ok) {
        s.seats = res.seats;
        s.heldAt = clock.now();
        ctx.go('pay');
        return;
      }
      known.add(id);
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
      const l = ctx.loading('잠시만 기다려 주세요.');
      await ctx.sleep(wait);
      l.close();
      if (wait > 0) ctx.lag('remap', 0, 1); // 내가 고른 행동이라 로딩 시간은 렉으로 빼지 않아요(횟수만 — '좌석 새로고침')
      busy = false;
      ghosts.clear(); // 새로 받은 지도엔 옛 연두 칸이 없어요
      loadMap(Math.max(mapAt, clock.now() - chaos.reactionDelay('stale')), chaos.reactionDelay('paint') * 0.4);
      watchSold(clock.now());
    });

    // ── 잔여좌석보기 / 좌석가격보기(작은 창)
    ctx.on(leftView, 'click', () => {
      const n = sim.leftByGrade(s.date, mapAt);
      const body = h(
        'div',
        { class: 'st-body' },
        h('dl', { class: 'st-list' }, ['vip', 'general', 'wheel'].flatMap((id) => [h('dt', h('i', { class: 'st-dot', 'data-grade': id }), grades[id].label), h('dd', fmt.seats(n[id]))])),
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
        body: '다른 구역을 선택하거나 자동배정을 이용해 주세요.',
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
