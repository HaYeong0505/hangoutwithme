<?php
// Adminer는 기본으로 "비밀번호 없는 로그인"을 막음 → root / 비밀번호 없음인 우리 DB를 보려면 이 파일로 허용 (개발용)
// 로그인 화면에서 비밀번호 칸을 비워 두면 됨. docs/docker.md의 Adminer 명령이 이 파일을 연결함
class AdminerNoPw extends Adminer\Plugin {
	function login($login, $password) { return true; }
}
return new AdminerNoPw;
