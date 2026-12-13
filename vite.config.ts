import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// base: "./" 让静态资源使用相对路径，兼容 GitHub Pages 项目页的子路径部署
export default defineConfig({
  plugins: [react()],
  base: "./",
});
