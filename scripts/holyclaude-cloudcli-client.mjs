// This function runs as a first-party script before the official CloudCLI module.
export function installClient(mount, apiDocs = false) {
  window.__HOLYCLAUDE_BASE_PATH__ = mount;
  window.__ROUTER_BASENAME__ = mount;
  const mounted = path => !mount || path === mount || path.startsWith(mount + '/') ? path : mount + path;
  function mapUrl(input) {
    const url = new URL(input, location.href);
    if (url.host !== location.host || !['http:', 'https:', 'ws:', 'wss:'].includes(url.protocol)) return input;
    url.pathname = mounted(url.pathname);
    return url.href;
  }
  const originalFetch = window.fetch.bind(window);
  let accountMutation;
  function expire(originalToken) {
    if (accountMutation) {
      accountMutation.then(() => expire(originalToken), () => expire(originalToken));
      return;
    }
    if (!originalToken || localStorage.getItem('auth-token') !== originalToken) return;
    localStorage.removeItem('auth-token');
    window.dispatchEvent(new Event('auth-session-expired'));
    location.reload();
  }
  window.fetch = async (input, options) => {
    const mapped = input instanceof Request ? new Request(mapUrl(input.url), input) : mapUrl(input);
    const currentToken = localStorage.getItem('auth-token');
    const pending = originalFetch(mapped, options);
    const target = new URL(mapped instanceof Request ? mapped.url : mapped, location.href);
    if (target.origin === location.origin && [mounted('/api/auth/change-password'), mounted('/api/auth/logout')].includes(target.pathname)) {
      accountMutation = pending;
      try { return await pending; } finally { accountMutation = null; }
    }
    const response = await pending;
    if (response.url && new URL(response.url).origin === location.origin && response.headers.get('x-auth-error')) expire(currentToken);
    return response;
  };
  const nativeOpen = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function(method, url, ...args) {
    return nativeOpen.call(this, method, mapUrl(url), ...args);
  };
  const OriginalSocket = window.WebSocket;
  window.WebSocket = class extends OriginalSocket {
    constructor(url, ...args) {
      super(mapUrl(url), ...args);
      const token = localStorage.getItem('auth-token');
      this.addEventListener('close', event => { if (event.code === 4001) expire(token); });
    }
  };
  if (window.EventSource) {
    const Original = window.EventSource;
    window.EventSource = class extends Original { constructor(url, options) { super(mapUrl(url), options); } };
  }
  if (mount) {
    for (const [type, prop] of [[HTMLImageElement, 'src'], [HTMLIFrameElement, 'src'], [HTMLLinkElement, 'href']]) {
      const accessor = Object.getOwnPropertyDescriptor(type.prototype, prop);
      Object.defineProperty(type.prototype, prop, { ...accessor, set(value) { accessor.set.call(this, mapUrl(value)); } });
    }
    const anchorHref = Object.getOwnPropertyDescriptor(HTMLAnchorElement.prototype, 'href');
    const mapAnchor = value => value === '/api-docs.html' ? mounted(value) : value;
    Object.defineProperty(HTMLAnchorElement.prototype, 'href', {
      ...anchorHref, set(value) { anchorHref.set.call(this, mapAnchor(value)); },
    });
    const nativeSet = Element.prototype.setAttribute;
    Element.prototype.setAttribute = function(key, value) {
      if (key === 'src' && (this instanceof HTMLImageElement || this instanceof HTMLIFrameElement) ||
          key === 'href' && this instanceof HTMLLinkElement) value = mapUrl(value);
      if (key === 'href' && this instanceof HTMLAnchorElement) value = mapAnchor(value);
      return nativeSet.call(this, key, value);
    };
    for (const method of ['getItem', 'setItem', 'removeItem']) {
      const original = Storage.prototype[method];
      Storage.prototype[method] = function(key, ...args) {
        if (this === localStorage && key === 'auth-token') key = mount + ':auth-token';
        return original.call(this, key, ...args);
      };
    }
  }
  if (apiDocs) {
    // The standalone document initializes the examples to the origin in its inline script.
    document.addEventListener('DOMContentLoaded', () => {
      for (const entry of document.querySelectorAll('.api-url')) entry.textContent = location.origin + mount;
    }, { once: true });
  }
  if (navigator.serviceWorker) {
    const register = navigator.serviceWorker.register.bind(navigator.serviceWorker);
    navigator.serviceWorker.register = (url, options) => register(mapUrl(url), { ...options, scope: mount + '/' });
  }
  const tokenKey = mount ? mount + ':auth-token' : 'auth-token';
  window.addEventListener('storage', event => {
    if (event.key === tokenKey && event.oldValue && !event.newValue) location.reload();
  });
  // The shipped client schedules renewals from JWT claims. Opaque sessions use
  // the gateway's refresh endpoint while a signed-in tab is open.
  setInterval(() => {
    const token = localStorage.getItem('auth-token');
    if (token) window.fetch('/api/auth/refresh', { method: 'POST', headers: { authorization: 'Bearer ' + token } }).catch(() => {});
  }, 24 * 60 * 60 * 1000);
}
