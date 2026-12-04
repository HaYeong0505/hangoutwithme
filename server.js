// ===== 행아웃윗미 서버 (Node.js + Express) =====
// npm start로 켜면 http://localhost:3000 에서 화면 파일(index.html, js, css)을 보내 주고,
// 화면이 부르는 /api/... 주소에 답함. 데이터는 전부 이 폴더의 data.db(SQLite)에 저장됨.
//
// 폴더 구성 (설명: docs/server.md)
//   server.js  이 파일. 설정을 불러오고, 웹 서버를 만들고, api/ 파일들을 연결한 뒤 서버를 켬
//   lib/       여러 API가 같이 쓰는 코드 (설정 · 도우미 · 메일 · DB 도우미 · 세션 · 로그인 확인 · 시작 작업)
//   api/       기능별 API (/api/... 주소). 파일 하나 = 기능 하나
//   db/        DB 열기 · 표 정의(schema) · 공모전 목록(seed)
//
// 읽는 법 (api/*.js): router.get("/api/주소", ...) = 데이터 달라는 요청 (불러오기)
//          router.post / router.put = 새로 만들기 / 고치기,  router.delete = 지우기
//          requireUser = 로그인한 사람만, requireMember = 그 팀 팀원만, requireAdmin = 관리자만
//          req.body = 화면이 보낸 내용, req.params.id = 주소 안의 :id 자리, res.json(...) = 화면에 돌려주는 답
//          res.status(400).json({ error: "..." }) = 실패. 이 error 글자가 화면 토스트에 그대로 뜸
//
// 쓰는 라이브러리: express 웹 서버 · express-session 로그인 유지 · bcrypt 비밀번호 암호화 · better-sqlite3 DB · nodemailer 메일
const express = require("express");
const session = require("express-session");

// 불러오는 순서가 중요: 설정(.env) → 메일 → DB → 시작 작업
require("./lib/config");   // .env 읽기 · 업로드 폴더 만들기
require("./lib/mail");     // [메일] 켜짐/꺼짐 표시
require("./lib/data");     // DB 열기 (db/index.js) · 공모전 목록 추가
require("./lib/startup");  // 관리자 계정 자동 생성 · 계정 상태 정리 (1시간마다)
const { SqliteStore, SESSION_SECRET, SESSION_DAYS } = require("./lib/session");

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

// ===== API 연결 =====
// 기능별 파일(api/*.js)의 주소들을 이 서버에 붙임
app.use(require("./api/account"));
app.use(require("./api/posts"));
app.use(require("./api/apps"));
app.use(require("./api/profile"));
app.use(require("./api/reviews"));
app.use(require("./api/notices"));
app.use(require("./api/reports"));
app.use(require("./api/teams"));
app.use(require("./api/invites"));
app.use(require("./api/contests"));
app.use(require("./api/dashboard"));
app.use(require("./api/admin"));

// 포트: 환경변수 PORT가 있으면 그 값, 없으면 3000
const PORT = +process.env.PORT || 3000;
app.listen(PORT, () => console.log(`서버가 켜졌어요: http://localhost:${PORT}/`));
