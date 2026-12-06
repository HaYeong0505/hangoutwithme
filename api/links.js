// ===== API: [초대] 회원 고유 링크 화면 (#u/코드) =====
// 화면은 client/src/features/invite.jsx. 설명: docs/invite.md
const express = require("express");
const fs = require("fs");
const path = require("path");
const { UPLOAD_DIRS } = require("../lib/config");
const { byCode, linkable } = require("../lib/links");
const { POST_SQL, slotsOf } = require("../lib/posts");
const { profOf, ratingOf } = require("../lib/profile");
const { inTeam } = require("../lib/team");
const { viewer, requireUser } = require("../middleware/auth");
const { db } = require("../db");
const router = express.Router();

// inviteTeams(나, 상대) = 내가 팀장인 진행 중인 팀 목록 + 그 사람을 초대할 수 있는지 (링크 화면의 '내 팀에 초대'용)
async function inviteTeams(me, to) {
  return Promise.all((await db.prepare(`${POST_SQL} WHERE p.owner=? AND p.done_at IS NULL ORDER BY p.id DESC`).all(me)).map(async p => ({
    id: p.id, name: p.name, ctitle: p.ctitle, need: (await slotsOf(p)).filter(s => !s.done).map(s => s.r), full: p.cnt >= p.max, member: (await inTeam(p, to.id)),
    pending: !!(await db.prepare("SELECT 1 FROM invites WHERE pid=? AND to_uid=? AND status='w'").get(p.id, to.id)) })));
}
// 링크로 회원 보기: 로그인 안 했으면 이름만, 로그인했으면 프로필(소속·경력·수상·포폴·별점)까지. 아이디·이메일은 안 보냄
router.get("/api/u/:code", async (req, res) => {
  const u = (await byCode(String(req.params.code)));
  if (!linkable(u)) return res.status(404).json({ error: "없거나 지금은 사용할 수 없는 링크예요." });
  const me = (await viewer(req));
  if (!me) return res.json({ code: u.link_code, name: u.name, login: false });
  const ph = (await db.prepare("SELECT photo FROM profiles WHERE uid=?").get(u.id));
  res.json({ code: u.link_code, name: u.name, login: true, self: me.id === u.id, photo: !!(ph && ph.photo), ...(await profOf(u.id)),
    rating: (await ratingOf(u.id)), reviews: (await db.prepare("SELECT COUNT(*) n FROM reviews WHERE to_uid=?").get(u.id)).n,
    teams: me.id === u.id ? [] : (await inviteTeams(me.id, u)) });
});
// 링크 화면의 프로필 사진 (로그인한 회원만)
router.get("/api/u/:code/photo", requireUser, async (req, res) => {
  const u = (await byCode(String(req.params.code))), p = linkable(u) && (await db.prepare("SELECT photo FROM profiles WHERE uid=?").get(u.id));
  if (!p || !p.photo) return res.status(404).json({ error: "사진이 없어요." });
  res.set({ "Content-Type": p.photo.endsWith(".png") ? "image/png" : "image/jpeg", "X-Content-Type-Options": "nosniff", "Cache-Control": "private, no-cache" });
  fs.createReadStream(path.join(UPLOAD_DIRS.profile, p.photo)).on("error", () => res.status(404).end()).pipe(res);
});

module.exports = router;
