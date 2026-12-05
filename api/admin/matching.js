// ===== API: 관리자 — 매칭 현황 =====
const express = require("express");
const { appCounts } = require("../../lib/apps");
const { POST_SQL } = require("../../lib/posts");
const { requireAdmin } = require("../../middleware/auth");
const { db } = require("../../db");
const router = express.Router();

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

module.exports = router;
