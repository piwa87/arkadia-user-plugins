import type { AnsiAwareBuffer, PluginApi } from '@arkadia/plugin-types';
import { getAnsiFormatState } from '../../../lib/colors/my-ansi-colors';
import { registerTokenGate } from '../../../lib/registerTokenGate';

const TAG = 'dobywanieFeedback';

export function setupDobywanieFeedback(api: PluginApi): void {
  const prefixColor = getAnsiFormatState(35, api);
  const textColor = getAnsiFormatState(3, api);
  const prependLabel = (line: AnsiAwareBuffer, label: string) => {
    line.color([0, line.text.length], textColor);
    line.prepend('     ', textColor);
    return line.prepend(label, prefixColor);
  };

  registerTokenGate(
    api,
    'zgrzytajac',
    /^Zgrzytajac demon?stracyjnie klinga wysuwasz powoli .+ zza plecow\.$/,
    (line) => prependLabel(line, '   dob   '),
    TAG,
  );
  registerTokenGate(
    api,
    'dzierzysz',
    /^Juz dzierzysz .+\.$/,
    (line) => prependLabel(line, '   ok   '),
    TAG,
  );
  registerTokenGate(
    api,
    'przewieszasz',
    /^Wprawnym ruchem przewieszasz .+ przez plecy\.$/,
    (line) => prependLabel(line, '   opu   '),
    TAG,
  );
  registerTokenGate(
    api,
    'otulasz',
    /^Naciagasz na glowe kaptur i otulasz sie szczelnie .+\.$/,
    (line) => prependLabel(line, '   otu   '),
    TAG,
  );
}
