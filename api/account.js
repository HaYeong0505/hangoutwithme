// ===== API: 회원 =====
// 가입 · 로그인 · 로그아웃 · 탈퇴 · 내 정보 수정 · 비밀번호 변경 · 아이디/비밀번호 찾기
// 설명: docs/account.md
const express = require("express");
const bcrypt = require("bcrypt");
const crypto = require("crypto");
const { PURGE_DAYS } = require("../lib/config");
const { now, fmt, str } = require("../lib/util");
const { mailer, sendMail, escHtml, welcomeMail } = require("../lib/mail");
const { db, newCode, findUser, pub, sweep, withdraw, notify } = require("../lib/data");
const { adminBlocked, viewer, requireUser } = require("../middleware/auth");
const router = express.Router();

// ===== 회원 =====
// [가입 검사] 회원가입 · 내 정보 수정 · 비밀번호 변경이 같이 쓰는 규칙 (화면 쪽 js/account.js의 규칙과 같게)
const ID_RE = /^[A-Za-z0-9]{4,16}$/; // 아이디: 영문 · 숫자 4~16자
const PW_MIN = 6, PW_MAX = 12; // 비밀번호 6~12자 (account.js의 PW_MIN · PW_MAX와 같게)
const pwOk = pw => typeof pw === "string" && pw.length >= PW_MIN && pw.length <= PW_MAX;
const isEmail = v => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
// emailTaken(이메일, 내 아이디) = 다른 회원이 이미 쓰는 이메일인지 (대소문자 무시, 개인정보가 파기된 회원은 빼고)
const emailTaken = async (email, me = "") => !!(await db.prepare("SELECT 1 FROM users WHERE LOWER(email)=LOWER(?) AND id<>? AND status<>'purged'").get(email, me));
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

// ===== [내 계정] 내 정보 수정 · 비밀번호 변경 (마이페이지 개인 프로필, js/account.js) =====
// 둘 다 지금 비밀번호를 다시 확인함. 아이디는 바꿀 수 없음
// PW_MIN · PW_MAX · pwOk · isEmail · emailTaken은 위 [가입 검사]에 있음
// 내 정보 수정 {name(20자), email(100자), pw} → 바뀐 내 정보
router.put("/api/me/info", requireUser, async (req, res) => {
  const { pw } = req.body || {}, name = str((req.body || {}).name, 20), email = str((req.body || {}).email, 100);
  if (!name) return res.status(400).json({ error: "이름을 입력해 주세요." });
  if (!isEmail(email)) return res.status(400).json({ error: "이메일 주소를 확인해 주세요. (예: name@example.com)" });
  if (!pw || !(await bcrypt.compare(String(pw), req.user.hash))) return res.status(401).json({ error: "지금 비밀번호가 틀렸어요." });
  if (email.toLowerCase() !== String(req.user.email || "").toLowerCase() && (await emailTaken(email, req.user.id))) return res.status(409).json({ error: "다른 회원이 이미 쓰는 이메일이에요." }); // [가입 검사] 이메일을 바꿀 때만 확인
  (await db.prepare("UPDATE users SET name=?, email=? WHERE id=?").run(name, email, req.user.id));
  res.json(pub((await findUser(req.user.id))));
});
// 비밀번호 변경 {cur, pw} → 다른 기기의 로그인(세션)은 끊고, 지금 쓰는 기기는 그대로 + 🔔 알림
router.post("/api/me/pw", requireUser, async (req, res) => {
  const { cur, pw } = req.body || {};
  if (!cur || !(await bcrypt.compare(String(cur), req.user.hash))) return res.status(401).json({ error: "지금 비밀번호가 틀렸어요." });
  if (!pwOk(pw)) return res.status(400).json({ error: `새 비밀번호는 ${PW_MIN}~${PW_MAX}자로 해 주세요.` }); // [가입 검사] 가입할 때와 같은 규칙
  if (pw === cur) return res.status(400).json({ error: "지금과 다른 비밀번호로 해 주세요." });
  (await db.prepare("UPDATE users SET hash=? WHERE id=?").run(await bcrypt.hash(pw, 10), req.user.id));
  (await db.prepare("DELETE FROM sessions WHERE sid<>? AND JSON_VALUE(sess,'$.uid')=?").run(req.sessionID, req.user.id));
  (await notify(req.user.id, "비밀번호가 바뀌었어요. 내가 바꾼 게 아니라면 바로 관리자에게 알려 주세요.", ""));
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
router.post("/api/find-id", async (req, res) => {
  if (!mailer) return mailOff(res);
  const email = str((req.body || {}).email, 100);
  if (!isEmail(email)) return res.status(400).json({ error: "이메일 주소를 확인해 주세요. (예: name@example.com)" });
  if (tooSoon("id|" + email.toLowerCase())) return slowDown(res);
  const us = (await db.prepare("SELECT * FROM users WHERE LOWER(email)=LOWER(?)").all(email)).filter(findable);
  if (us.length) sendMail(us[0].email, ...findIdMail(us.map(u => u.id))); // 입력한 글자가 아니라 가입할 때 저장한 주소로. 기다리지 않음 (있든 없든 답이 같은 속도로 가게)
  res.json({ ok: true });
});
// 비밀번호 찾기 ① {id, email} → 둘이 맞으면 6자리 코드를 메일로 (예전 코드는 없어짐)
router.post("/api/pw-reset/request", async (req, res) => {
  if (!mailer) return mailOff(res);
  const b = req.body || {}, id = str(b.id, 40), email = str(b.email, 100);
  if (!id || !isEmail(email)) return res.status(400).json({ error: "아이디와 가입한 이메일을 입력해 주세요." });
  if (tooSoon("pw|" + id.toLowerCase() + "|" + email.toLowerCase())) return slowDown(res); // 이메일을 잘못 쳤으면 바로 다시 할 수 있게 아이디+이메일로
  const u = (await findUser(id));
  if (findable(u) && String(u.email || "").toLowerCase() === email.toLowerCase()) {
    const code = String(crypto.randomInt(0, 1000000)).padStart(6, "0");
    RESETS.set(u.id, { hash: sha(code), exp: Date.now() + RESET_MIN * 60 * 1000, tries: 0 });
    sendMail(u.email, ...resetMail(u.name, code));
  }
  res.json({ ok: true });
});
// 비밀번호 찾기 ② {id, code, pw} → 코드가 맞으면 비밀번호를 바꾸고 모든 기기에서 로그아웃 + 🔔
router.post("/api/pw-reset/confirm", async (req, res) => {
  const b = req.body || {}, id = str(b.id, 40), code = str(b.code, 10), pw = b.pw;
  if (!pwOk(pw)) return res.status(400).json({ error: `새 비밀번호는 ${PW_MIN}~${PW_MAX}자로 해 주세요.` });
  const r = RESETS.get(id), gone = () => res.status(400).json({ error: "인증 코드가 없거나 시간이 지났어요. 코드를 다시 받아 주세요." });
  if (!r || r.exp < Date.now()) { RESETS.delete(id); return gone(); }
  if (!crypto.timingSafeEqual(Buffer.from(sha(code)), Buffer.from(r.hash))) {
    if (++r.tries >= RESET_TRIES) { RESETS.delete(id); return res.status(400).json({ error: `코드를 ${RESET_TRIES}번 틀려서 없앴어요. 코드를 다시 받아 주세요.` }); }
    return res.status(400).json({ error: `인증 코드가 틀렸어요. (${RESET_TRIES - r.tries}번 남음)` });
  }
  RESETS.delete(id); // 한 번 쓴 코드는 없앰
  const u = (await findUser(id));
  if (!findable(u)) return gone(); // 코드를 받은 뒤에 정지 · 탈퇴된 경우
  (await db.prepare("UPDATE users SET hash=? WHERE id=?").run(await bcrypt.hash(pw, 10), u.id));
  (await db.prepare("DELETE FROM sessions WHERE JSON_VALUE(sess,'$.uid')=?").run(u.id)); // 혹시 누가 들어와 있었다면 쫓겨나게
  (await notify(u.id, "비밀번호 찾기로 비밀번호가 바뀌었어요. 내가 한 게 아니라면 바로 관리자에게 알려 주세요.", ""));
  res.json({ ok: true });
});

module.exports = router;
