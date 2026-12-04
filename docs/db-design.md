# 🗄️ DB 구조

[← 목차](README.md)

**적용됨 (2026-12-02, newDBtest 가지).** 표 정의는 `db/schema/*.sql`, 여는 코드는 `db/index.js`.

---

## 파일

| 파일 | 하는 일 |
|---|---|
| `data.db` | DB 파일 하나 (깃에 안 올림). 없으면 서버가 켤 때 만듦 |
| `db/schema/01_account.sql` ~ `05_admin.sql` | 표 정의. **서버를 켤 때마다 번호 순서대로 실행** (`CREATE … IF NOT EXISTS`라서 이미 있으면 그대로) |
| `db/index.js` | DB 열기 + 외래 키 검사 켜기 + 스키마 실행 + `seed.js`의 새 공모전 추가. `lib/data.js`가 `const { db } = require("../db")` 한 줄로 받아서 `api/` 파일들에 나눠 줌 |
| `db/migrate.js` | **예전 구조 data.db를 자동 변환** (아래) |
| `db/seed.js` | **공모전 전용 파일.** `CONTESTS` 목록에 적고 서버를 다시 켜면 추가됨. 한 번 넣은 이름은 `app_settings`(`seed_contests`)에 기억 → 관리자 화면에서 지우거나 고쳐도 되살아나지 않음. 잘못 적은 항목은 서버 창에 이유를 알려 주고 건너뜀. 기본 공모전은 없음 (새 DB는 공모전 0개 → 적거나 관리자가 등록해야 모집글을 쓸 수 있음) |

> 테스트용으로 다른 DB 파일을 쓰려면 환경변수 `DB_FILE` (예: `$env:DB_FILE="test.db"; node server.js`)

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
| 모집글 삭제 | 직무 · 팀원 · 지원 · 초대 · 팀채팅 기록은 DB가 같이 지움 (`ON DELETE CASCADE`). `uploads/`의 실제 파일은 서버의 `deletePost`가 지움. 완료된 프로젝트는 서버가 삭제를 막음 |
| 회원 | 줄을 지우지 않음. 파기해도 개인정보만 비움 |
| 신고 | 대상이 지워져도 신고 기록은 남음 (`reports.tid`는 외래 키 없음) |

---

## 예전 data.db 자동 변환 (`db/migrate.js`)

서버를 켰을 때 `data.db`가 예전 구조(`posts.mem` 칸이 있음)면 자동으로:
1. `data-backup-날짜.db`로 백업 (깃에 안 올라감)
2. `data.db.new`에 새 구조를 만들고 옛 데이터를 복사
3. 외래 키 · 무결성 검사 → 통과하면 `data.db`를 바꿈. **실패하면 data.db는 그대로**

옮기지 않는 것: 예시 모집글과 그 기록, 없는 회원 · 없는 모집글을 가리키는 기록.
예전 화면에 있던 공모전 4개(`migrate.js`의 `OLD_CONTESTS`)를 쓰는 글이 있으면 그 공모전을 만들어 연결. 그 밖의 이름은 **MTN → 첫 공모전** 순으로 연결. 서버 창에 무엇을 옮겼는지 줄 수가 찍힘.

### 이 PC의 data.db 변환 결과 (2026-12-02)
- 백업: `data-backup-2026-12-02-00-52-21.db`
- 회원 3 · 공모전 4 · 모집글 8 → **3** (예시 5개 제외) · 지원 4 · 파일 2 · 채팅 3 · 신고 1 · 외래 키 오류 0
- 6번 "3"(공모전 "12") · 7번 "sdfdsf"(공모전 "qkqajr") → MTN 공모전으로 연결

> ⚠️ **팀원도 이 가지를 받아 서버를 켜면 각자의 data.db가 자동으로 바뀜.** 예전 가지(main)로 돌아가면 서버가 새 구조를 못 읽으니, 그때는 백업 파일을 `data.db`로 바꿔 끼우기.

---

## 표를 바꾸고 싶으면

- **새 표 / 새 칸**: 해당 `db/schema/0N_….sql`에 추가. 새 표는 `CREATE TABLE IF NOT EXISTS`라 바로 생김
- **이미 있는 표에 칸 추가**: SQLite는 `CREATE … IF NOT EXISTS`로 칸이 안 늘어나니 `db/index.js`에 `ALTER TABLE … ADD COLUMN`을 '칸이 없을 때만' 넣기
- 같은 커밋에서 이 문서도 고치기
