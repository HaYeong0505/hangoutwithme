// ===== API: 마이페이지 프로필 (소속 · 수상 · 경력 · 포폴) =====
const express = require("express");
const { profOf } = require("../lib/profile");
const { now, textList } = require("../lib/util");
const { requireUser } = require("../middleware/auth");
const { db } = require("../db");
const router = express.Router();

// 내 프로필 불러오기
router.get("/api/me/profile", requireUser, async (req, res) => res.json((await profOf(req.user.id))));
// 내 프로필 저장 (보낸 내용으로 통째로 바꿈)
router.put("/api/me/profile", requireUser, async (req, res) => {
  const b = req.body || {};
  const pf = (Array.isArray(b.pf) ? b.pf : [])
    .map(p => ({ t: String(p?.t ?? "").trim().slice(0, 60), u: String(p?.u ?? "").trim().slice(0, 300) }))
    .filter(p => p.t && /^https?:\/\//.test(p.u)).slice(0, 30);
  const prof = { aff: String(b.aff ?? "").trim().slice(0, 60), aw: textList(b.aw), car: textList(b.car), pf };
  (await db.prepare(`INSERT INTO profiles (uid,aff,aw,car,pf,updated_at) VALUES (?,?,?,?,?,?)
    ON DUPLICATE KEY UPDATE aff=VALUES(aff), aw=VALUES(aw), car=VALUES(car), pf=VALUES(pf), updated_at=VALUES(updated_at)`)
    .run(req.user.id, prof.aff, JSON.stringify(prof.aw), JSON.stringify(prof.car), JSON.stringify(prof.pf), now()));
  res.json({ ok: true, ...prof });
});

module.exports = router;
