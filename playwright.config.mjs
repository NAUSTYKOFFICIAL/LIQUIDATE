import { defineConfig, devices } from "@playwright/test";
// Only Chromium is installable in this sandbox. The "iphone" project uses the iPhone 14 screen, touch and
// user agent (so all iPhone code paths run) on Chromium; real Safari still needs a check on a real iPhone.
const iphone = {...devices["iPhone 14"], browserName: "chromium", defaultBrowserType: "chromium"};
export default defineConfig({
  testDir: "tests/e2e",
  timeout: 60_000,
  expect: {timeout: 10_000},
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 2 : 0,   // CI runners are slower; a real bug still fails all 3 tries
  reporter: [["list"]],
  use: {baseURL: "http://localhost:4173", trace: "retain-on-failure", permissions: ["clipboard-read", "clipboard-write"]},
  webServer: {command: "node tests/server.mjs 4173", url: "http://localhost:4173/config.js", reuseExistingServer: true},
  projects: [
    {name: "android", use: {...devices["Pixel 7"]}, testIgnore: /autofill/},
    {name: "iphone", use: iphone, testIgnore: /autofill/},
    {name: "computer", testMatch: /autofill/},   // loads the real LiquiDate Autofill add-on into Chrome
    {name: "small-android", use: {...devices["Galaxy S8"]}, testMatch: /layout/}
  ]
});
