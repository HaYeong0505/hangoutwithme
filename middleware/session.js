// ===== [미들웨어] 로그인 세션 =====
// 로그인 상태를 쿠키로 기억하는 미들웨어(createSessionMiddleware). server.js가 app.use로 모든 요청에 붙임
// 쿠키 서명 키 + 세션을 DB의 sessions 표에 저장하는 저장소(DbStore)
const crypto = require("crypto");
const session = require("express-session");
require("../lib/config"); // .env를 먼저 읽음
const { db } = require("../lib/data");

// ===== 세션 비밀 키 =====
// 코드에 적어 두면 GitHub에 그대로 공개되니까, 환경변수 SESSION_SECRET을 쓰거나
// 없으면 처음 실행할 때 무작위로 만들어 DB의 app_settings 표에 보관 (PC마다 다른 키가 생김)
// sessionSecret() = 환경변수 SESSION_SECRET, 없으면 DB의 app_settings에 보관한 값 (처음이면 만들어서 보관)
async function sessionSecret() {
  if (process.env.SESSION_SECRET) return process.env.SESSION_SECRET;
  const row = (await db.prepare("SELECT `value` FROM app_settings WHERE `key`='session_secret'").get());
  if (row) return row.value;
  const v = crypto.randomBytes(32).toString("hex");
  (await db.prepare("INSERT INTO app_settings (`key`, `value`) VALUES ('session_secret', ?)").run(v));
  return v;
}

// ===== 로그인 세션도 DB(sessions 표)에 저장 (서버를 껐다 켜도 로그인이 유지됨) =====
// express-session이 정한 모양(get · set · destroy · touch + 끝나면 cb 부르기)에 맞춘 저장소
class DbStore extends session.Store {
  constructor() {
    super();
    setInterval(() => db.prepare("DELETE FROM sessions WHERE expires<?").run(Date.now()).catch(() => {}), 60 * 60 * 1000).unref(); // 만료된 세션 정리
  }
  get(sid, cb) {
    db.prepare("SELECT sess, expires FROM sessions WHERE sid=?").get(sid)
      .then(r => cb(null, r && r.expires > Date.now() ? JSON.parse(r.sess) : null), cb);
  }
  set(sid, s, cb) {
    const exp = s.cookie && s.cookie.expires ? new Date(s.cookie.expires).getTime() : Date.now() + SESSION_DAYS * 864e5;
    db.prepare("REPLACE INTO sessions (sid, sess, expires) VALUES (?,?,?)").run(sid, JSON.stringify(s), exp)
      .then(() => cb && cb(null), e => cb && cb(e));
  }
  destroy(sid, cb) { db.prepare("DELETE FROM sessions WHERE sid=?").run(sid).then(() => cb && cb(null), e => cb && cb(e)); }
  touch(sid, s, cb) { this.set(sid, s, cb); }
}
const SESSION_DAYS = 7; // 마지막 이용 후 이 기간 동안 로그인 유지

// createSessionMiddleware() = 로그인 상태를 쿠키로 기억하는 미들웨어 (req.session.uid에 로그인한 아이디)
//   비밀 키를 DB에서 읽어야 해서, 서버를 켤 때 DB 준비가 끝난 뒤 server.js가 부름
async function createSessionMiddleware() {
  return session({
    store: new DbStore(),
    secret: await sessionSecret(),
    resave: false,
    saveUninitialized: false,
    rolling: true, // 이용할 때마다 유지 기간이 다시 늘어남
    cookie: { httpOnly: true, sameSite: "lax", maxAge: SESSION_DAYS * 864e5 },
  });
}

module.exports = { createSessionMiddleware, DbStore, SESSION_DAYS };
