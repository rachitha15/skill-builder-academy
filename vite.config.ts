import { defineConfig, loadEnv } from "vite";
import { replyTestPage } from "./src/features/reply-test/static-page";
import { briefingTestIncluded, briefingTestPage } from "./src/features/briefing-test/static-page";
import { parseStartDate } from "./src/features/challenge/start-date";
import { launchSite } from "./src/launch/launch-site";
import { parseLaunchMode } from "./src/launch/launch-mode";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { componentTagger } from "lovable-tagger";

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => {
  // One switch for the whole site: see docs/reply-test/LAUNCH-MODE.md
  const env = loadEnv(mode, __dirname, "VITE_");
  const launching = parseLaunchMode(env.VITE_LAUNCH_MODE) === "reply-test";
  parseStartDate(env.VITE_CHALLENGE_START_DATE); // Stops the build if the date is mistyped.
  // The second challenge, in previews only: see docs/briefing-test/README.md
  const briefingTest = launching && briefingTestIncluded(process.env);
  return {
    define: { "import.meta.env.VITE_BRIEFING_TEST": JSON.stringify(String(briefingTest)) },
    server: {
      host: "::",
      port: 8080,
      hmr: {
        overlay: false,
      },
    },
    plugins: [react(), mode === "development" && componentTagger(), launching && launchSite(), replyTestPage(), briefingTest && briefingTestPage()].filter(Boolean),
    resolve: {
      alias: {
        ...(launching && { "@/app-entry": path.resolve(__dirname, "./src/launch/LaunchApp.tsx") }),
        "@": path.resolve(__dirname, "./src"),
      },
    },
  };
});
