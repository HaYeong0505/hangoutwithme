// ===== [미들웨어] 화면 파일 공개 =====
// 화면은 React(client/src)로 만들고, Vite가 묶은 결과(client/dist)만 공개 (.env, server.js, lib/, api/, db/ 같은 파일이 인터넷에 노출되지 않도록)
//   client/dist/index.html   → 주소 "/" (no-cache: 항상 최신 화면을 확인)
//   client/dist/assets/*     → 묶은 js · css. 파일 이름에 내용의 지문(해시)이 붙어 있어서, 내용이 바뀌면 이름도 바뀜 → 오래 캐시해도 됨
// client/dist가 없으면 "npm run build를 먼저" 안내 (npm start가 build를 먼저 실행함)
const express = require("express");
const fs = require("fs");
const path = require("path");
const ROOT = path.join(__dirname, "..");
const DIST = path.join(ROOT, "client", "dist");
const router = express.Router();

router.use("/assets", express.static(path.join(DIST, "assets"), { immutable: true, maxAge: "1y" }));
router.get("/logo.png", (req, res) => res.sendFile(path.join(ROOT, "logo.png")));
router.get("/", (req, res) => {
  const index = path.join(DIST, "index.html");
  if (!fs.existsSync(index)) return res.status(503).type("text/plain; charset=utf-8").send("화면 파일(client/dist)이 없어요. 프로젝트 폴더에서 npm run build 를 먼저 실행해 주세요.");
  res.set("Cache-Control", "no-cache").sendFile(index);
});

module.exports = router;
