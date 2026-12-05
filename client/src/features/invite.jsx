// [초대] 회원 고유 링크 · 팀장이 링크로 팀에 초대 · 받은 초대 수락/거절 (예전 js/invite.js)
// 회원마다 무작위 8글자 코드(S.user.code), 링크는 "…/#u/코드". 아이디·이메일은 링크에 드러나지 않음
// 서버: GET /api/u/:코드 · POST/GET /api/teams/:pid/invites · POST /api/teams/:pid/invites/:id/cancel
//       GET /api/my/invites · POST /api/invites/:id/accept | decline
import { useEffect } from "react";
import { S, TM, ctOf, isAdmin, openM, closeM, toast, render, softRender, route } from "../store";
import { $, dd, ago, List } from "../util";
import { api, loadAll } from "../api";
import { on, Foot } from "../act";
import { openRoles } from "./roles";

const myLink = () => S.user && S.user.code ? location.origin + location.pathname + "#u/" + S.user.code : "";
const IVST = { w: "답 기다리는 중", a: "수락", d: "거절", c: "취소함", x: "무효 (정원 참 등)" };
// 메시지 글자 수 표시 (30자)
const count = id => e => { const x = $("#" + id); if (x) x.textContent = [...e.target.value].length; };

// loadInv() = 받은 초대를 서버에서 받아 S.inv에 넣음. 바뀌었으면 다시 그림 (loadAll이 부름 + 30초마다)
export function loadInv() {
  if (!S.user) { S.inv = []; return Promise.resolve(); }
  return api("/api/my/invites").then(l => { const ch = JSON.stringify(l) !== JSON.stringify(S.inv); S.inv = l; if (ch) route()[0] === "mypage" ? render() : softRender(); }).catch(() => { });
}
setInterval(() => { if (S.user && document.visibilityState === "visible") loadInv(); }, 30000);

// 받은 초대 카드 한 장: 보낸 사람 · 팀 · 직무 · 공모전(마감) · 메시지 · 팀 보기 / 거절 / 수락
function IvCard({ i }) {
  const c = ctOf({ ctitle: i.ctitle }), bad = i.done ? "프로젝트가 끝난 팀이에요" : i.full ? "팀 정원이 다 찼어요" : "";
  return <div className="ivc"><span className="m">{i.from}님이 보낸 팀 초대 · {ago(i.at)}</span>
    <div style={{ margin: "2px 0" }}><b style={{ fontSize: 16 }}>{i.team}</b> <span className="rl">{i.role}</span></div>
    <span className="m">공모전: {c.id ? <button className="lnk" data-a="ivGo" data-l={"#contest/" + c.id} onClick={on}>{c.t}</button> : i.ctitle}{c.d ? ` · ${dd(c.d)}` : ""}</span>
    {i.msg && <p className="ivm">“{i.msg}”</p>}
    <div className="row" style={{ justifyContent: "flex-end", marginTop: 8 }}>{bad && <span className="red" style={{ marginRight: "auto", fontSize: 13 }}>{bad}</span>}<button className="btn sm o" data-a="ivGo" data-l={"#post/" + i.pid} onClick={on}>팀 보기</button><button className="btn sm o" data-a="ivNo" data-id={i.id} onClick={on}>거절</button><button className="btn sm r" data-a="ivYes" data-id={i.id} disabled={!!bad} onClick={on}>수락</button></div></div>;
}
// 🔔 알림 창 맨 위 '받은 팀 초대' / 마이페이지 맨 위 '받은 팀 초대' (없으면 안 보임)
export const IvBell = () => S.inv.length ? <><div className="sh" style={{ marginTop: 0 }}>📨 받은 팀 초대 ({S.inv.length})</div>{S.inv.map(i => <IvCard key={i.id} i={i} />)}<div className="sh">알림</div></> : null;
export const IvBox = () => S.inv.length ? <div className="box" style={{ marginBottom: 20, borderColor: "var(--red)" }}><b style={{ fontSize: 18 }}>📨 받은 팀 초대 ({S.inv.length})</b>{S.inv.map(i => <IvCard key={i.id} i={i} />)}</div> : null;
// 마이페이지 '내 초대 링크'
export const IvLinkCard = () => S.user && S.user.code && !isAdmin() ? <div className="box ivl"><div><b>🔗 내 초대 링크</b><p className="m" style={{ margin: "2px 0 0" }}>팀장에게 이 링크를 보내면 팀에 초대받을 수 있어요. 링크를 연 회원에게는 이름과 프로필(소속·경력·수상·포폴·별점)이 보이고, 아이디·이메일은 보이지 않아요.</p></div>
  <div className="row" style={{ margin: 0, flexWrap: "nowrap" }}><input id="mylink" value={myLink()} readOnly aria-label="내 초대 링크" style={{ minWidth: 0 }} /><button className="btn sm" data-a="ivCopy" onClick={on}>복사</button><button className="btn sm o" data-a="ivGo" data-l={"#u/" + S.user.code} onClick={on}>미리 보기</button></div></div> : null;

// <IvPanel/> = 팀채팅 '팀원 관리' 탭 아래: 링크로 초대 보내기 + 보낸 초대
export function IvPanel() {
  const t = TM.find(x => x.id === S.tid), v = t ? S.ivt[t.id] : null;
  useEffect(() => {
    if (!t || S.ivt[t.id] !== undefined) return; S.ivt[t.id] = null;
    api(`/api/teams/${t.id}/invites`).then(x => { S.ivt[t.id] = x; }).catch(() => { S.ivt[t.id] = { pending: [], recent: [] }; }).then(() => { if (route()[0] === "team") softRender(); });
  });
  if (!t) return null;
  const full = t.mem.length >= t.max, op = openRoles(t);
  const form = t.done ? <p className="m">완료된 프로젝트라 초대할 수 없어요.</p> : full ? <p className="m">정원이 다 찼어요 ({t.mem.length}/{t.max}). 모집글 수정에서 직무별 인원을 늘리면 초대할 수 있어요.</p>
    : !op.length ? <p className="m">모든 직무를 '다 구함'으로 체크했어요. 모집글 수정에서 체크를 풀면 초대할 수 있어요.</p>
      : <><label htmlFor="ivl">회원의 고유 링크</label><input id="ivl" placeholder={`예: ${location.origin}/#u/a8F3k2Qz  (회원 마이페이지의 '내 초대 링크')`} />
        <div className="row"><select id="ivr" aria-label="맡길 직무 (다 구한 직무는 빠짐)" style={{ maxWidth: 160, flex: "none" }}>{op.map(x => <option key={x}>{x}</option>)}</select><input id="ivmsg" maxLength={30} placeholder="짧은 메시지 (30자 이내, 선택)" aria-label="초대 메시지" onInput={count("ivc")} /><span className="m" style={{ whiteSpace: "nowrap" }}><span id="ivc">0</span>/30</span><button className="btn r" data-a="ivSend" onClick={on}>초대 보내기</button></div></>;
  const Row = ({ x }) => <div className="it"><div><b>{x.name} <span className="rl">{x.role}</span></b>{x.msg && <span className="m">“{x.msg}”</span>}</div><span style={{ whiteSpace: "nowrap" }} className="m">{x.st === "w" ? <>{ago(x.at)} <button className="btn sm o" data-a="ivCancel" data-id={x.id} onClick={on}>초대 취소</button></> : `${IVST[x.st] || x.st} · ${ago(x.at)}`}</span></div>;
  return <div style={{ borderTop: "1px solid var(--line)", marginTop: 16, paddingTop: 12 }}><b>📨 링크로 팀원 초대</b> <span className="m">초대받은 사람이 수락하면 고른 직무로 바로 팀에 합류해요.</span>{form}
    {v && v.pending.length > 0 && <><div className="sh">답을 기다리는 초대 ({v.pending.length})</div>{v.pending.map(x => <Row key={x.id} x={x} />)}</>}
    {v && v.recent.length > 0 && <><div className="sh">최근 처리된 초대</div>{v.recent.map(x => <Row key={x.id} x={x} />)}</>}</div>;
}

// 회원 고유 링크 화면 (#u/코드). 로그인 전엔 이름만, 로그인하면 프로필 + (내가 팀장이면) '내 팀에 초대'
export function UserPage({ q }) {
  q = String(q || ""); const v = S.upg[q];
  useEffect(() => {
    if (S.upg[q] !== undefined) return; S.upg[q] = null;
    api("/api/u/" + encodeURIComponent(q)).then(x => { S.upg[q] = x; }).catch(e => { S.upg[q] = { err: e.message }; }).then(() => { if (location.hash === "#u/" + q) render(); });
  });
  const Wrap = ({ children }) => <div className="in" style={{ maxWidth: 760 }}><h2 className="pt">회원 프로필</h2>{children}</div>;
  if (!v) return <Wrap><div className="box"><p className="empty">불러오는 중…</p></div></Wrap>;
  if (v.err) return <Wrap><div className="box"><p className="empty">{v.err}</p><a className="btn o" href="#home">홈으로</a></div></Wrap>;
  if (!v.login) return <Wrap><div className="box" style={{ textAlign: "center" }}><div className="ava ava-l">{(v.name || "?")[0]}</div><h3 style={{ margin: "8px 0 2px" }}>{v.name}</h3><p className="m">로그인하면 프로필을 볼 수 있고, 팀장이라면 이 회원을 내 팀에 초대할 수 있어요.</p><button className="btn r" data-a="login" onClick={on}>로그인</button></div></Wrap>;
  const it = { padding: "6px 0" };
  const photo = v.photo ? <img className="ava ava-l" src={`/api/u/${encodeURIComponent(v.code)}/photo`} alt={v.name + " 프로필 사진"} /> : <div className="ava ava-l" aria-hidden="true">{(v.name || "?")[0]}</div>;
  const inv = v.self ? <div className="box" style={{ marginTop: 20 }}><b>내 링크예요</b><p className="m" style={{ margin: "4px 0 0" }}>팀장에게 이 주소를 보내면 팀 초대를 받을 수 있어요.</p></div>
    : <div className="box" style={{ marginTop: 20 }}><b>📨 내 팀에 초대하기</b>{v.teams.length ? v.teams.map(t => <div key={t.id} className="it"><div><b>{t.name}</b><span className="m">{t.ctitle}</span></div>{t.member ? <span className="m">이미 팀원이에요</span> : t.pending ? <span className="m">초대 답 기다리는 중</span> : t.full ? <span className="m">정원이 다 찼어요</span> : !t.need.length ? <span className="m">모든 직무를 다 구했어요</span> : <button className="btn sm r" data-a="ivTo" data-pid={t.id} data-code={v.code} onClick={on}>초대하기</button>}</div>)
      : <p className="m" style={{ margin: "6px 0 0" }}>내가 팀장인 진행 중인 팀이 없어서 초대할 수 없어요. 게시판에서 모집글을 먼저 만들어 보세요.</p>}</div>;
  return <Wrap><div className="box"><div style={{ display: "flex", gap: 16, alignItems: "center" }}>{photo}<div><h3 style={{ margin: 0 }}>{v.name}</h3><span className="m">{v.rating ? <><span className="stars">★ {v.rating.toFixed(1)}</span> · 후기 {v.reviews}개</> : "받은 후기 없음"}{v.aff ? " · " + v.aff : ""}</span></div></div>
    <div className="sh">경력 · 자격증</div><List a={v.car} f={(x, i) => <div key={i} className="it" style={it}>{x}</div>} />
    <div className="sh">수상내역</div><List a={v.aw} f={(x, i) => <div key={i} className="it" style={it}>{x}</div>} />
    <div className="sh">포폴 / 작업물</div><List a={v.pf} f={(p, i) => <div key={i} className="it" style={it}><a className="red" href={p.u} target="_blank" rel="noopener noreferrer">{p.t}</a></div>} /></div>{inv}</Wrap>;
}

// 링크 화면에서 '초대하기' 누르면 뜨는 창 (맡길 직무 + 30자 메시지)
function ivToM(pid, code) {
  const t = TM.find(x => x.id === pid), v = S.upg[code]; if (!t || !v) return;
  openM(<><h3 style={{ margin: "0 0 2px" }}>{v.name}님을 팀에 초대</h3><p className="m" style={{ margin: 0 }}>{t.name} · {t.ctitle}</p>
    <label htmlFor="ivr2">맡길 직무</label><select id="ivr2">{openRoles(t).map(x => <option key={x}>{x}</option>)}</select>
    <label htmlFor="ivmsg2">짧은 메시지 (30자 이내, 선택) <span className="m"><span id="ivc2">0</span>/30</span></label><input id="ivmsg2" maxLength={30} placeholder="예: 같이 대상 받아봐요!" onInput={count("ivc2")} />
    <Foot><button className="btn r" data-a="ivToOk" data-pid={pid} data-code={code} onClick={on}>초대 보내기</button></Foot></>);
}

export function ivAct(a, b) {
  const d = b.dataset, fail = e => { b.disabled = false; toast(e.message); };
  switch (a) {
    case "ivGo": closeM(); if (location.hash === d.l) render(); else location.hash = d.l; return;
    case "ivCopy": { const x = $("#mylink"); x.select(); (navigator.clipboard ? navigator.clipboard.writeText(x.value) : Promise.reject()).then(() => toast("링크를 복사했어요. 팀장에게 보내 주세요."), () => { document.execCommand("copy"); toast("링크를 복사했어요."); }); return; }
    // 팀장: 팀채팅 '팀원 관리'에서 링크 붙여넣어 초대
    case "ivSend": {
      const link = $("#ivl").value.trim(), msg = $("#ivmsg").value.trim(); if (!link) return toast("초대할 회원의 고유 링크를 붙여넣어 주세요."); if ([...msg].length > 30) return toast("메시지는 30자 이내로 적어 주세요.");
      b.disabled = true; return api(`/api/teams/${S.tid}/invites`, "POST", { link, role: $("#ivr").value, msg }).then(j => { toast(j.name + "님에게 초대를 보냈어요."); delete S.ivt[S.tid]; render(); }).catch(fail);
    }
    case "ivCancel": b.disabled = true; return api(`/api/teams/${S.tid}/invites/${+d.id}/cancel`, "POST").then(() => { toast("초대를 취소했어요."); delete S.ivt[S.tid]; render(); }).catch(fail);
    // 링크 화면: 내 팀에 초대
    case "ivTo": return ivToM(+d.pid, d.code);
    case "ivToOk": {
      const msg = $("#ivmsg2").value.trim(); if ([...msg].length > 30) return toast("메시지는 30자 이내로 적어 주세요.");
      b.disabled = true; return api(`/api/teams/${+d.pid}/invites`, "POST", { link: d.code, role: $("#ivr2").value, msg }).then(j => { closeM(); toast(j.name + "님에게 초대를 보냈어요."); delete S.upg[d.code]; delete S.ivt[+d.pid]; render(); }).catch(fail);
    }
    // 받은 초대: 수락하면 그 팀 팀채팅으로 이동 / 거절
    case "ivYes": b.disabled = true; return api(`/api/invites/${+d.id}/accept`, "POST").then(j => { closeM(); toast("팀에 합류했어요! 팀채팅에서 인사해 보세요."); S.tid = j.pid; return Promise.all([loadAll(), loadInv()]).then(() => { location.hash = "team"; }); }).catch(e => { fail(e); loadInv(); });
    case "ivNo": b.disabled = true; return api(`/api/invites/${+d.id}/decline`, "POST").then(() => { toast("초대를 거절했어요."); return loadInv(); }).catch(fail);
  }
}
