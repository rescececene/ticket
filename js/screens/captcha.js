// 보안문자 — 실제 예매 앱의 '안심예매' 화면 그대로예요(설계서 ★★ ③ 캡처). 좌석 고르기 전에 나오는 별도 화면이에요.
//   왼쪽 위 동그란 ← · 연보라 알약 "✓ 안심예매" · 큰 제목 "문자를 입력해주세요"
//   · 보안문자 그림(옅은 무늬 틀 안에 남색 그림, 비틀린 글자 6개) + 오른쪽 동그란 ↻ 새로고침 · 소리
//   · 입력칸 "문자를 입력해주세요 (대소문자구분없음)" · 짙은 회색 [입력완료] · 진한 회색 점 목록 두 줄.
//
// 시험 계약
//   입력 [data-test="captcha-input"](한 칸), [입력완료] [data-test="captcha-ok"], ↻ [data-test="captcha-refresh"],
//   소리 [data-test="captcha-sound"], ← [data-test="back"](날짜 화면으로 돌아가요).
//   그림에 새 글자가 뜰 때마다 ctx.expose('captcha', 답) — 그림이 아직 안 떴으면 null. 맞히면 'zone'. 대소문자는 안 가려요.
// 기록: ctx.bump('wrong') 틀린 횟수, ctx.bump('refresh') 새로고침 횟수, ctx.bump('listen') 소리 들은 횟수
//   (걸린 시간은 app.js 가 time.captcha 에 적어요).
//   틀릴 때마다 session.log.captcha.wrongs 에 { answer: 정답, typed: 친 글(대문자·빈칸 뺀 것) } — 처음 5개까지(결과 화면 '정답 ○ · 친 글 ○').
//   그림이 아직 안 떴을 때 낸 거면 answer 는 ''.
// 렉: 가끔 그림이 늦게 떠요(paint — 접속자 많음 창이 끝난 뒤부터, chaos.whenCalm) · [입력완료]는 아주 짧게만 늦고(data-quick — 12-07 "클릭 안 되는 억까 빼자":
//   첫 터치 무시 · 누르는 순간 멈춤 없음, 이 화면에 들어올 때 '터치 안 됨' 멈춤도 없음)
//   판정도 늦어요(captcha). 키보드 '완료'(Enter)도 [입력완료]를 누른 것과 같아요(같은 렉 — 12-05 검수 A4-7). 잃은 시간은 chaos 가 적어요.

const LETTERS = 'ABCDEFGHJKLMNPRSTUVWXYZ'; // 헷갈리는 I·O·Q 는 빼요
const LEN = 6;
const BOX = Object.freeze({ w: 244, h: 114 }); // 옅은 무늬 틀 안쪽(테두리 1px 빼고, CSS px)
const IMG = Object.freeze({ x: 15, y: 16, w: 186, h: 62 }); // 틀 안 남색 보안문자 그림
const LATE_IMAGE = 0.5; // 그림이 늦게 뜰 확률(렉이 켜져 있을 때)
const INK = Object.freeze(['#ffffff', '#e3f1ff', '#c4e2ff', '#a9d5ff', '#d2f3ff']); // 글자 색(남색 바탕 위 밝은 색)
const WIDE = 'MW'; // 넓은 글자
const WRONGS_MAX = 5; // session.log.captcha.wrongs 에 적는 틀린 글 수(처음 5개)

let cleanup = null;

export default {
  mount(el, ctx) {
    const { h, ui, chaos } = ctx;
    const dpr = Math.max(1, Math.min(3, window.devicePixelRatio || 1));
    const rng = ctx.rng;

    // ── 화면 ────────────────────────────────────────
    const back = ui.round('back', { label: '뒤로', test: 'back' });
    back.classList.add('cp-back');
    const canvas = h('canvas', { class: 'cp-canvas', width: Math.round(BOX.w * dpr), height: Math.round(BOX.h * dpr), role: 'img', 'aria-label': '보안문자' });
    const refresh = ui.round('refresh', { label: '새로고침', test: 'captcha-refresh' });
    refresh.classList.add('cp-refresh');
    const sound = ui.round('sound', { label: '소리로 듣기', test: 'captcha-sound' });
    sound.classList.add('cp-sound');
    const input = h('input', {
      type: 'text',
      class: 'input cp-input',
      'data-test': 'captcha-input',
      placeholder: '문자를 입력해주세요 (대소문자구분없음)',
      autocomplete: 'off',
      autocapitalize: 'off',
      autocorrect: 'off',
      spellcheck: 'false',
      enterkeyhint: 'done',
      maxlength: String(LEN),
      'aria-label': '보안문자 입력',
    });
    const msg = h('p', { class: 'cp-msg', 'aria-live': 'assertive' });
    // data-quick: 짧게만 늦고 첫 터치 무시 · 누르는 순간 멈춤 · 연타 늘이기가 없어요(12-07 사용자: "보안문자 클릭 안 되는 억까는 빼자")
    const ok = h('button', { type: 'button', class: 'btn slim cp-ok', 'data-test': 'captcha-ok', 'data-quick': '1' }, '입력완료');

    el.append(
      h(
        'div',
        { class: 'cp' },
        back,
        h('div', { class: 'cp-head' }, ui.chip('안심예매'), h('h1', { class: 'cp-title' }, '문자를 입력해주세요')),
        h('div', { class: 'cp-box' }, canvas, refresh, sound),
        h('div', { class: 'cp-form' }, input, msg, ok),
        ui.dots(['부정예매방지를 위해 화면의 문자를 입력해주세요.', '인증 후 좌석을 선택할 수 있습니다.'], { dark: true }),
      ),
    );

    // ── 그림 ────────────────────────────────────────
    const g = canvas.getContext('2d');
    const frame = paper(canvas.width, canvas.height, dpr, rng.fork('frame'));
    const blank = () => {
      if (!g) return;
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, canvas.width, canvas.height);
      if (frame) g.drawImage(frame, 0, 0);
    };

    let code = '';
    let shown = false; // 그림에 글자가 떠 있나
    let gen = 0;
    let judging = false;

    const say = (text) => {
      msg.textContent = text;
    };

    /** 새 글자를 뽑아 그림을 다시 그려요. delayMs 동안은 빈 틀만 보여요(그림이 늦게 옴).
     *  calm 이면 '터치 안 됨'·접속자 많음 창이 끝난 뒤부터 delayMs 를 세요(두 렉이 겹쳐 두 번 빠지지 않게 — 12-05 검수 A4-6). */
    const fresh = async (delayMs = 0, calm = false) => {
      const my = ++gen;
      shown = false;
      ctx.expose('captcha', null);
      blank();
      if (calm) await chaos.whenCalm();
      if (my !== gen || !ctx.alive()) return;
      if (delayMs > 0) await ctx.sleep(delayMs);
      if (my !== gen) return;
      code = Array.from({ length: LEN }, () => rng.pick(LETTERS)).join('');
      if (g) drawCaptcha(g, code, dpr, rng.fork(`img${my}`), frame);
      shown = true;
      ctx.expose('captcha', code);
    };

    const reloadMs = () => (chaos.on ? rng.range(150, 600) : 0); // 새 그림을 받아 오는 짧은 시간

    // ── 입력완료 ────────────────────────────────────
    const submit = async () => {
      if (judging) return;
      const typed = input.value.replace(/\s+/g, '').toUpperCase();
      if (!typed) {
        say('문자를 입력해주세요.');
        return;
      }
      const want = shown ? code : null;
      judging = true;
      ok.classList.add('is-wait');
      // 판정 늦음(captcha) + 12-07 밤 다시 넣은 짧은 렉(soft 0~0.5초 — "터치 안 됨은 없도록, 대신 렉은 있게": 누름은 바로 먹고 판정만 조금 늦어요)
      const soft = chaos.on ? Math.max(0, Number(chaos.reactionDelay('soft')) || 0) : 0;
      if (soft >= 50) ctx.lag('tap', soft, 0); // 시간만 더해요(횟수는 captcha 판정 늦음이 이미 세요)
      const wait = (chaos.on ? Math.max(0, Number(chaos.reactionDelay('captcha')) || 0) : 0) + soft;
      if (wait > 0) await ctx.sleep(wait);
      ok.classList.remove('is-wait');
      if (want && typed === want) {
        ctx.expose('captcha', null);
        ctx.go('zone');
        return;
      }
      judging = false;
      ctx.bump('wrong');
      // 결과 화면이 '정답 ○ · 친 글 ○'로 보여 줘요(처음 5개까지)
      const L = ctx.log({});
      if (!Array.isArray(L.wrongs)) L.wrongs = [];
      if (L.wrongs.length < WRONGS_MAX) L.wrongs.push({ answer: want || '', typed });
      input.value = '';
      say('입력하신 문자가 일치하지 않습니다.');
      fresh(reloadMs());
    };

    ctx.tap(ok, () => submit());
    ctx.on(input, 'keydown', (e) => {
      if (e.key !== 'Enter' || e.isComposing) return;
      e.preventDefault();
      ok.click(); // 키보드 '완료'도 [입력완료]를 누른 것과 같아요(같은 렉 있는 누름 — 예전엔 누름 렉을 건너뛰었어요, 12-05 검수 A4-7)
    });
    ctx.on(input, 'input', () => {
      if (msg.textContent) say('');
    });

    // ── ↻ · 소리 · ← ───────────────────────────────
    ctx.on(refresh, 'click', () => {
      if (judging) return;
      ctx.bump('refresh');
      input.value = '';
      say('');
      fresh(reloadMs());
    });

    let spoke = false;
    ctx.on(sound, 'click', () => {
      if (!shown) return;
      ctx.bump('listen');
      spoke = speak(code) || spoke;
    });

    ctx.on(back, 'click', () => {
      if (judging) return;
      ctx.go('date');
    });

    try {
      if (window.speechSynthesis) window.speechSynthesis.getVoices(); // 목소리 목록을 미리 불러 둬요(소리는 안 나요)
    } catch {
      /* 소리 기능이 없으면 조용히 */
    }

    cleanup = () => {
      ctx.expose('captcha', null);
      if (spoke) {
        try {
          window.speechSynthesis.cancel();
        } catch {
          /* 괜찮아요 */
        }
      }
    };

    // 가끔 그림이 늦게 떠요(그동안은 빈 틀). '터치 안 됨'·접속자 많음 창이 있으면 그게 끝난 뒤부터 세요(날짜 화면처럼).
    // 잃은 시간은 chaos 가 스스로 적어요.
    const late = chaos.on && rng.chance(LATE_IMAGE) ? Math.max(0, Number(chaos.reactionDelay('paint')) || 0) : 0;
    fresh(late, late > 0);
  },
  unmount() {
    if (cleanup) cleanup();
    cleanup = null;
  },
};

// ── 그리기 도우미 ──────────────────────────────────────────

/** 옅은 회색 종이 무늬 틀(한 번 그려 두고 계속 써요). */
function paper(width, height, dpr, r) {
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  const g = c.getContext('2d');
  if (!g) return null;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.fillStyle = '#f2f2f2';
  g.fillRect(0, 0, BOX.w, BOX.h);
  for (let i = 0; i < 18; i++) {
    // 아주 옅은 얼룩
    g.fillStyle = r.chance(0.5) ? 'rgba(255,255,255,0.28)' : 'rgba(214,214,214,0.14)';
    g.beginPath();
    g.ellipse(r.next() * BOX.w, r.next() * BOX.h, r.range(4, 14), r.range(3, 8), r.range(0, Math.PI), 0, Math.PI * 2);
    g.fill();
  }
  for (let i = 0; i < 1500; i++) {
    // 작은 회색 점
    const v = Math.round(r.range(120, 200));
    g.fillStyle = `rgba(${v},${v},${v},${r.range(0.12, 0.5).toFixed(2)})`;
    const s = r.chance(0.85) ? 0.7 : 1.3;
    g.fillRect(r.next() * BOX.w, r.next() * BOX.h, s, s);
  }
  return c;
}

/** 남색 보안문자 그림: 잔점 · 물결처럼 비틀린 글자 · 가로지르는 줄. */
function drawCaptcha(g, text, dpr, r, frame) {
  const { x, y, w, h } = IMG;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, g.canvas.width, g.canvas.height);
  if (frame) g.drawImage(frame, 0, 0);

  g.save();
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.beginPath();
  g.rect(x, y, w, h);
  g.clip();

  // 남색 바탕
  const bg = g.createLinearGradient(x, y, x + w, y + h);
  bg.addColorStop(0, '#16308f');
  bg.addColorStop(0.55, '#10247f');
  bg.addColorStop(1, '#0c1b6a');
  g.fillStyle = bg;
  g.fillRect(x, y, w, h);
  dust(g, r, 150);

  // 글자는 따로 그린 뒤 세로줄마다 위아래로 밀어 물결처럼 옮겨요
  const L = letters(text, dpr, r);
  if (L) {
    const amp = r.range(2.2, 3.4) * dpr;
    const wave = r.range(55, 90) * dpr;
    const phase = r.range(0, Math.PI * 2);
    const ox = Math.round(x * dpr);
    const oy = Math.round(y * dpr);
    g.setTransform(1, 0, 0, 1, 0, 0);
    for (let col = 0; col < L.width; col++) {
      const dy = Math.sin((col / wave) * Math.PI * 2 + phase) * amp;
      g.drawImage(L, col, 0, 1, L.height, ox + col, oy + dy, 1, L.height);
    }
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  // 글자를 가로지르는 줄 두 개 + 짧은 호
  for (let k = 0; k < 2; k++) {
    g.beginPath();
    g.moveTo(x - 4, y + r.range(14, h - 14));
    g.bezierCurveTo(x + w * 0.33, y + r.range(-8, h + 8), x + w * 0.66, y + r.range(-8, h + 8), x + w + 4, y + r.range(14, h - 14));
    g.lineWidth = r.range(1.3, 2.1);
    g.strokeStyle = `rgba(205,230,255,${r.range(0.55, 0.85).toFixed(2)})`;
    g.stroke();
  }
  for (let k = 0; k < 4; k++) {
    g.beginPath();
    g.arc(x + r.next() * w, y + r.next() * h, r.range(6, 16), r.range(0, Math.PI * 2), r.range(0, Math.PI * 2) + r.range(0.6, 1.6));
    g.lineWidth = r.range(0.8, 1.4);
    g.strokeStyle = `rgba(150,205,255,${r.range(0.4, 0.75).toFixed(2)})`;
    g.stroke();
  }
  dust(g, r, 45);
  g.restore();
}

/** 하늘색(가끔 분홍) 작은 잔점. */
function dust(g, r, n) {
  const { x, y, w, h } = IMG;
  for (let i = 0; i < n; i++) {
    const a = r.range(0.35, 0.95).toFixed(2);
    g.fillStyle = r.chance(0.85) ? `rgba(110,196,255,${a})` : `rgba(236,140,255,${a})`;
    const s = r.chance(0.8) ? 1.1 : 1.8;
    g.fillRect(x + r.next() * w, y + r.next() * h, s, s);
  }
}

/** 글자 6개를 제각각 돌리고 기울여 그린 판(투명 바탕). */
function letters(text, dpr, r) {
  const c = document.createElement('canvas');
  c.width = Math.round(IMG.w * dpr);
  c.height = Math.round(IMG.h * dpr);
  const g = c.getContext('2d');
  if (!g) return null;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const pad = 12;
  const step = (IMG.w - pad * 2) / text.length;
  for (let i = 0; i < text.length; i++) {
    const size = r.range(27, 32);
    const wide = WIDE.includes(text[i]) ? 0.76 : 1; // M·W 는 좁혀서 옆 글자와 덜 엉겨요
    g.save();
    g.translate(pad + step * (i + 0.5) + r.range(-2, 2), IMG.h / 2 + r.range(-3, 3));
    g.rotate(r.range(-0.34, 0.34));
    g.transform(1, 0, r.range(-0.22, 0.22), 1, 0, 0);
    g.scale(r.range(0.88, 1.04) * wide, r.range(0.96, 1.12));
    g.font = `900 ${size.toFixed(1)}px "Arial Black", "Arial", "Helvetica Neue", sans-serif`;
    g.fillStyle = r.pick(INK);
    g.fillText(text[i], 0, 1);
    g.restore();
  }
  return c;
}

/** 글자를 소리로 읽어 줘요. 이 기기 안에 있는 목소리만 써요(바깥 요청 없음). 없으면 조용히 false. */
function speak(text) {
  try {
    const synth = window.speechSynthesis;
    if (!synth || typeof window.SpeechSynthesisUtterance !== 'function' || !text) return false;
    const voices = synth.getVoices().filter((v) => v.localService);
    const voice = voices.find((v) => /^en([-_]|$)/i.test(v.lang)) || voices.find((v) => /^ko([-_]|$)/i.test(v.lang));
    if (!voice) return false;
    synth.cancel();
    const u = new window.SpeechSynthesisUtterance(text.split('').join(', '));
    u.voice = voice;
    u.lang = voice.lang;
    u.rate = 0.7;
    synth.speak(u);
    return true;
  } catch {
    return false;
  }
}
