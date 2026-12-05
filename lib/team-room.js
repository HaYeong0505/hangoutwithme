// ===== 팀채팅 공통 =====
// 권한 확인(공지 · 자료) · 첨부 파일 종류 · 파일 지우기 · 이 팀 파일인지 (api/team/ 파일들이 같이 씀)
const fs = require("fs");
const path = require("path");
const { UPLOAD_DIR } = require("./config");
const { db } = require("../db");

const NEED_EDITOR = "팀장이나 수정 권한을 받은 팀원만 할 수 있어요.";
// 공지: 팀장은 모든 글, 권한을 받은 팀원은 자기 글만 수정·삭제
const canEditNotice = (req, n) => req.lead || (req.editor && n.uid === req.user.id);
// 자료: 팀장은 모든 자료, 팀원은 자기가 올린 자료만 삭제
const canDelLib = (req, x) => req.lead || x.uid === req.user.id;
const fileKind = mime => mime.startsWith("image/") ? "img" : mime === "application/pdf" ? "pdf" : mime === "video/mp4" ? "mp4" : "";
const removeFile = async fid => {
  if (!fid) return;
  (await db.prepare("DELETE FROM files WHERE id=?").run(fid));
  fs.rm(path.join(UPLOAD_DIR, fid), { force: true }, () => {});
};
// 이 팀에 올라온 파일인지 확인
const teamFile = async (pid, fid) => fid ? (await db.prepare("SELECT * FROM files WHERE id=? AND pid=?").get(String(fid), pid)) : null;

module.exports = { NEED_EDITOR, canEditNotice, canDelLib, fileKind, removeFile, teamFile };
