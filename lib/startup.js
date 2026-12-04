// ===== 서버를 켤 때 한 번 하는 일 =====
// 마지막 접속 기록 채우기 · 관리자 계정 자동 생성 · 고유 링크 코드 채우기 · 1시간마다 계정 상태 정리
const bcrypt = require("bcrypt");
require("./config"); // .env를 먼저 읽음
const { now } = require("./util");
const { db, newCode, sweep } = require("./data");

// 기존 회원은 마지막 접속 기록이 없을 수 있으니 지금 시각으로 채워서 바로 휴면이 되지 않게 함
db.prepare("UPDATE users SET last_login=? WHERE last_login IS NULL").run(now());

// ===== 관리자 계정 자동 생성 =====
// 새로 받은 사람(빈 data.db)도 바로 관리자 화면을 쓸 수 있게, 관리자가 한 명도 없으면 admin 계정을 만듦
// 비밀번호: 환경변수 ADMIN_PW가 있으면 그 값, 없으면 1 (관리자 로그인은 이 PC의 localhost에서만 됨)
if (!db.prepare("SELECT 1 FROM users WHERE role='admin'").get()) {
  if (db.prepare("SELECT 1 FROM users WHERE id='admin'").get()) {
    console.warn("[주의] 'admin' ID를 일반 회원이 쓰고 있어서 관리자 계정을 자동으로 만들지 못했어요.");
  } else {
    const t = new Date().toISOString();
    db.prepare("INSERT INTO users (id,name,email,hash,role,status,last_login,created_at) VALUES ('admin','admin','admin@example.com',?,'admin','active',?,?)")
      .run(bcrypt.hashSync(process.env.ADMIN_PW || "1", 10), t, t);
    console.log(`관리자 계정을 만들었어요. ID: admin / 비밀번호: ${process.env.ADMIN_PW ? "(ADMIN_PW에 적은 값)" : "1"} — http://localhost 에서만 로그인돼요.`);
  }
}

// [초대] 고유 링크 코드가 없는 회원에게 코드를 채워 줌 (newCode는 lib/data.js)
for (const u of db.prepare("SELECT id FROM users WHERE link_code IS NULL").all()) db.prepare("UPDATE users SET link_code=? WHERE id=?").run(newCode(), u.id);

// 계정 상태 정리(sweep, lib/data.js): 지금 한 번 하고 1시간마다
sweep();
setInterval(sweep, 60 * 60 * 1000); // 1시간마다

