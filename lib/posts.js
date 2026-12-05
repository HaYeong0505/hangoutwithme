// ===== 모집글 (posts · post_roles 표) =====
// 찾기 · 화면용 모양으로 바꾸기 · 지우기 · 관련된 사람 · 모집 직무(직무별 인원 · 다 구함)
const fs = require("fs");
const path = require("path");
const { UPLOAD_DIR } = require("./config");
const { memOf } = require("./team");
const { db } = require("../db");

// POST_SQL = 모집글 + 공모전 이름(ctitle) + 팀장 이름(owner_name) + 팀원 수(cnt, 팀장 포함)
//   예전에 posts 표에 있던 칸 이름(ctitle · owner_name)을 그대로 붙여 줘서 아래 코드가 덜 바뀜
const POST_SQL = `SELECT p.*, c.t ctitle, c.d cdeadline, u.name owner_name, (SELECT COUNT(*) FROM team_members m WHERE m.pid=p.id) cnt
  FROM posts p JOIN contests c ON c.id=p.contest_id JOIN users u ON u.id=p.owner`;
const findPost = async id => (await db.prepare(POST_SQL + " WHERE p.id=?").get(id));
// 탈퇴한 회원의 모집글은 게시판에서 숨김
const VISIBLE = `(SELECT status FROM users WHERE id=p.owner) NOT IN ('withdrawn','purged')`;
// postOut(모집글, 보는 사람) = DB의 모집글을 화면용 모양으로 바꿈 (mine = 내가 만든 글인지 등)
//   화면(js/)이 쓰던 모양 그대로: need 직무 이름 · slots 직무별 인원 · mem ["이름(직무)"]
async function postOut(p, u) {
  const mine = !!u && p.owner === u.id, slots = (await slotsOf(p));
  return {
    id: p.id, owner: p.owner, ownerName: p.owner_name, cid: p.contest_id, ctitle: p.ctitle, name: p.name, lv: p.lv, cond: p.cond,
    desc: p.descr || "", // [게시판] 팀 설명
    max: p.max, need: slots.map(s => s.r), slots, mem: (await memOf(p)).map(x => `${x.n}(${x.r})`), status: p.status,
    done: !!p.done_at, // [마이페이지] 프로젝트 완료됨
    blinded: !!p.blinded, blindReason: mine || (u && u.role === "admin") ? p.blind_reason : undefined, mine,
  };
}
// deletePost(모집글) = 모집글 지우기. 직무 · 팀원 · 지원 · 초대 · 후기 · 팀채팅 기록은 DB가 같이 지움 (ON DELETE CASCADE)
//   uploads/ 폴더의 실제 파일은 DB가 못 지우니까 여기서 지움
async function deletePost(p) {
  const fids = (await db.prepare("SELECT id FROM files WHERE pid=?").all(p.id)).map(f => f.id);
  (await db.prepare("DELETE FROM posts WHERE id=?").run(p.id));
  for (const fid of fids) fs.rm(path.join(UPLOAD_DIR, fid), { force: true }, () => {});
}
// postPeople(모집글) = 그 글과 관련된 사람 (팀장 빼고): 팀원 + 대기·합격 전 지원자 + 답을 기다리는 초대
const postPeople = async p => new Set([...(await memOf(p)).map(m => m.uid),
  ...(await db.prepare("SELECT uid FROM apps WHERE pid=? AND st IN ('w','p')").all(p.id)).map(x => x.uid),
  ...(await db.prepare("SELECT to_uid uid FROM invites WHERE pid=? AND status='w'").all(p.id)).map(x => x.uid)].filter(u => u !== p.owner));
// [모집 직무] slotsOf(모집글) = [{r 직무, n 뽑을 인원, done 다 구함}] (화면에 보이는 순서) / needOf = 직무 이름만
const slotsOf = async p => (await db.prepare("SELECT role, headcount, filled FROM post_roles WHERE pid=? ORDER BY sort").all(p.id))
  .map(s => ({ r: s.role, n: s.headcount, done: !!s.filled }));
const needOf = async p => (await slotsOf(p)).map(s => s.r);
// openRole(모집글, 직무) = 아직 뽑는 직무인지 (팀장이 '다 구함'을 체크하지 않은 직무)
const openRole = async (p, role) => !!(await db.prepare("SELECT 1 FROM post_roles WHERE pid=? AND role=? AND filled=0").get(p.id, role));
// setSlots(팀 번호, slots) = 모집 직무를 통째로 바꾸기
async function setSlots(pid, slots) {
  (await db.prepare("DELETE FROM post_roles WHERE pid=?").run(pid));
  for (const [i, s] of slots.entries()) (await db.prepare("INSERT INTO post_roles (pid,role,headcount,filled,sort) VALUES (?,?,?,?,?)").run(pid, s.r, s.n, s.done ? 1 : 0, i));
}

module.exports = { POST_SQL, findPost, VISIBLE, postOut, deletePost, postPeople, slotsOf, needOf, openRole, setSlots };
