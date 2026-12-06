// ===== 관리자 계정 만들기 (처음 한 번만 직접 실행하는 시드 스크립트) =====
// 서버(server.js)는 관리자 계정을 만들지 않음. 새 DB를 쓸 때 프로젝트 폴더에서 한 번:
//   npm run seed:admin
// 값은 환경변수(.env)에서 읽음 — 비밀번호를 코드나 GitHub에 적지 않으려고:
//   ADMIN_PW=비밀번호      (필수. 없으면 만들지 않고 멈춤)
//   ADMIN_ID=admin        (선택, 기본 admin)
//   ADMIN_EMAIL=주소       (선택, 기본 admin@example.com)
// - 관리자가 이미 있으면 아무것도 안 하고 끝남 (여러 번 실행해도 안전)
// - 비밀번호는 bcrypt 해시로만 저장. 관리자 로그인은 서버를 켠 PC의 http://localhost:3000 에서만 됨
// - 이미 만들어진 계정의 비밀번호는 이 스크립트로 안 바뀜 (마이페이지 → 비밀번호 변경)
const path = require("path");
try { process.loadEnvFile(path.join(__dirname, "..", ".env")); } catch (e) { /* .env 없음 → 환경변수만 */ }
const bcrypt = require("bcrypt");
const { db, createSchema, CONFIG } = require("./index");

async function main() {
  const id = (process.env.ADMIN_ID || "admin").trim(), pw = process.env.ADMIN_PW || "", email = (process.env.ADMIN_EMAIL || "admin@example.com").trim();
  if (!pw) throw new Error(".env에 ADMIN_PW=비밀번호 를 적고 다시 실행해 주세요. (비밀번호를 코드에 적지 않으려고 꼭 환경변수로 받아요)");
  if (!/^[A-Za-z0-9]{4,16}$/.test(id)) throw new Error("ADMIN_ID는 영문 · 숫자 4~16자여야 해요.");
  await createSchema(); // 표가 없으면 만듦 (이미 있으면 그대로)
  if (await db.prepare("SELECT 1 FROM users WHERE role='admin'").get()) { console.log(`[관리자] ${CONFIG.database}에 관리자 계정이 이미 있어요. 아무것도 바꾸지 않았어요.`); return; }
  if (await db.prepare("SELECT 1 FROM users WHERE LOWER(id)=LOWER(?)").get(id)) throw new Error(`'${id}' ID를 일반 회원이 쓰고 있어요. ADMIN_ID를 다른 값으로 해 주세요.`);
  const t = new Date().toISOString();
  await db.prepare("INSERT INTO users (id,name,email,hash,role,status,last_login,created_at) VALUES (?,?,?,?,'admin','active',?,?)")
    .run(id, id, email, await bcrypt.hash(pw, 10), t, t);
  console.log(`[관리자] 만들었어요. ID: ${id} (비밀번호는 .env의 ADMIN_PW). http://localhost:3000 에서만 로그인돼요.`);
}

main().catch(e => { console.error("[관리자] 실패:", e.message); process.exitCode = 1; }).finally(() => db.pool.end());
