// [공지·알림] 📢 사이트 공지사항 · 🔔 내 알림함
// 아이콘은 맨 위 메뉴 줄 오른쪽(#hdi), 홈에서는 메뉴 아래(#ntbar)에 공지 한 줄 (로그인했으면 안 읽은 공지만, 다 읽으면 숨김)
// 서버: GET /api/notices (누구나 보기) · /api/admin/notices (관리자 쓰기·수정·삭제)
//       GET /api/notis (내 알림) · POST /api/notis/:id/read (하나 읽음) · POST /api/notis/read-all (모두 읽음)
// [새 공지] 로그인했으면 공지마다 r(읽었는지) → 📢에 안 읽은 공지 수 · 목록에 빨간 N. 공지를 펼치면 POST /api/notices/:id/read
// 알림은 서버가 알아서 만듦 (합격·불합격, 새 신청서, 팀 합류, 내보내기, 프로젝트 완료, 후기, 관리자 조치 등)

let ANN=[],NOTI={list:[],unread:0}; // ANN = 공지 목록(고정 먼저, 최신 순) / NOTI = 내 알림 최근 50개 + 안 읽은 개수
// ago(시각) = "방금" · "5분 전" · "3시간 전" · "2일 전" · 일주일 넘으면 "2026-11-24"
const ago=s=>{const m=Math.floor((Date.now()-new Date(s))/6e4);return m<1?"방금":m<60?m+"분 전":m<1440?Math.floor(m/60)+"시간 전":m<10080?Math.floor(m/1440)+"일 전":ymd(new Date(s))};

// 서버에서 불러오기 (actions.js의 loadAll이 부름 + 30초마다 알림 확인)
let ANN_U=null; // [새 공지] ANN을 받은 계정 (계정이 바뀌면 읽음 기록을 안 이어 씀)
function loadAnn(){return api("/api/notices").then(l=>{const u=S.user?S.user.id:null,rd=new Set(u&&u===ANN_U?ANN.filter(n=>n.r).map(n=>n.id):[]);ANN_U=u;ANN=l.map(n=>rd.has(n.id)?{...n,r:true}:n);hdDraw()}).catch(()=>{})} // [새 공지] 같은 계정이면 방금 읽은 건 읽은 걸로 유지
function loadNoti(){if(!S.user){NOTI={list:[],unread:0};hdDraw();return Promise.resolve()}
return api("/api/notis").then(v=>{NOTI=v;hdDraw()}).catch(()=>{})}
setInterval(()=>{if(S.user&&document.visibilityState==="visible"){loadNoti();loadAnn()}},30000); // [새 공지] 공지도 30초마다

// hdDraw() = 📢 🔔 아이콘과 홈 공지 줄을 다시 그림 (main.js의 render가 부름). 안 읽은 알림이 있으면 빨간 동그라미에 개수
function hdDraw(){const h=$("#hdi"),n=NOTI.unread,k=annN(); // k = [새 공지] 안 읽은 공지 수
if(h)h.innerHTML=`<button class="hi" data-a="nxNt" title="공지사항" aria-label="공지사항${k?`, 새 공지 ${k}개`:""}">📢${k?`<i class="dot">${k>99?"99+":k}</i>`:""}</button>${S.user?`<button class="hi" data-a="nxBell" title="알림" aria-label="알림${n?`, 안 읽은 알림 ${n}개`:""}">🔔${n?`<i class="dot">${n>99?"99+":n}</i>`:""}</button>`:""}`;
const bar=$("#ntbar"),x=S.user?ANN.find(n=>n.r===false):ANN[0]/* [새 공지] 로그인했으면 안 읽은 공지 중 맨 위 하나, 다 읽었으면 줄 숨김. 로그인 안 했으면 맨 위 공지 */,home=(location.hash.slice(1)||"home").split("/")[0]==="home";
if(bar)bar.innerHTML=home&&x?`<div class="in"><button class="ntb" data-a="nxNt" data-id="${x.id}"><b>📢 공지</b>${x.r===false?NEWB:""}<span>${E(x.title)}</span><span class="m">${ymd(new Date(x.at))}</span></button></div>`:""}

// annBox(펼칠 공지 번호) = 공지 목록 창 (누르면 내용이 펼쳐짐. 번호가 없으면 맨 위 공지가 펼쳐져 있음)
const annBox=id=>`<h3 style="margin:0 0 10px">📢 공지사항</h3>${ANN.length?`<div class="annl">${ANN.map((n,i)=>`<details data-nid="${n.id}" ${(id?n.id===id:i===0)?"open":""}><summary>${n.pin?`<span class="pin">고정</span>`:""}${n.r===false?NEWB:""}<b>${E(n.title)}</b><span class="m">${ymd(new Date(n.at))}</span></summary><p>${E(n.body)}</p></details>`).join("")}</div>`:`<p class="empty">등록된 공지가 없어요.</p>`}<div class="row" style="justify-content:flex-end"><button class="btn o" data-a="close">닫기</button></div>`;
// [새 공지] annN() = 안 읽은 공지 수 (로그인 안 하면 r이 없어서 0) / NEWB = 안 읽은 공지 앞 빨간 N
const annN=()=>ANN.filter(n=>n.r===false).length;
const NEWB=`<span class="nw" title="새 공지" style="color:var(--red);font-weight:700;font-size:12px">N</span>`;
// annRead(공지 번호) = 읽음: 그 공지의 N · 📢 숫자를 바로 줄이고 서버에 저장 (실패하면 되돌림)
function annRead(id){const n=ANN.find(x=>x.id===id);if(!n||n.r!==false)return Promise.resolve();n.r=true;
document.querySelectorAll(`details[data-nid="${id}"] .nw`).forEach(x=>x.remove());hdDraw();
return api(`/api/notices/${id}/read`,"POST").catch(()=>{n.r=false;hdDraw()})}
// 공지 목록에서 공지를 펼치면 읽음
document.addEventListener("toggle",e=>{const d=e.target;if(d.open&&d.dataset&&d.dataset.nid)annRead(+d.dataset.nid)},true);
// notiBox() = 알림 목록 창. 안 읽은 알림은 진하게 + 빨간 점. 누르면 그 화면으로 이동
const notiBox=()=>`<div id="nfh" style="display:flex;justify-content:space-between;align-items:center;gap:10px;margin:0 0 10px"><h3 style="margin:0">🔔 알림</h3>${NOTI.unread?`<button class="btn sm o" data-a="nxAll">모두 읽음</button>`:""}</div>${ivBell()/* [초대] 받은 팀 초대 (수락·거절) — invite.js */}${NOTI.list.length?`<div class="nfl">${NOTI.list.map(x=>`<button class="nfi${x.r?"":" new"}" data-a="nxGo" data-id="${x.id}" data-l="${E(x.l||"")}"><span>${E(x.t)}</span><span class="m">${ago(x.at)}</span></button>`).join("")}</div>`:`<p class="empty">아직 알림이 없어요.</p>`}<div class="row" style="justify-content:space-between;align-items:center"><span class="m" style="font-size:12px">최근 50개까지 보여요.</span><button class="btn o" data-a="close">닫기</button></div>`;

// [관리자] 공지 관리 탭 (page-admin.js의 ATABS에 'notices'로 연결됨). 위: 새 공지 쓰기 / 아래: 등록된 공지
// nxCk(id, 켜짐) = '맨 위에 고정' 체크 칸 (고정 공지는 목록 맨 위 + 홈 공지 줄에 보임)
const nxCk=(id,on)=>`<label style="display:flex;align-items:center;gap:6px;cursor:pointer;margin-top:8px"><input type="checkbox" id="${id}" ${on?"checked":""} style="margin:0;width:auto">맨 위에 고정 (홈 공지 줄에도 보여요)</label>`;
function aNotices(l){
return `<div><label for="nxt">제목</label><input id="nxt" maxlength="100" placeholder="예: 12월 서버 점검 안내"><label for="nxb">내용</label><textarea id="nxb" rows="4" maxlength="2000" placeholder="모든 방문자에게 보이는 공지예요."></textarea>${nxCk("nxp")}<div class="row" style="justify-content:flex-end"><button class="btn r" data-a="nxAdd">공지 등록</button></div></div>
<div class="sh" style="margin-top:16px">등록된 공지 ${l.length}개</div>${l.map(n=>`<div class="it"><div style="min-width:0"><b>${n.pin?badge("고정","var(--red)"):""}${E(n.title)}</b><span class="m">${fd(n.at)}${n.ed?` · 수정 ${fd(n.ed)}`:""}</span><span class="m" style="display:block;white-space:pre-wrap">${E(n.body.length>120?n.body.slice(0,120)+"…":n.body)}</span></div><span style="display:flex;gap:4px;flex:none"><button class="btn sm o" data-a="nxEd" data-id="${n.id}">수정</button><button class="btn sm r" data-a="nxDel" data-id="${n.id}">삭제</button></span></div>`).join("")||`<p class="empty">등록된 공지가 없어요.</p>`}`}

// ---- 버튼 동작 (actions.js의 act가 'nx'로 시작하는 버튼을 여기로 넘김) ----
function nxAct(a,b){const d=b.dataset;
// nxDo = 관리자 공지 저장/삭제 요청 → 창 닫기 + 알림 + 관리자 탭·공지 목록 새로 불러오기
const nxDo=(url,method,body,msg)=>{b.disabled=true;return api(url,method,body).then(()=>{closeM();toast(msg);admReset();loadAnn();render()}).catch(e=>{b.disabled=false;toast(e.message)})};
const one=()=>((S.adm||{}).notices||ANN).find(x=>x.id===+d.id);
switch(a){
case"nxNt":{const id=+d.id||0;openM(annBox(id),"600px");return annRead(id||(ANN[0]||{}).id).then(loadAnn)} // [새 공지] 펼쳐진 공지는 바로 읽음
case"nxBell":openM(notiBox(),"520px");return Promise.all([loadNoti(),loadInv()]).then(()=>{if($("#nfh"))$("#bx").innerHTML=notiBox()}); // loadInv = [초대] 받은 초대도 새로 받기
case"nxGo":{const x=NOTI.list.find(v=>v.id===+d.id);
if(x&&!x.r){x.r=true;NOTI.unread=Math.max(0,NOTI.unread-1);api(`/api/notis/${x.id}/read`,"POST").catch(()=>{})}
closeM();hdDraw();const l=d.l||"";if(l.startsWith("#")){if(location.hash===l)render();else location.hash=l}return}
case"nxAll":b.disabled=true;return api("/api/notis/read-all","POST").then(()=>{NOTI.list.forEach(x=>{x.r=true});NOTI.unread=0;hdDraw();if($("#nfh"))$("#bx").innerHTML=notiBox()}).catch(e=>{b.disabled=false;toast(e.message)});
// 관리자: 공지 쓰기 · 수정 · 삭제
case"nxAdd":{const title=$("#nxt").value.trim(),body=$("#nxb").value.trim();if(!title||!body)return toast("제목과 내용을 입력해 주세요.");
return nxDo("/api/admin/notices","POST",{title,body,pin:$("#nxp").checked},"공지를 등록했어요.")}
case"nxEd":{const n=one();if(!n)return;return openM(`<h3 style="margin:0 0 6px">공지 수정</h3><label for="ent">제목</label><input id="ent" maxlength="100" value="${E(n.title)}"><label for="enb">내용</label><textarea id="enb" rows="6" maxlength="2000">${E(n.body)}</textarea>${nxCk("enp",n.pin)}<div class="row" style="justify-content:flex-end"><button class="btn o" data-a="close">취소</button><button class="btn r" data-a="nxEdOk" data-id="${n.id}">저장</button></div>`,"560px")}
case"nxEdOk":{const title=$("#ent").value.trim(),body=$("#enb").value.trim();if(!title||!body)return toast("제목과 내용을 입력해 주세요.");
return nxDo(`/api/admin/notices/${+d.id}`,"PUT",{title,body,pin:$("#enp").checked},"공지를 고쳤어요.")}
case"nxDel":{const n=one();if(!n)return;return openM(`<h3 style="margin:0 0 6px">공지 삭제</h3><p class="m">"${E(n.title)}" 공지를 지울까요? 되돌릴 수 없어요.</p><div class="row" style="justify-content:flex-end"><button class="btn o" data-a="close">취소</button><button class="btn r" data-a="nxDelOk" data-id="${n.id}">삭제</button></div>`)}
case"nxDelOk":return nxDo(`/api/admin/notices/${+d.id}`,"DELETE",null,"공지를 지웠어요.");
}}
