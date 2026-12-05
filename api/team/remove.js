// ===== API: 팀채팅 항목 지우기 (공지 · 자료 · 투표 · 일정) =====
const express = require("express");
const { NEED_EDITOR, canEditNotice, canDelLib, removeFile } = require("../../lib/team-room");
const { requireMember, deny } = require("../../middleware/auth");
const { db } = require("../../db");
const router = express.Router();

// 삭제: 공지(nt) · 자료(lib) · 투표(vt) · 일정(ev)
router.delete("/api/teams/:pid/:kind/:id", requireMember, async (req, res) => {
  const pid = req.team.id, id = +req.params.id, kind = req.params.kind;
  const table = { nt: "team_nt", lib: "team_lib", vt: "team_vt", ev: "team_ev" }[kind];
  if (!table) return res.status(404).json({ error: "알 수 없는 항목이에요." });
  const row = (await db.prepare(`SELECT * FROM ${table} WHERE id=? AND pid=?`).get(id, pid));
  if (!row) return res.status(404).json({ error: "이미 삭제된 항목이에요." });
  // 권한: 공지(팀장=모두, 권한 팀원=자기 글) · 자료(팀장=모두, 팀원=자기 자료) · 투표/일정(팀장·권한 팀원)
  if (kind === "nt" && !canEditNotice(req, row)) return deny(res, "팀장은 모든 공지를, 권한을 받은 팀원은 자기가 쓴 공지만 삭제할 수 있어요.");
  if (kind === "lib" && !canDelLib(req, row)) return deny(res, "자기가 올린 자료만 삭제할 수 있어요. (팀장은 모두 삭제 가능)");
  if ((kind === "vt" || kind === "ev") && !req.editor) return deny(res, NEED_EDITOR);
  (await db.prepare(`DELETE FROM ${table} WHERE id=?`).run(id)); // 투표를 지우면 투표 선택(team_vt_pick)도 DB가 같이 지움
  if (row.fid) (await removeFile(row.fid));
  res.json({ ok: true });
});

module.exports = router;
