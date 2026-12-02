import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative } from 'node:path';
import test from 'node:test';

const dockerfile = readFileSync('Dockerfile', 'utf8');
const dockerIgnore = readFileSync('.dockerignore', 'utf8');
const gitAttributes = readFileSync('.gitattributes', 'utf8');
const workflow = readFileSync('.github/workflows/docker-publish.yml', 'utf8');
const immutableInputs = readFileSync('security/immutable-inputs.yml', 'utf8').replaceAll('\r\n', '\n');
const browserRuntimeChecks = readFileSync('tests/browser_runtime_container_checks.sh', 'utf8');
const browserSnapshotRetry = readFileSync('tests/browser_snapshot_retry.sh', 'utf8');
const productFacts = JSON.parse(readFileSync('contracts/product-facts.json', 'utf8'));
const cloudcliRoot = `vendor/locks/cloudcli-${productFacts.cloudcli.version}`;
const cloudcliLockPath = `${cloudcliRoot}/package-lock.json`;
const cloudcliManifestPath = `${cloudcliRoot}/package.json`;
const cloudcliLockSource = readFileSync(cloudcliLockPath, 'utf8');
const cloudcliManifestSource = readFileSync(cloudcliManifestPath, 'utf8');
const cloudcliPackages = JSON.parse(cloudcliLockSource).packages;
const cloudcliPackage = cloudcliPackages['node_modules/@cloudcli-ai/cloudcli'];
const cloudcliManifest = JSON.parse(cloudcliManifestSource);
const sha256 = (source) => createHash('sha256').update(source).digest('hex');

const advisoryReviews = readFileSync('security/advisory-reviews.json', 'utf8');
const webTerminalLockSource = readFileSync(
  'vendor/locks/cloudcli-web-terminal-6757ed0ef067cf7d8e1bf20fa0dd64b97e61889d.package-lock.json',
  'utf8',
);
const webTerminalLock = JSON.parse(webTerminalLockSource);

test('security documentation identifies the candidate and its official CloudCLI package', () => {
  const securityDocs = readFileSync('.github/SECURITY.md', 'utf8');
  assert.ok(securityDocs.includes(`The candidate installs official CloudCLI \`${productFacts.cloudcli.version}\``));
});

test('security documentation records official EAS, Netlify, and Vercel dependency trees', () => {
  const securityDocs = readFileSync('.github/SECURITY.md', 'utf8');
  assert.match(securityDocs, /EAS CLI 27\.11\.0/);
  assert.match(securityDocs, /Netlify CLI 27\.22\.0/);
  assert.match(securityDocs, /Vercel CLI 68\.0\.0/);
  assert.doesNotMatch(dockerfile, /patch-global-node-tar|NODE_TAR_VERSION|node-tar\.tgz/);
  const patcher = readFileSync('scripts/patch-global-node-security-dependencies.mjs', 'utf8');
  assert.doesNotMatch(patcher, /eas-cli|netlify-cli|node_modules\/(?:vercel|pm2)/);
});

test('runtime CloudCLI and Netlify version checks match the selected release inputs', () => {
  const cloudcliVersion = productFacts.cloudcli.version;
  assert.equal(dockerfile.match(/^ARG CLOUDCLI_VERSION=(\S+)$/m)?.[1], cloudcliVersion);
  assert.equal(browserRuntimeChecks.match(/'@cloudcli-ai\/cloudcli': '([^']+)'/)?.[1], cloudcliVersion);
  assert.equal(browserRuntimeChecks.match(/require_eq "CloudCLI package version" "\$cloudcli_package_version" "([^"]+)"/)?.[1], cloudcliVersion);
  const netlifyVersion = dockerfile.match(/netlify-cli@(\d+\.\d+\.\d+)/)?.[1];
  assert.ok(netlifyVersion);
  const netlifyInstallAssertion = dockerfile.match(
    /require\('\/usr\/local\/lib\/node_modules\/netlify-cli\/package\.json'\)\.version"\)" = "(\d+\.\d+\.\d+)"/,
  )?.[1];
  assert.ok(netlifyInstallAssertion);
  assert.equal(netlifyInstallAssertion, netlifyVersion);
  const netlifyCheck = browserRuntimeChecks.split('\n').find((line) => line.includes('require_eq "Netlify CLI package version"'));
  assert.ok(netlifyCheck);
  assert.equal(netlifyCheck.trim().match(/"([^"]+)"$/)?.[1], netlifyVersion);
});

test('verified direct dependency pins match build, runtime, product, and immutable assertions', () => {
  for (const version of ['12.25.1', '4.170.0', '4.70.1', '1.28.0', '3.11.2', '0.55.0', '0.75.0', '2.1.334']) {
    assert.ok(browserRuntimeChecks.includes(version), `runtime checks should contain ${version}`);
  }
  assert.equal(productFacts.aiClis.find((cli) => cli.id === 'claude-code')?.version, '2.1.334');
  for (const expected of [
    'version: 12.25.1',
    'version: 4.170.0',
    'version: 4.70.1',
    'version: 1.28.0',
    'version: 3.11.2',
    'version: 0.55.0',
    'version: 0.75.0',
    'version: 2.1.334',
  ]) assert.ok(immutableInputs.includes(expected), `immutable input inventory should contain ${expected}`);
});

test('Slim prunes the ONNX compiler and Full installs its digest-bound local wheel', () => {
  const stages = dockerfile.split(/(?=^FROM )/m);
  const full = stages.find((stage) => /^FROM python:3\.15\.2-bookworm@sha256:[a-f0-9]{64} AS onnxruntime-wheels-full$/m.test(stage));
  assert.match(full, /RUN bash \/build-inputs\/scripts\/build-onnxruntime-wheel\.sh \/wheels/);
  const slim = stages.find((stage) => stage.startsWith('FROM python-runtime AS onnxruntime-wheels-slim'));
  assert.equal(slim.trim(), 'FROM python-runtime AS onnxruntime-wheels-slim\nRUN mkdir /wheels');
  assert.ok(stages.some((stage) => stage.trim() === 'FROM onnxruntime-wheels-${VARIANT} AS onnxruntime-builder'));
  assert.match(dockerfile, /from=onnxruntime-builder,source=\/wheels[^\n]+if \[ "\$VARIANT" = "full" \]/);
  assert.match(dockerfile, /onnxruntime @ file:\/\/\/opt\/onnxruntime-wheels\/%s#sha256=%s/);
  assert.match(dockerfile, /--constraint \/tmp\/onnxruntime-constraint\.txt/);
  const applicationInstalls = dockerfile.match(/^\s*(?:RUN )?pip install .*--break-system-packages.*$/gm);
  assert.equal(applicationInstalls.length, 3);
  assert.ok(applicationInstalls.every((line) => line.includes('--only-binary=:all:')));
  assert.ok(dockerfile.indexOf('    python3 -m pip check &&') > dockerfile.indexOf('pip install --no-cache-dir --no-deps --only-binary'));
  assert.match(browserRuntimeChecks, /  python3 -m pip check\n  require_eq "application Python"/);
  const builder = readFileSync('scripts/build-onnxruntime-wheel.sh', 'utf8');
  for (const value of ['fab30a46491a40f5e4c968b80e8a59acbbb91b53', '65dbd7f0d881551343749845cb03b616f666e228',
    '233aefddef359b7ad8f74e2a8df9542a8871ff9f70c00be65d254ec110d1eaf0']) {
    assert.ok(builder.includes(value));
    assert.ok(immutableInputs.includes(value));
  }
  const prefetch = builder.indexOf('bash "$here/prefetch-native-sources.sh" "$mirror"');
  assert.ok(prefetch >= 0 && prefetch < builder.indexOf('"${build[@]}" --update'));
  for (const option of ['onnxruntime_CMAKE_DEPS_MIRROR_DIR', 'MATSDK_CURL_URL', 'MATSDK_MBEDTLS_URL']) {
    assert.ok(builder.includes(option));
  }
  const archiveRows = readFileSync('vendor/locks/onnxruntime-1.32.0/native-source-archives.sha256', 'utf8').trim().split(/\r?\n/);
  assert.equal(archiveRows.length, 19);
  assert.ok(archiveRows.every((row) => /^[a-f0-9]{64}  github\.com\/[A-Za-z0-9_./-]+$/.test(row)));
  assert.ok(archiveRows.some((row) => row.includes('/ARM-software/kleidiai/')));
  assert.match(full, /if \[ "\$TARGETARCH" = arm64 \]; then apt-get update/);
  for (const name of ['clang-19', 'lld-19', 'llvm-19']) assert.ok(full.includes(`"${name}=$ONNX_LLVM_DEBIAN_VERSION"`));
  assert.ok(builder.includes('lto_flags=(-flto=thin -fuse-ld=lld-19 "-Wl,--thinlto-jobs=$jobs")'));
  assert.ok(builder.includes('lto_flags=("-flto=$jobs")'));
  assert.ok(builder.includes('compiler_defines+=("CMAKE_CXX_FLAGS_RELEASE=-O3 -DNDEBUG -Wno-error=deprecated-declarations")'));
  assert.ok(!builder.includes('--compile_no_warning_as_error'));
  assert.match(builder, /--use_azure --use_binskim_compliant_compile_flags --enable_lto/);
});

test('CloudCLI ripgrep resolves immutable npm binaries on both Linux architectures', () => {
  const resolver = cloudcliPackages['node_modules/@vscode/ripgrep'];
  assert.equal(resolver.version, '1.18.0');
  assert.equal(resolver.hasInstallScript, undefined);
  for (const arch of ['x64', 'arm64']) {
    const name = `@vscode/ripgrep-linux-${arch}`;
    const binary = cloudcliPackages[`node_modules/${name}`];
    assert.equal(binary.version, resolver.optionalDependencies[name]);
    assert.equal(binary.optional, true);
    assert.deepEqual(binary.cpu, [arch]);
    assert.deepEqual(binary.os, ['linux']);
    assert.match(binary.integrity, /^sha512-/);
  }
  assert.match(dockerfile, /import \{ rgPath \} from '@vscode\/ripgrep';.*execFileSync\(rgPath, \['--version'\]/);
  assert.doesNotMatch(dockerfile, /CLOUDCLI_RIPGREP_CACHE|ripgrep-prebuilt/);
});

test('runtime applies Bookworm package updates and checks the PCRE2 security fix', () => {
  assert.match(dockerfile, /RUN apt-get update && apt-get upgrade -y && apt-get install -y --no-install-recommends/);
  assert.doesNotMatch(dockerfile, /build-essential pkg-config python3 python3-pip python3-venv/);
  assert.match(browserRuntimeChecks, /application Python[\s\S]{0,100}Python 3\.15\.2/);
  assert.match(browserRuntimeChecks, /for debian_python_package in libpython3\.11-minimal libpython3\.11-stdlib python3\.11 python3\.11-minimal python3\.11-venv; do[\s\S]*?fail "Slim retains Debian Python package: \$debian_python_package"/);
  assert.match(browserRuntimeChecks, /Full libvips development package[\s\S]{0,130}libvips-dev/);
  assert.match(browserRuntimeChecks, /dpkg --compare-versions "\$pcre2_version" ge "10\.42-1\+deb12u1"/);
});

function assertJsonServerWaitCannotMaskProbeFailure(source) {
  const start = source.indexOf('    json-server --watch /tmp/json-server-smoke.json');
  const end = source.indexOf('    fi', start);
  assert.notEqual(start, -1, 'Dockerfile is missing the json-server smoke');
  assert.notEqual(end, -1, 'Dockerfile json-server smoke has no full-image boundary');
  const smoke = source.slice(start, end);
  assert.match(smoke, /\{ \\\r?\n\s+wait "\$JSON_SERVER_PID" 2>\/dev\/null \|\| true; \\\r?\n\s+\} && \\/);
  assert.doesNotMatch(smoke, /wait "\$JSON_SERVER_PID" 2>\/dev\/null \|\| true && \\/);
}

test('Docker context excludes the test suite from image builds', () => {
  assert.match(dockerIgnore, /^tests\/$/m);
  assert.equal((dockerIgnore.match(/^!tests\//gm) ?? []).length, 0);
});

test('next-on-pages legacy esbuild binary is rebuilt with the pinned Go toolchain', () => {
  assert.match(
    dockerfile,
    /NEXT_ON_PAGES_ESBUILD_PACKAGE=\$\(case "\$TARGETARCH" in amd64\) echo "esbuild-linux-64";; arm64\) echo "esbuild-linux-arm64";;/,
  );
  assert.match(
    dockerfile,
    /NEXT_ON_PAGES_ESBUILD_ROOT="\/usr\/local\/lib\/node_modules\/@cloudflare\/next-on-pages\/node_modules\/\$\{NEXT_ON_PAGES_ESBUILD_PACKAGE\}"/,
  );
  assert.match(
    dockerfile,
    /require\('\$\{NEXT_ON_PAGES_ESBUILD_ROOT\}\/package\.json'\)\.version"\)" = "0\.15\.18"/,
  );
  assert.match(
    dockerfile,
    /install -m 0755 \/tmp\/esbuild-0\.15\.18 \\\r?\n\s+"\$\{NEXT_ON_PAGES_ESBUILD_ROOT\}\/bin\/esbuild"/,
  );
  assert.match(
    dockerfile,
    /test "\$\(sha256sum \/tmp\/esbuild-0\.15\.18 \| cut -d' ' -f1\)" = "\$\(sha256sum "\$\{NEXT_ON_PAGES_ESBUILD_ROOT\}\/bin\/esbuild" \| cut -d' ' -f1\)"/,
  );
  assert.match(
    dockerfile,
    /test "\$\("\$\{NEXT_ON_PAGES_ESBUILD_ROOT\}\/bin\/esbuild" --version\)" = "0\.15\.18"/,
  );
});

test('rollback artifact restores to the paths consumed by the rollback job', () => {
  const uploadBlock = workflow.match(
    /name: Upload rollback evidence([\s\S]*?)\n\s+- name: Move mutable aliases/,
  )?.[1];
  const downloadBlock = workflow.match(
    /name: Download rollback evidence([\s\S]*?)\n\s+- name: Check whether mutable aliases may have moved/,
  )?.[1];
  assert.ok(uploadBlock, 'rollback upload step must exist');
  assert.ok(downloadBlock, 'rollback download step must exist');

  const uploadPaths = [...uploadBlock.matchAll(/^\s+(promotion\/rollback(?:\.tsv|-required))\s*$/gm)]
    .map((match) => match[1]);
  assert.deepEqual(uploadPaths, ['promotion/rollback.tsv', 'promotion/rollback-required']);
  const downloadPath = downloadBlock.match(/^\s+path:\s*(\S+)\s*$/m)?.[1];
  assert.equal(downloadPath, 'promotion');
  const commonUploadRoot = dirname(uploadPaths[0]);
  assert.ok(uploadPaths.every((path) => dirname(path) === commonUploadRoot));

  const fixtureRoot = mkdtempSync(join(tmpdir(), 'holyclaude-rollback-artifact-'));
  const sourceRoot = join(fixtureRoot, 'source');
  const artifactRoot = join(fixtureRoot, 'artifact');
  const downloadRoot = join(fixtureRoot, 'download');
  try {
    for (const path of uploadPaths) {
      const source = join(sourceRoot, path);
      mkdirSync(dirname(source), { recursive: true });
      writeFileSync(source, `${path}\n`);
      const artifactPath = join(artifactRoot, relative(commonUploadRoot, path));
      mkdirSync(dirname(artifactPath), { recursive: true });
      cpSync(source, artifactPath);
    }
    mkdirSync(join(downloadRoot, downloadPath), { recursive: true });
    cpSync(artifactRoot, join(downloadRoot, downloadPath), { recursive: true });
    assert.ok(existsSync(join(downloadRoot, 'promotion/rollback.tsv')));
    assert.ok(existsSync(join(downloadRoot, 'promotion/rollback-required')));
  } finally {
    rmSync(fixtureRoot, { recursive: true, force: true });
  }
});

test('release base and archive inputs are versioned and checksum-verified', () => {
  assert.match(dockerfile, /^FROM golang:1\.27\.4-bookworm@sha256:ce59b41415e2524ae99926fe1f37ce48ba8c194dcbd2a56a65436cdcefa2bd34 AS esbuild-builder$/m);
  assert.match(dockerfile, /^FROM node:26\.14\.0-bookworm-slim@sha256:c54438ba7af5c051f986abcbd084d07111a0c442343f3c27941806a4dddcb57c AS ffmpeg-security-builder$/m);
  assert.match(dockerfile, /^FROM python:3\.15\.2-slim-bookworm@sha256:498829c717b1e59fc42f0e7865eafe4e04ca0f70a3769d4ae70ba218df54507c AS python-runtime$/m);
  assert.match(dockerfile, /test "\$\(python3 --version\)" = "Python 3\.15\.2"/);
  assert.match(dockerfile, /for ESBUILD_VERSION in 0\.15\.18 0\.18\.20 0\.25\.12/);
  assert.match(dockerfile, /github\.com\/evanw\/esbuild\/cmd\/esbuild@v\$\{ESBUILD_VERSION\}/);
  for (const version of ['0.15.18', '0.18.20', '0.25.12']) {
    assert.match(dockerfile, new RegExp(`/out/${version}/esbuild`));
  }
  assert.match(dockerfile, /ARG S6_OVERLAY_VERSION=3\.2\.3\.2/);
  assert.match(dockerfile, /ARG S6_NOARCH_SHA256=[0-9a-f]{64}/);
  assert.match(dockerfile, /ARG S6_ARCHIVE_SHA256_(AMD64|ARM64)=[0-9a-f]{64}/);
  assert.match(dockerfile, /s6-overlay-\$\{S6_ASSET\}\.tar\.xz\.sha256/);
  assert.match(dockerfile, /test "\$\(cut -d' ' -f1 "\/tmp\/s6-overlay-\$\{S6_ASSET\}\.tar\.xz\.sha256"\)" = "\$S6_EXPECTED_SHA256"/);
  assert.match(dockerfile, /echo "\$S6_EXPECTED_SHA256  \/tmp\/s6-overlay-\$\{S6_ASSET\}\.tar\.xz" \| sha256sum -c -/);
  assert.match(dockerfile, /\/etc\/s6-overlay\/user-bundles\.d\/user\/contents\.d\/cloudcli/);
  assert.doesNotMatch(dockerfile, /\/etc\/s6-overlay\/s6-rc\.d\/user\/contents\.d/);
  assert.match(dockerfile, /ARG FZF_VERSION=0\.75\.0/);
  assert.match(dockerfile, /ARG FZF_ARCHIVE_SHA256_AMD64=0d6640f83582d991cf429754baad64b07e3a4e439a6019670f4b91da1314141c/);
  assert.match(dockerfile, /ARG FZF_ARCHIVE_SHA256_ARM64=bd0717badb6a5620387e014bb94209aac4d9eab6ab77b5348eabb0833aeb4d59/);
  assert.match(dockerfile, /fzf_\$\{FZF_VERSION\}_checksums\.txt/);
  assert.match(dockerfile, /test "\$\(grep -F "  \$\{FZF_ASSET\}" \/tmp\/fzf-checksums\.txt \| cut -d' ' -f1\)" = "\$FZF_ARCHIVE_SHA256"/);
  assert.match(dockerfile, /echo "\$FZF_ARCHIVE_SHA256  \/tmp\/\$\{FZF_ASSET\}" \| sha256sum -c -/);
  assert.doesNotMatch(dockerfile, /tmux fzf bat bubblewrap/);
  assert.match(dockerfile, /ARG CHROMIUM_DEBIAN_VERSION_AMD64=156\.0\.8078\.114-1~deb12u1/);
  assert.match(dockerfile, /ARG CHROMIUM_DEBIAN_VERSION_ARM64=156\.0\.8078\.114-1~deb12u1/);
  assert.match(dockerfile, /ARG CHROMIUM_PACKAGE_SHA256_AMD64=0a8cda4db34125e8cd0cb710c3379538bb94f06eb5cc440d921860bcdc2273e7/);
  assert.match(dockerfile, /ARG CHROMIUM_PACKAGE_SHA256_ARM64=8f0d7ee17b7f21cc6a95d90a98fdc1a597728d354546eaaa5fc4d7b3c97f5dbc/);
  assert.match(dockerfile, /ARG CHROMIUM_COMMON_PACKAGE_SHA256_AMD64=fe9713b01e8336384848ca9ff4c073d9a36113c71ebf6e1f1e54e8d294b675ae/);
  assert.match(dockerfile, /ARG CHROMIUM_COMMON_PACKAGE_SHA256_ARM64=a8e87bd1c04b739f1ae9a17eda1b8a0f1c67a793b020bb742d33b474cb37f501/);
  assert.match(dockerfile, /ARG CHROMIUM_SANDBOX_PACKAGE_SHA256_AMD64=95cf0fa4de92426ea4d6aa2b84f84696ef989b853129242c966bab4f3b2264ad/);
  assert.match(dockerfile, /ARG CHROMIUM_SANDBOX_PACKAGE_SHA256_ARM64=f7cd61ac0a94aec31083cb9085bca827fbe57988649aa094801c6531577c55d1/);
  assert.match(dockerfile, /apt-get download[\s\S]+chromium-common[\s\S]+chromium-sandbox/);
  assert.match(dockerfile, /\| sha256sum -c -/);
  assert.match(dockerfile, /dpkg-query -W -f='\$\{Version\}' chromium/);
  assert.doesNotMatch(dockerfile, /playwright install/);
  assert.match(immutableInputs, /Debian Chromium package trio[\s\S]+version: 156\.0\.8078[\s\S]+amd64-version: 156\.0\.8078\.114-1~deb12u1[\s\S]+arm64-version: 156\.0\.8078\.114-1~deb12u1/);
  const chromiumImmutableBindings = {
    'amd64-chromium-package-sha256': '0a8cda4db34125e8cd0cb710c3379538bb94f06eb5cc440d921860bcdc2273e7',
    'arm64-chromium-package-sha256': '8f0d7ee17b7f21cc6a95d90a98fdc1a597728d354546eaaa5fc4d7b3c97f5dbc',
    'amd64-chromium-common-package-sha256': 'fe9713b01e8336384848ca9ff4c073d9a36113c71ebf6e1f1e54e8d294b675ae',
    'arm64-chromium-common-package-sha256': 'a8e87bd1c04b739f1ae9a17eda1b8a0f1c67a793b020bb742d33b474cb37f501',
    'amd64-chromium-sandbox-package-sha256': '95cf0fa4de92426ea4d6aa2b84f84696ef989b853129242c966bab4f3b2264ad',
    'arm64-chromium-sandbox-package-sha256': 'f7cd61ac0a94aec31083cb9085bca827fbe57988649aa094801c6531577c55d1',
  };
  for (const [field, sha256] of Object.entries(chromiumImmutableBindings)) {
    assert.match(immutableInputs, new RegExp(`^    ${field}: ${sha256}$`, 'm'));
  }

  const architectureSelectors = dockerfile
    .split(/\r?\n/)
    .filter((line) => line.includes('case "$TARGETARCH"') && !line.trimEnd().endsWith('in \\'));
  assert.ok(architectureSelectors.length > 0);
  for (const line of architectureSelectors) {
    assert.match(line, /amd64\)/);
    assert.match(line, /arm64\)/);
    assert.match(line, /\*\).*Unsupported TARGETARCH.*exit 1/);
  }
});

test('native installers and their outputs are pinned without unsupported flags', () => {
  assert.match(dockerfile, /ARG CLAUDE_CODE_VERSION=2\.1\.334/);
  assert.match(dockerfile, /CLAUDE_INSTALLER_SHA256=2c5506d110560bf618bbe88f678f2c2a0047c86a9c6585fc84976120b1de0b44/);
  assert.match(dockerfile, /CLAUDE_BINARY_SHA256_AMD64=38f89b5acce0c658cd0145adb53b27bcd26fa046f068d858f2df98c9f0467b05/);
  assert.match(dockerfile, /CLAUDE_BINARY_SHA256_ARM64=a15c00ae43f61525d9820ba3b7c723093228dcb5ed26c1285ca9760f7c95adf9/);
  assert.match(dockerfile, /bash \/tmp\/claude-install\.sh "\$CLAUDE_CODE_VERSION"/);
  assert.match(dockerfile, /\/home\/claude\/\.local\/bin\/claude --version/);

  assert.match(dockerfile, /ARG JUNIE_VERSION=4269\.1/);
  assert.match(dockerfile, /JUNIE_ARCHIVE_SHA256_AMD64=415af564525ec87ccc57fb95b2e0205ca538f924b8089e27388c092fa36d0783/);
  assert.match(dockerfile, /JUNIE_ARCHIVE_SHA256_ARM64=b949a110614aac28f7a9967e0a7b98fc48cf069453efe4e5168dde57002b5811/);
  assert.match(dockerfile, /JUNIE_ARCHIVE="junie-nightly-\$\{JUNIE_VERSION\}-linux-\$\{JUNIE_PLATFORM\}\.zip"/);
  assert.match(dockerfile, /unzip -Z1 "\/tmp\/\$\{JUNIE_ARCHIVE\}"/);
  assert.match(dockerfile, /test "\$JUNIE_TOP_LEVEL" = "channel junie junie-app shim "/);
  assert.match(dockerfile, /unzip -q "\/tmp\/\$\{JUNIE_ARCHIVE\}" 'junie-app\/\*' -d "\$JUNIE_STAGING"/);
  assert.match(dockerfile, /test -x "\$JUNIE_STAGING\/junie-app\/bin\/junie"/);
  assert.match(dockerfile, /test -f "\$JUNIE_STAGING\/junie-app\/lib\/app\/junie-nightly-\$\{JUNIE_VERSION\}-linux-\$\{JUNIE_PLATFORM\}\.jar"/);
  assert.doesNotMatch(dockerfile, /JUNIE_VERSION=3220\.1/);
  assert.doesNotMatch(dockerfile, /junie\.jetbrains\.com\/install\.sh/);

  assert.match(dockerfile, /ARG CURSOR_BUILD_ID=2026\.12\.01-2cce722/);
  assert.match(dockerfile, /CURSOR_ARCHIVE_SHA256_AMD64=c4eb58806b21affc0e84f52501f3429c5acc3c7d9307282e7924f16975396cb6/);
  assert.match(dockerfile, /CURSOR_ARCHIVE_SHA256_ARM64=b0e67e5c4d0c3f21b2d3971be5eec0bb48b8ef8bb1dfd40b88160988c30c4be1/);
  assert.match(dockerfile, /downloads\.cursor\.com\/lab\/\$\{CURSOR_BUILD_ID\}\/linux\/\$\{CURSOR_ASSET_ARCH\}\/agent-cli-package\.tar\.gz/);
  assert.match(dockerfile, /tar --strip-components=1 -xzf \/tmp\/cursor-agent\.tar\.gz -C "\$CURSOR_DIR"/);
  assert.doesNotMatch(dockerfile, /cursor\.com\/install/);
  assert.match(dockerfile, /CURSOR_LAUNCHER_SHA256=db784642e79953fad9d038d88766aa14f0829e20d563ba07cf0032ff83ca4735/);
  assert.match(dockerfile, /CURSOR_NODE_SHA256_AMD64=a7ec1b37e6ff9d187e4198c5b6df9a4eb1c74dd31804fb3bac55cc4ceca1ac01/);
  assert.match(dockerfile, /CURSOR_NODE_SHA256_ARM64=8f9c2a55879e9705cb285b6cdd649d95df642c6720f052cb30f300d2677da99f/);
  assert.match(dockerfile, /! grep -aFq -- '--permission'/);
  assert.match(dockerfile, /! grep -aFq -- '--allow-fs-read'/);
  assert.match(dockerfile, /! grep -aFq -- '--allow-fs-write'/);
  assert.doesNotMatch(dockerfile, /CURSOR_VERSION=/);
  assert.match(dockerfile, /test "\$\(cursor-agent --version\)" = "\$CURSOR_BUILD_ID"/);
  assert.match(dockerfile, /rm -f "\$CURSOR_DIR\/node"/);
  assert.match(dockerfile, /ln -s \/usr\/local\/bin\/node "\$CURSOR_DIR\/node"/);
  assert.match(dockerfile, /test "\$\("\$CURSOR_DIR\/node" --version\)" = "v26\.14\.0"/);
  assert.match(dockerfile, /SETUPTOOLS_VERSION=84\.2\.1/);
  assert.match(dockerfile, /SETUPTOOLS_WHEEL_SHA256=ca140b45d5325a9478f880e351484f62fef15f336462e449ca0c03c873d589c2/);
  assert.match(dockerfile, /patch-global-node-security-dependencies\.mjs --root \/ --variant "\$VARIANT" --check-baseline/);
  assert.doesNotMatch(dockerfile, /replace_scoped_node_module[^\n]+\n\s+"\/usr\/local\/lib\/node_modules\/wrangler/);

  assert.match(dockerfile, /ARG AZURE_CLI_VERSION=2\.94\.0-1~bookworm/);
  assert.ok(dockerfile.includes('AZURE_CLI_PACKAGE_SHA256_AMD64=dad93158250b9960c3009a82a66596a552d299ec87ed03808706ef6c7d9fbb83'));
  assert.ok(dockerfile.includes('AZURE_CLI_PACKAGE_SHA256_ARM64=18fb6122c9948bd6d1a9c000f6ec4f92d9aabb8b4097de9cf49b818aad5c8e67'));
  assert.ok(dockerfile.includes('echo "$AZURE_CLI_SHA256  /tmp/azure-cli.deb" | sha256sum -c -'));
  assert.match(dockerfile, /ARG GITHUB_CLI_VERSION=2\.106\.0/);
  assert.match(dockerfile, /GITHUB_CLI_PACKAGE_SHA256_AMD64=d76d387b8fe7619b9b7bfdf40883fa2b38f6e80cf773a3f4b1fcd5e8070ab346/);
  assert.match(dockerfile, /GITHUB_CLI_PACKAGE_SHA256_ARM64=8951c515bd53f48b5b98803441d88673651beac96cebbc07a04c3311867148e5/);
  assert.match(dockerfile, /github\.com\/cli\/cli\/releases\/download\/v\$\{GITHUB_CLI_VERSION\}/);
  assert.match(browserRuntimeChecks, /require_eq "GitHub CLI version"[\s\S]{0,160}"2\.106\.0"/);
});

test('immutable input inventory binds the release-critical inputs', () => {
  assert.match(dockerfile, /^ARG HOLYCLAUDE_VERSION=1\.7\.1$/m);
  assert.match(immutableInputs, /^release: v1\.7\.1$/m);
  assert.match(immutableInputs, /^reviewed-at: 2026-12-01$/m);
  assert.match(immutableInputs, /^expires-at: 2026-12-11$/m);
  assert.match(
    immutableInputs,
    /^  - name: Prettier\n    version: 3\.10\.1\n    archive-sha256: 8625d008f4f0d7d513509ecc269b4b2a551a6f1ea3a57ac880e13e84a434213c\n    npm-integrity: "sha512-70vp3ZUYoPlFbF9uiTdXHUUCGEIp7d4\+6p\+8DYbkm2jP7x\/3i\/paXVF6dopSI3zd\/CEitrZN1rc4i85xWmmXlg=="\n    verification: npm registry tarball integrity and committed SHA-256\n    verification-mode: committed-hash\n    status: updated$/m,
  );
  assert.match(
    immutableInputs,
    /^  - name: pandas\n    version: 3\.1\.2\n    amd64-wheel-sha256: 595ecce4c64f8515fdeaa703b7bd2f4dc020037adbc888b043a32bbf1d5185de\n    arm64-wheel-sha256: 0e23036989a24b1a9f166e0ec4a105e3e3126d41dc7e39120b0dec8c8f574f1b\n    verification: official PyPI release artifacts\n    verification-mode: committed-hash\n    status: updated$/m,
  );
  assert.match(
    immutableInputs,
    /^  - name: Python Playwright\n    version: 1\.65\.2\n    amd64-wheel-sha256: 58932d35f56767ab7ebcdd3d4a733bfb3e62a1a5bc43c08e28b9fa9b3e61cf33\n    arm64-wheel-sha256: dd3e54b6a926fc6510f272797eec0707dc34ae04d564e74a7056c4a813e53270\n    verification: official PyPI wheels; bundled Node bytes match official Node 26\.13\.1 Linux archives\n    verification-mode: committed-hash\n    status: updated\n    driver-node-version: 26\.13\.1\n    amd64-driver-node-sha256: d931c649850ffa7155b8ceffb400dc916ef325866e509cc52ae36e33e8fbb9a9\n    arm64-driver-node-sha256: de21e5b6e081aa16f86413aeba8c77fac44670cb6fe2748cc7c00329e6e6aa3a$/m,
  );
  const values = [
    'sha256:ce59b41415e2524ae99926fe1f37ce48ba8c194dcbd2a56a65436cdcefa2bd34',
    'sha256:c54438ba7af5c051f986abcbd084d07111a0c442343f3c27941806a4dddcb57c',
    'sha256:498829c717b1e59fc42f0e7865eafe4e04ca0f70a3769d4ae70ba218df54507c',
    'sha256:b1934ee5f1c509618f2508e6eb47ee0d3520686341fec936f3b79331f9315667',
    'ad92bd3ec1b94a3df01d4d0aec199afa9c42b72e86da436ff5f837914d32706b',
    '8efe605309c98798e1ee0cffdcf8c05ca26819b4cd44c0b03650f1e963e9bdb6',
    'f1ba7e2917ee1395618de20a98da0aa7c0fb1788927797651047c50502a37538',
    '819e5be3d9516432fedb7b6b56df7306c3a16607606dfc05826eefbb00e471da',
    '8aa5831fb8d48d8f76594c7ddde61ae58019f550',
    'f87e5991a6d7451dcb8d9637bfbc97413f497069',
    '4895cd3fd33362471e739b786493aba048487bcc',
    '6757ed0ef067cf7d8e1bf20fa0dd64b97e61889d',
    '391c7a29fd4a2136e5eb09b9f34fc9ec1e680da9e7b850a8cd1148d94c61e5b7',
    '38f89b5acce0c658cd0145adb53b27bcd26fa046f068d858f2df98c9f0467b05',
    'a15c00ae43f61525d9820ba3b7c723093228dcb5ed26c1285ca9760f7c95adf9',
    '0d6640f83582d991cf429754baad64b07e3a4e439a6019670f4b91da1314141c',
    'bd0717badb6a5620387e014bb94209aac4d9eab6ab77b5348eabb0833aeb4d59',
    '7ac865fdb2d656f32641b4cc3f5c3b75a5afaa20e4a1c3b704df7d71dd2e0470',
    'afbe1c8fc39c80df66d6ae92fb7454ef4849b51396dbdc0d21fd9c09680d6369',
    '9b2b6c2db57390b1793d0a70512601a1a24746ca44069283e3c85641c9cd23b1',
    'c293e525e6fef9c20e8728fd4612df02a0aa31bb5fe91ecd93e123b1b7bffa73',
    'cefd0eca11b2a37a3aee776544d4f4ae913f02688135b5556b8788dfa474afc4',
    '89d1da8cf439d5a51663122b9b3bca88ec42010c5b0497abbc3e7e241a1a7736',
    'e0339cb878dcf65cc62f5accc904cfaf21413228a26868503d20962c7bdb532c',
    '7744d07990de609cda1a95365656bee722f9874a2f0ee80bc0af517ba08805e3',
    '399fef672f7046ef7d6a57572b2a6f9845f3f5afcff04e7b2df7a363a9f42190',
    'cc82dde2a0d3e3ad472edce04897ad7146b8d8bfd1df8a32992eebb81af18fdc',
    'cec596316640f2b394b8f0daa0ea61a8eae82d017b620b9f202befb972a59ea4',
    'bee604c5af6e15fb0584913c632b222c09db1048c26fc05053203207c4b9e37d',
    'b65ae5f0f30cdcbc26a104b93d7d19723aa5f46fec3915a6c247d5795449331c',
    '415af564525ec87ccc57fb95b2e0205ca538f924b8089e27388c092fa36d0783',
    'b949a110614aac28f7a9967e0a7b98fc48cf069453efe4e5168dde57002b5811',
    'dad93158250b9960c3009a82a66596a552d299ec87ed03808706ef6c7d9fbb83',
    '18fb6122c9948bd6d1a9c000f6ec4f92d9aabb8b4097de9cf49b818aad5c8e67',
    'd76d387b8fe7619b9b7bfdf40883fa2b38f6e80cf773a3f4b1fcd5e8070ab346',
    '8951c515bd53f48b5b98803441d88673651beac96cebbc07a04c3311867148e5',
    'c4eb58806b21affc0e84f52501f3429c5acc3c7d9307282e7924f16975396cb6',
    'b0e67e5c4d0c3f21b2d3971be5eec0bb48b8ef8bb1dfd40b88160988c30c4be1',
    'ea5915a6f051a987cef4079e871e8d5ae21ad9d74538c50fee870ce06e6c8a0d',
    '7c8b9e833b2a1ba1c54b0b39a86c3b8adc8626533124b48949841b17de0f286c',
    'cfb1c14e163b075f772f47c612ce703e8fc7d5db0bd827e1920ce35646f9b1a4',
    '567d0eb7d000cefd3ec22c5215cbef8ed23d23e7452756b397d6487a2db0fb60',
    '3381cebd8a58b43ab161fd9302d5b1f097ab2eb010278176e8afd3533d1c98bc',
    '40777b4155e19f2625bc39a74a94d7d24f84efe006dbdcc4a83fab25de8d7e79',
    '48a5ee5dba98c7745a48b8d72af84f91880fec5856269627328fd564f60d41a7',
    '426f39a5b6200ae6706a137a141912c8ebbdbdfc62021999d681c1fd39928a2a',
    'sha512-yHf/6wbw4Zvha2M2ylDhDrU9FgfKLYgV6xSzSjlz3gxQNsiVLkXo+fPGwBqvP0A5geLtZs9wAbq+1v7+ZVWJ0g==',
    'sha512-YJq6Wz3PFXV5LZ0OQc3/o+gpM3pLmQ/8n8uM2zF/m0O/8zED+uSPT8Ln1KGRrqR8Q6eon9YdWlhueAunVTZ+eg==',
    'sha512-qLH5VdeTkPlknWgKkU11IlGMyyxKXp9vcj65libT3Zp4P3Kt7gEbK4YDXlDBqWtA09+fGnIUpWERs6BaNo86DA==',
    'ef5c2a900b41cdcddcd0009a535c8a9f34e536f91240d0156be4e2d0b0287d13',
    '378f7ba827c63e61390e35b9b26336c56b202bfe71a531cd10b488da771321ff',
    'a5931cbf47a2ddd72b966e2e46b7752902026f54d088736337a524ee198232e3',
    'b1d699966d8dd25bdd64b003a07e4b4e2db55bda191ed04b2675274686e71a20',
    'ef865584cfd877e5798cb4bafab89458676efa504a4f9b8b091c5fb6cc8742c7',
    'd3e87b5160f718132dd5a478cc7d18f09447d0ffe1991cf06a240bfc2b49ec2c',
    '3a0fe546d2f15205b95911780f5b5feb76979697b29070563ad7b5448eaf291f',
    'b4d159a7c202a0ddf9e96f63f9cc8a571811f63f341cefa0f0194881526a2be8',
    '129534601871538efe0ba4c5e62a34fb1d5f469bcb975c4fddeb467d82974973',
    '89f69310b61b68d1245065a1241d1fc843f7a36cd6103ffd77ad987613bd1b67',
    'f2bc97588d5aa91f49b992298544e13776df044cb4baf606875c7cc8444e9e00',
    'a76aff915be408f15eca033dfbd555bb8d1237e83b09562f7481636f7894555f',
    sha256(cloudcliLockSource),
    sha256(cloudcliManifestSource),
  ];
  assert.deepEqual(values.filter((value) => !immutableInputs.includes(value)), [], `immutable input inventory is missing reviewed hashes`);
});

test('compatible package updates and plugin locks are exact', () => {
  for (const expected of [
    'npm@12.2.3',
    'pnpm@12.25.1',
    'vite@8.4.0',
    'prettier@3.10.1',
    'eslint@10.16.0',
    'concurrently@10.0.7',
    'wrangler@4.170.0',
    'vercel@68.0.0',
    'netlify-cli@27.22.0',
    'eas-cli@27.11.0',
    'prisma@7.10.1',
    'lighthouse@13.6.0',
    '@marp-team/marp-cli@4.5.1',
    '@google/gemini-cli@0.71.1',
    '@openai/codex@0.172.0',
    'opencode-ai@1.19.6',
    '@earendil-works/pi-coding-agent@1.7.0',
    'pandas==3.1.2',
    'tqdm==4.70.1',
    'matplotlib==3.11.2',
    'fastapi==0.165.0',
    'uvicorn==0.55.0',
    'lxml==6.2.1',
    'numpy==2.5.5',
    'tree-sitter-language-pack==1.28.0',
    'playwright==1.65.2',
    'weasyprint==70.0',
    'cairosvg==2.9.1',
    `CLOUDCLI_VERSION=${productFacts.cloudcli.version}`,
  ]) {
    assert.ok(dockerfile.includes(expected), `Dockerfile should contain ${expected}`);
  }
  assert.match(dockerfile, /markdown==3\.11\.4/);
  assert.doesNotMatch(dockerfile, /pdfkit/);

  assert.match(dockerfile, /cloudcli-plugin-starter[\s\S]+npm ci --strict-allow-scripts && npm run build/);
  assert.match(
    dockerfile,
    /cloudcli-web-terminal-6757ed0ef067cf7d8e1bf20fa0dd64b97e61889d\.package-lock\.json[\s\S]+cloudcli-plugin-terminal[\s\S]+git fetch --depth 1 origin 6757ed0ef067cf7d8e1bf20fa0dd64b97e61889d[\s\S]+test "\$\(git rev-parse --short=12 HEAD\)" = "6757ed0ef067"[\s\S]+web-terminal-package-lock\.json package-lock\.json[\s\S]+patch-cloudcli-web-terminal-install-policy\.mjs[\s\S]+npm ci --strict-allow-scripts[\s\S]+node -e "require\('node-pty'\)" && npm run build/,
  );
  assert.match(gitAttributes, /^vendor\/locks\/\*\.json text eol=lf$/m);
  assert.doesNotMatch(webTerminalLockSource, /\r/, 'Web Terminal lock must use LF bytes');
  assert.equal(
    createHash('sha256').update(webTerminalLockSource).digest('hex'),
    '391c7a29fd4a2136e5eb09b9f34fc9ec1e680da9e7b850a8cd1148d94c61e5b7',
  );
  assert.equal(webTerminalLock.lockfileVersion, 3);
  assert.equal(webTerminalLock.packages[''].name, 'cloudcli-plugin-terminal');
  assert.match(dockerfile, /npm@12\.2\.3/);
  assert.match(
    dockerfile,
    /npm i -g --allow-scripts=opencode-ai opencode-ai@1\.19\.6;[\s\S]{0,100}test "\$\(opencode --version\)" = "1\.19\.6"/,
  );
  for (const expected of [
    'ARG FULL_XMLDOM_VERSION=0.9.12', 'ARG FULL_XMLDOM_ARCHIVE_SHA256=08245e18c248b957b4c6e07f8549ad5f55ae11b7a8abd4c1113a0fd61ddc67ee',
  ]) assert.ok(dockerfile.includes(expected), `Dockerfile should bind ${expected}`);
  assert.match(
    dockerfile,
    /replace_scoped_node_module "@xmldom\/xmldom" "\$FULL_XMLDOM_VERSION" "\$FULL_XMLDOM_ARCHIVE_SHA256" xmldom \\\n+        \/usr\/local\/lib\/node_modules\/@marp-team\/marp-cli\/node_modules\/@xmldom\/xmldom;/,
  );
  for (const expected of [
    'npm --prefix /usr/local/lib/node_modules/wrangler ls undici --all',
    'npm --prefix /usr/local/lib/node_modules/@earendil-works/pi-coding-agent ls undici --all',
    'npm --prefix /usr/local/lib/node_modules/eas-cli ls nanoid --all',
    'npm --prefix /usr/local/lib/node_modules/eas-cli ls joi --all',
    'npm --prefix /usr/local/lib/node_modules/pm2 ls js-yaml --all',
    'npm --prefix /usr/local/lib/node_modules/@marp-team/marp-cli ls @xmldom/xmldom --all',
    'npm --prefix /usr/local/lib/node_modules/netlify-cli ls sharp --all',
    'wrangler --version',
    'pi --version',
    'PM2_HOME=/tmp/holyclaude-build-pm2 pm2 --version',
  ]) assert.ok(dockerfile.includes(expected), `Dockerfile should exercise ${expected}`);
  for (const expected of [
    'eas_joi_validation=ok',
    'netlify_sharp_build=ok',
  ]) assert.ok(dockerfile.includes(expected), `Dockerfile should enforce security refresh contract ${expected}`);
  for (const historicalName of ['EAS CLI Joi security package', 'Netlify sharp nested package', 'node-tar npm package', 'Full-image nanoid nested package']) {
    assert.doesNotMatch(immutableInputs, new RegExp(`name: ${historicalName}`));
  }
  assert.doesNotMatch(dockerfile, /replace_(?:scoped_)?node_module[^\n]*(?:eas-cli|netlify-cli|\/vercel\/)/);
  assert.doesNotMatch(dockerfile, /rm -f[^\n]*local-functions-proxy/);
});

test('CloudCLI installs the exact official registry graph with locked lifecycle scripts', () => {
  const version = productFacts.cloudcli.version;
  assert.equal(cloudcliManifest.dependencies['@cloudcli-ai/cloudcli'], version);
  assert.equal(cloudcliPackages[''].dependencies['@cloudcli-ai/cloudcli'], version);
  assert.equal(cloudcliPackage.version, version);
  assert.equal(cloudcliPackage.resolved, `https://registry.npmjs.org/@cloudcli-ai/cloudcli/-/cloudcli-${version}.tgz`);
  assert.match(immutableInputs, /name: CloudCLI official npm runtime/);
  for (const value of [cloudcliLockPath, cloudcliManifestPath, cloudcliPackage.resolved, cloudcliPackage.integrity]) {
    assert.ok(immutableInputs.includes(value), `immutable CloudCLI evidence should bind ${value}`);
  }
  assert.match(gitAttributes, /^vendor\/locks\/\*\*\/\*\.json text eol=lf$/m);
  assert.doesNotMatch(cloudcliLockSource + cloudcliManifestSource, /\r/);
  for (const [path, pkg] of Object.entries(cloudcliPackages)) {
    if (!path) continue;
    assert.equal(new URL(pkg.resolved).origin, 'https://registry.npmjs.org', path);
    assert.match(pkg.integrity, /^sha512-[A-Za-z0-9+/]{86}==$/, path);
  }
  const lifecycle = Object.entries(cloudcliPackages).filter(([, pkg]) => pkg.hasInstallScript)
    .map(([path, pkg]) => `${path.split('node_modules/').at(-1)}@${pkg.version}`).sort();
  assert.deepEqual(Object.keys(cloudcliManifest.allowScripts).sort(), lifecycle);
  assert.ok(Object.values(cloudcliManifest.allowScripts).every((allowed) => allowed === true));
  assert.ok(dockerfile.includes(`COPY ${cloudcliRoot}/ /opt/holyclaude/cloudcli/`));
  for (const value of [sha256(cloudcliManifestSource), sha256(cloudcliLockSource), cloudcliPackage.integrity]) {
    assert.ok(dockerfile.includes(value), `CloudCLI Docker install should bind ${value}`);
  }
  assert.match(dockerfile, /npm ci --omit=dev --strict-allow-scripts/);
  assert.match(dockerfile, /ln -s \/opt\/holyclaude\/service\/holyclaude-cloudcli-cli\.mjs \/usr\/local\/bin\/cloudcli/);
  assert.doesNotMatch(dockerfile, /cloudcli-ai-cloudcli.*\.tgz|CLOUDCLI_(?:NANOID|FAST_URI|JS_YAML|SHRINKWRAP)|verify-cloudcli-account-management/);
});

test('CloudCLI YAML runtime probe rejects a parser that accepts excess merges', () => {
  const probe = browserRuntimeChecks.match(/const yaml = require\('js-yaml'\);([\s\S]*?)(?=\nconst matter)/)?.[1];
  assert.ok(probe, 'CloudCLI YAML runtime probe must exist');
  const result = spawnSync(process.execPath, [
    '-e', `const assert = require('node:assert/strict'); const yaml = { load() {} }; ${probe}`,
  ], { encoding: 'utf8', timeout: 5_000 });
  assert.notEqual(result.status, 0, 'a no-throw yaml.load must fail the runtime probe');
  assert.match(result.stderr, /Missing expected exception/);
});

test('release workflow keeps v1.7.1 source, native evidence, and promotion gates fail closed', () => {
  assert.match(workflow, /^run-name:.*github\.event_name == 'workflow_dispatch'.*inputs\.mode.*github\.ref_name/m);
  assert.match(workflow, /default: "1\.7\.1"/);
  assert.match(workflow, /baseline="4c6e1ac32598578075603dbe6c100f766e824a25"/);
  assert.match(workflow, /git rev-parse 'v1\.7\.0\^\{commit\}'\)" = "19a63d11951e6d87e1a92ebbdcf855ce76dbd1be"/);
  assert.match(workflow, /SYFT_VERSION: 1\.57\.2/);
  assert.match(workflow, /GRYPE_VERSION: 0\.122\.1/);
  assert.match(workflow, /node scripts\/evaluate-upstream-dependency-report\.mjs/);
  assert.match(workflow, /security\/upstream-dependency-policy\.json/);
  assert.match(workflow, /security\/retained-modified-third-party-baseline\.json/);
  assert.doesNotMatch(workflow, /evaluate-release-security-deferral\.mjs/);
  assert.doesNotMatch(workflow, /security\/openvex\.json/);
  assert.match(workflow, /name: Upload security evidence[\s\S]+if: always\(\)[\s\S]+if-no-files-found: error/);
  assert.match(workflow, /name: Revalidate candidate security evidence/);
  assert.match(workflow, /-o "syft-json=\$\{evidence_dir\}\/sbom\.syft\.json"/);
  assert.match(workflow, /--syft-json "\$\{evidence_dir\}\/sbom\.syft\.json"/);
  assert.match(workflow, /syft "\$\{image\}" --from registry --parallelism 1/);
  assert.match(workflow, /\.dockerhub_ref \+ "@" \+ \.dockerhub_digest/);
  assert.match(workflow, /test "\$\(jq -r \.image "\$\{metadata\}"\)" = "\$\{image_ref\}"/);
  assert.match(workflow, /if jq -e '\.scanner\.source\.type == "sbom-file"'/);
  assert.match(workflow, /source_args=\(--expected-source-target "\$\{source_target\}"\)/);
  assert.match(workflow, /sha256sum -c SHA256SUMS/);
  assert.match(workflow, /expected_targets = \{\("full", "amd64"\), \("full", "arm64"\), \("slim", "amd64"\), \("slim", "arm64"\)\}/);
  assert.match(workflow, /name: Publish and verify immutable version tags/);
  assert.match(workflow, /name: Roll back mutable aliases after failed final smoke/);
  assert.match(workflow, /rhysd\/actionlint@sha256:b1934ee5f1c509618f2508e6eb47ee0d3520686341fec936f3b79331f9315667/);
  assert.equal((workflow.match(/uses: actions\/checkout@/g) ?? []).length, (workflow.match(/persist-credentials: false/g) ?? []).length);
  for (const match of workflow.matchAll(/^\s*uses:\s*[^@\s]+@([^\s#]+)/gm)) {
    assert.match(match[1], /^[0-9a-f]{40}$/, `Action ref should be a full SHA: ${match[0].trim()}`);
  }
});

test('release workflow separates the approved parent from retained v1.6.4 inputs', () => {
  const expectedBaseline = 'baseline="20e9e10681aec9b091bb54da8755f8a1c59f69bb"';
  const baselineAssignments = workflow.match(/^\s*baseline="[0-9a-f]{40}"\r?$/gm) ?? [];
  assert.equal(baselineAssignments.length, 3, 'workflow must bind source, CloudCLI, and FFmpeg guards to the release baseline');
  assert.equal(baselineAssignments[0].trim(), 'baseline="4c6e1ac32598578075603dbe6c100f766e824a25"');
  assert.ok(baselineAssignments.slice(1).every((entry) => entry.trim() === expectedBaseline));
  assert.match(workflow, /Require retained CloudCLI artifact and overlay inputs to remain unchanged/);
  assert.match(workflow, /node scripts\/verify-cloudcli-official-inputs\.mjs/);
  assert.match(workflow, /Require retained FFmpeg builder and patch inputs to remain unchanged/);
  assert.doesNotMatch(workflow, /Verify FFmpeg artifacts from two empty-cache builds when inputs changed/);
});

test('runtime smoke rotates CloudCLI credentials and rejects the old token', () => {
  const runtimeChecks = readFileSync('tests/browser_runtime_container_checks.sh', 'utf8');
  assert.match(runtimeChecks, /assert_cloudcli_security_dependencies\(\)/);
  assert.match(runtimeChecks, /LIMIT_FIELD_NESTING/);
  assert.match(runtimeChecks, /maxFragments: 2/);
  assert.match(runtimeChecks, /cloudcli_security_dependencies=ok/);
  assert.match(runtimeChecks, /rotate_cloudcli_account\(\)/);
  assert.match(runtimeChecks, /api\/auth\/change-password/);
  assert.match(runtimeChecks, /api\/auth\/user\?token=/);
  assert.match(runtimeChecks, /old WebSocket token status/);
  assert.match(runtimeChecks, /api\/auth\/login/);
  assert.match(runtimeChecks, /api\/auth\/logout/);
  assert.match(runtimeChecks, /cloudcli_account=rotated old_token_rejected=true/);
  assert.match(runtimeChecks, /npm ls --global --depth=0 --json/);
  assert.match(runtimeChecks, /pip', 'inspect', '--local'/);
  assert.match(runtimeChecks, /direct_package_inventory=exact/);
  assert.match(runtimeChecks, /eas-cli\/node_modules\/tar\/package\.json/);
  assert.match(runtimeChecks, /npm\/node_modules\/tar\/package\.json/);
  assert.match(runtimeChecks, /npm tar dependency/);
  assert.match(runtimeChecks, /npm tar package version[\s\S]{0,180}"7\.5\.22"/);
  assert.match(runtimeChecks, /npm tar dependency declaration[\s\S]{0,180}"\^7\.5\.22"/);
  assert.match(runtimeChecks, /npm --prefix \/usr\/local\/lib\/node_modules\/npm ls tar --all/);
  assert.match(runtimeChecks, /EAS tar package version/);
  assert.match(runtimeChecks, /EAS tar package version[\s\S]{0,180}"7\.5\.22"/);
  assert.match(runtimeChecks, /EAS tar dependency[\s\S]{0,180}"7\.5\.22"/);
  assert.match(runtimeChecks, /invalid EAS tar module/);
  assert.match(runtimeChecks, /Vercel vc-native package version[\s\S]{0,320}"68\.0\.0"/);
  assert.match(runtimeChecks, /@vercel\/vc-native-linux-\$\{vercel_native_arch\}/);
  assert.match(runtimeChecks, /vercel_native_root}\/package\.json/);
  for (const expected of [
    'npm --prefix /usr/local/lib/node_modules/wrangler ls undici --all',
    'npm --prefix /usr/local/lib/node_modules/@earendil-works/pi-coding-agent ls undici --all',
    'npm --prefix /usr/local/lib/node_modules/eas-cli ls nanoid --all',
    'npm --prefix /usr/local/lib/node_modules/prisma ls mysql2 --all',
    'npm --prefix /usr/local/lib/node_modules/pm2 ls js-yaml --all',
    'npm --prefix /usr/local/lib/node_modules/@marp-team/marp-cli ls @xmldom/xmldom --all',
    'npm --prefix /usr/local/lib/node_modules/wrangler ls sharp --all',
    'npm --prefix /usr/local/lib/node_modules/netlify-cli ls sharp --all',
    'npm --prefix /usr/local/lib/node_modules/netlify-cli ls toml cron-parser raw-body --all',
    'wrangler --version',
    'pi --version',
    'PM2_HOME="$SENTINEL_ROOT/pm2" pm2 --version',
  ]) assert.ok(runtimeChecks.includes(expected), `runtime smoke should exercise ${expected}`);
  for (const expected of [
    'npm --prefix /opt/holyclaude/cloudcli ls js-yaml --all',
    'cloudcli_js_yaml_merge_limit=ok',
    'netlify_sharp_png_transform=ok',
    'netlify_sharp_avif_decode=ok',
  ]) assert.ok(runtimeChecks.includes(expected), `runtime smoke should enforce security refresh contract ${expected}`);
  assert.match(runtimeChecks, /wrangler\/package\.json'\)\.dependencies\.undici"\)" "7\.30\.2"/);
  assert.match(runtimeChecks, /Prisma mysql2 dependency[\s\S]{0,180}"3\.24\.4"/);
  assert.match(runtimeChecks, /Prisma mysql2 package version[\s\S]{0,180}"3\.24\.4"/);
  assert.match(runtimeChecks, /PM2 js-yaml dependency[\s\S]{0,180}"4\.3\.2"/);
  assert.match(runtimeChecks, /PM2 js-yaml package version[\s\S]{0,180}"4\.3\.2"/);
  assert.match(runtimeChecks, /Marp speech-rule-engine xmldom dependency[\s\S]{0,240}"0\.9\.12"/);
  assert.match(runtimeChecks, /Marp xmldom package version[\s\S]{0,240}"0\.9\.12"/);
  assert.match(runtimeChecks, /xmldom_require_well_formed=ok/);
  assert.match(runtimeChecks, /Wrangler Miniflare sharp dependency[\s\S]{0,180}"0\.35\.5"/);
  assert.match(runtimeChecks, /Wrangler sharp package version[\s\S]{0,180}"0\.35\.5"/);
  assert.match(runtimeChecks, /Wrangler sharp libvips version[\s\S]{0,180}"8\.18\.7"/);
  assert.match(runtimeChecks, /Wrangler sharp libheif version[\s\S]{0,180}"1\.23\.5"/);
  assert.match(dockerfile, /wrangler_sharp_vips expected=%s actual=%s/);
  assert.match(dockerfile, /WRANGLER_SHARP_VIPS_EXPECTED=8\.18\.7/);
  assert.match(dockerfile, /wrangler_sharp_heif expected=%s actual=%s/);
  assert.match(dockerfile, /WRANGLER_SHARP_HEIF_EXPECTED=1\.23\.5/);
  assert.match(runtimeChecks, /sharp_transform=ok/);
  assert.match(runtimeChecks, /toml: '\^5\.0\.0'/);
  assert.match(runtimeChecks, /'cron-parser': '\^5\.0\.0'/);
  assert.match(runtimeChecks, /'raw-body': '\^4\.0\.0'/);
  assert.match(runtimeChecks, /semver\.satisfies\(installedVersion, declaredRange\)/);
  assert.match(runtimeChecks, /acceptedCronVersions = \['5\.10\.1', '5\.10\.2'\]/);
  assert.match(runtimeChecks, /rejectedCronVersions = \['6\.0\.0', 'not-a-version'\]/);
  assert.match(runtimeChecks, /netlify_dependency_range_guard=ok/);
  assert.match(runtimeChecks, /netlify_dependency name=\$\{name\} range=\$\{declaredRange\} version=\$\{installedVersion\} satisfies=ok/);
  assert.doesNotMatch(runtimeChecks, /Netlify CLI cron-parser package version/);
  assert.match(runtimeChecks, /netlify_toml_prototype_pollution=blocked/);
  assert.match(runtimeChecks, /netlify_toml_depth_limit=ok/);
  assert.match(runtimeChecks, /netlify_rust_runtime=ok/);
  assert.match(runtimeChecks, /libssh-gcrypt-4 package version/);
  assert.match(runtimeChecks, /! dpkg-query -W libssh-gcrypt-4/);
});

test('plugin reproducibility compares dependency trees and built files', () => {
  const pluginSmoke = readFileSync('tests/plugin_reproducibility_smoke.sh', 'utf8');
  assert.match(pluginSmoke, /npm ls --all --omit=dev --json/);
  assert.match(pluginSmoke, /find \. -type f -print0 \| sort -z \| xargs -0 sha256sum/);
  assert.match(pluginSmoke, /build-output=/);
});

test('Web Terminal rebuild fails closed before a blocked node-pty lifecycle can reach native load', () => {
  const pluginSmoke = readFileSync('tests/plugin_reproducibility_smoke.sh', 'utf8');
  assert.deepEqual(webTerminalLock.packages['node_modules/node-pty'], {
    version: '1.1.0',
    resolved: 'https://registry.npmjs.org/node-pty/-/node-pty-1.1.0.tgz',
    integrity: 'sha512-20JqtutY6JPXTUnL0ij1uad7Qe1baT46lyolh2sSENDd4sTzKZ4nmAFkeAARDKwmlLjPx6XKRlwRUxwjOy+lUg==',
    hasInstallScript: true,
    license: 'MIT',
    dependencies: {
      'node-addon-api': '^7.1.0',
    },
  });
  assert.deepEqual(
    {
      version: webTerminalLock.packages['node_modules/esbuild'].version,
      integrity: webTerminalLock.packages['node_modules/esbuild'].integrity,
      hasInstallScript: webTerminalLock.packages['node_modules/esbuild'].hasInstallScript,
    },
    {
      version: '0.25.12',
      integrity: 'sha512-bbPBYYrtZbkt6Os6FiTLCTFxvq4tt3JKall1vRwshA3fdVztsLAatFaZobhkBC8/BrPetoa0oksYoKXoG4ryJg==',
      hasInstallScript: true,
    },
  );
  assert.match(dockerfile, /patch-cloudcli-web-terminal-install-policy\.mjs/);
  assert.match(dockerfile, /npm ci --strict-allow-scripts[\s\S]+node -e "require\('node-pty'\)" && npm run build/);
  assert.match(pluginSmoke, /npm ci --strict-allow-scripts/);
  assert.match(pluginSmoke, /require\('\/tmp\/plugin-proof-web-terminal-second\/node_modules\/node-pty'\)/);
  assert.match(pluginSmoke, /pty\.spawn\('\/bin\/sh'/);
  assert.match(pluginSmoke, /web-terminal-native=ok/);
});

test('current Debian Critical matches have exact vendor-severity evidence', () => {
  const reviews = JSON.parse(advisoryReviews).reviews;
  const review = reviews.find((item) => item.id === 'libssh2-bookworm-minor');
  assert.deepEqual(review.vulnerabilities, ['CVE-2026-7598']);
  assert.deepEqual(review.component, {
    names: ['libssh2-1'],
    versions: ['1.10.0-3+b1'],
    types: ['deb'],
    locationPatterns: ['^/usr/share/doc/', '^/var/lib/dpkg/'],
  });
  assert.equal(review.disposition, 'vendor_severity');
  assert.equal(review.effectiveSeverity, 'Low');
  assert.equal(review.authority.url, 'https://security-tracker.debian.org/tracker/CVE-2026-7598');
  assert.equal(review.reviewedAt, '2026-09-01');
  assert.equal(review.expiresAt, '2026-10-01');
});

test('libssh findings use exact backend, version, and vendor-severity evidence', () => {
  const reviews = JSON.parse(advisoryReviews).reviews;
  const vex = JSON.parse(readFileSync('security/openvex.json', 'utf8'));
  const backend = reviews.find((item) => item.id === 'v155-libssh-gcrypt-backend-not-affected');
  const version15370 = reviews.find(
    (item) => item.id === 'v155-libssh-cve-2026-15370-pre-011-not-affected',
  );
  const version59849 = reviews.find(
    (item) => item.id === 'v155-libssh-cve-2026-59849-pre-011-not-affected',
  );
  const callback = reviews.find((item) => item.id === 'v155-libssh-channel-callback-vendor-medium');

  assert.deepEqual(backend.vulnerabilities, ['CVE-2026-59847']);
  assert.deepEqual(version15370.vulnerabilities, ['CVE-2026-15370']);
  assert.deepEqual(version59849.vulnerabilities, ['CVE-2026-59849']);
  assert.deepEqual(callback.vulnerabilities, ['CVE-2026-59850']);
  for (const review of [backend, version15370, version59849, callback]) {
    assert.deepEqual(review.component, {
      names: ['libssh-gcrypt-4'],
      versions: ['0.10.6-0+deb12u2'],
      types: ['deb'],
      locationPatterns: ['^/usr/share/doc/', '^/var/lib/dpkg/'],
    });
    assert.deepEqual(review.variants, ['full']);
  }
  assert.equal(backend.disposition, 'not_affected');
  assert.equal(version15370.disposition, 'not_affected');
  assert.equal(version59849.disposition, 'not_affected');
  assert.equal(callback.disposition, 'vendor_severity');
  assert.equal(callback.effectiveSeverity, 'Medium');
  assert.ok(vex.statements.some((item) => item['@id'] === backend.vexStatement));
  assert.ok(vex.statements.some((item) => item['@id'] === version15370.vexStatement));
  assert.ok(vex.statements.some((item) => item['@id'] === version59849.vexStatement));
  assert.match(browserRuntimeChecks, /libssh_backend=gcrypt openssl=absent/);
});

test('release OpenVEX identity uses the v1.6.4 review date', () => {
  const vex = JSON.parse(readFileSync('security/openvex.json', 'utf8'));
  assert.equal(vex['@id'], 'urn:holyclaude:openvex:v1.6.4');
  assert.equal(vex.timestamp, '2026-10-01T00:00:00Z');
});

test('json-server smoke tolerates only wait cleanup failure', () => {
  assertJsonServerWaitCannotMaskProbeFailure(dockerfile);
  const maskedFixture = dockerfile.replace(
    /\{ \\\r?\n\s+wait "\$JSON_SERVER_PID" 2>\/dev\/null \|\| true; \\\r?\n\s+\} && \\/,
    'wait "$JSON_SERVER_PID" 2>/dev/null || true && ' + '\\',
  );
  assert.throws(() => assertJsonServerWaitCannotMaskProbeFailure(maskedFixture));
});

test('Dockerfile omits unused package overlay arguments', () => {
  for (const prefix of ['GLOB_', 'NODE_FORGE_', 'UNDICI_7_']) {
    assert.doesNotMatch(dockerfile, new RegExp(`^ARG ${prefix}`, 'm'));
  }
});

test('removed Netlify proxy findings cannot be carried as risk exceptions', () => {
  const reviews = JSON.parse(advisoryReviews).reviews;
  assert.equal(
    reviews.some((item) => item.component.locationPatterns.some((pattern) => pattern.includes('local-functions-proxy'))),
    false,
  );
});

test('Netlify 27 no longer carries the image-size backport target', () => {
  assert.equal(existsSync('scripts/patch-netlify-image-size.mjs'), false);
  assert.doesNotMatch(dockerfile, /patch-netlify-image-size\.mjs/);
  assert.match(browserRuntimeChecks, /netlify image-size downstream backport=not-required/);
  assert.doesNotMatch(advisoryReviews, /v157-netlify-image-size-downstream-backport/);
});

test('FFmpeg security backport is isolated and runtime-probed', () => {
  assert.match(dockerfile, /AS ffmpeg-security-builder/);
  assert.match(dockerfile, /AS ffmpeg-security-builder\nENV DEBIAN_FRONTEND=noninteractive/);
  assert.match(dockerfile, /AS ffmpeg-security-builder[\s\S]*ARG VARIANT[\s\S]*if \[ "\$VARIANT" = "full" \]; then/);
  assert.match(dockerfile, /mkdir -p \/out\/ffmpeg-security-backport/);
  assert.match(dockerfile, /build-ffmpeg-security-backport\.sh/);
  assert.match(dockerfile, /COPY --from=ffmpeg-security-builder \/out\/ffmpeg-security-backport/);
  assert.match(dockerfile, /FFMPEG_BACKPORT_VERSION=7:5\.1\.9-0\+deb12u1\+holyclaude2/);
  assert.match(dockerfile, /COPY --from=ffmpeg-upstream-candidate \/opt\/ffmpeg\/ \/opt\/ffmpeg\//);
  assert.match(browserRuntimeChecks, /for cli in ffmpeg ffprobe ffplay; do/);
  assert.match(browserRuntimeChecks, /require_eq "\$cli path".*"\/opt\/ffmpeg\/9\.1\/bin\/\$cli"/);
  assert.match(browserRuntimeChecks, /require_eq "\$cli upstream version".*"9\.1"/);
  assert.match(browserRuntimeChecks, /\/usr\/bin\/ffmpeg -version/);
  assert.match(browserRuntimeChecks, /\$2 == "cfhd"/);
  assert.match(browserRuntimeChecks, /\$2 == "dvbsub"/);
  assert.match(browserRuntimeChecks, /ffmpeg-smoke\.mkv/);
  assert.doesNotMatch(advisoryReviews, /"7:5\.1\.9-0\+deb12u1"/);
  assert.match(advisoryReviews, /"id": "v155-ffmpeg-high-exception"[\s\S]{0,1200}"7:5\.1\.9-0\+deb12u1\+holyclaude2"/);
});

test('Prisma and PM2 use their fixed upstream dependency trees', () => {
  assert.doesNotMatch(dockerfile, /PRISMA_MYSQL2|FULL_JS_YAML|registry\.npmjs\.org\/mysql2/);
  assert.match(dockerfile, /PRISMA_ROOT=\/usr\/local\/lib\/node_modules\/prisma[\s\S]*dependencies\.mysql2[\s\S]*3\.24\.4/);
  assert.match(dockerfile, /require\('\$MYSQL2_ROOT\/package\.json'\)\.version[\s\S]*3\.24\.4/);
  assert.match(dockerfile, /typeof require\('\$MYSQL2_ROOT'\)\.createConnection/);
  assert.match(dockerfile, /pm2\/package\.json'\)\.dependencies\['js-yaml'\]"\)" = "4\.3\.2"/);
  assert.match(dockerfile, /pm2\/node_modules\/js-yaml\/package\.json'\)\.version"\)" = "4\.3\.2"/);
  assert.doesNotMatch(immutableInputs, /name: (?:Prisma mysql2|Full-image js-yaml) nested package/);
  assert.doesNotMatch(immutableInputs, /name: Full-image undici 8 nested package/);
  assert.match(immutableInputs, /name: Full-image xmldom nested package[\s\S]*version: 0\.9\.12[\s\S]*archive-sha256: 08245e18c248b957b4c6e07f8549ad5f55ae11b7a8abd4c1113a0fd61ddc67ee[\s\S]*npm-integrity: "sha512-5AXjrcMClTryPe9LgZrygpB1lj7s0S9E0\+W\+AHaVKAVyHanafK86iPSvG5xHVSp\/jC\+VH1UXu0TAEmY279xH7A=="/);
});

test('CloudCLI runtime dependency expectations match the frozen official graph', () => {
  const block = browserRuntimeChecks.match(/for \(const \[dependency, version\] of Object\.entries\(\{([\s\S]*?)\}\)\)/);
  assert.ok(block, 'CloudCLI runtime dependency assertions must exist');
  const expected = Object.fromEntries([...block[1].matchAll(/['"]?([@\w/-]+)['"]?:\s*'([^']+)'/g)].map((match) => [match[1], match[2]]));
  for (const dependency of [
    '@vscode/ripgrep', 'better-sqlite3', 'brace-expansion', 'dompurify', 'express', 'fast-uri',
    'gray-matter', 'hono', 'ip-address', 'js-yaml', 'jws', 'multer', 'node-pty', 'path-to-regexp',
    'picomatch', 'tar-fs', 'ws', 'yaml',
  ]) {
    assert.ok(expected[dependency], dependency);
    assert.equal(expected[dependency], cloudcliPackages[`node_modules/${dependency}`]?.version, dependency);
  }
  assert.ok(browserRuntimeChecks.includes('createRequire(`${cloudcliRoot}/package.json`)'));
});

test('Azure CLI uses its compatible bundled cryptography and runtime probes', () => {
  assert.doesNotMatch(dockerfile, /AS cryptography-security-builder/);
  assert.doesNotMatch(dockerfile, /cryptography_security_backport_smoke\.py/);
  assert.match(dockerfile, /ARG AZURE_CLI_VERSION=2\.94\.0-1~bookworm/);
  assert.match(dockerfile, /ARG AZURE_CLI_PYJWT_VERSION=2\.15\.1/);
  assert.match(dockerfile, /ARG AZURE_CLI_PYJWT_WHEEL_SHA256=42d59d631f7768a1028a64c7ff581a9bf7519804daf91fc5b6c56e30eec5e193/);
  assert.match(dockerfile, /ARG AZURE_CLI_URLLIB3_VERSION=2\.8\.0/);
  assert.match(dockerfile, /ARG AZURE_CLI_URLLIB3_WHEEL_SHA256=0cf3cae568d36aa9576b28dfb35f11328f1cb974ca7647d9475ebb86c75ac6e3/);
  assert.match(dockerfile, /pyjwt-\$\{AZURE_CLI_PYJWT_VERSION\}-py3-none-any\.whl/);
  assert.match(dockerfile, /\/opt\/az\/bin\/python3 -m pip install --no-cache-dir --no-deps/);
  assert.match(dockerfile, /test "\$\(\/opt\/az\/bin\/python3 --version\)" = "Python 3\.14\.10"/);
  assert.match(dockerfile, /import cryptography; print\(cryptography\.__version__\).*48\.0\.1/);
  assert.match(dockerfile, /import importlib\.metadata; print\(importlib\.metadata\.version\("PyJWT"\)\).*AZURE_CLI_PYJWT_VERSION/);
  assert.match(dockerfile, /\/opt\/az\/bin\/python3 -m pip check/);
  assert.match(browserRuntimeChecks, /Azure CLI bundled cryptography/);
  assert.match(browserRuntimeChecks, /Azure CLI bundled PyJWT[\s\S]{0,160}"2\.15\.1"/);
  assert.match(browserRuntimeChecks, /Azure CLI bundled urllib3[\s\S]{0,160}"2\.8\.0"/);
  assert.match(browserRuntimeChecks, /Azure CLI version[\s\S]{0,240}"2\.94\.0"/);
  assert.match(browserRuntimeChecks, /jwt\.encode\(\{"sub": "smoke"\}/);
  assert.match(browserRuntimeChecks, /requests\.get\(f"http:\/\/127\.0\.0\.1:/);
  assert.match(browserRuntimeChecks, /az config get core\.collect_telemetry/);
});
