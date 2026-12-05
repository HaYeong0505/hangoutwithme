// ===== Nginx 켜기 · 끄기 · 다시 읽기 =====
// npm run nginx:start   → 설정 파일을 만들고(틀의 {{ROOT}} = 이 프로젝트 폴더) 검사한 뒤 Nginx를 켬
// npm run nginx:stop    → Nginx를 끔
// npm run nginx:reload  → 켜진 Nginx가 바뀐 설정을 다시 읽음
// Nginx 위치는 C:\nginx (다른 곳이면 .env에 NGINX_DIR=경로)
// 순서: XAMPP MySQL Start → npm start (Node, 3000번) → npm run nginx:start (80번) → 터널은 http://localhost:80 으로
const fs = require("fs");
const path = require("path");
const { execFileSync, spawn } = require("child_process");
try { process.loadEnvFile(path.join(__dirname, "..", ".env")); } catch (e) { /* .env 없음 */ }

const DIR = path.resolve(process.env.NGINX_DIR || "C:\\nginx");
const EXE = path.join(DIR, "nginx.exe");
const CONF = "conf/hangoutwithme.conf";                       // DIR 기준
const ROOT = path.resolve(__dirname, "..").replace(/\\/g, "/"); // Nginx는 경로에 / 를 씀
const args = extra => ["-p", DIR.replace(/\\/g, "/") + "/", "-c", CONF, ...extra];
const run = extra => execFileSync(EXE, args(extra), { cwd: DIR, stdio: "pipe", encoding: "utf8" });

function writeConf() {
  const t = fs.readFileSync(path.join(__dirname, "nginx.conf.template"), "utf8").split("{{ROOT}}").join(ROOT);
  fs.writeFileSync(path.join(DIR, CONF), t);
  try { run(["-t"]); } catch (e) { throw new Error("설정 검사 실패:\n" + (e.stderr || e.message)); } // nginx -t = 설정 문법 검사
}

const cmd = process.argv[2];
try {
  if (!fs.existsSync(EXE)) throw new Error(`${EXE}가 없어요. nginx.org에서 Windows용을 받아 C:\\nginx에 풀어 주세요. (다른 곳이면 .env에 NGINX_DIR)`);
  if (cmd === "start") {
    writeConf();
    const p = spawn(EXE, args([]), { cwd: DIR, detached: true, stdio: "ignore", windowsHide: true }); // 창 없이 따로 실행
    p.unref();
    console.log(`[Nginx] 켰어요: http://localhost  (화면 파일: ${ROOT})`);
    console.log("[Nginx] Node 서버(npm start)도 켜져 있어야 해요. 관리자는 http://localhost:3000 으로 직접 접속해요.");
  } else if (cmd === "stop") {
    run(["-s", "quit"]);
    console.log("[Nginx] 껐어요.");
  } else if (cmd === "reload") {
    writeConf(); run(["-s", "reload"]);
    console.log("[Nginx] 설정을 다시 읽었어요.");
  } else console.log("쓰는 법: node nginx/nginx.js start | stop | reload");
} catch (e) {
  console.error("[Nginx]", (e.stderr || e.message || "").trim());
  process.exit(1);
}
