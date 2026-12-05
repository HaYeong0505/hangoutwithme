-- 1. 계정: 회원 · 프로필 · 로그인 세션 · 서버 설정 · 알림
-- 회원 줄은 지우지 않음 (탈퇴 · 파기해도 이름만 '탈퇴한 회원'으로 바꿈) → 다른 표가 안전하게 가리킬 수 있음
-- [MariaDB] 글자는 utf8mb4(이모지까지) · utf8mb4_bin(대소문자 구분, SQLite 때와 같음). 시각은 "2026-12-05T..." 글자로 저장

CREATE TABLE IF NOT EXISTS users (
  id           VARCHAR(40)  NOT NULL PRIMARY KEY,
  name         VARCHAR(40)  NOT NULL,
  email        VARCHAR(100) NOT NULL DEFAULT '',     -- 파기하면 ''
  hash         VARCHAR(100) NOT NULL DEFAULT '',     -- bcrypt 비밀번호 해시. 파기하면 ''
  role         VARCHAR(10)  NOT NULL DEFAULT 'user'   CHECK (role IN ('user','admin')),
  status       VARCHAR(10)  NOT NULL DEFAULT 'active' CHECK (status IN ('active','suspended','banned','dormant','withdrawn','purged')),
  reason       TEXT,                                 -- 정지 · 차단 · 휴면 · 탈퇴 사유
  until        VARCHAR(30),                          -- 일시 정지 해제 시각
  last_login   VARCHAR(30),
  created_at   VARCHAR(30)  NOT NULL,
  withdrawn_at VARCHAR(30),
  chat_status  VARCHAR(10)  NOT NULL DEFAULT 'ok' CHECK (chat_status IN ('ok','banned')),  -- banned = 모든 팀채팅에서 박탈
  chat_reason  TEXT,
  link_code    VARCHAR(16)  UNIQUE                   -- [초대] 고유 링크 8글자
);

-- [이메일 중복 금지] 같은 이메일(대소문자 무시)로 두 명이 가입할 수 없게 DB가 막음
--   email_key = 소문자 이메일. 이메일이 없거나 파기한 회원은 NULL (NULL은 여러 개 있어도 됨)
--   이미 있는 users 표에도 적용되도록 CREATE TABLE과 따로 씀
ALTER TABLE users ADD COLUMN IF NOT EXISTS email_key VARCHAR(100) AS (IF(email = '' OR status = 'purged', NULL, LOWER(email))) PERSISTENT;

CREATE UNIQUE INDEX IF NOT EXISTS users_email ON users (email_key);

CREATE TABLE IF NOT EXISTS profiles (
  uid        VARCHAR(40) NOT NULL PRIMARY KEY,
  aff        VARCHAR(100) NOT NULL DEFAULT '',       -- 소속
  aw         TEXT NOT NULL DEFAULT '[]',             -- 수상내역 JSON 배열 (본인 화면에 통째로만 보여 줘서 표로 안 나눔)
  car        TEXT NOT NULL DEFAULT '[]',             -- 경력 · 자격증 JSON 배열
  pf         TEXT NOT NULL DEFAULT '[]',             -- 포폴 JSON [{t, u}]
  photo      VARCHAR(64),                            -- uploads/ 안의 사진 파일 이름
  updated_at VARCHAR(30),
  FOREIGN KEY (uid) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS sessions (
  sid     VARCHAR(128) NOT NULL PRIMARY KEY,
  sess    TEXT   NOT NULL,
  expires BIGINT NOT NULL,                           -- 만료 시각 (밀리초)
  INDEX sessions_expires (expires)
);

CREATE TABLE IF NOT EXISTS app_settings (
  `key`   VARCHAR(100) NOT NULL PRIMARY KEY,         -- key는 MariaDB 예약어라 ` ` 로 감쌈
  `value` MEDIUMTEXT   NOT NULL
);

CREATE TABLE IF NOT EXISTS notis (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  uid        VARCHAR(40)  NOT NULL,
  text       VARCHAR(300) NOT NULL,
  link       VARCHAR(200) NOT NULL DEFAULT '',       -- 누르면 갈 화면 주소 (예: "#mypage")
  seen       TINYINT      NOT NULL DEFAULT 0 CHECK (seen IN (0,1)),
  created_at VARCHAR(30)  NOT NULL,
  INDEX notis_uid (uid, id),
  FOREIGN KEY (uid) REFERENCES users(id) ON DELETE CASCADE
);
