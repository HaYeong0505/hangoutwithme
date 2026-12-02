// 빈 DB로 처음 켤 때 넣는 기본 공모전 4개 (예전 화면 data.js에 있던 것, 번호 1~4 그대로)
// 모집글은 등록된 공모전으로만 쓸 수 있어서, 공모전이 하나도 없으면 글을 못 씀 → 기본으로 넣어 둠 (관리자가 지워도 됨)
const DEFAULT_CONTESTS = [
  [1, "MTN 중소기업 광고 공모전", "MTN", "2026-11-03", "2026-12-04", "중소기업 제품·서비스를 알리는 광고 아이디어와 15초 영상 시안을 공모합니다.", "대학생·대학원생 (팀 최대 4명)", "대상 300만원 · 최우수상 150만원 · 우수상 50만원", "광고 기획서(PDF 10장 이내) + 15초 영상 시안", "https://example.com/mtn", ["기획", "카피", "디자인", "영상"]],
  [2, "서울 영상 공모전 밤로그", "서울시", "2026-10-27", "2026-11-27", "서울의 밤 풍경을 담은 1분 이내 숏폼 영상을 모집합니다.", "서울 소재 대학 재학생·휴학생 누구나", "대상 200만원 · 입선 10팀 각 20만원", "세로형 숏폼 영상(1분 이내, mp4)", "https://example.com/nightlog", ["기획", "영상"]],
  [3, "AI 융합교육 플랫폼 챌린지", "교육부", "2026-11-10", "2026-12-18", "교육용 AI 서비스를 직접 구현해 발표하는 개발 공모전입니다.", "전국 대학생 (2~5인 팀)", "장관상 500만원 · 우수상 200만원 · 장려상 100만원", "동작하는 서비스 데모 + 발표 자료 + GitHub 저장소", "https://example.com/ai-edu", ["기획", "프론트", "백엔드"]],
  [4, "연구재단 50주년 엠블럼 디자인", "한국연구재단", "2026-11-01", "2026-12-02", "재단 50주년을 기념하는 엠블럼 디자인을 공모합니다.", "제한 없음 (개인·팀 모두 가능)", "최우수 1점 300만원 · 우수 2점 각 100만원", "엠블럼 원본(AI) + 설명서(A4 1장)", "https://example.com/emblem", ["디자인"]],
];

// seedContests(db) = 공모전이 하나도 없을 때만 기본 공모전을 넣음
function seedContests(db) {
  if (db.prepare("SELECT COUNT(*) n FROM contests").get().n) return;
  const t = new Date().toISOString();
  const ins = db.prepare("INSERT INTO contests (id,t,h,p,d,info,who,prize,sub,url,roles,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)");
  for (const c of DEFAULT_CONTESTS) ins.run(...c.slice(0, 10), JSON.stringify(c[10]), t, t);
}

module.exports = { seedContests };
