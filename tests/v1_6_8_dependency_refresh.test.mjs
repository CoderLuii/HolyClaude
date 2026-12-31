import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const dockerfile = readFileSync('Dockerfile', 'utf8');
const facts = JSON.parse(readFileSync('contracts/product-facts.json', 'utf8'));
const immutableInputs = readFileSync('security/immutable-inputs.yml', 'utf8');
const publishWorkflow = readFileSync('.github/workflows/docker-publish.yml', 'utf8');
const sourceWorkflow = readFileSync('.github/workflows/source-security.yml', 'utf8');
const browserRuntimeChecks = readFileSync('tests/browser_runtime_container_checks.sh', 'utf8');
const nodeSecurityOverlay = readFileSync('scripts/patch-global-node-security-dependencies.mjs', 'utf8');

test('v1.7.2 pins the qualified runtime, browser, scanner, and tool refresh', () => {
  for (const value of [
    'golang:1.27.5-bookworm@sha256:d4287285014a0f2664e06158c254c19ac707abbdc2120e66cf6a5b6b6d29ed8f',
    'node:26.15.1-bookworm-slim@sha256:91800df00693b328158b9ed5ed77eb28d63afdba500fed37789eed57dc17e214',
    'python:3.15.3-slim-bookworm@sha256:703fe652e2a2e47adbeaad9e7513221004a80f013c7c2e01a5ddccf2854c43cc',
    'ARG HOLYCLAUDE_VERSION=1.7.2',
    'ARG CHROMIUM_DEBIAN_VERSION_AMD64=156.0.8078.159-1~deb12u1',
    'ARG CHROMIUM_DEBIAN_VERSION_ARM64=156.0.8078.159-1~deb12u1',
    'ARG CLAUDE_CODE_VERSION=2.1.358',
    'ARG JUNIE_VERSION=4269.1',
    'ARG GITHUB_CLI_VERSION=2.106.0',
    'ARG ATUIN_VERSION=18.25.1',
    'npm@12.2.3',
    'pnpm@12.25.1',
    'vite@8.4.0',
    'eslint@10.16.0',
    'wrangler@4.170.0',
    'netlify-cli@27.22.0',
    'pm2@7.1.2',
    'prisma@7.10.1',
    '@google/gemini-cli@0.71.1',
    '@openai/codex@0.172.0',
    'opencode-ai@1.19.6',
    'markdown==3.11.4',
    'xlsxwriter==3.3.5',
    'SETUPTOOLS_VERSION=84.2.1',
  ]) assert.match(dockerfile, new RegExp(value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));

  assert.match(dockerfile, /https:\/\/files\.pythonhosted\.org\/packages\/ef\/55\/6dc6d6bb953bdfc52519a0059592c52b6e3b8ad51cf8256dffceb55b0610\/setuptools-\$\{SETUPTOOLS_VERSION\}-py3-none-any\.whl/);

  assert.doesNotMatch(dockerfile, /golang:1\.27\.3-bookworm/);

  assert.equal(facts.release.tag, 'v1.7.2');
  assert.equal(facts.release.dockerVersion, '1.7.2');
  assert.match(immutableInputs, /^release: v1\.7\.2$/m);
  assert.match(publishWorkflow, /SYFT_VERSION: 1\.58\.0/);
  assert.match(publishWorkflow, /GRYPE_VERSION: 0\.124\.0/);
  assert.match(sourceWorkflow, /SYFT_VERSION: 1\.58\.0/);
  assert.match(sourceWorkflow, /GRYPE_VERSION: 0\.124\.0/);
});

test('Prisma and PM2 use their fixed official dependency trees without overlays', () => {
  assert.doesNotMatch(dockerfile, /PRISMA_MYSQL2_VERSION|prisma-mysql2\.tgz/);
  assert.doesNotMatch(dockerfile, /FULL_JS_YAML_VERSION|full-js-yaml\.tgz/);
  assert.match(dockerfile, /prisma@7\.10\.1/);
  assert.match(dockerfile, /pm2@7\.1\.2/);
  assert.match(dockerfile, /dependencies\.mysql2.*3\.24\.4/);
  assert.match(dockerfile, /dependencies\['js-yaml'\].*4\.3\.2/);
  assert.doesNotMatch(immutableInputs, /name: Prisma mysql2 nested package/);
  assert.doesNotMatch(immutableInputs, /name: Full-image js-yaml nested package/);
});

test('the release preserves pinned Playwright, official CloudCLI, and existing patch boundaries', () => {
  assert.match(dockerfile, /playwright@1\.65\.1/);
  assert.match(dockerfile, /playwright==1\.65\.2/);
  assert.match(dockerfile, /ARG CLOUDCLI_VERSION=1\.37\.13/);
  assert.doesNotMatch(dockerfile, /patch-cloudcli-minimax-models/);
  assert.match(dockerfile, /FFMPEG_BACKPORT_VERSION=7:5\.1\.9-0\+deb12u1\+holyclaude2/);
});

test('the full runtime smoke follows Debian Bookworm libssh u3 and verifies the Gcrypt backend', () => {
  assert.match(
    browserRuntimeChecks,
    /require_eq "libssh-gcrypt-4 package version"[^\n]+"0\.10\.6-0\+deb12u3"/,
  );
  assert.ok(
    browserRuntimeChecks.includes(
      "    ldd \"$libssh_gcrypt_path\" | grep -q 'libgcrypt\\.so'",
    ),
  );
  assert.ok(
    browserRuntimeChecks.includes(
      "    ! ldd \"$libssh_gcrypt_path\" | grep -Eq 'libcrypto\\.so|libssl\\.so'",
    ),
  );
});

test('the full runtime smoke checks the official Pi Undici dependency', () => {
  assert.doesNotMatch(nodeSecurityOverlay, /pi-coding-agent/);
  assert.match(browserRuntimeChecks, /require_eq "Pi undici dependency"[^\n]+"8\.12\.4"/);
  assert.match(browserRuntimeChecks, /require_eq "Pi undici package version"[^\n]+"8\.12\.4"/);
});
