// [팀장 프로필] 모집글 상세에서 "팀장 OOO ›"를 누르면 뜨는 창 (예전 js/leader.js)
// 서버: GET /api/posts/:id/leader · GET /api/posts/:id/leader/photo (로그인한 회원만)
import { useEffect, useState } from "react";
import { S, openM, closeM, toast } from "../store";
import { List } from "../util";
import { api } from "../api";
import { on, authM } from "../act";

// <LdName t={모집글}/> = "팀장 김민서 ›" 버튼. 내가 만든 팀이면 안 보임
export const LdName = ({ t }) => t.mine ? null : <><button data-a="ldProf" data-id={t.id} title="팀장 프로필 보기" onClick={on} style={{ background: "none", border: 0, padding: 0, cursor: "pointer", color: "var(--ink)", font: "inherit", fontWeight: 700, textDecoration: "underline", textUnderlineOffset: 3 }}>팀장 {t.ownerName || ""} ›</button> · </>;
export const stars = s => "★".repeat(s) + "☆".repeat(5 - s);

// 창 내용: 먼저 "불러오는 중", 서버 결과가 오면 프로필로 바꿈
function LeaderBox({ id }) {
  const [v, setV] = useState(null);
  useEffect(() => { api(`/api/posts/${id}/leader`).then(setV).catch(e => { closeM(); toast(e.message); }); }, [id]);
  if (!v) return <p className="empty">불러오는 중…</p>;
  const it = { padding: "6px 0" };
  return <>
    <div style={{ display: "flex", gap: 16, alignItems: "center" }}>{v.photo ? <img className="ava ava-l" src={`/api/posts/${id}/leader/photo`} alt={v.name + " 프로필 사진"} /> : <div className="ava ava-l" aria-hidden="true">{(v.name || "?")[0]}</div>}
      <div><span className="m">팀장</span><h3 style={{ margin: 0 }}>{v.name}</h3><span className="m">{v.rating ? <><span className="stars">★ {v.rating.toFixed(1)}</span> · 후기 {v.reviews}개</> : "받은 후기 없음"}{v.aff ? " · " + v.aff : ""}</span></div></div>
    <p className="m" style={{ margin: "10px 0 0" }}>행아웃윗미에서 팀장으로 만든 팀 <b>{v.led}</b>개 · 끝까지 완료한 프로젝트 <b>{v.done}</b>개</p>
    <div style={{ maxHeight: "52vh", overflow: "auto", marginTop: 6 }}>
      <div className="sh">최근 받은 후기</div><List a={v.recent} f={(r, i) => <div key={i} className="it" style={{ display: "block", padding: "6px 0" }}><span className="stars">{stars(r.s)}</span> <span className="m">{r.team} · {r.at}</span>{r.t && <p style={{ margin: "2px 0 0" }}>{r.t}</p>}</div>} />
      <div className="sh">경력 · 자격증</div><List a={v.car} f={(x, i) => <div key={i} className="it" style={it}>{x}</div>} />
      <div className="sh">수상내역</div><List a={v.aw} f={(x, i) => <div key={i} className="it" style={it}>{x}</div>} />
      <div className="sh">포폴 / 작업물</div><List a={v.pf} f={(p, i) => <div key={i} className="it" style={it}><a className="red" href={p.u} target="_blank" rel="noopener noreferrer">{p.t}</a></div>} />
    </div><div className="row" style={{ justifyContent: "flex-end" }}><button className="btn o" data-a="close" onClick={on}>닫기</button></div>
  </>;
}

export function ldAct(a, b) {
  if (a === "ldProf") { if (!S.user) { toast("로그인하면 팀장 프로필을 볼 수 있어요."); return authM(); } openM(<LeaderBox id={+b.dataset.id} />, "560px"); }
}
