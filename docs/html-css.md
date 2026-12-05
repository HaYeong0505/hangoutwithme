# index.html · client/src/style.css — 뼈대와 모양

[← 목차](README.md)


> ⚠️ **2026-12-06 화면을 React로 바꿈 (react 가지).** 이 문서에 나오는 화면 파일은 `client/src/`로 옮겨졌어요 (`js/…` → `client/src/…`, 대응표는 [react.md](react.md)). 함수 · 버튼 이름(`data-a`)과 서버 API는 그대로이고, 화면 함수가 HTML 글자 대신 JSX를 돌려줘요.

---

## index.html — 뼈대

내용은 거의 없고 **빈 칸만 있음.** js가 채움.

| 칸 | 누가 채움 | 내용 |
|---|---|---|
| `#auth` | `render()` | 맨 위 줄: 로그인 · 회원가입 / OO님 · 로그아웃 |
| `#menu` | `render()` | 메뉴 (게시판 · 주요공모전 · 팀채팅 · 마이페이지 · 관리자) |
| `#hdi` | `hdDraw()` | 메뉴 오른쪽 📢 공지 · 🔔 알림 아이콘 |
| `#ntbar` | `hdDraw()` | 홈에서만: 메뉴 아래 공지 한 줄 (로그인했으면 안 읽은 공지만) |
| `#app` ⭐ | `render()` → `p…()` 함수 | 본문. 주소마다 바뀜 |
| `footer` | (고정 글자) | 맨 아래 안내 |
| `#md` · `#bx` | `openM()` | 팝업 창 |
| `#toast` | `toast()` | 아래쪽 알림 |

### 스크립트 순서 ⚠️
```html
<script src="client/src/util.jsx"></script>       <!-- 1. 도우미 ($, E, dd …) -->
<script src="client/src/store.js"></script>       <!-- 2. 데이터 (C, TM, S …) -->
<script src="client/src/pages/Board.jsx"></script> <!-- 3. 화면들 -->
…
<script src="client/src/pages/Home.jsx"></script>  <!--    홈: page-board.js보다 뒤 (예전 pHome 덮어씀) -->
<script src="client/src/features/notice.jsx"></script>     <!--    📢 공지 · 🔔 알림 -->
<script src="client/src/features/invite.jsx"></script>     <!--    🔗 고유 링크 · 📨 팀 초대 -->
<script src="client/src/features/contestManage.jsx"></script> <!-- 🏆 공모전 관리 · 등록 요청 -->
<script src="client/src/features/dashboard.jsx"></script>  <!--    📊 마이페이지 대시보드 -->
<script src="client/src/features/account.jsx"></script>    <!--    🔑 내 정보 수정 · 비밀번호 변경 -->
<script src="client/src/features/leader.jsx"></script>     <!--    👤 팀장 프로필 보기 -->
<script src="client/src/features/fav.jsx"></script>        <!--    ⭐ 관심 모집글 찜하기 -->
<script src="client/src/features/roles.jsx"></script>      <!--    🧩 모집 직무 · 인원 · 다 구함 -->
<script src="client/src/act.jsx"></script>    <!-- 4. 버튼 동작 -->
<script src="client/src/main.jsx"></script>       <!-- 5. 시작 (render 실행) — 꼭 마지막 -->
```
- 뒤 파일은 앞 파일의 이름을 씀. 순서가 바뀌면 "~ is not defined" 에러
- 새 `page-*.js`는 `actions.js` 위에 추가
- 다른 파일에 `const`로 **같은 이름**이 있으면 사이트가 안 뜸 (`function`끼리는 나중 것이 덮어씀)

---

## style.css — 모양

### 색상 변수 ⭐
```css
:root { --red:#e71b1b; --ink:#222; … }
.btn.r { background:var(--red); }   /* 이름으로 씀 */
```
`:root` 값만 바꾸면 사이트 전체 색이 바뀜. 컴퓨터가 다크 모드면 아래 `@media (prefers-color-scheme:dark)` 값으로 자동 전환.

| 변수 | 쓰임 |
|---|---|
| `--bg` · `--soft` | 배경 · 옅은 회색 칸 |
| `--ink` · `--mute` | 글자 · 흐린 글자 |
| `--line` | 테두리 |
| `--red` | 포인트 색 (버튼, 강조) |
| `--l1` · `--l2` · `--l3` | 초보 초록 · 중급 주황 · 고급 빨강 |

### 자주 쓰는 클래스
| 클래스 | 모양 | 예 |
|---|---|---|
| `.in` | 가운데 본문 (최대 1200px) | 페이지 바깥 틀 |
| `.btn` `.r` `.o` `.w` `.sm` | 버튼 기본 · 빨강 · 테두리만 · 흰색 · 작게 | `<button class="btn sm o">삭제</button>` |
| `.ab` | 카드 아래 큰 버튼 | "지원하기" |
| `.box` · `.card` · `.grid` | 흰 상자 · 카드 · 카드 격자 | |
| `.two` | 두 칸 나란히 (좁으면 한 칸) | 마이페이지 프로필 \| 지원 현황 |
| `.row` | 가로 한 줄 (입력칸 + 버튼) | |
| `.it` | 목록 한 줄 (왼쪽 내용, 오른쪽 버튼) | 수상내역 한 줄 |
| `.tabs` + `.on` | 탭 줄 + 고른 탭 | |
| `.lv .l1~l3` | 단계 딱지 | 초보 · 중급 · 고급 |
| `.rl` | 직무 태그 | 기획 · 디자인 |
| `.st .a .w .c` | 상태 딱지 초록 · 주황 · 파랑 | 참여 중 · 대기 · 완료 |
| `.m` · `.red` · `.empty` · `.sh` | 흐린 작은 글자 · 빨간 글자 · "없어요" 안내 · 작은 소제목 | |

### 구역 순서 (파일 위에서부터)
색상 변수 → 기본 설정 → 맨 위 줄 · 메뉴 → 홈 배너 → 버튼 → 섹션 제목 · 카드 → 입력칸 · 목록 → 달력 → 팀채팅(말풍선 · 투표) → 별점 · 상태 딱지 → 팝업 · 알림 → 우클릭 메뉴 → 시간 조율 칸 → 게시판 상세 · 주요공모전 → 홈(메인) 전용 (`.track` 슬라이드 줄 · `.sl` ‹ › 버튼 · `.cc` 공모전 카드 · `.dday` D-day 딱지 · `.lg` 캘린더 색 설명 · `.btn.ow` 배너 위 테두리 버튼)

> `.avt` · `.avb`는 지금 안 쓰는 예전 스타일.
> 휴대폰 화면용은 `@media(max-width:700px)` 안에 있음. 단, 이 사이트는 **데스크톱(컴퓨터) 화면 기준**으로 만들고 시연함 (휴대폰 화면은 따로 맞추지 않기로 함).
