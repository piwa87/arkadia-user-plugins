import { SELF } from 'cloudflare:test';
import { describe, expect, it } from 'vitest';
import { POK_CLOUD_PATH, POK_IMPORT_KEY_HEADER } from '../../src/shared/pokoniuchy-api';

const endpoint = `https://rkg.test${POK_CLOUD_PATH}`;
const rebirth = 1789474382;
const key = 'test-poko-import-key';

function share(worldRebirth: number, findings: unknown[]) {
  return SELF.fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: 'https://delwing.github.io' },
    body: JSON.stringify({ worldRebirth, findings }),
  });
}

function download(worldRebirth: number, importKey?: string) {
  return SELF.fetch(`${endpoint}?worldRebirth=${worldRebirth}`, {
    headers: importKey ? { [POK_IMPORT_KEY_HEADER]: importKey } : undefined,
  });
}

describe('shared Pokoniuchy findings', () => {
  it('deduplicates reports by apocalyptic cycle, room and creature', async () => {
    const wyvern = { roomId: 20, short: 'Grozna wezowata wiwerna' };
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
  });

  it('rejects invalid batches without writing any findings', async () => {
    const response = await share(rebirth, [
      { roomId: 20, short: 'Grozna wezowata wiwerna' },
      { roomId: 25, short: 'Moja prywatna notatka' },
    ]);
    expect(response.status).toBe(400);
    expect(await (await download(rebirth, key)).json()).toEqual({ worldRebirth: rebirth, findings: [] });
  });
});
