// ===== 도우미 함수 =====
// 시각 · 날짜 글자 만들기, 입력값 정리 (DB를 쓰지 않는 작은 함수들)


// now() = 지금 시각, daysAgo(n) = n일 전, daysLater(n) = n일 뒤 (모두 "2026-11-26T..." 형식 글자)
const now = () => new Date().toISOString();
const daysAgo = n => new Date(Date.now() - n * 864e5).toISOString();
const daysLater = n => new Date(Date.now() + n * 864e5).toISOString();

// fmt(시각) = 한국 시간 글자로 바꾸기
const fmt = iso => iso ? new Date(iso).toLocaleString("ko-KR", { timeZone: "Asia/Seoul" }) : "";

// ymd(시각) = 한국 날짜 "2026-12-01"
const ymd = iso => new Date(iso).toLocaleDateString("sv-SE", { timeZone: "Asia/Seoul" });

// str(값, 최대 길이) = 글자로 바꾸고 앞뒤 공백 빼고 길이 자르기 / isDate = "2026-11-26" 형식인지 / isUrl = http(s)로 시작하는지
const str = (v, max) => String(v == null ? "" : v).trim().slice(0, max);
const isDate = d => /^\d{4}-\d{2}-\d{2}$/.test(String(d));
const isUrl = u => /^https?:\/\//i.test(String(u));

// 글자 목록 정리: 앞뒤 공백 빼고, 빈 칸 빼고, 길이·개수 제한
const textList = (v, len = 100, max = 30) =>
  (Array.isArray(v) ? v : []).map(x => String(x ?? "").trim().slice(0, len)).filter(Boolean).slice(0, max);

const arr = s => { try { const v = JSON.parse(s || "[]"); return Array.isArray(v) ? v : []; } catch { return []; } };

module.exports = { now, daysAgo, daysLater, fmt, ymd, str, isDate, isUrl, textList, arr };
