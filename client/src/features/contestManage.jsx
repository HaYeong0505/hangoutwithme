// [공모전 관리] 공모전 목록 받기 · 관리자 공모전 등록/수정/삭제 · 회원 공모전 등록 요청 (예전 js/contest-manage.js)
// 서버: GET /api/contests · POST/PUT/DELETE /api/admin/contests
//       POST /api/contest-reqs · GET /api/my/contest-reqs · GET /api/admin/contest-reqs · POST /api/admin/contest-reqs/:id/reject
import { useEffect, useState } from "react";
import { S, C, TM, openM, closeM, toast } from "../store";
import { $, dd, dot, fd, Rl, Badge } from "../util";
import { api, loadAll } from "../api";
import { on, Foot, authM } from "../act";
import { admReset } from "../pages/Admin";

// loadC() = 공모전 목록을 받아 C를 채움 (loadAll이 모집글보다 먼저 부름)
export function loadC() { return api("/api/contests").then(l => { C.splice(0, C.length, ...l); }).catch(() => { }); }
const CQS = { open: ["접수", "var(--l2)"], done: ["등록함", "var(--l1)"], rejected: ["반려", "#7a7a85"] }; // 요청 상태 → [이름, 색]
const St = ({ s }) => { const [t, c] = CQS[s] || [s, "#999"]; return <Badge t={t} c={c} />; };

// 일반 회원 '공모전 등록 요청' 창 + 내가 보낸 요청과 처리 결과
function MyReqs() {
  const [l, setL] = useState([]);
  useEffect(() => { api("/api/my/contest-reqs").then(setL).catch(() => { }); }, []);
  return l.length ? <><div className="sh">내가 보낸 요청</div>{l.map(r => <div key={r.id} className="it" style={{ padding: "6px 0" }}><span><St s={r.status} />{r.title}</span><span className="m">{r.status === "done" && r.contest_id ? <button className="lnk" data-a="cmGo" data-id={r.contest_id} onClick={on}>보러 가기</button> : r.admin_note ? r.admin_note : fd(r.created_at)}</span></div>)}</> : null;
}
function cmReqM() {
  if (!S.user) { toast("로그인 후 요청할 수 있어요."); return authM(); }
  openM(<><h3 style={{ margin: "0 0 4px" }}>공모전 등록 요청</h3><p className="m" style={{ margin: 0 }}>찾는 공모전이 없으면 알려 주세요. 관리자가 공고를 확인한 뒤 주요공모전에 올려요. 결과는 🔔 알림으로 알려 드려요.</p>
    <label htmlFor="cqt">공모전 이름</label><input id="cqt" maxLength={100} placeholder="예: 2026 대학생 광고 공모전" autoFocus />
    <label htmlFor="cqu">공고 링크</label><input id="cqu" maxLength={300} placeholder="https://… (주최 측 공식 공고 페이지)" />
    <label htmlFor="cqn">하고 싶은 말 (선택, 100자)</label><input id="cqn" maxLength={100} placeholder="예: 개발자 팀원을 찾는 사람이 많을 것 같아요" />
    <MyReqs /><Foot close="닫기"><button className="btn r" data-a="cmReqOk" onClick={on}>요청 보내기</button></Foot></>, "560px");
}

// [관리자] 공모전 관리 탭. 위: 회원 등록 요청 / 아래: 등록된 공모전
export function AContests({ reqs }) {
  const open = reqs.filter(r => r.status === "open").length;
  const list = [...C].sort((a, b) => a.d < b.d ? 1 : -1);
  return <>
    <div><b>🙋 회원 등록 요청</b> <span className="m">처리 대기 {open}건 · 링크는 꼭 공식 공고인지 확인한 뒤 등록해 주세요.</span>
      {reqs.length ? reqs.map(r => <div key={r.id} className="it"><div style={{ minWidth: 0 }}><b><St s={r.status} />{r.title}</b><span className="m">{r.uname} ({r.uid}) · {fd(r.created_at)}{r.note ? ` · “${r.note}”` : ""}</span>
        <a className="red" href={r.url} target="_blank" rel="noopener noreferrer" style={{ fontSize: 13, wordBreak: "break-all" }}>{r.url} ↗</a>{r.admin_note && <span className="m" style={{ display: "block" }}>반려 사유: {r.admin_note}</span>}</div>
        {r.status === "open" && <span style={{ display: "flex", gap: 4, flex: "none" }}><button className="btn sm o" data-a="cmRej" data-id={r.id} onClick={on}>반려</button><button className="btn sm r" data-a="cmNew" data-req={r.id} onClick={on}>등록하기</button></span>}</div>)
        : <p className="empty">받은 요청이 없어요.</p>}</div>
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, marginTop: 22, borderTop: "1px solid var(--line)", paddingTop: 14 }}><b>등록된 공모전 {C.length}개</b><button className="btn sm r" data-a="cmNew" onClick={on}>+ 새 공모전 등록</button></div>
    {list.length ? list.map(c => <div key={c.id} className="it"><div style={{ minWidth: 0 }}><b>{c.t}</b> <span className="m">{dd(c.d)}</span><span className="m" style={{ display: "block" }}>{c.h || "주최 미입력"} · 접수 {c.p ? dot(c.p) + " ~ " : "~ "}{dot(c.d)} · 모집글 {TM.filter(t => t.cid === c.id).length}개</span><span><Rl list={c.roles} /></span></div>
      <span style={{ display: "flex", gap: 4, flex: "none" }}><button className="btn sm o" data-a="cmEd" data-id={c.id} onClick={on}>수정</button><button className="btn sm r" data-a="cmDel" data-id={c.id} onClick={on}>삭제</button></span></div>)
      : <p className="empty">등록된 공모전이 없어요.</p>}
    <p className="m" style={{ margin: "10px 0 0" }}>공모전 이름을 바꾸면 그 공모전으로 쓴 모집글도 새 이름으로 연결돼요. 삭제해도 모집글은 남고 공모전 이름만 보여요.</p>
  </>;
}

// cmForm(공모전 또는 null, 요청 또는 null) = 등록·수정 창. 요청에서 열면 이름·링크가 미리 채워짐
function cmForm(c, rq) {
  const v = c || { t: rq ? rq.title : "", h: "", p: "", d: "", info: "", who: "", prize: "", url: rq ? rq.url : "", roles: [] };
  const F = ({ id, lab, val, ph, type }) => <><label htmlFor={id}>{lab}</label><input id={id} type={type} defaultValue={val || ""} placeholder={ph} /></>;
  openM(<><h3 style={{ margin: "0 0 4px" }}>{c ? "공모전 수정" : "새 공모전 등록"}</h3>{rq && <p className="m" style={{ margin: 0 }}>{rq.uname}님의 요청{rq.note ? ` · “${rq.note}”` : ""}</p>}
    <F id="ct" lab="공모전 이름 *" val={v.t} ph="예: 2026 대학생 광고 공모전" /><F id="ch" lab="주최" val={v.h} ph="예: 한국광고협회" />
    <div className="row" style={{ flexWrap: "nowrap", gap: 12 }}><div style={{ flex: 1, minWidth: 0 }}><F id="cp" lab="접수 시작" val={v.p} type="date" /></div><div style={{ flex: 1, minWidth: 0 }}><F id="cd" lab="마감 *" val={v.d} type="date" /></div></div>
    <label htmlFor="ci2">소개</label><textarea id="ci2" rows={3} maxLength={500} placeholder="공모전 내용을 짧게 (공고 문장을 그대로 복사하지 말고 요약해 주세요)" defaultValue={v.info || ""} />
    <F id="cw" lab="참가 대상" val={v.who} ph="예: 대학생·대학원생 (팀 최대 4명)" /><F id="cz" lab="시상" val={v.prize} ph="예: 대상 300만원 · 우수상 100만원" />
    <F id="cu" lab="공식 공고 링크" val={v.url} ph="https://…" /><F id="cr2" lab="참여 가능 직군 * (쉼표로 구분)" val={v.roles.join(", ")} ph="예: 기획, 디자인, 영상" />
    <Foot><button className="btn r" data-a="cmSave" {...(c ? { "data-id": c.id } : {})} {...(rq ? { "data-req": rq.id } : {})} onClick={on}>{c ? "저장" : "등록"}</button></Foot></>, "620px");
}

export function cmAct(a, b) {
  const d = b.dataset;
  const cmDone = m => { closeM(); toast(m); admReset(); return loadAll(); }, fail = e => { b.disabled = false; toast(e.message); };
  const reqOf = id => ((S.adm || {}).contests || []).find(r => r.id === +id);
  switch (a) {
    case "cmReq": return cmReqM();
    case "cmGo": closeM(); location.hash = "contest/" + d.id; return;
    case "cmReqOk": {
      const title = $("#cqt").value.trim(), url = $("#cqu").value.trim(), note = $("#cqn").value.trim();
      if (!title) return toast("공모전 이름을 적어 주세요."); if (!/^https?:\/\//i.test(url)) return toast("공고 링크는 https:// 로 시작해야 해요.");
      b.disabled = true; return api("/api/contest-reqs", "POST", { title, url, note }).then(() => { toast("요청을 보냈어요. 관리자가 확인하면 🔔 알림으로 알려 드려요."); cmReqM(); }).catch(fail);
    }
    case "cmNew": return cmForm(null, d.req ? reqOf(d.req) : null);
    case "cmEd": return cmForm(C.find(x => x.id === +d.id), null);
    case "cmSave": {
      const g = id => $("#" + id).value.trim(), body = { t: g("ct"), h: g("ch"), p: g("cp"), d: g("cd"), info: g("ci2"), who: g("cw"), prize: g("cz"), url: g("cu"), roles: g("cr2") };
      if (!body.t || !body.d) return toast("공모전 이름과 마감일은 꼭 입력해 주세요."); if (!body.roles) return toast("참여 가능 직군을 적어 주세요.");
      if (d.req) body.reqId = +d.req; b.disabled = true;
      return api(d.id ? `/api/admin/contests/${+d.id}` : "/api/admin/contests", d.id ? "PUT" : "POST", body).then(() => cmDone(d.id ? "공모전을 고쳤어요." : "공모전을 등록했어요." + (d.req ? " 요청한 회원에게 알림을 보냈어요." : ""))).catch(fail);
    }
    // 공모전을 지우면 그 공모전으로 만든 모집글(팀채팅 · 지원 · 후기 포함)도 같이 지워짐. c.posts = 서버가 센 모집글 수
    case "cmDel": {
      const c = C.find(x => x.id === +d.id); if (!c) return; const n = c.posts || 0;
      return openM(<><h3 style={{ margin: "0 0 6px" }}>공모전 삭제</h3><p className="m">"{c.t}"을(를) 주요공모전에서 지울까요? 되돌릴 수 없어요.</p>
        {n ? <p className="red" style={{ margin: "8px 0 0" }}>이 공모전으로 만든 모집글 <b>{n}개</b>도 함께 삭제돼요. 팀채팅 · 지원 기록 · 완료된 프로젝트의 후기까지 모두 지워지고, 팀장 · 팀원 · 지원자에게 🔔 알림이 가요.</p> : <p className="m" style={{ margin: "8px 0 0" }}>이 공모전으로 만든 모집글은 없어요.</p>}
        <Foot><button className="btn r" data-a="cmDelOk" data-id={c.id} onClick={on}>{n ? `모집글 ${n}개와 함께 삭제` : "삭제"}</button></Foot></>);
    }
    case "cmDelOk": b.disabled = true; return api(`/api/admin/contests/${+d.id}`, "DELETE").then(r => cmDone(r.posts ? `공모전과 모집글 ${r.posts}개를 지웠어요.` : "공모전을 지웠어요.")).catch(fail);
    case "cmRej": {
      const r = reqOf(d.id); if (!r) return;
      return openM(<><h3 style={{ margin: "0 0 6px" }}>등록 요청 반려</h3><p className="m">"{r.title}" 요청을 반려할까요? 사유는 요청한 회원에게 알림으로 보여요.</p><label htmlFor="cqr">반려 사유 (선택, 100자)</label><input id="cqr" maxLength={100} placeholder="예: 공식 공고 링크가 아니에요" /><Foot><button className="btn r" data-a="cmRejOk" data-id={r.id} onClick={on}>반려</button></Foot></>);
    }
    case "cmRejOk": b.disabled = true; return api(`/api/admin/contest-reqs/${+d.id}/reject`, "POST", { note: $("#cqr").value.trim() }).then(() => cmDone("요청을 반려했어요.")).catch(fail);
  }
}
