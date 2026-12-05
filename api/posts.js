// ===== API: 모집글 =====
// 게시판 목록 · 작성 · 수정 · 삭제 · 모집 마감/다시 열기
const express = require("express");
const { notify, tn } = require("../lib/notify");
const { POST_SQL, findPost, VISIBLE, postOut, deletePost, postPeople, setSlots } = require("../lib/posts");
const { addMember } = require("../lib/team");
const { now } = require("../lib/util");
const { viewer, requireUser } = require("../middleware/auth");
const { db } = require("../db");
const router = express.Router();

// 게시판 목록: 블라인드된 글은 작성자 본인에게만 보임
router.get("/api/posts", async (req, res) => {
  const u = (await viewer(req));
  const rows = (await db.prepare(`${POST_SQL} WHERE ${VISIBLE} ORDER BY p.id DESC`).all())
    .filter(p => !p.blinded || (u && p.owner === u.id));
  res.json(await Promise.all(rows.map(p => postOut(p, u))));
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
