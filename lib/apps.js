// ===== 지원서 (apps 표) =====
// 지원서 찾기 · 상태별 개수
const { db } = require("../db");

const findApp = async id => (await db.prepare("SELECT a.*, u.name uname FROM apps a JOIN users u ON u.id=a.uid WHERE a.id=?").get(id)); // uname = 지원자 이름
// appCounts(모집글 번호) = 그 글의 지원 상태별 개수 (대기 몇 명, 참여 몇 명 …)
const appCounts = async pid => {
  const c = { w: 0, p: 0, r: 0, a: 0, rc: 0, x: 0 };
  for (const r of (await db.prepare("SELECT st, COUNT(*) n FROM apps WHERE pid=? GROUP BY st").all(pid))) c[r.st] = r.n;
  return c;
};

module.exports = { findApp, appCounts };
