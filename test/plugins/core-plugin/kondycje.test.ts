import { afterEach, expect, it, vi } from 'vitest';
import { createMockApi, runLine } from '../../helpers/mockApi';
import { createKondycjeState, setupKondycjeTriggers } from '../../../src/plugins/core-plugin/kondycje/kondycje_triggers';
import { createZmeczenieState, setupZmeczenieTriggers } from '../../../src/plugins/core-plugin/kondycje/zmeczenie_triggers';

afterEach(() => vi.unstubAllGlobals());

function setup(innerWidth: number) {
  vi.stubGlobal('window', { innerWidth });
  const mock = createMockApi();
  setupKondycjeTriggers(mock.api, createKondycjeState());
  setupZmeczenieTriggers(mock.api, createZmeczenieState());
  return (line: string) => runLine(mock, line)?.text;
}

it('aligns full conditions without binds or attacker counts on a phone', () => {
  const format = setup(402);
  expect(format('Jestes w swietnej kondycji.')).toBe('   [ w swietnej kondycji] JA');
  expect(format('Jestes w dobrym stanie. Atakuje cie ork.')).toBe('   [     w dobrym stanie] JA');
  expect(format('Ewa jest lekko ranna.')).toBe('   [         lekko ranna] Ewa');
  expect(format('Ork jest lekko ranny. Atakujesz go.')).toBe('   [         lekko ranny] Ork');
  expect(format('Wysoki brodaty krasnolud jest ranny.')).toBe('   [               ranny] Wysoki brodaty krasnolud');
});

it('switches back to desktop formatting above 560px', () => {
  const format = setup(560);
  expect(format('Jestes ranny.')).toBe('   [               ranny] JA');
  expect(format('Czujesz sie zmeczony.')).toBe('   [            zmeczony]');
  window.innerWidth = 561;
  expect(format('Czujesz sie zmeczony.')).toBe('          [            zmeczony]');
  expect(format('Jestes ranny.')).toBe('          [               ranny] [RZ] JA');
});
