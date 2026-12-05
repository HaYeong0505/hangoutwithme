-- 2. 공모전: 주요공모전 목록(관리자가 등록) · 회원의 등록 요청
-- 모집글은 여기 등록된 공모전만 고를 수 있음. 공모전을 지우면 그 공모전의 모집글도 같이 지워짐 (03_board.sql)

CREATE TABLE IF NOT EXISTS contests (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  t          VARCHAR(100) NOT NULL UNIQUE,           -- 이름
  h          VARCHAR(50)  NOT NULL DEFAULT '',       -- 주최
  p          VARCHAR(10)  NOT NULL DEFAULT '',       -- 접수 시작일 "2026-11-03"
  d          VARCHAR(10)  NOT NULL,                  -- 마감일
  info       TEXT NOT NULL DEFAULT '',               -- 소개
  who        VARCHAR(100) NOT NULL DEFAULT '',       -- 참가 대상
  prize      VARCHAR(200) NOT NULL DEFAULT '',       -- 시상
  sub        VARCHAR(200) NOT NULL DEFAULT '',       -- 제출물 (화면에는 안 보임)
  url        VARCHAR(300) NOT NULL DEFAULT '',       -- 요강 링크
  roles      TEXT NOT NULL DEFAULT '[]',             -- 참여 가능 직군 JSON 배열 (통째로만 읽음)
  created_at VARCHAR(30) NOT NULL,
  updated_at VARCHAR(30) NOT NULL
);

CREATE TABLE IF NOT EXISTS contest_reqs (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  uid        VARCHAR(40)  NOT NULL,
  title      VARCHAR(100) NOT NULL,
  url        VARCHAR(300) NOT NULL DEFAULT '',
  note       VARCHAR(100) NOT NULL DEFAULT '',
  status     VARCHAR(10)  NOT NULL DEFAULT 'open' CHECK (status IN ('open','done','rejected')),
  admin_note VARCHAR(100),                           -- 반려 사유 (요청한 회원에게 보임)
  contest_id INT,
  created_at VARCHAR(30) NOT NULL,
  handled_at VARCHAR(30),
  FOREIGN KEY (uid) REFERENCES users(id),
  FOREIGN KEY (contest_id) REFERENCES contests(id) ON DELETE SET NULL
);
