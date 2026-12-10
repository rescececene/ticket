// 결과 — 여기만 해요체 설명을 써요('연습용' 작은 표시는 위 검은 띠가 보여 줘요. 결과 이미지 안에도 넣어요).
// 시험 계약: 다시 하기 [data-test="again"] → 'home', 결과 이미지 복사 [data-test="copy-image"](data-mode="copy" | "save"),
//   순위 칸 #board-slot [data-test="board-slot"](순위 파일이 없거나 board.isOn() 이 false 면 hidden — 안은 board-view.js 의 [data-test="board"]), 실패 이유 [data-test="why"](data-kind="timeout" | "soldout" | …),
//   타임라인 막대 [data-test="timeline"](조각마다 data-key — 'btnLate' 버튼 늦게 열림 · 'react' 내 반응 · 'queue' …),
//   렉 목록 [data-test="lags"], 잡은 자리 좋은 정도 [data-test="seat-rank"].
//   맨 위: 성공한 판은 '실제 예매 시간' [data-test="work"] · '전체' [data-test="total"], 실패한 판은 작은 '걸린 시간 ○' [data-test="took"](안에 total),
//   '다음엔 이렇게' 한두 줄 [data-test="advice"](없으면 칸 없음), 처음 대기 순서 [data-test="queue-first"],
//   맨 아래 연습 안내 위 접는 칸 '실전 전에 꼭' [data-test="ready"](details — 처음엔 접힘).
//   ?test=1 이면 그린 결과 이미지 크기를 window.__test.resultImage = { width, height, bytes, rankLine, png(data: 주소) } 로 내놓아요.
// 읽을 것: session.outcome { ok, reason('timeout' | 'soldout' | 글), totalMs }, session.saved { isBest, best, prev }(이미 저장됨),
//   session.openInfo { btnLateMs, reactMs, netMs }(open.js), session.log / time / trail / loads(타임라인),
//   session.lags(렉 종류별 { ms, n } — 이름은 ctx.chaos.labels), session.seats.
// 순위: js/board.js(isOn · resultFromState · finishRun · sendNick · refreshBoard · copyResultImage · canCopyImage)와
//   js/board-view.js(mountBoard)를 따로 불러요(import()). 못 불러오거나 board.isOn() 이 false 면(시험 주소 등) 순위 칸을 숨겨요.
//   공유 단추는 하나 — board.copyResultImage(복사가 안 되는 브라우저면 그 함수가 저장해 줘요). board.js 가 없으면 예전처럼 저장.
//   순위(전체 등수)를 받으면 결과 이미지를 다시 그려 '전체 ○명 중 ○등' 한 줄을 넣어요(11-28 오늘 순위 없앰).

import { summarize, drawCard, canvasBlob, saveCard, cardName, dur, lagValue, LOAD, runSeatScore, phaseInfo, legendRows, boardLine, timeOf, bestParts, seatPctText, lagShownMs, adviceLines } from '../resultcard.js';
import { runTimes } from '../store.js';

// 실전 전에 꼭(12-05 검수: 실전 준비를 알려 주는 곳이 없었어요). 회사 · 팬클럽 · 멤버십 · 공연 이름은 안 써요(위장 규칙).
const READY_TIPS = Object.freeze([
  '앱을 최신 버전으로 업데이트하고, 로그인이 돼 있는지 미리 확인해요.',
  '결제 카드를 미리 등록하고, 결제 비밀번호나 생체 인증을 한 번 해 봐요.',
  '계정 하나에 기기는 한 대만 써요.',
  '선예매는 인증을 미리 끝내 둬요.',
  '정각은 정확한 시계에 맞추고, 몇 분 전에 미리 접속해 둬요.',
  '대기 중에는 새로고침이나 뒤로 가기를 하지 않아요.',
]);

// ── 순위 파일(한 번만 불러요) ──
let boardLoad = null;
function loadBoard() {
  if (!boardLoad) {
    const get = (path) =>
      import(path).catch((err) => {
        console.warn(`[result] ${path} 를 못 불러왔어요 — 순위 칸 없이 보여요`, err);
        return null;
      });
    boardLoad = Promise.all([get('../board.js'), get('../board-view.js')]).then(([board, view]) => ({ board, view }));
  }
  return boardLoad;
}

/** 이 브라우저가 그림 복사를 할 수 있나(board.js 가 있으면 그 판단을 따라요). */
function canCopy(board) {
  try {
    if (board && typeof board.canCopyImage === 'function') return !!board.canCopyImage();
    return !!(window.isSecureContext && typeof window.ClipboardItem === 'function' && navigator.clipboard && typeof navigator.clipboard.write === 'function');
  } catch {
    return false;
  }
}

/** 순위 서버 답에 이번 판 전체 등수(all.rank)가 있나 — 11-28 '오늘' 순위 없앰. */
const hasRank = (data) => !!(data && data.all && data.all.rank != null && Number.isFinite(Number(data.all.rank)) && Number(data.all.rank) >= 1);

export default {
  mount(el, ctx) {
    const { h, svg, hall, fmt } = ctx;
    const s = ctx.session;
    // 들어갔을 때(날짜 화면) 예매율은 sim 이 지난 시각으로 다시 셀 수 있어요(이미 팔린 자리는 다시 안 풀려요) → '다음엔 이렇게'
    const soldShare = ctx.sim && typeof ctx.sim.soldShare === 'function' ? (t) => ctx.sim.soldShare(t) : null;
    const sum = summarize(s, { labels: ctx.chaos.labels, store: ctx.store, soldShare });
    // 12-05 사용자 "통일": 화면에는 '지옥' 이름을 안 써요(난이도는 '실전 모드' 하나뿐) — 결과 '가장 빠른 성공' · 이미지 '최고 기록'
    const diffLabel = '';

    // ── 걸린 시간: 실제 예매 시간(전체 − 렉)을 크게, 전체 시간은 오른쪽에 작게. 순위 서버 답이 오면 그 숫자로 바꿔요 ──
    // 실패한 판은 '실제 예매 시간'(성공한 판의 순위 기준)을 크게 안 보여요 — 작게 '걸린 시간 ○'(전체 시간)만(12-05 검수)
    const t0 = timeOf(sum);
    const workEl = h('b', { 'data-test': 'work' }, dur(t0.work));
    const totalEl = h('span', { 'data-test': 'total' }, dur(t0.total));
    const paintTime = () => {
      const t = timeOf(sum);
      workEl.textContent = dur(t.work);
      totalEl.textContent = dur(t.total);
    };
    const timeBox = sum.ok
      ? h(
          'div',
          { class: 'rs-total' },
          h('span', { class: 'rs-total-name' }, '실제 예매 시간'),
          h('span', { class: 'rs-total-val' }, workEl, h('span', { class: 'rs-total-all' }, '전체 ', totalEl)),
        )
      : h('p', { class: 'rs-took', 'data-test': 'took' }, '걸린 시간 ', totalEl);

    // ── 다음엔 이렇게: 이 판 기록의 숫자로 한두 줄(매진 · 8분 초과 · 성공 · 보안문자 오답) ──
    const advice = adviceLines(sum);
    const adviceBox = advice.length ? h('div', { class: 'rs-advice', 'data-test': 'advice' }, advice.map((t) => h('p', t))) : null;

    // ── 맨 위: 성공·실패 ──
    const head = h(
      'section',
      { class: `rs-hero ${sum.ok ? 'is-ok' : 'is-fail'}`, 'data-test': 'result-head' },
      h('h1', { class: 'rs-title' }, sum.ok ? '예매 성공' : '예매 실패'),
      sum.ok && sum.seat
        ? [h('p', { class: 'rs-seat' }, sum.seat.label), h('p', { class: 'rs-sub' }, `${sum.date} · ${sum.seat.grade} ${fmt.won(sum.seat.price)}`)]
        : [
            h('p', { class: 'rs-why', 'data-test': 'why', 'data-kind': sum.reasonKind || 'other' }, sum.why || '좌석을 잡지 못했어요'),
            sum.lastPhase ? h('p', { class: 'rs-sub' }, `${sum.lastPhase.label} 단계까지 갔어요`) : null,
          ],
      timeBox,
      adviceBox,
    );

    // ── 잡은 자리 좋은 정도(미니 배치도) ──
    let seatBox = null;
    if (sum.ok && sum.seat) {
      const r = sum.seat.rank;
      const map = svg('svg', { class: 'rs-map', viewBox: hall.viewBox(), role: 'img', 'aria-label': `${sum.seat.label} 위치` });
      map.append(svg('polygon', { points: hall.pointsAttr(hall.STAGE.poly), class: 'rs-map-stage' }));
      map.append(svg('text', { x: hall.STAGE.cx, y: hall.STAGE.cy + 14, class: 'rs-map-stage-text', 'text-anchor': 'middle' }, 'STAGE'));
      for (const z of hall.ZONES) {
        const cls = z.id === sum.seat.zone.id ? 'is-mine' : ''; // 내 구역만(12-10: 구역 한 칸 = 좌석 화면 하나 — 1층 C1 을 잡았는데 2층 C1 까지 칠하지 않아요)
        for (const piece of z.polys || [z.poly]) map.append(svg('polygon', { points: hall.pointsAttr(piece), class: `rs-map-zone ${cls}` }));
      }
      const pos = hall.seatById(sum.seat.id);
      if (pos) map.append(svg('circle', { cx: pos.x, cy: pos.y, r: 12, class: 'rs-map-dot' }));
      seatBox = h(
        'section',
        { class: 'rs-card rs-place', 'data-test': 'seat-rank' },
        h('h2', { class: 'rs-h' }, '잡은 자리'),
        h(
          'div',
          { class: 'rs-place-row' },
          h(
            'div',
            { class: 'rs-place-text' },
            h('p', { class: 'rs-pill' }, r ? r.label : '좌석'),
            // '상위 n%'는 50% 이하일 때만 — '상위 83%'는 거의 꼴찌라는 뜻이라 헷갈려요(12-05 검수). 넘으면 이름표('먼 자리')만
            seatPctText(r) ? h('p', { class: 'rs-place-pct' }, '전체 좌석 중 ', h('b', seatPctText(r))) : null,
            h('p', { class: 'rs-place-zone' }, sum.seat.zone.name),
          ),
          map,
        ),
      );
    }

    // ── 순위 칸(서버) — 순위 파일을 불러오면 보여요 ──
    const slot = h('section', { id: 'board-slot', class: 'rs-board', 'data-test': 'board-slot', 'aria-label': '순위', hidden: true });

    // ── 단계별 시간(타임라인 막대) — 예매하기는 '버튼 늦게 열림'·'내 반응'으로 나눠 보여요 ──
    const bar = h('div', { class: 'rs-bar', 'data-test': 'timeline', role: 'img', 'aria-label': '단계별 걸린 시간 막대' });
    for (const seg of sum.tl.segs) {
      if (seg.key === LOAD.key && seg.end - seg.start < 50) continue; // 0.05초도 안 되는 기다림은 막대에서 빼요(목록에도 없어요)
      const p = phaseInfo(seg.key);
      const left = (seg.start / sum.tl.total) * 100;
      const width = Math.max(0.6, ((seg.end - seg.start) / sum.tl.total) * 100);
      bar.append(
        h('i', {
          class: seg.key === LOAD.key ? 'rs-seg is-load' : 'rs-seg',
          style: { left: `${left}%`, width: `${width}%`, background: seg.key === LOAD.key ? null : p.color },
          'data-key': seg.key,
        }),
      );
    }
    const legend = h(
      'ul',
      { class: 'rs-legend' },
      legendRows(sum.tl, sum.open).map((p) =>
        h(
          'li',
          { 'data-key': p.key },
          h('i', { class: p.key === LOAD.key ? 'rs-swatch is-load' : 'rs-swatch', style: p.key === LOAD.key ? null : { background: p.color }, 'aria-hidden': 'true' }),
          h('span', { class: 'rs-legend-name' }, p.label),
          h('b', p.text),
        ),
      ),
    );
    const facts = [];
    // 처음 대기 순서 = 대기 화면에서 처음 본 숫자(건너뛴 판은 누른 순간 순번의 0.15배) — 순위 서버로 보내는 값과 같아요
    if (sum.queueShown != null) facts.push(['처음 대기 순서', `${fmt.num(sum.queueShown)}번째`, 'queue-first']);
    facts.push(['보안문자 틀림', `${sum.captchaWrong}번`]);
    facts.push(['좌석 누른 횟수', sum.seatMissed > 0 ? `${sum.seatTries}번 · 놓침 ${sum.seatMissed}번` : `${sum.seatTries}번`]);
    const steps = h(
      'section',
      { class: 'rs-card' },
      h('h2', { class: 'rs-h' }, '단계별 시간'),
      bar,
      legend,
      h('dl', { class: 'rs-kv' }, facts.flatMap(([k, v, test]) => [h('dt', k), h('dd', test ? { 'data-test': test } : null, v)])),
    );

    // ── 렉 때문에 잃은 시간 ──
    const lagBox = sum.lags.length
      ? h(
          'section',
          { class: 'rs-card', 'data-test': 'lags' },
          // 합계 = 줄마다 보이는 숫자(0.1초 단위)의 합 — 줄을 더하면 이 숫자예요(결과 이미지와 같아요)
          h('div', { class: 'rs-h-row' }, h('h2', { class: 'rs-h' }, '렉 때문에 잃은 시간'), lagShownMs(sum.lags) > 0 ? h('b', { class: 'rs-lag-total', 'data-test': 'lag-total' }, dur(lagShownMs(sum.lags))) : null),
          h('dl', { class: 'rs-kv' }, sum.lags.map((r) => [h('dt', r.label), h('dd', lagValue(r))])),
        )
      : h('section', { class: 'rs-card', 'data-test': 'lags' }, h('h2', { class: 'rs-h' }, '렉 때문에 잃은 시간'), h('p', { class: 'rs-muted' }, '이번 판은 렉이 없었어요.'));

    // ── 내 기록 — 최고 기록은 '실제 ○ (전체 ○)'(맨 위 숫자 · 순위 칸 · 처음 화면 · 결과 이미지와 같은 글) ──
    const bestSeat = ctx.store.bestSeatRun ? ctx.store.bestSeatRun(s.diff, runSeatScore) : null;
    const newTag = h('span', { class: 'rs-new', hidden: !sum.isBest }, '새 기록');
    const bestDd = h('dd', { 'data-test': 'best' });
    const slower = h('p', { class: 'rs-muted', hidden: true });
    const paintBest = () => {
      const best = sum.best && sum.best.ok ? sum.best : null;
      const bt = best ? runTimes(best) : null;
      const bp = bt ? bestParts(best) : null;
      if (bp) bestDd.replaceChildren(h('span', { class: 'rs-best-work' }, bp.work), ' ', h('span', { class: 'rs-best-all' }, bp.total));
      else bestDd.textContent = '아직 없어요';
      newTag.hidden = !sum.isBest;
      // 화면에 보이는 0.1초 단위끼리 빼요(60.3초 − 55.0초 = 5.3초로 보이게)
      const tenth = (v) => Math.round(Math.max(0, Number(v) || 0) / 100) * 100;
      const gap = !sum.isBest && bt && sum.ok ? tenth(timeOf(sum).work) - tenth(bt.work) : 0;
      slower.hidden = !(gap > 0);
      slower.textContent = gap > 0 ? `최고 기록보다 ${dur(gap)} 늦었어요.` : '';
    };
    paintBest();
    const mine = h(
      'section',
      { class: 'rs-card' },
      h('div', { class: 'rs-h-row' }, h('h2', { class: 'rs-h' }, '내 최고 기록'), newTag),
      h(
        'dl',
        { class: 'rs-kv' },
        h('dt', diffLabel ? `${diffLabel} 가장 빠른 성공` : '가장 빠른 성공'),
        bestDd,
        bestSeat && bestSeat.seatLabels && bestSeat.seatLabels[0] ? [h('dt', '가장 좋은 자리'), h('dd', bestSeat.seatLabels[0])] : null,
        sum.tally && sum.tally.runs > 0 ? [h('dt', '지금까지'), h('dd', `${sum.tally.runs}번 중 ${sum.tally.wins}번 성공`)] : null,
      ),
      slower,
    );

    // ── 단추: 다시 하기 · 결과 이미지 복사(복사가 안 되는 브라우저 · 순위 파일이 없을 때는 '저장') ──
    const again = h('button', { type: 'button', class: 'rs-btn', 'data-test': 'again' }, '다시 하기');
    const share = h('button', { type: 'button', class: 'rs-btn is-line', 'data-test': 'copy-image' });
    const note = h('p', { class: 'rs-note' }, ctx.notes.practice);
    // 실전 전에 꼭 — 처음엔 접혀 있어요(누르면 펼쳐져요)
    const ready = h(
      'details',
      { class: 'rs-ready', 'data-test': 'ready' },
      h('summary', { class: 'rs-ready-sum' }, '실전 전에 꼭'),
      h('ul', { class: 'rs-ready-list' }, READY_TIPS.map((t) => h('li', t))),
    );

    el.append(head, ...(seatBox ? [seatBox] : []), slot, steps, lagBox, mine, h('div', { class: 'rs-actions' }, again, share), ready, note);

    let board = null; // board.js — 불러오면 채워요
    const setShareLabel = (mode) => {
      share.dataset.mode = mode;
      share.textContent = mode === 'copy' ? '결과 이미지 복사' : '결과 이미지 저장';
    };
    setShareLabel(canCopy(null) ? 'copy' : 'save'); // 순위 파일을 불러오면 다시 맞춰요

    // ── 결과 이미지: 미리 그려 둬요(아이폰 복사·공유는 누른 순간에 바로 해야 해서) ──
    let blob = null;
    const name = cardName(sum.at);
    const render = () => {
      if (blob) return blob;
      const canvas = drawCard(sum, { diffLabel });
      blob = canvasBlob(canvas);
      // 시험(?test=1)이면 그림도 내놓아요(시험이 파일로 저장해 눈으로 봐요)
      ctx.expose('resultImage', { width: canvas.width, height: canvas.height, bytes: blob.size, rankLine: boardLine(sum), png: ctx.test ? canvas.toDataURL('image/png') : null });
      return blob;
    };
    const renderSoon = () =>
      ctx.after(120, () => {
        try {
          render();
        } catch (err) {
          console.warn('[result] 결과 이미지를 미리 못 그렸어요', err);
        }
      });
    renderSoon();

    ctx.on(again, 'click', () => ctx.go('home'));

    let busy = false;
    const tell = (how) => {
      if (how === 'copied') ctx.toast('결과 이미지를 복사했어요', { kind: 'good' });
      else if (how === 'downloaded') ctx.toast('결과 이미지를 저장했어요', { kind: 'good' });
      else if (how === 'failed') ctx.toast('이미지를 저장하지 못했어요. 화면을 캡처해 주세요', { kind: 'warn' });
    };
    ctx.on(share, 'click', () => {
      if (busy) return;
      let img = null;
      try {
        img = render();
      } catch (err) {
        console.warn('[result] 결과 이미지를 못 그렸어요', err);
        ctx.toast('이미지를 만들지 못했어요. 화면을 캡처해 주세요', { kind: 'warn' });
        return;
      }
      busy = true;
      // 누른 그 순간에 바로 불러요(앞에 await 없이 — 아이폰 사파리는 터치 안에서만 복사돼요)
      let job;
      try {
        job = board && typeof board.copyResultImage === 'function' ? board.copyResultImage(img, { name }) : saveCard(img, name);
      } catch (err) {
        job = Promise.reject(err);
      }
      Promise.resolve(job)
        .then((how) => {
          tell(how);
          if (how !== 'copied' && share.dataset.mode === 'copy') setShareLabel('save'); // 이 브라우저는 복사가 안 돼요
        })
        .catch((err) => {
          console.warn('[result] 결과 이미지 복사·저장 실패', err);
          tell('failed');
        })
        .finally(() => {
          busy = false;
        });
    });

    // ── 순위: 기록 보내기(한 판에 한 번 — board.js 가 지켜요) → 순위 칸(board-view.js) ──
    const takeRank = (data) => {
      if (!ctx.alive() || !sum.ok || !hasRank(data)) return;
      const prev = sum.board && sum.board.all;
      if (prev && prev.rank === data.all.rank && prev.of === data.all.of) return;
      sum.board = data; // 결과 이미지에 '전체 ○명 중 ○등'
      blob = null;
      renderSoon();
    };
    // 서버가 이 판을 저장하고 잰 시간(전체 · 실제 예매 시간)이 오면 위 숫자와 결과 이미지를 그 값으로 — 순위 칸과 같은 숫자예요
    const takeTime = (data) => {
      if (!ctx.alive() || !data || data.saved !== true || (data.from && data.from !== 'finish' && data.from !== 'nick')) return;
      const work = Number(data.work_ms);
      const total = Number(data.total_ms);
      if (data.work_ms == null || data.total_ms == null || !Number.isFinite(work) || !Number.isFinite(total)) return;
      if (sum.serverTime && sum.serverTime.work === work && sum.serverTime.total === total) return;
      sum.serverTime = { work, total };
      paintTime();
      // 이 판 기록에도 서버가 잰 시간을 적어요 → 처음 화면·'내 최고 기록'·결과 이미지가 순위 칸과 같은 숫자
      const run = s.saved && s.saved.run;
      if (run && typeof ctx.store.setServerTime === 'function') {
        try {
          const top = ctx.store.setServerTime(run.at, run.diff, { work, total });
          sum.best = top;
          sum.isBest = !!(top && top.at === run.at && top.diff === run.diff);
          paintBest();
        } catch (err) {
          console.warn('[result] 서버 시간을 기록에 적지 못했어요', err);
        }
      }
      blob = null;
      renderSoon();
    };
    const watch = (p) => {
      Promise.resolve(p).then(
        (data) => {
          takeTime(data);
          takeRank(data);
        },
        () => {},
      );
      return p;
    };
    loadBoard().then(({ board: b, view }) => {
      if (!ctx.alive()) return;
      board = b && typeof b.copyResultImage === 'function' ? b : null;
      setShareLabel(board && canCopy(board) ? 'copy' : 'save');
      if (!b || !view || typeof b.finishRun !== 'function' || typeof view.mountBoard !== 'function') return; // 순위 칸은 숨긴 채로
      let on = false;
      try {
        on = typeof b.isOn === 'function' ? !!b.isOn() : true;
      } catch {
        on = false;
      }
      if (!on) return; // 순위 서버를 안 써요(시험 주소 등)
      let result = s;
      try {
        if (typeof b.resultFromState === 'function') result = b.resultFromState(s);
      } catch {
        result = s;
      }
      let nick;
      try {
        nick = typeof b.getNick === 'function' ? b.getNick() : undefined;
      } catch {
        nick = undefined;
      }
      slot.hidden = false;
      try {
        view.mountBoard(slot, watch(b.finishRun(result)), {
          ok: sum.ok,
          nick,
          mySeat: result && result !== s && result.seat ? result.seat : null,
          onNick: typeof b.sendNick === 'function' ? (v) => b.sendNick(v) : undefined,
          onRetry: typeof b.refreshBoard === 'function' ? () => watch(b.refreshBoard()) : undefined,
        });
      } catch (err) {
        console.warn('[result] 순위 칸을 그리지 못했어요', err);
        slot.replaceChildren();
        slot.hidden = true;
      }
    });
  },
  unmount() {},
};
