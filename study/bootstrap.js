(async () => {
  if (!location.pathname.startsWith('/study/')) return;
  const status = document.getElementById('status');
  status.textContent = 'Opening courses…';
  try {
    const workers = navigator.serviceWorker;
    if (!workers) throw new Error('Service workers unavailable');
    if (workers.controller?.scriptURL === new URL('/study/portal.js', location.origin).href) {
      status.textContent = 'Refresh this page to reconnect to Exam Prep.';
      return;
    }
    let timer;
    try {
      await Promise.race([
        workers.register('/study/portal.js', { scope: '/study/', updateViaCache: 'none' })
          .then(() => workers.ready),
        new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('Startup timed out')), 12000); })
      ]);
    } finally {
      clearTimeout(timer);
    }
    location.replace(location.href);
  } catch {
    status.textContent = 'Couldn’t open Exam Prep. Try refreshing in a current browser.';
  }
})();
