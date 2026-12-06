// ===== API: [팀장 프로필] 모집글 상세에서 보는 팀장 정보 =====
// 화면은 client/src/features/leader.jsx. 설명: docs/leader.md
const express = require("express");
const fs = require("fs");
const path = require("path");
const { UPLOAD_DIRS } = require("../lib/config");
const { VISIBLE } = require("../lib/posts");
const { profOf, ratingOf } = require("../lib/profile");
const { findUser } = require("../lib/users");
const { ymd } = require("../lib/util");
const { requireUser } = require("../middleware/auth");
const { db } = require("../db");
const router = express.Router();

// [팀장 프로필] (client/src/features/leader.jsx) — 모집글 상세에서 팀장 이름을 누르면 보이는 창. 로그인한 회원만
//   게시판에서 볼 수 있는 모집글의 팀장만 (탈퇴한 팀장 글 · 남의 블라인드 글은 404)
const leaderPost = async (req, res) => {
  const p = (await db.prepare(`SELECT * FROM posts p WHERE p.id=? AND ${VISIBLE}`).get(+req.params.id));
  if (!p || (p.blinded && p.owner !== req.user.id)) { res.status(404).json({ error: "없거나 볼 수 없는 모집글이에요." }); return null; }
  return p;
};
// 프로필(소속 · 경력 · 수상 · 포폴) + 별점 평균 · 후기 수 + 최근 후기 3개(쓴 사람 이름은 안 보냄) + 팀장으로 만든 팀 수 · 완료한 프로젝트 수
router.get("/api/posts/:id/leader", requireUser, async (req, res) => {
  const p = (await leaderPost(req, res)); if (!p) return;
  const u = (await findUser(p.owner)), prof = (await profOf(u.id));
  const recent = (await db.prepare("SELECT r.stars, r.body, r.created_at, IFNULL(pp.name,'') team FROM reviews r LEFT JOIN posts pp ON pp.id=r.pid WHERE r.to_uid=? ORDER BY r.id DESC LIMIT 3").all(u.id))
    .map(r => ({ s: r.stars, t: r.body, team: r.team, at: ymd(r.created_at) }));
  res.json({ name: u.name, photo: !!prof.photo, aff: prof.aff, car: prof.car, aw: prof.aw, pf: prof.pf,
    rating: (await ratingOf(u.id)), reviews: (await db.prepare("SELECT COUNT(*) n FROM reviews WHERE to_uid=?").get(u.id)).n, recent,
    led: (await db.prepare("SELECT COUNT(*) n FROM posts WHERE owner=?").get(u.id)).n,
    done: (await db.prepare("SELECT COUNT(*) n FROM posts WHERE owner=? AND done_at IS NOT NULL").get(u.id)).n });
});
// 팀장 프로필 사진
router.get("/api/posts/:id/leader/photo", requireUser, async (req, res) => {
  const p = (await leaderPost(req, res)); if (!p) return;
  const ph = (await db.prepare("SELECT photo FROM profiles WHERE uid=?").get(p.owner));
  if (!ph || !ph.photo) return res.status(404).json({ error: "사진이 없어요." });
  res.set({ "Content-Type": ph.photo.endsWith(".png") ? "image/png" : "image/jpeg", "X-Content-Type-Options": "nosniff", "Cache-Control": "private, no-cache" });
  fs.createReadStream(path.join(UPLOAD_DIRS.profile, ph.photo)).on("error", () => res.status(404).end()).pipe(res);
});

module.exports = router;
