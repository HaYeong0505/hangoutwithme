// ===== [미들웨어] 로그인 · 권한 확인 =====
// API 주소 뒤에 붙여서 쓰는 문지기. 통과하면 next()로 다음(API 본문)으로 넘기고, 아니면 여기서 막음
// requireUser 로그인한 사람만 · requireAdmin 관리자만 · requireMember 그 팀 팀원만
// 예: router.post("/api/posts", requireUser, (req, res) => { ... })
const { findPost } = require("../lib/posts");
const { inTeam } = require("../lib/team");
const { findUser } = require("../lib/users");
const { db } = require("../db");

// ===== 이 PC에서 직접 접속했는지 확인 =====
// 터널(cloudflared)도 내 PC의 localhost로 요청을 넘겨주기 때문에 IP만으로는 구분이 안 됨.
// 그래서 ① 접속 IP가 내 PC이고 ② 주소창 주소(Host)가 localhost이며 ③ 프록시가 붙이는 헤더가 없을 때만 '로컬'로 봄.
// (터널로 들어온 요청은 Host가 xxx.trycloudflare.com이고 CF-Connecting-IP 헤더가 붙음)
const LOOPBACK_IPS = ["127.0.0.1", "::1", "::ffff:127.0.0.1"], LOCAL_HOSTS = ["localhost", "127.0.0.1", "::1"];
const isLocal = req => {
  const host = String(req.headers.host || "").replace(/:\d+$/, "").replace(/^\[|\]$/g, "").toLowerCase();
  return LOOPBACK_IPS.includes(req.socket.remoteAddress) && LOCAL_HOSTS.includes(host)
    && !req.headers["cf-connecting-ip"] && !req.headers["cf-ray"] && !req.headers["x-forwarded-for"];
};
// 관리자 계정은 로컬에서만 쓸 수 있음 (밖에서는 로그인하지 않은 것으로 취급)
const adminBlocked = (req, u) => u && u.role === "admin" && !isLocal(req);

// ===== 로그인 확인 미들웨어 =====
// 정지·차단·휴면·탈퇴 상태가 되면 로그인해 있던 사람도 다음 요청부터 막힘 (code:'inactive')
const viewer = async req => { const u = req.session.uid && (await findUser(req.session.uid)); return u && u.status === "active" && !adminBlocked(req, u) ? u : null; };
// requireUser = 로그인 안 했으면 401로 막고, 했으면 req.user에 회원 정보를 넣어서 다음으로 넘김
const requireUser = async (req, res, next) => {
  const u = req.session.uid && (await findUser(req.session.uid));
  if (!u || adminBlocked(req, u)) return res.status(401).json({ error: "로그인이 필요해요." });
  if (u.status !== "active") return res.status(403).json({ error: "이용할 수 없는 계정 상태예요. 다시 로그인해 주세요.", code: "inactive" });
  req.user = u; return next();
};
// requireAdmin = 로그인 + 관리자인지까지 확인
const requireAdmin = (req, res, next) => requireUser(req, res, () => {
  if (req.user.role !== "admin") return res.status(403).json({ error: "관리자만 사용할 수 있어요." });
  next();
});

// 팀원(team_members 표: 팀장 + 합격 후 참여 · 초대 수락한 사람)만 그 팀의 내용을 보고 쓸 수 있음
const isMember = async (p, uid) => (await inTeam(p, uid));
// 팀 권한: 팀장(lead) / 수정 권한을 받은 팀원(editor = team_members.can_edit) / 일반 팀원
const isEditor = async (pid, uid) => !!(await db.prepare("SELECT 1 FROM team_members WHERE pid=? AND uid=? AND can_edit=1").get(pid, uid));
const requireMember = (req, res, next) => requireUser(req, res, async () => {
  const p = (await findPost(+req.params.pid));
  if (!p || !(await isMember(p, req.user.id))) return res.status(403).json({ error: "이 팀의 팀원만 이용할 수 있어요." });
  req.team = p;
  req.lead = p.owner === req.user.id;
  req.editor = req.lead || (await isEditor(p.id, req.user.id)); // 팀장은 항상 수정 권한이 있음
  return next();
});
const deny = (res, msg) => res.status(403).json({ error: msg });

module.exports = { LOOPBACK_IPS, LOCAL_HOSTS, isLocal, adminBlocked, viewer, requireUser, requireAdmin, isMember, isEditor, requireMember, deny };
