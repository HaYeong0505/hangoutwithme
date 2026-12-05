// [내 계정] 마이페이지 '개인 프로필'의 [내 정보 수정] · [비밀번호 변경] 버튼과 그 창
// 서버: PUT /api/me/info {name, email, pw} · POST /api/me/pw {cur, pw}
//   둘 다 지금 비밀번호를 한 번 더 확인함 (로그인한 채로 자리를 비운 사이에 남이 바꾸지 못하게)
//   비밀번호를 바꾸면 다른 기기에서 로그인해 있던 것은 로그아웃되고, 🔔 알림이 남음

// acBtns() = 개인 프로필 칸의 두 버튼 (page-mypage.js의 pMy()가 부름)
const acBtns=()=>`<button class="btn sm o" data-a="acInfo">내 정보 수정</button> <button class="btn sm o" data-a="acPw">비밀번호 변경</button>`;
const PW_MIN=6,PW_MAX=12; // 비밀번호 6~12자 (lib/account-rules.js의 PW_MIN · PW_MAX와 같게)

// [가입 검사] signupError(아이디, 비밀번호, 비밀번호 확인, 이메일) = 규칙에 안 맞으면 오류 글, 맞으면 ""
//   actions.js의 authOk(회원가입)가 서버에 보내기 전에 부름. 규칙은 lib/account-rules.js [가입 검사]와 같게
const ID_RE=/^[A-Za-z0-9]{4,16}$/,EMAIL_RE=/^[^\s@]+@[^\s@]+\.[^\s@]+$/;
function signupError(id,pw,pw2,email){
if(!EMAIL_RE.test(email))return"이메일 주소를 확인해 주세요. (예: name@example.com)";
if(!ID_RE.test(id))return"아이디는 영문 · 숫자 4~16자로 해 주세요.";
if(pw.length<PW_MIN||pw.length>PW_MAX)return`비밀번호는 ${PW_MIN}~${PW_MAX}자로 해 주세요.`;
if(pw!==pw2)return"비밀번호 두 칸이 서로 달라요.";
return""}

// acAct(이름, 버튼) = 버튼 동작. actions.js의 act가 'ac'로 시작하는 이름을 여기로 넘김
function acAct(a,b){
if(a.startsWith("acFind"))return acFindAct(a,b); // [계정 찾기] 아래쪽
switch(a){
// 내 정보 수정 창: 이름 · 이메일 + 지금 비밀번호
case"acInfo":return openM(`<h3 style="margin:0 0 6px">내 정보 수정</h3><p class="m" style="margin:0">아이디(${E(S.user.id)})는 바꿀 수 없어요.</p>
<label for="acn">이름</label><input id="acn" maxlength="20" value="${E(S.user.name)}">
<label for="ace">이메일</label><input id="ace" type="email" maxlength="100" value="${E(S.user.email)}">
<label for="acp">지금 비밀번호 (확인용)</label><input id="acp" type="password" autocomplete="current-password">
<div class="row" style="justify-content:flex-end"><button class="btn o" data-a="close">취소</button><button class="btn r" data-a="acInfoOk">저장</button></div>`,"440px");
case"acInfoOk":{const name=$("#acn").value.trim(),email=$("#ace").value.trim(),pw=$("#acp").value;
if(!name||!email)return toast("이름과 이메일을 입력해 주세요.");if(!pw)return toast("지금 비밀번호를 입력해 주세요.");
return send(b,"/api/me/info","PUT",{name,email,pw},"내 정보를 저장했어요.",j=>{S.user=j})}
// 비밀번호 변경 창: 지금 비밀번호 + 새 비밀번호 2번
case"acPw":return openM(`<h3 style="margin:0 0 6px">비밀번호 변경</h3><p class="m" style="margin:0">새 비밀번호는 ${PW_MIN}~${PW_MAX}자. 바꾸면 다른 기기에서는 로그아웃돼요.</p>
<label for="acc">지금 비밀번호</label><input id="acc" type="password" autocomplete="current-password">
<label for="acw">새 비밀번호</label><input id="acw" type="password" autocomplete="new-password">
<label for="acw2">새 비밀번호 확인</label><input id="acw2" type="password" autocomplete="new-password">
<div class="row" style="justify-content:flex-end"><button class="btn o" data-a="close">취소</button><button class="btn r" data-a="acPwOk">변경하기</button></div>`,"440px");
case"acPwOk":{const cur=$("#acc").value,pw=$("#acw").value;
if(!cur)return toast("지금 비밀번호를 입력해 주세요.");if(pw.length<PW_MIN||pw.length>PW_MAX)return toast(`새 비밀번호는 ${PW_MIN}~${PW_MAX}자로 해 주세요.`);
if(pw!==$("#acw2").value)return toast("새 비밀번호 두 칸이 서로 달라요.");if(pw===cur)return toast("지금과 다른 비밀번호로 해 주세요.");
return send(b,"/api/me/pw","POST",{cur,pw},"비밀번호를 바꿨어요.")}
}}
// [계정 찾기] 로그인 창 아래 [아이디 찾기] · [비밀번호 찾기] → 결과는 가입한 이메일로
// 서버: POST /api/find-id {email} · POST /api/pw-reset/request {id, email} · POST /api/pw-reset/confirm {id, code, pw}
//   아이디 · 이메일이 틀려도 화면에는 "맞으면 보냈어요"만 나옴 (남이 가입 여부를 알아내지 못하게)
const RESET_MIN=10; // 인증 코드 유효 시간(분) (api/find-account.js의 RESET_MIN과 같게)
let FIND_ID=""; // 비밀번호 찾기 ①에서 적은 아이디 (②에서 같이 보냄)
// acFindM(탭, 미리 채울 아이디) = 찾기 창 ① ("id" 아이디 찾기: 이메일 / "pw" 비밀번호 찾기: 아이디 + 이메일)
function acFindM(t,id){const tab=(v,n)=>`<button class="${t===v?"on":""}" data-a="acFind" data-v="${v}">${n}</button>`,back=`<button class="btn o" data-a="login">로그인으로</button>`;
openM(`<div class="tabs" style="margin:0 0 8px">${tab("id","아이디 찾기")}${tab("pw","비밀번호 찾기")}</div>`+(t==="id"
?`<p class="m" style="margin:0">가입할 때 쓴 이메일을 넣으면 그 메일로 아이디를 보내 드려요.</p>
<label for="afe">이메일</label><input id="afe" type="email" maxlength="100" placeholder="name@example.com">
<div class="row" style="justify-content:flex-end">${back}<button class="btn r" data-a="acFindId">아이디 받기</button></div>`
:`<p class="m" style="margin:0">아이디와 가입한 이메일이 맞으면 그 메일로 6자리 인증 코드를 보내 드려요. (${RESET_MIN}분 동안 쓸 수 있어요)</p>
<label for="afi">아이디</label><input id="afi" maxlength="16" value="${E(id||"")}">
<label for="afm">가입한 이메일</label><input id="afm" type="email" maxlength="100" placeholder="name@example.com">
<div class="row" style="justify-content:flex-end">${back}<button class="btn r" data-a="acFindPw">인증 코드 받기</button></div>`),"440px")}
// acCodeM() = 비밀번호 찾기 ② 인증 코드 + 새 비밀번호 2번
const acCodeM=()=>openM(`<h3 style="margin:0 0 6px">🔐 인증 코드 입력</h3><p class="m" style="margin:0">아이디와 이메일이 맞으면 메일로 6자리 코드를 보냈어요. ${RESET_MIN}분 안에 입력해 주세요. 메일이 안 보이면 스팸함도 확인해 주세요.</p>
<label for="afc">인증 코드</label><input id="afc" inputmode="numeric" maxlength="6" autocomplete="one-time-code" placeholder="123456">
<label for="afw">새 비밀번호 (${PW_MIN}~${PW_MAX}자)</label><input id="afw" type="password" autocomplete="new-password">
<label for="afw2">새 비밀번호 확인</label><input id="afw2" type="password" autocomplete="new-password">
<div class="row" style="justify-content:space-between;align-items:center"><button class="btn sm o" data-a="acFind" data-v="pw">코드 다시 받기</button><span><button class="btn o" data-a="login">취소</button> <button class="btn r" data-a="acFindPwOk">비밀번호 바꾸기</button></span></div>`,"440px");
// acFindAsk(버튼, 주소, 보낼 것, 성공하면) = 서버에 보내는 동안 버튼을 잠금 (실패하면 풀고 오류 토스트)
function acFindAsk(b,url,body,ok){b.disabled=true;api(url,"POST",body).then(ok).catch(e=>{b.disabled=false;toast(e.message)})}
function acFindAct(a,b){
switch(a){
// 찾기 창 열기 · 탭 바꾸기 (로그인 창에 적던 아이디를 미리 채움)
case"acFind":return acFindM(b.dataset.v||"id",(($("#aid")||{}).value||($("#afi")||{}).value||FIND_ID||"").trim());
// 아이디 찾기: 이메일 → 메일로 아이디
case"acFindId":{const email=$("#afe").value.trim();if(!EMAIL_RE.test(email))return toast("이메일 주소를 확인해 주세요. (예: name@example.com)");
return acFindAsk(b,"/api/find-id",{email},()=>openM(`<h3 style="margin:0 0 6px">📧 메일을 확인해 주세요</h3><p><b>${E(email)}</b>(으)로 가입된 아이디가 있으면 메일로 보냈어요.<br><span class="m">메일이 안 보이면 스팸함도 확인해 주세요.</span></p>
<div class="row" style="justify-content:flex-end"><button class="btn r" data-a="login">로그인으로</button></div>`,"440px"))}
// 비밀번호 찾기 ①: 아이디 + 이메일 → 메일로 코드 → ② 창
case"acFindPw":{const id=$("#afi").value.trim(),email=$("#afm").value.trim();if(!id)return toast("아이디를 입력해 주세요.");if(!EMAIL_RE.test(email))return toast("이메일 주소를 확인해 주세요. (예: name@example.com)");
return acFindAsk(b,"/api/pw-reset/request",{id,email},()=>{FIND_ID=id;acCodeM()})}
// 비밀번호 찾기 ②: 코드 + 새 비밀번호 → 바뀌면 로그인 창 (아이디 채워 둠)
case"acFindPwOk":{const code=$("#afc").value.trim(),pw=$("#afw").value;if(!/^\d{6}$/.test(code))return toast("메일로 받은 6자리 숫자를 입력해 주세요.");
if(pw.length<PW_MIN||pw.length>PW_MAX)return toast(`새 비밀번호는 ${PW_MIN}~${PW_MAX}자로 해 주세요.`);if(pw!==$("#afw2").value)return toast("새 비밀번호 두 칸이 서로 달라요.");
return acFindAsk(b,"/api/pw-reset/confirm",{id:FIND_ID,code,pw},()=>{S.am="in";authM();$("#aid").value=FIND_ID;$("#apw").focus();toast("비밀번호를 바꿨어요. 새 비밀번호로 로그인해 주세요.")})}
}}
// 창 안에서 Enter = 저장 / 변경하기 · [계정 찾기] 찾기 창의 빨간 버튼
document.addEventListener("keydown",e=>{if(e.key!=="Enter")return;const id=e.target.id,k=["acn","ace","acp"].includes(id)?"acInfoOk":["acc","acw","acw2"].includes(id)?"acPwOk":id==="afe"?"acFindId":["afi","afm"].includes(id)?"acFindPw":["afc","afw","afw2"].includes(id)?"acFindPwOk":"";
if(!k)return;const b=$(`[data-a="${k}"]`);if(b&&!b.disabled)act(k,b)});
