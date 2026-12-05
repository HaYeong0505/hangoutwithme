// ===== API: 관리자 =====
// 회원 관리 · 모집글 관리 · 매칭 현황 · 신고 처리 (공지 관리는 api/notices.js, 공모전 관리는 api/contests.js)
const express = require("express");
const { DORMANT_DAYS, PURGE_DAYS, SUSPEND_DAYS, REPORT_REASONS } = require("../lib/config");
const { now, daysLater } = require("../lib/util");
const { db, findUser, POST_SQL, findPost, purgeUser, sweep, withdraw, postOut, notify, tn, chatState } = require("../lib/data");
const { requireAdmin } = require("../middleware/auth");
const router = express.Router();

// ===== 관리자: 회원 =====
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

// ===== 관리자: 모집글 =====
// appCounts(모집글 번호) = 그 글의 지원 상태별 개수 (대기 몇 명, 참여 몇 명 …)
const appCounts = async pid => {
  const c = { w: 0, p: 0, r: 0, a: 0, rc: 0, x: 0 };
  for (const r of (await db.prepare("SELECT st, COUNT(*) n FROM apps WHERE pid=? GROUP BY st").all(pid))) c[r.st] = r.n;
  return c;
};
// 모집글 목록 + 검색 (블라인드된 글, 탈퇴 회원 글도 다 보임)
router.get("/api/admin/posts", requireAdmin, async (req, res) => {
  const q = `%${String(req.query.q || "").trim()}%`;
  const rows = await Promise.all((await db.prepare(`SELECT * FROM (${POST_SQL}) p WHERE LOWER(p.name) LIKE LOWER(?) OR LOWER(p.ctitle) LIKE LOWER(?) OR LOWER(p.owner) LIKE LOWER(?) OR LOWER(p.owner_name) LIKE LOWER(?) ORDER BY p.id DESC`).all(q, q, q, q))
    .map(async p => ({ ...p, owner_status: (await findUser(p.owner)).status,
      open_reports: (await db.prepare("SELECT COUNT(*) n FROM reports WHERE ttype='post' AND tid=? AND status='open'").get(String(p.id))).n })));
  res.json(await Promise.all(rows.map(async p => ({ ...(await postOut(p, { role: "admin" })), ownerStatus: p.owner_status, openReports: p.open_reports, counts: (await appCounts(p.id)), createdAt: p.created_at }))));
});
// 블라인드 켜기/끄기 (켜면 작성자 말고는 안 보임)
router.post("/api/admin/posts/:id/blind", requireAdmin, async (req, res) => {
  const p = (await findPost(+req.params.id)), { blind, reason } = req.body || {};
  if (!p) return res.status(404).json({ error: "없는 모집글이에요." });
  const why = String(reason || "").trim();
  if (blind && !why) return res.status(400).json({ error: "블라인드 사유를 입력해 주세요." });
  (await db.prepare("UPDATE posts SET blinded=?, blind_reason=? WHERE id=?").run(blind ? 1 : 0, blind ? why : null, p.id));
  if (!!blind !== !!p.blinded) (await notify(p.owner, blind ? "관리자가 " + tn(p) + " 모집글을 블라인드했어요. 게시판에서 숨겨지고 새 지원을 받을 수 없어요. (사유: " + why + ")"
    : "관리자가 " + tn(p) + " 모집글의 블라인드를 풀었어요.", "#post/" + p.id)); // [공지·알림]
  res.json({ ok: true });
});
// 모집 상태 강제로 바꾸기 (open 모집 중 / closed 마감)
router.post("/api/admin/posts/:id/status", requireAdmin, async (req, res) => {
  const p = (await findPost(+req.params.id)), st = (req.body || {}).status;
  if (!p) return res.status(404).json({ error: "없는 모집글이에요." });
  if (!["open", "closed"].includes(st)) return res.status(400).json({ error: "모집 상태가 올바르지 않아요." });
  (await db.prepare("UPDATE posts SET status=? WHERE id=?").run(st, p.id));
  if (st !== p.status) (await notify(p.owner, "관리자가 " + tn(p) + " 모집글을 " + (st === "closed" ? "모집 마감" : "모집 중") + "으로 바꿨어요.", "#post/" + p.id)); // [공지·알림]
  res.json({ ok: true });
});

// ===== 관리자: 매칭 현황 =====
router.get("/api/admin/matching", requireAdmin, async (req, res) => {
  const posts = (await db.prepare(POST_SQL + " ORDER BY p.id DESC").all());
  const tot = { w: 0, p: 0, r: 0, a: 0, rc: 0, x: 0 };
  for (const r of (await db.prepare("SELECT st, COUNT(*) n FROM apps GROUP BY st").all())) tot[r.st] = r.n;
  const rows = await Promise.all(posts.map(async p => ({ id: p.id, name: p.name, ctitle: p.ctitle, ownerName: p.owner_name, mem: p.cnt, max: p.max, full: p.cnt >= p.max,
    status: p.status, blinded: !!p.blinded, counts: (await appCounts(p.id)) })));
  const recent = (await db.prepare(`SELECT a.id, u.name uname, a.role, a.st, a.updated_at, p.name pname FROM apps a
    JOIN users u ON u.id=a.uid JOIN posts p ON p.id=a.pid ORDER BY a.updated_at DESC LIMIT 20`).all());
  const decided = tot.a + tot.p + tot.r + tot.rc + tot.x;
  res.json({
    summary: { posts: posts.length, open: rows.filter(r => r.status === "open" && !r.full).length,
      closed: rows.filter(r => r.status === "closed" || r.full).length, blinded: rows.filter(r => r.blinded).length,
      apps: tot, acceptRate: decided ? Math.round((tot.a + tot.p + tot.x) / decided * 100) : 0 },
    rows, recent,
  });
});

// ===== 관리자: 신고 =====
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
