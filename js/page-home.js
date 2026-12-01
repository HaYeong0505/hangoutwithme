// 메인(홈): 소개 → 주요 공모전(슬라이드) → 현재 모집 중인 팀(슬라이드) → 내 캘린더(마이페이지와 같은 데이터)
// 팀 코드의 데이터·도우미를 그대로 사용: C, TM, S, E, dd, md, dn, rl, teamCard, myEv, grid, evList

const ddc=d=>{const n=dn(d);return n<0?"closed":n<=7?"hot":""};                       // 마감 임박(7일 이내) hot / 마감 closed
const cs=()=>C.filter(c=>!c.u&&c.d).sort((a,b)=>(dn(a.d)<0)-(dn(b.d)<0)||dn(a.d)-dn(b.d));   // 마감 안 된 것 먼저, 빠른 순
const open_=()=>TM.filter(t=>t.mem.length<t.max);                                      // 현재 모집 중인 팀(정원 안 찬 팀)
const hCard=c=>{const n=TM.filter(t=>t.cid===c.id&&t.mem.length<t.max).length;
return `<a class="card cc" href="#contest/${c.id}"><div class="top"><span class="dday ${ddc(c.d)}">${dd(c.d)}</span>${c.h?`<span class="m">${E(c.h)}</span>`:""}</div><h3>${E(c.t)}</h3><p class="desc">${E(c.info)}</p><div>${rl(c.roles)}</div><span class="m">모집 중인 팀 ${n}개 · 마감 ${md(c.d)}</span></a>`};

// 옆으로 넘기는 슬라이드: id는 #id 로 스크롤 대상을 찾는 용도 (이전/다음 버튼은 data-a="sl")
const slider=(id,items,empty)=>items.length?`<div class="track" id="${id}">${items.join("")}</div>`:`<p class="empty">${empty}</p>`;
const slBtn=id=>`<div class="sl"><button type="button" data-a="sl" data-k="${id}" data-v="-1" aria-label="이전">‹</button><button type="button" data-a="sl" data-k="${id}" data-v="1" aria-label="다음">›</button></div>`;

function homeCal(){
if(!S.user)return `<div class="box"><p class="m" style="margin:0 0 10px">로그인하면 참여 중·대기 중인 팀의 일정과 공모전 마감일이 여기에 모여요.</p><button class="btn r" data-a="login">로그인</button></div>`;
const ev=myEv(),pre=`${S.mm.y}-${String(S.mm.m+1).padStart(2,"0")}`;      // 마이페이지와 같은 일정(myEv)·같은 월(S.mm)
return `<div class="box"><div class="lg"><span>참여 중 <i style="color:var(--red)">●</i></span><span>대기 <i style="color:#f08a00">●</i></span><span>확인 요망 <i style="color:#2b6de0">●</i></span></div><div class="two"><div>${grid(S.mm,ev,S.sel)}</div><div>${evList(ev.filter(e=>e.d.startsWith(pre)))}</div></div></div>`}

function pHome(){return `<div class="hero"><div class="in"><h1>나에게 딱 맞는 팀원,<br>내가 고르는 팀</h1><p>모집글마다 초급·중급·고급 단계와 분야 태그가 표시돼요.<br>나에게 완벽한 팀에 지원해 보세요.</p><a class="btn w" href="#board">모집글 보러가기</a>${S.user?"":` <a class="btn ow" href="#" data-a="join">회원가입</a>`}</div></div>
<div class="in">
<section class="sec"><div class="tit"><i>주</i><i>요</i><span>공모전</span>${slBtn("slC")}<a href="#contest">더보기 ›</a></div>${slider("slC",cs().map(hCard),"등록된 공모전이 없어요.")}</section>
<section class="sec"><div class="tit"><i>모</i><i>집</i><i>중</i><span>현재 모집 중인 팀</span>${slBtn("slT")}<a href="#board">더보기 ›</a></div>${slider("slT",open_().map(t=>teamCard(t)),"지금 모집 중인 팀이 없어요.")}</section>
<section class="sec"><div class="tit"><i>캘</i><i>린</i><i>더</i><span>내 일정 모아보기</span><a href="#mypage">마이페이지 ›</a></div>${homeCal()}</section>
</div>`}
