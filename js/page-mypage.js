// 마이페이지 화면: 프로필, 지원 현황, 캘린더 모으기, 완료된 프로젝트, 후기

// myEv() = 마이페이지 캘린더에 찍을 일정 모으기
//   참여 중인 팀의 일정(빨강) + 지원한 팀 공모전 마감일(참여 중 빨강 · 대기 주황 · 확인 요망 파랑) + 내가 만든 팀의 일정
function myEv(){const ev=[];S.apps.forEach(a=>{const t=TM.find(x=>x.id===a.tid);if(!t)return;const c=ctOf(t);
if(a.st==="a")room(t.id).ev.forEach(e=>ev.push({d:e.d,t:t.name+" · "+e.t,c:"var(--red)"}));
if(c.d)ev.push({d:c.d,t:c.t+" 마감",c:a.st==="a"?"var(--red)":a.st==="w"?"#f08a00":"#2b6de0"})});
TM.filter(t=>t.mine).forEach(t=>room(t.id).ev.forEach(e=>ev.push({d:e.d,t:t.name+" · "+e.t,c:"var(--red)"})));return ev}
// avatar(회원 ID, 사진 버전, 이름, 크기) = 동그란 프로필 사진. 사진이 없으면 이름 첫 글자
function avatar(uid,v,n,px){const st=`width:${px}px;height:${px}px;border-radius:50%;flex:none;object-fit:cover;background:var(--soft);color:var(--mute);display:inline-grid;place-items:center;font-weight:700;font-size:${Math.round(px*.4)}px`;
return v?`<img src="/api/photos/${encodeURIComponent(uid)}?v=${v}" alt="${E(n)} 프로필 사진" style="${st}">`:`<span style="${st}" aria-hidden="true">${E((n||"?")[0])}</span>`}
// pMy() = 마이페이지 화면 (#mypage)
//   순서: [받은 팀 초대] → [개인 프로필 | 지원 현황] → 캘린더 모으기 → [대시보드 3칸] → [내 초대 링크] → 완료된 프로젝트 → 받은 후기
//   ivBox · ivLinkCard = invite.js / dashRow = dashboard.js
//   P = 내 프로필(S.prof), tn(번호) = 팀 이름
function pMy(){if(!S.user)return need("마이페이지");const u=S.user,P=S.prof,tn=id=>TM.find(x=>x.id===id).name;
// grp(상태, 제목) = '내가 지원한 팀'의 묶음 하나 (a 현재 참여 중 · w 대기 · c 확인 요망)
const grp=(st,lab)=>{const l=S.apps.filter(a=>a.st===st&&!(st==="a"&&TM.find(t=>t.id===a.tid).done)); /* 완료된 팀은 아래 완료된 프로젝트로 */return `<div class="sh">${lab} (${l.length})</div>`+(l.map(a=>`<div class="it"><div><b>${E(tn(a.tid))}</b><span class="m">${E(a.role)} 지원${a.st==="c"?" · 결과: "+(a.res==="합"?"합격":"불합격"):""}</span></div>${st==="w"?`<span class="m">팀장 결정 대기 중</span>`:st==="c"?`<span style="white-space:nowrap">${a.res==="합"?`<button class="btn sm o" data-a="skip" data-id="${a.tid}">불참여</button> `:""}<button class="btn sm r" data-a="confirm" data-id="${a.tid}">${a.res==="합"?"합격 확인 · 참여":"확인"}</button></span>`:`<a class="red" href="#team">팀채팅</a>`}</div>`).join("")||`<p class="empty" style="padding:6px 0">없음</p>`)};
// avg = 받은 별점 평균, ev = 캘린더 일정, myT = 내가 만든 팀들
const avg=S.rv.length?S.rv.reduce((a,r)=>a+r.s,0)/S.rv.length:0,ev=myEv(),myT=TM.filter(t=>t.mine);
return `<div class="in"><h2 class="pt">마이페이지</h2>${ivBox()}<div class="two">
<div class="box"><div style="display:flex;gap:14px;align-items:center">${avatar(u.id,P.photo,u.name,72)}<div><b style="font-size:18px">개인 프로필</b><p class="m" style="margin:2px 0 6px">${E(u.name)} · ${E(u.id)} · ${E(u.email)}</p><button class="btn sm o" data-a="phPick">${P.photo?"사진 바꾸기":"사진 올리기"}</button>${P.photo?` <button class="btn sm o" data-a="phDel">사진 지우기</button>`:""}<div style="margin-top:6px">${acBtns()/* [내 계정] account.js */}</div></div></div>
<label for="aff">소속</label><div class="row" style="margin:0"><input id="aff" value="${E(P.aff)}" placeholder="예: 한국대학교 디자인학과"><button class="btn sm" data-a="affSave">저장</button></div>
<div class="sh">수상내역</div>${P.aw.map((w,i)=>`<div class="it"><span>${E(w)}</span><button class="btn sm o" data-a="awDel" data-i="${i}">삭제</button></div>`).join("")||`<p class="empty" style="padding:6px 0">없음</p>`}<div class="row"><input id="awi" placeholder="예: 2025 교내 해커톤 대상"><button class="btn sm" data-a="awAdd">추가</button></div>
<div class="sh">경력 · 자격증</div>${P.car.map((w,i)=>`<div class="it"><span>${E(w)}</span><button class="btn sm o" data-a="carDel" data-i="${i}">삭제</button></div>`).join("")||`<p class="empty" style="padding:6px 0">없음</p>`}<div class="row"><input id="cari" placeholder="예: 정보처리기사 (2025.06), ○○ 인턴 3개월"><button class="btn sm" data-a="carAdd">추가</button></div>
<div class="sh">포폴 / 작업물</div>${P.pf.map((p,i)=>`<div class="it"><a href="${E(p.u)}" target="_blank" rel="noopener"><b>${E(p.t)}</b><span class="m">${E(p.u)}</span></a><button class="btn sm o" data-a="pfDel" data-i="${i}">삭제</button></div>`).join("")||`<p class="empty" style="padding:6px 0">없음</p>`}<div class="row"><input id="pft" placeholder="제목"><input id="pfu" placeholder="링크 (https://…)"><button class="btn sm" data-a="pfAdd">추가</button></div></div>
<div class="box"><b style="font-size:18px">지원 현황</b>
<div style="margin-top:12px;padding:8px 12px;background:var(--soft);border-radius:4px;font-weight:700">📤 내가 지원한 팀</div>${grp("a","현재 참여 중")}${grp("w","대기")}${grp("c","확인 요망")}
<div style="border-top:2px solid var(--ink);margin:22px 0 0"></div>
<div style="margin-top:16px;padding:8px 12px;background:var(--soft);border-radius:4px;font-weight:700">📥 내가 만든 팀 (${myT.length})</div>
${myT.length?"":`<p class="empty" style="padding:6px 0">만든 팀이 없어요. 게시판의 <a class="red" href="#recruit">모집글 작성</a> 버튼으로 팀을 만들어 보세요.</p>`}${myT.map(t=>{const c=ctOf(t),l=S.recv.filter(r=>r.tid===t.id);return `<div style="border:1px solid var(--line);border-radius:6px;padding:12px 14px;margin-top:12px"><b style="font-size:16px">${E(t.name)}</b> <span class="lv l${t.lv}">${LV[t.lv]}</span>${t.blinded?` <span class="red" style="font-size:12px">블라인드됨</span>`:""}${t.done?` <span class="st c">완료</span>`:`<span style="float:right;display:flex;gap:6px">${pStatBtn(t,"btn sm o","")}${t.mem.length>1?`<button class="btn sm r" data-a="doneP" data-id="${t.id}">프로젝트 완료</button>`:""}</span>`}<span class="m" style="display:block">${E(c.t)} · 팀원 ${t.mem.length}/${t.max}</span>
<div class="sh" style="margin-top:8px">받은 신청서 (${l.length})</div>${l.map(r=>{const i=S.recv.indexOf(r);return `<div class="it"><div><b>${E(r.n)} <span class="rl">${E(r.role)}</span></b><span class="m">${E(r.intro)}</span></div><span style="white-space:nowrap"><button class="btn sm o" data-a="pv" data-i="${i}">프로필 보기</button> <button class="btn sm r" data-a="recv" data-i="${i}" data-v="1">합격</button> <button class="btn sm o" data-a="recv" data-i="${i}" data-v="0">불합격</button></span></div>`}).join("")||`<p class="empty" style="padding:6px 0">새 신청서가 없어요.</p>`}</div>`}).join("")}</div></div>
<div class="box" style="margin-top:20px"><b style="font-size:18px">캘린더 모으기</b> <span class="m">참여 중 <i style="color:var(--red)">●</i> 대기 <i style="color:#f08a00">●</i> 확인 요망 <i style="color:#2b6de0">●</i></span><div class="two" style="margin-top:10px"><div>${grid(S.mm,ev,S.sel)}</div><div>${evList(ev)}</div></div></div>
${dashRow()}${ivLinkCard()}
<div class="box" style="margin-top:20px"><b style="font-size:18px">완료된 프로젝트</b> <span class="m">함께한 팀원에게 후기를 남겨 보세요.</span>${S.done.map(p=>`<div style="border:1px solid var(--line);border-radius:6px;padding:14px 16px;margin-top:14px"><div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap"><div><span class="st c">완료</span><b>${E(p.name)}</b><span class="m" style="display:block">${E(p.comp)} · ${E(p.role)} 담당 · ${p.end.replace(/-/g,".")} 종료${p.res?" · "+E(p.res):""}</span></div></div>
<div class="sh" style="margin-top:10px">팀원 (${p.mem.length})</div>${p.mem.map(m=>{const g=S.gv.find(x=>x.p===p.id&&x.u===m.u);return `<div class="it"><div><b>${E(m.n)} <span class="rl">${E(m.r)}</span></b>${g?`<span class="stars">${"★".repeat(g.s)}${"☆".repeat(5-g.s)}</span> <span class="m">${E(g.t)}</span>`:`<span class="m">${m.can?"아직 후기를 남기지 않았어요.":"후기를 남길 수 없는 회원이에요."}</span>`}</div>${g?`<button class="btn sm o" data-a="rvDel" data-p="${p.id}" data-u="${E(m.u)}" data-n="${E(m.n)}">후기 삭제</button>`:m.can?`<button class="btn sm r" data-a="rvW" data-p="${p.id}" data-u="${E(m.u)}">후기 쓰기</button>`:""}</div>`}).join("")}</div>`).join("")||`<p class="empty">완료된 프로젝트가 없어요.</p>`}</div>
<div class="box" style="margin-top:20px"><b style="font-size:18px">받은 후기 / 별점</b> <span class="stars">${avg?"★ "+avg.toFixed(1):""}</span>${S.rv.map(r=>`<div class="it"><div><b>${E(r.w)} <span class="stars">${"★".repeat(r.s)}${"☆".repeat(5-r.s)}</span></b><span class="m">${r.team?E(r.team)+" · ":""}${E(r.t)}</span></div></div>`).join("")||`<p class="empty">받은 후기가 없어요.</p>`}</div></div>`}
// rvM(완료 프로젝트 번호, 팀원 ID) = 후기 쓰기 창 (별점 + 내용). 등록하면 서버에 저장됨
function rvM(pid,u){const p=S.done.find(x=>x.id===pid),n=p.mem.find(m=>m.u===u).n;S.rate=5;openM(`<h3 style="margin:0 0 2px">${E(n)}님에게 후기 남기기</h3><p class="m" style="margin:0">${E(p.name)} · ${E(p.comp)}</p><label>별점</label><div class="rate">${[1,2,3,4,5].map(k=>`<button type="button" data-a="rate" data-v="${k}" class="on" aria-label="${k}점">★</button>`).join("")}</div><label for="rvt">후기</label><textarea id="rvt" rows="4" placeholder="함께 작업하면서 좋았던 점을 적어 주세요."></textarea><div class="row" style="justify-content:flex-end"><button class="btn o" data-a="close">취소</button><button class="btn r" data-a="rvOk" data-p="${pid}" data-u="${E(u)}" data-n="${E(n)}">등록하기</button></div>`)}


// ───────── 프로필 저장 / 불러오기 (API 연결 자리) ─────────
// 서버(/api/me/profile)에 저장하고 불러와서 새로고침해도 남아 있음
// S.prof 모양: { aff: "소속", aw: ["수상내역"], car: ["경력·자격증"], pf: [{ t: "제목", u: "링크" }] }

// 프로필 버튼을 누를 때마다 불러.
function mpSaveProf(msg){
  api("/api/me/profile", "PUT", S.prof)   // 지금 프로필을 통째로 서버에 저장
    .then(() => toast(msg))               // 성공하면 "추가했어요" 같은 메시지
    .catch(e => toast(e.message));        // 실패하면 서버가 보낸 에러 메시지
}

// 완료된 프로젝트(S.done) · 내가 남긴 후기(S.gv) · 받은 후기(S.rv)를 서버에서 가져옴 (loadAll이 부름)
function mpLoadRv(){
  if(!S.user){S.done=[];S.gv=[];S.rv=[];return}
  Promise.all([api("/api/my/done"), api("/api/my/reviews")])
    .then(([done, rv]) => { S.done = done; S.gv = rv.given; S.rv = rv.recv; render(); })
    .catch(e => toast(e.message));
}

// 로그인한 뒤 / 새로고침할 때 내 프로필을 서버에서 가져옴
function mpLoadProf(){
  if(!S.user){S.prof={aff:"",aw:[],car:[],pf:[]};return}
  api("/api/me/profile")                  // 서버에서 내 프로필 받아 오기
    .then(p => { S.prof = p; render(); }) // 받은 걸 S.prof에 넣고 화면 다시 그리기
    .catch(e => toast(e.message));
}
