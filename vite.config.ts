import { defineConfig, loadEnv } from "vite";
import { replyTestPage } from "./src/features/reply-test/static-page";
import { launchSite } from "./src/launch/launch-site";
import { parseLaunchMode } from "./src/launch/launch-mode";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { componentTagger } from "lovable-tagger";

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => {
  // One switch for the whole site: see docs/reply-test/LAUNCH-MODE.md
  const launching = parseLaunchMode(loadEnv(mode, __dirname, "VITE_").VITE_LAUNCH_MODE) === "reply-test";
  return {
    server: {
      host: "::",
      port: 8080,
      hmr: {
        overlay: false,
      },
    },
    plugins: [react(), mode === "development" && componentTagger(), launching && launchSite(), replyTestPage()].filter(Boolean),
    resolve: {
      alias: {
        ...(launching && { "@/app-entry": path.resolve(__dirname, "./src/launch/LaunchApp.tsx") }),
        "@": path.resolve(__dirname, "./src"),
      },
    },
  };
});
