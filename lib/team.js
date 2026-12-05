// ===== 팀원 (team_members · member_roles · team_chat_block 표) =====
// 팀원 목록 · 팀원 수 · 팀원인지 · 팀원으로 넣기 · 이 팀에서의 채팅 상태
const { now } = require("./util");
const { db } = require("../db");

// memOf(모집글) = 팀원 목록. 팀장 먼저, 그다음 합류한 순서
//   [{mid, uid, n 이름, roles ["기획","디자인"], r "기획·디자인" (직무가 없는 팀장은 "팀장"), lead 팀장인지, editor 수정 권한}]
async function memOf(p) {
  // 맡은 직무들은 GROUP_CONCAT으로 한 칸에 이어 붙여 받고(구분 글자 CHAR(31)), 여기서 다시 나눔
  return (await db.prepare(`SELECT m.id mid, m.uid, m.can_edit, u.name n,
      (SELECT GROUP_CONCAT(role ORDER BY role SEPARATOR 0x1f) FROM member_roles r WHERE r.mid=m.id) roles
    FROM team_members m JOIN users u ON u.id=m.uid WHERE m.pid=? ORDER BY m.uid=? DESC, m.id`).all(p.id, p.owner))
    .map(m => { const roles = m.roles ? String(m.roles).split("\x1f") : [];
      return { mid: m.mid, uid: m.uid, n: m.n, roles, r: roles.join("·") || (m.uid === p.owner ? "팀장" : "팀원"), lead: m.uid === p.owner, editor: !!m.can_edit }; });
}
// teamSize(팀 번호) = 지금 팀원 수 (팀장 포함) / inTeam(모집글, 회원) = 팀원인지
const teamSize = async pid => (await db.prepare("SELECT COUNT(*) n FROM team_members WHERE pid=?").get(pid)).n;
const inTeam = async (p, uid) => !!(await db.prepare("SELECT 1 FROM team_members WHERE pid=? AND uid=?").get(p.id, uid));
// addMember(팀 번호, 회원, [직무]) = 팀원으로 넣기 (팀장 · 합격 확인 · 초대 수락이 같이 씀)
async function addMember(pid, uid, roles = []) {
  const mid = (await db.prepare("INSERT INTO team_members (pid,uid,joined_at) VALUES (?,?,?)").run(pid, uid, now())).lastInsertRowid;
  for (const r of new Set(roles.filter(Boolean))) (await db.prepare("INSERT INTO member_roles (mid,role) VALUES (?,?)").run(mid, r));
}
// 이 팀에서의 채팅 상태: global(관리자가 전체 채팅 박탈) > 이 팀의 banned(영구) / suspended(기간 정지) > ok
// [채팅 신고] 기간 정지는 기간이 지나면 여기서 자동으로 풀림
const chatState = async (pid, u) => {
  if (!u) return null;
  if ((u.chat_status || "ok") === "banned") return "global";
  const b = (await db.prepare("SELECT status, until FROM team_chat_block WHERE pid=? AND uid=?").get(pid, u.id));
  if (b && b.status === "suspended" && b.until && b.until <= now()) {
    (await db.prepare("DELETE FROM team_chat_block WHERE pid=? AND uid=?").run(pid, u.id));
    return "ok";
  }
  return b ? b.status : "ok";
};
// chatUntil(팀, 회원) = 기간 정지가 풀리는 시각 (기간 정지가 아니면 "")
const chatUntil = async (pid, uid) => { const b = (await db.prepare("SELECT until FROM team_chat_block WHERE pid=? AND uid=? AND status='suspended'").get(pid, uid)); return b ? b.until : ""; };

module.exports = { memOf, teamSize, inTeam, addMember, chatState, chatUntil };
