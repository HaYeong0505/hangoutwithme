// [공지·알림] 📢 사이트 공지사항 · 🔔 내 알림함 (예전 js/notice.js)
// 아이콘은 메뉴 줄 오른쪽(<HdIcons/>), 홈에서는 메뉴 아래에 공지 한 줄(<NtBar/>) — 로그인했으면 안 읽은 공지만
// 서버: GET /api/notices · /api/admin/notices (관리자) · GET /api/notis · POST /api/notis/:id/read · POST /api/notis/read-all
//       POST /api/notices/:id/read (공지를 펼치면 읽음)
import { S, openM, closeM, toast, render, softRender, useStore, route } from "../store";
import { $, ymd, fd, ago, Badge } from "../util";
import { api } from "../api";
import { on, Foot, confirmM } from "../act";
import { IvBell, loadInv } from "./invite";
import { admReset } from "../pages/Admin";

let ANN_U = null; // 공지를 받은 계정 (계정이 바뀌면 읽음 기록을 안 이어 씀)
export function loadAnn() {
  return api("/api/notices").then(l => { const u = S.user ? S.user.id : null, rd = new Set(u && u === ANN_U ? S.ann.filter(n => n.r).map(n => n.id) : []); ANN_U = u; S.ann = l.map(n => rd.has(n.id) ? { ...n, r: true } : n); softRender(); }).catch(() => { });
}
export function loadNoti() {
  if (!S.user) { S.noti = { list: [], unread: 0 }; softRender(); return Promise.resolve(); }
  return api("/api/notis").then(v => { S.noti = v; softRender(); }).catch(() => { });
}
setInterval(() => { if (S.user && document.visibilityState === "visible") { loadNoti(); loadAnn(); } }, 30000); // 30초마다

const annN = () => S.ann.filter(n => n.r === false).length; // 안 읽은 공지 수 (로그인 안 하면 0)
const NewB = () => <span className="nw" title="새 공지" style={{ color: "var(--red)", fontWeight: 700, fontSize: 12 }}>N</span>;
const Dot = ({ n }) => n ? <i className="dot">{n > 99 ? "99+" : n}</i> : null;

// <HdIcons/> = 📢 🔔 아이콘 (안 읽은 수는 빨간 동그라미)
export function HdIcons() {
  const n = S.noti.unread, k = annN();
  return <><button className="hi" data-a="nxNt" title="공지사항" aria-label={"공지사항" + (k ? `, 새 공지 ${k}개` : "")} onClick={on}>📢<Dot n={k} /></button>
    {S.user && <button className="hi" data-a="nxBell" title="알림" aria-label={"알림" + (n ? `, 안 읽은 알림 ${n}개` : "")} onClick={on}>🔔<Dot n={n} /></button>}</>;
}
// <NtBar/> = 홈에서만 보이는 공지 한 줄
export function NtBar() {
  const x = S.user ? S.ann.find(n => n.r === false) : S.ann[0];
  if (route()[0] !== "home" || !x) return null;
  return <div className="in"><button className="ntb" data-a="nxNt" data-id={x.id} onClick={on}><b>📢 공지</b>{x.r === false && <NewB />}<span>{x.title}</span><span className="m">{ymd(new Date(x.at))}</span></button></div>;
}

// annRead(공지 번호) = 읽음: N · 📢 숫자를 바로 줄이고 서버에 저장 (실패하면 되돌림)
function annRead(id) {
  const n = S.ann.find(x => x.id === id); if (!n || n.r !== false) return Promise.resolve(); n.r = true; softRender();
  return api(`/api/notices/${id}/read`, "POST").catch(() => { n.r = false; softRender(); });
}
// 공지 목록 창 (누르면 펼쳐짐. 처음엔 고른 공지 또는 맨 위 공지가 펼쳐져 있음)
function AnnBox({ id }) {
  useStore();
  return <><h3 style={{ margin: "0 0 10px" }}>📢 공지사항</h3>
    {S.ann.length ? <div className="annl">{S.ann.map((n, i) => <details key={n.id} defaultOpen={id ? n.id === id : i === 0} onToggle={e => { if (e.currentTarget.open) annRead(n.id); }}>
      <summary>{n.pin && <span className="pin">고정</span>}{n.r === false && <NewB />}<b>{n.title}</b><span className="m">{ymd(new Date(n.at))}</span></summary><p>{n.body}</p></details>)}</div>
      : <p className="empty">등록된 공지가 없어요.</p>}
    <div className="row" style={{ justifyContent: "flex-end" }}><button className="btn o" data-a="close" onClick={on}>닫기</button></div></>;
}
// 알림 목록 창. 안 읽은 알림은 진하게 + 빨간 점. 누르면 그 화면으로 이동
function NotiBox() {
  useStore(); const N = S.noti;
  return <><div id="nfh" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, margin: "0 0 10px" }}><h3 style={{ margin: 0 }}>🔔 알림</h3>{N.unread > 0 && <button className="btn sm o" data-a="nxAll" onClick={on}>모두 읽음</button>}</div>
    <IvBell />
    {N.list.length ? <div className="nfl">{N.list.map(x => <button key={x.id} className={"nfi" + (x.r ? "" : " new")} data-a="nxGo" data-id={x.id} data-l={x.l || ""} onClick={on}><span>{x.t}</span><span className="m">{ago(x.at)}</span></button>)}</div> : <p className="empty">아직 알림이 없어요.</p>}
    <div className="row" style={{ justifyContent: "space-between", alignItems: "center" }}><span className="m" style={{ fontSize: 12 }}>최근 50개까지 보여요.</span><button className="btn o" data-a="close" onClick={on}>닫기</button></div></>;
}

// [관리자] 공지 관리 탭. 위: 새 공지 쓰기 / 아래: 등록된 공지
const Pin = ({ id, on: o }) => <label style={{ display: "flex", alignItems: "center", gap: 6, cursor: "pointer", marginTop: 8 }}><input type="checkbox" id={id} defaultChecked={!!o} style={{ margin: 0, width: "auto" }} />맨 위에 고정 (홈 공지 줄에도 보여요)</label>;
export function ANotices({ l }) {
  return <><div><label htmlFor="nxt">제목</label><input id="nxt" maxLength={100} placeholder="예: 12월 서버 점검 안내" /><label htmlFor="nxb">내용</label><textarea id="nxb" rows={4} maxLength={2000} placeholder="모든 방문자에게 보이는 공지예요." /><Pin id="nxp" /><div className="row" style={{ justifyContent: "flex-end" }}><button className="btn r" data-a="nxAdd" onClick={on}>공지 등록</button></div></div>
    <div className="sh" style={{ marginTop: 16 }}>등록된 공지 {l.length}개</div>
    {l.length ? l.map(n => <div key={n.id} className="it"><div style={{ minWidth: 0 }}><b>{n.pin && <Badge t="고정" c="var(--red)" />}{n.title}</b><span className="m">{fd(n.at)}{n.ed ? ` · 수정 ${fd(n.ed)}` : ""}</span><span className="m" style={{ display: "block", whiteSpace: "pre-wrap" }}>{n.body.length > 120 ? n.body.slice(0, 120) + "…" : n.body}</span></div>
      <span style={{ display: "flex", gap: 4, flex: "none" }}><button className="btn sm o" data-a="nxEd" data-id={n.id} onClick={on}>수정</button><button className="btn sm r" data-a="nxDel" data-id={n.id} onClick={on}>삭제</button></span></div>) : <p className="empty">등록된 공지가 없어요.</p>}</>;
}

export function nxAct(a, b) {
  const d = b.dataset;
  // 관리자 공지 저장/삭제 → 창 닫기 + 알림 + 관리자 탭·공지 목록 새로 불러오기
  const nxDo = (url, method, body, msg) => { b.disabled = true; return api(url, method, body).then(() => { closeM(); toast(msg); admReset(); loadAnn(); render(); }).catch(e => { b.disabled = false; toast(e.message); }); };
  const one = () => ((S.adm || {}).notices || S.ann).find(x => x.id === +d.id);
  switch (a) {
    case "nxNt": { const id = +d.id || 0; openM(<AnnBox id={id} />, "600px"); return annRead(id || (S.ann[0] || {}).id).then(loadAnn); } // 펼쳐진 공지는 바로 읽음
    case "nxBell": openM(<NotiBox />, "520px"); return Promise.all([loadNoti(), loadInv()]);
    case "nxGo": {
      const x = S.noti.list.find(v => v.id === +d.id);
      if (x && !x.r) { x.r = true; S.noti.unread = Math.max(0, S.noti.unread - 1); api(`/api/notis/${x.id}/read`, "POST").catch(() => { }); }
      closeM(); const l = d.l || ""; if (l.startsWith("#")) { if (location.hash === l) render(); else location.hash = l; } return;
    }
    case "nxAll": b.disabled = true; return api("/api/notis/read-all", "POST").then(() => { S.noti.list.forEach(x => { x.r = true; }); S.noti.unread = 0; softRender(); }).catch(e => { b.disabled = false; toast(e.message); });
    // 관리자: 공지 쓰기 · 수정 · 삭제
    case "nxAdd": { const title = $("#nxt").value.trim(), body = $("#nxb").value.trim(); if (!title || !body) return toast("제목과 내용을 입력해 주세요."); return nxDo("/api/admin/notices", "POST", { title, body, pin: $("#nxp").checked }, "공지를 등록했어요."); }
    case "nxEd": {
      const n = one(); if (!n) return;
      return openM(<><h3 style={{ margin: "0 0 6px" }}>공지 수정</h3><label htmlFor="ent">제목</label><input id="ent" maxLength={100} defaultValue={n.title} /><label htmlFor="enb">내용</label><textarea id="enb" rows={6} maxLength={2000} defaultValue={n.body} /><Pin id="enp" on={n.pin} /><Foot><button className="btn r" data-a="nxEdOk" data-id={n.id} onClick={on}>저장</button></Foot></>, "560px");
    }
    case "nxEdOk": { const title = $("#ent").value.trim(), body = $("#enb").value.trim(); if (!title || !body) return toast("제목과 내용을 입력해 주세요."); return nxDo(`/api/admin/notices/${+d.id}`, "PUT", { title, body, pin: $("#enp").checked }, "공지를 고쳤어요."); }
    case "nxDel": { const n = one(); if (!n) return; return confirmM("공지 삭제", `"${n.title}" 공지를 지울까요? 되돌릴 수 없어요.`, <button className="btn r" data-a="nxDelOk" data-id={n.id} onClick={on}>삭제</button>); }
    case "nxDelOk": return nxDo(`/api/admin/notices/${+d.id}`, "DELETE", null, "공지를 지웠어요.");
  }
}
