// ===== API: 회원가입 · 로그인 · 로그아웃 · 탈퇴 =====
// 설명: docs/account.md · docs/server.md
const express = require("express");
const bcrypt = require("bcrypt");
const { ID_RE, PW_MIN, PW_MAX, pwOk, isEmail, emailTaken } = require("../lib/account-rules");
const { PURGE_DAYS } = require("../lib/config");
const { sendMail, welcomeMail } = require("../lib/mail");
const { notify } = require("../lib/notify");
const { newCode, findUser, pub, sweep, withdraw } = require("../lib/users");
const { now, fmt, str } = require("../lib/util");
const { adminBlocked, viewer, requireUser } = require("../middleware/auth");
const { db } = require("../db");
const router = express.Router();

// 회원가입: 입력 검사 → 아이디 · 이메일 중복 확인 → 비밀번호 암호화(bcrypt) → 저장 → 바로 로그인 상태로
router.post("/api/signup", async (req, res) => {
  const b = req.body || {}, id = str(b.id, 40), pw = b.pw, name = str(b.name, 20), email = str(b.email, 100);
  if (!id || !pw || !name || !email) return res.status(400).json({ error: "모든 항목을 입력해 주세요." });
  if (!ID_RE.test(id)) return res.status(400).json({ error: "아이디는 영문 · 숫자 4~16자로 해 주세요." });
  if (!pwOk(pw)) return res.status(400).json({ error: `비밀번호는 ${PW_MIN}~${PW_MAX}자로 해 주세요.` });
  if (!isEmail(email)) return res.status(400).json({ error: "이메일 주소를 확인해 주세요. (예: name@example.com)" });
  if ((await db.prepare("SELECT 1 FROM users WHERE LOWER(id)=LOWER(?)").get(id))) return res.status(409).json({ error: "이미 사용 중인 ID예요." }); // Admin · ADMIN 처럼 대소문자만 다른 아이디도 막음
  if ((await emailTaken(email))) return res.status(409).json({ error: "이미 가입된 이메일이에요." });
  const hash = await bcrypt.hash(pw, 10);
  const code = (await newCode()); // [초대] 고유 링크 코드
  (await db.prepare("INSERT INTO users (id,name,email,hash,role,status,last_login,created_at,link_code) VALUES (?,?,?,?, 'user','active',?,?,?)")
    .run(id, name, email, hash, now(), now(), code));
  req.session.uid = id;
  res.json({ id, name, email, role: "user", code });
  (await notify(id, "행아웃윗미에 오신 걸 환영해요! 🎉 마이페이지에서 프로필을 채우면 팀장이 나를 더 잘 알 수 있어요.", "#mypage")); // [메일] 🔔 환영 알림
  sendMail(email, ...welcomeMail(name, id)); // [메일] 축하 메일 (기다리지 않음 → 메일이 느려도 가입은 바로 끝남)
});
// 로그인: 비밀번호 확인 → 정지·차단·탈퇴 상태 확인 (휴면이면 풀어 줌) → 세션에 아이디 저장
router.post("/api/login", async (req, res) => {
  const { id, pw } = req.body;
  (await sweep());
  const u = (await findUser(id));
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
  (await db.prepare("UPDATE users SET status='active', reason=NULL, last_login=? WHERE id=?").run(now(), u.id));
  req.session.regenerate(err => {
    if (err) return res.status(500).json({ error: "로그인 처리 중 문제가 생겼어요." });
    req.session.uid = u.id;
    res.json({ ...pub(u), wasDormant });
  });
});
// 지금 로그인한 사람 정보 (새로고침해도 로그인이 유지되게 화면이 처음에 부름)
router.get("/api/me", async (req, res) => {
  const u = (await viewer(req));
  if (!u) return res.status(401).json({ error: "로그인이 필요해요." });
  res.json(pub(u));
});
// 로그아웃: 세션 지우기
router.post("/api/logout", async (req, res) => req.session.destroy(() => res.json({ ok: true })));
// 본인 탈퇴: 바로 지우지 않고 탈퇴 상태로 바꿈 (PURGE_DAYS 뒤 자동 파기)
router.delete("/api/me", requireUser, async (req, res) => {
  const u = req.user;
  if (u.role === "admin") return res.status(403).json({ error: "관리자 계정은 탈퇴할 수 없어요." });
  const { pw } = req.body || {};
  if (!pw || !(await bcrypt.compare(pw, u.hash)))
    return res.status(401).json({ error: "비밀번호가 틀렸어요." });
  (await withdraw(u.id, "본인 탈퇴"));
  req.session.destroy(() => res.json({ ok: true }));
});

module.exports = router;
