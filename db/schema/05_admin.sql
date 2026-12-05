-- 5. 운영: 신고 · 사이트 공지

-- 신고. ttype: post 모집글 · user 회원 · msg 채팅
-- tid는 종류마다 다른 표를 가리켜서 외래 키 없음 (모집글이 지워져도 신고 기록은 남김)
CREATE TABLE IF NOT EXISTS reports (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  ttype      VARCHAR(10) NOT NULL CHECK (ttype IN ('post','user','msg')),
  tid        VARCHAR(40) NOT NULL,
  reporter   VARCHAR(40) NOT NULL,
  reason     VARCHAR(50) NOT NULL,
  detail     TEXT        NOT NULL DEFAULT '',
  snap       TEXT,                                   -- 채팅 신고: 신고 당시 메시지 사본 JSON
  status     VARCHAR(10) NOT NULL DEFAULT 'open' CHECK (status IN ('open','done','rejected')),
  note       TEXT,                                   -- 관리자 처리 메모
  created_at VARCHAR(30) NOT NULL,
  handled_at VARCHAR(30),
  FOREIGN KEY (reporter) REFERENCES users(id)
);

-- 사이트 공지 (📢). pin = 1 이면 맨 위 고정
CREATE TABLE IF NOT EXISTS notices (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  title      VARCHAR(100) NOT NULL,
  body       TEXT         NOT NULL,
  pin        TINYINT      NOT NULL DEFAULT 0 CHECK (pin IN (0,1)),
  uid        VARCHAR(40)  NOT NULL,
  created_at VARCHAR(30)  NOT NULL,
  updated_at VARCHAR(30),
  FOREIGN KEY (uid) REFERENCES users(id)
);

-- [새 공지] 누가 어떤 공지를 읽었는지 (📢 숫자 · 목록의 N 표시). 공지가 지워지면 같이 지워짐
CREATE TABLE IF NOT EXISTS notice_reads (
  uid VARCHAR(40) NOT NULL,
  nid INT         NOT NULL,
  PRIMARY KEY (uid, nid),
  FOREIGN KEY (uid) REFERENCES users(id),
  FOREIGN KEY (nid) REFERENCES notices(id) ON DELETE CASCADE
);
