// ★ 시작점: React 앱을 #root에 그리고, 주소 변경 · 키보드 · 자동 갱신을 연결 (예전 js/main.js 아랫부분)
import { createRoot } from "react-dom/client";
import "./style.css";
import App from "./App";
import { S, UI, myTeams, render, softRender, route } from "./store";
import { $ } from "./util";
import { api, loadAll, loadRoom } from "./api";
import { act } from "./act";
import { ENTER } from "./features/account";

createRoot(document.getElementById("root")).render(<App />);

// 주소(# 뒤)가 바뀌면: 작성 중이던 상태를 정리하고 화면을 다시 그림
addEventListener("hashchange", () => {
  if (location.hash !== "#recruit") { S.edit = 0; S.pre = ""; }
  if (location.hash !== "#admin") S.adm = null;
  S.ctr = "전체"; UI.ctx = null; render();
});

// 우클릭 메뉴 닫기: 다른 곳 클릭 · Esc · 스크롤 · 창 크기 변경
const hideCtx = () => { if (UI.ctx) { UI.ctx = null; softRender(); } };
document.addEventListener("click", e => { if (!e.target.closest(".ctx")) hideCtx(); });
addEventListener("scroll", hideCtx, true); addEventListener("resize", hideCtx);

// Enter 키: 채팅 보내기 · 로그인 창 · 탈퇴 창 · 관리자 검색 · 게시판 검색 · 내 계정 창
document.addEventListener("keydown", e => {
  if (e.key === "Escape") return hideCtx();
  if (e.key !== "Enter" || e.isComposing) return; // 한글 입력 중(조합 중) Enter는 무시
  const id = e.target.id, press = k => { const b = $(`[data-a="${k}"]`); if (b && !b.disabled) act(k, b); };
  if (id === "ci") act("send", e.target);
  else if (["aid", "apw", "apw2", "ae", "an"].includes(id)) press("authOk");
  else if (id === "qpw") press("quitOk");
  else if (id === "aq") act("admSearch", e.target); else if (id === "apq") act("admPSearch", e.target);
  else if (id === "bq") act("bsearch", e.target);
  else if (ENTER[id]) press(ENTER[id]);
});

// 팀채팅 화면을 보고 있으면 3초마다 새 내용을 확인 (입력 중인 글자는 그대로)
setInterval(() => { if (S.user && route()[0] === "team" && document.visibilityState === "visible" && myTeams().some(t => t.id === S.tid)) loadRoom(S.tid, true); }, 3000);

// 새로고침해도 로그인 유지: 서버 세션이 살아 있으면 사용자 정보를 받아오고, 모집글 등을 불러옴
api("/api/me").then(u => { S.user = u; }).catch(() => { }).then(loadAll);
