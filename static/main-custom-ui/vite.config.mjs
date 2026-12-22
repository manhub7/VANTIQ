import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { resolve } from "path";

export default defineConfig({
  plugins: [react()],
  base: "./",
  build: {
    outDir: "build",
    emptyOutDir: true,
    rolldownOptions: {
      input: {
        "entry": resolve(import.meta.dirname, "jira-issue-panel.html"),
        "entry-2": resolve(import.meta.dirname, "jira-project-page.html"),
      },
    },
  },
});
