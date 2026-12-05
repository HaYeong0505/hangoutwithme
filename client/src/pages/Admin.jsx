// 관리자 화면: 회원 관리 · 모집글 관리 · 공모전 관리 · 매칭 현황 · 신고 관리 · 공지 관리 (예전 js/page-admin.js)
// (화면에서 숨기는 건 편의일 뿐이고, 실제 권한 검사는 서버의 /api/admin/* 가 함)
import { useEffect } from "react";
import { S, isAdmin, openM, closeM, toast, render, route } from "../store";
import { $, fd, Badge } from "../util";
import { api, loadAll } from "../api";
import { on, Foot } from "../act";
import { Need } from "./Board";
import { ANotices } from "../features/notice";
import { AContests } from "../features/contestManage";

// UST = 회원 상태 → [이름, 색] / UACT = 상태별로 누를 수 있는 버튼 / UAN = 버튼 이름 / AST = 지원 상태 이름
const UST = { active: ["정상", "var(--l1)"], suspended: ["일시 정지", "var(--l2)"], banned: ["영구 차단", "var(--l3)"], dormant: ["휴면", "#7a7a85"], withdrawn: ["탈퇴 (보관 중)", "#444"], purged: ["파기됨", "#aaa"] };
const UACT = { active: ["suspend", "ban", "dormant", "withdraw"], suspended: ["activate", "ban", "withdraw"], banned: ["activate", "withdraw"], dormant: ["activate", "suspend", "ban", "withdraw"], withdrawn: ["restore", "purge"], purged: [] };
const UAN = { suspend: "일시 정지", ban: "영구 차단", dormant: "휴면 처리", withdraw: "강제 탈퇴", activate: "정상으로 해제", restore: "탈퇴 복구", purge: "즉시 파기", chatRestore: "전체 채팅 복구", chatBan: "전체 채팅 박탈" };
const AST = { w: "대기", p: "합격 (확인 전)", r: "불합격 (확인 전)", a: "참여 중", rc: "불합격 확인", x: "불참여·취소", k: "팀에서 내보냄" };
// 채팅 권한: '전체 채팅'은 모든 팀에 적용, 채팅 신고 결정은 신고가 일어난 팀에만 적용
const CST = { banned: ["전체 채팅 박탈", "var(--l3)"] };
const TCST = { suspended: ["이 팀 채팅 기간 정지", "var(--l2)"], banned: ["이 팀 채팅 영구 박탈", "var(--l3)"], global: ["전체 채팅 박탈", "var(--l3)"], ok: ["이 팀 채팅 정상", "var(--l1)"] };
const chatActs = u => u.status === "purged" ? [] : u.chat_status === "banned" ? ["chatRestore"] : ["chatBan"];
const RST = { open: ["접수", "var(--l2)"], done: ["처리 완료", "var(--l1)"], rejected: ["반려", "#7a7a85"] };
const ATABS = [["users", "회원 관리"], ["posts", "모집글 관리"], ["contests", "공모전 관리"], ["match", "매칭 현황"], ["reports", "신고 관리"], ["notices", "공지 관리"]];
const B = ({ s, m }) => { const [t, c] = m[s] || [s, "#999"]; return <Badge t={t} c={c} />; };

// 탭별 데이터 불러오기 (S.adm[탭]: undefined = 아직 안 불러옴)
const ADQ = {
  users: () => `/api/admin/users?q=${encodeURIComponent(S.aq || "")}&status=${encodeURIComponent(S.as || "")}`,
  posts: () => `/api/admin/posts?q=${encodeURIComponent(S.apq || "")}`, match: () => "/api/admin/matching",
  reports: () => `/api/admin/reports?status=${encodeURIComponent(S.rs || "")}`, notices: () => "/api/notices", contests: () => "/api/admin/contest-reqs",
};
function loadAdm(k) {
  S.admBusy = S.admBusy || {}; S.admBusy[k] = 1;
  api(ADQ[k]()).then(v => { (S.adm = S.adm || {})[k] = v; }).catch(e => { (S.adm = S.adm || {})[k] = { err: e.message }; })
    .then(() => { S.admBusy[k] = 0; if (route()[0] === "admin") render(); });
}
export const admReset = () => { S.adm = {}; }; // 처리 후 모든 탭을 새로 불러오게 함

// 관리자 화면 (#admin). 고른 탭(S.at)의 데이터를 불러와서 그 탭 화면으로 그림
export function Admin() {
  const k = S.at || "users", v = S.adm ? S.adm[k] : undefined;
  useEffect(() => { if (isAdmin() && (S.adm || {})[k] === undefined && !(S.admBusy || {})[k]) { S.adm = S.adm || {}; loadAdm(k); } });
  if (!S.user) return <Need n="관리자" />;
  if (!isAdmin()) return <div className="in"><h2 className="pt">관리자</h2><div className="box"><p>관리자만 이용할 수 있어요.</p></div></div>;
  const Tab = { users: AUsers, posts: APosts, match: AMatch, reports: AReports, notices: ({ v }) => <ANotices l={v} />, contests: ({ v }) => <AContests reqs={v} /> }[k];
  const body = v === undefined ? <p className="empty">불러오는 중…</p> : v.err ? <p className="empty">{v.err}</p> : <Tab v={v} />;
  return <div className="in"><h2 className="pt">관리자</h2><div className="tabs">{ATABS.map(([x, n]) => <button key={x} className={k === x ? "on" : ""} data-a="admTab" data-v={x} onClick={on}>{n}</button>)}</div><div className="box tp">{body}</div></div>;
}

// ---- 회원 관리: 검색 + 상태 제어 ----
function AUsers({ v: l }) {
  return <><div className="row" style={{ margin: "0 0 12px" }}><input id="aq" defaultValue={S.aq || ""} placeholder="ID, 이름, 이메일로 검색" /><select id="as" style={{ maxWidth: 170 }} defaultValue={S.as || ""}><option value="">전체 상태</option>{Object.entries(UST).map(([s, [n]]) => <option key={s} value={s}>{n}</option>)}</select><button className="btn r" data-a="admSearch" onClick={on}>검색</button></div>
    <p className="m" style={{ margin: "0 0 6px" }}>검색 결과 {l.length}명</p>
    {l.length ? l.map(u => {
      const adm = u.role === "admin", cs = CST[u.chat_status];
      const info = [u.reason ? `사유: ${u.reason}` : "", cs && u.chat_reason ? `채팅: ${u.chat_reason}` : "", u.status === "suspended" ? `해제 예정: ${fd(u.until)}` : "", u.status === "withdrawn" ? `탈퇴: ${fd(u.withdrawn_at)} · 파기 예정: ${fd(u.purge_at)}` : "", `가입: ${fd(u.created_at)} · 마지막 로그인: ${fd(u.last_login)}`].filter(Boolean).join(" · ");
      return <div key={u.id} className="it"><div style={{ minWidth: 0 }}><b><B s={u.status} m={UST} />{cs && <Badge t={cs[0]} c={cs[1]} />}{u.name} <span className="m">({u.id})</span>{adm && <> <span className="rl tdo">관리자</span></>}</b><span className="m">{u.email || "-"}</span>
        <span className="m" style={{ display: "block" }}>{u.team_blocks ? <><span className="red">신고로 채팅이 제한된 팀 {u.team_blocks}곳</span> · </> : null}{info}</span></div>
        <span style={{ display: "flex", gap: 4, flexWrap: "wrap", justifyContent: "flex-end" }}>{!adm && [...(UACT[u.status] || []), ...chatActs(u)].map(x => <button key={x} className={"btn sm " + (["ban", "withdraw", "purge", "chatBan"].includes(x) ? "r" : "o")} data-a="admUser" data-id={u.id} data-k={x} onClick={on}>{UAN[x]}</button>)}</span></div>;
    }) : <p className="empty">조건에 맞는 회원이 없어요.</p>}</>;
}
// 회원 상태 바꾸기 확인 창 (정지는 기간, 차단·탈퇴·채팅 박탈은 사유)
function admUserM(id, k) {
  const why = ["suspend", "ban", "withdraw", "chatBan"].includes(k);
  const warn = { chatBan: "이 회원은 모든 팀채팅에서 메시지를 보낼 수 없게 돼요. 다른 기능은 그대로 쓸 수 있어요.", chatRestore: "전체 채팅 박탈을 풀어요. 신고로 특정 팀에만 걸린 제한은 그대로이고, 신고 관리에서 따로 처리해요.", suspend: "기간 동안 로그인과 모든 이용이 막히고, 기간이 끝나면 자동으로 풀려요.", ban: "해제하기 전까지 로그인과 모든 이용이 막혀요.", dormant: "회원이 다음에 로그인하면 휴면이 풀려요.", withdraw: "바로 로그인할 수 없게 되고 진행 중인 지원이 취소돼요. 30일 뒤 개인정보가 파기되며, 그 전에는 복구할 수 있어요.", activate: "바로 정상적으로 이용할 수 있게 돼요.", restore: "정상 회원으로 돌아가요. (취소된 지원은 되살아나지 않아요)", purge: "이름·이메일·비밀번호가 지워지고 기록에는 '탈퇴한 회원'으로 남아요. 되돌릴 수 없어요." }[k];
  openM(<><h3 style={{ margin: "0 0 6px" }}>{UAN[k]}</h3><p className="m" style={{ margin: 0 }}>대상: {id}</p><p className="m">{warn}</p>
    {k === "suspend" && <><label htmlFor="xdays">정지 기간</label><select id="xdays" defaultValue="7">{[1, 3, 7, 30].map(n => <option key={n} value={n}>{n}일</option>)}</select></>}
    {why && <><label htmlFor="xr">사유 (회원이 로그인할 때 보여요)</label><input id="xr" placeholder="예: 홍보성 모집글 반복 게시" /></>}
    <Foot><button className="btn r" data-a="admUserOk" data-id={id} data-k={k} onClick={on}>{UAN[k]}</button></Foot></>);
}

// ---- 모집글 관리: 블라인드 + 모집 상태 강제 변경 ----
function APosts({ v: l }) {
  return <><div className="row" style={{ margin: "0 0 12px" }}><input id="apq" defaultValue={S.apq || ""} placeholder="팀명, 공모전, 작성자로 검색" /><button className="btn r" data-a="admPSearch" onClick={on}>검색</button></div>
    <p className="m" style={{ margin: "0 0 6px" }}>모집글 {l.length}개</p>
    {l.length ? l.map(p => {
      const full = p.mem.length >= p.max, c = p.counts;
      const st = p.status === "closed" ? <Badge t="모집 마감 (관리자/팀장)" c="#7a7a85" /> : full ? <Badge t="정원 마감" c="#7a7a85" /> : <Badge t="모집 중" c="var(--l1)" />;
      return <div key={p.id} className="it"><div style={{ minWidth: 0 }}><b>{st}{p.blinded && <Badge t="블라인드" c="var(--l3)" />}{p.name}</b>
        <span className="m">{p.ctitle} · 작성자 {p.ownerName || "-"}{p.owner ? ` (${p.owner}${p.ownerStatus && p.ownerStatus !== "active" ? " · " + (UST[p.ownerStatus] || [p.ownerStatus])[0] : ""})` : ""} · 팀원 {p.mem.length}/{p.max}</span>
        <span className="m" style={{ display: "block" }}>지원 대기 {c.w} · 합격 확인 전 {c.p} · 참여 {c.a} · 불합격 {c.r + c.rc}{p.openReports ? <> · <span className="red">미처리 신고 {p.openReports}건</span></> : null}{p.blinded && p.blindReason ? ` · 블라인드 사유: ${p.blindReason}` : ""}</span></div>
        <span style={{ display: "flex", gap: 4, flexWrap: "wrap", justifyContent: "flex-end" }}>{p.blinded ? <button className="btn sm o" data-a="admBlind" data-id={p.id} data-v="0" onClick={on}>블라인드 해제</button> : <button className="btn sm r" data-a="admBlind" data-id={p.id} data-v="1" data-n={p.name} onClick={on}>블라인드</button>}
          {p.status === "open" ? <button className="btn sm o" data-a="admPStat" data-id={p.id} data-v="closed" onClick={on}>모집 마감으로</button> : <button className="btn sm o" data-a="admPStat" data-id={p.id} data-v="open" onClick={on}>모집 중으로</button>}</span></div>;
    }) : <p className="empty">조건에 맞는 모집글이 없어요.</p>}</>;
}
const blindM = (id, n) => openM(<><h3 style={{ margin: "0 0 6px" }}>모집글 블라인드</h3><p className="m" style={{ margin: 0 }}>{n}</p><p className="m">게시판에서 숨겨지고 새 지원을 받을 수 없어요. 작성자에게는 사유와 함께 보여요.</p><label htmlFor="xr">블라인드 사유</label><input id="xr" placeholder="예: 공모전과 무관한 홍보 글" autoFocus /><Foot><button className="btn r" data-a="admBlindOk" data-id={id} onClick={on}>블라인드</button></Foot></>);

// ---- 매칭 현황 ----
function AMatch({ v }) {
  const s = v.summary, a = s.apps, Tile = ({ n, x }) => <div style={{ border: "1px solid var(--line)", borderRadius: 6, padding: "10px 12px" }}><span className="m">{n}</span><b style={{ display: "block", fontSize: 22 }}>{x}</b></div>;
  return <><div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(130px,1fr))", gap: 8 }}><Tile n="전체 모집글" x={s.posts} /><Tile n="모집 중" x={s.open} /><Tile n="마감" x={s.closed} /><Tile n="블라인드" x={s.blinded} /><Tile n="지원 대기" x={a.w} /><Tile n="합격 확인 전" x={a.p} /><Tile n="참여 중 (매칭 완료)" x={a.a} /><Tile n="불합격" x={a.r + a.rc} /><Tile n="불참여·취소" x={a.x} /><Tile n="합격률" x={s.acceptRate + "%"} /></div>
    <div className="sh" style={{ marginTop: 18 }}>팀별 현황</div>{v.rows.length ? v.rows.map((r, i) => <div key={i} className="it"><div><b>{r.name}</b><span className="m">{r.ctitle} · {r.ownerName || "-"}{r.blinded ? " · 블라인드" : ""}</span></div><span className="m" style={{ textAlign: "right", whiteSpace: "nowrap" }}>팀원 <b style={{ display: "inline", color: "var(--ink)" }}>{r.mem}/{r.max}</b>{r.full ? " (정원)" : r.status === "closed" ? " (마감)" : ""}<br />대기 {r.counts.w} · 참여 {r.counts.a}</span></div>) : <p className="empty">모집글이 없어요.</p>}
    <div className="sh" style={{ marginTop: 18 }}>최근 지원 활동</div>{v.recent.length ? v.recent.map((x, i) => <div key={i} className="it"><span>{x.uname} → <b style={{ display: "inline" }}>{x.pname || "삭제된 모집글"}</b> <span className="rl">{x.role}</span></span><span className="m" style={{ whiteSpace: "nowrap" }}>{AST[x.st] || x.st} · {fd(x.updated_at)}</span></div>) : <p className="empty">지원 기록이 없어요.</p>}</>;
}

// ---- 신고 관리 ----
function AReports({ v: l }) {
  return <><div className="row" style={{ margin: "0 0 12px" }}>{[["", "전체"], ["open", "접수"], ["done", "처리 완료"], ["rejected", "반려"]].map(([x, n]) => <button key={x} className={"btn sm " + ((S.rs || "") === x ? "" : "o")} data-a="admRs" data-v={x} onClick={on}>{n}</button>)}</div>
    {l.length ? l.map(r => r.ttype === "msg" ? <MsgCard key={r.id} r={r} /> : <RepCard key={r.id} r={r} />) : <p className="empty">신고 내역이 없어요.</p>}</>;
}
function RepCard({ r }) {
  const t = r.target, who = r.ttype === "post" ? t.owner : r.tid;
  return <div className="it" style={{ display: "block" }}><div style={{ display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}><b><B s={r.status} m={RST} />{r.ttype === "post" ? "모집글" : "회원"} · {t.label}{t.blinded && <> <span className="red" style={{ fontSize: 12 }}>블라인드됨</span></>}{t.status && UST[t.status] && r.ttype === "user" && <> <span className="m">({UST[t.status][0]})</span></>}</b><span className="m">{fd(r.created_at)}</span></div>
    <span className="m" style={{ display: "block" }}>사유: <b style={{ display: "inline", color: "var(--ink)" }}>{r.reason}</b> · 신고자: {r.reporterName} ({r.reporter}){r.ttype === "post" && t.ownerName ? ` · 작성자: ${t.ownerName}` : ""}</span>
    {r.detail && <p style={{ margin: "4px 0" }}>{r.detail}</p>}{r.note && <span className="m" style={{ display: "block" }}>처리 메모: {r.note} · {fd(r.handled_at)}</span>}
    <div className="row" style={{ justifyContent: "flex-end", marginTop: 6 }}>{r.ttype === "post" && !t.gone && !t.blinded && <button className="btn sm o" data-a="admBlind" data-id={r.tid} data-v="1" data-n={t.label} onClick={on}>모집글 블라인드</button>}{who && !t.gone && <button className="btn sm o" data-a="admUser" data-id={who} data-k="suspend" onClick={on}>{r.ttype === "post" ? "작성자 " : ""}일시 정지</button>}
      {r.status === "open" ? <><button className="btn sm o" data-a="admRep" data-id={r.id} data-v="rejected" onClick={on}>반려</button><button className="btn sm r" data-a="admRep" data-id={r.id} data-v="done" onClick={on}>처리 완료</button></> : <button className="btn sm o" data-a="admRep" data-id={r.id} data-v="open" onClick={on}>다시 접수로</button>}</div></div>;
}
// 채팅 신고 카드: 신고된 메시지(빨간 배경)와 앞뒤 대화 + 채팅 정지 / 반려
function MsgCard({ r }) {
  const t = r.target, cs = TCST[t.chat], msgs = t.context && t.context.length ? t.context : [{ w: t.label, t: t.text, at: t.at, hit: 1 }];
  return <div className="it" style={{ display: "block" }}><div style={{ display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}><b><B s={r.status} m={RST} />채팅 · {t.label} {cs && <Badge t={cs[0]} c={cs[1]} />}</b><span className="m">{fd(r.created_at)}</span></div>
    <span className="m" style={{ display: "block" }}>팀: {t.team || "-"} · 신고자: {r.reporterName} ({r.reporter})</span>
    <p style={{ margin: "4px 0" }}>신고 사유: {r.detail || "-"}</p>
    <div className="sh" style={{ marginTop: 8 }}>채팅 내역 <span className="m" style={{ fontWeight: 400 }}>(빨간 줄이 신고된 메시지, 앞뒤 최대 5개)</span></div>
    <div style={{ border: "1px solid var(--line)", borderRadius: 6, padding: 6, maxHeight: 240, overflow: "auto" }}>{msgs.map((m, i) => <div key={i} style={{ padding: "4px 8px", borderRadius: 4, ...(m.hit ? { background: "rgba(231,27,27,.13)", fontWeight: 700 } : {}) }}><span className="m">{m.w} · {fd(m.at)}</span><br />{m.t}</div>)}</div>
    {r.note && <span className="m" style={{ display: "block", marginTop: 4 }}>처리 메모: {r.note} · {fd(r.handled_at)}</span>}
    <div className="row" style={{ justifyContent: "flex-end", marginTop: 6 }}>{!t.gone && t.owner && <button className="btn sm o" data-a="admUser" data-id={t.owner} data-k="suspend" onClick={on}>계정 일시 정지</button>}
      {r.status === "open" && !t.gone ? <><button className="btn sm o" data-a="admChat" data-id={r.id} data-v="restore" onClick={on}>문제 없음 (반려)</button><button className="btn sm r" data-a="admChat" data-id={r.id} data-v="suspend" onClick={on}>이 팀 채팅 정지</button></> : r.status === "open" ? null : <button className="btn sm o" data-a="admRep" data-id={r.id} data-v="open" onClick={on}>다시 접수로</button>}</div></div>;
}
// 채팅 신고 처리 확인 창 (정지: 1·3·7·30일 또는 영구 "ban") / 신고 상태 바꾸기 창
const chatM = (id, v) => openM(v === "restore"
  ? <><h3 style={{ margin: "0 0 6px" }}>문제 없음 (신고 반려)</h3><p className="m">정지하지 않고 신고를 닫아요. 신고당한 회원에게는 알림이 가지 않아요. 같은 팀에서 같은 회원에 대한 다른 채팅 신고도 함께 반려돼요.</p><label htmlFor="xr">처리 메모 (선택)</label><input id="xr" placeholder="예: 문제 없는 대화" /><Foot><button className="btn r" data-a="admChatOk" data-id={id} data-v="restore" onClick={on}>반려하기</button></Foot></>
  : <><h3 style={{ margin: "0 0 6px" }}>이 팀 채팅 정지</h3><p className="m">신고가 일어난 이 팀채팅에서만 메시지를 보낼 수 없게 돼요. 다른 팀채팅은 그대로예요. 기간 정지는 기간이 끝나면 자동으로 풀려요. 신고는 '처리 완료'가 되고, 같은 팀에서 같은 회원에 대한 다른 채팅 신고도 함께 처리돼요.</p>
    <label htmlFor="xdays">정지 기간</label><select id="xdays" defaultValue="3">{[1, 3, 7, 30].map(n => <option key={n} value={n}>{n}일</option>)}<option value="ban">영구 박탈</option></select><label htmlFor="xr">사유 (정지된 회원에게 보여요)</label><input id="xr" placeholder="예: 욕설 반복" /><Foot><button className="btn r" data-a="admChatOk" data-id={id} data-v="suspend" onClick={on}>정지하기</button></Foot></>);
const repM = (id, st) => openM(<><h3 style={{ margin: "0 0 6px" }}>신고 {st === "done" ? "처리 완료" : st === "rejected" ? "반려" : "다시 접수"}</h3><label htmlFor="xr">처리 메모 (선택)</label><input id="xr" placeholder={st === "rejected" ? "예: 운영 정책 위반 아님" : "예: 모집글 블라인드 및 작성자 3일 정지"} /><Foot><button className="btn r" data-a="admRepOk" data-id={id} data-v={st} onClick={on}>확인</button></Foot></>);

// ---- 관리자 버튼 동작 (act.jsx가 'adm'으로 시작하는 버튼을 여기로 넘김) ----
export function admAct(a, b) {
  const d = b.dataset, done = m => { closeM(); toast(m); admReset(); loadAll(); };
  const go = (url, body, m) => { b.disabled = true; api(url, "POST", body).then(() => done(m)).catch(e => { b.disabled = false; toast(e.message); }); };
  switch (a) {
    case "admTab": S.at = d.v; break;
    case "admSearch": S.aq = $("#aq").value.trim(); S.as = $("#as").value; delete S.adm.users; break;
    case "admPSearch": S.apq = $("#apq").value.trim(); delete S.adm.posts; break;
    case "admRs": S.rs = d.v; delete S.adm.reports; break;
    case "admUser": return admUserM(d.id, d.k);
    case "admUserOk": {
      const body = { action: d.k }; if ($("#xdays")) body.days = +$("#xdays").value; if ($("#xr")) body.reason = $("#xr").value.trim();
      if ($("#xr") && !body.reason) return toast("사유를 입력해 주세요."); return go(`/api/admin/users/${encodeURIComponent(d.id)}/action`, body, `${UAN[d.k]} 처리했어요.`);
    }
    case "admBlind": if (d.v === "1") return blindM(d.id, d.n); return go(`/api/admin/posts/${+d.id}/blind`, { blind: false }, "블라인드를 해제했어요.");
    case "admBlindOk": { const reason = $("#xr").value.trim(); if (!reason) return toast("블라인드 사유를 입력해 주세요."); return go(`/api/admin/posts/${+d.id}/blind`, { blind: true, reason }, "모집글을 블라인드했어요."); }
    case "admPStat": return go(`/api/admin/posts/${+d.id}/status`, { status: d.v }, d.v === "open" ? "모집 중으로 바꿨어요." : "모집 마감으로 바꿨어요.");
    case "admRep": return repM(d.id, d.v);
    case "admRepOk": return go(`/api/admin/reports/${+d.id}`, { status: d.v, note: $("#xr").value.trim() }, "신고 상태를 바꿨어요.");
    case "admChat": return chatM(d.id, d.v);
    case "admChatOk": {
      const x = $("#xdays"), ban = x && x.value === "ban", action = d.v === "restore" ? "restore" : ban ? "ban" : "suspend";
      return go(`/api/admin/reports/${+d.id}/chat`, { action, days: x && !ban ? +x.value : undefined, note: $("#xr").value.trim() }, action === "restore" ? "신고를 반려했어요." : ban ? "이 팀에서 채팅 권한을 영구 박탈했어요." : `이 팀에서 ${x.value}일 동안 채팅을 정지했어요.`);
    }
  }
  render();
}
