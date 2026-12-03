-- 5. 운영: 신고 · 사이트 공지

-- 신고. ttype: post 모집글 · user 회원 · msg 채팅
-- tid는 종류마다 다른 표를 가리켜서 외래 키 없음 (모집글이 지워져도 신고 기록은 남김)
CREATE TABLE IF NOT EXISTS reports (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  ttype      TEXT NOT NULL CHECK (ttype IN ('post','user','msg')),
  tid        TEXT NOT NULL,
  reporter   TEXT NOT NULL REFERENCES users(id),
  reason     TEXT NOT NULL,
  detail     TEXT NOT NULL DEFAULT '',
  snap       TEXT,                                  -- 채팅 신고: 신고 당시 메시지 사본 JSON
  status     TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','done','rejected')),
  note       TEXT,                                  -- 관리자 처리 메모
  created_at TEXT NOT NULL,
  handled_at TEXT
);

-- 사이트 공지 (📢). pin = 1 이면 맨 위 고정
CREATE TABLE IF NOT EXISTS notices (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  title      TEXT NOT NULL,
  body       TEXT NOT NULL,
  pin        INTEGER NOT NULL DEFAULT 0 CHECK (pin IN (0,1)),
  uid        TEXT NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL,
  updated_at TEXT
);

-- [새 공지] 누가 어떤 공지를 읽었는지 (📢 숫자 · 목록의 N 표시). 공지가 지워지면 같이 지워짐
CREATE TABLE IF NOT EXISTS notice_reads (
  uid TEXT    NOT NULL REFERENCES users(id),
  nid INTEGER NOT NULL REFERENCES notices(id) ON DELETE CASCADE,
  PRIMARY KEY (uid, nid)
);
