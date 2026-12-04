// ===== [미들웨어] 파일 올리기 =====
// 프로필 사진(api/profile.js) · 팀채팅 파일(api/teams.js)이 같이 씀
// rawFile(MB) = 화면이 본문에 그대로 보낸 파일 내용을 req.body(Buffer)로 받음. MB를 넘으면 오류
// uploadError(이름, MB) = 위에서 난 오류(너무 큼 등)를 화면 토스트용 JSON으로 알려 주는 오류 처리 미들웨어
const express = require("express");

const rawFile = mb => express.raw({ type: () => true, limit: mb + "mb" });
const uploadError = (what, mb) => (err, req, res, next) =>
  res.status(err.type === "entity.too.large" ? 413 : 400).json({ error: err.type === "entity.too.large" ? `${what}은 ${mb}MB까지 올릴 수 있어요.` : `${what}을 올리지 못했어요.` });

module.exports = { rawFile, uploadError };
