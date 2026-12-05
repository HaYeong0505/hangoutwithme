// ===== API: [찜] 관심 모집글 =====
// 화면은 client/src/features/fav.jsx. 찜 목록은 bookmarks 표 (모집글이 지워지면 같이 지워짐). 설명: docs/fav.md
const express = require("express");
const { VISIBLE } = require("../lib/posts");
const { now } = require("../lib/util");
const { requireUser } = require("../middleware/auth");
const { db } = require("../db");
const router = express.Router();

// [찜] 관심 모집글 (client/src/features/fav.jsx) — 찜 목록은 bookmarks 표 (모집글이 지워지면 같이 지워짐)
// 내 찜 목록 → [모집글 번호] (게시판에서 안 보이는 글 = 탈퇴한 팀장 글 · 남의 블라인드 글은 빼고)
router.get("/api/my/favs", requireUser, async (req, res) => {
  const rows = (await db.prepare(`SELECT b.pid FROM bookmarks b JOIN posts p ON p.id=b.pid WHERE b.uid=? AND ${VISIBLE} AND (p.blinded=0 OR p.owner=?) ORDER BY b.created_at DESC`).all(req.user.id, req.user.id));
  res.json(rows.map(r => r.pid));
});
// 찜 켜기/끄기 {on: true/false}. 내가 만든 팀은 찜 못 함. 이미 찜했는데 또 켜도 오류 아님
router.post("/api/posts/:id/fav", requireUser, async (req, res) => {
  const p = (await db.prepare(`SELECT * FROM posts p WHERE p.id=? AND ${VISIBLE}`).get(+req.params.id));
  if (!p || (p.blinded && p.owner !== req.user.id)) return res.status(404).json({ error: "없거나 볼 수 없는 모집글이에요." });
  if (p.owner === req.user.id) return res.status(400).json({ error: "내가 만든 팀은 찜할 수 없어요." });
  if ((req.body || {}).on) (await db.prepare("INSERT IGNORE INTO bookmarks (uid,pid,created_at) VALUES (?,?,?)").run(req.user.id, p.id, now()));
  else (await db.prepare("DELETE FROM bookmarks WHERE uid=? AND pid=?").run(req.user.id, p.id));
  res.json({ ok: true, on: !!(req.body || {}).on });
});

module.exports = router;
