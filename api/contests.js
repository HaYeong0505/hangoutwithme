// ===== API: 주요공모전 =====
// 목록 · 관리자 등록/수정/삭제 · 회원 등록 요청
const express = require("express");
const { now, str, isDate, isUrl, textList } = require("../lib/util");
const { db, POST_SQL, GONE, deletePost, postPeople, arr, notify, tn } = require("../lib/data");
const { requireUser, requireAdmin } = require("../middleware/auth");
const router = express.Router();

// ===== [공모전 관리] 주요공모전 목록 · 관리자 등록 · 회원 등록 요청 =====
// posts = 이 공모전으로 만든 모집글 수 (관리자가 삭제할 때 같이 지워질 개수를 보여 주려고)
const contestOut = c => ({ id: c.id, t: c.t, h: c.h || "", p: c.p || "", d: c.d || "", info: c.info || "", who: c.who || "",
  prize: c.prize || "", sub: c.sub || "", url: c.url || "", roles: arr(c.roles), posts: c.posts || 0 });
// 공모전 목록: 누구나 (화면이 처음에 받아서 C에 넣음)
router.get("/api/contests", async (req, res) => res.json((await db.prepare("SELECT c.*, (SELECT COUNT(*) FROM posts p WHERE p.contest_id=c.id) posts FROM contests c ORDER BY c.id").all()).map(contestOut)));
// readContest(요청 내용) = 입력값 정리 + 검사. roles는 배열이나 "기획, 디자인" 글자 둘 다 받음
function readContest(b) {
  b = b || {};
  const v = { t: str(b.t, 100), h: str(b.h, 50), p: str(b.p, 10), d: str(b.d, 10), info: str(b.info, 500), who: str(b.who, 100),
    prize: str(b.prize, 200), sub: str(b.sub, 200), url: str(b.url, 300),
    roles: [...new Set(textList(Array.isArray(b.roles) ? b.roles : String(b.roles || "").split(","), 20, 10))] };
  if (!v.t || !v.d) return { error: "공모전 이름과 마감일은 꼭 입력해 주세요." };
  if (!isDate(v.d) || (v.p && !isDate(v.p))) return { error: "날짜를 다시 골라 주세요." };
  if (v.p && v.p > v.d) return { error: "접수 시작일이 마감일보다 늦어요." };
  if (v.url && !isUrl(v.url)) return { error: "요강 링크는 https:// 로 시작해야 해요." };
  if (!v.roles.length) return { error: "참여 가능 직군을 한 개 이상 적어 주세요. (쉼표로 구분)" };
  return { v };
}
const CT_COLS = ["t", "h", "p", "d", "info", "who", "prize", "sub", "url"];
// 관리자: 공모전 등록 (reqId가 있으면 그 등록 요청을 '등록함'으로 처리하고 요청한 회원에게 알림)
router.post("/api/admin/contests", requireAdmin, async (req, res) => {
  const { v, error } = readContest(req.body);
  if (error) return res.status(400).json({ error });
  if ((await db.prepare("SELECT 1 FROM contests WHERE t=?").get(v.t))) return res.status(409).json({ error: "같은 이름의 공모전이 이미 있어요." });
  const id = (await db.prepare(`INSERT INTO contests (${CT_COLS.join(",")},roles,created_at,updated_at) VALUES (${CT_COLS.map(() => "?").join(",")},?,?,?)`)
    .run(...CT_COLS.map(k => v[k]), JSON.stringify(v.roles), now(), now())).lastInsertRowid;
  const rq = req.body.reqId && (await db.prepare("SELECT * FROM contest_reqs WHERE id=? AND status='open'").get(+req.body.reqId));
  if (rq) {
    (await db.prepare("UPDATE contest_reqs SET status='done', contest_id=?, handled_at=? WHERE id=?").run(id, now(), rq.id));
    (await notify(rq.uid, `요청하신 "${rq.title}" 공모전이 주요공모전에 등록됐어요.`, "#contest/" + id)); // [공지·알림]
  }
  res.json({ ok: true, id });
});
// 관리자: 공모전 수정 (모집글은 공모전을 번호로 가리켜서 이름을 바꿔도 연결이 안 끊김)
router.put("/api/admin/contests/:id", requireAdmin, async (req, res) => {
  const c = (await db.prepare("SELECT * FROM contests WHERE id=?").get(+req.params.id));
  if (!c) return res.status(404).json({ error: "없는 공모전이에요." });
  const { v, error } = readContest(req.body);
  if (error) return res.status(400).json({ error });
  if ((await db.prepare("SELECT 1 FROM contests WHERE t=? AND id!=?").get(v.t, c.id))) return res.status(409).json({ error: "같은 이름의 공모전이 이미 있어요." });
  (await db.prepare(`UPDATE contests SET ${CT_COLS.map(k => k + "=?").join(",")}, roles=?, updated_at=? WHERE id=?`)
    .run(...CT_COLS.map(k => v[k]), JSON.stringify(v.roles), now(), c.id));
  res.json({ ok: true });
});
// 관리자: 공모전 삭제 → 그 공모전으로 만든 모집글도 같이 삭제 (팀원 · 지원 · 초대 · 팀채팅 · 후기 · 업로드 파일까지)
//   팀장 · 팀원 · 대기 중 지원자 · 초대받은 사람에게 🔔 알림. 지원 기록이 지워져서 마이페이지 지원 현황에서도 사라짐
router.delete("/api/admin/contests/:id", requireAdmin, async (req, res) => {
  const c = (await db.prepare("SELECT * FROM contests WHERE id=?").get(+req.params.id));
  if (!c) return res.status(404).json({ error: "없는 공모전이에요." });
  const posts = (await db.prepare(POST_SQL + " WHERE p.contest_id=?").all(c.id));
  const told = await Promise.all(posts.map(async p => ({ p, people: [p.owner, ...(await postPeople(p))] }))); // 지우기 전에 알릴 사람을 모아 둠
  await db.transaction(async () => { for (const p of posts) (await deletePost(p)); (await db.prepare("DELETE FROM contests WHERE id=?").run(c.id)); })();
  for (const { p, people } of told) for (const uid of people)
    (await notify(uid, `"${c.t}" 공모전이 주요공모전에서 삭제되어 ${tn(p)} 모집글도 함께 삭제됐어요. ${uid === p.owner ? "팀채팅과 받은 지원도" : "지원 기록과 팀채팅도"} 함께 정리됐어요.`, "#board"));
  res.json({ ok: true, posts: posts.length });
});
// 회원: 공모전 등록 요청 {title, url, note(100자)} — 처리 대기 중인 요청은 한 사람당 5개까지
router.post("/api/contest-reqs", requireUser, async (req, res) => {
  const b = req.body || {}, title = str(b.title, 100), url = str(b.url, 300), note = str(b.note, 100), me = req.user.id;
  if (!title) return res.status(400).json({ error: "공모전 이름을 적어 주세요." });
  if (!isUrl(url)) return res.status(400).json({ error: "공모전 공고 링크(https://…)를 넣어 주세요." });
  if ((await db.prepare("SELECT 1 FROM contests WHERE t=?").get(title))) return res.status(409).json({ error: "이미 주요공모전에 있는 공모전이에요." });
  if ((await db.prepare("SELECT 1 FROM contest_reqs WHERE uid=? AND title=? AND status='open'").get(me, title))) return res.status(409).json({ error: "이미 요청한 공모전이에요. 관리자가 확인 중이에요." });
  if ((await db.prepare("SELECT COUNT(*) n FROM contest_reqs WHERE uid=? AND status='open'").get(me)).n >= 5) return res.status(429).json({ error: "처리를 기다리는 요청이 5개 있어요. 처리된 뒤에 다시 요청해 주세요." });
  (await db.prepare("INSERT INTO contest_reqs (uid,title,url,note,created_at) VALUES (?,?,?,?,?)").run(me, title, url, note, now()));
  res.json({ ok: true });
});
// 회원: 내가 보낸 요청 최근 10개
router.get("/api/my/contest-reqs", requireUser, async (req, res) => res.json((await db.prepare("SELECT id,title,url,status,admin_note,contest_id,created_at FROM contest_reqs WHERE uid=? ORDER BY id DESC LIMIT 10").all(req.user.id))));
// 관리자: 등록 요청 목록 (접수 먼저)
router.get("/api/admin/contest-reqs", requireAdmin, async (req, res) => res.json((await db.prepare(`SELECT r.*, IFNULL(u.name, ?) uname FROM contest_reqs r
  LEFT JOIN users u ON u.id=r.uid ORDER BY CASE r.status WHEN 'open' THEN 0 ELSE 1 END, r.id DESC LIMIT 100`).all(GONE))));
// 관리자: 등록 요청 반려 {note 사유 (요청한 회원에게 보임)}
router.post("/api/admin/contest-reqs/:id/reject", requireAdmin, async (req, res) => {
  const rq = (await db.prepare("SELECT * FROM contest_reqs WHERE id=? AND status='open'").get(+req.params.id)), note = str((req.body || {}).note, 100);
  if (!rq) return res.status(404).json({ error: "이미 처리된 요청이에요." });
  (await db.prepare("UPDATE contest_reqs SET status='rejected', admin_note=?, handled_at=? WHERE id=?").run(note || null, now(), rq.id));
  (await notify(rq.uid, `요청하신 "${rq.title}" 공모전 등록 요청이 반려됐어요.${note ? " (사유: " + note + ")" : ""}`, "")); // [공지·알림]
  res.json({ ok: true });
});

module.exports = router;
