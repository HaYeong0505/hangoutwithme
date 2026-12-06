// ===== 공모전 시드 데이터 넣기 (필요할 때 직접 실행하는 스크립트) =====
// 서버(server.js)는 공모전을 넣지 않음. 새 DB를 쓸 때 한 번, 그리고 db/seed.js의 CONTESTS 목록에 공모전을 더 적었을 때:
//   npm run seed:contests                      (이 PC에서 바로)
//   npm run docker:seed                        (Docker로 돌리는 중일 때)
// - db/seed.js의 CONTESTS 중 아직 안 넣은 것만 넣음 (이미 넣은 이름은 app_settings의 seed_contests에 기억 →
//   관리자 화면에서 지우거나 고쳐도 되살아나지 않음. 여러 번 실행해도 안전)
// - 잘못 적은 항목은 이유를 알려 주고 건너뜀
const path = require("path");
try { process.loadEnvFile(path.join(__dirname, "..", ".env")); } catch (e) { /* .env 없음 → 환경변수만 */ }
const { db, createSchema, CONFIG } = require("./index");
const { addContests, CONTESTS } = require("./seed");

async function main() {
  await createSchema(); // 표가 없으면 만듦 (이미 있으면 그대로)
  const before = (await db.prepare("SELECT COUNT(*) n FROM contests").get()).n;
  await addContests(db);
  const after = (await db.prepare("SELECT COUNT(*) n FROM contests").get()).n;
  console.log(`[공모전] ${CONFIG.database}: 목록 ${CONTESTS.length}개 중 ${after - before}개를 새로 넣었어요. (지금 공모전 ${after}개)`);
}

main().catch(e => { console.error("[공모전] 실패:", e.message); process.exitCode = 1; }).finally(() => db.pool.end());
