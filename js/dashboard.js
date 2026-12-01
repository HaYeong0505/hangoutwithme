// [대시보드] 마이페이지 캘린더 모으기 아래 '내 활동 한눈에' 3칸
//   ① 내가 맡은 역할 (도넛 차트, 모집 직무만 · 팀장은 빠짐) ② 지원 성과 (숫자 카드) ③ 앞으로 14일 (할 일 · 일정 · 공모전 마감)
// 서버: GET /api/me/dashboard → {roles:[{r,n}], teams, done, apps:{total,wait,acc,rej,cancel,invited,rate}, upcoming:[{d,t,team,pid,cid,k}], today}
// 도넛 색: 색약·흑백에서도 구분되는지 검사를 통과한 3색만 씀 → 역할은 많은 순 3개 + 나머지는 '기타'(회색)로 묶음
//   3개 역할의 색은 크기 순위가 아니라 정해진 역할 순서(ROLE_ORDER)로 매김 → 숫자가 바뀌어도 역할 색이 덜 바뀜

let DASH=null; // 서버에서 받은 대시보드 데이터 (null = 아직 안 불러옴)
function loadDash(){if(!S.user||isAdmin()){DASH=null;return}api("/api/me/dashboard").then(v=>{DASH=v;if(location.hash==="#mypage")render()}).catch(()=>{})}
const ROLE_ORDER=["기획","디자인","영상","카피","프론트","백엔드"];
const DK={todo:"할 일",ev:"일정",deadline:"공모전 마감"}; // 앞으로 14일 종류 이름 (색이 아니라 글자로 구분)

// donut(역할 목록) = SVG 도넛 + 옆에 역할·팀 수·비율 목록 (조각마다 마우스를 올리면 설명이 뜸)
function donut(roles){
const tot=roles.reduce((a,x)=>a+x.n,0);
const top=roles.slice(0,3),rest=roles.slice(3),seg=[...top.sort((a,b)=>{const i=r=>{const k=ROLE_ORDER.indexOf(r);return k<0?99:k};return i(a.r)-i(b.r)||(a.r<b.r?-1:1)}).map((x,i)=>({...x,c:`var(--s${i+1})`}))];
if(rest.length)seg.push({r:"기타",n:rest.reduce((a,x)=>a+x.n,0),c:"var(--so)",sub:rest.map(x=>`${x.r} ${x.n}`).join(", ")});
const R=52,W=18,CF=2*Math.PI*R,gap=seg.length>1?2:0;let off=0;
const arcs=seg.map(x=>{const len=x.n/tot*CF,a=Math.max(len-gap,0.5),s=`<circle cx="70" cy="70" r="${R}" fill="none" stroke="${x.c}" stroke-width="${W}" stroke-dasharray="${a.toFixed(2)} ${(CF-a).toFixed(2)}" stroke-dashoffset="${(-off).toFixed(2)}" transform="rotate(-90 70 70)" class="dseg"><title>${E(x.r)} · ${x.n}팀 (${Math.round(x.n/tot*100)}%)${x.sub?" — "+E(x.sub):""}</title></circle>`;off+=len;return s}).join("");
const pct=x=>Math.round(x.n/tot*100);
return `<div class="dnut"><svg viewBox="0 0 140 140" width="140" height="140" role="img" aria-label="내가 맡은 역할: ${seg.map(x=>`${E(x.r)} ${x.n}팀`).join(", ")}">${arcs}<text x="70" y="66" text-anchor="middle" class="dnum">${tot}</text><text x="70" y="86" text-anchor="middle" class="dlab">직무로 참여</text></svg>
<ul class="dleg">${seg.map(x=>`<li title="${x.sub?E(x.sub):""}"><i style="background:${x.c}"></i><span>${E(x.r)}</span><b>${x.n}팀</b><span class="m">${pct(x)}%</span></li>`).join("")}</ul></div>`}

// dashRow() = 마이페이지에 넣는 대시보드 3칸 (page-mypage.js의 pMy가 부름). 관리자에게는 안 보임
function dashRow(){if(!S.user||isAdmin())return "";const v=DASH;
if(!v)return `<div class="dsh"><div class="box"><p class="empty">대시보드 불러오는 중…</p></div></div>`;
const a=v.apps,tile=(n,lab,sub)=>`<div class="dtile"><b>${n}</b><span>${lab}</span>${sub?`<span class="m">${sub}</span>`:""}</div>`;
const up=v.upcoming.slice(0,6).map(x=>`<button class="dup" data-a="dsGo" ${x.k==="deadline"?`data-c="${x.cid}"`:`data-p="${x.pid}"`}><span class="dday ${dn(x.d)<=2?"hot":""}">${dd(x.d)}</span><span class="dtx"><b>${E(x.t)}</b><span class="m">${DK[x.k]} · ${E(x.team)} · ${md(x.d)}</span></span></button>`).join("");
return `<div class="dsh">
<section class="box"><h3 class="bh">내가 맡은 역할</h3>${v.roles.length?donut(v.roles):`<p class="empty">모집 직무로 참여한 팀이 없어요. 지원이나 초대로 팀에 합류하면 맡은 직무가 여기에 모여요.</p>`}<p class="m" style="margin:8px 0 0">모집 직무로 합류한 팀만 세요 (팀장으로 만든 팀은 빠짐)</p></section>
<section class="box"><h3 class="bh">지원 성과</h3><div class="dtiles">${tile(a.total,"보낸 지원",a.wait?`대기 중 ${a.wait}건`:"")}${tile(a.rate===null?"—":a.rate+"%","합격률",a.rate===null?"결과가 나온 지원이 없어요":`결과 나온 ${a.acc+a.rej}건 중 ${a.acc}건`)}${tile(a.invited,"초대로 합류","")}${tile(a.cancel,"취소·불참여","")}</div></section>
<section class="box"><h3 class="bh">앞으로 14일</h3>${up||`<p class="empty">14일 안에 예정된 할 일이나 마감이 없어요.</p>`}${v.upcoming.length>6?`<p class="m" style="margin:6px 0 0">외 ${v.upcoming.length-6}개 · 아래 캘린더에서 모두 볼 수 있어요</p>`:""}</section></div>`}

// ---- 버튼 동작 (actions.js의 act가 'ds'로 시작하는 이름을 여기로 넘김) ----
function dsAct(a,b){const d=b.dataset;
if(a==="dsGo"){if(d.c){location.hash="contest/"+d.c;return}S.tid=+d.p;S.tt="cal";location.hash="team"}} // 할 일·일정 → 그 팀 팀채팅 캘린더 / 마감 → 공모전 상세
