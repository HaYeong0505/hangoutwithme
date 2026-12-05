// 메인(홈): 소개 → 주요 공모전(슬라이드) → 현재 모집 중인 팀(슬라이드) → 내 캘린더 (예전 js/page-home.js)
import { S, C, TM } from "../store";
import { dn, dd, md, Rl } from "../util";
import { on } from "../act";
import { TeamCard } from "./Board";
import { Grid, EvList } from "./Team";
import { myEv } from "./MyPage";

const ddc = d => { const n = dn(d); return n < 0 ? "closed" : n <= 7 ? "hot" : ""; };                                  // 마감 임박(7일 이내) hot / 마감 closed
const cs = () => C.filter(c => !c.u && c.d).sort((a, b) => (dn(a.d) < 0) - (dn(b.d) < 0) || dn(a.d) - dn(b.d));       // 마감 안 된 것 먼저, 빠른 순
const openTeams = () => TM.filter(t => t.mem.length < t.max);                                                            // 정원 안 찬 팀

function HCard({ c }) {
  const n = TM.filter(t => t.cid === c.id && t.mem.length < t.max).length;
  return <a className="card cc" href={"#contest/" + c.id}><div className="top"><span className={"dday " + ddc(c.d)}>{dd(c.d)}</span>{c.h && <span className="m">{c.h}</span>}</div><h3>{c.t}</h3><p className="desc">{c.info}</p><div><Rl list={c.roles} /></div><span className="m">모집 중인 팀 {n}개 · 마감 {md(c.d)}</span></a>;
}
// 옆으로 넘기는 슬라이드 (‹ › 버튼은 data-a="sl", data-k = 움직일 줄의 id)
const Slider = ({ id, items, empty }) => items.length ? <div className="track" id={id}>{items}</div> : <p className="empty">{empty}</p>;
const SlBtn = ({ id }) => <div className="sl"><button type="button" data-a="sl" data-k={id} data-v="-1" aria-label="이전" onClick={on}>‹</button><button type="button" data-a="sl" data-k={id} data-v="1" aria-label="다음" onClick={on}>›</button></div>;

function HomeCal() {
  if (!S.user) return <div className="box"><p className="m" style={{ margin: "0 0 10px" }}>로그인하면 참여 중·대기 중인 팀의 일정과 공모전 마감일이 여기에 모여요.</p><button className="btn r" data-a="login" onClick={on}>로그인</button></div>;
  const ev = myEv(), pre = `${S.mm.y}-${String(S.mm.m + 1).padStart(2, "0")}`; // 마이페이지와 같은 일정 · 같은 월
  return <div className="box"><div className="lg"><span>참여 중 <i style={{ color: "var(--red)" }}>●</i></span><span>대기 <i style={{ color: "#f08a00" }}>●</i></span><span>확인 요망 <i style={{ color: "#2b6de0" }}>●</i></span></div><div className="two"><div><Grid o={S.mm} evs={ev} sel={S.sel} /></div><div><EvList evs={ev.filter(e => e.d.startsWith(pre))} /></div></div></div>;
}

export function Home() {
  return <><div className="hero"><div className="in"><h1>나에게 딱 맞는 팀원,<br />내가 고르는 팀</h1><p>모집글마다 초급·중급·고급 단계와 분야 태그가 표시돼요.<br />나에게 완벽한 팀에 지원해 보세요.</p><a className="btn w" href="#board">모집글 보러가기</a>{!S.user && <> <a className="btn ow" href="#" data-a="join" onClick={on}>회원가입</a></>}</div></div>
    <div className="in">
      <section className="sec"><div className="tit"><i>주</i><i>요</i><span>공모전</span><SlBtn id="slC" /><a href="#contest">더보기 ›</a></div><Slider id="slC" items={cs().map(c => <HCard key={c.id} c={c} />)} empty="등록된 공모전이 없어요." /></section>
      <section className="sec"><div className="tit"><i>모</i><i>집</i><i>중</i><span>현재 모집 중인 팀</span><SlBtn id="slT" /><a href="#board">더보기 ›</a></div><Slider id="slT" items={openTeams().map(t => <TeamCard key={t.id} t={t} />)} empty="지금 모집 중인 팀이 없어요." /></section>
      <section className="sec"><div className="tit"><i>캘</i><i>린</i><i>더</i><span>내 일정 모아보기</span><a href="#mypage">마이페이지 ›</a></div><HomeCal /></section>
    </div></>;
}
