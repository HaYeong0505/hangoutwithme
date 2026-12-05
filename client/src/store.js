// [상태 저장소] 화면에 필요한 데이터를 한곳에 모아 두는 곳 (예전 js/data.js)
// React 연결: 데이터를 바꾼 뒤 render() 또는 softRender()를 부르면 → emit → useStore()를 쓰는 컴포넌트가 다시 그려짐
//   render()     = 화면 본문을 새로 그림 (입력 칸도 비워짐. 예전 main.js의 render와 같은 효과)
//   softRender() = 입력 중인 글자 · 스크롤은 그대로 두고 바뀐 부분만 다시 그림 (채팅 자동 갱신 등)
import { useSyncExternalStore } from "react";

// LV = 참여 수준 이름 · T = 오늘(자정) · GR = 포스터 배경색 4가지 · RPR = 신고 사유 (lib/config.js의 REPORT_REASONS와 같게)
export const LV = { 1: "초보", 2: "중급", 3: "고급" };
export const T = new Date(new Date().toDateString());
export const GR = ["#3a6df0,#7b3ff0", "#f0623a,#f0a13a", "#10a58a,#2b6de0", "#d6264a,#7b2ff0"];
export const RPR = ["스팸·홍보", "욕설·비방", "허위 정보", "부적절한 내용", "기타"];

// C = 공모전 목록 (/api/contests) · TM = 모집글 목록 (/api/posts) · R[팀 번호] = 팀채팅 방 내용
export const C = [];
export const TM = [];
export const R = {};
export const EMPTY_ROOM = { nt: [], msgs: [], lib: [], vt: [], ev: [], av: [], loading: 1 };

// S = 화면 상태
//   user 로그인한 사람 · am 로그인 창 탭(in/up) · f 게시판 단계 탭 · bc·bq 게시판 공모전·검색어 · cr·cs 주요공모전 직군·정렬
//   ctr 공모전 상세 직군 필터 · pre 모집글 작성 때 미리 고를 공모전 · edit 수정 중인 모집글 번호
//   tid 지금 보는 팀채팅 · tt 팀채팅 탭 · lf 자료 필터 · cm/mm 팀채팅/마이페이지 캘린더 연·월 · sel 고른 날짜 · avd 시간 조율 날짜 · rate 후기 별점
//   apps 내 지원 · recv 받은 신청서 · prof/rv/done/gv 마이페이지 · adm 관리자 화면 데이터
//   ann/noti 공지·알림 · inv/ivt/upg 초대 · dash 대시보드 · fav/fvOnly 찜
export const S = {
  user: null, am: "in", f: 0, bc: 0, bq: "", cr: "전체", cs: "d", ctr: "전체", pre: "", edit: 0,
  tid: 1, tt: "nt", lf: "전체", cm: { y: T.getFullYear(), m: T.getMonth() }, mm: { y: T.getFullYear(), m: T.getMonth() }, sel: "", avd: "", rate: 5,
  apps: [], recv: [], prof: { aff: "", aw: [], car: [], pf: [] }, rv: [], done: [], gv: [], adm: null,
  ann: [], noti: { list: [], unread: 0 }, inv: [], ivt: {}, upg: {}, dash: null, fav: new Set(), fvOnly: false,
  gen: 0, // render()마다 1씩 늘어남 → 본문을 새로 그리게 하는 열쇠(key)
};

// ---- 다시 그리기 신호 (React의 useSyncExternalStore로 연결) ----
let ver = 0;
const subs = new Set();
const emit = () => { ver++; subs.forEach(f => f()); };
export const render = () => { S.gen++; emit(); };
export const softRender = emit;
export const useStore = () => useSyncExternalStore(f => { subs.add(f); return () => subs.delete(f); }, () => ver);

// ---- 팝업 창 · 아래쪽 알림 ----
// openM(JSX, 너비) = 가운데 팝업 창 열기 / closeM() = 닫기. 열 때마다 새로 그림(key)
export const UI = { modal: null, mk: 0, toast: "", toastOn: false, ctx: null };
export function openM(node, w) { UI.modal = { node, w: w || "" }; UI.mk++; emit(); }
export function closeM() { if (UI.modal) { UI.modal = null; emit(); } }
// toast("메시지") = 화면 아래에 2.2초 동안 알림
let toastTimer;
export function toast(m) { UI.toast = m; UI.toastOn = true; emit(); clearTimeout(toastTimer); toastTimer = setTimeout(() => { UI.toastOn = false; emit(); }, 2200); }

// ---- 자주 쓰는 계산 ----
// 지금 주소 → [페이지, 번호] (예: "#post/3" → ["post", "3"])
export const route = () => (location.hash.slice(1) || "home").split("/");
export const isAdmin = () => !!S.user && S.user.role === "admin";
// ctOf(모집글) = 그 모집글의 공모전 정보 / cidOf = 공모전 번호 (없으면 0)
export const ctOf = t => C.find(c => c.t === t.ctitle) || { t: t.ctitle, h: "", d: "", info: "", roles: [] };
export const cidOf = t => (C.find(c => c.t === t.ctitle) || {}).id || 0;
// myApp(모집글 번호) = 내가 그 팀에 지원한 기록
export const myApp = id => S.apps.find(a => a.tid === id);
// myTeams() = 내가 팀장이거나 참여 중인 팀
export const myTeams = () => TM.filter(t => t.mine || (myApp(t.id) || {}).st === "a");
