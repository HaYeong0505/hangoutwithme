// ===== DB 준비 (MariaDB / MySQL) =====
// XAMPP의 MySQL(MariaDB)을 켜 둔 상태에서 서버를 켜야 함
// 1) 접속 정보는 .env (없으면 기본값: 이 PC의 3306번, root / 비밀번호 없음, DB 이름 hangoutwithme)
// 2) init(): DB가 없으면 만들고 → schema/ 폴더의 .sql을 번호 순서대로 실행 (CREATE TABLE IF NOT EXISTS라서 몇 번 실행해도 됨)
//            → seed.js(공모전 전용 파일)에 적은 공모전 중 아직 안 넣은 것을 넣음
// 3) db.prepare(SQL).get(...) / .all(...) / .run(...) 로 씀 (SQLite 때와 같은 모양, 대신 앞에 await)
//    db.transaction(async () => { ... })() = 안의 저장을 "전부 성공 아니면 전부 취소"로 묶음
// 예전 SQLite 파일(data.db)의 내용을 옮기려면: node db/import-sqlite.js (docs/db-design.md)
const fs = require("fs");
const path = require("path");
const mysql = require("mysql2/promise");
const { AsyncLocalStorage } = require("async_hooks");
const { addContests } = require("./seed");

const CONFIG = {
  host: process.env.DB_HOST || "127.0.0.1",
  port: +process.env.DB_PORT || 3306,
  user: process.env.DB_USER || "root",
  password: process.env.DB_PASSWORD || "",
  database: process.env.DB_NAME || "hangoutwithme",
};
const SCHEMA_DIR = path.join(__dirname, "schema");

// 접속 묶음(pool): 접속을 몇 개 열어 두고 돌려 씀
const pool = mysql.createPool({
  ...CONFIG,
  charset: "utf8mb4",        // 이모지까지 저장
  decimalNumbers: true,      // AVG 같은 소수 결과를 글자가 아닌 숫자로
  connectionLimit: 10,
});

// 지금 transaction 안이면 그 접속(conn)을, 아니면 pool을 씀
const tx = new AsyncLocalStorage();
// undefined · NaN은 SQL에 못 넣으니 NULL로 (SQLite 때와 같게)
const clean = params => params.map(v => v === undefined || (typeof v === "number" && Number.isNaN(v)) ? null : v);
async function query(sql, params) {
  const [rows] = await (tx.getStore() || pool).query(sql, clean(params));
  return rows;
}

const db = {
  // prepare(SQL) → get 한 줄(없으면 undefined) · all 여러 줄 · run 넣기·고치기·지우기 {changes 바뀐 줄 수, lastInsertRowid 새 번호}
  prepare: sql => ({
    get: async (...p) => (await query(sql, p))[0],
    all: async (...p) => query(sql, p),
    run: async (...p) => { const r = await query(sql, p); return { changes: r.affectedRows, lastInsertRowid: r.insertId }; },
  }),
  // transaction(함수)() = 함수 안의 DB 작업을 한 접속에서 묶어 실행. 중간에 오류가 나면 전부 되돌림
  transaction: fn => async (...args) => {
    if (tx.getStore()) return fn(...args); // 이미 묶음 안이면 그대로
    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      const out = await tx.run(conn, () => fn(...args));
      await conn.commit();
      return out;
    } catch (e) { await conn.rollback(); throw e; }
    finally { conn.release(); }
  },
  pool,
};

// schemaStatements() = schema/ 안의 .sql을 순서대로 → 문장(;) 단위 목록
const schemaStatements = () => fs.readdirSync(SCHEMA_DIR).filter(f => f.endsWith(".sql")).sort()
  .map(f => fs.readFileSync(path.join(SCHEMA_DIR, f), "utf8")).join("\n")
  .split(/;\s*(?:\r?\n|$)/).map(s => s.replace(/^\s*--.*$/gm, "").trim()).filter(Boolean);

// createSchema() = DB가 없으면 만들고 표를 만듦 (이미 있으면 그대로)
async function createSchema() {
  const { database, ...login } = CONFIG;
  let c;
  try { c = await mysql.createConnection({ ...login, charset: "utf8mb4" }); }
  catch (e) {
    e.message = `MariaDB(MySQL)에 접속하지 못했어요 (${CONFIG.host}:${CONFIG.port}, 사용자 ${CONFIG.user}). XAMPP 제어판에서 MySQL을 Start 했는지 확인해 주세요. [${e.code || e.message}]`;
    throw e;
  }
  // utf8mb4_bin: 대소문자를 구분 (SQLite 때처럼 "Admin"과 "admin"을 다른 글자로 봄)
  await c.query(`CREATE DATABASE IF NOT EXISTS \`${database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_bin`);
  await c.end();
  for (const s of schemaStatements()) {
    try { await pool.query(s); }
    catch (e) {
      // 예전 DB에 같은 이메일을 쓰는 회원이 둘 이상이면 중복 금지를 걸 수 없음 → 무엇을 고칠지 알려 줌
      if (e.code === "ER_DUP_ENTRY" && e.message.includes("users_email")) e.message = `같은 이메일을 쓰는 회원이 둘 이상이에요. phpMyAdmin에서 ${database} DB의 users 표에서 겹치는 email을 고친 뒤 다시 켜 주세요. [${e.sqlMessage}]`;
      throw e;
    }
  }
}

// init() = 표 만들기 → seed.js의 새 공모전 넣기 (서버를 켤 때 한 번)
async function init() {
  await createSchema();
  await addContests(db);
}

module.exports = { db, init, createSchema, CONFIG };
