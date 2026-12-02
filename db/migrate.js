// ===== 예전 구조 data.db → 새 구조로 옮기기 =====
// db/index.js가 서버를 켤 때 예전 구조를 발견하면 자동으로 부름. 직접 할 일은 없음.
//
// 순서: ① data-backup-날짜.db 로 백업 ② data.db.new 에 새 구조를 만들고 옛 데이터를 복사
//       ③ 외래 키 · 무결성 검사 ④ 통과하면 data.db를 새 파일로 바꿈 (실패하면 data.db는 그대로)
//
// 바뀌는 것 (docs/db-design.md)
//   posts.mem(팀원 JSON) → team_members + member_roles · team_editors → team_members.can_edit
//   posts.need / slots → post_roles · posts.ctitle(공모전 이름) → posts.contest_id
//   uname · owner_name 칸 없앰 (이름은 users에서 가져옴)
// 옮기지 않는 것
//   예시 모집글(팀장 없음)과 그 기록 · 없는 회원 · 없는 모집글을 가리키는 기록 · 예시 팀원
//   등록된 공모전이 아닌 이름의 모집글은 첫 공모전으로 연결 (공모전이 하나도 없으면 아래 OLD_CONTESTS의 MTN을 만듦)
//   OLD_CONTESTS = 예전 화면(data.js)에 적혀 있던 공모전 4개. 새 DB에는 안 넣고, 옮기는 글이 그 이름을 쓸 때만 만듦
const Database = require("better-sqlite3");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { addContests } = require("./seed");

const FALLBACK_CONTEST = "MTN 중소기업 광고 공모전";
// [이름, 주최, 시작일, 마감일, 소개, 대상, 시상, 제출물, 링크, [직군]]
const OLD_CONTESTS = [
  ["MTN 중소기업 광고 공모전", "MTN", "2026-11-03", "2026-12-04", "중소기업 제품·서비스를 알리는 광고 아이디어와 15초 영상 시안을 공모합니다.", "대학생·대학원생 (팀 최대 4명)", "대상 300만원 · 최우수상 150만원 · 우수상 50만원", "광고 기획서(PDF 10장 이내) + 15초 영상 시안", "https://example.com/mtn", ["기획", "카피", "디자인", "영상"]],
  ["서울 영상 공모전 밤로그", "서울시", "2026-10-27", "2026-11-27", "서울의 밤 풍경을 담은 1분 이내 숏폼 영상을 모집합니다.", "서울 소재 대학 재학생·휴학생 누구나", "대상 200만원 · 입선 10팀 각 20만원", "세로형 숏폼 영상(1분 이내, mp4)", "https://example.com/nightlog", ["기획", "영상"]],
  ["AI 융합교육 플랫폼 챌린지", "교육부", "2026-11-10", "2026-12-18", "교육용 AI 서비스를 직접 구현해 발표하는 개발 공모전입니다.", "전국 대학생 (2~5인 팀)", "장관상 500만원 · 우수상 200만원 · 장려상 100만원", "동작하는 서비스 데모 + 발표 자료 + GitHub 저장소", "https://example.com/ai-edu", ["기획", "프론트", "백엔드"]],
  ["연구재단 50주년 엠블럼 디자인", "한국연구재단", "2026-11-01", "2026-12-02", "재단 50주년을 기념하는 엠블럼 디자인을 공모합니다.", "제한 없음 (개인·팀 모두 가능)", "최우수 1점 300만원 · 우수 2점 각 100만원", "엠블럼 원본(AI) + 설명서(A4 1장)", "https://example.com/emblem", ["디자인"]],
];
const NOT_JOB = ["팀장", "팀원"];

function migrate(file, schema) {
  const stamp = new Date().toLocaleString("sv-SE").replace(/[: ]/g, "-"); // 이 PC 시간 "2026-12-02-14-05-09"
  const backup = path.join(path.dirname(file), `data-backup-${stamp}.db`);
  const tmp = file + ".new";
  fs.copyFileSync(file, backup);
  fs.rmSync(tmp, { force: true });
  console.log(`[DB] 예전 구조의 data.db를 새 구조로 옮겨요. 백업: ${path.basename(backup)}`);

  const old = new Database(file, { readonly: true });
  const db = new Database(tmp);
  const log = [];
  try {
    db.pragma("foreign_keys = ON");
    db.exec(schema);
    db.transaction(() => copyAll(old, db, log))();
    const fk = db.pragma("foreign_key_check"), ok = db.pragma("integrity_check")[0].integrity_check;
    if (fk.length || ok !== "ok") throw new Error(`검사 실패 (외래 키 ${fk.length}건, 무결성 ${ok})`);
  } catch (e) {
    old.close(); db.close(); fs.rmSync(tmp, { force: true });
    console.error("[DB] 옮기기에 실패해서 data.db는 그대로 두었어요:", e.message);
    throw e;
  }
  old.close(); db.close();
  fs.rmSync(file);
  fs.renameSync(tmp, file);
  for (const l of log) console.log("[DB]  · " + l);
  console.log("[DB] 새 구조로 옮기기 완료");
}

function copyAll(old, db, log) {
  const has = t => !!old.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(t);
  const rows = t => has(t) ? old.prepare(`SELECT * FROM ${t}`).all() : [];
  const J = (s, d) => { try { const v = JSON.parse(s); return v == null ? d : v; } catch { return d; } };
  const now = new Date().toISOString();
  const count = {}, skip = {};
  // put(표, 값들) = 한 줄 넣기. 규칙(외래 키 · CHECK)에 걸리면 건너뛰고 개수만 셈
  const put = (t, o) => {
    const k = Object.keys(o);
    try {
      const r = db.prepare(`INSERT INTO ${t} (${k.join(",")}) VALUES (${k.map(() => "?").join(",")})`).run(...k.map(x => o[x]));
      count[t] = (count[t] || 0) + 1; return r.lastInsertRowid;
    } catch { skip[t] = (skip[t] || 0) + 1; return null; }
  };
  const S = v => v == null ? "" : String(v);

  // ── 1. 계정
  const users = new Set(), codes = new Set();
  const newCode = () => { for (;;) { const c = crypto.randomBytes(9).toString("base64url").replace(/[-_]/g, "").slice(0, 8); if (c.length === 8 && !codes.has(c)) return c; } };
  for (const u of rows("users")) {
    let code = u.link_code && !codes.has(u.link_code) ? u.link_code : newCode(); codes.add(code);
    if (put("users", { id: u.id, name: u.name || u.id, email: S(u.email), hash: S(u.hash),
      role: u.role === "admin" ? "admin" : "user",
      status: ["active", "suspended", "banned", "dormant", "withdrawn", "purged"].includes(u.status) ? u.status : "active",
      reason: u.reason ?? null, until: u.until ?? null, last_login: u.last_login || now, created_at: u.created_at || now,
      withdrawn_at: u.withdrawn_at ?? null, chat_status: u.chat_status === "banned" ? "banned" : "ok",
      chat_reason: u.chat_status === "banned" ? (u.chat_reason ?? null) : null, link_code: code }) !== null) users.add(u.id);
  }
  const anAdmin = (db.prepare("SELECT id FROM users WHERE role='admin' LIMIT 1").get() || {}).id;
  for (const p of rows("profiles")) if (users.has(p.uid)) put("profiles", { uid: p.uid, aff: S(p.aff), aw: p.aw || "[]", car: p.car || "[]", pf: p.pf || "[]", photo: p.photo ?? null, updated_at: p.updated_at ?? null });
  for (const s of rows("sessions")) put("sessions", { sid: s.sid, sess: s.sess, expires: s.expires });
  for (const s of rows("app_settings")) put("app_settings", { key: s.key, value: s.value });
  for (const n of rows("notis")) if (users.has(n.uid)) put("notis", { id: n.id, uid: n.uid, text: S(n.text), link: S(n.link), seen: n.seen ? 1 : 0, created_at: n.created_at || now });

  // ── 2. 공모전
  for (const c of rows("contests")) put("contests", { id: c.id, t: c.t, h: S(c.h), p: S(c.p), d: S(c.d), info: S(c.info), who: S(c.who),
    prize: S(c.prize), sub: S(c.sub), url: S(c.url), roles: c.roles || "[]", created_at: c.created_at || now, updated_at: c.updated_at || now });
  addContests(db); // seed.js에 적어 둔 공모전
  const ctByName = new Map(db.prepare("SELECT t, id FROM contests").all().map(c => [c.t, c.id]));
  // oldContest(이름) = 예전 화면에 있던 공모전이면 만들어서 번호를 돌려줌 (아니면 undefined)
  const oldContest = name => {
    const c = OLD_CONTESTS.find(x => x[0] === name); if (!c) return undefined;
    const id = put("contests", { t: c[0], h: c[1], p: c[2], d: c[3], info: c[4], who: c[5], prize: c[6], sub: c[7], url: c[8], roles: JSON.stringify(c[9]), created_at: now, updated_at: now });
    ctByName.set(name, id); return id;
  };
  // fallback() = 공모전 이름을 못 찾은 글을 연결할 곳: MTN → 첫 공모전 → 그것도 없으면 MTN을 만듦
  const fallback = () => ctByName.get(FALLBACK_CONTEST) ?? ctByName.values().next().value ?? oldContest(FALLBACK_CONTEST);
  for (const r of rows("contest_reqs")) if (users.has(r.uid)) put("contest_reqs", { id: r.id, uid: r.uid, title: S(r.title), url: S(r.url), note: S(r.note),
    status: ["open", "done", "rejected"].includes(r.status) ? r.status : "open", admin_note: r.admin_note ?? null,
    contest_id: [...ctByName.values()].includes(r.contest_id) ? r.contest_id : null, created_at: r.created_at || now, handled_at: r.handled_at ?? null });

  // ── 3. 모집
  const posts = new Set(), editors = new Set(rows("team_editors").map(e => e.pid + "/" + e.uid));
  const joinedAt = new Map(rows("apps").filter(a => a.st === "a").map(a => [a.pid + "/" + a.uid, a.updated_at]));
  let examples = 0, moved = [];
  for (const p of rows("posts")) {
    if (!p.owner) { examples++; continue; }                       // 예시 모집글은 옮기지 않음
    if (!users.has(p.owner)) { skip.posts = (skip.posts || 0) + 1; continue; }
    let cid = ctByName.get(p.ctitle) ?? oldContest(p.ctitle);
    if (cid == null) { cid = fallback(); moved.push(`#${p.id} "${p.name}" (공모전 "${p.ctitle}" → "${[...ctByName].find(([, id]) => id === cid)[0]}")`); }
    if (put("posts", { id: p.id, owner: p.owner, contest_id: cid, name: p.name || "(이름 없음)", lv: Math.min(3, Math.max(1, +p.lv || 1)),
      cond: S(p.cond), descr: S(p.descr), max: Math.min(10, Math.max(2, +p.max || 4)), status: p.status === "closed" ? "closed" : "open",
      blinded: p.blinded ? 1 : 0, blind_reason: p.blind_reason ?? null, done_at: p.done_at ?? null, created_at: p.created_at || now }) === null) continue;
    posts.add(p.id);
    // 모집 직무: slots가 있으면 그걸, 없으면 need (직무마다 1명)
    const seen = new Set();
    const slots = Array.isArray(J(p.slots, null)) ? J(p.slots, []) : J(p.need, []).map(r => ({ r, n: 1, done: false }));
    slots.forEach((s, i) => { const r = S(s.r).trim().slice(0, 20); if (!r || seen.has(r)) return; seen.add(r);
      put("post_roles", { pid: p.id, role: r, headcount: Math.min(9, Math.max(1, Math.round(+s.n) || 1)), filled: s.done ? 1 : 0, sort: i }); });
    // 팀원: 팀장 먼저, 그다음 mem 순서. 예시 팀원(uid 없음) · 없는 회원은 빼기
    const mem = J(p.mem, []), list = [{ uid: p.owner, r: "팀장" }, ...mem.filter(m => m.uid && m.uid !== p.owner)];
    const done = new Set();
    for (const m of list) {
      if (!users.has(m.uid) || done.has(m.uid)) continue; done.add(m.uid);
      const mid = put("team_members", { pid: p.id, uid: m.uid, can_edit: m.uid !== p.owner && editors.has(p.id + "/" + m.uid) ? 1 : 0,
        joined_at: m.uid === p.owner ? (p.created_at || now) : (joinedAt.get(p.id + "/" + m.uid) || p.created_at || now) });
      const r = S(m.r).trim();
      if (mid !== null && r && !NOT_JOB.includes(r)) put("member_roles", { mid, role: r });
    }
  }
  const P = pid => posts.has(pid), U = uid => users.has(uid);
  for (const a of rows("apps")) if (P(a.pid) && U(a.uid)) put("apps", { id: a.id, pid: a.pid, uid: a.uid, role: S(a.role), intro: S(a.intro),
    share_prof: a.share_prof === 0 ? 0 : 1, st: ["w", "p", "r", "a", "rc", "x", "k"].includes(a.st) ? a.st : "x",
    via: a.via === "invite" ? "invite" : "apply", created_at: a.created_at || now, updated_at: a.updated_at || a.created_at || now });
  for (const i of rows("invites")) if (P(i.pid) && U(i.from_uid) && U(i.to_uid)) put("invites", { id: i.id, pid: i.pid, from_uid: i.from_uid, to_uid: i.to_uid,
    role: S(i.role), msg: [...S(i.msg)].slice(0, 30).join(""), status: ["w", "a", "d", "c", "x"].includes(i.status) ? i.status : "x",
    created_at: i.created_at || now, updated_at: i.updated_at || now });
  for (const r of rows("reviews")) if (P(r.pid) && U(r.from_uid) && U(r.to_uid)) put("reviews", { id: r.id, pid: r.pid, from_uid: r.from_uid, to_uid: r.to_uid,
    stars: Math.min(5, Math.max(1, +r.stars || 5)), body: S(r.body), created_at: r.created_at || now });

  // ── 4. 팀채팅 (없는 팀 · 없는 회원의 기록은 빼기)
  const files = new Set();
  for (const f of rows("files")) if (P(f.pid) && U(f.uid) && put("files", { id: f.id, pid: f.pid, uid: f.uid, name: S(f.name), mime: S(f.mime), size: +f.size || 0, created_at: f.created_at || now }) !== null) files.add(f.id);
  const F = fid => fid && files.has(fid) ? fid : null;
  for (const n of rows("team_nt")) if (P(n.pid) && U(n.uid)) put("team_nt", { id: n.id, pid: n.pid, uid: n.uid, title: S(n.title), body: S(n.body), url: S(n.url), fid: F(n.fid), created_at: n.created_at || now });
  for (const m of rows("team_msgs")) if (P(m.pid) && U(m.uid)) put("team_msgs", { id: m.id, pid: m.pid, uid: m.uid, text: S(m.text), created_at: m.created_at || now });
  const msgs = new Set(db.prepare("SELECT id FROM team_msgs").all().map(m => m.id));
  for (const c of rows("team_msg_ck")) if (msgs.has(c.mid) && U(c.uid)) put("team_msg_ck", { mid: c.mid, uid: c.uid });
  for (const x of rows("team_lib")) if (P(x.pid) && U(x.uid)) put("team_lib", { id: x.id, pid: x.pid, uid: x.uid, kind: ["이미지", "PDF", "링크"].includes(x.kind) ? x.kind : "링크",
    name: S(x.name), url: S(x.url), fid: F(x.fid), created_at: x.created_at || now });
  for (const v of rows("team_vt")) if (P(v.pid) && U(v.uid)) put("team_vt", { id: v.id, pid: v.pid, uid: v.uid, q: S(v.q), opts: v.opts || "[]", created_at: v.created_at || now });
  const votes = new Set(db.prepare("SELECT id FROM team_vt").all().map(v => v.id));
  for (const k of rows("team_vt_pick")) if (votes.has(k.vid) && U(k.uid)) put("team_vt_pick", { vid: k.vid, uid: k.uid, opt: +k.opt || 0 });
  for (const e of rows("team_ev")) if (P(e.pid) && U(e.uid)) put("team_ev", { id: e.id, pid: e.pid, uid: e.uid, d: S(e.d), title: S(e.title), todo: e.todo ? 1 : 0, done: e.done ? 1 : 0, created_at: e.created_at || now });
  for (const a of rows("team_av")) if (P(a.pid) && U(a.uid)) put("team_av", { pid: a.pid, uid: a.uid, d: S(a.d), h: +a.h });
  for (const b of rows("team_chat_block")) if (P(b.pid) && U(b.uid) && ["suspended", "banned"].includes(b.status))
    put("team_chat_block", { pid: b.pid, uid: b.uid, status: b.status, reason: b.reason ?? null, until: b.until ?? null, created_at: b.created_at || now });

  // ── 5. 운영
  for (const r of rows("reports")) if (U(r.reporter)) put("reports", { id: r.id, ttype: ["post", "user", "msg"].includes(r.ttype) ? r.ttype : "user", tid: S(r.tid),
    reporter: r.reporter, reason: S(r.reason), detail: S(r.detail), snap: r.snap ?? null, status: ["open", "done", "rejected"].includes(r.status) ? r.status : "open",
    note: r.note ?? null, created_at: r.created_at || now, handled_at: r.handled_at ?? null });
  for (const n of rows("notices")) { const uid = U(n.uid) ? n.uid : anAdmin; if (uid) put("notices", { id: n.id, title: S(n.title), body: S(n.body), pin: n.pin ? 1 : 0, uid, created_at: n.created_at || now, updated_at: n.updated_at ?? null }); }

  // ── 결과 기록
  const oldCount = t => has(t) ? old.prepare(`SELECT COUNT(*) n FROM ${t}`).get().n : 0;
  for (const t of ["users", "contests", "posts", "apps", "invites", "reviews", "files", "team_msgs", "reports", "notices", "notis"])
    log.push(`${t}: ${oldCount(t)} → ${count[t] || 0}${skip[t] ? ` (규칙에 안 맞아 뺀 줄 ${skip[t]})` : ""}`);
  log.push(`팀원: team_members ${count.team_members || 0}줄 · 맡은 직무 ${count.member_roles || 0}줄 · 모집 직무 ${count.post_roles || 0}줄`);
  if (examples) log.push(`예시 모집글 ${examples}개는 옮기지 않음`);
  for (const m of moved) log.push(`등록된 공모전이 아니라서 다른 공모전으로 연결: ${m}`);
  const lost = Object.entries(skip).filter(([t]) => !["users", "contests", "posts", "apps", "invites", "reviews", "files", "team_msgs", "reports", "notices", "notis"].includes(t));
  if (lost.length) log.push("그 밖에 뺀 줄: " + lost.map(([t, n]) => `${t} ${n}`).join(", "));
}

module.exports = { migrate };
