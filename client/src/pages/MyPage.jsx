// 마이페이지: 프로필, 지원 현황, 캘린더 모으기, 대시보드, 초대 링크, 완료된 프로젝트, 후기 (예전 js/page-mypage.js)
import { S, TM, LV, ctOf, openM, toast, render, useStore } from "../store";
import { api, room } from "../api";
import { on, Foot } from "../act";
import { Need, PStatBtn } from "./Board";
import { Grid, EvList } from "./Team";
import { DashRow } from "../features/dashboard";
import { IvBox, IvLinkCard } from "../features/invite";
import { AcBtns } from "../features/account";
import { stars } from "../features/leader";

// myEv() = 캘린더에 찍을 일정 모으기 (홈 캘린더도 같이 씀)
//   참여 중인 팀의 일정(빨강) + 지원한 팀 공모전 마감일(참여 중 빨강 · 대기 주황 · 확인 요망 파랑) + 내가 만든 팀의 일정
export function myEv() {
  const ev = [];
  S.apps.forEach(a => {
    const t = TM.find(x => x.id === a.tid); if (!t) return; const c = ctOf(t);
    if (a.st === "a") room(t.id).ev.forEach(e => ev.push({ d: e.d, t: t.name + " · " + e.t, c: "var(--red)" }));
    if (c.d) ev.push({ d: c.d, t: c.t + " 마감", c: a.st === "a" ? "var(--red)" : a.st === "w" ? "#f08a00" : "#2b6de0" });
  });
  TM.filter(t => t.mine).forEach(t => room(t.id).ev.forEach(e => ev.push({ d: e.d, t: t.name + " · " + e.t, c: "var(--red)" })));
  return ev;
}
// avatar(회원 ID, 사진 버전, 이름, 크기) = 동그란 프로필 사진. 사진이 없으면 이름 첫 글자
export function avatar(uid, v, n, px) {
  const st = { width: px, height: px, borderRadius: "50%", flex: "none", objectFit: "cover", background: "var(--soft)", color: "var(--mute)", display: "inline-grid", placeItems: "center", fontWeight: 700, fontSize: Math.round(px * .4) };
  return v ? <img src={`/api/photos/${encodeURIComponent(uid)}?v=${v}`} alt={n + " 프로필 사진"} style={st} /> : <span style={st} aria-hidden="true">{(n || "?")[0]}</span>;
}
const None = ({ children = "없음" }) => <p className="empty" style={{ padding: "6px 0" }}>{children}</p>;
const SoftBar = ({ children, mt }) => <div style={{ marginTop: mt, padding: "8px 12px", background: "var(--soft)", borderRadius: 4, fontWeight: 700 }}>{children}</div>;

// 마이페이지 (#mypage)
export function MyPage() {
  if (!S.user) return <Need n="마이페이지" />;
  const u = S.user, P = S.prof, tn = id => TM.find(x => x.id === id).name;
  // '내가 지원한 팀'의 묶음 하나 (a 현재 참여 중 · w 대기 · c 확인 요망). 완료된 팀은 아래 완료된 프로젝트로
  const Grp = ({ st, lab }) => {
    const l = S.apps.filter(a => a.st === st && !(st === "a" && TM.find(t => t.id === a.tid).done));
    return <><div className="sh">{lab} ({l.length})</div>{l.length ? l.map(a => <div key={a.aid} className="it"><div><b>{tn(a.tid)}</b><span className="m">{a.role} 지원{a.st === "c" ? " · 결과: " + (a.res === "합" ? "합격" : "불합격") : ""}</span></div>
      {st === "w" ? <span className="m">팀장 결정 대기 중</span> : st === "c" ? <span style={{ whiteSpace: "nowrap" }}>{a.res === "합" && <><button className="btn sm o" data-a="skip" data-id={a.tid} onClick={on}>불참여</button> </>}<button className="btn sm r" data-a="confirm" data-id={a.tid} onClick={on}>{a.res === "합" ? "합격 확인 · 참여" : "확인"}</button></span> : <a className="red" href="#team">팀채팅</a>}</div>) : <None />}</>;
  };
  const avg = S.rv.length ? S.rv.reduce((a, r) => a + r.s, 0) / S.rv.length : 0, ev = myEv(), myT = TM.filter(t => t.mine);
  const Items = ({ list, del }) => list.length ? list.map((w, i) => <div key={i} className="it"><span>{w}</span><button className="btn sm o" data-a={del} data-i={i} onClick={on}>삭제</button></div>) : <None />;
  return <div className="in"><h2 className="pt">마이페이지</h2><IvBox /><div className="two">
    <div className="box"><div style={{ display: "flex", gap: 14, alignItems: "center" }}>{avatar(u.id, P.photo, u.name, 72)}<div><b style={{ fontSize: 18 }}>개인 프로필</b><p className="m" style={{ margin: "2px 0 6px" }}>{u.name} · {u.id} · {u.email}</p>
      <button className="btn sm o" data-a="phPick" onClick={on}>{P.photo ? "사진 바꾸기" : "사진 올리기"}</button>{P.photo && <> <button className="btn sm o" data-a="phDel" onClick={on}>사진 지우기</button></>}<div style={{ marginTop: 6 }}><AcBtns /></div></div></div>
      <label htmlFor="aff">소속</label><div className="row" style={{ margin: 0 }}><input id="aff" defaultValue={P.aff} placeholder="예: 한국대학교 디자인학과" /><button className="btn sm" data-a="affSave" onClick={on}>저장</button></div>
      <div className="sh">수상내역</div><Items list={P.aw} del="awDel" /><div className="row"><input id="awi" placeholder="예: 2025 교내 해커톤 대상" /><button className="btn sm" data-a="awAdd" onClick={on}>추가</button></div>
      <div className="sh">경력 · 자격증</div><Items list={P.car} del="carDel" /><div className="row"><input id="cari" placeholder="예: 정보처리기사 (2025.06), ○○ 인턴 3개월" /><button className="btn sm" data-a="carAdd" onClick={on}>추가</button></div>
      <div className="sh">포폴 / 작업물</div>{P.pf.length ? P.pf.map((p, i) => <div key={i} className="it"><a href={p.u} target="_blank" rel="noopener"><b>{p.t}</b><span className="m">{p.u}</span></a><button className="btn sm o" data-a="pfDel" data-i={i} onClick={on}>삭제</button></div>) : <None />}
      <div className="row"><input id="pft" placeholder="제목" /><input id="pfu" placeholder="링크 (https://…)" /><button className="btn sm" data-a="pfAdd" onClick={on}>추가</button></div></div>
    <div className="box"><b style={{ fontSize: 18 }}>지원 현황</b>
      <SoftBar mt={12}>📤 내가 지원한 팀</SoftBar><Grp st="a" lab="현재 참여 중" /><Grp st="w" lab="대기" /><Grp st="c" lab="확인 요망" />
      <div style={{ borderTop: "2px solid var(--ink)", margin: "22px 0 0" }} />
      <SoftBar mt={16}>📥 내가 만든 팀 ({myT.length})</SoftBar>
      {!myT.length && <None>만든 팀이 없어요. 게시판의 <a className="red" href="#recruit">모집글 작성</a> 버튼으로 팀을 만들어 보세요.</None>}
      {myT.map(t => {
        const c = ctOf(t), l = S.recv.filter(r => r.tid === t.id);
        return <div key={t.id} style={{ border: "1px solid var(--line)", borderRadius: 6, padding: "12px 14px", marginTop: 12 }}><b style={{ fontSize: 16 }}>{t.name}</b> <span className={"lv l" + t.lv}>{LV[t.lv]}</span>{t.blinded && <> <span className="red" style={{ fontSize: 12 }}>블라인드됨</span></>}
          {t.done ? <> <span className="st c">완료</span></> : <span style={{ float: "right", display: "flex", gap: 6 }}><PStatBtn t={t} cls="btn sm o" st={{}} />{t.mem.length > 1 && <button className="btn sm r" data-a="doneP" data-id={t.id} onClick={on}>프로젝트 완료</button>}</span>}
          <span className="m" style={{ display: "block" }}>{c.t} · 팀원 {t.mem.length}/{t.max}</span>
          <div className="sh" style={{ marginTop: 8 }}>받은 신청서 ({l.length})</div>
          {l.length ? l.map(r => { const i = S.recv.indexOf(r); return <div key={r.aid} className="it"><div><b>{r.n} <span className="rl">{r.role}</span></b><span className="m">{r.intro}</span></div><span style={{ whiteSpace: "nowrap" }}><button className="btn sm o" data-a="pv" data-i={i} onClick={on}>프로필 보기</button> <button className="btn sm r" data-a="recv" data-i={i} data-v="1" onClick={on}>합격</button> <button className="btn sm o" data-a="recv" data-i={i} data-v="0" onClick={on}>불합격</button></span></div>; }) : <None>새 신청서가 없어요.</None>}</div>;
      })}</div></div>
    <div className="box" style={{ marginTop: 20 }}><b style={{ fontSize: 18 }}>캘린더 모으기</b> <span className="m">참여 중 <i style={{ color: "var(--red)" }}>●</i> 대기 <i style={{ color: "#f08a00" }}>●</i> 확인 요망 <i style={{ color: "#2b6de0" }}>●</i></span><div className="two" style={{ marginTop: 10 }}><div><Grid o={S.mm} evs={ev} sel={S.sel} /></div><div><EvList evs={ev} /></div></div></div>
    <DashRow /><IvLinkCard />
    <div className="box" style={{ marginTop: 20 }}><b style={{ fontSize: 18 }}>완료된 프로젝트</b> <span className="m">함께한 팀원에게 후기를 남겨 보세요.</span>
      {S.done.length ? S.done.map(p => <div key={p.id} style={{ border: "1px solid var(--line)", borderRadius: 6, padding: "14px 16px", marginTop: 14 }}><div style={{ display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}><div><span className="st c">완료</span><b>{p.name}</b><span className="m" style={{ display: "block" }}>{p.comp} · {p.role} 담당 · {p.end.replace(/-/g, ".")} 종료{p.res ? " · " + p.res : ""}</span></div></div>
        <div className="sh" style={{ marginTop: 10 }}>팀원 ({p.mem.length})</div>
        {p.mem.map(m => { const g = S.gv.find(x => x.p === p.id && x.u === m.u); return <div key={m.u} className="it"><div><b>{m.n} <span className="rl">{m.r}</span></b>{g ? <><span className="stars">{stars(g.s)}</span> <span className="m">{g.t}</span></> : <span className="m">{m.can ? "아직 후기를 남기지 않았어요." : "후기를 남길 수 없는 회원이에요."}</span>}</div>
          {g ? <button className="btn sm o" data-a="rvDel" data-p={p.id} data-u={m.u} data-n={m.n} onClick={on}>후기 삭제</button> : m.can ? <button className="btn sm r" data-a="rvW" data-p={p.id} data-u={m.u} onClick={on}>후기 쓰기</button> : null}</div>; })}</div>)
        : <p className="empty">완료된 프로젝트가 없어요.</p>}</div>
    <div className="box" style={{ marginTop: 20 }}><b style={{ fontSize: 18 }}>받은 후기 / 별점</b> <span className="stars">{avg ? "★ " + avg.toFixed(1) : ""}</span>
      {S.rv.length ? S.rv.map((r, i) => <div key={i} className="it"><div><b>{r.w} <span className="stars">{stars(r.s)}</span></b><span className="m">{r.team ? r.team + " · " : ""}{r.t}</span></div></div>) : <p className="empty">받은 후기가 없어요.</p>}</div></div>;
}

// <Rate/> = 후기 창의 별점 5개 (누르면 S.rate가 바뀌고 별이 다시 그려짐)
export function Rate() { useStore(); return <div className="rate">{[1, 2, 3, 4, 5].map(k => <button key={k} type="button" data-a="rate" data-v={k} className={k <= S.rate ? "on" : ""} aria-label={k + "점"} onClick={on}>★</button>)}</div>; }
// rvM(완료 프로젝트 번호, 팀원 ID) = 후기 쓰기 창
export function rvM(pid, u) {
  const p = S.done.find(x => x.id === pid), n = p.mem.find(m => m.u === u).n; S.rate = 5;
  openM(<><h3 style={{ margin: "0 0 2px" }}>{n}님에게 후기 남기기</h3><p className="m" style={{ margin: 0 }}>{p.name} · {p.comp}</p><label>별점</label><Rate />
    <label htmlFor="rvt">후기</label><textarea id="rvt" rows={4} placeholder="함께 작업하면서 좋았던 점을 적어 주세요." /><Foot><button className="btn r" data-a="rvOk" data-p={pid} data-u={u} data-n={n} onClick={on}>등록하기</button></Foot></>);
}

// ---- 프로필 저장 / 불러오기 (/api/me/profile) ----
// S.prof 모양: { aff: "소속", aw: ["수상내역"], car: ["경력·자격증"], pf: [{ t: "제목", u: "링크" }] }
export function mpSaveProf(msg) { api("/api/me/profile", "PUT", S.prof).then(() => toast(msg)).catch(e => toast(e.message)); }
// 완료된 프로젝트(S.done) · 내가 남긴 후기(S.gv) · 받은 후기(S.rv) (loadAll이 부름)
export function mpLoadRv() {
  if (!S.user) { S.done = []; S.gv = []; S.rv = []; return; }
  Promise.all([api("/api/my/done"), api("/api/my/reviews")]).then(([done, rv]) => { S.done = done; S.gv = rv.given; S.rv = rv.recv; render(); }).catch(e => toast(e.message));
}
// 내 프로필 받아 오기 (로그인한 뒤 / 새로고침할 때)
export function mpLoadProf() {
  if (!S.user) { S.prof = { aff: "", aw: [], car: [], pf: [] }; return; }
  api("/api/me/profile").then(p => { S.prof = p; render(); }).catch(e => toast(e.message));
}
