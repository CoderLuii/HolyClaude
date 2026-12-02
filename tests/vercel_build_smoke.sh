#!/usr/bin/env bash
set -Eeuo pipefail

language=${1:?expected static, python or rust}
fixture=$(mktemp -d)
trap 'rm -rf "$fixture"' EXIT
cd "$fixture"
mkdir -p .vercel api
printf '%s\n' '{"projectId":"prj_fixture","orgId":"team_fixture","settings":{"framework":null}}' > .vercel/project.json
case "$language" in
  static)
    printf '%s\n' 'HolyClaude static build fixture' > index.html
    ;;
  python)
    cat > pyproject.toml <<'TOML'
[project]
name = "fixture"
version = "0.1.0"
requires-python = ">=3.12,<3.13"
TOML
    cat > api/index.py <<'PY'
from http.server import BaseHTTPRequestHandler


class handler(BaseHTTPRequestHandler):
    def do_GET(self):
        self.send_response(200)
        self.end_headers()
PY
    ;;
  rust)
    cat > Cargo.toml <<'TOML'
[package]
name = "fixture"
version = "0.1.0"
edition = "2021"

[[bin]]
name = "index"
path = "api/index.rs"

[dependencies]
vercel_runtime = "1"
tokio = { version = "1", features = ["macros"] }
TOML
    cat > api/index.rs <<'RS'
use vercel_runtime::{run, Body, Error, Request, Response};

async fn handler(_: Request) -> Result<Response<Body>, Error> {
    Ok(Response::new("fixture".into()))
}

#[tokio::main]
async fn main() -> Result<(), Error> {
    run(handler).await
}
RS
    ;;
  *) echo "Unsupported fixture: $language" >&2; exit 2 ;;
esac

export VERCEL_TELEMETRY_DISABLED=1 CI=1
timeout -k 10 600 vercel build --yes
case "$language" in
  static)
    cmp index.html .vercel/output/static/index.html
    printf '%s\n' '{"buildCommand":"exit 23"}' > vercel.json
    if timeout -k 5 60 vercel build --yes > failed-build.log 2>&1; then
      echo 'Vercel accepted a failed build command' >&2
      exit 1
    fi
    grep -Fq 'exited with 23' failed-build.log
    ;;
  python|rust)
    node - "$language" <<'NODE'
const assert = require('node:assert/strict');
const fs = require('node:fs');
const root = '.vercel/output/functions/api/index.func';
const config = JSON.parse(fs.readFileSync(root + '/.vc-config.json', 'utf8'));
if (process.argv[2] === 'python') {
  assert.equal(config.runtime, 'python3.12');
  assert.ok(fs.statSync(root + '/vc__handler__python.py').size > 0);
} else {
  assert.equal(config.runtimeLanguage, 'rust');
  assert.equal(config.handler, 'executable');
  fs.accessSync(config.filePathMap.executable, fs.constants.X_OK);
}
NODE
    ;;
esac
