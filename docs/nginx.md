# 🌐 Nginx (리버스 프록시)

[← 목차](README.md)

Node 서버 앞에 Nginx를 두는 설정. **없어도 사이트는 그대로 동작함** (Node가 화면 파일도 보낼 수 있어서).

---

## 구조

```
브라우저 / Cloudflare 터널
        │  http://localhost (80번)
        ▼
     Nginx ──┬── /assets/ · /logo.png     → React 빌드 결과(client/dist) · 로고를 바로 보냄
             └── 나머지 (/, /api/…)      → Node 서버 (127.0.0.1:3000)
                                              │
                                              ▼
                                          MariaDB (3306)
```

| 하는 일 | 누가 |
|---|---|
| 화면 파일(React 빌드 결과 `/assets/` js · css, 로고) 보내기 | **Nginx** (Node는 API에 집중) |
| 화면 뼈대 `index.html`(client/dist), API, 업로드, 사진 | Node (`server.js`) |
| 로그인 · 권한 확인 | Node (`middleware/auth.js`) |
| 데이터 저장 | MariaDB |

## 파일

| 파일 | 하는 일 |
|---|---|
| `nginx/nginx.conf.template` | 설정 틀. `{{ROOT}}` 자리에 이 PC의 프로젝트 폴더가 들어감 |
| `nginx/nginx.js` | `npm run nginx:start` · `nginx:stop` · `nginx:reload`. 틀로 `C:\nginx\conf\hangoutwithme.conf`를 만들고 → `nginx -t`로 문법 검사 → 켬 |

- Nginx 위치는 `C:\nginx` (다른 곳이면 `.env`에 `NGINX_DIR=경로`)
- 기록: `C:\nginx\logs\hangoutwithme-access.log`(접속) · `hangoutwithme-error.log`(오류)
- 설정을 바꾸려면 **틀(`nginx.conf.template`)을 고치고** `npm run nginx:reload`

## 켜는 순서

1. XAMPP → **MySQL Start** (Apache는 켜지 않기. 80번을 같이 써서 Nginx가 못 켜짐)
2. `npm start` → Node (3000번)
3. `npm run nginx:start` → Nginx (80번)
4. (시연) `cloudflared tunnel --url http://localhost:80`

끌 때는 반대로: 터널 `Ctrl+C` → `npm run nginx:stop` → Node `Ctrl+C` → MySQL Stop

## 설정에서 중요한 줄

| 설정 | 이유 |
|---|---|
| `listen 127.0.0.1:80` | **이 PC 안에서만** 접속받음. 같은 와이파이의 다른 컴퓨터는 못 들어옴. 밖에서는 터널로만 |
| `client_max_body_size 60m` | Nginx 기본값은 1MB라 그대로 두면 사진(5MB) · 팀 파일(50MB) 업로드가 Nginx에서 먼저 막힘. 크기 검사는 Node가 하고 Nginx는 조금 넉넉하게 |
| `proxy_set_header Host $host` | 주소창 주소를 Node에 그대로 전달 (터널이면 `xxx.trycloudflare.com`) |
| `proxy_set_header X-Forwarded-For …` | 접속한 사람의 IP를 Node에 전달. Node는 이 헤더가 있으면 **밖에서 온 요청**으로 봄 → 관리자 로그인이 막힘 |
| `location /assets/` (root `{{ROOT}}/client/dist`) · `= /logo.png` | 이 두 곳만 Nginx가 직접 보냄. `.env` · `server.js` · `db/` 같은 다른 파일은 Node로 가서 404. `/assets/` 파일 이름에는 내용의 지문(해시)이 붙어서 1년 캐시(`immutable`) |
| `server_tokens off` | 오류 화면에 Nginx 버전을 안 보여 줌 |

## 관리자 로그인

- **Nginx를 거치면 관리자 로그인이 안 됨** (일부러). 관리자는 `http://localhost:3000`으로 Node에 직접 접속
- 이유: Nginx를 거친 요청은 모두 이 PC(127.0.0.1)에서 온 것처럼 보여서, IP만 보면 터널로 들어온 사람도 "이 PC"로 착각할 수 있음. `X-Forwarded-For`가 붙은 요청은 관리자 로그인을 허용하지 않아서 이 착각이 생기지 않음

## 확인한 것 (2026-12-05, React 전환 후 2026-12-06 다시 확인: `/` · `/assets/` · `/logo.png` · `/api/contests` 200, 예전 `/js/main.js` · `/server.js` 404)

- css · js · 로고는 Nginx가 직접 보냄 (응답에 `X-Powered-By: Express`가 없음), `index.html` · API는 Node로 감
- 로그인 유지(쿠키) · 모집글 · 채팅(이모지) · 4MB 사진 · 20MB 팀 파일 업로드 · 다운로드가 Nginx를 거쳐도 동작
- 6MB 사진은 Node의 안내("사진은 5MB까지…"), 70MB는 Nginx가 413으로 막음
- `.env` · `server.js` · `db/` · `lib/` · `middleware/` · `css/../server.js` 같은 주소는 404
- 관리자 로그인: Nginx 경유 · 터널 흉내 요청은 401, `localhost:3000` 직접은 성공
- 같은 와이파이의 다른 주소로 80번 접속 → 연결 안 됨

## 문제가 생기면

| 증상 | 확인 |
|---|---|
| `npm run nginx:start`에서 설정 검사 실패 | 틀(`nginx.conf.template`)을 고쳤다면 문법 확인. 메시지에 줄 번호가 나옴 |
| 80번이 이미 쓰는 중 | XAMPP의 Apache나 다른 프로그램을 끄기 |
| 502 Bad Gateway | Node 서버(`npm start`)가 꺼져 있음 |
| 화면이 옛날 것 | `npm run build`(또는 `npm start`)를 다시 했는지 확인 → 브라우저 새로고침. `index.html`은 `no-cache`라 새 `/assets/` 파일 이름을 바로 받음 |
