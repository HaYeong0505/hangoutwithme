// ===== [미들웨어] 화면 파일 공개 =====
// 화면에 필요한 파일만 공개 (.env, server.js, lib/, api/, db/ 같은 파일이 인터넷에 노출되지 않도록)
// no-cache: 브라우저가 오래된 js를 쓰지 않고 항상 최신 파일을 확인
const express = require("express");
const path = require("path");
const ROOT = path.join(__dirname, "..");
const router = express.Router();

const noCache = { setHeaders: res => res.set("Cache-Control", "no-cache") };
router.use("/css", express.static(ROOT + "/css", noCache));
router.use("/js", express.static(ROOT + "/js", noCache));
router.get("/logo.png", (req, res) => res.sendFile(ROOT + "/logo.png"));
router.get("/", (req, res) => res.set("Cache-Control", "no-cache").sendFile(ROOT + "/index.html"));

module.exports = router;
