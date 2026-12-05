# client/src/act.jsx — 팝업 창 · 서버 요청 · 버튼 동작

**버튼을 누르면 실제로 일이 일어나는 곳.** 서버와 이야기하는 함수(`api`, `send`, `loadAll`)도 여기 있음.

[← 목차](README.md)


> ⚠️ **2026-12-06 화면을 React로 바꿈 (react 가지).** 이 문서에 나오는 화면 파일은 `client/src/`로 옮겨졌어요 (`js/…` → `client/src/…`, 대응표는 [react.md](react.md)). 함수 · 버튼 이름(`data-a`)과 서버 API는 그대로이고, 화면 함수가 HTML 글자 대신 JSX를 돌려줘요.

---

## 팝업 창

### `openM(HTML, 너비)` / `closeM()`
가운데 팝업 창 열기 / 닫기. `#bx` 안에 HTML을 넣고 `#md`에 `on`을 붙임.
```js
openM(`<h3>삭제할까요?</h3><button data-a="close">취소</button>`, "560px");
```
창 안 버튼도 `data-a`로 동작함 (`close` → 닫기).

### `authM()`
로그인/회원가입 창. `S.am`이 `"up"`이면 이메일 · 이름 칸이 더 생김. 로그인 탭에는 비밀번호 칸 아래 [아이디 찾기] · [비밀번호 찾기] 버튼 (`account.js`의 `acFindAct`, [account.md](account.md)).
**예:** 위쪽 "회원가입" 클릭 → `act("join")` → `S.am="up"` → `authM()`

### `applyM(팀 번호, 직무)`
지원 창: 희망 직무 선택 + 자기소개서(500자) + "내 프로필도 함께 보내기" 체크.
상세 화면에서 "디자인 지원"처럼 직무 버튼을 눌렀으면 그 직무가 미리 선택됨.

### `reportM(종류, 대상 id, 이름)`
신고 창 (모집글 `post` / 회원 `user` 공통). 사유는 `RPR` 목록에서 고름.

---

## 서버와 이야기하기

### `api(주소, 방식, 보낼 내용)` ⭐
서버에 요청 보내고 답(JSON)을 받음. **모든 서버 요청이 이걸 씀.**
```js
api("/api/me/profile")                         // GET: 불러오기
api("/api/me/profile", "PUT", S.prof)          // PUT: 통째로 저장
  .then(답 => …)                               // 성공
  .catch(e => toast(e.message))                // 실패: 서버가 보낸 error 글자
```
- 서버가 꺼져 있으면 → "서버에 연결할 수 없어요…" 에러
- 서버가 `{error:"…"}`로 답하면 → 그 글자로 에러를 던짐 (`.catch`에서 받음)
- 서버가 `code:"inactive"`라고 하면 (이용 중 정지당함) → 바로 로그아웃시키고 홈으로

### `send(버튼, 주소, 방식, 내용, 메시지, 다음 할 일)` ⭐
`api` + 뒷정리. **대부분의 "저장/등록" 버튼이 이걸 씀.**
1. 버튼 잠그기 (두 번 누르기 방지)
2. `api()` 요청
3. 성공 → 창 닫기 → `toast(메시지)` → `다음 할 일(답)` → `loadAll()`
4. 실패 → 버튼 다시 풀기 → 에러 토스트

**예:**
```js
send(b, `/api/apps/${x.aid}/decide`, "POST", {ok:true}, "합격 처리했어요.")
```

### `loadAll()` ⭐
서버에서 **모집글 · 내 지원 · 받은 신청서**를 한꺼번에 다시 받아 `TM`, `S.apps`, `S.recv`에 넣고 `render()`.
- 마이페이지 프로필도 같이 불러옴 (`mpLoadProf()`)
- 📢 공지 · 🔔 내 알림도 같이 불러옴 (`loadAnn()` · `loadNoti()`, [notice.js](notice.md))
- 받은 팀 초대 · 대시보드도 같이 불러옴 (`loadInv()` [invite.js](invite.md) · `loadDash()` [dashboard.js](dashboard.md) · 내 찜 목록 `loadFav()` [fav.js](fav.md))
- 공모전 목록(`C`)을 모집글과 같이 받음 (`loadC()`, [contest-manage.js](contest-manage.md)) → 그 뒤에 `cid` 연결

### `clearUserCache()`
로그인 · 로그아웃할 때 앞 사람의 데이터(팀채팅 방 `R` · 받은 초대 · 대시보드 · 링크 화면)를 브라우저에서 지움.
안 지우면 계정을 바꿨을 때 앞 사람의 팀채팅 내용이 잠깐 남아 있을 수 있음.
- 모집글마다 공모전 번호 `cid` 붙임
- 서버의 지원 상태 `p`(합격) · `r`(불합격)은 화면에선 `c`(확인 요망)로 바꿔서 보여 줌. 결과는 `res`에 `"합"` / `"불"`
- 로그인/로그아웃 후, 무언가 저장한 뒤 부름

### `loadRoom(팀 번호, soft)`
그 팀채팅 방 내용을 서버(`/api/teams/:id`)에서 받아 `R[팀 번호]`에 넣음.
- 이미 불러오는 중이면 끝나고 한 번 더 (`roomP`로 관리)
- 받은 내용이 지난번이랑 **똑같으면 다시 안 그림** (화면 깜빡임 방지)
- 채팅 시각은 `chatTime()`으로 "오후 3:05" 또는 "11/26 오후 3:05"로 바꿈
- 팀에서 내보내졌으면(403) → `loadAll()`로 팀 목록 다시 받기
- `soft=true`면 `softRender()` (입력 중인 글자 지킴)

### `upFile(팀 번호, 파일)`
파일을 서버에 올리고 `{fid, fn, fk}`(파일 번호, 이름, 종류)를 받음. 공지 첨부 · 자료 추가에서 씀.

### `tsend(버튼, 경로, 방식, 내용, 메시지)`
팀채팅 전용 `send`. 주소 앞에 `/api/teams/지금팀번호`가 자동으로 붙고, 끝나면 `loadAll` 대신 `loadRoom`.
**예:** `tsend(b, "/vt", "POST", {q, o}, "투표를 만들었어요.")` → `POST /api/teams/3/vt`

---

## `act(이름, 버튼)` ⭐⭐ — 모든 버튼 동작

`main.js`가 `data-a` 값을 넘겨주면 `switch`로 해당 `case`를 실행함.

```js
// 화면 HTML
<button data-a="awDel" data-i="2">삭제</button>

// act 안
case"awDel": S.prof.aw.splice(+d.i, 1); mpSaveProf("수상내역을 삭제했어요."); break;
//            d.i = 버튼의 data-i 값 = "2" (+를 붙여 숫자로)
```
- `d` = 버튼의 `data-` 값들 (`data-id` → `d.id`, `data-v` → `d.v`)
- `r` = 지금 보는 팀채팅 방 (`room(S.tid)`)
- `break`로 끝나면 → 맨 아래 `render()`로 다시 그림 / `return`으로 끝나면 → 안 그림 (창을 열었거나, 요청이 끝나면 알아서 그려질 때)
- `adm`으로 시작하는 이름은 `page-admin.js`의 `admAct()`로 넘김
- `nx`로 시작하는 이름(📢 🔔 · 공지 관리)은 `notice.js`의 `nxAct()`로 넘김
- `iv`(초대) → `invite.js`의 `ivAct()` · `cm`(공모전 관리) → `contest-manage.js`의 `cmAct()` · `ds`(대시보드) → `dashboard.js`의 `dsAct()` · `rs`(모집 직무) → `roles.js`의 `rsAct()` · `ac`(내 계정) → `account.js`의 `acAct()` · `fv`(찜) → `fav.js`의 `fvAct()` · `ld`(팀장 프로필) → `leader.js`의 `ldAct()`

### case 목록

**회원**
| 이름 | 하는 일 |
|---|---|
| `login` · `join` · `am` | 로그인/회원가입 창 열기 · 탭 바꾸기 |
| `authOk` | 입력 검사(회원가입은 `account.js`의 `signupError()`) → `/api/login` 또는 `/api/signup` → `S.user`에 넣고 `loadAll()` |
| `logout` | 서버 세션 지우기 + 화면 상태 비우기 → 홈 |
| `quit` → `quitOk` | 탈퇴 창 → 비밀번호 확인 → `DELETE /api/me` |
| `close` | 창 닫기 |
| `sl` | 홈 슬라이드 ‹ › : `d.k` id인 줄을 줄 너비 80%만큼 옆으로 스크롤 (`d.v` = -1 왼쪽 / 1 오른쪽). 화면 다시 안 그림 |

**게시판**
| 이름 | 하는 일 |
|---|---|
| `apply` → `applyOk` | 지원 창 (로그인 안 했으면 로그인 창) → 자기소개서 10자 검사 → `POST /api/posts/:id/apply` |
| `cancelApp` → `cancelOk` | 대기 중인 지원 취소 |
| `bsearch` · `bclr` · `bf` | 게시판 검색 · 초기화 · 단계 탭 |
| `recruitOk` | 모집글 등록(`POST`) 또는 수정(`PUT`). 직무는 `rsSlots()`([roles.js](roles.md))로 `slots: [{r, n, done}]`를 보냄. 최대 인원 `max`는 `#rmax` 칸에서 따로. 끝나면 그 글 상세로 이동 |
| `edit` · `del` → `delOk` | 수정 화면 열기 · 삭제 확인 → 삭제 (완료된 프로젝트는 서버가 거절) |
| `pStat` | 팀장: 모집 마감하기 / 다시 열기 (`d.v` = `closed` / `open`) → `POST /api/posts/:id/status` |
| `report` → `reportOk` | 모집글/회원 신고 |

**주요공모전**
| 이름 | 하는 일 |
|---|---|
| `cr` · `ctr` | 직군 필터 (목록 · 상세) |
| `mkTeam` | "이 공모전으로 팀 만들기" → `S.pre`에 공모전 이름 넣고 `#recruit`로 이동 (작성 화면에 미리 채워짐) |

**팀채팅**
| 이름 | 하는 일 |
|---|---|
| `tt` · `lf` | 탭 · 자료 필터 |
| `ntAdd` | 공지 등록 (파일 있으면 먼저 `upFile`) |
| `send` · `ck` | 채팅 보내기 · 확인 체크 |
| `msgReport` → `msgReportOk` | 채팅 신고 (우클릭 메뉴에서) |
| `tmEditor` · `tmKick` → `tmKickOk` | 팀장: 수정 권한 주기/회수 · 내보내기 |
| `pvn` · `pvf` | 공지 첨부 · 자료 미리보기 창 |
| `libAdd` | 자료 추가 (파일 또는 https 링크) |
| `vAdd` · `vote` | 투표 만들기 · 투표하기 |
| `av` · `avDay` · `avGo` | 시간 조율 칸 켜고 끄기 · 하루 앞/뒤 · 날짜로 이동 |
| `rm` · `ed` · `edOk` · `rmOk` | 공지·자료·투표·일정 공통 삭제/수정 (`d.k` = `nt` · `lib` · `vt` · `ev`) |
| `evAdd` · `todo` | 일정 추가 · 할 일 완료 체크 |

**캘린더 (팀채팅 · 마이페이지 · 홈 공통)**
| 이름 | 하는 일 |
|---|---|
| `mv` | 달 넘기기. 팀채팅이면 `S.cm`, 아니면(홈 · 마이페이지) `S.mm`을 바꿈 (12월 → 다음 해 1월 처리) |
| `sel` | 날짜 고르기 |

**마이페이지**
| 이름 | 하는 일 |
|---|---|
| `affSave` · `awAdd` · `awDel` · `carAdd` · `carDel` · `pfAdd` · `pfDel` | `S.prof`를 바꾸고 `mpSaveProf()`로 서버 저장 |
| `skip` → `skipOk` | 합격했지만 불참여 |
| `confirm` | 합격 확인(→ 팀 합류) 또는 불합격 확인 |
| `pv` | 받은 신청서 → 지원자 프로필 창 |
| `recv` | 합격/불합격 결정 |
| `rate` · `rvW` · `rvOk` · `rvDel` → `rvDelOk` | 후기 별점 · 쓰기(`POST /api/reviews`) · 삭제(`DELETE /api/reviews/:pid/:to`). `d.u` = 받는 사람 ID |
| `doneP` → `donePOk` | 팀장: 프로젝트 완료 확인 창 → `POST /api/teams/:pid/done` |
| `phPick` · `phUp` · `phDel` | 프로필 사진 고르기 창 · 올리기(`POST /api/me/photo`, jpg·png 5MB) · 지우기 |
