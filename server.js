// ===== 행아웃윗미 서버 (Node.js + Express) =====
// npm start로 켜면 http://localhost:3000 에서 화면 파일(index.html, js, css)을 보내 주고,
// 화면이 부르는 /api/... 주소에 답함. 데이터는 전부 이 폴더의 data.db(SQLite)에 저장됨.
//
// 읽는 법: app.get("/api/주소", ...)   = 데이터 달라는 요청 (불러오기)
//          app.post / app.put        = 새로 만들기 / 고치기,  app.delete = 지우기
//          requireUser = 로그인한 사람만, requireMember = 그 팀 팀원만, requireAdmin = 관리자만
//          req.body = 화면이 보낸 내용, req.params.id = 주소 안의 :id 자리, res.json(...) = 화면에 돌려주는 답
//          res.status(400).json({ error: "..." }) = 실패. 이 error 글자가 화면 토스트에 그대로 뜸
//
// 순서: 설정 → DB 표 만들기 → 회원 → 모집글 → 지원(매칭) → 마이페이지 → 신고 → 팀채팅 → 관리자 → 서버 켜기
//
// 아래는 쓰는 라이브러리: express 웹 서버 · express-session 로그인 유지 · bcrypt 비밀번호 암호화 · better-sqlite3 DB
const express = require("express");
const session = require("express-session");
const bcrypt = require("bcrypt");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

// ===== [메일] 팀 Gmail로 메일 보내기 =====
// 메일 주소 · 앱 비밀번호는 코드에 적지 않고 이 폴더의 .env 파일에서 읽음 (.env는 .gitignore라 GitHub에 안 올라감)
//   .env 예시:  MAIL_USER=hangoutwithme.team@gmail.com
//               MAIL_PASS=앱비밀번호16글자
//               MAIL_FROM_NAME=행아웃윗미
// .env가 없거나 nodemailer가 설치 안 돼 있으면 메일만 안 보내고 나머지는 그대로 동작함
try { process.loadEnvFile(path.join(__dirname, ".env")); } catch (e) { /* .env 없음 → 메일 꺼짐 */ }
const MAIL_USER = process.env.MAIL_USER || "", MAIL_FROM = `"${process.env.MAIL_FROM_NAME || "행아웃윗미"}" <${MAIL_USER}>`;
let mailer = null;
if (MAIL_USER && process.env.MAIL_PASS) {
  try { mailer = require("nodemailer").createTransport({ service: "gmail", auth: { user: MAIL_USER, pass: process.env.MAIL_PASS } }); }
  catch (e) { console.log("[메일] nodemailer가 없어서 메일을 못 보내요. npm install 을 한 번 해 주세요."); }
}
console.log(mailer ? `[메일] 켜짐: ${MAIL_USER}` : "[메일] 꺼짐 (.env 없음) — 메일만 안 보내고 나머지는 정상");
// sendMail(받는 주소, 제목, 글자, HTML) = 메일 보내기. 실패해도 서버는 안 멈추고 로그만 남김 (결과: true/false)
function sendMail(to, subject, text, html) {
  if (!mailer || !to) return Promise.resolve(false);
  return mailer.sendMail({ from: MAIL_FROM, to, subject, text, html })
    .then(() => true).catch(e => { console.log("[메일] 보내기 실패:", e.message); return false; });
}
// escHtml(글자) = 메일 HTML에 넣을 때 < > & " 를 안전하게 바꿈 (이름에 태그를 넣어도 그대로 글자로 보이게)
const escHtml = v => String(v).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
// welcomeMail(이름, 아이디) = 회원가입 축하 메일 [제목, 글자, HTML]
const welcomeMail = (name, id) => ["행아웃윗미 가입을 축하해요! 🎉",
  `${name}님, 행아웃윗미에 오신 걸 환영해요!\n아이디: ${id}\n\n게시판에서 마음에 드는 팀을 찾아 지원하거나, 직접 모집글을 올려 팀원을 모아 보세요.\n\n본인이 가입한 게 아니라면 이 메일은 무시해 주세요.`,
  `<div style="font-family:sans-serif;max-width:480px;margin:auto;padding:24px;border:1px solid #eee;border-radius:12px">
<h2 style="color:#e8384f;margin:0 0 12px">행아웃윗미에 오신 걸 환영해요! 🎉</h2>
<p><b>${escHtml(name)}</b>님, 가입을 축하해요.<br>아이디: <b>${escHtml(id)}</b></p>
<p>게시판에서 마음에 드는 팀을 찾아 지원하거나, 직접 모집글을 올려 팀원을 모아 보세요.</p>
<p style="color:#888;font-size:12px;margin-top:24px">본인이 가입한 게 아니라면 이 메일은 무시해 주세요.</p></div>`];

// 팀채팅 첨부 파일 저장 폴더 (인터넷에 직접 공개되지 않고, /api/files/:id 로 팀원만 열 수 있음)
const UPLOAD_DIR = path.join(__dirname, "uploads");
fs.mkdirSync(UPLOAD_DIR, { recursive: true });
const MAX_UPLOAD_MB = 50;
// 올릴 수 있는 파일: 확장자로 형식을 정함 (브라우저가 보낸 형식은 믿지 않음)
const FILE_TYPES = { ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".pdf": "application/pdf", ".mp4": "video/mp4" };

// ===== 정책 값 (여기서 숫자만 바꾸면 됨) =====
const DORMANT_DAYS = 90;        // 마지막 로그인 후 이 기간이 지나면 휴면
const PURGE_DAYS = 30;          // 탈퇴 후 이 기간이 지나면 개인정보 파기(익명화)
const SUSPEND_DAYS = [1, 3, 7, 30]; // 관리자가 고를 수 있는 일시 정지 기간
const REPORT_REASONS = ["스팸·홍보", "욕설·비방", "허위 정보", "부적절한 내용", "기타"];

// now() = 지금 시각, daysAgo(n) = n일 전, daysLater(n) = n일 뒤 (모두 "2026-11-26T..." 형식 글자)
const now = () => new Date().toISOString();
const daysAgo = n => new Date(Date.now() - n * 864e5).toISOString();
const daysLater = n => new Date(Date.now() + n * 864e5).toISOString();

// ===== DB 준비 =====
// 표 정의는 db/schema/*.sql, 여는 방법 · 예전 data.db 자동 변환은 db/index.js · db/migrate.js (설명: docs/db-design.md)
// data.db 파일이 없으면 자동으로 만들어짐. 테스트할 때는 환경변수 DB_FILE로 다른 파일을 쓸 수 있음
const { db } = require("./db");
// 기존 회원은 마지막 접속 기록이 없을 수 있으니 지금 시각으로 채워서 바로 휴면이 되지 않게 함
db.prepare("UPDATE users SET last_login=? WHERE last_login IS NULL").run(now());

// ===== 관리자 계정 자동 생성 =====
// 새로 받은 사람(빈 data.db)도 바로 관리자 화면을 쓸 수 있게, 관리자가 한 명도 없으면 admin 계정을 만듦
// 비밀번호: 환경변수 ADMIN_PW가 있으면 그 값, 없으면 1 (관리자 로그인은 이 PC의 localhost에서만 됨)
if (!db.prepare("SELECT 1 FROM users WHERE role='admin'").get()) {
  if (db.prepare("SELECT 1 FROM users WHERE id='admin'").get()) {
    console.warn("[주의] 'admin' ID를 일반 회원이 쓰고 있어서 관리자 계정을 자동으로 만들지 못했어요.");
  } else {
    const t = new Date().toISOString();
    db.prepare("INSERT INTO users (id,name,email,hash,role,status,last_login,created_at) VALUES ('admin','admin','admin@example.com',?,'admin','active',?,?)")
      .run(bcrypt.hashSync(process.env.ADMIN_PW || "1", 10), t, t);
    console.log(`관리자 계정을 만들었어요. ID: admin / 비밀번호: ${process.env.ADMIN_PW ? "(ADMIN_PW에 적은 값)" : "1"} — http://localhost 에서만 로그인돼요.`);
  }
}

// ===== 세션 비밀 키 =====
// 코드에 적어 두면 GitHub에 그대로 공개되니까, 환경변수 SESSION_SECRET을 쓰거나
// 없으면 처음 실행할 때 무작위로 만들어 data.db의 app_settings 표에 보관 (PC마다 다른 키가 생김)
const SESSION_SECRET = process.env.SESSION_SECRET || (() => {
  const row = db.prepare("SELECT value FROM app_settings WHERE key='session_secret'").get();
  if (row) return row.value;
  const v = crypto.randomBytes(32).toString("hex");
  db.prepare("INSERT INTO app_settings (key, value) VALUES ('session_secret', ?)").run(v);
  return v;
})();

// [초대] 회원마다 고유 링크 코드 (예: 링크 …/#u/a8F3k2Qz). 아이디를 드러내지 않으려고 무작위 8글자를 따로 만듦
// newCode() = 아직 아무도 안 쓰는 8글자 코드
function newCode() {
  for (;;) {
    const c = crypto.randomBytes(9).toString("base64url").replace(/[-_]/g, "").slice(0, 8);
    if (c.length === 8 && !db.prepare("SELECT 1 FROM users WHERE link_code=?").get(c)) return c;
  }
}
for (const u of db.prepare("SELECT id FROM users WHERE link_code IS NULL").all()) db.prepare("UPDATE users SET link_code=? WHERE id=?").run(newCode(), u.id);

// 자주 쓰는 찾기: findUser(아이디) 회원 · findPost(번호) 모집글 · findApp(번호) 지원서
const findUser = id => db.prepare("SELECT * FROM users WHERE id=?").get(id);
// POST_SQL = 모집글 + 공모전 이름(ctitle) + 팀장 이름(owner_name) + 팀원 수(cnt, 팀장 포함)
//   예전에 posts 표에 있던 칸 이름(ctitle · owner_name)을 그대로 붙여 줘서 아래 코드가 덜 바뀜
const POST_SQL = `SELECT p.*, c.t ctitle, c.d cdeadline, u.name owner_name, (SELECT COUNT(*) FROM team_members m WHERE m.pid=p.id) cnt
  FROM posts p JOIN contests c ON c.id=p.contest_id JOIN users u ON u.id=p.owner`;
const findPost = id => db.prepare(POST_SQL + " WHERE p.id=?").get(id);
const findApp = id => db.prepare("SELECT a.*, u.name uname FROM apps a JOIN users u ON u.id=a.uid WHERE a.id=?").get(id); // uname = 지원자 이름
const pub = u => ({ id: u.id, name: u.name, email: u.email, role: u.role || "user", code: u.link_code || "" }); // 해시는 응답에 넣지 않기 (code = [초대] 내 고유 링크 코드)

// ===== 팀원 · 모집 직무 (team_members · member_roles · post_roles 표) =====
// memOf(모집글) = 팀원 목록. 팀장 먼저, 그다음 합류한 순서
//   [{mid, uid, n 이름, roles ["기획","디자인"], r "기획·디자인" (직무가 없는 팀장은 "팀장"), lead 팀장인지, editor 수정 권한}]
function memOf(p) {
  return db.prepare(`SELECT m.id mid, m.uid, m.can_edit, u.name n,
      (SELECT json_group_array(role) FROM member_roles r WHERE r.mid=m.id) roles
    FROM team_members m JOIN users u ON u.id=m.uid WHERE m.pid=? ORDER BY m.uid=? DESC, m.id`).all(p.id, p.owner)
    .map(m => { const roles = JSON.parse(m.roles || "[]");
      return { mid: m.mid, uid: m.uid, n: m.n, roles, r: roles.join("·") || (m.uid === p.owner ? "팀장" : "팀원"), lead: m.uid === p.owner, editor: !!m.can_edit }; });
}
// teamSize(팀 번호) = 지금 팀원 수 (팀장 포함) / inTeam(모집글, 회원) = 팀원인지
const teamSize = pid => db.prepare("SELECT COUNT(*) n FROM team_members WHERE pid=?").get(pid).n;
const inTeam = (p, uid) => !!db.prepare("SELECT 1 FROM team_members WHERE pid=? AND uid=?").get(p.id, uid);
// addMember(팀 번호, 회원, [직무]) = 팀원으로 넣기 (팀장 · 합격 확인 · 초대 수락이 같이 씀)
function addMember(pid, uid, roles = []) {
  const mid = db.prepare("INSERT INTO team_members (pid,uid,joined_at) VALUES (?,?,?)").run(pid, uid, now()).lastInsertRowid;
  for (const r of new Set(roles.filter(Boolean))) db.prepare("INSERT INTO member_roles (mid,role) VALUES (?,?)").run(mid, r);
}
// [모집 직무] slotsOf(모집글) = [{r 직무, n 뽑을 인원, done 다 구함}] (화면에 보이는 순서) / needOf = 직무 이름만
const slotsOf = p => db.prepare("SELECT role, headcount, filled FROM post_roles WHERE pid=? ORDER BY sort, rowid").all(p.id)
  .map(s => ({ r: s.role, n: s.headcount, done: !!s.filled }));
const needOf = p => slotsOf(p).map(s => s.r);
// openRole(모집글, 직무) = 아직 뽑는 직무인지 (팀장이 '다 구함'을 체크하지 않은 직무)
const openRole = (p, role) => !!db.prepare("SELECT 1 FROM post_roles WHERE pid=? AND role=? AND filled=0").get(p.id, role);
// setSlots(팀 번호, slots) = 모집 직무를 통째로 바꾸기
function setSlots(pid, slots) {
  db.prepare("DELETE FROM post_roles WHERE pid=?").run(pid);
  slots.forEach((s, i) => db.prepare("INSERT INTO post_roles (pid,role,headcount,filled,sort) VALUES (?,?,?,?,?)").run(pid, s.r, s.n, s.done ? 1 : 0, i));
}

// 탈퇴 회원 개인정보 파기: 이름·이메일·비밀번호를 지우고 기록에는 '탈퇴한 회원'으로 남김
//   이름은 모든 표가 users에서 가져오니까 users만 바꾸면 모집글 · 채팅 · 지원서에도 '탈퇴한 회원'으로 보임
const GONE = "탈퇴한 회원";
function purgeUser(id) {
  db.prepare("UPDATE users SET name=?, email='', hash='', status='purged', reason=NULL, until=NULL WHERE id=?").run(GONE, id);
  const ph = db.prepare("SELECT photo FROM profiles WHERE uid=?").get(id); // [마이페이지] 프로필 사진 파일도 파기
  if (ph && ph.photo) fs.rm(path.join(UPLOAD_DIR, ph.photo), { force: true }, () => {});
  db.prepare("DELETE FROM profiles WHERE uid=?").run(id); // [마이페이지] 프로필도 파기
  db.prepare("DELETE FROM notis WHERE uid=?").run(id); // [공지·알림] 알림도 파기
  db.prepare("DELETE FROM bookmarks WHERE uid=?").run(id); // [찜] 찜 목록도 파기
}

// 상태 자동 정리: 정지 기간 만료 → 해제, 미접속 → 휴면, 탈퇴 후 기간 경과 → 파기
function sweep() {
  db.prepare("UPDATE users SET status='active', reason=NULL, until=NULL WHERE status='suspended' AND until<=?").run(now());
  db.prepare(`UPDATE users SET status='dormant', reason=? WHERE status='active' AND role!='admin' AND last_login<=?`)
    .run(`${DORMANT_DAYS}일 이상 미접속`, daysAgo(DORMANT_DAYS));
  for (const u of db.prepare("SELECT id FROM users WHERE status='withdrawn' AND withdrawn_at<=?").all(daysAgo(PURGE_DAYS))) purgeUser(u.id);
}
sweep();
setInterval(sweep, 60 * 60 * 1000); // 1시간마다

// ===== 로그인 세션도 data.db에 저장 (서버를 껐다 켜도 로그인이 유지됨) =====
class SqliteStore extends session.Store {
  constructor() {
    super();
    setInterval(() => db.prepare("DELETE FROM sessions WHERE expires<?").run(Date.now()), 60 * 60 * 1000).unref(); // 만료된 세션 정리
  }
  get(sid, cb) {
    try { const r = db.prepare("SELECT sess, expires FROM sessions WHERE sid=?").get(sid); cb(null, r && r.expires > Date.now() ? JSON.parse(r.sess) : null); }
    catch (e) { cb(e); }
  }
  set(sid, s, cb) {
    try {
      const exp = s.cookie && s.cookie.expires ? new Date(s.cookie.expires).getTime() : Date.now() + SESSION_DAYS * 864e5;
      db.prepare("INSERT OR REPLACE INTO sessions (sid, sess, expires) VALUES (?,?,?)").run(sid, JSON.stringify(s), exp);
      cb && cb(null);
    } catch (e) { cb && cb(e); }
  }
  destroy(sid, cb) { try { db.prepare("DELETE FROM sessions WHERE sid=?").run(sid); cb && cb(null); } catch (e) { cb && cb(e); } }
  touch(sid, s, cb) { this.set(sid, s, cb); }
}
const SESSION_DAYS = 7; // 마지막 이용 후 이 기간 동안 로그인 유지

// ===== 웹 서버 만들기 =====
// express.json() = 화면이 보낸 JSON을 req.body로 읽게 해 줌 / session = 로그인 상태를 쿠키로 기억
const app = express();
app.use(express.json());
app.use(session({
  store: new SqliteStore(),
  secret: SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  rolling: true, // 이용할 때마다 유지 기간이 다시 늘어남
  cookie: { httpOnly: true, sameSite: "lax", maxAge: SESSION_DAYS * 864e5 },
}));
// 화면에 필요한 파일만 공개 (data.db, server.js 같은 파일이 인터넷에 노출되지 않도록)
// no-cache: 브라우저가 오래된 js를 쓰지 않고 항상 최신 파일을 확인
const noCache = { setHeaders: res => res.set("Cache-Control", "no-cache") };
app.use("/css", express.static(__dirname + "/css", noCache));
app.use("/js", express.static(__dirname + "/js", noCache));
app.get("/logo.png", (req, res) => res.sendFile(__dirname + "/logo.png"));
app.get("/", (req, res) => res.set("Cache-Control", "no-cache").sendFile(__dirname + "/index.html"));

// ===== 이 PC에서 직접 접속했는지 확인 =====
// 터널(cloudflared)도 내 PC의 localhost로 요청을 넘겨주기 때문에 IP만으로는 구분이 안 됨.
// 그래서 ① 접속 IP가 내 PC이고 ② 주소창 주소(Host)가 localhost이며 ③ 프록시가 붙이는 헤더가 없을 때만 '로컬'로 봄.
// (터널로 들어온 요청은 Host가 xxx.trycloudflare.com이고 CF-Connecting-IP 헤더가 붙음)
const LOOPBACK_IPS = ["127.0.0.1", "::1", "::ffff:127.0.0.1"], LOCAL_HOSTS = ["localhost", "127.0.0.1", "::1"];
const isLocal = req => {
  const host = String(req.headers.host || "").replace(/:\d+$/, "").replace(/^\[|\]$/g, "").toLowerCase();
  return LOOPBACK_IPS.includes(req.socket.remoteAddress) && LOCAL_HOSTS.includes(host)
    && !req.headers["cf-connecting-ip"] && !req.headers["cf-ray"] && !req.headers["x-forwarded-for"];
};
// 관리자 계정은 로컬에서만 쓸 수 있음 (밖에서는 로그인하지 않은 것으로 취급)
const adminBlocked = (req, u) => u && u.role === "admin" && !isLocal(req);

// ===== 로그인 확인 미들웨어 =====
// 정지·차단·휴면·탈퇴 상태가 되면 로그인해 있던 사람도 다음 요청부터 막힘 (code:'inactive')
const viewer = req => { const u = req.session.uid && findUser(req.session.uid); return u && u.status === "active" && !adminBlocked(req, u) ? u : null; };
// requireUser = 로그인 안 했으면 401로 막고, 했으면 req.user에 회원 정보를 넣어서 다음으로 넘김
const requireUser = (req, res, next) => {
  const u = req.session.uid && findUser(req.session.uid);
  if (!u || adminBlocked(req, u)) return res.status(401).json({ error: "로그인이 필요해요." });
  if (u.status !== "active") return res.status(403).json({ error: "이용할 수 없는 계정 상태예요. 다시 로그인해 주세요.", code: "inactive" });
  req.user = u; next();
};
// requireAdmin = 로그인 + 관리자인지까지 확인
const requireAdmin = (req, res, next) => requireUser(req, res, () => {
  if (req.user.role !== "admin") return res.status(403).json({ error: "관리자만 사용할 수 있어요." });
  next();
});
// fmt(시각) = 한국 시간 글자로 바꾸기
const fmt = iso => iso ? new Date(iso).toLocaleString("ko-KR", { timeZone: "Asia/Seoul" }) : "";

// ===== 회원 =====
// [가입 검사] 회원가입 · 내 정보 수정 · 비밀번호 변경이 같이 쓰는 규칙 (화면 쪽 js/account.js의 규칙과 같게)
const ID_RE = /^[A-Za-z0-9]{4,16}$/; // 아이디: 영문 · 숫자 4~16자
const PW_MIN = 6, PW_MAX = 12; // 비밀번호 6~12자 (account.js의 PW_MIN · PW_MAX와 같게)
const pwOk = pw => typeof pw === "string" && pw.length >= PW_MIN && pw.length <= PW_MAX;
const isEmail = v => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
// emailTaken(이메일, 내 아이디) = 다른 회원이 이미 쓰는 이메일인지 (대소문자 무시, 개인정보가 파기된 회원은 빼고)
const emailTaken = (email, me = "") => !!db.prepare("SELECT 1 FROM users WHERE LOWER(email)=LOWER(?) AND id<>? AND status<>'purged'").get(email, me);
// 회원가입: 입력 검사 → 아이디 · 이메일 중복 확인 → 비밀번호 암호화(bcrypt) → 저장 → 바로 로그인 상태로
app.post("/api/signup", async (req, res) => {
  const b = req.body || {}, id = str(b.id, 40), pw = b.pw, name = str(b.name, 20), email = str(b.email, 100);
  if (!id || !pw || !name || !email) return res.status(400).json({ error: "모든 항목을 입력해 주세요." });
  if (!ID_RE.test(id)) return res.status(400).json({ error: "아이디는 영문 · 숫자 4~16자로 해 주세요." });
  if (!pwOk(pw)) return res.status(400).json({ error: `비밀번호는 ${PW_MIN}~${PW_MAX}자로 해 주세요.` });
  if (!isEmail(email)) return res.status(400).json({ error: "이메일 주소를 확인해 주세요. (예: name@example.com)" });
  if (db.prepare("SELECT 1 FROM users WHERE LOWER(id)=LOWER(?)").get(id)) return res.status(409).json({ error: "이미 사용 중인 ID예요." }); // Admin · ADMIN 처럼 대소문자만 다른 아이디도 막음
  if (emailTaken(email)) return res.status(409).json({ error: "이미 가입된 이메일이에요." });
  const hash = await bcrypt.hash(pw, 10);
  const code = newCode(); // [초대] 고유 링크 코드
  db.prepare("INSERT INTO users (id,name,email,hash,role,status,last_login,created_at,link_code) VALUES (?,?,?,?, 'user','active',?,?,?)")
    .run(id, name, email, hash, now(), now(), code);
  req.session.uid = id;
  res.json({ id, name, email, role: "user", code });
  notify(id, "행아웃윗미에 오신 걸 환영해요! 🎉 마이페이지에서 프로필을 채우면 팀장이 나를 더 잘 알 수 있어요.", "#mypage"); // [메일] 🔔 환영 알림
  sendMail(email, ...welcomeMail(name, id)); // [메일] 축하 메일 (기다리지 않음 → 메일이 느려도 가입은 바로 끝남)
});

// 로그인: 비밀번호 확인 → 정지·차단·탈퇴 상태 확인 (휴면이면 풀어 줌) → 세션에 아이디 저장
app.post("/api/login", async (req, res) => {
  const { id, pw } = req.body;
  sweep();
  const u = findUser(id);
  // 관리자 계정은 밖(터널 등)에서는 비밀번호를 확인하지도 않고 일반 오류로 거절
  // → 밖에서는 관리자 계정이 있는지, 비밀번호가 맞는지 알아낼 수 없음
  if (adminBlocked(req, u)) return res.status(401).json({ error: "ID 또는 비밀번호가 틀렸어요." });
  // 비밀번호가 맞는 사람에게만 계정 상태를 알려 줌
  if (!u || !u.hash || !pw || !(await bcrypt.compare(pw, u.hash)))
    return res.status(401).json({ error: "ID 또는 비밀번호가 틀렸어요." });
  if (u.status === "withdrawn")
    return res.status(403).json({ error: `탈퇴 처리된 계정이에요. 탈퇴 후 ${PURGE_DAYS}일 안에는 관리자에게 복구를 요청할 수 있어요.` });
  if (u.status === "banned")
    return res.status(403).json({ error: `이용이 영구 정지된 계정이에요. (사유: ${u.reason || "운영 정책 위반"})` });
  if (u.status === "suspended")
    return res.status(403).json({ error: `이용이 일시 정지된 계정이에요. (사유: ${u.reason || "운영 정책 위반"}, ${fmt(u.until)}에 해제)` });
  const wasDormant = u.status === "dormant";
  db.prepare("UPDATE users SET status='active', reason=NULL, last_login=? WHERE id=?").run(now(), u.id);
  req.session.regenerate(err => {
    if (err) return res.status(500).json({ error: "로그인 처리 중 문제가 생겼어요." });
    req.session.uid = u.id;
    res.json({ ...pub(u), wasDormant });
  });
});

// 지금 로그인한 사람 정보 (새로고침해도 로그인이 유지되게 화면이 처음에 부름)
app.get("/api/me", (req, res) => {
  const u = viewer(req);
  if (!u) return res.status(401).json({ error: "로그인이 필요해요." });
  res.json(pub(u));
});

// 로그아웃: 세션 지우기
app.post("/api/logout", (req, res) => req.session.destroy(() => res.json({ ok: true })));

// 본인 탈퇴: 바로 지우지 않고 탈퇴 상태로 바꿈 (PURGE_DAYS 뒤 자동 파기)
app.delete("/api/me", requireUser, async (req, res) => {
  const u = req.user;
  if (u.role === "admin") return res.status(403).json({ error: "관리자 계정은 탈퇴할 수 없어요." });
  const { pw } = req.body || {};
  if (!pw || !(await bcrypt.compare(pw, u.hash)))
    return res.status(401).json({ error: "비밀번호가 틀렸어요." });
  withdraw(u.id, "본인 탈퇴");
  req.session.destroy(() => res.json({ ok: true }));
});
// withdraw(아이디, 사유) = 탈퇴 처리 (본인 탈퇴 · 관리자 강제 탈퇴가 같이 씀)
function withdraw(id, reason) {
  db.prepare("UPDATE users SET status='withdrawn', reason=?, until=NULL, withdrawn_at=? WHERE id=?").run(reason, now(), id);
  db.prepare("UPDATE apps SET st='x', updated_at=? WHERE uid=? AND st IN ('w','p')").run(now(), id); // 진행 중인 지원은 취소
}

// ===== [내 계정] 내 정보 수정 · 비밀번호 변경 (마이페이지 개인 프로필, js/account.js) =====
// 둘 다 지금 비밀번호를 다시 확인함. 아이디는 바꿀 수 없음
// PW_MIN · PW_MAX · pwOk · isEmail · emailTaken은 위 [가입 검사]에 있음
// 내 정보 수정 {name(20자), email(100자), pw} → 바뀐 내 정보
app.put("/api/me/info", requireUser, async (req, res) => {
  const { pw } = req.body || {}, name = str((req.body || {}).name, 20), email = str((req.body || {}).email, 100);
  if (!name) return res.status(400).json({ error: "이름을 입력해 주세요." });
  if (!isEmail(email)) return res.status(400).json({ error: "이메일 주소를 확인해 주세요. (예: name@example.com)" });
  if (!pw || !(await bcrypt.compare(String(pw), req.user.hash))) return res.status(401).json({ error: "지금 비밀번호가 틀렸어요." });
  if (email.toLowerCase() !== String(req.user.email || "").toLowerCase() && emailTaken(email, req.user.id)) return res.status(409).json({ error: "다른 회원이 이미 쓰는 이메일이에요." }); // [가입 검사] 이메일을 바꿀 때만 확인
  db.prepare("UPDATE users SET name=?, email=? WHERE id=?").run(name, email, req.user.id);
  res.json(pub(findUser(req.user.id)));
});
// 비밀번호 변경 {cur, pw} → 다른 기기의 로그인(세션)은 끊고, 지금 쓰는 기기는 그대로 + 🔔 알림
app.post("/api/me/pw", requireUser, async (req, res) => {
  const { cur, pw } = req.body || {};
  if (!cur || !(await bcrypt.compare(String(cur), req.user.hash))) return res.status(401).json({ error: "지금 비밀번호가 틀렸어요." });
  if (!pwOk(pw)) return res.status(400).json({ error: `새 비밀번호는 ${PW_MIN}~${PW_MAX}자로 해 주세요.` }); // [가입 검사] 가입할 때와 같은 규칙
  if (pw === cur) return res.status(400).json({ error: "지금과 다른 비밀번호로 해 주세요." });
  db.prepare("UPDATE users SET hash=? WHERE id=?").run(await bcrypt.hash(pw, 10), req.user.id);
  db.prepare("DELETE FROM sessions WHERE sid<>? AND json_extract(sess,'$.uid')=?").run(req.sessionID, req.user.id);
  notify(req.user.id, "비밀번호가 바뀌었어요. 내가 바꾼 게 아니라면 바로 관리자에게 알려 주세요.", "");
  res.json({ ok: true });
});

// ===== [계정 찾기] 아이디 찾기 · 비밀번호 찾기 (로그인 창 '아이디 찾기' · '비밀번호 찾기', js/account.js) =====
// 결과는 가입한 이메일로만 보냄 → 메일이 꺼져 있으면(.env 없음) 503으로 안내만 함
// 아이디 · 이메일이 틀려도 답은 똑같이 {ok:true} (남이 "이 아이디가 있나?"를 알아내지 못하게)
// 비밀번호 찾기 코드는 DB가 아니라 서버 메모리(RESETS)에 해시로만 보관 → 서버를 다시 켜면 없어짐 (10분짜리라 괜찮음)
const RESET_MIN = 10, RESET_TRIES = 5, FIND_GAP = 60 * 1000; // 코드는 10분 동안 · 5번 틀리면 없어짐 · 같은 요청은 1분에 1번
const RESETS = new Map();   // 아이디 → { hash: 코드 해시, exp: 만료 시각(밀리초), tries: 틀린 횟수 }
const FIND_LAST = new Map(); // "종류|입력값" → 마지막 요청 시각 (1분 안에 또 요청하면 막음)
const sha = v => crypto.createHash("sha256").update(String(v)).digest("hex");
// findable(회원) = 찾기 메일을 보낼 수 있는 회원인지 (관리자 · 정지 · 차단 · 탈퇴 · 파기 회원은 안 보냄)
const findable = u => !!u && u.role !== "admin" && ["active", "dormant"].includes(u.status);
// tooSoon(열쇠) = 같은 요청이 1분 안에 또 왔는지 (안 왔으면 지금 시각을 적어 둠)
function tooSoon(key) {
  const n = Date.now(), t = FIND_LAST.get(key);
  if (t && n - t < FIND_GAP) return true;
  if (FIND_LAST.size > 5000) FIND_LAST.clear(); // 너무 많이 쌓이면 비움
  FIND_LAST.set(key, n); return false;
}
const mailOff = res => res.status(503).json({ error: "지금은 메일을 보낼 수 없어서 찾기를 쓸 수 없어요. 관리자에게 문의해 주세요." });
const slowDown = res => res.status(429).json({ error: "방금 요청했어요. 1분 뒤에 다시 해 주세요." });
// mailBox(제목, 내용 HTML) = 찾기 메일의 테두리 상자 (축하 메일과 같은 모양)
const mailBox = (title, body) => `<div style="font-family:sans-serif;max-width:480px;margin:auto;padding:24px;border:1px solid #eee;border-radius:12px">
<h2 style="color:#e8384f;margin:0 0 12px">${title}</h2>${body}
<p style="color:#888;font-size:12px;margin-top:24px">본인이 요청한 게 아니라면 이 메일은 무시해 주세요. 계정은 그대로예요.</p></div>`;
// findIdMail(아이디 목록) = 아이디 찾기 메일 [제목, 글자, HTML]
const findIdMail = ids => ["[행아웃윗미] 아이디 찾기 결과",
  `이 이메일로 가입된 아이디예요.\n\n${ids.map(i => "· " + i).join("\n")}\n\n비밀번호가 기억나지 않으면 로그인 창의 '비밀번호 찾기'를 이용해 주세요.\n\n본인이 요청한 게 아니라면 이 메일은 무시해 주세요.`,
  mailBox("아이디 찾기 결과", `<p>이 이메일로 가입된 아이디예요.</p><p style="font-size:20px">${ids.map(i => `<b>${escHtml(i)}</b>`).join("<br>")}</p><p>비밀번호가 기억나지 않으면 로그인 창의 '비밀번호 찾기'를 이용해 주세요.</p>`)];
// resetMail(이름, 코드) = 비밀번호 찾기 인증 코드 메일 [제목, 글자, HTML]
const resetMail = (name, code) => ["[행아웃윗미] 비밀번호 찾기 인증 코드",
  `${name}님, 비밀번호 찾기 인증 코드예요.\n\n인증 코드: ${code}\n\n${RESET_MIN}분 안에 사이트의 '인증 코드' 칸에 입력해 주세요.\n\n본인이 요청한 게 아니라면 이 메일은 무시해 주세요. 비밀번호는 바뀌지 않아요.`,
  mailBox("비밀번호 찾기 인증 코드", `<p><b>${escHtml(name)}</b>님, 아래 6자리 코드를 <b>${RESET_MIN}분 안에</b> 사이트의 '인증 코드' 칸에 입력해 주세요.</p><p style="font-size:32px;font-weight:bold;letter-spacing:8px;margin:16px 0">${code}</p><p>코드를 ${RESET_TRIES}번 틀리면 없어져서 다시 받아야 해요.</p>`)];

// 아이디 찾기 {email} → 그 이메일로 가입된 아이디들을 메일로 보냄
app.post("/api/find-id", (req, res) => {
  if (!mailer) return mailOff(res);
  const email = str((req.body || {}).email, 100);
  if (!isEmail(email)) return res.status(400).json({ error: "이메일 주소를 확인해 주세요. (예: name@example.com)" });
  if (tooSoon("id|" + email.toLowerCase())) return slowDown(res);
  const us = db.prepare("SELECT * FROM users WHERE LOWER(email)=LOWER(?)").all(email).filter(findable);
  if (us.length) sendMail(us[0].email, ...findIdMail(us.map(u => u.id))); // 입력한 글자가 아니라 가입할 때 저장한 주소로. 기다리지 않음 (있든 없든 답이 같은 속도로 가게)
  res.json({ ok: true });
});
// 비밀번호 찾기 ① {id, email} → 둘이 맞으면 6자리 코드를 메일로 (예전 코드는 없어짐)
app.post("/api/pw-reset/request", (req, res) => {
  if (!mailer) return mailOff(res);
  const b = req.body || {}, id = str(b.id, 40), email = str(b.email, 100);
  if (!id || !isEmail(email)) return res.status(400).json({ error: "아이디와 가입한 이메일을 입력해 주세요." });
  if (tooSoon("pw|" + id.toLowerCase() + "|" + email.toLowerCase())) return slowDown(res); // 이메일을 잘못 쳤으면 바로 다시 할 수 있게 아이디+이메일로
  const u = findUser(id);
  if (findable(u) && String(u.email || "").toLowerCase() === email.toLowerCase()) {
    const code = String(crypto.randomInt(0, 1000000)).padStart(6, "0");
    RESETS.set(u.id, { hash: sha(code), exp: Date.now() + RESET_MIN * 60 * 1000, tries: 0 });
    sendMail(u.email, ...resetMail(u.name, code));
  }
  res.json({ ok: true });
});
// 비밀번호 찾기 ② {id, code, pw} → 코드가 맞으면 비밀번호를 바꾸고 모든 기기에서 로그아웃 + 🔔
app.post("/api/pw-reset/confirm", async (req, res) => {
  const b = req.body || {}, id = str(b.id, 40), code = str(b.code, 10), pw = b.pw;
  if (!pwOk(pw)) return res.status(400).json({ error: `새 비밀번호는 ${PW_MIN}~${PW_MAX}자로 해 주세요.` });
  const r = RESETS.get(id), gone = () => res.status(400).json({ error: "인증 코드가 없거나 시간이 지났어요. 코드를 다시 받아 주세요." });
  if (!r || r.exp < Date.now()) { RESETS.delete(id); return gone(); }
  if (!crypto.timingSafeEqual(Buffer.from(sha(code)), Buffer.from(r.hash))) {
    if (++r.tries >= RESET_TRIES) { RESETS.delete(id); return res.status(400).json({ error: `코드를 ${RESET_TRIES}번 틀려서 없앴어요. 코드를 다시 받아 주세요.` }); }
    return res.status(400).json({ error: `인증 코드가 틀렸어요. (${RESET_TRIES - r.tries}번 남음)` });
  }
  RESETS.delete(id); // 한 번 쓴 코드는 없앰
  const u = findUser(id);
  if (!findable(u)) return gone(); // 코드를 받은 뒤에 정지 · 탈퇴된 경우
  db.prepare("UPDATE users SET hash=? WHERE id=?").run(await bcrypt.hash(pw, 10), u.id);
  db.prepare("DELETE FROM sessions WHERE json_extract(sess,'$.uid')=?").run(u.id); // 혹시 누가 들어와 있었다면 쫓겨나게
  notify(u.id, "비밀번호 찾기로 비밀번호가 바뀌었어요. 내가 한 게 아니라면 바로 관리자에게 알려 주세요.", "");
  res.json({ ok: true });
});

// ===== 모집글 =====
// 탈퇴한 회원의 모집글은 게시판에서 숨김
const VISIBLE = `(SELECT status FROM users WHERE id=p.owner) NOT IN ('withdrawn','purged')`;
// postOut(모집글, 보는 사람) = DB의 모집글을 화면용 모양으로 바꿈 (mine = 내가 만든 글인지 등)
//   화면(js/)이 쓰던 모양 그대로: need 직무 이름 · slots 직무별 인원 · mem ["이름(직무)"]
function postOut(p, u) {
  const mine = !!u && p.owner === u.id, slots = slotsOf(p);
  return {
    id: p.id, owner: p.owner, ownerName: p.owner_name, cid: p.contest_id, ctitle: p.ctitle, name: p.name, lv: p.lv, cond: p.cond,
    desc: p.descr || "", // [게시판] 팀 설명
    max: p.max, need: slots.map(s => s.r), slots, mem: memOf(p).map(x => `${x.n}(${x.r})`), status: p.status,
    done: !!p.done_at, // [마이페이지] 프로젝트 완료됨
    blinded: !!p.blinded, blindReason: mine || (u && u.role === "admin") ? p.blind_reason : undefined, mine,
  };
}
// 게시판 목록: 블라인드된 글은 작성자 본인에게만 보임
app.get("/api/posts", (req, res) => {
  const u = viewer(req);
  const rows = db.prepare(`${POST_SQL} WHERE ${VISIBLE} ORDER BY p.id DESC`).all()
    .filter(p => !p.blinded || (u && p.owner === u.id));
  res.json(rows.map(p => postOut(p, u)));
});
// [찜] 관심 모집글 (js/fav.js) — 찜 목록은 bookmarks 표 (모집글이 지워지면 같이 지워짐)
// 내 찜 목록 → [모집글 번호] (게시판에서 안 보이는 글 = 탈퇴한 팀장 글 · 남의 블라인드 글은 빼고)
app.get("/api/my/favs", requireUser, (req, res) => {
  const rows = db.prepare(`SELECT b.pid FROM bookmarks b JOIN posts p ON p.id=b.pid WHERE b.uid=? AND ${VISIBLE} AND (p.blinded=0 OR p.owner=?) ORDER BY b.created_at DESC`).all(req.user.id, req.user.id);
  res.json(rows.map(r => r.pid));
});
// 찜 켜기/끄기 {on: true/false}. 내가 만든 팀은 찜 못 함. 이미 찜했는데 또 켜도 오류 아님
app.post("/api/posts/:id/fav", requireUser, (req, res) => {
  const p = db.prepare(`SELECT * FROM posts p WHERE p.id=? AND ${VISIBLE}`).get(+req.params.id);
  if (!p || (p.blinded && p.owner !== req.user.id)) return res.status(404).json({ error: "없거나 볼 수 없는 모집글이에요." });
  if (p.owner === req.user.id) return res.status(400).json({ error: "내가 만든 팀은 찜할 수 없어요." });
  if ((req.body || {}).on) db.prepare("INSERT OR IGNORE INTO bookmarks (uid,pid,created_at) VALUES (?,?,?)").run(req.user.id, p.id, now());
  else db.prepare("DELETE FROM bookmarks WHERE uid=? AND pid=?").run(req.user.id, p.id);
  res.json({ ok: true, on: !!(req.body || {}).on });
});

// [팀장 프로필] (js/leader.js) — 모집글 상세에서 팀장 이름을 누르면 보이는 창. 로그인한 회원만
//   게시판에서 볼 수 있는 모집글의 팀장만 (탈퇴한 팀장 글 · 남의 블라인드 글은 404)
const leaderPost = (req, res) => {
  const p = db.prepare(`SELECT * FROM posts p WHERE p.id=? AND ${VISIBLE}`).get(+req.params.id);
  if (!p || (p.blinded && p.owner !== req.user.id)) { res.status(404).json({ error: "없거나 볼 수 없는 모집글이에요." }); return null; }
  return p;
};
// 프로필(소속 · 경력 · 수상 · 포폴) + 별점 평균 · 후기 수 + 최근 후기 3개(쓴 사람 이름은 안 보냄) + 팀장으로 만든 팀 수 · 완료한 프로젝트 수
app.get("/api/posts/:id/leader", requireUser, (req, res) => {
  const p = leaderPost(req, res); if (!p) return;
  const u = findUser(p.owner), prof = profOf(u.id);
  const recent = db.prepare("SELECT r.stars, r.body, r.created_at, IFNULL(pp.name,'') team FROM reviews r LEFT JOIN posts pp ON pp.id=r.pid WHERE r.to_uid=? ORDER BY r.id DESC LIMIT 3").all(u.id)
    .map(r => ({ s: r.stars, t: r.body, team: r.team, at: ymd(r.created_at) }));
  res.json({ name: u.name, photo: !!prof.photo, aff: prof.aff, car: prof.car, aw: prof.aw, pf: prof.pf,
    rating: ratingOf(u.id), reviews: db.prepare("SELECT COUNT(*) n FROM reviews WHERE to_uid=?").get(u.id).n, recent,
    led: db.prepare("SELECT COUNT(*) n FROM posts WHERE owner=?").get(u.id).n,
    done: db.prepare("SELECT COUNT(*) n FROM posts WHERE owner=? AND done_at IS NOT NULL").get(u.id).n });
});
// 팀장 프로필 사진
app.get("/api/posts/:id/leader/photo", requireUser, (req, res) => {
  const p = leaderPost(req, res); if (!p) return;
  const ph = db.prepare("SELECT photo FROM profiles WHERE uid=?").get(p.owner);
  if (!ph || !ph.photo) return res.status(404).json({ error: "사진이 없어요." });
  res.set({ "Content-Type": ph.photo.endsWith(".png") ? "image/png" : "image/jpeg", "X-Content-Type-Options": "nosniff", "Cache-Control": "private, no-cache" });
  fs.createReadStream(path.join(UPLOAD_DIR, ph.photo)).on("error", () => res.status(404).end()).pipe(res);
});

// readPostBody(보낸 내용, 지금 최대 인원) = 모집글 작성·수정 때 보낸 값 검사하고 정리하기
//   ctitle = 공모전 이름 (등록된 공모전만) → contest_id로 바꿈
//   [모집 직무] slots [{r, n, done}] (예전 방식 need ["기획"]도 받음 → 직무마다 1명)
//   최대 인원(max)은 직무별 인원과 완전히 따로 (한 사람이 직무 여러 개를 맡을 수 있어서). 안 보내면 수정은 지금 값, 새 글은 4
function readPostBody(b, curMax) {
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
  const c = db.prepare("SELECT id FROM contests WHERE t=?").get(v.ctitle);
  if (!c) return { error: "주요공모전에 등록된 공모전만 고를 수 있어요. 없는 공모전은 주요공모전 화면에서 등록을 요청해 주세요." };
  v.contest_id = c.id;
  if (![1, 2, 3].includes(v.lv)) return { error: "참여 수준이 올바르지 않아요." };
  if (!(v.max >= 2 && v.max <= 10)) return { error: "최대 인원은 2~10명으로 정해 주세요." };
  return { v };
}
// 모집글 작성 (작성자가 팀장이 되고 팀원 목록에 들어감)
app.post("/api/posts", requireUser, (req, res) => {
  const { v, error } = readPostBody(req.body || {});
  if (error) return res.status(400).json({ error });
  const id = db.transaction(() => {
    const pid = db.prepare("INSERT INTO posts (owner,contest_id,name,lv,cond,max,descr,created_at) VALUES (?,?,?,?,?,?,?,?)")
      .run(req.user.id, v.contest_id, v.name, v.lv, v.cond, v.max, v.desc, now()).lastInsertRowid;
    setSlots(pid, v.slots);
    addMember(pid, req.user.id);
    return pid;
  })();
  res.json(postOut(findPost(id), req.user));
});
// 모집글 수정 (팀장만). 최대 인원은 지금 팀원 수보다 작게 못 줄임
app.put("/api/posts/:id", requireUser, (req, res) => {
  const p = findPost(+req.params.id);
  if (!p || p.owner !== req.user.id) return res.status(404).json({ error: "수정할 수 있는 모집글이 아니에요." });
  const { v, error } = readPostBody(req.body || {}, p.max);
  if (error) return res.status(400).json({ error });
  db.transaction(() => {
    db.prepare("UPDATE posts SET contest_id=?, name=?, lv=?, cond=?, max=?, descr=? WHERE id=?")
      .run(v.contest_id, v.name, v.lv, v.cond, Math.max(v.max, Math.min(10, p.cnt)), v.desc, p.id);
    setSlots(p.id, v.slots);
  })();
  res.json(postOut(findPost(p.id), req.user));
});
// deletePost(모집글) = 모집글 지우기. 직무 · 팀원 · 지원 · 초대 · 후기 · 팀채팅 기록은 DB가 같이 지움 (ON DELETE CASCADE)
//   uploads/ 폴더의 실제 파일은 DB가 못 지우니까 여기서 지움
function deletePost(p) {
  const fids = db.prepare("SELECT id FROM files WHERE pid=?").all(p.id).map(f => f.id);
  db.prepare("DELETE FROM posts WHERE id=?").run(p.id);
  for (const fid of fids) fs.rm(path.join(UPLOAD_DIR, fid), { force: true }, () => {});
}
// postPeople(모집글) = 그 글과 관련된 사람 (팀장 빼고): 팀원 + 대기·합격 전 지원자 + 답을 기다리는 초대
const postPeople = p => new Set([...memOf(p).map(m => m.uid),
  ...db.prepare("SELECT uid FROM apps WHERE pid=? AND st IN ('w','p')").all(p.id).map(x => x.uid),
  ...db.prepare("SELECT to_uid uid FROM invites WHERE pid=? AND status='w'").all(p.id).map(x => x.uid)].filter(u => u !== p.owner));
// 모집글 삭제 (팀장만). 지원서와 팀채팅 내용도 같이 지움
app.delete("/api/posts/:id", requireUser, (req, res) => {
  const p = findPost(+req.params.id);
  if (!p || p.owner !== req.user.id) return res.status(404).json({ error: "삭제할 수 있는 모집글이 아니에요." });
  if (p.done_at) return res.status(400).json({ error: "완료된 프로젝트는 팀원들의 후기가 걸려 있어서 삭제할 수 없어요." }); // [마이페이지]
  const told = postPeople(p); // [공지·알림] 대기·합격 전 지원자 · 초대받은 사람 · 팀원에게 알림
  deletePost(p);
  for (const uid of told) notify(uid, tn(p) + " 모집글을 팀장이 삭제했어요. 지원과 팀채팅도 함께 정리됐어요.", "#board");
  res.json({ ok: true });
});

// [게시판] 팀장: 모집 마감 / 다시 열기 {status: "closed" | "open"}. 대기 중인 신청서는 그대로 남음. 완료된 프로젝트는 못 바꿈
app.post("/api/posts/:id/status", requireUser, (req, res) => {
  const p = findPost(+req.params.id), st = (req.body || {}).status;
  if (!p || p.owner !== req.user.id) return res.status(404).json({ error: "바꿀 수 있는 모집글이 아니에요." });
  if (!["open", "closed"].includes(st)) return res.status(400).json({ error: "모집 상태가 올바르지 않아요." });
  if (p.done_at) return res.status(400).json({ error: "완료된 프로젝트는 다시 열 수 없어요." });
  db.prepare("UPDATE posts SET status=? WHERE id=?").run(st, p.id);
  res.json({ ok: true });
});

// ===== 지원(매칭) =====
// 지원하기: 마감·정원·중복 지원·내보내진 팀인지 확인하고 지원서(st=w)를 만듦
app.post("/api/posts/:id/apply", requireUser, (req, res) => {
  const p = db.prepare(`${POST_SQL} WHERE p.id=? AND ${VISIBLE}`).get(+req.params.id);
  if (!p || p.blinded) return res.status(404).json({ error: "지원할 수 없는 모집글이에요." });
  if (p.owner === req.user.id) return res.status(400).json({ error: "내가 만든 팀에는 지원할 수 없어요." });
  if (p.status !== "open" || p.done_at) return res.status(400).json({ error: "모집이 마감된 팀이에요." }); // done_at: [마이페이지] 완료된 프로젝트
  if (p.cnt >= p.max) return res.status(400).json({ error: "정원이 다 찼어요." });
  if (db.prepare("SELECT 1 FROM apps WHERE pid=? AND uid=? AND st='k'").get(p.id, req.user.id))
    return res.status(403).json({ error: "팀장이 이 팀에서 내보낸 기록이 있어 다시 지원할 수 없어요." });
  if (inTeam(p, req.user.id) || db.prepare("SELECT 1 FROM apps WHERE pid=? AND uid=? AND st IN ('w','p','a')").get(p.id, req.user.id))
    return res.status(409).json({ error: "이미 지원한 팀이에요." });
  const role = String((req.body || {}).role || "");
  if (!needOf(p).includes(role)) return res.status(400).json({ error: "모집 중인 직무를 골라 주세요." });
  if (!openRole(p, role)) return res.status(400).json({ error: `${role} 직무는 모집이 끝났어요. 다른 직무를 골라 주세요.` }); // [모집 직무] 팀장이 '다 구함' 체크
  // [게시판] 자기소개서 10~500자, 프로필 함께 보내기 여부(share: 기본 보냄)
  const intro = String(req.body.intro || "").trim();
  if (intro.length < 10 || intro.length > 500) return res.status(400).json({ error: "자기소개서는 10자 이상 500자 이하로 작성해 주세요." });
  db.prepare("INSERT INTO apps (pid,uid,role,intro,share_prof,st,created_at,updated_at) VALUES (?,?,?,?,?, 'w',?,?)")
    .run(p.id, req.user.id, role, intro, req.body.share === false ? 0 : 1, now(), now());
  notify(p.owner, tn(p) + " 팀에 " + req.user.name + "님이 " + role + " 직무로 지원했어요. 신청서를 확인해 주세요.", "#mypage"); // [공지·알림]
  res.json({ ok: true });
});
// [게시판] 지원 취소: 팀장이 아직 결정하지 않은(대기 중) 내 지원만 취소할 수 있음
app.post("/api/apps/:id/cancel", requireUser, (req, res) => {
  const a = findApp(+req.params.id);
  if (!a || a.uid !== req.user.id || a.st !== "w") return res.status(404).json({ error: "취소할 수 있는 지원이 아니에요. (팀장이 이미 결정했을 수 있어요)" });
  db.prepare("UPDATE apps SET st='x', updated_at=? WHERE id=?").run(now(), a.id);
  res.json({ ok: true });
});
// 내가 지원한 목록
app.get("/api/my/apps", requireUser, (req, res) => {
  res.json(db.prepare("SELECT * FROM apps WHERE uid=? AND st IN ('w','p','r','a') ORDER BY id DESC")
    .all(req.user.id).map(a => ({ aid: a.id, tid: a.pid, role: a.role, intro: a.intro, st: a.st })));
});
// 내 팀에 들어온 신청서 (대기 중인 것만)
app.get("/api/my/recv", requireUser, (req, res) => {
  res.json(db.prepare("SELECT a.*, u.name uname FROM apps a JOIN posts p ON p.id=a.pid JOIN users u ON u.id=a.uid WHERE p.owner=? AND a.st='w' ORDER BY a.id")
    .all(req.user.id).map(a => ({ aid: a.id, tid: a.pid, uid: a.uid, n: a.uname, role: a.role, intro: a.intro, rt: ratingOf(a.uid), // rt: [마이페이지] 받은 별점 평균
      ...(a.share_prof === 0 ? { ...EMPTY_PROF, hidden: true } : profOf(a.uid)) }))); // [마이페이지] 지원자 프로필도 같이 ([게시판] 지원자가 함께 보내기를 끈 경우 빼고)
});
// 팀장이 합격/불합격 결정
app.post("/api/apps/:id/decide", requireUser, (req, res) => {
  const a = findApp(+req.params.id), p = a && findPost(a.pid);
  if (!a || !p || p.owner !== req.user.id || a.st !== "w") return res.status(404).json({ error: "처리할 수 있는 신청서가 아니에요." });
  db.prepare("UPDATE apps SET st=?, updated_at=? WHERE id=?").run(req.body && req.body.ok ? "p" : "r", now(), a.id);
  notify(a.uid, req.body && req.body.ok ? tn(p) + " 팀에 합격했어요! 마이페이지에서 결과를 확인하고 팀에 합류해 주세요."
    : tn(p) + " 팀 지원 결과가 나왔어요. 아쉽게도 이번에는 함께하지 못하게 됐어요.", "#mypage"); // [공지·알림]
  res.json({ ok: true });
});
// 지원자가 결과 확인: 합격이면 팀에 합류(지원한 직무로), 불합격이면 확인 처리
app.post("/api/apps/:id/confirm", requireUser, (req, res) => {
  const a = findApp(+req.params.id), p = a && findPost(a.pid);
  if (!a || !p || a.uid !== req.user.id || !["p", "r"].includes(a.st)) return res.status(404).json({ error: "확인할 결과가 없어요." });
  if (a.st === "r") { db.prepare("UPDATE apps SET st='rc', updated_at=? WHERE id=?").run(now(), a.id); return res.json({ ok: true, joined: false }); }
  if (p.cnt >= p.max) return res.status(400).json({ error: "그사이 정원이 다 찼어요. 팀장에게 문의해 주세요." });
  db.transaction(() => {
    if (!inTeam(p, a.uid)) addMember(p.id, a.uid, [a.role]);
    db.prepare("UPDATE apps SET st='a', updated_at=? WHERE id=?").run(now(), a.id);
  })();
  notify(p.owner, a.uname + "님이 합격을 확인하고 " + tn(p) + " 팀에 합류했어요.", "#team"); // [공지·알림]
  res.json({ ok: true, joined: true });
});
// 합격했지만 참여하지 않기
app.post("/api/apps/:id/skip", requireUser, (req, res) => {
  const a = findApp(+req.params.id);
  if (!a || a.uid !== req.user.id || a.st !== "p") return res.status(404).json({ error: "불참여할 수 있는 지원이 아니에요." });
  const sp = findPost(a.pid); if (sp) notify(sp.owner, a.uname + "님이 " + tn(sp) + " 팀 합격 후 불참여를 선택했어요.", "#mypage"); // [공지·알림]
  db.prepare("UPDATE apps SET st='x', updated_at=? WHERE id=?").run(now(), a.id);
  res.json({ ok: true });
});

// ===== 마이페이지: 개인 프로필 =====
const EMPTY_PROF = { aff: "", aw: [], car: [], pf: [] };
const arr = s => { try { const v = JSON.parse(s || "[]"); return Array.isArray(v) ? v : []; } catch { return []; } };
// 이 회원의 프로필 (저장한 적 없으면 빈 프로필)
function profOf(uid) {
  const p = db.prepare("SELECT * FROM profiles WHERE uid=?").get(uid);
  return p ? { aff: p.aff || "", aw: arr(p.aw), car: arr(p.car), pf: arr(p.pf),
    photo: p.photo ? p.photo.slice(0, 8) : "" } : { ...EMPTY_PROF }; // photo: 사진이 있으면 짧은 버전 글자 (바꾸면 달라져서 새 사진이 보임)
}
// 글자 목록 정리: 앞뒤 공백 빼고, 빈 칸 빼고, 길이·개수 제한
const textList = (v, len = 100, max = 30) =>
  (Array.isArray(v) ? v : []).map(x => String(x ?? "").trim().slice(0, len)).filter(Boolean).slice(0, max);

// 내 프로필 불러오기
app.get("/api/me/profile", requireUser, (req, res) => res.json(profOf(req.user.id)));

// 내 프로필 저장 (보낸 내용으로 통째로 바꿈)
app.put("/api/me/profile", requireUser, (req, res) => {
  const b = req.body || {};
  const pf = (Array.isArray(b.pf) ? b.pf : [])
    .map(p => ({ t: String(p?.t ?? "").trim().slice(0, 60), u: String(p?.u ?? "").trim().slice(0, 300) }))
    .filter(p => p.t && /^https?:\/\//.test(p.u)).slice(0, 30);
  const prof = { aff: String(b.aff ?? "").trim().slice(0, 60), aw: textList(b.aw), car: textList(b.car), pf };
  db.prepare(`INSERT INTO profiles (uid,aff,aw,car,pf,updated_at) VALUES (?,?,?,?,?,?)
    ON CONFLICT(uid) DO UPDATE SET aff=excluded.aff, aw=excluded.aw, car=excluded.car, pf=excluded.pf, updated_at=excluded.updated_at`)
    .run(req.user.id, prof.aff, JSON.stringify(prof.aw), JSON.stringify(prof.car), JSON.stringify(prof.pf), now());
  res.json({ ok: true, ...prof });
});

// ===== 마이페이지: 프로필 사진 =====
const PHOTO_MB = 5;
// photoExt(파일 내용) = 진짜 png/jpg인지 파일 앞부분으로 확인 → ".png" / ".jpg" / "" (확장자만 바꾼 파일은 거절)
const photoExt = b => b.length > 8 && b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) ? ".png"
  : b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff ? ".jpg" : "";
// 사진 올리기: 본문에 파일 내용을 그대로 보냄. 예전 사진 파일은 지움
app.post("/api/me/photo", requireUser, express.raw({ type: () => true, limit: PHOTO_MB + "mb" }), (req, res) => {
  const b = req.body;
  if (!Buffer.isBuffer(b) || !b.length) return res.status(400).json({ error: "빈 파일은 올릴 수 없어요." });
  const ext = photoExt(b);
  if (!ext) return res.status(400).json({ error: "jpg, png 사진만 올릴 수 있어요." });
  const name = crypto.randomBytes(16).toString("hex") + ext;
  fs.writeFileSync(path.join(UPLOAD_DIR, name), b);
  const old = db.prepare("SELECT photo FROM profiles WHERE uid=?").get(req.user.id);
  db.prepare(`INSERT INTO profiles (uid,photo,updated_at) VALUES (?,?,?)
    ON CONFLICT(uid) DO UPDATE SET photo=excluded.photo, updated_at=excluded.updated_at`).run(req.user.id, name, now());
  if (old && old.photo) fs.rm(path.join(UPLOAD_DIR, old.photo), { force: true }, () => {});
  res.json({ ok: true });
});
app.use("/api/me/photo", (err, req, res, next) =>
  res.status(err.type === "entity.too.large" ? 413 : 400).json({ error: err.type === "entity.too.large" ? `사진은 ${PHOTO_MB}MB까지 올릴 수 있어요.` : "사진을 올리지 못했어요." }));
// 사진 지우기
app.delete("/api/me/photo", requireUser, (req, res) => {
  const p = db.prepare("SELECT photo FROM profiles WHERE uid=?").get(req.user.id);
  if (!p || !p.photo) return res.status(404).json({ error: "지울 사진이 없어요." });
  db.prepare("UPDATE profiles SET photo=NULL, updated_at=? WHERE uid=?").run(now(), req.user.id);
  fs.rm(path.join(UPLOAD_DIR, p.photo), { force: true }, () => {});
  res.json({ ok: true });
});
// 사진 보기: 본인, 또는 '프로필 함께 보내기'로 지원받은 팀장만
app.get("/api/photos/:uid", requireUser, (req, res) => {
  const uid = String(req.params.uid), me = req.user.id;
  const ok = uid === me || !!db.prepare(`SELECT 1 FROM apps a JOIN posts p ON p.id=a.pid
    WHERE a.uid=? AND p.owner=? AND IFNULL(a.share_prof,1)!=0`).get(uid, me);
  const p = ok && db.prepare("SELECT photo FROM profiles WHERE uid=?").get(uid);
  if (!p || !p.photo) return res.status(404).json({ error: "사진이 없어요." });
  res.set({ "Content-Type": p.photo.endsWith(".png") ? "image/png" : "image/jpeg", "X-Content-Type-Options": "nosniff", "Cache-Control": "private, no-cache" });
  fs.createReadStream(path.join(UPLOAD_DIR, p.photo)).on("error", () => res.status(404).end()).pipe(res);
});

// ===== 마이페이지: 완료된 프로젝트 · 후기 =====
// ymd(시각) = 한국 날짜 "2026-12-01"
const ymd = iso => new Date(iso).toLocaleDateString("sv-SE", { timeZone: "Asia/Seoul" });
// ratingOf(회원) = 받은 별점 평균 (소수 첫째 자리, 없으면 0)
function ratingOf(uid) {
  const r = db.prepare("SELECT AVG(stars) a FROM reviews WHERE to_uid=?").get(uid);
  return r && r.a ? Math.round(r.a * 10) / 10 : 0;
}
// canReceive(회원) = 후기를 받을 수 있는지 (탈퇴·파기된 회원과 예시 팀원은 안 됨)
const canReceive = uid => { const u = uid && findUser(uid); return !!u && !["withdrawn", "purged"].includes(u.status); };

// 내가 팀원이었던 완료된 프로젝트 (mem = 나를 뺀 팀원들, can = 후기를 남길 수 있는지)
app.get("/api/my/done", requireUser, (req, res) => {
  const me = req.user.id;
  const rows = db.prepare(`${POST_SQL} WHERE p.done_at IS NOT NULL AND EXISTS (SELECT 1 FROM team_members m WHERE m.pid=p.id AND m.uid=?) ORDER BY p.done_at DESC`).all(me);
  res.json(rows.map(p => {
    const mem = memOf(p);
    return { id: p.id, name: p.name, comp: p.ctitle, role: mem.find(m => m.uid === me).r, end: ymd(p.done_at), res: "",
      mem: mem.filter(m => m.uid !== me).map(m => ({ u: m.uid, n: m.n, r: m.r, can: canReceive(m.uid) })) };
  }));
});
// 내가 남긴 후기(given) · 내가 받은 후기(recv)
app.get("/api/my/reviews", requireUser, (req, res) => {
  const me = req.user.id;
  const given = db.prepare("SELECT pid, to_uid, stars, body FROM reviews WHERE from_uid=?").all(me)
    .map(r => ({ p: r.pid, u: r.to_uid, s: r.stars, t: r.body }));
  const recv = db.prepare(`SELECT r.stars, r.body, IFNULL(u.name, ?) w, p.name pname FROM reviews r
    LEFT JOIN users u ON u.id=r.from_uid LEFT JOIN posts p ON p.id=r.pid WHERE r.to_uid=? ORDER BY r.id DESC`).all(GONE, me)
    .map(r => ({ w: r.w, s: r.stars, t: r.body, team: r.pname || "" }));
  res.json({ given, recv });
});
// 후기 남기기 {pid, to, s(1~5), t}: 완료된 프로젝트의 팀원끼리만, 같은 사람에게 1개
app.post("/api/reviews", requireUser, (req, res) => {
  const b = req.body || {}, me = req.user.id, p = findPost(+b.pid), to = String(b.to || "");
  const mem = p ? memOf(p) : [];
  if (!p || !p.done_at || !mem.some(m => m.uid === me)) return res.status(404).json({ error: "후기를 남길 수 있는 프로젝트가 아니에요." });
  if (to === me || !mem.some(m => m.uid === to)) return res.status(400).json({ error: "이 프로젝트의 다른 팀원에게만 후기를 남길 수 있어요." });
  if (!canReceive(to)) return res.status(400).json({ error: "탈퇴한 회원에게는 후기를 남길 수 없어요." });
  const s = Math.round(+b.s), t = str(b.t, 300);
  if (!(s >= 1 && s <= 5)) return res.status(400).json({ error: "별점은 1~5점으로 골라 주세요." });
  if (!t) return res.status(400).json({ error: "후기 내용을 입력해 주세요." });
  const r = db.prepare("INSERT OR IGNORE INTO reviews (pid,from_uid,to_uid,stars,body,created_at) VALUES (?,?,?,?,?,?)").run(p.id, me, to, s, t, now());
  if (!r.changes) return res.status(409).json({ error: "이미 이 팀원에게 후기를 남겼어요." });
  notify(to, tn(p) + " 프로젝트 팀원이 나에게 후기를 남겼어요. (★" + s + ")", "#mypage"); // [공지·알림]
  res.json({ ok: true });
});
// 내가 남긴 후기 삭제
app.delete("/api/reviews/:pid/:to", requireUser, (req, res) => {
  const r = db.prepare("DELETE FROM reviews WHERE pid=? AND from_uid=? AND to_uid=?").run(+req.params.pid, req.user.id, String(req.params.to));
  if (!r.changes) return res.status(404).json({ error: "삭제할 후기가 없어요." });
  res.json({ ok: true });
});

// ===== [공지·알림] 사이트 공지사항(📢) · 내 알림함(🔔) =====
// notify(받는 사람 ID, 글자, 누르면 갈 주소) = 알림 하나 만들기. 예시 팀원(ID 없음)·탈퇴·파기된 회원은 건너뜀. 한 사람당 최근 100개만 보관
function notify(uid, text, link = "") {
  const u = uid && findUser(uid);
  if (!u || ["withdrawn", "purged"].includes(u.status)) return;
  db.prepare("INSERT INTO notis (uid,text,link,created_at) VALUES (?,?,?,?)").run(u.id, String(text).slice(0, 300), link, now());
  db.prepare("DELETE FROM notis WHERE uid=? AND id NOT IN (SELECT id FROM notis WHERE uid=? ORDER BY id DESC LIMIT 100)").run(u.id, u.id);
}
// tn(모집글) = 알림에 쓰는 팀 이름. 예: "[밤산책 필름]"
const tn = p => "[" + (p ? p.name : "삭제된 팀") + "]";

// 공지 목록: 누구나 (로그인 안 해도). 고정 먼저, 그다음 최신 순 50개. ed = 고친 시각 (안 고쳤으면 "")
const noticeOut = n => ({ id: n.id, title: n.title, body: n.body, pin: !!n.pin, at: n.created_at, ed: n.updated_at !== n.created_at ? n.updated_at : "" });
//   [새 공지] 로그인했으면 공지마다 r = 읽었는지 (로그인 안 하면 r 없음)
app.get("/api/notices", (req, res) => {
  const u = viewer(req), seen = u && new Set(db.prepare("SELECT nid FROM notice_reads WHERE uid=?").all(u.id).map(r => r.nid));
  res.json(db.prepare("SELECT * FROM notices ORDER BY pin DESC, id DESC LIMIT 50").all().map(n => seen ? { ...noticeOut(n), r: seen.has(n.id) } : noticeOut(n)));
});
// [새 공지] 공지 하나 읽음 (이미 읽었어도 오류 아님)
app.post("/api/notices/:id/read", requireUser, (req, res) => {
  const n = db.prepare("SELECT id FROM notices WHERE id=?").get(+req.params.id);
  if (!n) return res.status(404).json({ error: "없는 공지예요." });
  db.prepare("INSERT OR IGNORE INTO notice_reads (uid,nid) VALUES (?,?)").run(req.user.id, n.id);
  res.json({ ok: true });
});
// readNotice(요청 내용) = 제목 100자 · 내용 2000자 · 고정 여부로 정리
const readNotice = b => ({ title: str((b || {}).title, 100), body: str((b || {}).body, 2000), pin: (b || {}).pin ? 1 : 0 });
// 관리자: 공지 쓰기 {title, body, pin} / 고치기 / 지우기
app.post("/api/admin/notices", requireAdmin, (req, res) => {
  const n = readNotice(req.body);
  if (!n.title || !n.body) return res.status(400).json({ error: "제목과 내용을 입력해 주세요." });
  const t = now();
  const nid = db.prepare("INSERT INTO notices (title,body,pin,uid,created_at,updated_at) VALUES (?,?,?,?,?,?)").run(n.title, n.body, n.pin, req.user.id, t, t).lastInsertRowid;
  db.prepare("INSERT OR IGNORE INTO notice_reads (uid,nid) VALUES (?,?)").run(req.user.id, nid); // [새 공지] 쓴 사람은 읽은 걸로
  res.json({ ok: true });
});
app.put("/api/admin/notices/:id", requireAdmin, (req, res) => {
  const n = readNotice(req.body);
  if (!n.title || !n.body) return res.status(400).json({ error: "제목과 내용을 입력해 주세요." });
  const r = db.prepare("UPDATE notices SET title=?, body=?, pin=?, updated_at=? WHERE id=?").run(n.title, n.body, n.pin, now(), +req.params.id);
  if (!r.changes) return res.status(404).json({ error: "없는 공지예요." });
  res.json({ ok: true });
});
app.delete("/api/admin/notices/:id", requireAdmin, (req, res) => {
  if (!db.prepare("DELETE FROM notices WHERE id=?").run(+req.params.id).changes) return res.status(404).json({ error: "없는 공지예요." });
  res.json({ ok: true });
});

// 내 알림: 최근 50개 + 안 읽은 개수 → {list: [{id, t 글자, l 갈 주소, r 읽었는지, at 시각}], unread}
app.get("/api/notis", requireUser, (req, res) => {
  const me = req.user.id;
  res.json({
    list: db.prepare("SELECT * FROM notis WHERE uid=? ORDER BY id DESC LIMIT 50").all(me)
      .map(x => ({ id: x.id, t: x.text, l: x.link || "", r: !!x.seen, at: x.created_at })),
    unread: db.prepare("SELECT COUNT(*) n FROM notis WHERE uid=? AND seen=0").get(me).n,
  });
});
// 모두 읽음 / 하나 읽음 (내 알림만)
app.post("/api/notis/read-all", requireUser, (req, res) => {
  db.prepare("UPDATE notis SET seen=1 WHERE uid=? AND seen=0").run(req.user.id);
  res.json({ ok: true });
});
app.post("/api/notis/:id/read", requireUser, (req, res) => {
  if (!db.prepare("UPDATE notis SET seen=1 WHERE id=? AND uid=?").run(+req.params.id, req.user.id).changes)
    return res.status(404).json({ error: "없는 알림이에요." });
  res.json({ ok: true });
});

// ===== 신고 =====
app.get("/api/report-reasons", (req, res) => res.json(REPORT_REASONS));
app.post("/api/reports", requireUser, (req, res) => {
  const { ttype, tid, reason, detail } = req.body || {};
  if (!["post", "user"].includes(ttype)) return res.status(400).json({ error: "신고 대상이 올바르지 않아요." });
  if (!REPORT_REASONS.includes(reason)) return res.status(400).json({ error: "신고 사유를 골라 주세요." });
  const key = String(tid);
  if (ttype === "post") {
    const p = findPost(+key);
    if (!p) return res.status(404).json({ error: "없는 모집글이에요." });
    if (p.owner === req.user.id) return res.status(400).json({ error: "내 모집글은 신고할 수 없어요." });
  } else {
    if (!findUser(key)) return res.status(404).json({ error: "없는 회원이에요." });
    if (key === req.user.id) return res.status(400).json({ error: "나 자신은 신고할 수 없어요." });
  }
  if (db.prepare("SELECT 1 FROM reports WHERE ttype=? AND tid=? AND reporter=? AND status='open'").get(ttype, key, req.user.id))
    return res.status(409).json({ error: "이미 신고한 대상이에요. 관리자가 확인 중이에요." });
  db.prepare("INSERT INTO reports (ttype,tid,reporter,reason,detail,created_at) VALUES (?,?,?,?,?,?)")
    .run(ttype, key, req.user.id, reason, String(detail || "").trim().slice(0, 500), now());
  res.json({ ok: true });
});

// ===== 팀채팅 =====
// 팀원(team_members 표: 팀장 + 합격 후 참여 · 초대 수락한 사람)만 그 팀의 내용을 보고 쓸 수 있음
const isMember = (p, uid) => inTeam(p, uid);
// 팀 권한: 팀장(lead) / 수정 권한을 받은 팀원(editor = team_members.can_edit) / 일반 팀원
const isEditor = (pid, uid) => !!db.prepare("SELECT 1 FROM team_members WHERE pid=? AND uid=? AND can_edit=1").get(pid, uid);
const requireMember = (req, res, next) => requireUser(req, res, () => {
  const p = findPost(+req.params.pid);
  if (!p || !isMember(p, req.user.id)) return res.status(403).json({ error: "이 팀의 팀원만 이용할 수 있어요." });
  req.team = p;
  req.lead = p.owner === req.user.id;
  req.editor = req.lead || isEditor(p.id, req.user.id); // 팀장은 항상 수정 권한이 있음
  next();
});
const deny = (res, msg) => res.status(403).json({ error: msg });
// 이 팀에서의 채팅 상태: global(관리자가 전체 채팅 박탈) > 이 팀의 banned(영구) / suspended(기간 정지) > ok
// [채팅 신고] 기간 정지는 기간이 지나면 여기서 자동으로 풀림
const chatState = (pid, u) => {
  if (!u) return null;
  if ((u.chat_status || "ok") === "banned") return "global";
  const b = db.prepare("SELECT status, until FROM team_chat_block WHERE pid=? AND uid=?").get(pid, u.id);
  if (b && b.status === "suspended" && b.until && b.until <= now()) {
    db.prepare("DELETE FROM team_chat_block WHERE pid=? AND uid=?").run(pid, u.id);
    return "ok";
  }
  return b ? b.status : "ok";
};
// chatUntil(팀, 회원) = 기간 정지가 풀리는 시각 (기간 정지가 아니면 "")
const chatUntil = (pid, uid) => { const b = db.prepare("SELECT until FROM team_chat_block WHERE pid=? AND uid=? AND status='suspended'").get(pid, uid); return b ? b.until : ""; };
const NEED_EDITOR = "팀장이나 수정 권한을 받은 팀원만 할 수 있어요.";
// 공지: 팀장은 모든 글, 권한을 받은 팀원은 자기 글만 수정·삭제
const canEditNotice = (req, n) => req.lead || (req.editor && n.uid === req.user.id);
// 자료: 팀장은 모든 자료, 팀원은 자기가 올린 자료만 삭제
const canDelLib = (req, x) => req.lead || x.uid === req.user.id;
// 팀장이 보는 팀원 목록 (역할, 계정 상태, 채팅 상태, 수정 권한)
const membersOf = p => memOf(p).map(m => {
  const u = findUser(m.uid);
  return { uid: m.uid, n: m.n, r: m.r, roles: m.roles, lead: m.lead, editor: m.editor,
    status: u ? u.status : null, until: u ? u.until : null, chat: chatState(p.id, u), chatUntil: u ? chatUntil(p.id, u.id) : "" };
});
const fileKind = mime => mime.startsWith("image/") ? "img" : mime === "application/pdf" ? "pdf" : mime === "video/mp4" ? "mp4" : "";
const removeFile = fid => {
  if (!fid) return;
  db.prepare("DELETE FROM files WHERE id=?").run(fid);
  fs.rm(path.join(UPLOAD_DIR, fid), { force: true }, () => {});
};
// str(값, 최대 길이) = 글자로 바꾸고 앞뒤 공백 빼고 길이 자르기 / isDate = "2026-11-26" 형식인지 / isUrl = http(s)로 시작하는지
const str = (v, max) => String(v == null ? "" : v).trim().slice(0, max);
const isDate = d => /^\d{4}-\d{2}-\d{2}$/.test(String(d));
const isUrl = u => /^https?:\/\//i.test(String(u));
// 이 팀에 올라온 파일인지 확인
const teamFile = (pid, fid) => fid ? db.prepare("SELECT * FROM files WHERE id=? AND pid=?").get(String(fid), pid) : null;

// 팀채팅 전체 내용 한 번에 불러오기
app.get("/api/teams/:pid", requireMember, (req, res) => {
  const pid = req.team.id, me = req.user.id;
  // [안 읽은 채팅] 채팅 탭을 보고 있으면(?seen=1) 지금 마지막 메시지까지 읽음 (앞으로만, 뒤로 안 돌아감)
  if (req.query.seen) db.prepare(`INSERT INTO team_read (uid,pid,last_mid) VALUES (?,?,(SELECT IFNULL(MAX(id),0) FROM team_msgs WHERE pid=?))
    ON CONFLICT(uid,pid) DO UPDATE SET last_mid=MAX(last_mid, excluded.last_mid)`).run(me, pid, pid);
  // [안 읽은 채팅] 팀원마다 어디까지 읽었는지 (l = 읽은 마지막 메시지 번호, 한 번도 안 열었으면 0)
  const reads = db.prepare("SELECT tm.uid, IFNULL(r.last_mid,0) l FROM team_members tm LEFT JOIN team_read r ON r.uid=tm.uid AND r.pid=tm.pid WHERE tm.pid=?").all(pid);
  const file = fid => { const f = fid && db.prepare("SELECT * FROM files WHERE id=?").get(fid); return f ? { fid: f.id, fn: f.name, fk: fileKind(f.mime) } : {}; };
  const nt = db.prepare("SELECT n.*, u.name uname FROM team_nt n JOIN users u ON u.id=n.uid WHERE n.pid=? ORDER BY n.id DESC").all(pid)
    .map(n => ({ id: n.id, t: n.title, b: n.body, u: n.url || "", w: n.uname, at: n.created_at, can: canEditNotice(req, n), ...file(n.fid) }));
  const msgs = db.prepare(`SELECT m.*, u.name uname, (SELECT COUNT(*) FROM team_msg_ck c WHERE c.mid=m.id AND c.uid!=?) ck,
      EXISTS(SELECT 1 FROM team_msg_ck c WHERE c.mid=m.id AND c.uid=?) my
    FROM team_msgs m JOIN users u ON u.id=m.uid WHERE m.pid=? ORDER BY m.id DESC LIMIT 500`).all(me, me, pid).reverse()
    .map(m => ({ id: m.id, w: m.uname, t: m.text, at: m.created_at, ck: m.ck, my: m.my ? 1 : 0, me: m.uid === me ? 1 : 0,
      ur: reads.filter(x => x.uid !== m.uid && x.l < m.id).length })); // ur: [안 읽은 채팅] 아직 안 읽은 팀원 수 (보낸 사람 빼고)
  const lib = db.prepare("SELECT * FROM team_lib WHERE pid=? ORDER BY id DESC").all(pid)
    .map(x => ({ id: x.id, k: x.kind, n: x.name, u: x.url || "", can: canDelLib(req, x), ...file(x.fid) }));
  const vt = db.prepare("SELECT * FROM team_vt WHERE pid=? ORDER BY id DESC").all(pid).map(v => {
    const picks = db.prepare("SELECT uid, opt FROM team_vt_pick WHERE vid=?").all(v.id), mine = picks.find(p => p.uid === me);
    return { id: v.id, q: v.q, o: JSON.parse(v.opts).map((x, i) => ({ x, n: picks.filter(p => p.opt === i).length })), my: mine ? mine.opt : -1 };
  });
  const ev = db.prepare("SELECT * FROM team_ev WHERE pid=? ORDER BY d, id").all(pid)
    .map(e => ({ id: e.id, d: e.d, t: e.title, todo: e.todo, done: e.done }));
  const av = db.prepare("SELECT a.d, a.h, a.uid, IFNULL(u.name, a.uid) n FROM team_av a LEFT JOIN users u ON u.id=a.uid WHERE a.pid=?").all(pid)
    .map(a => ({ d: a.d, h: a.h, n: a.n, me: a.uid === me ? 1 : 0 }));
  // perm: 화면에서 버튼을 보여 줄지 정하는 데 씀 (실제 검사는 각 API가 다시 함)
  const perm = { lead: req.lead, editor: req.editor, chat: chatState(pid, req.user), chatUntil: chatUntil(pid, req.user.id) };
  res.json({ nt, msgs, lib, vt, ev, av, perm, members: req.lead ? membersOf(req.team) : undefined });
});

// 파일 올리기: 본문에 파일 내용을 그대로 보내고, 파일 이름은 ?name= 으로 보냄
app.post("/api/teams/:pid/upload", requireMember, express.raw({ type: () => true, limit: MAX_UPLOAD_MB + "mb" }), (req, res) => {
  const name = str(req.query.name, 200), mime = FILE_TYPES[path.extname(name).toLowerCase()];
  if (!name || !mime) return res.status(400).json({ error: "pdf, jpg, png, mp4 파일만 올릴 수 있어요." });
  if (!Buffer.isBuffer(req.body) || !req.body.length) return res.status(400).json({ error: "빈 파일은 올릴 수 없어요." });
  const id = crypto.randomBytes(16).toString("hex");
  fs.writeFileSync(path.join(UPLOAD_DIR, id), req.body);
  db.prepare("INSERT INTO files (id,pid,uid,name,mime,size,created_at) VALUES (?,?,?,?,?,?,?)").run(id, req.team.id, req.user.id, name, mime, req.body.length, now());
  res.json({ fid: id, fn: name, fk: fileKind(mime) });
});
// 업로드 크기 초과 등 오류를 JSON으로 알려 줌
app.use("/api/teams/:pid/upload", (err, req, res, next) =>
  res.status(err.type === "entity.too.large" ? 413 : 400).json({ error: err.type === "entity.too.large" ? `파일은 ${MAX_UPLOAD_MB}MB까지 올릴 수 있어요.` : "파일을 올리지 못했어요." }));
// 파일 열기/내려받기: 그 팀의 팀원만
app.get("/api/files/:fid", requireUser, (req, res) => {
  const f = db.prepare("SELECT * FROM files WHERE id=?").get(String(req.params.fid)), p = f && findPost(f.pid);
  if (!f || !p || !isMember(p, req.user.id)) return res.status(404).json({ error: "파일을 찾을 수 없어요." });
  res.set({ "Content-Type": f.mime, "X-Content-Type-Options": "nosniff", "Cache-Control": "private, max-age=3600",
    "Content-Disposition": `${req.query.dl ? "attachment" : "inline"}; filename*=UTF-8''${encodeURIComponent(f.name)}` });
  fs.createReadStream(path.join(UPLOAD_DIR, f.id)).on("error", () => res.status(404).end()).pipe(res);
});

// 공지
app.post("/api/teams/:pid/nt", requireMember, (req, res) => {
  if (!req.editor) return deny(res, "공지는 팀장이나 권한을 받은 팀원만 올릴 수 있어요.");
  const b = req.body || {}, t = str(b.t, 100), u = str(b.u, 500), f = teamFile(req.team.id, b.fid);
  if (!t) return res.status(400).json({ error: "공지 제목을 입력해 주세요." });
  if (u && !isUrl(u)) return res.status(400).json({ error: "링크는 https:// 로 시작해야 해요." });
  if (b.fid && !f) return res.status(400).json({ error: "첨부 파일을 찾을 수 없어요." });
  db.prepare("INSERT INTO team_nt (pid,uid,title,body,url,fid,created_at) VALUES (?,?,?,?,?,?,?)")
    .run(req.team.id, req.user.id, t, str(b.b, 2000), u, f ? f.id : null, now());
  res.json({ ok: true });
});
// 공지 수정
app.put("/api/teams/:pid/nt/:id", requireMember, (req, res) => {
  const n = db.prepare("SELECT * FROM team_nt WHERE id=? AND pid=?").get(+req.params.id, req.team.id);
  if (!n) return res.status(404).json({ error: "없는 공지예요." });
  if (!canEditNotice(req, n)) return deny(res, "팀장은 모든 공지를, 권한을 받은 팀원은 자기가 쓴 공지만 수정할 수 있어요.");
  const b = req.body || {}, t = str(b.t, 100), u = str(b.u, 500);
  if (!t) return res.status(400).json({ error: "공지 제목을 입력해 주세요." });
  if (u && !isUrl(u)) return res.status(400).json({ error: "링크는 https:// 로 시작해야 해요." });
  db.prepare("UPDATE team_nt SET title=?, body=?, url=? WHERE id=?").run(t, str(b.b, 2000), u, n.id);
  res.json({ ok: true });
});

// 채팅
const CHAT_BLOCK = { suspended: "관리자가 신고를 확인해 이 팀채팅에서 채팅이 정지됐어요.",
  banned: "이 팀채팅에서 채팅 권한이 영구 박탈되어 채팅을 할 수 없어요.", global: "관리자가 채팅 권한을 박탈해 모든 팀채팅에서 채팅을 할 수 없어요." };
// 채팅 보내기 (채팅이 정지된 사람은 막음)
app.post("/api/teams/:pid/msgs", requireMember, (req, res) => {
  const cs = chatState(req.team.id, req.user);
  if (cs !== "ok") return res.status(403).json({ error: (CHAT_BLOCK[cs] || CHAT_BLOCK.banned) + (cs === "suspended" ? ` (${fmt(chatUntil(req.team.id, req.user.id))}에 풀려요)` : ""), code: "chat_" + cs });
  const t = str((req.body || {}).t, 1000);
  if (!t) return res.status(400).json({ error: "메시지를 입력해 주세요." });
  db.prepare("INSERT INTO team_msgs (pid,uid,text,created_at) VALUES (?,?,?,?)").run(req.team.id, req.user.id, t, now());
  res.json({ ok: true });
});
// 채팅 '확인' 체크 켜기/끄기
app.post("/api/teams/:pid/msgs/:id/check", requireMember, (req, res) => {
  const m = db.prepare("SELECT id FROM team_msgs WHERE id=? AND pid=?").get(+req.params.id, req.team.id);
  if (!m) return res.status(404).json({ error: "없는 메시지예요." });
  const del = db.prepare("DELETE FROM team_msg_ck WHERE mid=? AND uid=?").run(m.id, req.user.id);
  if (!del.changes) db.prepare("INSERT INTO team_msg_ck (mid,uid) VALUES (?,?)").run(m.id, req.user.id);
  res.json({ ok: true });
});
// 채팅 신고: 사유를 적어 신고만 접수함. 정지는 관리자가 확인한 뒤에만 (POST /api/admin/reports/:id/chat)
app.post("/api/teams/:pid/msgs/:id/report", requireMember, (req, res) => {
  const m = db.prepare("SELECT m.*, u.name uname FROM team_msgs m JOIN users u ON u.id=m.uid WHERE m.id=? AND m.pid=?").get(+req.params.id, req.team.id);
  if (!m) return res.status(404).json({ error: "없는 메시지예요." });
  if (m.uid === req.user.id) return res.status(400).json({ error: "내 메시지는 신고할 수 없어요." });
  const detail = str((req.body || {}).detail, 500);
  if (!detail) return res.status(400).json({ error: "신고 사유를 적어 주세요." });
  if (db.prepare("SELECT 1 FROM reports WHERE ttype='msg' AND tid=? AND reporter=? AND status='open'").get(String(m.id), req.user.id))
    return res.status(409).json({ error: "이미 신고한 메시지예요. 관리자가 확인 중이에요." });
  const snap = JSON.stringify({ pid: m.pid, team: req.team.name, uid: m.uid, uname: m.uname, text: m.text, at: m.created_at });
  db.prepare("INSERT INTO reports (ttype,tid,reporter,reason,detail,snap,created_at) VALUES ('msg',?,?,?,?,?,?)")
    .run(String(m.id), req.user.id, "채팅 신고", detail, snap, now());
  res.json({ ok: true });
});

// 자료 라이브러리: 이미지·PDF 파일 또는 링크
app.post("/api/teams/:pid/lib", requireMember, (req, res) => {
  const b = req.body || {}, f = teamFile(req.team.id, b.fid);
  if (f) {
    const k = fileKind(f.mime);
    if (k !== "img" && k !== "pdf") return res.status(400).json({ error: "자료 라이브러리에는 jpg, png, pdf만 올릴 수 있어요." });
    db.prepare("INSERT INTO team_lib (pid,uid,kind,name,fid,created_at) VALUES (?,?,?,?,?,?)").run(req.team.id, req.user.id, k === "img" ? "이미지" : "PDF", f.name, f.id, now());
  } else if (isUrl(b.u)) {
    const u = str(b.u, 500);
    db.prepare("INSERT INTO team_lib (pid,uid,kind,name,url,created_at) VALUES (?,?,'링크',?,?,?)").run(req.team.id, req.user.id, u, u, now());
  } else return res.status(400).json({ error: "파일을 고르거나 https:// 링크를 입력해 주세요." });
  res.json({ ok: true });
});

// 투표
const readOpts = o => [...new Set((Array.isArray(o) ? o : []).map(x => str(x, 100)).filter(Boolean))].slice(0, 20);
// 투표 만들기
app.post("/api/teams/:pid/vt", requireMember, (req, res) => {
  const q = str((req.body || {}).q, 200), o = readOpts((req.body || {}).o);
  if (!q || o.length < 2) return res.status(400).json({ error: "질문과 선택지를 2개 이상 입력해 주세요." });
  db.prepare("INSERT INTO team_vt (pid,uid,q,opts,created_at) VALUES (?,?,?,?,?)").run(req.team.id, req.user.id, q, JSON.stringify(o), now());
  res.json({ ok: true });
});
// 투표 수정: 그대로 둔 선택지는 표가 유지되고, 사라진 선택지의 표는 없어짐
app.put("/api/teams/:pid/vt/:id", requireMember, (req, res) => {
  if (!req.editor) return deny(res, NEED_EDITOR);
  const v =db.prepare("SELECT * FROM team_vt WHERE id=? AND pid=?").get(+req.params.id, req.team.id);
  if (!v) return res.status(404).json({ error: "없는 투표예요." });
  const q = str((req.body || {}).q, 200), o = readOpts((req.body || {}).o), old = JSON.parse(v.opts);
  if (!q || o.length < 2) return res.status(400).json({ error: "질문과 선택지를 2개 이상 입력해 주세요." });
  for (const p of db.prepare("SELECT uid, opt FROM team_vt_pick WHERE vid=?").all(v.id)) {
    const ni = o.indexOf(old[p.opt]);
    if (ni < 0) db.prepare("DELETE FROM team_vt_pick WHERE vid=? AND uid=?").run(v.id, p.uid);
    else db.prepare("UPDATE team_vt_pick SET opt=? WHERE vid=? AND uid=?").run(ni, v.id, p.uid);
  }
  db.prepare("UPDATE team_vt SET q=?, opts=? WHERE id=?").run(q, JSON.stringify(o), v.id);
  res.json({ ok: true });
});
// 투표하기: 같은 선택지를 다시 누르면 취소, 다른 걸 누르면 바꾸기
app.post("/api/teams/:pid/vt/:id/pick", requireMember, (req, res) => {
  const v = db.prepare("SELECT * FROM team_vt WHERE id=? AND pid=?").get(+req.params.id, req.team.id), o = +(req.body || {}).o;
  if (!v) return res.status(404).json({ error: "없는 투표예요." });
  if (!(o >= 0 && o < JSON.parse(v.opts).length)) return res.status(400).json({ error: "없는 선택지예요." });
  const cur = db.prepare("SELECT opt FROM team_vt_pick WHERE vid=? AND uid=?").get(v.id, req.user.id);
  db.prepare("DELETE FROM team_vt_pick WHERE vid=? AND uid=?").run(v.id, req.user.id);
  if (!cur || cur.opt !== o) db.prepare("INSERT INTO team_vt_pick (vid,uid,opt) VALUES (?,?,?)").run(v.id, req.user.id, o);
  res.json({ ok: true });
});

// 일정 / 해야할 일
// 일정 추가 (팀장 · 수정 권한 팀원만)
app.post("/api/teams/:pid/ev", requireMember, (req, res) => {
  if (!req.editor) return deny(res, NEED_EDITOR);
  const b = req.body || {}, t = str(b.t, 100);
  if (!isDate(b.d) || !t) return res.status(400).json({ error: "날짜와 일정 제목을 입력해 주세요." });
  db.prepare("INSERT INTO team_ev (pid,uid,d,title,todo,done,created_at) VALUES (?,?,?,?,?,0,?)").run(req.team.id, req.user.id, b.d, t, b.todo ? 1 : 0, now());
  res.json({ ok: true });
});
// 일정 수정
app.put("/api/teams/:pid/ev/:id", requireMember, (req, res) => {
  if (!req.editor) return deny(res, NEED_EDITOR);
  const b = req.body || {}, t = str(b.t, 100);
  if (!isDate(b.d) || !t) return res.status(400).json({ error: "날짜와 일정 제목을 입력해 주세요." });
  const r = db.prepare("UPDATE team_ev SET d=?, title=?, todo=?, done=CASE WHEN ? THEN done ELSE 0 END WHERE id=? AND pid=?")
    .run(b.d, t, b.todo ? 1 : 0, b.todo ? 1 : 0, +req.params.id, req.team.id);
  res.status(r.changes ? 200 : 404).json(r.changes ? { ok: true } : { error: "없는 일정이에요." });
});
// 해야할 일 완료 체크 켜기/끄기 (팀원 누구나)
app.post("/api/teams/:pid/ev/:id/done", requireMember, (req, res) => {
  const r = db.prepare("UPDATE team_ev SET done=1-done WHERE id=? AND pid=? AND todo=1").run(+req.params.id, req.team.id);
  res.status(r.changes ? 200 : 404).json(r.changes ? { ok: true } : { error: "없는 할 일이에요." });
});

// 시간 조율: 날짜 + 시간(0~23시)을 누를 때마다 내 '가능' 표시를 켜고 끔
app.post("/api/teams/:pid/avail", requireMember, (req, res) => {
  const { d } = req.body || {}, h = +(req.body || {}).h;
  if (!isDate(d) || !Number.isInteger(h) || h < 0 || h > 23) return res.status(400).json({ error: "날짜와 시간이 올바르지 않아요." });
  const del = db.prepare("DELETE FROM team_av WHERE pid=? AND uid=? AND d=? AND h=?").run(req.team.id, req.user.id, d, h);
  if (!del.changes) db.prepare("INSERT INTO team_av (pid,uid,d,h) VALUES (?,?,?,?)").run(req.team.id, req.user.id, d, h);
  res.json({ ok: true });
});

// 삭제: 공지(nt) · 자료(lib) · 투표(vt) · 일정(ev)
app.delete("/api/teams/:pid/:kind/:id", requireMember, (req, res) => {
  const pid = req.team.id, id = +req.params.id, kind = req.params.kind;
  const table = { nt: "team_nt", lib: "team_lib", vt: "team_vt", ev: "team_ev" }[kind];
  if (!table) return res.status(404).json({ error: "알 수 없는 항목이에요." });
  const row = db.prepare(`SELECT * FROM ${table} WHERE id=? AND pid=?`).get(id, pid);
  if (!row) return res.status(404).json({ error: "이미 삭제된 항목이에요." });
  // 권한: 공지(팀장=모두, 권한 팀원=자기 글) · 자료(팀장=모두, 팀원=자기 자료) · 투표/일정(팀장·권한 팀원)
  if (kind === "nt" && !canEditNotice(req, row)) return deny(res, "팀장은 모든 공지를, 권한을 받은 팀원은 자기가 쓴 공지만 삭제할 수 있어요.");
  if (kind === "lib" && !canDelLib(req, row)) return deny(res, "자기가 올린 자료만 삭제할 수 있어요. (팀장은 모두 삭제 가능)");
  if ((kind === "vt" || kind === "ev") && !req.editor) return deny(res, NEED_EDITOR);
  db.prepare(`DELETE FROM ${table} WHERE id=?`).run(id); // 투표를 지우면 투표 선택(team_vt_pick)도 DB가 같이 지움
  if (row.fid) removeFile(row.fid);
  res.json({ ok: true });
});

// ----- 팀장 전용: 수정 권한 주기/회수, 팀에서 내보내기 -----
// teamMember = 팀장인지 확인하고, 대상 팀원을 찾음 (아래 두 API가 같이 씀)
const teamMember = (req, res) => {
  if (!req.lead) { deny(res, "팀장만 할 수 있어요."); return null; }
  const uid = String(req.params.uid);
  if (!inTeam(req.team, uid)) { res.status(404).json({ error: "이 팀의 팀원이 아니에요." }); return null; }
  if (uid === req.team.owner) { res.status(400).json({ error: "팀장 본인에게는 할 수 없어요." }); return null; }
  return { uid };
};
// 수정 권한 주기/회수
app.post("/api/teams/:pid/members/:uid/editor", requireMember, (req, res) => {
  const t = teamMember(req, res); if (!t) return;
  db.prepare("UPDATE team_members SET can_edit=? WHERE pid=? AND uid=?").run((req.body || {}).on ? 1 : 0, req.team.id, t.uid);
  res.json({ ok: true });
});
// 내보내기: 팀원 목록에서 빼고(맡은 직무 · 수정 권한도 같이 없어짐), 팀채팅 접근을 막음 (같은 팀에 다시 지원할 수 없음). 쓴 글과 메시지는 남음
app.post("/api/teams/:pid/members/:uid/kick", requireMember, (req, res) => {
  if (req.team.done_at) return deny(res, "완료된 프로젝트에서는 팀원을 내보낼 수 없어요."); // [마이페이지]
  const t = teamMember(req, res); if (!t) return;
  db.transaction(() => {
    db.prepare("DELETE FROM team_members WHERE pid=? AND uid=?").run(req.team.id, t.uid);
    db.prepare("UPDATE apps SET st='k', updated_at=? WHERE pid=? AND uid=? AND st='a'").run(now(), req.team.id, t.uid);
    db.prepare("DELETE FROM team_av WHERE pid=? AND uid=?").run(req.team.id, t.uid);
    db.prepare("DELETE FROM team_chat_block WHERE pid=? AND uid=?").run(req.team.id, t.uid);
  })();
  notify(t.uid, tn(req.team) + " 팀에서 팀장이 나를 내보냈어요. 이 팀채팅에는 더 이상 들어갈 수 없어요.", "#board"); // [공지·알림]
  res.json({ ok: true });
});

// [마이페이지] 팀장: 프로젝트 완료 → 모집 마감 + 대기·합격 전 지원 취소. 이후 팀원끼리 후기를 남길 수 있음 (되돌릴 수 없음)
app.post("/api/teams/:pid/done", requireMember, (req, res) => {
  const p = req.team;
  if (!req.lead) return deny(res, "팀장만 할 수 있어요.");
  if (p.done_at) return res.status(400).json({ error: "이미 완료된 프로젝트예요." });
  if (p.cnt < 2) return res.status(400).json({ error: "팀원이 있어야 프로젝트를 완료할 수 있어요." });
  db.prepare("UPDATE posts SET done_at=?, status='closed' WHERE id=?").run(now(), p.id);
  const pend = db.prepare("SELECT uid FROM apps WHERE pid=? AND st IN ('w','p')").all(p.id); // [공지·알림] 취소될 지원자
  db.prepare("UPDATE apps SET st='x', updated_at=? WHERE pid=? AND st IN ('w','p')").run(now(), p.id);
  for (const m of memOf(p)) if (m.uid !== p.owner) notify(m.uid, tn(p) + " 프로젝트가 완료됐어요! 함께한 팀원들에게 후기를 남겨 보세요.", "#mypage"); // [공지·알림]
  for (const x of pend) notify(x.uid, tn(p) + " 팀이 프로젝트를 마쳐서 지원이 취소됐어요.", "#board");
  res.json({ ok: true });
});

// ===== [초대] 회원 고유 링크 · 팀 초대 =====
// codeOf(붙여넣은 글자) = 링크 전체(…/#u/a8F3k2Qz)나 코드만 붙여넣어도 8글자 코드를 뽑아냄
const codeOf = v => { const m = String(v || "").trim().match(/(?:#u\/)?([A-Za-z0-9]{8})\/?\s*$/); return m ? m[1] : ""; };
const byCode = code => code ? db.prepare("SELECT * FROM users WHERE link_code=?").get(code) : null;
// linkable(회원) = 링크로 보거나 초대할 수 있는 회원인지 (관리자·정지·차단·탈퇴 회원은 안 됨)
const linkable = u => !!u && u.role !== "admin" && ["active", "dormant"].includes(u.status);
// inviteTeams(나, 상대) = 내가 팀장인 진행 중인 팀 목록 + 그 사람을 초대할 수 있는지 (링크 화면의 '내 팀에 초대'용)
function inviteTeams(me, to) {
  return db.prepare(`${POST_SQL} WHERE p.owner=? AND p.done_at IS NULL ORDER BY p.id DESC`).all(me).map(p => ({
    id: p.id, name: p.name, ctitle: p.ctitle, need: slotsOf(p).filter(s => !s.done).map(s => s.r), full: p.cnt >= p.max, member: inTeam(p, to.id),
    pending: !!db.prepare("SELECT 1 FROM invites WHERE pid=? AND to_uid=? AND status='w'").get(p.id, to.id) }));
}
// 링크로 회원 보기: 로그인 안 했으면 이름만, 로그인했으면 프로필(소속·경력·수상·포폴·별점)까지. 아이디·이메일은 안 보냄
app.get("/api/u/:code", (req, res) => {
  const u = byCode(String(req.params.code));
  if (!linkable(u)) return res.status(404).json({ error: "없거나 지금은 사용할 수 없는 링크예요." });
  const me = viewer(req);
  if (!me) return res.json({ code: u.link_code, name: u.name, login: false });
  const ph = db.prepare("SELECT photo FROM profiles WHERE uid=?").get(u.id);
  res.json({ code: u.link_code, name: u.name, login: true, self: me.id === u.id, photo: !!(ph && ph.photo), ...profOf(u.id),
    rating: ratingOf(u.id), reviews: db.prepare("SELECT COUNT(*) n FROM reviews WHERE to_uid=?").get(u.id).n,
    teams: me.id === u.id ? [] : inviteTeams(me.id, u) });
});
// 링크 화면의 프로필 사진 (로그인한 회원만)
app.get("/api/u/:code/photo", requireUser, (req, res) => {
  const u = byCode(String(req.params.code)), p = linkable(u) && db.prepare("SELECT photo FROM profiles WHERE uid=?").get(u.id);
  if (!p || !p.photo) return res.status(404).json({ error: "사진이 없어요." });
  res.set({ "Content-Type": p.photo.endsWith(".png") ? "image/png" : "image/jpeg", "X-Content-Type-Options": "nosniff", "Cache-Control": "private, no-cache" });
  fs.createReadStream(path.join(UPLOAD_DIR, p.photo)).on("error", () => res.status(404).end()).pipe(res);
});
// 팀장: 초대 보내기 {link 고유 링크(또는 코드), role 맡길 직무, msg 30자 이내 메시지}
app.post("/api/teams/:pid/invites", requireMember, (req, res) => {
  const p = req.team, b = req.body || {};
  if (!req.lead) return deny(res, "팀장만 초대할 수 있어요.");
  if (p.done_at) return res.status(400).json({ error: "완료된 프로젝트에는 초대할 수 없어요." });
  if (p.cnt >= p.max) return res.status(400).json({ error: "정원이 다 찼어요. 모집글 수정에서 최대 인원을 늘린 뒤 초대해 주세요." });
  const to = byCode(codeOf(b.link));
  if (!linkable(to)) return res.status(404).json({ error: "링크를 확인해 주세요. 회원의 고유 링크를 그대로 붙여넣으면 돼요." });
  if (to.id === req.user.id) return res.status(400).json({ error: "나 자신은 초대할 수 없어요." });
  if (inTeam(p, to.id)) return res.status(409).json({ error: "이미 이 팀의 팀원이에요." });
  if (db.prepare("SELECT 1 FROM invites WHERE pid=? AND to_uid=? AND status='w'").get(p.id, to.id))
    return res.status(409).json({ error: "이미 초대를 보내고 답을 기다리는 중이에요." });
  const role = str(b.role, 20), msg = String(b.msg || "").trim();
  if (!needOf(p).includes(role)) return res.status(400).json({ error: "맡길 직무를 골라 주세요." });
  if (!openRole(p, role)) return res.status(400).json({ error: `${role} 직무는 '다 구함'으로 체크돼 있어요. 모집글 수정에서 체크를 풀거나 다른 직무를 골라 주세요.` }); // [모집 직무]
  if ([...msg].length > 30) return res.status(400).json({ error: "메시지는 30자 이내로 적어 주세요." });
  db.prepare("INSERT INTO invites (pid,from_uid,to_uid,role,msg,status,created_at,updated_at) VALUES (?,?,?,?,?, 'w',?,?)")
    .run(p.id, req.user.id, to.id, role, msg, now(), now());
  notify(to.id, `${tn(p)} 팀장 ${req.user.name}님이 ${role} 자리로 팀에 초대했어요${msg ? `: "${msg}"` : "."} 🔔 알림 창 맨 위에서 수락하거나 거절할 수 있어요.`, "#mypage"); // [공지·알림]
  res.json({ ok: true, name: to.name });
});
// 팀장: 이 팀이 보낸 초대 (대기 중 + 최근 처리된 10개)
app.get("/api/teams/:pid/invites", requireMember, (req, res) => {
  if (!req.lead) return deny(res, "팀장만 볼 수 있어요.");
  const out = i => ({ id: i.id, name: i.uname || GONE, role: i.role, msg: i.msg, st: i.status, at: i.updated_at });
  const q = "SELECT i.*, u.name uname FROM invites i LEFT JOIN users u ON u.id=i.to_uid WHERE i.pid=? AND i.status";
  res.json({ pending: db.prepare(q + "='w' ORDER BY i.id DESC").all(req.team.id).map(out),
    recent: db.prepare(q + "!='w' ORDER BY i.updated_at DESC LIMIT 10").all(req.team.id).map(out) });
});
// 팀장: 대기 중인 초대 취소
app.post("/api/teams/:pid/invites/:id/cancel", requireMember, (req, res) => {
  if (!req.lead) return deny(res, "팀장만 취소할 수 있어요.");
  const r = db.prepare("UPDATE invites SET status='c', updated_at=? WHERE id=? AND pid=? AND status='w'").run(now(), +req.params.id, req.team.id);
  if (!r.changes) return res.status(404).json({ error: "이미 처리된 초대예요." });
  res.json({ ok: true });
});
// 내가 받은 초대 (대기 중인 것만). 팀 이름·공모전·보낸 사람·직무·메시지 + 지금 수락할 수 있는지(full/done)
app.get("/api/my/invites", requireUser, (req, res) => {
  res.json(db.prepare(`SELECT i.*, p.name pname, c.t ctitle, p.max, p.done_at, u.name fname,
      (SELECT COUNT(*) FROM team_members m WHERE m.pid=p.id) cnt FROM invites i
      JOIN posts p ON p.id=i.pid JOIN contests c ON c.id=p.contest_id JOIN users u ON u.id=i.from_uid WHERE i.to_uid=? AND i.status='w' ORDER BY i.id DESC`).all(req.user.id)
    .map(i => ({ id: i.id, pid: i.pid, team: i.pname, ctitle: i.ctitle, from: i.fname, role: i.role, msg: i.msg, at: i.created_at,
      full: i.cnt >= i.max, done: !!i.done_at })));
});
// 초대 수락: 정원·완료 여부를 다시 확인한 뒤 팀원으로 합류 (팀채팅도 바로 열림)
app.post("/api/invites/:id/accept", requireUser, (req, res) => {
  const me = req.user, i = db.prepare("SELECT * FROM invites WHERE id=?").get(+req.params.id);
  if (!i || i.to_uid !== me.id || i.status !== "w") return res.status(404).json({ error: "이미 처리됐거나 없는 초대예요." });
  const p = findPost(i.pid), bad = msg => { db.prepare("UPDATE invites SET status='x', updated_at=? WHERE id=?").run(now(), i.id); return res.status(400).json({ error: msg }); };
  if (!p || p.done_at) return bad("이 팀은 프로젝트가 끝났거나 없어져서 합류할 수 없어요.");
  if (inTeam(p, me.id)) return bad("이미 이 팀의 팀원이에요.");
  if (p.cnt >= p.max) return bad("팀 정원이 다 차서 합류할 수 없어요.");
  db.transaction(() => {
    addMember(p.id, me.id, [i.role]);
    db.prepare("UPDATE apps SET st='x', updated_at=? WHERE pid=? AND uid=? AND st IN ('w','p','r')").run(now(), p.id, me.id); // 이 팀에 넣어 둔 지원서는 정리
    db.prepare("INSERT INTO apps (pid,uid,role,intro,share_prof,st,via,created_at,updated_at) VALUES (?,?,?, '팀장 초대로 합류', 1, 'a', 'invite', ?, ?)")
      .run(p.id, me.id, i.role, now(), now());
    db.prepare("UPDATE invites SET status='a', updated_at=? WHERE id=?").run(now(), i.id);
    db.prepare("UPDATE invites SET status='x', updated_at=? WHERE pid=? AND to_uid=? AND status='w'").run(now(), p.id, me.id);
  })();
  notify(i.from_uid, `${tn(p)} ${me.name}님이 초대를 수락해 ${i.role} 자리로 팀에 합류했어요.`, "#team"); // [공지·알림]
  res.json({ ok: true, pid: p.id });
});
// 초대 거절
app.post("/api/invites/:id/decline", requireUser, (req, res) => {
  const i = db.prepare("SELECT * FROM invites WHERE id=?").get(+req.params.id);
  if (!i || i.to_uid !== req.user.id || i.status !== "w") return res.status(404).json({ error: "이미 처리됐거나 없는 초대예요." });
  db.prepare("UPDATE invites SET status='d', updated_at=? WHERE id=?").run(now(), i.id);
  notify(i.from_uid, `${req.user.name}님이 ${tn(findPost(i.pid))} 팀 초대를 거절했어요.`, ""); // [공지·알림]
  res.json({ ok: true });
});

// ===== [공모전 관리] 주요공모전 목록 · 관리자 등록 · 회원 등록 요청 =====
// posts = 이 공모전으로 만든 모집글 수 (관리자가 삭제할 때 같이 지워질 개수를 보여 주려고)
const contestOut = c => ({ id: c.id, t: c.t, h: c.h || "", p: c.p || "", d: c.d || "", info: c.info || "", who: c.who || "",
  prize: c.prize || "", sub: c.sub || "", url: c.url || "", roles: arr(c.roles), posts: c.posts || 0 });
// 공모전 목록: 누구나 (화면이 처음에 받아서 C에 넣음)
app.get("/api/contests", (req, res) => res.json(db.prepare("SELECT c.*, (SELECT COUNT(*) FROM posts p WHERE p.contest_id=c.id) posts FROM contests c ORDER BY c.id").all().map(contestOut)));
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
app.post("/api/admin/contests", requireAdmin, (req, res) => {
  const { v, error } = readContest(req.body);
  if (error) return res.status(400).json({ error });
  if (db.prepare("SELECT 1 FROM contests WHERE t=?").get(v.t)) return res.status(409).json({ error: "같은 이름의 공모전이 이미 있어요." });
  const id = db.prepare(`INSERT INTO contests (${CT_COLS.join(",")},roles,created_at,updated_at) VALUES (${CT_COLS.map(() => "?").join(",")},?,?,?)`)
    .run(...CT_COLS.map(k => v[k]), JSON.stringify(v.roles), now(), now()).lastInsertRowid;
  const rq = req.body.reqId && db.prepare("SELECT * FROM contest_reqs WHERE id=? AND status='open'").get(+req.body.reqId);
  if (rq) {
    db.prepare("UPDATE contest_reqs SET status='done', contest_id=?, handled_at=? WHERE id=?").run(id, now(), rq.id);
    notify(rq.uid, `요청하신 "${rq.title}" 공모전이 주요공모전에 등록됐어요.`, "#contest/" + id); // [공지·알림]
  }
  res.json({ ok: true, id });
});
// 관리자: 공모전 수정 (모집글은 공모전을 번호로 가리켜서 이름을 바꿔도 연결이 안 끊김)
app.put("/api/admin/contests/:id", requireAdmin, (req, res) => {
  const c = db.prepare("SELECT * FROM contests WHERE id=?").get(+req.params.id);
  if (!c) return res.status(404).json({ error: "없는 공모전이에요." });
  const { v, error } = readContest(req.body);
  if (error) return res.status(400).json({ error });
  if (db.prepare("SELECT 1 FROM contests WHERE t=? AND id!=?").get(v.t, c.id)) return res.status(409).json({ error: "같은 이름의 공모전이 이미 있어요." });
  db.prepare(`UPDATE contests SET ${CT_COLS.map(k => k + "=?").join(",")}, roles=?, updated_at=? WHERE id=?`)
    .run(...CT_COLS.map(k => v[k]), JSON.stringify(v.roles), now(), c.id);
  res.json({ ok: true });
});
// 관리자: 공모전 삭제 → 그 공모전으로 만든 모집글도 같이 삭제 (팀원 · 지원 · 초대 · 팀채팅 · 후기 · 업로드 파일까지)
//   팀장 · 팀원 · 대기 중 지원자 · 초대받은 사람에게 🔔 알림. 지원 기록이 지워져서 마이페이지 지원 현황에서도 사라짐
app.delete("/api/admin/contests/:id", requireAdmin, (req, res) => {
  const c = db.prepare("SELECT * FROM contests WHERE id=?").get(+req.params.id);
  if (!c) return res.status(404).json({ error: "없는 공모전이에요." });
  const posts = db.prepare(POST_SQL + " WHERE p.contest_id=?").all(c.id);
  const told = posts.map(p => ({ p, people: [p.owner, ...postPeople(p)] })); // 지우기 전에 알릴 사람을 모아 둠
  db.transaction(() => { for (const p of posts) deletePost(p); db.prepare("DELETE FROM contests WHERE id=?").run(c.id); })();
  for (const { p, people } of told) for (const uid of people)
    notify(uid, `"${c.t}" 공모전이 주요공모전에서 삭제되어 ${tn(p)} 모집글도 함께 삭제됐어요. ${uid === p.owner ? "팀채팅과 받은 지원도" : "지원 기록과 팀채팅도"} 함께 정리됐어요.`, "#board");
  res.json({ ok: true, posts: posts.length });
});
// 회원: 공모전 등록 요청 {title, url, note(100자)} — 처리 대기 중인 요청은 한 사람당 5개까지
app.post("/api/contest-reqs", requireUser, (req, res) => {
  const b = req.body || {}, title = str(b.title, 100), url = str(b.url, 300), note = str(b.note, 100), me = req.user.id;
  if (!title) return res.status(400).json({ error: "공모전 이름을 적어 주세요." });
  if (!isUrl(url)) return res.status(400).json({ error: "공모전 공고 링크(https://…)를 넣어 주세요." });
  if (db.prepare("SELECT 1 FROM contests WHERE t=?").get(title)) return res.status(409).json({ error: "이미 주요공모전에 있는 공모전이에요." });
  if (db.prepare("SELECT 1 FROM contest_reqs WHERE uid=? AND title=? AND status='open'").get(me, title)) return res.status(409).json({ error: "이미 요청한 공모전이에요. 관리자가 확인 중이에요." });
  if (db.prepare("SELECT COUNT(*) n FROM contest_reqs WHERE uid=? AND status='open'").get(me).n >= 5) return res.status(429).json({ error: "처리를 기다리는 요청이 5개 있어요. 처리된 뒤에 다시 요청해 주세요." });
  db.prepare("INSERT INTO contest_reqs (uid,title,url,note,created_at) VALUES (?,?,?,?,?)").run(me, title, url, note, now());
  res.json({ ok: true });
});
// 회원: 내가 보낸 요청 최근 10개
app.get("/api/my/contest-reqs", requireUser, (req, res) => res.json(db.prepare("SELECT id,title,url,status,admin_note,contest_id,created_at FROM contest_reqs WHERE uid=? ORDER BY id DESC LIMIT 10").all(req.user.id)));
// 관리자: 등록 요청 목록 (접수 먼저)
app.get("/api/admin/contest-reqs", requireAdmin, (req, res) => res.json(db.prepare(`SELECT r.*, IFNULL(u.name, ?) uname FROM contest_reqs r
  LEFT JOIN users u ON u.id=r.uid ORDER BY CASE r.status WHEN 'open' THEN 0 ELSE 1 END, r.id DESC LIMIT 100`).all(GONE)));
// 관리자: 등록 요청 반려 {note 사유 (요청한 회원에게 보임)}
app.post("/api/admin/contest-reqs/:id/reject", requireAdmin, (req, res) => {
  const rq = db.prepare("SELECT * FROM contest_reqs WHERE id=? AND status='open'").get(+req.params.id), note = str((req.body || {}).note, 100);
  if (!rq) return res.status(404).json({ error: "이미 처리된 요청이에요." });
  db.prepare("UPDATE contest_reqs SET status='rejected', admin_note=?, handled_at=? WHERE id=?").run(note || null, now(), rq.id);
  notify(rq.uid, `요청하신 "${rq.title}" 공모전 등록 요청이 반려됐어요.${note ? " (사유: " + note + ")" : ""}`, ""); // [공지·알림]
  res.json({ ok: true });
});

// ===== [대시보드] 마이페이지 대시보드 데이터 =====
// roles 내가 팀원이었던(진행 중 + 완료) 팀에서 맡은 직무별 팀 수 · apps 지원 결과 · upcoming 앞으로 14일 동안의 할 일·일정·공모전 마감
app.get("/api/me/dashboard", requireUser, (req, res) => {
  const me = req.user.id, today = ymd(now()), until = ymd(daysLater(14));
  const mine = db.prepare(`${POST_SQL} WHERE EXISTS (SELECT 1 FROM team_members m WHERE m.pid=p.id AND m.uid=?)`).all(me);
  // 모집 직무로 맡은 직무만 셈 (member_roles 표. 팀장은 직무가 없어서 자동으로 빠짐). 한 팀에서 직무 2개면 둘 다 1씩
  const roles = {};
  for (const r of db.prepare("SELECT r.role FROM member_roles r JOIN team_members m ON m.id=r.mid WHERE m.uid=?").all(me)) roles[r.role] = (roles[r.role] || 0) + 1;
  const ap = db.prepare("SELECT st, via FROM apps WHERE uid=?").all(me), sent = ap.filter(a => a.via !== "invite");
  const apps = { total: sent.length, wait: 0, acc: 0, rej: 0, cancel: 0, invited: ap.length - sent.length };
  for (const a of sent) {
    if (a.st === "w") apps.wait++;
    else if (["p", "a", "k"].includes(a.st)) apps.acc++;
    else if (["r", "rc"].includes(a.st)) apps.rej++;
    else apps.cancel++;
  }
  apps.rate = apps.acc + apps.rej ? Math.round(apps.acc / (apps.acc + apps.rej) * 100) : null; // 결과가 나온 지원 중 합격 비율 (없으면 null)
  const upcoming = [];
  for (const p of mine.filter(p => !p.done_at)) {
    for (const e of db.prepare("SELECT * FROM team_ev WHERE pid=? AND d>=? AND d<=? AND NOT (todo=1 AND done=1)").all(p.id, today, until))
      upcoming.push({ d: e.d, t: e.title, team: p.name, pid: p.id, k: e.todo ? "todo" : "ev" });
    if (p.cdeadline >= today && p.cdeadline <= until) upcoming.push({ d: p.cdeadline, t: p.ctitle + " 마감", team: p.name, pid: p.id, cid: p.contest_id, k: "deadline" });
  }
  upcoming.sort((a, b) => a.d < b.d ? -1 : a.d > b.d ? 1 : 0);
  res.json({ roles: Object.entries(roles).map(([r, n]) => ({ r, n })).sort((a, b) => b.n - a.n),
    teams: mine.length, done: mine.filter(p => p.done_at).length, apps, upcoming: upcoming.slice(0, 12), today });
});

// ===== 관리자: 회원 =====
const setChat =(uid, st, reason = null) => db.prepare("UPDATE users SET chat_status=?, chat_reason=? WHERE id=?").run(st, st === "ok" ? null : reason, uid);
// 목록 + 검색 (q: ID·이름·이메일 일부, status: 상태)
app.get("/api/admin/users", requireAdmin, (req, res) => {
  sweep();
  const q = `%${String(req.query.q || "").trim()}%`, st = String(req.query.status || "");
  const rows = db.prepare(`SELECT id,name,email,role,status,reason,until,last_login,created_at,withdrawn_at,
    IFNULL(chat_status,'ok') chat_status, chat_reason,
    (SELECT COUNT(*) FROM team_chat_block b WHERE b.uid=users.id) team_blocks FROM users
    WHERE (id LIKE ? OR name LIKE ? OR email LIKE ?) ${st ? "AND status=?" : ""} ORDER BY created_at DESC`)
    .all(...(st ? [q, q, q, st] : [q, q, q]));
  res.json(rows.map(u => ({ ...u, purge_at: u.withdrawn_at && u.status === "withdrawn"
    ? new Date(new Date(u.withdrawn_at).getTime() + PURGE_DAYS * 864e5).toISOString() : null })));
});
app.get("/api/admin/policy", requireAdmin, (req, res) => res.json({ DORMANT_DAYS, PURGE_DAYS, SUSPEND_DAYS, REPORT_REASONS }));
// 계정 상태 바꾸기
app.post("/api/admin/users/:id/action", requireAdmin, (req, res) => {
  const t = findUser(req.params.id), { action, days, reason } = req.body || {};
  const why = String(reason || "").trim();
  if (!t) return res.status(404).json({ error: "없는 회원이에요." });
  if (t.role === "admin") return res.status(403).json({ error: "관리자 계정의 상태는 바꿀 수 없어요." });
  const set = (status, r = null, until = null) => db.prepare("UPDATE users SET status=?, reason=?, until=? WHERE id=?").run(status, r, until, t.id);
  const is = (...s) => s.includes(t.status);
  switch (action) {
    case "suspend":
      if (!is("active", "suspended", "dormant")) return res.status(400).json({ error: "이 상태에서는 일시 정지할 수 없어요." });
      if (!SUSPEND_DAYS.includes(+days)) return res.status(400).json({ error: "정지 기간을 골라 주세요." });
      if (!why) return res.status(400).json({ error: "정지 사유를 입력해 주세요." });
      set("suspended", why, daysLater(+days)); break;
    case "ban":
      if (!is("active", "suspended", "dormant")) return res.status(400).json({ error: "이 상태에서는 영구 차단할 수 없어요." });
      if (!why) return res.status(400).json({ error: "차단 사유를 입력해 주세요." });
      set("banned", why); break;
    case "activate": // 정지·차단·휴면 해제
      if (!is("suspended", "banned", "dormant")) return res.status(400).json({ error: "해제할 상태가 아니에요." });
      set("active"); db.prepare("UPDATE users SET last_login=? WHERE id=?").run(now(), t.id); break;
    case "dormant":
      if (!is("active")) return res.status(400).json({ error: "정상 회원만 휴면 처리할 수 있어요." });
      set("dormant", "관리자 휴면 처리"); break;
    case "withdraw": // 강제 탈퇴 (PURGE_DAYS 동안 복구 가능)
      if (is("withdrawn", "purged")) return res.status(400).json({ error: "이미 탈퇴한 회원이에요." });
      if (!why) return res.status(400).json({ error: "탈퇴 사유를 입력해 주세요." });
      withdraw(t.id, "관리자 강제 탈퇴: " + why); break;
    case "restore":
      if (!is("withdrawn")) return res.status(400).json({ error: "복구할 수 있는 탈퇴 회원이 아니에요." });
      db.prepare("UPDATE users SET status='active', reason=NULL, withdrawn_at=NULL, last_login=? WHERE id=?").run(now(), t.id); break;
    case "purge": // 보관 기간을 기다리지 않고 즉시 파기
      if (!is("withdrawn")) return res.status(400).json({ error: "탈퇴한 회원만 파기할 수 있어요." });
      purgeUser(t.id); break;
    case "chatRestore": // 전체 채팅 박탈 해제 (팀별 신고 제한은 각 신고에서 따로 처리)
      setChat(t.id, "ok"); break;
    case "chatBan": // 모든 팀채팅에서 채팅 박탈
      setChat(t.id, "banned", why || "관리자 결정"); break;
    default: return res.status(400).json({ error: "알 수 없는 작업이에요." });
  }
  // [공지·알림] 회원에게 알림 (정지·차단된 사람은 풀린 뒤 로그인하면 알림함에서 볼 수 있음. 휴면·탈퇴·파기는 알림 없음)
  const msg = { suspend: "관리자가 계정을 " + (+days) + "일 동안 일시 정지했어요. (사유: " + why + ")",
    ban: "관리자가 계정을 영구 차단했어요. (사유: " + why + ")",
    activate: t.status === "dormant" ? "" : "계정 이용 제한이 풀렸어요. 다시 정상적으로 이용할 수 있어요.",
    restore: "탈퇴 처리된 계정이 복구됐어요.",
    chatBan: "관리자가 모든 팀채팅에서 내 채팅 권한을 박탈했어요. (사유: " + (why || "관리자 결정") + ")",
    chatRestore: t.chat_status === "banned" ? "전체 채팅 권한이 복구됐어요. 다시 팀채팅을 할 수 있어요." : "" }[action];
  if (msg) notify(t.id, msg, action.startsWith("chat") ? "#team" : "");
  res.json({ ok: true });
});

// ===== 관리자: 모집글 =====
// appCounts(모집글 번호) = 그 글의 지원 상태별 개수 (대기 몇 명, 참여 몇 명 …)
const appCounts = pid => {
  const c = { w: 0, p: 0, r: 0, a: 0, rc: 0, x: 0 };
  for (const r of db.prepare("SELECT st, COUNT(*) n FROM apps WHERE pid=? GROUP BY st").all(pid)) c[r.st] = r.n;
  return c;
};
// 모집글 목록 + 검색 (블라인드된 글, 탈퇴 회원 글도 다 보임)
app.get("/api/admin/posts", requireAdmin, (req, res) => {
  const q = `%${String(req.query.q || "").trim()}%`;
  const rows = db.prepare(`SELECT * FROM (${POST_SQL}) p WHERE p.name LIKE ? OR p.ctitle LIKE ? OR p.owner LIKE ? OR p.owner_name LIKE ? ORDER BY p.id DESC`).all(q, q, q, q)
    .map(p => ({ ...p, owner_status: findUser(p.owner).status,
      open_reports: db.prepare("SELECT COUNT(*) n FROM reports WHERE ttype='post' AND tid=? AND status='open'").get(String(p.id)).n }));
  res.json(rows.map(p => ({ ...postOut(p, { role: "admin" }), ownerStatus: p.owner_status, openReports: p.open_reports, counts: appCounts(p.id), createdAt: p.created_at })));
});
// 블라인드 켜기/끄기 (켜면 작성자 말고는 안 보임)
app.post("/api/admin/posts/:id/blind", requireAdmin, (req, res) => {
  const p = findPost(+req.params.id), { blind, reason } = req.body || {};
  if (!p) return res.status(404).json({ error: "없는 모집글이에요." });
  const why = String(reason || "").trim();
  if (blind && !why) return res.status(400).json({ error: "블라인드 사유를 입력해 주세요." });
  db.prepare("UPDATE posts SET blinded=?, blind_reason=? WHERE id=?").run(blind ? 1 : 0, blind ? why : null, p.id);
  if (!!blind !== !!p.blinded) notify(p.owner, blind ? "관리자가 " + tn(p) + " 모집글을 블라인드했어요. 게시판에서 숨겨지고 새 지원을 받을 수 없어요. (사유: " + why + ")"
    : "관리자가 " + tn(p) + " 모집글의 블라인드를 풀었어요.", "#post/" + p.id); // [공지·알림]
  res.json({ ok: true });
});
// 모집 상태 강제로 바꾸기 (open 모집 중 / closed 마감)
app.post("/api/admin/posts/:id/status", requireAdmin, (req, res) => {
  const p = findPost(+req.params.id), st = (req.body || {}).status;
  if (!p) return res.status(404).json({ error: "없는 모집글이에요." });
  if (!["open", "closed"].includes(st)) return res.status(400).json({ error: "모집 상태가 올바르지 않아요." });
  db.prepare("UPDATE posts SET status=? WHERE id=?").run(st, p.id);
  if (st !== p.status) notify(p.owner, "관리자가 " + tn(p) + " 모집글을 " + (st === "closed" ? "모집 마감" : "모집 중") + "으로 바꿨어요.", "#post/" + p.id); // [공지·알림]
  res.json({ ok: true });
});

// ===== 관리자: 매칭 현황 =====
app.get("/api/admin/matching", requireAdmin, (req, res) => {
  const posts = db.prepare(POST_SQL + " ORDER BY p.id DESC").all();
  const tot = { w: 0, p: 0, r: 0, a: 0, rc: 0, x: 0 };
  for (const r of db.prepare("SELECT st, COUNT(*) n FROM apps GROUP BY st").all()) tot[r.st] = r.n;
  const rows = posts.map(p => ({ id: p.id, name: p.name, ctitle: p.ctitle, ownerName: p.owner_name, mem: p.cnt, max: p.max, full: p.cnt >= p.max,
    status: p.status, blinded: !!p.blinded, counts: appCounts(p.id) }));
  const recent = db.prepare(`SELECT a.id, u.name uname, a.role, a.st, a.updated_at, p.name pname FROM apps a
    JOIN users u ON u.id=a.uid JOIN posts p ON p.id=a.pid ORDER BY a.updated_at DESC LIMIT 20`).all();
  const decided = tot.a + tot.p + tot.r + tot.rc + tot.x;
  res.json({
    summary: { posts: posts.length, open: rows.filter(r => r.status === "open" && !r.full).length,
      closed: rows.filter(r => r.status === "closed" || r.full).length, blinded: rows.filter(r => r.blinded).length,
      apps: tot, acceptRate: decided ? Math.round((tot.a + tot.p + tot.x) / decided * 100) : 0 },
    rows, recent,
  });
});

// ===== 관리자: 신고 =====
// 채팅 신고 대상: 신고 당시 메시지 사본 + 앞뒤 대화(각 5개)를 함께 보여 줌
function msgTarget(r) {
  const s = JSON.parse(r.snap || "{}"), u = s.uid && findUser(s.uid), id = +r.tid;
  const M = "SELECT m.*, u.name uname FROM team_msgs m JOIN users u ON u.id=m.uid";
  const around = db.prepare(`SELECT * FROM (${M} WHERE m.pid=? AND m.id<? ORDER BY m.id DESC LIMIT 5)
    UNION ALL SELECT * FROM (${M} WHERE m.id=?) UNION ALL SELECT * FROM (${M} WHERE m.pid=? AND m.id>? ORDER BY m.id LIMIT 5)`)
    .all(s.pid, id, id, s.pid, id).sort((a, b) => a.id - b.id);
  return { label: `${s.uname || "알 수 없음"} (${s.uid || "-"})`, owner: s.uid, team: s.team, text: s.text, at: s.at,
    status: u ? u.status : null, chat: chatState(s.pid, u), gone: !u,
    context: around.map(m => ({ id: m.id, w: m.uname, t: m.text, at: m.created_at, hit: m.id === id })) };
}
// [채팅 신고] 관리자가 신고를 확인한 뒤 결정 (신고가 일어난 그 팀채팅에만 적용)
//   restore = 문제 없음 (신고 반려, 걸려 있던 제한도 풂) · suspend = days일 동안 채팅 정지 · ban = 영구 박탈 (둘 다 처리 완료)
// 같은 팀에서 같은 회원에 대한 다른 접수 건도 함께 처리
app.post("/api/admin/reports/:id/chat", requireAdmin, (req, res) => {
  const r = db.prepare("SELECT * FROM reports WHERE id=? AND ttype='msg'").get(+req.params.id), { action, note, days } = req.body || {};
  if (!r) return res.status(404).json({ error: "없는 채팅 신고예요." });
  const s = JSON.parse(r.snap || "{}"), u = s.uid && findUser(s.uid);
  if (!u) return res.status(404).json({ error: "신고 대상 회원을 찾을 수 없어요." });
  if (u.role === "admin") return res.status(403).json({ error: "관리자 계정은 바꿀 수 없어요." });
  if (!["restore", "suspend", "ban"].includes(action)) return res.status(400).json({ error: "알 수 없는 작업이에요." });
  if (action === "suspend" && !SUSPEND_DAYS.includes(+days)) return res.status(400).json({ error: "정지 기간을 골라 주세요." });
  if (action !== "restore" && !findPost(s.pid)) return res.status(400).json({ error: "신고가 일어난 팀이 삭제돼서 팀채팅 정지를 걸 수 없어요. '문제 없음(반려)'으로 닫거나, 필요하면 계정을 정지해 주세요." }); // [DB 구조] 없는 팀에는 정지 기록을 못 만듦
  const memo = String(note || "").trim() || (action === "ban" ? "이 팀채팅에서 채팅 권한 영구 박탈" : action === "suspend" ? `이 팀채팅에서 ${+days}일 채팅 정지` : "문제 없음");
  if (action === "ban") db.prepare("INSERT OR REPLACE INTO team_chat_block (pid,uid,status,reason,until,created_at) VALUES (?,?,'banned',?,NULL,?)").run(s.pid, u.id, memo, now());
  else if (action === "suspend") db.prepare("INSERT OR REPLACE INTO team_chat_block (pid,uid,status,reason,until,created_at) VALUES (?,?,'suspended',?,?,?)").run(s.pid, u.id, memo, daysLater(+days), now());
  else db.prepare("DELETE FROM team_chat_block WHERE pid=? AND uid=?").run(s.pid, u.id);
  const open = db.prepare("SELECT id, snap FROM reports WHERE ttype='msg' AND status='open'").all()
    .filter(x => { const y = JSON.parse(x.snap || "{}"); return x.id === r.id || (y.uid === u.id && y.pid === s.pid); });
  const done = action !== "restore";
  for (const x of open) db.prepare("UPDATE reports SET status=?, note=?, handled_at=? WHERE id=?")
    .run(done ? "done" : "rejected", x.id === r.id ? memo : memo + " (같은 팀·같은 회원에 대한 결정으로 함께 처리)", now(), x.id);
  // [공지·알림] 신고된 회원에게는 정지했을 때만 알림 (문제 없음이면 신고 사실 자체를 알리지 않음) · 신고한 회원들에게 결과 알림
  const team = "[" + (s.team || "팀") + "]";
  if (action === "ban") notify(u.id, team + " 팀채팅 신고가 확인되어 이 팀의 채팅 권한이 영구 박탈됐어요. (사유: " + memo + ")", "#team");
  if (action === "suspend") notify(u.id, team + ` 팀채팅 신고가 확인되어 이 팀에서 ${+days}일 동안 채팅이 정지됐어요. (사유: ${memo})`, "#team");
  for (const rep of new Set(open.map(x => db.prepare("SELECT reporter FROM reports WHERE id=?").get(x.id).reporter)))
    notify(rep, "신고하신 채팅 메시지가 " + (done ? "처리 완료" : "반려") + "됐어요.", "");
  res.json({ ok: true, handled: open.length });
});
// 신고 목록 (status로 걸러 보기)
app.get("/api/admin/reports", requireAdmin, (req, res) => {
  const st = String(req.query.status || "");
  const rows = db.prepare(`SELECT * FROM reports ${st ? "WHERE status=?" : ""} ORDER BY CASE status WHEN 'open' THEN 0 ELSE 1 END, id DESC`).all(...(st ? [st] : []));
  res.json(rows.map(r => {
    let target;
    if (r.ttype === "post") { const p = findPost(+r.tid); target = p ? { label: `${p.name} (${p.ctitle})`, owner: p.owner, ownerName: p.owner_name, blinded: !!p.blinded, status: p.status } : { label: "삭제된 모집글", gone: true }; }
    else if (r.ttype === "msg") target = msgTarget(r);
    else { const u = findUser(r.tid); target = u ? { label: `${u.name} (${u.id})`, status: u.status, chat: (u.chat_status || "ok") === "banned" ? "global" : "ok" } : { label: "없는 회원", gone: true }; }
    const rep = findUser(r.reporter);
    return { ...r, target, reporterName: rep ? rep.name : r.reporter };
  }));
});
// 신고 상태 바꾸기 (접수 / 처리 완료 / 반려) + 처리 메모
app.post("/api/admin/reports/:id", requireAdmin, (req, res) => {
  const r = db.prepare("SELECT * FROM reports WHERE id=?").get(+req.params.id), { status, note } = req.body || {};
  if (!r) return res.status(404).json({ error: "없는 신고예요." });
  if (!["open", "done", "rejected"].includes(status)) return res.status(400).json({ error: "처리 상태가 올바르지 않아요." });
  db.prepare("UPDATE reports SET status=?, note=?, handled_at=? WHERE id=?")
    .run(status, String(note || "").trim() || null, status === "open" ? null : now(), r.id);
  if (status !== r.status && status !== "open")
    notify(r.reporter, "신고하신 " + ({ post: "모집글", user: "회원", msg: "채팅" }[r.ttype] || "") + " 신고가 " + (status === "done" ? "처리 완료" : "반려") + "됐어요.", ""); // [공지·알림]
  res.json({ ok: true });
});

// 포트: 환경변수 PORT가 있으면 그 값, 없으면 3000
const PORT = +process.env.PORT || 3000;
app.listen(PORT, () => console.log(`서버가 켜졌어요: http://localhost:${PORT}/`));
