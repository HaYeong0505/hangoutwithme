// ===== API: 투표 만들기 · 고치기 · 투표하기 =====
const express = require("express");
const { NEED_EDITOR } = require("../../lib/team-room");
const { now, str } = require("../../lib/util");
const { requireMember, deny } = require("../../middleware/auth");
const { db } = require("../../db");
const router = express.Router();

// 투표
const readOpts = o => [...new Set((Array.isArray(o) ? o : []).map(x => str(x, 100)).filter(Boolean))].slice(0, 20);
// 투표 만들기
router.post("/api/teams/:pid/vt", requireMember, async (req, res) => {
  const q = str((req.body || {}).q, 200), o = readOpts((req.body || {}).o);
  if (!q || o.length < 2) return res.status(400).json({ error: "질문과 선택지를 2개 이상 입력해 주세요." });
  (await db.prepare("INSERT INTO team_vt (pid,uid,q,opts,created_at) VALUES (?,?,?,?,?)").run(req.team.id, req.user.id, q, JSON.stringify(o), now()));
  res.json({ ok: true });
});
// 투표 수정: 그대로 둔 선택지는 표가 유지되고, 사라진 선택지의 표는 없어짐
router.put("/api/teams/:pid/vt/:id", requireMember, async (req, res) => {
  if (!req.editor) return deny(res, NEED_EDITOR);
  const v =(await db.prepare("SELECT * FROM team_vt WHERE id=? AND pid=?").get(+req.params.id, req.team.id));
  if (!v) return res.status(404).json({ error: "없는 투표예요." });
  const q = str((req.body || {}).q, 200), o = readOpts((req.body || {}).o), old = JSON.parse(v.opts);
  if (!q || o.length < 2) return res.status(400).json({ error: "질문과 선택지를 2개 이상 입력해 주세요." });
  for (const p of (await db.prepare("SELECT uid, opt FROM team_vt_pick WHERE vid=?").all(v.id))) {
    const ni = o.indexOf(old[p.opt]);
    if (ni < 0) (await db.prepare("DELETE FROM team_vt_pick WHERE vid=? AND uid=?").run(v.id, p.uid));
    else (await db.prepare("UPDATE team_vt_pick SET opt=? WHERE vid=? AND uid=?").run(ni, v.id, p.uid));
  }
  (await db.prepare("UPDATE team_vt SET q=?, opts=? WHERE id=?").run(q, JSON.stringify(o), v.id));
  res.json({ ok: true });
});
// 투표하기: 같은 선택지를 다시 누르면 취소, 다른 걸 누르면 바꾸기
router.post("/api/teams/:pid/vt/:id/pick", requireMember, async (req, res) => {
  const v = (await db.prepare("SELECT * FROM team_vt WHERE id=? AND pid=?").get(+req.params.id, req.team.id)), o = +(req.body || {}).o;
  if (!v) return res.status(404).json({ error: "없는 투표예요." });
  if (!(o >= 0 && o < JSON.parse(v.opts).length)) return res.status(400).json({ error: "없는 선택지예요." });
  const cur = (await db.prepare("SELECT opt FROM team_vt_pick WHERE vid=? AND uid=?").get(v.id, req.user.id));
  (await db.prepare("DELETE FROM team_vt_pick WHERE vid=? AND uid=?").run(v.id, req.user.id));
  if (!cur || cur.opt !== o) (await db.prepare("INSERT INTO team_vt_pick (vid,uid,opt) VALUES (?,?,?)").run(v.id, req.user.id, o));
  res.json({ ok: true });
});

module.exports = router;
