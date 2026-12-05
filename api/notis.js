// ===== API: 🔔 내 알림함 =====
// 알림 만들기(notify)는 lib/notify.js
const express = require("express");
const { requireUser } = require("../middleware/auth");
const { db } = require("../db");
const router = express.Router();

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
