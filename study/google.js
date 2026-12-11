const verifierKey = 'exam-prep.google-verifier';
const tokenPattern = /^[\w-]{43}$/;
const status = document.querySelector('[data-pages-status]');
const button = document.querySelector('[data-pages-google]');
const encode = bytes => btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
const post = (path, fields) => fetch('/study/auth/pages/' + path, { method: 'POST', body: new URLSearchParams(fields) });

if (button) button.disabled = false;

button?.addEventListener('click', async () => {
  button.disabled = true;
  status.textContent = '';
  try {
    const verifier = encode(crypto.getRandomValues(new Uint8Array(32)));
    const challenge = encode(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))));
    sessionStorage.setItem(verifierKey, verifier);
    const response = await post('google', { challenge });
    if (!response.ok) throw new Error('Sign-in start failed');
    const { authorization } = await response.json();
    const url = new URL(authorization);
    if (url.origin !== 'https://accounts.google.com') throw new Error('Unexpected sign-in address');
    location.assign(url.href);
  } catch {
    status.textContent = 'Couldn’t open Google sign-in. Please try again.';
    button.disabled = false;
  }
});

if (location.pathname === '/study/return.html') {
  const showError = message => {
    document.querySelector('[data-startup-line]')?.setAttribute('hidden', '');
    status.textContent = message;
    document.querySelector('[data-startup-error]')?.removeAttribute('hidden');
  };
  try {
    const ticket = location.hash.slice(1);
    history.replaceState(null, '', location.pathname);
    const verifier = sessionStorage.getItem(verifierKey);
    sessionStorage.removeItem(verifierKey);
    if (!tokenPattern.test(ticket) || !tokenPattern.test(verifier)) throw new Error('Sign-in expired');
    const response = await post('redeem', { ticket, verifier });
    if (!response.ok) {
      const problem = await response.json().catch(() => null);
      if (!problem?.error) throw new Error('Sign-in expired');
      showError(problem.error);
    } else {
      const session = await fetch('/study/auth/pages/session');
      if (!session.ok) {
        showError('This browser blocked the Exam Prep session. Try a current version of Safari, Chrome, or Firefox.');
      } else {
        location.replace('/study/');
      }
    }
  } catch {
    showError('Couldn’t finish sign-in. Return to sign-in and try again.');
  }
}
