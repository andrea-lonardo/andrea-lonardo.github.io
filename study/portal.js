const portal = '/study/';
const backend = 'https://exam-prep-accounting-preview.lonardo-and.workers.dev';
const localFiles = new Set(['bootstrap.js', 'portal.js', 'google.js', 'return.html']);

self.addEventListener('install', event => event.waitUntil(self.skipWaiting()));
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));

async function forward(request, path, search) {
  const headers = new Headers();
  if (request.method === 'POST') headers.set('X-Exam-Pages', '1');
  if (request.headers.get('Accept') === 'application/json') headers.set('Accept', 'application/json');
  for (const name of ['Content-Type', 'X-Exam-Account']) {
    if (request.headers.has(name)) headers.set(name, request.headers.get(name));
  }
  const response = await fetch(backend + '/pages/' + path + search, {
    method: request.method,
    headers,
    body: request.method === 'POST' ? await request.blob() : undefined,
    mode: 'cors',
    credentials: 'include',
    cache: 'no-store',
    redirect: 'error'
  });
  const redirect = response.headers.get('X-Exam-Redirect');
  if (redirect) {
    const target = new URL(redirect, self.location.origin);
    if (target.origin !== self.location.origin || !target.pathname.startsWith(portal)) return Response.error();
    return Response.redirect(target.href, 303);
  }
  const browserHeaders = new Headers({ 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' });
  for (const name of ['Content-Type', 'Content-Security-Policy', 'Referrer-Policy']) {
    if (response.headers.has(name)) browserHeaders.set(name, response.headers.get(name));
  }
  const noBody = request.method === 'HEAD' || [204, 205, 304].includes(response.status);
  return new Response(noBody ? null : response.body, { status: response.status, headers: browserHeaders });
}

self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin || !url.pathname.startsWith(portal)) return;
  const path = url.pathname.slice(portal.length);
  if (localFiles.has(path)) return;
  event.respondWith(forward(event.request, path, url.search).catch(() => {
    if (event.request.mode !== 'navigate') return Response.error();
    return new Response('<!doctype html><meta charset="utf-8"><title>Exam Prep unavailable</title><h1>Exam Prep unavailable</h1><p>Check your connection, then <a href="">try again</a>.</p>', {
      status: 503,
      headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }
    });
  }));
});
