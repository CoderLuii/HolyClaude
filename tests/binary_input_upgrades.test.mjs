import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = (file) => readFileSync(file, 'utf8');
const dockerfile = read('Dockerfile');

test('Cursor replacement Node assertion follows the selected main runtime', () => {
  const runtime = dockerfile.match(/^FROM node:(\d+\.\d+\.\d+)-bookworm-slim@sha256:[0-9a-f]+$/m)?.[1];
  const cursor = dockerfile.match(/test "\$\("\$CURSOR_DIR\/node" --version\)" = "v([^"]+)"/)?.[1];
  assert.ok(runtime);
  assert.match(dockerfile, /ln -s \/usr\/local\/bin\/node "\$CURSOR_DIR\/node"/);
  assert.equal(cursor, runtime, 'the symlink uses the main Node runtime, not the removed bundled binary');
});
const immutableInputs = read('security/immutable-inputs.yml');
const workflow = read('.github/workflows/docker-publish.yml');
const cloudcliArtifactBuilder = read('scripts/build-cloudcli-account-management-artifact.mjs');
const cloudcliArtifactContainerBuilder = read('scripts/build-cloudcli-account-management-artifact-container.mjs');
const runtimeChecks = read('tests/browser_runtime_container_checks.sh');
const developerToolsSmoke = read('tests/developer_tools_smoke.sh');
const cursorOwnerGuard = read('scripts/patch-global-node-security-dependencies.mjs');
const junieGuard = read('tests/junie_applicability_guard.py');
const optionalDockerRecipe = read('examples/docker-client/Dockerfile');
const optionalDockerChecks = read('tests/validate_optional_docker_client.sh');
const additionalLinuxRuntimeChecks = read('tests/full_additional_linux_advisory_runtime_checks.sh');
const architectureDocs = read('docs/architecture.md');
const thirdPartyNotices = read('THIRD-PARTY-NOTICES');
const productFacts = JSON.parse(read('contracts/product-facts.json'));
const cloudcliManifest = JSON.parse(read('vendor/artifacts/cloudcli-account-management.manifest.json'));

test('updates runtime Node while preserving custom builder provenance', () => {
  const buildImage = 'node:26.9.0-bookworm-slim@sha256:c8fedd782bcd1b68d8a7d1ed2577b5f820eba820871323f605292651ff11e3c6';
  const runtimeImage = 'node:26.14.0-bookworm-slim@sha256:c54438ba7af5c051f986abcbd084d07111a0c442343f3c27941806a4dddcb57c';
  assert.match(cloudcliArtifactBuilder, /const expectedBuildImage = 'node:26\.9\.0-bookworm-slim@sha256:c8fedd782bcd1b68d8a7d1ed2577b5f820eba820871323f605292651ff11e3c6'/);
  assert.match(cloudcliArtifactContainerBuilder, /const buildImage = 'node:26\.9\.0-bookworm-slim@sha256:c8fedd782bcd1b68d8a7d1ed2577b5f820eba820871323f605292651ff11e3c6'/);
  assert.equal(dockerfile.match(/^FROM node:[^\r\n]+/gm)?.filter((line) => line === `FROM ${runtimeImage}`).length, 1);
  assert.match(dockerfile, /^FROM node:26\.14\.0-bookworm-slim@sha256:c54438ba7af5c051f986abcbd084d07111a0c442343f3c27941806a4dddcb57c AS ffmpeg-security-builder$/m);
  assert.match(dockerfile, /test "\$\("\$CURSOR_DIR\/node" --version\)" = "v26\.14\.0"/);
  assert.match(runtimeChecks, /require_eq "Node version" "\$\(node --version\)" "v26\.14\.0"/);
  assert.match(developerToolsSmoke, /assert\.equal\(process\.version, 'v26\.14\.0'/);
  assert.doesNotMatch(architectureDocs, /Node 26\.8\.2 runtime/);
  assert.doesNotMatch(thirdPartyNotices, /Node 26\.8\.2 runtime|Version: 26\.8\.2 base image/);
  assert.match(thirdPartyNotices, /## Node\.js[\s\S]{0,100}Version: 26\.14\.0 base image/);
  assert.equal(cloudcliManifest.build.image, buildImage);
  assert.equal(cloudcliManifest.build.node, 'v26.9.0');
  assert.match(immutableInputs, /name: FFmpeg security builder\s+reference: node:26\.14\.0-bookworm-slim\s+digest: sha256:c54438ba7af5c051f986abcbd084d07111a0c442343f3c27941806a4dddcb57c\s+status: updated/);
  assert.match(immutableInputs, /name: HolyClaude runtime\s+reference: node:26\.14\.0-bookworm-slim\s+digest: sha256:c54438ba7af5c051f986abcbd084d07111a0c442343f3c27941806a4dddcb57c/);
});

test('pins the verified native binary candidates and runtime contracts', () => {
  for (const expected of [
    'ARG CLAUDE_CODE_VERSION=2.1.334',
    'ARG CLAUDE_BINARY_SHA256_AMD64=38f89b5acce0c658cd0145adb53b27bcd26fa046f068d858f2df98c9f0467b05',
    'ARG CLAUDE_BINARY_SHA256_ARM64=a15c00ae43f61525d9820ba3b7c723093228dcb5ed26c1285ca9760f7c95adf9',
    'ARG GITHUB_CLI_VERSION=2.106.0',
    'ARG GITHUB_CLI_PACKAGE_SHA256_AMD64=d76d387b8fe7619b9b7bfdf40883fa2b38f6e80cf773a3f4b1fcd5e8070ab346',
    'ARG GITHUB_CLI_PACKAGE_SHA256_ARM64=8951c515bd53f48b5b98803441d88673651beac96cebbc07a04c3311867148e5',
    'ARG CURSOR_BUILD_ID=2026.12.01-2cce722',
    'ARG CURSOR_ARCHIVE_SHA256_AMD64=c4eb58806b21affc0e84f52501f3429c5acc3c7d9307282e7924f16975396cb6',
    'ARG CURSOR_ARCHIVE_SHA256_ARM64=b0e67e5c4d0c3f21b2d3971be5eec0bb48b8ef8bb1dfd40b88160988c30c4be1',
    'ARG CURSOR_LAUNCHER_SHA256=db784642e79953fad9d038d88766aa14f0829e20d563ba07cf0032ff83ca4735',
    'ARG JUNIE_VERSION=4269.1',
    'ARG JUNIE_ARCHIVE_SHA256_AMD64=415af564525ec87ccc57fb95b2e0205ca538f924b8089e27388c092fa36d0783',
    'ARG JUNIE_ARCHIVE_SHA256_ARM64=b949a110614aac28f7a9967e0a7b98fc48cf069453efe4e5168dde57002b5811',
  ]) assert.ok(dockerfile.includes(expected), `Dockerfile should bind ${expected}`);

  assert.equal(productFacts.aiClis.find((cli) => cli.id === 'claude-code')?.version, '2.1.334');
  assert.equal(productFacts.aiClis.find((cli) => cli.id === 'cursor-agent')?.version, '2026.12.01-2cce722');
  assert.equal(productFacts.aiClis.find((cli) => cli.id === 'junie')?.version, '4269.1');
  assert.match(runtimeChecks, /require_eq "Claude Code version"[^\n]+"2\.1\.334"/);
  assert.match(runtimeChecks, /require_eq "GitHub CLI version"[^\n]+"2\.106\.0"/);
  assert.match(runtimeChecks, /require_eq "Cursor Agent build"[^\n]+"2026\.12\.01-2cce722"/);
  assert.match(runtimeChecks, /require_eq "Junie build"[^\n]+"4269\.1"/);
  assert.match(cursorOwnerGuard, /versions\/2026\.12\.01-2cce722\/node_modules\/piscina\/package\.json/);
  assert.match(dockerfile, /CURSOR_DIR\/node_modules\/piscina\/package\.json[^\n]+4\.9\.4/);
  assert.doesNotMatch(dockerfile, /replace_node_module piscina/);
});

test('preserves the historical Junie 3419.26 applicability guard', () => {
  for (const expected of [
    'VERSION = "3419.26"',
    'JAR_SHA256 = "6e4994ce18e1d4744658c6fb7aec6c99fb5d9b241d27970c2371953f2a0e6295"',
    '"com/intellij/ml/llm/matterhorn/ej/app/cli/gateway/http/GatewayServerKt.class": "ea2c8101bc3ae1ba14f57b799377de73e9e458ed69fafc13b0c56a3bb734a206"',
    '"com/intellij/ml/llm/matterhorn/ej/app/cli/standalone/cli/JunieCli.class": "3133142a6d3e21efa3a53fdf0ad5a4e8651113724665e99f7e1be5bdb72fd992"',
  ]) assert.ok(junieGuard.includes(expected), `Junie guard should bind ${expected}`);
  assert.match(junieGuard, /The --gateway option is not available in this version\. Please use the Nightly build\./);
});

test('pins the verified workflow scanner and action updates', () => {
  for (const expected of [
    'SYFT_VERSION: 1.57.2',
    'GRYPE_VERSION: 0.122.1',
    'SYFT_SHA256_AMD64: ad92bd3ec1b94a3df01d4d0aec199afa9c42b72e86da436ff5f837914d32706b',
    'SYFT_SHA256_ARM64: 8efe605309c98798e1ee0cffdcf8c05ca26819b4cd44c0b03650f1e963e9bdb6',
    'GRYPE_SHA256_AMD64: f1ba7e2917ee1395618de20a98da0aa7c0fb1788927797651047c50502a37538',
    'GRYPE_SHA256_ARM64: 819e5be3d9516432fedb7b6b56df7306c3a16607606dfc05826eefbb00e471da',
    'docker/setup-buildx-action@f87e5991a6d7451dcb8d9637bfbc97413f497069 # v4.4.1',
    'docker/build-push-action@c3c9e263c25d99ce0380d002d59b67737d91b0dc # v7.4.0',
  ]) assert.ok(workflow.includes(expected), `workflow should bind ${expected}`);
});

test('updates the optional Docker CLI and Compose plugin from signed repository packages', () => {
  assert.match(optionalDockerRecipe, /DOCKER_CE_CLI_VERSION=5:29\.10\.1-1~debian\.12~bookworm/);
  assert.match(optionalDockerRecipe, /DOCKER_CLI_UPSTREAM_VERSION=29\.10\.1/);
  assert.match(optionalDockerRecipe, /DOCKER_COMPOSE_PLUGIN_VERSION=5\.8\.1-1~debian\.12~bookworm/);
  assert.match(optionalDockerChecks, /docker-ce-cli\|5:29\.10\.1-1~debian\.12~bookworm/);
  assert.match(optionalDockerChecks, /docker version --format[^\n]+\)" = 29\.10\.1/);
  assert.match(
    immutableInputs,
    /name: Optional Docker CLI release package[\s\S]+version: 29\.10\.1[\s\S]+debian-version: 5:29\.10\.1-1~debian\.12~bookworm[\s\S]+amd64-package-sha256: ea5915a6f051a987cef4079e871e8d5ae21ad9d74538c50fee870ce06e6c8a0d[\s\S]+arm64-package-sha256: 7c8b9e833b2a1ba1c54b0b39a86c3b8adc8626533124b48949841b17de0f286c/,
  );
});

test('uses the current signed Chromium 156 Bookworm security binaries', () => {
  assert.match(dockerfile, /ARG CHROMIUM_DEBIAN_VERSION_AMD64=156\.0\.8078\.114-1~deb12u1/);
  assert.match(dockerfile, /ARG CHROMIUM_DEBIAN_VERSION_ARM64=156\.0\.8078\.114-1~deb12u1/);
  assert.doesNotMatch(dockerfile, /153\.0\.8010\.52-1~deb12u1/);
});
