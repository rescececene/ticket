// 결제 — 실제 예매 앱 결제 화면처럼(흰 바탕 · 짧은 합니다체). 아무것도 입력받지 않아요(카드 번호·이름·전화 X).
//   12-07 사용자가 보낸 실제 결제 화면대로: '✔ 다른 결제수단' · 회색 네 칸 탭[무통장|신용카드|휴대폰|간편결제](고른 칸 빨강)
//   · 신용카드면 '무이자할부 전체보기 ▷' + [카드사 ▾][할부 ▾] · '결제예정금액'(티켓금액 + 예매수수료 + 배송료 / 할인 − 쿠폰/예매권 − 포인트 → 빨간 합계)
//   · '약관동의' □ (필수) 취소규정 동의 ⌄ + 빨간 점 안내 · 맨 아래 띠 [결제금액 | 약관동의 후 결제를 진행해 주세요 → 결제하기].
// 시험 계약: 남은 시간 [data-test="hold-left"], 예매자 정보 [data-test="buyer"](미리 채워진 가짜 정보 — 입력칸 아님),
//   결제 수단 [data-test="pay-method"](여러 개, aria-pressed), 약관 동의 [data-test="agree"](input type=checkbox), 결제하기 [data-test="pay"]
//   → 성공 ctx.finish(true) / 좌석 선택 시간(8분) 초과 → '좌석 선택 시간이 초과되었습니다.' 창 → ctx.finish(false, 'timeout').
//   잡은 좌석이 없으면 [data-test="back"] → 'zone'.
// 하는 일
// - 맨 위 '남은 시간' = 좌석 선택 제한(sim.deadline, 날짜 화면에 들어간 때 + 8분). 없으면 잡은 자리의 holdUntil.
//   0 이 되면 app.js 가 어느 화면에서든 안내 창 → 결과로 보내요. 그 창이 안 뜨면(바로 이 화면을 연 시험 등) 여기서 끝내요.
// - 가격 = 좌석 구역의 price(VIP 187,000원 · 일반 143,000원, 휠체어석은 일반과 같음) × 1매 + 예매수수료 2,000원(1매당) + 배송료 3,700원.
// - [결제하기] 뒤: chaos.roll('busy') 면 '접속자가 많아…' 안내 → '결제 진행 중입니다.'(chaos.reactionDelay('pay'), ctx.lag('pay', ms))
//   → 남은 시간이 지났으면 실패.
// - 결제 튕김(실제 후기 "결제 단계에서 카드 앱이 뜨면서 진행이 초기화"): 처리 중에 가끔(chaos.roll('payError')) '결제 앱으로 이동합니다.'
//   → '결제가 취소되었습니다.' → 결제 화면이 처음 상태로 돌아가요(결제 수단·동의가 풀리고 맨 위로). 좌석과 남은 시간은 그대로라
//   다시 고르고 누르면 돼요. 한 판에 많아야 한 번(session.log.pay.bounced). 잃은 시간은 ctx.lag('bounce') — 결과 화면 이름 '결제 튕김'.

export const TIMEOUT_REASON = 'timeout'; // 결과 화면이 '좌석 선택 시간 초과'로 보여 줘요
export const TIMEOUT_TEXT = '좌석 선택 시간이 초과되었습니다.';
const METHODS = ['무통장', '신용카드', '휴대폰', '간편결제']; // 모의 탭(누르면 고른 표시만 — 신용카드면 카드사 · 할부 칸이 나와요)
const CARD = '신용카드';
const CARDS = ['국민', '신한', '삼성', '현대', '롯데', '하나', '우리', 'BC', 'NH농협']; // 고르기만(아무 데도 안 보내요)
const PLANS = ['일시불', '2개월', '3개월', '4개월', '5개월', '6개월'];
const FEE = 5000; // 예매수수료(1매당) — 12-10 사용자 "예매 수수료 5천원으로 올려줘"(예전 2,000원)
const SHIP = 3700; // 배송료
const BUYER = Object.freeze({ name: '홍*동', phone: '010-****-0000' }); // 미리 채워진 가짜 예매자 정보(입력받지 않아요)

const pad2 = (n) => String(n).padStart(2, '0');
/** 남은 ms → '7:59' */
function mmss(ms) {
  const sec = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(sec / 60)}:${pad2(sec % 60)}`;
}

const WEEK = '일월화수목금토';
/** 취소 마감: 관람 전날(전날이 일요일이면 토요일) — 평일 17시 · 토요일 11시. '2027-02-19 (금) 17시 00분까지 취소 가능' */
function cancelLine(ymd) {
  const [y, m, d] = String(ymd || '').split('-').map(Number);
  if (!y || !m || !d) return null;
  const t = new Date(Date.UTC(y, m - 1, d - 1));
  if (t.getUTCDay() === 0) t.setUTCDate(t.getUTCDate() - 1);
  const wd = t.getUTCDay();
  return `${t.getUTCFullYear()}-${pad2(t.getUTCMonth() + 1)}-${pad2(t.getUTCDate())} (${WEEK[wd]}) ${wd === 6 ? '11' : '17'}시 00분까지 취소 가능`;
}

/** 지금 다른 안내 창이 떠 있거나 줄 서 있나(app.js 의 시간 초과 창 등). */
function modalBusy(ui) {
  try {
    if (ui && typeof ui.modalState === 'function') {
      const st = ui.modalState();
      return !!(st && (st.open || st.waiting > 0));
    }
  } catch {
    /* 아래로 */
  }
  return !!document.querySelector('#layer [data-test="modal"]');
}

export default {
  mount(el, ctx) {
    const { h, svg, hall, sim, clock, chaos, fmt } = ctx;
    const s = ctx.session;
    const held = sim.held;

    if (!held.length) {
      const back = h('button', { type: 'button', class: 'btn purple pay-btn', 'data-test': 'back' }, '좌석 다시 선택');
      el.append(h('div', { class: 'pay-empty' }, h('p', { class: 'pay-empty-text' }, '선택된 좌석이 없습니다.'), back));
      ctx.on(back, 'click', () => ctx.go('zone'));
      return;
    }

    const date = ctx.dateById(held[0].dateId || s.date);
    const holdUntil = Math.min(...held.map((x) => x.holdUntil));
    /** 끝나는 시각: 좌석 선택 제한(8분)이 있으면 그것, 없으면 잡은 자리의 확보 시간. */
    const limitAt = () => (Number.isFinite(sim.deadline) ? sim.deadline : holdUntil);
    const items = held.map((x) => {
      const z = hall.zoneById(hall.parseSeatId(x.seatId).zone);
      return { id: x.seatId, label: hall.seatLabel(x.seatId), zone: z, grade: ctx.grades[z.grade] || ctx.grades.general };
    });
    const count = items.length;
    const ticketSum = items.reduce((sum, it) => sum + it.zone.price, 0);
    const feeSum = FEE * count;
    const total = ticketSum + feeSum + SHIP;
    const num = (n) => Number(n).toLocaleString('ko-KR');

    // ── 맨 위: 남은 시간 ──
    const remain = h('b', { class: 'pay-hold-num', 'data-test': 'hold-left' }, mmss(limitAt() - clock.now()));
    const clockIcon = svg(
      'svg',
      { class: 'pay-hold-ico', viewBox: '0 0 24 24', 'aria-hidden': 'true' },
      svg('circle', { cx: 12, cy: 12, r: 9, fill: 'none', stroke: 'currentColor', 'stroke-width': 2 }),
      svg('path', { d: 'M12 7v5.2l3.4 2', fill: 'none', stroke: 'currentColor', 'stroke-width': 2, 'stroke-linecap': 'round' }),
    );
    const hold = h(
      'div',
      { class: 'pay-hold', role: 'timer', 'aria-live': 'off' },
      h('p', { class: 'pay-hold-row' }, clockIcon, h('span', { class: 'pay-hold-label' }, '남은 시간'), remain),
      h('p', { class: 'pay-hold-note' }, '시간 내에 결제하지 않으면 좌석 선택이 취소됩니다.'),
    );

    // ── 예매 정보 ──
    const kv = (k, v) => [h('dt', k), h('dd', v)];
    const dateText = date ? `${date.ymd.replace(/-/g, '.')} (${date.day}) ${ctx.show.round || '1회'}` : '-';
    const info = h(
      'section',
      { class: 'pay-sec' },
      h('h2', { class: 'pay-h' }, '예매 정보'),
      h('div', { class: 'pay-show' }, h('p', { class: 'pay-show-title' }, ctx.show.title), h('p', { class: 'pay-show-venue' }, ctx.show.venue)),
      h(
        'dl',
        { class: 'pay-kv' },
        kv('관람일시', dateText),
        items.flatMap((it) => [
          ...kv('좌석', it.label),
          ...kv('등급', h('span', { class: 'pay-grade' }, h('i', { class: `pay-dot is-${it.zone.grade}`, 'aria-hidden': 'true' }), it.grade.label)),
        ]),
        kv('매수', `${count}매`),
      ),
    );

    // ── 예매자 정보(회원 정보로 미리 채워진 가짜 정보 — 입력칸이 아니에요) ──
    const buyer = h(
      'section',
      { class: 'pay-sec', 'data-test': 'buyer' },
      h('h2', { class: 'pay-h' }, '예매자 정보'),
      h('dl', { class: 'pay-kv pay-buyer' }, kv('이름', BUYER.name), kv('연락처', BUYER.phone)),
    );

    // ── 결제수단(12-07 실제 화면: 빨간 체크 '다른 결제수단' · 네 칸 탭 · 신용카드면 카드사 · 할부) ──
    const check = svg('svg', { class: 'pay-way-ico', viewBox: '0 0 24 24', 'aria-hidden': 'true' }, svg('path', { d: 'M3.5 12.5l5.5 5.5L20.5 6', fill: 'none', stroke: 'currentColor', 'stroke-width': 3, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));
    const methods = METHODS.map((label) => h('button', { type: 'button', class: 'pay-method', 'data-test': 'pay-method', 'data-value': label, 'aria-pressed': 'false' }, label));
    const arrow = svg(
      'svg',
      { class: 'pay-free-ico', viewBox: '0 0 20 20', 'aria-hidden': 'true' },
      svg('circle', { cx: 10, cy: 10, r: 8.5, fill: 'none', stroke: 'currentColor', 'stroke-width': 1.4 }),
      svg('path', { d: 'M8.3 6.4l4.2 3.6-4.2 3.6z', fill: 'currentColor' }),
    );
    const select = (label, list) => h('select', { class: 'pay-sel', 'aria-label': label }, list.map((v) => h('option', { value: v }, v)));
    const card = h(
      'div',
      { class: 'pay-card', hidden: true },
      h('p', { class: 'pay-free' }, h('span', '무이자할부 전체보기'), arrow),
      h('div', { class: 'pay-selects' }, select('카드사', CARDS), select('할부', PLANS)),
    );
    const how = h('section', { class: 'pay-sec pay-way' }, h('h2', { class: 'pay-way-h' }, check, '다른 결제수단'), h('div', { class: 'pay-tabs' }, methods), card);

    // ── 결제예정금액 ──
    const cell = (k, v) => h('div', { class: 'pay-cell' }, h('span', k), h('b', num(v)));
    const op = (kind) => h('i', { class: `pay-op is-${kind}`, 'aria-hidden': 'true' });
    const money = h(
      'section',
      { class: 'pay-sec pay-sum' },
      h('h2', { class: 'pay-h pay-h-plain' }, '결제예정금액'),
      h('div', { class: 'pay-row' }, cell('티켓금액', ticketSum), op('plus'), cell('예매수수료', feeSum), op('plus'), cell('배송료', SHIP)),
      h('div', { class: 'pay-row is-minus' }, cell('할인', 0), op('minus'), cell('쿠폰/예매권', 0), op('minus'), cell('포인트', 0)),
      h('p', { class: 'pay-final' }, h('b', { 'data-test': 'pay-total' }, num(total)), h('span', '원')),
    );

    // ── 약관동의 ──
    const agree = h('input', { type: 'checkbox', class: 'pay-check', 'data-test': 'agree', id: 'pay-agree' });
    const fold = h(
      'button',
      { type: 'button', class: 'pay-fold', 'aria-expanded': 'true', 'aria-label': '취소규정 펼치기' },
      svg('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' }, svg('path', { d: 'M5 9l7 7 7-7', fill: 'none', stroke: 'currentColor', 'stroke-width': 1.8, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' })),
    );
    const rules = h('ul', { class: 'pay-rules' }, [cancelLine(date && date.ymd), '취소수수료 : 티켓금액의 0~30% 변경'].filter(Boolean).map((t) => h('li', t)));
    const consent = h(
      'section',
      { class: 'pay-sec pay-consent' },
      h('h2', { class: 'pay-h pay-h-plain' }, '약관동의'),
      h('div', { class: 'pay-terms-row' }, h('label', { class: 'pay-agree', for: 'pay-agree' }, agree, h('span', '(필수) 취소규정 동의')), fold),
      rules,
    );
    ctx.on(fold, 'click', () => {
      const open = fold.getAttribute('aria-expanded') !== 'true';
      fold.setAttribute('aria-expanded', String(open));
      rules.hidden = !open;
    });

    // ── 맨 아래 고정 띠: [결제금액 | 약관동의 후 결제를 진행해 주세요] → 동의하면 [결제하기] ──
    const pay = h('button', { type: 'button', class: 'pay-go', 'data-test': 'pay' }, '약관동의 후 결제를 진행해 주세요');
    const sum = h('div', { class: 'pay-bar-sum' }, h('span', '결제금액'), h('b', `${num(total)}원`));
    let foot = null;
    try {
      const d = typeof ctx.ui.dock === 'function' ? ctx.ui.dock(sum, pay) : null;
      foot = d instanceof Node ? d : d && d.el instanceof Node ? d.el : null;
    } catch {
      foot = null;
    }
    if (!foot) foot = h('div', { class: 'pay-foot' }, sum, pay);
    foot.classList.add('pay-dock');
    const syncPay = () => {
      const ready = agree.checked;
      pay.classList.toggle('is-ready', ready);
      pay.textContent = ready ? '결제하기' : '약관동의 후 결제를 진행해 주세요';
    };
    ctx.on(agree, 'change', syncPay);

    el.append(hold, info, buyer, how, money, consent, foot);

    let method = null;
    let paying = false;
    let ended = false;

    const expire = async () => {
      if (ended) return;
      ended = true;
      remain.textContent = '0:00';
      hold.classList.add('is-late');
      ctx.log({ result: 'timeout' });
      // 8분 제한은 app.js 가 안내 창을 띄워 결과로 보내요. 잠깐 기다려도 이 화면 그대로면(그 창이 없으면) 여기서 끝내요.
      if (Number.isFinite(sim.deadline)) {
        await ctx.sleep(2500);
        while (modalBusy(ctx.ui)) await ctx.sleep(400); // 다른 창(시간 초과 안내 등)이 떠 있으면 닫힐 때까지
        await ctx.sleep(600); // 그 창을 닫고 결과로 넘어가는 중일 수 있어요
      }
      if (!ctx.alive()) return;
      sim.releaseAll(clock.now());
      await ctx.modal({ body: TIMEOUT_TEXT, actions: [{ label: '확인', value: 'ok', main: true }] });
      ctx.finish(false, TIMEOUT_REASON);
    };

    const tick = (t) => {
      if (ended) return;
      const left = limitAt() - t;
      remain.textContent = mmss(left);
      hold.classList.toggle('is-late', left <= 30000);
      if (left <= 0 && !paying) expire();
    };
    tick(clock.now());
    ctx.every(200, tick);

    const pick = (b) => {
      method = b ? b.dataset.value : null;
      methods.forEach((m) => m.setAttribute('aria-pressed', String(m === b)));
      card.hidden = method !== CARD;
    };
    methods.forEach((b) =>
      ctx.on(b, 'click', () => {
        if (paying || ended) return;
        pick(b);
      }),
    );

    /** 이번 결제가 튕길까 — 한 판에 많아야 한 번. */
    const bounceNow = () => {
      const L = s.log.pay || (s.log.pay = {});
      if (L.bounced) return false;
      try {
        return !!chaos.roll('payError');
      } catch {
        return false;
      }
    };

    /** 튕긴 뒤: 결제 화면이 처음 상태로(실제 후기 "진행이 초기화"). 좌석·남은 시간은 그대로. */
    const resetForm = () => {
      pick(null);
      agree.checked = false;
      syncPay();
      window.scrollTo(0, 0);
    };

    ctx.tap(pay, async () => {
      if (paying || ended) return;
      // 알림은 밑을 막지 않아서(base.css .toast) 알림이 동의 줄 위에 떠 있어도 동의 줄이 바로 눌려요(12-05 검수)
      if (!method) return ctx.toast('결제 수단을 선택해주세요.');
      if (!agree.checked) return ctx.toast('필수 항목에 동의해주세요.'); // 공연 상세 동의 칸과 같은 글
      paying = true;
      pay.classList.add('is-wait');
      // 가끔 '현재 접속자가 많아…' 안내가 먼저 떠요(렉 연출가가 정해요). 그사이에도 남은 시간은 줄어요.
      try {
        if (chaos.roll('busy')) await chaos.busyNotice('pay');
      } catch {
        /* 안내를 못 띄워도 결제는 이어 가요 */
      }
      if (!ctx.alive()) return;
      const t0 = clock.now();
      const bounce = bounceNow();
      const wait = ctx.loading('결제 진행 중입니다.');
      const lag = Math.max(0, Number(chaos.reactionDelay('pay')) || 0);
      const base = 700 + ctx.rng.range(0, 600);

      if (bounce) {
        // 결제 앱으로 넘어가는 듯하다가 취소돼요 → 처음 상태로
        s.log.pay.bounced = 1;
        await ctx.sleep(base + lag * 0.5);
        wait.set('결제 앱으로 이동합니다.');
        await ctx.sleep(900 + ctx.rng.range(0, 900));
        wait.close();
        pay.classList.remove('is-wait');
        await ctx.alert('결제가 취소되었습니다.');
        if (!ctx.alive()) return;
        ctx.lag('bounce', clock.now() - t0, 1);
        paying = false;
        resetForm();
        if (clock.now() > limitAt()) expire();
        return;
      }

      // 오래 걸리면 안내 글이 바뀌어요(실제 앱처럼)
      if (lag > 2500) ctx.after(base + 2000, () => wait.set('잠시만 기다려주세요.'));
      await ctx.sleep(base + lag);
      wait.close();
      pay.classList.remove('is-wait');
      if (lag > 0) ctx.lag('pay', lag, 1);
      paying = false;
      if (clock.now() > limitAt()) return expire();
      ended = true;
      ctx.log({ result: 'ok', method });
      ctx.finish(true);
    });
  },
  unmount() {},
};
