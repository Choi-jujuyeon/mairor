// 가림 찾기 모델 속도를 USB로 연결한 안드로이드 태블릿(Chrome)에서 자동으로 잰다.
// 사용: 개발 서버(npm run dev)를 켠 뒤 `npm run occlusion:bench` (Node 22 이상, adb 필요)
//   옵션: --port 3000 --serial <기기 번호> --timeout 420 --cdp-port 9333 --out occlusion-bench-result.json
// 끝나면 occlusion-bench-result.json을 쓰고 요약을 출력한다. 정리(adb reverse · forward, 탭 닫기)까지 한다.
// 종료 코드: 0 성공, 1 측정 실패, 2 사람이 해 줘야 하는 일(케이블 · USB 디버깅 허용 · 잠금 해제 · 개발 서버)
import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdtempSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";

const args = process.argv.slice(2);
const option = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
};
const PORT = Number(option("port", "3000"));
const CDP_PORT = Number(option("cdp-port", "9333"));
const TIMEOUT_S = Number(option("timeout", "420"));
const OUT = option("out", "occlusion-bench-result.json");
// 시험용: 기기 없이 이 PC의 Chrome으로 같은 흐름(원격 디버깅 연결 → 진행 상태 읽기 → 결과 저장)을 확인한다
const LOCAL = args.includes("--local-chrome");
const PAGE = "/debug/occlusion-bench";
const MODEL_BYTES = 26321817;

const say = (text) => console.log(`[측정] ${text}`);
const needHuman = (text) => {
  console.error(`[사람 도움 필요] ${text}`);
  process.exitCode = 2;
};
const fail = (text) => {
  console.error(`[측정 실패] ${text}`);
  process.exitCode = process.exitCode || 1;
};
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

if (Number(process.versions.node.split(".")[0]) < 22) {
  fail(`Node 22 이상이 필요합니다(지금 ${process.versions.node}). Node를 올린 뒤 다시 실행하세요`);
  process.exit(1);
}

function findAdb() {
  if (process.env.ADB) return process.env.ADB;
  const exe = process.platform === "win32" ? "adb.exe" : "adb";
  const candidates = [
    join(homedir(), "platform-tools", exe),
    join(process.env.LOCALAPPDATA ?? "", "Android", "Sdk", "platform-tools", exe),
    join(homedir(), "Library", "Android", "sdk", "platform-tools", exe),
    join(homedir(), "Android", "Sdk", "platform-tools", exe),
  ];
  try {
    execFileSync(exe, ["version"], { stdio: "ignore" });
    return exe;
  } catch {
    return candidates.find((path) => existsSync(path)) ?? null;
  }
}

const ADB = LOCAL ? null : findAdb();
if (!LOCAL && !ADB) {
  needHuman(
    "adb를 찾지 못했습니다. Android Platform Tools를 설치하고 PATH에 넣거나 ADB 환경 변수에 adb 경로를 적어 주세요",
  );
  process.exit(2);
}

const run = (list, options = {}) =>
  execFileSync(ADB, list, { encoding: "utf8", timeout: 30000, ...options }).toString();

// 연결된 기기 하나를 고른다
let device = null;
if (!LOCAL) {
  const lines = run(["devices"])
    .split("\n")
    .slice(1)
    .map((l) => l.trim())
    .filter(Boolean);
  const devices = lines.map((l) => l.split(/\s+/)).map(([serial, state]) => ({ serial, state }));
  const ready = devices.filter((d) => d.state === "device");
  const wanted = option("serial", null);
  if (devices.some((d) => d.state === "unauthorized") && ready.length === 0) {
    needHuman(
      "태블릿 화면에 'USB 디버깅을 허용하시겠습니까?' 창이 떠 있습니다. '허용'을 누른 뒤 다시 실행하세요",
    );
    process.exit(2);
  }
  if (ready.length === 0) {
    needHuman(
      `연결된 기기가 없습니다(adb devices: ${devices.map((d) => `${d.serial}:${d.state}`).join(", ") || "비어 있음"}). USB 케이블을 연결하고 개발자 옵션의 USB 디버깅을 켠 뒤 다시 실행하세요`,
    );
    process.exit(2);
  }
  device = wanted ? ready.find((d) => d.serial === wanted) : ready.length === 1 ? ready[0] : null;
  if (!device) {
    needHuman(
      `기기가 ${ready.length}대입니다. --serial <기기 번호>로 하나를 고르세요: ${ready.map((d) => d.serial).join(", ")}`,
    );
    process.exit(2);
  }
}
const dev = (list, options) => (LOCAL ? "" : run(["-s", device.serial, ...list], options));
if (LOCAL) say("시험용: 이 PC의 Chrome으로 측정합니다(--local-chrome)");
else
  say(
    `기기: ${device.serial} (${dev(["shell", "getprop", "ro.product.model"]).trim()}, Android ${dev(["shell", "getprop", "ro.build.version.release"]).trim()})`,
  );

let localChrome = null;
let tabId = null;
async function cleanup() {
  try {
    if (tabId) await fetch(`http://127.0.0.1:${CDP_PORT}/json/close/${tabId}`);
  } catch {
    // 탭이 이미 닫혔으면 넘어간다
  }
  localChrome?.kill();
  for (const list of [
    ["forward", "--remove", `tcp:${CDP_PORT}`],
    ["reverse", "--remove", `tcp:${PORT}`],
  ]) {
    try {
      dev(list, { stdio: "ignore" });
    } catch {
      // 설정이 없었으면 넘어간다
    }
  }
}

async function main() {
  // 개발 서버와 모델 파일
  try {
    const page = await fetch(`http://localhost:${PORT}${PAGE}`, {
      signal: AbortSignal.timeout(90000),
    });
    if (!page.ok) throw new Error(`HTTP ${page.status}`);
  } catch (e) {
    needHuman(
      `개발 서버(http://localhost:${PORT}${PAGE})에 연결하지 못했습니다(${e.message}). frontend 폴더에서 npm run dev를 켜 둔 상태로 다시 실행하세요`,
    );
    return;
  }
  const model = await fetch(`http://localhost:${PORT}/models/occlusion_bisenet.v1.web.fp16.onnx`, {
    method: "HEAD",
  });
  const size = Number(model.headers.get("content-length"));
  if (!model.ok || size !== MODEL_BYTES) {
    fail(
      `모델 파일이 맞지 않습니다(받은 크기 ${size ?? "없음"}, 기대 ${MODEL_BYTES}). Git LFS를 받지 않았을 수 있습니다: 저장소 루트에서 git lfs pull 후 frontend에서 npm run dev를 다시 켜세요`,
    );
    return;
  }
  if (
    !LOCAL &&
    !dev(["shell", "pm", "list", "packages", "com.android.chrome"]).includes("com.android.chrome")
  ) {
    fail("태블릿에 Chrome(com.android.chrome)이 없습니다");
    return;
  }

  // 화면 켜기 · 잠금 확인
  if (!LOCAL) dev(["shell", "input", "keyevent", "KEYCODE_WAKEUP"]);
  for (let waited = 0; !LOCAL; waited += 3) {
    const locked = /isKeyguardShowing=true/.test(dev(["shell", "dumpsys", "window"]));
    if (!locked) break;
    if (waited === 0)
      needHuman(
        "태블릿 화면이 잠겨 있습니다. 잠금을 풀어 주세요(기다리는 중, 최대 2분). 측정 중에는 화면이 꺼지지 않게 두세요",
      );
    if (waited >= 120) {
      fail("2분 안에 잠금이 풀리지 않았습니다");
      process.exitCode = 2;
      return;
    }
    await sleep(3000);
  }
  process.exitCode = 0;

  const url = `http://localhost:${PORT}${PAGE}?auto=1&t=${Date.now()}`;
  if (LOCAL) {
    const chrome = [
      process.env.CHROME,
      "C:/Program Files/Google/Chrome/Application/chrome.exe",
      "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
      "google-chrome",
    ].find((path) => path && (path === "google-chrome" || existsSync(path)));
    const dir = mkdtempSync(join(tmpdir(), "occ-bench-"));
    localChrome = spawn(
      chrome,
      [
        `--remote-debugging-port=${CDP_PORT}`,
        `--user-data-dir=${dir}`,
        "--no-first-run",
        "--no-default-browser-check",
        "--headless=new",
        url,
      ],
      { stdio: "ignore" },
    );
    say("PC Chrome(화면 없이)에서 측정 화면을 열었습니다");
  } else {
    dev(["reverse", `tcp:${PORT}`, `tcp:${PORT}`]);
    dev(["forward", `tcp:${CDP_PORT}`, "localabstract:chrome_devtools_remote"]);
    dev(["shell", `am start -a android.intent.action.VIEW -d '${url}' com.android.chrome`]);
    say(
      "태블릿 Chrome에서 측정 화면을 열었습니다. 끝날 때까지 화면을 켜 두세요(WebGPU와 wasm 각각 몇십 초)",
    );
  }

  // 열린 탭을 찾는다
  let tab = null;
  for (let i = 0; i < 30 && !tab; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${CDP_PORT}/json/list`)).json();
      tab = list.find((t) => t.type === "page" && t.url.includes(PAGE));
    } catch {
      // Chrome이 아직 디버그 포트를 열지 않았다
    }
    if (!tab) await sleep(1000);
  }
  if (!tab) {
    fail("태블릿 Chrome 탭을 찾지 못했습니다(원격 디버깅 연결 실패)");
    return;
  }
  tabId = tab.id;

  const ws = new WebSocket(tab.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.onopen = resolve;
    ws.onerror = () => reject(new Error("원격 디버깅 연결 실패"));
  });
  let seq = 0;
  const evaluate = (expression) =>
    new Promise((resolve, reject) => {
      const id = ++seq;
      const timer = setTimeout(() => reject(new Error("응답 없음")), 15000);
      const onMessage = (event) => {
        const data = JSON.parse(event.data);
        if (data.id !== id) return;
        clearTimeout(timer);
        ws.removeEventListener("message", onMessage);
        resolve(data.result?.result?.value);
      };
      ws.addEventListener("message", onMessage);
      ws.send(
        JSON.stringify({
          id,
          method: "Runtime.evaluate",
          params: { expression, returnByValue: true },
        }),
      );
    });

  const started = Date.now();
  let lastState = "";
  let result = null;
  while (Date.now() - started < TIMEOUT_S * 1000) {
    const value = await evaluate(
      "JSON.stringify({ state: window.__OCC_BENCH_STATE__ || '', done: !!(window.__OCC_BENCH__ && window.__OCC_BENCH__.done) })",
    ).catch(() => null);
    if (value) {
      const { state, done } = JSON.parse(value);
      if (state && state !== lastState) {
        say(state);
        lastState = state;
      }
      if (done) {
        result = JSON.parse(await evaluate("JSON.stringify(window.__OCC_BENCH__)"));
        break;
      }
    }
    await sleep(2000);
  }
  ws.close();
  if (!result) {
    fail(
      `${TIMEOUT_S}초 안에 측정이 끝나지 않았습니다(마지막 상태: ${lastState || "없음"}). 태블릿 화면이 꺼졌거나 Chrome이 백그라운드로 갔는지 확인하세요`,
    );
    return;
  }

  writeFileSync(OUT, JSON.stringify(result, null, 2));
  say(`결과 파일: ${OUT}`);
  console.log("\n방식    입력  열기ms  가운데ms  90%ms   결과");
  for (const r of result.runs) {
    const cell = (v) => String(v ?? "-").padStart(7);
    console.log(
      `${r.provider.padEnd(7)} ${String(r.size).padEnd(5)} ${cell(r.loadMs)} ${cell(r.runMs?.median)} ${cell(r.runMs?.p90)}   ${r.ok ? "정상" : `실패: ${r.error}`}`,
    );
  }
  const gpu = result.env.gpu;
  console.log(
    `\nWebGPU: api=${gpu?.api} adapter=${gpu?.adapter} ${gpu?.vendor ?? ""} ${gpu?.architecture ?? ""}`,
  );
  console.log(`기기: ${result.env.userAgent}`);
  if (result.error) fail(`화면 안 오류: ${result.error}`);
}

try {
  await main();
} catch (e) {
  fail(e instanceof Error ? e.message : String(e));
} finally {
  await cleanup();
}
