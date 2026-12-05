// ===== API: 팀채팅 방 불러오기 =====
// 공지 · 채팅 · 자료 · 투표 · 일정 · 시간 조율 · (팀장에게) 팀원 목록을 한 번에. 화면은 3초마다 부름
const express = require("express");
const { canEditNotice, canDelLib, fileKind } = require("../../lib/team-room");
const { memOf, chatState, chatUntil } = require("../../lib/team");
const { findUser } = require("../../lib/users");
const { requireMember } = require("../../middleware/auth");
const { db } = require("../../db");
const router = express.Router();

// 팀장이 보는 팀원 목록 (역할, 계정 상태, 채팅 상태, 수정 권한)
const membersOf = async p => Promise.all((await memOf(p)).map(async m => {
  const u = (await findUser(m.uid));
  return { uid: m.uid, n: m.n, r: m.r, roles: m.roles, lead: m.lead, editor: m.editor,
    status: u ? u.status : null, until: u ? u.until : null, chat: (await chatState(p.id, u)), chatUntil: u ? (await chatUntil(p.id, u.id)) : "" };
}));
// 팀채팅 전체 내용 한 번에 불러오기
router.get("/api/teams/:pid", requireMember, async (req, res) => {
  const pid = req.team.id, me = req.user.id;
  // [안 읽은 채팅] 채팅 탭을 보고 있으면(?seen=1) 지금 마지막 메시지까지 읽음 (앞으로만, 뒤로 안 돌아감)
  if (req.query.seen) (await db.prepare(`INSERT INTO team_read (uid,pid,last_mid) VALUES (?,?,(SELECT IFNULL(MAX(id),0) FROM team_msgs WHERE pid=?))
    ON DUPLICATE KEY UPDATE last_mid=GREATEST(last_mid, VALUES(last_mid))`).run(me, pid, pid));
  // [안 읽은 채팅] 팀원마다 어디까지 읽었는지 (l = 읽은 마지막 메시지 번호, 한 번도 안 열었으면 0)
  const reads = (await db.prepare("SELECT tm.uid, IFNULL(r.last_mid,0) l FROM team_members tm LEFT JOIN team_read r ON r.uid=tm.uid AND r.pid=tm.pid WHERE tm.pid=?").all(pid));
  const file = async fid => { const f = fid && (await db.prepare("SELECT * FROM files WHERE id=?").get(fid)); return f ? { fid: f.id, fn: f.name, fk: fileKind(f.mime) } : {}; };
  const nt = await Promise.all((await db.prepare("SELECT n.*, u.name uname FROM team_nt n JOIN users u ON u.id=n.uid WHERE n.pid=? ORDER BY n.id DESC").all(pid))
    .map(async n => ({ id: n.id, t: n.title, b: n.body, u: n.url || "", w: n.uname, at: n.created_at, can: canEditNotice(req, n), ...(await file(n.fid)) })));
  const msgs = (await db.prepare(`SELECT m.*, u.name uname, (SELECT COUNT(*) FROM team_msg_ck c WHERE c.mid=m.id AND c.uid!=?) ck,
      EXISTS(SELECT 1 FROM team_msg_ck c WHERE c.mid=m.id AND c.uid=?) my
    FROM team_msgs m JOIN users u ON u.id=m.uid WHERE m.pid=? ORDER BY m.id DESC LIMIT 500`).all(me, me, pid)).reverse()
    .map(m => ({ id: m.id, w: m.uname, t: m.text, at: m.created_at, ck: m.ck, my: m.my ? 1 : 0, me: m.uid === me ? 1 : 0,
      ur: reads.filter(x => x.uid !== m.uid && x.l < m.id).length })); // ur: [안 읽은 채팅] 아직 안 읽은 팀원 수 (보낸 사람 빼고)
  const lib = await Promise.all((await db.prepare("SELECT * FROM team_lib WHERE pid=? ORDER BY id DESC").all(pid))
    .map(async x => ({ id: x.id, k: x.kind, n: x.name, u: x.url || "", can: canDelLib(req, x), ...(await file(x.fid)) })));
  const vt = await Promise.all((await db.prepare("SELECT * FROM team_vt WHERE pid=? ORDER BY id DESC").all(pid)).map(async v => {
    const picks = (await db.prepare("SELECT uid, opt FROM team_vt_pick WHERE vid=?").all(v.id)), mine = picks.find(p => p.uid === me);
    return { id: v.id, q: v.q, o: JSON.parse(v.opts).map((x, i) => ({ x, n: picks.filter(p => p.opt === i).length })), my: mine ? mine.opt : -1 };
  }));
  const ev = (await db.prepare("SELECT * FROM team_ev WHERE pid=? ORDER BY d, id").all(pid))
    .map(e => ({ id: e.id, d: e.d, t: e.title, todo: e.todo, done: e.done }));
  const av = (await db.prepare("SELECT a.d, a.h, a.uid, IFNULL(u.name, a.uid) n FROM team_av a LEFT JOIN users u ON u.id=a.uid WHERE a.pid=?").all(pid))
    .map(a => ({ d: a.d, h: a.h, n: a.n, me: a.uid === me ? 1 : 0 }));
  // perm: 화면에서 버튼을 보여 줄지 정하는 데 씀 (실제 검사는 각 API가 다시 함)
  const perm = { lead: req.lead, editor: req.editor, chat: (await chatState(pid, req.user)), chatUntil: (await chatUntil(pid, req.user.id)) };
  res.json({ nt, msgs, lib, vt, ev, av, perm, members: req.lead ? (await membersOf(req.team)) : undefined });
});

module.exports = router;
