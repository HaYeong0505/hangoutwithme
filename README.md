# 행아웃윗미

공모전에 같이 나갈 팀원을 찾고, 팀이 꾸려지면 팀채팅으로 협업하는 학교 프로젝트예요.
화면은 React(Vite로 빌드), Node.js(Express) 서버 하나가 화면 파일과 API를 함께 제공하고, 데이터는 MariaDB(MySQL)에 저장돼요. **Docker로 한 번에 켜거나**(아래 "Docker로 실행하기") XAMPP의 MariaDB로 직접 켤 수 있어요.

!!작업방법은 WIKI에 있어요 읽고 작업해주세요

## Docker로 실행하기 (추천)

Docker Desktop만 있으면 돼요 (XAMPP · Node 필요 없음). DB → 서버 → 웹 순서로 켜지고, DB가 처음 켜질 때 `db/schema/*.sql`로 표를 만들어요. ([docs/docker.md](docs/docker.md))

```powershell
docker compose up --build -d
```

`.env` 없이도 켜져요 (이미지를 처음 받느라 몇 분 걸려요). 공모전 · 관리자 같은 **시드 데이터는 따로** 넣어요 (서버는 데이터를 넣지 않아요):

```powershell
docker compose run --rm seed-contests
```

접속은 <http://localhost> · 관리자는 <http://localhost:3000>. 끄기 `docker compose down`. 관리자 계정 만들기와 설정은 [docs/docker.md](docs/docker.md).

## XAMPP로 직접 실행하기

- [Node.js](https://nodejs.org) 20.12 이상 (설정 파일 `.env`를 읽는 기능이 20.12부터 있어요)
- [XAMPP](https://www.apachefriends.org) (안에 든 MariaDB를 DB로 써요)

1. **XAMPP 제어판에서 MySQL을 Start** 하세요. (Apache는 켜지 않아도 돼요)
2. 프로젝트 폴더에서:

```powershell
npm install
```

```powershell
npm start
```

브라우저에서 <http://localhost:3000> 으로 접속하세요.

`npm start`는 먼저 `npm run build`로 React 화면을 `client/dist`에 묶은 뒤 서버를 켜요. (1초 정도 걸려요)
화면 코드를 고치면서 바로바로 보고 싶으면 서버를 켠 채로 새 터미널에서 `npm run dev` → <http://localhost:5173> (고치면 자동 반영, API는 3000번 서버로 넘어가요)

처음 실행하면 MariaDB에 `hangoutwithme` DB와 표가 자동으로 만들어져요. **공모전 목록은 서버가 넣지 않아요** — 한 번 `npm run seed:contests`로 넣어 주세요(`db/seed.js`의 `CONTESTS`를 넣음. 여러 번 실행해도 안전해요). 업로드 폴더(`uploads/library` 자료 라이브러리 · `uploads/notice` 공지 첨부 · `uploads/profile` 프로필 사진)도 자동으로 생겨요. **관리자 계정은 서버가 만들지 않아요** — 아래 "관리자 계정"에서 한 번 만들어 주세요.
MySQL을 켜지 않고 서버를 켜면 "MySQL을 Start 했는지 확인해 주세요"라고 나오고 꺼져요.

`git pull`로 새 코드를 받은 뒤에는 `npm install`을 한 번 더 해 주세요. (새로 쓰는 라이브러리가 생겼을 수 있어요. 예: DB 연결 `mysql2`, 메일 `nodemailer`)
회원·채팅 같은 다른 사람의 데이터는 GitHub에 올라가지 않으니까 각자 빈 상태에서 시작해요.


## 관리자 계정

서버는 관리자 계정을 **만들지 않아요**(코드에 계정 · 비밀번호를 두지 않으려고). 새 DB를 쓸 때 **한 번** 시드 스크립트([db/seed-admin.js](db/seed-admin.js))로 만들어요.

1. `.env`에 비밀번호를 적어요 (`.env`는 GitHub에 올라가지 않아요). 과제 지시대로 `1`을 쓸 거면 `ADMIN_PW=1`
2. 한 번 실행 (MySQL을 켜 둔 상태에서):

```powershell
npm run seed:admin
```

| 환경변수 | 기본값 | 설명 |
|---|---|---|
| `ADMIN_PW` | (없음, **필수**) | 관리자 비밀번호. 없으면 만들지 않고 멈춰요 |
| `ADMIN_ID` | `admin` | 관리자 아이디 (영문 · 숫자 4~16자) |
| `ADMIN_EMAIL` | `admin@example.com` | 관리자 이메일 |

- 관리자가 이미 있으면 아무것도 안 하고 끝나요. 여러 번 실행해도 안전해요.
- 이미 만들어진 계정의 비밀번호는 이 스크립트로 안 바뀌어요. 바꾸려면 관리자로 로그인해 마이페이지의 "비밀번호 변경"을 쓰세요.
- 관리자가 없는 DB로 서버를 켜면 서버 창에 `[안내]`로 이 방법을 알려 줘요.
- 관리자는 **서버를 켠 PC에서 `http://localhost:3000`으로 접속할 때만** 로그인할 수 있어요. 터널 주소나 다른 PC에서는 로그인되지 않아요.

## 환경변수 (선택)

| 이름 | 기본값 | 설명 |
|---|---|---|
| `PORT` | `3000` | 서버 포트 |
| `HOST` | `127.0.0.1` | 접속받는 주소. 기본은 이 PC에서만 (같은 와이파이에서 직접 접속 막힘). 밖에서는 Nginx · 터널로 |
| `ADMIN_PW` | (없음) | 관리자 계정을 만드는 `npm run seed:admin`이 읽는 비밀번호 (서버는 안 읽어요) |
| `SESSION_SECRET` | 자동 생성 | 로그인 쿠키 서명 키. 없으면 처음 실행할 때 무작위로 만들어 DB(`app_settings` 표)에 보관해요 |
| `DB_HOST` · `DB_PORT` | `127.0.0.1` · `3306` | MariaDB 주소 · 포트 |
| `DB_USER` · `DB_PASSWORD` | `root` · (비어 있음) | MariaDB 접속 계정 (XAMPP 기본값) |
| `DB_NAME` | `hangoutwithme` | DB 이름 (없으면 서버가 만들어요) |

모두 `.env` 파일에 `이름=값`으로 적어도 돼요.

## 메일 보내기 설정 (선택)

회원가입 축하 메일은 팀 Gmail로 보내요. 메일 주소와 **앱 비밀번호**는 코드에 적지 않고, 프로젝트 폴더의 `.env` 파일에 따로 넣어요.

```
MAIL_USER=팀Gmail주소
MAIL_PASS=앱비밀번호16글자
MAIL_FROM_NAME=행아웃윗미
```

- `.env`가 없으면 서버를 켤 때 `[메일] 꺼짐`이 나오고, **메일만 안 보내고 나머지는 그대로** 돼요. 메일을 시연할 컴퓨터에만 있으면 돼요.
- `.env`는 `.gitignore`에 들어 있어서 GitHub에 올라가지 않아요. **저장소가 공개라서 절대 올리면 안 돼요.** 필요한 사람에게만 직접 전달하세요.

## Nginx 앞에 두기 (선택, 시연용 추천)

Node 서버 앞에 [Nginx](https://nginx.org)를 두면 React 빌드 결과(`/assets/` js · css) · 로고는 Nginx가 바로 보내고, 나머지(화면 · API)만 Node로 넘겨요. ([docs/nginx.md](docs/nginx.md))

1. nginx.org에서 **Windows용 Stable** 버전을 받아 `C:\nginx`에 풀기 (`C:\nginx\nginx.exe`가 있어야 해요)
2. XAMPP **MySQL Start** → `npm start` (Node, 3000번)
3. 새 터미널에서:

```powershell
npm run nginx:start
```

이제 <http://localhost> (80번)로 접속하면 Nginx를 거쳐요. 끌 때:

```powershell
npm run nginx:stop
```

- **관리자 로그인은 Nginx를 거치면 막혀요.** 관리자는 <http://localhost:3000> 으로 직접 접속하세요.
- XAMPP의 **Apache는 켜지 마세요.** 둘 다 80번을 써서 Nginx가 안 켜져요.

## 인터넷에 잠깐 공개하기 (발표·시연용)

서버를 켠 상태에서 새 터미널을 열고 실행하세요.

```powershell
winget install Cloudflare.cloudflared
```

Nginx를 켰으면 80번으로 연결하세요.

```powershell
cloudflared tunnel --url http://localhost:80
```

Nginx 없이 쓸 때는 Node로 바로 연결해요.

```powershell
cloudflared tunnel --url http://127.0.0.1:3000
```

출력에 나오는 `https://….trycloudflare.com` 주소를 공유하면 돼요. 터미널을 닫으면 주소가 사라지고, 다시 켤 때마다 주소가 바뀌어요.
**MySQL(3306)은 절대 터널로 열지 마세요.**

## 파일 구성

| 경로 | 내용 |
|---|---|
| `server.js` | 서버 시작: 설정 · 웹 서버 만들기 · API 연결 · 서버 켜기 |
| `lib/` | 서버 공통 코드: 설정 · 도우미 · 메일 · DB 도우미 · 시작 작업 |
| `middleware/` | 미들웨어: 로그인 세션 · 로그인/권한 확인 · 파일 받기 · 화면 파일 공개 · 오류 처리 |
| `api/` | 기능별 API (회원, 모집글, 지원, 프로필, 후기, 공지·알림, 신고, 팀채팅, 초대, 공모전, 대시보드, 관리자) |
| `db/` | MariaDB 접속 · 표 정의(`schema/`) · 공모전 목록(`seed.js`) · 관리자 계정 만들기(`seed-admin.js`) |
| `nginx/` | Nginx 설정 틀(`nginx.conf.template`) · 켜기/끄기(`nginx.js`, `npm run nginx:start`) |
| `client/` | **화면 (React + Vite)** — 설명: [docs/react.md](docs/react.md) |
| `client/index.html` | 화면 뼈대 (`#root` 한 칸. React가 채움) |
| `client/vite.config.js` | Vite 빌드 설정 (`npm run build` → `client/dist`) |
| `client/src/main.jsx` | 시작점: React를 그리고 주소 변경 · Enter 키 · 3초 채팅 갱신 연결 |
| `client/src/App.jsx` | 화면 전체 뼈대: 메뉴 · 본문(주소 → 페이지) · 팝업 창 · 알림 |
| `client/src/store.js` | 화면 상태(S) · 모집글(TM) · 공모전(C) + 다시 그리기 신호(`render`) |
| `client/src/api.js` | 서버 요청(`/api/...`)과 데이터 불러오기 |
| `client/src/act.jsx` | 버튼 동작 (`data-a` 이름 → 할 일) |
| `client/src/pages/` | 페이지: 홈 · 게시판 · 공모전 · 팀채팅 · 마이페이지 · 관리자 |
| `client/src/features/` | 기능: 공지·알림 · 초대 · 공모전 관리 · 대시보드 · 내 계정 · 찜 · 팀장 프로필 · 모집 직무 |
| `client/src/style.css` | 스타일 |
| `logo.png` | 로고 |

GitHub에 올리지 않는 것: `node_modules/`, `client/dist/`(빌드 결과), `.env`, `data.db`(예전 SQLite 파일), `uploads/` (`.gitignore` 참고)

## 데이터 백업과 초기화

- **백업:** phpMyAdmin → `hangoutwithme` → **내보내기**로 `.sql` 파일을 받고, `uploads` 폴더도 함께 복사해 두세요.
  또는 명령으로: `C:\xampp\mysql\bin\mysqldump.exe -u root hangoutwithme > backup.sql`
- **초기화:** 서버를 끄고 phpMyAdmin에서 `hangoutwithme` DB를 지우고 `uploads` 폴더도 지운 뒤 다시 켜세요.
