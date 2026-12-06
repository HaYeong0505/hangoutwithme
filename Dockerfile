# ===== 행아웃윗미 Docker 이미지 =====
# 한 파일에서 이미지 두 개를 만듦 (docker-compose.yml이 target으로 골라 씀)
#   api = Node(Express) 서버.  /api/... 에 답하고, 화면 파일(client/dist)도 갖고 있음 (관리자가 :3000으로 직접 접속할 때 필요)
#   web = Nginx.  화면 파일(client/dist)을 직접 보내고 /api/... 는 api 컨테이너로 넘김
# 설명: docs/docker.md

# ---- 1) 화면 빌드: React(Vite) → client/dist ----
FROM node:22-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY client ./client
RUN npm run build

# ---- 2) api: Node 서버 ----
FROM node:22-slim AS api
ENV NODE_ENV=production
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund
COPY server.js logo.png ./
COPY api ./api
COPY lib ./lib
COPY middleware ./middleware
COPY db ./db
COPY --from=build /app/client/dist ./client/dist
# 업로드 폴더: 이 안에 library · notice · profile 이 만들어짐 (볼륨으로 이어 붙임). node 계정이 쓸 수 있게 미리 만들어 둠
RUN mkdir -p /app/uploads && chown -R node:node /app/uploads
USER node
EXPOSE 3000
CMD ["node", "server.js"]

# ---- 3) web: Nginx ----
FROM nginx:stable-alpine AS web
COPY docker/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/client/dist /usr/share/nginx/html
COPY logo.png /usr/share/nginx/html/logo.png
EXPOSE 80
