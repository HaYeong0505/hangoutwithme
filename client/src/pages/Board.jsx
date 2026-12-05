// 게시판 · 모집글 상세 · 모집글 작성/수정 화면 (예전 js/page-board.js)
import { S, TM, C, LV, ctOf, myApp, render } from "../store";
import { dd, dot } from "../util";
import { on } from "../act";
import { slotsOf, allFilled, RlS, RolesEditor, rsContest } from "../features/roles";
import { FavBtn, FavTab, favOk } from "../features/fav";
import { LdName } from "../features/leader";

// APST = 내 지원 상태 → 버튼 글자 (w 대기 중 · c 결과 확인 요망 · a 참여 중)
export const APST = { w: "지원 완료 (대기 중)", c: "결과 확인 요망", a: "참여 중" };
// 관리자/팀장이 마감했거나 정원이 찼거나 모든 직무를 다 구했으면 마감
export const isClosed = t => t.status === "closed" || t.mem.length >= t.max || allFilled(t);
// <PStatBtn/> = 팀장용 '모집 마감하기 / 모집 다시 열기' (완료된 프로젝트엔 없음)
export const PStatBtn = ({ t, cls, st }) => t.done ? null : <button className={cls} style={st} data-a="pStat" data-id={t.id} data-v={t.status === "closed" ? "open" : "closed"} onClick={on}>{t.status === "closed" ? "모집 다시 열기" : "모집 마감하기"}</button>;
const Blind = ({ t, st }) => t.blinded ? <p className="red" style={st}>관리자에 의해 블라인드된 글이에요. 다른 사람에게는 보이지 않아요.{t.blindReason && ` (사유: ${t.blindReason})`}</p> : null;
const ghost = { background: "none", color: "var(--ink)", borderColor: "var(--line)" };

// <TeamCard t={모집글}/> = 팀 카드 한 장 (게시판 · 홈 · 공모전 상세에서 같이 씀)
//   아래 버튼: 내가 만든 팀 → 수정/삭제 · 이미 지원함 → 지원 상태 · 마감 → 누를 수 없음 · 그 외 → 지원하기
export function TeamCard({ t }) {
  const c = ctOf(t), a = myApp(t.id), closed = isClosed(t), mine = t.mine;
  const lab = a ? APST[a.st] : mine ? "내가 만든 팀" : closed ? "모집 마감" : "지원하기";
  return <article className="card"><Blind t={t} st={{ margin: 0, fontSize: 13 }} />
    <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap", whiteSpace: "nowrap" }}><span className={"lv l" + t.lv}>{LV[t.lv]}</span>{closed && <span className="rl" style={{ margin: 0 }}>모집 마감</span>}<span className="m" style={{ flex: "1 1 120px", minWidth: 0, whiteSpace: "normal", wordBreak: "keep-all", overflowWrap: "anywhere" }}>{c.t}</span><FavBtn t={t} />{S.user && !mine && <button className="ck" data-a="report" data-t="post" data-id={t.id} aria-label="모집글 신고" onClick={on}>신고</button>}<a className="m" href={"#post/" + t.id} style={{ whiteSpace: "nowrap" }}>상세 ›</a></div>
    <h3><a href={"#post/" + t.id}>{t.name}</a></h3>{(c.info || t.desc) && <p className="m" style={{ margin: 0 }}>{c.info || t.desc}</p>}
    <dl><dt>조건</dt><dd>{t.cond}</dd><dt>팀원</dt><dd>{t.mem.join(", ")} <span className="m">({t.mem.length}/{t.max})</span></dd><dt>모집 직무</dt><dd><RlS t={t} /></dd></dl>
    {mine && S.user ? <div style={{ display: "flex", gap: 8, marginTop: "auto" }}><button className="ab" style={{ margin: 0, ...ghost }} data-a="edit" data-id={t.id} onClick={on}>모집글 수정</button><button className="ab" style={{ margin: 0, background: "none", color: "var(--red)" }} data-a="del" data-id={t.id} onClick={on}>모집글 삭제</button></div>
      : <button className="ab" data-a="apply" data-id={t.id} disabled={!!(a || mine || closed)} onClick={on}>{lab}</button>}
  </article>;
}

// <Need n="페이지 이름"/> = 로그인 안 했을 때 "로그인 후 이용할 수 있어요"
export const Need = ({ n }) => <div className="in"><h2 className="pt">{n}</h2><div className="box"><p>로그인 후 이용할 수 있어요.</p><button className="btn r" data-a="login" onClick={on}>로그인</button></div></div>;

// 게시판 목록 (#board): 단계 탭 + 공모전 선택 + 검색(팀명·공모전·조건·팀 설명·직무) + 찜한 글만
export function Board() {
  const q = S.bq.toLowerCase(), l = TM.filter(t => (!S.f || t.lv === S.f) && (!S.bc || t.cid === S.bc) && (!q || [t.name, t.ctitle, t.cond, t.desc || "", t.need.join(" ")].join(" ").toLowerCase().includes(q)) && favOk(t));
  return <div className="in"><h2 className="pt">게시판 · 팀 모집 공고</h2>
    <div className="tabs">{[[0, "전체"], [1, "초보"], [2, "중급"], [3, "고급"]].map(([v, n]) => <button key={v} className={S.f === v ? "on" : ""} data-a="bf" data-v={v} onClick={on}>{n}</button>)}<FavTab /></div>
    <div className="row" style={{ marginTop: 14 }}>
      <select id="bsel" aria-label="공모전 선택" style={{ maxWidth: 280 }} value={S.bc} onChange={e => { S.bc = +e.target.value; render(); }}><option value="0">공모전 전체</option>{C.map(c => <option key={c.id} value={c.id}>{c.t}</option>)}</select>
      <input id="bq" defaultValue={S.bq} placeholder="팀명, 공모전, 직무로 검색" aria-label="검색어" /><button className="btn" data-a="bsearch" onClick={on}>검색</button>
      {(S.bq || S.bc) ? <button className="btn o" data-a="bclr" onClick={on}>초기화</button> : null}<a className="btn r" href="#recruit">모집글 작성</a></div>
    <p className="m" style={{ margin: "10px 0 0" }}>공고 {l.length}개</p>
    <div className="grid" style={{ marginTop: 8 }}>{l.length ? l.map(t => <TeamCard key={t.id} t={t} />) : <p className="empty">{S.fvOnly ? "찜한 모집글이 없어요. 카드의 ☆를 눌러 담아 보세요." : "조건에 맞는 공고가 없어요."}</p>}</div></div>;
}

// 모집글 상세 (#post/번호). 왼쪽: 공모전 내용 · 조건 · 팀 설명 / 오른쪽(side): 지원하기 칸
export function Post({ q }) {
  const t = TM.find(x => x.id === +q);
  if (!t) return <div className="in"><h2 className="pt">게시판</h2><div className="box"><p className="empty">{TM.length ? "삭제되었거나 없는 모집글이에요." : "불러오는 중…"}</p><a className="btn o" href="#board">목록으로</a></div></div>;
  const c = ctOf(t), own = !!c.id, a = myApp(t.id), closed = isClosed(t), full = t.mem.length >= t.max, mine = t.mine, left = t.max - t.mem.length, others = TM.filter(x => x.ctitle === t.ctitle && x.id !== t.id);
  const info = [["주최", c.h], ["접수 기간", c.p ? dot(c.p) + " ~ " + dot(c.d) : c.d ? "~ " + dot(c.d) : ""], ["참가 대상", c.who], ["시상", c.prize]].filter(x => x[1]);
  // 오른쪽 칸: ① 내가 만든 팀 ② 이미 지원한 팀 ③ 아직 지원 안 한 팀
  let side;
  if (mine && S.user) side = <><p className="m" style={{ margin: "0 0 10px" }}>내가 만든 팀의 모집글이에요. 받은 신청서는 마이페이지에서 확인해요.</p><a className="btn o" href="#mypage" style={{ display: "block", textAlign: "center" }}>받은 신청서 보기</a><PStatBtn t={t} cls="ab" st={{ marginTop: 8, ...ghost }} /><button className="ab" style={{ marginTop: 8, ...ghost }} data-a="edit" data-id={t.id} onClick={on}>모집글 수정</button><button className="ab" style={{ marginTop: 8, background: "none", color: "var(--red)" }} data-a="del" data-id={t.id} onClick={on}>모집글 삭제</button></>;
  else if (a) side = <><span className={"st " + a.st}>{APST[a.st]}</span><div className="sh">희망 직무</div><span className="rl">{a.role}</span><div className="sh">자기소개서</div><p style={{ margin: "2px 0", whiteSpace: "pre-line" }}>{a.intro || <span className="m">작성하지 않았어요.</span>}</p>
    {a.st === "w" ? <button className="ab" style={{ marginTop: 14, ...ghost }} data-a="cancelApp" data-id={t.id} onClick={on}>지원 취소</button> : a.st === "a" ? <a className="ab" href="#team" style={{ display: "block", textAlign: "center", marginTop: 14 }}>팀채팅 가기</a> : <a className="ab" href="#mypage" style={{ display: "block", textAlign: "center", marginTop: 14 }}>결과 확인하기</a>}</>;
  else side = <><p className="m" style={{ margin: "0 0 6px" }}>희망 직무를 고르고 자기소개서를 작성해 지원해요.</p><div style={{ marginBottom: 12 }}>{slotsOf(t).map(s => s.done ? <button key={s.r} className="rl rb off" disabled>{s.r} 모집 완료</button> : <button key={s.r} className="rl rb" data-a="apply" data-id={t.id} data-r={s.r} disabled={closed} onClick={on}>{s.r} 지원</button>)}</div>
    <button className="ab" data-a="apply" data-id={t.id} disabled={closed} onClick={on}>{closed ? "모집 마감" : "지원하기"}</button>{S.user && <button className="ck" style={{ marginTop: 10 }} data-a="report" data-t="post" data-id={t.id} onClick={on}>이 모집글 신고</button>}</>;
  return <div className="in"><p className="bc"><a href="#board">게시판</a> › <a href="#board">팀 모집 공고</a> › {t.name}</p>
    <Blind t={t} st={{ margin: "8px 0 0" }} />
    <div className="dh"><div><span className={"lv l" + t.lv}>{LV[t.lv]}</span> {own ? <a className="m" href={"#contest/" + c.id}>{c.t} ›</a> : <span className="m">{c.t}</span>}</div>
      <h2 className="pt" style={{ margin: "6px 0 4px" }}>{t.name} <FavBtn t={t} big /></h2>
      <span className="m"><LdName t={t} />팀원 {t.mem.length}/{t.max}명 · {closed ? (full ? "정원 마감" : "모집 마감") : "남은 자리 " + left + "명"}{c.d ? " · 공모전 마감 " + dd(c.d) : ""}</span></div>
    <div className="dv"><div>
      <section className="box"><h3 className="bh">공모전 내용</h3><b>{c.t}</b><p style={{ margin: "4px 0 0" }}>{c.info || <span className="m">등록된 공모전 소개가 없어요.</span>}</p>{info.length > 0 && <dl className="ib">{info.map(([k, v]) => <Fragment2 key={k} k={k} v={v} />)}</dl>}{own && <a className="red" href={"#contest/" + c.id} style={{ display: "inline-block", marginTop: 10 }}>공모전 자세히 보기 ›</a>}</section>
      <section className="box" style={{ marginTop: 20 }}><h3 className="bh">조건</h3><dl className="ib" style={{ marginTop: 0 }}><dt>참여 수준</dt><dd><span className={"lv l" + t.lv}>{LV[t.lv]}</span></dd><dt>모집 조건</dt><dd>{t.cond}</dd><dt>모집 인원</dt><dd>최대 {t.max}명 (본인 포함) · 남은 자리 {Math.max(0, left)}명</dd><dt>모집 직무</dt><dd><RlS t={t} /></dd></dl></section>
      <section className="box" style={{ marginTop: 20 }}><h3 className="bh">팀 설명</h3><p style={{ margin: 0, whiteSpace: "pre-line" }}>{t.desc || <span className="m">팀 설명이 아직 없어요.</span>}</p><div className="sh">현재 팀원 ({t.mem.length})</div>
        {t.mem.map((m, k) => { const i = m.lastIndexOf("("), n = i > 0 ? m.slice(0, i) : m, r = i > 0 ? m.slice(i + 1, -1) : ""; return <div key={k} className="it"><b>{n}</b>{r && <span className="rl">{r}</span>}</div>; })}</section>
    </div><aside className="box side"><h3 className="bh">지원하기</h3>{side}</aside></div>
    {others.length > 0 && <section className="sec"><div className="tit"><span style={{ margin: 0, fontSize: 20, fontWeight: 900 }}>같은 공모전의 다른 팀</span>{own && <a href={"#contest/" + c.id}>공모전 보기 ›</a>}</div><div className="grid">{others.map(x => <TeamCard key={x.id} t={x} />)}</div></section>}
    <div className="row" style={{ marginTop: 24 }}><a className="btn o" href="#board">‹ 목록으로</a></div></div>;
}
// <dl> 안의 제목/내용 한 쌍
export const Fragment2 = ({ k, v }) => <><dt>{k}</dt><dd>{v}</dd></>;

// 모집글 작성/수정 (#recruit). S.edit에 번호가 있으면 수정, 0이면 새로 작성. '등록하기'는 act.jsx의 recruitOk
export function Recruit() {
  if (!S.user) return <Need n="모집글 작성" />;
  const t = S.edit ? TM.find(x => x.id === S.edit) : null, c = t ? ctOf(t) : null, ct = c ? c.t : S.pre;
  return <div className="in" style={{ maxWidth: 920 }}><h2 className="pt">{t ? "모집글 수정" : "모집글 작성"}</h2><div className="box" style={{ padding: "28px 32px" }}>
    <label htmlFor="rcid">대상 공모전</label><select id="rcid" style={{ width: "100%" }} defaultValue={C.some(x => x.t === ct) ? ct : ""} onChange={e => rsContest(e.target.value)}><option value="">공모전을 골라 주세요</option>{C.map(x => <option key={x.id} value={x.t}>{x.t}</option>)}</select>
    <p className="m" style={{ margin: "4px 0 0" }}>주요공모전에 등록된 공모전만 고를 수 있어요. 찾는 공모전이 없으면 <a className="red" href="#contest">주요공모전</a>에서 등록을 요청해 주세요.</p>
    <label htmlFor="rname">팀명</label><input id="rname" placeholder="예: 챌린지 메이커스" defaultValue={t ? t.name : ""} />
    <div className="row" style={{ flexWrap: "nowrap", gap: 16 }}>
      <div style={{ flex: 1, minWidth: 0 }}><label htmlFor="rlv">참여 수준</label><select id="rlv" style={{ width: "100%" }} defaultValue={t ? t.lv : 1}>{[1, 2, 3].map(n => <option key={n} value={n}>{LV[n]}</option>)}</select></div>
      <div style={{ flex: 1, minWidth: 0 }}><label htmlFor="rmax">최대 인원 (본인 포함)</label><input id="rmax" type="number" min="2" max="10" defaultValue={t ? t.max : 4} style={{ width: "100%" }} /></div>
    </div>
    <label htmlFor="rcond">모집 조건</label><input id="rcond" placeholder="예: 주 1회 온라인 회의, 성실하게 참여하실 분" defaultValue={t ? t.cond : ""} />
    <label htmlFor="rdesc">팀 설명</label><textarea id="rdesc" rows={4} maxLength={1000} placeholder="팀 분위기, 진행 방식, 목표 등을 소개해 주세요." defaultValue={t ? t.desc || "" : ""} />
    <RolesEditor t={t} ct={ct} />
    <div className="row" style={{ justifyContent: "flex-end", marginTop: 16 }}><a className="btn o" href={t ? "#post/" + t.id : "#board"}>취소</a><button className="btn r" data-a="recruitOk" onClick={on}>{t ? "수정하기" : "등록하기"}</button></div>
  </div></div>;
}
