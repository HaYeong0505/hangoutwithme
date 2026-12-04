// ===== 로그인 세션 =====
// 쿠키 서명 키 + 세션을 data.db의 sessions 표에 저장하는 저장소
const crypto = require("crypto");
const session = require("express-session");
require("./config"); // .env를 먼저 읽음
const { db } = require("./data");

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

module.exports = { SESSION_SECRET, SqliteStore, SESSION_DAYS };
