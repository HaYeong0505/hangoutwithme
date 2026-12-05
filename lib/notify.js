// ===== [공지·알림] 🔔 알림 만들기 (notis 표) =====
// 어느 API에서든 notify(받는 사람, 글자, 갈 주소)로 알림을 만듦. 언제 쓰는지는 docs/notice.md
const { findUser } = require("./users");
const { now } = require("./util");
const { db } = require("../db");

// notify(받는 사람 ID, 글자, 누르면 갈 주소) = 알림 하나 만들기. 예시 팀원(ID 없음)·탈퇴·파기된 회원은 건너뜀. 한 사람당 최근 100개만 보관
async function notify(uid, text, link = "") {
  const u = uid && (await findUser(uid));
  if (!u || ["withdrawn", "purged"].includes(u.status)) return;
  (await db.prepare("INSERT INTO notis (uid,text,link,created_at) VALUES (?,?,?,?)").run(u.id, String(text).slice(0, 300), link, now()));
  // 101번째로 새로운 알림부터 지움 (MariaDB는 IN (...) 안에 LIMIT을 못 써서 경계 번호를 먼저 찾음)
  const cut = (await db.prepare("SELECT id FROM notis WHERE uid=? ORDER BY id DESC LIMIT 1 OFFSET 100").get(u.id));
  if (cut) (await db.prepare("DELETE FROM notis WHERE uid=? AND id<=?").run(u.id, cut.id));
}
// tn(모집글) = 알림에 쓰는 팀 이름. 예: "[밤산책 필름]"
const tn = p => "[" + (p ? p.name : "삭제된 팀") + "]";

module.exports = { notify, tn };
