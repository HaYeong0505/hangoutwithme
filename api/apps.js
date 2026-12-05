// ===== API: 지원(매칭) =====
// 지원하기 · 취소 · 내 지원 목록 · 받은 신청서 · 합격/불합격 · 결과 확인 · 불참여
const express = require("express");
const { findApp } = require("../lib/apps");
const { notify, tn } = require("../lib/notify");
const { POST_SQL, findPost, VISIBLE, needOf, openRole } = require("../lib/posts");
const { EMPTY_PROF, profOf, ratingOf } = require("../lib/profile");
const { inTeam, addMember } = require("../lib/team");
const { now } = require("../lib/util");
const { requireUser } = require("../middleware/auth");
const { db } = require("../db");
const router = express.Router();

// ===== 지원(매칭) =====
// 지원하기: 마감·정원·중복 지원·내보내진 팀인지 확인하고 지원서(st=w)를 만듦
router.post("/api/posts/:id/apply", requireUser, async (req, res) => {
  const p = (await db.prepare(`${POST_SQL} WHERE p.id=? AND ${VISIBLE}`).get(+req.params.id));
  if (!p || p.blinded) return res.status(404).json({ error: "지원할 수 없는 모집글이에요." });
  if (p.owner === req.user.id) return res.status(400).json({ error: "내가 만든 팀에는 지원할 수 없어요." });
  if (p.status !== "open" || p.done_at) return res.status(400).json({ error: "모집이 마감된 팀이에요." }); // done_at: [마이페이지] 완료된 프로젝트
  if (p.cnt >= p.max) return res.status(400).json({ error: "정원이 다 찼어요." });
  if ((await db.prepare("SELECT 1 FROM apps WHERE pid=? AND uid=? AND st='k'").get(p.id, req.user.id)))
    return res.status(403).json({ error: "팀장이 이 팀에서 내보낸 기록이 있어 다시 지원할 수 없어요." });
  if ((await inTeam(p, req.user.id)) || (await db.prepare("SELECT 1 FROM apps WHERE pid=? AND uid=? AND st IN ('w','p','a')").get(p.id, req.user.id)))
    return res.status(409).json({ error: "이미 지원한 팀이에요." });
  const role = String((req.body || {}).role || "");
  if (!(await needOf(p)).includes(role)) return res.status(400).json({ error: "모집 중인 직무를 골라 주세요." });
  if (!(await openRole(p, role))) return res.status(400).json({ error: `${role} 직무는 모집이 끝났어요. 다른 직무를 골라 주세요.` }); // [모집 직무] 팀장이 '다 구함' 체크
  // [게시판] 자기소개서 10~500자, 프로필 함께 보내기 여부(share: 기본 보냄)
  const intro = String(req.body.intro || "").trim();
  if (intro.length < 10 || intro.length > 500) return res.status(400).json({ error: "자기소개서는 10자 이상 500자 이하로 작성해 주세요." });
  // 같은 지원이 거의 동시에 두 번 오면 위 검사를 둘 다 통과할 수 있음 → DB의 중복 금지(apps_active)가 막고, 여기서 409로 알려 줌
  try {
    (await db.prepare("INSERT INTO apps (pid,uid,role,intro,share_prof,st,created_at,updated_at) VALUES (?,?,?,?,?, 'w',?,?)")
      .run(p.id, req.user.id, role, intro, req.body.share === false ? 0 : 1, now(), now()));
  } catch (e) {
    if (e.code === "ER_DUP_ENTRY") return res.status(409).json({ error: "이미 지원한 팀이에요." });
    throw e;
  }
  (await notify(p.owner, tn(p) + " 팀에 " + req.user.name + "님이 " + role + " 직무로 지원했어요. 신청서를 확인해 주세요.", "#mypage")); // [공지·알림]
  res.json({ ok: true });
});
// [게시판] 지원 취소: 팀장이 아직 결정하지 않은(대기 중) 내 지원만 취소할 수 있음
router.post("/api/apps/:id/cancel", requireUser, async (req, res) => {
  const a = (await findApp(+req.params.id));
  if (!a || a.uid !== req.user.id || a.st !== "w") return res.status(404).json({ error: "취소할 수 있는 지원이 아니에요. (팀장이 이미 결정했을 수 있어요)" });
  (await db.prepare("UPDATE apps SET st='x', updated_at=? WHERE id=?").run(now(), a.id));
  res.json({ ok: true });
});
// 내가 지원한 목록
router.get("/api/my/apps", requireUser, async (req, res) => {
  res.json((await db.prepare("SELECT * FROM apps WHERE uid=? AND st IN ('w','p','r','a') ORDER BY id DESC")
    .all(req.user.id)).map(a => ({ aid: a.id, tid: a.pid, role: a.role, intro: a.intro, st: a.st })));
});
// 내 팀에 들어온 신청서 (대기 중인 것만)
router.get("/api/my/recv", requireUser, async (req, res) => {
  res.json(await Promise.all((await db.prepare("SELECT a.*, u.name uname FROM apps a JOIN posts p ON p.id=a.pid JOIN users u ON u.id=a.uid WHERE p.owner=? AND a.st='w' ORDER BY a.id")
    .all(req.user.id)).map(async a => ({ aid: a.id, tid: a.pid, uid: a.uid, n: a.uname, role: a.role, intro: a.intro, rt: (await ratingOf(a.uid)), // rt: [마이페이지] 받은 별점 평균
      ...(a.share_prof === 0 ? { ...EMPTY_PROF, hidden: true } : (await profOf(a.uid))) })))); // [마이페이지] 지원자 프로필도 같이 ([게시판] 지원자가 함께 보내기를 끈 경우 빼고)
});
// 팀장이 합격/불합격 결정
router.post("/api/apps/:id/decide", requireUser, async (req, res) => {
  const a = (await findApp(+req.params.id)), p = a && (await findPost(a.pid));
  if (!a || !p || p.owner !== req.user.id || a.st !== "w") return res.status(404).json({ error: "처리할 수 있는 신청서가 아니에요." });
  (await db.prepare("UPDATE apps SET st=?, updated_at=? WHERE id=?").run(req.body && req.body.ok ? "p" : "r", now(), a.id));
  (await notify(a.uid, req.body && req.body.ok ? tn(p) + " 팀에 합격했어요! 마이페이지에서 결과를 확인하고 팀에 합류해 주세요."
    : tn(p) + " 팀 지원 결과가 나왔어요. 아쉽게도 이번에는 함께하지 못하게 됐어요.", "#mypage")); // [공지·알림]
  res.json({ ok: true });
});
// 지원자가 결과 확인: 합격이면 팀에 합류(지원한 직무로), 불합격이면 확인 처리
router.post("/api/apps/:id/confirm", requireUser, async (req, res) => {
  const a = (await findApp(+req.params.id)), p = a && (await findPost(a.pid));
  if (!a || !p || a.uid !== req.user.id || !["p", "r"].includes(a.st)) return res.status(404).json({ error: "확인할 결과가 없어요." });
  if (a.st === "r") { (await db.prepare("UPDATE apps SET st='rc', updated_at=? WHERE id=?").run(now(), a.id)); return res.json({ ok: true, joined: false }); }
  // 정원 확인과 합류를 한 묶음(transaction)으로: 모집글 줄을 잠가(FOR UPDATE) 두 사람이 동시에 확인해도 정원을 넘지 않게 함
  const full = await db.transaction(async () => {
    const t = (await db.prepare("SELECT max, (SELECT COUNT(*) FROM team_members m WHERE m.pid=posts.id) cnt FROM posts WHERE id=? FOR UPDATE").get(p.id));
    if (t.cnt >= t.max) return true;
    if (!(await inTeam(p, a.uid))) (await addMember(p.id, a.uid, [a.role]));
    (await db.prepare("UPDATE apps SET st='a', updated_at=? WHERE id=?").run(now(), a.id));
    return false;
  })();
  if (full) return res.status(400).json({ error: "그사이 정원이 다 찼어요. 팀장에게 문의해 주세요." });
  (await notify(p.owner, a.uname + "님이 합격을 확인하고 " + tn(p) + " 팀에 합류했어요.", "#team")); // [공지·알림]
  res.json({ ok: true, joined: true });
});
// 합격했지만 참여하지 않기
router.post("/api/apps/:id/skip", requireUser, async (req, res) => {
  const a = (await findApp(+req.params.id));
  if (!a || a.uid !== req.user.id || a.st !== "p") return res.status(404).json({ error: "불참여할 수 있는 지원이 아니에요." });
  const sp = (await findPost(a.pid)); if (sp) (await notify(sp.owner, a.uname + "님이 " + tn(sp) + " 팀 합격 후 불참여를 선택했어요.", "#mypage")); // [공지·알림]
  (await db.prepare("UPDATE apps SET st='x', updated_at=? WHERE id=?").run(now(), a.id));
  res.json({ ok: true });
});

module.exports = router;
