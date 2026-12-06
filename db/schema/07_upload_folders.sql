-- 7. 업로드 폴더 나누기 (2026-12-06)
-- 예전에는 팀채팅 파일과 프로필 사진을 모두 uploads/ 한 폴더에 넣었음 → 이제 용도별로 나눔
--   uploads/library = 자료 라이브러리 · uploads/notice = 공지 첨부 · uploads/profile = 프로필 사진
-- 예전 DB의 files 표에는 folder 칸이 없으니 추가 (일단 library) → 공지가 가리키는 파일은 notice로 고침
-- 실제 파일을 새 폴더로 옮기는 일은 서버를 켤 때 lib/startup.js가 함 (이미 옮긴 파일은 그대로)
-- 새 DB는 04_team.sql에 folder 칸이 처음부터 있어서 아래 문장이 아무것도 안 함

ALTER TABLE files ADD COLUMN IF NOT EXISTS folder VARCHAR(10) NOT NULL DEFAULT 'library' CHECK (folder IN ('library','notice')) AFTER pid;
UPDATE files f JOIN team_nt n ON n.fid = f.id SET f.folder = 'notice' WHERE f.folder <> 'notice';
