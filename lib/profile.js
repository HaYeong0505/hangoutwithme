// ===== 마이페이지 프로필 · 별점 (profiles · reviews 표) =====
const { arr } = require("./util");
const { db } = require("../db");

const EMPTY_PROF = { aff: "", aw: [], car: [], pf: [] };
// 이 회원의 프로필 (저장한 적 없으면 빈 프로필)
async function profOf(uid) {
  const p = (await db.prepare("SELECT * FROM profiles WHERE uid=?").get(uid));
  return p ? { aff: p.aff || "", aw: arr(p.aw), car: arr(p.car), pf: arr(p.pf),
    photo: p.photo ? p.photo.slice(0, 8) : "" } : { ...EMPTY_PROF }; // photo: 사진이 있으면 짧은 버전 글자 (바꾸면 달라져서 새 사진이 보임)
}
// ratingOf(회원) = 받은 별점 평균 (소수 첫째 자리, 없으면 0)
async function ratingOf(uid) {
  const r = (await db.prepare("SELECT AVG(stars) a FROM reviews WHERE to_uid=?").get(uid));
  return r && r.a ? Math.round(r.a * 10) / 10 : 0;
}

module.exports = { EMPTY_PROF, profOf, ratingOf };
