import { describe, expect, it, vi } from 'vitest';
import { setupKarczmaAliases } from '../src/plugins/core-plugin/karczma';
import { setupEventTriggers } from '../src/plugins/core-plugin/triggers/events';
import { createMockApi, MockAnsiAwareBuffer, runLine } from './helpers/mockApi';

function setup() {
  const mock = createMockApi();
  setupEventTriggers(mock.api);
  return mock;
}

function printedBuffers(mock: ReturnType<typeof createMockApi>): MockAnsiAwareBuffer[] {
  return (mock.api.output.print as any).mock.calls
    .map(([arg]: [unknown]) => arg)
    .filter((arg: unknown): arg is MockAnsiAwareBuffer => arg instanceof MockAnsiAwareBuffer);
}

describe('core-plugin event triggers', () => {
  it('highlights trap tile line and prints PULAPKA warning', async () => {
    const mock = setup();
    const text = 'Jedna z nich jest jednak lekko wcisnieta, wyraznie odznaczajac sie od pozostalych.';
    const line = runLine(mock, text);

    expect(printedBuffers(mock).some((b) => b.text.includes('PULAPKA'))).toBe(true);
    expect(line!.color).toHaveBeenCalledWith([0, text.length], expect.any(Object));
  });

  it.each([
    [
      'Szubienicznik',
      'Widzisz dlugi sarkofag pozbawiony jakichkolwiek ozdob, procz rzezby w ksztalcie czterech falistych sztyletow skierowanych ku sobie rekojesciami. W srodku gwiazdy cos tam',
    ],
    [
      'Utopiec',
      'Sarkofag wykonany jest z czarnego kamienia, jego wieko zdobione jest ornamentami z srebrzystego metalu. Po srodku umieszczono wizerunek pieknej kobiety pochylajacej sie nad woda. cos',
    ],
    [
      'Kosciotrup',
      'Na wieku wykuto plaskorzezbe przedstawiajaca rycerza o srogim spojrzeniu. Dlonie groznego wojownika spoczywaja na rekojesci wielkiego miecza o falistym ostrzu. Na napiersniku postaci lsni sie czarna gwiazda. Ciezkie wieko przykrywa sarkofag.',
    ],
    [
      'Struchlec',
      'Widzisz solidny sarkofag wykonany z czarnego marmuru poznaczonego jadeitowa inkrustacja. Zielone wzory krzyzuja sie i okrazaja w wielu miejscach, tworzac intrygujace szlaki. cos',
    ],
  ])('identifies undead coffin type: %s', async (name, text) => {
    const mock = setup();
    const line = runLine(mock, text);

    expect(printedBuffers(mock).some((b) => b.text.includes(name))).toBe(true);
    expect(line!.color).toHaveBeenCalledWith([0, text.length], expect.any(Object));
  });

  it.each([
    'Czujesz, ze do twego ciala dostaje sie trucizna.',
    'Czujesz, ze do twego ciala dostala sie jakas trucizna!',
  ])('prefixes poison line and colors text with ANSI 3: %s', (text) => {
    const mock = setup();
    const line = runLine(mock, text);

    expect(printedBuffers(mock).some((b) => b.text.includes('trucizna'))).toBe(true);
    expect(line!.text).toBe(`   bad    ${text}`);
    expect(line!.color).toHaveBeenCalledWith([0, text.length], {
      foreground: { space: 'hex', color: '#a6a6a6' },
      background: { space: 'hex', color: '##0e0e0e' },
    });
  });

  it('substitutes eating warning with a green OK response', async () => {
    const mock = setup();
    const text = 'Nie dasz rady tego juz zjesc';
    const line = runLine(mock, text);

    expect(line!.replace).toHaveBeenCalledWith([0, text.length], '--> Jedzenie OK');
    expect(line!.color).toHaveBeenCalledWith([13, 15], { foreground: { space: 'hex', color: '#00aa04' } });
    expect(line!.text).toBe('--> Jedzenie OK');
    expect(mock.api.bind.set).not.toHaveBeenCalled();
  });

  it.each(['seated', 'standing', 'stood before pressing the bind'])(
    'arms the meal bind without sending commands when %s',
    (posture) => {
      vi.useFakeTimers();
      try {
        const mock = createMockApi();
        const karczma = setupKarczmaAliases(mock.api);
        setupEventTriggers(mock.api, karczma.onEatingLimit);
        mock.aliases.find(({ pattern }) => pattern.test('karcz'))!.callback('karcz'.match(/^karcz$/i)!);
        vi.runAllTimers();
        vi.mocked(mock.api.command.send).mockClear();

        if (posture !== 'standing') runLine(mock, 'Siadasz za trzecim solidnym stolem.');
        runLine(mock, 'Nie dasz rady tego juz zjesc.');

        expect(mock.api.command.send).not.toHaveBeenCalled();
        expect(mock.api.bind.set).toHaveBeenCalledExactlyOnceWith(
          posture === 'standing' ? 'ztm' : 'wstan;ztm',
          expect.any(Function),
          true,
        );

        if (posture === 'stood before pressing the bind') runLine(mock, 'Wstajesz od trzeciego solidnego stolu.');
        const [, pressBind] = vi.mocked(mock.api.bind.set).mock.calls[0];
        pressBind!();

        expect(vi.mocked(mock.api.command.send).mock.calls).toEqual(
          posture === 'seated' ? [['wstan'], ['ztm']] : [['ztm']],
        );
      } finally {
        vi.useRealTimers();
      }
    },
  );

  it('substitutes drinking warning with a green OK response', async () => {
    const mock = setup();
    const text = 'Wypiles juz tak duzo, ze nie jestes w stanie wmusic w siebie wiecej.';
    const line = runLine(mock, text);

    expect(line!.text).toBe('--> Picie OK');
  });

  it('plays sound and flees when sarcophagus closes', async () => {
    const mock = setup();
    runLine(mock, 'Kamienna plyta sarkofagu z glosnym zgrzytem zostaje zasunieta');

    expect(mock.api.command.send).toHaveBeenCalledWith('play_basso');
    expect(mock.api.command.send).toHaveBeenCalledWith('f+ osa');
    expect(printedBuffers(mock)).toHaveLength(0);
  });

  it('leaves unrelated lines untouched', async () => {
    const mock = setup();
    const line = runLine(mock, 'Widzisz przed soba zwykly kamienny korytarz.');
    expect(line!.text).toBe('Widzisz przed soba zwykly kamienny korytarz.');
    expect(line!.color).not.toHaveBeenCalled();
  });
});
