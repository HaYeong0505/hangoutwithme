// [내 계정] 마이페이지 [내 정보 수정] · [비밀번호 변경] + [계정 찾기] 아이디 찾기 · 비밀번호 찾기 (예전 js/account.js)
// 서버: PUT /api/me/info {name, email, pw} · POST /api/me/pw {cur, pw}
//       POST /api/find-id {email} · POST /api/pw-reset/request {id, email} · POST /api/pw-reset/confirm {id, code, pw}
import { S, openM, toast } from "../store";
import { $ } from "../util";
import { api, send } from "../api";
import { on, Foot, authM } from "../act";

export const AcBtns = () => <><button className="btn sm o" data-a="acInfo" onClick={on}>내 정보 수정</button> <button className="btn sm o" data-a="acPw" onClick={on}>비밀번호 변경</button></>;
export const PW_MIN = 6, PW_MAX = 12; // lib/account-rules.js의 PW_MIN · PW_MAX와 같게
const RESET_MIN = 10;                 // 인증 코드 유효 시간(분) (api/find-account.js의 RESET_MIN과 같게)

// [가입 검사] signupError(아이디, 비밀번호, 비밀번호 확인, 이메일) = 규칙에 안 맞으면 오류 글 (lib/account-rules.js와 같은 규칙)
const ID_RE = /^[A-Za-z0-9]{4,16}$/, EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export function signupError(id, pw, pw2, email) {
  if (!EMAIL_RE.test(email)) return "이메일 주소를 확인해 주세요. (예: name@example.com)";
  if (!ID_RE.test(id)) return "아이디는 영문 · 숫자 4~16자로 해 주세요.";
  if (pw.length < PW_MIN || pw.length > PW_MAX) return `비밀번호는 ${PW_MIN}~${PW_MAX}자로 해 주세요.`;
  if (pw !== pw2) return "비밀번호 두 칸이 서로 달라요.";
  return "";
}
const h3 = t => <h3 style={{ margin: "0 0 6px" }}>{t}</h3>;
const Red = ({ a, children }) => <button className="btn r" data-a={a} onClick={on}>{children}</button>;

export function acAct(a, b) {
  if (a.startsWith("acFind")) return acFindAct(a, b);
  switch (a) {
    case "acInfo": return openM(<>{h3("내 정보 수정")}<p className="m" style={{ margin: 0 }}>아이디({S.user.id})는 바꿀 수 없어요.</p>
      <label htmlFor="acn">이름</label><input id="acn" maxLength={20} defaultValue={S.user.name} />
      <label htmlFor="ace">이메일</label><input id="ace" type="email" maxLength={100} defaultValue={S.user.email} />
      <label htmlFor="acp">지금 비밀번호 (확인용)</label><input id="acp" type="password" autoComplete="current-password" />
      <Foot><Red a="acInfoOk">저장</Red></Foot></>, "440px");
    case "acInfoOk": {
      const name = $("#acn").value.trim(), email = $("#ace").value.trim(), pw = $("#acp").value;
      if (!name || !email) return toast("이름과 이메일을 입력해 주세요."); if (!pw) return toast("지금 비밀번호를 입력해 주세요.");
      return send(b, "/api/me/info", "PUT", { name, email, pw }, "내 정보를 저장했어요.", j => { S.user = j; });
    }
    case "acPw": return openM(<>{h3("비밀번호 변경")}<p className="m" style={{ margin: 0 }}>새 비밀번호는 {PW_MIN}~{PW_MAX}자. 바꾸면 다른 기기에서는 로그아웃돼요.</p>
      <label htmlFor="acc">지금 비밀번호</label><input id="acc" type="password" autoComplete="current-password" autoFocus />
      <label htmlFor="acw">새 비밀번호</label><input id="acw" type="password" autoComplete="new-password" />
      <label htmlFor="acw2">새 비밀번호 확인</label><input id="acw2" type="password" autoComplete="new-password" />
      <Foot><Red a="acPwOk">변경하기</Red></Foot></>, "440px");
    case "acPwOk": {
      const cur = $("#acc").value, pw = $("#acw").value;
      if (!cur) return toast("지금 비밀번호를 입력해 주세요."); if (pw.length < PW_MIN || pw.length > PW_MAX) return toast(`새 비밀번호는 ${PW_MIN}~${PW_MAX}자로 해 주세요.`);
      if (pw !== $("#acw2").value) return toast("새 비밀번호 두 칸이 서로 달라요."); if (pw === cur) return toast("지금과 다른 비밀번호로 해 주세요.");
      return send(b, "/api/me/pw", "POST", { cur, pw }, "비밀번호를 바꿨어요.");
    }
  }
}

// ---- [계정 찾기] 결과는 가입한 이메일로. 아이디 · 이메일이 틀려도 "맞으면 보냈어요"만 나옴 ----
let FIND_ID = ""; // 비밀번호 찾기 ①에서 적은 아이디 (②에서 같이 보냄)
function acFindM(t, id) {
  const Tab = ({ v, n }) => <button className={t === v ? "on" : ""} data-a="acFind" data-v={v} onClick={on}>{n}</button>, back = <button className="btn o" data-a="login" onClick={on}>로그인으로</button>;
  openM(<><div className="tabs" style={{ margin: "0 0 8px" }}><Tab v="id" n="아이디 찾기" /><Tab v="pw" n="비밀번호 찾기" /></div>
    {t === "id" ? <><p className="m" style={{ margin: 0 }}>가입할 때 쓴 이메일을 넣으면 그 메일로 아이디를 보내 드려요.</p>
      <label htmlFor="afe">이메일</label><input id="afe" type="email" maxLength={100} placeholder="name@example.com" autoFocus />
      <div className="row" style={{ justifyContent: "flex-end" }}>{back}<Red a="acFindId">아이디 받기</Red></div></>
      : <><p className="m" style={{ margin: 0 }}>아이디와 가입한 이메일이 맞으면 그 메일로 6자리 인증 코드를 보내 드려요. ({RESET_MIN}분 동안 쓸 수 있어요)</p>
        <label htmlFor="afi">아이디</label><input id="afi" maxLength={16} defaultValue={id || ""} />
        <label htmlFor="afm">가입한 이메일</label><input id="afm" type="email" maxLength={100} placeholder="name@example.com" />
        <div className="row" style={{ justifyContent: "flex-end" }}>{back}<Red a="acFindPw">인증 코드 받기</Red></div></>}</>, "440px");
}
const acCodeM = () => openM(<>{h3("🔐 인증 코드 입력")}<p className="m" style={{ margin: 0 }}>아이디와 이메일이 맞으면 메일로 6자리 코드를 보냈어요. {RESET_MIN}분 안에 입력해 주세요. 메일이 안 보이면 스팸함도 확인해 주세요.</p>
  <label htmlFor="afc">인증 코드</label><input id="afc" inputMode="numeric" maxLength={6} autoComplete="one-time-code" placeholder="123456" autoFocus />
  <label htmlFor="afw">새 비밀번호 ({PW_MIN}~{PW_MAX}자)</label><input id="afw" type="password" autoComplete="new-password" />
  <label htmlFor="afw2">새 비밀번호 확인</label><input id="afw2" type="password" autoComplete="new-password" />
  <div className="row" style={{ justifyContent: "space-between", alignItems: "center" }}><button className="btn sm o" data-a="acFind" data-v="pw" onClick={on}>코드 다시 받기</button><span><button className="btn o" data-a="login" onClick={on}>취소</button> <Red a="acFindPwOk">비밀번호 바꾸기</Red></span></div></>, "440px");
// 서버에 보내는 동안 버튼을 잠금 (실패하면 풀고 오류 토스트)
function ask(b, url, body, ok) { b.disabled = true; api(url, "POST", body).then(ok).catch(e => { b.disabled = false; toast(e.message); }); }
const val = s => (($(s) || {}).value || "");

function acFindAct(a, b) {
  switch (a) {
    case "acFind": return acFindM(b.dataset.v || "id", (val("#aid") || val("#afi") || FIND_ID).trim());
    case "acFindId": {
      const email = $("#afe").value.trim(); if (!EMAIL_RE.test(email)) return toast("이메일 주소를 확인해 주세요. (예: name@example.com)");
      return ask(b, "/api/find-id", { email }, () => openM(<>{h3("📧 메일을 확인해 주세요")}<p><b>{email}</b>(으)로 가입된 아이디가 있으면 메일로 보냈어요.<br /><span className="m">메일이 안 보이면 스팸함도 확인해 주세요.</span></p>
        <div className="row" style={{ justifyContent: "flex-end" }}><button className="btn r" data-a="login" onClick={on}>로그인으로</button></div></>, "440px"));
    }
    case "acFindPw": {
      const id = $("#afi").value.trim(), email = $("#afm").value.trim(); if (!id) return toast("아이디를 입력해 주세요."); if (!EMAIL_RE.test(email)) return toast("이메일 주소를 확인해 주세요. (예: name@example.com)");
      return ask(b, "/api/pw-reset/request", { id, email }, () => { FIND_ID = id; acCodeM(); });
    }
    case "acFindPwOk": {
      const code = $("#afc").value.trim(), pw = $("#afw").value; if (!/^\d{6}$/.test(code)) return toast("메일로 받은 6자리 숫자를 입력해 주세요.");
      if (pw.length < PW_MIN || pw.length > PW_MAX) return toast(`새 비밀번호는 ${PW_MIN}~${PW_MAX}자로 해 주세요.`); if (pw !== $("#afw2").value) return toast("새 비밀번호 두 칸이 서로 달라요.");
      return ask(b, "/api/pw-reset/confirm", { id: FIND_ID, code, pw }, () => { S.am = "in"; authM(FIND_ID); toast("비밀번호를 바꿨어요. 새 비밀번호로 로그인해 주세요."); });
    }
  }
}

// 창 안에서 Enter = 그 창의 빨간 버튼 (main.jsx의 Enter 처리에서 씀)
export const ENTER = { acn: "acInfoOk", ace: "acInfoOk", acp: "acInfoOk", acc: "acPwOk", acw: "acPwOk", acw2: "acPwOk", afe: "acFindId", afi: "acFindPw", afm: "acFindPw", afc: "acFindPwOk", afw: "acFindPwOk", afw2: "acFindPwOk" };
