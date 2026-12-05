// ★ 화면 전체의 뼈대 (예전 index.html의 칸들 + main.js의 render)
//   맨 위 줄(로그인/로그아웃) → 로고 · 메뉴 · 📢🔔 → 홈 공지 줄 → 본문(주소에 맞는 페이지) → 아래 안내 → 팝업 창 · 알림 · 우클릭 메뉴
import { useLayoutEffect } from "react";
import { S, UI, useStore, route, isAdmin } from "./store";
import { on } from "./act";
import { HdIcons, NtBar } from "./features/notice";
import { Home } from "./pages/Home";
import { Board, Post, Recruit } from "./pages/Board";
import { Contest } from "./pages/Contest";
import { Team } from "./pages/Team";
import { MyPage } from "./pages/MyPage";
import { Admin } from "./pages/Admin";
import { UserPage } from "./features/invite";

// 주소 → 페이지 연결표 (예: #mypage → MyPage). 없는 주소면 홈. u = 회원 고유 링크 화면 (#u/코드)
const PAGES = { home: Home, board: Board, post: Post, contest: Contest, recruit: Recruit, team: Team, mypage: MyPage, admin: Admin, u: UserPage };

export default function App() {
  useStore(); // 저장소가 바뀌면(emit) 이 컴포넌트가 다시 그려짐
  const [h, q] = route(), onTab = h === "post" || h === "recruit" ? "board" : h; // 상세·모집글 작성은 게시판 메뉴에 속함
  if (!isAdmin()) S.adm = null;
  const Page = PAGES[h] || Home;
  const menu = [["board", "게시판"], ["contest", "주요공모전"], ["team", "팀채팅"], ["mypage", "마이페이지"], ...(isAdmin() ? [["admin", "관리자"]] : [])];
  // 주소가 바뀌면 맨 위로
  useLayoutEffect(() => { scrollTo(0, 0); }, [location.hash]);
  const m = UI.modal, cx = UI.ctx;
  return <>
    <div className="roof"><div className="in" id="auth">{S.user
      ? <><span>{S.user.name}님</span><a href="#" data-a="logout" onClick={on}>로그아웃</a>{!isAdmin() && <a href="#" data-a="quit" onClick={on}>회원탈퇴</a>}</>
      : <><a href="#" data-a="login" onClick={on}>로그인</a><a href="#" data-a="join" onClick={on}>회원가입</a></>}</div></div>
    <div className="gnbw"><div className="in gnb"><a className="logo" href="#home"><img src="/logo.png" alt="행아웃윗미" /></a>
      <nav className="menu" id="menu">{menu.map(([k, n]) => <a key={k} href={"#" + k} className={onTab === k ? "on" : ""}>{n}</a>)}</nav>
      <div className="hdi" id="hdi"><HdIcons /></div></div></div>
    <div id="ntbar"><NtBar /></div>
    {/* 본문: render()마다 S.gen이 바뀌어 새로 그려짐 (입력 칸 초기화). softRender()는 그대로 두고 바뀐 곳만 */}
    <main id="app" key={location.hash + "|" + S.gen}><Page q={q} /></main>
    <footer><div className="in">행아웃윗미©2026&nbsp; | &nbsp;hangoutwithme.team@gmail.com</div></footer>
    {/* 팝업 창 (store.js의 openM으로 열기) / 아래쪽 알림 (toast) */}
    <div className={"md" + (m ? " on" : "")} id="md"><div className="bx" id="bx" style={{ maxWidth: m ? m.w : "" }} key={UI.mk}>{m && m.node}</div></div>
    <div className={"toast" + (UI.toastOn ? " on" : "")} id="toast">{UI.toast}</div>
    {/* 채팅 말풍선 우클릭 메뉴 (다른 사람 메시지에만 '신고하기') */}
    <div className={"ctx" + (cx ? " on" : "")} role="menu" style={cx ? { left: Math.min(cx.x, innerWidth - 168), top: Math.min(cx.y, innerHeight - 56) } : {}}>
      {cx && <button role="menuitem" data-a="msgReport" data-mid={cx.mid} onClick={on} autoFocus>🚩 신고하기</button>}</div>
  </>;
}
