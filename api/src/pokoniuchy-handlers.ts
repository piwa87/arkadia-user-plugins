import {
  POK_IMPORT_KEY_HEADER,
  POK_MAX_SHARED_FINDINGS,
  isSharedPokFinding,
  isWorldRebirthId,
  pokCreatureId,
  type SharedPokFinding,
} from '../../src/shared/pokoniuchy-api';
import type { Env } from './env';
import { errorResponse, json, safeEqual, type CorsHeaders } from './http';

const MAX_BODY_BYTES = 256 * 1024;

export async function postPokFindings(req: Request, env: Env, cors: CorsHeaders): Promise<Response> {
  if (!env.POKO_IMPORT_KEY) return errorResponse('udostepnianie POKO niedostepne', 503, cors);
  if (req.headers.has('Origin') && !cors['Access-Control-Allow-Origin']) {
    return errorResponse('niedozwolone zrodlo', 403, cors);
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
  if (!isWorldRebirthId(worldRebirth) || !Array.isArray(findings) || !findings.length
    || findings.length > POK_MAX_SHARED_FINDINGS || !findings.every(isSharedPokFinding)) {
    return errorResponse('nieprawidlowe znaleziska', 400, cors);
  }

  const rows = findings.map(({ roomId, short }) => ({ roomId, short, creatureId: pokCreatureId(short) }));
  await env.DB.prepare(
    `INSERT INTO pokoniuchy (world_rebirth, room_id, creature_id, short)
     SELECT ?, value ->> '$.roomId', value ->> '$.creatureId', value ->> '$.short'
     FROM json_each(?) WHERE true
     ON CONFLICT (world_rebirth, room_id, creature_id) DO NOTHING`,
  ).bind(worldRebirth, JSON.stringify(rows)).run();

  return json({ accepted: true }, 200, cors);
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
  if (!isWorldRebirthId(worldRebirth)) return errorResponse('nieprawidlowa apokalipsa', 400, cors);

  const { results: findings } = await env.DB.prepare(
    `SELECT room_id AS roomId, short FROM pokoniuchy
     WHERE world_rebirth = ? ORDER BY room_id, creature_id`,
  ).bind(worldRebirth).all<SharedPokFinding>();
  return json({ worldRebirth, findings }, 200, cors);
}
