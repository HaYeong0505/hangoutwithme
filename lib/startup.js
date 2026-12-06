// ===== 서버를 켤 때 한 번 하는 일 =====
// 마지막 접속 기록 채우기 · 관리자 계정 있는지 확인(만들지는 않음) · 고유 링크 코드 채우기 · 1시간마다 계정 상태 정리
// server.js가 DB 준비(init) 뒤에 await startup() 으로 부름
const { newCode, sweep } = require("./users");
const { now } = require("./util");
const { db } = require("../db");
require("./config"); // .env를 먼저 읽음

async function startup() {
  // 기존 회원은 마지막 접속 기록이 없을 수 있으니 지금 시각으로 채워서 바로 휴면이 되지 않게 함
  (await db.prepare("UPDATE users SET last_login=? WHERE last_login IS NULL").run(now()));

  // 관리자 계정은 서버가 만들지 않음 (코드에 계정 · 비밀번호를 두지 않으려고). 없으면 만드는 법만 알려 줌 → db/seed-admin.js
  if (!(await db.prepare("SELECT 1 FROM users WHERE role='admin'").get()))
    console.warn("[안내] 관리자 계정이 없어요. .env에 ADMIN_PW=비밀번호 를 적고 npm run seed:admin 을 한 번 실행하세요.");

  // [초대] 고유 링크 코드가 없는 회원에게 코드를 채워 줌 (newCode는 lib/data.js)
  for (const u of (await db.prepare("SELECT id FROM users WHERE link_code IS NULL").all())) (await db.prepare("UPDATE users SET link_code=? WHERE id=?").run((await newCode()), u.id));

  // 계정 상태 정리(sweep, lib/data.js): 지금 한 번 하고 1시간마다
  (await sweep());
  setInterval(() => sweep().catch(e => console.error("[정리] 실패:", e.message)), 60 * 60 * 1000); // 1시간마다
}

module.exports = { startup };
