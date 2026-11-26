// 씨앗 있는 난수예요. 같은 씨앗이면 언제나 같은 순서로 나와요(?seed=n 시험용).
//
//   const r = createRng(7);
//   r.next()          → 0 이상 1 미만
//   r.range(2, 5)     → 2 이상 5 미만 소수
//   r.int(1, 6)       → 1~6 정수(둘 다 포함)
//   r.chance(0.3)     → 30% 확률로 true
//   r.pick(['A','B']) → 하나 고르기
//   r.shuffle(list)   → 섞은 새 배열
//   r.normal(0, 1)    → 종 모양 분포
//   r.fork('sim')     → 이름별로 따로 도는 난수. 한쪽에서 많이 뽑아도 다른 쪽 순서는 안 바뀌어요.

/** 글자를 32비트 숫자로 바꿔요(FNV-1a). */
export function hashText(text) {
  const s = String(text);
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** 주소에 ?seed 가 없을 때 쓸 아무 씨앗. */
export function randomSeed() {
  try {
    const a = new Uint32Array(1);
    crypto.getRandomValues(a);
    return a[0] % 1000000000;
  } catch {
    return Math.floor(Math.random() * 1000000000);
  }
}

/** seed: 숫자나 글자. */
export function createRng(seed = 1) {
  const base = typeof seed === 'number' && Number.isFinite(seed) ? Math.floor(seed) >>> 0 : hashText(seed);
  let a = base || 0x9e3779b9;
  function next() {
    // mulberry32
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  let spare = null;
  return {
    seed: base,
    next,
    range: (lo, hi) => lo + (hi - lo) * next(),
    int: (lo, hi) => lo + Math.floor((hi - lo + 1) * next()),
    chance: (p) => next() < p,
    pick: (list) => list[Math.floor(next() * list.length)],
    shuffle(list) {
      const out = Array.from(list);
      for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(next() * (i + 1));
        [out[i], out[j]] = [out[j], out[i]];
      }
      return out;
    },
    normal(mean = 0, sd = 1) {
      if (spare !== null) {
        const v = spare;
        spare = null;
        return mean + sd * v;
      }
      let u = 0;
      while (u === 0) u = next();
      const w = next();
      const mag = Math.sqrt(-2 * Math.log(u));
      spare = mag * Math.sin(2 * Math.PI * w);
      return mean + sd * mag * Math.cos(2 * Math.PI * w);
    },
    fork: (label) => createRng(hashText(`${base}:${label}`)),
  };
}
