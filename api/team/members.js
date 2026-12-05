// ===== API: 팀장 전용 — 수정 권한 · 팀원 내보내기 · 프로젝트 완료 =====
const express = require("express");
const { notify, tn } = require("../../lib/notify");
const { memOf, inTeam } = require("../../lib/team");
const { now } = require("../../lib/util");
const { requireMember, deny } = require("../../middleware/auth");
const { db } = require("../../db");
const router = express.Router();

// teamMember = 팀장인지 확인하고, 대상 팀원을 찾음 (아래 두 API가 같이 씀)
const teamMember = async (req, res) => {
  if (!req.lead) { deny(res, "팀장만 할 수 있어요."); return null; }
  const uid = String(req.params.uid);
  if (!(await inTeam(req.team, uid))) { res.status(404).json({ error: "이 팀의 팀원이 아니에요." }); return null; }
  if (uid === req.team.owner) { res.status(400).json({ error: "팀장 본인에게는 할 수 없어요." }); return null; }
  return { uid };
};
// 수정 권한 주기/회수
router.post("/api/teams/:pid/members/:uid/editor", requireMember, async (req, res) => {
  const t = (await teamMember(req, res)); if (!t) return;
  (await db.prepare("UPDATE team_members SET can_edit=? WHERE pid=? AND uid=?").run((req.body || {}).on ? 1 : 0, req.team.id, t.uid));
  res.json({ ok: true });
});
// 내보내기: 팀원 목록에서 빼고(맡은 직무 · 수정 권한도 같이 없어짐), 팀채팅 접근을 막음 (같은 팀에 다시 지원할 수 없음). 쓴 글과 메시지는 남음
router.post("/api/teams/:pid/members/:uid/kick", requireMember, async (req, res) => {
  if (req.team.done_at) return deny(res, "완료된 프로젝트에서는 팀원을 내보낼 수 없어요."); // [마이페이지]
  const t = (await teamMember(req, res)); if (!t) return;
  await db.transaction(async () => {
    (await db.prepare("DELETE FROM team_members WHERE pid=? AND uid=?").run(req.team.id, t.uid));
    (await db.prepare("UPDATE apps SET st='k', updated_at=? WHERE pid=? AND uid=? AND st='a'").run(now(), req.team.id, t.uid));
    (await db.prepare("DELETE FROM team_av WHERE pid=? AND uid=?").run(req.team.id, t.uid));
    (await db.prepare("DELETE FROM team_chat_block WHERE pid=? AND uid=?").run(req.team.id, t.uid));
  })();
  (await notify(t.uid, tn(req.team) + " 팀에서 팀장이 나를 내보냈어요. 이 팀채팅에는 더 이상 들어갈 수 없어요.", "#board")); // [공지·알림]
  res.json({ ok: true });
});
// [마이페이지] 팀장: 프로젝트 완료 → 모집 마감 + 대기·합격 전 지원 취소. 이후 팀원끼리 후기를 남길 수 있음 (되돌릴 수 없음)
router.post("/api/teams/:pid/done", requireMember, async (req, res) => {
  const p = req.team;
  if (!req.lead) return deny(res, "팀장만 할 수 있어요.");
  if (p.done_at) return res.status(400).json({ error: "이미 완료된 프로젝트예요." });
  if (p.cnt < 2) return res.status(400).json({ error: "팀원이 있어야 프로젝트를 완료할 수 있어요." });
  (await db.prepare("UPDATE posts SET done_at=?, status='closed' WHERE id=?").run(now(), p.id));
  const pend = (await db.prepare("SELECT uid FROM apps WHERE pid=? AND st IN ('w','p')").all(p.id)); // [공지·알림] 취소될 지원자
  (await db.prepare("UPDATE apps SET st='x', updated_at=? WHERE pid=? AND st IN ('w','p')").run(now(), p.id));
  for (const m of (await memOf(p))) if (m.uid !== p.owner) (await notify(m.uid, tn(p) + " 프로젝트가 완료됐어요! 함께한 팀원들에게 후기를 남겨 보세요.", "#mypage")); // [공지·알림]
  for (const x of pend) (await notify(x.uid, tn(p) + " 팀이 프로젝트를 마쳐서 지원이 취소됐어요.", "#board"));
  res.json({ ok: true });
});

module.exports = router;
