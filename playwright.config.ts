import { defineConfig } from "@playwright/test";
import path from "path";

export default defineConfig({
  testDir: "./tests",
  timeout: 15_000,
  use: {
    baseURL: "http://localhost:8421",
    browserName: "chromium",
  },
  projects: [{ name: "chromium", use: { browserName: "chromium" } }],
  webServer: {
    command: `python3 -c "import http.server,os;os.chdir('${path.resolve(__dirname, "dist")}');s=http.server.HTTPServer(('',8421),http.server.SimpleHTTPRequestHandler);s.serve_forever()"`,
    port: 8421,
    reuseExistingServer: true,
  },
});
