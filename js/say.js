// 한마디(롤링페이퍼) — 끝 인사 화면 밑에 누구나 한 줄(40자까지)을 붙여요(12-11 사용자: "사람들 한마디 씩 쓸수있게해줘 욕설같은건 안되고" · "롤링페이퍼 처럼").
//   글은 순위 서버(/say)에 남아요. 욕설 · 링크 · 연락처는 서버가 걸러요(이름 거르기와 같은 목록). 이름은 없어요.
//   서버가 꺼져 있으면(이 기기에서 ?api= 없이 열었을 때) fetchSay 가 null 을 줘요 → 화면은 쓰는 칸을 숨겨요.
import { API, ensureDevice } from './board.js';
import { human, waitHuman } from './human.js';

export const SAY_MAX = 40;
export const SAY_ON = !!API;

/** 서버가 안 받았을 때 보여 줄 글 */
export const SAY_WHY = Object.freeze({
  bad: '욕설이나 거친 말은 붙일 수 없어요. 고쳐서 다시 써 주세요.',
  link: '링크나 연락처는 붙일 수 없어요.',
  short: '두 글자 넘게 써 주세요.',
  long: `${SAY_MAX}자까지만 쓸 수 있어요.`,
  soon: '조금 뒤에 또 붙일 수 있어요.',
  limit: '오늘은 여기까지 붙일 수 있어요.',
  busy: '지금 글이 몰려 있어요. 잠시 뒤에 다시 해 주세요.',
  human: '사람 확인이 안 됐어요. 잠시 뒤에 다시 눌러 주세요.',
  fail: '지금은 붙일 수 없어요. 잠시 뒤에 다시 해 주세요.',
});

/** 붙은 글 받기 → { list: [{ id, t, at }], more } | null(꺼짐 · 통신 실패). before = 이 번호보다 옛 글 */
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

/** 한마디 붙이기 → { ok: true, id, t, at } | { ok: false, why, text } */
export async function sendSay(text) {
  const no = (why) => ({ ok: false, why, text: SAY_WHY[why] || SAY_WHY.fail });
  if (!SAY_ON) return no('fail');
  const t = String(text ?? '').replace(/\s+/g, ' ').trim();
  if ([...t.replace(/\s/g, '')].length < 2) return no('short');
  if ([...t].length > SAY_MAX) return no('long');
  try {
    const ts = await waitHuman(8000); // 사람 확인 표(꺼져 있으면 undefined — 안 넣어요)
    const body = { device: ensureDevice(), text: t };
    if (ts !== undefined) body.ts = ts;
    const r = await fetch(`${API}/say`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store' });
    human.setSafe(true); // 표는 한 번만 써요 — 다음 글에 쓸 새 표를 받아 둬요
    if (!r.ok) return no('fail');
    const d = await r.json();
    if (d && d.ok === true && Number.isFinite(d.id)) return { ok: true, id: d.id, t: String(d.t ?? t), at: Number(d.at) || Date.now() };
    return no(d && typeof d.why === 'string' ? d.why : 'fail');
  } catch {
    return no('fail');
  }
}

/** 쪽지 모양(색 · 기울기)은 번호로 정해요 — 다시 열어도 같은 쪽지가 같은 모양이에요 */
export function noteLook(id) {
  const n = Math.abs(Math.trunc(Number(id) || 0));
  return { color: (n * 7 + 3) % 6, tilt: (((n * 37) % 9) - 4) * 0.7, tape: (n * 13) % 3 };
}
