// [버튼 동작] 버튼마다 onClick={on} + data-a="이름" → act("이름", 버튼)이 실행됨 (예전 js/actions.js)
//   d = 버튼의 data- 값들 (data-id → d.id), r = 지금 보는 팀채팅 방
//   break로 끝나면 맨 아래 render()로 화면을 다시 그리고, return으로 끝나면 안 그림
import { S, TM, C, LV, RPR, myApp, ctOf, openM, closeM, toast, render, UI } from "./store";
import { $, ymd, okImg, okPdf } from "./util";
import { api, loadAll, loadRoom, room, send, tsend, upFile, upRaw, clearUserCache } from "./api";
import { openRoles, rsAct, rsSlots } from "./features/roles";
import { avatar, mpSaveProf, mpLoadProf, rvM } from "./pages/MyPage";
import { RMN } from "./pages/Team";
import { admAct } from "./pages/Admin";
import { nxAct } from "./features/notice";
import { ivAct } from "./features/invite";
import { cmAct } from "./features/contestManage";
import { dsAct } from "./features/dashboard";
import { acAct, signupError, PW_MIN, PW_MAX } from "./features/account";
import { fvAct } from "./features/fav";
import { ldAct } from "./features/leader";

// on = 버튼의 onClick에 붙이는 함수. 링크(<a>)면 주소 이동을 막고 act를 부름
export const on = e => { const b = e.currentTarget; if (b.tagName === "A") e.preventDefault(); act(b.dataset.a, b); };

// 창 아래쪽 [취소] [확인] 버튼 줄
export const Foot = ({ children, close = "취소" }) => <div className="row" style={{ justifyContent: "flex-end" }}><button className="btn o" data-a="close" onClick={on}>{close}</button>{children}</div>;
// 확인 창 (제목 · 설명 · 빨간 버튼)
export const confirmM = (title, msg, btn) => openM(<><h3 style={{ margin: "0 0 6px" }}>{title}</h3><p className="m">{msg}</p><Foot>{btn}</Foot></>);

// authM() = 로그인/회원가입 창 (S.am이 "up"이면 이메일·이름 칸이 더 나옴). fill = 미리 채울 아이디
export function authM(fill) {
  const up = S.am === "up";
  openM(<>
    <div className="tabs" style={{ margin: "0 0 8px" }}><button className={up ? "" : "on"} data-a="am" data-v="in" onClick={on}>로그인</button><button className={up ? "on" : ""} data-a="am" data-v="up" onClick={on}>회원가입</button></div>
    {up && <><label htmlFor="ae">이메일</label><input id="ae" type="email" maxLength={100} placeholder="name@example.com" /><label htmlFor="an">이름</label><input id="an" maxLength={20} /></>}
    <label htmlFor="aid">ID</label><input id="aid" defaultValue={fill || ""} autoFocus={!fill} {...(up ? { maxLength: 16, placeholder: "영문 · 숫자 4~16자" } : {})} />
    <label htmlFor="apw">비밀번호</label><input id="apw" type="password" autoFocus={!!fill} {...(up ? { placeholder: `${PW_MIN}~${PW_MAX}자`, autoComplete: "new-password" } : {})} />
    {up && <><label htmlFor="apw2">비밀번호 확인</label><input id="apw2" type="password" autoComplete="new-password" /></>}
    {!up && <p style={{ margin: "8px 0 0", textAlign: "right" }}><button className="btn sm o" data-a="acFind" data-v="id" onClick={on}>아이디 찾기</button> <button className="btn sm o" data-a="acFind" data-v="pw" onClick={on}>비밀번호 찾기</button></p>}
    <Foot><button className="btn r" data-a="authOk" onClick={on}>{up ? "가입하기" : "로그인"}</button></Foot>
  </>);
}

// [게시판] 지원 창: 희망 직무 + 자기소개서 (r = 상세 화면에서 누른 직무를 미리 선택)
function ApplyBox({ t, r }) {
  const c = ctOf(t);
  return <>
    <p className="m" style={{ margin: 0 }}>{c.t}</p><h3 style={{ margin: "0 0 2px" }}>{t.name} 지원하기</h3><p className="m" style={{ margin: 0 }}><span className={"lv l" + t.lv}>{LV[t.lv]}</span> {t.cond}</p>
    <label htmlFor="ar">희망 직무</label><select id="ar" defaultValue={r}>{openRoles(t).map(x => <option key={x}>{x}</option>)}</select>
    <label htmlFor="ai">자기소개서</label><textarea id="ai" rows={7} maxLength={500} autoFocus placeholder="관련 경험, 맡고 싶은 역할, 참여 가능한 시간 등을 적어 주세요. (10자 이상)" onInput={e => { $("#aic").textContent = e.target.value.length; }} /><p className="m cnt"><span id="aic">0</span> / 500자</p>
    <label style={{ display: "flex", alignItems: "center", gap: 6, cursor: "pointer", marginTop: 4 }}><input type="checkbox" id="apf" defaultChecked style={{ margin: 0, width: "auto" }} />내 프로필(소속 · 경력·자격증 · 수상내역 · 포폴)도 함께 보내기</label>
    <Foot><button className="btn r" data-a="applyOk" data-id={t.id} onClick={on}>지원하기</button></Foot>
  </>;
}

// 신고 창 (모집글/회원 공통)
function reportM(tt, id, label) {
  openM(<><h3 style={{ margin: "0 0 2px" }}>{tt === "post" ? "모집글" : "회원"} 신고</h3><p className="m" style={{ margin: 0 }}>{label}</p>
    <label htmlFor="rpr">신고 사유</label><select id="rpr">{RPR.map(r => <option key={r}>{r}</option>)}</select>
    <label htmlFor="rpd">상세 내용 (선택)</label><textarea id="rpd" rows={3} maxLength={500} placeholder="관리자가 확인할 수 있게 구체적으로 적어 주세요." />
    <Foot><button className="btn r" data-a="reportOk" data-t={tt} data-id={id} onClick={on}>신고하기</button></Foot></>);
}

// 미리보기 창 (공지 첨부 · 자료): 이미지 / PDF / 그 밖
const preview = (name, f, kind) => openM(<><h3 style={{ margin: "0 0 10px" }}>{name}</h3>
  {kind === "img" ? <img src={f} alt={name} style={{ maxWidth: "100%", maxHeight: "65vh", display: "block", margin: "0 auto", borderRadius: 4 }} />
    : kind === "pdf" ? <iframe src={f} title={name} style={{ width: "100%", height: "65vh", border: "1px solid var(--line)", borderRadius: 4 }} />
      : <p className="empty">이 형식은 미리보기를 지원하지 않아요. 다운로드해서 확인해 주세요.</p>}
  <Foot close="닫기"><a className="btn r" href={f + "?dl=1"} download={name}>다운로드</a></Foot></>, "760px");

const ListOr = ({ a, f }) => a.length ? a.map(f) : <p className="empty" style={{ padding: "4px 0" }}>없음</p>;

// ★ act(이름, 버튼)
export function act(a, b) {
  const d = b.dataset, r = S.user ? room(S.tid) : null;
  if (a.startsWith("adm")) return admAct(a, b);   // 관리자 (pages/Admin.jsx)
  if (a.startsWith("nx")) return nxAct(a, b);     // 공지·알림 (features/notice.jsx)
  if (a.startsWith("iv")) return ivAct(a, b);     // 초대 (features/invite.jsx)
  if (a.startsWith("cm")) return cmAct(a, b);     // 공모전 관리 (features/contestManage.jsx)
  if (a.startsWith("ds")) return dsAct(a, b);     // 대시보드 (features/dashboard.jsx)
  if (a.startsWith("ac")) return acAct(a, b);     // 내 계정 · 계정 찾기 (features/account.jsx)
  if (a.startsWith("rs")) return rsAct(a, b);     // 모집 직무 (features/roles.jsx)
  if (a.startsWith("fv")) return fvAct(a, b);     // 찜 (features/fav.jsx)
  if (a.startsWith("ld")) return ldAct(a, b);     // 팀장 프로필 (features/leader.jsx)
  switch (a) {
    // ---- 회원: 로그인 · 회원가입 · 로그아웃 · 탈퇴 ----
    case "login": case "join": S.am = a === "join" ? "up" : "in"; return authM();
    case "am": S.am = d.v; return authM();
    // 홈 슬라이드 ‹ › : data-k = 움직일 줄의 id, data-v = -1(왼쪽) / 1(오른쪽)
    case "sl": { const t = document.getElementById(d.k); if (t) t.scrollBy({ left: +d.v * t.clientWidth * .8, behavior: "smooth" }); return; }
    case "authOk": {
      const id = $("#aid").value.trim(), pw = $("#apw").value, up = S.am === "up"; if (!id || !pw) return toast("ID와 비밀번호를 입력해 주세요.");
      const body = { id, pw };
      if (up) { body.name = $("#an").value.trim(); body.email = $("#ae").value.trim(); if (!body.name || !body.email) return toast("이메일과 이름을 입력해 주세요."); const bad = signupError(id, pw, $("#apw2").value, body.email); if (bad) return toast(bad); }
      b.disabled = true;
      api(up ? "/api/signup" : "/api/login", "POST", body).then(u => { S.user = u; clearUserCache(); closeM(); toast(up ? "가입이 완료됐어요." : u.wasDormant ? "휴면 상태가 해제됐어요. 다시 오신 걸 환영해요!" : "로그인했어요."); loadAll(); }).catch(e => { b.disabled = false; toast(e.message); });
      return;
    }
    case "logout": api("/api/logout", "POST").catch(() => { }).then(loadAll); S.user = null; S.apps = []; S.recv = []; clearUserCache(); location.hash = "home"; toast("로그아웃했어요."); break;
    case "quit": return openM(<><h3 style={{ margin: "0 0 6px" }}>회원탈퇴</h3><p className="m">탈퇴하면 바로 로그인할 수 없고, 진행 중인 지원은 취소돼요. 30일이 지나면 이름·이메일 등 개인정보가 파기되며, 그 전에는 관리자에게 복구를 요청할 수 있어요. 확인을 위해 비밀번호를 입력해 주세요.</p><label htmlFor="qpw">비밀번호</label><input id="qpw" type="password" autoFocus /><Foot><button className="btn r" data-a="quitOk" onClick={on}>탈퇴하기</button></Foot></>);
    case "quitOk": {
      const pw = $("#qpw").value; if (!pw) return toast("비밀번호를 입력해 주세요."); b.disabled = true;
      api("/api/me", "DELETE", { pw }).then(() => { S.user = null; S.apps = []; S.recv = []; closeM(); location.hash = "home"; toast("회원탈퇴가 완료됐어요."); loadAll(); }).catch(e => { b.disabled = false; toast(e.message); });
      return;
    }
    case "close": return closeM();
    // ---- [게시판] 지원 ----
    case "apply": { if (!S.user) { toast("로그인이 필요해요."); return authM(); } const t = TM.find(x => x.id === +d.id); return openM(<ApplyBox t={t} r={d.r} />, "560px"); }
    case "applyOk": {
      const intro = $("#ai").value.trim(); if (intro.length < 10) return toast("자기소개서를 10자 이상 작성해 주세요."); if (myApp(+d.id)) return toast("이미 지원한 팀이에요.");
      return send(b, `/api/posts/${+d.id}/apply`, "POST", { role: $("#ar").value, intro, share: $("#apf").checked }, "지원했어요. 마이페이지에서 현황을 확인하세요.");
    }
    case "cancelApp": return confirmM("지원 취소", `"${TM.find(t => t.id === +d.id).name}" 팀 지원을 취소할까요? 작성한 자기소개서도 함께 지워져요.`, <button className="btn r" data-a="cancelOk" data-id={d.id} onClick={on}>지원 취소</button>);
    case "cancelOk": { const x = myApp(+d.id); if (!x) return closeM(); return send(b, `/api/apps/${x.aid}/cancel`, "POST", null, "지원을 취소했어요."); }
    // [게시판] 공모전 필터·검색 / [주요공모전] 직군 필터 · 이 공모전으로 팀 만들기
    case "bsearch": S.bq = $("#bq").value.trim(); break;
    case "bclr": S.bq = ""; S.bc = 0; break;
    case "cr": S.cr = d.v; break;
    case "ctr": S.ctr = d.v; break;
    case "mkTeam": { const c = C.find(x => x.id === +d.id); S.edit = 0; S.pre = c.t; if (!S.user) toast("로그인 후 모집글을 작성할 수 있어요."); location.hash = "recruit"; return; }
    // ---- [게시판] 모집글 등록·수정 · 마감 · 삭제 ----
    case "recruitOk": {
      const ctitle = $("#rcid").value.trim(); if (!ctitle) return toast("대상 공모전을 골라 주세요.");
      const body = { ctitle, name: $("#rname").value.trim(), lv: +$("#rlv").value, max: Math.max(2, +$("#rmax").value || 4), cond: $("#rcond").value.trim(), desc: $("#rdesc").value.trim(), slots: rsSlots() };
      if (!body.name || !body.cond || !body.slots.length) return toast("팀명, 모집 조건을 입력하고 모집 직무를 한 개 이상 체크해 주세요.");
      const ed = S.edit; return send(b, ed ? `/api/posts/${ed}` : "/api/posts", ed ? "PUT" : "POST", body, ed ? "모집글을 수정했어요." : "모집글이 등록됐어요.", j => { S.edit = 0; S.pre = ""; location.hash = "post/" + j.id; });
    }
    case "pStat": return send(b, `/api/posts/${d.id}/status`, "POST", { status: d.v }, d.v === "closed" ? "모집을 마감했어요. 대기 중인 신청서는 마이페이지에서 계속 결정할 수 있어요." : "모집을 다시 열었어요.");
    case "edit": S.edit = +d.id; if (location.hash === "#recruit") break; location.hash = "recruit"; return;
    case "del": { const t = TM.find(x => x.id === +d.id); return confirmM("모집글 삭제", `"${t.name}" 모집글을 삭제할까요? 삭제하면 되돌릴 수 없어요.`, <button className="btn r" data-a="delOk" data-id={t.id} onClick={on}>삭제하기</button>); }
    case "delOk": return send(b, `/api/posts/${+d.id}`, "DELETE", null, "모집글을 삭제했어요.", () => { if (location.hash.startsWith("#post/")) location.hash = "board"; });
    // 신고: 모집글(data-t=post) 또는 회원(data-t=user)
    case "report": { if (!S.user) { toast("로그인이 필요해요."); return authM(); } const t = d.t === "post" ? TM.find(x => x.id === +d.id) : null; return reportM(d.t, d.id, t ? t.name : d.n || d.id); }
    case "reportOk": return send(b, "/api/reports", "POST", { ttype: d.t, tid: d.id, reason: $("#rpr").value, detail: $("#rpd").value }, "신고가 접수됐어요. 관리자가 확인할게요.");
    case "bf": S.f = +d.v; break;
    // [팀채팅] 탭 · 자료 필터 / 캘린더 달 넘기기(mv) · 날짜 고르기(sel)
    case "tt": S.tt = d.v; if (S.user) loadRoom(S.tid); break;
    case "lf": S.lf = d.v; break;
    case "mv": { const o = location.hash.startsWith("#team") ? S.cm : S.mm; o.m += +d.v; if (o.m < 0) { o.m = 11; o.y--; } if (o.m > 11) { o.m = 0; o.y++; } break; }
    case "sel": S.sel = d.d; break;
    // ---- 팀채팅 (모두 서버에 저장) ----
    case "ntAdd": {
      const t = $("#nti").value.trim(); if (!t) return toast("공지 제목을 입력해 주세요."); const f = $("#nim").files[0];
      if (f && !(okImg(f) || okPdf(f) || /\.mp4$/i.test(f.name))) return toast("공지 첨부는 pdf, jpg, png, mp4 파일만 올릴 수 있어요.");
      const body = { t, b: $("#ntb").value.trim(), u: $("#ntu").value.trim() }; b.disabled = true; if (f) toast("파일을 올리는 중이에요…");
      return (f ? upFile(S.tid, f, "notice") : Promise.resolve(null)).then(x => { if (x) body.fid = x.fid; return tsend(b, "/nt", "POST", body, "공지를 등록했어요."); }).catch(e => { b.disabled = false; toast(e.message); });
    }
    // 채팅 보내기 (보내는 중에는 busy 표시로 두 번 안 보내지게)
    case "send": {
      const c = $("#ci"), v = c && c.value.trim(); if (!v || c.disabled || c.dataset.busy) return; c.dataset.busy = 1; c.value = "";
      return api(`/api/teams/${S.tid}/msgs`, "POST", { t: v }).then(() => loadRoom(S.tid, true)).then(() => { const n = $("#ci"); if (n) n.focus(); })
        .catch(e => { const n = $("#ci"); if (n && !n.value) n.value = v; toast(e.message); }).finally(() => { const n = $("#ci"); if (n) delete n.dataset.busy; });
    }
    case "ck": return tsend(null, `/msgs/${r.msgs[+d.i].id}/check`, "POST");
    // 채팅 신고 (말풍선 우클릭 메뉴 → 사유 입력 창)
    case "msgReport": {
      UI.ctx = null; const m = r.msgs.find(x => x.id === +d.mid); if (!m) return render();
      return openM(<><h3 style={{ margin: "0 0 6px" }}>채팅 신고</h3><div style={{ background: "var(--soft)", borderRadius: 6, padding: "10px 12px" }}><span className="m">{m.w} · {m.h}</span><p style={{ margin: "2px 0 0", whiteSpace: "pre-wrap" }}>{m.t}</p></div>
        <label htmlFor="mrd">신고 사유</label><textarea id="mrd" rows={3} maxLength={500} placeholder="어떤 점이 문제인지 적어 주세요." autoFocus />
        <p className="m" style={{ margin: "6px 0 0" }}>신고는 관리자에게 전달돼요. 관리자가 대화 내용을 확인해서 정지할 만한 경우에만 이 팀채팅에서 채팅을 정지해요. (신고한 사실은 상대에게 알리지 않아요)</p>
        <Foot><button className="btn r" data-a="msgReportOk" data-mid={m.id} onClick={on}>신고하기</button></Foot></>);
    }
    case "msgReportOk": { const detail = $("#mrd").value.trim(); if (!detail) return toast("신고 사유를 적어 주세요."); return tsend(b, `/msgs/${+d.mid}/report`, "POST", { detail }, "신고가 접수됐어요. 관리자가 확인할게요."); }
    // 팀장: 수정 권한 주기/회수, 팀에서 내보내기
    case "tmEditor": return tsend(b, `/members/${encodeURIComponent(d.uid)}/editor`, "POST", { on: d.on === "1" }, d.on === "1" ? "수정 권한을 줬어요." : "수정 권한을 회수했어요.");
    case "tmKick": return confirmM("팀에서 내보내기", `${d.n}님을 이 팀에서 내보낼까요? 팀채팅에 더 이상 들어올 수 없고, 이 팀에 다시 지원할 수 없어요. 지금까지 쓴 메시지와 글은 남아요. 되돌릴 수 없어요.`, <button className="btn r" data-a="tmKickOk" data-uid={d.uid} data-n={d.n} onClick={on}>내보내기</button>);
    case "tmKickOk": return tsend(b, `/members/${encodeURIComponent(d.uid)}/kick`, "POST", null, d.n + "님을 팀에서 내보냈어요.").then(loadAll);
    // 미리보기: 공지 첨부(pvn) / 자료(pvf)
    case "pvn": { const x = r.nt[+d.i]; return preview(x.fn, x.f, "pdf"); }
    case "pvf": { const x = r.lib[+d.i]; return preview(x.n, x.f, x.k === "이미지" ? "img" : x.k === "PDF" ? "pdf" : ""); }
    // 자료 추가: 파일을 골랐으면 올리고, 아니면 링크로
    case "libAdd": {
      const f = $("#lfile").files[0], u = $("#lurl").value.trim();
      if (f) {
        if (!(okImg(f) || okPdf(f))) return toast("이미지는 jpg, png, PDF는 pdf 파일만 올릴 수 있어요. 그 밖의 자료는 링크로 공유해 주세요.");
        b.disabled = true; toast("파일을 올리는 중이에요…"); return upFile(S.tid, f, "library").then(x => tsend(b, "/lib", "POST", { fid: x.fid }, "자료를 추가했어요.")).catch(e => { b.disabled = false; toast(e.message); });
      }
      if (!/^https?:\/\//.test(u)) return toast("파일을 고르거나 https:// 링크를 입력해 주세요."); return tsend(b, "/lib", "POST", { u }, "링크를 추가했어요.");
    }
    case "vAdd": { const q = $("#vq").value.trim(), o = $("#vo").value.split("\n").map(s => s.trim()).filter(Boolean); if (!q || o.length < 2) return toast("질문과 선택지를 2개 이상 입력해 주세요."); return tsend(b, "/vt", "POST", { q, o }, "투표를 만들었어요."); }
    case "vote": return tsend(null, `/vt/${r.vt[+d.v].id}/pick`, "POST", { o: +d.o });
    // 시간 조율: 1시간 칸을 눌러 '가능' 켜고 끄기 · 날짜 넘기기
    case "av": return tsend(null, "/avail", "POST", { d: d.d, h: +d.h });
    case "avDay": { const x = new Date(S.avd + "T00:00"); x.setDate(x.getDate() + +d.v); S.avd = ymd(x); break; }
    case "avGo": S.avd = d.v; break;
    // 공지·자료·투표·일정 공통 (d.k = nt · lib · vt · ev): 삭제 확인(rm) / 수정 창(ed) / 수정 저장(edOk) / 삭제(rmOk)
    case "rm": { const it = r[d.k][+d.i], nm = it.t || it.q || it.n; return confirmM(RMN[d.k] + " 삭제", `"${nm}" ${RMN[d.k]}을(를) 삭제할까요? 삭제하면 되돌릴 수 없어요.`, <button className="btn r" data-a="rmOk" data-k={d.k} data-i={d.i} onClick={on}>삭제하기</button>); }
    case "ed": {
      const k = d.k, i = d.i, it = r[k][+i];
      const f = k === "nt" ? <><label htmlFor="xt">제목</label><input id="xt" defaultValue={it.t} /><label htmlFor="xb">내용</label><textarea id="xb" rows={3} defaultValue={it.b} /><label htmlFor="xu">링크</label><input id="xu" defaultValue={it.u} placeholder="https://…" /></>
        : k === "vt" ? <><label htmlFor="xt">투표 질문</label><input id="xt" defaultValue={it.q} /><label htmlFor="xb">선택지 (줄바꿈으로 구분, 2개 이상)</label><textarea id="xb" rows={4} defaultValue={it.o.map(o => o.x).join("\n")} /><p className="m" style={{ margin: "6px 0 0" }}>그대로 둔 선택지는 표 수가 유지되고, 새 선택지는 0표부터 시작해요.</p></>
          : <><label htmlFor="xd">날짜</label><input id="xd" type="date" defaultValue={it.d} /><label htmlFor="xt">일정 제목</label><input id="xt" defaultValue={it.t} /><label style={{ marginTop: 10 }}><input type="checkbox" id="xc" defaultChecked={!!it.todo} /> 해야할 일 태그 붙이기</label></>;
      return openM(<><h3 style={{ margin: "0 0 6px" }}>{RMN[k]} 수정</h3>{f}<Foot><button className="btn r" data-a="edOk" data-k={k} data-i={i} onClick={on}>저장하기</button></Foot></>);
    }
    case "edOk": {
      const k = d.k, it = r[k][+d.i], t = $("#xt").value.trim(); let body;
      if (k === "nt") { if (!t) return toast("공지 제목을 입력해 주세요."); body = { t, b: $("#xb").value.trim(), u: $("#xu").value.trim() }; }
      else if (k === "vt") { const o = [...new Set($("#xb").value.split("\n").map(s => s.trim()).filter(Boolean))]; if (!t || o.length < 2) return toast("질문과 선택지를 2개 이상 입력해 주세요."); body = { q: t, o }; }
      else { const dt = $("#xd").value; if (!dt || !t) return toast("날짜와 일정 제목을 입력해 주세요."); body = { d: dt, t, todo: $("#xc").checked }; }
      return tsend(b, `/${k}/${it.id}`, "PUT", body, RMN[k] + "을(를) 수정했어요.");
    }
    case "rmOk": return tsend(b, `/${d.k}/${r[d.k][+d.i].id}`, "DELETE", null, RMN[d.k] + "을(를) 삭제했어요.");
    // 일정 추가 · 해야할 일 완료 체크
    case "evAdd": { const dt = $("#ed").value, t = $("#et").value.trim(); if (!dt || !t) return toast("날짜와 일정 제목을 입력해 주세요."); S.sel = dt; return tsend(b, "/ev", "POST", { d: dt, t, todo: $("#etd").checked }, "일정을 추가했어요."); }
    case "todo": return tsend(null, `/ev/${r.ev[+d.i].id}/done`, "POST");
    // ---- [마이페이지] 개인 프로필: S.prof를 바꾼 뒤 서버에 저장 ----
    case "affSave": S.prof.aff = $("#aff").value.trim(); mpSaveProf("소속을 저장했어요."); break;
    case "awAdd": { const v = $("#awi").value.trim(); if (!v) return toast("수상내역을 입력해 주세요."); S.prof.aw.push(v); mpSaveProf("수상내역을 추가했어요."); break; }
    case "awDel": S.prof.aw.splice(+d.i, 1); mpSaveProf("수상내역을 삭제했어요."); break;
    // ---- [마이페이지] 프로필 사진 ----
    case "phPick": return openM(<><h3 style={{ margin: "0 0 6px" }}>프로필 사진</h3><p className="m" style={{ margin: "0 0 10px" }}>jpg · png, 5MB까지. 내 마이페이지와, 내가 '프로필 함께 보내기'로 지원한 팀의 팀장에게만 보여요.</p><input type="file" id="phf" accept="image/png,image/jpeg" /><Foot><button className="btn r" data-a="phUp" onClick={on}>올리기</button></Foot></>);
    case "phUp": {
      const f = $("#phf").files[0]; if (!f) return toast("사진을 골라 주세요."); if (!/\.(jpe?g|png)$/i.test(f.name)) return toast("jpg, png 사진만 올릴 수 있어요."); if (f.size > 5 * 1024 * 1024) return toast("사진은 5MB까지 올릴 수 있어요.");
      b.disabled = true; return upRaw("/api/me/photo", f, "사진을 올리지 못했어요.").then(() => { closeM(); toast("프로필 사진을 바꿨어요."); mpLoadProf(); }).catch(e => { b.disabled = false; toast(e.message); });
    }
    case "phDel": return send(b, "/api/me/photo", "DELETE", null, "프로필 사진을 지웠어요.");
    case "carAdd": { const v = $("#cari").value.trim(); if (!v) return toast("경력이나 자격증을 입력해 주세요."); S.prof.car.push(v); mpSaveProf("경력·자격증을 추가했어요."); break; }
    case "carDel": S.prof.car.splice(+d.i, 1); mpSaveProf("경력·자격증을 삭제했어요."); break;
    case "pfAdd": { const t = $("#pft").value.trim(), u = $("#pfu").value.trim(); if (!t || !/^https?:\/\//.test(u)) return toast("제목과 https:// 링크를 입력해 주세요."); S.prof.pf.push({ t, u }); mpSaveProf("포폴을 추가했어요."); break; }
    case "pfDel": S.prof.pf.splice(+d.i, 1); mpSaveProf("포폴을 삭제했어요."); break;
    // ---- [마이페이지] 지원 결과: 불참여(skip) · 합격 확인(confirm) ----
    case "skip": return confirmM("불참여", `"${TM.find(t => t.id === +d.id).name}" 팀에 합격했지만 참여하지 않을까요? 팀장에게 불참여가 전달되고 되돌릴 수 없어요.`, <button className="btn r" data-a="skipOk" data-id={d.id} onClick={on}>불참여하기</button>);
    case "skipOk": return send(b, `/api/apps/${myApp(+d.id).aid}/skip`, "POST", null, "불참여 처리했어요.");
    case "confirm": { const x = myApp(+d.id); return send(b, `/api/apps/${x.aid}/confirm`, "POST", null, x.res === "합" ? "팀에 참여했어요. 팀채팅에서 만나요." : "결과를 확인했어요."); }
    // ---- [마이페이지] 받은 신청서: 프로필 보기(pv) · 합격/불합격(recv) ----
    case "pv": {
      const x = S.recv[+d.i];
      return openM(<><div style={{ display: "flex", gap: 12, alignItems: "center" }}>{avatar(x.uid, x.photo, x.n, 56)}<div><h3 style={{ margin: "0 0 2px" }}>{x.n} <span className="rl">{x.role} 지원</span></h3><p className="m" style={{ margin: 0 }}>{x.aff}{x.rt ? <> · <span className="stars">★ {x.rt.toFixed(1)}</span></> : " · 받은 후기 없음"}</p></div></div>
        <div className="sh">자기소개</div><p style={{ margin: "2px 0" }}>{x.intro}</p>{x.hidden && <p className="m" style={{ margin: "10px 0 0", padding: "8px 12px", background: "var(--soft)", borderRadius: 4 }}>지원자가 프로필(소속 · 경력 · 수상 · 포폴)을 함께 보내지 않았어요.</p>}
        <div className="sh">경력 · 자격증</div><ListOr a={x.car} f={(c, i) => <div key={i} className="it" style={{ padding: "6px 0" }}>{c}</div>} />
        <div className="sh">수상내역</div><ListOr a={x.aw} f={(c, i) => <div key={i} className="it" style={{ padding: "6px 0" }}>{c}</div>} />
        <div className="sh">포폴 / 작업물</div><ListOr a={x.pf} f={(p, i) => <div key={i} className="it" style={{ padding: "6px 0" }}><a className="red" href={p.u} target="_blank" rel="noopener">{p.t}</a></div>} />
        <div className="row" style={{ justifyContent: "flex-end", marginTop: 16 }}>{x.uid && <button className="btn o" style={{ marginRight: "auto" }} data-a="report" data-t="user" data-id={x.uid} data-n={x.n} onClick={on}>회원 신고</button>}<button className="btn o" data-a="close" onClick={on}>닫기</button><button className="btn o" data-a="recv" data-i={d.i} data-v="0" onClick={on}>불합격</button><button className="btn r" data-a="recv" data-i={d.i} data-v="1" onClick={on}>합격</button></div></>);
    }
    case "recv": { const x = S.recv[+d.i]; return send(b, `/api/apps/${x.aid}/decide`, "POST", { ok: !!+d.v }, +d.v ? x.n + "님을 합격 처리했어요. 지원자가 확인하면 팀에 합류해요." : x.n + "님을 불합격 처리했어요."); }
    // ---- [마이페이지] 프로젝트 완료 (팀장) ----
    case "doneP": return openM(<><h3 style={{ margin: "0 0 6px" }}>프로젝트 완료</h3><p className="m">"{TM.find(t => t.id === +d.id).name}" 프로젝트를 완료할까요?<br />모집이 마감되고, 대기 중인 지원은 취소돼요. 팀원 모두의 마이페이지 '완료된 프로젝트'에 올라가서 서로 후기를 남길 수 있어요. <b>되돌릴 수 없어요.</b></p><Foot><button className="btn r" data-a="donePOk" data-id={d.id} onClick={on}>완료하기</button></Foot></>);
    case "donePOk": return send(b, `/api/teams/${d.id}/done`, "POST", null, "프로젝트를 완료했어요. 팀원들에게 후기를 남겨 보세요.");
    // ---- [마이페이지] 후기: 별점 · 쓰기 · 삭제 ----
    case "rate": S.rate = +d.v; return render();
    case "rvW": return rvM(+d.p, d.u);
    case "rvOk": { const t = $("#rvt").value.trim(); if (!t) return toast("후기 내용을 입력해 주세요."); return send(b, "/api/reviews", "POST", { pid: +d.p, to: d.u, s: S.rate, t }, d.n + "님에게 후기를 남겼어요."); }
    case "rvDel": return confirmM("후기 삭제", `${d.n}님에게 남긴 후기를 삭제할까요? 삭제하면 되돌릴 수 없어요.`, <button className="btn r" data-a="rvDelOk" data-p={d.p} data-u={d.u} onClick={on}>삭제하기</button>);
    case "rvDelOk": return send(b, `/api/reviews/${d.p}/${encodeURIComponent(d.u)}`, "DELETE", null, "후기를 삭제했어요.");
  }
  render();
}
