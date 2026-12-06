-- 6. 정리: 예전 DB에 남아 있는, 이제 쓰지 않는 칸을 지움 (2026-12-06)
-- 새 DB는 01~05의 CREATE TABLE에 이 칸들이 처음부터 없어서 아래 문장이 아무것도 안 함 (IF EXISTS)
-- 서버를 켤 때마다 실행되지만 한 번 지운 뒤에는 그대로임
--   contest_reqs.contest_id · handled_at : 등록 요청으로 만든 공모전 번호 · 처리 시각 (등록 결과는 🔔 알림으로 알려 줌)
--   contests.sub : 제출물 (화면에 보이지 않았음)
--   team_members.joined_at : 합류 시각
--   files.uid · size : 올린 사람 · 크기 (자료 · 공지에 올린 사람이 따로 있음)
--   team_chat_block.reason : 팀 채팅 제한 사유 (사유는 신고의 처리 메모와 제한받는 회원의 🔔 알림에 남음)
-- 외래 키가 걸린 칸은 외래 키를 먼저 지워야 칸을 지울 수 있음 (ibfk_2 = 예전 CREATE TABLE에서 두 번째 외래 키의 자동 이름)

ALTER TABLE contest_reqs DROP FOREIGN KEY IF EXISTS contest_reqs_ibfk_2;
ALTER TABLE contest_reqs DROP COLUMN IF EXISTS contest_id, DROP COLUMN IF EXISTS handled_at;
ALTER TABLE contests DROP COLUMN IF EXISTS sub;
ALTER TABLE team_members DROP COLUMN IF EXISTS joined_at;
ALTER TABLE files DROP FOREIGN KEY IF EXISTS files_ibfk_2;
ALTER TABLE files DROP COLUMN IF EXISTS uid, DROP COLUMN IF EXISTS size;
ALTER TABLE team_chat_block DROP COLUMN IF EXISTS reason;
