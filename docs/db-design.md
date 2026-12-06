# 🗄️ DB 구조

[← 목차](README.md)

**MariaDB(MySQL)로 옮김 (2026-12-05, api-split 가지).** 예전에는 SQLite 파일(`data.db`) 하나였음. 표 정의는 `db/schema/*.sql`, 접속 코드는 `db/index.js`.

---

## DB 서버: XAMPP의 MariaDB

- **서버를 켜기 전에 XAMPP 제어판에서 MySQL을 Start** 해야 함 (꺼져 있으면 서버가 "MySQL을 Start 했는지 확인해 주세요"라고 하고 꺼짐)
- XAMPP에 들어 있는 것은 **MariaDB 10.4** (MySQL에서 갈라져 나온 호환 DB). 문법 · 도구(phpMyAdmin)는 MySQL과 같음
- 접속 정보는 `.env` (없으면 아래 기본값). 수업 환경 기본값이 `root` / 비밀번호 없음

| `.env` 이름 | 기본값 | 뜻 |
|---|---|---|
| `DB_HOST` | `127.0.0.1` | DB 서버 주소 (이 PC) |
| `DB_PORT` | `3306` | MariaDB 포트 |
| `DB_USER` | `root` | 접속 계정 |
| `DB_PASSWORD` | (비어 있음) | 접속 비밀번호 |
| `DB_NAME` | `hangoutwithme` | DB 이름. 없으면 서버가 만듦 |

- 데이터 보기: XAMPP에서 Apache도 Start → MySQL 줄의 **Admin** → phpMyAdmin에서 `hangoutwithme` (보기만 하고 고치지 않기)
- **3306 포트는 터널로 열지 않기.** `root` / 빈 비밀번호라 열리면 누구나 DB를 지울 수 있음

## 파일

| 파일 | 하는 일 |
|---|---|
| `db/schema/01_account.sql` ~ `05_admin.sql` | 표 정의. **서버를 켤 때마다 번호 순서대로 실행** (`CREATE TABLE IF NOT EXISTS`라서 이미 있으면 그대로) |
| `db/schema/06_cleanup.sql` | 예전 DB에 남은 **안 쓰는 칸 지우기** (아래 '쓰지 않는 칸 정리'). 새 DB에서는 아무것도 안 함 |
| `db/schema/07_upload_folders.sql` | `files.folder` 칸 추가 ([업로드 폴더](#업로드-폴더-2026-12-06-07_upload_folderssql)) |
| `db/seed-contests.js` | 공모전 시드 넣기 (`npm run seed:contests`, Docker는 `npm run docker:seed`). `seed.js`의 `addContests`를 부름 |
| `db/seed-admin.js` | 관리자 계정 만들기 (`npm run seed:admin`, 비밀번호는 `.env`의 `ADMIN_PW`). 서버는 관리자 계정을 만들지 않음 |
| `db/index.js` | MariaDB 접속(`mysql2`) · DB가 없으면 만들기 · 스키마 실행. `db.prepare(SQL).get/all/run(...)`(앞에 `await`) · `db.transaction(async () => …)()` 제공. `lib/` · `api/` 파일들이 `require("../db")`로 가져다 씀 |
| `db/seed.js` | **공모전 전용 파일.** `CONTESTS` 목록에 적고 `npm run seed:contests`(Docker는 `npm run docker:seed`)를 실행하면 추가됨. **서버를 켤 때는 넣지 않음.** 한 번 넣은 이름은 `app_settings`(`seed_contests`)에 기억 → 관리자 화면에서 지우거나 고쳐도 되살아나지 않음. 잘못 적은 항목은 서버 창에 이유를 알려 주고 건너뜀 |

> 테스트용으로 다른 DB를 쓰려면 환경변수 `DB_NAME` (예: `$env:DB_NAME="hwm_test"; node server.js`)

---

## 표 (24개 → 29개)

| 묶음 | 표 |
|---|---|
| 1. 계정 | `users` · `profiles` · `sessions` · `app_settings` · `notis` |
| 2. 공모전 | `contests` · `contest_reqs` |
| 3. 모집 | `posts` · **`post_roles`** · **`team_members`** · **`member_roles`** · `apps` · `invites` · `reviews` · **`bookmarks`**(찜) |
| 4. 팀채팅 | `files` · `team_nt` · `team_msgs` · `team_msg_ck` · `team_lib` · `team_vt` · `team_vt_pick` · `team_ev` · `team_av` · `team_chat_block` · **`team_read`**(안 읽은 채팅) |
| 5. 운영 | `reports` · `notices` · **`notice_reads`**(새 공지) |

**굵은 글씨** = 새 표. `team_editors` 표는 없어지고 `team_members.can_edit` 칸이 됨.

```mermaid
erDiagram
  users ||--o| profiles : "프로필"
  users ||--o{ posts : "팀장"
  contests ||--o{ posts : "대상 공모전"
  posts ||--o{ post_roles : "모집 직무"
  posts ||--o{ team_members : "팀원"
  users ||--o{ team_members : "참여"
  team_members ||--o{ member_roles : "맡은 직무"
  posts ||--o{ apps : "지원"
  users ||--o{ apps : "지원자"
  posts ||--o{ invites : "초대"
  posts ||--o{ reviews : "후기"
  posts ||--o{ bookmarks : "찜"
  posts ||--o{ team_msgs : "채팅 등 팀채팅 표"
  posts ||--o{ team_read : "안 읽은 채팅"
```

---

## 예전 → 지금

| 예전 | 지금 | 이유 |
|---|---|---|
| `posts.mem` (팀원 목록 JSON) | `team_members` + `member_roles` | 한 사람이 **직무 여러 개** 가능. 회원 번호로 바로 찾음 |
| `team_editors` 표 | `team_members.can_edit` | 팀에서 나가면 권한도 같이 없어짐 |
| 팀장을 `"팀장"`이라는 직무로 저장 | 팀장 = `posts.owner`. 팀장 줄에는 직무 없음 | 대시보드에서 '팀장'을 따로 빼는 코드가 필요 없음 |
| `posts.need` + `posts.slots` | `post_roles` (직무 · 인원 · 다 구함 · 순서) | 같은 정보가 두 칸에 있었음 |
| `posts.ctitle` (공모전 이름 글자) | `posts.contest_id` (번호) | 이름이 틀려도 저장되던 문제. 공모전 이름을 바꿔도 연결 유지 |
| `owner_name` · `apps.uname` · `team_msgs.uname` · `team_nt.uname` | 없앰 → `users.name`을 가져옴 | 파기한 회원은 `users.name`만 '탈퇴한 회원'으로 바꾸면 끝 |
| 예시 모집글 (팀장 없음, 예시 팀원) | 없앰 | 모든 팀장 · 팀원이 실제 회원 |
| 제약 없음 | `NOT NULL` · `CHECK` · 외래 키 · 중복 방지 | 상태 값 오타, 정원 범위, 중복 지원 · 초대를 DB가 막음 |

### 팀원인지는 `team_members`, 지원 기록은 `apps`
- 합격 확인 · 초대 수락 → `team_members`에 한 줄 + 맡은 직무(`member_roles`) + `apps.st='a'` (한 트랜잭션)
- 내보내기 → `team_members`에서 지움 (직무 · 수정 권한도 같이) + `apps.st='k'`
- 화면에 보내는 모양은 예전 그대로: `mem: ["이름(직무)"]`, 직무가 여러 개면 `"이름(기획·디자인)"`

---

## 정한 규칙

| 규칙 | 내용 |
|---|---|
| 공모전 | 모집글은 **등록된 공모전만** 고를 수 있음 (작성 화면이 선택 상자로 바뀜). 없으면 주요공모전에서 등록 요청 |
| 공모전 삭제 | **그 공모전으로 만든 모집글도 같이 삭제** (팀원 · 지원 · 초대 · 팀채팅 · 후기 · 업로드 파일). 팀장 · 팀원 · 대기 중 지원자 · 초대받은 사람에게 🔔 알림. 지원 기록이 지워져서 마이페이지 지원 현황에서도 사라짐. 관리자 삭제 창에 "모집글 N개도 함께 삭제" 경고 |
| 모집글 삭제 | 직무 · 팀원 · 지원 · 초대 · 팀채팅 기록은 DB가 같이 지움 (`ON DELETE CASCADE`). `uploads/library` · `uploads/notice`의 실제 파일은 서버의 `deletePost`가 지움. 완료된 프로젝트는 서버가 삭제를 막음 |
| 회원 | 줄을 지우지 않음. 파기해도 개인정보만 비움 |
| 이메일 | 같은 이메일(대소문자 무시)은 한 명만. 서버가 먼저 확인하고, 동시에 들어온 요청은 DB의 UNIQUE(`users.email_key` 계산 칸)가 막음 → 409 "이미 가입된 이메일이에요." 파기한 회원은 `email_key`가 NULL이라 제외 |
| 신고 | 대상이 지워져도 신고 기록은 남음 (`reports.tid`는 외래 키 없음) |

---

## SQLite → MariaDB에서 바뀐 것

| SQLite (예전) | MariaDB (지금) | 이유 |
|---|---|---|
| 결과를 바로 받음 | **`await`로 기다림** (모든 DB 함수가 `async`) | DB가 따로 켜진 서버라 주고받는 시간이 있음. 기다리는 동안 다른 요청을 처리 |
| 조건부 UNIQUE (`… WHERE st IN ('w','p','a')`) | `apps.active` · `invites.waiting` 칸 (진행 중이면 1, 아니면 NULL) + UNIQUE | MariaDB는 조건부 UNIQUE가 없음. NULL은 여러 개 있어도 되는 점을 이용 |
| 한 번에 한 요청씩 처리 → 정원 검사가 자동으로 안전 | 합격 확인 · 초대 수락을 **트랜잭션 + `SELECT … FOR UPDATE`(모집글 줄 잠금)** 으로 묶음 | 이제 요청이 동시에 처리돼서, 두 명이 동시에 합류해도 정원을 넘지 않게 |
| `INSERT OR IGNORE` · `INSERT OR REPLACE` · `ON CONFLICT … DO UPDATE` | `INSERT IGNORE` · `REPLACE INTO` · `ON DUPLICATE KEY UPDATE` | 문법 차이 |
| `json_group_array` · `json_extract` | `GROUP_CONCAT` · `JSON_VALUE` | MariaDB 10.4 문법 |
| 글자 종류 제한 없음 | `utf8mb4` (이모지 저장 가능) · `utf8mb4_bin` (대소문자 구분, SQLite와 같게) | 관리자 검색만 `LOWER(…) LIKE`로 대소문자 무시 |
| 오류가 나면 HTML 오류 화면 | `middleware/error.js`가 JSON으로 안내. 버튼을 두 번 눌러 생긴 중복은 409 | 내부 내용(SQL)이 화면에 나가지 않게 |

### `data.db`(SQLite) → MariaDB 옮기기 (끝남)
- 2026-12-05 이 PC에서 옮김: 29개 표 모두 줄 수 같음 (회원 5 · 공모전 16 · 모집글 1 · 채팅 4 …). `data.db`는 그대로 두어 백업으로 보관
- 옮기기 도구(`db/import-sqlite.js`)와 `better-sqlite3` 라이브러리는 2026-12-06에 지움 (깃 기록에는 남아 있음)

## 쓰지 않는 칸 정리 (2026-12-06, `06_cleanup.sql`)

코드 전체를 검사해서 **저장만 하고 어디서도 읽지 않던 칸**을 지움. 기존 DB는 서버를 켤 때 자동으로 지워지고, 그 칸의 값은 되돌릴 수 없음.

| 지운 칸 | 하던 일 | 대신 |
|---|---|---|
| `contest_reqs.contest_id` (외래 키) | 등록 요청으로 만든 공모전 번호 → '보러 가기' 버튼 | 🔔 알림의 링크로 공모전 상세에 감 |
| `contest_reqs.handled_at` | 요청 처리 시각 | (화면에 안 보였음) |
| `contests.sub` | 제출물 | (화면에 안 보였음) |
| `team_members.joined_at` | 팀 합류 시각 | (안 씀) |
| `files.uid` (외래 키) · `files.size` | 올린 사람 · 크기 | 자료 · 팀 공지에 올린 사람이 따로 있음 |
| `team_chat_block.reason` | 팀 채팅 제한 사유 | 사유는 신고의 처리 메모(`reports.note`)와 제한받는 회원의 🔔 알림에 남음 |

- 만든 시각 · 고친 시각(`created_at` · `updated_at`)은 화면에 안 보이는 것도 **기록용으로 남김**

## 업로드 폴더 (2026-12-06, `07_upload_folders.sql`)

파일 내용은 DB가 아니라 폴더에, DB에는 파일 이름과 정보만 둠. 예전에는 `uploads/` 한 폴더에 다 넣었는데 **용도별로 나눔**:

| 폴더 | 들어가는 것 | 파일 이름 | DB에서 가리키는 칸 |
|---|---|---|---|
| `uploads/library` | 팀채팅 자료 라이브러리의 이미지 · PDF | 무작위 32글자 (확장자 없음) | `files.id` + `files.folder='library'` (자료는 `team_lib.fid`) |
| `uploads/notice` | 팀채팅 공지 첨부 (이미지 · PDF · mp4) | 무작위 32글자 (확장자 없음) | `files.id` + `files.folder='notice'` (공지는 `team_nt.fid`) |
| `uploads/profile` | 프로필 사진 (jpg · png) | 무작위 32글자 + `.png`/`.jpg` | `profiles.photo` |

- 팀채팅 파일은 올릴 때 용도를 같이 보냄: `POST /api/teams/:pid/upload?for=library|notice`. 자료 라이브러리에는 mp4를 받지 않음
- 공지에는 `notice` 파일만, 자료에는 `library` 파일만 붙일 수 있음 (서버가 `files.folder`로 확인)
- 예전 DB: `files.folder` 칸을 추가하고(공지가 가리키는 파일은 `notice`, 나머지는 `library`), 서버를 켤 때 `lib/startup.js`의 `moveOldUploads()`가 `uploads/` 바로 아래의 파일을 각 폴더로 옮김. DB가 모르는 파일(직접 넣은 백업 등)은 건드리지 않음
- **백업은 DB와 `uploads/` 폴더 전체(하위 폴더 포함)를 짝으로**
- 같이 지운 코드: 화면이 부르지 않던 API(`GET /api/admin/policy` · `GET /api/report-reasons`), 쓰지 않던 import · export

---

## 표를 바꾸고 싶으면

- **새 표 / 새 칸**: 해당 `db/schema/0N_….sql`에 추가. 새 표는 `CREATE TABLE IF NOT EXISTS`라 바로 생김
- **이미 있는 표에 칸 추가**: `CREATE … IF NOT EXISTS`는 이미 있는 표를 안 바꾸니, phpMyAdmin이나 `ALTER TABLE … ADD COLUMN IF NOT EXISTS`로 추가 (MariaDB는 `IF NOT EXISTS`를 지원)
- 글자 칸은 길이를 정해야 하는 곳(`PRIMARY KEY` · `UNIQUE` · 외래 키)은 `VARCHAR(길이)`, 나머지 긴 글은 `TEXT`
- 같은 커밋에서 이 문서도 고치기
