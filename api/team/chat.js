// ===== API: 채팅 보내기 · '확인' 체크 · 채팅 신고 =====
const express = require("express");
const { chatState, chatUntil } = require("../../lib/team");
const { now, fmt, str } = require("../../lib/util");
const { requireMember } = require("../../middleware/auth");
const { db } = require("../../db");
const router = express.Router();

// 채팅
const CHAT_BLOCK = { suspended: "관리자가 신고를 확인해 이 팀채팅에서 채팅이 정지됐어요.",
  banned: "이 팀채팅에서 채팅 권한이 영구 박탈되어 채팅을 할 수 없어요.", global: "관리자가 채팅 권한을 박탈해 모든 팀채팅에서 채팅을 할 수 없어요." };
// 채팅 보내기 (채팅이 정지된 사람은 막음)
router.post("/api/teams/:pid/msgs", requireMember, async (req, res) => {
  const cs = (await chatState(req.team.id, req.user));
  if (cs !== "ok") return res.status(403).json({ error: (CHAT_BLOCK[cs] || CHAT_BLOCK.banned) + (cs === "suspended" ? ` (${fmt((await chatUntil(req.team.id, req.user.id)))}에 풀려요)` : ""), code: "chat_" + cs });
  const t = str((req.body || {}).t, 1000);
  if (!t) return res.status(400).json({ error: "메시지를 입력해 주세요." });
  (await db.prepare("INSERT INTO team_msgs (pid,uid,text,created_at) VALUES (?,?,?,?)").run(req.team.id, req.user.id, t, now()));
  res.json({ ok: true });
});
// 채팅 '확인' 체크 켜기/끄기
router.post("/api/teams/:pid/msgs/:id/check", requireMember, async (req, res) => {
  const m = (await db.prepare("SELECT id FROM team_msgs WHERE id=? AND pid=?").get(+req.params.id, req.team.id));
  if (!m) return res.status(404).json({ error: "없는 메시지예요." });
  const del = (await db.prepare("DELETE FROM team_msg_ck WHERE mid=? AND uid=?").run(m.id, req.user.id));
  if (!del.changes) (await db.prepare("INSERT INTO team_msg_ck (mid,uid) VALUES (?,?)").run(m.id, req.user.id));
  res.json({ ok: true });
});
// 채팅 신고: 사유를 적어 신고만 접수함. 정지는 관리자가 확인한 뒤에만 (POST /api/admin/reports/:id/chat)
router.post("/api/teams/:pid/msgs/:id/report", requireMember, async (req, res) => {
  const m = (await db.prepare("SELECT m.*, u.name uname FROM team_msgs m JOIN users u ON u.id=m.uid WHERE m.id=? AND m.pid=?").get(+req.params.id, req.team.id));
  if (!m) return res.status(404).json({ error: "없는 메시지예요." });
  if (m.uid === req.user.id) return res.status(400).json({ error: "내 메시지는 신고할 수 없어요." });
  const detail = str((req.body || {}).detail, 500);
  if (!detail) return res.status(400).json({ error: "신고 사유를 적어 주세요." });
  if ((await db.prepare("SELECT 1 FROM reports WHERE ttype='msg' AND tid=? AND reporter=? AND status='open'").get(String(m.id), req.user.id)))
    return res.status(409).json({ error: "이미 신고한 메시지예요. 관리자가 확인 중이에요." });
  const snap = JSON.stringify({ pid: m.pid, team: req.team.name, uid: m.uid, uname: m.uname, text: m.text, at: m.created_at });
  (await db.prepare("INSERT INTO reports (ttype,tid,reporter,reason,detail,snap,created_at) VALUES ('msg',?,?,?,?,?,?)")
    .run(String(m.id), req.user.id, "채팅 신고", detail, snap, now()));
  res.json({ ok: true });
});

module.exports = router;
