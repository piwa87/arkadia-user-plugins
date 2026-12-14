import { env, SELF } from 'cloudflare:test';
import { describe, expect, it } from 'vitest';
import { POK_CLIENT_HEADER, POK_CLOUD_PATH, POK_IMPORT_KEY_HEADER, POK_STATUS_PATH } from '../../src/shared/pokoniuchy-api';

const endpoint = `https://rkg.test${POK_CLOUD_PATH}`;
const rebirth = Math.floor(Date.now() / 1000) - 60;
const key = 'test-poko-import-key';
const ownId = '12345678-1000-4000-8000-0123456789ab';
const otherId = '87654321-2000-4000-8000-0123456789ab';
const wyvern = { roomId: 20, short: 'Grozna wezowata wiwerna' };

function share(worldRebirth: number, findings: unknown[], installationId?: string) {
  const headers = new Headers({ 'Content-Type': 'application/json', Origin: 'https://delwing.github.io' });
  if (installationId) headers.set(POK_CLIENT_HEADER, installationId);
  return SELF.fetch(endpoint, {
    method: 'POST',
    headers,
    body: JSON.stringify({ worldRebirth, findings }),
  });
}

function download(worldRebirth: number, importKey?: string) {
  return SELF.fetch(`${endpoint}?worldRebirth=${worldRebirth}`, {
    headers: importKey ? { [POK_IMPORT_KEY_HEADER]: importKey } : undefined,
  });
}

function status(worldRebirth: number, installationId = ownId) {
  return SELF.fetch(`https://rkg.test${POK_STATUS_PATH}?worldRebirth=${worldRebirth}`, {
    headers: { [POK_CLIENT_HEADER]: installationId, Origin: 'https://delwing.github.io' },
  });
}

describe('shared Pokoniuchy findings', () => {
  it('deduplicates reports by apocalyptic cycle, room and creature', async () => {
    const harpy = { roomId: 20, short: 'Okropna kudlata harpia' };
    expect((await share(rebirth, [wyvern])).status).toBe(200);
    expect((await share(rebirth, [{ ...wyvern, short: 'Stara wielka wiwerna' }, harpy])).status).toBe(200);
    expect((await share(rebirth + 1, [{ ...wyvern, roomId: 30 }])).status).toBe(200);

    const response = await download(rebirth, key);
    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(await response.json()).toEqual({ worldRebirth: rebirth, findings: [harpy, wyvern] });
  });

  it('requires the POKO key for download and allows it in the browser preflight', async () => {
    expect((await download(rebirth)).status).toBe(403);
    expect((await download(rebirth, 'test-admin-key')).status).toBe(403);
    const preflight = await SELF.fetch(endpoint, {
      method: 'OPTIONS',
      headers: { Origin: 'https://delwing.github.io', 'Access-Control-Request-Headers': POK_IMPORT_KEY_HEADER },
    });
    expect(preflight.headers.get('Access-Control-Allow-Headers')).toContain(POK_IMPORT_KEY_HEADER);
    expect(preflight.headers.get('Access-Control-Allow-Headers')).toContain(POK_CLIENT_HEADER);
  });

  it('rejects invalid batches without writing any findings', async () => {
    const response = await share(rebirth, [
      { roomId: 20, short: 'Grozna wezowata wiwerna' },
      { roomId: 25, short: 'Moja prywatna notatka' },
    ]);
    expect(response.status).toBe(400);
    expect(await (await download(rebirth, key)).json()).toEqual({ worldRebirth: rebirth, findings: [] });
  });

  it('distinguishes own, legacy and other uploads without exposing finding details', async () => {
    expect(await (await status(rebirth)).json()).toEqual({
      worldRebirth: rebirth, hasOtherUploads: false, hasUnattributedUploads: false,
    });
    expect((await share(rebirth, [wyvern], ownId)).status).toBe(200);
    expect((await share(rebirth + 1, [wyvern], otherId)).status).toBe(200);
    expect((await share(rebirth, [wyvern])).status).toBe(200);
    expect(await (await status(rebirth)).json()).toEqual({
      worldRebirth: rebirth, hasOtherUploads: false, hasUnattributedUploads: true,
    });

    expect((await share(rebirth, [wyvern], otherId)).status).toBe(200);
    const response = await status(rebirth);
    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(await response.json()).toEqual({
      worldRebirth: rebirth, hasOtherUploads: true, hasUnattributedUploads: true,
    });
  });

  it('drops expired findings and uploader markers when a current batch is accepted', async () => {
    const expired = rebirth - 31 * 24 * 60 * 60;
    const { DB } = env as unknown as { DB: D1Database };
    await DB.batch([
      DB.prepare("INSERT INTO pokoniuchy VALUES (?, 20, 'wiwerna', ?)").bind(expired, wyvern.short),
      DB.prepare('INSERT INTO pokoniuchy_uploads VALUES (?, ?)').bind(expired, otherId),
    ]);

    expect((await status(expired)).status).toBe(400);
    expect((await download(expired, key)).status).toBe(400);
    expect((await share(expired, [wyvern], otherId)).status).toBe(400);
    expect((await share(rebirth + 86400, [wyvern], otherId)).status).toBe(400);
    expect((await share(rebirth, [wyvern], ownId)).status).toBe(200);
    expect((await DB.prepare('SELECT world_rebirth FROM pokoniuchy').all()).results).toEqual([{ world_rebirth: rebirth }]);
    expect((await DB.prepare('SELECT world_rebirth FROM pokoniuchy_uploads').all()).results)
      .toEqual([{ world_rebirth: rebirth }]);
  });
});
