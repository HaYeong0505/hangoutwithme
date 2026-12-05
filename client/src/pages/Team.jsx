// 팀채팅 화면: 공지사항, 채팅, 자료 라이브러리, 투표, 캘린더/시간 조율, 팀원 관리 (예전 js/page-team.js)
// 권한: 팀장 / 수정 권한을 받은 팀원(editor) / 일반 팀원 — 버튼은 권한에 맞게만 보이고, 실제 검사는 서버가 다시 함
import { useLayoutEffect, useRef } from "react";
import { S, TM, UI, myTeams, render, softRender } from "../store";
import { md, fd, ymd, Badge } from "../util";
import { room, loadRoom } from "../api";
import { on } from "../act";
import { Need } from "./Board";
import { IvPanel } from "../features/invite";

// <Grid o={연·월} evs={일정들} sel={고른 날짜}/> = 달력 한 달 (팀채팅 · 마이페이지 · 홈 캘린더가 같이 씀)
export function Grid({ o, evs, sel }) {
  const f = new Date(o.y, o.m, 1).getDay(), n = new Date(o.y, o.m + 1, 0).getDate(), days = [];
  for (let d = 1; d <= n; d++) {
    const iso = `${o.y}-${String(o.m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    days.push(<div key={iso} className={"d" + (iso === sel ? " t" : "")} data-a="sel" data-d={iso} onClick={on}>{d}<br />{evs.filter(e => e.d === iso).map((e, i) => <i key={i} style={{ background: e.c }} title={e.t} />)}</div>);
  }
  return <><div className="ch"><b>{o.y}년 {o.m + 1}월</b><span><button className="sb" data-a="mv" data-v="-1" aria-label="이전 달" onClick={on}>‹</button> <button className="sb" data-a="mv" data-v="1" aria-label="다음 달" onClick={on}>›</button></span></div>
    <div className="cal">{["일", "월", "화", "수", "목", "금", "토"].map(d => <div key={d} className="w">{d}</div>)}{[...Array(f)].map((_, i) => <div key={"e" + i} className="d e" />)}{days}</div></>;
}
// <EvList evs={일정들}/> = 달력 옆의 일정 목록 (날짜순)
export const EvList = ({ evs }) => evs.length ? [...evs].sort((a, b) => a.d < b.d ? -1 : 1).map((e, i) => <div key={i} className="it"><span><i style={{ display: "inline-block", width: 8, height: 8, borderRadius: "50%", background: e.c, marginRight: 6 }} />{e.t}</span><span className="m">{md(e.d)}</span></div>) : <p className="empty">일정이 없어요.</p>;

// 팀원 시간 조율: 날짜 하루를 고르고 0~23시를 1시간 칸으로 나눠 '가능' 표시 (가능한 사람이 많을수록 진한 빨강, 가장 많은 시간은 테두리)
const hh = h => String(h).padStart(2, "0");
function Avail({ r, t }) {
  const d = S.avd || (S.avd = ymd(new Date())), tot = Math.max(1, t.mem.length);
  const by = [...Array(24).keys()].map(h => r.av.filter(a => a.d === d && a.h === h)), mx = Math.max(0, ...by.map(l => l.length));
  const dates = [...new Set(r.av.map(a => a.d))].sort(), wk = ["일", "월", "화", "수", "목", "금", "토"][new Date(d + "T00:00").getDay()];
  return <>
    <div className="row" style={{ margin: "0 0 10px", flexWrap: "nowrap" }}><button className="sb" data-a="avDay" data-v="-1" aria-label="이전 날" onClick={on}>‹</button><input type="date" id="avd" value={d} aria-label="날짜 선택" style={{ flex: 1, minWidth: 0 }} onChange={e => { if (e.target.value) { S.avd = e.target.value; render(); } }} /><span className="m" style={{ whiteSpace: "nowrap" }}>({wk})</span><button className="sb" data-a="avDay" data-v="1" aria-label="다음 날" onClick={on}>›</button></div>
    <div className="hg">{by.map((l, h) => {
      const mine = l.some(a => a.me), tip = `${hh(h)}:00~${hh(h + 1)}:00 · ${l.length}명 가능\n${l.length ? l.map(a => "· " + a.n + (a.me ? " (나)" : "")).join("\n") : "아직 표시한 사람이 없어요"}`;
      return <button key={h} className={"hb" + (mine ? " mine" : "") + (mx && l.length === mx ? " best" : "")} data-a="av" data-d={d} data-h={h} data-tip={tip} aria-label={tip.replace(/\n/g, ", ")} style={{ background: `rgba(231,27,27,${(l.length / tot * .55).toFixed(2)})` }} onClick={on}>{hh(h)}시<b>{l.length}명{mine ? " ✓" : ""}</b></button>;
    })}</div>
    <p className="m" style={{ margin: "8px 0 0" }}>칸을 누르면 내 '가능' 표시가 켜지고 꺼져요. 마우스를 올리면 가능한 사람 이름이 보여요.{mx > 0 && <><br />가장 많이 모이는 시간: <b className="red">{by.map((l, h) => l.length === mx ? hh(h) + "시" : "").filter(Boolean).join(", ")}</b> ({mx}/{t.mem.length}명)</>}</p>
    {dates.length > 0 && <p className="m" style={{ margin: "6px 0 0" }}>표시가 있는 날짜: {dates.map(x => <button key={x} className={"ck" + (x === d ? " on" : "")} data-a="avGo" data-v={x} onClick={on}>{md(x)}</button>)}</p>}
  </>;
}

// 수정 / 삭제 버튼, RMN = 종류 이름 (nt 공지 · lib 자료 · vt 투표 · ev 일정)
const EdB = ({ k, i }) => <button className="btn sm o" data-a="ed" data-k={k} data-i={i} onClick={on}>수정</button>;
const RmB = ({ k, i }) => <button className="btn sm o" data-a="rm" data-k={k} data-i={i} onClick={on}>삭제</button>;
export const RMN = { nt: "공지", lib: "자료", vt: "투표", ev: "일정" };
const TT = [["nt", "공지사항"], ["chat", "채팅"], ["lib", "자료 라이브러리"], ["vt", "투표"], ["cal", "캘린더"]];
const Lock = ({ children }) => <p className="m" style={{ margin: "0 0 10px", padding: "8px 12px", background: "var(--soft)", borderRadius: 4 }}>🔒 {children}</p>;

// 계정 상태 · 이 팀에서의 채팅 상태 → [이름, 색]
const ACC = { active: ["계정 정상", "var(--l1)"], suspended: ["계정 일시 정지", "var(--l2)"], banned: ["계정 영구 차단", "var(--l3)"], dormant: ["휴면 계정", "#7a7a85"], withdrawn: ["탈퇴", "#444"], purged: ["탈퇴", "#aaa"] };
const CHT = { suspended: ["이 팀 채팅 정지 (기간)", "var(--l2)"], banned: ["이 팀 채팅 영구 박탈", "var(--l3)"], global: ["전체 채팅 박탈 (관리자)", "var(--l3)"] };
const CHAT_LOCK = { suspended: "관리자가 신고를 확인해 이 팀채팅에서 채팅이 정지됐어요. 다른 팀채팅은 그대로 쓸 수 있어요.", banned: "이 팀채팅에서 채팅 권한이 영구 박탈되어 채팅을 할 수 없어요.", global: "관리자가 채팅 권한을 박탈해 모든 팀채팅에서 채팅을 할 수 없어요." };

// '팀원 관리' 탭 (팀장에게만)
function MemberPanel({ r }) {
  return <div><b>팀원 관리</b> <span className="m">팀장에게만 보이는 탭이에요</span>
    {r.members.map((m, k) => {
      const a = m.status && ACC[m.status], c = m.chat && CHT[m.chat];
      return <div key={k} className="it"><div style={{ minWidth: 0 }}><b>{m.n} <span className="rl">{m.r}</span></b>
        <span style={{ display: "block", marginTop: 2 }}>{m.lead && <Badge t="팀장" c="var(--ink)" />}{m.editor && <Badge t="수정 권한" c="#2b6de0" />}{a && <Badge t={a[0]} c={a[1]} />}{c && <Badge t={c[0]} c={c[1]} />}{!m.uid && <span className="m">예시 팀원</span>}</span>
        {m.status === "suspended" && m.until && <span className="m" style={{ display: "block" }}>정지 해제: {fd(m.until)}</span>}{m.chatUntil && <span className="m" style={{ display: "block" }}>채팅 정지 해제: {fd(m.chatUntil)}</span>}</div>
        {!m.lead && m.uid && <span style={{ display: "flex", gap: 4, flexWrap: "wrap", justifyContent: "flex-end" }}><button className="btn sm o" data-a="tmEditor" data-uid={m.uid} data-on={m.editor ? 0 : 1} onClick={on}>{m.editor ? "권한 회수" : "수정 권한 주기"}</button><button className="btn sm r" data-a="tmKick" data-uid={m.uid} data-n={m.n} onClick={on}>내보내기</button></span>}</div>;
    })}
    <p className="m" style={{ margin: "8px 0 0" }}>수정 권한을 받은 팀원은 공지 작성, 투표·일정 수정과 삭제를 할 수 있어요. 내보낸 팀원은 팀채팅에 들어올 수 없고 이 팀에 다시 지원할 수 없어요.</p><IvPanel /></div>;
}

// 채팅 목록: 맨 아래를 보고 있으면 새 메시지가 오면 맨 아래로. 위로 올려 읽는 중이면 그대로 둠
function Msgs({ r }) {
  const el = useRef(null), stick = useRef(true);
  useLayoutEffect(() => { if (el.current && stick.current) el.current.scrollTop = el.current.scrollHeight; });
  const onScroll = () => { const x = el.current; stick.current = x.scrollHeight - x.scrollTop - x.clientHeight <= 40; };
  // 다른 사람 말풍선을 우클릭하면 '신고하기' 메뉴 (App.jsx가 그림)
  const ctx = (e, m) => { if (m.me) return; e.preventDefault(); UI.ctx = { x: e.clientX, y: e.clientY, mid: m.id }; softRender(); };
  return <div className="msgs" id="ms" ref={el} onScroll={onScroll}>{r.msgs.length ? null : <p className="empty">아직 메시지가 없어요. 첫 메시지를 보내 보세요.</p>}
    {r.msgs.map((m, i) => <div key={m.id} className={"mg" + (m.me ? " me" : "")} {...(m.me ? {} : { "data-mid": m.id, title: "우클릭하면 신고할 수 있어요" })} onContextMenu={e => ctx(e, m)}>
      <small>{m.w}</small><div className="bb">{m.t}</div>
      <small>{m.ur ? <b title={`아직 안 읽은 팀원 ${m.ur}명`} style={{ color: "var(--red)", marginRight: 4 }}>{m.ur}</b> : null}{m.h} <button className={"ck" + (m.my ? " on" : "")} data-a="ck" data-i={i} onClick={on}>✓ 확인 {m.ck + (m.my ? 1 : 0)}</button></small></div>)}</div>;
}

// 팀채팅 화면 (#team). 위: 팀 선택 / 가운데: 탭 / 아래: 탭 내용
export function Team() {
  if (!S.user) return <Need n="팀채팅" />;
  const ts = myTeams();
  if (!ts.length) return <div className="in"><h2 className="pt">팀채팅</h2><p className="empty">참여 중인 팀이 없어요. 게시판에서 지원해 보세요.</p></div>;
  if (!ts.some(t => t.id === S.tid)) S.tid = ts[0].id;
  const r = room(S.tid), t = TM.find(x => x.id === S.tid);
  const head = <><h2 className="pt">팀채팅</h2><div className="row" style={{ marginTop: 0 }}><select id="tsel" aria-label="팀 선택" style={{ maxWidth: 260 }} value={S.tid} onChange={e => { S.tid = +e.target.value; render(); loadRoom(S.tid); }}>{ts.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select><span className="m">참여자 {t.mem.length}명 · {t.mem.join(", ")}</span></div></>;
  if (r.loading || r.err) return <div className="in">{head}<div className="box" style={{ marginTop: 12 }}><p className="empty">{r.err ? r.err : "불러오는 중…"}</p></div></div>;
  const pm = r.perm || {}, ed = !!pm.editor;
  const tabs = pm.lead && r.members ? [...TT, ["mem", "팀원 관리"]] : TT;
  if (!tabs.some(([k]) => k === S.tt)) S.tt = "nt"; // 팀장이 아닌 팀으로 바꾸면 공지사항으로
  let p;

  // 공지: 팀장·권한 팀원만 작성. 수정·삭제는 n.can
  if (S.tt === "nt") p = <>{ed ? <><input id="nti" placeholder="공지 제목" /><textarea id="ntb" rows={2} placeholder="내용" style={{ marginTop: 8 }} /><div className="row"><input id="ntu" placeholder="링크 (https://…)" /><input id="nim" type="file" accept=".pdf,.jpg,.jpeg,.png,.mp4" aria-label="파일 첨부 (pdf, jpg, png, mp4)" /><button className="btn r" data-a="ntAdd" onClick={on}>공지 등록</button></div></>
    : <Lock>공지는 팀장과 수정 권한을 받은 팀원만 올릴 수 있어요. 읽기만 할 수 있어요.</Lock>}
    {r.nt.length ? r.nt.map((n, i) => <div key={n.id} className="it nt" style={{ display: "block" }}><div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}><b>{n.t}</b>{n.can && <span style={{ whiteSpace: "nowrap" }}><EdB k="nt" i={i} /> <RmB k="nt" i={i} /></span>}</div>
      <span className="m">{n.b}</span>{n.u && <><br /><a className="red" href={n.u} target="_blank" rel="noopener">{n.u}</a></>}
      {n.fk === "img" ? <><br /><img src={n.f} alt="첨부 이미지" /></> : n.fk === "mp4" ? <><br /><video src={n.f} controls style={{ maxWidth: "100%", maxHeight: 260, borderRadius: 4, marginTop: 6 }} /></> : n.fk === "pdf" ? <><br /><span className="rl">PDF</span>{n.fn} <button className="btn sm o" data-a="pvn" data-i={i} onClick={on}>미리보기</button></> : null}
      {n.f && <> <a className="btn sm o" href={n.f + "?dl=1"} download={n.fn} style={{ marginTop: 6, display: "inline-block" }}>다운로드</a></>}<br /><span className="m">{n.w} · {n.d}</span></div>) : <p className="empty">등록된 공지가 없어요.</p>}</>;

  // 채팅: 채팅 정지 중이면 입력칸이 잠김
  else if (S.tt === "chat") {
    const blocked = pm.chat && pm.chat !== "ok";
    p = <><Msgs r={r} />
      {blocked && <p className="red" style={{ margin: "10px 0 0", fontSize: 14 }}>{CHAT_LOCK[pm.chat] || CHAT_LOCK.banned}{pm.chat === "suspended" && pm.chatUntil ? ` (${fd(pm.chatUntil)}에 풀려요)` : ""}</p>}
      <div className="row"><input id="ci" placeholder={blocked ? "지금은 채팅을 할 수 없어요" : "메시지를 입력하세요"} aria-label="메시지" disabled={!!blocked} /><button className="btn r" data-a="send" disabled={!!blocked} onClick={on}>보내기</button></div></>;
  }

  // 자료: 누구나 추가. 삭제는 자기가 올린 자료만 (팀장은 모두)
  else if (S.tt === "lib") {
    const l = r.lib.filter(x => S.lf === "전체" || x.k === S.lf);
    p = <><div className="row" style={{ margin: "0 0 10px" }}>{["전체", "이미지", "PDF", "링크"].map(k => <button key={k} className={"btn sm " + (S.lf === k ? "" : "o")} data-a="lf" data-v={k} onClick={on}>{k}</button>)}</div>
      {l.length ? l.map(x => { const i = r.lib.indexOf(x); return <div key={x.id} className="it"><span><span className="rl">{x.k}</span>{x.u ? <a className="red" href={x.u} target="_blank" rel="noopener">{x.n}</a> : x.n}</span><span style={{ whiteSpace: "nowrap" }}>{x.f && <><button className="btn sm o" data-a="pvf" data-i={i} onClick={on}>미리보기</button> <a className="btn sm o" href={x.f + "?dl=1"} download={x.n}>다운로드</a> </>}{x.can && <RmB k="lib" i={i} />}</span></div>; }) : <p className="empty">이 분류에 자료가 없어요.</p>}
      <div className="row"><input id="lfile" type="file" accept=".jpg,.jpeg,.png,.pdf" aria-label="파일 (jpg, png, pdf)" /><input id="lurl" placeholder="또는 링크 (https://…)" /><button className="btn r" data-a="libAdd" onClick={on}>추가</button></div><p className="m" style={{ margin: "6px 0 0" }}>자기가 올린 자료만 삭제할 수 있어요. (팀장은 모든 자료 삭제 가능)</p></>;
  }

  // 투표: 누구나 만들고 투표. 수정·삭제는 팀장·권한 팀원만
  else if (S.tt === "vt") p = <><input id="vq" placeholder="투표 질문" /><textarea id="vo" rows={3} placeholder="선택지를 줄바꿈으로 구분해 2개 이상 입력" style={{ marginTop: 8 }} /><div className="row"><button className="btn r" data-a="vAdd" onClick={on}>투표 만들기</button></div>{!ed && <p className="m" style={{ margin: "6px 0 0" }}>투표 수정·삭제는 팀장과 수정 권한을 받은 팀원만 할 수 있어요.</p>}
    {r.vt.length ? r.vt.map((v, vi) => { const tot = v.o.reduce((a, o) => a + o.n, 0); return <div key={v.id} className="it" style={{ display: "block" }}><div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}><b>{v.q}</b>{ed && <span style={{ whiteSpace: "nowrap" }}><EdB k="vt" i={vi} /> <RmB k="vt" i={vi} /></span>}</div>
      {v.o.map((o, oi) => <button key={oi} className={"vb" + (v.my === oi ? " on" : "")} data-a="vote" data-v={vi} data-o={oi} onClick={on}><span className="vf" style={{ width: (tot ? o.n / tot * 100 : 0) + "%", position: "absolute" }} /><span>{o.x}</span><span>{o.n}표</span></button>)}<span className="m">총 {tot}명 참여 · 다시 누르면 선택을 바꿀 수 있어요</span></div>; }) : <p className="empty">진행 중인 투표가 없어요.</p>}</>;

  // 팀원 관리 (팀장 전용 탭)
  else if (S.tt === "mem") p = <MemberPanel r={r} />;

  // 캘린더: 일정 추가·수정·삭제는 팀장·권한 팀원만 (할 일 완료 체크와 시간 조율은 누구나)
  else {
    const evs = r.ev.map(e => ({ d: e.d, t: e.t, c: e.todo ? "#f08a00" : "var(--red)" }));
    p = <><div className="two">
      <div className="box"><Grid o={S.cm} evs={evs} sel={S.sel} />{ed ? <><div className="row"><input type="date" id="ed" defaultValue={S.sel} aria-label="날짜" /><input id="et" placeholder="일정 제목" /></div><div className="row"><label style={{ margin: 0, display: "inline-flex", alignItems: "center", gap: 6, cursor: "pointer" }}><input type="checkbox" id="etd" style={{ flex: "none", minWidth: 0, margin: 0 }} />해야할 일 태그 붙이기</label><button className="btn r" data-a="evAdd" onClick={on}>추가</button></div></>
        : <div style={{ marginTop: 12 }}><Lock>일정 추가·수정은 팀장과 수정 권한을 받은 팀원만 할 수 있어요.</Lock></div>}</div>
      <div className="box"><b>팀원 시간 조율</b><div style={{ marginTop: 8 }}><Avail r={r} t={t} /></div></div></div>
      <div className="box" style={{ marginTop: 20 }}><b>일정 확인</b>{r.ev.length ? [...r.ev].sort((a, b) => a.d < b.d ? -1 : 1).map(e => { const i = r.ev.indexOf(e); return <div key={e.id} className="it"><span>{e.todo && <><input type="checkbox" data-a="todo" data-i={i} defaultChecked={!!e.done} aria-label="완료" onClick={on} /> <span className="rl tdo">해야할 일</span></>}<span style={e.done ? { textDecoration: "line-through", color: "var(--mute)" } : {}}>{e.t}</span></span><span style={{ whiteSpace: "nowrap" }}><span className="m">{md(e.d)}</span>{ed && <> <EdB k="ev" i={i} /> <RmB k="ev" i={i} /></>}</span></div>; }) : <p className="empty">등록된 일정이 없어요.</p>}</div></>;
  }

  return <div className="in">{head}<div className="tabs">{tabs.map(([k, n]) => <button key={k} className={S.tt === k ? "on" : ""} data-a="tt" data-v={k} onClick={on}>{n}</button>)}</div><div className="box tp" key={S.tid + S.tt}>{p}</div></div>;
}
