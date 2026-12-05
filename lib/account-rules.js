// ===== [가입 검사] 아이디 · 비밀번호 · 이메일 규칙 =====
// 회원가입(api/auth.js) · 내 정보 수정 · 비밀번호 변경(api/account.js) · 비밀번호 찾기(api/find-account.js)가 같이 씀
// 화면 쪽 client/src/features/account.jsx의 규칙과 같게 맞추기
const { db } = require("../db");

// [가입 검사] 회원가입 · 내 정보 수정 · 비밀번호 변경이 같이 쓰는 규칙 (화면 쪽 client/src/features/account.jsx의 규칙과 같게)
const ID_RE = /^[A-Za-z0-9]{4,16}$/; // 아이디: 영문 · 숫자 4~16자
const PW_MIN = 6, PW_MAX = 12; // 비밀번호 6~12자 (account.js의 PW_MIN · PW_MAX와 같게)
const pwOk = pw => typeof pw === "string" && pw.length >= PW_MIN && pw.length <= PW_MAX;
const isEmail = v => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
// emailTaken(이메일, 내 아이디) = 다른 회원이 이미 쓰는 이메일인지 (대소문자 무시, 개인정보가 파기된 회원은 빼고)
const emailTaken = async (email, me = "") => !!(await db.prepare("SELECT 1 FROM users WHERE LOWER(email)=LOWER(?) AND id<>? AND status<>'purged'").get(email, me));

module.exports = { ID_RE, PW_MIN, PW_MAX, pwOk, isEmail, emailTaken };
