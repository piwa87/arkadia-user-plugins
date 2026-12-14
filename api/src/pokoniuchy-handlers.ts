import {
  POK_CLIENT_HEADER,
  POK_IMPORT_KEY_HEADER,
  POK_MAX_SHARED_FINDINGS,
  isSharedPokFinding,
  isWorldRebirthId,
  pokCreatureId,
  type SharedPokFinding,
  type SharedPokStatus,
} from '../../src/shared/pokoniuchy-api';
import type { Env } from './env';
import { errorResponse, json, safeEqual, type CorsHeaders } from './http';

const MAX_BODY_BYTES = 256 * 1024;
const RETENTION_SECONDS = 30 * 24 * 60 * 60;
// Clients encode the game's Central European wall-clock time as UTC.
const FUTURE_TOLERANCE_SECONDS = 3 * 60 * 60;
const INSTALLATION_ID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;

function isRecentRebirth(rebirth: unknown, now: number): rebirth is number {
  return isWorldRebirthId(rebirth) && rebirth >= now - RETENTION_SECONDS
    && rebirth <= now + FUTURE_TOLERANCE_SECONDS;
}

function isAllowedOrigin(req: Request, cors: CorsHeaders): boolean {
  return !req.headers.has('Origin') || Boolean(cors['Access-Control-Allow-Origin']);
}

export async function postPokFindings(req: Request, env: Env, cors: CorsHeaders): Promise<Response> {
  if (!env.POKO_IMPORT_KEY) return errorResponse('udostepnianie POKO niedostepne', 503, cors);
  if (!isAllowedOrigin(req, cors)) {
    return errorResponse('niedozwolone zrodlo', 403, cors);
  }
  const installationId = req.headers.get(POK_CLIENT_HEADER);
  if (installationId !== null && !INSTALLATION_ID.test(installationId)) {
    return errorResponse('nieprawidlowy identyfikator POKO', 400, cors);
  }
  if (!req.headers.get('Content-Type')?.toLowerCase().startsWith('application/json')) {
    return errorResponse('wymagany JSON', 415, cors);
  }
  const reader = req.body?.getReader();
  if (!reader) return errorResponse('brak danych', 400, cors);
  const decoder = new TextDecoder();
  let bytes = 0;
  let body = '';
  for (;;) {
    const chunk = await reader.read();
    if (chunk.done) break;
    bytes += chunk.value.byteLength;
    if (bytes > MAX_BODY_BYTES) {
      await reader.cancel();
      return errorResponse('za duzo danych', 413, cors);
    }
    body += decoder.decode(chunk.value, { stream: true });
  }

  let payload: unknown;
  try {
    payload = JSON.parse(body + decoder.decode());
  } catch {
    return errorResponse('nieprawidlowy JSON', 400, cors);
  }
  if (!payload || typeof payload !== 'object') return errorResponse('nieprawidlowe dane', 400, cors);
  const { worldRebirth, findings } = payload as { worldRebirth?: unknown; findings?: unknown };
  const now = Math.floor(Date.now() / 1000);
  if (!isRecentRebirth(worldRebirth, now) || !Array.isArray(findings) || !findings.length
    || findings.length > POK_MAX_SHARED_FINDINGS || !findings.every(isSharedPokFinding)) {
    return errorResponse('nieprawidlowe znaleziska', 400, cors);
  }

  const rows = findings.map(({ roomId, short }) => ({ roomId, short, creatureId: pokCreatureId(short) }));
  const cutoff = now - RETENTION_SECONDS;
  await env.DB.batch([
    env.DB.prepare('DELETE FROM pokoniuchy WHERE world_rebirth < ?').bind(cutoff),
    env.DB.prepare('DELETE FROM pokoniuchy_uploads WHERE world_rebirth < ?').bind(cutoff),
    env.DB.prepare(
      `INSERT INTO pokoniuchy (world_rebirth, room_id, creature_id, short)
       SELECT ?, value ->> '$.roomId', value ->> '$.creatureId', value ->> '$.short'
       FROM json_each(?) WHERE true
       ON CONFLICT (world_rebirth, room_id, creature_id) DO NOTHING`,
    ).bind(worldRebirth, JSON.stringify(rows)),
    env.DB.prepare(
      `INSERT INTO pokoniuchy_uploads (world_rebirth, installation_id)
       VALUES (?, ?) ON CONFLICT DO NOTHING`,
    ).bind(worldRebirth, installationId ?? ''),
  ]);

  return json({ accepted: true }, 200, cors);
}

export async function getPokStatus(
  req: Request, url: URL, env: Env, cors: CorsHeaders,
): Promise<Response> {
  if (!env.POKO_IMPORT_KEY) return errorResponse('udostepnianie POKO niedostepne', 503, cors);
  if (!isAllowedOrigin(req, cors)) return errorResponse('niedozwolone zrodlo', 403, cors);
  const installationId = req.headers.get(POK_CLIENT_HEADER);
  if (installationId === null || !INSTALLATION_ID.test(installationId)) {
    return errorResponse('nieprawidlowy identyfikator POKO', 400, cors);
  }
  const worldRebirth = Number(url.searchParams.get('worldRebirth'));
  if (!isRecentRebirth(worldRebirth, Math.floor(Date.now() / 1000))) {
    return errorResponse('nieprawidlowa apokalipsa', 400, cors);
  }

  const result = await env.DB.prepare(
    `SELECT
       EXISTS(SELECT 1 FROM pokoniuchy_uploads
              WHERE world_rebirth = ?1 AND installation_id <> '' AND installation_id <> ?2) AS other,
       EXISTS(SELECT 1 FROM pokoniuchy_uploads
              WHERE world_rebirth = ?1 AND installation_id = '') AS unattributed`,
  ).bind(worldRebirth, installationId).first<{ other: number; unattributed: number }>();
  const status: SharedPokStatus = {
    worldRebirth,
    hasOtherUploads: result?.other === 1,
    hasUnattributedUploads: result?.unattributed === 1,
  };
  return json(status, 200, cors);
}

export async function getPokFindings(
  req: Request, url: URL, env: Env, cors: CorsHeaders,
): Promise<Response> {
  const key = req.headers.get(POK_IMPORT_KEY_HEADER);
  if (!env.POKO_IMPORT_KEY) return errorResponse('pobieranie POKO niedostepne', 503, cors);
  if (!key || key.length > 256 || !await safeEqual(key, env.POKO_IMPORT_KEY)) {
    return errorResponse('brak dostepu', 403, cors);
  }

  const worldRebirth = Number(url.searchParams.get('worldRebirth'));
  if (!isRecentRebirth(worldRebirth, Math.floor(Date.now() / 1000))) {
    return errorResponse('nieprawidlowa apokalipsa', 400, cors);
  }

  const { results: findings } = await env.DB.prepare(
    `SELECT room_id AS roomId, short FROM pokoniuchy
     WHERE world_rebirth = ? ORDER BY room_id, creature_id`,
  ).bind(worldRebirth).all<SharedPokFinding>();
  return json({ worldRebirth, findings }, 200, cors);
}
