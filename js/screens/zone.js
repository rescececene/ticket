// 등급·구역 고르기 — 흰 바탕, 공식 배치도(hall.drawHall) 그대로.
// 흐름(설계서 '좌석 선택 흐름'): 등급(VIP석 / 일반석)을 먼저 고르면 그 등급 구역만 진하게 남고 구역 단추가 떠요 → 구역을 누르면 'seat'.
//   배치도의 구역을 바로 눌러도 들어가요(그 구역 등급이 저절로 골라져요).
// 시험 계약: 구역 조각마다 [data-test="zone"][data-zone="B1a"][data-left="지금 화면에 반영된(늦은) 남은 자리 수"] — 숫자는 화면에 안 보여요.
//   등급 단추 [data-test="grade"][data-grade="vip|general"], 구역 단추 [data-test="zone-chip"][data-zone="첫 조각 id"](이름순 A2 A3 … / F1~F4),
//   맨 위 왼쪽 동그란 ← [data-test="zone-back"] '날짜 다시 선택' → 'date'(보안문자 화면 ← 와 같은 모양 · 같은 길 — 날짜 화면이 다시 보안문자를 거쳐요).
//   매진 창 '매진되었습니다.' [확인] [data-test="modal-soldout"] → ctx.finish(false, 'soldout').
// 막지 않기(설계서 ★★★ 3): 남은 자리가 0으로 보여도 회색으로 막거나 '좌석이 없다'는 창을 띄우지 않고 언제나 좌석 배치도로 들어가요.
//   구역은 늘 공식 등급색이에요(실제 앱은 잔여석 안내를 안 해요).
//   다만 그 날짜가 진짜 매진(좌석 화면과 같은 판정)이면 이 화면에서도 바로 "매진되었습니다." → 결과예요
//   (12-04 사용자: "자리 다팔리면 바로 매진되었습니다 떠야지" — 12-05 검수 A4-9). 구역을 누르고 넘어가길 기다리는 중이어도 창이 먼저예요.
// 렉: 배치도는 회색 테두리만 먼저 보이고 chaos.reactionDelay('paint') 뒤에 칠해져요(극한 4). 칠해지기 전엔 배치도·구역 단추를 눌러도 반응이 없어요.
//   '터치 안 됨'·접속자 많음 창이 있으면 칠하기는 그게 끝난 뒤부터예요(chaos.whenCalm — 두 렉이 겹쳐 두 번 빠지지 않게).
// 작은 폰: 등급 단추를 눌러 생긴 구역 단추 줄이 화면 밖이면 부드럽게 내려서 보여 줘요(등급 단추를 눌렀을 때만).
//   남은 자리(data-left)는 chaos.reactionDelay('count') 만큼 옛날 정보(몇 초마다 한꺼번에 바뀜).
//   구역을 눌러도 chaos.reactionDelay('zone') 만큼 늦게 넘어가요.

const GRADE_TABS = ['vip', 'general'];
const STEADY_MS = 10000; // 좌석 화면(seat.js)과 같은 진짜 매진 기준 — 이만큼 넘게 남아 있을 자리가 하나도 없으면 매진
const byName = (a, b) => a.localeCompare(b, 'en', { numeric: true }); // 구역 이름순(A2 A3 A4 B1 … — 12-05 검수 A1-7)

function dateText(d) {
  if (!d) return '';
  const [y, m, dd] = d.ymd.split('-');
  return `${y}.${m}.${dd} (${d.day}) 1회`;
}

export default {
  mount(el, ctx) {
    const { h, ui, hall, sim, chaos, fmt, grades } = ctx;
    const s = ctx.session;
    const date = ctx.dateById(s.date) || ctx.show.dates[0];
    if (!s.date) s.date = date.id;
    const C = hall.MAP_COLORS;

    let grade = null; // 고른 등급(없으면 모두 진하게)
    let painted = false;
    let paintedAt = Infinity; // 배치도가 칠해진 시각(흉내 ms) — 이보다 앞서 누른 건 무시해요
    let busy = false;
    let ending = false; // "매진되었습니다."를 띄웠나
    const left = new Map(); // 조각 id → 화면에 반영된 남은 자리 수

    // ── 위: ← 날짜 다시 선택 · 공연 이름(두 줄까지) · 날짜 회차
    const back = ui.round('back', { label: '날짜 다시 선택', test: 'zone-back' });
    back.classList.add('zn-back');
    const head = h(
      'div',
      { class: 'zn-head' },
      back,
      h('div', { class: 'zn-headtext' }, h('p', { class: 'zn-title' }, ctx.show.title), h('p', { class: 'zn-sub' }, `${dateText(date)} · ${ctx.show.venue}`)),
    );

    // ── 등급
    const gradeBtns = GRADE_TABS.map((id) => {
      const g = grades[id];
      return h(
        'button',
        { type: 'button', class: 'zn-grade', 'data-test': 'grade', 'data-grade': id, 'aria-pressed': 'false' },
        h('i', { class: 'zn-dot', style: { background: C[id] } }),
        h('span', { class: 'zn-gname' }, g.label),
        h('span', { class: 'zn-gprice' }, fmt.won(g.price)),
      );
    });

    // ── 배치도
    const map = hall.drawHall(ctx.svg, { outline: true });
    const legend = h(
      'ul',
      { class: 'zn-legend' },
      ['vip', 'general', 'wheel'].map((id) => h('li', h('i', { class: 'zn-dot', style: { background: C[id] } }), grades[id].label)),
    );

    // ── 고른 등급의 구역 단추
    const chipBox = h('div', { class: 'zn-chips', hidden: true });
    const chipTitle = h('p', { class: 'zn-label' }, '구역');
    const chipWrap = h('div', { class: 'zn-chipwrap', hidden: true }, chipTitle, chipBox);

    el.append(
      head,
      h('div', { class: 'zn-sec' }, h('p', { class: 'zn-label' }, '좌석등급'), h('div', { class: 'zn-grades' }, gradeBtns)),
      h('div', { class: 'zn-mapcard' }, map.el, legend),
      chipWrap,
    );

    function firstPiece(group) {
      const ps = hall.zonesOfGroup(group).filter((z) => z.grade !== 'wheel');
      return (ps[0] || hall.zonesOfGroup(group)[0]).id;
    }

    function renderChips() {
      chipBox.replaceChildren();
      if (!grade) {
        chipWrap.hidden = true;
        return;
      }
      for (const group of hall.groupsOfGrade(grade).slice().sort(byName)) {
        const id = firstPiece(group);
        chipBox.append(h('button', { type: 'button', class: 'zn-chip', 'data-test': 'zone-chip', 'data-zone': id, style: { '--c': C[grade] } }, `${group}구역`));
      }
      chipBox.hidden = false;
      chipWrap.hidden = false;
    }

    function refresh() {
      for (const { z, shape, text, g } of map.zones.values()) {
        const n = left.get(z.id) ?? 0;
        g.dataset.left = String(n); // 시험용(화면엔 안 보여요) — 0이어도 회색으로 막지 않아요
        if (!painted) continue;
        const off = grade && !(z.grade === grade || (grade === 'general' && z.grade === 'wheel'));
        shape.setAttribute('fill', C[z.grade]);
        g.classList.toggle('is-dim', !!off);
        if (text) text.setAttribute('fill', '#ffffff');
      }
      for (const b of gradeBtns) b.setAttribute('aria-pressed', String(b.dataset.grade === grade));
    }

    let shownAt = -Infinity; // 화면에 반영된 남은 자리 정보의 시각(몇 초마다 한꺼번에 바뀌고, 거꾸로 가지 않아요)
    const update = (t) => {
      const shown = (shownAt = Math.max(shownAt, t - chaos.reactionDelay('count')));
      for (const z of hall.ZONES) left.set(z.id, sim.leftByZone(s.date, z.id, shown));
      refresh();
    };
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

    // 배치도는 테두리만 먼저 → 늦게 칠해져요
    const paintWait = chaos.reactionDelay('paint');
    const doPaint = () => {
      painted = true;
      paintedAt = ctx.clock.now();
      map.paint(true);
      refresh();
    };
    if (paintWait > 0) {
      // '터치 안 됨'·접속자 많음 창이 끝난 뒤부터 칠해요(두 렉이 동시에 흘러 두 번 빠지지 않게 — 12-05 검수 A4-6).
      // 늦게 칠해진 시간은 실제로 칠해질 때 적어요.
      chaos.whenCalm().then(() =>
        ctx.after(paintWait, () => {
          ctx.lag('paint', paintWait, 1);
          doPaint();
        }),
      );
    } else doPaint();

    /** 등급을 고르면 생기는 구역 단추 줄이 화면 아래 밖이면 부드럽게 내려서 보여 줘요(작은 폰). 등급 단추를 눌렀을 때만 불러요. */
    function revealChips() {
      if (chipWrap.hidden) return;
      requestAnimationFrame(() => {
        if (!ctx.alive() || chipWrap.hidden || busy) return;
        const r = chipWrap.getBoundingClientRect();
        const vh = window.innerHeight || document.documentElement.clientHeight;
        const over = r.bottom + 12 - vh; // 아래 여백 12px 까지 보이게
        if (over <= 0) return;
        const bar = document.getElementById('bar');
        const barBottom = bar ? bar.getBoundingClientRect().bottom : 0;
        const by = Math.min(over, r.top - barBottom - 8); // 줄 윗부분이 위 검은 띠에 가리지 않게
        if (by < 1) return;
        const calm = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        window.scrollBy({ top: by, behavior: calm ? 'auto' : 'smooth' });
      });
    }

    function pickGrade(id) {
      grade = grade === id ? null : id;
      refresh();
      renderChips();
      revealChips();
    }
    for (const b of gradeBtns) ctx.on(b, 'click', () => pickGrade(b.dataset.grade));

    // 남은 자리가 0으로 보여도 막지 않고 언제나 좌석 배치도로 들어가요(설계서 ★★★ 3)
    async function enter(zoneId, tapAt) {
      // 배치도가 칠해지기 전 누름은 무시해요(날짜 화면처럼 — 칠해지는 렉이 공짜가 되지 않게)
      if (busy || ending || !painted || (tapAt != null && tapAt < paintedAt)) return;
      const z = hall.zoneById(zoneId);
      if (!z) return;
      ctx.bump('tries');
      busy = true;
      if (grade !== (z.grade === 'wheel' ? 'general' : z.grade)) {
        grade = z.grade === 'wheel' ? 'general' : z.grade;
        refresh(); // 등급 표시만 맞춰요. 넘어가는 중이라 아래 '구역' 칸은 띄우지 않아요(사용자: "구역 선택했을 때 잠깐 밑에 구역 선택 칸 왜 나와")
      }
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

    ctx.tap(map.el, (ev, info) => {
      const g = ev.target.closest('[data-zone]');
      if (g) enter(g.dataset.zone, info.tapAt);
    });
    ctx.on(map.el, 'keydown', (ev) => {
      if (ev.key !== 'Enter' && ev.key !== ' ') return;
      const g = ev.target.closest('[data-zone]');
      if (!g) return;
      ev.preventDefault();
      enter(g.dataset.zone);
    });
    ctx.tap(chipBox, (ev, info) => {
      const b = ev.target.closest('[data-zone]');
      if (b) enter(b.dataset.zone, info.tapAt);
    });
  },
  unmount() {},
};
