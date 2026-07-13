import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// base を相対パスにして GitHub Pages（プロジェクトページ）でもそのまま動くようにする
export default defineConfig({
  plugins: [react()],
  base: "./",
});
