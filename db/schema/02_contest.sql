-- 2. 공모전: 주요공모전 목록(관리자가 등록) · 회원의 등록 요청
-- 모집글은 여기 등록된 공모전만 고를 수 있음. 공모전을 지우면 그 공모전의 모집글도 같이 지워짐 (03_board.sql)

CREATE TABLE IF NOT EXISTS contests (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  t          TEXT NOT NULL UNIQUE,                  -- 이름
  h          TEXT NOT NULL DEFAULT '',              -- 주최
  p          TEXT NOT NULL DEFAULT '',              -- 접수 시작일 "2026-11-03"
  d          TEXT NOT NULL,                         -- 마감일
  info       TEXT NOT NULL DEFAULT '',              -- 소개
  who        TEXT NOT NULL DEFAULT '',              -- 참가 대상
  prize      TEXT NOT NULL DEFAULT '',              -- 시상
  sub        TEXT NOT NULL DEFAULT '',              -- 제출물
  url        TEXT NOT NULL DEFAULT '',              -- 요강 링크
  roles      TEXT NOT NULL DEFAULT '[]',            -- 참여 가능 직군 JSON 배열 (통째로만 읽음)
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS contest_reqs (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  uid        TEXT NOT NULL REFERENCES users(id),
  title      TEXT NOT NULL,
  url        TEXT NOT NULL DEFAULT '',
  note       TEXT NOT NULL DEFAULT '',
  status     TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','done','rejected')),
  admin_note TEXT,                                  -- 반려 사유 (요청한 회원에게 보임)
  contest_id INTEGER REFERENCES contests(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL,
  handled_at TEXT
);
