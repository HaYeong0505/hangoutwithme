-- 1. 계정: 회원 · 프로필 · 로그인 세션 · 서버 설정 · 알림
-- 회원 줄은 지우지 않음 (탈퇴 · 파기해도 이름만 '탈퇴한 회원'으로 바꿈) → 다른 표가 안전하게 가리킬 수 있음

CREATE TABLE IF NOT EXISTS users (
  id           TEXT PRIMARY KEY,
  name         TEXT NOT NULL,
  email        TEXT NOT NULL DEFAULT '',            -- 파기하면 ''
  hash         TEXT NOT NULL DEFAULT '',            -- bcrypt 비밀번호 해시. 파기하면 ''
  role         TEXT NOT NULL DEFAULT 'user'   CHECK (role IN ('user','admin')),
  status       TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','suspended','banned','dormant','withdrawn','purged')),
  reason       TEXT,                                -- 정지 · 차단 · 휴면 · 탈퇴 사유
  until        TEXT,                                -- 일시 정지 해제 시각
  last_login   TEXT,
  created_at   TEXT NOT NULL,
  withdrawn_at TEXT,
  chat_status  TEXT NOT NULL DEFAULT 'ok' CHECK (chat_status IN ('ok','banned')),  -- banned = 모든 팀채팅에서 박탈
  chat_reason  TEXT,
  link_code    TEXT UNIQUE                          -- [초대] 고유 링크 8글자
);

CREATE TABLE IF NOT EXISTS profiles (
  uid        TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  aff        TEXT NOT NULL DEFAULT '',              -- 소속
  aw         TEXT NOT NULL DEFAULT '[]',            -- 수상내역 JSON 배열 (본인 화면에 통째로만 보여 줘서 표로 안 나눔)
  car        TEXT NOT NULL DEFAULT '[]',            -- 경력 · 자격증 JSON 배열
  pf         TEXT NOT NULL DEFAULT '[]',            -- 포폴 JSON [{t, u}]
  photo      TEXT,                                  -- uploads/ 안의 사진 파일 이름
  updated_at TEXT
);

CREATE TABLE IF NOT EXISTS sessions (
  sid     TEXT PRIMARY KEY,
  sess    TEXT NOT NULL,
  expires INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS app_settings (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS notis (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  uid        TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  text       TEXT NOT NULL,
  link       TEXT NOT NULL DEFAULT '',              -- 누르면 갈 화면 주소 (예: "#mypage")
  seen       INTEGER NOT NULL DEFAULT 0 CHECK (seen IN (0,1)),
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS notis_uid ON notis (uid, id);
