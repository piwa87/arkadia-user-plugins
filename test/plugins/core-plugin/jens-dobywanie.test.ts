import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { storage } from '../../../src/lib/storage';
import { createDobywanieState } from '../../../src/plugins/core-plugin/dobywanie/state';
import { setupJensDobywanie } from '../../../src/plugins/core-plugin/jens/dobywanie';
import { setupKillAlias } from '../../../src/plugins/core-plugin/walka/c';
import { createMockApi } from '../../helpers/mockApi';

function setup() {
  const { api, aliases } = createMockApi();
  const state = createDobywanieState();
  setupJensDobywanie(api, state);
  setupKillAlias(api, ['cel'], state);

  const run = (input: string) => {
    const alias = aliases.find(({ pattern }) => pattern.test(input));
    expect(alias?.callback(input.match(alias.pattern) ?? undefined)).toBe(true);
  };

  return { run, send: vi.mocked(api.command.send), state };
}

describe('Jens weapon loadouts', () => {
  beforeEach(() => {
    const values = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
    });
  });

  afterEach(() => vi.unstubAllGlobals());

  it('defaults to the sword even with a saved gladiator weapon', () => {
    storage.set('dobywanie_weapon', 'topor');
    const { run, send } = setup();
    run('dob');
    expect(send.mock.calls).toEqual([['gzdobadz demonstracyjnie'], ['dobadz miecza']]);
  });

  it('selects and persists both loadouts without drawing immediately', () => {
    const { run, send } = setup();
    run('dob2');
    expect(send).not.toHaveBeenCalled();

    const reloaded = setup();
    reloaded.run('db');
    expect(reloaded.send.mock.calls).toEqual([
      ['wyj tarcze'],
      ['zaloz tarcze'],
      ['gzdobadz demonstracyjnie'],
      ['dobadz miecza'],
    ]);

    reloaded.send.mockClear();
    reloaded.run('dob1');
    expect(reloaded.send).not.toHaveBeenCalled();
    reloaded.run('dob');
    expect(reloaded.send.mock.calls).toEqual([['gzdobadz demonstracyjnie'], ['dobadz miecza']]);

    const swordOnly = setup();
    swordOnly.run('dob');
    expect(swordOnly.send.mock.calls).toEqual([['gzdobadz demonstracyjnie'], ['dobadz miecza']]);
  });

  it('draws the selected loadout before an attack after opu', () => {
    const { run, send, state } = setup();
    run('dob2');
    run('dob');
    expect(state.drawn).toBe(true);

    send.mockClear();
    run('opu');
    expect(state.drawn).toBe(false);
    run('c');
    expect(send.mock.calls).toEqual([
      ['gzprzewies miecz'],
      ['otu'],
      ['wyj tarcze'],
      ['zaloz tarcze'],
      ['gzdobadz demonstracyjnie'],
      ['dobadz miecza'],
      ['zabij cel'],
    ]);
  });
});
