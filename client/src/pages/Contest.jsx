// 주요공모전: 공모전 목록(직군 필터 · 정렬)과 공모전 상세 (예전 js/page-contest.js)
import { S, C, TM, GR, render } from "../store";
import { dn, dd, md, dot, Rl } from "../util";
import { on } from "../act";
import { TeamCard, isClosed, Fragment2 } from "./Board";
import { openRoles } from "../features/roles";

const tOf = id => TM.filter(t => t.cid === id), open = t => !isClosed(t); // 이 공모전의 팀 / 아직 모집 중인 팀
const gi = c => GR[C.indexOf(c) % 4].split(",")[0];                       // C 안의 순서로 색 하나

// 공모전 카드 한 장 (모집 중인 팀 수 포함)
function CCard({ c }) {
  const n = tOf(c.id).filter(open).length;
  return <article className="card"><a className="poster" href={"#contest/" + c.id} style={{ background: gi(c) }}><span className="m" style={{ color: "#fff" }}>{c.h} · <b style={{ fontSize: 13 }}>{dd(c.d)}</b></span><b>{c.t}</b></a>
    <p className="m" style={{ margin: 0 }}>{c.info}</p><div><span className="m">참여 가능 직군</span><br /><Rl list={c.roles} /></div>
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "auto", gap: 8 }}><span className="m">마감 {md(c.d)} · 모집 중인 팀 <b className="red">{n}</b></span><a className="btn sm o" href={"#contest/" + c.id}>자세히 보기</a></div></article>;
}

// 주요공모전 목록 (#contest). 번호가 있으면(#contest/2) 상세 화면
//   정렬: d 마감 임박순 · n 모집 중인 팀 많은순 · p 최근 접수 시작순
export function Contest({ q }) {
  if (q) return <CDetail q={q} />;
  const rs = ["전체", ...new Set(C.flatMap(c => c.roles))];
  const sk = { d: c => (dn(c.d) < 0 ? 1e4 : 0) + dn(c.d), n: c => -tOf(c.id).filter(open).length, p: c => -new Date(c.p || c.d) }[S.cs];
  const l = C.filter(c => S.cr === "전체" || c.roles.includes(S.cr)).sort((a, b) => sk(a) - sk(b));
  return <div className="in"><div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", gap: 12, flexWrap: "wrap" }}><div><h2 className="pt">주요공모전</h2><p className="m" style={{ margin: "-6px 0 0" }}>지금 팀원을 모으고 있는 공모전이에요. 내 직군으로 참여할 수 있는 공모전을 골라 보세요.</p></div><button className="btn o" data-a="cmReq" onClick={on}>🙋 찾는 공모전이 없나요? 등록 요청</button></div>
    <div className="tabs">{rs.map(r => <button key={r} className={S.cr === r ? "on" : ""} data-a="cr" data-v={r} onClick={on}>{r}</button>)}</div>
    <div className="row" style={{ justifyContent: "space-between", marginTop: 14 }}><span className="m">공모전 {l.length}개</span><select id="csort" aria-label="정렬" style={{ maxWidth: 180, flex: "none" }} value={S.cs} onChange={e => { S.cs = e.target.value; render(); }}><option value="d">마감 임박순</option><option value="n">모집 중인 팀 많은순</option><option value="p">최근 접수 시작순</option></select></div>
    <div className="grid" style={{ marginTop: 8 }}>{l.length ? l.map(c => <CCard key={c.id} c={c} />) : <p className="empty">이 직군으로 참여할 수 있는 공모전이 없어요.</p>}</div></div>;
}

// 공모전 상세 (#contest/번호): 배너 → 공모전 내용 · 참여 가능 직군 → 이 공모전의 팀 목록
function CDetail({ q }) {
  const c = C.find(x => x.id === +q);
  if (!c) return <div className="in"><h2 className="pt">주요공모전</h2><div className="box"><p className="empty">없는 공모전이에요.</p><a className="btn o" href="#contest">목록으로</a></div></div>;
  const ts = tOf(c.id), fl = ts.filter(t => S.ctr === "전체" || t.need.includes(S.ctr)), closed = dn(c.d) < 0;
  const info = [["주최", c.h], ["접수 기간", (c.p ? dot(c.p) + " ~ " : "~ ") + dot(c.d)], ["참가 대상", c.who], ["시상", c.prize]].filter(x => x[1]);
  const mk = (cls, label) => <button className={cls} data-a="mkTeam" data-id={c.id} onClick={on}>{label}</button>;
  return <div className="in"><p className="bc"><a href="#contest">주요공모전</a> › {c.t}</p>
    <div className="cb" style={{ background: gi(c) }}><span>{c.h} · <b>{dd(c.d)}</b></span><h2>{c.t}</h2><span>접수 {c.p ? dot(c.p) + " ~ " : "~ "}{dot(c.d)}</span>
      <div className="row" style={{ marginTop: 16 }}>{!closed && mk("btn w", "이 공모전으로 팀 만들기")}{c.url && <a className="btn" style={{ background: "none", color: "#fff", borderColor: "#fff" }} href={c.url} target="_blank" rel="noopener">공모전 요강 보기 ↗</a>}</div></div>
    <div className="two" style={{ marginTop: 20 }}>
      <section className="box"><h3 className="bh">공모전 내용</h3><p style={{ margin: 0 }}>{c.info}</p><dl className="ib">{info.map(([k, v]) => <Fragment2 key={k} k={k} v={v} />)}</dl></section>
      <section className="box"><h3 className="bh">참여 가능 직군</h3><p className="m" style={{ margin: "0 0 4px" }}>직군을 누르면 그 직군을 모집하는 팀만 아래에 보여요.</p>
        {c.roles.map(r => { const rt = ts.filter(t => openRoles(t).includes(r) && open(t)); return <button key={r} className={"it rr" + (S.ctr === r ? " on" : "")} data-a="ctr" data-v={r} onClick={on}><span><span className="rl">{r}</span></span><span className="m">{rt.length ? <>모집 중인 팀 <strong className="red">{rt.length}</strong>개</> : "모집 중인 팀 없음"}</span></button>; })}</section></div>
    <section className="sec" style={{ marginTop: 34 }}><div className="tit"><i>팀</i><span>이 공모전에 해당하는 팀 ({ts.length})</span>{!closed && <a href="#" data-a="mkTeam" data-id={c.id} onClick={on}>+ 팀 만들기</a>}</div>
      <div className="tabs" style={{ marginTop: 0 }}>{["전체", ...c.roles].map(r => <button key={r} className={S.ctr === r ? "on" : ""} data-a="ctr" data-v={r} onClick={on}>{r}{r === "전체" ? "" : " 모집"}</button>)}</div>
      <div className="grid" style={{ marginTop: 18 }}>{fl.length ? fl.map(t => <TeamCard key={t.id} t={t} />) : <div className="box" style={{ gridColumn: "1/-1", textAlign: "center" }}><p className="empty">{S.ctr === "전체" ? "아직 이 공모전의 팀 모집 공고가 없어요." : S.ctr + " 직군을 모집하는 팀이 없어요."}</p>{!closed && mk("btn r", "직접 팀 만들기")}</div>}</div></section>
    <div className="row"><a className="btn o" href="#contest">‹ 목록으로</a></div></div>;
}
