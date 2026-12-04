import type { PluginApi } from '@arkadia/plugin-types';
import { getMyColor } from '../../../lib/colors/my-colors';
import { getAnsiFormatState } from '../../../lib/colors/my-ansi-colors';
import { registerTokenGate } from '../../../lib/registerTokenGate';

export function setupEventTriggers(api: PluginApi, onEatingLimit?: () => void): void {
  const tag = 'eventTriggers';

  const cyanColor = api.colors.fromHex('#22d3ee');
  const dangerColor = api.colors.fromHex('#ef4444');
  const undeadColor = api.colors.fromHex('#a78bfa');
  const alertColor = api.colors.fromHex('#fbbf24');
  const jedzOkColor = getMyColor(4, api);
  const poisonTextColor = getAnsiFormatState(3, api); // white text, panel background (bg0)
  const badPrefixColor = getAnsiFormatState(38, api);

  const colorLine = (line: any, color: any) => line.color([0, line.text.length], color);

  const printAlert = (text: string, color: any) => {
    const buf = new api.AnsiAwareBuffer(text);
    buf.color([0, text.length], color);
    api.output.print(buf);
  };

  // Trap tile (blekitni_plyta)
  registerTokenGate(
    api,
    'wcisnieta',
    /Jedna z nich jest jednak lekko wcisnieta, wyraznie odznaczajac sie od pozostalych\./,
    (line) => {
      printAlert('⚠  PULAPKA - PLYTA!', alertColor);
      return colorLine(line, cyanColor);
    },
    tag,
  );

  // Undead coffin type: Szubienicznik
  registerTokenGate(
    api,
    'sztyletow',
    /Widzisz dlugi sarkofag pozbawiony jakichkolwiek ozdob, procz rzezby w ksztalcie czterech falistych sztyletow skierowanych ku sobie rekojesciami\. W srodku gwiazdy .*/,
    (line) => {
      printAlert('     Szubienicznik!', undeadColor);
      return colorLine(line, undeadColor);
    },
    tag,
  );

  // Undead coffin type: Utopiec
  registerTokenGate(
    api,
    'pochylajacej',
    /Sarkofag wykonany jest z czarnego kamienia, jego wieko zdobione jest ornamentami z srebrzystego metalu\. Po srodku umieszczono wizerunek pieknej kobiety pochylajacej sie nad woda\..*/,
    (line) => {
      printAlert('     Utopiec!', undeadColor);
      return colorLine(line, undeadColor);
    },
    tag,
  );

  // Undead coffin type: Kosciotrup
  registerTokenGate(
    api,
    'plaskorzezbe',
    /Na wieku wykuto plaskorzezbe przedstawiajaca rycerza o srogim spojrzeniu\. Dlonie groznego wojownika spoczywaja na rekojesci wielkiego miecza o falistym ostrzu\. Na napiersniku postaci lsni sie czarna gwiazda\. Ciezkie wieko przykrywa sarkofag\./,
    (line) => {
      printAlert('     Kosciotrup!', undeadColor);
      return colorLine(line, undeadColor);
    },
    tag,
  );

  // Undead coffin type: Struchlec
  registerTokenGate(
    api,
    'inkrustacja',
    /Widzisz solidny sarkofag wykonany z czarnego marmuru poznaczonego jadeitowa inkrustacja\. Zielone wzory krzyzuja sie i okrazaja w wielu miejscach, tworzac intrygujace szlaki\..*/,
    (line) => {
      printAlert('     Struchlec!', undeadColor);
      return colorLine(line, undeadColor);
    },
    tag,
  );

  // Poison (wyv_trutka_on)
  registerTokenGate(
    api,
    ['trucizna', 'trucizny'],
    /Czujesz, ze do twego ciala d.* truciz.*/,
    (line) => {
      printAlert('[ trucizna ]', dangerColor);
      colorLine(line, poisonTextColor);
      const prefix = new api.AnsiAwareBuffer();
      prefix.append('   bad   ', badPrefixColor);
      line.prepend(' ', poisonTextColor);
      return line.prependBuffer(prefix);
    },
    tag,
  );

  // Eating limit warning
  registerTokenGate(
    api,
    'zjesc',
    /^(Nie sadzisz, zebys .* w stanie zjesc tyle|Nie dasz rady tego juz zjesc)\.?$/,
    (line) => {
      const msg = '--> Jedzenie OK';
      line.replace([0, line.text.length], msg);
      line.color([msg.indexOf('OK'), msg.indexOf('OK') + 2], jedzOkColor);
      onEatingLimit?.();
      return line;
    },
    tag,
  );

  // Drinking limit warning
  registerTokenGate(
    api,
    'wmusic',
    /^Wypiles juz tak duzo, ze nie jestes w stanie wmusic w siebie wiecej\.?$/,
    (line) => {
      const msg = '--> Picie OK';
      line.replace([0, line.text.length], msg);
      line.color([msg.indexOf('OK'), msg.indexOf('OK') + 2], jedzOkColor);
      return line;
    },
    tag,
  );

  // Sarcophagus closed — play sound + flee
  registerTokenGate(
    api,
    'zasunieta',
    /^Kamienna plyta sarkofagu z glosnym zgrzytem zostaje zasunieta/,
    (line) => {
      api.command.send('play_basso');
      api.command.send('f+ osa');
      return line;
    },
    tag,
  );
}
