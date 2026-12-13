import { describe, expect, it } from 'vitest';
import { setupDobywanieFeedback } from '../../../src/plugins/core-plugin/dobywanie/feedback';
import { createMockApi, runLine } from '../../helpers/mockApi';

describe('weapon drawing feedback', () => {
  it.each([
    ['Zgrzytajac demostracyjnie klinga wysuwasz powoli olbrzymi dwusieczny miecz dwureczny zza plecow.', 'dobywasz'],
    ['Zgrzytajac demonstracyjnie klinga wysuwasz powoli olbrzymi dwusieczny miecz dwureczny zza plecow.', 'dobywasz'],
    ['Zgrzytajac demonstracyjnie klinga wysuwasz powoli stalowy rapier zza plecow.', 'dobywasz'],
    ['Juz dzierzysz stalowy rapier.', 'bron ok'],
    ['Juz dzierzysz olbrzymi dwusieczny miecz dwureczny.', 'bron ok'],
  ])('labels weapon status with a gray prefix: %s', (text, label) => {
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
