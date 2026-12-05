# 📚 코드 설명서

행아웃윗미 코드를 **함수 단위**로 설명한 문서. 함수마다 "뭘 하는지 + 동작 예시"가 있음.

> 코드 안의 `//` 주석은 짧은 메모, 이 문서는 자세한 설명.
> **함수를 새로 만들거나 지우면 같은 커밋에서 이 문서도 같이 고치기.** (문구 수정, 버그 수정은 안 고쳐도 됨)

---

## 전체 구조 한눈에

```
브라우저 (화면)                                  서버 (server.js + lib/ + middleware/ + api/)
──────────────────────                          ──────────────────────
index.html  뼈대만 있음                          Express 웹 서버
  └ js 파일들이 #app 안을 채움                    └ /api/... 요청에 답함
                                                       │
  main.js     render() 화면 그리기                     ▼
  page-*.js   화면마다 HTML 만들기              MariaDB (XAMPP)  
  actions.js  버튼 동작 + 서버 요청 ──fetch──▶   회원 · 모집글 · 지원 · 팀채팅 …
```

- 화면은 **페이지 하나(index.html)**. 주소 `#` 뒤만 바뀜 (`#board`, `#mypage`, `#post/3` …)
- 주소가 바뀌거나 데이터가 바뀌면 `render()`가 **화면 전체를 새로 그림**
- 데이터는 전부 MariaDB(XAMPP의 MySQL)에 저장됨. 화면은 `api()`로 받아 와서 `TM`, `S`에 넣어 둠

---

## 버튼 하나 눌렀을 때 일어나는 일 (예시)

**예: 게시판에서 "지원하기" → 자기소개서 쓰고 → "지원하기" 누름**

```
1. 버튼:  <button data-a="applyOk" data-id="3">
2. main.js   클릭 감지 → act("applyOk", 버튼) 부름
3. actions.js  case"applyOk":
                 자기소개서 10자 이상인지 검사
                 send(버튼, "/api/posts/3/apply", "POST", {role, intro, share}, "지원했어요…")
4. api/apps.js router.post("/api/posts/:id/apply")
                 로그인 확인 → 마감·정원·중복 지원 검사 → apps 표에 st='w'(대기)로 저장
                 → { ok: true } 답함
5. actions.js  send()가 성공 처리: 창 닫기 → 토스트 → loadAll()
6. loadAll()   서버에서 모집글 · 내 지원 · 받은 신청서 다시 받아서 TM, S.apps, S.recv에 넣음
7. render()    화면 다시 그림 → 그 팀 카드 버튼이 "지원 완료 (대기 중)"으로 바뀜
```

거의 모든 기능이 이 흐름. **버튼(data-a) → act → api → 서버 → loadAll → render**

---

## 기능별 파일 (새로 생긴 것)

| 파일 | 설명서 | 기능 |
|---|---|---|
| `js/invite.js` | [invite.md](invite.md) | 🔗 회원 고유 링크(`#u/코드`) · 📨 링크로 팀 초대 · 받은 초대 수락/거절 |
| `js/contest-manage.js` | [contest-manage.md](contest-manage.md) | 🏆 공모전 목록을 서버에서 받기 · 관리자 공모전 등록 · 회원 등록 요청 |
| `js/dashboard.js` | [dashboard.md](dashboard.md) | 📊 마이페이지 대시보드 (역할 도넛 · 지원 성과 · 앞으로 14일) |
| `lib/mail.js` | [mail.md](mail.md) | 📧 회원가입 축하 메일 · 🎉 환영 알림 · 메일 설정(`.env`) |
| `js/account.js` | [account.md](account.md) | 🔑 마이페이지 내 정보 수정(이름 · 이메일) · 비밀번호 변경 · 회원가입 입력 검사 · 아이디 · 비밀번호 찾기(메일) |
| `js/leader.js` | [leader.md](leader.md) | 👤 모집글 상세에서 팀장 프로필 · 별점 · 후기 보기 |
| `js/fav.js` | [fav.md](fav.md) | ⭐ 관심 모집글 찜하기 (게시판 ☆/★ · 찜한 글만 모아 보기) |
| (api/team/room.js · page-team.js) | [unread.md](unread.md) | 🔴 팀채팅 메시지 옆 안 읽은 팀원 수 (카톡의 '1'처럼) |
| `js/roles.js` | [roles.md](roles.md) | 🧩 모집 직무 체크박스 · 직무별 인원 · 다 구한 직무 회색 표시 |

---

## Nginx

[nginx.md](nginx.md) — Node 서버 앞의 Nginx(리버스 프록시): 구조 · 켜는 순서 · 설정 이유

---

## DB 설계

[db-design.md](db-design.md) — 표 구조 · 규칙 · MariaDB 설정 · 예전 data.db 옮기기. 표 정의(SQL)는 `db/schema/` 폴더

---

## 새 기능 만들 때 순서

0. **표가 필요하면**: `db/schema/`의 해당 .sql 파일에 추가 ([db-design.md](db-design.md) 맨 아래)
1. **서버**: 기능에 맞는 `api/*.js` 파일에 `router.post("/api/...")` 추가 (API 담당과 상의). 새 기능 파일을 만들면 `server.js`의 "API 연결"에 한 줄 추가 ([server.md](server.md))
2. **버튼**: 내 `page-*.js` 화면 HTML에 `<button data-a="새이름">` 추가
3. **동작**: `actions.js`의 `act` 안에 `case"새이름":` 추가 → `send(...)`로 서버 요청
4. **문서**: 이 `docs/` 안의 해당 파일에 함수 설명 추가
