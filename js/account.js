// [내 계정] 마이페이지 '개인 프로필'의 [내 정보 수정] · [비밀번호 변경] 버튼과 그 창
// 서버: PUT /api/me/info {name, email, pw} · POST /api/me/pw {cur, pw}
//   둘 다 지금 비밀번호를 한 번 더 확인함 (로그인한 채로 자리를 비운 사이에 남이 바꾸지 못하게)
//   비밀번호를 바꾸면 다른 기기에서 로그인해 있던 것은 로그아웃되고, 🔔 알림이 남음

// acBtns() = 개인 프로필 칸의 두 버튼 (page-mypage.js의 pMy()가 부름)
const acBtns=()=>`<button class="btn sm o" data-a="acInfo">내 정보 수정</button> <button class="btn sm o" data-a="acPw">비밀번호 변경</button>`;
const PW_MIN=6,PW_MAX=12; // 비밀번호 6~12자 (server.js의 PW_MIN · PW_MAX와 같게)

// [가입 검사] signupError(아이디, 비밀번호, 비밀번호 확인, 이메일) = 규칙에 안 맞으면 오류 글, 맞으면 ""
//   actions.js의 authOk(회원가입)가 서버에 보내기 전에 부름. 규칙은 server.js [가입 검사]와 같게
const ID_RE=/^[A-Za-z0-9]{4,16}$/,EMAIL_RE=/^[^\s@]+@[^\s@]+\.[^\s@]+$/;
function signupError(id,pw,pw2,email){
if(!EMAIL_RE.test(email))return"이메일 주소를 확인해 주세요. (예: name@example.com)";
if(!ID_RE.test(id))return"아이디는 영문 · 숫자 4~16자로 해 주세요.";
if(pw.length<PW_MIN||pw.length>PW_MAX)return`비밀번호는 ${PW_MIN}~${PW_MAX}자로 해 주세요.`;
if(pw!==pw2)return"비밀번호 두 칸이 서로 달라요.";
return""}

// acAct(이름, 버튼) = 버튼 동작. actions.js의 act가 'ac'로 시작하는 이름을 여기로 넘김
function acAct(a,b){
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
// 창 안에서 Enter = 저장 / 변경하기
document.addEventListener("keydown",e=>{if(e.key!=="Enter")return;const id=e.target.id,k=["acn","ace","acp"].includes(id)?"acInfoOk":["acc","acw","acw2"].includes(id)?"acPwOk":"";
if(!k)return;const b=$(`[data-a="${k}"]`);if(b&&!b.disabled)act(k,b)});
