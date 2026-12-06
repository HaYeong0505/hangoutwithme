// ===== API: 팀 공지 쓰기 · 고치기 =====
const express = require("express");
const { canEditNotice, teamFile } = require("../../lib/team-room");
const { now, str, isUrl } = require("../../lib/util");
const { requireMember, deny } = require("../../middleware/auth");
const { db } = require("../../db");
const router = express.Router();

// 공지
router.post("/api/teams/:pid/nt", requireMember, async (req, res) => {
  if (!req.editor) return deny(res, "공지는 팀장이나 권한을 받은 팀원만 올릴 수 있어요.");
  const b = req.body || {}, t = str(b.t, 100), u = str(b.u, 500), f = (await teamFile(req.team.id, b.fid, "notice"));
  if (!t) return res.status(400).json({ error: "공지 제목을 입력해 주세요." });
  if (u && !isUrl(u)) return res.status(400).json({ error: "링크는 https:// 로 시작해야 해요." });
  if (b.fid && !f) return res.status(400).json({ error: "첨부 파일을 찾을 수 없어요." });
  (await db.prepare("INSERT INTO team_nt (pid,uid,title,body,url,fid,created_at) VALUES (?,?,?,?,?,?,?)")
    .run(req.team.id, req.user.id, t, str(b.b, 2000), u, f ? f.id : null, now()));
  res.json({ ok: true });
});
// 공지 수정
router.put("/api/teams/:pid/nt/:id", requireMember, async (req, res) => {
  const n = (await db.prepare("SELECT * FROM team_nt WHERE id=? AND pid=?").get(+req.params.id, req.team.id));
  if (!n) return res.status(404).json({ error: "없는 공지예요." });
  if (!canEditNotice(req, n)) return deny(res, "팀장은 모든 공지를, 권한을 받은 팀원은 자기가 쓴 공지만 수정할 수 있어요.");
  const b = req.body || {}, t = str(b.t, 100), u = str(b.u, 500);
  if (!t) return res.status(400).json({ error: "공지 제목을 입력해 주세요." });
  if (u && !isUrl(u)) return res.status(400).json({ error: "링크는 https:// 로 시작해야 해요." });
  (await db.prepare("UPDATE team_nt SET title=?, body=?, url=? WHERE id=?").run(t, str(b.b, 2000), u, n.id));
  res.json({ ok: true });
});

module.exports = router;
