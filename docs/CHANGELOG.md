# Changelog

## [1.7.2] - 12/31/2026

### Changed

- Updated CloudCLI to 1.37.13 with the HolyClaude account controls, session revocation, proxy support, plugins and notification hooks preserved.
- Updated Node to 26.15.1, Python to 3.15.3, the Go builder to 1.27.5, and Claude Code to 2.1.358. Claude Code 2.1.358 supports the Claude Opus 5.6 and Claude Sonnet 5.6 models.
- Updated the source and release workflow scanners to Syft 1.58.0 and Grype 0.124.0 for the current Grype database schema.

### Security

- Refreshed official source and package input bindings. Accepted upstream vulnerability findings remain visible and unresolved. Retained legacy artifacts stay identified separately.

## [1.7.1] - 12/01/2026

### Changed

- Updated CloudCLI to 1.37.11 with HolyClaude account controls, session revocation, proxy support, plugins and notification hooks.
- Updated Node to 26.14.0, Python to 3.15.2, the Go builder to 1.27.4, and the bundled AI, deployment, developer and document tools. PyMuPDF 2.2 uses ONNX Runtime 1.32.0 built from its verified, unmodified release source.
- Updated Pi Coding Agent to 1.7.0. Azure profiles use the new `azure` provider ID. The [migration helper](pi-profile-migration.md) copies supported profiles into a new directory; custom extensions need separate review.
- Made FFmpeg 9.1 the Full-image default. The legacy commands remain under `/usr/bin` for removed filters, old native DNN models and older drivers. The new NVIDIA codec headers require Linux driver 610.0 or newer. See [dependency updates](official-dependency-updates.md) for command and model changes.
- Updated Chromium, matched the Node and Python Playwright drivers, and refreshed the optional Docker CLI and Compose packages.

### Fixed

- Release timing reports handle skipped matrix placeholders without hiding failed or cancelled jobs.

### Security

- Refreshed official source and package input bindings. Removed obsolete dependency overlays where official releases now provide the required versions.
- Accepted upstream vulnerability findings remain visible and unresolved. Retained legacy artifacts stay identified separately.

## [1.7.0] - 11/16/2026

### Changed

- Updated the Node runtime to 26.13.1, Claude Code to 2.1.325, Gemini CLI to 0.68.0 and Codex to 0.169.0 from verified official inputs.
- Updated Apprise to 2.2.0 while preserving existing email PGP notification URLs and explicit `pgppub` values.
- Updated Docker login to 4.8.0. Release qualifications reuse successful native builds by exact digest, and per-target registry caches preserve unchanged installation layers between releases.

### Security

- Refreshed immutable-input and upstream-advisory review. Corrected the recorded Uvicorn wheel/source and tree-sitter-language-pack source archive hashes against official artifacts without changing those package versions.
- Kept retained CloudCLI features, custom builders and existing security overlays unchanged. Accepted upstream vulnerability findings remain visible and unresolved.
All notable changes to HolyClaude will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/), and this project adheres to [Semantic Versioning](https://semver.org/).

## [1.6.9] - 11/05/2026

### Changed

- Updated Node to 26.13.0, Claude Code to 2.1.318, Gemini CLI to 0.67.0, Codex to 0.166.0, OpenCode to 1.19.5 and Junie to 4011.1 from official upstream releases.
- Updated Python to 3.14.10 and Debian Chromium to 156.0.8078.79 on AMD64 and ARM64.
- Aligned Node and Python Playwright at 1.64.1 and refreshed compatible developer, notification and document tools. Existing CloudCLI features and retained third-party patches remain unchanged.

### Security

- Added origin checks for the Node binary bundled in Python Playwright, binding its version, architecture, file hash and image layer to the reviewed official wheel.
- Renewed immutable-input evidence and updated Syft to 1.56.0 and Grype to 0.121.1. Upstream vulnerability findings remain visible as accepted findings, not fixes.

## [1.6.8] - 10/26/2026

### Changed

- Updated the Node and Python base images, Chromium to 156.0.8078.47, Claude Code, Junie, GitHub CLI, scanner tooling and compatible npm and Python packages from checksum-bound official upstream artifacts.
- Kept the existing Go 1.27.1 builder for custom esbuild binaries; a toolchain update is deferred to avoid changing those third-party build outputs.
- Removed the Prisma `mysql2` and PM2 `js-yaml` replacement steps because Prisma 7.10.1 and PM2 7.1.0 now carry the fixed dependency versions in their official package trees.
- Kept Node and Python Playwright aligned at 1.64.0 and retained the existing CloudCLI features, notices and FFmpeg security patches without adding new third-party source patches.

### Security

- Renewed the immutable input inventory for v1.6.8 and kept runtime assertions for the upstream Prisma and PM2 dependency trees.
- Updated Syft to 1.55.0 and Grype to 0.121.0. Dependency reports still list accepted upstream vulnerabilities with their installed versions. These remain unresolved.

## [1.6.7] - 10/14/2026

### Changed

- Updated Node to 26.12.0, Claude Code to 2.1.300, Gemini CLI to 0.64.0, Junie to stable 3659.4 and OpenCode to 1.19.0.
- Updated Chromium to 155.0.8059.39 and aligned Node and Python Playwright at 1.64.0.
- Updated compatible developer, deployment, Python and optional Docker client tools from official upstream packages.
- Added disk and swap capacity preparation to published Full-image monitoring before scanner installation, with disk and memory diagnostics retained in the job log.
- Updated Azure CLI to 2.91.0 while retaining its strict embedded-runtime probes.
- Kept Go, CloudCLI, Vercel CLI and Pi Coding Agent at their qualified compatibility baselines. See [deferred replacements](official-dependency-updates.md).

### Security

- Renewed immutable input bindings for v1.6.7 while preserving accepted upstream findings as unresolved until fresh candidate scans evaluate the new images.
- Kept historical Chromium review decisions bound to their original package version instead of carrying them into Chromium 155.

### Fixed

- Made immutable-input validation reject stale or untracked Docker and workflow references, including mismatched GitHub Action versions and commit pins.

## [1.6.6] - 10/10/2026

### Changed

- Updated Node to 26.11.1, Claude Code to 2.1.296, Gemini CLI to 0.63.0, Codex to 0.162.1, Junie to stable 3579.5 and OpenCode to 1.18.35.
- Updated compatible developer and deployment tools from official upstream packages.
- Retired EAS and Netlify dependency replacements. Both tools keep their official package trees.
- Updated Syft to 1.54.1, Grype to 0.120.1 and the artifact upload and download actions to 7.0.2 and 8.0.2.
- Kept CloudCLI account controls, session revocation, reverse-proxy paths, notifications and existing plugin artifacts unchanged. See [deferred replacements](official-dependency-updates.md).

### Fixed

- Bound release validation to the published v1.6.5 parent while preserving the separate v1.6.4 retained-artifact checks.
- Corrected the contributor guide to describe the Dockerfile's multiple build stages.

### Security

- Continued dependency scans with accepted upstream findings reported as unresolved. Source checks, native runtime tests, artifact integrity and promotion checks remain blocking.

## [1.6.5] - 10/06/2026

### Changed

- Updated Node to 26.10.0 and compatible AI CLI, developer-tool and Python packages from official upstream releases.
- Updated Vercel to official 62.4.0 and Apprise to 2.0.1. Kept legacy email encryption settings working in the notification integration.
- Added source checks for pull requests and master, plus scheduled released-image dependency scans.
- Added weekly Docker and GitHub Actions dependency update checks.
- Kept the existing CloudCLI and plugin artifacts while official replacements lack the required account, reverse-proxy and notification features. See [deferred replacements](official-dependency-updates.md).

### Fixed

- Corrected the ARM-native build roadmap status and the optional Docker-client image examples.
- Excluded local execution state from Git and Docker build contexts.
- Kept the historical Junie applicability guard separate from current-release runtime checks.
- Fixed Linux advisory checks that could fail when a library lookup closed its output pipe early.

### Security

- Dependency scans now retain accepted upstream vulnerabilities with raw severity, installed versions and available fixes. Acceptance does not mean fixed. Retained modified third-party components are identified separately from official releases.
- Kept HolyClaude source checks, artifact integrity, native runtime tests and promotion checks blocking. Historical v1.6.4 approvals remain unchanged.

## [1.6.4] - 10/02/2026

### Changed

- Updated Claude Code to 2.1.287 and OpenAI Codex to 0.160.0 using the verified AMD64 and ARM64 release inputs.
- Updated Junie to stable 3419.26 using checksum-verified AMD64 and ARM64 release archives.
- Updated Wrangler to 4.146.0 in the Full image.
- Pinned Debian Chromium 154.0.8037.92 for AMD64 and ARM64.
- Updated the application Python runtime to 3.14.8 using the official multi-architecture image digest.
- Removed redundant Debian Python packages from the Slim image; the application still uses Python 3.14.8.
- Updated Azure CLI's bundled PyJWT to 2.15.1 and urllib3 to 2.8.0 in the Full image.

### Security

- Accepted the exact Critical and High findings recorded for the native Full and Slim AMD64 and ARM64 v1.6.4 images through October 4, 2026, including findings in HolyClaude's custom FFmpeg build and bundled tool dependencies. CoderLuii approved this v1.6.4-only exception. Raw severity, unresolved or fixable status, and digest-bound evidence remain unchanged; any new or changed finding still blocks publication. This acceptance does not claim that an affected component is fixed, safe, or harmless. See the [accepted-risk manifest](../security/v1.6.4-accepted-risk.json) and [Debian review deferral](../security/v1.6.4-release-security-deferral.json) for the recorded scope and expiration.

## [1.6.3] - 09/24/2026

### Changed

- Updated Debian Chromium to 153.0.8010.52 using checksum-pinned Bookworm security packages for AMD64 and ARM64.
- Updated Claude Code to 2.1.281, Gemini CLI to 0.61.0, Codex to 0.156.1, OpenCode to 1.18.32, and Atuin to 18.23.0.
- Updated pnpm to 12.6.0, Vite to 8.3.1, ESLint to 10.11.0, and Prettier to 3.9.9.

### Security

- Updated Bookworm `libde265-0` to `1.0.11-1+deb12u3` and retired the reviews tied to its previous package version.
- Temporarily accepted nine newly reported High advisories in installed Bookworm packages through October 1, 2026. The exact packages, versions, image variants, and expiration are recorded in [security reviews](https://github.com/CoderLuii/HolyClaude/blob/v1.6.3/security/advisory-reviews.json); the affected packages are not claimed to be fixed.

## [1.6.2] - 09/18/2026

### Changed

- Updated Node to 26.9.0, Claude Code to 2.1.276, Codex to 0.155.0, Gemini CLI to 0.60.0, OpenCode to 1.18.31, Cursor Agent to `2026.09.15-d2fe57e` and Junie to stable 3196.5.
- Updated pnpm to 12.4.2, Prettier to 3.9.8, Wrangler to 4.134.0, Vercel CLI to 59.23.1, Netlify CLI to 27.8.0 and EAS CLI to 24.7.0.
- Updated GitHub CLI to 2.101.0, pandas to 3.0.6, tree-sitter-language-pack to 1.20.0 and Python Playwright to 1.63.0.
- Updated Debian Chromium to 153.0.8010.47 using the checksum-pinned Bookworm security packages for AMD64 and ARM64.
- Updated `libevent-core-2.1-7` to Debian's `2.1.12-stable-8+deb12u1` Bookworm security build for AMD64 and ARM64, replacing the temporary records for the vulnerabilities fixed by that package.
- Updated the pinned brace-expansion and ip-address overlays, plus the Docker build actions and SBOM scanners.

### Fixed

- Aligned CloudCLI's copied `better-sqlite3` 12.11.1 metadata with its official Node 26 engine range while retaining the same registry artifact and integrity.
- Normalized CloudCLI's generated shrinkwrap permissions so its checksum-bound bundle reproduces identically on Windows and Linux builders.
- Covered Vercel CLI's hoisted and nested `tar` copies and the complete `smol-toml` owner graph with exact fail-closed checks before applying the pinned overlays.

### Security

- Renewed temporary acceptance through September 25, 2026 for previously reviewed High findings that remain in the updated bundle. Exact components, paths and deadlines are recorded in the [security reviews](https://github.com/CoderLuii/HolyClaude/blob/v1.6.2/security/advisory-reviews.json).

## [1.6.1] - 09/14/2026

### Added

- Added an opt-in Full-derived recipe for Docker CLI 29.8.0 and Compose 5.5.1. The stock Full and Slim images still omit Docker Engine and the Docker client.
- Added a read-only Synology diagnostic for `Too many levels of symbolic links`. It inspects the stopped container's actual bind source without changing saved state; existing link loops still need a separate recovery step.

### Changed

- Updated Claude Code to 2.1.270 and Cursor Agent to `2026.09.10-fd3934a`. Switched Junie to the official stable 3196.4 release.
- Updated pnpm to 12.4.1, Wrangler to 4.131.2, Vercel CLI to 59.16.0, Netlify CLI to 27.6.0 and EAS CLI to 24.3.0.
- Updated fzf to 0.74.4, tqdm to 4.70.1, tree-sitter-language-pack to 1.19.1, matplotlib to 3.11.2 and Uvicorn to 0.53.0.
- Updated the pinned dependency overlays for Cursor Agent's Piscina, CloudCLI's nanoid and fast-uri, and Vercel's smol-toml.

### Security

- The affected Bookworm `libde265` packages remain unfixed and are temporarily accepted through September 17, 2026. The exact package, path, variant and architecture scope is in the [security reviews](https://github.com/CoderLuii/HolyClaude/blob/v1.6.1/security/advisory-reviews.json).

## [1.6.0] - 09/11/2026

### Added

- Bundled nano, ShellCheck, Mike Farah's yq, DNS utilities, MariaDB's MySQL-compatible clients, pytest, pytest-asyncio, flake8, aiomqtt and aiohttp in both image variants.
- Added Atuin without enabling its shell hook, signing in, or turning on sync.
- Made `.bash_aliases` persist through the existing `.claude` mount.

### Changed

- Updated Claude Code to 2.1.268, Gemini CLI to 0.59.0, Codex to 0.154.0, Cursor Agent to `2026.09.08-6caf4ff`, Junie to 3220.1, OpenCode to 1.18.30 and Pi Coding Agent to 0.85.1.
- Updated Node to 26.8.2, the Go builder to 1.27.1, GitHub CLI to 2.100.0, Debian Chromium to 152.0.7977.82 and Node Playwright to 1.63.0. Python Playwright remains 1.62.0 and uses the same packaged browser.
- Updated pnpm to 12.3.4, ESLint to 10.10.0, Vite to 8.3.0, Wrangler to 4.131.0, Vercel CLI to 59.15.1, Netlify CLI to 27.5.2 and EAS CLI to 24.0.0.
- Updated WeasyPrint to 70.0, CairoSVG to 2.9.1, lxml to 6.1.3 and NumPy to 2.5.3.
- Updated Web Terminal to 1.1.0 with its pinned dependency lock.
- Updated HolyClaude's bundled CloudCLI to 1.37.3.
- Retained official packages with affected, unfixed upstream vulnerabilities, including Critical Chromium findings. The newly accepted risks are approved only through September 17, 2026; exact scope and deadlines are recorded in the [security reviews](https://github.com/CoderLuii/HolyClaude/blob/v1.6.0/security/advisory-reviews.json).

### Fixed

- Applied Bookworm package updates during the build, including the PCRE2 security update to `10.42-1+deb12u1`.
- Updated PM2/Vercel js-yaml to 4.3.2, CloudCLI js-yaml to 3.15.2, Vercel smol-toml to 1.7.1, and Wrangler/Netlify Sharp to 0.35.4 with matching native bindings.
- Updated Marp's nested xmldom package to 0.9.12 to fix XML serialization and parsing vulnerabilities.
- Fixed password-change session cleanup so active authenticated WebSocket sessions close and open browser tabs sign out without reconnect loops.
- Added a specific startup error when a broad home-directory mount hides Claude's executable, with recovery instructions that keep the original files as a backup.
- Added persistence-path checks before UID/GID remapping to stop on unsafe link layouts without deleting configuration. Valid user-managed CLI directory links remain untouched.
- Clarified the supported persistence paths for CLI state, workspaces, Bash aliases and the separate CloudCLI account database.

## [1.5.9] - 09/02/2026

### Fixed
- Normalized tracked Markdown files to LF line endings and added a repository rule to keep them consistent.
- Updated new and persisted Codex configurations to use the current `hooks` feature flag without overwriting an existing setting.

## [1.5.8] - 09/01/2026

### Changed
- Updated the build and runtime stack to Go 1.27.0, Node 26.8.1, Python 3.14.7, npm 12.0.2, fzf 0.74.3, Debian Chromium 151.0.7922.173, Azure CLI 2.90.0, and GitHub CLI 2.99.0.
- Updated Claude Code to 2.1.258, Gemini CLI to 0.58.0, Codex to 0.152.1, Cursor Agent to build `2026.08.31-4057e58`, Junie to 3126.1, OpenCode to 1.18.26, and Pi Coding Agent to 0.84.4. TaskMaster AI remains current at 0.43.1.
- Updated CloudCLI to 1.37.2 while preserving the existing account management, browser, base-path, Codex, notification, and two-plugin integrations.
- Updated the pinned JavaScript, Python, deployment, database, browser, and release-tool inputs recorded in the Dockerfile and release contracts. Node Playwright 1.62.1 and Python Playwright 1.62.0 now use an explicit independent-version contract against the same packaged Chromium.
- Updated Syft to 1.51.1, Grype to 0.118.0, Docker Buildx setup to 4.3.0, immutable checksums, notices, and release contracts for v1.5.8.

### Fixed
- Made the CloudCLI 1.37.2 artifact reproducible under npm 12 by generating and consuming its committed production shrinkwrap.
- Removed the obsolete Netlify image-size and Azure cryptography backports after the upgraded parent packages no longer required those downstream patches.
- Moved the runtime Python packages to the pinned Python 3.14.7 base and updated NumPy to 2.5.2.
- Kept the Bookworm FFmpeg security backport and its exact source and patch verification.

## [1.5.7] - 08/12/2026

### Changed
- Updated Node to 26.7.0, Playwright to 1.62.0, tsx to 4.23.12, pnpm to 11.21.0, Vite to 8.2.1, esbuild to 0.28.2, and ESLint to 10.8.1. Retained npm 11.19.0 because npm 12 rejects CloudCLI's verified shrinkwrap, and retained TypeScript 6.0.3 because the 7.0.2 native binary carries fixed-version Go findings.
- Updated CloudCLI's nested nanoid, ip-address, fast-uri, and js-yaml packages. Updated the compatible Undici, Nanoid, and js-yaml copies bundled by Wrangler, Pi, EAS, PM2, and Vercel.
- Pinned the retained Azure CLI package version at the installer boundary.

### Fixed
- Restored rollback evidence into the directory consumed by the release workflow.
- Retried only the CloudCLI browser snapshot once while preserving first-attempt diagnostics.
- Backported the upstream image-size fixes used by Netlify for malformed ICNS, HEIF, and JXL files.
- Backported the upstream FFmpeg fixes for CVE-2026-70628 and CVE-2026-70632 into the Bookworm package set.
- Backported the upstream cryptography fixes for GHSA-jwv3-5hgf-82ww and GHSA-g6cj-pr64-35w5 into Azure CLI's Python environment.

## [1.5.6] - 08/02/2026

### Changed
- Corrected the HolyCode Cloud README callout and preserved its `?ref=hclaude-readme` attribution link.

## [1.5.5] - 08/02/2026

### Added
- Persisted global Git configuration, XDG Git configuration, and GitHub CLI authentication through the existing `./data/claude` mount.
- Added recreation, migration, conflict, override, restrictive-mode, rootless, and token-redaction coverage for the Git and GitHub CLI persistence path.

### Changed
- Updated Node to 26.5.1, GitHub CLI to 2.97.0, npm to 11.19.0, Vite to 8.2.0, Wrangler to 4.116.0, OpenCode to 1.18.10, and Python Markdown to 3.10.3.
- Updated Debian Chromium to 151.0.7922.71 for both image architectures after the Bookworm security builds became available.
- Rebuilt CloudCLI 1.36.3 under the release Node/npm environment with a refreshed compatible production dependency tree. CloudCLI 1.37.0 remains deferred because its modular refactor does not accept HolyClaude's current account and runtime patches.
- Replaced Cursor Agent's bundled Node runtime with HolyClaude's patched Node 26.5.1 runtime and applied checksum-bound compatible updates for vulnerable transitive packages without changing the owning CLI major versions.
- Removed the unused `pdfkit` Python package.
- Updated the release workflow inputs, strict architecture selection, immutable inputs, notices, documentation, and release evidence for v1.5.5.

### Fixed
- Kept `git config --global` values and `gh auth` state after container removal and recreation.
- Seeded Git identity and `/workspace` safe-directory values only when missing, preserving manual configuration without duplicate entries.
- Added fail-closed migration handling so conflicting live and durable CLI configuration is never merged, replaced, or deleted automatically.

### Security
- Required every raw Critical and High scanner finding to match one exact, current component review. Failed scans now retain their checksum-bound evidence instead of stopping before metadata is written.
- Recorded Debian vendor severity and short-lived, component-bound High exceptions without claiming that the images contain zero vulnerabilities.

## [1.5.4] - 07/30/2026

### Changed
- Updated Claude Code to 2.1.220, Junie to 2470.4, Cursor Agent to build `2026.07.23-e383d2b`, Gemini CLI to 0.53.0, Codex to 0.146.0, OpenCode to 1.18.9, and Pi Coding Agent to 0.82.1.
- Updated pnpm to 11.18.0, ESLint to 10.8.0, concurrently to 10.0.4, Wrangler to 4.115.0, Prisma to 7.9.1, pandas to 3.0.5, tqdm to 4.70.0, FastAPI to 0.141.1, and Uvicorn to 0.52.0.
- Updated the npm `tar` security overlay to 7.5.22, Syft to 1.50.0, Grype to 0.116.1, actionlint to 1.7.12, and `docker/login-action` to 4.6.0 at an immutable commit.
- Updated the rootless Podman, Ollama, contribution, troubleshooting, configuration, architecture, translated README, Docker Hub, and security guidance to match the release inputs and compose files.

### Fixed
- Rebuilt CloudCLI 1.36.3 with reviewed `ws`, `multer`, DOMPurify, Express, and `path-to-regexp` resolutions, flat multipart-field limits, normalized registry URLs, and reproducible artifact checks.
- Refreshed the CloudCLI 1.36.3 account-management bridge while preserving password rotation, token revocation, account navigation, and accessible error handling.
- Bound release security evidence to both Docker Hub and GHCR products and retained complete digest-bound evidence from the tag workflow.
- Added exact image-level checks for CloudCLI upload limits, aborted uploads, WebSocket fragmentation, security dependency versions, and full/slim package separation.
- Bound release refs to dated changelog entries and product facts, rejected merge-based release commits, and kept rollback reporting accurate when promotion stops before mutable aliases move.

## [1.5.3] - 07/23/2026

### Changed
- Added CloudCLI named-volume persistence checks to every full and slim release candidate and every promoted Docker Hub and GHCR image.
- Updated the exact Debian Chromium package pin to 150.0.7871.181 after the previous Bookworm security build left the repository.
- Refreshed the verified Claude Code installer hash while retaining the exact 2.1.216 amd64 and arm64 binaries.
- Updated the README, translations, configuration, architecture, troubleshooting, and Docker Hub guidance for local CloudCLI account storage.
- Added `/home/claude/.cloudcli` to the rootless Podman profile so the documented profile persists CloudCLI account state.

### Fixed
- Pre-created `/home/claude/.cloudcli` with the runtime user ownership so fresh Docker volumes inherit usable permissions.
- Added bounded startup ownership repair for existing CloudCLI volumes and a fail-fast runtime-user write check before CloudCLI starts.
- Kept rootless startup unprivileged while reporting a direct ownership or read-only mount remedy when CloudCLI state is not writable.

## [1.5.2] - 07/22/2026

### Added
- Added a versioned product-facts contract, JSON Schema, verifier, and regression tests for release identity, image variants, ports, CLI inventory, browser versions, and supported capabilities.

### Changed
- Synchronized the README, translated READMEs, Docker Hub description, architecture, configuration, troubleshooting, and security guidance with the verified image behavior.
- Kept the v1.5.1 runtime and dependency set unchanged while publishing the corrected product facts as v1.5.2.
- Bound the retained Cursor Agent build to checksum-verified amd64 and arm64 archives instead of the moving bootstrap installer.

### Fixed
- Corrected full and slim CLI membership, translated image-tag examples and links, packaged Chromium wording, and Codex permission fallback documentation.
- Clarified local credential handling, optional account persistence, and CloudCLI's single-user workspace boundary.

## [1.5.1] - 07/21/2026

### Changed
- Updated s6-overlay to 3.2.3.2 and fzf to 0.74.1 using checksum-verified upstream archives for `amd64` and `arm64`.
- Updated pnpm to 11.15.1, Vite to 8.1.5, Prettier to 3.9.6, Wrangler to 4.112.0, Prisma to 7.9.0, Lighthouse to 13.4.1, and Marp CLI to 4.5.0.
- Updated Gemini CLI to 0.51.0, Codex to 0.144.6, OpenCode to 1.18.4, and Pi Coding Agent to 0.81.0.
- Updated tqdm to 4.69.0, Matplotlib to 3.11.1, and FastAPI to 0.139.2.
- Pinned Claude Code to 2.1.216, Junie to 2285.5, and the current Cursor installer and embedded build ID.
- Updated Syft to 1.49.0 and Grype to 0.116.0 for release evidence generation.
- Updated the Debian Chromium package trio to 150.0.7871.124 after the Bookworm security build became available for both image architectures. Kept tree-sitter-language-pack at 1.6.2 because 1.6.3 does not publish a compatible Python 3.11 Linux artifact.
- Updated npm to 11.18.0 and Vercel CLI to 54.21.1.

### Fixed
- Updated the vendored CloudCLI baseline to 1.36.3, removed its obsolete local `better-sqlite3` lock patch, and kept the account-management and runtime overlays behind two clean reproducibility builds.
- Installed Junie from the exact verified release archive instead of allowing its installer to fetch a second unverified payload.
- Added Dependabot coverage for GitHub Actions and Docker base images.
- Made release-branch candidates immutable and commit-keyed, then promoted the exact tested platform digests instead of rebuilding them after tagging.
- Kept Netlify CLI 26.2.0 for deployments but removed its optional local Go/Rust functions proxy, which upstream still ships as a binary built with Go 1.16.7.

### Security
- Replaced the two `tar` 7.5.7 copies bundled by EAS CLI and Vercel CLI with checksum-verified `tar` 7.5.20, which contains the fix for `CVE-2026-59873` / `GHSA-23hp-3jrh-7fpw`. The build verifies both parent package versions and dependency specs before applying the replacement.
- Tightened advisory matching to exact component name, version, type, and location selectors, with duplicate, wildcard, mismatched, and expired records rejected.
- Added deterministic immutable-input expiry checks and captured each Grype database build with the digest-bound release evidence.
- Preserved the raw Syft CycloneDX SBOM and added a recorded schema-compatibility conversion for the current SPDX `Artistic-dist` identifier before CycloneDX validation.
- Added rollback metadata for mutable `latest` and `slim` aliases while keeping published semantic-version tags immutable.
- Audited Grype's built-in `linux-libc-dev` suppression by exact package, match type, upstream package, and rule descriptor; any other ignored match now stops the release.

## [1.5.0] - 07/15/2026

### Changed
- Updated s6-overlay to 3.2.3.1 and replaced Debian's fzf package with checksum-verified fzf 0.74.0 archives for `amd64` and `arm64`.
- Updated pnpm to 11.13.0, Wrangler to 4.111.0, Codex to 0.144.4, OpenCode to 1.18.1, and Pi Coding Agent to 0.80.7. Kept tree-sitter-language-pack at 1.6.2 because the next published version is outside Desloppify 1.0's supported range.
- Pinned Claude Code to 2.1.210 and Junie to 2144.10. The build now verifies their installers and architecture-specific release payloads.
- Locked the current Cursor installer, embedded build ID, launcher, and architecture-specific Node binary instead of relying on an unsupported version argument.
- Updated the vendored CloudCLI baseline to 1.36.2 and refreshed `better-sqlite3` to 12.11.1 for the exact HolyClaude Node 26 build.
- Added a reviewed Web Terminal lock and switched both bundled CloudCLI plugins to clean `npm ci` installs.
- Added digest-bound CycloneDX, SPDX, and Grype evidence for every release candidate while keeping the final image indexes limited to `amd64` and `arm64`.
- Kept Playwright aligned at 1.61.0 for Node and Python while switching both bindings to the pinned Debian Chromium 150.0.7871.114 Bookworm security build.
- Pinned the Azure CLI installer and package result, the GitHub CLI repository key and package version, and the release-critical build inputs recorded in `security/immutable-inputs.yml`.

### Fixed
- Made the CloudCLI source artifact reproducible under the exact HolyClaude Node image and npm version, including duplicate package and clean-install dependency-tree checks.
- Verified official checksums before extracting s6-overlay, fzf, Claude Code, and Junie release inputs.
- Removed the separate Playwright browser download and made direct Chromium, both Playwright bindings, and CloudCLI Browser Use share the same verified system browser.
- Rebuilt the three esbuild native binaries retained by the full toolset from their existing package versions with Go 1.26.5, removing vulnerable old Go runtimes without changing their JavaScript APIs.
- Made full-image SBOM generation memory-bounded and provisioned dedicated scanner swap without colliding with the runner-managed `/swapfile`.
- Clarified that `better-sqlite3` 12.11.1 is verified by HolyClaude's exact Node 26 build and native database smoke even though its upstream engine metadata currently lists Node through 25.

### Security
- Added a fail-closed advisory-review gate. Every raw Critical scanner match must resolve to one exact, current review; effective Critical findings still block release.
- Added scoped OpenVEX statements only for demonstrably unaffected code paths, plus mapped High evidence with package, version, location, owner, fix availability, and follow-up fields.
- Added an exact, expiring Debian vendor-severity review for `CVE-2026-7598` against `libssh2-1 1.10.0-3+b1`. Debian classifies the Bookworm finding as a Minor issue.

## [1.4.9] - 07/13/2026

### Changed
- Updated the Docker runtime from Node.js 26.4.0 to 26.5.0.
- Updated `tsx` to 4.23.1, pnpm to 11.12.0, Vite to 8.1.4, ESLint to 10.7.0, Prettier to 3.9.5, Wrangler to 4.110.0, and Netlify CLI to 26.2.0.
- Updated Gemini CLI to 0.50.0, Codex to 0.144.1, OpenCode to 1.17.18, and Pi Coding Agent to 0.80.6.
- Updated tqdm to 4.68.4 and Uvicorn to 0.51.0.
- Pinned GitHub Actions to the verified commits for their existing release versions.
- Kept Playwright aligned at 1.61.0 for Node and Python, TypeScript at 6.0.3, Vercel at 54.21.0, CloudCLI at 1.36.1, and both bundled CloudCLI plugins at their current upstream commits.

## [1.4.8] - 07/11/2026

### Changed
- Pinned the browser runtime to Playwright 1.61.0 for Node and Python and baked Playwright Chromium build 1228 into the image at build time for both `amd64` and `arm64`.
- Kept `/usr/bin/chromium` as the supported wrapper and stopped relying on a runtime browser download.
- Kept browser tooling in both image variants while leaving Lighthouse in the full image only.

### Fixed
- Routed CloudCLI Browser Use through the supported `/usr/bin/chromium` wrapper so it launches regular Playwright Chromium instead of looking for an uninstalled headless-shell binary.
- Corrected the browser capability wording so `SYS_ADMIN`, `SYS_PTRACE`, and `seccomp=unconfined` are documented as the current compose profile, not universal Chromium requirements.
- Split `/dev/shm` exhaustion from immediate SIGTRAP or exit 133 launch failures so the troubleshooting path points at the right symptom.

## [1.4.7] - 07/09/2026

### Added
- Added `HOLYCLAUDE_BASE_PATH` for serving the web UI under a reverse-proxy subpath such as `/holyclaude`.

### Fixed
- Kept CloudCLI assets, API calls, SSE streams, WebSockets, service worker files, manifest icons, CSS font assets, and deep links on the configured subpath instead of leaking back to `/`.

## [1.4.6] - 07/09/2026

### Added
- Added a temporary CloudCLI account-management bridge with local Logout and Change Password controls for the bundled web UI.
- Added a detector and manifest for the bridge so HolyClaude can skip the overlay once CloudCLI publishes complete upstream support.

### Changed
- Updated the vendored `@cloudcli-ai/cloudcli` package baseline to 1.36.1 using a source-level account-management overlay.

### Fixed
- Kept password changes from requiring `auth.db` deletion by rotating local account credentials in place and forcing older REST, SSE, and WebSocket tokens to sign in again.

## [1.4.5] - 07/09/2026

### Fixed
- Use Podman's explicit `keep-id:uid=1000,gid=1000` mapping in the rootless compose profile so host and container workspace files stay aligned with UID/GID 1000.
- Remove the redundant rootless compose `user: "1000:1000"` override now that the user namespace mapping carries the intended UID/GID.

## [1.4.4] - 07/06/2026

### Changed
- Refreshed the Docker runtime to Node.js 26.4.0 and updated the pinned npm, Python, AI CLI, deployment CLI, and browser automation packages in the image.
- Upgraded the vendored `@cloudcli-ai/cloudcli` package to 1.36.0 and rebuilt the CloudCLI patch checks against that tarball.
- Updated the baked CloudCLI Web Terminal plugin to commit `8aa41f614c216d961e7c0d9c3e67982c6b2d9da3` and kept HolyClaude's terminal rendering guard compatible with that plugin's upstream rendering fixes.
- Updated the Docker publish workflow actions for checkout, QEMU, Buildx, registry login, metadata, and build/push.

### Removed
- Removed the Dependabot version-update config so GitHub Actions maintenance stays in intentional release prep instead of opening bot PRs.

## [1.4.3] - 07/03/2026

### Changed
- Upgraded the vendored `@cloudcli-ai/cloudcli` package to 1.35.1.

### Fixed
- Retargeted the Apprise lifecycle bridge to CloudCLI 1.35.x's notification orchestrator so Codex stop and error events still reach HolyClaude's Apprise notification path.
- Kept the Codex completion guard for CloudCLI 1.35.x provider-normalized `turn_complete` events, so successful Codex chat turns keep explicit `exitCode: 0`, `success: true`, and `aborted: false` fields.
- Added regression coverage so the Apprise and Codex completion patches fail closed when CloudCLI moves the expected source or runtime anchors.

## [1.4.2] - 07/03/2026

### Added
- Added opt-in key-only SSH and Mosh support to both image variants for localhost, LAN, VPN, and Tailscale terminal access.
- Added a supervised `sshd` service that stays out of the s6 user bundle until `HOLYCLAUDE_SSH_ENABLE=true` and a safe read-only `authorized_keys` mount is present.
- Added Docker smoke coverage for disabled-by-default SSH, fail-closed key handling, key login, password/root rejection, host-key persistence, and Mosh enablement.

### Changed
- Documented SSH/Mosh compose examples, configuration variables, troubleshooting steps, and Docker Hub notes without changing the quick-start port exposure.

### Security
- Kept SSH disabled by default, disabled password and root login, and rejected `authorized_keys` sources under `.claude`, `/home/claude`, or `/workspace`.
- Gated `mosh-server` behind `HOLYCLAUDE_MOSH_ENABLE=true` and a configured UDP range instead of leaving it directly callable after package install.

## [1.4.1] - 07/02/2026

### Added
- Added a rootless Podman compose profile for Fedora and other SELinux hosts using `userns_mode: keep-id`, `user: "1000:1000"`, and `:Z` volume labels.

### Changed
- Clarified that `PUID`/`PGID` is Docker-style UID/GID remapping and does not control rootless Podman's host-visible subordinate UID mapping by itself.

### Fixed
- Allowed startup to continue when rootless Podman already runs the container as the target user, skipping root-only UID/GID remaps, ownership repairs, and the CloudCLI `s6-setuidgid` privilege drop in that mode.

## [1.4.0] - 07/02/2026

### Changed
- Repackaged the Docker publish workflow cleanup into one versioned release commit after `v1.3.9`, keeping GHCR publishing on `GHCR_TOKEN`.
- Clarified the required `GHCR_TOKEN` secret note for Docker release publishing.

### Fixed
- Kept Docker publishing on `actions/checkout@v6.0.3` and left the unvalidated `actions/checkout@v7.0.0` bump out of the release path.

## [1.3.7] - 06/18/2026

### Added
- Added the HolyCode Cloud early-access callout near the top of the README, linking readers to https://holycode.coderluii.dev/cloud.

## [1.3.6] - 06/18/2026

### Fixed
- Restored saved Claude Code session state before startup can replace it with a fresh default file, keeping OAuth/API sessions intact across container recreation.
- Added Docker smoke coverage for Claude session persistence so release candidates can be checked locally before publishing.

## [1.3.5] - 06/17/2026

### Fixed
- Patched the baked CloudCLI Web Terminal plugin so PTY output is decoded from raw UTF-8 bytes before it reaches xterm.js, preventing split multibyte characters from turning box drawing, emoji, or CJK output into replacement blocks.
- Added explicit terminal font fallbacks and a `web-terminal-disable-webgl` browser toggle for systems where WebGL glyph rendering still shows black squares.
- Added regression coverage for the Web Terminal patch so Docker builds fail when the pinned plugin source drifts.

## [1.3.4] - 06/17/2026

### Fixed
- Preserved CloudCLI's `expandWorkspacePath` helper while disabling in-container self-updates, restoring workspace browsing and `~/...` folder creation in the patched runtime.
- Added regression coverage so the CloudCLI self-update patch cannot remove the filesystem browser helpers again.

## [1.3.3] - 06/15/2026

### Fixed
- Corrected Telegram notification examples to use Apprise's `tgram://bot_token/chat_id` scheme and kept legacy `tg://` values working at runtime.
- Added a dry-run notification diagnostic so users can check `notify-on`, `NOTIFY_*` variables, and Apprise URL acceptance without sending a message.
- Kept Docker release metadata from auto-adding `latest` to slim builds, so `latest` stays tied to the full image.

## [1.3.2] - 06/15/2026

### Changed
- Clarified that full-image OpenCode is the supported OpenRouter and multi-provider path, including Claude-compatible skill discovery and upstream-dependent free model availability.

## [1.3.1] - 06/15/2026

### Added
- Added Desloppify `1.0` to both image variants as the `desloppify` CLI, with pinned supporting packages for Bandit, tree-sitter, and Stevedore.
- Added optional `HOLYCLAUDE_DESLOPPIFY_SETUP` global skill setup for Claude, Codex, Gemini, and full-image OpenCode.

### Changed
- Documented Desloppify's passive default behavior, manual scan commands, project-level `.desloppify/` state, OpenCode setup caveats, and OSNL-0.2 notice.

## [1.3.0] - 06/15/2026

### Fixed
- Patched CloudCLI Codex completion events so successful Codex chat turns include `exitCode: 0`, matching the other providers and keeping new Codex sessions on the active session after the first prompt.
- Added a fail-closed Docker build patch for the Codex completion payload so future CloudCLI changes are reviewed instead of silently dropping the fix.

## [1.2.9] - 06/14/2026

### Added
- Added Pi Coding Agent `0.79.3` to the full image as the `pi` command.

### Changed
- Updated README, Docker Hub, translations, memory template, and notices so the full image lists eight AI CLIs.

### Fixed
- Restored the documented `cursor` command when the current Cursor Agent installer only creates `agent` and `cursor-agent`.
- Enforced LF endings for Docker runtime scripts so Windows checkouts build runnable containers.

## [1.2.8] - 06/14/2026

### Changed
- Refreshed the Docker runtime to Node.js 26.3.0 with npm 11.16.0 from the base image.
- Replaced the deprecated `@siteboon/claude-code-ui` wrapper with the vendored `@cloudcli-ai/cloudcli` 1.34.0 package.
- Updated pinned npm, Python, and GitHub Actions dependencies where current audited releases were available.
- Documented Docker Hub compressed image sizes separately from the larger unpacked sizes Docker hosts and NAS tools can report.

### Fixed
- Patched CloudCLI self-update guards across both source and compiled runtime files so in-container npm updates cannot replace HolyClaude's patched runtime.
- Updated the CloudCLI service command from the moved `claude-code-ui` binary to `cloudcli`.

### Security
- Removed `httpie` from the full image because PyPI/OSV still flags `httpie` 3.2.4 with `PYSEC-2023-242` / `CVE-2023-48052`.
- Verified the vendored CloudCLI line is above the upstream fixes for `CVE-2026-31862` and `CVE-2026-31975`.
- Hardened Docker publish workflow permissions and added Dependabot coverage for GitHub Actions.

## [1.2.7] - 06/13/2026

### Fixed
- Disabled CloudCLI's unsafe npm self-update path inside HolyClaude so issue #50 no longer replaces the patched runtime with the moved upstream package.
- Documented the `@/shared` CloudCLI update failure and the Docker update path.

## [1.2.6] - 05/28/2026

### Added
- Added configurable near-parity Codex permission modes for CloudCLI Codex chat with `HOLYCLAUDE_CODEX_CHAT_PERMISSION_MODE`.
- Added first-boot raw `codex` CLI permission-mode seeding through `HOLYCLAUDE_CODEX_CLI_PERMISSION_MODE`.

### Changed
- Documented Codex permission behavior, safety caveats, compose examples, and CloudCLI modification notices.

## [1.2.5] - 05/27/2026

### Fixed
- Sent Apprise notifications for Codex chat completion/failure events through HolyClaude's CloudCLI provider lifecycle, using the existing ~/.claude/notify-on flag and NOTIFY_* destinations.

## [1.2.4] - 05/27/2026

### Fixed
- Repaired bubblewrap setuid permissions at container startup so Codex `apply_patch` keeps working on Synology and other restricted-user-namespace hosts after `docker compose pull && docker compose up -d`.

## [1.2.3] - 05/27/2026

### Changed
- Refreshed dependency surfaces with Node.js 26.2.0, s6-overlay 3.2.3.0, pinned npm and Python package versions, pinned GitHub Actions, and pinned CloudCLI plugin SHAs.
- Retained CloudCLI 1.26.3 after rejecting the 2.0.0 artifact because required HolyClaude patches could not be carried forward safely.
- Recorded site dependency and copy updates as follow-up only, with no site commit included in this release.

### Fixed
- Changed required CloudCLI patch misses to fail closed during the image build instead of continuing after warnings.
- Corrected third-party notices and `acceptEdits` documentation drift across source docs and templates.

### Security
- Bound default CloudCLI compose examples to localhost only and strengthened guidance against public port exposure.
- Hardened ignore and build-context handling for local state and secret-bearing files.

## [1.2.2] - 04/10/2026

### Fixed
- `/model <name>` in Chat tab now actually switches the active model â€” it persists to localStorage and survives page reload

## [1.2.1] - 04/10/2026

### Fixed
- Shell tab no longer resets scroll position to the top on periodic refresh

## [1.2.0] - 04/09/2026

### Added
- Remote access security guidance recommending Tailscale or Cloudflare Tunnel instead of exposing HolyClaude directly to the public internet
- Optional CloudCLI account persistence documentation using a named Docker volume for local storage users

### Fixed
- Corrected persistence docs to reflect that Claude Code OAuth session (`~/.claude.json`) already survives container rebuilds
- Synced translated READMEs and troubleshooting docs with the current persistence behavior

## [1.1.9] - 04/04/2026

### Fixed
- Vendored a patched CloudCLI build into the HolyClaude image so the release no longer depends on waiting for upstream UI/runtime fixes to merge
- Codex session completion now stays on the active session instead of bouncing back to `new session` after the first prompt
- Claude auth failures now refresh status after login and surface clearer error messages instead of leaving stale or silent UI state
- Realtime chat messages now dedupe correctly so duplicate user/thinking rows do not render twice
- The auth shell no longer steals plain lowercase `c`; the auth URL copy shortcut now requires `Shift+C`
- The selected thinking mode now persists in the main chat flow instead of resetting after each send
- Documented Codex callback port `1455` in the full compose/config docs
- Simplified the supported Ollama path to `ANTHROPIC_AUTH_TOKEN=ollama` plus `ANTHROPIC_BASE_URL=<endpoint>` and tightened troubleshooting guidance
- Corrected remaining public docs links that still referenced `blob/main/docs/configuration.md`

## [1.1.8] - 04/04/2026

### Fixed
- Corrected public documentation links that still referenced the non-existent `main` branch, including the Docker Hub description and translated README links to `docs/configuration.md`

## [1.1.7] - 03/28/2026

### Added
- Codex CLI pre-configured with `on-request` approval policy and `workspace-write` sandbox (no more repeated approval prompts)
- Codex, Gemini, and Cursor CLI auth and config persistence across container rebuilds (symlinked into bind-mounted volume)
- Apprise notification hooks for Codex and Gemini CLIs (same `notify-on` flag file as Claude Code)
- Cursor CLI notification hook pre-configured (activates when Cursor CLI adds stop event support)
- Claude Code OAuth session persistence across container recreation (`~/.claude.json` backed up to bind mount)

## [1.1.6] - 03/28/2026

### Fixed
- Codex CLI `apply_patch` failing on Synology NAS and other hosts with restricted user namespaces (bubblewrap sandbox now works via setuid fallback)
- Corrected documentation that incorrectly stated ChatGPT Plus/Pro subscriptions do not work with Codex CLI (they do, via `codex login --device-auth`)

## [1.1.5] - 03/28/2026

### Added
- `THIRD-PARTY-NOTICES` file with license attribution for bundled third-party software
- Third-Party Software section in README

## [1.1.4] - 03/28/2026

### Added
- Azure CLI (`az`) in full variant
- Ollama setup documentation (`docs/ollama.md`) for running HolyClaude with local or cloud models without an Anthropic subscription

## [1.1.3] - 03/27/2026

### Added
- Junie CLI (JetBrains AI coding agent) in full variant
- OpenCode CLI (open source AI coding agent) in full variant
- Environment variable passthrough to CloudCLI for AI provider keys, timezone, and display (`ANTHROPIC_API_KEY`, `CLAUDE_CODE_USE_BEDROCK`, `CLAUDE_CODE_USE_VERTEX`, `OLLAMA_HOST`, `TZ`, `DISPLAY`, etc.)

### Fixed
- Web Terminal plugin stuck on "Connecting..." spinner (WebSocket frame type not preserved in plugin proxy, both relay directions patched)
- `NODE_OPTIONS` from Docker Compose now correctly merged with internal flags instead of being silently overridden
- `TZ` and `DISPLAY` environment variables now properly forwarded to CloudCLI process
- Default permission mode corrected from `allowEdits` to `acceptEdits` in settings.json

Thanks to [@RobertWalther](https://github.com/RobertWalther) for the WebSocket fix and [@kewogc](https://github.com/kewogc) for reporting the settings error.

## [1.1.2] - 03/26/2026

### Added
- Docker HEALTHCHECK instruction for container health monitoring
- Bootstrap now backs up existing `settings.json` and `CLAUDE.md` before overwriting on re-bootstrap
- Expanded CONTRIBUTING.md with build commands, testing steps, file map, and PR checklist

## [1.1.1] - 03/26/2026

### Fixed
- Workspace bind mount permissions on first run when Docker creates the directory as root
- Workspace directory now tracked via `.gitkeep` to prevent root ownership on fresh clones

### Added
- Configurable host-side port and bind-mount paths via `.env` file (`HOLYCLAUDE_HOST_PORT`, `HOLYCLAUDE_HOST_CLAUDE_DIR`, `HOLYCLAUDE_HOST_WORKSPACE_DIR`)

Thanks to [@Sunwood-ai-labs](https://github.com/Sunwood-ai-labs) for this contribution.

## [1.1.0] - 03/25/2026

### Added
- Apprise notification engine with support for 100+ services (Discord, Telegram, Slack, Email, Gotify, and more)
- Individual `NOTIFY_*` environment variables for easy per-service configuration
- Catch-all `NOTIFY_URLS` for any Apprise-supported service

### Changed
- Notification backend replaced from Pushover to Apprise

### Removed
- **BREAKING:** `PUSHOVER_APP_TOKEN` and `PUSHOVER_USER_KEY` environment variables removed. Migrate to `NOTIFY_PUSHOVER=pover://user_key@app_token`. See [configuration docs](configuration.md#notifications-apprise) for details.

## [1.0.0] - 03/21/2026

Initial public release.
