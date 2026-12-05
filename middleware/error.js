// ===== [미들웨어] 오류 처리 =====
// API 안에서 처리하지 못한 오류가 나면 마지막에 여기로 옴 (server.js 맨 끝에 붙임)
// - 같은 요청이 거의 동시에 두 번 와서 DB의 중복 금지(UNIQUE)에 걸리면 → 409 + 안내 (예: 버튼을 빠르게 두 번 누름)
// - 그 밖의 오류 → 500 + 짧은 안내. 자세한 내용(SQL · 파일 경로)은 화면에 보내지 않고 서버 창에만 남김
// eslint-disable-next-line no-unused-vars
const errorHandler = (err, req, res, next) => {
  if (res.headersSent) return; // 이미 답을 보낸 뒤에 난 오류는 서버 창 기록만
  // 거의 동시에 같은 이메일로 가입(또는 이메일 변경): 먼저 한 조회는 둘 다 통과해도 DB의 UNIQUE(users_email)가 하나를 막음
  if (err && err.code === "ER_DUP_ENTRY" && String(err.message).includes("users_email")) return res.status(409).json({ error: "이미 가입된 이메일이에요." });
  if (err && err.code === "ER_DUP_ENTRY") return res.status(409).json({ error: "이미 처리된 요청이에요. 화면을 새로고침해 주세요." });
  console.error(`[오류] ${req.method} ${req.originalUrl}:`, err && err.message);
  res.status(500).json({ error: "서버에서 문제가 생겼어요. 잠시 뒤에 다시 해 주세요." });
};

module.exports = { errorHandler };
