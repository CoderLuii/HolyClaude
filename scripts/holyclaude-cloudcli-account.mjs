// The official Settings view has responsive desktop and mobile navigation.
// Add the same account action to each without mutating the vendor bundle.
export function installAccount() {
  const dialog = document.createElement('dialog');
  dialog.setAttribute('aria-labelledby', 'holyclaude-account-title');
  dialog.className = 'rounded-xl border bg-background text-foreground p-6 shadow-xl';
  dialog.style.cssText = 'position:fixed;margin:auto;max-width:min(32rem,94vw);max-height:85vh;overflow:auto';
  dialog.innerHTML = `<h2 id="holyclaude-account-title" class="text-xl font-semibold">HolyClaude account</h2>
    <form class="mt-4 grid gap-3">
      <label>Current password<input id="account-current-password" type="password" autocomplete="current-password" required></label>
      <label>New password<input id="account-new-password" type="password" autocomplete="new-password" minlength="6" required></label>
      <label>Confirm new password<input id="account-confirm-password" type="password" autocomplete="new-password" required></label>
      <button type="submit" class="rounded border p-2">Change Password</button>
    </form>
    <p role="status" aria-live="polite"></p>
    <h3 class="mt-4 font-semibold">Active sessions</h3><ul></ul>
    <button type="button" data-logout class="mt-4 rounded border p-2">Log out</button>
    <button type="button" data-close class="mt-4 rounded border p-2">Close</button>`;
  for (const input of dialog.querySelectorAll('input')) input.className = 'block w-full rounded border bg-background p-2';
  const message = dialog.querySelector('[role=status]');
  function announce(text, urgent = false) {
    message.setAttribute('role', urgent ? 'alert' : 'status');
    message.setAttribute('aria-live', urgent ? 'assertive' : 'polite');
    message.textContent = text;
  }
  const list = dialog.querySelector('ul');
  const form = dialog.querySelector('form');
  const accountRequest = (path, options = {}) => fetch('/api/auth/' + path, {
    ...options, headers: { 'content-type': 'application/json', authorization: 'Bearer ' + localStorage.getItem('auth-token') },
  });
  async function showSessions() {
    const response = await accountRequest('sessions');
    if (!response.ok) throw Error('Could not load sessions');
    const { sessions } = await response.json();
    list.replaceChildren();
    for (const session of sessions) {
      const item = document.createElement('li');
      const button = document.createElement('button');
      item.className = 'mt-2 flex items-center justify-between gap-3';
      item.append((session.current ? 'This session' : 'Session') + ' · ' + new Date(session.created_at).toLocaleString());
      button.type = 'button';
      button.className = 'rounded border p-1';
      button.textContent = 'Revoke';
      button.onclick = async () => {
        try {
          const result = await accountRequest('sessions/' + encodeURIComponent(session.id), { method: 'DELETE' });
          if (!result.ok) throw Error('Could not revoke session');
          if (session.current) { localStorage.removeItem('auth-token'); location.reload(); }
          else await showSessions();
        } catch (error) { announce(error.message, true); }
      };
      item.append(button);
      list.append(item);
    }
  }
  form.onsubmit = async event => {
    event.preventDefault();
    announce('');
    const currentPassword = form.querySelector('#account-current-password').value;
    const newPassword = form.querySelector('#account-new-password').value;
    if (newPassword !== form.querySelector('#account-confirm-password').value) {
      announce('New passwords must match.', true);
      return;
    }
    const submit = form.querySelector('[type=submit]');
    submit.disabled = true;
    try {
      const response = await accountRequest('change-password', { method: 'POST', body: JSON.stringify({ currentPassword, newPassword }) });
      if (!response.ok) throw Error((await response.json()).error || 'Password change failed');
      localStorage.removeItem('auth-token');
      location.reload();
    } catch (error) { announce(error.message, true); }
    finally { submit.disabled = false; }
  };
  const logout = dialog.querySelector('[data-logout]');
  logout.onclick = async () => {
    logout.disabled = true;
    announce('');
    const token = localStorage.getItem('auth-token');
    try {
      const response = await accountRequest('logout', { method: 'POST' });
      if (!response.ok && !(response.status === 401 && response.headers.get('x-auth-error') === 'invalid-token')) {
        throw Error('Logout unavailable');
      }
      if (localStorage.getItem('auth-token') === token) localStorage.removeItem('auth-token');
      location.reload();
    } catch {
      announce('Log out failed. Please try again.');
    } finally {
      logout.disabled = false;
    }
  };
  dialog.querySelector('[data-close]').onclick = () => dialog.close();
  dialog.addEventListener('close', () => { form.reset(); announce(''); });
  function attach() {
    if (!document.body || !localStorage.getItem('auth-token')) return;
    for (const icon of document.querySelectorAll('button > svg.lucide-palette')) {
      const exemplar = icon.parentElement, group = exemplar.parentElement;
      if (!group.querySelector('.lucide-bot') || group.querySelector('[data-holyclaude-account]')) continue;
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.holyclaudeAccount = '';
      button.className = exemplar.className;
      button.textContent = 'HolyClaude account';
      button.onclick = () => {
        if (!dialog.isConnected) document.body.append(dialog);
        dialog.showModal();
        showSessions().catch(error => { announce(error.message, true); });
      };
      group.append(button);
    }
  }
  new MutationObserver(attach).observe(document.documentElement, { childList: true, subtree: true });
}
