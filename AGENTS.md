# Repository Guidelines

## Project Structure & Module Organization
The repo centers on the `hens-sse` UTS plugin, three demo apps, and the local SSE server. `uniapp-sse-playground/uni_modules/hens-sse/` is the only hand-edited plugin source and the marketplace documentation source. `uniappx-sse-playground/` is the uni-app X example; `sse-uniapp-v3-demo/` is the legacy Vue3 example. Their embedded `uni_modules/hens-sse/` directories are generated copies and must not be edited directly. Native implementations live under the plugin's `utssdk/app-android/`, `utssdk/app-ios/`, and `utssdk/app-harmony/`; Web lives under `utssdk/web/`. `sse-server/` provides local streaming endpoints, `tests/` contains local and native regression entry points, `scripts/` contains maintenance scripts, and `docs/` stores platform build notes and verification records.

## Build, Test & Development Commands
- `cd sse-server && pnpm install && pnpm dev` — boots local streaming endpoints at `http://localhost:3000`.
- `node --test tests/*.test.mjs` — runs parser, Web, iOS UTF-8, and Harmony UTF-8 regression tests.
- `node scripts/check-uts-compile.mjs` — verifies Android/iOS UTS compilation for classic uni-app and uni-app x using the local HBuilderX compiler.
- `node scripts/sync-plugin.mjs` — copies the canonical plugin into the two other demo apps.
- `node scripts/sync-plugin.mjs --check` — verifies all embedded plugin copies are identical.
- Use HBuilderX to run `uniapp-sse-playground` for classic uni-app checks and `uniappx-sse-playground` for uni-app X checks.

## Coding Style & Naming Conventions
UTS, TS, and JS files use 2-space indentation, omit semicolons in UTS/TS style files where already done, use camelCase for functions, and PascalCase for exported types. Kotlin uses 4-space indentation; Swift follows Apple naming conventions. Match the existing platform file style rather than reformatting whole files.

## Testing Guidelines
Treat parser tests as the minimum regression gate, but they do not replace native bridge verification. For Android emulator testing use `http://10.0.2.2:3000`; for iOS simulator use `localhost`. Native acceptance instructions are in `tests/README.md`; capture reproducible manual notes as `TEST-<module>-<date>.md` under `docs/`.

## Commit & Pull Request Guidelines
Use conventional commits such as `fix: ios stream status` or `docs: plugin usage`. Keep commits scoped by concern where practical. PRs should summarize impact by platform, list tests run, and note any platform still requiring device validation.

## Security & Configuration Tips
Do not commit real API keys, tokens, or user data. The plugin must not enable global iOS arbitrary HTTP loads; ATS exceptions belong in host/demo projects and should be narrowly scoped. Android cleartext testing likewise belongs in demo network security configuration. Debug stream logs can contain sensitive response content and should not be enabled in production.
