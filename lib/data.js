// ===== DB 도우미 =====
// 여러 API가 같이 쓰는 DB 읽기 · 쓰기 함수 (회원 · 모집글 · 팀원 · 알림 · 채팅 상태)
// 표 정의는 db/schema/*.sql, DB 열기는 db/index.js
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { UPLOAD_DIR, DORMANT_DAYS, PURGE_DAYS } = require("./config");
const { now, daysAgo } = require("./util");

// ===== DB =====
// MariaDB 접속 · 표 만들기는 db/index.js (설명: docs/db-design.md). 서버를 켤 때 server.js가 init()을 먼저 부름
// DB 함수는 결과를 기다려야 해서 모두 async. 쓰는 쪽에서 await findUser(...) 처럼 씀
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
// POST_SQL = 모집글 + 공모전 이름(ctitle) + 팀장 이름(owner_name) + 팀원 수(cnt, 팀장 포함)
//   예전에 posts 표에 있던 칸 이름(ctitle · owner_name)을 그대로 붙여 줘서 아래 코드가 덜 바뀜
const POST_SQL = `SELECT p.*, c.t ctitle, c.d cdeadline, u.name owner_name, (SELECT COUNT(*) FROM team_members m WHERE m.pid=p.id) cnt
  FROM posts p JOIN contests c ON c.id=p.contest_id JOIN users u ON u.id=p.owner`;
const findPost = async id => (await db.prepare(POST_SQL + " WHERE p.id=?").get(id));
const findApp = async id => (await db.prepare("SELECT a.*, u.name uname FROM apps a JOIN users u ON u.id=a.uid WHERE a.id=?").get(id)); // uname = 지원자 이름
const pub = u => ({ id: u.id, name: u.name, email: u.email, role: u.role || "user", code: u.link_code || "" }); // 해시는 응답에 넣지 않기 (code = [초대] 내 고유 링크 코드)

// ===== 팀원 · 모집 직무 (team_members · member_roles · post_roles 표) =====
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

// 탈퇴 회원 개인정보 파기: 이름·이메일·비밀번호를 지우고 기록에는 '탈퇴한 회원'으로 남김
//   이름은 모든 표가 users에서 가져오니까 users만 바꾸면 모집글 · 채팅 · 지원서에도 '탈퇴한 회원'으로 보임
const GONE = "탈퇴한 회원";
async function purgeUser(id) {
  (await db.prepare("UPDATE users SET name=?, email='', hash='', status='purged', reason=NULL, until=NULL WHERE id=?").run(GONE, id));
  const ph = (await db.prepare("SELECT photo FROM profiles WHERE uid=?").get(id)); // [마이페이지] 프로필 사진 파일도 파기
  if (ph && ph.photo) fs.rm(path.join(UPLOAD_DIR, ph.photo), { force: true }, () => {});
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

// ===== 마이페이지: 개인 프로필 =====
const EMPTY_PROF = { aff: "", aw: [], car: [], pf: [] };
const arr = s => { try { const v = JSON.parse(s || "[]"); return Array.isArray(v) ? v : []; } catch { return []; } };
// 이 회원의 프로필 (저장한 적 없으면 빈 프로필)
async function profOf(uid) {
  const p = (await db.prepare("SELECT * FROM profiles WHERE uid=?").get(uid));
  return p ? { aff: p.aff || "", aw: arr(p.aw), car: arr(p.car), pf: arr(p.pf),
    photo: p.photo ? p.photo.slice(0, 8) : "" } : { ...EMPTY_PROF }; // photo: 사진이 있으면 짧은 버전 글자 (바꾸면 달라져서 새 사진이 보임)
}

// ratingOf(회원) = 받은 별점 평균 (소수 첫째 자리, 없으면 0)
async function ratingOf(uid) {
  const r = (await db.prepare("SELECT AVG(stars) a FROM reviews WHERE to_uid=?").get(uid));
  return r && r.a ? Math.round(r.a * 10) / 10 : 0;
}

// ===== [공지·알림] 사이트 공지사항(📢) · 내 알림함(🔔) =====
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

module.exports = { db, newCode, findUser, POST_SQL, findPost, findApp, pub, memOf, teamSize, inTeam, addMember, slotsOf, needOf, openRole, setSlots, GONE, purgeUser, sweep, withdraw, VISIBLE, postOut, deletePost, postPeople, EMPTY_PROF, arr, profOf, ratingOf, notify, tn, chatState, chatUntil };
