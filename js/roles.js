// [모집 직무] 모집글의 직무별 인원 · '다 구함' 체크 · 다 구한 직무 회색 표시
// 서버 모집글 t.slots = [{r:"기획", n:2, done:false}]  (t.need = 직무 이름 목록은 예전처럼 그대로 있음)
//   작성 화면: 직무 체크박스로 고르기 + 직무마다 인원 숫자 + (수정할 때만) '다 구함' 체크
//   최대 인원(팀 정원)은 직무별 인원과 따로 적음 — 한 사람이 직무 2~3개를 맡을 수 있어서

// slotsOf(팀) = 직무별 인원 목록 (예전 데이터면 직무마다 1명) / openRoles(팀) = 아직 뽑는 직무 / allFilled(팀) = 모든 직무를 다 구함
const slotsOf=t=>t.slots||t.need.map(r=>({r,n:1,done:false}));
const openRoles=t=>slotsOf(t).filter(s=>!s.done).map(s=>s.r);
const allFilled=t=>{const s=slotsOf(t);return s.length>0&&s.every(x=>x.done)};
// joinedOf(팀, 직무) = 그 직무로 합류한 팀원 수 (t.mem = ["이름(직무)"], 직무가 여러 개면 "이름(기획·디자인)")
const joinedOf=(t,r)=>t.mem.filter(m=>{const i=m.lastIndexOf("(");return i>0&&m.slice(i+1,-1).split("·").includes(r)}).length;
// rlS(팀) = 직무 태그 "기획 2명". 다 구한 직무는 회색 + "모집 완료" (색만으로 구분하지 않게 글자도)
const rlS=t=>slotsOf(t).map(s=>`<span class="rl${s.done?" off":""}" title="${s.done?"모집 완료":"모집 중"}">${E(s.r)} ${s.n}명${s.done?" · 모집 완료":""}</span>`).join("");

// ---- 모집글 작성/수정 화면 ----
// rsRolesFor(공모전 이름) = 그 공모전의 참여 가능 직군 (목록에 없는 공모전이면 [])
const rsRolesFor=ct=>{const c=C.find(x=>x.t===String(ct||"").trim());return c&&c.roles?c.roles:[]};
// rsForm(팀 또는 null, 공모전 이름) = 직무 칸 HTML. 체크된 직무 + 그 공모전의 다른 직군(체크 안 됨)
function rsForm(t,ct){const cur=t?slotsOf(t).map(s=>({...s,on:true})):[];
const st=[...cur,...rsRolesFor(ct).filter(r=>!cur.some(s=>s.r===r)).map(r=>({r,n:1,done:false,on:false}))];
return `<label>모집 직무 · 인원</label><p class="m" style="margin:0 0 6px">뽑을 직무를 체크하고 몇 명 뽑을지 적어요.${t?" 사람을 다 구한 직무는 <b>다 구함</b>을 체크하면 다른 사람에게 회색으로 보이고 지원을 받지 않아요.":""}</p>
<div id="rslots" data-edit="${t?1:0}" data-pid="${t?t.id:0}">${rsRows(st,t)}</div>
<div class="row" style="margin-top:6px"><input id="rsNew" maxlength="20" placeholder="직접 추가 (예: 사운드)" aria-label="직무 직접 추가"><button class="btn sm o" data-a="rsAdd">직무 추가</button></div>
<p class="m" id="rsTot" style="margin:6px 0 0">${rsTotal(st)}</p>`}
// rsRows(직무 상태들, 팀) = 직무 한 줄씩: [☑ 기획] [2]명 [☐ 다 구함] 합류 1명 [삭제]
//   인원 숫자는 그 직무에 몇 명 뽑는지만 정함. 팀 정원(최대 인원 #rmax)은 절대 안 바꿈
function rsRows(st,t){const ed=!!t;if(!st.length)return `<p class="empty" style="padding:6px 0">대상 공모전을 고르면 직군이 나와요. 아래에서 직접 추가해도 돼요.</p>`;
return st.map(s=>`<div class="rsr${s.done&&s.on?" off":""}" data-r="${E(s.r)}"><label class="rsc"><input type="checkbox" class="rsOn" ${s.on?"checked":""}> ${E(s.r)}</label><span class="rsn"><input type="number" class="rsN" min="1" max="9" value="${s.n}" aria-label="${E(s.r)} 모집 인원" ${s.on?"":"disabled"}>명</span>${ed?`<label class="rsc rsd"><input type="checkbox" class="rsDone" ${s.done?"checked":""} ${s.on?"":"disabled"}> 다 구함</label>`:""}${t&&joinedOf(t,s.r)?`<span class="m">합류 ${joinedOf(t,s.r)}명</span>`:""}<button type="button" class="btn sm o rsx" data-a="rsDel" data-r="${E(s.r)}" aria-label="${E(s.r)} 직무 삭제">삭제</button></div>`).join("")}
// rsState() = 화면의 직무 칸을 읽어서 [{r, n, done, on}]
const rsState=()=>[...document.querySelectorAll("#rslots .rsr")].map(x=>({r:x.dataset.r,n:Math.round(+x.querySelector(".rsN").value)||1,done:!!(x.querySelector(".rsDone")||{}).checked,on:x.querySelector(".rsOn").checked}));
// rsSlots() = 등록 · 수정 때 서버로 보낼 slots (체크한 직무만)
const rsSlots=()=>rsState().filter(s=>s.on).map(({r,n,done})=>({r,n,done}));
const rsTotal=st=>{const on=st.filter(s=>s.on),n=on.reduce((a,s)=>a+(+s.n||0),0);return on.length?`직무 ${on.length}개 · 직무별 인원 합 ${n}자리. 한 사람이 직무 여러 개를 맡을 수 있어서 팀 정원은 위 '최대 인원'으로 따로 정해요.`:"아직 고른 직무가 없어요."};
// rsRedraw(상태) = 직무 칸만 다시 그림 (팀명 같은 다른 입력값은 그대로)
function rsRedraw(st){const box=$("#rslots");if(!box)return;const t=+box.dataset.pid?TM.find(x=>x.id===+box.dataset.pid):null;box.innerHTML=rsRows(st,t);$("#rsTot").innerHTML=rsTotal(st)}

// 입력이 바뀔 때: 체크 → 인원 · 다 구함 칸 켜고 끄기, 합계 다시 계산 / 대상 공모전이 바뀌면 그 공모전 직군으로 목록 바꾸기
document.addEventListener("change",e=>{const x=e.target;if(!x.closest||!x.closest("#rslots"))return;const row=x.closest(".rsr");
if(x.classList.contains("rsOn")){row.querySelector(".rsN").disabled=!x.checked;const dn=row.querySelector(".rsDone");if(dn){dn.disabled=!x.checked;if(!x.checked)dn.checked=false}}
row.classList.toggle("off",!!(row.querySelector(".rsDone")||{}).checked);$("#rsTot").innerHTML=rsTotal(rsState())});
document.addEventListener("input",e=>{const x=e.target;if(x.classList&&x.classList.contains("rsN")&&$("#rsTot"))$("#rsTot").innerHTML=rsTotal(rsState());
if(x.id==="rcid"&&$("#rslots")){const st=rsState(),roles=rsRolesFor(x.value);
rsRedraw([...st.filter(s=>s.on||roles.includes(s.r)),...roles.filter(r=>!st.some(s=>s.r===r)).map(r=>({r,n:1,done:false,on:false}))])}});

// ---- 버튼 동작 (actions.js의 act가 'rs'로 시작하는 이름을 여기로 넘김) ----
function rsAct(a,b){
// rsDel = 그 직무 줄을 목록에서 빼기 (저장해야 모집글에서 지워짐. 이미 그 직무로 합류한 팀원의 직무 표시는 그대로)
if(a==="rsDel"){rsRedraw(rsState().filter(s=>s.r!==b.dataset.r));return}
if(a==="rsAdd"){const v=$("#rsNew").value.trim().slice(0,20);if(!v)return toast("추가할 직무 이름을 적어 주세요.");const st=rsState(),f=st.find(s=>s.r===v);
if(f)f.on=true;else st.push({r:v,n:1,done:false,on:true});rsRedraw(st);$("#rsNew").value=""}}
