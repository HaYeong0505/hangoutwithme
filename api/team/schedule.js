// ===== API: 일정 · 해야 할 일 · 시간 조율 =====
const express = require("express");
const { NEED_EDITOR } = require("../../lib/team-room");
const { now, str, isDate } = require("../../lib/util");
const { requireMember, deny } = require("../../middleware/auth");
const { db } = require("../../db");
const router = express.Router();

// 일정 / 해야할 일
// 일정 추가 (팀장 · 수정 권한 팀원만)
router.post("/api/teams/:pid/ev", requireMember, async (req, res) => {
  if (!req.editor) return deny(res, NEED_EDITOR);
  const b = req.body || {}, t = str(b.t, 100);
  if (!isDate(b.d) || !t) return res.status(400).json({ error: "날짜와 일정 제목을 입력해 주세요." });
  (await db.prepare("INSERT INTO team_ev (pid,uid,d,title,todo,done,created_at) VALUES (?,?,?,?,?,0,?)").run(req.team.id, req.user.id, b.d, t, b.todo ? 1 : 0, now()));
  res.json({ ok: true });
});
// 일정 수정
router.put("/api/teams/:pid/ev/:id", requireMember, async (req, res) => {
  if (!req.editor) return deny(res, NEED_EDITOR);
  const b = req.body || {}, t = str(b.t, 100);
  if (!isDate(b.d) || !t) return res.status(400).json({ error: "날짜와 일정 제목을 입력해 주세요." });
  const r = (await db.prepare("UPDATE team_ev SET d=?, title=?, todo=?, done=CASE WHEN ? THEN done ELSE 0 END WHERE id=? AND pid=?")
    .run(b.d, t, b.todo ? 1 : 0, b.todo ? 1 : 0, +req.params.id, req.team.id));
  res.status(r.changes ? 200 : 404).json(r.changes ? { ok: true } : { error: "없는 일정이에요." });
});
// 해야할 일 완료 체크 켜기/끄기 (팀원 누구나)
router.post("/api/teams/:pid/ev/:id/done", requireMember, async (req, res) => {
  const r = (await db.prepare("UPDATE team_ev SET done=1-done WHERE id=? AND pid=? AND todo=1").run(+req.params.id, req.team.id));
  res.status(r.changes ? 200 : 404).json(r.changes ? { ok: true } : { error: "없는 할 일이에요." });
});
// 시간 조율: 날짜 + 시간(0~23시)을 누를 때마다 내 '가능' 표시를 켜고 끔
router.post("/api/teams/:pid/avail", requireMember, async (req, res) => {
  const { d } = req.body || {}, h = +(req.body || {}).h;
  if (!isDate(d) || !Number.isInteger(h) || h < 0 || h > 23) return res.status(400).json({ error: "날짜와 시간이 올바르지 않아요." });
  const del = (await db.prepare("DELETE FROM team_av WHERE pid=? AND uid=? AND d=? AND h=?").run(req.team.id, req.user.id, d, h));
  if (!del.changes) (await db.prepare("INSERT INTO team_av (pid,uid,d,h) VALUES (?,?,?,?)").run(req.team.id, req.user.id, d, h));
  res.json({ ok: true });
});

module.exports = router;
