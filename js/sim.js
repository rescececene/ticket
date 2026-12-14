// 다른 사람들 흉내예요(설계서 '다른 사람들 흉내' — 특히 '대기 순번과 남은 표가 맞아야 해요').
// 시간 t 는 모두 clock.now() 와 같은 흉내 시각(ms)이에요. 같은 씨앗·같은 오픈 시각이면 결과도 같아요.
//
// 표가 팔리는 방법(한 판 시작 때 좌석마다 팔리는 시각을 미리 정해 둬요)
// - 사람들은 [예매하기]를 누른 순서대로 줄을 서요(pressedShare: 0.1초 안 몇천 명, 1초면 몇만 명).
// - 대기열은 1초에 drainPerSec 명꼴로, 멈칫했다가 한꺼번에(계단처럼) 들여보내요.
// - 들어간 사람마다 buyRate(0.55) 확률로 표를 한 장 사요. 보안문자·이선좌·확보 시간 실패로 못 사는 사람도 있어서예요.
//   들어가서 사기까지는 12초~2분 남짓 걸려요(shopSec, 지옥 평균 48초 — 11-27 매진을 1분 45초쯤으로 늦췄어요).
//   → 내가 들어갈 때 팔린 표 ≈ (내 앞 사람 수) × 0.55. 다른 사람들도 같은 렉을 겪어서, 들어간 뒤 자리를 고르기까지
//     20초~2분 남짓 걸려요(shopSec). 그래서 2초 넘게 늦으면 좌석 화면에 닿을 즈음 거의 매진이에요.
//   → 매진 시각은 따로 정하지 않아요. 대기열이 빠지는 속도에서 저절로 나와요.
// - 보장은 없어요(12-04 사용자: "보장기준이 왜있는거지? 실제로도있나" → 없앰). 빨리 눌러도 떨어질 수 있어요.
// - 서버 운(luck)은 지금 꺼져 있어요(luckClean 값이 없으면 0) — 반응이 0.01초 단위로 갈리게(12-04). 켜면 순번용 늦음에 0~50ms 또는 로그정규를 더해요.
// - 한 판에 한 번 뽑기(winGate, 12-04): 대기 번호를 받을 때 이번 판이 '붙는 판'인지 한 번 뽑아요(VIP 가 되는 판은 일반석도 돼요).
//   숫자는 PARAMS.hell 위 주석과 docs/spec.md ★★★ 9번을 봐요.
// - 내 판의 판매 시간표(world, 12-04 밤): 떨어진 등급을 회색으로 가리지 않아요(사용자: "예매율 2%인데 다 매진되어있는건 뭐야" ·
//   "니가 말해준 예매확률이랑 남아있는 좌석수가 맞지않는거같아" · "자리 다팔리면 바로 매진되었습니다 떠야지"). 대신 줄을 설 때마다
//   (joinQueue · joinEnd · pushBack) 아직 안 팔린 자리의 팔리는 시각을 새로 짜요(retime):
//     · 내가 들어가는 순간(대기열 끝), 등급마다 남은 자리 비율 = 그 반응의 성공 확률(winGate 표 — 0.1초면 VIP 15%·일반석 25%).
//     · 들어간 뒤 남은 자리는 VIP 200초·일반석 260초에 걸쳐 천천히 팔려요(붙는 판 · 떨어지는 판 같아요 — 좌석 화면에 닿을 때 남은 자리가 판을 가리지 않고 확률 근처).
//     · 떨어지는 판: 좌석 화면을 처음 볼 때(seatView)부터 남은 자리가 VIP 27초·일반석 40초 안에 다 팔려요(처음에 확 빠지고 외톨이 자리 몇 개가 끝까지).
//       (12-05 사용자 "추천": 75초 동안 이선좌를 평균 15번 보던 것을 7~8번쯤으로)
//       그 등급은 눌러도 늘 이선좌 → 곧 "매진되었습니다."
//     · 붙는 판: 그대로 천천히 팔리고, 누르면 70% 로 잡혀요.
//     · 팔리는 순서: VIP 가 먼저, 일반석은 시야 좋은 자리부터. 구역마다 외톨이 자리 2~4개(linger)가 맨 끝까지 남아요.
//   예매율·남은 자리 수·좌석 지도·매진 시각은 모두 이 시간표 하나에서 나와서 서로 꼭 맞아요. 이미 팔린 자리는 다시 안 풀려요(예매율은 안 내려가요).
//   새로고침하면 같은 시간표를 다시 짜요(gateState 의 worlds · restoreGate). 지옥은 풀린 표(취소표)가 없어요(사용자: "취소표 없애고 바로 띄어줘").
// - 늦게 온 사람(lateUsers 14만 5천 명)이 오픈 1.5초 뒤부터 줄 뒤에 붙어요. 순번·'현재 대기인원'에만 들어가고 판매는 그대로예요
//   (그 사람들 차례는 표가 다 팔린 뒤에 와요).
// - 예매율: sim.soldShare(t) = 3일 합친 전체 좌석 중 t 때 팔린 자리(결제 끝남 + 남이 잡고 있음 + 내 자리) 비율(0~1).
//   대기 화면의 '예매율 ○%'가 이 값이에요. 좌석 지도·남은 자리 수(soldNow)와 같은 계산이라 서로 꼭 맞아요.
// - 날짜는 첫날·마지막 날을 더 많이 골라요(DATE_WEIGHT). 그 날이 다 팔리면 남은 날로 가요.
// - 한 날짜 안에서는 명당(hall 좌석의 want)부터 아주 엄격하게 팔려요(순서 점수 want^wantPow + 작은 운 pickNoise).
//   지옥은 사는 사람 가운데 vipShare(30%)만 VIP 를 노리고 나머지는 일반석을 노려요(가격) → VIP 는 뒤쪽·가장자리가 조금 남아요.
//   11-27 사용자: "실제로는 좋은 좌석부터 빨리 나가잖아, 이것도 적극적으로 반영해 줘" → 앞 열·가운데 VIP 가 압도적으로 먼저,
//   좌석 화면에 닿을 즈음 남은 칸은 대부분 want 하위 절반이에요. 누를 때도 명당일수록 잘 뺏겨요(hazard 의 자리 몫·몰림).
// - 풀린 표: 팔린 자리 일부(releaseShare)는 그 사람이 좌석 확보 시간을 넘기거나 취소해서 1~7분 뒤 다시 풀려요.
//   명당은 1초 안팎, 나쁜 자리는 5~10초쯤 빈자리였다가 다시 팔려요(resellMs). 늦게 들어간 사람이 ↻ 로 잡는 표예요.
// - 점유 해제 물결: 좌석 선택 제한(8분)을 넘긴 사람들 자리가 오픈 8~9분 뒤 한꺼번에 조금 풀렸다가 몇 초 안에 다시 팔려요(waveShare, 명당일수록 빨리).
//
// 쓰는 법(보통 app.js 가 init 을 불러 줘요):
//   sim.init({ diff: 'hell', seed: 7, openAt })
//   const ticket = sim.joinQueue(lateMs, t)              // 순번용 늦음 lateMs(내 반응 + 버튼 늦게 열림 일부 + 통신) — 서버 운은 sim 이 더해요
//   sim.queueAt(ticket, t) → { ahead, behind, total, progress, etaMs, done }
//   sim.soldShare(t)                                     // 예매율 0~1(대기 화면 '예매율 ○%')
//   sim.leftByDate('0219', t) / sim.leftByZone('0219', 'B1a', t) / sim.leftByGrade('0219', t)
//   sim.seatsOf('0219', 'F1', t)                         // 좌석 지도(옛날 정보면 t 를 과거로)
//   sim.check('0219', 'F1-2-5', tapAt, lagMs)            // 좌석을 누름: 아직 비었나(잡지는 않음)
//   sim.tryGrab('0219', 'F1-2-5', tapAt, lagMs)          // [좌석선택완료]: 잡기(1인 1매)
//   sim.autoAssign('0219', ['B1a', 'B1b'], tapAt, lagMs) // 자동배정: 그 구역에서 남은 자리 하나 잡기

import { ZONES, SEATS, seatIndex, zoneById, mapPieces, needsDrag } from './hall.js';
import { SHOW } from './show.js';
import { createRng } from './rng.js';

/** 난이도별 숫자. 바꾸고 싶으면 app_requests 로 적어 주세요(모두에게 영향이 가요).
 *   users        빠른 사람(오픈 순간 누르는 사람) 수(설계서: 연습 3,000 · 실전 40,000 · 지옥 76,000 — 11-26 21:15 사용자 "0.3~0.4초 안에 클릭해야 예매 가능하게")
 *   lateUsers    늦게 온 사람 수(지옥 145,000 — 11-26 21:31 사용자 "20만까지 대기열 늘어나게"). 오픈 1.5초 뒤부터 줄 뒤에 붙어요: 145000 × (1 − e^(−(t − 1.5)/12)). 순번·'현재 대기인원'에만 들어가요
 *   drainPerSec  대기열이 1초에 들여보내는 평균 사람 수(매진 시각이 여기서 나와요)
 *   stallChance  대기열이 한동안 멈칫할 확률(들여보내는 차례마다)
 *   buyRate      들어간 사람이 표를 사 가는 확률(설계서 0.55)
 *   pickNoise    명당 순서에 섞는 운(클수록 좋은 자리가 늦게까지 남기도 해요)
 *   vipShare     (지옥만) 사 가는 사람 가운데 VIP 를 노리는 비율. 나머지는 가격 때문에 일반석을 노려요. 노리던 등급이 다 팔리면 다른 등급으로 가요.
 *                없으면(연습·실전) 등급 상관없이 가장 좋은 자리부터예요. 11-27 사용자: "0.15초 안에 들어가면 … 예매 가능하도록" → "35% 정도"
 *                → 좌석 화면에 닿을 때 VIP 가 0.15초 안 약 35%, 0.25초 약 26%, 0.3초(보장 없음) 약 1% 남아요(VIP 안에서는 앞 열·가운데부터 나가요).
 *                11-27 매진을 1분 45초로 늦추면서(shopScale 11 → 18) 좌석 화면에 닿을 때 덜 팔려 있어서 0.3 → 0.45 로 올렸어요.
 *   wantPow      사 가는 순서 점수 = want^wantPow + 운. 클수록 앞 열·가운데 VIP 가 압도적으로 먼저 나가요
 *                (11-27 사용자: "실제로는 좋은 좌석부터 빨리 나가잖아, 이것도 적극적으로 반영해 줘")
 *   rushBase, rushGain  누를 때 뺏길 세기의 자리 몫 = rushBase + rushGain × want² (명당일수록 같은 순간 들어온 사람들이 몰려요)
 *   rushFocus    고르는 사람 가운데 '지금 남은 가장 좋은 자리'로 곧장 가는 몫(남은 명당이 적을수록 그 자리가 거의 바로 뺏겨요)
 *   resellMin, resellSpan  풀린 표가 다시 팔리기까지(초) ≈ (resellMin + resellSpan × (1 − want)²) × 0.7~1.4 — 명당은 몇 초 안, 나쁜 자리는 더 오래 남아요
 *   releaseShare 팔린 자리 가운데 나중에 다시 풀리는 비율(풀린 표)
 *   waveShare    오픈 8~9분 뒤 한꺼번에 풀리는 비율(점유 해제 물결 — 좌석 선택 8분을 넘긴 사람들)
 *   shopMin, shopScale  들어간 사람이 자리를 고르기까지 걸리는 시간(초) = shopMin + 감마(2, shopScale), 150초에서 끊어요.
 *                지옥 shopScale 11 → 18(11-27 사용자: "매진이 너무 빨리 되는 것 같기도 한데" → "1분 45초로") → 3일 모두 매진 중앙 약 104초
 *   grabRisk     같은 좌석을 노리는 사람이 많은 정도(클수록 늦은 반응이 잘 뺏겨요). 지옥 1.4 → 4.5(11-27: 판매가 느려진 만큼 — 고르는 데 오래 걸리는 사람이 많아 같은 지도를 보는 사람도 많아요)
 *   spamShare, spamTau, spamPow  정각 직후 몰리는 광클 경쟁자 몫 · 몰리는 때(초) · 몰리는 날카로움(클수록 그 때 한꺼번에) — 12-04 광클 허용
 *   pressCurve   [[초, 그때까지 누른 비율], …] — 있으면 위 공식 대신 이 표(사이는 곧게). 마지막 비율 뒤로는 그대로
 *   luckClean, luckMedMs, luckSigma  서버 운(위 설명). luckClean 1 이면 운 없음
 *   vipRisk      VIP 좌석을 누를 때 뺏길 세기 배수(12-04 "VIP 는 개빡세게"). 없으면 1
 *   winGate      (12-04) 한 판에 한 번 뽑기: { vip: [[반응초, %], …], general: […] }. 대기 번호를 받을 때 난수 u 를 한 번 뽑아
 *                u < 표(내 반응) 인 등급만 이번 판에 잡을 수 있어요(붙는 판). 아니면 그 등급은 눌러도 늘 이선좌예요(떨어지는 판).
 *                같은 u 를 두 등급에 써서 VIP 가 되는 판은 일반석도 돼요. 이 표는 '내가 들어갈 때 남은 자리 비율'이기도 해요(world).
 *                뒤로 밀리면(새로고침·뒤로 가기·60초 이탈) 내 반응이 늘어 자격이 줄기만 해요. → 성공률 상한이 몇 번 누르든 지켜져요.
 *                (사용자: "이선좌 너무 높은데 30%정도로" · 성공률 그대로 · "0.01초여도 최대 VIP 10%·일반석 15%")
 *   world        (12-04 밤) 내 판의 판매 시간표(맨 위 설명). tailU: 떨어지는 판에서 들어간 뒤 다 팔리기까지(초) · tailL: 붙는 판에서 남은 자리가 버티는 시간(초)
 *                qU, qL: 남은 자리가 빠지는 모양(클수록 처음에 확 빠져요) · bulk: 들어가기 전 팔리는 모양(1보다 작으면 앞쪽에 몰려요 → VIP 먼저)
 *                linger: 구역 조각마다 맨 끝까지 남는 외톨이 자리 수 [최소, 최대] · startMs: 오픈 직후 아무도 못 사는 시간(최대)
 *   rejoin       (12-05) 다시 접속한 사람 대기열: 맨 뒤로 다시 줄 서면(새로고침 · 뒤로 가기 · 60초 이탈) 적어도 max(minSec, maxSec × e^(−오픈 뒤 초 / tauSec))초는
 *                기다려요(앞사람 = 1초에 drainPerSec 명). 오픈 3분 뒤 약 1분 · 10분 뒤 약 33초 · 20분 넘으면 15초. 순번 대기가 더 길면 그쪽(사용자: 오픈 3분 뒤 새로고침이 '공짜'였던 것 막기)
 *   grabByWant   (12-05 오후 '관문 셋' ③) 보장 판에서 빈자리를 한 번 누를 때 잡힐 확률(%) — 자리 좋은 정도(want)별 표 [[want, %], …].
 *                좋은 자리일수록 낮아요(남은 VIP 약 27% · 일반석 뒷자리 약 40% → 보장 판도 이선좌 평균 2번 안팎). 있으면 winTable 대신 써요.
 *   winTable, winTaps  (지옥에서는 안 씀 — 12-05 오후 grabByWant 로 바뀜) 좌석 잡힐 확률을 식으로 정해요(12-04 사용자: "수학적 알고리즘 넣을수있나" · "이선좌 진짜 잘뜨게 빡칠정도로").
 *                winTable = { vip: [[반응초, 목표 성공 %], …], general: […] } — 그 등급만 노린 '보통 사람'의 목표 성공률(사이는 곧게).
 *                좌석 한 번 누를 때 잡힐 확률 p = 1 − (1 − 목표/100)^(1 / winTaps[등급]) — 보통 사람이 winTaps 번쯤 누르면 목표대로 돼요.
 *                winTaps[등급]은 숫자 하나 또는 반응별 표 [[반응초, 횟수], …](늦게 온 사람은 매진 전에 누를 기회가 적어서 작게)
 *                나머지는 모두 '이미 선택된 좌석입니다.'(이선좌). [좌석선택완료]에서는 그사이 팔린 경우만 져요. 없으면 예전 뺏길 세기(hazard)
 *   holdSec      (예전) 좌석을 잡은 뒤 결제까지 주는 시간 — 지금은 app.js 가 '좌석 선택 제한 8분'(setDeadline)을 줘요
 *   pushBack     대기열 화면을 벗어났을 때 뒤로 밀리는 정도(1 = 맨 뒤) */
export const PARAMS = Object.freeze({
  practice: Object.freeze({ users: 3000, drainPerSec: 40, stallChance: 0.08, buyRate: 0.55, pickNoise: 0.06, wantPow: 1.3, rushBase: 0.35, rushGain: 1.0, rushFocus: 0.03, resellMin: 2.5, resellSpan: 8, releaseShare: 0.03, waveShare: 0.02, grabRisk: 0.15, holdSec: 480, pushBack: 0.25, shopMin: 8, shopScale: 7 }),
  real: Object.freeze({ users: 40000, drainPerSec: 100, stallChance: 0.15, buyRate: 0.55, pickNoise: 0.035, wantPow: 1.6, rushBase: 0.25, rushGain: 1.3, rushFocus: 0.07, resellMin: 1.5, resellSpan: 10, releaseShare: 0.07, waveShare: 0.05, grabRisk: 0.6, holdSec: 480, pushBack: 0.5, shopMin: 10, shopScale: 9 }),
  // 12-04 사용자 목표에 맞춘 지옥(tests/calibrate.mjs 로 보정 — '보통 사람': 들어간 뒤 좌석까지 30~50초, 버튼 늦게 켜짐 렉 포함).
  //   "0.3초이하로안되는데" → 시간 칸 10배(사람 반응·먹통 렉 때문에 0.01초대는 아무도 못 닿음): 몰림 곡선 pressCurve 0.1초 25% · 0.2초 34% · 0.5초 61% · 1초 80% …(대기 5만 명 중)
  //   "이선좌 너무 높은데 30%정도로" + 성공률 그대로 + "0.01초여도 최대 VIP 10%·일반석 15%" → 한 판에 한 번 뽑기(winGate):
  //   반응 0.1초 VIP 15%·일반 25%(최대) / 0.2초 12%·18% / 0.5초 8%·13% / 1초 2%·8% / 2초 1%·5% / 3초 0.5%·3% / 5초 이상 0.1%·1%(자격 = 보장 판)
  //   12-05 오후 '관문 셋'(사용자 "너무 쉽게 예매가 가능한 것 같아서" · "좀 더 복합적으로" · "대부분 연타해서 빨리 들어오긴 할 텐데" → "좋아"):
  //   ① 이 표(보장 판 확률 — 연타하면 대부분 맨 윗줄) ② 보장 판도 대기열을 나온 뒤 VIP 60초 · 일반석 90초 안에 다 팔려요(world.tailL — 손이 느리면 놓침)
  //   ③ 보장 판에서 빈자리를 눌러도 좋은 자리일수록 덜 잡혀요(grabByWant — 이선좌 평균 2번 안팎). 그 전(12:45) 표: 20·35 / 15·20 / 10·15 / 2·10 / 1·7 / 0.5·4 / 0.1·1
  //   (12-05 낮 사용자 표. 그 전: 잠깐 60·80 / 40·60 / 15·30("10판 중 8판") → "너무 쉬워진 것 같기도" · 12-04 밤 25·35 / 20·30 / 10·20 — 1초부터는 그대로)
  //   drainPerSec 300 → 375(12-05 "대기열 시간 20% 정도 줄여 줄래": 0.1초 43초 → 약 34초 · 1초 137초 → 약 110초)
  //   → 469(12-06 "대기열 시간도 20% 줄이자": 0.1초 약 27초 · 0.2초 약 37초 · 1초 약 88초). 판매 시간표는 내가 대기열을 나오는 때에 맞춰 짜서 난이도는 그대로(사람 흉내 4천 판 성공 수 같음)
  //   winGate 12-07 "확률 10프로씩 올리자, 너무 어렵다": 성공률 칸마다 약 10%p ↑ — 일반석 표 +10(25·18·13·8·5·3·1 → 35·28·23·18·15·13·11),
  //   VIP 표 +13(15·12·8·2·1·0.5·0.1 → 28·25·21·15·14·12·10 — VIP 는 보장 판의 70~80%만 잡혀서 +13 이라야 성공률이 약 +10.
  //   3초 · 5초는 일반석 표를 넘지 않게 12 · 10 — 'VIP 되는 판은 일반석도 돼요' 한 번 뽑기 규칙). 5초 넘게 늦어도 VIP 약 5% · 일반석 약 12%.
  //   → 같은 날 "확률을 10프로 더 올리자": 일반석 표 +10 한 번 더(45·38·33·28·25·23·21), VIP 표 +13(41·38·33·28·25·23·21 — 0.5초부터는 일반석 표와 같게 맞춤).
  //   grabByWant 12-07 "이선좌 확률 30~50프로로 줄이자": 한 번 누를 때 잡힐 확률 25~40% → 50~70%(이선좌 60~75% → 30~50%, 좋은 자리일수록 이선좌)
  //   → 800(12-07 "대기시간 더 줄여 주라": 0.1초 약 17초 · 0.2초 약 22초 · 0.5초 약 39초 · 1초 약 51초 — 실제 누른 속도로 40초 안 40% → 84%). 난이도는 그대로(사람 흉내 4천 판 성공 383판 같음)
  //   → 889(12-07 "10% 더 줄여 줘": 0.1초 약 15초 · 0.2초 약 20초 · 0.5초 약 35초 · 1초 약 46초 — 실제 누른 속도로 40초 안 92%). 난이도 그대로(성공 383판 같음)
  //   (12-04 밤 사용자 표 "이렇게가자". 5초 넘게 늦어도 — 새로고침으로 맨 뒤로 가도 — 0.1%·1% 는 남아요. 그 전: VIP 10·7·3·0 · 일반 15·11·9·3·1 — 디시에 올린 첫 짤 숫자)
  //   자격 뽑기 상태는 sim.gateState/restoreGate 로 꺼내고 되살릴 수 있어요(시험용 — 12-05부터 새로고침하면 처음 화면이라 앱은 안 써요).
  //   붙는 판이면 빈자리를 누를 때 좋은 자리일수록 덜 잡혀요(grabByWant 25~40%). 떨어지는 판이면 그 등급은 늘 이선좌 → 1분 안에 매진(world — 맨 위 '내 판의 판매 시간표').
  //   아래 buyRate · vipShare · shopScale 은 내가 줄을 서기 전의 '자연 판매'에만 써요(줄을 서면 world 가 시간표를 새로 짜요).
  //   자연 판매: 사 가는 사람 20%, 그중 VIP 를 노리는 사람 60%(VIP 가 먼저 다 팔려요), 고르는 시간 12초 + 감마(2, 40). 풀린 표(취소표)는 없어요.
  // 12-07 밤(자정 무렵) 사용자: "보장판을 줄여야겠네 30%로" · "이선좌 더 늘려" · (취소표를 덜 세게 — 이선좌가 나게, 떠 있는 시간 짧게) ·
  //   "근데 보장 30% 말고 나머지에서는 취소표 구할 수 있게 해 줘, 약 20% 확률로" →
  //   · 숨은 뽑기 다시(allWin false): 보장 판 = 일반석 10판 중 3판 · VIP 10판 중 1판(winGate — 반응과 상관없이 고르게, VIP 가 되는 판은 일반석도).
  //     떨어지는 판의 등급은 무엇을 눌러도 이선좌 · 좌석 화면을 본 뒤 VIP 27초 · 일반석 40초 안에 다 팔려요(tailU).
  //   · 판매 시계는 저녁 값으로(abs.endSec VIP 50~60초 · 일반석 66~80초 — 보장 판이면 웬만하면 잡게. 그 전 한 시간은 32~42 · 43~52초였어요).
  //   · 이선좌: 보장 판에서 한 번 누를 때 잡힐 확률 50~70% → 35~55%(grabByWant — 이선좌 45~65%, 좋은 자리일수록 이선좌).
  //   · 취소표(cancel): 다른 구역으로 처음 옮기면 1~2자리가 10~14초(예전 20~25초) 풀려요(10판 중 10판 그대로). 보장 판에선 다른 자리처럼 경쟁(이선좌 가능),
  //     떨어지는 판에선 10판 중 2판(luck 0.2)만 '취소표 운'이 붙어 옮긴 구역에서 풀린 동안 누른 자리가 잡혀요(운이 없으면 취소표도 이선좌).
  // 12-08 새벽 사용자: "보장 판 아닐 때는 빨리 들어가도 좌석 엄청 많이 남아 있는데 절대 안 되는 거야?" ·
  //   "사람이 느끼기에 현실적인 티켓팅 구조여야 — 남은 좌석이 엄청 많으면 몇 번 클릭하면 잡혀야 할 거 아니야??" ·
  //   "설계한 난이도와 실제 사람들 접속 반응속도 비교해서 난이도 조정 · 좌석 선택도 실제 티켓팅과 매우 유사하게 · 전체 성공률 25% 이하" ·
  //   "보장판 이런 건 없애도 돼, 대신 성공률만 같으면 돼" → 숨은 뽑기를 없애고(allWin) '보이는 대로 잡히는' 구조로:
  //   · 판의 열기(heat): 판마다 사람들이 몰리는 빠르기가 달라요(씨앗으로 뽑는 난수 하나 — 0 = 느긋한 판 · 1 = 뜨거운 판, 내가 언제 누르든 같아요).
  //     오픈 뒤 knee 초(일반석 40~64 · VIP 28~48 — 뜨거울수록 일찍)까지 자리의 9할 남짓이 나가고,
  //     남은 몇 자리(구역 뒤쪽 · 가장자리)가 매진 시각(endSec — VIP 50~60 · 일반석 66~80초)까지 조금씩 나가요.
  //     예매율 · 남은 자리 · 좌석 지도가 모두 이 한 시계라, 뜨거운 판은 대기 화면에서부터 예매율이 빨리 오르는 게 보여요.
  //   · 이선좌는 남은 자리 수를 따라가요(grabByLeft — 그 날짜 그 등급의 남은 몫별 '한 번 눌러 잡힐 확률' %): 넉넉하면 두세 번에 잡히고,
  //     몇 자리 안 남았으면 사람들이 그 자리에 몰려서 대부분 이선좌예요. 좋은 자리일수록 조금 더 어려워요(grabByWant ÷ 45 를 곱해요).
  //   · 취소표: 다른 구역으로 처음 옮기면 1~2자리가 10~14초 풀려요(10판 중 10판). 누르면 cancel.grab(9%)로 잡혀요 — 남들도 같이 노려요.
  //   12-08 검토(실제 예매 견주기 · 논리) 반영: ① 끝물에 남는 자리는 구역마다 띄엄띄엄(world.lingerShare — 구역 크기의 5~9%가 '끝까지 남는 자리',
  //     knee 뒤의 꼬리 = 이 자리들) — 맨 뒤 구역에만 연두가 몰려 보이지 않게. ② 잡힐 확률은 '그 구역(같은 이름 조각들)에 보이는 자리 몫'으로(grabByLeft) —
  //     연두가 많은 구역은 두세 번에, 거의 다 팔린 구역의 한두 칸은 잘 안 잡혀요. ③ 팔리는 순서를 더 섞어요(pickNoise 0.02 → 0.1 — 구역이 몇 초 만에
  //     통째로 비지 않고 여러 구역이 같이 빠져요). ④ 뜨거운 판은 매진도 일러요(endSec 범위 안에서 열기를 따라가요) · 꼬리는 처음에 빨리, 끝으로 갈수록 천천히.
  //     ⑤ 취소표: 넉넉한 구역에선 옆자리만큼 잡혀요(max(cancel.grab, 보통 확률)) · 풀 자리가 없던 이동은 기회를 안 써요 · 다 팔린 뒤엔 새로 안 풀려요.
  //   난이도 맞추기: tests/human10k.mjs 를 실제 기록(반응 분포 · 버전별 성공)에 맞춘 뒤 '[실제 기록 반응 분포로]' 줄이 25% 아래가 되게.
  //     12-08 01:40(검토 반영 뒤): H_K=0.8(실제 기록 12-07 저녁 116판과 맞음) → 전체 약 23%(0.2초 안 41 · 0.2~0.3초 21 · 0.3~0.5초 14 · 0.5~1초 8%) ·
  //     일반석 노림 약 29% · VIP 노림 약 12%. 손이 느린 쪽(H_K=1 H_SCAN=2 — 빠른 매진 22판과 가까움)으로 보면 16%.
  // 12-08 낮 — 실제 기록으로 다시 맞춤(사용자 목표 "전체 성공률 25% 이하"): 위 값(knee 일반석 40~64 · VIP 28~48초)으로 한 실제 기록이
  //   21판 중 14판 성공(반응 0.2초 안 10/10 · 0.2~0.3초 3/4 · 0.3~0.5초 0/5)으로 계산(23%)의 세 배였어요. 계산이 틀린 까닭:
  //   ① human10k 는 반응을 모형(최소 0.15초)에서 뽑아서 실제 광클 반응(0.02~0.13초)이 빠져 있었고
  //   ② 사람들은 자리가 넉넉하면 훨씬 빨리 잡아요(뒤쪽 · 옆쪽 구역으로 가서 보이는 자리를 연달아 눌러요 — 계산 속 사람은 한 번에 2~3초 · 구역은 아무 데나).
  //   실제 결과는 "knee 보다 먼저 좌석 화면에 닿으면 잡는다"와 맞아요(그 식으로 21판 중 13~15판).
  //   → 새 계산기 tests/human_real.mjs: 실제 기록의 반응을 한 판씩 그대로 넣고, 손 빠르기 · 구역 · 등급 고르기를 실제 기록에 맞췄어요
  //     (기준 버릇 --profile real: 12-07 저녁 판 실제 84/112 → 계산 82 · 위 값 판 실제 14/21 → 계산 10 · 빠른 매진 판 실제 2/21 → 계산 6).
  //   → knee 를 일반석 32~46 · VIP 24~36초로 당겼어요(매진 시각 endSec 은 그대로 — 사용자 "매진까지 너무 빠르다").
  //     검토(기록만으로 따로 한 검산 · 계산기 감사 · 판매 시계 논리 · 실제 예매 견주기)를 거친 추정: 12-07 22시 뒤 실제 209판의 반응으로
  //     전체 가운데 약 22%(15~33% 사이 — 0.1초 안 55~65 · 0.1~0.2초 33~40 · 0.2~0.3초 10~19 · 그 뒤 4~15%).
  //     · 판의 약 7할은 knee 뒤(끝물 — 구역마다 연두 몇 칸)에 좌석 화면에 닿아요. 그 사람들이 보이는 칸을 끝까지 누르느냐에 따라
  //       전체가 18% ↔ 26%로 갈려요(지난 기록으로는 못 가려요 — 기록에 누른 횟수가 없어요). 끝물이 후하게 나오면 knee 를 더 당기지 말고
  //       꼬리 쪽(cancel.grab · lingerShare · grabByLeft 아래 칸)을 손봐요.
  //     · 단골만 하는 시간대(위 21판의 반응 · 손)는 30~37%, 사람들이 2/20(5~8초 더 여유)으로 몰리면 +4~10%p.
  //     · 다음 맞춤은 전체 한 숫자가 아니라 반응 칸별로 견줘요(150판 · 기기 30대쯤 쌓인 뒤 — 그 전 1~2초 조정은 잡음 따라가기).
  // 12-08 오후 — 한 번 더 맞춤(v=20261208f): 위 값(knee 32~46 · 24~36초)의 실제 기록(14:40~16:02)이 28판 중 13판 성공(기기 8대)이었어요.
  //   · 그중 한 기기(4판 4성공)는 어젯밤 쉬운 판을 띄워 둔 화면으로 보여요(마지막 접속이 그 판 때 · 대기 순서와 결제 끝 시각이 그 판 식) — 빼면 24판 중 9판.
  //     화면을 띄워 둔 채 [다시 하기]만 누르면 옛 JS 가 남아요 → js/build.js(처음 화면에서 새 판 확인) · 기록의 판 표시(board.js tagLag)를 넣었어요.
  //   · 일찍 잡은 판(결제 끝 60초 안)은 4판뿐이고, 넘친 건 끝물이에요: 성공 13판 중 9판이 60초 넘어 끝났어요
  //     (새 기기 하나가 6판 중 5판 — 구역마다 몇 칸 남은 자리 · 취소표를 끝까지 눌러서. 계산 속 사람은 끝물에서 7번쯤 누르는데 빠른 사람은 15~40번).
  //   · 계산기(tests/human_real.mjs)를 고쳤어요: ① 대기 순서를 반응이 아니라 기록의 '처음 대기 순서'로(--byrank) ② 그 숫자는 누른 뒤 평균 5초(이동 · 불러오기
  //     연출 뒤)에 처음 그려져요(--drawlag app — 0.6초로 치면 계산 속 사람이 3~4초 일찍 들어가 성공률이 4~6%p 높게 나와요 · 검토에서 잡음)
  //     ③ 끝물에서 빠르게 끝까지 누르는 버릇(--profile mash). 고친 계산: 02시 판 실제 17/29(59%) ↔ mash 58% · real 46% /
  //     위 값(14시 판) 실제 13/28(46% — 의심 기기를 빼면 37.5%) ↔ mash 35% · real 22% → 지금 하는 사람들(단골 위주)은 mash 가 맞아요.
  //   → 끝물만 조였어요(knee 는 그대로 — 그때 계산으론 당기면 mash 15%로 너무 어려워 보였어요 · 저녁에 실제 기록을 보고 당겼어요 → 아래): grabByLeft 아래 칸 1.5 · 3 · 8 → 0.5 · 1 · 4(구역에 연두가 몇 칸뿐이면 거의 이선좌 —
  //     20% 넘게 남은 구역은 전과 같아요) · cancel.grab 0.09 → 0.05 · 끝까지 남는 자리 lingerShare 5~9% → 3~5%(검토: 거의 안 잡히는 연두가 구역마다 7~13칸씩
  //     오래 떠 있으면 '보이는데 안 잡힌다'로 느껴요 — 진짜 끝물처럼 구역마다 몇 칸만). 매진 시각(endSec)도 그대로예요.
  //     새 값의 계산(고친 계산기): 오후 28판의 대기 순서로 mash 21.3% · real 13.5% · shy 9% / 12-07 22시 뒤 249판으로 mash 18~20% · real 12~14% · shy 7%
  //     (mash 반응 칸별: 0.1초 안 48 · 0.1~0.2초 30 · 0.2~0.3초 10 · 0.3~0.5초 7%) → 전체 10판 중 2판쯤(끝물에서 덜 누르는 사람이 많으면 1판 남짓).
  //     검토(판매 시계 논리 · 조인 표 기준): knee 묶임 0건 · VIP 가 늘 먼저 매진 · 예매율이 내려가는 순간 0 · 표는 단조 — 넉넉한 구역의 확률은 전과 같아요.
  //   · 다음에 볼 것: 기록의 렉 시간 1의 자리가 판 번호(f = 6)인 판만 골라 반응 칸별로 견줘요(옛 화면 기록이 섞이지 않게).
  // 12-08 저녁 — 또 한 번 맞춤(v=20261208g · 사용자 "지금 쉬운거같은데" · "오늘 도전자수 성공률 41%야"): 위 값(f)의 실제 기록(16:55~20:16)이
  //   새 판 표시가 있는 22판 중 6판 성공(옛 화면으로 한 4판은 4성공 — 뺌)이었어요. 끝물은 막혔고(끝물 성공 0) 6판 모두 일찍 잡은 판(결제 끝 35~53초)이에요.
  //   · 사이트의 '오늘 성공률'은 하루 전체(새벽 · 낮의 쉬운 판 + 옛 화면 기록)라 새 판을 올려도 바로 안 내려가요 — 새 판 표시(렉 시간 1의 자리)로 따로 세요.
  //   · 계산(mash)은 f 판을 25~26%로 봐요(실제 27%). 세 판(d · e · f) 합쳐 실제 ÷ 계산 = 1.05(0.82~1.30). 다만 일찍 잡는 쪽을 낮게, 끝물을 높게 봐요(둘이 상쇄) ·
  //     좌석 화면에 닿는 때의 퍼짐이 실제보다 좁아요(빠른 4분의 1이 실제로는 3초쯤 빨라요 → --jsd 5000 을 주면 실제 퍼짐) · VIP 쪽은 못 봐요(실제 앞 순서의
  //     성공은 대부분 VIP F4 뒷줄인데 계산 속 VIP 성공은 전체의 1%).
  //   → 자리가 한꺼번에 빠지는 때를 당기고, 판마다 흔들리는 폭을 좁혔어요: knee 일반석 32~46 → 31~35초 · VIP 24~36 → 27~31초(매진 시각 endSec · 끝물 값은 그대로).
  //     가운데를 39 → 33초로 6초 당긴 셈이에요. 폭을 14 → 4초로 좁힌 까닭(검토 '실제 예매 경험자'): 넓은 폭으로 당기면 느린 쪽은 그대로고 가장 빠른 사람만
  //     반 토막 나요(뜨거운 판에서는 28초에 닿아도 회색) — '빨리 해도 운'이 돼요. 좁히면 같은 전체에서 일찍 닿은 사람은 확실히 잡아요
  //     (좌석 화면에 28초 안에 닿으면 10판 중 8판 · 넓은 폭이면 6~7판). 실제 예매도 판마다 느긋한 날이 따로 없어요(늘 몰려요).
  //     VIP 는 가운데를 30 → 29초로만 당겼어요(20~30초면 가장 빠른 사람도 VIP 몰림이 끝난 뒤에 닿아 '보이기만 하는 자리'가 돼요).
  //   → 날짜 구멍을 줄였어요(abs.dateGap 0.5): 덜 인기 있는 20일은 시계가 1.15배 느려서 20일만 고르면 10판 중 3.8판(다른 날 2.1판 — 계산)이었고,
  //     f 판에서 대기 순서 2,479 · 3,304번으로 잡은 두 판이 둘 다 20일이었어요. 날짜 사이 간격(knee · 매진 시각)을 절반으로 —
  //     20일은 2~3초만 늦게 빠지고 매진 창은 6~8초 늦게 떠요(그 전 12~16초). 매진 창은 19 · 21일 63~78초 · 20일 69~86초(잰 값 — 그 전 63~73 · 76~89초).
  //     새 값의 계산(지금 사람들 49판의 대기 순서 그대로 · mash · 실제 퍼짐): 전체 18~19%(반응 0.1초 안 34 · 0.1~0.2초 22 · 0.2~0.3초 11 · 0.3~0.5초 9%) ·
  //     좌석 화면에 닿은 때별 28초 안 80 · 28~31초 37 · 31~34초 21 · 그 뒤 10~16% · 모두 20일을 골라도 21.5% · 손이 더 빨라지면(k 0.7) 21% ·
  //     12-07 22시 뒤 넓은 사람들 15.5% · 덜 누르는 버릇(real) 10% → 전체 10판 중 2판에 조금 못 미쳐요(1.8판쯤 · 범위 1.2~2.4판).
  //     검토(판매 시계 논리 — 넓은 폭 후보 16조합 기준): knee 묶임 0 · VIP 늘 먼저 · 예매율 내려감 0 · 매진 시각 그대로. 좁은 폭은 scratch 검사로 같은 항목을 다시 봤어요.
  //   · 판정: 새 판 표시(g = 7) 30판에서 11판 이상이면 쉬움(1~2초 더 당김) · 1판 이하면 어려움(2초 풂). 60판(기기 15대)에서 10판 이하면 '25% 아래'.
  //     같이 볼 것: 성공 판의 20일 몫(4할 넘으면 dateGap 을 더 낮춤) · 대기 순서 1,100번 안의 성공(2할 아래면 VIP knee 만 2초 풂) · 끝물 성공(계산 5%p · 실제 아직 0 —
  //     모자라면 knee 를 풀지 말고 취소표를 진짜처럼: 떠 있는 시간 3~6초 · 잡힐 확률 10%).
  // 12-09 저녁 — 이선좌는 따로인 확률(grabFlat): 사용자 "이선좌 너무 많은거같아" · "빨리 들어와서 35번 선택했는데 다 이선좌 떴대" →
  //   질문 창에서 '조금 쉬워져도 돼' → "이선좌 20%확률로 잡히게 해줘 이건 별도로" → "2번(매진 시각 그대로 · 쉬워져도 됨)인데 10%확률로 바꿔줘" ·
  //   "매진을 앞당기지는 마 그냥 이선좌는 별도의 확률인거야".
  //   → 연두 한 칸을 한 번 누를 때 잡힐 확률은 늘 10%예요(구역의 남은 몫 · 자리 좋은 정도와 상관없음 — grabByLeft · grabByWant 는 grabFlat 이 있으면 안 써요).
  //     취소표도 같은 10%(cancel.grab 5% 보다 커서). 누르는 사이에 팔린 자리(지도가 늦게 바뀐 칸)는 예전처럼 늘 이선좌. 판매 시계(knee · endSec)는 그대로.
  //   까닭: 그 전 표는 끝물(구역에 연두가 몇 칸 — 대부분의 사람이 이때 닿아요)에서 한 번 잡힐 확률이 1% 안팎이라 한 판에 이선좌가 평균 15번 · 30번 넘는 판이 10판 중 1판이었어요.
  //   계산(지금 사람들 49판 · 매진 시각 그대로): 끝까지 누르는 버릇(mash) 성공 62%(10판 중 6.2판 · 그 전 17.7%) · 보통(real) 40% · 빨리 떠나는 버릇(shy) 12% —
  //     한 판 이선좌 평균 9.2 · 5.8 · 2번(그 전 14.7번). 반응 칸별(mash): 0.1초 안 80 · 0.1~0.2초 75 · 0.2~0.3초 60 · 0.3~0.5초 39%.
  //     목표 '전체 25% 이하'는 넘어요 — 사용자가 '쉬워져도 됨'을 골랐어요(20%면 mash 79%였어요).
  // 12-10 밤 — 극한(진짜 예매를 해 본 사용자: "렉은 거의 없더라 렉은없애줘" · "티켓 좌석은 10%정도만 남아있고" ·
  //   "난이도 완전 극한으로 만들어줘 자리 10%정도만 남았다고 생각하고"). 목표(docs/real-20261210.md 5번): 누가 들어가도 좌석 화면에 처음 들어간 순간
  //   그 구역의 연두가 1할 안팎 · 전체 성공 100판 중 3판 안팎(예전 목표 '25% 이하'는 버림). 좌석 자료도 이날 진짜 자료(구역 24개 · 2,764석 + 휠체어 12석)로 바뀌었어요.
  //   · 렉이 없어지니(js/chaos.js NO_LAG) 사람들이 좌석 화면에 7초쯤 빨리 닿아요(가운데 43 → 36초 · 가장 빠른 판 9~10초 · 빠른 5%는 20초 안).
  //     그대로 두면(12-09 값) 끝까지 누르는 버릇(mash) 성공이 100판 중 69 → 85판이고, 20초 안에 닿은 사람은 연두가 9할 넘게 보였어요.
  //   → 판매 시작 startMs 10 → 3초 · 한꺼번에 빠지는 때 knee 일반석 31~35 → 8~9.3초 · VIP 27~31 → 7~8.3초: 오픈 9초면 9할 가까이(87%) 나가요.
  //     (대기 화면 예매율: 3초까지 0% · 5초 25% · 7초 60% · 9초 87% · 그 뒤 30초 90% · 40초 93% · 50초 98%)
  //   → 구역마다 끝까지 남는 자리 lingerShare 3~5% → 11~15%(맨 앞 VIP F1 · F2 는 예전처럼 한 칸도 안 남아요 — "좋은 좌석부터 빨리 나가잖아").
  //   → 끝물 모양 abs.tailPow 1.6 → 0.4: 처음엔 천천히 · 매진이 가까울수록 빨리 — 10초에 닿든 35초에 닿든 구역마다 1할쯤 보여요(40초 넘으면 5% 안팎).
  //   → 매진 시각 endSec 일반석 66~80 → 50~60초 · VIP 50~60 → 42~50초(잰 값: 19 · 21일 일반석 48~59 · VIP 40~49초 · 20일 일반석 53~65 · VIP 45~54초).
  //     매진을 그대로 두면(66~80초) 남은 1할을 40초 넘게 누를 수 있어서 한 번 잡힐 확률을 0.07%까지 낮춰야 했고 이선좌가 한 판 평균 48번이었어요.
  //     더 당기면(36~42초) 0.5%로 되지만 100판 중 36판이 좌석 화면도 못 보고 매진 창이에요 → 가운데를 골랐어요(후보 표: docs/calc-notes-20261210.md).
  //   → 한 번 눌러 잡힐 확률 grabFlat 10 → 0.13(%) — 숨은 뽑기는 여전히 없어요(연두 칸은 어느 것이든 같은 확률 · 0% 는 아님). 취소표도 같은 확률이에요
  //     (grabFlat 이 있으면 judge 가 cancel.grab 5% 를 안 써요 — 12-09 부터 그랬어요. 그때는 10% 가 더 커서 티가 안 났어요).
  //   계산(tests/human_real.mjs --profile mash --jsd 5000 --t123 · 지금 사람들 49판의 대기 순서 × 200번 = 9,800판 · 렉 없음 · 진짜 좌석 자료):
  //     · 전체 성공 100판 중 3.1판(씨앗을 바꾼 9,800판 2.9판 · 퍼짐을 좁히면 3.4판) — 반응 0.1초 안 4.7 · 0.1~0.2초 4.5 · 0.2~0.3초 2.3 · 0.3~0.5초 0.8 · 0.5초 넘게 0.2판.
  //       덜 누르는 버릇은 real 1.7 · shy 1.3판. 열기별 3.3 · 3.2 · 2.9 · 날짜별 2.8 · 4.3 · 2.6판(씨앗을 바꾸면 2.9 · 2.9 · 2.8 — 날짜 차이는 흔들림).
  //     · 처음 본 좌석 화면의 연두: 가운데 9.6% · 5~15% 안 80% · 20% 넘게 0% · 한 칸도 없음 9%(F1 · F2 를 고른 판 + VIP 매진 뒤 + 맨 끝).
  //       닿은 때별 가운데: 10~30초 11~13% · 30~40초 9.5% · 40~60초 4.8%. 100판 중 12판은 구역 화면에서 바로 매진 창(대기 순서가 늦은 판).
  //     · 이선좌: 좌석 화면을 본 판 평균 28번(가운데 27 · 열 판 중 한 판은 49번 넘게) · 30번 넘는 판 42%. 좌석 화면 → 매진 창 가운데 20초(5~34초).
  //     · 판매 시계 검사(씨앗 200개): 예매율 내려감 0 · VIP 가 늘 먼저 매진 · 일반석만 다 팔리고 VIP 가 남는 순간 0.
  //   알아 둘 것: 1만 판에 한 판쯤 10초 안에 닿는 사람은 지도가 0.5~2초 옛 정보라 연두가 6~8할로 보일 수 있어요(눌러도 같은 0.13%).
  //     더 쉽게 · 어렵게는 grabFlat 만 바꾸면 돼요(같은 시계로 0.15 면 3.6판 · 0.18 이면 3.4~4.2판이었어요). 이선좌 횟수를 줄이려면 endSec 을 당기고 grabFlat 을 올려요.
  // 12-10 23시 — 오른쪽 구역은 조금 늦게 팔려요(world.dragMs · 사용자: "오른쪽화면은 다른 실제 사람들도 그만큼 땡끼는데 시간이 걸리니 매진속도도 그걸 반영해야해").
  //   진짜 구역 화면은 배치도가 화면보다 커서 처음엔 왼쪽만 보여요. 오른쪽(1층 H · D1 · D2 · 2층 E1~E4 — hall.needsDrag)은 옆으로 밀어야 보이니
  //   남들도 그만큼 늦게 닿아요 → 그 구역 자리의 팔리는 시각을 구역마다 0.8~1.6초(끄는 시간) 늦춰요. 매진 시각도 그만큼 늦어요. 다른 구역 · VIP 는 그대로.
  hell: Object.freeze({ users: 50000, lateUsers: 8000, drainPerSec: 889, stallChance: 0.15, buyRate: 0.2, pickNoise: 0.1, wantPow: 2, vipShare: 0.6, rushBase: 0.15, rushGain: 1.6, rushFocus: 0.15, resellMin: 0.8, resellSpan: 12, releaseShare: 0, waveShare: 0, grabRisk: 4.5, holdSec: 480, pushBack: 1, shopMin: 12, shopScale: 40, world: { tailU: { vip: 27, general: 40 }, tailL: { vip: 60, general: 90 }, qU: 2.2, qL: 1.3, bulk: { vip: 0.75, general: 1.4 }, linger: [2, 4], lingerShare: [0.11, 0.15], startMs: 3000, minPreMs: 4000, dragMs: [800, 1600], abs: { dateGap: 0.5, tailPow: 0.4, endSec: { vip: [42, 50], general: [50, 60] }, pow: { vip: 1.2, general: 1.3 }, heat: { knee: { vip: [7, 8.3], general: [8, 9.3] }, share: [0.9, 0.96] } } }, cancel: { chance: 1, seats: [1, 2], windowSec: [10, 14], luck: 0, grab: 0.05 }, doom: { win: 0 }, allWin: true, rejoin: { maxSec: 90, minSec: 15, tauSec: 600 }, pressCurve: [[0.05, 0.1192], [0.1, 0.251], [0.15, 0.2599], [0.2, 0.3357], [0.3, 0.5238], [0.5, 0.6098], [1, 0.8043], [2, 0.8979], [5, 0.95], [10, 0.97], [20, 0.985], [50, 0.995], [200, 1]], winGate: { vip: [[0, 10], [5, 10]], general: [[0, 30], [5, 30]] }, grabFlat: 0.13, grabByWant: [[0.3, 55], [0.45, 50], [0.6, 45], [0.75, 40], [1, 35]], grabByLeft: [[0.02, 0.5], [0.05, 1], [0.1, 4], [0.2, 22], [0.35, 36], [0.5, 46], [0.7, 52], [1, 56]] }),
});

/** 날짜를 고르는 사람 비율(첫날·마지막 날이 더 빨리 나가요). 그 날이 다 팔리면 남은 날로 가요. */
export const DATE_WEIGHT = Object.freeze({ '0306': 0.52, '0307': 0.48 }); // 12-14 대전 이틀(show.js dates) — 첫날이 조금 더 빨리 나가요

const DATE_IDS = SHOW.dates.map((d) => d.id);
/** 들어갈 때 날짜마다 남는 자리 몫(세 날짜 평균 1) — 덜 인기 있는 날(DATE_WEIGHT 가 작은 날)이 조금 더 남아요(19·21일 0.93 · 20일 1.15).
 *  12-05 검수: "세 날짜 남은 자리가 늘 똑같고, 같은 반응이면 판마다 숫자도 같아요" → 여기에 판마다 ±10% 를 더 섞어요(retime). */
const DATE_LEFT = (() => {
  const inv = DATE_IDS.map((d) => 1 / (DATE_WEIGHT[d] ?? 1 / 3));
  const m = inv.reduce((a, b) => a + b, 0) / inv.length;
  return Object.fromEntries(DATE_IDS.map((d, k) => [d, 1 + 0.6 * (inv[k] / m - 1)]));
})();
const N = SEATS.length;
/** 좌석마다 VIP 구역인가(1) 아닌가(0). */
const IS_VIP = Uint8Array.from(SEATS, (s) => (zoneById(s.zone).grade === 'vip' ? 1 : 0));
/** 좌석마다 휠체어석인가(1). 휠체어석은 앱에서 팔지 않아요(실제로는 전화 예매 — 12-05 사용자 "추천") → 처음부터 팔린 자리(회색)로 두고 예매율에서 빼요. */
const IS_WHEEL = Uint8Array.from(SEATS, (s) => (zoneById(s.zone).grade === 'wheel' ? 1 : 0));
const WHEEL_N = IS_WHEEL.reduce((a, x) => a + x, 0);
const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);

/** 늦게 온 사람이 줄에 붙기 시작하는 때(오픈 뒤 초)와 몰려오는 빠르기(초). */
const LATE_START_SEC = 1.5;
const LATE_TAU_SEC = 12;

/** 오픈 뒤 sec 초까지 온 늦은 사람 비율(0~1). */
function lateShare(sec) {
  return sec > LATE_START_SEC ? 1 - Math.exp(-(sec - LATE_START_SEC) / LATE_TAU_SEC) : 0;
}

/** 오픈 뒤 sec 초까지 [예매하기]를 누른 사람 비율(서버가 받은 때 기준).
 *  아주 빠른 손 8% · 보통 72%(1초 안팎) · 늦게 오는 꼬리 20%.
 *  지옥(빠른 사람 76,000명)이면 0.15초 ≈ 3,500번째, 0.25초 ≈ 7,700번째, 0.35초 ≈ 1만 2천, 0.45초 ≈ 1만 6천, 1초 ≈ 3만 6천 번째.
 *  1.5초 뒤부터는 늦게 온 사람(lateUsers)도 줄에 붙어요 → arrivedAt. */
/** 화면에 보이는 대기 순번은 실제 계산의 0.15배예요(11-27 0.6배 "기분 좋게" → 12-05 사용자 "1만 넘으면 불가라고 볼 것 같아" ·
 *  "대기순번 배율을 0.1배로" → 12-06 "지금 대기열 숫자 * 1.5배 해 줘"). 0.1초 ≈ 1,900번 · 1초 ≈ 6,000번 · 맨 끝도 9,000번 아래.
 *  난이도 · 판매 · 대기 시간은 그대로예요('현재 대기인원' 1만 → 4만~5만도 그대로).
 *  shownRank(앞 사람 수) → 화면에 보이는 '○번째'(1부터). */
export const RANK_SHOW = 0.15;
export function shownRank(ahead) {
  const n = Number(ahead);
  return ahead == null || !Number.isFinite(n) ? null : Math.max(1, Math.round((Math.max(0, n) + 1) * RANK_SHOW));
}

/** '현재 대기인원'이 쌓이는 모양(12-05 사용자: "들어가자마자 5만 명씩 쌓여 있는 게 맞나? 시간이 갈수록 쌓여야지" · 11-26 "4~5만 명" →
 *  12-06 1.5배 → 1.1배 → 12-07 1.2배 → "처음에 3~5천 명대로 시작해서 점점 쌓이게" → 같은 날 "초반엔 5천 명 이하로 시작하고
 *  거의 대기순서 끝나갈 때쯤 5만까지 가라니까").
 *  → 오픈 뒤 시간이 아니라 내 기다림에 맞춰요: 대기 화면을 처음 그린 때(from) start 명 → 내가 들어가는 때(entryAt)까지 기다림의 92%가 지나면 5만 명,
 *  그 사이는 시간에 고르게 늘어요(대기 순번은 멈칫했다 한꺼번에 줄지만 이 숫자는 매끈하게 쌓여요).
 *  start 는 판마다 3,600~4,800명(순번으로 정해져서 같은 판이면 같아요). 화면 숫자만이고 순번 · 판매 · 대기 시간은 그대로예요.
 *  늦게 눌러 내 순번이 더 크면 화면엔 내 순번(shownWaiting). */
const CROWD = Object.freeze({ startMin: 3600, startSpan: 1200, end: 50000, endAt: 0.92 });

/** t 때 '현재 대기인원'. from = 대기 화면을 처음 그린 때(ms), entryAt = 내 차례가 오는 때(ms — queueAt 의 entryAt), key = 판마다 다른 시작 숫자용(순번). */
export function crowdFor(t, from, entryAt, key = 0) {
  const c = CROWD;
  const k = Math.abs(Math.round(Number(key) || 0));
  const start = c.startMin + (c.startSpan * (((k * 2654435761) >>> 0) % 1000)) / 1000;
  const span = (Number(entryAt) - Number(from)) * c.endAt;
  const f = Number.isFinite(span) && span > 0 ? Math.min(1, Math.max(0, (Number(t) - Number(from)) / span)) : Number(t) >= Number(entryAt) ? 1 : 0;
  return Math.round(start + (c.end - start) * f);
}

/** 화면 '현재 대기인원'(st.crowd — 대기 화면이 crowdFor 로 채워요). 내 순번보다 작게 보이지는 않아요. */
export function shownWaiting(st) {
  const mine = shownRank(st && st.ahead) ?? 1;
  const crowd = Number(st && st.crowd);
  return Math.max(mine, Number.isFinite(crowd) ? Math.round(crowd) : 0);
}

export function pressedShare(sec) {
  if (!(sec > 0)) return 0;
  // 표로 정한 곡선(pressCurve: [[초, 그때까지 누른 비율], …], 오름차순)이 있으면 그 사이를 곧게 이어요(12-04 사용자 목표에 맞춘 지옥)
  const C = P.pressCurve;
  if (Array.isArray(C) && C.length) {
    if (sec >= C[C.length - 1][0]) return C[C.length - 1][1];
    let a = [0, 0];
    for (const b of C) {
      if (sec <= b[0]) return a[1] + ((b[1] - a[1]) * (sec - a[0])) / (b[0] - a[0] || 1);
      a = b;
    }
  }
  // 연타: 버튼이 켜지기 전부터 두드리던 사람들이 켜지는 순간 0.1초 안에 몰려요(11-26 사용자: "난이도 좀만 더, 대기열 쉽게 뚫는 사람이 많네")
  const spamTau = P.spamTau ?? 0.08;
  const spamShare = P.spamShare ?? 0.12;
  const spam = 1 - Math.exp(-((sec / spamTau) ** (P.spamPow ?? 2)));
  const fast = 1 - Math.exp(-((sec / 0.25) ** 2));
  const main = 1 - Math.exp(-((sec / 1.2) ** 1.6));
  const tail = 1 - Math.exp(-sec / 10);
  // 나머지(빠름·보통·꼬리)는 광클 몫이 늘어난 만큼 같은 비율로 줄여요(합은 늘 1)
  const rest = (1 - spamShare) / 0.88;
  return spamShare * spam + rest * (0.18 * fast + 0.5 * main + 0.2 * tail);
}

// ── 안쪽 상태 ───────────────────────────────────────────────
let diff = 'hell';
let P = PARAMS.hell;
let seed = 1;
let openAt = 0;
let absEnd = null; // 시험 · 개발용 바로가기(?screen=) 판의 매진 초(init 의 endSec) — 없으면 PARAMS.world.abs.endSec
let batches = new Float64Array([0]); // 대기열이 사람을 들여보내는 때(오픈 뒤 초)
let procAt = new Float64Array([0]); // batches[i] 때까지 들여보낸 사람 수
// 날짜 → 좌석마다 { first: 처음 팔린 시각, rel: 다시 풀린 시각, back: 다시 팔린 시각 } (ms, 없으면 Infinity)
let book = {};
let saleTimes = {}; // 날짜 → 팔린 시각 오름차순(판매 속도 재기용)
let fullAt = {}; // 날짜 → 다 팔린 시각(Infinity = 안 다 팔림). 시각이 바뀌면 fullDirty 를 켜 두고 물어볼 때 다시 세요(fullOf)
let fullDirty = {}; // 날짜 → 다 팔린 시각을 다시 세야 하나
let sellOrder = {}; // 날짜 → { vip: [좌석 번호…], gen: […] } 팔리는 순서(좋은 자리부터 · 구역마다 외톨이 자리는 맨 끝)
// 취소표(12-07 사용자: "다른 곳 이동하다가 취소표 풀리는 케이스도 30% 정도") — 떨어지는 판이어도 다른 구역으로 옮기면 가끔 1~2자리가 풀려요
let cancelFree = new Set(); // 내가 잡을 수 있는 취소표 '날짜:좌석번호'(떨어지는 판이어도 이 자리는 이선좌 없이 잡혀요)
let cancelSeen = []; // 이번 판에 연 구역 '날짜:구역'(처음 연 구역이 아니면 '다른 곳으로 옮긴 것')
let cancelDone = false; // 이번 판에 취소표가 이미 풀렸나(한 판에 한 번)
let loneN = {}; // 날짜 → { vip, gen } 끝까지 남는 자리 수(sellOrder 맨 끝에 있어요)
let heatU = 0.5; // 이번 판의 열기(0 = 느긋한 판 · 1 = 뜨거운 판) — init 때 씨앗으로 뽑아요. 시험은 forceLuck 으로 바꿔요
let cancelZone = null; // 취소표가 풀린 구역 { dateId, zoneId, first, count, until, lucky } — lucky: 떨어지는 판인데 '취소표 운'(cancel.luck)이 붙은 판
let luckyKeep = new Map(); // 취소표 운으로 잡힌 자리들 '날짜:좌석번호' → 지켜 주는 끝 시각 — [좌석선택완료]까지 남이 못 가져가요(여러 자리를 차례로 눌러도 다 지켜요)
const LUCKY_KEEP_MS = 20000;
let worlds = []; // 내 판 시간표를 새로 짠 기록 [{ t0, e, react }] — 새로고침하면 똑같이 다시 짜요(gateState · restoreGate)
let acts = []; // 내가 판을 바꾼 일(누른 자리가 팔림 · 잡은 자리를 놓음 · 좌석 화면을 처음 봄) — logAct · replayAct(새로고침 때 같은 차례로 다시 해요)
let viewedWorld = -1; // 좌석 화면을 처음 본 시간표 번호(worlds 길이) — seatView 는 시간표마다 한 번만
const WORLDS_MAX = 50; // 새로고침 때 되살리는 시간표 기록 수(그 뒤로는 조금 달라져도 예매율은 안 내려가요)
const ACTS_MAX = 4000; // 저장하는 '내가 바꾼 일' 수(최근 것)
let held = []; // 내가 잡은 좌석 [{ dateId, seatId, at, holdUntil }] — 1인 1매라 많아야 하나
let gateU = null; // 이번 판 '자리 자격' 난수 { vip, general }(0~1) — joinQueue 때 한 번만 뽑아요(winGate)
let elig = { vip: true, general: true }; // 이번 판에 그 등급 자리를 잡을 수 있나(winGate — 붙는 판)
let myReact = 1000; // 내 반응(ms) — 좌석 잡힐 확률 식(winTable)에 써요. joinQueue 가 정하고, 맨 뒤로 밀리면 늘어나요
let lookOn = false; // 둘러보기(12-10 밤 — sim.lookAround): 판매가 멈춰 있고 누른 빈자리는 늘 잡혀요(기록이 안 남는 구경용 판만)
let deadline = null; // 좌석 선택 제한(8분)이 끝나는 시각 — app.js 가 날짜 화면에 처음 들어갈 때 정해요
let grabRng = createRng(1);
let releaseRng = createRng(2);
let ready = false;

function buildBatches(r) {
  const out = [0];
  let t = 0;
  while (t < 3600) {
    t += r.chance(P.stallChance) ? r.range(4, 10) : r.range(0.6, 2.6);
    out.push(t);
  }
  return Float64Array.from(out);
}

/** 오픈 뒤 sec 초까지 줄에 선 사람 수(빠른 사람 + 늦게 온 사람). */
function arrivedAt(sec) {
  if (!(sec > 0)) return 0;
  return P.users * pressedShare(sec) + (P.lateUsers || 0) * lateShare(sec);
}

function rawProcessed(b) {
  return Math.min(P.drainPerSec * b, arrivedAt(b));
}

function lastBatchIndex(sec) {
  let lo = 0;
  let hi = batches.length - 1;
  if (sec >= batches[hi]) return hi;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (batches[mid] <= sec) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

/** 오픈 뒤 sec 초까지 대기열을 빠져나간 사람 수(계단처럼 늘어요). */
function processedAt(sec) {
  if (!(sec > 0)) return 0;
  const last = batches.length - 1;
  if (sec >= batches[last]) return rawProcessed(sec);
  return procAt[lastBatchIndex(sec)];
}

/** 대기 순번 rank(앞에 선 사람 수)인 사람이 들어가는 때(오픈 뒤 초). 끝내 못 들어가면 Infinity. */
function entrySec(rank) {
  let lo = 0;
  let hi = procAt.length - 1;
  if (procAt[hi] < rank) return Infinity;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (procAt[mid] >= rank) hi = mid;
    else lo = mid + 1;
  }
  return batches[lo];
}

/** 들어가서 자리를 고르기까지 걸리는 시간(초). 다른 사람들도 날짜·보안문자·구역 화면에서 같은 렉을 겪어요.
 *  지옥: 12초 + 감마(2, 18) → 평균 48초쯤, 길면 2분 넘게(150초에서 끊어요). */
function shopSec(r) {
  const g = -P.shopScale * (Math.log(1 - r.next()) + Math.log(1 - r.next()));
  return Math.min(150, P.shopMin + g);
}

function newBook(id) {
  const first = new Float64Array(N).fill(Infinity);
  const rel = new Float64Array(N).fill(Infinity);
  const back = new Float64Array(N).fill(Infinity);
  return { id, first, rel, back };
}

/** 그 날짜가 다 팔리는 시각(ms). 안 팔리는 자리가 하나라도 있으면 Infinity. 팔리는 시각이 바뀌었으면(fullDirty) 다시 세요. */
function fullOf(d) {
  if (fullDirty[d]) {
    const f = book[d].first;
    let m = -Infinity;
    for (let i = 0; i < N; i++) if (f[i] > m) m = f[i];
    fullAt[d] = m;
    fullDirty[d] = false;
  }
  return fullAt[d] ?? Infinity;
}

/** 다시 접속한 사람이 t 에 맨 뒤로 줄을 서면 적어도 기다리는 시간(ms) — PARAMS.rejoin. 없으면 0. */
function rejoinWaitMs(t) {
  const R = P.rejoin;
  if (!R) return 0;
  const sec = Math.max(0, (t - openAt) / 1000);
  return 1000 * Math.max(R.minSec, R.maxSec * Math.exp(-sec / R.tauSec));
}

/** 대기열 표의 차례가 오는 시각(ms): 순번 차례와 '다시 접속한 사람' 기다림(waitUntil) 가운데 늦은 쪽. */
function ticketEntryMs(ticket) {
  const w = Number(ticket && ticket.waitUntil);
  return Math.max(entryMsOf(ticket.rank), Number.isFinite(w) ? w : -Infinity);
}

/** 순번 rank 인 사람의 차례가 오는 시각(ms) — queueAt 의 done 이 처음 true 가 되는 때와 같아요. 끝내 안 오면 Infinity. */
function entryMsOf(rank) {
  const r = fitRank(rank) - 0.5;
  let lo = 0;
  let hi = procAt.length - 1;
  if (!(procAt[hi] > r)) return Infinity;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (procAt[mid] > r) hi = mid;
    else lo = mid + 1;
  }
  return openAt + batches[lo] * 1000;
}

/** 풀린 표가 다시 팔리기까지(ms): 명당은 몇 초 안(지옥 want 1 ≈ 0.6~1.1초), 나쁜 자리는 더 오래(want 0.3 ≈ 5~9초). */
function resellMs(want, r) {
  const miss = 1 - clamp01(want);
  return (P.resellMin + P.resellSpan * miss * miss) * r.range(0.7, 1.4) * 1000;
}

/** 한 판의 판매표를 만들어요. */
function buildSales(r) {
  // 날짜마다 팔리는 좌석 순서: 명당 점수 + 운. 등급(VIP · 일반석+휠체어석)마다 따로 줄을 세워요.
  const order = {}; // 날짜 → { key, vip: [VIP 좌석 순서], gen: [일반석·휠체어석 순서] }
  const nextK = {}; // 날짜 → { vip, gen } 다음에 팔 차례
  const soldN = {}; // 날짜 → 지금까지 팔린 수
  for (const d of DATE_IDS) {
    const rr = r.fork(`order:${d}`);
    const key = new Float64Array(N);
    for (let i = 0; i < N; i++) key[i] = SEATS[i].want ** (P.wantPow || 1) + rr.normal(0, P.pickNoise);
    // 외톨이 자리(world.linger): 구역 조각마다 몇 자리는 맨 끝까지 남아요(혼자 떨어진 자리는 잘 안 팔려요). 자기들끼리는 아무 순서 → 끝까지 여러 구역에 흩어져 남아요
    const lone = new Uint8Array(N);
    const loneKey = new Float64Array(N);
    const LG = P.world && P.world.linger;
    if (LG) {
      const rl = r.fork(`lone:${d}`);
      for (const z of ZONES) {
        // 명당 구역(구역 가운데 시야 0.9 이상 — 맨 앞 F1·F2)엔 외톨이 자리가 없어요. 다른 구역은 그 구역 안에서 시야가 나쁜 쪽 40% 에서만 골라요
        // (12-05 검수: "붙는 판에서 맨 앞 VIP 빈자리가 들어간 뒤 2~3분이나 남아 있어요")
        const byWant = Array.from({ length: z.count }, (_, k) => z.first + k).sort((a, b) => SEATS[a].want - SEATS[b].want);
        if (SEATS[byWant[Math.floor((byWant.length - 1) / 2)]].want >= (P.world.primeWant ?? 0.9)) continue;
        const LS = P.world.lingerShare; // 구역 크기의 이만큼이 끝까지 남아요(없으면 linger 개수) — 끝물에 구역마다 띄엄띄엄 남게
        const pool = byWant.slice(0, Math.max(1, Math.ceil(byWant.length * (LS ? 0.6 : 0.4))));
        const want = LS ? Math.max(1, Math.round(z.count * (LS[0] + rl.next() * (LS[1] - LS[0])))) : LG[0] + Math.floor(rl.next() * (LG[1] - LG[0] + 1));
        const k = Math.min(Math.floor(z.count / 3), pool.length, want);
        for (let n = 0; n < k; ) {
          const i = pool[Math.floor(rl.next() * pool.length)];
          if (lone[i]) continue;
          lone[i] = 1;
          loneKey[i] = rl.next();
          n++;
        }
      }
    }
    const all = Uint32Array.from({ length: N }, (_, i) => i).sort((a, b) => lone[a] - lone[b] || (lone[a] ? loneKey[a] - loneKey[b] : key[b] - key[a]));
    order[d] = { key, vip: all.filter((i) => IS_VIP[i] === 1), gen: all.filter((i) => IS_VIP[i] !== 1 && IS_WHEEL[i] !== 1) };
    sellOrder[d] = { vip: order[d].vip, gen: order[d].gen };
    loneN[d] = { vip: order[d].vip.filter((i) => lone[i]).length, gen: order[d].gen.filter((i) => lone[i]).length }; // 끝까지 남는 자리 수(순서 맨 끝)
    nextK[d] = { vip: 0, gen: 0 };
    soldN[d] = WHEEL_N; // 휠체어석은 처음부터 팔린 자리(앱 판매 없음)
    book[d] = newBook(d);
    for (let i = 0; i < N; i++) if (IS_WHEEL[i] === 1) book[d].first[i] = -Infinity; // 휠체어석: 처음부터 팔린 자리(앱 판매 없음)
    fullAt[d] = Infinity;
    fullDirty[d] = true;
  }
  // 그 날짜에서 다음에 팔릴 자리. aimVip: true(VIP 를 노림)·false(가격 때문에 일반석을 노림)·null(등급 상관없이 가장 좋은 자리).
  // 노리던 등급이 다 팔리면 다른 등급으로 가요.
  const takeNext = (d, aimVip) => {
    const o = order[d];
    const k = nextK[d];
    const hasV = k.vip < o.vip.length;
    const hasG = k.gen < o.gen.length;
    let vip;
    if (!hasV) vip = false;
    else if (!hasG) vip = true;
    else if (aimVip === null) vip = o.key[o.vip[k.vip]] >= o.key[o.gen[k.gen]];
    else vip = aimVip;
    return vip ? o.vip[k.vip++] : o.gen[k.gen++];
  };
  // 사는 사람들: 앞 순번부터. 다 팔리고도 남을 만큼(들어가는 중인 사람 몫까지) 만들어요.
  const need = N * DATE_IDS.length;
  const total = Math.round(P.users * P.buyRate);
  const count = Math.min(total, need + Math.round(P.buyRate * P.drainPerSec * 150));
  const rb = r.fork('buyers');
  const times = new Float64Array(count);
  for (let j = 0; j < count; j++) {
    const rank = (j + rb.next()) / P.buyRate; // 이 사람 앞에 선 사람 수
    times[j] = entrySec(rank) + shopSec(rb);
  }
  times.sort();
  const rd = r.fork('dates');
  const rg = r.fork('aim'); // 노리는 등급(날짜 고르기와 따로 뽑아서 매진 시각·예매율은 그대로예요)
  for (let j = 0; j < count; j++) {
    const sec = times[j];
    if (!Number.isFinite(sec)) break;
    let wsum = 0;
    for (const d of DATE_IDS) if (soldN[d] < N) wsum += DATE_WEIGHT[d] ?? 1 / 3;
    if (wsum <= 0) break; // 3일 모두 매진
    let x = rd.next() * wsum;
    let pick = null;
    for (const d of DATE_IDS) {
      if (soldN[d] >= N) continue;
      pick = d;
      x -= DATE_WEIGHT[d] ?? 1 / 3;
      if (x < 0) break;
    }
    const i = takeNext(pick, P.vipShare == null ? null : rg.next() < P.vipShare);
    soldN[pick]++;
    const at = openAt + sec * 1000 + rd.range(-300, 300);
    book[pick].first[i] = at;
  }
  // 풀린 표: 그 사람이 결제를 못 끝내서 다시 풀렸다가 몇 초 뒤 다시 팔려요(가끔 한두 자리씩)
  // 점유 해제 물결: 좌석 선택 제한 8분을 넘긴 사람들 자리가 오픈 8~9분 뒤 한꺼번에 조금 풀려요
  const rr = r.fork('release');
  const waveAt = openAt + rr.range(485, 525) * 1000;
  for (const d of DATE_IDS) {
    const b = book[d];
    for (let i = 0; i < N; i++) {
      if (!Number.isFinite(b.first[i])) continue;
      const x = rr.next();
      if (x < P.releaseShare) {
        b.rel[i] = b.first[i] + rr.range(60, 420) * 1000;
        b.back[i] = b.rel[i] + resellMs(SEATS[i].want, rr);
      } else if (x < P.releaseShare + (P.waveShare || 0) && b.first[i] < waveAt - 20000) {
        b.rel[i] = waveAt + rr.range(0, 25) * 1000;
        b.back[i] = b.rel[i] + resellMs(SEATS[i].want, rr) * 0.85;
      }
    }
    saleTimes[d] = Float64Array.from(b.first.filter(Number.isFinite)).sort();
  }
}

/** 끝까지 갈 수 있는 가장 뒤 순번(대기열이 끝내 들여보내는 사람 수 − 1, 접속자 수의 99.5% 안).
 *  순번이 이보다 뒤면 대기열이 영영 안 끝나요 → 순번을 만드는 곳(joinQueue·joinEnd·pushBack)과 queueAt 이 모두 이 안으로 묶어요. */
function rankMax() {
  const reach = Math.floor(procAt[procAt.length - 1]) - 1;
  return Math.max(0, Math.min(Math.round((P.users + (P.lateUsers || 0)) * 0.995), reach));
}

/** 순번 바로잡기: 숫자가 아니거나 범위를 넘으면 끝까지 갈 수 있는 순번 안으로. */
function fitRank(rank) {
  const r = Math.round(Number(rank));
  return Number.isFinite(r) ? Math.max(0, Math.min(rankMax(), r)) : rankMax();
}

/** t 때 팔렸나(내 것인지는 안 봐요). */
function soldNow(b, i, t) {
  if (!(t >= b.first[i])) return false;
  return !(t >= b.rel[i] && t < b.back[i]);
}

/** t 때 비어 있는 자리가 (다른 사람에게) 팔리는 다음 시각. 이미 팔렸으면 -Infinity. */
function nextSale(b, i, t) {
  if (t < b.first[i]) return b.first[i];
  if (t >= b.rel[i] && t < b.back[i]) return b.back[i];
  return -Infinity;
}

/** 내가 판을 바꾼 일(누른 자리가 팔림 · 잡은 자리를 놓음)을 적어 둬요 — 새로고침 때 restoreGate 가 같은 차례로 다시 해요.
 *  [그때까지 시간표를 짠 횟수(worlds 길이), 't' | 'r', 날짜, 좌석 번호, 시각, (놓은 자리가 다시 팔리는 시각)] */
function logAct(a) {
  acts.push([worlds.length, ...a]);
}

/** at 때 그 자리를 누가(나든 남이든) 가져갔다고 적어요. */
function takeAt(b, i, at) {
  if (at < b.first[i]) {
    b.first[i] = at;
    if (b.rel[i] <= at) b.rel[i] = b.back[i] = Infinity;
    fullDirty[b.id] = true; // 다 팔리는 시각이 당겨졌을 수 있어요
    logAct(['t', b.id, i, at]);
  } else if (at >= b.rel[i] && at < b.back[i]) {
    b.back[i] = at;
    logAct(['t', b.id, i, at]);
  }
}

/** 좌석을 누르거나 잡아서 그 자리가 나갔어요(takeAt). 그게 그 날짜 일반석(휠체어석 포함) 마지막 빈자리였으면
 *  남은 VIP 도 같이 나가요 — 일반석만 다 팔리고 VIP 가 남는 순간이 없게(12-04 밤 사용자: "vip는 엄청많이 남았는데 일반석만 다팔리는 이상한경우"). */
function takeSeat(b, i, at) {
  takeAt(b, i, at);
  if (IS_VIP[i] === 1) return;
  for (let k = 0; k < N; k++) if (IS_VIP[k] !== 1 && !soldNow(b, k, at)) return;
  for (let k = 0; k < N; k++) if (IS_VIP[k] === 1 && !(b.first[k] <= at + 1)) takeAt(b, k, at + 1);
}

/** 잡았던 자리를 rel 때 놓고, back 때 다시 팔려요(놓은 자리가 잠깐 비어요). */
function relAt(b, i, rel, back) {
  b.rel[i] = rel;
  b.back[i] = back;
  logAct(['r', b.id, i, rel, back]);
}

/** 적어 둔 일 하나를 다시 해요(restoreGate). 이상한 값은 건너뛰어요. */
function replayAct(a) {
  if (!Array.isArray(a)) return;
  const [, op, d, si, x, y] = a;
  if (op === 'v') {
    if (Number.isFinite(Number(x)) && viewedWorld !== worlds.length) {
      viewAt(Number(x));
      logAct(['v', '-', 0, Number(x)]);
    }
    return;
  }
  const b = book[d];
  const i = Number(si);
  if (!b || !Number.isInteger(i) || i < 0 || i >= N || !Number.isFinite(Number(x))) return;
  if (op === 't') takeAt(b, i, Number(x));
  else if (op === 'r' && Number.isFinite(Number(y))) relAt(b, i, Number(x), Number(y));
  else if (op === 'k' && b.first[i] < Number(x)) {
    b.first[i] = Number(x); // 10%로 잡은 자리를 지켜 준 것(keepFlat)
    logAct(['k', b.id, i, Number(x)]);
    fullDirty[b.id] = true;
  }
}

function countBetween(arr, a, z) {
  // a < x <= z 인 개수
  const ub = (v) => {
    let lo = 0;
    let hi = arr.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (arr[mid] <= v) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  };
  return Math.max(0, ub(z) - ub(a));
}

function heldIndex(dateId, seatId) {
  return held.findIndex((h) => h.dateId === dateId && h.seatId === seatId);
}

/** 좌석 등급 이름(winGate·winTable 표 이름) */
function gradeKey(i) {
  return IS_VIP[i] === 1 ? 'vip' : 'general';
}

/** 지금 내 반응으로 이번 판 자격을 다시 정해요(난수 gateU 는 그대로 — 반응이 늘면 자격은 줄기만 해요). */
function updateGate() {
  const G = P.winGate;
  // 12-07 사용자: "나는 지금까지 모두 잡을 수 있는 판이지만, 대기열 입장 순서에 따른 매진 순서가 존재하기에 그걸 아슬아슬하게 하고 싶었던 거야"
  //   → allWin: 숨은 뽑기('떨어지는 판') 없이 누구나 잡을 수 있어요. winGate 표는 '내가 들어갈 때 남은 자리 몫'으로만 써요(retime 의 rho).
  if (!G || !gateU || P.allWin) {
    elig = { vip: true, general: true };
    return;
  }
  const r = myReact / 1000;
  elig = { vip: gateU.vip * 100 < lerpTable(G.vip, r), general: gateU.general * 100 < lerpTable(G.general, r) };
}

/** 이번 판에 내가 눌러도 못 잡는 자리인가(winGate 자격 없는 등급 — 떨어지는 판). 지도엔 그대로 보이고, 누르면 늘 남이 먼저예요.
 *  대기열에 서기 전(joinQueue 전)엔 false. */
function doomed(i, dateId = null, t = null) {
  if (!doomedRaw(i)) return false;
  return !(dateId != null && t != null && luckyAt(dateId, i, t)); // 취소표 운이 붙은 판은 옮긴 구역에서 풀린 동안 잡혀요
}

/** 그 자리의 등급이 이번 판에 떨어지는 등급인가(취소표 운은 안 봐요). */
function doomedRaw(i) {
  return !!P.winGate && gateU != null && !elig[gradeKey(i)];
}

/** 떨어지는 판인데도 t 때 그 자리를 잡을 수 있나 — '취소표 운'(cancel.luck — 12-07 밤 사용자: "보장 30% 말고 나머지에서는 취소표 구할 수 있게, 약 20% 확률로").
 *  다른 구역으로 처음 옮겼을 때 운이 붙은 판이면, 옮긴 그 구역에서 취소표가 풀려 있는 동안(until) 누르는 자리는 잡혀요.
 *  한 번 잡힌 자리는 [좌석선택완료]까지(LUCKY_KEEP_MS) 지켜 줘요. */
function luckyAt(dateId, i, t) {
  if (luckyKeep.get(`${dateId}:${i}`) >= t) return true;
  const z = cancelZone;
  return !!z && z.lucky && z.dateId === dateId && i >= z.first && i < z.first + z.count && t <= z.until;
}

/** 취소표 운으로 잡힌 자리를 [좌석선택완료]까지 지켜요(그 사이 남에게 팔리는 시각을 뒤로 미뤄요). */
function keepLucky(dateId, b, i, t) {
  const until = t + LUCKY_KEEP_MS;
  luckyKeep.set(`${dateId}:${i}`, until);
  if (b.first[i] > t && b.first[i] < until) b.first[i] = until; // 아직 안 팔린 자리
  else if (b.first[i] <= t && b.rel[i] <= t && b.back[i] > t && b.back[i] < until) relAt(b, i, b.rel[i], until); // 풀려 있는 취소표
  fullDirty[dateId] = true;
}

/** 누를 때 10%(grabFlat)로 잡은 자리를 [좌석선택완료]까지 지켜요(12-09 밤). 뒤에서 이미 팔린 자리(지도가 늦게 바뀐 칸)였으면
 *  t 부터 지켜 주는 끝까지 비워 둬요(그 사람 대신 내가 — 안 사면 끝에 다시 팔려요). 아직 안 팔린 자리는 keepLucky 처럼 팔리는 때를 뒤로 미뤄요. */
function keepFlat(dateId, b, i, t) {
  const until = t + LUCKY_KEEP_MS;
  if (soldNow(b, i, t)) relAt(b, i, t, until); // 적어 둬요('r')
  else if (b.first[i] > t && b.first[i] < until) {
    // 아직 안 팔린 자리: 팔리는 때를 지켜 주는 끝으로 미뤄요 — 새로고침 때 똑같이 되살리게 적어 둬요('k')
    b.first[i] = until;
    logAct(['k', b.id, i, until]);
  } else if (b.first[i] <= t && b.rel[i] <= t && b.back[i] > t && b.back[i] < until) relAt(b, i, b.rel[i], until); // 풀려 있는 취소표
  luckyKeep.set(`${dateId}:${i}`, until);
  fullDirty[dateId] = true;
}

/** 내 판의 판매 시간표를 새로 짜요(맨 위 '내 판의 판매 시간표'). t0: 지금(ms) · e: 내 차례가 오는 시각(ms).
 *  t0 까지 팔린 자리는 그대로 두고(예매율이 안 내려가요), 아직 안 팔린 자리만 팔리는 순서(sellOrder)대로 시각을 다시 줘요:
 *    · 앞쪽 자리들은 t0 ~ e 사이에 팔려요(모양 bulk — VIP 는 앞쪽에 몰리고 일반석은 뒤쪽에 몰려요).
 *    · 맨 뒤 '표 값(winGate) × 전체' 자리는 e 뒤에 팔려요 — 붙는 판이면 tailL 초(VIP 60 · 일반석 90) 안에, 떨어지는 판이면 좌석 화면을 본 뒤 tailU 초 안에.
 *  같은 씨앗·같은 차례(worlds 길이)·같은 값이면 늘 같은 결과예요(새로고침 때 똑같이 되살려요). */
function retime(t0, e) {
  const Wd = P.world;
  if (!Wd || (!P.winGate && !Wd.abs) || !gateU || !Number.isFinite(t0)) return;
  const k = worlds.length;
  const enter = Math.max(Number.isFinite(e) ? e : t0 + 36e5, t0); // 내 차례가 끝내 안 오면 한 시간 뒤로 쳐요
  worlds.push({ t0, e: enter, react: myReact });
  if (Wd.abs) {
    // 12-07 사용자: "모든 시간이 고려돼야 하는 거지 — 보안 키 입력 시간, 좌석 이동 시간 등" → 판매는 오픈 기준 고정 시계(absSchedule).
    // 내가 언제 들어가든 시간표는 그대로예요(처음 한 번만 짜요) — 대기열 순서 · 보안문자 · 구역 이동 · 좌석 고르기 시간이 모두 매진과의 경주예요.
    if (k === 0) absSchedule(t0);
    return;
  }
  for (const d of DATE_IDS) {
    const b = book[d];
    let genLast = -Infinity; // 그 날짜 일반석(휠체어석 포함)이 다 팔리는 시각 — VIP 는 이보다 먼저 다 팔려요
    // 날짜 인기 몫 × 판마다 ±10%(두 등급이 같이 써서 VIP 몫이 일반석 몫을 넘지 않아요) — 세 날짜 · 여러 판 평균은 확률 그대로예요
    const share = (DATE_LEFT[d] ?? 1) * (0.9 + 0.2 * createRng(`${seed}:keep:${k}:${d}`).next());
    for (const g of ['gen', 'vip']) {
      const key = g === 'vip' ? 'vip' : 'general';
      const seq = sellOrder[d][g];
      const rr = createRng(`${seed}:world:${k}:${d}:${g}`);
      const un = []; // 아직 안 팔린 자리(팔리는 순서대로)
      for (let x = 0; x < seq.length; x++) if (!(b.first[seq[x]] <= t0)) un.push(seq[x]);
      const rho = clamp01(lerpTable(P.winGate[key], myReact / 1000) / 100);
      const keep = Math.min(un.length, Math.round(rho * share * seq.length)); // 내가 들어갈 때 남아 있을 자리 수(세 날짜 평균 = 확률)
      const m = un.length - keep;
      // 아직 하나도 안 팔렸으면(오픈 직후) 오픈 startMs(10초) 전엔 아무도 못 사요 — 12-07 사용자: "시작하자마자 예매율 올라가는 거 말이 안 돼, 사람들도 과정이 있는데"
      // (맨 앞 사람도 대기열 → 날짜 → 보안문자 → 좌석을 거쳐야 해요). 내가 그보다 일찍 들어가면 '들어가기 전 몫'은 들어간 뒤 몇 초(minPreMs)에 걸쳐 팔려요.
      const fresh = un.length === seq.length;
      const start = fresh ? Math.max(t0, openAt + (Wd.startMs ?? 10000)) : t0;
      const preEnd = fresh ? Math.max(enter, start + (Wd.minPreMs ?? 4000)) : enter;
      const shape = 1 / (Wd.bulk[key] || 1);
      for (let j = 0; j < m; j++) {
        const i = un[j];
        b.first[i] = Math.max(t0 + 1, start + (preEnd - start) * ((j + rr.next()) / m) ** shape);
        b.rel[i] = b.back[i] = Infinity;
      }
      // 들어간 뒤엔 붙는 판 · 떨어지는 판 모두 천천히(tailL) — 좌석 화면에 닿을 때 남은 자리가 판을 가리지 않고 확률 근처예요.
      // 떨어지는 판은 좌석 화면을 처음 볼 때(seatView → viewAt)부터 빨리(tailU) 빠져요.
      // tailL: 숫자(초) 또는 [[반응초, 초], …] — 12-07 "대기열 입장 순서에 따른 매진 순서를 아슬아슬하게": 늦게 들어갈수록 매진까지 남은 시간도 짧아요
      const tl = Wd.tailL[key];
      const span = (Array.isArray(tl) ? lerpTable(tl, myReact / 1000) : tl) * 1000;
      const q = 1 / Wd.qL;
      for (let j = 0; j < keep; j++) {
        const i = un[m + j];
        b.first[i] = enter + 1 + span * (1 - (1 - (j + rr.next()) / keep) ** q);
        b.rel[i] = b.back[i] = Infinity;
      }
      if (g === 'gen') {
        for (let x = 0; x < seq.length; x++) if (b.first[seq[x]] > genLast) genLast = b.first[seq[x]];
      } else {
        // 다시 줄 서기를 여러 번 해서 꼬리가 새로 시작돼도 VIP 마지막 자리가 일반석 마지막 자리보다 늦게 팔리지 않게(12-04 밤 검토)
        for (const i of un) if (b.first[i] >= genLast) b.first[i] = Math.max(t0 + 1, genLast - 1);
      }
    }
    fullDirty[d] = true;
    saleTimes[d] = Float64Array.from(b.first.filter(Number.isFinite)).sort();
  }
}

/** 오픈 기준 고정 판매 시간표(PARAMS.world.abs — 12-07). 오픈 startMs(12-10 밤부터 3초 — 그 전 10초: 사용자 "초반 10초는 안 오르게") 뒤부터 팔리기 시작해서
 *  VIP 는 endSec.vip(32~42초), 일반석은 endSec.general(43~52초 — 12-07 밤 사용자: 실제 기록에 맞춰 "전체 10판 중 2.9판"을 고름. 저녁엔 50~60 · 66~80초) 안에 다 팔려요(판마다 · 날짜 인기마다 조금씩 달라요 — 인기 날짜가 먼저).
 *  팔리는 몫은 (지난 시간 / 전체)^pow — 처음엔 천천히(사람들도 날짜 · 보안문자 · 좌석을 거쳐야 해요), 갈수록 빨리. 좋은 자리부터(sellOrder).
 *  VIP 는 늘 일반석보다 먼저 다 팔려요. 내 입장 시각과 상관없어요. */
function absSchedule(t0) {
  const W = P.world;
  const A = W.abs;
  // 오픈 기준 — 내가 늦게 서도 판매는 오픈 startMs 뒤부터 이미 흘러가고 있어요(12-10 밤부터 3초 — 그 전 10초).
  //   바로가기(?screen=) 판은 예전 그대로 10초 뒤부터(느린 연습 시간표 — 난이도를 당겨도 화면 시험이 안 흔들리게)
  const S = openAt + (absEnd ? 10000 : (W.startMs ?? 10000));
  for (const d of DATE_IDS) {
    const b = book[d];
    const rd = createRng(`${seed}:abs:${d}`);
    // 인기 날짜일수록 작아요 → 더 빨리 매진. dateGap = 날짜 사이 간격을 싣는 정도(없으면 전부 = 19 · 21일 0.93 · 20일 1.15) —
    //   12-08 저녁: 덜 인기 있는 20일만 고르면 다른 날의 1.7배 잡혀서(계산 3.8판 ↔ 2.1판) 간격을 절반으로 줄였어요(0.5 = 0.96 · 1.07).
    const pop = 1 + ((DATE_LEFT[d] ?? 1) - 1) * (A.dateGap ?? 1);
    const E = absEnd || A.endSec; // 바로가기(?screen=) 판은 느린 연습 시간표(app.js DIRECT_END) — 난이도를 바꿔도 화면 시험이 안 흔들리게
    // 매진 시각: 열기가 있으면 범위 안에서 열기를 따라가요(뜨거운 판은 매진도 일러요) + 1초 안팎 흔들림. 없으면(바로가기) 범위 안 아무 값.
    const hotEnd = !absEnd && A.heat ? clamp01(heatU) : null;
    const endOf = (lo, hi) => (hotEnd == null ? rd.range(lo, hi) : hi - (hi - lo) * hotEnd + rd.range(-1, 1));
    const endGen = openAt + 1000 * endOf(E.general[0], E.general[1]);
    const endVip = openAt + 1000 * endOf(E.vip[0], E.vip[1]);
    const T = { general: S + (endGen - S) * pop, vip: Math.min(S + (endVip - S) * pop, S + (endGen - S) * pop - 4000) };
    // 처음 화면 밖(오른쪽) 구역은 남들도 옆으로 밀어야 보여서 그만큼 늦게 팔려요(world.dragMs — 구역마다 한 값)
    const dragLag = new Map();
    if (Array.isArray(W.dragMs)) for (const z of ZONES) if (DRAG_ZONE.has(z.id)) dragLag.set(z.id, createRng(`${seed}:abs:drag:${z.id}`).range(W.dragMs[0], W.dragMs[1])); // 날짜가 달라도 같은 구역은 같은 값
    for (const g of ['gen', 'vip']) {
      const key = g === 'vip' ? 'vip' : 'general';
      const seq = sellOrder[d][g];
      const n = seq.length; // 모든 자리를 오픈 기준 시계로(내가 서기 전에 팔린 자리도 같은 시계 — 늦게 서면 그만큼 이미 팔려 있어요)
      const inv = 1 / (A.pow[key] || 1);
      // 판의 열기(heat): knee 까지 share 가 나가고, 남은 몇 자리가 매진 시각까지 고르게 나가요. 열기는 판마다 하나(heatU — init 때 씨앗으로 뽑아요).
      const H = absEnd ? null : A.heat || null; // 바로가기(?screen=) 판은 열기 없이 느린 연습 시간표 그대로(화면 시험이 안 흔들리게)
      const rq = createRng(`${seed}:abs:${d}:${g}:heat`);
      // 몰려서 나가는 몫: 끝까지 남는 자리(lingerShare — 순서 맨 끝)를 뺀 나머지. 그 자리들이 knee 뒤의 꼬리예요(구역마다 띄엄띄엄).
      const lone = (loneN[d] && loneN[d][g]) || 0;
      const share = !H ? 1 : lone > 0 && lone < n ? 1 - lone / n : rq.range(H.share[0], H.share[1]);
      const hot = clamp01(heatU); // 0 = 느긋한 판(늦게 꺾임) · 1 = 뜨거운 판(일찍 꺾임) — 씨앗으로만 정해요(내가 언제 누르든 같은 판)
      const kneeSec = H ? H.knee[key][1] + (H.knee[key][0] - H.knee[key][1]) * hot : 0;
      const knee = H ? Math.max(S + 3000, Math.min(S + (openAt + kneeSec * 1000 - S) * pop, T[key] - 8000)) : 0;
      const rr = createRng(`${seed}:abs:${d}:${g}`);
      for (let j = 0; j < n; j++) {
        const i = seq[j];
        const u = (j + rr.next()) / n;
        if (!H) b.first[i] = S + (T[key] - S) * u ** inv;
        else if (u < share) b.first[i] = S + (knee - S) * (u / share) ** inv; // 몰려서 나가는 몫
        // 남은 자리(끝물)가 빠지는 모양 — abs.tailPow: 1보다 크면 처음엔 빨리 · 끝으로 갈수록 천천히(12-08 값 1.6),
        //   1보다 작으면 처음엔 천천히 · 매진이 가까울수록 빨리(12-10 밤 — 늦게 들어온 사람도 구역마다 1할쯤 보이다가 막판에 훅 없어지게)
        else b.first[i] = knee + (T[key] - knee) * ((u - share) / (1 - share)) ** (A.tailPow ?? 1.6);
        if (dragLag.size) b.first[i] += dragLag.get(SEATS[i].zone) || 0; // 오른쪽 구역: 끄는 시간만큼 늦게
        b.rel[i] = b.back[i] = Infinity;
      }
    }
    fullDirty[d] = true;
    saleTimes[d] = Float64Array.from(b.first.filter(Number.isFinite)).sort();
  }
}

/** 좌석 화면을 처음 본 때(t)부터, 떨어지는 판의 등급은 남은 자리가 tailU 초 안에 빠르게 다 팔려요(처음에 확 빠지고 외톨이 자리 몇 개가 끝까지).
 *  붙는 판의 등급은 그대로예요. 팔리는 시각은 당기기만 해요(늦추지 않아요 — 예매율이 안 내려가요). VIP 는 일반석보다 먼저 다 팔려요. */
function viewAt(t) {
  const Wd = P.world;
  viewedWorld = worlds.length;
  if (!Wd) return;
  for (const d of DATE_IDS) {
    const b = book[d];
    let genLast = -Infinity;
    for (const g of ['gen', 'vip']) {
      const key = g === 'vip' ? 'vip' : 'general';
      const seq = sellOrder[d][g];
      if (!doomedKey(key)) {
        if (g === 'gen') for (const i of seq) if (b.first[i] > genLast) genLast = b.first[i];
        continue;
      }
      const left = [];
      for (const i of seq) if (b.first[i] > t) left.push(i);
      const n = left.length;
      const rr = createRng(`${seed}:view:${worlds.length}:${d}:${g}`);
      const span = Wd.tailU[key] * 1000;
      const q = 1 / Wd.qU;
      for (let j = 0; j < n; j++) {
        const i = left[j];
        const at = t + 1 + span * (1 - (1 - (j + rr.next()) / n) ** q);
        if (at < b.first[i]) b.first[i] = at;
      }
      if (g === 'gen') {
        for (const i of seq) if (b.first[i] > genLast) genLast = b.first[i];
      } else {
        for (const i of left) if (b.first[i] >= genLast) b.first[i] = Math.max(t + 1, genLast - 1);
      }
    }
    fullDirty[d] = true;
    saleTimes[d] = Float64Array.from(b.first.filter(Number.isFinite)).sort();
  }
}

/** 그 등급이 이번 판에 떨어지는 판인가(winGate). 대기열에 서기 전엔 false. */
function doomedKey(key) {
  return !!P.winGate && gateU != null && !elig[key];
}

function freeCount(dateId, from, to, t) {
  const b = book[dateId];
  let n = 0;
  for (let i = from; i < to; i++) if (!soldNow(b, i, t)) n++;
  return n;
}

/** 같은 좌석을 노리는 다른 사람들 세기(1초에 뺏길 세기). 판매가 한창일수록, 남은 자리가 적을수록, 좋은 자리일수록 커요.
 *  자리 몫(rushBase + rushGain × want²): 같은 순간 들어온 사람들이 남은 명당으로 몰려요 — 명당은 훨씬 세고 나쁜 자리는 약해요.
 *  몰림(rushFocus): 그 순간 고르는 사람 가운데 이만큼은 '지금 남은 자리 중 가장 좋은 몇 자리'로 곧장 가요(자리 몫의 6제곱 비율).
 *  그래서 명당이 한두 자리만 남았거나 풀리면 거의 바로 뺏기고, 나쁜 자리만 남았을 땐 고르게 나뉘어요. */
function hazard(dateId, i, t) {
  const b = book[dateId];
  const rate = countBetween(saleTimes[dateId], t - 5000, t + 5000) / 10; // 1초에 팔리는 자리 수
  const pull = (w) => (P.rushBase ?? 0.4) + (P.rushGain ?? 1) * w * w;
  let left = 0;
  let focusSum = 0;
  for (let k = 0; k < N; k++) {
    if (soldNow(b, k, t)) continue;
    left++;
    focusSum += pull(SEATS[k].want) ** 6;
  }
  left = Math.max(1, left);
  const crowd = 4; // 같은 (늦은) 지도를 보는 사람들
  const w = SEATS[i].want;
  const focus = P.rushFocus || 0;
  const mine = pull(w);
  const share = (1 - focus) * (mine / left) + (focusSum > 0 ? focus * (mine ** 6 / focusSum) : 0);
  return P.grabRisk * crowd * rate * share * (IS_VIP[i] === 1 ? (P.vipRisk ?? 1) : 1);
}

/** 서버 운(ms): luckClean 확률로 0~50ms, 아니면 로그정규(중앙값 luckMedMs, 퍼짐 luckSigma) — 5초에서 끊어요. */
function drawLuck(r) {
  if (P.luckClean == null) return 0; // 운 없음(지옥 기본 — 12-04: 반응이 0.01초 단위로 갈리게)
  const clean = P.luckClean;
  if (r.next() < clean) return Math.round(r.range(0, 50));
  const med = P.luckMedMs ?? 400;
  const sig = P.luckSigma ?? 0.8;
  return Math.round(Math.min(5000, med * Math.exp(sig * r.normal(0, 1))));
}

/** 아직 빈 자리를 누르고 lag 동안 기다리는 사이 다른 사람이 채 갈 확률(0~1). 상태는 안 바꿔요. */
function grabOdds(dateId, i, tapAt, lag) {
  return 1 - Math.exp(-hazard(dateId, i, tapAt) * (lag / 1000 + 0.15));
}

/** 표 [[x, y], …](x 오름차순)에서 x 의 y(사이는 곧게, 밖은 끝 값). */
function lerpTable(tab, x) {
  if (!Array.isArray(tab) || !tab.length) return 0;
  if (x <= tab[0][0]) return tab[0][1];
  for (let k = 1; k < tab.length; k++) {
    const [x1, y1] = tab[k];
    if (x <= x1) {
      const [x0, y0] = tab[k - 1];
      return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0 || 1);
    }
  }
  return tab[tab.length - 1][1];
}

/** 구역 화면에 처음 들어갔을 때 안 보이는(옆으로 밀어야 보이는) 구역들 — 그만큼 늦게 팔려요(world.dragMs) */
const DRAG_ZONE = new Set(ZONES.filter((z) => z.grade !== 'wheel' && needsDrag(z.id)).map((z) => z.id));

/** 좌석 화면 하나가 보여 주는 구역 조각들(hall.mapPieces — 12-10 진짜 좌석 자료부터는 구역 한 칸 = 좌석 화면 하나) · 조각 id → 조각들 */
const GROUP_PIECES = new Map();
for (const z of ZONES) if (z.grade !== 'wheel') GROUP_PIECES.set(z.id, mapPieces(z.id));

/** 좌석 한 번 누를 때 잡힐 확률(grabByLeft 표 — 그 구역에 보이는 자리 몫별 · grabByWant 로 좋은 자리일수록 조금 낮게, 없으면 winTable 식). 없으면 null. */
function winChance(i, dateId = null, t = null) {
  // 12-09 사용자 "이선좌는 별도의 확률": 있으면 어느 구역 · 어느 자리든 한 번 누를 때 이 확률(%)로 잡혀요
  if (Number.isFinite(P.grabFlat)) return Math.min(0.95, Math.max(0, P.grabFlat / 100));
  if (Array.isArray(P.grabByLeft) && P.grabByLeft.length && dateId != null && t != null && book[dateId]) {
    // 좌석 지도에 보이는 대로: 그 구역(같은 이름 조각들)에 빈자리가 넉넉하면 잘 잡히고, 몇 칸 안 남았으면 사람들이 그 칸에 몰려 대부분 이선좌예요.
    let left = 0;
    let all = 0;
    for (const z of GROUP_PIECES.get(SEATS[i].zone) || []) {
      left += freeCount(dateId, z.first, z.first + z.count, t);
      all += z.count;
    }
    const base = lerpTable(P.grabByLeft, all ? left / all : 0) / 100;
    const q = Array.isArray(P.grabByWant) ? lerpTable(P.grabByWant, SEATS[i].want) / 45 : 1; // 좋은 자리일수록 조금 더 어려워요
    return Math.min(0.95, Math.max(0, base * q));
  }
  if (Array.isArray(P.grabByWant)) return Math.min(0.999, Math.max(0, lerpTable(P.grabByWant, SEATS[i].want) / 100));
  const W = P.winTable;
  if (!W) return null;
  const grade = IS_VIP[i] === 1 ? 'vip' : 'general';
  const target = Math.min(0.999, Math.max(0, lerpTable(W[grade], myReact / 1000) / 100));
  const k = P.winTaps && P.winTaps[grade];
  const taps = Math.max(0.05, Array.isArray(k) ? lerpTable(k, myReact / 1000) : Number(k) || 8); // 숫자 하나 또는 [[반응초, 횟수], …]
  return 1 - (1 - target) ** (1 / taps);
}

/** 한 좌석 판정. 뺏기면 그 좌석을 판 것으로 적어요(이후에도 계속 팔린 자리).
 *  stage 'tap'(좌석 누름) | 'grab'([좌석선택완료]) — winTable 식이 있으면 이선좌는 'tap' 에서만 뽑아요. */
function judge(dateId, i, tapAt, lag, stage = 'tap') {
  const b = book[dateId];
  const decideAt = tapAt + lag;
  // 둘러보기(sim.lookAround): 판매가 멈춰 있어요 — 팔린 자리는 이선좌, 빈자리는 늘 잡혀요
  if (lookOn) return soldNow(b, i, tapAt) ? { ok: false, reason: 'sold', soldAt: b.first[i] } : { ok: true, reason: 'ok', soldAt: Infinity };
  // 12-09 밤 사용자 "그냥 좌석 누르면 10% 확률로 잡히도록 해줘"(실제로는 7.4%였어요 — 지도가 몇 초 늦게 바뀌어 연두 칸의 4분의 1이 뒤에서 이미 팔린 자리라
  //   누르면 늘 이선좌였어요). → 연두로 보여서 누른 자리는 뒤에서 팔렸든 아니든 grabFlat%(10%)로 잡혀요. 잡히면 그 사람 대신 내가 — [좌석선택완료]까지(20초)
  //   내 몫으로 비워 둬요(keepFlat). 못 잡으면 그 자리는 팔린 자리예요(이선좌). [좌석선택완료](stage 'grab')는 아래 보통 길(그사이 팔렸나만 봐요).
  if (stage === 'tap' && Number.isFinite(P.grabFlat) && !doomedRaw(i)) {
    if (luckyKeep.get(`${dateId}:${i}`) >= tapAt) return { ok: true, reason: 'ok', soldAt: nextSale(b, i, tapAt) }; // 이미 내 몫으로 지키는 자리
    const p = Math.min(0.95, Math.max(0, P.grabFlat / 100));
    if (grabRng.next() < p) {
      keepFlat(dateId, b, i, tapAt);
      return { ok: true, reason: 'ok', soldAt: nextSale(b, i, tapAt) };
    }
    if (soldNow(b, i, tapAt)) return { ok: false, reason: 'sold', soldAt: b.first[i] };
    const at = tapAt + grabRng.next() * Math.max(lag, 1);
    takeSeat(b, i, at);
    return { ok: false, reason: 'taken', soldAt: at };
  }
  if (soldNow(b, i, tapAt)) return { ok: false, reason: 'sold', soldAt: b.first[i] };
  const nxt = nextSale(b, i, tapAt);
  if (nxt <= decideAt) {
    return { ok: false, reason: 'taken', soldAt: nxt };
  }
  if (doomedRaw(i)) {
    if (luckyAt(dateId, i, tapAt)) {
      // 떨어지는 판인데 취소표 운이 붙은 판: 옮긴 구역에서 풀려 있는 동안 누른 자리는 잡혀요. [좌석선택완료]까지 지켜요.
      keepLucky(dateId, b, i, tapAt);
      return { ok: true, reason: 'ok', soldAt: nextSale(b, i, tapAt) };
    }
    // (시험용 손잡이 doom.win — 0 이면 꺼짐) 떨어지는 판에서도 누를 때마다 이 확률로 잡혀요. 잡히면 [좌석선택완료]까지 지켜요.
    const dw = P.doom ? Number(P.doom.win) || 0 : 0;
    if (dw > 0 && stage === 'tap' && grabRng.next() < dw) {
      keepLucky(dateId, b, i, tapAt);
      return { ok: true, reason: 'ok', soldAt: nextSale(b, i, tapAt) };
    }
    // 떨어지는 판의 등급: 누르면 늘 남이 먼저 잡아요(성공률 상한 — 몇 번을 눌러도 같아요, 운이 없으면 취소표도 마찬가지). 그 자리는 그때부터 팔린 자리예요.
    const at = tapAt + grabRng.next() * Math.max(lag, 1);
    takeSeat(b, i, at);
    return { ok: false, reason: 'taken', soldAt: at };
  }
  // 취소표는 풀려 있는 동안 cancel.grab 확률로(남들도 같이 노려요), 다른 자리는 남은 자리 수에 따라 잡혀요
  const cg = P.cancel && P.cancel.grab != null && cancelFree.has(`${dateId}:${i}`) ? Number(P.cancel.grab) : null;
  const pn = winChance(i, dateId, tapAt);
  const pWin = cg != null ? Math.max(cg, pn ?? 0) : pn; // 취소표: 넉넉한 구역에선 옆자리만큼, 모자랄 땐 cancel.grab
  if (pWin != null && stage === 'grab') return { ok: true, reason: 'ok', soldAt: nxt };
  const pLose = pWin != null ? 1 - pWin : grabOdds(dateId, i, tapAt, lag);
  if (grabRng.next() < pLose) {
    const at = tapAt + grabRng.next() * Math.max(lag, 1);
    takeSeat(b, i, at);
    return { ok: false, reason: 'taken', soldAt: at };
  }
  return { ok: true, reason: 'ok', soldAt: nxt };
}

function need() {
  if (!ready) throw new Error('sim.init() 을 먼저 불러야 해요');
}

/** t − before 부터 t + keepMs 까지 내내 비어 있는 자리인가(내가 잡은 자리는 빼요). */
function steadyFree(dateId, b, i, t, before, keepMs) {
  if (heldIndex(dateId, SEATS[i].id) >= 0) return false;
  // 풀려 있는 취소표 · 취소표 운으로 지켜지는 자리는 떠 있는 동안 '남은 자리'예요. 취소표는 10~14초만 떠서, keepMs(10초) 기준만 보면
  // 연두 칸이 보이는데도 0으로 세어 '매진되었습니다.'가 먼저 떴어요(12-08 검토).
  const ck = `${dateId}:${i}`;
  if (!soldNow(b, i, t) && ((cancelFree.has(ck) && b.back[i] > t) || luckyKeep.get(ck) >= t)) return true;
  const a = t - before;
  if (soldNow(b, i, a) || soldNow(b, i, t)) return false;
  // 그 사이에 팔렸다가 다시 풀린 자리도 빼요(사이에 한 번이라도 팔린 때가 있으면 안 돼요)
  if (b.first[i] <= t && !(b.rel[i] <= a && b.back[i] > t)) return false;
  const nxt = nextSale(b, i, t);
  return nxt === Infinity || nxt > t + keepMs;
}

function hold(dateId, seatId, decideAt) {
  for (const h of [...held]) if (h.dateId !== dateId || h.seatId !== seatId) sim.release(h.dateId, h.seatId, decideAt);
  takeSeat(book[dateId], seatIndex(seatId), decideAt); // 남은 자리에서 빠져요
  const holdUntil = deadline != null ? deadline : decideAt + P.holdSec * 1000;
  held = [{ dateId, seatId, at: decideAt, holdUntil }];
  return { ok: true, reason: 'ok', seats: [seatId], seatId, holdUntil };
}

export const sim = {
  /** 새 판 준비. diff: 'practice'|'real'|'hell', seed: 숫자, openAt: 오픈 시각(ms). */
  init({ diff: d = 'hell', seed: s = 1, openAt: o = Date.now(), endSec = null } = {}) {
    absEnd = endSec && endSec.vip && endSec.general ? endSec : null;
    diff = PARAMS[d] ? d : 'hell';
    P = PARAMS[diff];
    seed = s;
    openAt = o;
    const r = createRng(seed).fork('sim');
    batches = buildBatches(r.fork('queue'));
    procAt = Float64Array.from(batches, (b) => rawProcessed(b));
    book = {};
    saleTimes = {};
    fullAt = {};
    fullDirty = {};
    sellOrder = {};
    worlds = [];
    acts = [];
    viewedWorld = -1;
    cancelFree = new Set();
    cancelSeen = [];
    cancelDone = false;
    heatU = createRng(`${seed}:heat`).next();
    cancelZone = null;
    luckyKeep = new Map();
    held = [];
    myReact = 1000;
    gateU = null;
    elig = { vip: true, general: true };
    deadline = null;
    lookOn = false;
    buildSales(r.fork('sales'));
    grabRng = r.fork('grab');
    releaseRng = r.fork('release-mine');
    ready = true;
  },

  /** 좌석 화면에 구역을 열었어요(seat.js 가 그리기 전에 불러요). 12-07 사용자: "다른 곳 이동하다가 취소표 풀리는 케이스도 30% 정도".
   *  처음 연 구역이 아닌 새 구역으로 옮긴 거면 — 판마다 한 번 뽑아 cancel.chance 판에서(30% → 같은 날 "10판 중 10판" → 1, allWin 부터는 어느 판이든) —
   *  그 구역의 팔린 자리 1~2개가 지금 풀려요(지도에 바로 연두, windowSec 10~14초 뒤 다시 팔려요 — 12-07 밤 20~25초에서 줄임).
   *  보장 판에선 다른 자리처럼 경쟁해요(이선좌 가능). 떨어지는 판에선 cancel.luck(10판 중 2판)이 붙은 판만 이 구역에서 풀린 동안 누른 자리가 잡혀요.
   *  한 판에 한 번. 휠체어석 구역은 빼요. → 풀렸으면 { seats: [좌석 id], until: 다시 팔리는 시각 }, 아니면 null */
  enterZone(dateId, zoneId, t) {
    need();
    if (lookOn) return null; // 둘러보기: 취소표도 안 풀려요(멈춘 모습 그대로)
    const C = P.cancel;
    const key = `${dateId}:${zoneId}`;
    const fresh = !cancelSeen.includes(key);
    if (fresh) cancelSeen.push(key);
    if (!C || cancelDone || !fresh || cancelSeen.length < 2 || (!P.winGate && !(P.world && P.world.abs)) || gateU == null) return null;
    const z = zoneById(zoneId);
    const b = book[dateId];
    if (!z || !b || z.grade === 'wheel') return null; // allWin(12-07)부터는 어느 판이든 다른 구역으로 처음 옮기면 풀려요
    if (t >= fullOf(dateId)) return null; // 다 팔린 뒤엔 새로 안 풀어요(매진 창이 늦어지지 않게 — 기회도 안 써요)
    const rr = createRng(`${seed}:cancel:${key}`);
    if (!(createRng(`${seed}:cancel-roll`).next() < C.chance)) return null;
    const until = t + rr.range(C.windowSec[0], C.windowSec[1]) * 1000;
    // 떨어지는 판의 '취소표 운': 판마다 한 번 뽑아요(luck 0.2 — 10판 중 2판). 붙으면 이 구역에서 until 까지 누르는 자리는 잡혀요(judge · luckyAt).
    const lucky = createRng(`${seed}:cancel-luck`).next() < (Number(C.luck) || 0);
    cancelZone = { dateId, zoneId, first: z.first, count: z.count, until, lucky };
    const pool = [];
    for (let i = z.first; i < z.first + z.count; i++) if (soldNow(b, i, t) && heldIndex(dateId, SEATS[i].id) < 0) pool.push(i);
    if (!pool.length) return null; // 풀 자리가 없으면(아직 통째로 빈 구역) 기회를 안 써요 — 다음에 옮길 때 풀려요
    cancelDone = true; // 한 판에 한 번
    const n = Math.min(pool.length, Math.round(rr.range(C.seats[0], C.seats[1])));
    const seats = [];
    for (let k = 0; k < n; k++) {
      const j = Math.floor(rr.next() * pool.length);
      const i = pool.splice(j, 1)[0];
      relAt(b, i, t - 30000, until); // 30초 전부터 풀린 것으로(몇 초 늦은 지도에도 바로 보여요)
      cancelFree.add(`${dateId}:${i}`);
      seats.push(SEATS[i].id);
    }
    fullDirty[dateId] = true;
    return { seats, until };
  },

  /** 둘러보기(12-10 밤 사용자: "내가 안에 들어가서 화면 매진시간 상관없이 볼수있도록 페이지하나 띄워줘봐") — t 때 모습 그대로 판매를 멈춰요.
   *  아직 안 팔린 자리는 영영 안 팔리고(매진 창 · 취소표 없음), 빈자리를 누르면 늘 잡혀요. 기록이 안 남는 구경용 판(app.js ?look=1)에서만 불러요. */
  lookAround(t) {
    need();
    for (const d of DATE_IDS) {
      const b = book[d];
      for (let i = 0; i < N; i++) {
        if (b.first[i] > t) b.first[i] = Infinity;
        b.rel[i] = Infinity;
        b.back[i] = Infinity;
      }
      fullDirty[d] = true;
      saleTimes[d] = Float64Array.from(b.first.filter(Number.isFinite)).sort();
    }
    lookOn = true;
    return true;
  },

  /** (시험 · 확인용) 이번 판의 열기(0 = 느긋한 판 · 1 = 뜨거운 판) */
  get heat() {
    return heatU;
  },

  /** (시험 · 확인용) 이번 판에 취소표가 풀린 구역과 '취소표 운' → { dateId, zoneId, until, lucky } | null */
  get cancelInfo() {
    return cancelZone ? { dateId: cancelZone.dateId, zoneId: cancelZone.zoneId, until: cancelZone.until, lucky: cancelZone.lucky } : null;
  },

  /** 좌석 선택 제한(8분)이 끝나는 시각(ms). 잡은 자리의 holdUntil 이 이 시각이 돼요. null 이면 지워요. */
  setDeadline(t) {
    deadline = Number.isFinite(t) ? t : null;
    for (const x of held) x.holdUntil = deadline != null ? deadline : x.at + P.holdSec * 1000;
  },
  get deadline() {
    return deadline;
  },

  get diff() {
    return diff;
  },
  get seed() {
    return seed;
  },
  get openAt() {
    return openAt;
  },
  /** 지금 난이도 숫자(PARAMS 한 칸 복사본). */
  get params() {
    return { ...P };
  },
  get users() {
    return P.users;
  },
  /** 하루치 좌석 수. */
  get seatsPerDate() {
    return N;
  },

  // ── 접속·대기열 ──────────────────────────────────────────

  /** t 까지 [예매하기]를 누른 사람 수. */
  pressedBy(t) {
    return Math.round(arrivedAt((t - openAt) / 1000));
  },

  /** 오픈 뒤 t 까지 대기열을 빠져나간(예매 화면으로 들어간) 사람 수. */
  processedBy(t) {
    return Math.round(processedAt((t - openAt) / 1000));
  },

  /** 지금 접속해 있는 사람 수(흉내). 오픈 2분 전부터 점점 늘어요. */
  online(t) {
    if (t >= openAt) return P.users;
    const ramp = clamp01(1 - (openAt - t) / 120000);
    return Math.round(P.users * (0.35 + 0.65 * ramp));
  },

  /** 오픈보다 lateMs 늦게 누르면 내 앞에 선 사람 수(= 나보다 먼저 누른 사람 수). 같은 값이면 같은 답. */
  rankFor(lateMs) {
    const late = Math.max(0, Number(lateMs) || 0);
    const wiggle = 1 + (createRng(`${seed}:rank:${Math.round(Math.min(late, 1e9))}`).next() - 0.5) * 0.06;
    // 흔들림 때문에 순번이 접속자 수를 넘으면 대기열이 영영 안 끝나요 → 끝까지 갈 수 있는 순번 안으로
    // 1.5초 넘어서 누르면 그때까지 온 늦은 사람들 뒤에 서요(arrivedAt)
    return fitRank(arrivedAt(late / 1000) * wiggle);
  },

  /** 대기열에 들어가요. lateMs: 순번용 늦음(내 반응 + 버튼 늦게 열림 일부 + 통신), t: 들어간 시각(기본: 오픈 + lateMs).
   *  서버 운(luckMs)을 뽑아 늦음에 더해 순번을 정해요(위 '서버 운'). 같은 씨앗·같은 늦음·같은 시각이면 같은 운이에요.
   *  opts.reactMs: 내 반응(좌석 잡힐 확률 식 winTable 에 써요). 없으면 lateMs.
   *  돌려주는 표(ticket): { rank, lateMs, luckMs, joinedAt, ahead0, pushedBack } — session.ticket 에 넣고 queueAt 에 넘겨요. */
  joinQueue(lateMs, t, opts = {}) {
    need();
    const late = Math.max(0, Number(lateMs) || 0);
    // 뽑기는 한 판에 한 번뿐이에요 — 이미 줄을 섰던 판(또는 되살린 판)이면 맨 뒤로 줄 서기와 같아요(12-04 밤 검토: 다시 부르면 떨어진 판이 다시 붙었어요)
    if (gateU) return sim.joinEnd(Number.isFinite(t) ? t : openAt + Math.min(late, 36e5));
    myReact = Number.isFinite(opts.reactMs) ? Math.max(0, opts.reactMs) : late;
    const at = Number.isFinite(t) ? t : openAt + Math.min(late, 36e5);
    // 한 번만 뽑아 두 등급에 같이 써요 → VIP 가 되는 판은 일반석도 돼요(표에서 VIP 값 ≤ 일반석 값), 둘 중 하나라도 되는 판 = 일반석 값
    const u = createRng(`${seed}:gate:${Math.round(Math.min(late, 1e9))}:${Math.round(at % 1e9)}`).next();
    gateU = { vip: u, general: u };
    updateGate();
    const luckMs = drawLuck(createRng(`${seed}:luck:${Math.round(Math.min(late, 1e9))}:${Math.round(at % 1e9)}`));
    const rank = sim.rankFor(late + luckMs);
    const ahead0 = Math.max(0, Math.round(rank - processedAt((at - openAt) / 1000)));
    retime(at, entryMsOf(rank)); // 내 판의 판매 시간표
    return { rank, lateMs: late, luckMs, joinedAt: at, ahead0, pushedBack: 0 };
  },

  /** 이번 판 자격 상태(시험 · 되살리기용 — 12-05부터 앱은 새로고침하면 처음 화면이라 안 써요). 아직 대기열에 안 섰으면 null.
   *  worlds: 판매 시간표를 새로 짠 기록 — restoreGate 가 똑같이 다시 짜서 되살린 앞뒤 예매율이 같아요. */
  gateState() {
    return gateU ? { u: { vip: gateU.vip, general: gateU.general }, react: myReact, worlds: worlds.slice(0, WORLDS_MAX).map((w) => ({ ...w })), acts: acts.slice(-ACTS_MAX).map((a) => [...a]) } : null;
  },

  /** 저장해 둔 자격 상태를 되살려요(새로고침으로 sim.init 을 다시 한 뒤, joinEnd 전에). 12-04 검토: 안 하면 자격이 풀려 성공률이 76~100% 로 뛰어요.
   *  g 가 없으면(누른 판인데 옛 기록) 자격 없음으로 쳐요. g.worlds · g.acts 가 있으면 판매 시간표와 '내가 바꾼 일'(누른 자리 · 놓은 자리)을
   *  그때와 같은 차례로 다시 해요 → 새로고침 앞뒤 판 모습이 똑같아요(12-04 밤 검토: 눌러서 팔린 자리가 되살아나 예매율이 내려갔어요). */
  restoreGate(g) {
    need();
    const ok = g && g.u && Number.isFinite(Number(g.u.vip)) && Number.isFinite(Number(g.u.general));
    gateU = ok ? { vip: Number(g.u.vip), general: Number(g.u.general) } : { vip: 1, general: 1 };
    if (ok && Number.isFinite(Number(g.react))) myReact = Math.max(0, Number(g.react));
    if (ok) {
      const react = myReact;
      const W = Array.isArray(g.worlds) ? g.worlds.slice(0, WORLDS_MAX) : [];
      const A = Array.isArray(g.acts) ? g.acts.slice(-ACTS_MAX) : [];
      let ai = 0;
      // 시간표를 k 번째로 짜기 전에 있었던 일(적힌 k 가 지금 짠 횟수 이하)을 먼저 해요
      const upTo = (k) => {
        for (; ai < A.length && !(Number(Array.isArray(A[ai]) ? A[ai][0] : NaN) > k); ai++) replayAct(A[ai]);
      };
      for (const w of W) {
        if (!w || !Number.isFinite(Number(w.t0)) || !Number.isFinite(Number(w.e)) || !Number.isFinite(Number(w.react))) continue;
        upTo(worlds.length);
        myReact = Math.max(0, Number(w.react));
        updateGate();
        retime(Number(w.t0), Number(w.e));
      }
      upTo(Infinity);
      myReact = react;
    }
    updateGate();
  },

  /** 좌석 화면을 처음 봤어요(js/screens/seat.js 가 들어올 때 불러요). 떨어지는 판의 등급은 그때부터 남은 자리가 빨리 빠져요(viewAt).
   *  시간표마다 한 번만 하고(같은 시간표에서 두 번째부터는 그대로), 내 차례가 오기 전이면 안 해요. 했으면 true. */
  seatView(t) {
    need();
    const w = worlds[worlds.length - 1];
    if (!P.world || !w || !Number.isFinite(t) || t < w.e || viewedWorld === worlds.length) return false;
    viewAt(t);
    logAct(['v', '-', 0, t]);
    return true;
  },

  /** 이번 판에 그 등급을 잡을 수 있나(복사본) → { vip, general }. 대기열에 서기 전엔 둘 다 true. 시험·확인용이에요. */
  get eligibility() {
    return { ...elig };
  },

  /** 마지막으로 짠 판매 시간표(복사본) → { t0: 짠 때, e: 내 차례가 오는 시각, react: 그때 내 반응(ms) } | 아직 안 짰으면 null. 시험·확인용이에요. */
  get world() {
    const w = worlds[worlds.length - 1];
    return w ? { ...w } : null;
  },

  /** (시험·확인용) 이번 판의 열기를 u 로 정해요(0 = 가장 느긋한 판 — 자리가 넉넉 · 1 = 가장 뜨거운 판). 옛 뽑기 값(gateU)도 같이 바꿔요.
   *  고정 시계(world.abs)면 판매 시간표를 그 열기로 처음부터 다시 짜요 — 줄을 선 직후(오픈 10초 전)에만 써요:
   *  판 중간에 부르면 이미 팔린 자리 · 풀린 취소표까지 새 시간표로 바뀌어 예매율이 내려갈 수 있어요. 아직 줄을 안 섰으면 false. */
  forceLuck(u, t) {
    need();
    const w = worlds[worlds.length - 1];
    if (!gateU || !w || !Number.isFinite(t)) return false;
    const v = clamp01(Number(u) || 0);
    gateU = { vip: v, general: v };
    heatU = v; // 판의 열기도 같이(0 = 느긋한 판 · 1 = 뜨거운 판)
    updateGate();
    if (P.world && P.world.abs) absSchedule(t); // 판 종류(보장 · 빨리 팔리는 판)에 맞는 시간표로 다시
    else retime(t, w.e);
    return true;
  },

  /** 줄 맨 뒤로 들어가요(새로고침·뒤로 가기의 대가). t 까지 누른 사람이 모두 내 앞이에요. */
  joinEnd(t) {
    need();
    myReact = Math.max(myReact, t - openAt); // 맨 뒤로 들어가면 늦게 누른 것과 같아요
    updateGate();
    const rank = fitRank(sim.pressedBy(t));
    const ticket = { rank, lateMs: Math.max(0, t - openAt), luckMs: 0, joinedAt: t, ahead0: 1, pushedBack: 1 };
    if (P.rejoin) ticket.waitUntil = t + rejoinWaitMs(t); // 다시 접속한 사람 대기열(12-05)
    ticket.ahead0 = Math.max(1, sim.queueAt(ticket, t).ahead);
    retime(t, ticketEntryMs(ticket)); // 맨 뒤 순번에 맞춰 판매 시간표를 다시 짜요(보통 들어가기 전에 거의 다 팔려요)
    return ticket;
  },

  /** t 때 대기열 모습. 숫자는 계단처럼(멈칫했다가 한꺼번에) 줄어요.
   *  { ahead: 내 앞 사람, behind: 내 뒤 사람, total: 지금까지 누른 사람, crowd: 화면 '현재 대기인원'(내 기다림에 맞춰 늘어요 — crowdFor, 화면은 처음 그린 때부터), entryAt: 내 차례가 오는 때(ms),
   *    progress: 0~1, etaMs: 예상 남은 시간, done: 내 차례가 왔나 }
   *  순번이 끝까지 갈 수 있는 범위를 넘었으면(손으로 만든 표 등) 그 안으로 쳐요 — 대기열은 언젠가 꼭 끝나요. */
  queueAt(ticket, t) {
    need();
    const sec = (t - openAt) / 1000;
    const rank = fitRank(ticket.rank);
    const total = Math.round(arrivedAt(sec)); // 지금까지 줄에 선 사람(빠른 사람 + 늦게 온 사람)
    // 다시 접속한 사람 대기열(waitUntil): 순번 차례가 와도 그때까지는 앞사람이 1초에 drainPerSec 명씩 줄어요
    const w = Number(ticket.waitUntil);
    const waitAhead = Number.isFinite(w) && w > t ? Math.ceil((P.drainPerSec * (w - t)) / 1000) : 0;
    const ahead = Math.max(0, Math.round(rank - processedAt(sec)), waitAhead);
    const behind = Math.max(0, total - rank - 1);
    const progress = ticket.ahead0 > 0 ? clamp01(1 - ahead / ticket.ahead0) : 1;
    const entryAt = ticketEntryMs(ticket);
    const from = Number.isFinite(Number(ticket.joinedAt)) ? Number(ticket.joinedAt) : openAt;
    return { ahead, behind, total, crowd: crowdFor(t, from, entryAt, rank), progress, entryAt, etaMs: (ahead / P.drainPerSec) * 1000, done: ahead === 0 };
  },

  /** 예매율: 3일 합친 전체 좌석 중 t 때 팔린 자리(결제 끝남 + 남이 잡고 있음 + 내 자리) 비율(0~1).
   *  풀린 표가 떠 있는 동안은 그만큼 내려가요. leftByDate·seatsOf 와 같은 계산이에요. */
  soldShare(t) {
    need();
    const total = (N - WHEEL_N) * DATE_IDS.length; // 휠체어석(앱 판매 없음)은 빼요
    return total > 0 ? clamp01(sim.soldBy(t) / total) : 0;
  },

  /** 대기열 화면을 벗어났을 때 뒤로 밀어요(ticket 을 바꿔요). share: 0~1(기본은 난이도 값).
   *  force: 그사이 차례가 왔어도 밀어요(오래 나가 있었으면 다시 줄을 서요).
   *  → { before: 밀리기 전 내 앞 사람, after: 밀린 뒤 내 앞 사람 } */
  pushBack(ticket, t, share = P.pushBack, { force = false } = {}) {
    need();
    const st = sim.queueAt(ticket, t);
    if (st.done && !force) return { before: 0, after: 0 };
    const pressed = Math.min(rankMax(), st.total);
    const from = fitRank(ticket.rank);
    const room = Math.max(0, pressed - from);
    const move = Math.max(Math.round(room * clamp01(share)), Math.round(P.users * 0.02));
    // 이미 맨 뒤(누른 사람 수보다 뒤)였으면 그대로 — 밀다가 오히려 앞으로 가지 않게요
    ticket.rank = fitRank(Math.max(from, Math.min(Math.max(pressed, from), from + move)));
    myReact = Math.max(myReact, t - openAt); // 뒤로 밀리면 늦게 누른 것과 같아요
    updateGate();
    if (P.rejoin) ticket.waitUntil = Math.max(Number(ticket.waitUntil) || 0, t + rejoinWaitMs(t)); // 다시 접속한 사람 대기열(12-05)
    retime(t, ticketEntryMs(ticket)); // 밀린 순번에 맞춰 판매 시간표를 다시 짜요
    const after = sim.queueAt(ticket, t).ahead;
    ticket.ahead0 = Math.max(after, 1);
    ticket.pushedBack = (ticket.pushedBack || 0) + 1;
    return { before: st.ahead, after };
  },

  // ── 자리 ────────────────────────────────────────────────

  /** 그 날짜에 남은 자리 수(t 때). 내가 잡은 자리는 빼요. 풀린 표가 떠 있으면 그만큼 늘어요. */
  leftByDate(dateId, t) {
    need();
    return book[dateId] ? freeCount(dateId, 0, N, t) : 0;
  },

  /** 그 날짜·구역(조각 id)에 남은 자리 수(t 때). */
  leftByZone(dateId, zoneId, t) {
    need();
    const z = zoneById(zoneId);
    return z && book[dateId] ? freeCount(dateId, z.first, z.first + z.count, t) : 0;
  },

  /** 그 날짜 등급별 남은 자리 수(t 때) → { vip, general, wheel } — [잔여좌석보기] 창. */
  leftByGrade(dateId, t) {
    need();
    const out = { vip: 0, general: 0, wheel: 0 };
    if (!book[dateId]) return out;
    for (const z of ZONES) out[z.grade] += freeCount(dateId, z.first, z.first + z.count, t);
    return out;
  },

  /** 3일 합쳐 t 까지 팔린 자리 수(내가 잡은 자리 포함). */
  soldBy(t) {
    need();
    let n = 0;
    for (const d of DATE_IDS) n += N - freeCount(d, 0, N, t);
    return Math.max(0, n - WHEEL_N * DATE_IDS.length); // 휠체어석(앱 판매 없음)은 안 쳐요
  },

  /** 구역 전체 좌석 수. */
  totalByZone(zoneId) {
    const z = zoneById(zoneId);
    return z ? z.count : 0;
  },

  /** 좌석이 (처음) 팔리는 시각 ms. Infinity 면 안 팔려요. 없는 좌석은 NaN. */
  soldAt(dateId, seatId) {
    need();
    const i = seatIndex(seatId);
    return i < 0 || !book[dateId] ? NaN : book[dateId].first[i];
  },

  /** t 때 팔렸나(내가 잡은 자리는 false). */
  isSold(dateId, seatId, t) {
    need();
    if (heldIndex(dateId, seatId) >= 0) return false;
    const i = seatIndex(seatId);
    return i < 0 || !book[dateId] ? true : soldNow(book[dateId], i, t);
  },

  /** 구역 좌석들의 t 때 모습: [{ id, row, num, x, y, want, soldAt, sold, mine }]. 좌석 지도 그릴 때 써요.
   *  '몇 초 늦게 갱신되는 지도'는 t 대신 (지금 − 늦음)을 넘기면 돼요. */
  seatsOf(dateId, zoneId, t) {
    need();
    const z = zoneById(zoneId);
    const b = book[dateId];
    if (!z || !b) return [];
    const out = new Array(z.count);
    for (let k = 0; k < z.count; k++) {
      const i = z.first + k;
      const s = SEATS[i];
      const own = heldIndex(dateId, s.id) >= 0;
      out[k] = { id: s.id, row: s.row, num: s.num, x: s.x, y: s.y, want: s.want, soldAt: b.first[i], sold: !own && soldNow(b, i, t), mine: own };
    }
    return out;
  },

  /** 좌석을 눌렀을 때: 반응을 기다린 사이(lagMs)에 팔렸는지 봐요. 잡지는 않아요(선택 표시만 할 때).
   *  반응이 늦을수록, 좋은 자리일수록, 판매가 한창일수록 잘 뺏겨요. 뺏기면 그 자리는 계속 팔린 자리예요.
   *  → { ok, reason: 'ok' | 'mine' | 'sold'(누르기 전에 이미 팔림 — 지도가 늦게 갱신) | 'taken'(기다리는 사이 팔림) | 'none', soldAt } */
  check(dateId, seatId, tapAt, lagMs = 0) {
    need();
    const i = seatIndex(seatId);
    if (i < 0 || !book[dateId]) return { ok: false, reason: 'none', soldAt: NaN };
    if (heldIndex(dateId, seatId) >= 0) return { ok: true, reason: 'mine', soldAt: book[dateId].first[i] };
    return judge(dateId, i, tapAt, Math.max(0, Number(lagMs) || 0));
  },

  /** (시험·확인용) 좌석을 눌렀을 때 '이미 선택된 좌석입니다.'가 뜰 확률(0~1). check 와 같은 계산이지만 상태는 안 바꿔요.
   *  누르기 전에 이미 팔림·기다리는 사이 팔림은 1, 내가 잡은 자리는 0. */
  loseChance(dateId, seatId, tapAt, lagMs = 0) {
    need();
    const i = seatIndex(seatId);
    const b = book[dateId];
    if (i < 0 || !b) return 1;
    if (heldIndex(dateId, seatId) >= 0) return 0;
    const lag = Math.max(0, Number(lagMs) || 0);
    // 12-09 밤: 이선좌는 따로인 확률(grabFlat) — 연두로 보여서 누른 자리는 뒤에서 팔렸든 아니든 같은 확률(judge 와 같은 계산)
    if (Number.isFinite(P.grabFlat) && !doomedRaw(i)) return luckyKeep.get(`${dateId}:${i}`) >= tapAt ? 0 : 1 - Math.min(0.95, Math.max(0, P.grabFlat / 100));
    if (soldNow(b, i, tapAt) || nextSale(b, i, tapAt) <= tapAt + lag || doomed(i, dateId, tapAt)) return 1;
    if (doomedRaw(i)) return 0; // 취소표 운이 붙은 떨어지는 판: 옮긴 구역에서 풀린 동안은 잡혀요
    const cg = P.cancel && P.cancel.grab != null && cancelFree.has(`${dateId}:${i}`) ? Number(P.cancel.grab) : null;
    const pn = winChance(i, dateId, tapAt);
    const pWin = cg != null ? Math.max(cg, pn ?? 0) : pn; // judge 와 같은 계산
    return pWin != null ? 1 - pWin : grabOdds(dateId, i, tapAt, lag);
  },

  /** 좌석 확보([좌석선택완료] 판정). 1인 1매라 좌석 하나만 잡아요(배열을 주면 첫 칸만 봐요).
   *  성공하면 전에 잡은 자리는 놓고 이 자리만 내 것(sim.held).
   *  → { ok: true, reason: 'ok', seats: [id], seatId, holdUntil }
   *    { ok: false, reason: 'sold'|'taken'|'none'|'timeout'(좌석 선택 8분이 끝난 뒤 결정됨), lost: [id], reasons: { id: 이유 } } */
  tryGrab(dateId, seatIds, tapAt, lagMs = 0) {
    need();
    const id = Array.isArray(seatIds) ? seatIds[0] : seatIds;
    const lag = Math.max(0, Number(lagMs) || 0);
    const decideAt = tapAt + lag;
    const i = seatIndex(id);
    if (i < 0 || !book[dateId]) return { ok: false, reason: 'none', lost: [id], reasons: { [id]: 'none' } };
    const k = heldIndex(dateId, id);
    if (k >= 0) return { ok: true, reason: 'mine', seats: [id], seatId: id, holdUntil: held[k].holdUntil };
    // 좌석 선택 제한(8분)이 끝난 뒤 결정되면 못 잡아요(12-05 검수: 확인 중에 마감이 지나도 잡혀 결제 화면이 시간 초과 창 뒤에 떴어요)
    if (deadline != null && decideAt >= deadline) return { ok: false, reason: 'timeout', lost: [id], reasons: { [id]: 'timeout' } };
    const r = judge(dateId, i, tapAt, lag, 'grab');
    if (!r.ok) return { ok: false, reason: r.reason, lost: [id], reasons: { [id]: r.reason } };
    return hold(dateId, id, decideAt);
  },

  /** 자동배정: zoneIds(조각 id 하나나 배열) 안에서 결정되는 때(tapAt + lagMs)에 남은 자리 가운데 좋은 자리 하나를 잡아요.
   *  그사이 다 나가면 실패해요. → tryGrab 과 같은 모양(실패 reason 'none' = 남은 자리 없음) */
  autoAssign(dateId, zoneIds, tapAt, lagMs = 0) {
    need();
    const ids = Array.isArray(zoneIds) ? zoneIds : [zoneIds];
    const b = book[dateId];
    const decideAt = tapAt + Math.max(0, Number(lagMs) || 0);
    if (!b) return { ok: false, reason: 'none', lost: [], reasons: {} };
    if (deadline != null && decideAt >= deadline) return { ok: false, reason: 'timeout', lost: [], reasons: {} };
    let best = -1;
    let bestKey = -Infinity;
    for (const zid of ids) {
      const z = zoneById(zid);
      if (!z) continue;
      for (let i = z.first; i < z.first + z.count; i++) {
        if (doomed(i, dateId, decideAt) || soldNow(b, i, decideAt)) continue; // 떨어지는 판의 등급은 자동배정도 못 잡아요
        const key = SEATS[i].want + grabRng.range(0, 0.04);
        if (key > bestKey) {
          bestKey = key;
          best = i;
        }
      }
    }
    if (best < 0) return { ok: false, reason: 'none', lost: [], reasons: {} };
    return hold(dateId, SEATS[best].id, decideAt);
  },

  /** 진짜 남은 자리 수: t 때도, t − before 때도 비어 있고 keepMs 동안 안 팔리는 자리(zoneIds 를 안 주면 그 날짜 전체). */
  realLeft(dateId, t, { zoneIds = null, before = 10000, keepMs = 15000 } = {}) {
    need();
    const zs = zoneIds ? (Array.isArray(zoneIds) ? zoneIds : [zoneIds]).map(zoneById).filter(Boolean) : ZONES;
    const b = book[dateId];
    if (!b) return 0;
    let n = 0;
    for (const z of zs) for (let i = z.first; i < z.first + z.count; i++) if (steadyFree(dateId, b, i, t, before, keepMs)) n++;
    return n;
  },

  /** 잡은 자리를 놓아요. 놓은 자리는 곧(0.3~4초) 다른 사람이 가져가요. */
  release(dateId, seatId, t) {
    need();
    const k = heldIndex(dateId, seatId);
    if (k < 0) return false;
    held.splice(k, 1);
    const b = book[dateId];
    const i = seatIndex(seatId);
    if (b && i >= 0) {
      relAt(b, i, t, t + releaseRng.range(300, 4000));
    }
    return true;
  },

  /** 잡은 자리를 모두 놓아요(결제 실패·시간 초과·대기열로 밀림). */
  releaseAll(t) {
    for (const h of [...held]) sim.release(h.dateId, h.seatId, t);
  },

  /** 내가 잡은 좌석(복사본): [{ dateId, seatId, at, holdUntil }] — 1인 1매라 많아야 하나 */
  get held() {
    return held.map((h) => ({ ...h }));
  },

  /** 잡은 좌석(없으면 null). */
  get mine() {
    return held.length ? { ...held[0] } : null;
  },

  /** 그 날짜가 다 팔리는 시각 ms(다 안 팔리면 Infinity). 풀린 표는 빼고 처음 다 팔린 때예요. */
  sellOutAt(dateId) {
    need();
    return book[dateId] ? fullOf(dateId) : Infinity;
  },
};

/** 예매율 0~1(sim.soldShare 와 같아요). */
export function soldShare(t) {
  return sim.soldShare(t);
}

export default sim;
