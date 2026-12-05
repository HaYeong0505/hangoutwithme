# client/src/main.jsx — 화면 그리기 · 이벤트 연결

**가장 마지막에 불러오는 파일.** 다른 파일의 함수(`pHome`, `act` …)를 다 써서 화면을 그리고, 클릭·키보드를 연결함.

[← 목차](README.md)


> ⚠️ **2026-12-06 화면을 React로 바꿈 (react 가지).** 이 문서에 나오는 화면 파일은 `client/src/`로 옮겨졌어요 (`js/…` → `client/src/…`, 대응표는 [react.md](react.md)). 함수 · 버튼 이름(`data-a`)과 서버 API는 그대로이고, 화면 함수가 HTML 글자 대신 JSX를 돌려줘요.

---

## `render()`
지금 주소에 맞는 화면을 **통째로 다시 그림.**

순서:
1. 관리자가 아니면 관리자 데이터(`S.adm`) 비우기
2. `#menu` 메뉴 그리기 (지금 페이지 메뉴에 `on` 표시, 관리자면 "관리자" 메뉴 추가)
3. `#auth` 위쪽 링크 (로그인 상태면 "OO님 · 로그아웃 · 회원탈퇴", 아니면 "로그인 · 회원가입")
   + `hdDraw()`: 메뉴 오른쪽 📢 🔔 아이콘 · 홈 공지 줄 ([notice.js](notice.md))
4. `#app` 본문: 주소 → 화면 함수 연결표에서 골라 실행

| 주소 | 화면 함수 | 파일 |
|---|---|---|
| `#home` (또는 없음) | `pHome()` | page-home.js |
| `#board` | `pBoard()` | page-board.js |
| `#post/3` | `pPost("3")` | page-board.js |
| `#recruit` | `pRecruit()` | page-board.js |
| `#contest`, `#contest/2` | `pContest(q)` | page-contest.js |
| `#team` | `pTeam()` | page-team.js |
| `#mypage` | `pMy()` | page-mypage.js |
| `#admin` | `pAdmin()` | page-admin.js |

**예:** 주소가 `#post/3` → `"post/3".split("/")` → `h="post"`, `q="3"` → `pPost("3")` 실행.
메뉴는 `post`랑 `recruit`일 때 "게시판"에 불이 들어옴.

> 새 페이지 추가: 연결표에 `새이름:p새함수` 한 칸 + 메뉴 목록에 `["새이름","메뉴 이름"]`

---

## `softRender()`
`render()`랑 같은데 **입력 중인 글자·커서·채팅 스크롤을 지켜 줌.** 팀채팅 자동 갱신(3초마다)에서 씀.

1. 화면의 모든 입력칸 값을 `keep`에 저장
2. 파일을 골라 둔 입력칸이 있으면 **그냥 안 그리고 끝** (다시 그리면 고른 파일이 사라져서)
3. `render()` → 저장해 둔 값 다시 넣기 → 커서 위치 되돌리기
4. 채팅을 위로 올려 읽는 중이었으면 스크롤 위치 유지

**예:** 채팅 입력칸에 "안녕하"까지 쳤는데 팀원 메시지가 와서 새로 그려져도 "안녕하"가 그대로 남음.

---

## `hideCtx()` + 우클릭 메뉴
채팅 말풍선 **우클릭 → "🚩 신고하기"** 메뉴.

- `contextmenu` 이벤트: 다른 사람 말풍선(`data-mid` 있는 것)일 때만 메뉴를 마우스 위치에 띄움 (화면 밖으로 안 나가게 위치 조정)
- Esc, 스크롤, 창 크기 변경, 다른 곳 클릭 → `hideCtx()`로 닫기
- 메뉴 버튼은 `data-a="msgReport"` → `act`로 넘어감

---

## 이벤트 연결 (함수 이름은 없지만 중요)

| 이벤트 | 하는 일 |
|---|---|
| **click** | `data-a`가 붙은 요소를 누르면 `act(data-a 값, 그 요소)`. **모든 버튼의 시작점** |
| **change** | `tsel` 팀 바꾸기 → 그 방 불러오기 / `avd` 시간 조율 날짜 / `bsel` 게시판 공모전 필터 / `csort` 공모전 정렬 |
| **input** | 자기소개서(`#ai`) 칠 때마다 글자 수(`#aic`) 표시 |
| **keydown Enter** | 채팅 입력 → 보내기 / 로그인 창 → 로그인 / 탈퇴 창 → 탈퇴 / 관리자 검색 / 게시판 검색 |
| **hashchange** | 주소 바뀌면 작성 중 상태(`S.edit`, `S.pre`) 정리 → `render()` → 맨 위로 스크롤 |
| **setInterval 3초** | 팀채팅 화면을 보고 있고, 창이 보이는 상태면 `loadRoom(S.tid, true)`로 새 메시지 확인 |

**예:** `<a href="#" data-a="logout">로그아웃</a>` 클릭 → 링크 이동은 막고(`preventDefault`) → `act("logout", a)`

---

## 시작할 때 (파일 맨 아래)
```js
render();                         // 1. 일단 빈 화면 그리기
api("/api/me")                    // 2. 서버에 "나 로그인돼 있어?" 묻기
  .then(u => { S.user = u })      //    돼 있으면 S.user에 넣기
  .catch(() => {})                //    안 돼 있으면 무시
  .then(loadAll);                 // 3. 모집글 · 지원 현황 불러와서 다시 그리기
```
그래서 새로고침해도 로그인이 유지됨.
