-- 4. 팀채팅 (팀 번호 pid = 모집글 번호)
-- 모집글을 지우면 같이 지워짐. 단 업로드한 실제 파일(uploads/)은 서버 코드(removeFile)가 지워야 함

CREATE TABLE IF NOT EXISTS files (
  id         TEXT    PRIMARY KEY,                   -- uploads/ 안의 파일 이름 (무작위 32글자)
  pid        INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  uid        TEXT    NOT NULL REFERENCES users(id),
  name       TEXT    NOT NULL,                      -- 올린 사람이 붙인 원래 파일 이름
  mime       TEXT    NOT NULL,
  size       INTEGER NOT NULL,
  created_at TEXT    NOT NULL
);
CREATE INDEX IF NOT EXISTS files_pid ON files (pid);

-- 팀 공지
CREATE TABLE IF NOT EXISTS team_nt (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  pid        INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  uid        TEXT    NOT NULL REFERENCES users(id),
  title      TEXT    NOT NULL,
  body       TEXT    NOT NULL DEFAULT '',
  url        TEXT    NOT NULL DEFAULT '',
  fid        TEXT REFERENCES files(id) ON DELETE SET NULL,
  created_at TEXT    NOT NULL
);

-- 채팅
CREATE TABLE IF NOT EXISTS team_msgs (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  pid        INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  uid        TEXT    NOT NULL REFERENCES users(id),
  text       TEXT    NOT NULL,
  created_at TEXT    NOT NULL
);
CREATE INDEX IF NOT EXISTS team_msgs_pid ON team_msgs (pid, id);

-- 채팅 '확인' 체크
CREATE TABLE IF NOT EXISTS team_msg_ck (
  mid INTEGER NOT NULL REFERENCES team_msgs(id) ON DELETE CASCADE,
  uid TEXT    NOT NULL REFERENCES users(id),
  PRIMARY KEY (mid, uid)
);

-- 자료 라이브러리 (파일 또는 링크)
CREATE TABLE IF NOT EXISTS team_lib (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  pid        INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  uid        TEXT    NOT NULL REFERENCES users(id),
  kind       TEXT    NOT NULL CHECK (kind IN ('이미지','PDF','링크')),
  name       TEXT    NOT NULL,
  url        TEXT    NOT NULL DEFAULT '',
  fid        TEXT REFERENCES files(id) ON DELETE SET NULL,
  created_at TEXT    NOT NULL
);

-- 투표 (opts = 선택지 JSON 배열)
CREATE TABLE IF NOT EXISTS team_vt (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  pid        INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  uid        TEXT    NOT NULL REFERENCES users(id),
  q          TEXT    NOT NULL,
  opts       TEXT    NOT NULL,
  created_at TEXT    NOT NULL
);

-- 누가 몇 번째 선택지를 골랐는지
CREATE TABLE IF NOT EXISTS team_vt_pick (
  vid INTEGER NOT NULL REFERENCES team_vt(id) ON DELETE CASCADE,
  uid TEXT    NOT NULL REFERENCES users(id),
  opt INTEGER NOT NULL CHECK (opt >= 0),
  PRIMARY KEY (vid, uid)
);

-- 일정 / 해야할 일
CREATE TABLE IF NOT EXISTS team_ev (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  pid        INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  uid        TEXT    NOT NULL REFERENCES users(id),
  d          TEXT    NOT NULL,                      -- "2026-12-03"
  title      TEXT    NOT NULL,
  todo       INTEGER NOT NULL DEFAULT 0 CHECK (todo IN (0,1)),
  done       INTEGER NOT NULL DEFAULT 0 CHECK (done IN (0,1)),
  created_at TEXT    NOT NULL
);
CREATE INDEX IF NOT EXISTS team_ev_pid ON team_ev (pid, d);

-- 시간 조율: 이 사람은 d 날짜 h시에 가능
CREATE TABLE IF NOT EXISTS team_av (
  pid INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  uid TEXT    NOT NULL REFERENCES users(id),
  d   TEXT    NOT NULL,
  h   INTEGER NOT NULL CHECK (h BETWEEN 0 AND 23),
  PRIMARY KEY (pid, uid, d, h)
);

-- 팀별 채팅 제한 (관리자가 채팅 신고를 확인한 뒤에만 생김)
CREATE TABLE IF NOT EXISTS team_chat_block (
  pid        INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  uid        TEXT    NOT NULL REFERENCES users(id),
  status     TEXT    NOT NULL CHECK (status IN ('suspended','banned')),   -- suspended 기간 정지(until까지) · banned 영구
  reason     TEXT,
  until      TEXT,
  created_at TEXT    NOT NULL,
  PRIMARY KEY (pid, uid)
);

-- [안 읽은 채팅] 이 팀에서 몇 번 메시지까지 읽었는지 (메시지 옆 빨간 숫자). 모집글이 지워지면 같이 지워짐
CREATE TABLE IF NOT EXISTS team_read (
  uid      TEXT    NOT NULL REFERENCES users(id),
  pid      INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  last_mid INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (uid, pid)
);
