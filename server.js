// ===== 행아웃윗미 서버 (Node.js + Express) =====
// npm start로 켜면 (먼저 npm run build로 React 화면을 client/dist에 묶은 뒤) http://localhost:3000 에서 화면 파일을 보내 주고,
// 화면이 부르는 /api/... 주소에 답함. 데이터는 전부 XAMPP의 MariaDB(MySQL)에 저장됨 (서버를 켜기 전에 MySQL Start).
//
// 폴더 구성 (설명: docs/server.md)
//   server.js  이 파일. 설정을 불러오고, 웹 서버를 만들고, api/ 파일들을 연결한 뒤 서버를 켬
//   lib/       여러 API가 같이 쓰는 코드 (설정 · 도우미 · 메일 · DB 도우미 · 시작 작업)
//   middleware/ 요청이 API에 닿기 전에 거치는 문지기 (세션 · 로그인 확인 · 파일 받기 · 화면 파일 공개)
//   api/       기능별 API (/api/... 주소). 파일 하나 = 기능 하나
//   db/        DB 접속 · 표 정의(schema) · 공모전 목록(seed)
//   nginx/     (선택) Node 앞에 두는 Nginx 설정 (docs/nginx.md)
//   client/    화면 (React + Vite). client/src = 코드, client/dist = npm run build 결과 (docs/react.md)
//
// 읽는 법 (api/*.js): router.get("/api/주소", ...) = 데이터 달라는 요청 (불러오기)
//          router.post / router.put = 새로 만들기 / 고치기,  router.delete = 지우기
//          requireUser = 로그인한 사람만, requireMember = 그 팀 팀원만, requireAdmin = 관리자만
//          req.body = 화면이 보낸 내용, req.params.id = 주소 안의 :id 자리, res.json(...) = 화면에 돌려주는 답
//          res.status(400).json({ error: "..." }) = 실패. 이 error 글자가 화면 토스트에 그대로 뜸
//
// 쓰는 라이브러리: express 웹 서버 · express-session 로그인 유지 · bcrypt 비밀번호 암호화 · mysql2 DB(MariaDB) · nodemailer 메일
const express = require("express");

// 불러오는 순서가 중요: 설정(.env) → 메일 → DB
require("./lib/config");   // .env 읽기 · 업로드 폴더 만들기
require("./lib/mail");     // [메일] 켜짐/꺼짐 표시
const { init } = require("./db");                 // DB(MariaDB) 접속 · 표 만들기 · 공모전 목록 추가
const { startup } = require("./lib/startup");     // 관리자 유무 안내 · 계정 상태 정리 (1시간마다)
const { createSessionMiddleware } = require("./middleware/session");

// DB는 따로 켜진 프로그램(MariaDB)이라 접속을 기다린 뒤에 서버를 켬
async function main() {
  await init();
  await startup();

  // ===== 웹 서버 만들기 =====
  // 모든 요청이 위에서부터 차례로 거치는 미들웨어 (순서 중요)
  const app = express();
  app.use(express.json());                          // 화면이 보낸 JSON을 req.body로 읽게 해 줌
  app.use(await createSessionMiddleware());         // 로그인 상태를 쿠키로 기억 (middleware/session.js)
  app.use(require("./middleware/public"));          // 화면 파일(React 빌드 결과 client/dist · logo)만 공개 (middleware/public.js)

  // ===== API 연결 =====
  // 기능별 파일(api/ 폴더, 파일 하나 = 기능 하나)의 주소들을 이 서버에 붙임
  // 회원 · 내 계정
  app.use(require("./api/auth"));
  app.use(require("./api/account"));
  app.use(require("./api/find-account"));
  app.use(require("./api/profile"));
  app.use(require("./api/photo"));
  // 모집글 · 지원 · 후기
  app.use(require("./api/posts"));
  app.use(require("./api/favs"));
  app.use(require("./api/leader"));
  app.use(require("./api/apps"));
  app.use(require("./api/reviews"));
  app.use(require("./api/reports"));
  // 공지 · 알림 · 초대 · 공모전 · 대시보드
  app.use(require("./api/notices"));
  app.use(require("./api/notis"));
  app.use(require("./api/links"));
  app.use(require("./api/invites"));
  app.use(require("./api/contests"));
  app.use(require("./api/contest-reqs"));
  app.use(require("./api/dashboard"));
  // 팀채팅 (api/team/)
  app.use(require("./api/team/room"));
  app.use(require("./api/team/files"));
  app.use(require("./api/team/notice"));
  app.use(require("./api/team/chat"));
  app.use(require("./api/team/library"));
  app.use(require("./api/team/votes"));
  app.use(require("./api/team/schedule"));
  app.use(require("./api/team/remove"));
  app.use(require("./api/team/members"));
  // 관리자 (api/admin/)
  app.use(require("./api/admin/users"));
  app.use(require("./api/admin/posts"));
  app.use(require("./api/admin/matching"));
  app.use(require("./api/admin/reports"));
  app.use(require("./middleware/error").errorHandler); // 처리 못 한 오류는 마지막에 여기서 JSON으로 알려 줌 (middleware/error.js)

  // 포트: 환경변수 PORT가 있으면 그 값, 없으면 3000
  // 주소: 127.0.0.1 = 이 PC 안에서 온 접속만 받음. 같은 와이파이의 다른 사람이 http://내PC주소:3000 으로
  //   (암호화 없이) 직접 들어오지 못하게 막음. 밖에서는 Nginx · Cloudflare 터널(HTTPS)로만 들어옴
  const PORT = +process.env.PORT || 3000, HOST = process.env.HOST || "127.0.0.1";
  app.listen(PORT, HOST, () => console.log(`서버가 켜졌어요: http://localhost:${PORT}/ ${HOST === "127.0.0.1" ? "(이 PC에서만 접속 가능)" : "(받는 주소 " + HOST + ")"}`));
}

main().catch(e => {
  console.error("[서버] 켜지 못했어요:", e.message);
  process.exit(1);
});
