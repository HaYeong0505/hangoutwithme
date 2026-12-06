// ===== Docker용 DB 비밀번호를 .env에 만들어 넣기 (한 번만) =====
//   npm run docker:env
// - .env에 DOCKER_DB_ROOT_PASSWORD · DOCKER_DB_PASSWORD가 없으면 무작위로 만들어 붙임 (이미 있으면 그대로)
// - 비밀번호는 화면에 출력하지 않음. .env는 GitHub에 올라가지 않음
// - 이 PC에서 직접(XAMPP) 돌릴 때 쓰는 DB_PASSWORD 등과는 별개의 이름이라 서로 안 건드림
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const file = path.join(__dirname, "..", ".env");
let text = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "";
const has = k => new RegExp("^\\s*" + k + "\\s*=\\s*\\S", "m").test(text);
const added = [];
for (const k of ["DOCKER_DB_ROOT_PASSWORD", "DOCKER_DB_PASSWORD"]) {
  if (has(k)) continue;
  if (text && !text.endsWith("\n")) text += "\n";
  text += `${k}=${crypto.randomBytes(18).toString("hex")}\n`; // 36글자 (영문 · 숫자만이라 따옴표 걱정 없음)
  added.push(k);
}
if (added.length) fs.writeFileSync(file, text);
console.log(added.length
  ? `[docker:env] .env에 ${added.join(", ")} 를 만들어 넣었어요. (값은 출력하지 않아요)`
  : "[docker:env] .env에 이미 있어요. 아무것도 바꾸지 않았어요.");
console.log("다음: npm run docker:up");
