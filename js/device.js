// 휴대폰인가(12-04 사용자: "pc일때는 예매불가라고 팝업" · "실제로도 예매 시작 작업안되고"
// · "모바일 페이지로 접속한다고해서 되면안되는데 막아야하는데").
// 실제 예매는 모바일 앱에서만 돼요. 세 가지를 다 봐요.
//   ① 글자(UA): 안드로이드·아이폰·아이패드(맥 글자 + 터치 2점 이상)여야 해요. 윈도우·맥 데스크톱·리눅스·크롬북은 PC.
//      단 리눅스 글자 + 터치 여러 점 + 모바일 그래픽 칩이면 안드로이드 태블릿의 '데스크톱 보기'라 허용해요.
//   ② 터치: 휴대폰 글자인데 터치가 0점이면 PC 의 '모바일 보기'(맥 사파리 반응형 보기 등)예요.
//   ③ 그래픽 칩: '모바일 보기'(개발자 도구)는 글자·터치·화면 크기를 바꿔도 그래픽 칩 이름은 PC 그대로예요
//      (NVIDIA·Intel·Radeon·Direct3D·Apple M1(Metal)·SwiftShader …). 진짜 폰은 Apple GPU·Adreno·Mali 등.
// 정보가 없으면(글자 없음·그래픽 칩을 못 읽음) 막지 않아요. 확장 프로그램으로 칩 이름까지 속이면 뚫릴 수 있어요(받아들임).

const MOBILE_GPU = /Adreno|Mali|PowerVR|Apple GPU|Xclipse|Immortalis|Maleoon|Vivante/i;
// PC 에만 나오는 표시(윈도우 그래픽 API) — 진짜 폰은 Direct3D 를 안 써요. 윈도우 ARM 노트북(Adreno X1 …)도 이걸로 가려요(12-04 검토)
const PC_ONLY_GPU = /Direct3D|D3D1[01]|Microsoft Basic Render/i;
const DESKTOP_GPU = /Direct3D|D3D1[01]|NVIDIA|GeForce|Quadro|Radeon|\bAMD\b|Intel|Iris|Metal Renderer|Apple M\d|llvmpipe|SwiftShader|Mesa|Microsoft Basic Render/i;

/** 그래픽 칩 이름이 PC 것인가. 비었거나 모바일 칩이면 false. */
export function gpuLooksDesktop(name) {
  const s = typeof name === 'string' ? name : '';
  if (!s) return false;
  if (PC_ONLY_GPU.test(s)) return true;
  if (MOBILE_GPU.test(s)) return false;
  return DESKTOP_GPU.test(s);
}

let gpuCache = null;
/** 이 기기의 그래픽 칩 이름(WebGL). 못 읽으면 ''. 한 번만 읽어요. */
export function readGpu() {
  if (gpuCache != null) return gpuCache;
  gpuCache = '';
  try {
    if (typeof document === 'undefined') return gpuCache;
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl') || c.getContext('experimental-webgl');
    if (!gl) return gpuCache;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    gpuCache = String((ext && gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) || gl.getParameter(gl.RENDERER) || '');
    const lose = gl.getExtension('WEBGL_lose_context');
    if (lose) lose.loseContext();
  } catch {
    gpuCache = '';
  }
  return gpuCache;
}

/** nav: navigator 모양({ userAgent, maxTouchPoints }), env: { gpu?: 그래픽 칩 이름, skipGpu?: true 면 칩은 안 봄(로컬 시험) }.
 *  휴대폰(또는 태블릿)이면 true. */
export function isPhoneLike(nav = typeof navigator !== 'undefined' ? navigator : null, env = {}) {
  const ua = nav && typeof nav.userAgent === 'string' ? nav.userAgent : '';
  if (!ua) return true;
  const touch = Number(nav.maxTouchPoints);
  const gpuOf = () => (env && 'gpu' in env ? env.gpu : env && env.skipGpu ? '' : readGpu());
  // 안드로이드 태블릿 '데스크톱 보기'(삼성 태블릿 기본)는 글자가 'X11; Linux x86_64' 예요 → 터치 여러 점 + 모바일 그래픽 칩이 보이면 허용
  //   칩 이름을 못 읽으면(WebGL 꺼짐 등) 터치 여러 점만으로 허용해요 — 리눅스 PC 는 거의 터치가 없어요(12-04 검토)
  if (/Linux/i.test(ua) && !/Android|Windows|CrOS|OpenHarmony/i.test(ua)) {
    if (!(touch > 1)) return false;
    const g = String(gpuOf() || '');
    return !g || (MOBILE_GPU.test(g) && !PC_ONLY_GPU.test(g));
  }
  // 화웨이 HarmonyOS 폰은 글자에 Android·iPhone 이 없고 'OpenHarmony … Mobile' 이에요(12-04 검토)
  const phoneUa = /Android|iPhone|iPad|iPod|OpenHarmony/i.test(ua) || (/Macintosh/i.test(ua) && touch > 1);
  if (!phoneUa) return false;
  if (Number.isFinite(touch) && touch <= 0) return false;
  return !gpuLooksDesktop(gpuOf());
}

// PC 에서 반응속도 연습을 열려고 하면 뜨는 창 글(12-09 사용자 "반응속도도 PC 안 되게 막아줘") —
// 처음 화면(home.js)과 반응속도 화면(react.js — 기록판 · 결과 화면 단추, 화면 입구)이 같은 글을 써요
export const PRACTICE_PC_TEXT = ['PC에서는 반응속도 연습을 할 수 없습니다.', '모바일에서 이용해주세요.'].join(String.fromCharCode(10));
