# 🗄️ DB 설계 초안

[← 목차](README.md) · SQL 전체: [db-schema-draft.sql](db-schema-draft.sql)

> ⚠️ **초안.** 아직 `server.js`와 `data.db`에는 적용하지 않았음. 지금 표 설명은 [server.md](server.md)

---

## 정한 것 / 목표

- **DB 파일은 `data.db` 하나.** 파일은 나누지 않고, 스키마를 목적별 5묶음으로 나눔
- 표끼리 **외래 키**로 연결해서 없는 글 · 회원을 가리키는 기록을 DB가 막음
- 같은 정보를 두 곳에 저장하지 않음
- 바꿀 이유가 없는 표 · 칸 이름은 그대로 (server.js를 덜 고치려고)

---

## 표 묶음 (24개 → 26개)

| 묶음 | 표 |
|---|---|
| 1. 계정 | `users` · `profiles` · `sessions` · `app_settings` · `notis` |
| 2. 공모전 | `contests` · `contest_reqs` |
| 3. 모집 | `posts` · **`post_roles`** · **`team_members`** · **`member_roles`** · `apps` · `invites` · `reviews` |
| 4. 팀채팅 | `files` · `team_nt` · `team_msgs` · `team_msg_ck` · `team_lib` · `team_vt` · `team_vt_pick` · `team_ev` · `team_av` · `team_chat_block` |
| 5. 운영 | `reports` · `notices` |

**굵은 글씨** = 새 표. `team_editors`는 `team_members.can_edit` 칸으로 합쳐서 없어짐.

---

## 관계도 (핵심만)

```mermaid
erDiagram
  users ||--o| profiles : "프로필"
  users ||--o{ posts : "팀장"
  contests |o--o{ posts : "대상 공모전"
  posts ||--o{ post_roles : "모집 직무"
  posts ||--o{ team_members : "팀원"
  users |o--o{ team_members : "참여"
  team_members ||--o{ member_roles : "맡은 직무"
  posts ||--o{ apps : "지원"
  users ||--o{ apps : "지원자"
  posts ||--o{ invites : "초대"
  posts ||--o{ reviews : "후기"
  posts ||--o{ team_msgs : "채팅 등 팀채팅 표"
```

---

## 지금 → 바뀐 설계

| 지금 | 바뀐 설계 | 이유 |
|---|---|---|
| `posts.mem` (팀원 목록 JSON) | `team_members` + `member_roles` | 한 사람이 **직무 여러 개** 가능. 회원 번호로 바로 찾음 (지금은 모든 글을 읽어서 걸러냄) |
| `team_editors` 표 | `team_members.can_edit` | 팀에서 나가면 권한도 같이 없어짐 |
| 팀장을 `"팀장"`이라는 직무로 저장 | `posts.owner`가 팀장. 직무 칸에는 모집 직무만 | 대시보드에서 '팀장'을 따로 빼는 코드가 필요 없음 |
| `posts.need` + `posts.slots` | `post_roles` (직무 · 인원 · 다 구함 · 순서) | 같은 직무 정보가 두 칸에 있었음 |
| `posts.ctitle` (공모전 이름) | `contest_id` 또는 `custom_contest` 중 하나 | 등록된 공모전은 번호로 연결. 직접 적은 이름도 그대로 가능 |
| `posts.owner_name`, `apps.uname`, `team_msgs.uname`, `team_nt.uname` | 삭제 → `users`에서 이름을 가져옴 | 파기한 회원은 `users.name`이 이미 '탈퇴한 회원'이라 따로 바꿀 필요 없음. 예시 글(owner 없음)은 화면에서 '예시' |
| 제약 없음 | `NOT NULL` · `CHECK` · 외래 키 · 중복 방지 | 상태 값 오타, 정원 범위, 중복 지원 · 초대를 DB가 막음 |

### `team_members` 와 `apps` 의 역할
- **지금 팀원인지** → `team_members`만 보면 됨 (지금은 `posts.mem`과 `apps.st='a'` 두 곳)
- **지원 · 합격 · 내보냄 기록** → `apps`
- 합류할 때: `apps.st='a'` + `team_members`에 한 줄. 내보낼 때: `team_members`에서 지우고 `apps.st='k'`. 두 작업은 **트랜잭션 하나**로 묶기

---

## 지울 때 규칙

| 지우는 것 | 같이 일어나는 일 |
|---|---|
| 모집글 | 직무 · 팀원 · 지원 · 초대 · 팀채팅 기록이 같이 지워짐. **후기가 있으면 못 지움** |
| 모집글의 파일 | DB 기록은 같이 지워지지만 **`uploads/`의 실제 파일은 서버 코드가 먼저 지워야 함** (`deleteTeamData` 유지) |
| 공모전 | 연결된 글은 `custom_contest`에 이름만 남음 (트리거 `contests_delete`) |
| (공모전 등록) | 같은 이름을 직접 적었던 글은 자동으로 연결 (트리거 `contests_insert`) |
| 회원 | 줄을 지우지 않음. 파기해도 개인정보만 비움 |
| 신고 대상 글 | 신고 기록은 남음 (`reports.tid`는 외래 키 없음) |

---

## 적용하려면 고칠 것 (server.js)

| 부분 | 바꿀 내용 |
|---|---|
| 표 만들기 | `db/index.js` + `db/schema/01~05.sql`로 옮기기 |
| 모집글 | `postOut` · `readPostBody` · 작성 · 수정 · 삭제 · 지원 가능 여부 |
| 팀원 | `isMember` · 합격 확인 · 내보내기 · 수정 권한 · 프로젝트 완료 · 초대 수락 · 팀채팅 멤버 목록 · 대시보드 |
| 이름 | `uname` · `owner_name`을 쓰는 곳을 `users` JOIN으로 (`purgeUser`도 단순해짐) |
| 공모전 | 이름으로 찾는 곳(대시보드 마감, 관리자 검색)을 번호로. 이름 수정 때 글을 고치는 코드는 삭제 |
| 테스트 | API 응답 모양을 지금과 같게 두면 **화면(js/)은 안 고쳐도 됨** |

> 직무를 여러 개 고르는 **화면**(지원 · 초대 창)은 별도 작업. 그때 `roles.js`의 `joinedOf`도 같이 고쳐야 함.

---

## 데이터 옮기기

1. 서버 끄고 `data.db`와 `uploads/` 백업
2. 새 파일에 새 스키마를 만들고 옛 데이터를 복사
3. `PRAGMA foreign_key_check` 결과가 비었는지, 표별 줄 수가 맞는지 확인
4. 새 파일을 `data.db`로 바꾸기 (옛 파일은 보관)

### 미리 해 본 결과 (2026-12-02, 메모리에서만. 실제 파일은 안 바꿈)
- 지금 `data.db`의 모든 줄이 거절 없이 들어감, 외래 키 오류 0건
- 팀원 14줄 → `team_members` 14 · `member_roles` 11 (팀장 3명은 직무 없음) · `post_roles` 20
- 직접 적은 공모전 이름을 쓰는 글 2개
- 규칙 시험 11개 통과 (없는 회원 지원 거절, 중복 지원 거절, 공모전 삭제 시 이름 보존 등)

> 옮기는 스크립트는 아직 저장소에 없음. 적용할 때 `db/migrate.js`로 작성.

---

## 팀에서 정할 것

| 질문 | 초안의 선택 | 다르게 하면 |
|---|---|---|
| 예시 모집글(1~5번)을 계속 둘까? | 둠 (`guest_name` 칸 필요) | 지우면 `guest_name`이 없어지고 `owner` · `uid`를 필수로 할 수 있음 |
| 목록에 없는 공모전 이름을 허용할까? | 허용 (`custom_contest`) | 막으면 `contest_id`만 필수. 관리자가 먼저 등록해야 글을 쓸 수 있음 |
| 지원할 때 직무를 여러 개 고를까? | DB만 여러 개 가능, `apps.role`은 1개 | 지원도 여러 개면 `app_roles` 표가 더 필요 |
