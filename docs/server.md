# 서버 — server.js · lib/ · middleware/ · api/ (API · DB)

**담당:** API 담당. 고치기 전에 단톡방에 말하기. 고친 뒤엔 `Ctrl + C` → `npm start`로 다시 켜야 반영됨.

[← 목차](README.md)

---

## 파일 구성

예전에는 `server.js` 한 파일(약 1,500줄)에 다 있었는데, **기능 하나 = 파일 하나**로 나눔. 코드 내용은 그대로 옮김.

**시작 · 공통 (`server.js`, `lib/`)**
| 파일 | 내용 |
|---|---|
| `server.js` | 시작점. DB 준비 → 웹 서버 만들기(JSON 읽기 · 세션 · 화면 파일 미들웨어) → `api/` 연결 → 오류 처리 → 서버 켜기 |
| `lib/config.js` | `.env` 읽기 · 업로드 폴더(`UPLOAD_DIR`) · 정책 값(`DORMANT_DAYS` · `PURGE_DAYS` · `SUSPEND_DAYS` · `REPORT_REASONS`) |
| `lib/util.js` | 어디서나 쓰는 작은 도우미 (DB 안 씀): `now` · `daysAgo` · `daysLater` · `fmt` · `ymd` · `str` · `isDate` · `isUrl` · `textList` · `arr` |
| `lib/mail.js` | 메일 보내기 `sendMail` · 가입 축하 메일 ([mail.md](mail.md)) |
| `lib/startup.js` | 서버 켤 때 한 번: 관리자가 없으면 만드는 법 안내(만들지는 않음, `db/seed-admin.js`) · 고유 링크 코드 채우기 · 1시간마다 `sweep()` |
| `lib/users.js` | 회원: `findUser` · `pub` · `newCode` · `withdraw`(탈퇴) · `purgeUser`(파기) · `sweep`(상태 정리) · `GONE` |
| `lib/posts.js` | 모집글: `POST_SQL` · `findPost` · `VISIBLE` · `postOut` · `deletePost` · `postPeople` + 모집 직무 `slotsOf` · `needOf` · `openRole` · `setSlots` |
| `lib/team.js` | 팀원: `memOf` · `teamSize` · `inTeam` · `addMember` + 이 팀 채팅 상태 `chatState` · `chatUntil` |
| `lib/apps.js` | 지원서: `findApp` · `appCounts`(상태별 개수) |
| `lib/profile.js` | 프로필 · 별점: `EMPTY_PROF` · `profOf` · `ratingOf` |
| `lib/notify.js` | 🔔 알림 만들기 `notify` · 팀 이름 `tn` |
| `lib/account-rules.js` | [가입 검사] `ID_RE` · `PW_MIN`/`PW_MAX` · `pwOk` · `isEmail` · `emailTaken` |
| `lib/links.js` | [초대] 고유 링크 코드: `codeOf` · `byCode` · `linkable` |
| `lib/team-room.js` | 팀채팅 공통: 권한(`canEditNotice` · `canDelLib` · `NEED_EDITOR`) · 파일(`fileKind` · `removeFile` · `teamFile`) |

**미들웨어 (`middleware/`)**
| 파일 | 내용 |
|---|---|
| `middleware/session.js` | 로그인 상태를 쿠키로 기억 `createSessionMiddleware()` · 세션 비밀 키 · 세션을 `sessions` 표에 저장하는 `DbStore` |
| `middleware/auth.js` | 문지기: `requireUser` · `requireAdmin` · `requireMember` (+ `viewer` · `isLocal` · `deny`) |
| `middleware/upload.js` | 파일 받기 `rawFile(MB)` · 너무 크면 알려 주는 `uploadError(이름, MB)` |
| `middleware/public.js` | 화면 파일만 공개: React 빌드 결과 `client/dist`(`index.html` · `/assets/`) · `logo.png` |
| `middleware/error.js` | 처리 못 한 오류를 JSON으로 안내 (중복 요청은 409, 그 밖은 500). 자세한 내용은 서버 창에만 |

**API (`api/`, 파일 하나 = 기능 하나)**
| 파일 | 내용 |
|---|---|
| `api/auth.js` | 회원가입 · 로그인 · 로그아웃 · 지금 로그인한 사람(`/api/me`) · 탈퇴 |
| `api/account.js` | [내 계정] 내 정보 수정 · 비밀번호 변경 |
| `api/find-account.js` | [계정 찾기] 아이디 찾기 · 비밀번호 찾기 (메일 인증 코드) |
| `api/profile.js` | 마이페이지 프로필 (소속 · 수상 · 경력 · 포폴) |
| `api/photo.js` | 프로필 사진 올리기 · 지우기 · 보기 |
| `api/posts.js` | 모집글 목록 · 작성 · 수정 · 삭제 · 마감/다시 열기 |
| `api/favs.js` | [찜] 내 찜 목록 · 찜 켜기/끄기 |
| `api/leader.js` | [팀장 프로필] 모집글 상세의 팀장 정보 · 사진 |
| `api/apps.js` | 지원 · 취소 · 내 지원 · 받은 신청서 · 합격/불합격 · 결과 확인 · 불참여 |
| `api/reviews.js` | 완료된 프로젝트 · 후기 |
| `api/reports.js` | 모집글 · 회원 신고 |
| `api/notices.js` | 📢 사이트 공지 (보기 · 읽음 · 관리자 쓰기) |
| `api/notis.js` | 🔔 내 알림함 |
| `api/links.js` | [초대] 회원 고유 링크 화면 (`#u/코드`) |
| `api/invites.js` | [초대] 팀 초대 보내기 · 받은 초대 수락/거절 |
| `api/contests.js` | 주요공모전 목록 · 관리자 등록/수정/삭제 |
| `api/contest-reqs.js` | 공모전 등록 요청 (회원 요청 · 관리자 목록/반려) |
| `api/dashboard.js` | 마이페이지 대시보드 |
| `api/team/room.js` | 팀채팅 방 한 번에 불러오기 (3초마다) |
| `api/team/files.js` · `notice.js` · `chat.js` · `library.js` · `votes.js` · `schedule.js` | 파일 · 팀 공지 · 채팅 · 자료 · 투표 · 일정/시간 조율 |
| `api/team/remove.js` | 공지 · 자료 · 투표 · 일정 지우기 |
| `api/team/members.js` | 팀장 전용: 수정 권한 · 내보내기 · 프로젝트 완료 |
| `api/admin/users.js` · `posts.js` · `matching.js` · `reports.js` | 관리자: 회원 관리 · 모집글 관리 · 매칭 현황 · 신고 처리 |

- **어떤 API가 어디 있는지 모르겠으면** VS Code에서 `Ctrl + Shift + F` → 주소(예: `/api/posts/:id/apply`)로 찾기
- `api/` 파일은 `const { … } = require("../lib/…")`로 필요한 함수만 가져다 씀. 함수 하나를 여러 파일에서 같이 쓰게 되면, 그 데이터 주제에 맞는 `lib/` 파일(회원이면 `users.js`, 모집글이면 `posts.js` …)에 옮기고 `module.exports`에 이름 추가. 어디서나 쓰는 작은 도우미는 `lib/util.js`
- 새 기능 파일(`api/새파일.js`)을 만들면 `server.js`의 "API 연결"에 `app.use(require("./api/새파일"));` 한 줄 추가
- **미들웨어** = 요청이 API 본문에 닿기 전에 거치는 함수. 모든 요청에 붙이는 것(JSON 읽기 · 세션 · 화면 파일)은 `server.js`의 `app.use(...)`에서 **위에서부터 순서대로**, 특정 API에만 붙이는 것(`requireUser`, `rawFile` 등)은 그 API 주소 뒤에 씀

---

## 기본 읽는 법

```js
router.post("/api/posts/:id/apply", requireUser, (req, res) => {   // api/apps.js
//     ①방식   ②주소 (:id 자리에 번호)  ③문지기    ④할 일
  const p = findPost(+req.params.id);        // 주소의 :id → req.params.id
  const intro = req.body.intro;              // 화면이 보낸 내용 → req.body
  if (!p) return res.status(404).json({ error: "없는 글" });  // 실패: 이 글자가 화면 토스트에 뜸
  res.json({ ok: true });                    // 성공 답
});
```

| 방식 | 뜻 |
|---|---|
| `get` | 불러오기 |
| `post` | 새로 만들기 / 동작하기 |
| `put` | 고치기 (통째로 바꾸기) |
| `delete` | 지우기 |

| 문지기 (`middleware/auth.js`) | 통과 조건 |
|---|---|
| (없음) | 누구나 |
| `requireUser` | 로그인 + 계정 정상. 통과하면 `req.user`에 회원 정보 |
| `requireMember` | 그 팀 팀원(팀장 또는 참여 중). `req.team` · `req.lead`(팀장?) · `req.editor`(수정 권한?) |
| `requireAdmin` | 관리자 |

DB는 `db.prepare("SQL").get(...)` = 한 줄 / `.all(...)` = 여러 줄 / `.run(...)` = 넣기·고치기·지우기.

---

## DB 표 (MariaDB `hangoutwithme`)

표 정의는 `db/schema/*.sql`, 전체 구조 · 규칙은 [db-design.md](db-design.md). 각 파일이 `const { db } = require("../db")`로 바로 가져다 씀 (`api/team/` · `api/admin/` 안의 파일은 `../../db`).

| 표 | 내용 |
|---|---|
| `users` | 회원: 아이디 · 이름 · 이메일 · 비밀번호 해시 · 역할 · 상태 · 사유 · 정지 해제일 · 마지막 접속 · 채팅 상태 · `link_code`(고유 링크 8글자) |
| `posts` | 모집글(= 팀): 팀장(`owner`) · 공모전 번호(`contest_id`) · 팀명 · 단계 · 조건 · 팀 설명 · 정원(`max`) · 상태 · 블라인드 · 완료 시각(`done_at`) |
| `post_roles` | 모집 직무: 직무 · 뽑을 인원 · 다 구함(`filled`) · 순서 ([roles.md](roles.md)) |
| `team_members` · `member_roles` | 팀원 (팀장 포함) · 수정 권한(`can_edit`) / 팀원이 맡은 직무 (여러 개 가능) |
| `apps` | 지원서: 모집글 · 지원자 · 직무 · 자기소개 · 상태(`st`) · 프로필 공유 여부 · `via`('invite'면 초대 수락으로 합류) |
| `invites` | [초대] 팀장이 링크로 보낸 팀 초대: 팀 · 보낸/받은 사람 · 직무 · 30자 메시지 · 상태(w 대기 · a 수락 · d 거절 · c 취소 · x 무효) |
| `reviews` | 후기: 프로젝트 · 쓴 사람 · 받은 사람 · 별점(1~5) · 내용. 같은 프로젝트에서 같은 사람에게 1개만 |
| `contests` · `contest_reqs` | [공모전 관리] 주요공모전 목록 (관리자가 등록) · 회원 등록 요청 (open · done · rejected) |
| `reports` | 신고: 종류(post · user · msg) · 대상 · 신고자 · 사유 · 상태 · 처리 메모 |
| `profiles` | 마이페이지 프로필 (소속 + 목록들 JSON + 사진 파일 이름 `photo`) |
| `notices` | 사이트 공지사항: 제목 · 내용 · 고정(`pin`) · 쓴 관리자 · 쓴/고친 시각 |
| `notice_reads` | [새 공지] 누가 어떤 공지를 읽었는지 (공지가 지워지면 같이 지워짐) |
| `notis` | 회원별 알림: 받는 사람 · 글자 · 누르면 갈 주소(`link`) · 읽음(`seen`). 한 사람당 최근 100개 |
| `team_nt` · `team_msgs` · `team_msg_ck` · `team_lib` · `team_vt` · `team_vt_pick` · `team_ev` · `team_av` | 팀채팅: 공지 · 채팅 · 확인 체크 · 자료 · 투표 · 투표 선택 · 일정 · 시간 조율 |
| `team_chat_block` | 팀별 채팅 제한 (`suspended` 기간 정지 + `until` / `banned` 영구. **관리자가 신고를 확인한 뒤에만 생김**) |
| `files` | 팀채팅 업로드 파일 정보 (실제 파일은 `uploads/` 폴더. 프로필 사진도 같은 폴더) |
| `sessions` · `app_settings` | 로그인 세션 · 세션 비밀 키 |

> 이름(작성자 · 지원자 · 채팅 쓴 사람)은 모두 `users.name`에서 가져옴. 새 표 · 칸은 `db/schema/`에 추가 ([db-design.md](db-design.md) 맨 아래).

### 지원 상태 `st` 흐름
```
지원 ─▶ w 대기 ─┬─ 팀장 합격 ─▶ p ─┬─ 지원자 확인 ─▶ a 참여 중 (팀원 목록에 추가)
               │                 └─ 불참여 ─────▶ x
               ├─ 팀장 불합격 ─▶ r ── 지원자 확인 ─▶ rc
               └─ 지원 취소 ─────────────────────▶ x
               (참여 중에 팀장이 내보내면 ▶ k → 같은 팀에 다시 지원 못 함)
               (팀장이 프로젝트 완료하면 남아 있던 w · p ▶ x)
```

### 프로젝트 완료 (`done_at`)
팀장이 완료하면 `done_at`에 시각 저장 + `status='closed'`. 그 뒤로는:
- 지원 ✗ · 모집 다시 열기 ✗ · 모집글 삭제 ✗ · 팀원 내보내기 ✗ (팀원들의 기록과 후기가 깨지지 않게)
- 팀채팅은 그대로 쓸 수 있음
- 팀원끼리 후기 ✅ (`/api/reviews`)

### 회원 상태 `status`
`active` 정상 · `suspended` 일시 정지(기간 끝나면 자동 해제) · `banned` 영구 차단 · `dormant` 휴면(90일 미접속, 로그인하면 풀림) · `withdrawn` 탈퇴(30일 보관) · `purged` 파기(이름 · 이메일 · 비밀번호 지움)
→ `sweep()`이 1시간마다 자동 정리. 숫자는 `lib/config.js`의 `DORMANT_DAYS` · `PURGE_DAYS`에서 바꿈.

---

## 주요 함수

> 어디 있나: `notify` · `findUser` · `findPost` · `memOf` · `postOut` · `profOf` · `ratingOf` · `chatState` · `sweep` 등 여러 API가 같이 쓰는 것은 데이터 주제별 `lib/` 파일(`users` · `posts` · `team` · `apps` · `profile` · `notify` — 위 '파일 구성' 표), `isLocal` · `isMember`는 `middleware/auth.js`, `ymd` · `str` · `isDate` · `isUrl` · `textList`는 `lib/util.js`. 한 기능만 쓰는 것(`readPostBody` · `photoExt` · `canReceive` · `codeOf` · `readContest` · `noticeOut` 등)은 그 기능의 `api/` 파일 안에 있음

| 함수 | 하는 일 |
|---|---|
| `findUser` · `findPost` · `findApp` | 번호/아이디로 한 줄 찾기. `findPost`는 `POST_SQL`로 공모전 이름(`ctitle`) · 팀장 이름(`owner_name`) · 팀원 수(`cnt`) · 공모전 마감일(`cdeadline`)을 붙여 줌. `findApp`은 지원자 이름(`uname`) |
| `pub(회원)` | 화면에 보낼 회원 정보 (비밀번호 해시 빼고) |
| `memOf(글)` | 팀원 목록 `[{uid, n, roles, r "기획·디자인", lead, editor}]` (팀장 먼저) |
| `teamSize(팀)` · `inTeam(글, 아이디)` · `addMember(팀, 아이디, [직무])` | 팀원 수 · 팀원인지 · 팀원으로 넣기 |
| `postOut(글, 보는 사람)` | DB 모집글 → 화면 모양 (예전과 같은 모양: `need` · `slots` · `mem ["이름(직무)"]` + 공모전 번호 `cid`) |
| `readPostBody(내용, 지금 최대 인원)` | 모집글 작성·수정 값 검사. **등록된 공모전 이름만** 받아서 `contest_id`로 바꿈. 최대 인원 `max`는 직무별 인원과 따로 |
| `slotsOf(글)` · `needOf(글)` · `openRole(글, 직무)` · `setSlots(팀, slots)` | [모집 직무] 직무별 인원 · 다 구함 / 직무 이름만 / 아직 뽑는 직무인지 / 통째로 바꾸기 |
| `deletePost(글)` · `postPeople(글)` | 모집글 지우기 (업로드 파일도) / 알릴 사람 (팀원 · 대기 중 지원자 · 초대받은 사람) |
| `withdraw(아이디, 사유)` | 탈퇴 처리 + 진행 중 지원 취소 |
| `purgeUser(아이디)` | 개인정보 파기 (기록은 "탈퇴한 회원"으로 남김) |
| `sweep()` | 상태 자동 정리 |
| `isMember(글, 아이디)` | 팀원인지 (`team_members`에 있는지) |
| `isLocal(req)` | 이 PC에서 직접 접속했는지 (관리자 로그인 허용 판단) |
| `chatState(팀, 회원)` | 이 팀에서 채팅 가능한지 (`global` > `banned` > `suspended` > `ok`). 기간 정지가 지났으면 여기서 자동으로 풂 |
| `chatUntil(팀, 아이디)` | 기간 정지가 풀리는 시각 (아니면 "") |
| `newCode()` | 아무도 안 쓰는 8글자 링크 코드 |
| `codeOf(붙여넣은 글자)` · `byCode(코드)` · `linkable(회원)` | [초대] 링크 전체/코드에서 코드 뽑기 · 코드로 회원 찾기 · 링크로 보거나 초대할 수 있는 회원인지 (관리자 · 정지 · 차단 · 탈퇴 ✗) |
| `inviteTeams(나, 상대)` | [초대] 링크 화면의 '내 팀에 초대' 목록 |
| `readContest(내용)` | [공모전 관리] 공모전 등록 · 수정 값 정리 · 검사 |
| `profOf(아이디)` | 저장된 프로필 (없으면 빈 프로필). `photo` = 사진 버전 글자 (없으면 "") |
| `photoExt(파일 내용)` | 파일 앞부분으로 진짜 png/jpg인지 확인 → `.png` / `.jpg` / `""` |
| `ratingOf(아이디)` | 받은 별점 평균 (없으면 0) |
| `canReceive(아이디)` | 후기를 받을 수 있는 회원인지 (탈퇴 · 파기 ✗) |
| `ymd(시각)` | 한국 날짜 `"2026-12-01"` |
| `str` · `isDate` · `isUrl` · `textList` | 입력값 정리 · 검사 |
| `notify(아이디, 글자, 주소)` ⭐ | 알림 하나 만들기. 탈퇴 · 파기 회원은 건너뜀. 언제 쓰는지는 [notice.md](notice.md) |
| `tn(모집글)` | 알림에 쓰는 팀 이름 `"[밤산책 필름]"` |
| `noticeOut` · `readNotice` | 공지 → 화면 모양 / 공지 쓰기 값 정리 (제목 100자 · 내용 2000자) |

---

## API 목록

### 회원
| 요청 | 누가 | 하는 일 |
|---|---|---|
| `POST /api/signup` | 누구나 | 가입 `{id, pw, name, email}` → 바로 로그인. **[가입 검사]** 아이디 영문 · 숫자 4~16자 / 비밀번호 6~12자 / 이메일 형식 → 400, 아이디(대소문자 무시) · 이메일 중복 → 409 |
| `POST /api/login` | 누구나 | 로그인 `{id, pw}`. 정지 · 차단 · 탈퇴면 거절, 휴면이면 풀어 줌 |
| `GET /api/me` | 누구나 | 지금 로그인한 사람 (안 했으면 401) |
| `POST /api/logout` | 누구나 | 로그아웃 |
| `DELETE /api/me` | 로그인 | 탈퇴 `{pw}` |
| `PUT /api/me/info` | 로그인 | 내 정보 수정 `{name, email, pw}` → 바뀐 내 정보 ([account.md](account.md)). 다른 회원이 쓰는 이메일로 바꾸면 409 |
| `POST /api/me/pw` | 로그인 | 비밀번호 변경 `{cur, pw}` (6~12자). 다른 기기 로그아웃 + 🔔 |
| `POST /api/find-id` | 누구나 | [계정 찾기] 아이디 찾기 `{email}` → 그 이메일로 아이디 메일 (답은 항상 같음, 1분에 1번, 메일 꺼지면 503) ([account.md](account.md)) |
| `POST /api/pw-reset/request` | 누구나 | [계정 찾기] 비밀번호 찾기 ① `{id, email}` → 맞으면 6자리 코드 메일 (답은 항상 같음, 1분에 1번) |
| `POST /api/pw-reset/confirm` | 누구나 | [계정 찾기] 비밀번호 찾기 ② `{id, code, pw}` → 비밀번호 바꾸고 모든 기기 로그아웃 + 🔔 (코드 10분 · 5번 틀리면 없어짐) |

### 모집글 · 지원
| 요청 | 누가 | 하는 일 |
|---|---|---|
| `GET /api/posts` | 누구나 | 게시판 목록 (블라인드는 작성자에게만, 탈퇴 회원 글은 숨김) |
| `POST /api/posts` | 로그인 | 작성 → 작성자가 팀장 |
| `PUT /api/posts/:id` | 팀장 | 수정 |
| `GET /api/posts/:id/leader` · `…/leader/photo` | 로그인 | [팀장 프로필] 그 글 팀장의 프로필 · 별점 · 최근 후기 3개 · 팀장 경험 / 사진 ([leader.md](leader.md)) |
| `GET /api/my/favs` | 로그인 | [찜] 내 찜 목록 → 모집글 번호들 ([fav.md](fav.md)) |
| `POST /api/posts/:id/fav` | 로그인 | [찜] 찜 켜기/끄기 `{on}` (내 팀은 400) |
| `DELETE /api/posts/:id` | 팀장 | 삭제 (지원서 · 팀채팅 · 첨부 파일까지). 완료된 프로젝트는 ✗ |
| `POST /api/posts/:id/status` | 팀장 | 모집 마감 / 다시 열기 `{status: closed/open}`. 완료된 프로젝트는 ✗ |
| `POST /api/posts/:id/apply` | 로그인 | 지원 `{role, intro, share}` → `st='w'` |
| `POST /api/apps/:id/cancel` | 지원자 | 대기 중일 때 취소 → `x` |
| `GET /api/my/apps` | 로그인 | 내가 지원한 목록 |
| `GET /api/my/recv` | 로그인 | 내 팀에 온 대기 중 신청서 (+ 지원자 프로필 · 사진 버전 · 받은 별점 평균 `rt`) |
| `POST /api/apps/:id/decide` | 팀장 | 합격/불합격 `{ok}` → `p` / `r` |
| `POST /api/apps/:id/confirm` | 지원자 | 결과 확인. 합격이면 팀원 목록에 추가 → `a` |
| `POST /api/apps/:id/skip` | 지원자 | 합격했지만 불참여 → `x` |

### 마이페이지 · 신고
| 요청 | 누가 | 하는 일 |
|---|---|---|
| `GET /api/me/profile` | 로그인 | 내 프로필 |
| `PUT /api/me/profile` | 로그인 | 프로필 통째로 저장 (길이 · 개수 제한, 포폴은 http(s) 링크만). 사진은 안 건드림 |
| `POST /api/me/photo` | 로그인 | 프로필 사진 올리기 (본문에 파일 그대로, jpg · png, 5MB). 예전 사진 파일은 지움 |
| `DELETE /api/me/photo` | 로그인 | 프로필 사진 지우기 |
| `GET /api/photos/:uid` | 본인 · 그 사람이 '프로필 함께 보내기'로 지원한 팀의 팀장 | 사진 보기 |
| `GET /api/my/done` | 로그인 | 내가 팀원이었던 완료된 프로젝트 (팀원 목록은 나 빼고, `can` = 후기 가능) |
| `GET /api/my/reviews` | 로그인 | `{given: 내가 남긴 후기, recv: 받은 후기}` |
| `POST /api/reviews` | 완료된 프로젝트의 팀원 | 후기 `{pid, to, s, t}` (나 자신 ✗, 같은 사람 두 번 ✗, 별점 1~5, 300자) |
| `DELETE /api/reviews/:pid/:to` | 쓴 사람 | 내가 남긴 후기 삭제 |
| `GET /api/report-reasons` | 누구나 | 신고 사유 목록 |
| `POST /api/reports` | 로그인 | 모집글/회원 신고 |

### 공지 · 알림 ([notice.md](notice.md))
| 요청 | 누가 | 하는 일 |
|---|---|---|
| `GET /api/notices` | 누구나 | 공지 목록 (고정 먼저, 최신 순 50개). 로그인했으면 공지마다 `r` 읽었는지 |
| `POST /api/notices/:id/read` | 로그인 | [새 공지] 공지 하나 읽음 |
| `POST /api/admin/notices` | 관리자 | 공지 쓰기 `{title, body, pin}` |
| `PUT /api/admin/notices/:id` | 관리자 | 공지 고치기 |
| `DELETE /api/admin/notices/:id` | 관리자 | 공지 지우기 |
| `GET /api/notis` | 로그인 | 내 알림 최근 50개 + 안 읽은 개수 `{list, unread}` |
| `POST /api/notis/:id/read` | 로그인 | 알림 하나 읽음 (내 것만) |
| `POST /api/notis/read-all` | 로그인 | 모두 읽음 |

### 팀채팅 (`:pid` = 모집글 번호, 전부 팀원만)
| 요청 | 하는 일 |
|---|---|
| `GET /api/teams/:pid` | 방 전체 `{nt, msgs, lib, vt, ev, av, perm, members}` (members는 팀장에게만). `?seen=1`이면 채팅 읽음 저장, 메시지마다 `ur` 안 읽은 팀원 수 ([unread.md](unread.md)) |
| `POST …/upload?name=파일명` | 파일 올리기 (jpg · png · pdf · mp4, 50MB까지) |
| `GET /api/files/:fid` | 파일 열기 (`?dl=1`이면 내려받기) |
| `POST …/nt` · `PUT …/nt/:id` | 공지 작성 · 수정 (팀장 · 수정 권한) |
| `POST …/msgs` | 채팅 보내기 (채팅 제한이면 거절) |
| `POST …/msgs/:id/check` | 확인 체크 켜고 끄기 |
| `POST …/msgs/:id/report` | 채팅 신고 `{detail}` → **접수만** (정지는 관리자가 확인한 뒤에. 신고당한 사람에게 알림 안 감) |
| `POST …/lib` | 자료 추가 (파일 또는 링크) |
| `POST …/vt` · `PUT …/vt/:id` | 투표 만들기 · 수정 |
| `POST …/vt/:id/pick` | 투표 `{o}` (같은 거 다시 = 취소) |
| `POST …/ev` · `PUT …/ev/:id` | 일정 추가 · 수정 (팀장 · 수정 권한) |
| `POST …/ev/:id/done` | 할 일 완료 켜고 끄기 |
| `POST …/avail` | 시간 조율 `{d, h}` 켜고 끄기 |
| `DELETE …/:kind/:id` | 공지 · 자료 · 투표 · 일정 삭제 (`kind` = nt · lib · vt · ev) |
| `POST …/members/:uid/editor` | 팀장: 수정 권한 `{on}` |
| `POST …/members/:uid/kick` | 팀장: 내보내기 → `k` (완료된 프로젝트는 ✗) |
| `POST …/done` | 팀장: 프로젝트 완료 (팀원이 1명 이상 있어야 함, 되돌릴 수 없음) |
| `POST …/invites` · `GET …/invites` · `POST …/invites/:id/cancel` | 팀장: 링크로 초대 `{link, role, msg(30자)}` · 보낸 초대 `{pending, recent}` · 대기 중 초대 취소 ([invite.md](invite.md)) |

### 초대 · 공모전 · 대시보드
| 요청 | 누가 | 하는 일 |
|---|---|---|
| `GET /api/u/:code` | 누구나 | 링크 화면. 로그인 전 `{name}`만, 로그인하면 프로필 · 별점 · `teams`(내가 팀장인 팀에 초대 가능 여부) |
| `GET /api/u/:code/photo` | 로그인 | 링크 화면 프로필 사진 |
| `GET /api/my/invites` | 로그인 | 받은 대기 중 초대 (팀 · 공모전 · 보낸 사람 · 직무 · 메시지 · `full` · `done`) |
| `POST /api/invites/:id/accept` · `…/decline` | 받은 사람 | 수락(정원 · 완료 다시 확인 → 팀원 추가 + `apps` st='a' via='invite') · 거절. 팀장에게 🔔 |
| `GET /api/contests` | 누구나 | 주요공모전 목록 ([contest-manage.md](contest-manage.md)) |
| `POST /api/contest-reqs` · `GET /api/my/contest-reqs` | 로그인 | 공모전 등록 요청 `{title, url, note}` (대기 중 5개까지) · 내 요청 |
| `GET /api/me/dashboard` | 로그인 | 마이페이지 대시보드 ([dashboard.md](dashboard.md)) |

### 관리자 (전부 관리자만)
| 요청 | 하는 일 |
|---|---|
| `GET /api/admin/users?q=&status=` | 회원 목록 · 검색 |
| `GET /api/admin/policy` | 정책 숫자 (휴면 · 파기 기간 등) |
| `POST /api/admin/users/:id/action` | 상태 바꾸기 `{action, days, reason}` (suspend · ban · dormant · withdraw · activate · restore · purge · chatBan · chatRestore) |
| `GET /api/admin/posts?q=` | 모집글 전부 (블라인드 · 탈퇴 회원 글 포함) |
| `POST /api/admin/posts/:id/blind` | 블라인드 `{blind, reason}` |
| `POST /api/admin/posts/:id/status` | 모집 상태 `{status: open/closed}` |
| `GET /api/admin/matching` | 매칭 현황 숫자 · 팀별 · 최근 활동 |
| `GET /api/admin/reports?status=` | 신고 목록 |
| `POST /api/admin/reports/:id` | 신고 상태 `{status, note}` |
| `POST /api/admin/reports/:id/chat` | 채팅 신고 처리 `{action: restore(반려) / suspend + days(1·3·7·30) / ban(영구), note}` (그 팀에만 적용, 같은 팀 · 같은 회원 신고도 함께 처리) |
| `POST /api/admin/contests` · `PUT …/:id` · `DELETE …/:id` | 공모전 등록(`reqId`가 있으면 그 요청을 '등록함' + 요청자에게 🔔) · 수정 · 삭제(**그 공모전의 모집글도 같이 삭제** + 관련된 사람에게 🔔, 답 `{ok, posts: 지운 모집글 수}`) |
| `GET /api/admin/contest-reqs` · `POST …/:id/reject` | 등록 요청 목록 · 반려 `{note}` (요청자에게 🔔) |

---

## 보안 관련 (건드릴 때 조심)
- **비밀번호는 bcrypt 해시로만 저장.** 응답에 해시 안 넣음(`pub`)
- **[메일] 팀 Gmail 주소 · 앱 비밀번호는 `.env`에만** ([mail.md](mail.md)) (`MAIL_USER` · `MAIL_PASS` · `MAIL_FROM_NAME`). `.env`는 `.gitignore`라 안 올라감. `.env`가 없으면 메일만 꺼지고(`[메일] 꺼짐`) 나머지는 정상. 회원가입하면 `sendMail()`로 축하 메일 + 🔔 환영 알림. 메일을 보낼 컴퓨터는 `npm install`(nodemailer) 필요
- 내 정보 수정 · 비밀번호 변경은 **지금 비밀번호를 다시 확인**. 비밀번호를 바꾸면 그 회원의 다른 세션은 지움
- [계정 찾기] 아이디 · 비밀번호 찾기는 **결과를 가입한 이메일로만** 보내고, 화면 답은 아이디 · 이메일이 맞든 틀리든 같음. 인증 코드는 서버 메모리에 해시로만(10분, 5번 틀리면 삭제), 같은 요청은 1분에 1번
- **관리자는 localhost에서만** 로그인됨 (`isLocal`, `adminBlocked`). 터널로 들어오면 일반 오류로 거절. Nginx를 거친 요청(`X-Forwarded-For`)도 거절 → 관리자는 `http://localhost:3000` 직접 ([nginx.md](nginx.md))
- 세션 비밀 키는 코드에 없음. 처음 실행 때 만들어서 DB(`app_settings`)에 보관. DB 접속 정보는 `.env` → **.env와 DB 내보내기 파일은 GitHub에 올리면 안 됨**
- 공개하는 파일은 `client/dist`(React 빌드 결과)와 `logo.png`만. .env · server.js · lib/ · middleware/ · api/ · db/는 주소로 못 엶 (`middleware/public.js`)
- 업로드 파일은 확장자로 형식을 정하고, 팀원만 열 수 있음
- 프로필 사진은 **파일 내용**으로 png/jpg인지 확인(`photoExt`)하고, 본인과 지원받은 팀장만 열 수 있음. 응답은 `no-cache`라 다른 계정으로 바꿔 로그인하면 브라우저도 다시 확인함
