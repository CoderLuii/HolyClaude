const modes = new Set(['default', 'acceptEdits', 'bypassPermissions']);

export function adaptCodexChatRequest(frame, sessionsDb, configured = process.env.HOLYCLAUDE_CODEX_CHAT_PERMISSION_MODE) {
  let data;
  try { data = JSON.parse(frame); } catch { return frame; }
  if (!data || !['chat.send', 'chat.edit-send'].includes(data.type) || typeof data.sessionId !== 'string' ||
      sessionsDb.getSessionById(data.sessionId)?.provider !== 'codex') return frame;
  const options = data.options ?? {};
  if (typeof options !== 'object' || Array.isArray(options)) return frame;
  const explicit = Object.hasOwn(options, 'permissionMode');
  const selected = explicit ? String(options.permissionMode).trim() : String(configured ?? '').trim() || 'acceptEdits';
  data.options = { ...options, permissionMode: modes.has(selected) ? selected : 'default' };
  return JSON.stringify(data);
}
