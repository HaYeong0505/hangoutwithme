// ===== API: 완료된 프로젝트 · 후기 =====
const express = require("express");
const { notify, tn } = require("../lib/notify");
const { POST_SQL, findPost } = require("../lib/posts");
const { memOf } = require("../lib/team");
const { findUser, GONE } = require("../lib/users");
const { now, ymd, str } = require("../lib/util");
const { requireUser } = require("../middleware/auth");
const { db } = require("../db");
const router = express.Router();

// ===== 마이페이지: 완료된 프로젝트 · 후기 =====

// canReceive(회원) = 후기를 받을 수 있는지 (탈퇴·파기된 회원과 예시 팀원은 안 됨)
const canReceive = async uid => { const u = uid && (await findUser(uid)); return !!u && !["withdrawn", "purged"].includes(u.status); };

// 내가 팀원이었던 완료된 프로젝트 (mem = 나를 뺀 팀원들, can = 후기를 남길 수 있는지)
router.get("/api/my/done", requireUser, async (req, res) => {
  const me = req.user.id;
  const rows = (await db.prepare(`${POST_SQL} WHERE p.done_at IS NOT NULL AND EXISTS (SELECT 1 FROM team_members m WHERE m.pid=p.id AND m.uid=?) ORDER BY p.done_at DESC`).all(me));
  res.json(await Promise.all(rows.map(async p => {
    const mem = (await memOf(p));
    return { id: p.id, name: p.name, comp: p.ctitle, role: mem.find(m => m.uid === me).r, end: ymd(p.done_at), res: "",
      mem: await Promise.all(mem.filter(m => m.uid !== me).map(async m => ({ u: m.uid, n: m.n, r: m.r, can: (await canReceive(m.uid)) }))) };
  })));
});
// 내가 남긴 후기(given) · 내가 받은 후기(recv)
router.get("/api/my/reviews", requireUser, async (req, res) => {
  const me = req.user.id;
  const given = (await db.prepare("SELECT pid, to_uid, stars, body FROM reviews WHERE from_uid=?").all(me))
    .map(r => ({ p: r.pid, u: r.to_uid, s: r.stars, t: r.body }));
  const recv = (await db.prepare(`SELECT r.stars, r.body, IFNULL(u.name, ?) w, p.name pname FROM reviews r
    LEFT JOIN users u ON u.id=r.from_uid LEFT JOIN posts p ON p.id=r.pid WHERE r.to_uid=? ORDER BY r.id DESC`).all(GONE, me))
    .map(r => ({ w: r.w, s: r.stars, t: r.body, team: r.pname || "" }));
  res.json({ given, recv });
});
// 후기 남기기 {pid, to, s(1~5), t}: 완료된 프로젝트의 팀원끼리만, 같은 사람에게 1개
router.post("/api/reviews", requireUser, async (req, res) => {
  const b = req.body || {}, me = req.user.id, p = (await findPost(+b.pid)), to = String(b.to || "");
  const mem = p ? (await memOf(p)) : [];
  if (!p || !p.done_at || !mem.some(m => m.uid === me)) return res.status(404).json({ error: "후기를 남길 수 있는 프로젝트가 아니에요." });
  if (to === me || !mem.some(m => m.uid === to)) return res.status(400).json({ error: "이 프로젝트의 다른 팀원에게만 후기를 남길 수 있어요." });
  if (!(await canReceive(to))) return res.status(400).json({ error: "탈퇴한 회원에게는 후기를 남길 수 없어요." });
  const s = Math.round(+b.s), t = str(b.t, 300);
  if (!(s >= 1 && s <= 5)) return res.status(400).json({ error: "별점은 1~5점으로 골라 주세요." });
  if (!t) return res.status(400).json({ error: "후기 내용을 입력해 주세요." });
  const r = (await db.prepare("INSERT IGNORE INTO reviews (pid,from_uid,to_uid,stars,body,created_at) VALUES (?,?,?,?,?,?)").run(p.id, me, to, s, t, now()));
  if (!r.changes) return res.status(409).json({ error: "이미 이 팀원에게 후기를 남겼어요." });
  (await notify(to, tn(p) + " 프로젝트 팀원이 나에게 후기를 남겼어요. (★" + s + ")", "#mypage")); // [공지·알림]
  res.json({ ok: true });
});
// 내가 남긴 후기 삭제
router.delete("/api/reviews/:pid/:to", requireUser, async (req, res) => {
  const r = (await db.prepare("DELETE FROM reviews WHERE pid=? AND from_uid=? AND to_uid=?").run(+req.params.pid, req.user.id, String(req.params.to)));
  if (!r.changes) return res.status(404).json({ error: "삭제할 후기가 없어요." });
  res.json({ ok: true });
});

module.exports = router;
