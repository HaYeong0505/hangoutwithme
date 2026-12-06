// ===== 회원 (users 표) =====
// 찾기 · 화면에 보낼 정보 · 고유 링크 코드 · 탈퇴 · 개인정보 파기 · 계정 상태 정리(sweep)
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { UPLOAD_DIRS, DORMANT_DAYS, PURGE_DAYS } = require("./config");
const { now, daysAgo } = require("./util");
const { db } = require("../db");

// [초대] 회원마다 고유 링크 코드 (예: 링크 …/#u/a8F3k2Qz). 아이디를 드러내지 않으려고 무작위 8글자를 따로 만듦
// newCode() = 아직 아무도 안 쓰는 8글자 코드
async function newCode() {
  for (;;) {
    const c = crypto.randomBytes(9).toString("base64url").replace(/[-_]/g, "").slice(0, 8);
    if (c.length === 8 && !(await db.prepare("SELECT 1 FROM users WHERE link_code=?").get(c))) return c;
  }
}
// 자주 쓰는 찾기: findUser(아이디) 회원 · findPost(번호) 모집글 · findApp(번호) 지원서
const findUser = async id => (await db.prepare("SELECT * FROM users WHERE id=?").get(id));
const pub = u => ({ id: u.id, name: u.name, email: u.email, role: u.role || "user", code: u.link_code || "" }); // 해시는 응답에 넣지 않기 (code = [초대] 내 고유 링크 코드)
// 탈퇴 회원 개인정보 파기: 이름·이메일·비밀번호를 지우고 기록에는 '탈퇴한 회원'으로 남김
//   이름은 모든 표가 users에서 가져오니까 users만 바꾸면 모집글 · 채팅 · 지원서에도 '탈퇴한 회원'으로 보임
const GONE = "탈퇴한 회원";
async function purgeUser(id) {
  (await db.prepare("UPDATE users SET name=?, email='', hash='', status='purged', reason=NULL, until=NULL WHERE id=?").run(GONE, id));
  const ph = (await db.prepare("SELECT photo FROM profiles WHERE uid=?").get(id)); // [마이페이지] 프로필 사진 파일도 파기
  if (ph && ph.photo) fs.rm(path.join(UPLOAD_DIRS.profile, ph.photo), { force: true }, () => {});
  (await db.prepare("DELETE FROM profiles WHERE uid=?").run(id)); // [마이페이지] 프로필도 파기
  (await db.prepare("DELETE FROM notis WHERE uid=?").run(id)); // [공지·알림] 알림도 파기
  (await db.prepare("DELETE FROM bookmarks WHERE uid=?").run(id)); // [찜] 찜 목록도 파기
}
// 상태 자동 정리: 정지 기간 만료 → 해제, 미접속 → 휴면, 탈퇴 후 기간 경과 → 파기
async function sweep() {
  (await db.prepare("UPDATE users SET status='active', reason=NULL, until=NULL WHERE status='suspended' AND until<=?").run(now()));
  (await db.prepare(`UPDATE users SET status='dormant', reason=? WHERE status='active' AND role!='admin' AND last_login<=?`)
    .run(`${DORMANT_DAYS}일 이상 미접속`, daysAgo(DORMANT_DAYS)));
  for (const u of (await db.prepare("SELECT id FROM users WHERE status='withdrawn' AND withdrawn_at<=?").all(daysAgo(PURGE_DAYS)))) (await purgeUser(u.id));
}
// withdraw(아이디, 사유) = 탈퇴 처리 (본인 탈퇴 · 관리자 강제 탈퇴가 같이 씀)
async function withdraw(id, reason) {
  (await db.prepare("UPDATE users SET status='withdrawn', reason=?, until=NULL, withdrawn_at=? WHERE id=?").run(reason, now(), id));
  (await db.prepare("UPDATE apps SET st='x', updated_at=? WHERE uid=? AND st IN ('w','p')").run(now(), id)); // 진행 중인 지원은 취소
}

module.exports = { newCode, findUser, pub, GONE, purgeUser, sweep, withdraw };
