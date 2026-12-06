// ===== API: 자료 라이브러리 (이미지 · PDF 파일 또는 링크) =====
const express = require("express");
const { fileKind, teamFile } = require("../../lib/team-room");
const { now, str, isUrl } = require("../../lib/util");
const { requireMember } = require("../../middleware/auth");
const { db } = require("../../db");
const router = express.Router();

// 자료 라이브러리: 이미지·PDF 파일 또는 링크
router.post("/api/teams/:pid/lib", requireMember, async (req, res) => {
  const b = req.body || {}, f = (await teamFile(req.team.id, b.fid, "library"));
  if (f) {
    const k = fileKind(f.mime);
    if (k !== "img" && k !== "pdf") return res.status(400).json({ error: "자료 라이브러리에는 jpg, png, pdf만 올릴 수 있어요." });
    (await db.prepare("INSERT INTO team_lib (pid,uid,kind,name,fid,created_at) VALUES (?,?,?,?,?,?)").run(req.team.id, req.user.id, k === "img" ? "이미지" : "PDF", f.name, f.id, now()));
  } else if (isUrl(b.u)) {
    const u = str(b.u, 500);
    (await db.prepare("INSERT INTO team_lib (pid,uid,kind,name,url,created_at) VALUES (?,?,'링크',?,?,?)").run(req.team.id, req.user.id, u, u, now()));
  } else return res.status(400).json({ error: "파일을 고르거나 https:// 링크를 입력해 주세요." });
  res.json({ ok: true });
});

module.exports = router;
