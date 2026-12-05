// [React 빌드 설정] Vite가 client/src의 React 코드를 묶어서 client/dist로 내보냄
//   npm run build  → client/dist (server.js · Nginx가 이 폴더를 보여 줌)
//   npm run dev    → http://localhost:5173 (코드 고치면 바로 반영. /api 요청은 3000번 서버로 넘김)
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  root: __dirname,
  base: "/",
  plugins: [react()],
  build: { outDir: "dist", emptyOutDir: true },
  server: { port: 5173, proxy: { "/api": "http://localhost:3000", "/logo.png": "http://localhost:3000" } },
});
