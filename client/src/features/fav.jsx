// [찜] 관심 모집글 — 카드 · 상세의 ☆/★ 버튼 + 게시판 '☆ 관심 모집글' 모아 보기 (예전 js/fav.js)
// 서버: GET /api/my/favs → [모집글 번호] · POST /api/posts/:id/fav {on}
import { S, TM, toast, render } from "../store";
import { api } from "../api";
import { on } from "../act";
import { authM } from "../act";

// loadFav() = 서버에서 내 찜 목록 받기 (loadAll이 부름). 로그아웃이면 비움
export function loadFav() { if (!S.user) { S.fav = new Set(); S.fvOnly = false; return; } api("/api/my/favs").then(l => { S.fav = new Set(l); render(); }).catch(() => { }); }

// <FavBtn t={모집글} big/> = ☆/★ 버튼. 내가 만든 팀은 안 보임. big = 상세 제목 옆 큰 별
export function FavBtn({ t, big }) {
  if (t.mine) return null; const o = S.fav.has(t.id), lab = o ? "관심 모집글에서 빼기" : "관심 모집글에 담기";
  return <button className="fvb" data-a="fvTog" data-id={t.id} aria-pressed={o} title={lab} aria-label={lab} onClick={on}
    style={{ background: "none", border: 0, cursor: "pointer", padding: "0 2px", lineHeight: 1, verticalAlign: "middle", ...(big ? { fontSize: 24 } : { fontSize: 18, marginLeft: "auto" }), color: o ? "#f5b301" : "var(--mute)" }}>{o ? "★" : "☆"}</button>;
}
// <FavTab/> = 게시판 단계 탭 오른쪽 '☆ 관심 모집글 (개수)'. 누르면 찜한 글만 / 다시 누르면 전체
export function FavTab() {
  if (!S.user) return null;
  return <button data-a="fvOnly" aria-pressed={S.fvOnly} onClick={on} style={{ marginLeft: "auto", ...(S.fvOnly ? { color: "#f5b301", textDecoration: "underline", textUnderlineOffset: 6 } : {}) }}>{S.fvOnly ? "★" : "☆"} 관심 모집글 ({TM.filter(t => S.fav.has(t.id)).length})</button>;
}
// favOk(모집글) = 게시판에 보여도 되는지 (찜한 글만 보는 중이면 찜한 글만)
export const favOk = t => !S.fvOnly || S.fav.has(t.id);

export function fvAct(a, b) {
  switch (a) {
    // 찜 켜기/끄기: 화면을 먼저 바꾸고 서버에 저장. 실패하면 되돌림
    case "fvTog": {
      if (!S.user) { toast("로그인하면 관심 모집글을 모을 수 있어요."); return authM(); }
      const id = +b.dataset.id, o = !S.fav.has(id); o ? S.fav.add(id) : S.fav.delete(id); render();
      return api(`/api/posts/${id}/fav`, "POST", { on: o }).then(() => toast(o ? "관심 모집글에 담았어요. 게시판의 ☆ 관심 모집글에서 모아 볼 수 있어요." : "관심 모집글에서 뺐어요.")).catch(e => { o ? S.fav.delete(id) : S.fav.add(id); render(); toast(e.message); });
    }
    case "fvOnly": S.fvOnly = !S.fvOnly; return render();
  }
}
