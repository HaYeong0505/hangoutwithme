// ===== API: 공모전 등록 요청 (회원 요청 · 관리자 목록/반려) =====
// 요청을 받아 등록하는 것은 api/contests.js의 관리자 등록(reqId)
const express = require("express");
const { notify } = require("../lib/notify");
const { GONE } = require("../lib/users");
const { now, str, isUrl } = require("../lib/util");
const { requireUser, requireAdmin } = require("../middleware/auth");
const { db } = require("../db");
const router = express.Router();

// 회원: 공모전 등록 요청 {title, url, note(100자)} — 처리 대기 중인 요청은 한 사람당 5개까지
router.post("/api/contest-reqs", requireUser, async (req, res) => {
  const b = req.body || {}, title = str(b.title, 100), url = str(b.url, 300), note = str(b.note, 100), me = req.user.id;
  if (!title) return res.status(400).json({ error: "공모전 이름을 적어 주세요." });
  if (!isUrl(url)) return res.status(400).json({ error: "공모전 공고 링크(https://…)를 넣어 주세요." });
  if ((await db.prepare("SELECT 1 FROM contests WHERE t=?").get(title))) return res.status(409).json({ error: "이미 주요공모전에 있는 공모전이에요." });
  if ((await db.prepare("SELECT 1 FROM contest_reqs WHERE uid=? AND title=? AND status='open'").get(me, title))) return res.status(409).json({ error: "이미 요청한 공모전이에요. 관리자가 확인 중이에요." });
  if ((await db.prepare("SELECT COUNT(*) n FROM contest_reqs WHERE uid=? AND status='open'").get(me)).n >= 5) return res.status(429).json({ error: "처리를 기다리는 요청이 5개 있어요. 처리된 뒤에 다시 요청해 주세요." });
  (await db.prepare("INSERT INTO contest_reqs (uid,title,url,note,created_at) VALUES (?,?,?,?,?)").run(me, title, url, note, now()));
  res.json({ ok: true });
});
// 회원: 내가 보낸 요청 최근 10개
router.get("/api/my/contest-reqs", requireUser, async (req, res) => res.json((await db.prepare("SELECT id,title,url,status,admin_note,contest_id,created_at FROM contest_reqs WHERE uid=? ORDER BY id DESC LIMIT 10").all(req.user.id))));
// 관리자: 등록 요청 목록 (접수 먼저)
router.get("/api/admin/contest-reqs", requireAdmin, async (req, res) => res.json((await db.prepare(`SELECT r.*, IFNULL(u.name, ?) uname FROM contest_reqs r
  LEFT JOIN users u ON u.id=r.uid ORDER BY CASE r.status WHEN 'open' THEN 0 ELSE 1 END, r.id DESC LIMIT 100`).all(GONE))));
// 관리자: 등록 요청 반려 {note 사유 (요청한 회원에게 보임)}
router.post("/api/admin/contest-reqs/:id/reject", requireAdmin, async (req, res) => {
  const rq = (await db.prepare("SELECT * FROM contest_reqs WHERE id=? AND status='open'").get(+req.params.id)), note = str((req.body || {}).note, 100);
  if (!rq) return res.status(404).json({ error: "이미 처리된 요청이에요." });
  (await db.prepare("UPDATE contest_reqs SET status='rejected', admin_note=?, handled_at=? WHERE id=?").run(note || null, now(), rq.id));
  (await notify(rq.uid, `요청하신 "${rq.title}" 공모전 등록 요청이 반려됐어요.${note ? " (사유: " + note + ")" : ""}`, "")); // [공지·알림]
  res.json({ ok: true });
});

module.exports = router;
