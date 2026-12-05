// ===== API: 마이페이지 대시보드 =====
const express = require("express");
const { POST_SQL } = require("../lib/posts");
const { now, daysLater, ymd } = require("../lib/util");
const { requireUser } = require("../middleware/auth");
const { db } = require("../db");
const router = express.Router();

// ===== [대시보드] 마이페이지 대시보드 데이터 =====
// roles 내가 팀원이었던(진행 중 + 완료) 팀에서 맡은 직무별 팀 수 · apps 지원 결과 · upcoming 앞으로 14일 동안의 할 일·일정·공모전 마감
router.get("/api/me/dashboard", requireUser, async (req, res) => {
  const me = req.user.id, today = ymd(now()), until = ymd(daysLater(14));
  const mine = (await db.prepare(`${POST_SQL} WHERE EXISTS (SELECT 1 FROM team_members m WHERE m.pid=p.id AND m.uid=?)`).all(me));
  // 모집 직무로 맡은 직무만 셈 (member_roles 표. 팀장은 직무가 없어서 자동으로 빠짐). 한 팀에서 직무 2개면 둘 다 1씩
  const roles = {};
  for (const r of (await db.prepare("SELECT r.role FROM member_roles r JOIN team_members m ON m.id=r.mid WHERE m.uid=?").all(me))) roles[r.role] = (roles[r.role] || 0) + 1;
  const ap = (await db.prepare("SELECT st, via FROM apps WHERE uid=?").all(me)), sent = ap.filter(a => a.via !== "invite");
  const apps = { total: sent.length, wait: 0, acc: 0, rej: 0, cancel: 0, invited: ap.length - sent.length };
  for (const a of sent) {
    if (a.st === "w") apps.wait++;
    else if (["p", "a", "k"].includes(a.st)) apps.acc++;
    else if (["r", "rc"].includes(a.st)) apps.rej++;
    else apps.cancel++;
  }
  apps.rate = apps.acc + apps.rej ? Math.round(apps.acc / (apps.acc + apps.rej) * 100) : null; // 결과가 나온 지원 중 합격 비율 (없으면 null)
  const upcoming = [];
  for (const p of mine.filter(p => !p.done_at)) {
    for (const e of (await db.prepare("SELECT * FROM team_ev WHERE pid=? AND d>=? AND d<=? AND NOT (todo=1 AND done=1)").all(p.id, today, until)))
      upcoming.push({ d: e.d, t: e.title, team: p.name, pid: p.id, k: e.todo ? "todo" : "ev" });
    if (p.cdeadline >= today && p.cdeadline <= until) upcoming.push({ d: p.cdeadline, t: p.ctitle + " 마감", team: p.name, pid: p.id, cid: p.contest_id, k: "deadline" });
  }
  upcoming.sort((a, b) => a.d < b.d ? -1 : a.d > b.d ? 1 : 0);
  res.json({ roles: Object.entries(roles).map(([r, n]) => ({ r, n })).sort((a, b) => b.n - a.n),
    teams: mine.length, done: mine.filter(p => p.done_at).length, apps, upcoming: upcoming.slice(0, 12), today });
});

module.exports = router;
