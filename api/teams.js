// ===== API: 팀채팅 =====
// 팀방 불러오기 · 파일 · 공지 · 채팅 · 자료 · 투표 · 일정 · 시간 조율 · 팀원 관리 · 프로젝트 완료
const express = require("express");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { UPLOAD_DIR, MAX_UPLOAD_MB, FILE_TYPES } = require("../lib/config");
const { now, fmt, str, isDate, isUrl } = require("../lib/util");
const { db, findUser, findPost, memOf, inTeam, notify, tn, chatState, chatUntil } = require("../lib/data");
const { requireUser, isMember, requireMember, deny } = require("../middleware/auth");
const { rawFile, uploadError } = require("../middleware/upload");
const router = express.Router();

// ===== 팀채팅 =====

const NEED_EDITOR = "팀장이나 수정 권한을 받은 팀원만 할 수 있어요.";
// 공지: 팀장은 모든 글, 권한을 받은 팀원은 자기 글만 수정·삭제
const canEditNotice = (req, n) => req.lead || (req.editor && n.uid === req.user.id);
// 자료: 팀장은 모든 자료, 팀원은 자기가 올린 자료만 삭제
const canDelLib = (req, x) => req.lead || x.uid === req.user.id;
// 팀장이 보는 팀원 목록 (역할, 계정 상태, 채팅 상태, 수정 권한)
const membersOf = async p => Promise.all((await memOf(p)).map(async m => {
  const u = (await findUser(m.uid));
  return { uid: m.uid, n: m.n, r: m.r, roles: m.roles, lead: m.lead, editor: m.editor,
    status: u ? u.status : null, until: u ? u.until : null, chat: (await chatState(p.id, u)), chatUntil: u ? (await chatUntil(p.id, u.id)) : "" };
}));
const fileKind = mime => mime.startsWith("image/") ? "img" : mime === "application/pdf" ? "pdf" : mime === "video/mp4" ? "mp4" : "";
const removeFile = async fid => {
  if (!fid) return;
  (await db.prepare("DELETE FROM files WHERE id=?").run(fid));
  fs.rm(path.join(UPLOAD_DIR, fid), { force: true }, () => {});
};

// 이 팀에 올라온 파일인지 확인
const teamFile = async (pid, fid) => fid ? (await db.prepare("SELECT * FROM files WHERE id=? AND pid=?").get(String(fid), pid)) : null;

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

// 파일 올리기: 본문에 파일 내용을 그대로 보내고, 파일 이름은 ?name= 으로 보냄
router.post("/api/teams/:pid/upload", requireMember, rawFile(MAX_UPLOAD_MB), async (req, res) => {
  const name = str(req.query.name, 200), mime = FILE_TYPES[path.extname(name).toLowerCase()];
  if (!name || !mime) return res.status(400).json({ error: "pdf, jpg, png, mp4 파일만 올릴 수 있어요." });
  if (!Buffer.isBuffer(req.body) || !req.body.length) return res.status(400).json({ error: "빈 파일은 올릴 수 없어요." });
  const id = crypto.randomBytes(16).toString("hex");
  fs.writeFileSync(path.join(UPLOAD_DIR, id), req.body);
  (await db.prepare("INSERT INTO files (id,pid,uid,name,mime,size,created_at) VALUES (?,?,?,?,?,?,?)").run(id, req.team.id, req.user.id, name, mime, req.body.length, now()));
  res.json({ fid: id, fn: name, fk: fileKind(mime) });
});
// 업로드 크기 초과 등 오류를 JSON으로 알려 줌
router.use("/api/teams/:pid/upload", uploadError("파일", MAX_UPLOAD_MB)); // 너무 크면 "파일은 50MB까지 올릴 수 있어요."
// 파일 열기/내려받기: 그 팀의 팀원만
router.get("/api/files/:fid", requireUser, async (req, res) => {
  const f = (await db.prepare("SELECT * FROM files WHERE id=?").get(String(req.params.fid))), p = f && (await findPost(f.pid));
  if (!f || !p || !(await isMember(p, req.user.id))) return res.status(404).json({ error: "파일을 찾을 수 없어요." });
  res.set({ "Content-Type": f.mime, "X-Content-Type-Options": "nosniff", "Cache-Control": "private, max-age=3600",
    "Content-Disposition": `${req.query.dl ? "attachment" : "inline"}; filename*=UTF-8''${encodeURIComponent(f.name)}` });
  fs.createReadStream(path.join(UPLOAD_DIR, f.id)).on("error", () => res.status(404).end()).pipe(res);
});

// 공지
router.post("/api/teams/:pid/nt", requireMember, async (req, res) => {
  if (!req.editor) return deny(res, "공지는 팀장이나 권한을 받은 팀원만 올릴 수 있어요.");
  const b = req.body || {}, t = str(b.t, 100), u = str(b.u, 500), f = (await teamFile(req.team.id, b.fid));
  if (!t) return res.status(400).json({ error: "공지 제목을 입력해 주세요." });
  if (u && !isUrl(u)) return res.status(400).json({ error: "링크는 https:// 로 시작해야 해요." });
  if (b.fid && !f) return res.status(400).json({ error: "첨부 파일을 찾을 수 없어요." });
  (await db.prepare("INSERT INTO team_nt (pid,uid,title,body,url,fid,created_at) VALUES (?,?,?,?,?,?,?)")
    .run(req.team.id, req.user.id, t, str(b.b, 2000), u, f ? f.id : null, now()));
  res.json({ ok: true });
});
// 공지 수정
router.put("/api/teams/:pid/nt/:id", requireMember, async (req, res) => {
  const n = (await db.prepare("SELECT * FROM team_nt WHERE id=? AND pid=?").get(+req.params.id, req.team.id));
  if (!n) return res.status(404).json({ error: "없는 공지예요." });
  if (!canEditNotice(req, n)) return deny(res, "팀장은 모든 공지를, 권한을 받은 팀원은 자기가 쓴 공지만 수정할 수 있어요.");
  const b = req.body || {}, t = str(b.t, 100), u = str(b.u, 500);
  if (!t) return res.status(400).json({ error: "공지 제목을 입력해 주세요." });
  if (u && !isUrl(u)) return res.status(400).json({ error: "링크는 https:// 로 시작해야 해요." });
  (await db.prepare("UPDATE team_nt SET title=?, body=?, url=? WHERE id=?").run(t, str(b.b, 2000), u, n.id));
  res.json({ ok: true });
});

// 채팅
const CHAT_BLOCK = { suspended: "관리자가 신고를 확인해 이 팀채팅에서 채팅이 정지됐어요.",
  banned: "이 팀채팅에서 채팅 권한이 영구 박탈되어 채팅을 할 수 없어요.", global: "관리자가 채팅 권한을 박탈해 모든 팀채팅에서 채팅을 할 수 없어요." };
// 채팅 보내기 (채팅이 정지된 사람은 막음)
router.post("/api/teams/:pid/msgs", requireMember, async (req, res) => {
  const cs = (await chatState(req.team.id, req.user));
  if (cs !== "ok") return res.status(403).json({ error: (CHAT_BLOCK[cs] || CHAT_BLOCK.banned) + (cs === "suspended" ? ` (${fmt((await chatUntil(req.team.id, req.user.id)))}에 풀려요)` : ""), code: "chat_" + cs });
  const t = str((req.body || {}).t, 1000);
  if (!t) return res.status(400).json({ error: "메시지를 입력해 주세요." });
  (await db.prepare("INSERT INTO team_msgs (pid,uid,text,created_at) VALUES (?,?,?,?)").run(req.team.id, req.user.id, t, now()));
  res.json({ ok: true });
});
// 채팅 '확인' 체크 켜기/끄기
router.post("/api/teams/:pid/msgs/:id/check", requireMember, async (req, res) => {
  const m = (await db.prepare("SELECT id FROM team_msgs WHERE id=? AND pid=?").get(+req.params.id, req.team.id));
  if (!m) return res.status(404).json({ error: "없는 메시지예요." });
  const del = (await db.prepare("DELETE FROM team_msg_ck WHERE mid=? AND uid=?").run(m.id, req.user.id));
  if (!del.changes) (await db.prepare("INSERT INTO team_msg_ck (mid,uid) VALUES (?,?)").run(m.id, req.user.id));
  res.json({ ok: true });
});
// 채팅 신고: 사유를 적어 신고만 접수함. 정지는 관리자가 확인한 뒤에만 (POST /api/admin/reports/:id/chat)
router.post("/api/teams/:pid/msgs/:id/report", requireMember, async (req, res) => {
  const m = (await db.prepare("SELECT m.*, u.name uname FROM team_msgs m JOIN users u ON u.id=m.uid WHERE m.id=? AND m.pid=?").get(+req.params.id, req.team.id));
  if (!m) return res.status(404).json({ error: "없는 메시지예요." });
  if (m.uid === req.user.id) return res.status(400).json({ error: "내 메시지는 신고할 수 없어요." });
  const detail = str((req.body || {}).detail, 500);
  if (!detail) return res.status(400).json({ error: "신고 사유를 적어 주세요." });
  if ((await db.prepare("SELECT 1 FROM reports WHERE ttype='msg' AND tid=? AND reporter=? AND status='open'").get(String(m.id), req.user.id)))
    return res.status(409).json({ error: "이미 신고한 메시지예요. 관리자가 확인 중이에요." });
  const snap = JSON.stringify({ pid: m.pid, team: req.team.name, uid: m.uid, uname: m.uname, text: m.text, at: m.created_at });
  (await db.prepare("INSERT INTO reports (ttype,tid,reporter,reason,detail,snap,created_at) VALUES ('msg',?,?,?,?,?,?)")
    .run(String(m.id), req.user.id, "채팅 신고", detail, snap, now()));
  res.json({ ok: true });
});

// 자료 라이브러리: 이미지·PDF 파일 또는 링크
router.post("/api/teams/:pid/lib", requireMember, async (req, res) => {
  const b = req.body || {}, f = (await teamFile(req.team.id, b.fid));
  if (f) {
    const k = fileKind(f.mime);
    if (k !== "img" && k !== "pdf") return res.status(400).json({ error: "자료 라이브러리에는 jpg, png, pdf만 올릴 수 있어요." });
    (await db.prepare("INSERT INTO team_lib (pid,uid,kind,name,fid,created_at) VALUES (?,?,?,?,?,?)").run(req.team.id, req.user.id, k === "img" ? "이미지" : "PDF", f.name, f.id, now()));
  } else if (isUrl(b.u)) {
    const u = str(b.u, 500);
    (await db.prepare("INSERT INTO team_lib (pid,uid,kind,name,url,created_at) VALUES (?,?,'링크',?,?,?)").run(req.team.id, req.user.id, u, u, now()));
  } else return res.status(400).json({ error: "파일을 고르거나 https:// 링크를 입력해 주세요." });
  res.json({ ok: true });
});

// 투표
const readOpts = o => [...new Set((Array.isArray(o) ? o : []).map(x => str(x, 100)).filter(Boolean))].slice(0, 20);
// 투표 만들기
router.post("/api/teams/:pid/vt", requireMember, async (req, res) => {
  const q = str((req.body || {}).q, 200), o = readOpts((req.body || {}).o);
  if (!q || o.length < 2) return res.status(400).json({ error: "질문과 선택지를 2개 이상 입력해 주세요." });
  (await db.prepare("INSERT INTO team_vt (pid,uid,q,opts,created_at) VALUES (?,?,?,?,?)").run(req.team.id, req.user.id, q, JSON.stringify(o), now()));
  res.json({ ok: true });
});
// 투표 수정: 그대로 둔 선택지는 표가 유지되고, 사라진 선택지의 표는 없어짐
router.put("/api/teams/:pid/vt/:id", requireMember, async (req, res) => {
  if (!req.editor) return deny(res, NEED_EDITOR);
  const v =(await db.prepare("SELECT * FROM team_vt WHERE id=? AND pid=?").get(+req.params.id, req.team.id));
  if (!v) return res.status(404).json({ error: "없는 투표예요." });
  const q = str((req.body || {}).q, 200), o = readOpts((req.body || {}).o), old = JSON.parse(v.opts);
  if (!q || o.length < 2) return res.status(400).json({ error: "질문과 선택지를 2개 이상 입력해 주세요." });
  for (const p of (await db.prepare("SELECT uid, opt FROM team_vt_pick WHERE vid=?").all(v.id))) {
    const ni = o.indexOf(old[p.opt]);
    if (ni < 0) (await db.prepare("DELETE FROM team_vt_pick WHERE vid=? AND uid=?").run(v.id, p.uid));
    else (await db.prepare("UPDATE team_vt_pick SET opt=? WHERE vid=? AND uid=?").run(ni, v.id, p.uid));
  }
  (await db.prepare("UPDATE team_vt SET q=?, opts=? WHERE id=?").run(q, JSON.stringify(o), v.id));
  res.json({ ok: true });
});
// 투표하기: 같은 선택지를 다시 누르면 취소, 다른 걸 누르면 바꾸기
router.post("/api/teams/:pid/vt/:id/pick", requireMember, async (req, res) => {
  const v = (await db.prepare("SELECT * FROM team_vt WHERE id=? AND pid=?").get(+req.params.id, req.team.id)), o = +(req.body || {}).o;
  if (!v) return res.status(404).json({ error: "없는 투표예요." });
  if (!(o >= 0 && o < JSON.parse(v.opts).length)) return res.status(400).json({ error: "없는 선택지예요." });
  const cur = (await db.prepare("SELECT opt FROM team_vt_pick WHERE vid=? AND uid=?").get(v.id, req.user.id));
  (await db.prepare("DELETE FROM team_vt_pick WHERE vid=? AND uid=?").run(v.id, req.user.id));
  if (!cur || cur.opt !== o) (await db.prepare("INSERT INTO team_vt_pick (vid,uid,opt) VALUES (?,?,?)").run(v.id, req.user.id, o));
  res.json({ ok: true });
});

// 일정 / 해야할 일
// 일정 추가 (팀장 · 수정 권한 팀원만)
router.post("/api/teams/:pid/ev", requireMember, async (req, res) => {
  if (!req.editor) return deny(res, NEED_EDITOR);
  const b = req.body || {}, t = str(b.t, 100);
  if (!isDate(b.d) || !t) return res.status(400).json({ error: "날짜와 일정 제목을 입력해 주세요." });
  (await db.prepare("INSERT INTO team_ev (pid,uid,d,title,todo,done,created_at) VALUES (?,?,?,?,?,0,?)").run(req.team.id, req.user.id, b.d, t, b.todo ? 1 : 0, now()));
  res.json({ ok: true });
});
// 일정 수정
router.put("/api/teams/:pid/ev/:id", requireMember, async (req, res) => {
  if (!req.editor) return deny(res, NEED_EDITOR);
  const b = req.body || {}, t = str(b.t, 100);
  if (!isDate(b.d) || !t) return res.status(400).json({ error: "날짜와 일정 제목을 입력해 주세요." });
  const r = (await db.prepare("UPDATE team_ev SET d=?, title=?, todo=?, done=CASE WHEN ? THEN done ELSE 0 END WHERE id=? AND pid=?")
    .run(b.d, t, b.todo ? 1 : 0, b.todo ? 1 : 0, +req.params.id, req.team.id));
  res.status(r.changes ? 200 : 404).json(r.changes ? { ok: true } : { error: "없는 일정이에요." });
});
// 해야할 일 완료 체크 켜기/끄기 (팀원 누구나)
router.post("/api/teams/:pid/ev/:id/done", requireMember, async (req, res) => {
  const r = (await db.prepare("UPDATE team_ev SET done=1-done WHERE id=? AND pid=? AND todo=1").run(+req.params.id, req.team.id));
  res.status(r.changes ? 200 : 404).json(r.changes ? { ok: true } : { error: "없는 할 일이에요." });
});

// 시간 조율: 날짜 + 시간(0~23시)을 누를 때마다 내 '가능' 표시를 켜고 끔
router.post("/api/teams/:pid/avail", requireMember, async (req, res) => {
  const { d } = req.body || {}, h = +(req.body || {}).h;
  if (!isDate(d) || !Number.isInteger(h) || h < 0 || h > 23) return res.status(400).json({ error: "날짜와 시간이 올바르지 않아요." });
  const del = (await db.prepare("DELETE FROM team_av WHERE pid=? AND uid=? AND d=? AND h=?").run(req.team.id, req.user.id, d, h));
  if (!del.changes) (await db.prepare("INSERT INTO team_av (pid,uid,d,h) VALUES (?,?,?,?)").run(req.team.id, req.user.id, d, h));
  res.json({ ok: true });
});

// 삭제: 공지(nt) · 자료(lib) · 투표(vt) · 일정(ev)
router.delete("/api/teams/:pid/:kind/:id", requireMember, async (req, res) => {
  const pid = req.team.id, id = +req.params.id, kind = req.params.kind;
  const table = { nt: "team_nt", lib: "team_lib", vt: "team_vt", ev: "team_ev" }[kind];
  if (!table) return res.status(404).json({ error: "알 수 없는 항목이에요." });
  const row = (await db.prepare(`SELECT * FROM ${table} WHERE id=? AND pid=?`).get(id, pid));
  if (!row) return res.status(404).json({ error: "이미 삭제된 항목이에요." });
  // 권한: 공지(팀장=모두, 권한 팀원=자기 글) · 자료(팀장=모두, 팀원=자기 자료) · 투표/일정(팀장·권한 팀원)
  if (kind === "nt" && !canEditNotice(req, row)) return deny(res, "팀장은 모든 공지를, 권한을 받은 팀원은 자기가 쓴 공지만 삭제할 수 있어요.");
  if (kind === "lib" && !canDelLib(req, row)) return deny(res, "자기가 올린 자료만 삭제할 수 있어요. (팀장은 모두 삭제 가능)");
  if ((kind === "vt" || kind === "ev") && !req.editor) return deny(res, NEED_EDITOR);
  (await db.prepare(`DELETE FROM ${table} WHERE id=?`).run(id)); // 투표를 지우면 투표 선택(team_vt_pick)도 DB가 같이 지움
  if (row.fid) (await removeFile(row.fid));
  res.json({ ok: true });
});

// ----- 팀장 전용: 수정 권한 주기/회수, 팀에서 내보내기 -----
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
