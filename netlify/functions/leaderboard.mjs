import { createHash } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';

const TOP_LIMIT = 10;
const MAX_NAME_LENGTH = 20;
const MAX_SCORE = 1_000_000;
const MIN_SUBMIT_GAP_MS = 3000;
const IP_WINDOW_MS = 60_000;
const IP_MAX_SUBMITS = 10;
const MAX_DURATION_MS = 6 * 60 * 60 * 1000;
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const json = (statusCode, body, extraHeaders = {}) => ({
  statusCode,
  headers: {
    'Content-Type': 'application/json; charset=utf-8',
    'X-Content-Type-Options': 'nosniff',
    ...extraHeaders,
  },
  body: JSON.stringify(body),
});

function getClient() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function cleanName(value) {
  if (typeof value !== 'string') return null;
  const cleaned = value
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const length = [...cleaned].length;
  if (length < 1 || length > MAX_NAME_LENGTH) return null;
  return cleaned;
}

function parseBody(event) {
  if (typeof event.body !== 'string' || event.body.length === 0) return null;
  if (event.body.length > 10_000) return null;
  const raw = event.isBase64Encoded
    ? Buffer.from(event.body, 'base64').toString('utf8')
    : event.body;
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? parsed
      : null;
  } catch {
    return null;
  }
}

function mapEntries(rows) {
  return (rows ?? []).map((row, index) => ({
    rank: index + 1,
    name: row.name,
    score: row.score,
  }));
}

async function getTop(supabase) {
  const { data, error } = await supabase
    .from('scores')
    .select('name, score, created_at')
    .order('score', { ascending: false })
    .order('created_at', { ascending: true })
    .limit(TOP_LIMIT);
  if (error) throw error;
  return mapEntries(data);
}

function getIp(event) {
  const headers = Object.fromEntries(
    Object.entries(event.headers ?? {}).map(([key, value]) => [
      key.toLowerCase(),
      value,
    ])
  );
  const forwarded = headers['x-forwarded-for'];
  return (
    headers['x-nf-client-connection-ip'] ||
    (typeof forwarded === 'string'
      ? forwarded.split(',')[0].trim()
      : '') ||
    'unknown'
  );
}

function hashIp(event, salt) {
  return createHash('sha256')
    .update(`${salt}:${getIp(event)}`)
    .digest('hex');
}

function maxScoreForDuration(durationMs) {
  // Generous ceiling; the real game averages far fewer points per second.
  return 100 + Math.ceil((durationMs / 1000) * 50);
}

export const handler = async (event) => {
  const method = event.httpMethod;

  if (method === 'OPTIONS') {
    return {
      statusCode: 204,
      headers: { Allow: 'GET, POST, OPTIONS' },
      body: '',
    };
  }

  if (method !== 'GET' && method !== 'POST') {
    return json(
      405,
      { error: 'Method not allowed.' },
      { Allow: 'GET, POST, OPTIONS' }
    );
  }

  const supabase = getClient();
  if (!supabase) {
    return json(503, { error: 'Leaderboard is not configured yet.' });
  }

  if (method === 'GET') {
    try {
      const entries = await getTop(supabase);
      return json(
        200,
        { entries },
        {
          'Cache-Control':
            'public, max-age=0, s-maxage=15, stale-while-revalidate=60',
        }
      );
    } catch (error) {
      console.error('Leaderboard read failed:', error?.message ?? error);
      return json(500, { error: 'Could not load scores.' });
    }
  }

  const salt = process.env.SCORE_IP_SALT;
  if (!salt) {
    return json(503, { error: 'Leaderboard is not configured yet.' });
  }

  const body = parseBody(event);
  if (!body) return json(400, { error: 'Invalid request body.' });

  const { clientId, name: rawName, score, durationMs } = body;
  const name = cleanName(rawName);

  if (typeof clientId !== 'string' || !UUID_RE.test(clientId)) {
    return json(400, { error: 'Invalid client id.' });
  }
  if (!name) {
    return json(400, {
      error: `Name must be 1–${MAX_NAME_LENGTH} characters.`,
    });
  }
  if (
    typeof score !== 'number' ||
    !Number.isInteger(score) ||
    score <= 0 ||
    score > MAX_SCORE ||
    score % 10 !== 0
  ) {
    return json(400, { error: 'Invalid score.' });
  }
  if (
    typeof durationMs !== 'number' ||
    !Number.isFinite(durationMs) ||
    durationMs < 0 ||
    durationMs > MAX_DURATION_MS
  ) {
    return json(400, { error: 'Invalid run duration.' });
  }
  if (score > maxScoreForDuration(durationMs)) {
    return json(400, {
      error: 'Score is not plausible for that run duration.',
    });
  }

  try {
    const now = new Date();
    const nowIso = now.toISOString();
    const ipHash = hashIp(event, salt);

    const { count: recentFromIp, error: ipError } = await supabase
      .from('scores')
      .select('client_id', { count: 'exact', head: true })
      .eq('ip_hash', ipHash)
      .gt(
        'last_submit_at',
        new Date(now.getTime() - IP_WINDOW_MS).toISOString()
      );
    if (ipError) throw ipError;
    if ((recentFromIp ?? 0) >= IP_MAX_SUBMITS) {
      return json(429, {
        error: 'Too many scores submitted. Please wait a minute.',
      });
    }

    const { data: existing, error: existingError } = await supabase
      .from('scores')
      .select('name, score, created_at, last_submit_at')
      .eq('client_id', clientId)
      .maybeSingle();
    if (existingError) throw existingError;

    if (
      existing &&
      now.getTime() - new Date(existing.last_submit_at).getTime() <
        MIN_SUBMIT_GAP_MS
    ) {
      return json(429, {
        error: 'Please wait a moment before submitting again.',
      });
    }

    let me;
    let improved = false;

    if (!existing) {
      const { data: inserted, error: insertError } = await supabase
        .from('scores')
        .insert({
          client_id: clientId,
          name,
          score,
          ip_hash: ipHash,
        })
        .select('name, score, created_at')
        .single();
      if (insertError) throw insertError;
      me = inserted;
      improved = true;
    } else if (score > existing.score) {
      const { data: updated, error: updateError } = await supabase
        .from('scores')
        .update({
          name,
          score,
          ip_hash: ipHash,
          created_at: nowIso,
          updated_at: nowIso,
          last_submit_at: nowIso,
        })
        .eq('client_id', clientId)
        .select('name, score, created_at')
        .single();
      if (updateError) throw updateError;
      me = updated;
      improved = true;
    } else {
      const { data: renamed, error: renameError } = await supabase
        .from('scores')
        .update({
          name,
          ip_hash: ipHash,
          updated_at: nowIso,
          last_submit_at: nowIso,
        })
        .eq('client_id', clientId)
        .select('name, score, created_at')
        .single();
      if (renameError) throw renameError;
      me = renamed;
    }

    const [{ count: higher, error: rankError }, entries] = await Promise.all([
      supabase
        .from('scores')
        .select('client_id', { count: 'exact', head: true })
        .gt('score', me.score),
      getTop(supabase),
    ]);
    if (rankError) throw rankError;

    return json(200, {
      entries,
      improved,
      me: {
        rank: (higher ?? 0) + 1,
        name: me.name,
        score: me.score,
      },
    });
  } catch (error) {
    console.error('Leaderboard write failed:', error?.message ?? error);
    return json(500, { error: 'Could not save score.' });
  }
};
