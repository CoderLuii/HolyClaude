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
  assert.match(dockerfile, /FROM node:26\.15\.1-bookworm-slim@sha256:91800df00693b328158b9ed5ed77eb28d63afdba500fed37789eed57dc17e214/);
  assert.match(dockerfile, /FROM golang:1\.27\.5-bookworm@sha256:d4287285014a0f2664e06158c254c19ac707abbdc2120e66cf6a5b6b6d29ed8f AS esbuild-builder/);
  assert.match(dockerfile, /FROM node:26\.15\.1-bookworm-slim@sha256:91800df00693b328158b9ed5ed77eb28d63afdba500fed37789eed57dc17e214 AS ffmpeg-security-builder/);
  assert.match(dockerfile, /COPY vendor\/locks\/cloudcli-1\.37\.13\/ \/opt\/holyclaude\/cloudcli\//);
});

test('stable APIs and retained overlay owners are preserved', () => {
  for (const pin of [
    'json-server@0.17.4',
    'prisma@7.10.1',
    'vercel@68.0.0',
    'netlify-cli@27.22.0',
    '@earendil-works/pi-coding-agent@1.7.0',
    'ARG CLOUDCLI_VERSION=1.37.13',
  ]) assert.ok(dockerfile.includes(pin), `missing retained input ${pin}`);
});
