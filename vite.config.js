import { defineConfig } from "vite";
import { sveltekit } from "@sveltejs/kit/vite";
import process from "node:process";
import { fileURLToPath } from "node:url";

// Build web do admin: o plugin do Tauri sai do bundle (troca por um stub). Sem a variável, nada muda.
const WEB = process.env.BUILD_WEB_ADMIN === "1";
const host = process.env.TAURI_DEV_HOST;

// https://vite.dev/config/
export default defineConfig(() => ({
  plugins: [sveltekit()],
  resolve: WEB
    ? { alias: { "@tauri-apps/api/core": fileURLToPath(new URL("./src/web/tauri-stub.ts", import.meta.url)) } }
    : undefined,
  // No dev do web, o Vite descobria os módulos do Firebase aos poucos e reotimizava no meio do carregamento,
  // misturando duas cópias de @firebase/component ("Component auth has not been registered yet").
  // Declarados aqui, são pré-empacotados juntos antes da primeira página.
  ...(WEB ? { optimizeDeps: { include: ["firebase/app", "firebase/auth", "firebase/firestore", "firebase/storage"] } } : {}),

  // Vite options tailored for Tauri development and only applied in `tauri dev` or `tauri build`
  //
  // 1. prevent Vite from obscuring rust errors
  clearScreen: false,
  // 2. tauri expects a fixed port, fail if that port is not available
  server: {
    port: 1420,
    strictPort: true,
    host: host || "127.0.0.1",
    hmr: host
      ? {
          protocol: "ws",
          host,
          port: 1421,
        }
      : undefined,
    watch: {
      // 3. tell Vite to ignore watching `src-tauri`
      ignored: ["**/src-tauri/**"],
    },
  },
}));
