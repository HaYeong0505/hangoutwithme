// ===== API: 마이페이지 프로필 =====
// 소속 · 수상 · 경력 · 포폴 저장, 프로필 사진 올리기 · 지우기 · 보기
const express = require("express");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { UPLOAD_DIR } = require("../lib/config");
const { now, textList } = require("../lib/util");
const { db, profOf } = require("../lib/data");
const { requireUser } = require("../lib/auth");
const router = express.Router();

// 내 프로필 불러오기
router.get("/api/me/profile", requireUser, (req, res) => res.json(profOf(req.user.id)));

// 내 프로필 저장 (보낸 내용으로 통째로 바꿈)
router.put("/api/me/profile", requireUser, (req, res) => {
  const b = req.body || {};
  const pf = (Array.isArray(b.pf) ? b.pf : [])
    .map(p => ({ t: String(p?.t ?? "").trim().slice(0, 60), u: String(p?.u ?? "").trim().slice(0, 300) }))
    .filter(p => p.t && /^https?:\/\//.test(p.u)).slice(0, 30);
  const prof = { aff: String(b.aff ?? "").trim().slice(0, 60), aw: textList(b.aw), car: textList(b.car), pf };
  db.prepare(`INSERT INTO profiles (uid,aff,aw,car,pf,updated_at) VALUES (?,?,?,?,?,?)
    ON CONFLICT(uid) DO UPDATE SET aff=excluded.aff, aw=excluded.aw, car=excluded.car, pf=excluded.pf, updated_at=excluded.updated_at`)
    .run(req.user.id, prof.aff, JSON.stringify(prof.aw), JSON.stringify(prof.car), JSON.stringify(prof.pf), now());
  res.json({ ok: true, ...prof });
});

// ===== 마이페이지: 프로필 사진 =====
const PHOTO_MB = 5;
// photoExt(파일 내용) = 진짜 png/jpg인지 파일 앞부분으로 확인 → ".png" / ".jpg" / "" (확장자만 바꾼 파일은 거절)
const photoExt = b => b.length > 8 && b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) ? ".png"
  : b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff ? ".jpg" : "";
// 사진 올리기: 본문에 파일 내용을 그대로 보냄. 예전 사진 파일은 지움
router.post("/api/me/photo", requireUser, express.raw({ type: () => true, limit: PHOTO_MB + "mb" }), (req, res) => {
  const b = req.body;
  if (!Buffer.isBuffer(b) || !b.length) return res.status(400).json({ error: "빈 파일은 올릴 수 없어요." });
  const ext = photoExt(b);
  if (!ext) return res.status(400).json({ error: "jpg, png 사진만 올릴 수 있어요." });
  const name = crypto.randomBytes(16).toString("hex") + ext;
  fs.writeFileSync(path.join(UPLOAD_DIR, name), b);
  const old = db.prepare("SELECT photo FROM profiles WHERE uid=?").get(req.user.id);
  db.prepare(`INSERT INTO profiles (uid,photo,updated_at) VALUES (?,?,?)
    ON CONFLICT(uid) DO UPDATE SET photo=excluded.photo, updated_at=excluded.updated_at`).run(req.user.id, name, now());
  if (old && old.photo) fs.rm(path.join(UPLOAD_DIR, old.photo), { force: true }, () => {});
  res.json({ ok: true });
});
router.use("/api/me/photo", (err, req, res, next) =>
  res.status(err.type === "entity.too.large" ? 413 : 400).json({ error: err.type === "entity.too.large" ? `사진은 ${PHOTO_MB}MB까지 올릴 수 있어요.` : "사진을 올리지 못했어요." }));
// 사진 지우기
router.delete("/api/me/photo", requireUser, (req, res) => {
  const p = db.prepare("SELECT photo FROM profiles WHERE uid=?").get(req.user.id);
  if (!p || !p.photo) return res.status(404).json({ error: "지울 사진이 없어요." });
  db.prepare("UPDATE profiles SET photo=NULL, updated_at=? WHERE uid=?").run(now(), req.user.id);
  fs.rm(path.join(UPLOAD_DIR, p.photo), { force: true }, () => {});
  res.json({ ok: true });
});
// 사진 보기: 본인, 또는 '프로필 함께 보내기'로 지원받은 팀장만
router.get("/api/photos/:uid", requireUser, (req, res) => {
  const uid = String(req.params.uid), me = req.user.id;
  const ok = uid === me || !!db.prepare(`SELECT 1 FROM apps a JOIN posts p ON p.id=a.pid
    WHERE a.uid=? AND p.owner=? AND IFNULL(a.share_prof,1)!=0`).get(uid, me);
  const p = ok && db.prepare("SELECT photo FROM profiles WHERE uid=?").get(uid);
  if (!p || !p.photo) return res.status(404).json({ error: "사진이 없어요." });
  res.set({ "Content-Type": p.photo.endsWith(".png") ? "image/png" : "image/jpeg", "X-Content-Type-Options": "nosniff", "Cache-Control": "private, no-cache" });
  fs.createReadStream(path.join(UPLOAD_DIR, p.photo)).on("error", () => res.status(404).end()).pipe(res);
});

module.exports = router;
