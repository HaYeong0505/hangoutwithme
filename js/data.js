// 예시 데이터와 화면 상태(S): 공모전(C), 팀 모집글(TM), 내 지원·후기·완료 프로젝트, 팀채팅 방(room)
// 모집글(TM)·내 지원(S.apps)·받은 신청서(S.recv)는 서버에서 불러옴 (actions.js의 loadAll)

// LV = 참여 수준 이름 (1 초보, 2 중급, 3 고급)
// T = '오늘' 날짜 (D-day 계산 기준). [공모전 관리] 관리자가 실제 공모전을 넣으므로 실제 오늘 날짜(자정)를 씀
// GR = 공모전 포스터 배경 그라데이션 색 4가지 (순서대로 돌아가며 씀)
const LV={1:"초보",2:"중급",3:"고급"},T=new Date(new Date().toDateString()),GR=["#3a6df0,#7b3ff0","#f0623a,#f0a13a","#10a58a,#2b6de0","#d6264a,#7b2ff0"];
// 공모전 목록: p 접수 시작 · d 마감 · who 참가 대상 · prize 시상 · url 요강 링크 ([주요공모전] 상세에 보임)
// [공모전 관리] 이제 서버(/api/contests)에 저장됨. 관리자가 등록·수정·삭제하고, 화면은 loadC()로 받아서 여기 채움
const C=[];
const TM=[]; // 서버(/api/posts)에서 받아 채움 (t.desc = 팀 설명, t.cid = 공모전 번호)
// 모집글의 공모전 정보: 목록(C)에 있으면 그 정보를, 없으면 이름만 씀 (직접 입력한 공모전은 id가 없음)
const ctOf=t=>C.find(c=>c.t===t.ctitle)||{t:t.ctitle,h:"",d:"",info:"",roles:[]};
// cidOf(모집글) = 그 모집글의 공모전 번호 (목록 C에 없는 공모전이면 0)
const cidOf=t=>(C.find(c=>c.t===t.ctitle)||{}).id||0;
const RPR=["스팸·홍보","욕설·비방","허위 정보","부적절한 내용","기타"]; // 신고 사유 (lib/config.js의 REPORT_REASONS와 같아야 함)
// S = 화면 상태를 모아 두는 곳 (새로고침하면 처음으로 돌아감)
//   user 로그인한 사람(없으면 null) · am 로그인 창 탭(in 로그인 / up 회원가입) · f 게시판 단계 탭
//   tid 지금 보는 팀채팅 번호 · tt 팀채팅 탭 · lf 자료 필터 · cm/mm 팀채팅/마이페이지 캘린더의 연·월 (m은 0부터: 10 = 11월)
//   sel 캘린더에서 고른 날짜 · rate 후기 별점
// bc·bq = 게시판 공모전 필터·검색어, cr·cs = 주요공모전 직군 필터·정렬, ctr = 공모전 상세의 팀 직군 필터, pre = 모집글 작성 시 미리 채울 공모전
const S={user:null,am:"in",f:0,bc:0,bq:"",cr:"전체",cs:"d",ctr:"전체",pre:"",tid:1,tt:"nt",lf:"전체",cm:{y:T.getFullYear(),m:T.getMonth()},mm:{y:T.getFullYear(),m:T.getMonth()},sel:"",rate:5,
// apps = 내가 지원한 팀들, recv = 내 팀에 들어온 신청서 (둘 다 서버에서 받음)
apps:[],recv:[],
// 마이페이지(프로필·받은 후기·완료된 프로젝트·남긴 후기)는 빈 상태로 시작
prof:{aff:"",aw:[],car:[],pf:[]},rv:[],done:[],gv:[]};
// 팀채팅 방(R[모집글 id]): 서버(/api/teams/:id)에서 불러옴. 아직 안 불러왔으면 빈 방을 돌려주고 불러오기를 시작
const R={},EMPTY_ROOM={nt:[],msgs:[],lib:[],vt:[],ev:[],av:[],loading:1};
const room=t=>{if(!R[t]&&S.user)loadRoom(t);return R[t]||EMPTY_ROOM};
// myApp(모집글 번호) = 내가 그 팀에 지원한 기록 (지원 안 했으면 undefined)
const myApp=id=>S.apps.find(a=>a.tid===id);
