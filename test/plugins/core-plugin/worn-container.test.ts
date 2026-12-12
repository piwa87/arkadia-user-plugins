import { describe, expect, it, vi } from 'vitest';
import { destroy, init } from '../../../src/plugins/core-plugin';
import { createMockApi } from '../../helpers/mockApi';

describe('worn-container aliases', () => {
  it.each([
    ['Jens', 'zalozony plecak', 'zalozonego plecaka'],
    ['Gertruda', 'zalozony plecak', 'zalozonego plecaka'],
    ['Karakson', 'zalozona sakwe', 'zalozonej sakwy'],
  ])('uses the worn container for %s', async (name, acc, gen) => {
    const mock = createMockApi();
    vi.mocked(mock.api.gmcp.get).mockReturnValue({ char: { info: { name } } });
    await init(mock.api);

    try {
      const commands: [string, string[]][] = [
        ['ot', [`otworz ${acc}`]],
        ['zt', [`zamknij ${acc}`]],
        ['napt', [`otworz ${acc}`, `napelnij ${acc}`]],
        ['obb', [`zajrzyj do ${gen}`]],
        ['wlz kamien|miecz', [`wloz kamien do ${gen}`, `wloz miecz do ${gen}`]],
        ['wyj kamien|miecz', [`wez kamien z ${gen}`, `wez miecz z ${gen}`]],
        ['wyjzb', ['wyj wszystkie zbroje']],
      ];

      for (const [command, expected] of commands) {
        const send = vi.mocked(mock.api.command.send);
        send.mockClear();
        const aliases = mock.aliases.filter(({ pattern }) => pattern.test(command));
        expect(aliases).toHaveLength(1);
        const [alias] = aliases;
        expect(alias.callback(command.match(alias.pattern)!)).toBe(true);
        expect(send.mock.calls.map(([text]) => text)).toEqual(expected);
      }
    } finally {
      await destroy();
    }
  });
});
