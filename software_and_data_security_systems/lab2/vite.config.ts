import { solidStart } from "@solidjs/start/config";
import tailwindcss from "@tailwindcss/vite";
import { nitro } from "nitro/vite";
import path from "node:path";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [tailwindcss(), solidStart(), nitro()],
  ssr: { external: ["drizzle-orm"] },
  resolve: {
    alias: {
      "@root": path.resolve(__dirname),
    },
  },
});
