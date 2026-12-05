-- 3. 모집: 모집글(= 팀) · 모집 직무 · 팀원 · 팀원이 맡은 직무 · 지원 · 초대 · 후기 · 찜
-- 모집글을 지우면 이 묶음의 기록과 팀채팅(04_team.sql)이 같이 지워짐

CREATE TABLE IF NOT EXISTS posts (
  id           INT AUTO_INCREMENT PRIMARY KEY,       -- 모집글 번호 = 팀 번호
  owner        VARCHAR(40)  NOT NULL,                -- 팀장
  contest_id   INT          NOT NULL,                -- 대상 공모전 (등록된 것만)
  name         TEXT         NOT NULL,                -- 팀명
  lv           TINYINT      NOT NULL CHECK (lv BETWEEN 1 AND 3),               -- 1 초보 · 2 중급 · 3 고급
  cond         TEXT         NOT NULL,                -- 모집 조건
  descr        TEXT         NOT NULL DEFAULT '',     -- 팀 설명
  max          TINYINT      NOT NULL CHECK (max BETWEEN 2 AND 10),             -- 팀 정원 (팀장 포함. 직무별 인원과 따로)
  status       VARCHAR(10)  NOT NULL DEFAULT 'open' CHECK (status IN ('open','closed')),
  blinded      TINYINT      NOT NULL DEFAULT 0 CHECK (blinded IN (0,1)),
  blind_reason TEXT,
  done_at      VARCHAR(30),                          -- 프로젝트 완료 시각 (NULL = 진행 중)
  created_at   VARCHAR(30)  NOT NULL,
  INDEX posts_owner (owner),
  INDEX posts_contest (contest_id),
  FOREIGN KEY (owner) REFERENCES users(id),
  FOREIGN KEY (contest_id) REFERENCES contests(id) ON DELETE CASCADE
);

-- 모집 직무: 직무마다 몇 명 뽑는지 + '다 구함'
CREATE TABLE IF NOT EXISTS post_roles (
  pid       INT         NOT NULL,
  role      VARCHAR(50) NOT NULL,
  headcount TINYINT     NOT NULL DEFAULT 1 CHECK (headcount BETWEEN 1 AND 9),
  filled    TINYINT     NOT NULL DEFAULT 0 CHECK (filled IN (0,1)),            -- 1 = 다 구함
  sort      INT         NOT NULL DEFAULT 0,                                     -- 화면에 보이는 순서
  PRIMARY KEY (pid, role),
  FOREIGN KEY (pid) REFERENCES posts(id) ON DELETE CASCADE
);

-- 팀원. 팀장도 한 줄 있음 (posts.owner 와 같은 회원)
CREATE TABLE IF NOT EXISTS team_members (
  id        INT AUTO_INCREMENT PRIMARY KEY,
  pid       INT         NOT NULL,
  uid       VARCHAR(40) NOT NULL,
  can_edit  TINYINT     NOT NULL DEFAULT 0 CHECK (can_edit IN (0,1)),          -- 팀장이 준 '수정 권한'
  joined_at VARCHAR(30) NOT NULL,
  UNIQUE (pid, uid),
  INDEX team_members_uid (uid),
  FOREIGN KEY (pid) REFERENCES posts(id) ON DELETE CASCADE,
  FOREIGN KEY (uid) REFERENCES users(id)
);

-- 팀원이 맡은 직무 (한 사람이 여러 개 가능). 모집 직무를 지워도 맡은 기록은 남게 post_roles를 가리키지 않음
CREATE TABLE IF NOT EXISTS member_roles (
  mid  INT         NOT NULL,
  role VARCHAR(50) NOT NULL,
  PRIMARY KEY (mid, role),
  FOREIGN KEY (mid) REFERENCES team_members(id) ON DELETE CASCADE
);

-- 지원 기록. 지금 팀원인지는 team_members가 기준
--   st: w 대기 · p 합격(확인 전) · r 불합격(확인 전) · a 참여 · rc 불합격 확인 · x 불참여·취소 · k 내보냄
--   [MariaDB] "진행 중(w·p·a)인 지원은 팀당 1개"는 active 칸으로 막음: 진행 중이면 1, 아니면 NULL (NULL은 여러 개 있어도 됨)
CREATE TABLE IF NOT EXISTS apps (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  pid        INT         NOT NULL,
  uid        VARCHAR(40) NOT NULL,
  role       VARCHAR(50) NOT NULL,
  intro      TEXT        NOT NULL DEFAULT '',        -- 자기소개서
  share_prof TINYINT     NOT NULL DEFAULT 1 CHECK (share_prof IN (0,1)),       -- 프로필 함께 보내기
  st         VARCHAR(2)  NOT NULL DEFAULT 'w' CHECK (st IN ('w','p','r','a','rc','x','k')),
  via        VARCHAR(10) NOT NULL DEFAULT 'apply' CHECK (via IN ('apply','invite')),
  created_at VARCHAR(30) NOT NULL,
  updated_at VARCHAR(30) NOT NULL,
  active     TINYINT AS (IF(st IN ('w','p','a'), 1, NULL)) PERSISTENT,
  UNIQUE KEY apps_active (pid, uid, active),
  INDEX apps_uid (uid),
  FOREIGN KEY (pid) REFERENCES posts(id) ON DELETE CASCADE,
  FOREIGN KEY (uid) REFERENCES users(id)
);

-- [초대] 팀장이 고유 링크로 보낸 초대. status: w 대기 · a 수락 · d 거절 · c 팀장이 취소 · x 무효
--   [MariaDB] "답을 기다리는 초대는 팀·사람마다 1개"는 waiting 칸으로 막음 (대기면 1, 아니면 NULL)
CREATE TABLE IF NOT EXISTS invites (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  pid        INT         NOT NULL,
  from_uid   VARCHAR(40) NOT NULL,
  to_uid     VARCHAR(40) NOT NULL,
  role       VARCHAR(50) NOT NULL,
  msg        VARCHAR(30) NOT NULL DEFAULT '' CHECK (CHAR_LENGTH(msg) <= 30),
  status     VARCHAR(1)  NOT NULL DEFAULT 'w' CHECK (status IN ('w','a','d','c','x')),
  created_at VARCHAR(30) NOT NULL,
  updated_at VARCHAR(30) NOT NULL,
  waiting    TINYINT AS (IF(status = 'w', 1, NULL)) PERSISTENT,
  UNIQUE KEY invites_waiting (pid, to_uid, waiting),
  INDEX invites_to (to_uid, status),
  FOREIGN KEY (pid) REFERENCES posts(id) ON DELETE CASCADE,
  FOREIGN KEY (from_uid) REFERENCES users(id),
  FOREIGN KEY (to_uid) REFERENCES users(id)
);

-- 완료된 프로젝트의 팀원끼리 남기는 후기 (같은 팀에서 같은 사람에게 1개)
-- 모집글은 서버가 '완료된 프로젝트는 삭제 불가'로 막음. 공모전이 지워질 때만 같이 지워짐
CREATE TABLE IF NOT EXISTS reviews (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  pid        INT         NOT NULL,
  from_uid   VARCHAR(40) NOT NULL,
  to_uid     VARCHAR(40) NOT NULL,
  stars      TINYINT     NOT NULL CHECK (stars BETWEEN 1 AND 5),
  body       TEXT        NOT NULL DEFAULT '',
  created_at VARCHAR(30) NOT NULL,
  UNIQUE (pid, from_uid, to_uid),
  CHECK (from_uid <> to_uid),
  FOREIGN KEY (pid) REFERENCES posts(id) ON DELETE CASCADE,
  FOREIGN KEY (from_uid) REFERENCES users(id),
  FOREIGN KEY (to_uid) REFERENCES users(id)
);

-- [찜] 관심 모집글 (js/fav.js). 모집글이 지워지면 같이 지워짐
CREATE TABLE IF NOT EXISTS bookmarks (
  uid        VARCHAR(40) NOT NULL,
  pid        INT         NOT NULL,
  created_at VARCHAR(30) NOT NULL,
  PRIMARY KEY (uid, pid),
  FOREIGN KEY (uid) REFERENCES users(id),
  FOREIGN KEY (pid) REFERENCES posts(id) ON DELETE CASCADE
);
