-- 3. 모집: 모집글(= 팀) · 모집 직무 · 팀원 · 팀원이 맡은 직무 · 지원 · 초대 · 후기
-- 모집글을 지우면 이 묶음의 기록과 팀채팅(04_team.sql)이 같이 지워짐

CREATE TABLE IF NOT EXISTS posts (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,   -- 모집글 번호 = 팀 번호
  owner        TEXT    NOT NULL REFERENCES users(id),                       -- 팀장
  contest_id   INTEGER NOT NULL REFERENCES contests(id) ON DELETE CASCADE,  -- 대상 공모전 (등록된 것만)
  name         TEXT    NOT NULL,                    -- 팀명
  lv           INTEGER NOT NULL CHECK (lv BETWEEN 1 AND 3),                 -- 1 초보 · 2 중급 · 3 고급
  cond         TEXT    NOT NULL,                    -- 모집 조건
  descr        TEXT    NOT NULL DEFAULT '',         -- 팀 설명
  max          INTEGER NOT NULL CHECK (max BETWEEN 2 AND 10),               -- 팀 정원 (팀장 포함. 직무별 인원과 따로)
  status       TEXT    NOT NULL DEFAULT 'open' CHECK (status IN ('open','closed')),
  blinded      INTEGER NOT NULL DEFAULT 0 CHECK (blinded IN (0,1)),
  blind_reason TEXT,
  done_at      TEXT,                                -- 프로젝트 완료 시각 (NULL = 진행 중)
  created_at   TEXT    NOT NULL
);
CREATE INDEX IF NOT EXISTS posts_owner   ON posts (owner);
CREATE INDEX IF NOT EXISTS posts_contest ON posts (contest_id);

-- 모집 직무: 직무마다 몇 명 뽑는지 + '다 구함'
CREATE TABLE IF NOT EXISTS post_roles (
  pid       INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  role      TEXT    NOT NULL,
  headcount INTEGER NOT NULL DEFAULT 1 CHECK (headcount BETWEEN 1 AND 9),
  filled    INTEGER NOT NULL DEFAULT 0 CHECK (filled IN (0,1)),          -- 1 = 다 구함
  sort      INTEGER NOT NULL DEFAULT 0,                                    -- 화면에 보이는 순서
  PRIMARY KEY (pid, role)
);

-- 팀원. 팀장도 한 줄 있음 (posts.owner 와 같은 회원)
CREATE TABLE IF NOT EXISTS team_members (
  id        INTEGER PRIMARY KEY AUTOINCREMENT,
  pid       INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  uid       TEXT    NOT NULL REFERENCES users(id),
  can_edit  INTEGER NOT NULL DEFAULT 0 CHECK (can_edit IN (0,1)),         -- 팀장이 준 '수정 권한'
  joined_at TEXT    NOT NULL,
  UNIQUE (pid, uid)
);
CREATE INDEX IF NOT EXISTS team_members_uid ON team_members (uid);

-- 팀원이 맡은 직무 (한 사람이 여러 개 가능). 모집 직무를 지워도 맡은 기록은 남게 post_roles를 가리키지 않음
CREATE TABLE IF NOT EXISTS member_roles (
  mid  INTEGER NOT NULL REFERENCES team_members(id) ON DELETE CASCADE,
  role TEXT    NOT NULL,
  PRIMARY KEY (mid, role)
);

-- 지원 기록. 지금 팀원인지는 team_members가 기준
--   st: w 대기 · p 합격(확인 전) · r 불합격(확인 전) · a 참여 · rc 불합격 확인 · x 불참여·취소 · k 내보냄
CREATE TABLE IF NOT EXISTS apps (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  pid        INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  uid        TEXT    NOT NULL REFERENCES users(id),
  role       TEXT    NOT NULL,
  intro      TEXT    NOT NULL DEFAULT '',            -- 자기소개서
  share_prof INTEGER NOT NULL DEFAULT 1 CHECK (share_prof IN (0,1)),     -- 프로필 함께 보내기
  st         TEXT    NOT NULL DEFAULT 'w' CHECK (st IN ('w','p','r','a','rc','x','k')),
  via        TEXT    NOT NULL DEFAULT 'apply' CHECK (via IN ('apply','invite')),
  created_at TEXT    NOT NULL,
  updated_at TEXT    NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS apps_active ON apps (pid, uid) WHERE st IN ('w','p','a');  -- 진행 중인 지원은 팀당 1개
CREATE INDEX IF NOT EXISTS apps_uid ON apps (uid);

-- [초대] 팀장이 고유 링크로 보낸 초대. status: w 대기 · a 수락 · d 거절 · c 팀장이 취소 · x 무효
CREATE TABLE IF NOT EXISTS invites (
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
CREATE UNIQUE INDEX IF NOT EXISTS invites_waiting ON invites (pid, to_uid) WHERE status = 'w';
CREATE INDEX IF NOT EXISTS invites_to ON invites (to_uid, status);

-- 완료된 프로젝트의 팀원끼리 남기는 후기 (같은 팀에서 같은 사람에게 1개)
-- 모집글은 서버가 '완료된 프로젝트는 삭제 불가'로 막음. 공모전이 지워질 때만 같이 지워짐
CREATE TABLE IF NOT EXISTS reviews (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  pid        INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  from_uid   TEXT    NOT NULL REFERENCES users(id),
  to_uid     TEXT    NOT NULL REFERENCES users(id),
  stars      INTEGER NOT NULL CHECK (stars BETWEEN 1 AND 5),
  body       TEXT    NOT NULL DEFAULT '',
  created_at TEXT    NOT NULL,
  UNIQUE (pid, from_uid, to_uid),
  CHECK (from_uid <> to_uid)
);

-- [찜] 관심 모집글 (js/fav.js). 모집글이 지워지면 같이 지워짐
CREATE TABLE IF NOT EXISTS bookmarks (
  uid        TEXT    NOT NULL REFERENCES users(id),
  pid        INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  created_at TEXT    NOT NULL,
  PRIMARY KEY (uid, pid)
);
