// ===== [초대] 회원 고유 링크 코드 =====
// 링크 화면(api/links.js) · 팀 초대(api/invites.js)가 같이 씀
const { db } = require("../db");

// codeOf(붙여넣은 글자) = 링크 전체(…/#u/a8F3k2Qz)나 코드만 붙여넣어도 8글자 코드를 뽑아냄
const codeOf = v => { const m = String(v || "").trim().match(/(?:#u\/)?([A-Za-z0-9]{8})\/?\s*$/); return m ? m[1] : ""; };
const byCode = async code => code ? (await db.prepare("SELECT * FROM users WHERE link_code=?").get(code)) : null;
// linkable(회원) = 링크로 보거나 초대할 수 있는 회원인지 (관리자·정지·차단·탈퇴 회원은 안 됨)
const linkable = u => !!u && u.role !== "admin" && ["active", "dormant"].includes(u.status);

module.exports = { codeOf, byCode, linkable };
