# 🐳 Docker로 실행하기

[← 목차](README.md)

**2026-12-06 Docker 컨테이너화 (react 가지).** DB · 서버 · 웹을 컨테이너 3개로 나눠 `docker compose` 한 번으로 켬. 파일: `Dockerfile` · `docker-compose.yml` · `docker/nginx.conf` · `docker/db-init.sql` · `.dockerignore`

**DB 계정: XAMPP처럼 id `root` / 비밀번호 없음.** (DB는 PC로 열지 않아서 같은 Compose 안의 api · 시드만 접속)

---

## 구조와 켜지는 순서

```
 ① db  (mariadb:10.4)  ── 처음 한 번 db/schema/01~07.sql 이 번호 순서로 실행 → 표 29개 생김
        │ healthcheck 통과 (= 표 만들기까지 끝남)
        ▼
 ② api (Node · Express) ── /api/... 에 답함. 127.0.0.1:3000 (관리자는 여기로 직접 접속)
        │ healthcheck 통과
        ▼
 ③ web (Nginx)          ── 화면 파일을 직접 보내고 /api/... 는 api로 넘김. 127.0.0.1:80
```

| 컨테이너 | 이미지 | 하는 일 | PC에 여는 포트 |
|---|---|---|---|
| `db` | `mariadb:10.4` (XAMPP와 같은 버전) | 데이터 저장. 표는 `db/schema/*.sql`을 DB가 직접 실행해서 만듦 | **없음** (3306은 열지 않음. root라 위험) |
| `api` | `Dockerfile`의 `api` | Node 서버 + 화면 파일(`client/dist`) | `127.0.0.1:3000` |
| `web` | `Dockerfile`의 `web` | Nginx. 화면 파일은 직접, `/api/`는 api로 | `127.0.0.1:80` |

- **포트는 모두 `127.0.0.1`로만 열림** → 같은 와이파이의 다른 컴퓨터는 못 들어옴. 밖에서는 Cloudflare 터널(`cloudflared tunnel --url http://localhost:80`)로만
- **데이터는 볼륨에 저장**: `db-data`(DB) · `uploads`(업로드 파일). 컨테이너를 지워도(`docker compose down`) 남음
- **화면은 이미지 안에 들어감**: `Dockerfile`이 React를 빌드(`npm run build`)해서 `api`와 `web` 이미지에 넣음. PC에 Node가 없어도 됨

## 처음 켜기

필요한 것: Docker Desktop. (XAMPP · Node는 필요 없음)

```powershell
docker compose up --build -d
```
이미지를 만들고 db → api → web 순서로 켬 (`npm run docker:up`도 같은 명령). 처음엔 이미지를 받느라 몇 분 걸림. **`.env`가 없어도 켜짐** (DB는 root / 비밀번호 없음).

시드 데이터는 **서버가 넣지 않음** → 필요할 때 따로 (아래)

```powershell
docker compose run --rm seed-contests
```

접속: <http://localhost> (web) · 끄기 `npm run docker:down` · 로그 `npm run docker:logs`

## 시드 데이터 (따로 넣기)

서버는 시작할 때 아무 데이터도 넣지 않음. 비어 있으면 서버 창에 `[안내]`로 방법을 알려 줌.

| 넣을 것 | Docker | 이 PC에서 직접(XAMPP) | 설명 |
|---|---|---|---|
| **공모전** | `npm run docker:seed` | `npm run seed:contests` | `db/seed.js`의 `CONTESTS` 중 **아직 안 넣은 것만** 넣음. 여러 번 실행해도 안전. 지운 것은 되살아나지 않음 |
| **관리자 계정** | `docker compose run --rm -e ADMIN_PW=비밀번호 seed-admin` (또는 `.env`에 `ADMIN_PW=…` 적고 `npm run docker:seed:admin`) | `npm run seed:admin` | `ADMIN_PW` 필수. 관리자가 이미 있으면 아무것도 안 함 |

- 공모전을 더 넣고 싶으면 `db/seed.js`의 `CONTESTS`에 적고 `npm run docker:seed`를 다시 실행 (이미지를 다시 만들어야 하므로 `npm run docker:up` 한 번 → 그다음 seed)
- 시드 서비스는 평소 `up`에는 안 켜지는 `seed` 프로필 (`docker compose run`으로만 실행)

## 관리자 로그인

- **web(80번)을 거치면 관리자 로그인이 막힘** (Cloudflare 터널로 들어오는 요청과 같게). 관리자는 **<http://localhost:3000>** 으로 접속
- 컨테이너 안의 Node는 PC에서 들어온 접속을 `127.0.0.1`이 아니라 도커 게이트웨이(사설 IP)로 봄 → 그냥 두면 "이 PC에서 접속"으로 인식하지 못함. 그래서 `docker-compose.yml`이 **`TRUST_DOCKER_HOST=1`**을 켜고, `middleware/auth.js`의 `isLocal`이 이때만 사설 IP도 허용
- 그래도 안전한 이유: ① 3000번 포트는 `127.0.0.1`로만 열려 PC 밖에서는 못 들어옴 ② web(Nginx)을 거친 요청은 `X-Forwarded-For`가 **항상** 붙어서 막힘 ③ `Host`가 localhost가 아니어도 막힘
- 확인한 것: `localhost:3000` 직접 → 200 / web 경유 → 401 / `X-Forwarded-For` 붙이면 → 401 / `Host`를 바꾸면 → 401

## 설정 (`.env`)

| 이름 | 기본값 | 설명 |
|---|---|---|
| `WEB_PORT` | `80` | web을 여는 PC 포트. 이미 80번을 쓰는 게 있으면(예: `npm run nginx:start`, XAMPP Apache) 다른 값으로 |
| `API_PORT` | `3000` | api를 여는 PC 포트. 이미 `npm start`를 켜 뒀으면 다른 값으로 |
| `MAIL_USER` · `MAIL_PASS` · `MAIL_FROM_NAME` | (없음) | 메일. `.env`에 있으면 api가 읽음 ([mail.md](mail.md)). 없으면 메일만 꺼짐 |
| `ADMIN_PW` · `ADMIN_ID` · `ADMIN_EMAIL` | (없음) | 관리자 시드가 읽음 |

- **DB 비밀번호는 없음 (root / 빈칸):** `docker-compose.yml`이 정함. `.env`의 `DOCKER_DB_*` 줄은 이제 안 씀 (지워도 됨)
- **안전한 이유:** DB(3306)는 PC로 열지 않아서 같은 Compose 안의 `api` · 시드만 접속함. 3306을 `ports`로 열면 안 됨
- **예전에 비밀번호를 넣어 만든 볼륨:** DB가 켜질 때마다 `docker/db-init.sql`(`--init-file`)이 root를 비밀번호 없음으로 바꿈 → `docker compose up -d` 한 번이면 됨. 데이터는 그대로
- `.env`는 이미지에 **넣지 않음**(`.dockerignore`). 컨테이너가 켜질 때 `docker-compose.yml`이 값을 넘겨 줌. DB 접속 정보(`DB_HOST=db` 등)는 compose가 정하므로 `.env`의 XAMPP용 `DB_*`는 컨테이너에 영향 없음
- 같은 PC에서 **XAMPP 방식과 Docker 방식을 동시에 켜면** 포트(80 · 3000)가 겹침. 하나만 켜거나 `WEB_PORT` · `API_PORT`를 바꾸기

## 표 만들기가 두 번 일어나는 것처럼 보이는데?

- ① **db 컨테이너**가 처음 켜질 때 `db/schema/*.sql`을 실행 (데이터 볼륨이 비어 있을 때 **한 번만**). 한글이 들어 있는 `CHECK` 값이 깨지지 않게 DB를 `--skip-character-set-client-handshake`로 켬
- ② **api 서버**도 켤 때 같은 SQL을 `CREATE TABLE IF NOT EXISTS`로 실행하지만 이미 있으면 아무것도 안 함. 이것은 **이미 데이터가 있는 DB를 새 코드로 올릴 때**(예: `06_cleanup.sql`로 안 쓰는 칸을 지우는 변경) 필요해서 남겨 둠

## 데이터 다루기

| 하고 싶은 것 | 명령 |
|---|---|
| DB에 들어가 보기 | `docker compose exec db mysql -uroot hangoutwithme` |
| Adminer로 보기 | `docker run -d --rm --name adminer-nopw --network hangoutwithme_default -p 127.0.0.1:8089:8080 -v "${PWD}\docker\adminer-nopw.php:/var/www/html/plugins-enabled/nopw.php:ro" adminer` → <http://localhost:8089> 에서 서버 `db` · 사용자 `root` · 비밀번호 **빈칸**. 다 보면 `docker stop adminer-nopw`. (Adminer는 기본으로 빈 비밀번호 로그인을 막아서 [docker/adminer-nopw.php](../docker/adminer-nopw.php)로 허용. 이 파일 없이 켠 Adminer는 "비밀번호 없이 접속 불가"가 뜸) |
| 백업 (DB) | `docker compose exec -T db mysqldump -uroot hangoutwithme > backup.sql` |
| 백업 (업로드) | `docker run --rm -v hangoutwithme_uploads:/u -v ${PWD}:/b alpine tar czf /b/uploads.tgz -C /u .` |
| XAMPP의 기존 데이터를 가져오기 | `mysqldump -u root hangoutwithme > old.sql` 후 `Get-Content old.sql -Raw | docker compose exec -T db mysql -uroot hangoutwithme` (표가 이미 있어도 덤프가 `DROP TABLE`로 덮어씀) |
| 기존 업로드 파일(`uploads/` 폴더)을 볼륨에 넣기 | ① `docker compose create api` ② `docker compose cp uploads/. api:/app/uploads/` ③ `docker compose run --rm --no-deps -u root api chown -R node:node /app/uploads` ④ `docker compose up -d` (켤 때 서버가 `library` · `notice` · `profile` 폴더로 나눠 옮김) |
| **전부 지우고 처음부터** | `docker compose down -v` (볼륨까지 삭제. **데이터가 모두 사라짐**) |

- ③번(`chown`)을 빼면 안 됨: `docker cp`가 `/app/uploads` 폴더의 주인을 root로 바꿔서 서버(node 계정)가 파일을 옮기지 못함. 그래도 서버는 꺼지지 않고 `[업로드] … 옮기지 못했어요`만 알려 줌
- **이 PC에서 실제로 옮긴 기록 (2026-12-06):** XAMPP의 `hangoutwithme`를 `mysqldump`로 받아 Docker DB에 넣음 → 표 29개 줄 수가 모두 같음(회원 5 · 공모전 16 · 모집글 1 …). XAMPP 쪽은 읽기만 했고 그대로 있음 (백업으로 남음)
- DB와 업로드 파일은 **짝으로** 백업 (DB만 있으면 파일이 없고, 파일만 있으면 어느 팀의 것인지 모름)
- 표 정의 SQL을 고쳐도 이미 만들어진 볼륨에는 `db`가 다시 실행하지 않음 → 새로 만들려면 `docker compose down -v` 후 다시 `up`, 또는 api의 `createSchema`(위 ②)가 처리하도록 `IF NOT EXISTS`/`ADD COLUMN IF NOT EXISTS`로 쓰기

## 확인한 것 (2026-12-06, Docker Desktop 29 · Compose 5.8)

- db → api → web 순서로 healthy 되며 켜짐. `01~07.sql`이 번호 순서로 실행되어 **표 29개**, 문자셋 `utf8mb4_bin`, `team_lib`의 한글 `CHECK('이미지','PDF','링크')` 정상
- 시드 전에는 공모전 0개 → `seed-contests` 후 15개, 다시 실행하면 0개 추가. `seed-admin`은 `ADMIN_PW` 없으면 실패
- web 경유로 가입 · 모집글 · 자료 파일 · 프로필 사진 업로드 → api 컨테이너의 `/app/uploads/library` · `profile`에 저장. 5MB 넘는 사진은 Node의 안내가 그대로 옴
- `docker compose down` 후 다시 `up` → 로그인 · 사진 · 파일 모두 유지 (DB 표 만들기 SQL은 다시 안 돌아감)
- 브라우저로 <http://localhost:8080> 접속 → 공모전 15개 표시
- **확인하지 못한 것:** Cloudflare 터널 연결, 메일 보내기(테스트에서는 `.env` 없이 켬), 다른 PC에서 접속
