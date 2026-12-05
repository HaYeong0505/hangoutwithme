// ===== API: 사이트 공지(📢) · 내 알림(🔔) =====
// 알림 만들기(notify)는 lib/data.js
const express = require("express");
const { now, str } = require("../lib/util");
const { db } = require("../lib/data");
const { viewer, requireUser, requireAdmin } = require("../middleware/auth");
const router = express.Router();

// 공지 목록: 누구나 (로그인 안 해도). 고정 먼저, 그다음 최신 순 50개. ed = 고친 시각 (안 고쳤으면 "")
const noticeOut = n => ({ id: n.id, title: n.title, body: n.body, pin: !!n.pin, at: n.created_at, ed: n.updated_at !== n.created_at ? n.updated_at : "" });
//   [새 공지] 로그인했으면 공지마다 r = 읽었는지 (로그인 안 하면 r 없음)
router.get("/api/notices", async (req, res) => {
  const u = (await viewer(req)), seen = u && new Set((await db.prepare("SELECT nid FROM notice_reads WHERE uid=?").all(u.id)).map(r => r.nid));
  res.json((await db.prepare("SELECT * FROM notices ORDER BY pin DESC, id DESC LIMIT 50").all()).map(n => seen ? { ...noticeOut(n), r: seen.has(n.id) } : noticeOut(n)));
});
// [새 공지] 공지 하나 읽음 (이미 읽었어도 오류 아님)
router.post("/api/notices/:id/read", requireUser, async (req, res) => {
  const n = (await db.prepare("SELECT id FROM notices WHERE id=?").get(+req.params.id));
  if (!n) return res.status(404).json({ error: "없는 공지예요." });
  (await db.prepare("INSERT IGNORE INTO notice_reads (uid,nid) VALUES (?,?)").run(req.user.id, n.id));
  res.json({ ok: true });
});
// readNotice(요청 내용) = 제목 100자 · 내용 2000자 · 고정 여부로 정리
const readNotice = b => ({ title: str((b || {}).title, 100), body: str((b || {}).body, 2000), pin: (b || {}).pin ? 1 : 0 });
// 관리자: 공지 쓰기 {title, body, pin} / 고치기 / 지우기
router.post("/api/admin/notices", requireAdmin, async (req, res) => {
  const n = readNotice(req.body);
  if (!n.title || !n.body) return res.status(400).json({ error: "제목과 내용을 입력해 주세요." });
  const t = now();
  const nid = (await db.prepare("INSERT INTO notices (title,body,pin,uid,created_at,updated_at) VALUES (?,?,?,?,?,?)").run(n.title, n.body, n.pin, req.user.id, t, t)).lastInsertRowid;
  (await db.prepare("INSERT IGNORE INTO notice_reads (uid,nid) VALUES (?,?)").run(req.user.id, nid)); // [새 공지] 쓴 사람은 읽은 걸로
  res.json({ ok: true });
});
router.put("/api/admin/notices/:id", requireAdmin, async (req, res) => {
  const n = readNotice(req.body);
  if (!n.title || !n.body) return res.status(400).json({ error: "제목과 내용을 입력해 주세요." });
  const r = (await db.prepare("UPDATE notices SET title=?, body=?, pin=?, updated_at=? WHERE id=?").run(n.title, n.body, n.pin, now(), +req.params.id));
  if (!r.changes) return res.status(404).json({ error: "없는 공지예요." });
  res.json({ ok: true });
});
router.delete("/api/admin/notices/:id", requireAdmin, async (req, res) => {
  if (!(await db.prepare("DELETE FROM notices WHERE id=?").run(+req.params.id)).changes) return res.status(404).json({ error: "없는 공지예요." });
  res.json({ ok: true });
});

// 내 알림: 최근 50개 + 안 읽은 개수 → {list: [{id, t 글자, l 갈 주소, r 읽었는지, at 시각}], unread}
router.get("/api/notis", requireUser, async (req, res) => {
  const me = req.user.id;
  res.json({
    list: (await db.prepare("SELECT * FROM notis WHERE uid=? ORDER BY id DESC LIMIT 50").all(me))
      .map(x => ({ id: x.id, t: x.text, l: x.link || "", r: !!x.seen, at: x.created_at })),
    unread: (await db.prepare("SELECT COUNT(*) n FROM notis WHERE uid=? AND seen=0").get(me)).n,
  });
});
// 모두 읽음 / 하나 읽음 (내 알림만)
router.post("/api/notis/read-all", requireUser, async (req, res) => {
  (await db.prepare("UPDATE notis SET seen=1 WHERE uid=? AND seen=0").run(req.user.id));
  res.json({ ok: true });
});
router.post("/api/notis/:id/read", requireUser, async (req, res) => {
  if (!(await db.prepare("UPDATE notis SET seen=1 WHERE id=? AND uid=?").run(+req.params.id, req.user.id)).changes)
    return res.status(404).json({ error: "없는 알림이에요." });
  res.json({ ok: true });
});

module.exports = router;
