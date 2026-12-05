// [모집 직무] 모집글의 직무별 인원 · '다 구함' 체크 · 다 구한 직무 회색 표시 (예전 js/roles.js)
// 서버 모집글 t.slots = [{r:"기획", n:2, done:false}]  (t.need = 직무 이름 목록)
//   작성 화면: 직무 체크박스 + 직무마다 인원 + (수정할 때만) '다 구함' 체크
//   최대 인원(팀 정원)은 직무별 인원과 따로 — 한 사람이 직무 2~3개를 맡을 수 있어서
import { useState } from "react";
import { C, toast } from "../store";
import { $ } from "../util";

// slotsOf(팀) = 직무별 인원 목록 / openRoles = 아직 뽑는 직무 / allFilled = 모든 직무를 다 구함
export const slotsOf = t => t.slots || t.need.map(r => ({ r, n: 1, done: false }));
export const openRoles = t => slotsOf(t).filter(s => !s.done).map(s => s.r);
export const allFilled = t => { const s = slotsOf(t); return s.length > 0 && s.every(x => x.done); };
// joinedOf(팀, 직무) = 그 직무로 합류한 팀원 수 (t.mem = ["이름(직무)"], 여러 개면 "이름(기획·디자인)")
export const joinedOf = (t, r) => t.mem.filter(m => { const i = m.lastIndexOf("("); return i > 0 && m.slice(i + 1, -1).split("·").includes(r); }).length;
// <RlS t={팀}/> = 직무 태그 "기획 2명". 다 구한 직무는 회색 + "모집 완료"
export const RlS = ({ t }) => slotsOf(t).map(s => <span key={s.r} className={"rl" + (s.done ? " off" : "")} title={s.done ? "모집 완료" : "모집 중"}>{s.r} {s.n}명{s.done ? " · 모집 완료" : ""}</span>);

// ---- 모집글 작성/수정 화면의 직무 칸 ----
const rolesFor = ct => { const c = C.find(x => x.t === String(ct || "").trim()); return c && c.roles ? c.roles : []; };
// 지금 화면의 직무 상태 (등록 버튼을 누르면 act.jsx의 recruitOk가 rsSlots()로 읽어 감)
const RS = { cur: [], set: null };
export const rsSlots = () => RS.cur.filter(s => s.on).map(({ r, n, done }) => ({ r, n: Math.round(+n) || 1, done }));
const total = st => { const on = st.filter(s => s.on), n = on.reduce((a, s) => a + (+s.n || 0), 0); return on.length ? `직무 ${on.length}개 · 직무별 인원 합 ${n}자리. 한 사람이 직무 여러 개를 맡을 수 있어서 팀 정원은 위 '최대 인원'으로 따로 정해요.` : "아직 고른 직무가 없어요."; };

// 대상 공모전 선택이 바뀌면: 체크한 직무는 두고, 새 공모전의 직군을 (체크 안 된 채로) 채움
export function rsContest(ct) {
  if (!RS.set) return; const roles = rolesFor(ct);
  RS.set(st => [...st.filter(s => s.on || roles.includes(s.r)), ...roles.filter(r => !st.some(s => s.r === r)).map(r => ({ r, n: 1, done: false, on: false }))]);
}

// <RolesEditor t={수정할 팀 또는 null} ct={공모전 이름}/>
export function RolesEditor({ t, ct }) {
  const [st, setSt] = useState(() => { const cur = t ? slotsOf(t).map(s => ({ ...s, on: true })) : []; return [...cur, ...rolesFor(ct).filter(r => !cur.some(s => s.r === r)).map(r => ({ r, n: 1, done: false, on: false }))]; });
  RS.cur = st; RS.set = setSt;
  const ed = !!t, up = (r, ch) => setSt(st.map(s => s.r === r ? { ...s, ...ch } : s));
  return <>
    <label>모집 직무 · 인원</label><p className="m" style={{ margin: "0 0 6px" }}>뽑을 직무를 체크하고 몇 명 뽑을지 적어요.{ed && <> 사람을 다 구한 직무는 <b>다 구함</b>을 체크하면 다른 사람에게 회색으로 보이고 지원을 받지 않아요.</>}</p>
    <div id="rslots">{st.length ? st.map(s => <div key={s.r} className={"rsr" + (s.done && s.on ? " off" : "")}>
      <label className="rsc"><input type="checkbox" checked={s.on} onChange={e => up(s.r, e.target.checked ? { on: true } : { on: false, done: false })} /> {s.r}</label>
      <span className="rsn"><input type="number" className="rsN" min="1" max="9" value={s.n} aria-label={s.r + " 모집 인원"} disabled={!s.on} onChange={e => up(s.r, { n: e.target.value })} />명</span>
      {ed && <label className="rsc rsd"><input type="checkbox" checked={s.done} disabled={!s.on} onChange={e => up(s.r, { done: e.target.checked })} /> 다 구함</label>}
      {t && joinedOf(t, s.r) > 0 && <span className="m">합류 {joinedOf(t, s.r)}명</span>}
      <button type="button" className="btn sm o rsx" aria-label={s.r + " 직무 삭제"} onClick={() => setSt(st.filter(x => x.r !== s.r))}>삭제</button>
    </div>) : <p className="empty" style={{ padding: "6px 0" }}>대상 공모전을 고르면 직군이 나와요. 아래에서 직접 추가해도 돼요.</p>}</div>
    <div className="row" style={{ marginTop: 6 }}><input id="rsNew" maxLength={20} placeholder="직접 추가 (예: 사운드)" aria-label="직무 직접 추가" onKeyDown={e => { if (e.key === "Enter") rsAct("rsAdd"); }} /><button className="btn sm o" data-a="rsAdd" onClick={() => rsAct("rsAdd")}>직무 추가</button></div>
    <p className="m" id="rsTot" style={{ margin: "6px 0 0" }}>{total(st)}</p>
  </>;
}

// rsAdd = 직무 직접 추가 (이미 있으면 체크만)
export function rsAct(a) {
  if (a !== "rsAdd" || !RS.set) return;
  const x = $("#rsNew"), v = x.value.trim().slice(0, 20); if (!v) return toast("추가할 직무 이름을 적어 주세요.");
  RS.set(st => st.some(s => s.r === v) ? st.map(s => s.r === v ? { ...s, on: true } : s) : [...st, { r: v, n: 1, done: false, on: true }]); x.value = "";
}
