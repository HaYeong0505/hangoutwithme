// ===== 예전 SQLite 파일(data.db)의 내용을 MariaDB로 옮기기 (한 번만 쓰는 도구) =====
// 쓰는 법 (XAMPP에서 MySQL을 켠 뒤, 프로젝트 폴더에서):
//   node db/import-sqlite.js            → 이 폴더의 data.db를 옮김
//   node db/import-sqlite.js 파일경로    → 다른 SQLite 파일을 옮김
// - MariaDB 쪽 표가 비어 있을 때만 옮김 (이미 회원이 있으면 멈춤 → 두 번 실행해도 섞이지 않음)
// - 번호(id)도 그대로 옮겨서 모집글 · 팀채팅 · 업로드 파일 연결이 유지됨. uploads/ 폴더는 그대로 두면 됨
// - data.db는 건드리지 않음 (읽기만 함). 옮긴 뒤에도 백업으로 남겨 두기
// - 아주 예전 구조(posts에 mem 칸이 있는 data.db)는 못 옮김 → 예전 버전 서버로 한 번 켜서 새 구조로 바꾼 뒤 옮기기
const path = require("path");
try { process.loadEnvFile(path.join(__dirname, "..", ".env")); } catch (e) { /* .env 없음 → 기본 접속 정보 */ }
const Database = require("better-sqlite3");
const { db, createSchema, CONFIG } = require("./index");

// 옮길 표 (MariaDB 표 이름과 같음)
const TABLES = ["users", "profiles", "sessions", "app_settings", "notis", "contests", "contest_reqs",
  "posts", "post_roles", "team_members", "member_roles", "apps", "invites", "reviews", "bookmarks",
  "files", "team_nt", "team_msgs", "team_msg_ck", "team_lib", "team_vt", "team_vt_pick", "team_ev", "team_av", "team_chat_block", "team_read",
  "reports", "notices", "notice_reads"];

async function main() {
  const file = path.resolve(process.argv[2] || path.join(__dirname, "..", "data.db"));
  const src = new Database(file, { readonly: true, fileMustExist: true });
  const has = t => !!src.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(t);
  if (has("posts") && src.prepare("PRAGMA table_info(posts)").all().some(c => c.name === "mem"))
    throw new Error("아주 예전 구조의 data.db예요. 예전 버전 서버로 한 번 켜서 새 구조로 바꾼 뒤 다시 실행해 주세요.");

  await createSchema();
  const conn = await db.pool.getConnection();
  try {
    const [[{ n }]] = await conn.query("SELECT COUNT(*) n FROM users");
    if (n) throw new Error(`MariaDB의 ${CONFIG.database}에 이미 회원이 ${n}명 있어요. 섞이지 않게 멈췄어요. 처음부터 옮기려면 phpMyAdmin에서 ${CONFIG.database} DB를 지운 뒤 다시 실행해 주세요.`);
    await conn.query("SET FOREIGN_KEY_CHECKS=0"); // 표 순서와 상관없이 넣으려고 잠깐 끔 (끝나고 다시 켜고 검사함)
    await conn.beginTransaction();
    const report = [];
    for (const t of TABLES) {
      if (!has(t)) { report.push(`${t}: (data.db에 없음)`); continue; }
      const [cols] = await conn.query("SELECT COLUMN_NAME c FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=? AND TABLE_NAME=? AND EXTRA NOT LIKE '%GENERATED%'", [CONFIG.database, t]);
      const target = new Set(cols.map(x => x.c));
      const rows = src.prepare(`SELECT * FROM ${t}`).all();
      const use = rows.length ? Object.keys(rows[0]).filter(k => target.has(k)) : [];
      for (let i = 0; i < rows.length; i += 200) { // 200줄씩 한 번에
        const part = rows.slice(i, i + 200);
        await conn.query(`INSERT INTO \`${t}\` (${use.map(c => "`" + c + "`").join(",")}) VALUES ?`, [part.map(r => use.map(c => r[c]))]);
      }
      report.push(`${t}: ${rows.length}줄`);
    }
    await conn.commit();
    await conn.query("SET FOREIGN_KEY_CHECKS=1");
    // 다시 세어서 맞는지 확인
    const diff = [];
    for (const t of TABLES) if (has(t)) {
      const a = src.prepare(`SELECT COUNT(*) n FROM ${t}`).get().n, [[b]] = await conn.query(`SELECT COUNT(*) n FROM \`${t}\``);
      if (a !== b.n) diff.push(`${t}: data.db ${a} / MariaDB ${b.n}`);
    }
    console.log("[옮기기] " + file + " → MariaDB " + CONFIG.database);
    console.log(report.map(r => "  · " + r).join("\n"));
    if (diff.length) throw new Error("줄 수가 달라요: " + diff.join(", "));
    console.log("[옮기기] 완료. 줄 수가 모두 같아요. 이제 node server.js 로 서버를 켜면 돼요.");
  } catch (e) {
    await conn.rollback().catch(() => {});
    throw e;
  } finally {
    await conn.query("SET FOREIGN_KEY_CHECKS=1").catch(() => {});
    conn.release(); src.close(); await db.pool.end();
  }
}

main().catch(e => { console.error("[옮기기] 실패:", e.message); process.exit(1); });
