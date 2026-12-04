// ===== 설정 =====
// .env 읽기 · 업로드 폴더 · 정책 값. 다른 파일보다 먼저 불러와야 .env 값이 적용됨 (server.js 맨 위)
const fs = require("fs");
const path = require("path");
const ROOT = path.join(__dirname, "..");

// .env 파일 읽기 (메일 계정 등. 없으면 그냥 넘어감 → 메일만 꺼짐). 예시와 설명은 lib/mail.js · docs/mail.md
try { process.loadEnvFile(path.join(ROOT, ".env")); } catch (e) { /* .env 없음 → 메일 꺼짐 */ }

// 팀채팅 첨부 파일 저장 폴더 (인터넷에 직접 공개되지 않고, /api/files/:id 로 팀원만 열 수 있음)
const UPLOAD_DIR = path.join(ROOT, "uploads");
fs.mkdirSync(UPLOAD_DIR, { recursive: true });
const MAX_UPLOAD_MB = 50;
// 올릴 수 있는 파일: 확장자로 형식을 정함 (브라우저가 보낸 형식은 믿지 않음)
const FILE_TYPES = { ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".pdf": "application/pdf", ".mp4": "video/mp4" };

// ===== 정책 값 (여기서 숫자만 바꾸면 됨) =====
const DORMANT_DAYS = 90;        // 마지막 로그인 후 이 기간이 지나면 휴면
const PURGE_DAYS = 30;          // 탈퇴 후 이 기간이 지나면 개인정보 파기(익명화)
const SUSPEND_DAYS = [1, 3, 7, 30]; // 관리자가 고를 수 있는 일시 정지 기간
const REPORT_REASONS = ["스팸·홍보", "욕설·비방", "허위 정보", "부적절한 내용", "기타"];

module.exports = { ROOT, UPLOAD_DIR, MAX_UPLOAD_MB, FILE_TYPES, DORMANT_DAYS, PURGE_DAYS, SUSPEND_DAYS, REPORT_REASONS };
