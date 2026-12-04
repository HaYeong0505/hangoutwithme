// [팀장 프로필] 모집글 상세에서 "팀장 OOO ›"를 누르면 뜨는 창 — 지원하기 전에 어떤 팀장인지 확인
// 서버: GET /api/posts/:id/leader (프로필 · 별점 · 최근 후기 · 팀장 경험) · GET /api/posts/:id/leader/photo (사진). 로그인한 회원만

// ldName(모집글) = 모집글 상세 위쪽 "팀장 김민서 ›" 버튼 (page-board.js의 pPost가 부름). 내가 만든 팀이면 안 보임
const ldName=t=>t.mine?"":`<button data-a="ldProf" data-id="${t.id}" title="팀장 프로필 보기" style="background:none;border:0;padding:0;cursor:pointer;color:var(--ink);font:inherit;font-weight:700;text-decoration:underline;text-underline-offset:3px">팀장 ${E(t.ownerName||"")} ›</button> · `;
// ldStars(별 개수) = ★★★★☆
const ldStars=s=>"★".repeat(s)+"☆".repeat(5-s);

// ldBox(모집글 번호, 서버 결과) = 팀장 프로필 창 내용
function ldBox(id,v){const L=(a,f)=>a.length?a.map(f).join(""):`<p class="empty" style="padding:4px 0">없음</p>`;
const photo=v.photo?`<img class="ava ava-l" src="/api/posts/${id}/leader/photo" alt="${E(v.name)} 프로필 사진">`:`<div class="ava ava-l" aria-hidden="true">${E((v.name||"?")[0])}</div>`;
return `<div style="display:flex;gap:16px;align-items:center">${photo}<div><span class="m">팀장</span><h3 style="margin:0">${E(v.name)}</h3><span class="m">${v.rating?`<span class="stars">★ ${v.rating.toFixed(1)}</span> · 후기 ${v.reviews}개`:"받은 후기 없음"}${v.aff?" · "+E(v.aff):""}</span></div></div>
<p class="m" style="margin:10px 0 0">행아웃윗미에서 팀장으로 만든 팀 <b>${v.led}</b>개 · 끝까지 완료한 프로젝트 <b>${v.done}</b>개</p>
<div style="max-height:52vh;overflow:auto;margin-top:6px">
<div class="sh">최근 받은 후기</div>${L(v.recent,r=>`<div class="it" style="display:block;padding:6px 0"><span class="stars">${ldStars(r.s)}</span> <span class="m">${E(r.team)} · ${r.at}</span>${r.t?`<p style="margin:2px 0 0">${E(r.t)}</p>`:""}</div>`)}
<div class="sh">경력 · 자격증</div>${L(v.car,x=>`<div class="it" style="padding:6px 0">${E(x)}</div>`)}
<div class="sh">수상내역</div>${L(v.aw,x=>`<div class="it" style="padding:6px 0">${E(x)}</div>`)}
<div class="sh">포폴 / 작업물</div>${L(v.pf,p=>`<div class="it" style="padding:6px 0"><a class="red" href="${E(p.u)}" target="_blank" rel="noopener noreferrer">${E(p.t)}</a></div>`)}
</div><div class="row" style="justify-content:flex-end"><button class="btn o" data-a="close">닫기</button></div>`}

// ldAct(이름, 버튼) = 버튼 동작. actions.js의 act가 'ld'로 시작하는 이름을 여기로 넘김
function ldAct(a,b){
switch(a){
// 팀장 프로필 창: 로그인 안 했으면 로그인 창. 먼저 "불러오는 중" 창을 띄우고 서버 결과로 채움
case"ldProf":{if(!S.user){toast("로그인하면 팀장 프로필을 볼 수 있어요.");return authM()}
const id=+b.dataset.id;openM(`<p class="empty">불러오는 중…</p>`,"560px");
return api(`/api/posts/${id}/leader`).then(v=>{if($("#md").classList.contains("on"))$("#bx").innerHTML=ldBox(id,v)}).catch(e=>{closeM();toast(e.message)})}
}}
