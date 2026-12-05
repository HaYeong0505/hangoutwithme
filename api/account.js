// ===== API: [내 계정] 내 정보 수정 · 비밀번호 변경 =====
// 마이페이지 개인 프로필, 화면은 client/src/features/account.jsx. 둘 다 지금 비밀번호를 다시 확인함. 아이디는 바꿀 수 없음
const express = require("express");
const bcrypt = require("bcrypt");
const { PW_MIN, PW_MAX, pwOk, isEmail, emailTaken } = require("../lib/account-rules");
const { notify } = require("../lib/notify");
const { findUser, pub } = require("../lib/users");
const { str } = require("../lib/util");
const { requireUser } = require("../middleware/auth");
const { db } = require("../db");
const router = express.Router();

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

module.exports = router;
