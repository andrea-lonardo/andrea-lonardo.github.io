(async () => {
  const line = document.querySelector('[data-startup-line]');
  const error = document.querySelector('[data-startup-error]');
  const status = document.querySelector('[data-startup-status]') || document.getElementById('status');
  const showError = message => {
    line?.setAttribute('hidden', '');
    if (status) status.textContent = message;
    error?.removeAttribute('hidden');
  };
  if (!location.pathname.startsWith('/study/')) {
    showError('Page unavailable.');
    return;
  }

  const workers = navigator.serviceWorker;
  if (!workers) {
    showError('Couldn’t open Exam Prep. Try a current browser.');
    return;
  }

  const abort = new AbortController();
  let timer;
  try {
    const script = new URL('/study/portal.js', location.origin).href;
    if (workers.controller?.scriptURL !== script) {
      const connected = new Promise((resolve, reject) => {
        const check = () => { if (workers.controller?.scriptURL === script) resolve(); };
        workers.addEventListener('controllerchange', check, { signal: abort.signal });
        timer = setTimeout(() => reject(new Error('Startup timed out')), 12000);
        check();
      });
      await Promise.all([workers.register(script, { scope: '/study/', updateViaCache: 'none' }), connected]);
    }

    const retryKey = 'exam-prep.startup-retry';
    const now = Date.now();
    const retry = JSON.parse(sessionStorage.getItem(retryKey) || 'null');
    if (retry?.url === location.href && now - retry.at < 3000) throw new Error('Already retried');
    sessionStorage.setItem(retryKey, JSON.stringify({ url: location.href, at: now }));
    location.replace(location.href);
  } catch {
    showError('Couldn’t open Exam Prep. Refresh to try again.');
  } finally {
    clearTimeout(timer);
    abort.abort();
  }
})();
