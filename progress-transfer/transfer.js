import { courses, destinationFor, readLegacyProgress } from './progress.js';

const controls = document.getElementById('course-controls');
const courseSelect = document.getElementById('course');
const status = document.getElementById('status');
const send = document.getElementById('send');
const download = document.getElementById('download');
const destination = destinationFor(window.location.origin);
const search = new URLSearchParams(window.location.search);
const requestedCourse = search.get('course');
const nonce = search.get('nonce');
const knownCourse = Object.hasOwn(courses, requestedCourse);
const noncePattern = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const opener = window.opener;
const openedFromPreview = Boolean(destination && opener && knownCourse && noncePattern.test(nonce || ''));
const formatter = new Intl.NumberFormat('en');

function describe(progress) {
  const answers = Math.max(
    Object.values(progress.seen || {}).reduce((sum, count) => sum + count, 0),
    Object.values(progress.stats || {}).reduce((sum, row) => sum + row.c + row.w, 0)
  );
  const results = Object.values(progress.examDays || {}).reduce((sum, row) => sum + row.count, 0) +
    Object.keys(progress.attempts || {}).length;
  const exercises = Object.keys(progress.exDone || {}).length;
  const entries = [
    answers && formatter.format(answers) + (answers === 1 ? ' answer' : ' answers'),
    results && formatter.format(results) + (results === 1 ? ' saved result' : ' saved results'),
    exercises && formatter.format(exercises) + (exercises === 1 ? ' exercise mark' : ' exercise marks')
  ].filter(Boolean);
  if (!entries.length) return 'Found saved progress on this browser.';
  return 'Found ' + entries.join(', ') + ' on this browser.';
}

function update() {
  send.disabled = true;
  download.disabled = true;
  const course = courseSelect.value;
  if (!course) {
    status.textContent = 'Choose a course to check this browser for saved progress.';
    return null;
  }
  try {
    const { snapshot, unreadable } = readLegacyProgress(window.localStorage, course);
    if (!snapshot) {
      status.textContent = unreadable ? 'This browser has saved data for the course, but it could not be read.'
        : 'No transferable progress found for this course. Try the browser where you studied.';
      return null;
    }
    send.disabled = !openedFromPreview || opener.closed;
    download.disabled = false;
    status.textContent = describe(snapshot.progress) + (unreadable ? ' Some saved records could not be read.' : '');
    return snapshot;
  } catch {
    status.textContent = 'Saved progress is unavailable. Try the browser where you studied and allow this site to use browser storage.';
    return null;
  }
}

if (destination) {
  for (const [slug, { name }] of Object.entries(courses)) {
    const option = document.createElement('option');
    option.value = slug;
    option.textContent = name;
    courseSelect.append(option);
  }
  controls.disabled = false;
  if (knownCourse) courseSelect.value = requestedCourse;
  if (openedFromPreview) courseSelect.disabled = true;
  send.hidden = !openedFromPreview;

  courseSelect.addEventListener('change', update);
  send.addEventListener('click', () => {
    const snapshot = update();
    if (!snapshot || send.disabled) return;
    opener.postMessage({ type: 'exam-prep-legacy-progress', nonce, ...snapshot }, destination);
    status.textContent = 'Return to Exam Prep to review and confirm the import.';
  });
  download.addEventListener('click', () => {
    const snapshot = update();
    if (!snapshot) return;
    const url = URL.createObjectURL(new Blob([JSON.stringify(snapshot)], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'exam-prep-' + snapshot.course + '-progress.json';
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
    status.textContent = 'Upload the progress file from the same course in Exam Prep.';
  });
  update();
} else {
  status.textContent = 'Open this page on the original GitHub Pages site.';
}
