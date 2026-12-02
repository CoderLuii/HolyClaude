import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import test from 'node:test';

const lock = JSON.parse(readFileSync(new URL('../vendor/locks/cloudcli-1.37.11/package-lock.json', import.meta.url)));
const runtimeCheckUrl = new URL('./cloudcli_tsgolint_runtime_checks.sh', import.meta.url);
const runtimeCheck = existsSync(runtimeCheckUrl) ? readFileSync(runtimeCheckUrl, 'utf8') : '';
const browserSmoke = readFileSync(new URL('./browser_runtime_smoke.sh', import.meta.url), 'utf8');

function validateRuntimeReport(report) {
  const validator = runtimeCheck.match(/\/\/ BEGIN_REPORT_VALIDATOR\n([\s\S]+?)\n\/\/ END_REPORT_VALIDATOR/)?.[1] ?? '';
  assert.notEqual(validator, '', 'runtime check should expose its exact report validator for fixture coverage');
  const fixtureDirectory = mkdtempSync(join(tmpdir(), 'holyclaude-tsgolint-report-'));
  const fixturePath = join(fixtureDirectory, 'report.json');
  writeFileSync(fixturePath, JSON.stringify(report));
  const result = spawnSync(process.execPath, ['--input-type=module', '-', fixturePath, '/opt/holyclaude/cloudcli/node_modules/@cloudcli-ai/cloudcli/server'], {
    encoding: 'utf8',
    input: validator,
  });
  rmSync(fixtureDirectory, { recursive: true, force: true });
  return result;
}

const successfulReport = {
  ok: true,
  version: '0.9.23',
  projects: [{
    directory: '/opt/holyclaude/cloudcli/node_modules/@cloudcli-ai/cloudcli/server',
    complete: true,
    skippedChecks: [],
    scannedFileCount: 260,
    analyzedFileCount: 260,
    analyzedFiles: ['index.ts', 'modules/agent/agent.module.ts'],
  }],
};

test('the runtime lock omits optional tsgolint and keeps ordinary React Doctor lint', () => {
  assert.equal(lock.packages['node_modules/react-doctor'].version, '0.9.23');
  for (const path of Object.keys(lock.packages)) {
    assert.doesNotMatch(path, /(?:^|\/)node_modules\/(?:oxlint-tsgolint|@oxlint-tsgolint)(?:\/|$)/);
  }
});

test('runtime check rejects every tsgolint path and exercises ordinary React Doctor lint', () => {
  for (const expected of [
    '$runtime_modules/oxlint-tsgolint',
    '$runtime_modules/@oxlint-tsgolint',
    '$runtime_modules/.bin/tsgolint',
  ]) {
    assert.ok(runtimeCheck.includes(expected), `runtime check should cover ${expected}`);
  }
  assert.match(runtimeCheck, /test "\$\(cloudcli --version\)" = '1\.37\.11'/);
  assert.match(
    runtimeCheck,
    /timeout --signal=TERM --kill-after=5s 60s env REACT_DOCTOR_PARALLEL=1[\s\S]+react-doctor[\s\S]+--lint[\s\S]+--no-supply-chain[\s\S]+--blocking none[\s\S]+--json-out/,
  );
  assert.doesNotMatch(runtimeCheck, /--type-aware|--type-check/);
});

test('runtime report validator accepts one complete linted server project', () => {
  const result = validateRuntimeReport(successfulReport);
  assert.equal(result.status, 0, result.stderr);
});

test('runtime report validator rejects skipped, partial, and empty scans', async (t) => {
  const rejectedReports = {
    'skipped project': { ...successfulReport, skippedProjects: ['server'] },
    'skipped lint': {
      ...successfulReport,
      projects: [{ ...successfulReport.projects[0], skippedChecks: ['lint'] }],
    },
    'partial project': {
      ...successfulReport,
      projects: [{ ...successfulReport.projects[0], complete: false }],
    },
    'empty scan': { ...successfulReport, projects: [] },
    'zero analyzed files': {
      ...successfulReport,
      projects: [{ ...successfulReport.projects[0], analyzedFileCount: 0, analyzedFiles: [] }],
    },
    'zero scanned files': {
      ...successfulReport,
      projects: [{ ...successfulReport.projects[0], scannedFileCount: 0 }],
    },
    'missing server entrypoint': {
      ...successfulReport,
      projects: [{ ...successfulReport.projects[0], analyzedFiles: ['modules/agent/agent.module.ts'] }],
    },
  };
  for (const [name, report] of Object.entries(rejectedReports)) {
    await t.test(name, () => {
      const result = validateRuntimeReport(report);
      assert.notEqual(result.status, 0, `${name} should fail report validation`);
    });
  }
});

test('common browser smoke runs the tsgolint check for every candidate and final image', () => {
  assert.match(browserSmoke, /TSGOLINT_HELPER="\$SCRIPT_DIR\/cloudcli_tsgolint_runtime_checks\.sh"/);
  assert.match(browserSmoke, /docker_literal_cmd cp "\$TSGOLINT_HELPER_HOST_PATH" "\$CONTAINER:\/tmp\/cloudcli_tsgolint_runtime_checks\.sh"/);
  assert.match(
    browserSmoke,
    /docker_literal_cmd exec[\s\S]+-u claude[\s\S]+"\$CONTAINER"[\s\S]+\/tmp\/cloudcli_tsgolint_runtime_checks\.sh/,
  );
});
