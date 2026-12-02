import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const dockerfile = readFileSync('Dockerfile', 'utf8');
const immutableInputs = readFileSync('security/immutable-inputs.yml', 'utf8');

test('the paired official Playwright update binds both bundled driver architectures', () => {
  assert.match(dockerfile, /playwright@1\.65\.1/);
  assert.match(dockerfile, /playwright==1\.65\.2/);
  assert.match(immutableInputs, /driver-node-version: 26\.13\.1/);
  assert.match(immutableInputs, /amd64-driver-node-sha256: d931c649850ffa7155b8ceffb400dc916ef325866e509cc52ae36e33e8fbb9a9/);
  assert.match(immutableInputs, /arm64-driver-node-sha256: de21e5b6e081aa16f86413aeba8c77fac44670cb6fe2748cc7c00329e6e6aa3a/);
  assert.doesNotMatch(dockerfile, /PLAYWRIGHT_NODEJS_PATH|playwright\/driver\/node/);
});

test('the official LTS runtime update leaves the retained custom builders pinned', () => {
  assert.match(dockerfile, /FROM node:26\.14\.0-bookworm-slim@sha256:c54438ba7af5c051f986abcbd084d07111a0c442343f3c27941806a4dddcb57c/);
  assert.match(dockerfile, /FROM golang:1\.27\.4-bookworm@sha256:ce59b41415e2524ae99926fe1f37ce48ba8c194dcbd2a56a65436cdcefa2bd34 AS esbuild-builder/);
  assert.match(dockerfile, /FROM node:26\.14\.0-bookworm-slim@sha256:c54438ba7af5c051f986abcbd084d07111a0c442343f3c27941806a4dddcb57c AS ffmpeg-security-builder/);
  assert.match(dockerfile, /COPY vendor\/locks\/cloudcli-1\.37\.11\/ \/opt\/holyclaude\/cloudcli\//);
});

test('stable APIs and retained overlay owners are preserved', () => {
  for (const pin of [
    'json-server@0.17.4',
    'prisma@7.10.1',
    'vercel@68.0.0',
    'netlify-cli@27.22.0',
    '@earendil-works/pi-coding-agent@1.7.0',
    'ARG CLOUDCLI_VERSION=1.37.11',
  ]) assert.ok(dockerfile.includes(pin), `missing retained input ${pin}`);
});
