// ===== API: 관리자 — 모집글 관리 (목록 · 블라인드 · 모집 상태) =====
const express = require("express");
const { appCounts } = require("../../lib/apps");
const { notify, tn } = require("../../lib/notify");
const { POST_SQL, findPost, postOut } = require("../../lib/posts");
const { findUser } = require("../../lib/users");
const { requireAdmin } = require("../../middleware/auth");
const { db } = require("../../db");
const router = express.Router();

// 모집글 목록 + 검색 (블라인드된 글, 탈퇴 회원 글도 다 보임)
router.get("/api/admin/posts", requireAdmin, async (req, res) => {
  const q = `%${String(req.query.q || "").trim()}%`;
  const rows = await Promise.all((await db.prepare(`SELECT * FROM (${POST_SQL}) p WHERE LOWER(p.name) LIKE LOWER(?) OR LOWER(p.ctitle) LIKE LOWER(?) OR LOWER(p.owner) LIKE LOWER(?) OR LOWER(p.owner_name) LIKE LOWER(?) ORDER BY p.id DESC`).all(q, q, q, q))
    .map(async p => ({ ...p, owner_status: (await findUser(p.owner)).status,
      open_reports: (await db.prepare("SELECT COUNT(*) n FROM reports WHERE ttype='post' AND tid=? AND status='open'").get(String(p.id))).n })));
  res.json(await Promise.all(rows.map(async p => ({ ...(await postOut(p, { role: "admin" })), ownerStatus: p.owner_status, openReports: p.open_reports, counts: (await appCounts(p.id)), createdAt: p.created_at }))));
});
// 블라인드 켜기/끄기 (켜면 작성자 말고는 안 보임)
router.post("/api/admin/posts/:id/blind", requireAdmin, async (req, res) => {
  const p = (await findPost(+req.params.id)), { blind, reason } = req.body || {};
  if (!p) return res.status(404).json({ error: "없는 모집글이에요." });
  const why = String(reason || "").trim();
  if (blind && !why) return res.status(400).json({ error: "블라인드 사유를 입력해 주세요." });
  (await db.prepare("UPDATE posts SET blinded=?, blind_reason=? WHERE id=?").run(blind ? 1 : 0, blind ? why : null, p.id));
  if (!!blind !== !!p.blinded) (await notify(p.owner, blind ? "관리자가 " + tn(p) + " 모집글을 블라인드했어요. 게시판에서 숨겨지고 새 지원을 받을 수 없어요. (사유: " + why + ")"
    : "관리자가 " + tn(p) + " 모집글의 블라인드를 풀었어요.", "#post/" + p.id)); // [공지·알림]
  res.json({ ok: true });
});
// 모집 상태 강제로 바꾸기 (open 모집 중 / closed 마감)
router.post("/api/admin/posts/:id/status", requireAdmin, async (req, res) => {
  const p = (await findPost(+req.params.id)), st = (req.body || {}).status;
  if (!p) return res.status(404).json({ error: "없는 모집글이에요." });
  if (!["open", "closed"].includes(st)) return res.status(400).json({ error: "모집 상태가 올바르지 않아요." });
  (await db.prepare("UPDATE posts SET status=? WHERE id=?").run(st, p.id));
  if (st !== p.status) (await notify(p.owner, "관리자가 " + tn(p) + " 모집글을 " + (st === "closed" ? "모집 마감" : "모집 중") + "으로 바꿨어요.", "#post/" + p.id)); // [공지·알림]
  res.json({ ok: true });
});

module.exports = router;
