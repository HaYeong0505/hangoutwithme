-- ===== DB 서버가 켜질 때마다 실행되는 SQL (docker-compose.yml의 --init-file) =====
-- root 계정을 "비밀번호 없음"으로 맞춤 (XAMPP와 같게: id root / pw 없음)
-- 예전에 비밀번호를 넣어 만든 DB 볼륨도 다음에 켜질 때 비밀번호 없음으로 바뀜 (데이터는 그대로)
-- 새 볼륨에서는 아직 root 계정이 없을 때 실행되므로 IF EXISTS로 건너뜀 (계정은 DB 이미지가 비밀번호 없이 만듦)
-- 안전: DB(3306)는 PC로 열지 않아서 같은 Compose 안의 api · 시드만 접속할 수 있음
ALTER USER IF EXISTS 'root'@'%' IDENTIFIED BY '';
ALTER USER IF EXISTS 'root'@'localhost' IDENTIFIED BY '';
FLUSH PRIVILEGES;
