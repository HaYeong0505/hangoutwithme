// ===== API: 관리자 — 신고 처리 (목록 · 상태 · 채팅 신고 결정) =====
const express = require("express");
const { SUSPEND_DAYS } = require("../../lib/config");
const { notify } = require("../../lib/notify");
const { findPost } = require("../../lib/posts");
const { chatState } = require("../../lib/team");
const { findUser } = require("../../lib/users");
const { now, daysLater } = require("../../lib/util");
const { requireAdmin } = require("../../middleware/auth");
const { db } = require("../../db");
const router = express.Router();

// 채팅 신고 대상: 신고 당시 메시지 사본 + 앞뒤 대화(각 5개)를 함께 보여 줌
async function msgTarget(r) {
  const s = JSON.parse(r.snap || "{}"), u = s.uid && (await findUser(s.uid)), id = +r.tid;
  const M = "SELECT m.*, u.name uname FROM team_msgs m JOIN users u ON u.id=m.uid";
  const around = (await db.prepare(`SELECT * FROM (${M} WHERE m.pid=? AND m.id<? ORDER BY m.id DESC LIMIT 5) a
    UNION ALL SELECT * FROM (${M} WHERE m.id=?) b UNION ALL SELECT * FROM (${M} WHERE m.pid=? AND m.id>? ORDER BY m.id LIMIT 5) c`)
    .all(s.pid, id, id, s.pid, id)).sort((a, b) => a.id - b.id);
  return { label: `${s.uname || "알 수 없음"} (${s.uid || "-"})`, owner: s.uid, team: s.team, text: s.text, at: s.at,
    status: u ? u.status : null, chat: (await chatState(s.pid, u)), gone: !u,
    context: around.map(m => ({ id: m.id, w: m.uname, t: m.text, at: m.created_at, hit: m.id === id })) };
}
// [채팅 신고] 관리자가 신고를 확인한 뒤 결정 (신고가 일어난 그 팀채팅에만 적용)
//   restore = 문제 없음 (신고 반려, 걸려 있던 제한도 풂) · suspend = days일 동안 채팅 정지 · ban = 영구 박탈 (둘 다 처리 완료)
// 같은 팀에서 같은 회원에 대한 다른 접수 건도 함께 처리
router.post("/api/admin/reports/:id/chat", requireAdmin, async (req, res) => {
  const r = (await db.prepare("SELECT * FROM reports WHERE id=? AND ttype='msg'").get(+req.params.id)), { action, note, days } = req.body || {};
  if (!r) return res.status(404).json({ error: "없는 채팅 신고예요." });
  const s = JSON.parse(r.snap || "{}"), u = s.uid && (await findUser(s.uid));
  if (!u) return res.status(404).json({ error: "신고 대상 회원을 찾을 수 없어요." });
  if (u.role === "admin") return res.status(403).json({ error: "관리자 계정은 바꿀 수 없어요." });
  if (!["restore", "suspend", "ban"].includes(action)) return res.status(400).json({ error: "알 수 없는 작업이에요." });
  if (action === "suspend" && !SUSPEND_DAYS.includes(+days)) return res.status(400).json({ error: "정지 기간을 골라 주세요." });
  if (action !== "restore" && !(await findPost(s.pid))) return res.status(400).json({ error: "신고가 일어난 팀이 삭제돼서 팀채팅 정지를 걸 수 없어요. '문제 없음(반려)'으로 닫거나, 필요하면 계정을 정지해 주세요." }); // [DB 구조] 없는 팀에는 정지 기록을 못 만듦
  const memo = String(note || "").trim() || (action === "ban" ? "이 팀채팅에서 채팅 권한 영구 박탈" : action === "suspend" ? `이 팀채팅에서 ${+days}일 채팅 정지` : "문제 없음");
  if (action === "ban") (await db.prepare("REPLACE INTO team_chat_block (pid,uid,status,reason,until,created_at) VALUES (?,?,'banned',?,NULL,?)").run(s.pid, u.id, memo, now()));
  else if (action === "suspend") (await db.prepare("REPLACE INTO team_chat_block (pid,uid,status,reason,until,created_at) VALUES (?,?,'suspended',?,?,?)").run(s.pid, u.id, memo, daysLater(+days), now()));
  else (await db.prepare("DELETE FROM team_chat_block WHERE pid=? AND uid=?").run(s.pid, u.id));
  const open = (await db.prepare("SELECT id, snap FROM reports WHERE ttype='msg' AND status='open'").all())
    .filter(x => { const y = JSON.parse(x.snap || "{}"); return x.id === r.id || (y.uid === u.id && y.pid === s.pid); });
  const done = action !== "restore";
  for (const x of open) (await db.prepare("UPDATE reports SET status=?, note=?, handled_at=? WHERE id=?")
    .run(done ? "done" : "rejected", x.id === r.id ? memo : memo + " (같은 팀·같은 회원에 대한 결정으로 함께 처리)", now(), x.id));
  // [공지·알림] 신고된 회원에게는 정지했을 때만 알림 (문제 없음이면 신고 사실 자체를 알리지 않음) · 신고한 회원들에게 결과 알림
  const team = "[" + (s.team || "팀") + "]";
  if (action === "ban") (await notify(u.id, team + " 팀채팅 신고가 확인되어 이 팀의 채팅 권한이 영구 박탈됐어요. (사유: " + memo + ")", "#team"));
  if (action === "suspend") (await notify(u.id, team + ` 팀채팅 신고가 확인되어 이 팀에서 ${+days}일 동안 채팅이 정지됐어요. (사유: ${memo})`, "#team"));
  for (const rep of new Set(await Promise.all(open.map(async x => (await db.prepare("SELECT reporter FROM reports WHERE id=?").get(x.id)).reporter))))
    (await notify(rep, "신고하신 채팅 메시지가 " + (done ? "처리 완료" : "반려") + "됐어요.", ""));
  res.json({ ok: true, handled: open.length });
});
// 신고 목록 (status로 걸러 보기)
router.get("/api/admin/reports", requireAdmin, async (req, res) => {
  const st = String(req.query.status || "");
  const rows = (await db.prepare(`SELECT * FROM reports ${st ? "WHERE status=?" : ""} ORDER BY CASE status WHEN 'open' THEN 0 ELSE 1 END, id DESC`).all(...(st ? [st] : [])));
  res.json(await Promise.all(rows.map(async r => {
    let target;
    if (r.ttype === "post") { const p = (await findPost(+r.tid)); target = p ? { label: `${p.name} (${p.ctitle})`, owner: p.owner, ownerName: p.owner_name, blinded: !!p.blinded, status: p.status } : { label: "삭제된 모집글", gone: true }; }
    else if (r.ttype === "msg") target = (await msgTarget(r));
    else { const u = (await findUser(r.tid)); target = u ? { label: `${u.name} (${u.id})`, status: u.status, chat: (u.chat_status || "ok") === "banned" ? "global" : "ok" } : { label: "없는 회원", gone: true }; }
    const rep = (await findUser(r.reporter));
    return { ...r, target, reporterName: rep ? rep.name : r.reporter };
  })));
});
// 신고 상태 바꾸기 (접수 / 처리 완료 / 반려) + 처리 메모
router.post("/api/admin/reports/:id", requireAdmin, async (req, res) => {
  const r = (await db.prepare("SELECT * FROM reports WHERE id=?").get(+req.params.id)), { status, note } = req.body || {};
  if (!r) return res.status(404).json({ error: "없는 신고예요." });
  if (!["open", "done", "rejected"].includes(status)) return res.status(400).json({ error: "처리 상태가 올바르지 않아요." });
  (await db.prepare("UPDATE reports SET status=?, note=?, handled_at=? WHERE id=?")
    .run(status, String(note || "").trim() || null, status === "open" ? null : now(), r.id));
  if (status !== r.status && status !== "open")
    (await notify(r.reporter, "신고하신 " + ({ post: "모집글", user: "회원", msg: "채팅" }[r.ttype] || "") + " 신고가 " + (status === "done" ? "처리 완료" : "반려") + "됐어요.", "")); // [공지·알림]
  res.json({ ok: true });
});

module.exports = router;
