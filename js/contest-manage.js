// [공모전 관리] 주요공모전 목록을 서버에서 받기 · 관리자 공모전 등록/수정/삭제 · 일반 회원 공모전 등록 요청
// 서버: GET /api/contests (누구나) · POST/PUT/DELETE /api/admin/contests (관리자)
//       POST /api/contest-reqs · GET /api/my/contest-reqs (회원) · GET /api/admin/contest-reqs · POST /api/admin/contest-reqs/:id/reject (관리자)
// 요청을 '등록하기'로 처리하면 그 요청 내용이 미리 채워진 등록 창이 열리고, 저장하면 요청한 회원에게 🔔 알림이 감

// loadC() = 공모전 목록을 받아 C(data.js)를 채움 (loadAll이 모집글보다 먼저 부름 → 모집글의 공모전 번호 연결)
function loadC(){return api("/api/contests").then(l=>{C.splice(0,C.length,...l)}).catch(()=>{})}
const CQS={open:["접수","var(--l2)"],done:["등록함","var(--l1)"],rejected:["반려","#7a7a85"]}; // 등록 요청 상태 → [이름, 색]

// cmReqM() = 일반 회원 '공모전 등록 요청' 창 (이름 · 공고 링크 · 하고 싶은 말) + 내가 보낸 요청과 처리 결과
function cmReqM(){if(!S.user){toast("로그인 후 요청할 수 있어요.");return authM()}
openM(`<h3 style="margin:0 0 4px">공모전 등록 요청</h3><p class="m" style="margin:0">찾는 공모전이 없으면 알려 주세요. 관리자가 공고를 확인한 뒤 주요공모전에 올려요. 결과는 🔔 알림으로 알려 드려요.</p>
<label for="cqt">공모전 이름</label><input id="cqt" maxlength="100" placeholder="예: 2026 대학생 광고 공모전">
<label for="cqu">공고 링크</label><input id="cqu" maxlength="300" placeholder="https://… (주최 측 공식 공고 페이지)">
<label for="cqn">하고 싶은 말 (선택, 100자)</label><input id="cqn" maxlength="100" placeholder="예: 개발자 팀원을 찾는 사람이 많을 것 같아요">
<div id="cqm"></div><div class="row" style="justify-content:flex-end"><button class="btn o" data-a="close">닫기</button><button class="btn r" data-a="cmReqOk">요청 보내기</button></div>`,"560px");
api("/api/my/contest-reqs").then(l=>{const x=$("#cqm");if(x&&l.length)x.innerHTML=`<div class="sh">내가 보낸 요청</div>${l.map(r=>{const[s,c]=CQS[r.status]||[r.status,"#999"];return `<div class="it" style="padding:6px 0"><span>${badge(s,c)}${E(r.title)}</span><span class="m">${r.status==="done"&&r.contest_id?`<button class="lnk" data-a="cmGo" data-id="${r.contest_id}">보러 가기</button>`:r.admin_note?E(r.admin_note):fd(r.created_at)}</span></div>`}).join("")}`}).catch(()=>{})}

// [관리자] 공모전 관리 탭 (page-admin.js의 ATABS에 'contests'로 연결). 위: 회원 등록 요청 / 아래: 등록된 공모전
function aContests(reqs){const open=reqs.filter(r=>r.status==="open").length;
const rq=reqs.map(r=>{const[s,c]=CQS[r.status]||[r.status,"#999"];return `<div class="it"><div style="min-width:0"><b>${badge(s,c)}${E(r.title)}</b><span class="m">${E(r.uname)} (${E(r.uid)}) · ${fd(r.created_at)}${r.note?` · “${E(r.note)}”`:""}</span>
<a class="red" href="${E(r.url)}" target="_blank" rel="noopener noreferrer" style="font-size:13px;word-break:break-all">${E(r.url)} ↗</a>${r.admin_note?`<span class="m" style="display:block">반려 사유: ${E(r.admin_note)}</span>`:""}</div>
${r.status==="open"?`<span style="display:flex;gap:4px;flex:none"><button class="btn sm o" data-a="cmRej" data-id="${r.id}">반려</button><button class="btn sm r" data-a="cmNew" data-req="${r.id}">등록하기</button></span>`:""}</div>`}).join("");
const list=[...C].sort((a,b)=>a.d<b.d?1:-1).map(c=>`<div class="it"><div style="min-width:0"><b>${E(c.t)}</b> <span class="m">${dd(c.d)}</span><span class="m" style="display:block">${E(c.h||"주최 미입력")} · 접수 ${c.p?dot(c.p)+" ~ ":"~ "}${dot(c.d)} · 모집글 ${TM.filter(t=>t.cid===c.id).length}개</span><span>${rl(c.roles)}</span></div>
<span style="display:flex;gap:4px;flex:none"><button class="btn sm o" data-a="cmEd" data-id="${c.id}">수정</button><button class="btn sm r" data-a="cmDel" data-id="${c.id}">삭제</button></span></div>`).join("");
return `<div><b>🙋 회원 등록 요청</b> <span class="m">처리 대기 ${open}건 · 링크는 꼭 공식 공고인지 확인한 뒤 등록해 주세요.</span>${rq||`<p class="empty">받은 요청이 없어요.</p>`}</div>
<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;margin-top:22px;border-top:1px solid var(--line);padding-top:14px"><b>등록된 공모전 ${C.length}개</b><button class="btn sm r" data-a="cmNew">+ 새 공모전 등록</button></div>${list||`<p class="empty">등록된 공모전이 없어요.</p>`}
<p class="m" style="margin:10px 0 0">공모전 이름을 바꾸면 그 공모전으로 쓴 모집글도 새 이름으로 연결돼요. 삭제해도 모집글은 남고 공모전 이름만 보여요.</p>`}

// cmForm(공모전 또는 null, 요청 또는 null) = 등록·수정 창. 요청에서 열면 이름·링크가 미리 채워짐
function cmForm(c,rq){const v=c||{t:rq?rq.title:"",h:"",p:"",d:"",info:"",who:"",prize:"",sub:"",url:rq?rq.url:"",roles:[]};
const f=(id,lab,val,ph,type)=>`<label for="${id}">${lab}</label><input id="${id}" ${type?`type="${type}"`:""} value="${E(val||"")}" placeholder="${ph}">`;
openM(`<h3 style="margin:0 0 4px">${c?"공모전 수정":"새 공모전 등록"}</h3>${rq?`<p class="m" style="margin:0">${E(rq.uname)}님의 요청${rq.note?` · “${E(rq.note)}”`:""}</p>`:""}
${f("ct","공모전 이름 *",v.t,"예: 2026 대학생 광고 공모전")}${f("ch","주최",v.h,"예: 한국광고협회")}
<div class="row" style="flex-wrap:nowrap;gap:12px"><div style="flex:1;min-width:0">${f("cp","접수 시작",v.p,"","date")}</div><div style="flex:1;min-width:0">${f("cd","마감 *",v.d,"","date")}</div></div>
<label for="ci2">소개</label><textarea id="ci2" rows="3" maxlength="500" placeholder="공모전 내용을 짧게 (공고 문장을 그대로 복사하지 말고 요약해 주세요)">${E(v.info||"")}</textarea>
${f("cw","참가 대상",v.who,"예: 대학생·대학원생 (팀 최대 4명)")}${f("cz","시상",v.prize,"예: 대상 300만원 · 우수상 100만원")}${f("cs2","제출물",v.sub,"예: 기획서(PDF) + 영상 시안")}
${f("cu","공식 공고 링크",v.url,"https://…")}${f("cr2","참여 가능 직군 * (쉼표로 구분)",v.roles.join(", "),"예: 기획, 디자인, 영상")}
<div class="row" style="justify-content:flex-end"><button class="btn o" data-a="close">취소</button><button class="btn r" data-a="cmSave" ${c?`data-id="${c.id}"`:""} ${rq?`data-req="${rq.id}"`:""}>${c?"저장":"등록"}</button></div>`,"620px")}

// ---- 버튼 동작 (actions.js의 act가 'cm'으로 시작하는 이름을 여기로 넘김) ----
function cmAct(a,b){const d=b.dataset;
// cmDone = 관리자 저장 뒤: 창 닫기 + 알림 + 공모전·관리자 탭 새로 불러오기
const cmDone=m=>{closeM();toast(m);admReset();return loadAll()},fail=e=>{b.disabled=false;toast(e.message)};
const reqOf=id=>((S.adm||{}).contests||[]).find(r=>r.id===+id);
switch(a){
case"cmReq":return cmReqM();
case"cmGo":closeM();location.hash="contest/"+d.id;return;
case"cmReqOk":{const title=$("#cqt").value.trim(),url=$("#cqu").value.trim(),note=$("#cqn").value.trim();
if(!title)return toast("공모전 이름을 적어 주세요.");if(!/^https?:\/\//i.test(url))return toast("공고 링크는 https:// 로 시작해야 해요.");
b.disabled=true;return api("/api/contest-reqs","POST",{title,url,note}).then(()=>{toast("요청을 보냈어요. 관리자가 확인하면 🔔 알림으로 알려 드려요.");cmReqM()}).catch(fail)}
case"cmNew":return cmForm(null,d.req?reqOf(d.req):null);
case"cmEd":return cmForm(C.find(x=>x.id===+d.id),null);
case"cmSave":{const g=id=>$("#"+id).value.trim(),body={t:g("ct"),h:g("ch"),p:g("cp"),d:g("cd"),info:g("ci2"),who:g("cw"),prize:g("cz"),sub:g("cs2"),url:g("cu"),roles:g("cr2")};
if(!body.t||!body.d)return toast("공모전 이름과 마감일은 꼭 입력해 주세요.");if(!body.roles)return toast("참여 가능 직군을 적어 주세요.");
if(d.req)body.reqId=+d.req;b.disabled=true;
return api(d.id?`/api/admin/contests/${+d.id}`:"/api/admin/contests",d.id?"PUT":"POST",body).then(()=>cmDone(d.id?"공모전을 고쳤어요.":"공모전을 등록했어요."+(d.req?" 요청한 회원에게 알림을 보냈어요.":""))).catch(fail)}
// [DB 구조] 공모전을 지우면 그 공모전으로 만든 모집글(팀채팅 · 지원 · 후기 포함)도 같이 지워짐. c.posts = 서버가 센 모집글 수 (블라인드된 글 포함)
case"cmDel":{const c=C.find(x=>x.id===+d.id);if(!c)return;const n=c.posts||0;return openM(`<h3 style="margin:0 0 6px">공모전 삭제</h3><p class="m">"${E(c.t)}"을(를) 주요공모전에서 지울까요? 되돌릴 수 없어요.</p>${n?`<p class="red" style="margin:8px 0 0">이 공모전으로 만든 모집글 <b>${n}개</b>도 함께 삭제돼요. 팀채팅 · 지원 기록 · 완료된 프로젝트의 후기까지 모두 지워지고, 팀장 · 팀원 · 지원자에게 🔔 알림이 가요.</p>`:`<p class="m" style="margin:8px 0 0">이 공모전으로 만든 모집글은 없어요.</p>`}<div class="row" style="justify-content:flex-end"><button class="btn o" data-a="close">취소</button><button class="btn r" data-a="cmDelOk" data-id="${c.id}">${n?`모집글 ${n}개와 함께 삭제`:"삭제"}</button></div>`)}
case"cmDelOk":b.disabled=true;return api(`/api/admin/contests/${+d.id}`,"DELETE").then(r=>cmDone(r.posts?`공모전과 모집글 ${r.posts}개를 지웠어요.`:"공모전을 지웠어요.")).catch(fail);
case"cmRej":{const r=reqOf(d.id);if(!r)return;return openM(`<h3 style="margin:0 0 6px">등록 요청 반려</h3><p class="m">"${E(r.title)}" 요청을 반려할까요? 사유는 요청한 회원에게 알림으로 보여요.</p><label for="cqr">반려 사유 (선택, 100자)</label><input id="cqr" maxlength="100" placeholder="예: 공식 공고 링크가 아니에요"><div class="row" style="justify-content:flex-end"><button class="btn o" data-a="close">취소</button><button class="btn r" data-a="cmRejOk" data-id="${r.id}">반려</button></div>`)}
case"cmRejOk":b.disabled=true;return api(`/api/admin/contest-reqs/${+d.id}/reject`,"POST",{note:$("#cqr").value.trim()}).then(()=>cmDone("요청을 반려했어요.")).catch(fail);
}}
