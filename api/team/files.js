// ===== API: 팀채팅 파일 올리기 · 열기 =====
const express = require("express");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { MAX_UPLOAD_MB, FILE_TYPES, teamFilePath } = require("../../lib/config");
const { findPost } = require("../../lib/posts");
const { fileKind } = require("../../lib/team-room");
const { now, str } = require("../../lib/util");
const { requireUser, isMember, requireMember } = require("../../middleware/auth");
const { rawFile, uploadError } = require("../../middleware/upload");
const { db } = require("../../db");
const router = express.Router();

// 파일 올리기: 본문에 파일 내용을 그대로 보내고, 파일 이름은 ?name=, 어디에 쓸 파일인지는 ?for=library(자료 라이브러리) | notice(공지 첨부)
//   자료 라이브러리 파일은 uploads/library, 공지 첨부는 uploads/notice 에 저장하고 files.folder에 적어 둠
router.post("/api/teams/:pid/upload", requireMember, rawFile(MAX_UPLOAD_MB), async (req, res) => {
  const name = str(req.query.name, 200), mime = FILE_TYPES[path.extname(name).toLowerCase()], folder = req.query.for;
  if (!["library", "notice"].includes(folder)) return res.status(400).json({ error: "어디에 올릴 파일인지 알 수 없어요." });
  if (!name || !mime) return res.status(400).json({ error: "pdf, jpg, png, mp4 파일만 올릴 수 있어요." });
  if (folder === "library" && mime === "video/mp4") return res.status(400).json({ error: "자료 라이브러리에는 jpg, png, pdf만 올릴 수 있어요." });
  if (!Buffer.isBuffer(req.body) || !req.body.length) return res.status(400).json({ error: "빈 파일은 올릴 수 없어요." });
  const id = crypto.randomBytes(16).toString("hex");
  fs.writeFileSync(teamFilePath({ id, folder }), req.body);
  (await db.prepare("INSERT INTO files (id,pid,folder,name,mime,created_at) VALUES (?,?,?,?,?,?)").run(id, req.team.id, folder, name, mime, now()));
  res.json({ fid: id, fn: name, fk: fileKind(mime) });
});
// 업로드 크기 초과 등 오류를 JSON으로 알려 줌
router.use("/api/teams/:pid/upload", uploadError("파일", MAX_UPLOAD_MB)); // 너무 크면 "파일은 50MB까지 올릴 수 있어요."
// 파일 열기/내려받기: 그 팀의 팀원만
router.get("/api/files/:fid", requireUser, async (req, res) => {
  const f = (await db.prepare("SELECT * FROM files WHERE id=?").get(String(req.params.fid))), p = f && (await findPost(f.pid));
  if (!f || !p || !(await isMember(p, req.user.id))) return res.status(404).json({ error: "파일을 찾을 수 없어요." });
  res.set({ "Content-Type": f.mime, "X-Content-Type-Options": "nosniff", "Cache-Control": "private, max-age=3600",
    "Content-Disposition": `${req.query.dl ? "attachment" : "inline"}; filename*=UTF-8''${encodeURIComponent(f.name)}` });
  fs.createReadStream(teamFilePath(f)).on("error", () => res.status(404).end()).pipe(res);
});

module.exports = router;
