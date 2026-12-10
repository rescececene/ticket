// 순위표 서버와 주고받는 일이에요. 화면은 그리지 않아요(그리기는 board-view.js 의 mountBoard).
//
// 쓰는 법(결과 화면·처음 화면은 동적 import 로 불러요 — 못 불러오면 순위 칸만 숨기면 돼요)
//   const board = await import('../board.js')
//   board.isOn()                    false 면 순위 칸을 숨겨요. 이 기기(localhost·127.0.0.1)에서는 ?api= 가 있을 때만 켜져요
//                                   (?api=prod 진짜 서버 · ?api=http://127.0.0.1:8801 그 서버). 공개 사이트는 늘 켜져요.
//   board.canRecord()               이 판이 순위에 남나. 공개 사이트에서 ?fast · ?chaos=0 · ?test · ?screen · ?seed · ?diff 가
//                                   붙은 판은 false — 기록은 안 보내고 순위만 보여 줘요(why 'nosid')
//   board.startRun()                [연습 시작] 누른 순간. 기다리지 않고 바로 돌아와요(판 번호 sid 는 sessionStorage 'tp-sid')
//   board.resultFromState(session)  한 판 상태 → 보낼 결과 { ok, react_ms, queue_rank, lag_ms, seat, reason }
//   board.finishRun(결과)            결과 화면에서 한 번 → Promise<순위 data | null>. 같은 판은 두 번 보내지 않아요
//   board.sendNick(이름)             [이름 바꾸기] → Promise<순위 data | null>. 이름은 다음 판에도 써요(localStorage 'tp-nick')
//   board.refreshBoard()            [다시 시도] → Promise<순위 data | null>
//   board.fetchBoard()              순위표만 다시 받기 → Promise<순위 data | null>
//   board.fetchBoard({ era: 'pre' }) 선예매 판(지난 기록) 순위표 받기 → Promise<순위 data(era: 'pre') | null>   = board.fetchPreBoard()
//                                   12-10 밤 사용자 "이 업데이트 이후 기록은 일반예매 기록으로 올려주고 기존 기록은 선예매 기록으로 남겨줘"
//                                   era 가 없거나 'gen' · 모르는 값이면 일반예매(지금 판 — 주소에 era 를 안 붙여요). 선예매 판은 보기만 해요.
//   board.copyResultImage(그림)      [결과 이미지 복사] 누른 그 순간에 바로(앞에 await 없이) 불러요.
//                                   그림 = 캔버스 · Blob · Promise<Blob> · 그것을 돌려주는 함수
//                                   → Promise<'copied' | 'downloaded' | 'shared' | 'cancelled' | 'failed'>
//   board.canCopyImage()            false 면 단추 글을 '이미지 저장' 으로 바꿔요(누르면 copyResultImage 가 저장해 줘요)
//   board.ensureDevice() · getNick() · setNick(이름) · cleanNick(글)
//   board.myBadge()                 이 기기의 표시 'admin' | null (localStorage 'tp-badge')
//
// 주인 폰 표시(노란 'admin'): 이 파일을 처음 불러올 때 주소에 ?badge=<열쇠> 가 있으면
//   ① history.replaceState 로 주소에서 badge 값을 바로 지우고(열쇠가 주소창·방문 기록에 안 남게)
//   ② POST /run/badge {device, key} 를 보내요 → 성공({ok:true})이면 localStorage 'tp-badge' = 'admin'. 실패는 조용히 넘어가요.
//   서버가 줄마다 badge('admin' | null)를 붙여 주고, 화면(board-view.js)이 이름 오른쪽에 노란 표시를 그려요.
//
// 순위 data 모양 — finishRun · sendNick · refreshBoard · fetchBoard 가 모두 이 모양으로 돌려줘요(서버가 안 되면 null)
//   { from: 'finish' | 'nick' | 'board',
//     saved,         이번 판(또는 이름 바꾸기)이 서버에 저장됐나
//     why,           저장 안 된 이유 | null — 'nosid'(시작 기록 없음 · 기록 안 하는 시험 주소) 'done'(이미 보냄 — 새로고침)
//                    'device' 'expired'(30분 넘음) 'fast'(너무 빠름)
//                    'notsaved'(sendNick: 서버 기록이 없거나 받지 않아 이름은 이 기기에만 — serverWhy 에 서버가 준 이유)
//     ok,            이번 판 성공인가(보낸 값) | null
//     total_ms,      서버가 잰 이번 판 전체 시간(ms) | null — 오픈부터 끝까지
//     work_ms,       실제 예매 시간(ms) | null = 전체 − 렉(서버가 60% · 전체 − 10초까지만 빼요 — 11-28 80% → 60%). 순위는 이걸로 정해요
//     nick, nickChanged,   서버에 저장된 이름 · 서버가 이름을 고쳤나(비속어면 '익명' + 4자리)
//     today: { rank, of, tries, okCount, okRuns },   rank: 오늘 이번 기록 등수(기록 안 됐거나 실패면 null)
//                                            of = okCount: 오늘 성공한 사람 수 · tries: 오늘 도전 수 · okRuns: 오늘 성공한 판 수(옛 서버면 null)
//     all: { tries, okRuns, okCount, of, rank },    전체 도전 수 · 성공한 판 수 · 성공한 사람 수(옛 서버면 null) — 예매 성공률 = okRuns / tries
//                                            rank: 이번 기록의 전체 등수(다른 사람들 전체 최고 기록 사이 · 실패 · 기록 안 됨 · GET /board 면 null)
//                                            11-28 '오늘' 순위를 없애고 화면은 전체 순위 하나만 써요(today 는 서버가 계속 줘요)
//     best: { total_ms, work_ms, rank_all, of } | null,  이 기기의 전체 최고 기록 · 전체 등수 · 전체 사람 수
//     top: { today: [줄], all: [줄] },                 사람(기기)마다 최고 기록 하나씩(실제 예매 시간 순서), 최대 30줄
//     badge }        이 기기의 표시 'admin' | null — 서버 답(맨 위 badge · me.badge) 또는 이 기기에 저장된 'tp-badge'
//   줄 = { rank, nick, total_ms, work_ms, lag_ms(뺀 렉), react_ms, queue_rank, seat: { date, grade, zone, row, num, label } | null, me, badge }
//        badge = 'admin'(주인 폰) | null
//        queue_rank 는 화면에 보인 '○번째'(1부터), seat.label 예) 'VIP F1구역 3열 12번', me 는 내 줄
//
// 지키는 것
// - 바깥 요청은 순위 서버 하나뿐이에요. 쿠키·보낸 페이지 주소(referrer)는 보내지 않아요.
// - 기기 표시는 이 브라우저가 만든 무작위 글자(localStorage 'tp-device')예요. 서버는 그 SHA-256 만 저장해요.
// - 걸린 시간은 서버가 재요(시작 받은 때 → 끝 받은 때 − 10초). 이 파일은 시간을 보내지 않아요.
// - 실패해도 조용히 넘어가요. 어떤 함수도 예외를 던지지 않아요(처리 안 된 Promise 거절도 없어요).

import * as hall from './hall.js';
import { shownRank } from './sim.js';
import * as show from './show.js';
import { waitHuman } from './human.js';

// ── 서버 주소 ───────────────────────────────────────────────
export const DEFAULT_API = 'https://ticket-board.get943.workers.dev';
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]', '::1']);

const isLocal = (loc) => LOCAL_HOSTS.has(String((loc && loc.hostname) || '').toLowerCase());

function paramsOf(loc) {
  try {
    return new URLSearchParams((loc && loc.search) || '');
  } catch {
    return new URLSearchParams('');
  }
}

/** 서버 주소 정하기 → 주소 | '' (꺼짐 — 아무 요청도 안 하고 순위 칸을 숨겨요)
 *  공개 사이트: 언제나 진짜 서버(?api= 는 무시해요).
 *  이 기기(localhost·127.0.0.1): ?api= 가 있을 때만 서버를 써요(시험 기록이 진짜 순위표에 쌓이거나 CORS 오류가 나지 않게).
 *    ?api=prod → 진짜 서버 · ?api=http://127.0.0.1:8801 → 그 서버 · 없거나 ?api=off · 틀린 값 → 꺼짐 */
export function resolveApi(loc) {
  if (!isLocal(loc)) return DEFAULT_API;
  const raw = paramsOf(loc).get('api');
  if (raw == null) return '';
  const v = raw.trim();
  if (/^prod$/i.test(v)) return DEFAULT_API;
  try {
    const u = new URL(v);
    if ((u.protocol === 'http:' || u.protocol === 'https:') && !u.username && !u.password) {
      return `${u.origin}${u.pathname}`.replace(/\/+$/, '');
    }
  } catch {
    /* 틀린 주소 → 꺼짐 */
  }
  return '';
}

/** 시험용 주소 값(?fast · ?chaos=0 · ?test · ?screen · ?seed · ?diff)이 붙었나. */
export function hasTestParams(loc) {
  const q = paramsOf(loc);
  if (q.get('chaos') === '0') return true;
  if (q.has('fast') && q.get('fast') !== '1') return true;
  return ['test', 'screen', 'seed', 'diff', 'look'].some((k) => q.has(k)); // look = 둘러보기(12-10 밤 — 매진 · 시간 제한 없이 구경만 · 기록 안 남김)
}

/** 이 판을 순위에 기록하나. 공개 사이트에서 시험용 주소 값이 붙은 판(빨리 감기·렉 끄기 등)은 기록하지 않고 순위만 보여 줘요.
 *  이 기기(localhost·127.0.0.1)는 ?api= 로 서버를 켰으면 시험 주소 값이 있어도 기록해요(시험용). */
export function resolveRecord(loc) {
  const api = resolveApi(loc);
  if (!api) return false;
  return isLocal(loc) ? true : !hasTestParams(loc);
}

const LOC = typeof location !== 'undefined' ? location : null;

/** 지금 쓰는 서버 주소('' 이면 꺼짐). */
export const API = resolveApi(LOC);

/** 이 페이지의 판을 기록하나(false 면 startRun 은 아무것도 안 보내고, finishRun 은 순위만 받아 와요 — why 'nosid'). */
export const RECORD = resolveRecord(LOC);

/** 이 파일을 부른 주소의 ?v=(index.html importmap — 예: 20261208f). 시험(node)에서는 ''. */
const BUILD = (() => {
  try {
    return new URL(import.meta.url).searchParams.get('v') || '';
  } catch {
    return '';
  }
})();

/** 판 글자 번호(?v= 끝 글자: a=1 … i=9 · j=0 · k=1 …). 글자가 없으면 null. */
export function buildDigit(ver) {
  const m = /([a-z])$/.exec(String(ver ?? ''));
  return m ? (m[1].charCodeAt(0) - 96) % 10 : null;
}

/** 보내는 렉 시간(ms)의 1의 자리에 판 글자 번호를 적어요 — 기록만 봐도 어느 판(난이도)으로 한 판인지 가릴 수 있게(12-08: 화면을 띄워 둔
 *  옛 판 기록이 새 판 기록에 섞여 난이도를 잴 수 없었어요). 달라지는 건 0.01초 안쪽이에요. 렉을 모르거나 판을 모르면 그대로. */
export function tagLag(lagMs, ver) {
  const d = buildDigit(ver);
  if (lagMs == null || d == null || !Number.isFinite(Number(lagMs)) || lagMs > 599990) return lagMs;
  return Math.floor(Math.max(0, lagMs) / 10) * 10 + d;
}

/** 순위 서버를 쓰나(false 면 순위 칸을 숨겨요). */
export function isOn() {
  return !!API;
}

/** 이 판이 순위에 기록되나. */
export function canRecord() {
  return RECORD;
}

const START_TIMEOUT = 8000;
const FINISH_TIMEOUT = 8000;
const NICK_TIMEOUT = 8000;
const BOARD_TIMEOUT = 8000;

// ── 저장소(막혀 있으면 조용히 다른 곳 → 메모리) ──────────────
const mem = new Map();

function area(kind) {
  try {
    return kind === 'local' ? window.localStorage : window.sessionStorage;
  } catch {
    return null;
  }
}

function read(kind, key) {
  try {
    const s = area(kind);
    const v = s ? s.getItem(key) : null;
    if (v != null) return v;
  } catch {
    /* 못 읽어요 → 메모리 */
  }
  const m = mem.get(`${kind}:${key}`);
  return m === undefined ? null : m;
}

function write(kind, key, value) {
  try {
    const s = area(kind);
    if (s) {
      s.setItem(key, value);
      mem.delete(`${kind}:${key}`);
      return true;
    }
  } catch {
    /* 못 써요 → 메모리 */
  }
  mem.set(`${kind}:${key}`, value);
  return false;
}

function drop(kind, key) {
  mem.delete(`${kind}:${key}`);
  try {
    const s = area(kind);
    if (s) s.removeItem(key);
  } catch {
    /* 괜찮아요 */
  }
}

/** 오래 두는 값: localStorage, 안 되면 sessionStorage. */
function keep(key, value) {
  if (!write('local', key, value)) write('session', key, value);
}

function recall(key) {
  const v = read('local', key);
  return v != null ? v : read('session', key);
}

const KEY = Object.freeze({ device: 'tp-device', nick: 'tp-nick', sid: 'tp-sid', done: 'tp-sid-done', badge: 'tp-badge' });

// ── 기기 표시 ───────────────────────────────────────────────
const DEVICE_RE = /^[A-Za-z0-9_-]{16,128}$/;
const SID_RE = /^[A-Za-z0-9_-]{16,64}$/;
let device = null;

function randomHex(bytes) {
  const b = new Uint8Array(bytes);
  try {
    crypto.getRandomValues(b);
  } catch {
    for (let i = 0; i < bytes; i++) b[i] = Math.floor(Math.random() * 256);
  }
  return Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
}

/** 이 브라우저의 기기 표시(무작위 32글자). 처음이면 만들어서 localStorage 'tp-device' 에 둬요(안 되면 sessionStorage). */
export function ensureDevice() {
  if (device) return device;
  let v = read('local', KEY.device);
  if (!DEVICE_RE.test(v || '')) v = read('session', KEY.device);
  if (!DEVICE_RE.test(v || '')) {
    v = randomHex(16);
    keep(KEY.device, v);
  }
  device = v;
  return v;
}

// ── 순위표 이름 ─────────────────────────────────────────────
export const NICK_MAX = 10;
const NICK_CHAR = /^[가-힣ㄱ-ㅎㅏ-ㅣA-Za-z0-9 _]$/u;

/** 이름 다듬기(서버 규칙과 같아요): 한글·영문·숫자·공백·_ 만, 10자까지. 남는 글자가 없으면 ''. */
export function cleanNick(v) {
  if (v == null) return '';
  let t = String(v);
  try {
    t = t.normalize('NFC');
  } catch {
    /* 그대로 */
  }
  t = Array.from(t)
    .filter((c) => NICK_CHAR.test(c))
    .join('')
    .replace(/\s+/g, ' ')
    .trim();
  return Array.from(t).slice(0, NICK_MAX).join('').trim();
}

/** 저장된 이름 | null. */
export function getNick() {
  return cleanNick(recall(KEY.nick)) || null;
}

/** 이름을 이 기기에 저장해요(서버에는 안 보내요 — 보내는 건 sendNick). → 저장된 이름 | null(빈 이름) */
export function setNick(v) {
  const t = cleanNick(v);
  if (!t) return null;
  keep(KEY.nick, t);
  return t;
}

function anonNick() {
  const n = parseInt(randomHex(2), 16) % 10000;
  return `익명${String(n).padStart(4, '0')}`;
}

/** 이번 판에 보낼 이름: 저장된 이름, 없으면 '익명' + 4자리를 만들어 저장해요(다음 판에도 같은 이름). */
function nickForRun() {
  return getNick() || setNick(anonNick()) || anonNick();
}

// ── 서버와 주고받기 ─────────────────────────────────────────
/** → { status(0 = 응답 없음), data(JSON | null) }. 예외를 던지지 않아요. */
async function call(path, body, timeout) {
  if (!API) return { status: 0, data: null };
  let ac = null;
  try {
    ac = typeof AbortController === 'function' ? new AbortController() : null;
  } catch {
    ac = null;
  }
  const timer = ac ? setTimeout(() => ac.abort(), timeout) : 0;
  try {
    const init = {
      method: body ? 'POST' : 'GET',
      mode: 'cors',
      credentials: 'omit',
      cache: 'no-store',
      referrerPolicy: 'no-referrer',
    };
    if (ac) init.signal = ac.signal;
    if (body) {
      // 글자 본문(text/plain)이라 미리 묻는 요청(OPTIONS)이 없어요. 서버는 본문을 JSON 으로 읽어요.
      init.headers = { 'Content-Type': 'text/plain;charset=UTF-8' };
      init.body = JSON.stringify(body);
    }
    const res = await fetch(`${API}${path}`, init);
    let data = null;
    try {
      data = await res.json();
    } catch {
      data = null;
    }
    return { status: res.status, data: data && typeof data === 'object' && !Array.isArray(data) ? data : null };
  } catch {
    return { status: 0, data: null };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

// ── 받은 값 다듬기(화면이 믿고 그릴 수 있게) ─────────────────
const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const count = (v) => {
  const n = num(v);
  return n == null ? 0 : Math.max(0, Math.round(n));
};
const pos = (v) => {
  const n = num(v);
  return n != null && n >= 1 ? Math.round(n) : null;
};
const text = (v, max) => (typeof v === 'string' ? Array.from(v).slice(0, max).join('').trim() : '');
/** 표시: 'admin' 만, 나머지는 null */
const badgeOf = (v) => (v === 'admin' ? 'admin' : null);

function seatOut(v) {
  const s = obj(v);
  const zone = text(s.zone, 12);
  const row = pos(s.row);
  const n = pos(s.num);
  if (!zone || row == null || n == null) return null;
  const grade = text(s.grade, 8) || null;
  const label = text(s.label, 40) || `${grade ? `${grade} ` : ''}${zone}구역 ${row}열 ${n}번`;
  return { date: text(s.date, 10) || null, grade, zone, row, num: n, label };
}

function rowOut(v) {
  const r = obj(v);
  const total = num(r.total_ms);
  if (total == null) return null;
  const t = Math.max(0, Math.round(total));
  const w = num(r.work_ms);
  // 실제 예매 시간(전체 − 서버가 뺀 렉). 옛 서버 답엔 없어서 그땐 전체 그대로예요
  const work = w == null ? t : Math.min(t, Math.max(0, Math.round(w)));
  return {
    rank: pos(r.rank),
    nick: text(r.nick, 20) || '익명',
    total_ms: t,
    work_ms: work,
    lag_ms: t - work,
    react_ms: num(r.react_ms),
    queue_rank: num(r.queue_rank),
    seat: seatOut(r.seat),
    me: r.me === true,
    badge: badgeOf(r.badge),
  };
}

function rowsOut(list) {
  if (!Array.isArray(list)) return [];
  const out = list.slice(0, 50).map(rowOut).filter(Boolean);
  // 등수가 없으면 순서대로 매겨요(서버는 실제 예매 시간 순서 · 같으면 먼저 낸 기록이 앞이라 늘 등수를 줘요)
  out.forEach((r, i) => {
    if (r.rank == null) r.rank = i + 1;
  });
  return out;
}

/** 0 이상 정수 · 없으면 null(옛 서버 답엔 없는 숫자 — 그땐 화면이 그 줄을 안 그려요) */
const countOrNull = (v) => (num(v) == null ? null : count(v));
/** 도전 수 · 성공한 판 수 · 성공한 사람 수 — 예매 성공률 = okRuns / tries */
function tallyOut(t) {
  return { tries: countOrNull(t.tries), okRuns: countOrNull(t.okRuns), okCount: countOrNull(t.okCount ?? t.of), of: countOrNull(t.of ?? t.okCount) };
}
function bestOut(b, rank) {
  return num(b.total_ms) != null ? { total_ms: num(b.total_ms), work_ms: num(b.work_ms), rank_all: pos(rank), of: count(b.of) } : null;
}

/** /run/finish · /run/nick 응답 → 순위 data */
function fromRun(d, from, ok) {
  const t = obj(d.today);
  const top = obj(d.top);
  const b = obj(d.best);
  const saved = d.saved === true;
  return {
    from,
    saved,
    why: saved ? null : text(d.why, 20) || null,
    ok: typeof ok === 'boolean' ? ok : null,
    total_ms: num(d.total_ms),
    work_ms: num(d.work_ms),
    nick: text(d.nick, 20) || null,
    nickChanged: d.nickChanged === true,
    today: { rank: pos(t.rank), of: count(t.of ?? t.okCount), tries: count(t.tries), okCount: count(t.okCount ?? t.of), okRuns: countOrNull(t.okRuns) },
    all: { ...tallyOut(obj(d.all)), rank: pos(obj(d.all).rank) },
    best: bestOut(b, b.rank_all),
    top: { today: rowsOut(top.today), all: rowsOut(top.all) },
    badge: mineBadge(d.badge),
  };
}

/** GET /board 응답 → 순위 data(이번 판 등수는 없어요) */
function fromBoard(d, { why = null, ok = null } = {}) {
  const t = obj(d.today);
  const a = obj(d.all);
  const meAll = obj(a.me);
  return {
    from: 'board',
    saved: false,
    why,
    ok: typeof ok === 'boolean' ? ok : null,
    total_ms: null,
    work_ms: null,
    nick: getNick(),
    nickChanged: false,
    today: { rank: null, of: count(t.of ?? t.okCount), tries: count(t.tries), okCount: count(t.okCount ?? t.of), okRuns: countOrNull(t.okRuns) },
    all: { ...tallyOut(a), rank: null },
    best: bestOut({ ...meAll, of: a.of }, meAll.rank),
    top: { today: rowsOut(t.top), all: rowsOut(a.top) },
    badge: mineBadge(badgeOf(obj(t.me).badge) || meAll.badge),
  };
}

// ── 주인 폰 표시(노란 'admin') ─────────────────────────────
const BADGE_KEY_MAX = 200;
const BADGE_TIMEOUT = 8000;

/** 이 기기의 표시 'admin' | null — 붙이기에 성공한 적이 있으면(localStorage 'tp-badge') 'admin'. */
export function myBadge() {
  try {
    return badgeOf(recall(KEY.badge));
  } catch {
    return null;
  }
}

/** 서버 답의 이 기기 표시(맨 위 badge · me.badge). 서버가 'admin' 이라고 하면 이 기기에도 적어 둬요. 없으면 저장된 값. */
function mineBadge(v) {
  if (badgeOf(v)) {
    if (myBadge() !== 'admin') keep(KEY.badge, 'admin');
    return 'admin';
  }
  return myBadge();
}

/** 주소의 ?badge=<열쇠> 를 꺼내고 주소에서 바로 지워요(다른 주소 값 · # 은 그대로). 없으면 null. */
function takeBadgeKey() {
  try {
    if (typeof location === 'undefined' || typeof URLSearchParams !== 'function') return null;
    const q = new URLSearchParams(location.search || '');
    if (!q.has('badge')) return null;
    const key = q.get('badge') || '';
    q.delete('badge');
    const qs = q.toString();
    try {
      if (typeof history !== 'undefined' && typeof history.replaceState === 'function') {
        history.replaceState(history.state, '', `${location.pathname}${qs ? `?${qs}` : ''}${location.hash || ''}`);
      }
    } catch {
      /* 못 지우면 그대로 둬요 */
    }
    const k = key.trim();
    return k && k.length <= BADGE_KEY_MAX ? k : null;
  } catch {
    return null;
  }
}

/** 페이지를 열 때 한 번: ?badge=<열쇠> 가 있으면 서버에 보내요(POST /run/badge). 성공하면 'tp-badge' = 'admin'. 실패는 조용히. */
function claimBadge() {
  const key = takeBadgeKey();
  if (!key || !API) return Promise.resolve(null);
  let dev;
  try {
    dev = ensureDevice();
  } catch {
    return Promise.resolve(null);
  }
  return call('/run/badge', { device: dev, key }, BADGE_TIMEOUT)
    .then((r) => {
      if (r.status === 200 && r.data && r.data.ok === true) {
        keep(KEY.badge, 'admin');
        return 'admin';
      }
      return null;
    })
    .catch(() => null);
}

/** 붙이기 요청(페이지를 열 때 한 번). 시험이 기다릴 수 있게 내놓아요 → Promise<'admin' | null> */
export const badgeClaim = claimBadge();

const looksLikeRun = (d) => !!d && (d.saved === true || d.saved === false);
const looksLikeBoard = (d) => !!d && d.today && typeof d.today === 'object';

// ── 한 판 ───────────────────────────────────────────────────
let gen = 0; // startRun 마다 1씩 늘어요(새 판)
let starting = null; // { gen, promise } 진행 중인 시작 요청
let startWhy = null; // 시작을 서버가 안 받은 이유(12-10 낮: 'human' = 사람 확인이 안 됨) — 결과 화면 한 줄에 써요
/** 사람 확인 표를 기다리는 가장 긴 시간(ms). 처음 화면이 표를 받은 뒤에 시작해서(v=20261210d) 보통 0이에요.
 *  12-10 점검: 8초 → 1초(서버는 기다린 시간을 1.5초까지만 쳐 줘요 — 더 기다리면 기록이 실제보다 짧아져서) */
const HUMAN_WAIT_MS = 1000;
let job = null; // 이번 판 결과 보내기 { gen, sid, body, promise, saved, resend, resent }
let last = null; // 마지막으로 받은 순위 data

function readSid() {
  const v = read('session', KEY.sid);
  return SID_RE.test(v || '') ? v : null;
}

/** [연습 시작] 누른 순간에 불러요. 기다리지 않고 바로 돌아와요(화면을 막지 않아요).
 *  서버가 시작 시각을 적고 판 번호(sid)를 줘요 → sessionStorage 'tp-sid'(새로고침해도 같은 판).
 *  실패해도 조용히 넘어가요(그 판은 기록만 안 남아요). → Promise<sid | null>(기다릴 필요 없어요) */
export function startRun() {
  gen += 1;
  const my = gen;
  job = null;
  last = null;
  startWhy = null;
  drop('session', KEY.sid);
  drop('session', KEY.done);
  if (!API || !RECORD) {
    starting = null;
    return Promise.resolve(null);
  }
  let dev;
  try {
    dev = ensureDevice();
  } catch {
    return Promise.resolve(null);
  }
  // 12-10: 사람 확인 표(js/human.js)를 같이 보내요 — 꺼져 있으면(로컬 · PC) 아무것도 안 넣어요.
  // 표가 아직 없으면 8초까지 기다렸다가 보내고, 기다린 시간(wait_ms)을 같이 보내요 → 서버는 시작 시각을 그만큼 앞으로 적어요(기록이 짧아지지 않게).
  // 판은 이 요청을 기다리지 않고 바로 시작해요(오픈은 누른 때 + 10초).
  const pressedAt = Date.now();
  const promise = waitHuman(HUMAN_WAIT_MS)
    .then((ts) => {
      if (my !== gen) return null;
      const waited = Math.max(0, Math.round(Date.now() - pressedAt));
      const body = ts === undefined ? { device: dev } : { device: dev, ts, ...(waited > 0 ? { wait_ms: waited } : {}) };
      return call('/run/start', body, START_TIMEOUT);
    })
    .then((r) => {
      if (!r || my !== gen) return null; // 그사이 새 판이 시작됐어요
      const sid = r.data && typeof r.data.sid === 'string' && SID_RE.test(r.data.sid) ? r.data.sid : null;
      if (!sid && r.data && r.data.why === 'human') startWhy = 'human';
      if (sid) write('session', KEY.sid, sid);
      return sid;
    })
    .catch(() => null);
  starting = { gen: my, promise };
  return promise;
}

/** 결과 보내기(한 번). 응답이 아예 없었으면 job.resend 가 켜져요(→ refreshBoard 가 한 번 더 보내요). */
async function send(j) {
  const r = await call('/run/finish', j.body, FINISH_TIMEOUT);
  if (looksLikeRun(r.data)) {
    j.resend = false;
    const out = fromRun(r.data, 'finish', j.body.ok);
    j.saved = out.saved;
    if (out.saved && out.nick) setNick(out.nick); // 서버가 다듬은(또는 바꾼) 이름을 다음 판에도 써요
    if (j.gen === gen) last = out;
    return out;
  }
  j.resend = true;
  return null;
}

async function runFinish(j, payload) {
  if (!API) return null;
  let sid = RECORD ? readSid() : null;
  if (!sid && RECORD && starting && starting.gen === j.gen) sid = await starting.promise;
  if (j.gen !== gen) return null; // 그사이 새 판
  if (!sid) {
    if (job === j) job = null; // 보낸 게 없으니 다음에 부르면 다시 해 봐요
    return fetchBoard({ why: startWhy === 'human' ? 'human' : 'nosid', ok: payload.ok });
  }
  if (read('session', KEY.done) === sid) {
    // 이미 보낸 판(결과 화면 새로고침 등) — 다시 보내지 않고 순위만 받아 와요. 이름 바꾸기는 이 판(sid)으로 해요.
    j.sid = sid;
    return fetchBoard({ why: 'done', ok: payload.ok });
  }
  write('session', KEY.done, sid);
  j.sid = sid;
  j.body = { sid, device: ensureDevice(), nick: nickForRun(), ...payload, lag_ms: tagLag(payload.lag_ms, BUILD) };
  return send(j);
}

/** 결과 화면에서 한 번 불러요. 결과 = resultFromState(session) 모양(session 을 그대로 넘겨도 돼요).
 *  같은 판(sid)은 두 번 보내지 않아요 — 다시 부르면 같은 답을 돌려줘요.
 *  시작 기록이 없으면(시작 실패) 기록은 못 남기고 순위표만 받아 와요(why 'nosid').
 *  → Promise<순위 data | null(서버가 안 됨)> */
export function finishRun(result) {
  if (job && job.gen === gen) return job.promise;
  let payload;
  try {
    payload = toPayload(result);
  } catch {
    payload = toPayload(null);
  }
  const j = { gen, sid: null, body: null, promise: null, saved: null, resend: false, resent: false };
  job = j;
  j.promise = runFinish(j, payload).catch(() => null);
  return j.promise;
}

/** 판 이름 다듬기 — 'pre' 만 선예매, 나머지(없음 · 'gen' · 모르는 값)는 일반예매예요(서버와 같은 규칙). */
export const eraOf = (v) => (v === 'pre' ? 'pre' : 'gen');

/** 순위표만 받아 와요(이번 판 등수 없음). → Promise<순위 data | null>
 *  extra.era 'pre' 면 선예매 판(GET /board?…&era=pre — 답 모양은 같아요)을 받아요 → 순위 data 에 era: 'pre'.
 *  선예매 판은 보기만 해요: 이번 판 이유(why) · 성공 여부(ok)를 안 섞고, 마지막 순위 data(last — 이름 바꾸기 · 다시 시도가 써요)도 안 바꿔요. */
export async function fetchBoard(extra = {}) {
  try {
    if (!API) return null;
    const pre = eraOf(extra && extra.era) === 'pre';
    const r = await call(`/board?device=${encodeURIComponent(ensureDevice())}${pre ? '&era=pre' : ''}`, null, BOARD_TIMEOUT);
    if (!looksLikeBoard(r.data)) return null;
    if (pre) return { ...fromBoard(r.data, { why: null, ok: null }), era: 'pre' };
    const why = extra && 'why' in extra ? extra.why : null;
    const ok = extra && 'ok' in extra ? extra.ok : job && job.body ? job.body.ok : null;
    const out = fromBoard(r.data, { why, ok });
    last = out;
    return out;
  } catch {
    return null;
  }
}

/** 선예매 판(지난 기록) 순위표 → Promise<순위 data(era: 'pre') | null> */
export function fetchPreBoard() {
  return fetchBoard({ era: 'pre' });
}

/** [다시 시도]: 보낸 결과가 서버에 아예 닿지 않았으면(통신 끊김·시간 초과) 그 판을 한 번만 더 보내요
 *  (서버는 같은 판을 두 번 받으면 알아서 거절해요). 아니면 순위표만 다시 받아요. → Promise<순위 data | null> */
export async function refreshBoard() {
  try {
    const j = job;
    if (j && j.gen === gen && j.body && j.resend && !j.resent) {
      j.resent = true;
      const p = send(j).catch(() => null);
      j.promise = p;
      const out = await p;
      if (out) return out;
    }
    if (j && j.gen === gen && !j.body && !j.sid) {
      // 아직 한 번도 못 보냈어요(시작 응답을 기다리다 끝남 등) → 처음부터 다시
      job = null;
    }
    return await fetchBoard(last && last.why ? { why: last.why } : {});
  } catch {
    return null;
  }
}

/** 이름 바꾸기: 이 기기에 저장하고(다음 판부터 이 이름), 이번 판 기록이 서버에 있으면 서버에도 보내요(/run/nick).
 *  결과 화면을 새로고침한 뒤라도(이미 보낸 판) 그 판 번호로 보내요.
 *  → Promise<순위 data | null(통신 실패·빈 이름)>
 *    서버가 바꿨으면 새 순위 data(from 'nick', saved true — 서버가 이름을 고쳤으면 nick·nickChanged 로 알려 줘요)
 *    이번 판 기록이 없거나 서버가 받지 않았으면 { ...마지막 data, from: 'nick', saved: false, why: 'notsaved', nick } (이름은 이 기기에만) */
export async function sendNick(nick) {
  try {
    const t = cleanNick(nick);
    if (!t) return null;
    setNick(t);
    const changed = t !== String(nick == null ? '' : nick).trim();
    const localOnly = (serverWhy = null) => ({
      ...(last || { ok: null }),
      from: 'nick',
      saved: false,
      why: 'notsaved',
      serverWhy,
      nick: t,
      nickChanged: changed,
    });
    if (!API || !RECORD) return localOnly();
    const j = job && job.gen === gen ? job : null;
    let sid = j && j.sid ? j.sid : null;
    if (!sid) {
      const s = readSid();
      if (s && read('session', KEY.done) === s) sid = s; // 새로고침 뒤 — 이미 보낸 판
    }
    if (!sid || (j && j.saved === false)) return localOnly(j && j.saved === false && last ? last.why : null);
    const r = await call('/run/nick', { sid, device: ensureDevice(), nick: t }, NICK_TIMEOUT);
    if (r.data && r.data.saved === true) {
      const ok = j && j.body ? j.body.ok : last && typeof last.ok === 'boolean' ? last.ok : null;
      const out = fromRun(r.data, 'nick', ok);
      if (out.nick) setNick(out.nick);
      if (!j || j.gen === gen) last = out;
      return out;
    }
    if (r.data && r.data.saved === false) return localOnly(text(r.data.why, 20) || null); // 기록이 없는 판 등
    return null;
  } catch {
    return null;
  }
}

// ── 한 판 상태 → 보낼 결과 ──────────────────────────────────
const GRADE_NAME = Object.freeze({ vip: 'VIP', general: '일반', wheel: '휠체어' });
const CODE_RE = /^[a-z][a-z0-9_-]{0,29}$/;

function firstNum(...vals) {
  for (const v of vals) {
    const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN;
    if (Number.isFinite(n)) return n;
  }
  return null;
}

function parseSeat(id) {
  if (typeof hall.parseSeatId === 'function') {
    const p = hall.parseSeatId(id);
    if (p) return p;
  }
  const m = /^([A-Z][A-Za-z0-9]*)-(\d+)-(\d+)$/.exec(String(id || ''));
  return m ? { zone: m[1], row: Number(m[2]), num: Number(m[3]) } : null;
}

/** 구역 조각 id('B1w') → { group: 'B1', grade: 'wheel' } | null */
function zoneOf(pieceId) {
  const z = typeof hall.zoneById === 'function' ? hall.zoneById(pieceId) : null;
  if (z && z.group && z.grade) return { group: z.group, grade: z.grade };
  const m = /^([A-Z]\d?)([a-z]?)$/.exec(String(pieceId || '')); // 'G' · 'H'(숫자 없는 구역 — 12-10 진짜 좌석 자료)도 읽어요
  if (!m) return null;
  return { group: m[1], grade: m[2] === 'w' ? 'wheel' : m[1][0] === 'F' ? 'vip' : 'general' };
}

/** '0219' → '2027-02-19' | null */
function ymdOf(dateId) {
  if (typeof dateId !== 'string' || !dateId) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateId)) return dateId;
  const d = typeof show.dateById === 'function' ? show.dateById(dateId) : null;
  if (d && typeof d.ymd === 'string') return d.ymd;
  const m = /^(\d{2})(\d{2})$/.exec(dateId);
  const first = show.SHOW && show.SHOW.dates && show.SHOW.dates[0];
  const year = first && typeof first.ymd === 'string' ? first.ymd.slice(0, 4) : '2027';
  return m ? `${year}-${m[1]}-${m[2]}` : null;
}

function seatOf(s) {
  const id = Array.isArray(s.seats) ? s.seats[0] : null;
  const p = id ? parseSeat(id) : null;
  const z = p ? zoneOf(p.zone) : null;
  if (!p || !z) return null;
  const L = obj(s.log);
  return {
    date: ymdOf(s.date) || ymdOf(obj(L.date).dateId),
    grade: GRADE_NAME[z.grade] || null,
    zone: z.group,
    row: p.row,
    num: p.num,
  };
}

/** 실패 이유 → 짧은 이름: 'timeout'(시간 초과) · 'soldout'(매진) · 그 밖에 그대로(영문 이름) · 'other' | null */
function reasonCode(o) {
  for (const v of [o.code, o.reasonCode]) if (typeof v === 'string' && CODE_RE.test(v)) return v;
  const r = typeof o.reason === 'string' ? o.reason.trim() : '';
  if (!r) return null;
  if (CODE_RE.test(r)) return r;
  if (/시간|초과|지났/.test(r)) return 'timeout';
  if (/매진|팔렸|팔림|다 나갔|남은 (좌석|자리)/.test(r)) return 'soldout';
  if (/취소/.test(r)) return 'cancel';
  return 'other';
}

function lagTotal(s) {
  const lags = s.lags;
  if (lags && typeof lags === 'object' && !Array.isArray(lags)) {
    // 결과 화면 '렉 때문에 잃은 시간' 합과 같아요(렉 종류별 ms 합, 없으면 0)
    let sum = 0;
    for (const v of Object.values(lags)) {
      const ms = Number(v && v.ms);
      if (Number.isFinite(ms) && ms > 0) sum += ms;
    }
    return Math.round(sum);
  }
  const t = firstNum(s.lagMs);
  return t == null ? null : Math.max(0, Math.round(t));
}

/** 한 판 상태(app.js 의 session) → 보낼 결과 { ok, react_ms, queue_rank, lag_ms, seat, reason }. 못 찾은 값은 null.
 *  react_ms   내 반응(내 [예매하기]가 살아난 뒤 누르기까지): session.openInfo.reactMs → 없으면 log.open.lateMs
 *  queue_rank 처음 대기 순서(화면에 보인 '○번째', 1부터): 대기 화면이 처음 그린 숫자(log.queue.firstShown — 12-05 검수: 결과 화면과 같게).
 *             대기 화면을 건너뛴 판은 [예매하기]를 누른 순간 순번(log.queue.rank = 앞에 선 사람 수)의 0.15배(shownRank)
 *  lag_ms     렉 때문에 잃은 시간 합: session.lags 의 ms 합(결과 화면과 같아요)
 *  seat       성공한 판만: { date: '2027-02-19', grade: 'VIP' | '일반' | '휠체어', zone: 'F1'(공식 구역 이름), row, num }
 *  reason     실패한 판만: 'timeout' | 'soldout' | … (성공이면 null) */
export function resultFromState(s) {
  const st = obj(s);
  const o = obj(st.outcome);
  const L = obj(st.log);
  const open = obj(L.open);
  const info = obj(st.openInfo);
  const ok = o.ok === true;
  const react = firstNum(info.reactMs, open.reactMs, open.lateMs);
  const rank = firstNum(obj(L.queue).rank, obj(st.ticket).rank);
  const seen = obj(L.queue).firstShown; // 대기 화면이 처음 그린 숫자(queue.js)
  const firstShown = typeof seen === 'number' && Number.isFinite(seen) && seen >= 1 ? Math.round(seen) : null;
  return {
    ok,
    react_ms: react == null ? null : Math.max(0, Math.round(react)),
    queue_rank: firstShown ?? (rank == null ? null : shownRank(rank)), // 화면에 보인 순번(실제의 0.15배 — 12-06) — 결과 화면 '처음 대기 순서'와 같아요
    lag_ms: lagTotal(st),
    seat: ok ? seatOf(st) : null,
    reason: ok ? null : reasonCode(o),
  };
}

/** finishRun 에 넘긴 값 → 보낼 결과(모양·범위를 다듬어요). session 을 넘겨도 돼요. */
function toPayload(r) {
  const v = obj(r);
  if ('outcome' in v || 'log' in v) return resultFromState(v);
  const int = (x, hi) => {
    const n = firstNum(x);
    return n == null ? null : Math.min(hi, Math.max(0, Math.round(n)));
  };
  const seat = obj(v.seat);
  const ok = v.ok === true;
  return {
    ok,
    react_ms: int(v.react_ms, 60000),
    queue_rank: int(v.queue_rank, 200000),
    lag_ms: int(v.lag_ms, 600000),
    seat:
      ok && v.seat && typeof v.seat === 'object'
        ? {
            date: text(seat.date, 12) || null,
            grade: text(seat.grade, 8) || null,
            zone: text(seat.zone, 12) || null,
            row: int(seat.row, 99),
            num: int(seat.num, 99),
          }
        : null,
    reason: ok ? null : text(v.reason, 30) || null,
  };
}

// ── 결과 이미지 복사 ─────────────────────────────────────────
/** 이 브라우저가 그림을 클립보드에 넣을 수 있나. false 면 단추 글을 '이미지 저장' 으로 바꿔요. */
export function canCopyImage() {
  try {
    if (typeof window === 'undefined' || !window.isSecureContext) return false;
    const c = navigator.clipboard;
    if (!c || typeof c.write !== 'function' || typeof window.ClipboardItem !== 'function') return false;
    if (typeof window.ClipboardItem.supports === 'function') return !!window.ClipboardItem.supports('image/png');
    return true;
  } catch {
    return false;
  }
}

function isCanvas(v) {
  return (
    (typeof HTMLCanvasElement !== 'undefined' && v instanceof HTMLCanvasElement) ||
    (typeof OffscreenCanvas !== 'undefined' && v instanceof OffscreenCanvas)
  );
}

function canvasBlob(c) {
  if (typeof c.convertToBlob === 'function') return c.convertToBlob({ type: 'image/png' });
  return new Promise((res, rej) => {
    c.toBlob((b) => (b ? res(b) : rej(new Error('그림을 만들지 못했어요'))), 'image/png');
  });
}

const asPng = (b) => {
  if (!(b instanceof Blob)) throw new Error('그림이 아니에요');
  return b.type === 'image/png' ? b : new Blob([b], { type: 'image/png' });
};

function isIOS() {
  const ua = navigator.userAgent || '';
  return /iP(hone|ad|od)/.test(ua) || (/Macintosh/.test(ua) && (navigator.maxTouchPoints || 0) > 1);
}

function fileName(at = Date.now()) {
  const d = new Date(at);
  const p = (n) => String(n).padStart(2, '0');
  return `컨갤콘서트_예매연습_${p(d.getMonth() + 1)}${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}.png`;
}

/** 그림 저장: 아이폰은 공유 창(→ '이미지 저장'), 나머지는 내려받기. */
async function saveBlob(blob, name) {
  let file = null;
  try {
    file = new File([blob], name, { type: 'image/png' });
  } catch {
    file = null;
  }
  if (file && isIOS() && navigator.canShare && navigator.share) {
    let can = false;
    try {
      can = navigator.canShare({ files: [file] });
    } catch {
      can = false;
    }
    if (can) {
      try {
        await navigator.share({ files: [file] });
        return 'shared';
      } catch (err) {
        if (err && err.name === 'AbortError') return 'cancelled';
        // 공유가 막혔으면 내려받기로
      }
    }
  }
  try {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.rel = 'noopener';
    a.style.display = 'none';
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    return 'downloaded';
  } catch {
    return 'failed';
  }
}

/** [결과 이미지 복사]: 클립보드에 그림(image/png)을 넣어요. 누른 그 순간에 바로 불러야 해요(앞에 await 없이 —
 *  board.js 는 화면을 그릴 때 미리 import 해 두세요). 아이폰 사파리는 ClipboardItem 에 Promise 를 넣어 터치 안에서 써요.
 *  복사가 안 되는 브라우저(또는 복사가 막히면)에서는 그림을 저장해요.
 *  그림 = 캔버스 · Blob · Promise<Blob> · 그것을 돌려주는 함수.  opts.name = 저장할 때 파일 이름.
 *  → Promise<'copied' | 'downloaded' | 'shared' | 'cancelled' | 'failed'> */
export async function copyResultImage(src, opts) {
  const name = opts && typeof opts === 'object' ? opts.name : null;
  let blobP;
  let now = null; // 바로 쓸 수 있는 Blob
  try {
    const v = typeof src === 'function' ? src() : src;
    if (typeof Blob !== 'undefined' && v instanceof Blob) {
      now = asPng(v);
      blobP = Promise.resolve(now);
    } else if (isCanvas(v)) {
      blobP = canvasBlob(v).then(asPng);
    } else if (v && typeof v.then === 'function') {
      blobP = Promise.resolve(v).then(asPng);
    } else {
      blobP = Promise.reject(new Error('그림이 없어요'));
    }
  } catch (err) {
    blobP = Promise.reject(err);
  }
  blobP.catch(() => {}); // 처리 안 된 거절 막기

  if (canCopyImage()) {
    // 여기까지 await 가 없어요 → 사용자 터치 안에서 write 를 불러요(아이폰 사파리 조건)
    let usedPromise = true;
    try {
      let item;
      try {
        item = new window.ClipboardItem({ 'image/png': blobP });
      } catch (err) {
        if (!now) throw err;
        usedPromise = false;
        item = new window.ClipboardItem({ 'image/png': now }); // Promise 를 못 받는 옛 브라우저
      }
      await navigator.clipboard.write([item]);
      return 'copied';
    } catch {
      if (now && usedPromise) {
        try {
          await navigator.clipboard.write([new window.ClipboardItem({ 'image/png': now })]);
          return 'copied';
        } catch {
          /* 저장으로 */
        }
      }
    }
  }
  try {
    const blob = await blobP;
    return await saveBlob(blob, typeof name === 'string' && name ? name : fileName());
  } catch {
    return 'failed';
  }
}
