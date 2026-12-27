// The app that main.tsx starts: the full site.
//
// When VITE_LAUNCH_MODE=reply-test, vite.config.ts points this import at
// src/launch/LaunchApp.tsx instead. The two are swapped at build time so the launch
// build contains no course code, and the full build is unaffected by the launch code.
export { default } from "./App";
