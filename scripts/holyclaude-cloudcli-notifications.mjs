import { spawn as spawnProcess } from 'node:child_process';

function clean(value, limit) {
  return String(value ?? '').replace(/\0/g, '').replace(/\s+/g, ' ').trim().slice(0, limit);
}

export function installRunNotifications({ onRunSettled, chatRunRegistry, sessionsDb, spawn = spawnProcess }) {
  const notified = new WeakSet();
  return onRunSettled(sessionId => {
    const run = chatRunRegistry.getRun(sessionId);
    if (!run || run.provider !== 'codex' || run.status !== 'completed' || notified.has(run)) return;
    const events = chatRunRegistry.replayEvents(sessionId, 0);
    const terminal = events.findLast(event => event.kind === 'complete');
    if (!terminal) return;
    const failure = events.findLast(event => event.kind === 'error');
    const failed = !terminal.aborted && (terminal.success === false || terminal.exitCode !== 0);
    const args = [failed ? 'error' : 'stop', '--provider', 'codex'];
    const id = clean(sessionId, 80);
    const name = clean(sessionsDb.getSessionById(sessionId)?.custom_name, 80);
    if (id) args.push('--session-id', id);
    if (name) args.push('--session-name', name);
    if (failed) {
      args.push('--error', clean(failure?.error?.message || failure?.error || failure?.text || 'Codex run failed', 180));
    } else {
      args.push('--reason', terminal.aborted ? 'cancelled' : 'completed');
    }
    notified.add(run);
    // Subscribe before the queued-message dispatcher so it cannot replace this run first.
    try {
      const child = spawn('/usr/local/bin/notify.py', args, {
        shell: false, detached: true, stdio: 'ignore', env: process.env,
      });
      child.on('error', () => {});
      child.unref();
    } catch {
      // A missing notification executable must not interrupt the provider run.
    }
  });
}
