// ===== 서버를 켤 때 한 번 하는 일 =====
// 마지막 접속 기록 채우기 · 시드 데이터(공모전 · 관리자) 있는지 확인(넣지는 않음) · 고유 링크 코드 채우기 · 1시간마다 계정 상태 정리
// server.js가 DB 준비(init) 뒤에 await startup() 으로 부름
const fs = require("fs");
const path = require("path");
const { UPLOAD_DIR, UPLOAD_DIRS, teamFilePath } = require("./config");
const { newCode, sweep } = require("./users");
const { now } = require("./util");
const { db } = require("../db");
require("./config"); // .env를 먼저 읽음

async function startup() {
  // 기존 회원은 마지막 접속 기록이 없을 수 있으니 지금 시각으로 채워서 바로 휴면이 되지 않게 함
  (await db.prepare("UPDATE users SET last_login=? WHERE last_login IS NULL").run(now()));

  // 시드 데이터(공모전 · 관리자)는 서버가 넣지 않음. 비어 있으면 넣는 법만 알려 줌
  if (!(await db.prepare("SELECT 1 FROM contests LIMIT 1").get()))
    console.warn("[안내] 공모전이 없어요. npm run seed:contests 를 한 번 실행하세요. (Docker는 npm run docker:seed)");
  // 관리자 계정은 서버가 만들지 않음 (코드에 계정 · 비밀번호를 두지 않으려고). 없으면 만드는 법만 알려 줌 → db/seed-admin.js
  if (!(await db.prepare("SELECT 1 FROM users WHERE role='admin'").get()))
    console.warn("[안내] 관리자 계정이 없어요. .env에 ADMIN_PW=비밀번호 를 적고 npm run seed:admin 을 한 번 실행하세요.");

  (await moveOldUploads());

  // [초대] 고유 링크 코드가 없는 회원에게 코드를 채워 줌 (newCode는 lib/data.js)
  for (const u of (await db.prepare("SELECT id FROM users WHERE link_code IS NULL").all())) (await db.prepare("UPDATE users SET link_code=? WHERE id=?").run((await newCode()), u.id));

  // 계정 상태 정리(sweep, lib/data.js): 지금 한 번 하고 1시간마다
  (await sweep());
  setInterval(() => sweep().catch(e => console.error("[정리] 실패:", e.message)), 60 * 60 * 1000); // 1시간마다
}

// moveOldUploads() = 예전처럼 uploads/ 바로 아래에 있는 파일을 용도별 폴더로 옮김 (DB가 가리키는 파일만)
//   팀채팅 파일 → uploads/library · uploads/notice (files.folder) / 프로필 사진 → uploads/profile
//   이미 옮긴 파일 · DB가 모르는 파일(직접 넣은 백업 등)은 건드리지 않음
async function moveOldUploads() {
  let n = 0;
  const move = (name, to) => {
    const from = path.join(UPLOAD_DIR, name);
    if (!fs.existsSync(from) || fs.existsSync(to)) return;
    // 옮기지 못해도(폴더 권한 문제 등) 서버는 켜져야 함 → 알려만 주고 그 파일은 그대로 둠 (열 때 못 찾을 수 있음)
    try { fs.renameSync(from, to); n++; } catch (e) { console.warn(`[업로드] ${name} 을(를) 옮기지 못했어요: ${e.code || e.message}`); }
  };
  for (const f of (await db.prepare("SELECT id, folder FROM files").all())) move(f.id, teamFilePath(f));
  for (const p of (await db.prepare("SELECT photo FROM profiles WHERE photo IS NOT NULL").all())) move(p.photo, path.join(UPLOAD_DIRS.profile, p.photo));
  if (n) console.log(`[업로드] 예전 파일 ${n}개를 용도별 폴더(library · notice · profile)로 옮겼어요.`);
}

module.exports = { startup };
