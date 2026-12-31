# Official dependency updates

New tool upgrades use official upstream releases. Dependency vulnerability scans
still run. Accepted upstream vulnerabilities retain their installed version,
advisory, severity and available fix versions; acceptance does not mean fixed.
HolyClaude source checks, artifact integrity and runtime tests still block delivery.

## Selected maintenance updates

Node advances to 26.15.1 in the runtime image and FFmpeg builder.
Cursor Agent 2026.12.01-2cce722 uses the shared 26.15.1 runtime.
Claude Code 2.1.358, Gemini CLI 0.71.1, Codex 0.172.0 and OpenCode 1.19.6
use their official upstream payloads. TaskMaster AI remains at 0.43.1.
Credential-free version and command checks are part of native validation.

The full image selects FFmpeg 9.1 for `ffmpeg`, `ffprobe` and `ffplay`.
The upstream commands live under `/opt/ffmpeg/9.1`. Use `/usr/bin/ffmpeg`
and `/usr/bin/ffprobe` for Debian 5.1.9 command compatibility. Debian's
libraries remain installed for existing consumers, including libchromaprint1.
The Full image installs Debian's `libcurl3-nss` for builds linked to the NSS
curl ABI. Before activating the commands, the final image checks the executables
and shared libraries in the FFmpeg prefix for unresolved ELF dependencies.

FFmpeg 9.1 removed the `pp` filter. A command such as
`ffmpeg -i input.asf -vf pp=hb/vb output.mkv` fails on the new binary.
Removing the filter changes the decoded frames in the tested WMV2 fixture.
Use `/usr/bin/ffmpeg` for jobs that require that transform. The AMD64
candidate also lacks the following names exposed by the previous command.

| Interface | Names requiring the legacy command |
| --- | --- |
| Filters | `fifo`, `afifo`, `pp` |
| Encoders | `ayuv`, `h264_omx`, `mpeg4_omx`, `sonic`, `sonicls`, `v308`, `v408`, `v410` |
| Decoders | `ayuv`, `libopenjpeg`, `sonic`, `v308`, `v408`, `v410` |
| Demuxer and muxers | `asf_o` demuxer, `fifo_test` muxer, `opengl`, `sdl` and `sdl2` output devices |
| Other | Explicit `hls` input protocol, `mp3decomp` bitstream filter, `xvmc` pixel format |

Opening a local HLS playlist directly still works. The native JPEG2000
decoder produced the same bytes as the old `libopenjpeg` decoder for the
tested image. Automatic ASF/WMV2 decoding matched the old command on all
four fixture frames.

The candidate's NVIDIA headers target Video Codec SDK 13.1.15 and require a
Linux NVIDIA driver of at least 610.0. Driver-dependent commands need testing
on a host with that driver. The upstream DNN filters now use an external
backend. The candidate includes ONNX Runtime 1.32.0. Select
`dnn_backend=onnx` and supply an ONNX model for that backend. Jobs using
the old native DNN model format need to keep their legacy command until
they have validated a converted model. The ONNX backend applies to
`dnn_processing`, `dnn_detect` and `dnn_classify`. Upstream `sr` and
`derain` require TensorFlow. Use `/usr/bin/ffmpeg` for the existing native
models used by those two filters.

The candidate updates npm to 12.2.3, pnpm to 12.25.1, Vite to 8.4.0,
ESLint to 10.16.0, Prettier to 3.10.1, serve to 14.2.8, concurrently to
10.0.7 and Lighthouse CI to 0.16.1. The Windows fixture exercised packing,
lockfile generation, Vite builds and dev serving, linting, formatting,
static file serving and concurrent command execution. Lighthouse CI collected
an accessibility audit from a local fixture using headless Chrome on Windows.
The Linux image still requires native validation.

Wrangler 4.170.0, Netlify CLI 27.22.0, EAS CLI 27.11.0, Vercel CLI 68.0.0
and Azure CLI 2.94.0 have scoped Linux AMD64 consumer checks. GitHub CLI,
Junie and the paired Node/Python Playwright have artifact and native AMD64
checks. Full/Slim image qualification on both architectures remains required.

## CloudCLI candidate

The candidate installs the official `@cloudcli-ai/cloudcli@1.37.13` package
using `npm ci` with the committed `vendor/locks/cloudcli-1.37.13/package-lock.json`.
The lock records registry integrity for every dependency, including the Linux
`amd64` and `arm64` ripgrep packages. The root manifest limits lifecycle scripts
to the CloudCLI package and its reviewed native dependencies.

HolyClaude supplies account controls, session revocation, reverse-proxy
prefixes and notification integration through its own service and gateway.
The upstream server binds to loopback behind that gateway. Release
qualification exercises these integrations and Browser MCP on the candidate image.

## Dependencies inside other tools

Nested packages follow their owner's official dependency graph. The candidate
does not force a new major version into another tool's installation.

| Package | Selected owner versions |
|---|---|
| brace-expansion | CloudCLI 5.1.2; npm 5.0.12 |
| fast-uri | CloudCLI 3.1.9; website 4.2.4, checked against its Ajv consumer |
| ip-address | CloudCLI 10.7.7; npm 10.7.5 |
| js-yaml | CloudCLI 3.15.2; PM2 4.3.2 |
| nanoid | EAS 3.3.20 |
| Piscina | Cursor 4.9.4 |
| Undici | Pi 8.12.4; Wrangler 7.30.2; npm 6.29.1 |
| ws | CloudCLI 8.23.1; retained next-on-pages security overlay 8.21.3 |

The retained esbuild consumers still require 0.15.18, 0.18.20 and 0.25.12.
Their binaries are rebuilt with Go 1.27.5. This updates the compiler without
changing the esbuild API expected by each consumer. The retained next-on-pages
and Marp security overlays remain separately identified in the inventory;
they are not new upstream fixes.

## Deferred replacements

The existing Project Stats and Web Terminal artifacts remain pinned while
their official replacements are evaluated. FFmpeg 9.1 is the Full image
default. The retained Debian build remains available under `/usr/bin` for
legacy filters, models, and drivers.
This maintenance does not add or extend their patches. Their modification
notices remain in [THIRD-PARTY-NOTICES](../THIRD-PARTY-NOTICES).

Vercel CLI 68.0.0 uses the native executable and downloads its language builders when a project needs them. Local Python builds require uv. Local Rust builds require Cargo, cargo-zigbuild and Zig. Both the previous CLI and this release use external language tooling.

EAS CLI 27.11.0 ships tar 7.5.22. Netlify CLI 27.22.0 keeps its official dependency tree, including Sharp 0.35.6.

The [Wrangler 4.170.0 npm release](https://www.npmjs.com/package/wrangler/v/4.170.0)
declares Miniflare 5.20261129.0-beta and workerd 1.20261129.1. That Miniflare
release declares the same workerd, Undici 7.30.2, and official
Sharp 0.35.5 with libheif 1.23.5. [libheif 1.23.6](https://github.com/strukturag/libheif/releases/tag/v1.23.6)
contains security fixes that this official Sharp prebuild does not yet include.
Those upstream findings remain accepted and unresolved; HolyClaude does not
replace the bundled native library.

Full builds use CPython 3.15.3 and PyMuPDF 2.2. The native Bookworm builder compiles ONNX Runtime 1.32.0 from Microsoft’s release commit `fab30a46491a40f5e4c968b80e8a59acbbb91b53` with its CPU and Azure execution providers. The Full package resolver verifies the wheel digest. Slim selects a separate stage without compiling ONNX Runtime.

The ARM64 wheel builder uses Bookworm Clang 19 and LLD 19 at
`1:19.1.7-3~deb12u1`. GCC 12 crashes while optimizing an upstream KleidiAI
kernel. Clang retains the Armv8-a target, complete kernel set, ThinLTO and
linker hardening. Bookworm's libstdc++ 12 calls a deprecated helper in its
`std::stable_sort` implementation. The ARM64 C++ Release build reports
`-Wdeprecated-declarations` as a warning and retains upstream `-Werror`
for other categories. AMD64 keeps GCC. These compiler packages stay in the build
stage; native wheel import and inference checks still gate both architectures.

Apprise is updated to 2.3.0. Apprise 2 renamed the email PGP public-key URL
parameter from `pgpkey` to `pgppub`, so HolyClaude translates the legacy name for
`mailto`, `mailtos`, `deltachat` and `deltachats` URLs before every `Apprise.add`
call. An explicit `pgppub` value wins when both names are present.

Pi Coding Agent 1.7.0 uses its official CLI and Undici 8.12.4. See [Pi profile migration](pi-profile-migration.md) before opening existing sessions or extensions.

Node Playwright 1.65.1 and Python Playwright 1.65.2 use driver 1.65.1 and Chromium
revision 1255. The official Python wheel bundles Node 26.13.1; the immutable input inventory records the wheel and driver
hashes for each architecture. Junie uses the official 4269.1 Nightly archives.

The esbuild rebuild stage uses the digest-pinned official Go 1.27.5 Bookworm
image. It compiles the retained esbuild owner versions 0.15.18, 0.18.20, and
0.25.12 from their upstream Go modules.

The image uses fzf 0.75.0, yq 4.54.3, Atuin 18.25.1, and GitHub CLI 2.106.0.
The source and release workflows use Syft 1.58.0 and Grype 0.124.0.
The opt-in Docker client image uses Docker CLI 29.10.1 and Compose 5.8.1 from
Docker's signed Bookworm repository.

Azure CLI 2.94.0 uses the architecture-specific Debian package from Microsoft’s signed Bookworm index. The embedded Python is 3.14.10. HolyClaude retains its checksum-bound PyJWT and urllib3 security updates.

Azure changed the App Service plan field from `serverFarmId` to `appServicePlanId` and changed the separator in `az webapp list-runtimes` config values from `|` to `:`. Azure deprecated `az webapp up` and removed the NetApp Files subvolume commands and `--enable-subvolumes`. Container Apps environment creation now defaults to `azure-monitor` for logs. Set `--logs-destination log-analytics` to retain the previous destination.

A deferred replacement is not a verified fix, and its vulnerability findings
remain visible.

Replace a retained artifact only after an official release preserves the required
behavior through HolyClaude's own integration code and passes the relevant
account, notification, browser, terminal and persistence checks on both supported
architectures. Do not rebuild a patched third-party release to make an upgrade fit.
