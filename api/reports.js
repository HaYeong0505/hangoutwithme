// ===== API: 신고 (모집글 · 회원) =====
// 채팅 신고는 api/teams.js, 신고 처리는 api/admin.js
const express = require("express");
const { REPORT_REASONS } = require("../lib/config");
const { findPost } = require("../lib/posts");
const { findUser } = require("../lib/users");
const { now } = require("../lib/util");
const { requireUser } = require("../middleware/auth");
const { db } = require("../db");
const router = express.Router();

// ===== 신고 =====
router.get("/api/report-reasons", async (req, res) => res.json(REPORT_REASONS));
router.post("/api/reports", requireUser, async (req, res) => {
  const { ttype, tid, reason, detail } = req.body || {};
  if (!["post", "user"].includes(ttype)) return res.status(400).json({ error: "신고 대상이 올바르지 않아요." });
  if (!REPORT_REASONS.includes(reason)) return res.status(400).json({ error: "신고 사유를 골라 주세요." });
  const key = String(tid);
  if (ttype === "post") {
    const p = (await findPost(+key));
    if (!p) return res.status(404).json({ error: "없는 모집글이에요." });
    if (p.owner === req.user.id) return res.status(400).json({ error: "내 모집글은 신고할 수 없어요." });
  } else {
    if (!(await findUser(key))) return res.status(404).json({ error: "없는 회원이에요." });
    if (key === req.user.id) return res.status(400).json({ error: "나 자신은 신고할 수 없어요." });
  }
  if ((await db.prepare("SELECT 1 FROM reports WHERE ttype=? AND tid=? AND reporter=? AND status='open'").get(ttype, key, req.user.id)))
    return res.status(409).json({ error: "이미 신고한 대상이에요. 관리자가 확인 중이에요." });
  (await db.prepare("INSERT INTO reports (ttype,tid,reporter,reason,detail,created_at) VALUES (?,?,?,?,?,?)")
    .run(ttype, key, req.user.id, reason, String(detail || "").trim().slice(0, 500), now()));
  res.json({ ok: true });
});

module.exports = router;
