# 📚 코드 설명서

행아웃윗미 코드를 **함수 단위**로 설명한 문서. 함수마다 "뭘 하는지 + 동작 예시"가 있음.

> 코드 안의 `//` 주석은 짧은 메모, 이 문서는 자세한 설명.
> **함수를 새로 만들거나 지우면 같은 커밋에서 이 문서도 같이 고치기.** (문구 수정, 버그 수정은 안 고쳐도 됨)

---

## 파일별 문서

| 문서 | 대상 파일 | 담당 |
|---|---|---|
| [main.md](main.md) | `js/main.js` | 공통 |
| [util-data.md](util-data.md) | `js/util.js`, `js/data.js` | 공통 |
| [actions.md](actions.md) | `js/actions.js` | 공통 |
| [page-board.md](page-board.md) | `js/page-board.js` (홈 · 게시판) | 팀원1 · 팀원4(홈) |
| [page-contest.md](page-contest.md) | `js/page-contest.js` (주요공모전) | 팀원1 |
| [page-team.md](page-team.md) | `js/page-team.js` (팀채팅) | 팀원2 |
| [page-mypage.md](page-mypage.md) | `js/page-mypage.js` (마이페이지) | 팀원3 |
| [page-admin.md](page-admin.md) | `js/page-admin.js` (관리자) | 공통 |
| [server.md](server.md) | `server.js` (API · DB) | API 담당 |
| [html-css.md](html-css.md) | `index.html`, `css/style.css` | 공통 |

---

## 전체 구조 한눈에

```
브라우저 (화면)                                  서버 (server.js)
──────────────────────                          ──────────────────────
index.html  뼈대만 있음                          Express 웹 서버
  └ js 파일들이 #app 안을 채움                    └ /api/... 요청에 답함
                                                       │
  main.js     render() 화면 그리기                     ▼
  page-*.js   화면마다 HTML 만들기              data.db (SQLite)
  actions.js  버튼 동작 + 서버 요청 ──fetch──▶   회원 · 모집글 · 지원 · 팀채팅 …
```

- 화면은 **페이지 하나(index.html)**. 주소 `#` 뒤만 바뀜 (`#board`, `#mypage`, `#post/3` …)
- 주소가 바뀌거나 데이터가 바뀌면 `render()`가 **화면 전체를 새로 그림**
- 데이터는 전부 서버의 `data.db`에 저장됨. 화면은 `api()`로 받아 와서 `TM`, `S`에 넣어 둠

---

## 버튼 하나 눌렀을 때 일어나는 일 (예시)

**예: 게시판에서 "지원하기" → 자기소개서 쓰고 → "지원하기" 누름**

```
1. 버튼:  <button data-a="applyOk" data-id="3">
2. main.js   클릭 감지 → act("applyOk", 버튼) 부름
3. actions.js  case"applyOk":
                 자기소개서 10자 이상인지 검사
                 send(버튼, "/api/posts/3/apply", "POST", {role, intro, share}, "지원했어요…")
4. server.js   app.post("/api/posts/:id/apply")
                 로그인 확인 → 마감·정원·중복 지원 검사 → apps 표에 st='w'(대기)로 저장
                 → { ok: true } 답함
5. actions.js  send()가 성공 처리: 창 닫기 → 토스트 → loadAll()
6. loadAll()   서버에서 모집글 · 내 지원 · 받은 신청서 다시 받아서 TM, S.apps, S.recv에 넣음
7. render()    화면 다시 그림 → 그 팀 카드 버튼이 "지원 완료 (대기 중)"으로 바뀜
```

거의 모든 기능이 이 흐름. **버튼(data-a) → act → api → 서버 → loadAll → render**

---

## 새 기능 만들 때 순서

1. **서버**: `server.js`에 `app.post("/api/...")` 추가 (API 담당과 상의)
2. **버튼**: 내 `page-*.js` 화면 HTML에 `<button data-a="새이름">` 추가
3. **동작**: `actions.js`의 `act` 안에 `case"새이름":` 추가 → `send(...)`로 서버 요청
4. **문서**: 이 `docs/` 안의 해당 파일에 함수 설명 추가
