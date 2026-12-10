// 렉 장치예요 — 설계서 '렉 연출' + '극한의 현장감'. 렉 종류·문구·빈도는 실제 사례 표(docs/lag-cases.md 의 '사례 n')에 맞췄어요.
// 사례가 있는 렉은 그 모습대로, 근거가 약한 렉은 드물고 짧게 했어요. 꾸밈은 css/chaos.css(이름은 cx- 로 시작).
// 함수 이름·받는 값·돌려주는 값(아래 계약)은 그대로예요. 화면들이 이 모양을 믿고 불러요.
//
// 지킬 것
// - this.on 이 false(주소에 ?chaos=0)면 렉을 전혀 넣지 않아요: transition 은 바로 끝, reactionDelay 는 0,
//   queueHiccup·roll 은 false, busyNotice 는 바로 끝, wrapTap 은 바로 반응.
// - 기다릴 때는 clock.sleep(ms) 을 써요(?fast=N 이 먹게). ms 는 모두 흉내 시간이에요.
// - 렉이 아무리 심해도 끝까지 갈 수는 있어요(영영 안 끝나는 로딩·없는 페이지 화면 없음).
//   같은 렉은 연달아 두 번까지만 겹쳐요(세 번째는 가볍게). 한 판에 쌓인 렉이 많으면 뒤로 갈수록 짧아져요.
// - 렉은 대기 순번을 밀지 않아요. 순번은 open.js 가 설계서 공식(처음 누른 때 기준)으로만 정해요.
//   그래서 [예매하기]가 먹통이어도(사례 1·2) 순번은 그대로고, 대기 숫자 멈춤(사례 11)도 보이는 숫자만 멈춰요.
//
// 누가 렉 시간을 적나(결과 화면 "어디서 몇 초 잃었는지" — 이름은 LAG_LABELS)
// - chaos 가 적는 것: 화면 넘어갈 때(긴 로딩·뼈대·접속자 많음 창·멈춤·새로고침 대가), 누름이 늦게 먹힘(wrapTap 의 'tap'·'book'),
//   오픈 화면을 떠날 때 '정각 버튼 지연'(unlock)·'새로고침해야 열림', 대기 숫자 멈춤('queue' — 횟수만, 잃은 시간은 0),
//   reactionDelay 의 'tap'·'book'·'date'·'captcha'·'entryStall'·'entryLoad', 그리고 구역·좌석 화면이 아닌 곳에서 부른 'paint'.
// - 화면이 ctx.lag 로 적는 것(지금 화면들이 그렇게 해요): 'seat'·'zone' 늦음('tap' 으로),
//   'paint'(구역·좌석), 'confirm', 'pay', 'sold'(횟수만).
//   'stale'(좌석 지도가 옛날 정보)은 횟수만 적어요 — 실제로 기다린 시간이 아니라서 잃은 시간은 0이에요.
//   좌석 ↻(지도 새로고침)는 내가 고른 행동이라 로딩 시간을 렉으로 빼지 않고 'remap' 으로 횟수만 적어요.
//
// reactionDelay(kind) 의 kind — 화면들이 부르는 이름(ms 를 돌려줘요):
//   'tap'       보통 단추가 늦게 먹힘
//   'unlock'    오픈 정각 뒤 [예매하기]가 살아나기까지(예전 0.2~3초 → 12-07 0 → 12-10 밤부터 0~1초 무작위). 오픈 대기 화면이 한 번 불러요.
//   'book'      [예매하기] 누른 뒤 반응(먹통, 사례 1)
//   'entryStall' 이동 화면(① 파란 막대)이 중간에서 멈칫하는 시간. 0 이면 멈칫 없음(사례 1·3). 진입 화면이 한 번 불러요.
//   'entryLoad'  불러오기 화면(② 회색 덮개)이 보통보다 더 걸리는 시간. 0 이면 보통(사례 1·3).
//   'queueTick' 대기열 숫자를 다시 받기까지 더 쉬는 시간(들쭉날쭉)
//   'date'      날짜 고른 뒤 반응
//   'captcha'   보안문자 [입력완료] 뒤 반응
//   'paint'     화면 내용을 늦게 채우는 시간(배치도·좌석 칸이 회색 테두리만 보이다 늦게 칠해짐)
//   'zone'      구역 누른 뒤 반응
//   'soft'      다시 넣은 짧은 렉(0~0.5초 — 12-07 밤): 구역 배치도 칠하기 · 보안문자 [입력완료] 판정에 얹어요
//   'count'     남은 자리 숫자가 몇 ms 전 정보인지(몇 초마다 한꺼번에 바뀌는 옛날 정보, 시간이 거꾸로 가지 않아요)
//   'stale'     좌석 지도가 몇 ms 전 정보인지(눈에 보이는 빈자리가 이미 잡힌 자리 — 사례 16). 좌석 화면에 들어올 때 정해져요.
//   'refresh'   좌석 지도 새로 고침(↻) 눌렀을 때 로딩 시간
//   'seat'      좌석 누른 뒤 선택 표시까지(길수록 sim.check 에서 잘 뺏겨요)
//   'confirm'   [좌석선택완료] 뒤 서버 확인(0.15~1.5초 — 0.3초 넘을 때만 화면이 '잠시만 기다려주세요.' 덮개를 띄워요). 길수록 sim.tryGrab 에서 잘 뺏겨요
//   'pay'       결제 처리 중
// roll(event) 의 event — '지금 이 일이 일어날까?'(true/false):
//   'openStuck'  정각이 돼도 [예매하기]가 회색인 채로 남아서 화면 위 새로고침(↻, data-test="reload")을 눌러야 열림(사례 2·24)
//   'busy'       지금 '접속자가 많아…' 안내를 띄울까(true 면 화면이 await chaos.busyNotice(이름))
//   'payError'   결제 처리 뒤 한 번 튕김(사례 20·21·25). 연달아 두 번은 안 나요.
//
// 덤(안 써도 돼요): queueChecking(t) 대기 숫자가 한참 멈춰 있는 중인가, eta(ms) 예상 시간을 들쭉날쭉하게.
// whenCalm(): '터치 안 됨'(멈춤)과 접속자 많음 안내 창이 다 끝나면 풀리는 Promise. 화면이 그림·칸을 칠하기 시작하기 전에 기다려요
//   — 두 렉이 겹쳐 흐르면 결과 화면 '렉 때문에 잃은 시간'에 두 번 빠지니까요(12-05 검수 A4-6). 아무것도 없거나 렉이 꺼져 있으면 바로 풀려요.
//
// 12-07 밤 사용자 "터치 안 됨은 없도록 해 줘, 대신 렉은 있게": 누름이 버려지는 렉(넘어간 뒤 멈춤 '터치 안 됨' · 누르는 순간 멈춤 · 첫 터치 무시)은
//   모두 확률 0 이에요(TUNE 의 freezeAfter · freezeTap · ignore · bookIgnore). 아래 설명의 그 부분은 코드만 남아 있어요. 늦게 먹히는 렉은 그대로예요.
// 저절로 하는 것(화면은 신경 안 써도 돼요)
// - 화면 넘어갈 때(transition): 빙글빙글(가끔 끝나 갈 듯하다 다시 돌기), 뼈대만 먼저 보이기(큰 사진 띠가 있는 날짜 화면으로 갈 때만),
//   넘어가는 중 '접속 인원이 많아 대기 중입니다.' 창(저절로 닫힘), 새 화면이 뜬 뒤 '접속자가 많아…' 창([확인], 가끔 한 번 더),
//   1~3초 아무 터치도 안 먹는 멈춤(그동안 화면 움직임도 같이 멈춰요 — #app.cx-frozen). 새로고침·뒤로 가기로 대기열로 돌아오면 긴 로딩(사례 13).
//   [예매하기] 뒤(공연 상세 → 대기열·날짜)는 덮개를 얹지 않아요. 이동·불러오기 화면(진입 화면)이 그 자리예요.
//   좌석 → 결제도 덮개·창·멈춤이 없어요 — [좌석선택완료] 확인(confirm)이 서버 기다림 몫이에요(12-04 밤 사용자 "결제화면 버퍼링 거의없이").
// - 누름(wrapTap): 늦게 먹힘, 첫 터치 무시(다시 눌러야 — 사례 2), 연타하면 조금 더 늦어짐, 누르는 순간 멈춤.
//   [예매하기]는 아무 표시 없이 가만히 있다가 넘어가요(먹통 — 사례 1). 멈춤은 넣지 않아요.
//   구역·날짜 칸([data-zone]·[data-date])은 아주 짧게만(0~0.12초) 늦추고 매번 바로 넘겨요(광클은 화면이 처리). 좌석 칸([data-seat])은 늦춤 0
//   — 좌석 화면이 'seat'(0.06~0.13초)로 늦춰요(12-05 검수 A4-4).
//   data-quick="1" 단추([좌석선택완료])도 칸처럼 아주 짧게만 늦추고, 첫 터치 무시·누르는 순간 멈춤·연타로 늘이기가 없어요(12-05 검수 A4-1).
//   .is-off·aria-disabled="true"·disabled 단추는 렉 없이 바로 반응해요('예매 오픈 전입니다.' 같은 안내).
// - 대기열(queueHiccup): 숫자는 들쭉날쭉한 간격(0.6~2.6초)으로 새로 받고, 가끔 몇 초 동안 안 바뀌다 한꺼번에 줄어요(사례 11).
//   숫자를 흐리게 만들지 않아요(설계서: 큰 숫자는 늘 진하게).
// - 안내 창은 한 번에 하나만 떠요. 다른 창이 떠 있으면 그 위(맨 앞)에 떠요.

import { clock } from './clock.js';
import { h, modal } from './ui.js';
import { sim } from './sim.js';

/** 렉 종류 → 결과 화면에 보일 이름. */
export const LAG_LABELS = Object.freeze({
  load: '긴 로딩',
  white: '하얀 화면',
  unlock: '정각 버튼 지연', // 결과 타임라인의 '버튼 늦게 열림'(open.js 값, 새로고침 포함)과 헷갈리지 않게 다른 이름
  stuck: '새로고침해야 열림',
  book: '예매하기 먹통',
  tap: '버튼 늦게 먹힘',
  queue: '대기 순서 멈춤',
  paint: '화면 늦게 그려짐',
  stale: '좌석 지도 늦게 바뀜',
  sold: '이미 선택된 좌석',
  confirm: '좌석 확인 중',
  busy: '접속자 많음 안내',
  freeze: '터치 안 됨',
  pay: '결제 처리 중',
  refresh: '새로고침·뒤로 가기',
  remap: '좌석 새로고침', // 좌석 화면 ↻ — 횟수만(로딩 시간은 렉으로 안 빼요)
});

export const KINDS = Object.freeze(['tap', 'unlock', 'book', 'entryStall', 'entryLoad', 'queueTick', 'date', 'captcha', 'paint', 'zone', 'soft', 'count', 'stale', 'refresh', 'seat', 'confirm', 'pay']);
export const EVENTS = Object.freeze(['openStuck', 'busy', 'payError']);

// ── 세기 ─────────────────────────────────────────────────────
// 늦음은 [[확률, 최소 ms, 최대 ms], …] — 첫 칸이 '가벼운 렉'. 숫자 하나는 그 일이 일어날 확률.
// 빠진 칸은 그 렉이 없다는 뜻(연습은 설계서대로 1·2·6번만 가볍게). 지옥이 기본이에요(처음 화면 고정).
const TUNE = Object.freeze({
  hell: {
    // 12-07 사용자: "티켓 예매하기 시간 풀리면 억까 없이 풀리게 해 줘" → 정각에 바로 열려요(늦게 살아남 · 새로고침해야 열림 없앰).
    //   (예전: 단추가 0.2~3초 늦게 살아남 · 15% 새로고침해야 열림 — 사례 1·2·3·24)
    unlock: [[1, 0, 1000]], // 12-10 밤 사용자(진짜 예매 해 보고) "예매버튼 열리는거 0~1초 랜덤으로 열리게": 정각 뒤 0~1초 사이 아무 때나 열려요. 순번엔 거의 안 들어가요(open.js — 0.8초 넘은 만큼의 15%)
    stuck: 0,
    // [예매하기] 먹통(사례 1): 눌러도 아무 표시 없이 가만히 있다가 넘어가요.
    book: [[0.6, 80, 350], [0.27, 700, 1500], [0.13, 1500, 2600]],
    // 첫 터치가 안 먹어서 다시 눌러야(사례 2). 12-04 부터 [예매하기]는 켜진 뒤 처리 전 마지막 누름 기준(js/taps.js)이라 다시 누른 때로 순번이 정해져요.
    bookIgnore: 0, // 12-07 밤 "터치 안 됨은 없도록, 대신 렉은 있게" — 첫 터치 무시 없음(예전 0.06)
    // 보통 단추가 늦게 먹힘·터치 안 됨(사례 1·26)
    tap: [[0.65, 120, 450], [0.27, 450, 1100], [0.08, 1100, 2000]],
    grid: [[1, 0, 120]],
    mash: [[1, 200, 600]],
    mashCap: 1200, // 연타로 더 늦어지는 건 한 번 누름에 이만큼까지
    // 12-07 밤 사용자: "터치 안 됨은 없도록 해 줘, 대신 렉은 있게" → 누름이 버려지는 렉(첫 터치 무시 · 누르는 순간 멈춤 · 넘어간 뒤 멈춤)은 모두 0.
    //   늦게 먹히는 렉(tap · react · 로딩)은 그대로예요. (예전 ignore 0.12 · freezeTap 0.05 · freezeAfter 0.15)
    ignore: 0,
    freezeTap: 0,
    freezeAfter: 0,
    // 12-07 밤 "없앴던 억까들 최대 0~0.5초로 조정해서 다시 넣어줘": [예매하기] 누른 뒤 불러오기 · 구역 화면 들어올 때 로딩 · 배치도 칠하기 · 보안문자 [입력완료] 판정에 얹는 짧은 렉
    soft: [[1, 0, 500]],
    freezeMs: [[0.6, 1000, 1800], [0.4, 1800, 2800]],
    // 화면 넘어갈 때 긴 로딩(사례 1·3·24)
    load: 0.6,
    loadMs: [[0.55, 1000, 2500], [0.33, 2500, 5000], [0.12, 5000, 8000]],
    relapse: 0.25,
    // 뼈대만 먼저(근거 약함 → 드물고 짧게)
    fill: 0.3,
    fillMs: [[1, 300, 1000]],
    // 새로고침·뒤로 가기 뒤 다시 뜨기(사례 13)
    white: [[0.6, 400, 900], [0.4, 900, 1600]],
    reload: [[1, 2000, 5000]],
    // '접속자가 많아…' 안내(사례 6·10·23 — 화면 문구 근거가 약해서 드물게)
    busy: 0.12,
    busyAuto: 0.5,
    busyAutoMs: [[1, 1500, 3000]],
    busyAgain: 0.15,
    // 결제 튕김(사례 20·21·25)
    payError: 0.15,
    // 그림 늦게 칠해짐(근거 약함 → 짧게)
    paintMs: [[0.6, 700, 1600], [0.4, 1600, 3000]],
    // 좌석 지도·남은 자리 숫자가 옛날 정보(사례 16 — 근거가 가장 확실해요). 지도는 늘 10초 안쪽으로만 늦어요(sim 보장 자리와 맞춤).
    // 12-08 검토: 구역에 막 들어온 지도가 ↻ 직후(0.5~1.5초)보다 훨씬 옛 정보(2.5~6.5초)였어요 — 판매가 빨라진 지금은 보이는 연두의 큰 몫이 이미 팔린 자리가 돼서
    //   들어올 때 늦음을 0.5~2초로 줄였어요(방금 불러온 지도는 새로고침한 지도만큼 새 정보). 그 뒤 3.5~8초마다 새로 받는 건 그대로예요.
    stale: { age: [[1, 500, 2000]], every: [[1, 3500, 8000]], lag: [[1, 500, 1500]] },
    count: { age: [[1, 4000, 9000]], every: [[1, 5000, 10000]], lag: [[1, 800, 2500]] },
    // 대기 숫자: 들쭉날쭉 받기 + 가끔 한참 안 바뀜(사례 11·12). 멈춤은 6초 안 — 차례가 와도 그 안에 넘어가요.
    queueTick: [[0.75, 600, 1500], [0.25, 1500, 2600]],
    queueStall: 0.12,
    queueHold: [[1, 3500, 6000]],
    eta: [0.3, 0.55, 1, 1.8, 3.6],
    // 날짜·보안문자·구역 누른 뒤 반응(사례 1)
    react: [[0.65, 200, 700], [0.27, 700, 1400], [0.08, 1400, 2200]],
    // 좌석 누른 뒤 선택 표시까지(사례 16)
    seat: [[1, 60, 130]], // 11-27 사용자: "자리 누르면 결제 버튼 뜨는 거 너무 느려" → 0.5~1초 → "0.5~0.7초로" → 12-04 밤 "좌석 클릭하면 … 버퍼링 거의없이 바로 뜨면 좋겠어 · 구매하기 버튼 뜨는거" → 0.06~0.13초
    // [좌석선택완료] 확인·결제 처리(근거 없음 → 짧게). 확인은 12-04 밤 사용자 "좌석 클릭하면 결제화면 버퍼링 거의없이 바로" →
    // 평균 약 0.37초 · 최대 1.5초(예전 1~5.5초, 12-05 검수 A4-1). 0.3초 안이면 좌석 화면이 덮개도 안 띄워요.
    confirm: [[0.8, 150, 400], [0.17, 400, 900], [0.03, 900, 1500]],
    pay: [[0.55, 1000, 2200], [0.33, 2200, 3600], [0.12, 3600, 5000]],
    refresh: [[0.6, 700, 1600], [0.4, 1600, 3000]],
    // 진입 화면(이동 막대 멈칫·불러오기 더 걸림 — 사례 1·3)
    entryStall: 0.4,
    entryStallMs: [[0.7, 700, 1800], [0.3, 1800, 3000]],
    entryLoad: 0.35,
    entryLoadMs: [[0.7, 600, 1500], [0.3, 1500, 3000]],
    budget: 40000,
  },
  real: {
    // 12-07 사용자: "티켓 예매하기 시간 풀리면 억까 없이 풀리게 해 줘" → 정각에 바로 열려요(늦게 살아남 · 새로고침해야 열림 없앰).
    unlock: [[1, 0, 1000]], // 12-10 밤 사용자(진짜 예매 해 보고) "예매버튼 열리는거 0~1초 랜덤으로 열리게": 정각 뒤 0~1초 사이 아무 때나 열려요. 순번엔 거의 안 들어가요(open.js — 0.8초 넘은 만큼의 15%)
    stuck: 0,
    book: [[0.75, 60, 250], [0.2, 500, 1100], [0.05, 1100, 1800]],
    bookIgnore: 0,
    tap: [[0.75, 80, 350], [0.22, 350, 900], [0.03, 900, 1600]],
    grid: [[1, 0, 80]],
    mash: [[1, 150, 450]],
    mashCap: 900,
    ignore: 0,
    freezeTap: 0,
    freezeAfter: 0,
    soft: [[1, 0, 500]],
    freezeMs: [[0.8, 1000, 1600], [0.2, 1600, 2400]],
    load: 0.45,
    loadMs: [[0.7, 800, 2000], [0.25, 2000, 3800], [0.05, 3800, 6000]],
    relapse: 0.12,
    fill: 0.2,
    fillMs: [[1, 250, 800]],
    white: [[1, 300, 900]],
    reload: [[1, 1500, 3500]],
    busy: 0.06,
    busyAuto: 0.5,
    busyAutoMs: [[1, 1200, 2500]],
    busyAgain: 0.1,
    payError: 0.06,
    paintMs: [[0.7, 500, 1200], [0.3, 1200, 2200]],
    stale: { age: [[1, 1500, 4000]], every: [[1, 2500, 5000]], lag: [[1, 300, 1000]] },
    count: { age: [[1, 2500, 6000]], every: [[1, 3000, 7000]], lag: [[1, 500, 1500]] },
    queueTick: [[0.85, 500, 1200], [0.15, 1200, 2000]],
    queueStall: 0.06,
    queueHold: [[1, 3000, 4500]],
    eta: [0.5, 0.8, 1, 1.3, 2],
    react: [[0.75, 150, 500], [0.22, 500, 1000], [0.03, 1000, 1600]],
    seat: [[0.6, 300, 800], [0.32, 800, 1400], [0.08, 1400, 2000]],
    confirm: [[0.6, 800, 1800], [0.32, 1800, 3000], [0.08, 3000, 4500]],
    pay: [[0.6, 800, 1800], [0.32, 1800, 3000], [0.08, 3000, 4000]],
    refresh: [[0.7, 500, 1200], [0.3, 1200, 2200]],
    entryStall: 0.25,
    entryStallMs: [[0.8, 500, 1300], [0.2, 1300, 2200]],
    entryLoad: 0.2,
    entryLoadMs: [[0.8, 400, 1100], [0.2, 1100, 2000]],
    budget: 28000,
  },
  practice: {
    // 12-07 사용자: "티켓 예매하기 시간 풀리면 억까 없이 풀리게 해 줘" → 정각에 바로 열려요(늦게 살아남 · 새로고침해야 열림 없앰).
    unlock: [[1, 0, 1000]], // 12-10 밤 사용자(진짜 예매 해 보고) "예매버튼 열리는거 0~1초 랜덤으로 열리게": 정각 뒤 0~1초 사이 아무 때나 열려요. 순번엔 거의 안 들어가요(open.js — 0.8초 넘은 만큼의 15%)
    stuck: 0,
    white: [[1, 300, 700]],
    seat: [[0.8, 300, 700], [0.2, 700, 1100]],
    budget: 10000,
  },
});

/** 같은 렉이 연달아 이만큼 났으면 다음은 가볍게(설계서: 세 번 넘게 연달아 겹치지 않게). */
const MAX_STREAK = 2;
/** 한 번 넘어갈 때 겹치는 렉 수 한도. */
const MAX_FX = 3;
/** 누름 처리를 기다리는 최대 시간(화면 처리가 영영 안 끝나도 다음 누름이 막히지 않게). */
const HANDLER_CAP = 6000;

// 안내 창 문구
// - [확인] 창: 설계서 극한 8 문구, 그리고 같은 앱이 실제로 띄운 접속 오류 문구(사례 23).
// - 저절로 닫히는 창: 실제 대기 화면 문구 그대로(사례 10 — 진행 중에 대기 팝업이 뜸).
// (첫 문구를 두 번 넣어서 사례 23 문구보다 두 배 자주 나와요.)
const BUSY_TEXTS = Object.freeze([
  ['현재 접속자가 많아', '서비스 이용이 원활하지 않습니다.'],
  ['현재 접속자가 많아', '서비스 이용이 원활하지 않습니다.'],
  ['네트워크 연결이 원활하지 않습니다.'],
]);
const WAIT_TEXTS = Object.freeze([['접속 인원이 많아 대기 중입니다.', '조금만 기다려주세요.'], ['잠시만 기다려주세요.']]); // 실제 앱처럼 붙여 써요

const freshOpen = () => ({ unlockDelay: 0, stuck: false, openedAt: null, off: null });
const freshSnap = () => ({ at: -Infinity, next: 0 });
const freshQueue = () => ({ next: 0, hold: false });

const state = {
  diff: 'hell',
  on: true,
  rng: null,
  note: () => {},
  streak: {},
  spent: 0, // 이 판에서 렉으로 쓴 시간(ms) — 많을수록 뒤 렉을 줄여요
  gen: 0, // 화면 넘어갈 때마다 1 씩(지난 화면의 타이머가 새 화면을 건드리지 않게)
  open: freshOpen(),
  snap: { stale: freshSnap(), count: freshSnap() },
  q: freshQueue(), // 대기 숫자를 다음에 새로 받는 때
  etaMul: 1,
  frozenUntil: 0,
  freezeEl: null,
  freezeSafety: 0, // 멈춤 안전장치 타이머(실제 시간)
  busy: null, // 지금 떠 있는 접속자 많음 안내(Promise) — 한 번에 하나만
  busyPending: false, // 새 화면이 뜨자마자 띄울 접속자 많음 [확인] 창이 줄 서 있나(afterMount — whenCalm 이 기다려요)
  notices: new Set(),
  sheets: new Set(),
};

// ── 작은 도구 ────────────────────────────────────────────────
// 12-10 밤 사용자(진짜 예매 해 보고) "렉은 거의 없더라 렉은없애줘" — 지옥(기본 · 실전 모드)에서 렉을 모두 꺼요.
//   남기는 것: [예매하기] 정각 뒤 0~1초 무작위 열림(unlock — 렉이 아니라 진짜 앱 모습, 같은 날 사용자 요청) ·
//   좌석 지도 · 남은 자리 숫자가 몇 초 옛 정보(stale · count — 이선좌가 나는 까닭) · 대기 숫자를 받는 간격(queueTick).
//   결제 처리 · ↻ 불러오기는 아주 짧게만(0.2~0.7초 — 덮개가 번쩍이지 않게).
const NO_LAG = Object.freeze({
  book: [], bookIgnore: 0, tap: [], grid: [], mash: [], mashCap: 0, ignore: 0, freezeTap: 0, freezeAfter: 0,
  soft: [], load: 0, relapse: 0, fill: 0, white: [], reload: [], busy: 0, busyAuto: 0, busyAgain: 0, payError: 0,
  paintMs: [], queueStall: 0, react: [], seat: [], confirm: [], entryStall: 0, entryLoad: 0,
  pay: [[1, 300, 700]], refresh: [[1, 200, 400]],
});
const HELL_NO_LAG = Object.freeze({ ...TUNE.hell, ...NO_LAG });
const T = () => (state.diff === 'hell' || !TUNE[state.diff] ? HELL_NO_LAG : TUNE[state.diff]);
const rnd = () => (state.rng ? state.rng.next() : Math.random());
const between = (lo, hi) => lo + (hi - lo) * rnd();
const pickOne = (list) => list[Math.floor(rnd() * list.length) % list.length];
const $ = (id) => document.getElementById(id);

function note(kind, ms, n = 1) {
  const v = Math.max(0, Math.round(Number(ms) || 0));
  if (!v && !n) return;
  try {
    state.note(kind, v, n);
  } catch {
    /* 기록이 안 돼도 렉은 그대로 */
  }
}

/** 확률 p 로 true. 같은 일이 max 번 연달아 났으면 이번엔 false. */
function gate(kind, p, max = MAX_STREAK) {
  if (!(p > 0)) return false;
  if ((state.streak[kind] || 0) >= max) {
    state.streak[kind] = 0;
    return false;
  }
  const yes = rnd() < p;
  state.streak[kind] = yes ? (state.streak[kind] || 0) + 1 : 0;
  return yes;
}

/** [[확률, 최소, 최대], …] 중 하나를 골라 ms. 무거운 칸이 MAX_STREAK 번 연달아 나왔으면 가벼운 칸. */
function tier(kind, tiers) {
  if (!Array.isArray(tiers) || !tiers.length) return 0;
  let idx = 0;
  if ((state.streak[kind] || 0) >= MAX_STREAK) {
    state.streak[kind] = 0;
  } else {
    const x = rnd();
    let acc = 0;
    idx = tiers.length - 1;
    for (let i = 0; i < tiers.length; i++) {
      acc += tiers[i][0];
      if (x < acc) {
        idx = i;
        break;
      }
    }
    state.streak[kind] = idx > 0 ? (state.streak[kind] || 0) + 1 : 0;
  }
  const [, lo, hi] = tiers[idx];
  return Math.round(between(lo, hi));
}

/** 이 판에 렉이 많이 쌓였으면 줄여요(끝까지 갈 수 있게). */
function squeeze(ms) {
  const budget = T().budget || 30000;
  const room = Math.min(1, Math.max(0.3, 1 - state.spent / budget));
  return Math.round(ms * room);
}

function spend(ms) {
  state.spent += Math.max(0, ms || 0);
}

function setAppClass(name, on) {
  const app = $('app');
  if (app) app.classList.toggle(name, !!on);
}

function screenName() {
  const s = $('screen');
  return s ? s.dataset.screen || null : null;
}

function layer() {
  return $('layer') || document.body;
}

/** 위 검은 띠 아래쪽 위치(px). 덮개는 그 아래만 덮어요(실제 앱도 위 띠·나가기는 그대로예요). */
function barBottom() {
  const bar = $('bar');
  if (!bar) return 0;
  return Math.max(0, Math.round(bar.getBoundingClientRect().bottom));
}

function hasScreenParam() {
  try {
    return new URLSearchParams(location.search).has('screen');
  } catch {
    return false;
  }
}

function lines(list) {
  const out = [];
  list.forEach((t, i) => {
    if (i) out.push(h('br'));
    out.push(t);
  });
  return out;
}

const stopEv = (ev) => {
  if (ev.cancelable) ev.preventDefault();
  ev.stopPropagation();
};

// ── 덮개: 하얀 화면 · 빙글빙글 · 뼈대 ──────────────────────────
function skeleton() {
  const b = (cls, style) => h('i', { class: `cx-sk ${cls}`, style });
  return h(
    'div',
    { class: 'cx-skel', 'aria-hidden': 'true' },
    b('cx-sk-hero'),
    b('cx-sk-title'),
    b('cx-sk-line'),
    b('cx-sk-line', 'width:64%'),
    b('cx-sk-box'),
    b('cx-sk-line', 'width:82%'),
    b('cx-sk-line', 'width:46%'),
  );
}

/** kind: 'white'(아무것도 없는 흰 화면) | 'load'(빙글빙글) | 'fill'(뼈대만)
 *  skel: 뼈대(큰 그림 띠 + 제목·줄·상자)를 넣을까 — 그 모양인 날짜 화면으로 갈 때만(12-05 검수 A4-8). 없으면 '끝나 갈 듯' 순간엔 빈 흰 화면이에요. */
function sheet(kind, skel = false) {
  const el = h('div', { class: `cx-sheet cx-${kind}`, style: { top: `${barBottom()}px` } });
  if (kind === 'white') el.setAttribute('aria-hidden', 'true');
  else {
    el.setAttribute('role', 'status');
    el.setAttribute('aria-label', '불러오는 중');
    el.dataset.test = 'loading';
    if (skel) el.append(skeleton());
    el.append(h('i', { class: 'cx-ring', 'aria-hidden': 'true' }));
  }
  for (const type of ['wheel', 'touchmove']) el.addEventListener(type, stopEv, { passive: false });
  layer().append(el);
  state.sheets.add(el);
  return el;
}

function dropSheet(el) {
  el.remove();
  state.sheets.delete(el);
}

async function showWhite(ms) {
  if (ms < 60) return 0;
  const el = sheet('white');
  await clock.sleep(ms);
  dropSheet(el);
  return ms;
}

/** 빙글빙글. relapse 면 끝나 갈 듯 멈췄다가(뼈대만 잠깐 — skel 이 없으면 빈 흰 화면) 다시 돌아요. */
async function showLoad(ms, { relapse = false, skel = false } = {}) {
  if (ms < 60) return 0;
  const el = sheet('load', skel);
  if (relapse && ms >= 2400) {
    const a = Math.round(ms * between(0.55, 0.8));
    const gap = Math.round(between(350, 750));
    await clock.sleep(a);
    el.classList.add('cx-almost');
    await clock.sleep(gap);
    el.classList.remove('cx-almost');
    await clock.sleep(Math.max(0, ms - a - gap));
  } else {
    await clock.sleep(ms);
  }
  dropSheet(el);
  return ms;
}

/** 뼈대(회색 칸)만 보이다가 내용이 늦게 채워져요(날짜 화면으로 갈 때만 불러요). */
async function showFill(ms) {
  if (ms < 60) return 0;
  const el = sheet('fill', true);
  await clock.sleep(ms);
  dropSheet(el);
  return ms;
}

// ── 멈춤: 빙글빙글도 없이 아무 터치도 안 먹어요(사례 26) ─────────
function frozenNow() {
  return clock.now() < state.frozenUntil;
}

/** 멈춤 안전장치: 실제 시간(?fast 배수와 상관없이)으로 이만큼 지나면 무조건 걷어요. */
const FREEZE_SAFETY_MS = 5000;

function unfreeze() {
  state.frozenUntil = 0;
  if (state.freezeSafety) clearTimeout(state.freezeSafety);
  state.freezeSafety = 0;
  if (state.freezeEl) state.freezeEl.remove();
  state.freezeEl = null;
  setAppClass('cx-frozen', false); // 화면 움직임 다시
}

function freeze(ms) {
  const d = Math.round(ms);
  if (d < 100) return 0;
  state.frozenUntil = Math.max(state.frozenUntil, clock.now() + d);
  if (!state.freezeEl) {
    const el = h('div', { class: 'cx-freeze', 'aria-hidden': 'true' });
    for (const type of ['wheel', 'touchmove']) el.addEventListener(type, stopEv, { passive: false });
    for (const type of ['click', 'pointerdown', 'touchstart', 'mousedown']) el.addEventListener(type, stopEv);
    layer().append(el);
    state.freezeEl = el;
    setAppClass('cx-frozen', true); // 멈춘 동안 빙글빙글·막대 같은 화면 움직임도 같이 멈춰요(css/chaos.css)
  }
  const el = state.freezeEl;
  // 타이머가 조금 일찍 울려도(빨리 감기에서 잘 그래요) 남은 만큼 다시 기다렸다가 걷어요
  (async () => {
    while (state.freezeEl === el) {
      const left = state.frozenUntil - clock.now();
      if (left <= 1) {
        unfreeze();
        return;
      }
      await clock.sleep(left);
    }
  })();
  // 안전장치: 실제 시간 5초(멈춤이 그보다 길면 그 뒤 1초)가 지나면 무조건 걷어요
  if (state.freezeSafety) clearTimeout(state.freezeSafety);
  state.freezeSafety = setTimeout(() => {
    if (state.freezeEl === el) unfreeze();
  }, Math.max(FREEZE_SAFETY_MS, clock.toReal(state.frozenUntil - clock.now()) + 1000));
  note('freeze', d, 1);
  spend(d);
  return d;
}

// ── 안내 창(흰 바탕) ─────────────────────────────────────────
/** 창을 띄워요. 다른 창이 떠 있어도 이 창이 맨 앞(위)에 오고, 목록에서도 첫째예요. */
function openNotice(opts) {
  const m = modal(opts);
  const back = m.el && m.el.parentElement;
  if (back) {
    back.classList.add('cx-notice-back');
    const host = back.parentElement;
    if (host && host.firstChild !== back) host.insertBefore(back, host.firstChild);
  }
  state.notices.add(m);
  m.then(() => state.notices.delete(m));
  return m;
}

/** [확인]을 눌러야 닫히는 창. */
function confirmNotice() {
  return openNotice({
    body: h('p', { class: 'modal-body' }, lines(pickOne(BUSY_TEXTS))),
    actions: [{ label: '확인', value: 'ok', main: true }],
    className: 'cx-notice',
  });
}

/** 저절로 닫히는 창(단추 없음). */
async function autoNotice(ms) {
  const m = openNotice({
    body: h('div', { class: 'modal-body cx-wait' }, h('i', { class: 'cx-ring', 'aria-hidden': 'true' }), h('p', lines(pickOne(WAIT_TEXTS)))),
    actions: [],
    className: 'cx-notice cx-auto',
  });
  await Promise.race([m, clock.sleep(ms)]);
  m.close('auto');
}

function closeNotices() {
  for (const m of [...state.notices]) m.close(null);
  state.notices.clear();
}

/** 화면이 넘어갈 때·새 판에서 남은 덮개를 다 걷어요. */
function resetVisuals() {
  state.gen += 1;
  state.busyPending = false;
  closeNotices();
  unfreeze();
  for (const el of [...state.sheets]) dropSheet(el);
  setAppClass('cx-q-check', false); // 예전 판에서 남았을 수 있는 표시(지금은 안 써요)
}

// ── 옛날 정보(좌석 지도·남은 자리 숫자 — 사례 16) ─────────────────
function snapAge(kind, now) {
  const cfg = T()[kind];
  if (!cfg) return 0;
  const s = state.snap[kind];
  if (now >= s.next) {
    // 서버에서 새 정보가 왔어요(그래도 조금 전 정보예요). 시간은 거꾸로 가지 않아요.
    s.at = Math.max(s.at, now - tier(`${kind}Lag`, cfg.lag));
    s.next = now + tier(`${kind}Every`, cfg.every);
  }
  return Math.max(0, Math.round(now - s.at));
}

function resetSnap(kind, now) {
  const cfg = T()[kind];
  const s = state.snap[kind];
  if (!cfg) {
    s.at = -Infinity;
    s.next = 0;
    return;
  }
  s.at = now - tier(`${kind}Age`, cfg.age);
  s.next = now + tier(`${kind}Every`, cfg.every);
}

// ── 오픈 정각: 새로고침(↻)해야 열리는 경우 얼마나 잃었나(사례 2) ──────
function watchStuck() {
  const o = state.open;
  if (o.off) return;
  let poll = 0;
  const onDoc = (ev) => {
    const t = ev.target;
    if (!(t instanceof Element) || !t.closest('[data-test="reload"]')) return;
    if (clock.now() < sim.openAt || poll) return;
    // ↻ 뒤 단추가 실제로 살아나는 때를 지켜봐요
    let tries = 0;
    poll = setInterval(() => {
      const book = document.querySelector('[data-test="book"]');
      const alive = book && !book.classList.contains('is-off') && book.getAttribute('aria-disabled') !== 'true';
      if (alive || !book || ++tries > 600) {
        if (alive && o.openedAt == null) o.openedAt = clock.now();
        clearInterval(poll);
        poll = 0;
      }
    }, 25);
  };
  document.addEventListener('click', onDoc, true);
  o.off = () => {
    document.removeEventListener('click', onDoc, true);
    clearInterval(poll);
  };
}

function settleOpen() {
  const o = state.open;
  if (o.off) o.off();
  if (o.unlockDelay > 0) note('unlock', o.unlockDelay, 1);
  if (o.stuck) note('stuck', o.openedAt != null ? Math.max(0, o.openedAt - (sim.openAt + o.unlockDelay)) : 0, 1);
  state.open = freshOpen();
}

// ── 화면 넘어갈 때 ───────────────────────────────────────────
const LOAD_SCALE = Object.freeze({ open: 0.3, date: 1, captcha: 0.6, zone: 1.15, seat: 0.85, pay: 0.75 });

/** 새 화면이 다 그려진 뒤 할 일(창). 끝내 그 화면이 안 뜨면(1초쯤) 그만두고 giveUp. */
function afterMount(to, fn, giveUp = () => {}) {
  const g = state.gen;
  let tries = 0;
  const tick = () => {
    if (state.gen !== g) return;
    const app = $('app');
    if (screenName() === to && !(app && app.dataset.busy === '1')) fn();
    else if (tries++ < 40) setTimeout(tick, 25);
    else giveUp();
  };
  setTimeout(tick, 0);
}

async function runTransition(from, to) {
  const t = T();

  if (from == null) {
    // 처음 열기·새로고침. 진행 중에 새로고침했으면(app.js 가 대기열 맨 뒤로 보내요 — 사례 13) 페이지가 다시 뜨는 데 오래 걸려요.
    if (to === 'queue' && !hasScreenParam()) {
      let ms = await showWhite(squeeze(tier('white', t.white)));
      ms += await showLoad(squeeze(tier('reload', t.reload)));
      note('refresh', ms, 0);
      spend(ms);
    }
    return;
  }
  if (to === 'home' || to === 'result') return;
  // [예매하기] 뒤(공연 상세 → 대기열·날짜): 이동·불러오기 화면(진입 화면)이 로딩 자리라 덮개를 더 얹지 않아요.
  // 그 화면의 렉은 reactionDelay('entryStall'·'entryLoad')로 받아 가요(사례 1·3).
  if (from === 'open' || from === 'entry' || to === 'entry') {
    if (to === 'date') resetSnap('count', clock.now()); // 대기열 없이 바로 날짜 화면(빠른 반응)이어도 남은 자리 정보는 조금 전 것
    return;
  }

  if (to === 'queue') {
    // 뒤로 가기 → 대기열 맨 뒤로(app.js, 사례 13). 다시 뜨는 데 오래 걸려요.
    const ms = await showLoad(squeeze(tier('reload', t.reload)));
    note('refresh', ms, 0);
    spend(ms);
    return;
  }
  // 구역 화면으로 들어올 때는 짧은 로딩(0~0.5초)만 얹어요 — 접속자 많음 창 · 멈춤은 없어요.
  // (12-07 사용자: "이 화면에서 로딩되는 건 거의 없도록" → "배치도 칠하기랑 입장 시만" 없앰 → 밤 "없앴던 억까들 최대 0~0.5초로 조정해서 다시 넣어줘")
  // 구역 → 좌석은 그대로. 옛날 정보 시작점은 로딩이 끝난 때로 맞춰요.
  if (to === 'zone') {
    const ms = await showLoad(squeeze(tier('zoneIn', t.soft)));
    if (ms) {
      note('load', ms, 1);
      spend(ms);
    }
    resetSnap('count', clock.now());
    return;
  }
  // 좌석 → 결제: [좌석선택완료] 확인(confirm)이 서버 기다림 몫이라 빙글빙글·뼈대·접속자 많음 창·멈춤을 더 얹지 않아요
  // (12-04 밤 사용자 "좌석 클릭하면 결제화면 버퍼링 거의없이 바로 뜨면 좋겠어 · 구매하기 버튼 뜨는거" — 12-05 검수 A4-1)
  if (from === 'seat' && to === 'pay') return;

  let fx = 0;
  const scale = from === 'seat' && to === 'zone' ? 0.5 : (LOAD_SCALE[to] ?? 0.5);
  const quiet = to === 'open'; // 공연 상세는 오픈 전이라 가볍게만(렉으로 적지도 않아요)
  const hero = to === 'date'; // 큰 사진 띠가 있는 화면은 날짜 화면뿐 — 뼈대(큰 그림 칸)는 거기로 갈 때만(12-05 검수 A4-8)

  // 긴 로딩(사례 1·3·24)
  if (gate('load', (t.load || 0) * (quiet ? 0.6 : 1))) {
    const ms = await showLoad(squeeze(tier('loadMs', t.loadMs) * scale), { relapse: !quiet && gate('relapse', t.relapse), skel: hero });
    if (ms && !quiet) {
      note('load', ms, 1);
      spend(ms);
    }
    if (ms) fx++;
  }
  if (quiet) return;
  if (fx < MAX_FX && hero && gate('fill', t.fill)) {
    const ms = await showFill(squeeze(tier('fillMs', t.fillMs)));
    if (ms) {
      note('paint', ms, 1);
      spend(ms);
      fx++;
    }
  }

  // '접속자가 많아…' — 넘어가는 중엔 저절로 닫히는 대기 창(사례 10), 아니면 새 화면이 뜬 뒤 [확인] 창
  let busyAfter = false;
  if (fx < MAX_FX && gate('busy', (t.busy || 0) * (to === 'captcha' ? 0.5 : 1))) {
    fx++;
    if (gate('busyAuto', t.busyAuto)) {
      const t0 = clock.now();
      await autoNotice(squeeze(tier('busyAutoMs', t.busyAutoMs)));
      const ms = clock.now() - t0;
      note('busy', ms, 1);
      spend(ms);
    } else busyAfter = true;
  }

  // 옛날 정보의 시작점: 들어올 때 이미 몇 초 전 정보예요(사례 16)
  const now = clock.now();
  if (to === 'seat') resetSnap('stale', now);
  if (to === 'zone' || to === 'date') resetSnap('count', now);

  if (busyAfter) {
    // 새 화면이 뜨자마자 [확인] 창을 띄워요. 그때까지 화면의 칠하기가 기다리게(whenCalm) 줄 서 있다고 적어 둬요.
    state.busyPending = true;
    afterMount(
      to,
      () => chaos.busyNotice(to),
      () => {
        state.busyPending = false;
      },
    );
  } else if (to !== 'captcha' && fx < MAX_FX && gate('freezeAfter', t.freezeAfter)) {
    // 새 화면은 떴는데 1~3초 동안 아무 터치도 안 먹어요(덮개가 먼저 깔려요 — 사례 26). 보안문자 화면은 빼요(12-07 사용자: "보안문자 클릭 안 되는 억까는 빼자")
    freeze(squeeze(tier('freezeMs', t.freezeMs)));
  }
}

// ── 누름 ─────────────────────────────────────────────────────
function isOff(el) {
  return !!el && el.nodeType === 1 && (el.classList.contains('is-off') || el.getAttribute('aria-disabled') === 'true' || el.disabled === true);
}

/** 'off'(회색 단추: 바로) | 'grid'(좌석·구역·날짜 칸 · data-quick 단추: 아주 짧게) | 'book' | 'tap' */
function tapKind(target, ev) {
  const t = ev && ev.target instanceof Element ? ev.target : null;
  const btn = t ? t.closest('button, [role="button"], a, [data-test]') : null;
  if (isOff(target) || (btn && target.contains(btn) && isOff(btn))) return 'off';
  // [좌석선택완료](data-quick="1"): 칸처럼 짧은 누름 — 첫 터치 무시·누르는 순간 멈춤·연타로 늘이기 없음(12-05 검수 A4-1)
  if (target.dataset && target.dataset.quick === '1') return 'grid';
  const cell = t ? t.closest('[data-seat], [data-zone], [data-date]') : null;
  if (cell && cell !== target && target.contains(cell)) return 'grid';
  if (target.dataset && (target.dataset.test === 'book' || target.dataset.test === 'wait-book')) return 'book'; // 시트 '티켓 예매하기'도 같은 먹통
  return 'tap';
}

export const chaos = {
  /** 지금 난이도. */
  get diff() {
    return state.diff;
  },
  /** 렉이 켜져 있나(?chaos=0 이면 false). */
  get on() {
    return state.on;
  },
  /** 렉 종류 → 한국어 이름(결과 화면용). */
  get labels() {
    return LAG_LABELS;
  },
  /** 지금 '터치 안 됨'으로 멈춰 있나(멈춘 동안 화면은 숫자·지도를 안 바꾸고, 풀리면 한꺼번에 바꿔요). */
  get frozen() {
    return frozenNow();
  },
  /** 멈춤이 풀리기까지 남은 흉내 ms(멈춰 있지 않으면 0). 화면이 '칠하기' 같은 걸 멈춤 뒤로 미룰 때 써요. */
  frozenLeft() {
    return state.freezeEl ? Math.max(0, state.frozenUntil - clock.now()) : 0;
  },
  /** '터치 안 됨'(멈춤)과 접속자 많음 안내 창(넘어가는 중에 정해져 새 화면이 뜨자마자 뜰 창 포함)이 다 끝나면 풀리는 Promise.
   *  구역·좌석·날짜·보안문자 화면이 칠하기(그림이 늦게 뜸)를 시작하기 전에 기다려요 — 멈춘 앱은 그리지도 않고,
   *  두 렉이 동시에 흐르면 '렉 때문에 잃은 시간'에 두 번 빠지니까요(12-05 검수 A4-6). 기다리는 사이 새 멈춤·창이 생기면 그것도 기다려요.
   *  렉이 꺼져 있거나 아무것도 없으면 바로 풀려요. 화면이 넘어가면(state.gen 이 바뀌면) 바로 풀려요
   *  — 부른 화면은 이미 내려가서 ctx.sleep·ctx.after 가 아무것도 안 해요. */
  whenCalm() {
    if (!state.on) return Promise.resolve();
    const g = state.gen;
    return (async () => {
      for (let i = 0; i < 4000; i++) {
        if (state.gen !== g) return;
        if (state.busy) {
          await state.busy.catch(() => {});
          continue;
        }
        if (state.busyPending) {
          await new Promise((r) => setTimeout(r, 25)); // 새 화면이 뜨면 곧(길어야 1초쯤) 창이 떠요
          continue;
        }
        const left = chaos.frozenLeft();
        if (left > 0) {
          await new Promise((r) => setTimeout(r, Math.max(4, Math.min(clock.toReal(left), 100))));
          continue;
        }
        return;
      }
    })();
  },
  /** 시험용으로 들여다보기. */
  get debug() {
    return {
      diff: state.diff,
      on: state.on,
      spent: state.spent,
      streak: { ...state.streak },
      frozenUntil: state.frozenUntil,
      frozenEl: !!state.freezeEl,
      busy: !!state.busy,
      busyPending: state.busyPending,
      notices: state.notices.size,
      sheets: state.sheets.size,
      queueNext: state.q.next,
      queueHold: state.q.hold,
    };
  },

  /** 새 판마다 app.js 가 불러요. diff: 'practice'|'real'|'hell'.
   *  opts: { on: boolean, rng: 씨앗 난수(createRng(seed).fork('chaos')), clock,
   *          note(kind, ms, n = 1): 지금 판의 session.lags[kind] 에 잃은 시간·횟수를 더하는 함수 } */
  config(diff, { on = true, rng = null, note: noteFn = null } = {}) {
    if (state.open.off) state.open.off();
    state.diff = TUNE[diff] ? diff : 'hell';
    state.on = !!on;
    state.rng = rng;
    state.note = typeof noteFn === 'function' ? noteFn : () => {};
    state.streak = {};
    state.spent = 0;
    state.open = freshOpen();
    state.snap = { stale: freshSnap(), count: freshSnap() };
    state.q = freshQueue();
    state.etaMul = 1;
    resetVisuals();
  },

  /** 화면이 넘어갈 때마다 app.js 가 await 해요(렉 연출 자리).
   *  from: 떠나는 화면 이름(처음 열 때·새로고침 뒤엔 null), to: 갈 화면 이름, el: 화면 칸(#screen).
   *  떠나는 화면은 이미 정리(unmount)됐고 그림만 남아 있어요. 끝나면 app.js 가 el 을 비우고 새 화면을 그려요. */
  async transition(from, to, el) {
    resetVisuals();
    if (from === 'open') settleOpen();
    if (to === 'queue') state.q = freshQueue(); // 대기 숫자는 들어오자마자 한 번 새로 받아요
    if (!state.on) return;
    // 떠나는 화면의 그림(고정 띠 등)이 덮개 위로 비치지 않게 잠깐 숨겨요
    const hide = !!el && from != null && to !== 'home' && to !== 'result';
    if (hide) el.style.visibility = 'hidden';
    try {
      await runTransition(from, to);
    } finally {
      if (hide) el.style.visibility = '';
    }
  },

  /** 단추 누름을 렉 있게 이어 줘요. target 은 단추 하나든, 여러 칸을 담은 상자든 돼요(ev.target.closest 로 찾기).
   *  handler(ev, info) — info: { tapAt: 실제로 누른 시각, firedAt: 반응한 시각, lagMs: 그 차이 }
   *  돌려준 함수를 부르면 연결을 끊어요(ctx.tap 을 쓰면 화면이 내려갈 때 저절로 끊겨요). */
  wrapTap(target, handler) {
    let dead = false;
    let first = true;
    let inflight = false; // 앞 누름을 처리하는 중(늦음 + 화면 처리)
    let pend = null; // { until, extra, cap } 지금 기다리는 늦음(연타하면 cap 까지 늘어나요)

    const fire = (ev, tapAt) => {
      const firedAt = clock.now();
      return handler(ev, { tapAt, firedAt, lagMs: Math.max(0, firedAt - tapAt) });
    };

    // 구역·날짜 칸 · data-quick 단추: 아주 짧게만 늦추고 매번 넘겨요(광클·반응 늦음은 화면이 'seat'·'zone'·'date' 로 해요).
    // 좌석 칸은 늦춤 0 — 좌석 화면의 'seat'(0.06~0.13초)만 받아요(두 겹이면 띠가 0.25초까지 늦었어요 — 12-05 검수 A4-4·A6-7).
    const quick = async (ev, tapAt) => {
      const onSeat = ev && ev.target instanceof Element && !!ev.target.closest('[data-seat]');
      const d = onSeat ? 0 : tier('grid', T().grid);
      if (d >= 16) await clock.sleep(d);
      if (!dead) fire(ev, tapAt);
    };

    const start = (ev, tapAt, kind) => {
      inflight = true;
      (async () => {
        try {
          const t = T();
          // [예매하기]는 먹통(사례 1): 아무 표시 없이 가만히 있다가 넘어가요. 보통 단추는 늦게 먹혀요(사례 1·26).
          const d = kind === 'book' ? tier('book', t.book) : tier('tap', t.tap);
          if (d >= 16) {
            pend = { until: clock.now() + d, extra: 0, cap: t.mashCap ?? 1200 };
            const t0 = clock.now();
            while (!dead && clock.now() < pend.until - 1) await clock.sleep(pend.until - clock.now());
            const waited = clock.now() - t0;
            pend = null;
            if (dead) return;
            if (kind === 'book') {
              if (waited >= 600) note('book', waited, 1);
            } else if (waited >= 200) note('tap', waited, 1);
          }
          const r = fire(ev, tapAt);
          if (r && typeof r.then === 'function') await Promise.race([r.catch(() => {}), clock.sleep(HANDLER_CAP)]);
        } finally {
          inflight = false;
        }
      })();
    };

    const onClick = (ev) => {
      const tapAt = clock.eventTime(ev);
      if (!state.on) {
        fire(ev, tapAt);
        return;
      }
      if (frozenNow()) return; // 멈춘 동안 터치가 안 먹어요
      const kind = tapKind(target, ev);
      if (kind === 'off') {
        fire(ev, tapAt);
        return;
      }
      if (kind === 'grid') {
        quick(ev, tapAt);
        return;
      }
      const t = T();
      if (inflight) {
        // 연타: 먹히지 않고 앞 누름만 조금 더 늦어져요(한 번 누름에 cap 까지).
        // 단, data-mash="last" 단추([예매하기]·시트 — 12-04 광클 허용)는 안 늘려요: 대가는 '마지막 누름' 기준 순번 하나예요(open.js).
        if (pend && t.mash && pend.extra < pend.cap && target.dataset?.mash !== 'last') {
          const add = Math.min(tier('mash', t.mash), pend.cap - pend.extra);
          pend.until += add;
          pend.extra += add;
        }
        return;
      }
      if (first) {
        first = false;
        // 첫 터치가 안 먹어서 다시 눌러야 넘어가요(사례 2). [예매하기]는 open.js 가 마지막 누름(js/taps.js)을 반응으로 써요(12-04).
        const p = kind === 'book' ? t.bookIgnore || 0 : t.ignore || 0;
        if (gate('ignore', p)) {
          note(kind === 'book' ? 'book' : 'tap', 0, 1);
          return;
        }
      }
      if (kind === 'tap' && gate('freezeTap', t.freezeTap)) {
        freeze(squeeze(tier('freezeMs', t.freezeMs)));
        return;
      }
      start(ev, tapAt, kind);
    };

    target.addEventListener('click', onClick);
    return () => {
      dead = true;
      target.removeEventListener('click', onClick);
    };
  },

  /** 그 일에 넣을 늦음(ms, 흉내 시간). kind 는 위 목록. 렉이 꺼져 있으면 0. */
  reactionDelay(kind) {
    if (!state.on) return 0;
    const t = T();
    const now = clock.now();
    switch (kind) {
      case 'tap': {
        const d = tier('tap', t.tap);
        if (d >= 200) note('tap', d, 1);
        return d;
      }
      case 'book': {
        const d = tier('book', t.book);
        if (d >= 600) note('book', d, 1);
        return d;
      }
      case 'entryStall':
      case 'entryLoad': {
        // 진입 화면(이동 막대 멈칫 · 불러오기 더 걸림 — 사례 1·3). 대기 순번과는 상관없어요.
        if (!gate(kind, t[kind])) return 0;
        const d = squeeze(tier(`${kind}Ms`, t[`${kind}Ms`]));
        if (d > 0) {
          note('load', d, 1);
          spend(d);
        }
        return d;
      }
      case 'date':
      case 'captcha': {
        const d = tier(kind, t.react);
        if (d >= 200) note('tap', d, 1);
        return d;
      }
      case 'zone':
        return tier('zone', t.react); // 구역 화면이 'tap' 으로 적어요
      case 'soft':
        return tier('soft', t.soft); // 다시 넣은 짧은 렉(0~0.5초 — 구역 배치도 칠하기 · 보안문자 판정). 부른 화면이 적어요
      case 'unlock': {
        const d = tier('unlock', t.unlock);
        state.open.unlockDelay = d;
        return d;
      }
      case 'queueTick':
        return tier('queueTick', t.queueTick);
      case 'paint': {
        if (!t.paintMs) return 0;
        const d = squeeze(tier('paintMs', t.paintMs));
        spend(d);
        const where = screenName();
        if (where !== 'seat' && where !== 'zone') note('paint', d, 1); // 구역·좌석 화면은 스스로 적어요
        return d;
      }
      case 'count':
        return snapAge('count', now);
      case 'stale':
        return snapAge('stale', now);
      case 'refresh': {
        if (!t.refresh) return 0;
        const d = tier('refresh', t.refresh);
        // 로딩이 끝날 때 최신 정보(조금 전)를 받아요 → 그다음부터 그 정보가 기준이에요
        if (t.stale) {
          const s = state.snap.stale;
          s.at = Math.max(s.at, now + d - tier('staleLag', t.stale.lag));
          s.next = now + d + tier('staleEvery', t.stale.every);
        }
        return d;
      }
      case 'seat':
        return tier('seat', t.seat); // 좌석 화면이 'tap' 으로 적어요
      case 'confirm':
        return tier('confirm', t.confirm);
      case 'pay':
        return tier('pay', t.pay);
      default:
        return 0;
    }
  },

  /** 먹통이 저절로 풀려 [예매하기]가 살아난 때(open.js 가 알려 줘요) — '새로고침해야 열림' 잃은 시간 계산용 */
  openedNow(at) {
    const o = state.open;
    if (o && o.stuck && o.openedAt == null) o.openedAt = at;
  },

  /** 지금 그 사건이 일어날까(event 는 위 목록). */
  roll(event) {
    if (!state.on) return false;
    const t = T();
    if (event === 'openStuck') {
      const yes = gate('stuck', t.stuck);
      if (yes) {
        state.open.stuck = true;
        watchStuck();
      }
      return yes;
    }
    if (event === 'busy') return !state.busy && gate('busy', t.busy);
    if (event === 'payError') return gate('payError', t.payError, 1);
    return false;
  },

  /** t 때 대기 숫자를 그대로 둘까(true 면 화면이 숫자를 안 바꿔요). 대기 화면이 0.2초마다 물어요.
   *  숫자는 들쭉날쭉한 간격으로 새로 받고(그때만 false), 가끔 몇 초 동안 안 바뀌다 한꺼번에 줄어요(사례 11 — 두 번까지 연달아).
   *  보이는 숫자만 멈춰요(실제 대기열·순번은 그대로). 숫자를 흐리게 만들지 않아요. */
  queueHiccup(t) {
    if (!state.on) return false;
    const cfg = T();
    if (!cfg.queueTick && !cfg.queueStall) return false;
    const now = Number.isFinite(t) ? t : clock.now();
    const q = state.q;
    if (now < q.next) return true; // 다음 숫자가 아직 안 왔어요
    let gap = tier('queueTick', cfg.queueTick) || 1000;
    q.hold = false;
    if (cfg.queueStall && gate('queueStall', cfg.queueStall)) {
      const hold = tier('queueHold', cfg.queueHold);
      if (hold > gap) {
        // 횟수만 적어요: 보이는 숫자만 멈추고 실제 대기열은 계속 빠져서 잃은 시간은 아니에요
        note('queue', 0, 1);
        gap = hold;
        q.hold = true;
      }
    }
    q.next = now + gap;
    if (cfg.eta) state.etaMul = pickOne(cfg.eta);
    return false;
  },

  /** 대기 숫자가 한참 멈춰 있는 중인가(사례 11). */
  queueChecking() {
    return !!(state.on && state.q.hold && clock.now() < state.q.next);
  },

  /** 예상 대기 시간을 실제처럼 들쭉날쭉하게(숫자가 바뀔 때마다 배수가 바뀌어요). */
  eta(ms) {
    const v = Math.max(0, Number(ms) || 0);
    return state.on ? Math.round(v * state.etaMul) : v;
  },

  /** '현재 접속자가 많아 서비스 이용이 원활하지 않습니다.' 안내(흰 창). 저절로 닫히거나 [확인]을 눌러야 닫혀요(가끔 한 번 더).
   *  where: 부른 화면 이름. 닫히면 끝나는 Promise. 이미 떠 있으면 새로 띄우지 않고 그 창이 닫힐 때 같이 끝나요. */
  busyNotice(where) {
    void where;
    state.busyPending = false; // 줄 서 있던 창이 이제 떠요(또는 이미 떠 있는 창을 같이 기다려요)
    if (!state.on || !T().busy) return Promise.resolve();
    if (state.busy) return state.busy;
    const run = (async () => {
      const t = T();
      const t0 = clock.now();
      const g = state.gen;
      if (gate('busyAuto', t.busyAuto)) {
        await autoNotice(squeeze(tier('busyAutoMs', t.busyAutoMs)));
      } else {
        const v = await confirmNotice();
        if (v === 'ok' && state.gen === g && gate('busyAgain', t.busyAgain, 1)) {
          await clock.sleep(between(150, 450));
          if (state.gen === g) await confirmNotice(); // [확인]을 눌러도 한 번 더 떠요
        }
      }
      const ms = clock.now() - t0;
      note('busy', ms, 1);
      spend(ms);
    })();
    state.busy = run.finally(() => {
      if (state.busy === tracked) state.busy = null;
    });
    const tracked = state.busy;
    return tracked;
  },
};

export default chaos;
