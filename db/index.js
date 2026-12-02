// ===== DB 준비 =====
// 1) data.db가 예전 구조(posts.mem 칸이 있음)면 → 백업을 만들고 새 구조로 옮김 (migrate.js)
// 2) data.db를 열고 외래 키 검사를 켬
// 3) schema/ 폴더의 .sql 파일을 번호 순서대로 실행 (CREATE ... IF NOT EXISTS 라서 몇 번 실행해도 됨)
// 4) seed.js(공모전 전용 파일)에 적은 공모전 중 아직 안 넣은 것을 넣음
//
// 다른 DB 파일로 켜고 싶으면 환경변수 DB_FILE (예: 테스트용). 없으면 server.js 옆의 data.db
const Database = require("better-sqlite3");
const fs = require("fs");
const path = require("path");
const { addContests } = require("./seed");

const DB_FILE = process.env.DB_FILE ? path.resolve(process.env.DB_FILE) : path.join(__dirname, "..", "data.db");
const SCHEMA_DIR = path.join(__dirname, "schema");

// schemaSql() = schema/ 안의 01_….sql ~ 05_….sql 을 순서대로 이어 붙인 글자
const schemaSql = () => fs.readdirSync(SCHEMA_DIR).filter(f => f.endsWith(".sql")).sort()
  .map(f => fs.readFileSync(path.join(SCHEMA_DIR, f), "utf8")).join("\n");

// isOldFormat(파일) = 예전 구조의 DB인지 (모집글 표에 팀원 목록 칸 mem이 있으면 예전 구조)
function isOldFormat(file) {
  if (!fs.existsSync(file)) return false;
  const d = new Database(file, { readonly: true });
  try { return d.prepare("PRAGMA table_info(posts)").all().some(c => c.name === "mem"); } finally { d.close(); }
}

if (isOldFormat(DB_FILE)) require("./migrate").migrate(DB_FILE, schemaSql());

const db = new Database(DB_FILE);
db.pragma("foreign_keys = ON"); // 없는 회원 · 모집글을 가리키는 기록을 막음 (SQLite는 연결마다 켜야 함)
db.exec(schemaSql());
addContests(db);

module.exports = { db, DB_FILE };
