-- 행아웃윗미 DB 설계 초안 (설명: db-design.md)
-- ⚠️ 초안임. 아직 server.js가 이 파일을 쓰지 않음 (지금 표는 server.js 안에서 만들어짐)
-- DB 파일은 data.db 하나. 아래 번호(1~5)는 나중에 db/schema/ 파일로 나눌 묶음
-- 표 · 칸 이름은 바꿀 이유가 없으면 지금 그대로 둠 (server.js를 덜 고치려고)

PRAGMA foreign_keys = ON;

-- ───────────────────────── 1. 계정 ─────────────────────────
CREATE TABLE users (
  id           TEXT PRIMARY KEY,
  name         TEXT NOT NULL,
  email        TEXT NOT NULL DEFAULT '',           -- 파기하면 ''
  hash         TEXT NOT NULL DEFAULT '',           -- 파기하면 ''
  role         TEXT NOT NULL DEFAULT 'user'   CHECK (role IN ('user','admin')),
  status       TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','suspended','banned','dormant','withdrawn','purged')),
  reason       TEXT,
  until        TEXT,
  last_login   TEXT,
  created_at   TEXT NOT NULL,
  withdrawn_at TEXT,
  chat_status  TEXT NOT NULL DEFAULT 'ok' CHECK (chat_status IN ('ok','banned')),
  chat_reason  TEXT,
  link_code    TEXT UNIQUE
);
-- 회원 줄은 지우지 않음 (탈퇴 · 파기해도 이름만 '탈퇴한 회원'으로 바꿈) → 다른 표가 안전하게 가리킬 수 있음

CREATE TABLE profiles (
  uid        TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  aff        TEXT NOT NULL DEFAULT '',
  aw         TEXT NOT NULL DEFAULT '[]',           -- 목록 JSON: 본인 화면에 통째로만 보여 줘서 표로 안 나눔
  car        TEXT NOT NULL DEFAULT '[]',
  pf         TEXT NOT NULL DEFAULT '[]',
  photo      TEXT,
  updated_at TEXT
);

CREATE TABLE sessions     (sid TEXT PRIMARY KEY, sess TEXT NOT NULL, expires INTEGER NOT NULL);
CREATE TABLE app_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);

CREATE TABLE notis (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  uid        TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  text       TEXT NOT NULL,
  link       TEXT NOT NULL DEFAULT '',
  seen       INTEGER NOT NULL DEFAULT 0 CHECK (seen IN (0,1)),
  created_at TEXT NOT NULL
);
CREATE INDEX notis_uid ON notis (uid, id);

-- ───────────────────────── 2. 공모전 ─────────────────────────
CREATE TABLE contests (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  t          TEXT NOT NULL UNIQUE,                 -- 이름
  h          TEXT NOT NULL DEFAULT '',             -- 주최
  p          TEXT NOT NULL DEFAULT '',             -- 접수 시작일
  d          TEXT NOT NULL,                        -- 마감일
  info       TEXT NOT NULL DEFAULT '',
  who        TEXT NOT NULL DEFAULT '',
  prize      TEXT NOT NULL DEFAULT '',
  sub        TEXT NOT NULL DEFAULT '',
  url        TEXT NOT NULL DEFAULT '',
  roles      TEXT NOT NULL DEFAULT '[]',           -- 참여 가능 직군 JSON (통째로만 읽음)
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE contest_reqs (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  uid        TEXT NOT NULL REFERENCES users(id),
  title      TEXT NOT NULL,
  url        TEXT NOT NULL DEFAULT '',
  note       TEXT NOT NULL DEFAULT '',
  status     TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','done','rejected')),
  admin_note TEXT,
  contest_id INTEGER REFERENCES contests(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL,
  handled_at TEXT
);

-- ───────────────────────── 3. 모집 ─────────────────────────
CREATE TABLE posts (
  id             INTEGER PRIMARY KEY AUTOINCREMENT, -- 모집글 번호 = 팀 번호
  owner          TEXT REFERENCES users(id),         -- NULL = 예시 모집글
  contest_id     INTEGER REFERENCES contests(id),   -- 등록된 공모전
  custom_contest TEXT,                              -- 목록에 없는 공모전을 직접 적은 경우
  name           TEXT NOT NULL,
  lv             INTEGER NOT NULL CHECK (lv BETWEEN 1 AND 3),
  cond           TEXT NOT NULL,
  descr          TEXT NOT NULL DEFAULT '',
  max            INTEGER NOT NULL CHECK (max BETWEEN 2 AND 10),  -- 팀 정원 (직무 인원과 따로)
  status         TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','closed')),
  blinded        INTEGER NOT NULL DEFAULT 0 CHECK (blinded IN (0,1)),
  blind_reason   TEXT,
  done_at        TEXT,
  created_at     TEXT NOT NULL,
  CHECK ((contest_id IS NULL) <> (custom_contest IS NULL))        -- 둘 중 딱 하나
);
CREATE INDEX posts_owner   ON posts (owner);
CREATE INDEX posts_contest ON posts (contest_id);

-- 공모전을 지우면 그 모집글은 이름만 남김 / 직접 적은 이름의 공모전이 등록되면 자동 연결
CREATE TRIGGER contests_delete BEFORE DELETE ON contests BEGIN
  UPDATE posts SET custom_contest = OLD.t, contest_id = NULL WHERE contest_id = OLD.id;
END;
CREATE TRIGGER contests_insert AFTER INSERT ON contests BEGIN
  UPDATE posts SET contest_id = NEW.id, custom_contest = NULL WHERE custom_contest = NEW.t;
END;

-- 모집 직무 (지금의 posts.need + posts.slots)
CREATE TABLE post_roles (
  pid       INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  role      TEXT    NOT NULL,
  headcount INTEGER NOT NULL DEFAULT 1 CHECK (headcount BETWEEN 1 AND 9),
  filled    INTEGER NOT NULL DEFAULT 0 CHECK (filled IN (0,1)),   -- '다 구함'
  sort      INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (pid, role)
);

-- 팀원 (지금의 posts.mem + team_editors). 팀장 = posts.owner 와 같은 줄
CREATE TABLE team_members (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  pid        INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  uid        TEXT REFERENCES users(id),
  guest_name TEXT,                                  -- 예시 모집글의 가짜 팀원 이름
  can_edit   INTEGER NOT NULL DEFAULT 0 CHECK (can_edit IN (0,1)),
  joined_at  TEXT NOT NULL,
  UNIQUE (pid, uid),
  CHECK ((uid IS NULL) <> (guest_name IS NULL))
);
CREATE INDEX team_members_uid ON team_members (uid);

-- 한 사람이 맡은 직무 (여러 개 가능). 모집 직무를 지워도 맡은 기록은 남아야 해서 post_roles를 가리키지 않음
CREATE TABLE member_roles (
  mid  INTEGER NOT NULL REFERENCES team_members(id) ON DELETE CASCADE,
  role TEXT    NOT NULL,
  PRIMARY KEY (mid, role)
);

-- 지원 기록 (지금 참여 중인지는 team_members가 기준)
CREATE TABLE apps (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  pid        INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  uid        TEXT    NOT NULL REFERENCES users(id),
  role       TEXT    NOT NULL,
  intro      TEXT    NOT NULL DEFAULT '',
  share_prof INTEGER NOT NULL DEFAULT 1 CHECK (share_prof IN (0,1)),
  st         TEXT    NOT NULL DEFAULT 'w' CHECK (st IN ('w','p','r','a','rc','x','k')),
  via        TEXT    NOT NULL DEFAULT 'apply' CHECK (via IN ('apply','invite')),
  created_at TEXT    NOT NULL,
  updated_at TEXT    NOT NULL
);
CREATE UNIQUE INDEX apps_active ON apps (pid, uid) WHERE st IN ('w','p','a');  -- 진행 중인 지원은 팀당 1개
CREATE INDEX apps_uid ON apps (uid);

CREATE TABLE invites (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  pid        INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  from_uid   TEXT    NOT NULL REFERENCES users(id),
  to_uid     TEXT    NOT NULL REFERENCES users(id),
  role       TEXT    NOT NULL,
  msg        TEXT    NOT NULL DEFAULT '' CHECK (length(msg) <= 30),
  status     TEXT    NOT NULL DEFAULT 'w' CHECK (status IN ('w','a','d','c','x')),
  created_at TEXT    NOT NULL,
  updated_at TEXT    NOT NULL
);
CREATE UNIQUE INDEX invites_waiting ON invites (pid, to_uid) WHERE status = 'w';
CREATE INDEX invites_to ON invites (to_uid, status);

CREATE TABLE reviews (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  pid        INTEGER NOT NULL REFERENCES posts(id),  -- 후기가 있는 글은 못 지움
  from_uid   TEXT    NOT NULL REFERENCES users(id),
  to_uid     TEXT    NOT NULL REFERENCES users(id),
  stars      INTEGER NOT NULL CHECK (stars BETWEEN 1 AND 5),
  body       TEXT    NOT NULL DEFAULT '',
  created_at TEXT    NOT NULL,
  UNIQUE (pid, from_uid, to_uid),
  CHECK (from_uid <> to_uid)
);

-- ───────────────────────── 4. 팀채팅 ─────────────────────────
-- 모집글을 지우면 아래 기록도 같이 지워짐. 단 업로드한 실제 파일(uploads/)은 서버 코드가 지워야 함
CREATE TABLE files (
  id         TEXT PRIMARY KEY,
  pid        INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  uid        TEXT    NOT NULL REFERENCES users(id),
  name       TEXT    NOT NULL,
  mime       TEXT    NOT NULL,
  size       INTEGER NOT NULL,
  created_at TEXT    NOT NULL
);

CREATE TABLE team_nt (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  pid        INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  uid        TEXT    NOT NULL REFERENCES users(id),
  title      TEXT    NOT NULL,
  body       TEXT    NOT NULL DEFAULT '',
  url        TEXT,
  fid        TEXT REFERENCES files(id) ON DELETE SET NULL,
  created_at TEXT    NOT NULL
);

CREATE TABLE team_msgs (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  pid        INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  uid        TEXT    NOT NULL REFERENCES users(id),
  text       TEXT    NOT NULL,
  created_at TEXT    NOT NULL
);
CREATE INDEX team_msgs_pid ON team_msgs (pid, id);

CREATE TABLE team_msg_ck (
  mid INTEGER NOT NULL REFERENCES team_msgs(id) ON DELETE CASCADE,
  uid TEXT    NOT NULL REFERENCES users(id),
  PRIMARY KEY (mid, uid)
);

CREATE TABLE team_lib (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  pid        INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  uid        TEXT    NOT NULL REFERENCES users(id),
  kind       TEXT    NOT NULL CHECK (kind IN ('이미지','PDF','링크')),
  name       TEXT    NOT NULL,
  url        TEXT,
  fid        TEXT REFERENCES files(id) ON DELETE SET NULL,
  created_at TEXT    NOT NULL
);

CREATE TABLE team_vt (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  pid        INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  uid        TEXT    NOT NULL REFERENCES users(id),
  q          TEXT    NOT NULL,
  opts       TEXT    NOT NULL,                      -- 선택지 JSON
  created_at TEXT    NOT NULL
);

CREATE TABLE team_vt_pick (
  vid INTEGER NOT NULL REFERENCES team_vt(id) ON DELETE CASCADE,
  uid TEXT    NOT NULL REFERENCES users(id),
  opt INTEGER NOT NULL CHECK (opt >= 0),
  PRIMARY KEY (vid, uid)
);

CREATE TABLE team_ev (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  pid        INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  uid        TEXT    NOT NULL REFERENCES users(id),
  d          TEXT    NOT NULL,
  title      TEXT    NOT NULL,
  todo       INTEGER NOT NULL DEFAULT 0 CHECK (todo IN (0,1)),
  done       INTEGER NOT NULL DEFAULT 0 CHECK (done IN (0,1)),
  created_at TEXT    NOT NULL
);
CREATE INDEX team_ev_pid ON team_ev (pid, d);

CREATE TABLE team_av (
  pid INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  uid TEXT    NOT NULL REFERENCES users(id),
  d   TEXT    NOT NULL,
  h   INTEGER NOT NULL CHECK (h BETWEEN 0 AND 23),
  PRIMARY KEY (pid, uid, d, h)
);

CREATE TABLE team_chat_block (
  pid        INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  uid        TEXT    NOT NULL REFERENCES users(id),
  status     TEXT    NOT NULL CHECK (status IN ('suspended','banned')),
  reason     TEXT,
  until      TEXT,
  created_at TEXT    NOT NULL,
  PRIMARY KEY (pid, uid)
);

-- ───────────────────────── 5. 운영 ─────────────────────────
CREATE TABLE reports (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  ttype      TEXT NOT NULL CHECK (ttype IN ('post','user','msg')),
  tid        TEXT NOT NULL,                         -- 종류마다 다른 표를 가리켜서 외래 키 없음. 글이 지워져도 신고는 남김
  reporter   TEXT NOT NULL REFERENCES users(id),
  reason     TEXT NOT NULL,
  detail     TEXT NOT NULL DEFAULT '',
  snap       TEXT,                                  -- 신고 당시 메시지 사본 JSON
  status     TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','done','rejected')),
  note       TEXT,
  created_at TEXT NOT NULL,
  handled_at TEXT
);

CREATE TABLE notices (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  title      TEXT NOT NULL,
  body       TEXT NOT NULL,
  pin        INTEGER NOT NULL DEFAULT 0 CHECK (pin IN (0,1)),
  uid        TEXT NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL,
  updated_at TEXT
);
