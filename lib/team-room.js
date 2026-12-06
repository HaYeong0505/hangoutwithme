// ===== 팀채팅 공통 =====
// 권한 확인(공지 · 자료) · 첨부 파일 종류 · 파일 지우기 · 이 팀 파일인지 (api/team/ 파일들이 같이 씀)
const fs = require("fs");
const { teamFilePath } = require("./config");
const { db } = require("../db");

const NEED_EDITOR = "팀장이나 수정 권한을 받은 팀원만 할 수 있어요.";
// 공지: 팀장은 모든 글, 권한을 받은 팀원은 자기 글만 수정·삭제
const canEditNotice = (req, n) => req.lead || (req.editor && n.uid === req.user.id);
// 자료: 팀장은 모든 자료, 팀원은 자기가 올린 자료만 삭제
const canDelLib = (req, x) => req.lead || x.uid === req.user.id;
const fileKind = mime => mime.startsWith("image/") ? "img" : mime === "application/pdf" ? "pdf" : mime === "video/mp4" ? "mp4" : "";
const removeFile = async fid => {
  const f = fid && (await db.prepare("SELECT id, folder FROM files WHERE id=?").get(fid));
  if (!f) return;
  (await db.prepare("DELETE FROM files WHERE id=?").run(f.id));
  fs.rm(teamFilePath(f), { force: true }, () => {});
};
// teamFile(팀, 파일, 폴더) = 이 팀에 그 용도(library 자료 · notice 공지)로 올라온 파일인지 확인
const teamFile = async (pid, fid, folder) => fid ? (await db.prepare("SELECT * FROM files WHERE id=? AND pid=? AND folder=?").get(String(fid), pid, folder)) : null;

module.exports = { NEED_EDITOR, canEditNotice, canDelLib, fileKind, removeFile, teamFile };
