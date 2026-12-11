// 낙서 벽 — 끝 인사 화면 밑 벽에 누구나 한 줄(40자까지)을 아무 데나 써요(12-11 밤 사용자: "그냥 낚서처럼 막 쓸수있게해줘" · 식당 벽 낙서 사진).
// (처음엔 쪽지 모양이었어요 —(12-11 사용자: "사람들 한마디 씩 쓸수있게해줘 욕설같은건 안되고" · "롤링페이퍼 처럼").
//   글은 순위 서버(/say)에 남아요. 욕설 · 링크 · 연락처는 서버가 걸러요(이름 거르기와 같은 목록). 이름은 없어요.
//   서버가 꺼져 있으면(이 기기에서 ?api= 없이 열었을 때) fetchSay 가 null 을 줘요 → 화면은 쓰는 칸을 숨겨요.
import { API, ensureDevice } from './board.js';
import { human, waitHuman } from './human.js';

export const SAY_MAX = 40;
export const SAY_ON = !!API;

/** 서버가 안 받았을 때 보여 줄 글 */
export const SAY_WHY = Object.freeze({
  bad: '욕설이나 거친 말은 쓸 수 없어요.',
  link: '링크나 연락처는 쓸 수 없어요.',
  short: '두 글자 넘게 써 주세요.',
  long: `${SAY_MAX}자까지만 쓸 수 있어요.`,
  soon: '조금만 있다가 또 쓸 수 있어요.',
  limit: '오늘은 여기까지 쓸 수 있어요.',
  busy: '지금 글이 몰려 있어요. 잠시 뒤에 다시 해 주세요.',
  human: '사람 확인이 안 됐어요. 잠시 뒤에 다시 눌러 주세요.',
  fail: '지금은 쓸 수 없어요. 잠시 뒤에 다시 해 주세요.',
});

/** 벽에 쓰인 글 받기 → { list: [{ id, t, at, x, y }], more } (x · y = 벽 폭의 1/1000 단위 자리) | null(꺼짐 · 통신 실패). before = 이 번호보다 옛 글 */
export async function fetchSay(before = 0) {
  if (!SAY_ON) return null;
  try {
    const r = await fetch(`${API}/say${before > 0 ? `?before=${before}` : ''}`, { cache: 'no-store' });
    if (!r.ok) return null;
    const d = await r.json();
    if (!d || d.ok !== true || !Array.isArray(d.list)) return null;
    return { list: d.list.filter((x) => x && Number.isFinite(x.id) && typeof x.t === 'string'), more: !!d.more };
  } catch {
    return null;
  }
}

/** 벽에 쓰기 → { ok: true, id, t, at, x, y } | { ok: false, why, text }. spot = { x, y } 쓴 자리 */
export async function sendSay(text, spot = null) {
  const no = (why) => ({ ok: false, why, text: SAY_WHY[why] || SAY_WHY.fail });
  if (!SAY_ON) return no('fail');
  const t = String(text ?? '').replace(/\s+/g, ' ').trim();
  if ([...t.replace(/\s/g, '')].length < 2) return no('short');
  if ([...t].length > SAY_MAX) return no('long');
  try {
    const ts = await waitHuman(8000); // 사람 확인 표(꺼져 있으면 undefined — 안 넣어요)
    const body = { device: ensureDevice(), text: t };
    if (spot && Number.isFinite(spot.x) && Number.isFinite(spot.y)) {
      body.x = Math.round(spot.x);
      body.y = Math.round(spot.y);
    }
    if (ts !== undefined) body.ts = ts;
    const r = await fetch(`${API}/say`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store' });
    human.setSafe(true); // 표는 한 번만 써요 — 다음 글에 쓸 새 표를 받아 둬요
    if (!r.ok) return no('fail');
    const d = await r.json();
    if (d && d.ok === true && Number.isFinite(d.id)) return { ok: true, id: d.id, t: String(d.t ?? t), at: Number(d.at) || Date.now(), x: Number(d.x) || 0, y: Number(d.y) || 0 };
    return no(d && typeof d.why === 'string' ? d.why : 'fail');
  } catch {
    return no('fail');
  }
}

/** 글씨 모양(크기 · 기울기 · 펜 · 글씨체 · 흐림)은 번호로 정해요 — 다시 열어도 같은 낙서가 같은 모양이에요.
 *  12-11 밤 사용자 "너무 촌스러운데" → "전체 배경을 보라색으로하면되지" · "뭔가 막 써갈기는 느낌":
 *  보라 바탕에 거의 흰 매직, 가끔 노랑(큰 글의 '티켓팅'과 같은 색). 흐림(fade)으로 오래된 낙서처럼 겹쳐 보여요.
 *  size 는 벽 폭의 1/1000 단위(390 폭에서 52 → 20px). */
const SIZES = [52, 56, 60, 64, 70, 76, 84, 94, 106, 122, 142, 168];
const INKS = ['#ffffff', '#ffffff', '#ffffff', '#ffffff', '#ffffff', '#f3ecff', '#f3ecff', '#ffe45c', '#ffe45c'];
function seeded(id, salt = 0) {
  let n = (Math.imul((Math.abs(Math.trunc(Number(id) || 0)) + 1) ^ Math.imul(salt + 1, 0x85ebca6b), 2654435761) >>> 0) || 1;
  return (m) => {
    n ^= n << 13;
    n >>>= 0;
    n ^= n >>> 17;
    n ^= n << 5;
    n >>>= 0;
    return n % m;
  };
}
export function scribbleLook(id) {
  const pick = seeded(id);
  const size = SIZES[Math.min(SIZES.length - 1, Math.floor((pick(1000) / 1000) ** 1.6 * SIZES.length))]; // 작은 글씨가 많고 큰 글씨는 드물게
  const wild = pick(8) === 0;
  const tilt = wild ? (pick(2) ? -1 : 1) * (18 + pick(20)) : pick(21) - 10;
  return {
    size,
    tilt,
    ink: INKS[pick(INKS.length)],
    font: pick(10) < 7 ? 1 : 0, // 1 = 매직(독도) · 0 = 펜
    thick: pick(4) === 0,
    fade: 0.55 + pick(46) / 100, // 0.55 ~ 1.0
    slant: -(3 + pick(12)), // 빨리 쓴 글씨처럼 앞으로 기울어요
  };
}

/** 글자 하나하나의 흔들림(회전 deg · 위아래 em · 크기 배) — 같은 글은 늘 같은 모양 */
export function charJitter(id, i) {
  const pick = seeded(id, i + 7);
  return { r: pick(17) - 8, y: (pick(17) - 8) / 100, s: 0.86 + pick(29) / 100 };
}
