// 공통 도우미 함수: DOM 선택, HTML 이스케이프, 날짜 계산, 토스트, 파일 형식 검사

// $("#아이디") = 화면에서 그 요소 찾기
// E(글자) = 사용자가 쓴 글자를 화면에 안전하게 넣기 (<, > 같은 기호를 바꿔서 HTML로 실행되지 않게 막음)
const $=s=>document.querySelector(s),E=s=>String(s).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
// dn(날짜) = 오늘(data.js의 T)부터 며칠 남았는지 (지났으면 음수)
// dd(날짜) = "D-3" / "D-day" / "마감" 글자,  md(날짜) = "2026-12-04" → "12/04"
const dn=d=>Math.round((new Date(d)-T)/864e5),dd=d=>{const n=dn(d);return n<0?"마감":n?"D-"+n:"D-day"},md=d=>d.slice(5).replace("-","/");
// rl(["기획","디자인"]) = 직무 태그 여러 개를 만듦
const rl=a=>a.map(r=>`<span class="rl">${E(r)}</span>`).join("");
// toast("메시지") = 화면 아래에 알림을 2.2초 동안 띄움
const toast=m=>{const t=$("#toast");t.textContent=m;t.classList.add("on");clearTimeout(toast.x);toast.x=setTimeout(()=>t.classList.remove("on"),2200)};
const ymd=x=>`${x.getFullYear()}-${String(x.getMonth()+1).padStart(2,"0")}-${String(x.getDate()).padStart(2,"0")}`; // 날짜 → "2026-11-26"
// okPdf(파일) / okImg(파일) = 고른 파일이 PDF인지 / jpg·png 이미지인지 검사
const okPdf=f=>f.type==="application/pdf"||/\.pdf$/i.test(f.name);
const okImg=f=>/^image\/(jpeg|png)$/.test(f.type)||/\.(jpe?g|png)$/i.test(f.name);
