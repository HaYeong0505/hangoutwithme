// ===== API: 관리자 — 회원 관리 (목록 · 검색 · 상태 바꾸기) =====
const express = require("express");
const { DORMANT_DAYS, PURGE_DAYS, SUSPEND_DAYS, REPORT_REASONS } = require("../../lib/config");
const { notify } = require("../../lib/notify");
const { findUser, purgeUser, sweep, withdraw } = require("../../lib/users");
const { now, daysLater } = require("../../lib/util");
const { requireAdmin } = require("../../middleware/auth");
const { db } = require("../../db");
const router = express.Router();

const setChat = async (uid, st, reason = null) => (await db.prepare("UPDATE users SET chat_status=?, chat_reason=? WHERE id=?").run(st, st === "ok" ? null : reason, uid));
// 목록 + 검색 (q: ID·이름·이메일 일부, status: 상태)
router.get("/api/admin/users", requireAdmin, async (req, res) => {
  (await sweep());
  const q = `%${String(req.query.q || "").trim()}%`, st = String(req.query.status || "");
  const rows = (await db.prepare(`SELECT id,name,email,role,status,reason,until,last_login,created_at,withdrawn_at,
    IFNULL(chat_status,'ok') chat_status, chat_reason,
    (SELECT COUNT(*) FROM team_chat_block b WHERE b.uid=users.id) team_blocks FROM users
    WHERE (LOWER(id) LIKE LOWER(?) OR LOWER(name) LIKE LOWER(?) OR LOWER(email) LIKE LOWER(?)) ${st ? "AND status=?" : ""} ORDER BY created_at DESC`)
    .all(...(st ? [q, q, q, st] : [q, q, q])));
  res.json(rows.map(u => ({ ...u, purge_at: u.withdrawn_at && u.status === "withdrawn"
    ? new Date(new Date(u.withdrawn_at).getTime() + PURGE_DAYS * 864e5).toISOString() : null })));
});
router.get("/api/admin/policy", requireAdmin, async (req, res) => res.json({ DORMANT_DAYS, PURGE_DAYS, SUSPEND_DAYS, REPORT_REASONS }));
// 계정 상태 바꾸기
router.post("/api/admin/users/:id/action", requireAdmin, async (req, res) => {
  const t = (await findUser(req.params.id)), { action, days, reason } = req.body || {};
  const why = String(reason || "").trim();
  if (!t) return res.status(404).json({ error: "없는 회원이에요." });
  if (t.role === "admin") return res.status(403).json({ error: "관리자 계정의 상태는 바꿀 수 없어요." });
  const set = async (status, r = null, until = null) => (await db.prepare("UPDATE users SET status=?, reason=?, until=? WHERE id=?").run(status, r, until, t.id));
  const is = (...s) => s.includes(t.status);
  switch (action) {
    case "suspend":
      if (!is("active", "suspended", "dormant")) return res.status(400).json({ error: "이 상태에서는 일시 정지할 수 없어요." });
      if (!SUSPEND_DAYS.includes(+days)) return res.status(400).json({ error: "정지 기간을 골라 주세요." });
      if (!why) return res.status(400).json({ error: "정지 사유를 입력해 주세요." });
      await set("suspended", why, daysLater(+days)); break;
    case "ban":
      if (!is("active", "suspended", "dormant")) return res.status(400).json({ error: "이 상태에서는 영구 차단할 수 없어요." });
      if (!why) return res.status(400).json({ error: "차단 사유를 입력해 주세요." });
      await set("banned", why); break;
    case "activate": // 정지·차단·휴면 해제
      if (!is("suspended", "banned", "dormant")) return res.status(400).json({ error: "해제할 상태가 아니에요." });
      await set("active"); (await db.prepare("UPDATE users SET last_login=? WHERE id=?").run(now(), t.id)); break;
    case "dormant":
      if (!is("active")) return res.status(400).json({ error: "정상 회원만 휴면 처리할 수 있어요." });
      await set("dormant", "관리자 휴면 처리"); break;
    case "withdraw": // 강제 탈퇴 (PURGE_DAYS 동안 복구 가능)
      if (is("withdrawn", "purged")) return res.status(400).json({ error: "이미 탈퇴한 회원이에요." });
      if (!why) return res.status(400).json({ error: "탈퇴 사유를 입력해 주세요." });
      (await withdraw(t.id, "관리자 강제 탈퇴: " + why)); break;
    case "restore":
      if (!is("withdrawn")) return res.status(400).json({ error: "복구할 수 있는 탈퇴 회원이 아니에요." });
      (await db.prepare("UPDATE users SET status='active', reason=NULL, withdrawn_at=NULL, last_login=? WHERE id=?").run(now(), t.id)); break;
    case "purge": // 보관 기간을 기다리지 않고 즉시 파기
      if (!is("withdrawn")) return res.status(400).json({ error: "탈퇴한 회원만 파기할 수 있어요." });
      (await purgeUser(t.id)); break;
    case "chatRestore": // 전체 채팅 박탈 해제 (팀별 신고 제한은 각 신고에서 따로 처리)
      (await setChat(t.id, "ok")); break;
    case "chatBan": // 모든 팀채팅에서 채팅 박탈
      (await setChat(t.id, "banned", why || "관리자 결정")); break;
    default: return res.status(400).json({ error: "알 수 없는 작업이에요." });
  }
  // [공지·알림] 회원에게 알림 (정지·차단된 사람은 풀린 뒤 로그인하면 알림함에서 볼 수 있음. 휴면·탈퇴·파기는 알림 없음)
  const msg = { suspend: "관리자가 계정을 " + (+days) + "일 동안 일시 정지했어요. (사유: " + why + ")",
    ban: "관리자가 계정을 영구 차단했어요. (사유: " + why + ")",
    activate: t.status === "dormant" ? "" : "계정 이용 제한이 풀렸어요. 다시 정상적으로 이용할 수 있어요.",
    restore: "탈퇴 처리된 계정이 복구됐어요.",
    chatBan: "관리자가 모든 팀채팅에서 내 채팅 권한을 박탈했어요. (사유: " + (why || "관리자 결정") + ")",
    chatRestore: t.chat_status === "banned" ? "전체 채팅 권한이 복구됐어요. 다시 팀채팅을 할 수 있어요." : "" }[action];
  if (msg) (await notify(t.id, msg, action.startsWith("chat") ? "#team" : ""));
  res.json({ ok: true });
});

module.exports = router;
