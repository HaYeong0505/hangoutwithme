// [대시보드] 마이페이지 '내 활동 한눈에' 3칸 (예전 js/dashboard.js)
//   ① 내가 맡은 역할 (도넛) ② 지원 성과 (숫자 카드) ③ 앞으로 14일 (할 일 · 일정 · 공모전 마감)
// 서버: GET /api/me/dashboard
// 도넛 색: 색약·흑백에서도 구분되는 3색만 → 많은 순 3개 + 나머지는 '기타'(회색). 색은 정해진 역할 순서(ROLE_ORDER)로
import { S, isAdmin, render, route } from "../store";
import { dn, dd, md } from "../util";
import { api } from "../api";
import { on } from "../act";

export function loadDash() { if (!S.user || isAdmin()) { S.dash = null; return; } api("/api/me/dashboard").then(v => { S.dash = v; if (route()[0] === "mypage") render(); }).catch(() => { }); }
const ROLE_ORDER = ["기획", "디자인", "영상", "카피", "프론트", "백엔드"];
const DK = { todo: "할 일", ev: "일정", deadline: "공모전 마감" };

// <Donut roles={[{r, n}]}/> = SVG 도넛 + 옆에 역할·팀 수·비율 목록
function Donut({ roles }) {
  const tot = roles.reduce((a, x) => a + x.n, 0);
  const idx = r => { const k = ROLE_ORDER.indexOf(r); return k < 0 ? 99 : k; };
  const seg = roles.slice(0, 3).sort((a, b) => idx(a.r) - idx(b.r) || (a.r < b.r ? -1 : 1)).map((x, i) => ({ ...x, c: `var(--s${i + 1})` })), rest = roles.slice(3);
  if (rest.length) seg.push({ r: "기타", n: rest.reduce((a, x) => a + x.n, 0), c: "var(--so)", sub: rest.map(x => `${x.r} ${x.n}`).join(", ") });
  const R = 52, W = 18, CF = 2 * Math.PI * R, gap = seg.length > 1 ? 2 : 0, pct = x => Math.round(x.n / tot * 100); let off = 0;
  return <div className="dnut"><svg viewBox="0 0 140 140" width="140" height="140" role="img" aria-label={"내가 맡은 역할: " + seg.map(x => `${x.r} ${x.n}팀`).join(", ")}>
    {seg.map(x => { const len = x.n / tot * CF, a = Math.max(len - gap, 0.5), o = off; off += len;
      return <circle key={x.r} cx="70" cy="70" r={R} fill="none" stroke={x.c} strokeWidth={W} strokeDasharray={`${a.toFixed(2)} ${(CF - a).toFixed(2)}`} strokeDashoffset={(-o).toFixed(2)} transform="rotate(-90 70 70)" className="dseg"><title>{`${x.r} · ${x.n}팀 (${pct(x)}%)${x.sub ? " — " + x.sub : ""}`}</title></circle>; })}
    <text x="70" y="66" textAnchor="middle" className="dnum">{tot}</text><text x="70" y="86" textAnchor="middle" className="dlab">직무로 참여</text></svg>
    <ul className="dleg">{seg.map(x => <li key={x.r} title={x.sub || ""}><i style={{ background: x.c }} /><span>{x.r}</span><b>{x.n}팀</b><span className="m">{pct(x)}%</span></li>)}</ul></div>;
}

// <DashRow/> = 마이페이지에 넣는 대시보드 3칸. 관리자에게는 안 보임
export function DashRow() {
  if (!S.user || isAdmin()) return null; const v = S.dash;
  if (!v) return <div className="dsh"><div className="box"><p className="empty">대시보드 불러오는 중…</p></div></div>;
  const a = v.apps, Tile = ({ n, lab, sub }) => <div className="dtile"><b>{n}</b><span>{lab}</span>{sub && <span className="m">{sub}</span>}</div>;
  const up = v.upcoming.slice(0, 6).map((x, i) => <button key={i} className="dup" data-a="dsGo" {...(x.k === "deadline" ? { "data-c": x.cid } : { "data-p": x.pid })} onClick={on}><span className={"dday" + (dn(x.d) <= 2 ? " hot" : "")}>{dd(x.d)}</span><span className="dtx"><b>{x.t}</b><span className="m">{DK[x.k]} · {x.team} · {md(x.d)}</span></span></button>);
  return <div className="dsh">
    <section className="box"><h3 className="bh">내가 맡은 역할</h3>{v.roles.length ? <Donut roles={v.roles} /> : <p className="empty">모집 직무로 참여한 팀이 없어요. 지원이나 초대로 팀에 합류하면 맡은 직무가 여기에 모여요.</p>}<p className="m" style={{ margin: "8px 0 0" }}>모집 직무로 합류한 팀만 세요 (팀장으로 만든 팀은 빠짐)</p></section>
    <section className="box"><h3 className="bh">지원 성과</h3><div className="dtiles"><Tile n={a.total} lab="보낸 지원" sub={a.wait ? `대기 중 ${a.wait}건` : ""} /><Tile n={a.rate === null ? "—" : a.rate + "%"} lab="합격률" sub={a.rate === null ? "결과가 나온 지원이 없어요" : `결과 나온 ${a.acc + a.rej}건 중 ${a.acc}건`} /><Tile n={a.invited} lab="초대로 합류" /><Tile n={a.cancel} lab="취소·불참여" /></div></section>
    <section className="box"><h3 className="bh">앞으로 14일</h3>{up.length ? up : <p className="empty">14일 안에 예정된 할 일이나 마감이 없어요.</p>}{v.upcoming.length > 6 && <p className="m" style={{ margin: "6px 0 0" }}>외 {v.upcoming.length - 6}개 · 아래 캘린더에서 모두 볼 수 있어요</p>}</section></div>;
}

// 할 일·일정 → 그 팀 팀채팅 캘린더 / 마감 → 공모전 상세
export function dsAct(a, b) { const d = b.dataset; if (a === "dsGo") { if (d.c) { location.hash = "contest/" + d.c; return; } S.tid = +d.p; S.tt = "cal"; location.hash = "team"; } }
