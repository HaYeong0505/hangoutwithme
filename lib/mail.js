// ===== 메일 =====
// 팀 Gmail로 메일 보내기 (.env의 MAIL_USER · MAIL_PASS). 설명: docs/mail.md
require("./config"); // .env를 먼저 읽음

// ===== [메일] 팀 Gmail로 메일 보내기 =====
// 메일 주소 · 앱 비밀번호는 코드에 적지 않고 이 폴더의 .env 파일에서 읽음 (.env는 .gitignore라 GitHub에 안 올라감)
//   .env 예시:  MAIL_USER=hangoutwithme.team@gmail.com
//               MAIL_PASS=앱비밀번호16글자
//               MAIL_FROM_NAME=행아웃윗미
// .env가 없거나 nodemailer가 설치 안 돼 있으면 메일만 안 보내고 나머지는 그대로 동작함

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

module.exports = { MAIL_USER, MAIL_FROM, mailer, sendMail, escHtml, welcomeMail };
