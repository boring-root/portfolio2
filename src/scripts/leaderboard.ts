export interface LeaderboardEntry {
  rank: number;
  name: string;
  score: number;
}

export interface LeaderboardSummary {
  rank: number;
  name: string;
  score: number;
}

export interface LeaderboardData {
  entries: LeaderboardEntry[];
}

export interface SubmitScoreResult extends LeaderboardData {
  improved: boolean;
  me: LeaderboardSummary;
}

export const LEADERBOARD_UPDATED_EVENT =
  'commit-runner:leaderboard-updated';

export const MAX_NAME_LENGTH = 20;

const API_URL = '/api/leaderboard';
const NAME_KEY = 'commit-runner:name';
const CLIENT_KEY = 'commit-runner:client';
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function sanitizeName(value: string): string {
  const cleaned = value
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return [...cleaned].slice(0, MAX_NAME_LENGTH).join('');
}

export function getSavedName(): string {
  try {
    return sanitizeName(localStorage.getItem(NAME_KEY) ?? '');
  } catch {
    return '';
  }
}

export function saveName(name: string) {
  try {
    localStorage.setItem(NAME_KEY, sanitizeName(name));
  } catch {
    /* ignore */
  }
}

function randomUuid(): string {
  if (typeof crypto !== 'undefined') {
    if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
    if (typeof crypto.getRandomValues === 'function') {
      const bytes = new Uint8Array(16);
      crypto.getRandomValues(bytes);
      bytes[6] = (bytes[6] & 0x0f) | 0x40;
      bytes[8] = (bytes[8] & 0x3f) | 0x80;
      const hex = [...bytes]
        .map((byte) => byte.toString(16).padStart(2, '0'))
        .join('');
      return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
    }
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (char) => {
    const random = (Math.random() * 16) | 0;
    const value = char === 'x' ? random : (random & 0x3) | 0x8;
    return value.toString(16);
  });
}

export function getClientId(): string {
  try {
    const stored = localStorage.getItem(CLIENT_KEY);
    if (stored && UUID_RE.test(stored)) return stored;
    const id = randomUuid();
    localStorage.setItem(CLIENT_KEY, id);
    return id;
  } catch {
    return randomUuid();
  }
}

function normalizeEntries(value: unknown): LeaderboardEntry[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item, index) => {
    if (!item || typeof item !== 'object') return [];
    const entry = item as Record<string, unknown>;
    const name = typeof entry.name === 'string' ? entry.name : null;
    const score = typeof entry.score === 'number' ? entry.score : null;
    if (name === null || score === null) return [];
    const rank =
      typeof entry.rank === 'number' && Number.isFinite(entry.rank)
        ? entry.rank
        : index + 1;
    return [{ rank, name, score }];
  });
}

function normalizeSummary(value: unknown): LeaderboardSummary | null {
  if (!value || typeof value !== 'object') return null;
  const summary = value as Record<string, unknown>;
  if (
    typeof summary.name !== 'string' ||
    typeof summary.score !== 'number' ||
    typeof summary.rank !== 'number'
  ) {
    return null;
  }
  return {
    rank: summary.rank,
    name: summary.name,
    score: summary.score,
  };
}

async function readResponse(response: Response): Promise<unknown> {
  let data: unknown = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }
  if (!response.ok) {
    const message =
      data &&
      typeof data === 'object' &&
      typeof (data as Record<string, unknown>).error === 'string'
        ? ((data as Record<string, unknown>).error as string)
        : 'The leaderboard is unavailable right now.';
    throw new Error(message);
  }
  return data;
}

async function request(url: string, init: RequestInit): Promise<Response> {
  try {
    return await fetch(url, init);
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw error;
    }
    throw new Error('Could not reach the leaderboard.');
  }
}

export async function fetchLeaderboard(
  signal?: AbortSignal
): Promise<LeaderboardEntry[]> {
  const response = await request(API_URL, {
    headers: { Accept: 'application/json' },
    cache: 'no-store',
    signal,
  });
  const data = await readResponse(response);
  return normalizeEntries(
    data && typeof data === 'object'
      ? (data as Record<string, unknown>).entries
      : null
  );
}

export async function submitLeaderboardScore(input: {
  name: string;
  score: number;
  durationMs: number;
}): Promise<SubmitScoreResult> {
  const name = sanitizeName(input.name);
  if (!name) throw new Error('Enter a display name to save your score.');

  const response = await request(API_URL, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
    },
    cache: 'no-store',
    body: JSON.stringify({
      clientId: getClientId(),
      name,
      score: input.score,
      durationMs: input.durationMs,
    }),
  });
  const data = await readResponse(response);

  if (!data || typeof data !== 'object') {
    throw new Error('Unexpected leaderboard response.');
  }
  const record = data as Record<string, unknown>;
  const entries = normalizeEntries(record.entries);
  const me = normalizeSummary(record.me);
  if (!me) throw new Error('Unexpected leaderboard response.');

  return {
    entries,
    me,
    improved: record.improved === true,
  };
}

export function announceLeaderboardUpdate(entries: LeaderboardEntry[]) {
  window.dispatchEvent(
    new CustomEvent<LeaderboardEntry[]>(LEADERBOARD_UPDATED_EVENT, {
      detail: entries,
    })
  );
}

export function renderScoreRows(
  list: HTMLElement,
  entries: LeaderboardEntry[],
  limit = 10
) {
  list.replaceChildren();
  for (const entry of entries.slice(0, limit)) {
    const row = document.createElement('li');
    row.className = 'score-row';

    const rank = document.createElement('span');
    rank.className = 'score-rank';
    rank.textContent = String(entry.rank);

    const name = document.createElement('span');
    name.className = 'score-name';
    name.textContent = entry.name;
    name.title = entry.name;

    const score = document.createElement('span');
    score.className = 'score-value';
    score.textContent = String(entry.score);

    row.append(rank, name, score);
    list.append(row);
  }
}
