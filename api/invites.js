// ===== API: 회원 고유 링크 · 팀 초대 =====
const express = require("express");
const fs = require("fs");
const path = require("path");
const { UPLOAD_DIR } = require("../lib/config");
const { now, str } = require("../lib/util");
const { db, POST_SQL, findPost, inTeam, addMember, slotsOf, needOf, openRole, GONE, profOf, ratingOf, notify, tn } = require("../lib/data");
const { viewer, requireUser, requireMember, deny } = require("../middleware/auth");
const router = express.Router();

// ===== [초대] 회원 고유 링크 · 팀 초대 =====
// codeOf(붙여넣은 글자) = 링크 전체(…/#u/a8F3k2Qz)나 코드만 붙여넣어도 8글자 코드를 뽑아냄
const codeOf = v => { const m = String(v || "").trim().match(/(?:#u\/)?([A-Za-z0-9]{8})\/?\s*$/); return m ? m[1] : ""; };
const byCode = async code => code ? (await db.prepare("SELECT * FROM users WHERE link_code=?").get(code)) : null;
// linkable(회원) = 링크로 보거나 초대할 수 있는 회원인지 (관리자·정지·차단·탈퇴 회원은 안 됨)
const linkable = u => !!u && u.role !== "admin" && ["active", "dormant"].includes(u.status);
// inviteTeams(나, 상대) = 내가 팀장인 진행 중인 팀 목록 + 그 사람을 초대할 수 있는지 (링크 화면의 '내 팀에 초대'용)
async function inviteTeams(me, to) {
  return Promise.all((await db.prepare(`${POST_SQL} WHERE p.owner=? AND p.done_at IS NULL ORDER BY p.id DESC`).all(me)).map(async p => ({
    id: p.id, name: p.name, ctitle: p.ctitle, need: (await slotsOf(p)).filter(s => !s.done).map(s => s.r), full: p.cnt >= p.max, member: (await inTeam(p, to.id)),
    pending: !!(await db.prepare("SELECT 1 FROM invites WHERE pid=? AND to_uid=? AND status='w'").get(p.id, to.id)) })));
}
// 링크로 회원 보기: 로그인 안 했으면 이름만, 로그인했으면 프로필(소속·경력·수상·포폴·별점)까지. 아이디·이메일은 안 보냄
router.get("/api/u/:code", async (req, res) => {
  const u = (await byCode(String(req.params.code)));
  if (!linkable(u)) return res.status(404).json({ error: "없거나 지금은 사용할 수 없는 링크예요." });
  const me = (await viewer(req));
  if (!me) return res.json({ code: u.link_code, name: u.name, login: false });
  const ph = (await db.prepare("SELECT photo FROM profiles WHERE uid=?").get(u.id));
  res.json({ code: u.link_code, name: u.name, login: true, self: me.id === u.id, photo: !!(ph && ph.photo), ...(await profOf(u.id)),
    rating: (await ratingOf(u.id)), reviews: (await db.prepare("SELECT COUNT(*) n FROM reviews WHERE to_uid=?").get(u.id)).n,
    teams: me.id === u.id ? [] : (await inviteTeams(me.id, u)) });
});
// 링크 화면의 프로필 사진 (로그인한 회원만)
router.get("/api/u/:code/photo", requireUser, async (req, res) => {
  const u = (await byCode(String(req.params.code))), p = linkable(u) && (await db.prepare("SELECT photo FROM profiles WHERE uid=?").get(u.id));
  if (!p || !p.photo) return res.status(404).json({ error: "사진이 없어요." });
  res.set({ "Content-Type": p.photo.endsWith(".png") ? "image/png" : "image/jpeg", "X-Content-Type-Options": "nosniff", "Cache-Control": "private, no-cache" });
  fs.createReadStream(path.join(UPLOAD_DIR, p.photo)).on("error", () => res.status(404).end()).pipe(res);
});
// 팀장: 초대 보내기 {link 고유 링크(또는 코드), role 맡길 직무, msg 30자 이내 메시지}
router.post("/api/teams/:pid/invites", requireMember, async (req, res) => {
  const p = req.team, b = req.body || {};
  if (!req.lead) return deny(res, "팀장만 초대할 수 있어요.");
  if (p.done_at) return res.status(400).json({ error: "완료된 프로젝트에는 초대할 수 없어요." });
  if (p.cnt >= p.max) return res.status(400).json({ error: "정원이 다 찼어요. 모집글 수정에서 최대 인원을 늘린 뒤 초대해 주세요." });
  const to = (await byCode(codeOf(b.link)));
  if (!linkable(to)) return res.status(404).json({ error: "링크를 확인해 주세요. 회원의 고유 링크를 그대로 붙여넣으면 돼요." });
  if (to.id === req.user.id) return res.status(400).json({ error: "나 자신은 초대할 수 없어요." });
  if ((await inTeam(p, to.id))) return res.status(409).json({ error: "이미 이 팀의 팀원이에요." });
  if ((await db.prepare("SELECT 1 FROM invites WHERE pid=? AND to_uid=? AND status='w'").get(p.id, to.id)))
    return res.status(409).json({ error: "이미 초대를 보내고 답을 기다리는 중이에요." });
  const role = str(b.role, 20), msg = String(b.msg || "").trim();
  if (!(await needOf(p)).includes(role)) return res.status(400).json({ error: "맡길 직무를 골라 주세요." });
  if (!(await openRole(p, role))) return res.status(400).json({ error: `${role} 직무는 '다 구함'으로 체크돼 있어요. 모집글 수정에서 체크를 풀거나 다른 직무를 골라 주세요.` }); // [모집 직무]
  if ([...msg].length > 30) return res.status(400).json({ error: "메시지는 30자 이내로 적어 주세요." });
  (await db.prepare("INSERT INTO invites (pid,from_uid,to_uid,role,msg,status,created_at,updated_at) VALUES (?,?,?,?,?, 'w',?,?)")
    .run(p.id, req.user.id, to.id, role, msg, now(), now()));
  (await notify(to.id, `${tn(p)} 팀장 ${req.user.name}님이 ${role} 자리로 팀에 초대했어요${msg ? `: "${msg}"` : "."} 🔔 알림 창 맨 위에서 수락하거나 거절할 수 있어요.`, "#mypage")); // [공지·알림]
  res.json({ ok: true, name: to.name });
});
// 팀장: 이 팀이 보낸 초대 (대기 중 + 최근 처리된 10개)
router.get("/api/teams/:pid/invites", requireMember, async (req, res) => {
  if (!req.lead) return deny(res, "팀장만 볼 수 있어요.");
  const out = i => ({ id: i.id, name: i.uname || GONE, role: i.role, msg: i.msg, st: i.status, at: i.updated_at });
  const q = "SELECT i.*, u.name uname FROM invites i LEFT JOIN users u ON u.id=i.to_uid WHERE i.pid=? AND i.status";
  res.json({ pending: (await db.prepare(q + "='w' ORDER BY i.id DESC").all(req.team.id)).map(out),
    recent: (await db.prepare(q + "!='w' ORDER BY i.updated_at DESC LIMIT 10").all(req.team.id)).map(out) });
});
// 팀장: 대기 중인 초대 취소
router.post("/api/teams/:pid/invites/:id/cancel", requireMember, async (req, res) => {
  if (!req.lead) return deny(res, "팀장만 취소할 수 있어요.");
  const r = (await db.prepare("UPDATE invites SET status='c', updated_at=? WHERE id=? AND pid=? AND status='w'").run(now(), +req.params.id, req.team.id));
  if (!r.changes) return res.status(404).json({ error: "이미 처리된 초대예요." });
  res.json({ ok: true });
});
// 내가 받은 초대 (대기 중인 것만). 팀 이름·공모전·보낸 사람·직무·메시지 + 지금 수락할 수 있는지(full/done)
router.get("/api/my/invites", requireUser, async (req, res) => {
  res.json((await db.prepare(`SELECT i.*, p.name pname, c.t ctitle, p.max, p.done_at, u.name fname,
      (SELECT COUNT(*) FROM team_members m WHERE m.pid=p.id) cnt FROM invites i
      JOIN posts p ON p.id=i.pid JOIN contests c ON c.id=p.contest_id JOIN users u ON u.id=i.from_uid WHERE i.to_uid=? AND i.status='w' ORDER BY i.id DESC`).all(req.user.id))
    .map(i => ({ id: i.id, pid: i.pid, team: i.pname, ctitle: i.ctitle, from: i.fname, role: i.role, msg: i.msg, at: i.created_at,
      full: i.cnt >= i.max, done: !!i.done_at })));
});
// 초대 수락: 정원·완료 여부를 다시 확인한 뒤 팀원으로 합류 (팀채팅도 바로 열림)
router.post("/api/invites/:id/accept", requireUser, async (req, res) => {
  const me = req.user, i = (await db.prepare("SELECT * FROM invites WHERE id=?").get(+req.params.id));
  if (!i || i.to_uid !== me.id || i.status !== "w") return res.status(404).json({ error: "이미 처리됐거나 없는 초대예요." });
  const p = (await findPost(i.pid)), bad = async msg => { (await db.prepare("UPDATE invites SET status='x', updated_at=? WHERE id=?").run(now(), i.id)); return res.status(400).json({ error: msg }); };
  if (!p || p.done_at) return bad("이 팀은 프로젝트가 끝났거나 없어져서 합류할 수 없어요.");
  if ((await inTeam(p, me.id))) return bad("이미 이 팀의 팀원이에요.");
  // 정원 확인과 합류를 한 묶음으로: 모집글 줄을 잠가(FOR UPDATE) 동시에 수락해도 정원을 넘지 않게 함
  const full = await db.transaction(async () => {
    const t = (await db.prepare("SELECT max, (SELECT COUNT(*) FROM team_members m WHERE m.pid=posts.id) cnt FROM posts WHERE id=? FOR UPDATE").get(p.id));
    if (t.cnt >= t.max) return true;
    (await addMember(p.id, me.id, [i.role]));
    (await db.prepare("UPDATE apps SET st='x', updated_at=? WHERE pid=? AND uid=? AND st IN ('w','p','r')").run(now(), p.id, me.id)); // 이 팀에 넣어 둔 지원서는 정리
    (await db.prepare("INSERT INTO apps (pid,uid,role,intro,share_prof,st,via,created_at,updated_at) VALUES (?,?,?, '팀장 초대로 합류', 1, 'a', 'invite', ?, ?)")
      .run(p.id, me.id, i.role, now(), now()));
    (await db.prepare("UPDATE invites SET status='a', updated_at=? WHERE id=?").run(now(), i.id));
    (await db.prepare("UPDATE invites SET status='x', updated_at=? WHERE pid=? AND to_uid=? AND status='w'").run(now(), p.id, me.id));
    return false;
  })();
  if (full) return bad("팀 정원이 다 차서 합류할 수 없어요.");
  (await notify(i.from_uid, `${tn(p)} ${me.name}님이 초대를 수락해 ${i.role} 자리로 팀에 합류했어요.`, "#team")); // [공지·알림]
  res.json({ ok: true, pid: p.id });
});
// 초대 거절
router.post("/api/invites/:id/decline", requireUser, async (req, res) => {
  const i = (await db.prepare("SELECT * FROM invites WHERE id=?").get(+req.params.id));
  if (!i || i.to_uid !== req.user.id || i.status !== "w") return res.status(404).json({ error: "이미 처리됐거나 없는 초대예요." });
  (await db.prepare("UPDATE invites SET status='d', updated_at=? WHERE id=?").run(now(), i.id));
  (await notify(i.from_uid, `${req.user.name}님이 ${tn((await findPost(i.pid)))} 팀 초대를 거절했어요.`, "")); // [공지·알림]
  res.json({ ok: true });
});

module.exports = router;
