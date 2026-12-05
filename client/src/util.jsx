// 공통 도우미: 입력 칸 찾기, 날짜 계산, 작은 표시 조각 (예전 js/util.js)
// React는 글자를 화면에 넣을 때 자동으로 안전하게 바꿔 주므로 예전의 E()(HTML 이스케이프)는 필요 없음
import { T } from "./store";

// $("#아이디") = 화면에서 그 요소 찾기 (입력 칸의 값을 읽을 때)
export const $ = s => document.querySelector(s);
// dn(날짜) = 오늘부터 며칠 남았는지 · dd = "D-3"/"D-day"/"마감" · md = "2026-12-04" → "12/04"
export const dn = d => Math.round((new Date(d) - T) / 864e5);
export const dd = d => { const n = dn(d); return n < 0 ? "마감" : n ? "D-" + n : "D-day"; };
export const md = d => d.slice(5).replace("-", "/");
// dot("2026-12-04") = "2026.12.04" (없으면 "-")
export const dot = d => d ? d.replace(/-/g, ".") : "-";
export const ymd = x => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
// fd = 날짜·시각 짧게 · ago = "3분 전" 같은 지난 시간
export const fd = s => s ? new Date(s).toLocaleString("ko-KR", { dateStyle: "short", timeStyle: "short" }) : "-";
export const ago = s => { const m = Math.floor((Date.now() - new Date(s)) / 6e4); return m < 1 ? "방금" : m < 60 ? m + "분 전" : m < 1440 ? Math.floor(m / 60) + "시간 전" : m < 10080 ? Math.floor(m / 1440) + "일 전" : ymd(new Date(s)); };
// okPdf(파일) / okImg(파일) = PDF인지 / jpg·png 이미지인지
export const okPdf = f => f.type === "application/pdf" || /\.pdf$/i.test(f.name);
export const okImg = f => /^image\/(jpeg|png)$/.test(f.type) || /\.(jpe?g|png)$/i.test(f.name);
// 채팅 시각: dayLabel = "11/26" · chatTime = 오늘이면 시간만, 아니면 날짜 + 시간
export const dayLabel = at => { const x = new Date(at); return `${x.getMonth() + 1}/${x.getDate()}`; };
export const chatTime = at => { const x = new Date(at), t = x.toLocaleTimeString("ko-KR", { hour: "numeric", minute: "2-digit" }); return x.toDateString() === new Date().toDateString() ? t : dayLabel(at) + " " + t; };

// <Rl list={["기획","디자인"]}/> = 직무 태그 여러 개
export const Rl = ({ list }) => list.map((r, i) => <span key={i} className="rl">{r}</span>);
// <Badge t="접수" c="색"/> = 색 있는 상태 표시
export const Badge = ({ t, c }) => <span className="st" style={{ background: c }}>{t}</span>;
// <Empty>없음</Empty> 목록이 비었을 때 / List = 목록이 비었으면 '없음'
export const List = ({ a, f }) => a.length ? a.map(f) : <p className="empty" style={{ padding: "4px 0" }}>없음</p>;
