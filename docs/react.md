# ⚛️ 화면: React + Vite

[← 목차](README.md)

**2026-12-06 화면을 바닐라 JS(`js/` 18개 파일)에서 React로 바꿈 (react 가지).** 서버(`server.js` · `api/` · `db/`)와 API 주소는 그대로이고, 화면 코드만 바뀜.

---

## 한눈에

| | 예전 (바닐라 JS) | 지금 (React) |
|---|---|---|
| 화면 그리기 | 함수가 HTML **글자**를 만들어 `innerHTML`에 통째로 넣음 | 컴포넌트가 **JSX**를 돌려주면 React가 바뀐 부분만 실제 화면에 반영 |
| 사용자 글자 넣기 | `E()`로 `<` `>` 같은 기호를 직접 바꿔야 안전 | React가 자동으로 바꿔 줌 (`E()` 없어짐 → XSS 실수가 구조적으로 막힘) |
| 파일 연결 | `index.html`에 `<script>` 18줄. **순서가 틀리면 안 됨**, 모든 함수가 전역 | `import` / `export`. 쓰는 것만 가져옴, 순서 걱정 없음 |
| 배포 파일 | `js/*.js` 그대로 보냄 | `npm run build` → Vite가 하나로 묶고 줄임 → `client/dist` |
| 버튼 | `document`에 클릭 하나 걸고 `data-a`로 찾아감 | 버튼마다 `onClick={on}` (이름은 그대로 `data-a`) |
| 자동 갱신 때 입력 글자 | `softRender`가 입력값 · 커서를 저장했다가 다시 넣음 | React는 바뀐 곳만 고치니 입력 칸이 그대로 남음 |

## 실행

| 명령 | 하는 일 |
|---|---|
| `npm start` | `npm run build` 후 서버 켜기 (평소 · 시연) |
| `npm run build` | `client/src` → `client/dist` (Vite. 1초 정도) |
| `npm run dev` | 개발용: <http://localhost:5173>. 코드 고치면 바로 반영. `/api`는 3000번 서버로 넘김 (서버도 켜 둬야 함) |

`client/dist`는 언제든 다시 만들 수 있어서 GitHub에 안 올림 (`.gitignore`).

## 요청 흐름

```
브라우저 → GET /            → Express(middleware/public.js) → client/dist/index.html
         → GET /assets/*.js → (Nginx 또는 Express) → Vite가 묶은 React 코드 (이름에 지문이 붙어 1년 캐시)
         → React 실행 → fetch("/api/...") → api/*.js → MariaDB
```

## 파일 (`client/`)

| 파일 | 하는 일 | 예전 |
|---|---|---|
| `index.html` | 뼈대. `<div id="root">` 한 칸 | `index.html` |
| `vite.config.js` | 빌드 설정 · 개발 서버 프록시 | (없음) |
| `src/main.jsx` | 시작점: `<App/>`을 그림 · 주소 변경 · Enter 키 · 3초 채팅 갱신 · 로그인 유지 | `js/main.js` 아래쪽 |
| `src/App.jsx` | 화면 전체 뼈대: 맨 위 줄 · 메뉴 · 📢🔔 · 본문(주소 → 페이지) · 팝업 · 토스트 · 우클릭 메뉴 | `index.html` + `js/main.js`의 `render` |
| `src/store.js` | 상태 저장소: `S` · `TM` · `C` · `R` + `render()` / `softRender()` / `useStore()` · `openM` · `toast` | `js/data.js` |
| `src/api.js` | `api()` · `loadAll()` · `loadRoom()` · `send()` · `tsend()` · 파일 올리기 | `js/actions.js` 위쪽 |
| `src/act.jsx` | 버튼 동작 `act(이름, 버튼)` (큰 switch) · 로그인 창 · 지원 창 · 신고 창 | `js/actions.js` 아래쪽 |
| `src/util.jsx` | 날짜 계산 · `<Rl>` 직무 태그 · `<Badge>` | `js/util.js` |
| `src/pages/Home.jsx` | 홈 | `js/page-home.js` |
| `src/pages/Board.jsx` | 게시판 · 모집글 상세 · 작성/수정 · `<TeamCard>` | `js/page-board.js` |
| `src/pages/Contest.jsx` | 주요공모전 목록 · 상세 | `js/page-contest.js` |
| `src/pages/Team.jsx` | 팀채팅 (탭 6개) · `<Grid>` 달력 | `js/page-team.js` |
| `src/pages/MyPage.jsx` | 마이페이지 · 프로필 저장/불러오기 · 후기 창 | `js/page-mypage.js` |
| `src/pages/Admin.jsx` | 관리자 (탭 6개) | `js/page-admin.js` |
| `src/features/notice.jsx` | 📢 공지 · 🔔 알림 | `js/notice.js` |
| `src/features/invite.jsx` | 초대 링크 · 회원 프로필 화면(`#u/코드`) | `js/invite.js` |
| `src/features/contestManage.jsx` | 공모전 등록 · 등록 요청 | `js/contest-manage.js` |
| `src/features/dashboard.jsx` | 마이페이지 대시보드 (SVG 도넛) | `js/dashboard.js` |
| `src/features/account.jsx` | 내 정보 수정 · 비밀번호 변경 · 계정 찾기 | `js/account.js` |
| `src/features/fav.jsx` | 찜 ☆/★ | `js/fav.js` |
| `src/features/leader.jsx` | 팀장 프로필 창 | `js/leader.js` |
| `src/features/roles.jsx` | 모집 직무 · 인원 편집기 (`useState`) | `js/roles.js` |
| `src/style.css` | 스타일 (그대로) | `css/style.css` |

## 동작 원리 (발표용)

### 1. 컴포넌트 = 화면 조각을 돌려주는 함수
```jsx
export function TeamCard({ t }) {           // t = 모집글
  return <article className="card"><h3>{t.name}</h3> ... </article>;
}
// 쓰는 곳: {TM.map(t => <TeamCard key={t.id} t={t} />)}
```
`{t.name}`처럼 중괄호에 넣은 글자는 React가 안전하게 넣어 줌 (예전 `E(t.name)`).

### 2. 상태 저장소 + 다시 그리기 (`store.js`)
- 데이터는 예전처럼 `S`(화면 상태) · `TM`(모집글) · `C`(공모전)에 모음
- 데이터를 바꾼 뒤 `render()`를 부르면 → `emit()` → `useStore()`를 쓰는 `<App/>`이 다시 그려짐
- React의 **`useSyncExternalStore`** 를 씀: "React 밖에 있는 저장소가 바뀌면 다시 그려 줘"라는 React 공식 기능
- `render()` = 본문을 새로 그림 (`S.gen`이 바뀌어 `<main key>`가 바뀜 → 입력 칸도 비워짐. 저장 · 추가 뒤에 씀)
- `softRender()` = 바뀐 곳만 고침 (채팅 3초 갱신 · 알림 숫자. 입력 중인 글자 · 스크롤 유지)

### 3. 주소 → 페이지 (`App.jsx`)
```jsx
const PAGES = { home: Home, board: Board, post: Post, contest: Contest, recruit: Recruit, team: Team, mypage: MyPage, admin: Admin, u: UserPage };
```
주소는 예전과 같음 (`#board`, `#post/3`, `#u/코드`). 주소가 바뀌면(`hashchange`) 다시 그림.

### 4. 버튼
```jsx
<button className="btn r" data-a="applyOk" data-id={t.id} onClick={on}>지원하기</button>
```
`on` → `act("applyOk", 버튼)` → `act.jsx`의 `case "applyOk"`. 예전 `data-a` 이름을 그대로 써서 문서 · 발표 자료의 버튼 이름이 다 통함.
`adm` · `nx` · `iv` · `cm` · `ds` · `ac` · `rs` · `fv` · `ld`로 시작하는 이름은 그 기능 파일의 `…Act`로 넘김 (예전과 같음).

### 5. 팝업 창
`openM(<JSX/>, 너비)`로 열고 `closeM()`으로 닫음. 열 때마다 새로 그려서(`key`) 앞 창의 입력이 남지 않음.
내용이 실시간으로 바뀌는 창(🔔 알림 · 별점)은 그 컴포넌트 안에서 `useStore()`를 불러 스스로 다시 그림.

### 6. 입력 칸
입력 칸은 React가 값을 쥐지 않는 방식(uncontrolled, `defaultValue`)이라 예전처럼 `$("#aid").value`로 읽음.
모집 직무 편집기만 `useState`로 상태를 가짐 (체크 · 인원 · 다 구함이 서로 연결되어서).

### 7. 채팅 스크롤 (`Team.jsx`의 `Msgs`)
`useRef` + `useLayoutEffect`: 맨 아래를 보고 있으면 새 메시지가 올 때 맨 아래로, 위로 올려 읽는 중이면 그대로.

## 예상 질문

- **왜 React?** 화면이 18개 파일 · 1,200줄이 되면서 HTML 글자를 이어 붙이는 방식은 ① 이스케이프 실수(XSS) 위험 ② 화면 전체를 다시 그려 입력 · 스크롤을 직접 지켜야 함 ③ 전역 함수 · 불러오는 순서에 의존했음. React는 컴포넌트 · import로 나누고, 바뀐 부분만 고치고, 글자를 자동으로 안전하게 넣어 줌
- **Vite는?** 개발할 때는 고치면 바로 반영되는 개발 서버, 배포할 때는 JSX를 브라우저가 읽는 JS로 바꾸고 하나로 묶어 줄이는 도구. 결과물은 그냥 정적 파일이라 Express · Nginx가 그대로 보냄
- **가상 DOM?** React는 새 화면을 먼저 메모리(가상 DOM)에 그려 보고, 예전 것과 비교해서 달라진 부분만 실제 화면(DOM)에 반영함
- **서버도 바뀌었나?** 아니요. API · DB는 그대로. `middleware/public.js`가 `client/dist`를 보내도록만 바뀜. Nginx는 `/assets/`를 직접 보냄
- **SEO / 서버 렌더링?** 로그인 후 쓰는 서비스라 화면은 브라우저에서 그림 (CSR). 첫 화면 html은 `#root` 한 칸
