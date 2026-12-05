// ===== API: 모집글 =====
// 게시판 목록 · 작성 · 수정 · 삭제 · 마감 · 찜 · 팀장 프로필
const express = require("express");
const fs = require("fs");
const path = require("path");
const { UPLOAD_DIR } = require("../lib/config");
const { now, ymd } = require("../lib/util");
const { db, findUser, POST_SQL, findPost, addMember, setSlots, VISIBLE, postOut, deletePost, postPeople, profOf, ratingOf, notify, tn } = require("../lib/data");
const { viewer, requireUser } = require("../middleware/auth");
const router = express.Router();

// ===== 모집글 =====

// 게시판 목록: 블라인드된 글은 작성자 본인에게만 보임
router.get("/api/posts", async (req, res) => {
  const u = (await viewer(req));
  const rows = (await db.prepare(`${POST_SQL} WHERE ${VISIBLE} ORDER BY p.id DESC`).all())
    .filter(p => !p.blinded || (u && p.owner === u.id));
  res.json(await Promise.all(rows.map(p => postOut(p, u))));
});
// [찜] 관심 모집글 (js/fav.js) — 찜 목록은 bookmarks 표 (모집글이 지워지면 같이 지워짐)
// 내 찜 목록 → [모집글 번호] (게시판에서 안 보이는 글 = 탈퇴한 팀장 글 · 남의 블라인드 글은 빼고)
router.get("/api/my/favs", requireUser, async (req, res) => {
  const rows = (await db.prepare(`SELECT b.pid FROM bookmarks b JOIN posts p ON p.id=b.pid WHERE b.uid=? AND ${VISIBLE} AND (p.blinded=0 OR p.owner=?) ORDER BY b.created_at DESC`).all(req.user.id, req.user.id));
  res.json(rows.map(r => r.pid));
});
// 찜 켜기/끄기 {on: true/false}. 내가 만든 팀은 찜 못 함. 이미 찜했는데 또 켜도 오류 아님
router.post("/api/posts/:id/fav", requireUser, async (req, res) => {
  const p = (await db.prepare(`SELECT * FROM posts p WHERE p.id=? AND ${VISIBLE}`).get(+req.params.id));
  if (!p || (p.blinded && p.owner !== req.user.id)) return res.status(404).json({ error: "없거나 볼 수 없는 모집글이에요." });
  if (p.owner === req.user.id) return res.status(400).json({ error: "내가 만든 팀은 찜할 수 없어요." });
  if ((req.body || {}).on) (await db.prepare("INSERT IGNORE INTO bookmarks (uid,pid,created_at) VALUES (?,?,?)").run(req.user.id, p.id, now()));
  else (await db.prepare("DELETE FROM bookmarks WHERE uid=? AND pid=?").run(req.user.id, p.id));
  res.json({ ok: true, on: !!(req.body || {}).on });
});

// [팀장 프로필] (js/leader.js) — 모집글 상세에서 팀장 이름을 누르면 보이는 창. 로그인한 회원만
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
  fs.createReadStream(path.join(UPLOAD_DIR, ph.photo)).on("error", () => res.status(404).end()).pipe(res);
});

// readPostBody(보낸 내용, 지금 최대 인원) = 모집글 작성·수정 때 보낸 값 검사하고 정리하기
//   ctitle = 공모전 이름 (등록된 공모전만) → contest_id로 바꿈
//   [모집 직무] slots [{r, n, done}] (예전 방식 need ["기획"]도 받음 → 직무마다 1명)
//   최대 인원(max)은 직무별 인원과 완전히 따로 (한 사람이 직무 여러 개를 맡을 수 있어서). 안 보내면 수정은 지금 값, 새 글은 4
async function readPostBody(b, curMax) {
  let slots = null;
  if (Array.isArray(b.slots)) {
    const seen = new Set(); slots = [];
    for (const s of b.slots) {
      const r = String((s && s.r) || "").trim().slice(0, 20), n = Math.round(+(s && s.n));
      if (!r || seen.has(r)) continue;
      if (!(n >= 1 && n <= 9)) return { error: `"${r}" 모집 인원은 1~9명으로 적어 주세요.` };
      seen.add(r); slots.push({ r, n, done: !!s.done });
    }
  } else slots = [...new Set((Array.isArray(b.need) ? b.need : []).map(s => String(s).trim().slice(0, 20)).filter(Boolean))].map(r => ({ r, n: 1, done: false }));
  const v = { ctitle: String(b.ctitle || "").trim(), name: String(b.name || "").trim(), cond: String(b.cond || "").trim(),
    lv: +b.lv, max: b.max == null ? (curMax || 4) : Math.round(+b.max), slots, desc: String(b.desc || "").trim().slice(0, 1000) }; // desc: [게시판] 팀 설명 (선택)
  if (!v.ctitle || !v.name || !v.cond || !slots.length) return { error: "공모전, 팀명, 모집 조건, 모집 직무를 모두 입력해 주세요." };
  const c = (await db.prepare("SELECT id FROM contests WHERE t=?").get(v.ctitle));
  if (!c) return { error: "주요공모전에 등록된 공모전만 고를 수 있어요. 없는 공모전은 주요공모전 화면에서 등록을 요청해 주세요." };
  v.contest_id = c.id;
  if (![1, 2, 3].includes(v.lv)) return { error: "참여 수준이 올바르지 않아요." };
  if (!(v.max >= 2 && v.max <= 10)) return { error: "최대 인원은 2~10명으로 정해 주세요." };
  return { v };
}
// 모집글 작성 (작성자가 팀장이 되고 팀원 목록에 들어감)
router.post("/api/posts", requireUser, async (req, res) => {
  const { v, error } = (await readPostBody(req.body || {}));
  if (error) return res.status(400).json({ error });
  const id = await db.transaction(async () => {
    const pid = (await db.prepare("INSERT INTO posts (owner,contest_id,name,lv,cond,max,descr,created_at) VALUES (?,?,?,?,?,?,?,?)")
      .run(req.user.id, v.contest_id, v.name, v.lv, v.cond, v.max, v.desc, now())).lastInsertRowid;
    (await setSlots(pid, v.slots));
    (await addMember(pid, req.user.id));
    return pid;
  })();
  res.json((await postOut((await findPost(id)), req.user)));
});
// 모집글 수정 (팀장만). 최대 인원은 지금 팀원 수보다 작게 못 줄임
router.put("/api/posts/:id", requireUser, async (req, res) => {
  const p = (await findPost(+req.params.id));
  if (!p || p.owner !== req.user.id) return res.status(404).json({ error: "수정할 수 있는 모집글이 아니에요." });
  const { v, error } = (await readPostBody(req.body || {}, p.max));
  if (error) return res.status(400).json({ error });
  await db.transaction(async () => {
    (await db.prepare("UPDATE posts SET contest_id=?, name=?, lv=?, cond=?, max=?, descr=? WHERE id=?")
      .run(v.contest_id, v.name, v.lv, v.cond, Math.max(v.max, Math.min(10, p.cnt)), v.desc, p.id));
    (await setSlots(p.id, v.slots));
  })();
  res.json((await postOut((await findPost(p.id)), req.user)));
});

// 모집글 삭제 (팀장만). 지원서와 팀채팅 내용도 같이 지움
router.delete("/api/posts/:id", requireUser, async (req, res) => {
  const p = (await findPost(+req.params.id));
  if (!p || p.owner !== req.user.id) return res.status(404).json({ error: "삭제할 수 있는 모집글이 아니에요." });
  if (p.done_at) return res.status(400).json({ error: "완료된 프로젝트는 팀원들의 후기가 걸려 있어서 삭제할 수 없어요." }); // [마이페이지]
  const told = (await postPeople(p)); // [공지·알림] 대기·합격 전 지원자 · 초대받은 사람 · 팀원에게 알림
  (await deletePost(p));
  for (const uid of told) (await notify(uid, tn(p) + " 모집글을 팀장이 삭제했어요. 지원과 팀채팅도 함께 정리됐어요.", "#board"));
  res.json({ ok: true });
});

// [게시판] 팀장: 모집 마감 / 다시 열기 {status: "closed" | "open"}. 대기 중인 신청서는 그대로 남음. 완료된 프로젝트는 못 바꿈
router.post("/api/posts/:id/status", requireUser, async (req, res) => {
  const p = (await findPost(+req.params.id)), st = (req.body || {}).status;
  if (!p || p.owner !== req.user.id) return res.status(404).json({ error: "바꿀 수 있는 모집글이 아니에요." });
  if (!["open", "closed"].includes(st)) return res.status(400).json({ error: "모집 상태가 올바르지 않아요." });
  if (p.done_at) return res.status(400).json({ error: "완료된 프로젝트는 다시 열 수 없어요." });
  (await db.prepare("UPDATE posts SET status=? WHERE id=?").run(st, p.id));
  res.json({ ok: true });
});

module.exports = router;
