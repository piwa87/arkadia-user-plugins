import { describe, expect, it } from 'vitest';
import { setupDobywanieFeedback } from '../../../src/plugins/core-plugin/dobywanie/feedback';
import { createMockApi, runLine } from '../../helpers/mockApi';

describe('weapon and cloak feedback', () => {
  it.each([
    ['Zgrzytajac demostracyjnie klinga wysuwasz powoli olbrzymi dwusieczny miecz dwureczny zza plecow.', 'dob'],
    ['Zgrzytajac demonstracyjnie klinga wysuwasz powoli olbrzymi dwusieczny miecz dwureczny zza plecow.', 'dob'],
    ['Zgrzytajac demonstracyjnie klinga wysuwasz powoli stalowy rapier zza plecow.', 'dob'],
    ['Juz dzierzysz stalowy rapier.', 'ok'],
    ['Juz dzierzysz olbrzymi dwusieczny miecz dwureczny.', 'ok'],
    ['Wprawnym ruchem przewieszasz dlugi falisty multon przez plecy.', 'opu'],
    ['Wprawnym ruchem przewieszasz dlugi smukly estok przez plecy.', 'opu'],
    ['Naciagasz na glowe kaptur i otulasz sie szczelnie upiornym mglistym calunem.', 'otu'],
    ['Naciagasz na glowe kaptur i otulasz sie szczelnie czarnym plaszczem.', 'otu'],
  ])('adds a gray prefix to %s', (text, label) => {
    const mock = createMockApi();
    setupDobywanieFeedback(mock.api);
    const line = runLine(mock, text);

    const prefix = `   ${label}   `;
    expect(line!.text).toBe(`${prefix}     ${text}`);
    expect(line!.prepend).toHaveBeenCalledWith(prefix, {
      foreground: { space: 'hex', color: '#a6a6a6' },
      background: { space: 'hex', color: '#242424' },
    });
  });
});
