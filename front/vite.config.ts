import { readFileSync } from "node:fs";
import babel from "@rolldown/plugin-babel";
import basicSsl from "@vitejs/plugin-basic-ssl";
import react, { reactCompilerPreset } from "@vitejs/plugin-react";
import { type Plugin, searchForWorkspaceRoot } from "vite";
import { defineConfig } from "vitest/config";

// HTTPS so phones on the LAN get a secure context (camera); scripts/generate-cert.sh makes a trusted pair.
const { SSL_CRT_FILE, SSL_KEY_FILE } = process.env;
const certificate =
  SSL_CRT_FILE && SSL_KEY_FILE ? { cert: readFileSync(SSL_CRT_FILE), key: readFileSync(SSL_KEY_FILE) } : undefined;

/** Moves the stylesheet from the head, where nothing is painted before it has come, to below index.html's splash. The app still waits for it. */
const splashBeforeStylesheet: Plugin = {
  name: "splash-before-stylesheet",
  apply: "build",
  transformIndexHtml: {
    order: "post",
    handler: (html) => {
      const links = html.match(/ *<link rel="stylesheet"[^>]*>\n?/g) ?? [];
      return links.reduce((page, link) => page.replace(link, ""), html).replace("  </body>", () => `${links.join("")}  </body>`);
    },
  },
};

export default defineConfig({
  plugins: [react(), babel({ presets: [reactCompilerPreset()] }), splashBeforeStylesheet, ...(certificate ? [] : [basicSsl()])],
  server: {
    host: true,
    port: 3001,
    https: certificate,
    proxy: { "/api": "http://127.0.0.1:8081" },
    // The import tests read the backend's export fixtures.
    fs: { allow: [searchForWorkspaceRoot(process.cwd()), "../back/test/fixtures"] },
  },
  build: {
    outDir: "build",
    rolldownOptions: {
      output: {
        // The libraries that change least get a chunk of their own, so a release keeps them cached.
        codeSplitting: {
          groups: [
            { name: "react", test: /node_modules[\\/](react|react-dom|scheduler|react-router|i18next|react-i18next)[\\/]/ },
          ],
        },
      },
    },
  },
  test: {
    globals: true,
    // On a busy machine a test that takes one second alone takes ten; one that hangs still fails.
    testTimeout: 15_000,
    hookTimeout: 15_000,
    // Each file gets a fresh context (globals, modules, DOM) in a worker that lives on, instead of a new process.
    // A context is never quite freed, so a worker past the limit is replaced.
    pool: "vmForks",
    vmMemoryLimit: "750MB",
    // The extension decides, so every file runs once, in one project; without a DOM in a `.test.ts`.
    projects: [
      {
        extends: true,
        test: { name: "logic", environment: "node", include: ["src/**/*.test.ts"], setupFiles: ["src/setupTests.ts"] },
      },
      {
        extends: true,
        // Not in node_modules, which worktrees may share.
        cacheDir: ".vitest",
        // The entry Node would get re-exports CommonJS, whose names the bundle below would lose.
        resolve: { alias: [{ find: /^@ant-design\/icons$/, replacement: "@ant-design/icons/es" }] },
        test: {
          name: "dom",
          environment: "jsdom",
          include: ["src/**/*.test.tsx"],
          setupFiles: ["src/setupTests.ts", "src/setupDom.ts"],
          deps: {
            optimizer: {
              // antd and its icons are 3,000 modules, and every file loads them anew; bundled they are a few.
              client: {
                enabled: true,
                include: ["antd", "antd/locale/de_DE", "antd/locale/en_US", "@ant-design/icons/es", "@ant-design/cssinjs"],
                exclude: ["react-dom", "react-dom/client"],
              },
            },
          },
        },
      },
    ],
    coverage: {
      provider: "v8",
      include: ["src/**/*.{ts,tsx}"],
      exclude: ["src/api/generated/**", "src/**/__fixtures__/**", "src/**/*.test.{ts,tsx}", "src/setupTests.ts", "src/setupDom.ts", "src/testUtils.tsx", "src/vite-env.d.ts"],
      reporter: ["text-summary", "html"],
      thresholds: { statements: 89, branches: 81, functions: 88, lines: 94 },
    },
  },
});
