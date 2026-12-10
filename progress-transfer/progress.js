export const courses = {
  'financial-accounting': { name: 'Financial Accounting', key: 'fa30692.v1' },
  'financial-markets-and-institutions': { name: 'Financial Markets and Institutions', key: 'fmi.v1' },
  'economic-history': { name: 'Economic History', key: 'eh30067.v1' }
};

const idPattern = /^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,79}$/;
const attemptPattern = /^[a-f0-9]{32}$/;
const dayPattern = /^\d{4}-\d{2}-\d{2}$/;
const timePattern = /^(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d$/;
const safeId = key => idPattern.test(key) && !Object.hasOwn(Object.prototype, key) && key !== 'prototype';
function validDate(day) {
  if (typeof day !== 'string' || !dayPattern.test(day)) return false;
  const date = new Date(day);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === day;
}
const validTime = value => Number.isSafeInteger(value) && value > 0 && value <= 8640000000000000;
const count = value => Number.isSafeInteger(value) && value >= 0 && value <= 10000000;
const positiveCount = value => count(value) && value > 0 ? value : undefined;
const isRecord = value => Boolean(value) && typeof value === 'object' && !Array.isArray(value);

function selectRows(source, allowKey, pickValue) {
  if (!isRecord(source)) return;
  const rows = {};
  for (const [key, value] of Object.entries(source)) {
    if (!allowKey(key)) continue;
    const selected = pickValue(value);
    if (selected !== undefined) rows[key] = selected;
  }
  return Object.keys(rows).length ? rows : undefined;
}

function statsRow(value) {
  if (!isRecord(value)) return;
  const c = value.c ?? 0;
  const w = value.w ?? 0;
  if (count(c) && count(w) && c + w > 0) return { c, w };
}

function examDay(value) {
  if (!isRecord(value)) return;
  const { count: exams, points = 0 } = value;
  if (positiveCount(exams) && Number.isFinite(points) && points >= 0 && points <= Math.min(10000000, 31 * exams)) {
    return { count: exams, points };
  }
}

function practiceRow(value) {
  if (!isRecord(value)) return;
  const { total, correct = 0 } = value;
  if (positiveCount(total) && count(correct) && correct <= total) return { total, correct };
}

function exerciseMark(value) {
  if (isRecord(value) && typeof value.ok === 'boolean' && validTime(value.t)) return { ok: value.ok, t: value.t };
}

function attemptSummary(result, id) {
  if (!isRecord(result) || result.id !== id || !validTime(result.finished) || !validDate(result.day) ||
      typeof result.time !== 'string' || !timePattern.test(result.time) ||
      !Array.isArray(result.answers) || result.answers.length < 1 || result.answers.length > 2) return;

  const answers = [];
  for (const answer of result.answers) {
    if (!isRecord(answer) || typeof answer.id !== 'string' || !safeId(answer.id)) return;
    const details = { id: answer.id, saved: typeof answer.text === 'string' && Boolean(answer.text.trim()) };
    const { score, max } = answer.grade || {};
    if (Number.isFinite(score) && Number.isFinite(max) && max > 0 && max <= 100 && score >= 0 && score <= max) {
      details.grade = { score, max };
    }
    answers.push(details);
  }

  const base = { finished: result.finished, day: result.day, time: result.time, answers };
  if (result.kind === 'open') return answers.length === 1 ? { ...base, kind: 'open' } : undefined;
  if (!['mid', 'final', 'general'].includes(result.mode) ||
      !Number.isFinite(result.mark) || result.mark < 0 || result.mark > 31) return;
  return {
    ...base, mode: result.mode, mark: result.mark,
    pool: result.pool === 'core' ? 'core' : 'all',
    type: ['theory', 'graphs'].includes(result.type) ? result.type : 'both',
    cap: Number.isSafeInteger(result.cap) && result.cap > 0 && result.cap <= 100 ? result.cap : null
  };
}

function readAttempts(storage, prefix) {
  const attempts = {};
  let unreadable = false;
  const keys = Array.from({ length: storage.length }, (_, index) => storage.key(index));
  for (const key of keys) {
    if (!key?.startsWith(prefix)) continue;
    const id = key.slice(prefix.length);
    if (!attemptPattern.test(id)) continue;
    try {
      const raw = storage.getItem(key);
      if (raw === null) continue;
      const summary = attemptSummary(JSON.parse(raw), id);
      if (summary) attempts[id] = summary;
      else unreadable = true;
    } catch (error) {
      if (!(error instanceof SyntaxError)) throw error;
      unreadable = true;
    }
  }
  return { attempts: Object.keys(attempts).length ? attempts : undefined, unreadable };
}

export function readLegacyProgress(storage, course) {
  if (!Object.hasOwn(courses, course)) throw new Error('Unsupported course');
  const key = courses[course].key;
  const raw = storage.getItem(key);
  let state = {};
  let unreadable = false;
  if (raw !== null) {
    try {
      const data = JSON.parse(raw);
      if (isRecord(data)) state = data;
      else unreadable = true;
    } catch (error) {
      if (!(error instanceof SyntaxError)) throw error;
      unreadable = true;
    }
  }

  const progress = {
    seen: selectRows(state.seen, safeId, positiveCount),
    stats: selectRows(state.stats, safeId, statsRow),
    mistakes: selectRows(state.mistakes, safeId, value => validTime(value) ? value : value === true ? 1 : undefined)
  };
  if (course === 'economic-history') {
    const results = readAttempts(storage, key + '.exam.');
    progress.attempts = results.attempts;
    unreadable ||= results.unreadable;
  } else {
    progress.examDays = selectRows(state.examDays, validDate, examDay);
    progress.practiceDays = selectRows(state.practiceDays, validDate,
      topics => selectRows(topics, safeId, kinds => selectRows(kinds, safeId, practiceRow)));
    if (course === 'financial-accounting') progress.exDone = selectRows(state.exDone, safeId, exerciseMark);
  }

  const transferable = Object.fromEntries(Object.entries(progress).filter(([, value]) => value !== undefined));
  const snapshot = Object.keys(transferable).length ? { version: 1, course, progress: transferable } : null;
  return { snapshot, unreadable };
}

export function destinationFor(origin) {
  if (origin === 'https://andrea-lonardo.github.io') {
    return 'https://exam-prep-accounting-preview.lonardo-and.workers.dev';
  }
  if (/^http:\/\/127\.0\.0\.1(?::\d+)?$/.test(origin)) return 'http://127.0.0.1:8787';
  return null;
}
