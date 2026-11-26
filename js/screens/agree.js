// 공연 상세 아래쪽 체크 칸(설계서 맨 앞 8번) — 파란 체크 상자 + "(필수) … 동의합니다." 처음부터 체크돼 있어요.
// 꾸밈은 css/waitsheet.css(이름은 ws-agree 로 시작). 이 파일이 처음 불릴 때 <link> 를 한 번만 붙여요(waitsheet.js 와 같은 것).
//
// makeAgree({ checked = true, onChange }) → { el, isAgreed(), set(bool) }
//   el          <label data-test="agree"> (안에 진짜 체크 칸 input 이 있어서 Playwright check()/uncheck() 도 돼요)
//   isAgreed()  지금 체크돼 있나
//   onChange    (골라 씀) 바뀔 때마다 fn(체크됨)

const CSS_ID = 'waitsheet-css';
const AGREE_TEXT = '(필수) 관람 등급, 취소 및 환불 규정 포함 모든 유의사항을 확인했으며 이에 동의합니다.';
const SVG_NS = 'http://www.w3.org/2000/svg';

/** css/waitsheet.css 를 한 번만 붙여요(waitsheet.js 가 먼저 붙였으면 그대로 둬요). */
function ensureCss() {
  if (typeof document === 'undefined' || document.getElementById(CSS_ID)) return;
  const link = document.createElement('link');
  link.id = CSS_ID;
  link.rel = 'stylesheet';
  link.href = new URL(`../../css/waitsheet.css${new URL(import.meta.url).search}`, import.meta.url).href;
  document.head.append(link);
}

ensureCss();

function checkIcon() {
  const s = document.createElementNS(SVG_NS, 'svg');
  for (const [k, v] of Object.entries({ viewBox: '0 0 20 20', width: '20', height: '20', fill: 'none', stroke: 'currentColor', 'stroke-width': '2.2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true', focusable: 'false' })) s.setAttribute(k, v);
  const p = document.createElementNS(SVG_NS, 'path');
  p.setAttribute('d', 'M5 10.4l3.3 3.2L15 6.8');
  s.append(p);
  return s;
}

export function makeAgree({ checked = true, onChange = null } = {}) {
  ensureCss();
  const label = document.createElement('label');
  label.className = 'ws-agree';
  label.dataset.test = 'agree';
  const input = document.createElement('input');
  input.className = 'ws-agree-input';
  input.type = 'checkbox';
  input.checked = !!checked;
  const mark = document.createElement('span');
  mark.className = 'ws-agree-box';
  mark.setAttribute('aria-hidden', 'true');
  mark.append(checkIcon());
  const text = document.createElement('span');
  text.className = 'ws-agree-text';
  text.textContent = AGREE_TEXT;
  label.append(input, mark, text);
  if (typeof onChange === 'function') input.addEventListener('change', () => onChange(input.checked));
  return {
    el: label,
    isAgreed: () => input.checked,
    set(v) {
      input.checked = !!v;
    },
  };
}

export default makeAgree;
