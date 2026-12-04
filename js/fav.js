// [찜] 관심 모집글 — 게시판 카드 · 모집글 상세의 ☆/★ 버튼 + 게시판 '⭐ 관심 모집글' 모아 보기 버튼
// 서버: GET /api/my/favs → [모집글 번호] · POST /api/posts/:id/fav {on: true/false}
//   찜 목록은 서버(bookmarks 표)에 저장 → 다른 컴퓨터에서 로그인해도 그대로. 모집글이 지워지면 찜도 같이 지워짐

let FAV=new Set(); // 내가 찜한 모집글 번호들
let FV_ONLY=false; // 게시판에서 찜한 글만 보는 중인지
// loadFav() = 서버에서 내 찜 목록 받기 (actions.js의 loadAll이 부름). 로그아웃이면 비움
function loadFav(){if(!S.user){FAV=new Set();FV_ONLY=false;return}api("/api/my/favs").then(l=>{FAV=new Set(l);render()}).catch(()=>{})}

// favBtn(모집글, 크게) = ☆/★ 버튼. 내가 만든 팀은 안 보임. 로그인 안 했으면 누를 때 로그인 창
//   크게(big) = 모집글 상세 제목 옆에 쓸 큰 별
function favBtn(t,big){if(t.mine)return "";const on=FAV.has(t.id);
return `<button class="fvb" data-a="fvTog" data-id="${t.id}" aria-pressed="${on}" title="${on?"관심 모집글에서 빼기":"관심 모집글에 담기"}" aria-label="${on?"관심 모집글에서 빼기":"관심 모집글에 담기"}" style="background:none;border:0;cursor:pointer;padding:0 2px;line-height:1;vertical-align:middle;${big?"font-size:24px":"font-size:18px;margin-left:auto"};color:${on?"#f5b301":"var(--mute)"}">${on?"★":"☆"}</button>`}

// favTab() = 게시판 단계 탭(전체 · 초보 · 중급 · 고급) 줄 오른쪽 '⭐ 관심 모집글 (개수)' 버튼. 누르면 찜한 글만 / 다시 누르면 전체
//   로그인 안 했으면 안 보임. 단계 탭 · 공모전 선택 · 검색과 같이 걸림
function favTab(){if(!S.user)return "";
return `<button data-a="fvOnly" aria-pressed="${FV_ONLY}" style="margin-left:auto;${FV_ONLY?"color:#f5b301;text-decoration:underline;text-underline-offset:6px":""}">${FV_ONLY?"★":"☆"} 관심 모집글 (${TM.filter(t=>FAV.has(t.id)).length})</button>`}
// favOk(모집글) = 게시판 목록에 보여도 되는지 (찜한 글만 보는 중이면 찜한 글만)
const favOk=t=>!FV_ONLY||FAV.has(t.id);

// fvAct(이름, 버튼) = 버튼 동작. actions.js의 act가 'fv'로 시작하는 이름을 여기로 넘김
function fvAct(a,b){
switch(a){
// 찜 켜기/끄기: 화면을 먼저 바꾸고(빠르게 보이게) 서버에 저장. 실패하면 되돌림
case"fvTog":{if(!S.user){toast("로그인하면 관심 모집글을 모을 수 있어요.");return authM()}
const id=+b.dataset.id,on=!FAV.has(id);on?FAV.add(id):FAV.delete(id);render();
return api(`/api/posts/${id}/fav`,"POST",{on}).then(()=>toast(on?"관심 모집글에 담았어요. 게시판의 ☆ 관심 모집글에서 모아 볼 수 있어요.":"관심 모집글에서 뺐어요.")).catch(e=>{on?FAV.delete(id):FAV.add(id);render();toast(e.message)})}
// 게시판: 찜한 글만 보기 켜기/끄기
case"fvOnly":FV_ONLY=!FV_ONLY;return render();
}}
