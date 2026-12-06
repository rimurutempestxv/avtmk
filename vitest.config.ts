import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    globals: false,
    env: {
      NODE_ENV: "test",
      CMC_API_KEY: "",
      GEMINI_API_KEY: "",
      DATABASE_URL: "",
      TELEGRAM_BOT_TOKEN: "",
      ENABLE_DEMO_MODE: "true",
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "."),
    },
  },
});
