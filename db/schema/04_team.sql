-- 4. 팀채팅 (팀 번호 pid = 모집글 번호)
-- 모집글을 지우면 같이 지워짐. 단 업로드한 실제 파일(uploads/)은 서버 코드(removeFile)가 지워야 함

CREATE TABLE IF NOT EXISTS files (
  id         VARCHAR(64)  NOT NULL PRIMARY KEY,      -- uploads/ 안의 파일 이름 (무작위 32글자)
  pid        INT          NOT NULL,
  folder     VARCHAR(10)  NOT NULL CHECK (folder IN ('library','notice')),  -- 저장 폴더: uploads/library(자료 라이브러리) · uploads/notice(공지 첨부)
  name       VARCHAR(200) NOT NULL,                  -- 올린 사람이 붙인 원래 파일 이름
  mime       VARCHAR(50)  NOT NULL,
  created_at VARCHAR(30)  NOT NULL,
  INDEX files_pid (pid),
  FOREIGN KEY (pid) REFERENCES posts(id) ON DELETE CASCADE
);

-- 팀 공지
CREATE TABLE IF NOT EXISTS team_nt (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  pid        INT          NOT NULL,
  uid        VARCHAR(40)  NOT NULL,
  title      VARCHAR(100) NOT NULL,
  body       TEXT         NOT NULL DEFAULT '',
  url        VARCHAR(500) NOT NULL DEFAULT '',
  fid        VARCHAR(64),
  created_at VARCHAR(30)  NOT NULL,
  FOREIGN KEY (pid) REFERENCES posts(id) ON DELETE CASCADE,
  FOREIGN KEY (uid) REFERENCES users(id),
  FOREIGN KEY (fid) REFERENCES files(id) ON DELETE SET NULL
);

-- 채팅
CREATE TABLE IF NOT EXISTS team_msgs (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  pid        INT         NOT NULL,
  uid        VARCHAR(40) NOT NULL,
  text       TEXT        NOT NULL,
  created_at VARCHAR(30) NOT NULL,
  INDEX team_msgs_pid (pid, id),
  FOREIGN KEY (pid) REFERENCES posts(id) ON DELETE CASCADE,
  FOREIGN KEY (uid) REFERENCES users(id)
);

-- 채팅 '확인' 체크
CREATE TABLE IF NOT EXISTS team_msg_ck (
  mid INT         NOT NULL,
  uid VARCHAR(40) NOT NULL,
  PRIMARY KEY (mid, uid),
  FOREIGN KEY (mid) REFERENCES team_msgs(id) ON DELETE CASCADE,
  FOREIGN KEY (uid) REFERENCES users(id)
);

-- 자료 라이브러리 (파일 또는 링크)
CREATE TABLE IF NOT EXISTS team_lib (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  pid        INT          NOT NULL,
  uid        VARCHAR(40)  NOT NULL,
  kind       VARCHAR(10)  NOT NULL CHECK (kind IN ('이미지','PDF','링크')),
  name       VARCHAR(500) NOT NULL,
  url        VARCHAR(500) NOT NULL DEFAULT '',
  fid        VARCHAR(64),
  created_at VARCHAR(30)  NOT NULL,
  FOREIGN KEY (pid) REFERENCES posts(id) ON DELETE CASCADE,
  FOREIGN KEY (uid) REFERENCES users(id),
  FOREIGN KEY (fid) REFERENCES files(id) ON DELETE SET NULL
);

-- 투표 (opts = 선택지 JSON 배열)
CREATE TABLE IF NOT EXISTS team_vt (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  pid        INT          NOT NULL,
  uid        VARCHAR(40)  NOT NULL,
  q          VARCHAR(200) NOT NULL,
  opts       TEXT         NOT NULL,
  created_at VARCHAR(30)  NOT NULL,
  FOREIGN KEY (pid) REFERENCES posts(id) ON DELETE CASCADE,
  FOREIGN KEY (uid) REFERENCES users(id)
);

-- 누가 몇 번째 선택지를 골랐는지
CREATE TABLE IF NOT EXISTS team_vt_pick (
  vid INT         NOT NULL,
  uid VARCHAR(40) NOT NULL,
  opt INT         NOT NULL CHECK (opt >= 0),
  PRIMARY KEY (vid, uid),
  FOREIGN KEY (vid) REFERENCES team_vt(id) ON DELETE CASCADE,
  FOREIGN KEY (uid) REFERENCES users(id)
);

-- 일정 / 해야할 일
CREATE TABLE IF NOT EXISTS team_ev (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  pid        INT          NOT NULL,
  uid        VARCHAR(40)  NOT NULL,
  d          VARCHAR(10)  NOT NULL,                  -- "2026-12-03"
  title      VARCHAR(100) NOT NULL,
  todo       TINYINT      NOT NULL DEFAULT 0 CHECK (todo IN (0,1)),
  done       TINYINT      NOT NULL DEFAULT 0 CHECK (done IN (0,1)),
  created_at VARCHAR(30)  NOT NULL,
  INDEX team_ev_pid (pid, d),
  FOREIGN KEY (pid) REFERENCES posts(id) ON DELETE CASCADE,
  FOREIGN KEY (uid) REFERENCES users(id)
);

-- 시간 조율: 이 사람은 d 날짜 h시에 가능
CREATE TABLE IF NOT EXISTS team_av (
  pid INT         NOT NULL,
  uid VARCHAR(40) NOT NULL,
  d   VARCHAR(10) NOT NULL,
  h   TINYINT     NOT NULL CHECK (h BETWEEN 0 AND 23),
  PRIMARY KEY (pid, uid, d, h),
  FOREIGN KEY (pid) REFERENCES posts(id) ON DELETE CASCADE,
  FOREIGN KEY (uid) REFERENCES users(id)
);

-- 팀별 채팅 제한 (관리자가 채팅 신고를 확인한 뒤에만 생김)
CREATE TABLE IF NOT EXISTS team_chat_block (
  pid        INT         NOT NULL,
  uid        VARCHAR(40) NOT NULL,
  status     VARCHAR(10) NOT NULL CHECK (status IN ('suspended','banned')),   -- suspended 기간 정지(until까지) · banned 영구
  until      VARCHAR(30),
  created_at VARCHAR(30) NOT NULL,
  PRIMARY KEY (pid, uid),
  FOREIGN KEY (pid) REFERENCES posts(id) ON DELETE CASCADE,
  FOREIGN KEY (uid) REFERENCES users(id)
);

-- [안 읽은 채팅] 이 팀에서 몇 번 메시지까지 읽었는지 (메시지 옆 빨간 숫자). 모집글이 지워지면 같이 지워짐
CREATE TABLE IF NOT EXISTS team_read (
  uid      VARCHAR(40) NOT NULL,
  pid      INT         NOT NULL,
  last_mid INT         NOT NULL DEFAULT 0,
  PRIMARY KEY (uid, pid),
  FOREIGN KEY (uid) REFERENCES users(id),
  FOREIGN KEY (pid) REFERENCES posts(id) ON DELETE CASCADE
);
