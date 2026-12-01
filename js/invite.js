// [초대] 회원 고유 링크 · 팀장이 링크로 팀에 초대 · 받은 초대 수락/거절
// 회원마다 무작위 8글자 코드(S.user.code)가 있고, 링크는 "…/#u/코드". 아이디·이메일은 링크에 드러나지 않음
// 서버: GET /api/u/:코드 (링크 화면) · POST /api/teams/:pid/invites (팀장이 초대) · GET /api/teams/:pid/invites (보낸 초대)
//       POST /api/teams/:pid/invites/:id/cancel · GET /api/my/invites (받은 초대) · POST /api/invites/:id/accept | decline
// 초대를 받으면 서버가 🔔 알림을 만들고, 🔔 알림 창 맨 위(ivBell)와 마이페이지 맨 위(ivBox)에 수락·거절 카드가 보임

let INV=[];      // 내가 받은 대기 중인 초대
const IVT={};    // 팀장 화면: IVT[팀 번호] = 그 팀이 보낸 초대 {pending, recent} (null = 불러오는 중)
const UPG={};    // 링크 화면: UPG[코드] = /api/u/코드 결과 (null = 불러오는 중)
// myLink() = 내 고유 링크 전체 주소
const myLink=()=>S.user&&S.user.code?location.origin+location.pathname+"#u/"+S.user.code:"";
const IVST={w:"답 기다리는 중",a:"수락",d:"거절",c:"취소함",x:"무효 (정원 참 등)"};

// loadInv() = 받은 초대를 서버에서 받아 INV에 넣음. 바뀌었으면 열려 있는 🔔 창·마이페이지를 다시 그림 (loadAll이 부름 + 30초마다)
function loadInv(){if(!S.user){INV=[];return Promise.resolve()}
return api("/api/my/invites").then(l=>{const ch=JSON.stringify(l)!==JSON.stringify(INV);INV=l;
if(ch){if($("#nfh"))$("#bx").innerHTML=notiBox();if(location.hash==="#mypage")render()}}).catch(()=>{})}
setInterval(()=>{if(S.user&&document.visibilityState==="visible")loadInv()},30000);

// ivCard(초대) = 받은 초대 카드 한 장: 보낸 사람 · 팀 · 맡을 직무 · 공모전(마감) · 30자 메시지 · 팀 보기 / 거절 / 수락
function ivCard(i){const c=ctOf({ctitle:i.ctitle}),bad=i.done?"프로젝트가 끝난 팀이에요":i.full?"팀 정원이 다 찼어요":"";
return `<div class="ivc"><span class="m">${E(i.from)}님이 보낸 팀 초대 · ${ago(i.at)}</span>
<div style="margin:2px 0"><b style="font-size:16px">${E(i.team)}</b> <span class="rl">${E(i.role)}</span></div>
<span class="m">공모전: ${c.id?`<button class="lnk" data-a="ivGo" data-l="#contest/${c.id}">${E(c.t)}</button>`:E(i.ctitle)}${c.d?` · ${dd(c.d)}`:""}</span>
${i.msg?`<p class="ivm">“${E(i.msg)}”</p>`:""}
<div class="row" style="justify-content:flex-end;margin-top:8px">${bad?`<span class="red" style="margin-right:auto;font-size:13px">${bad}</span>`:""}<button class="btn sm o" data-a="ivGo" data-l="#post/${i.pid}">팀 보기</button><button class="btn sm o" data-a="ivNo" data-id="${i.id}">거절</button><button class="btn sm r" data-a="ivYes" data-id="${i.id}" ${bad?"disabled":""}>수락</button></div></div>`}
// ivBell() = 🔔 알림 창 맨 위에 넣는 '받은 팀 초대' 묶음 (notice.js의 notiBox가 부름)
const ivBell=()=>INV.length?`<div class="sh" style="margin-top:0">📨 받은 팀 초대 (${INV.length})</div>${INV.map(ivCard).join("")}<div class="sh">알림</div>`:"";
// ivBox() = 마이페이지 맨 위 '받은 팀 초대' (없으면 안 보임)
const ivBox=()=>INV.length?`<div class="box" style="margin-bottom:20px;border-color:var(--red)"><b style="font-size:18px">📨 받은 팀 초대 (${INV.length})</b>${INV.map(ivCard).join("")}</div>`:"";
// ivLinkCard() = 마이페이지 '내 초대 링크' (복사해서 팀장에게 보내면 초대받을 수 있음)
const ivLinkCard=()=>S.user&&S.user.code&&!isAdmin()?`<div class="box ivl"><div><b>🔗 내 초대 링크</b><p class="m" style="margin:2px 0 0">팀장에게 이 링크를 보내면 팀에 초대받을 수 있어요. 링크를 연 회원에게는 이름과 프로필(소속·경력·수상·포폴·별점)이 보이고, 아이디·이메일은 보이지 않아요.</p></div>
<div class="row" style="margin:0;flex-wrap:nowrap"><input id="mylink" value="${E(myLink())}" readonly aria-label="내 초대 링크" style="min-width:0"><button class="btn sm" data-a="ivCopy">복사</button><button class="btn sm o" data-a="ivGo" data-l="#u/${E(S.user.code)}">미리 보기</button></div></div>`:"";

// ivPanel(방) = 팀채팅 '팀원 관리' 탭 아래쪽: 링크로 초대 보내기 + 보낸 초대 (page-team.js의 memberPanel이 부름)
function ivPanel(r){const t=TM.find(x=>x.id===S.tid);if(!t)return "";
const v=IVT[t.id];if(v===undefined){IVT[t.id]=null;api(`/api/teams/${t.id}/invites`).then(x=>{IVT[t.id]=x}).catch(()=>{IVT[t.id]={pending:[],recent:[]}}).then(()=>{if(location.hash==="#team")softRender()})}
const full=t.mem.length>=t.max,op=openRoles(t),form=t.done?`<p class="m">완료된 프로젝트라 초대할 수 없어요.</p>`:full?`<p class="m">정원이 다 찼어요 (${t.mem.length}/${t.max}). 모집글 수정에서 직무별 인원을 늘리면 초대할 수 있어요.</p>`
:!op.length?`<p class="m">모든 직무를 '다 구함'으로 체크했어요. 모집글 수정에서 체크를 풀면 초대할 수 있어요.</p>`
:`<label for="ivl">회원의 고유 링크</label><input id="ivl" placeholder="예: ${E(location.origin)}/#u/a8F3k2Qz  (회원 마이페이지의 '내 초대 링크')">
<div class="row"><select id="ivr" aria-label="맡길 직무 (다 구한 직무는 빠짐)" style="max-width:160px;flex:none">${op.map(x=>`<option>${E(x)}</option>`).join("")}</select><input id="ivmsg" maxlength="30" placeholder="짧은 메시지 (30자 이내, 선택)" aria-label="초대 메시지"><span class="m" style="white-space:nowrap"><span id="ivc">0</span>/30</span><button class="btn r" data-a="ivSend">초대 보내기</button></div>`;
const row=x=>`<div class="it"><div><b>${E(x.name)} <span class="rl">${E(x.role)}</span></b>${x.msg?`<span class="m">“${E(x.msg)}”</span>`:""}</div><span style="white-space:nowrap" class="m">${x.st==="w"?`${ago(x.at)} <button class="btn sm o" data-a="ivCancel" data-id="${x.id}">초대 취소</button>`:`${IVST[x.st]||x.st} · ${ago(x.at)}`}</span></div>`;
return `<div style="border-top:1px solid var(--line);margin-top:16px;padding-top:12px"><b>📨 링크로 팀원 초대</b> <span class="m">초대받은 사람이 수락하면 고른 직무로 바로 팀에 합류해요.</span>${form}
${v&&v.pending.length?`<div class="sh">답을 기다리는 초대 (${v.pending.length})</div>${v.pending.map(row).join("")}`:""}${v&&v.recent.length?`<div class="sh">최근 처리된 초대</div>${v.recent.map(row).join("")}`:""}</div>`}

// pUser(코드) = 회원 고유 링크 화면 (#u/코드). 로그인 전엔 이름만, 로그인하면 프로필 + (내가 팀장이면) '내 팀에 초대'
function pUser(q){q=String(q||"");const v=UPG[q];
if(v===undefined){UPG[q]=null;api("/api/u/"+encodeURIComponent(q)).then(x=>{UPG[q]=x}).catch(e=>{UPG[q]={err:e.message}}).then(()=>{if(location.hash==="#u/"+q)render()})}
const wrap=h=>`<div class="in" style="max-width:760px"><h2 class="pt">회원 프로필</h2>${h}</div>`;
if(!v)return wrap(`<div class="box"><p class="empty">불러오는 중…</p></div>`);
if(v.err)return wrap(`<div class="box"><p class="empty">${E(v.err)}</p><a class="btn o" href="#home">홈으로</a></div>`);
if(!v.login)return wrap(`<div class="box" style="text-align:center"><div class="ava ava-l">${E((v.name||"?")[0])}</div><h3 style="margin:8px 0 2px">${E(v.name)}</h3><p class="m">로그인하면 프로필을 볼 수 있고, 팀장이라면 이 회원을 내 팀에 초대할 수 있어요.</p><button class="btn r" data-a="login">로그인</button></div>`);
const L=(a,f)=>a.length?a.map(f).join(""):`<p class="empty" style="padding:4px 0">없음</p>`;
const photo=v.photo?`<img class="ava ava-l" src="/api/u/${encodeURIComponent(v.code)}/photo" alt="${E(v.name)} 프로필 사진">`:`<div class="ava ava-l" aria-hidden="true">${E((v.name||"?")[0])}</div>`;
const inv=v.self?`<div class="box" style="margin-top:20px"><b>내 링크예요</b><p class="m" style="margin:4px 0 0">팀장에게 이 주소를 보내면 팀 초대를 받을 수 있어요.</p></div>`
:`<div class="box" style="margin-top:20px"><b>📨 내 팀에 초대하기</b>${v.teams.length?v.teams.map(t=>`<div class="it"><div><b>${E(t.name)}</b><span class="m">${E(t.ctitle)}</span></div>${t.member?`<span class="m">이미 팀원이에요</span>`:t.pending?`<span class="m">초대 답 기다리는 중</span>`:t.full?`<span class="m">정원이 다 찼어요</span>`:!t.need.length?`<span class="m">모든 직무를 다 구했어요</span>`:`<button class="btn sm r" data-a="ivTo" data-pid="${t.id}" data-code="${E(v.code)}">초대하기</button>`}</div>`).join(""):`<p class="m" style="margin:6px 0 0">내가 팀장인 진행 중인 팀이 없어서 초대할 수 없어요. 게시판에서 모집글을 먼저 만들어 보세요.</p>`}</div>`;
return wrap(`<div class="box"><div style="display:flex;gap:16px;align-items:center">${photo}<div><h3 style="margin:0">${E(v.name)}</h3><span class="m">${v.rating?`<span class="stars">★ ${v.rating.toFixed(1)}</span> · 후기 ${v.reviews}개`:"받은 후기 없음"}${v.aff?" · "+E(v.aff):""}</span></div></div>
<div class="sh">경력 · 자격증</div>${L(v.car,x=>`<div class="it" style="padding:6px 0">${E(x)}</div>`)}
<div class="sh">수상내역</div>${L(v.aw,x=>`<div class="it" style="padding:6px 0">${E(x)}</div>`)}
<div class="sh">포폴 / 작업물</div>${L(v.pf,p=>`<div class="it" style="padding:6px 0"><a class="red" href="${E(p.u)}" target="_blank" rel="noopener noreferrer">${E(p.t)}</a></div>`)}</div>${inv}`)}

// ivToM(팀 번호, 코드) = 링크 화면에서 '초대하기' 누르면 뜨는 창 (맡길 직무 + 30자 메시지)
function ivToM(pid,code){const t=TM.find(x=>x.id===pid),v=UPG[code];if(!t||!v)return;
openM(`<h3 style="margin:0 0 2px">${E(v.name)}님을 팀에 초대</h3><p class="m" style="margin:0">${E(t.name)} · ${E(t.ctitle)}</p><label for="ivr2">맡길 직무</label><select id="ivr2">${openRoles(t).map(x=>`<option>${E(x)}</option>`).join("")}</select><label for="ivmsg2">짧은 메시지 (30자 이내, 선택) <span class="m"><span id="ivc2">0</span>/30</span></label><input id="ivmsg2" maxlength="30" placeholder="예: 같이 대상 받아봐요!"><div class="row" style="justify-content:flex-end"><button class="btn o" data-a="close">취소</button><button class="btn r" data-a="ivToOk" data-pid="${pid}" data-code="${E(code)}">초대 보내기</button></div>`)}
// 메시지 글자 수 표시
document.addEventListener("input",e=>{const id=e.target.id;if(id==="ivmsg"&&$("#ivc"))$("#ivc").textContent=[...e.target.value].length;if(id==="ivmsg2"&&$("#ivc2"))$("#ivc2").textContent=[...e.target.value].length});

// ---- 버튼 동작 (actions.js의 act가 'iv'로 시작하는 이름을 여기로 넘김) ----
function ivAct(a,b){const d=b.dataset;
const fail=e=>{b.disabled=false;toast(e.message)};
switch(a){
case"ivGo":closeM();if(location.hash===d.l)render();else location.hash=d.l;return; // 창 닫고 그 화면으로
case"ivCopy":{const x=$("#mylink");x.select();(navigator.clipboard?navigator.clipboard.writeText(x.value):Promise.reject()).then(()=>toast("링크를 복사했어요. 팀장에게 보내 주세요."),()=>{document.execCommand("copy");toast("링크를 복사했어요.")});return}
// 팀장: 팀채팅 '팀원 관리'에서 링크 붙여넣어 초대
case"ivSend":{const link=$("#ivl").value.trim(),msg=$("#ivmsg").value.trim();if(!link)return toast("초대할 회원의 고유 링크를 붙여넣어 주세요.");if([...msg].length>30)return toast("메시지는 30자 이내로 적어 주세요.");
b.disabled=true;return api(`/api/teams/${S.tid}/invites`,"POST",{link,role:$("#ivr").value,msg}).then(j=>{toast(j.name+"님에게 초대를 보냈어요.");$("#ivl").value="";$("#ivmsg").value="";delete IVT[S.tid];render()}).catch(fail)}
case"ivCancel":b.disabled=true;return api(`/api/teams/${S.tid}/invites/${+d.id}/cancel`,"POST").then(()=>{toast("초대를 취소했어요.");delete IVT[S.tid];render()}).catch(fail);
// 링크 화면: 내 팀에 초대
case"ivTo":return ivToM(+d.pid,d.code);
case"ivToOk":{const msg=$("#ivmsg2").value.trim();if([...msg].length>30)return toast("메시지는 30자 이내로 적어 주세요.");
b.disabled=true;return api(`/api/teams/${+d.pid}/invites`,"POST",{link:d.code,role:$("#ivr2").value,msg}).then(j=>{closeM();toast(j.name+"님에게 초대를 보냈어요.");delete UPG[d.code];delete IVT[+d.pid];render()}).catch(fail)}
// 받은 초대: 수락하면 그 팀 팀채팅으로 이동 / 거절
case"ivYes":b.disabled=true;return api(`/api/invites/${+d.id}/accept`,"POST").then(j=>{closeM();toast("팀에 합류했어요! 팀채팅에서 인사해 보세요.");S.tid=j.pid;return Promise.all([loadAll(),loadInv()]).then(()=>{location.hash="team"})}).catch(e=>{fail(e);loadInv()});
case"ivNo":b.disabled=true;return api(`/api/invites/${+d.id}/decline`,"POST").then(()=>{toast("초대를 거절했어요.");return loadInv()}).catch(fail);
}}
