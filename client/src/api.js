// [서버 요청] fetch로 /api/... 를 부르고, 받은 데이터를 저장소(store.js)에 넣은 뒤 화면을 다시 그림 (예전 js/actions.js 윗부분)
import { S, TM, R, EMPTY_ROOM, cidOf, closeM, toast, render, softRender, route } from "./store";
import { chatTime, dayLabel } from "./util";
import { mpLoadProf, mpLoadRv } from "./pages/MyPage";
import { loadAnn, loadNoti } from "./features/notice";
import { loadInv } from "./features/invite";
import { loadDash } from "./features/dashboard";
import { loadFav } from "./features/fav";
import { loadC } from "./features/contestManage";

// api(주소, 방식, 보낼 것) = 서버에 요청. 실패하면 서버가 보낸 error 글로 예외를 던짐
export const api = (url, method = "GET", body) => fetch(url, { method, headers: body ? { "Content-Type": "application/json" } : {}, body: body ? JSON.stringify(body) : undefined })
  .catch(() => { throw new Error("서버에 연결할 수 없어요. node server.js로 서버를 켜고 http://localhost:3000 으로 접속해 주세요."); })
  .then(async r => {
    const j = await r.json().catch(() => ({}));
    if (j.code === "inactive" && S.user) { S.user = null; location.hash = "home"; render(); } // 이용 중 정지·차단되면 로그아웃
    if (!r.ok) { const err = new Error(j.error || "요청에 실패했어요. 서버가 켜져 있는지 확인해 주세요."); err.status = r.status; throw err; }
    return j;
  });

// 파일 올리기 (팀채팅 공지 첨부 · 자료 · 프로필 사진). 파일 내용을 그대로 보냄
export const upRaw = (url, f, failMsg) => fetch(url, { method: "POST", headers: { "Content-Type": "application/octet-stream" }, body: f })
  .catch(() => { throw new Error("서버에 연결할 수 없어요."); })
  .then(async r => { const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || failMsg); return j; });
// upFile(팀, 파일, 용도) = 팀채팅 파일 올리기. 용도: "library" 자료 라이브러리 · "notice" 공지 첨부 (서버가 폴더를 나눠 저장)
export const upFile = (pid, f, use) => upRaw(`/api/teams/${pid}/upload?for=${use}&name=${encodeURIComponent(f.name)}`, f, "파일을 올리지 못했어요.");

// clearUserCache() = 로그인·로그아웃할 때 앞 사람의 데이터를 지움
export function clearUserCache() { for (const k in R) delete R[k]; S.ivt = {}; S.upg = {}; S.inv = []; S.dash = null; }

// loadAll() = 모집글 · 내 지원 · 받은 신청서 + 마이페이지 · 공지·알림 · 초대 · 대시보드 · 찜을 서버에서 다시 받음
export function loadAll() {
  mpLoadProf(); mpLoadRv(); loadAnn(); loadNoti(); loadInv(); loadDash(); loadFav();
  return Promise.all([api("/api/posts"), S.user ? api("/api/my/apps") : [], S.user ? api("/api/my/recv") : [], loadC()]) // loadC = 공모전 목록(cid 연결 전에)
    .then(([ps, ap, rv]) => {
      TM.splice(0, TM.length, ...ps); TM.forEach(t => { t.cid = cidOf(t); });
      // 서버 상태 p(합격)·r(불합격)는 화면에서 '결과 확인 요망(c)'
      S.apps = ap.filter(a => TM.some(t => t.id === a.tid)).map(a => a.st === "p" || a.st === "r" ? { ...a, st: "c", res: a.st === "p" ? "합" : "불" } : a);
      S.recv = rv.map(r => ({ aff: "", car: [], aw: [], pf: [], rt: 0, ...r }));
      render();
    })
    .catch(e => toast(e.message));
}

// ---- 팀채팅 방 ----
// room(팀 번호) = 그 방 내용 (아직 안 불러왔으면 빈 방을 주고 불러오기 시작)
export const room = t => { if (!R[t] && S.user) loadRoom(t); return R[t] || EMPTY_ROOM; };
const roomP = {}; // 지금 불러오는 중인 방 (같은 방을 동시에 두 번 부르지 않게)
// loadRoom(팀 번호, soft) = 서버에서 방 내용을 받아 R에 넣고 다시 그림. soft면 입력 중인 글자를 지킴
export function loadRoom(pid, soft) {
  if (roomP[pid]) return roomP[pid].then(() => loadRoom(pid, soft));
  const [h] = route();
  roomP[pid] = api(`/api/teams/${pid}${h === "team" && S.tt === "chat" && pid === S.tid && document.visibilityState === "visible" ? "?seen=1" : ""}`) // 채팅 탭을 보고 있으면 읽음
    .then(d => {
      const s = JSON.stringify(d); if (R[pid] && R[pid]._s === s) return; // 바뀐 게 없으면 그대로
      d._s = s; d.msgs.forEach(m => m.h = chatTime(m.at));
      d.nt.forEach(n => { n.d = dayLabel(n.at); n.f = n.fid ? "/api/files/" + n.fid : ""; }); d.lib.forEach(x => { x.f = x.fid ? "/api/files/" + x.fid : ""; });
      R[pid] = d; if (["team", "mypage"].includes(route()[0])) soft ? softRender() : render();
    })
    .catch(e => {
      if (e.status === 403) { R[pid] = { ...EMPTY_ROOM, loading: 0, err: e.message }; loadAll(); return; } // 팀에서 내보내졌으면 목록을 다시
      if (!R[pid]) R[pid] = { ...EMPTY_ROOM, loading: 0, err: e.message };
    })
    .finally(() => { delete roomP[pid]; });
  return roomP[pid];
}

// send(버튼, 주소, 방식, 보낼 것, 성공 메시지, 성공하면) = 요청 → 창 닫기 + 메시지 + 전체 다시 불러오기. 실패하면 버튼 다시 켜기
export const send = (b, url, method, body, msg, after) => {
  if (b) b.disabled = true;
  return api(url, method, body).then(j => { closeM(); if (msg) toast(msg); if (after) after(j); return loadAll(); }).catch(e => { if (b) b.disabled = false; toast(e.message); });
};
// tsend = 팀채팅용 send (성공하면 그 방만 다시 불러옴)
export const tsend = (b, p, method, body, msg) => {
  const pid = S.tid; if (b) b.disabled = true;
  return api(`/api/teams/${pid}${p}`, method, body).then(() => { closeM(); if (msg) toast(msg); return loadRoom(pid); }).catch(e => { if (b) b.disabled = false; toast(e.message); });
};
