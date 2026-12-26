import type { PluginApi } from '@arkadia/plugin-types';
import { getAnsiFormatState } from '../../../lib/colors/my-ansi-colors';
import { getMyColor } from '../../../lib/colors/my-colors';
import { registerTokenGate } from '../../../lib/registerTokenGate';
import { megaphone } from '../mgfn';

const TAG = 'colEventy';

// Every trigger here is registered through registerTokenGate: the client only
// runs the pattern on lines containing one of the gate words (token triggers
// are indexed, regex triggers are tested against every line). Gate words must
// be whole words present in every line the pattern can match.

export function setupColEventy(api: PluginApi): void {
  const orange = getMyColor(5, api);
  const labelTextColor = getAnsiFormatState(3, api); // white text, panel background (bg0)
  const c4 = getAnsiFormatState(4, api);
  const c6 = getAnsiFormatState(6, api);
  const c11 = getAnsiFormatState(11, api);
  const c34 = getAnsiFormatState(34, api);
  const c35 = getAnsiFormatState(35, api); // %ansi(3,2) = fg3 bg2 → idx 35; also %ansi(35)
  const c38 = getAnsiFormatState(38, api);
  const c43 = getAnsiFormatState(43, api);
  const c62 = getAnsiFormatState(62, api);
  const c67 = getAnsiFormatState(67, api);
  const c99 = getAnsiFormatState(99, api);
  const c118 = getAnsiFormatState(118, api);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const col = (line: any, c: any) => line.color([0, line.text.length], c);

  const say = (text: string, c: ReturnType<typeof getAnsiFormatState>) => {
    const buf = new api.AnsiAwareBuffer(text);
    buf.color([0, text.length], c);
    api.output.print(buf);
  };

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const prependLabel = (line: any, label: string, labelColor: any) => {
    line.color([0, line.text.length], labelTextColor);
    const buf = new api.AnsiAwareBuffer();
    buf.append(label, labelColor);
    // Keep the gap in the text color, outside the label's background.
    line.prepend(' ', labelTextColor);
    return line.prependBuffer(buf);
  };

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const prependLabelWithColoredGap = (
    line: any,
    label: string,
    labelColor: any,
    gap = '     ',
  ) => {
    line.color([0, line.text.length], labelTextColor);
    line.prepend(gap, labelTextColor);
    const buf = new api.AnsiAwareBuffer(label);
    buf.color([0, label.length], labelColor);
    return line.prependBuffer(buf);
  };

  // --- Megaphone announces (data-driven) ---

  const ANNOUNCES: [string | string[], RegExp, string][] = [
    [
      'fusta',
      /Marynarze sciagaja trap i fusta odbija od brzegu, kierujac sie ku pelnemu morzu\./,
      'piraci sobie odplyneli',
    ],
    ['gestnieje', /Ciemnosc gestnieje wokol .* upiora!/, 'ciemnosc'],
    ['zaalarmowani', /^Zaalarmowani zolnierze pojawiaja sie, aby wesprzec towarzysza\./, 'zwalilo sie wojsko'],
    [
      'kredensu',
      /.* raptownie odskakuje do tylu, w kilku krokach dobiega do rzezbionego kredensu, odsuwa go i znika w ziejacym chlodem przejsciu\./,
      'igor zwial',
    ],
    ['dyszac', /Tegi gluchy mezczyzna ciezko dyszac ucieka na wschod\./, 'klucznik zwial'],
    [
      'obslizgle',
      /Gladka tafla jeziora zaciaga sie nagle siecia zmarszczek, po czym, spietrzajac sie gwaltownie przy brzegu, wyrzuca z siebie obslizgle cielsko olbrzymiego stwora\./,
      'kraken obecny',
    ],
    ['sufitu', /^Z sufitu opuszczaja sie kolejne pajaki\./, 'pajaczki, wiecej pajaczow!'],
    [
      'mackami',
      /stwor wywijajac na wszystkie strony dlugimi mackami zanurza sie w wodzie jeziora i odplywa\./,
      'kraken zwial',
    ],
    ['niematerialne', /^Niematerialne uderzenie pozbawia cie na moment tchu\./, 'bruxa przywalila'],
    ['kultysci', /^Kultysci rozchodza sie, znikajac miedzy drzewami\./, 'kultysci zwiali'],
    ['przeciera', /.*przeciera dlonia wypisany kreda symbol i po chwili nie zostaje po nim sladu\./, 'symbol starty'],
    [
      'migotliwy',
      /Rozmyta wysmukla zjawa kobiety sklada rece w krzyz na piersiach i powoli zsuwa je do siebie, zamykajac dlonie w piesci. Po chwili, gwaltownym ruchem wyrzuca rece w twoim kierunku, wypuszczajac z ich wnetrza migotliwy pyl, ktory wpada ci w oczy.*/,
      'blaviken slepota',
    ],
    [
      'obumierajaca',
      /Obumierajaca ziemia wokol .* wysysa energie ze wszystkiego co zyje, w tym i ciebie!/,
      'upior jeb',
    ],
    [
      'zelezce',
      /^Zelezce twojego zasniedzialego obosiecznego topora wybucha nagle oslepiajacym swiatlem, ktore porownac mozna tylko do blasku tysiacy gwiazd migocacych na nocnym niebie. Gdy bron wygasa, w niczym nie przypomina juz starego, zasniedzialego oreza, jakim byla jeszcze przed chwila\./,
      'gwiazdka rozpalona',
    ],
    [
      'kokonu',
      /^.*gnomka wypada z kokonu i laduje z hukiem na podlodze. Po krotkiej chwili dezorientacji zrywa sie jednak na nogi i jednym susem zeskakuje w dol przez otwor wiodacy na nizsze pietro, momentalnie znikajac ci z oczu\./,
      'gnomka uwolniona',
    ],
    [
      'demonice',
      /^Nagly powiew lodowatego powietrza sprawia, ze plomienie swiec przygasaja... by po krotkiej chwili rozblysnac blaskiem podwojnie intansywnym, ktory zdaje sie padac prosto na stojaca na srodku pomieszczenia demonice!/,
      'demonica obecna',
    ],
    [
      'krwistoczerwonej',
      /Na samym srodku posadzki znajduje sie obramowana blyszczacym, krwistoczerwonej barwy kamieniem, studnia. Saczy sie z niej demoniczne, czerwone swiatlo, rzucajace ulotne blyski na sciany komnaty i zdobiace je plaskorzezby./,
      'studnia',
    ],
    [
      'powierze',
      /^Powierze wokolo zaczyna ciemniec, zmieniajac sie w nieprzejrzysty opar. Gdy dym sie rozwiewa zauwazasz blada wyniosla kobiete./,
      'minerwa obecna',
    ],
    [
      'przejrzysta',
      /.* krzyzuje rece na piersi, po czym zaczyna stawac sie coraz bledsza, prawie przejrzysta i w koncu znika!/,
      'minerwa sie rozplynela',
    ],
    [
      'szkaradny',
      /Szkaradny przygarbiony mezczyzna wyciaga reke w strone ciala .* i mamrocze jakies mroczne slowa. Po chwili zwloki rozdymaja sie i pekaja, rozrzucajac wokol gnijace wnetrznosci,/,
      'nekromata jeb',
    ],
    ['peknietej', /^Z peknietej kulki z sykiem wydobywaja sie kleby gestego, czarnego dymu!/, 'kulka zostala rzucona'],
  ];

  for (const [tokens, pattern, msg] of ANNOUNCES) {
    registerTokenGate(
      api,
      tokens,
      pattern,
      (line) => {
        megaphone(api, msg);
        return line;
      },
      TAG,
    );
  }

  // --- Danger alerts: color line + play_ding (data-driven) ---

  const ALERTS: [string | string[], RegExp][] = [
    ['zaglebienie', /.*zaglebienie w piasku zbliza sie w twoim kierunku!/],
    ['szuwary', /^Cos zbliza sie do ciebie przez pobliskie szuwary!/],
    [
      'skowyt',
      /^Slyszysz glosny skowyt, a po chwili dostrzegasz sylwetke jakiegos skrzydlatego potwora, lecacego prosto w twoja strone!/,
    ],
    ['zamazuja', /^Powietrze zaczyna lekko drgac, ksztalty nieco zamazuja sie\.\.\./],
  ];

  for (const [tokens, pattern] of ALERTS) {
    registerTokenGate(
      api,
      tokens,
      pattern,
      (line) => {
        api.command.send('play_ding');
        return col(line, c38);
      },
      TAG,
    );
  }

  // Muddy swamp water reaching knees
  registerTokenGate(
    api,
    'blotnista',
    /^Blotnista maz siega ci po kolana\.$/,
    (line) => {
      api.command.send('play_ding');
      return col(line, c118);
    },
    TAG,
  );

  // --- Weather events ---

  const burzaOnBanner = () => {
    api.output.print('');
    say('              BURZA PIASKOWA - ON!!!', c4);
    api.output.print('');
  };

  registerTokenGate(
    api,
    'piaskowa',
    [
      /Ogarnia cie burza piaskowa(?:\.|!)/,
      /W mgnieniu oka przybierajace na sile podmuchy wiatru podrywaja w gore tumany piachu i kurzu\. Otacza cie burza piaskowa!/,
    ],
    (line) => {
      burzaOnBanner();
      return line;
    },
    TAG,
  );
  registerTokenGate(
    api,
    ['piaskowa', 'osiadaja'],
    /(?:Wiatr zwalnia nieco, a klebiace sie dookola ciebie tumany piachu i pylu powoli osiadaja na ziemi\.|Opuszczasz obszar ogarniety burza piaskowa\.|Burza piaskowa przesuwa sie)/,
    (line) => {
      api.output.print('');
      say('              BURZA PIASKOWA - OFF!!!', c4);
      api.output.print('');
      return line;
    },
    TAG,
  );

  registerTokenGate(
    api,
    ['mgla', 'mgly'],
    /(?:Z okolicznych dolin i kotlin bardzo szybko unosi sie biala i gesta mgla\. Widocznosc szybko sie pogarsza, robi sie zimno i wilgotno\.|Wokol ciebie panuje nienaturalny spokoj i cisza, gdy stoisz posrod bialych oblokow mgly, ktore ani mysla ustapic\.)/,
    (line) => {
      say('     MGLA     MGLA      MGLA     MGLA     MGLA     MGLA     MGLA', c35);
      return line;
    },
    TAG,
  );
  registerTokenGate(
    api,
    'mgle',
    /(?:Gwaltowne podmuchy wiatru rozrywaja gesta mgle wokol ciebie\. Biala sciana zaczyna rzednac by po chwili zniknac zupelnie\.)/,
    (line) => {
      api.command.send('sig Mgla sie rozwiala!');
      return line;
    },
    TAG,
  );

  registerTokenGate(
    api,
    'sztormowa',
    'Ponad twoja glowa przelamuje sie potezna sztormowa fala, ktora wciska cie w glebine.',
    (line) => {
      say('           xxx       xxxx       xxxx        xxx     x    xxxx  ', c6);
      say('                          ZATOPILA CIE FALA !!!', c4);
      say('        xxx    xxx    xxxx   xxx      xxxx       xxx       xxxx', c6);
      api.command.send('play_glass');
      return line;
    },
    TAG,
  );

  registerTokenGate(
    api,
    'snieg',
    /Z ciemnych chmur klebiacych sie nad twoja glowa zaczyna padac snieg, na poczatku powoli, ale z kazda chwila staje sie coraz gestszy\. Po paru minutach przestajesz widziec cokolwiek przez sciane bialego puchu sypiacego sie nieustannie z nieba\./,
    (line) => {
      say('               SNIEZYCA   SNIEZYCA   SNIEZYCA   SNIEZYCA', c35);
      return line;
    },
    TAG,
  );
  registerTokenGate(
    api,
    'sniezyca',
    /Szalejaca sniezyca powoli sie uspokaja, przez chwile jeszcze sypie sniegiem ale po krotkim czasie nastepuja cisza i spokoj\. Chmury wciaz klebia sie nad twoja glowa, ale chyba narazie nie zapowiada sie na dalszy ciag nawalnicy\./,
    (line) => {
      say('               SNIEZYCA     KONIEC      SNIEZYCA     SNIEZYCA    SNIEZYCA', c35);
      return line;
    },
    TAG,
  );

  // --- Line substitutions / colorings ---

  // Lamp is nearly burned out; its description varies by lamp type
  registerTokenGate(
    api,
    'wypalona',
    /^.+ jest prawie calkiem wypalona, wiec niedlugo moze do niczego sie juz nie nadawac\.$/,
    (line) => prependLabel(line, '[UWAGA]', orange),
    TAG,
  );

  // Blacksmith takes an item for repair or sharpening
  registerTokenGate(
    api,
    'bierze',
    /.* bierze .* do (?:naprawy|ostrzenia)\./,
    (line) => prependLabel(line, '[naprawa]', c34),
    TAG,
  );

  // Someone shakes off an effect
  registerTokenGate(
    api,
    'otrzasa',
    /^(.*) otrzasa sie\.$/,
    (line, matches) => {
      const msg = `  ${matches[1]}    OTRZASA SIE!!!!    `;
      line.replace([0, line.text.length], msg);
      return line.color([0, msg.length], c43);
    },
    TAG,
  );

  // Successful harvesting and positive recovery messages
  registerTokenGate(
    api,
    'Wycinasz',
    /^Wycinasz .* z ciala .*\./,
    (line) => col(line, c11),
    TAG,
  );
  registerTokenGate(
    api,
    ['blotnistej', 'znacznie', 'zmeczony', 'otulony'],
    [
      /^Wydobywasz swoje cialo z blotnistej mazi\.$/,
      /^Czujesz sie znacznie lepiej\.$/,
      /^Czujesz sie mniej zmeczony\.$/,
      /^Juz jestes otulony plaszczem\.$/,
    ],
    (line) => prependLabelWithColoredGap(line, '   good   ', c34),
    TAG,
  );

  // Combat action is temporarily unavailable or blocked by an injury
  registerTokenGate(
    api,
    ['walki', 'Skup', 'obolala'],
    [
      /^Ochlon (?:troche|chociaz chwile) od walki\./,
      /^Skup sie lepiej na walce\./,
      /^Nie mozesz tego zrobic, gdyz masz obolala (?:prawa|lewa) dlon\.$/,
    ],
    (line) => prependLabelWithColoredGap(line, '   bad   ', c38),
    TAG,
  );

  // Poisoned entity
  registerTokenGate(
    api,
    ['zatruty', 'zatruta', 'zatrute'],
    /^Zostal.* zatrut.*/,
    (line) => prependLabelWithColoredGap(line, '[trucizna]', c38, ' '),
    TAG,
  );

  // Stunned
  registerTokenGate(
    api,
    'ogluszony',
    /Jestes ogluszony i nie mozesz nic zrobic\./,
    (line) => prependLabel(line, '   bad   ', c38),
    TAG,
  );

  // Empty container — prefix + tint original
  registerTokenGate(
    api,
    'zupelnie',
    /^.* jest zupelnie pust.\./,
    (line) => prependLabel(line, '   bad   ', c38),
    TAG,
  );

  // Spider web immobilization
  registerTokenGate(
    api,
    'pajecze',
    /^.* probuje sie ruszyc na .*, jednak pajecze sieci, w ktore sie .*, uniemozliwiaja.*/,
    (line) => prependLabel(line, '         pajecze sieci        ', c35),
    TAG,
  );

  // Ice sliding — 3rd person (echo 1st-person perspective locally)
  registerTokenGate(
    api,
    'sliski',
    /^.*probuje isc do przodu, ale sliski lod sprawia, ze wywr.*\./,
    (line) => {
      api.output.print('Probujesz isc naprzod, ale sliski lod sprawia, ze wywracasz sie na nim.');
      return prependLabel(line, '          slizganie           ', c67);
    },
    TAG,
  );

  // Ice sliding — 1st person
  registerTokenGate(
    api,
    'sliski',
    /^Probujesz isc do przodu, ale sliski lod sprawia, ze wywr.*\./,
    (line) => prependLabel(line, '          slizganie           ', c67),
    TAG,
  );

  // Borowik slipping on wet stones
  registerTokenGate(
    api,
    'zeslizgujesz',
    /^Probujesz rozpaczliwie wspiac sie na gore, ale zeslizgujesz sie po mokrych kamieniach\./,
    (line) => prependLabel(line, '          slizganie           ', c67),
    TAG,
  );

  // Denomination
  registerTokenGate(
    api,
    'zdenominowane',
    /Twoje pieniadze zostaly zdenominowane\./,
    (line) => prependLabel(line, '   DENOMINATION   ', c34),
    TAG,
  );

  // Upior fart (replace line entirely)
  registerTokenGate(
    api,
    'hipnotyzujacy',
    /^Hipnotyzujacy ulotny upior (?:otwiera niematerialne usta, z ktorych zaczyna|przestaje sie nagle poruszac. Martwa cisza wypelnia|odlatuje na pewna odleglosc od ciebie. Zalobna).*/,
    (line) => {
      const msg = '.....UPIOR PIERDNAL!';
      line.replace([0, line.text.length], msg);
      return line.color([0, msg.length], c35);
    },
    TAG,
  );

  // Max fatigue
  registerTokenGate(
    api,
    ['zmeczony', 'zmeczona'],
    /^Jestes tak zmeczon., ze nie mozesz.*w tym kierunku\./,
    (line) => col(line, c67),
    TAG,
  );

  // Aggressive plants
  registerTokenGate(
    api,
    ['drapiezna', 'agresywna', 'agresywny'],
    /(?:Pokoniunkcyjna drapiezna roslina|Pnacy agresywny stwor|Slynna drapiezna roslina|Slynna agresywna roslina|Pokoniunkcyjna agresywna roslina)\./,
    (line) => col(line, c62),
    TAG,
  );

  // --- Heal item triggers (data-driven) ---

  const HEALS: [string | string[], RegExp, string, ReturnType<typeof getAnsiFormatState>][] = [
    [
      'trojzab',
      /Widzisz jak ogromny ognisty trojzab przysysa sie na moment do rany, a przez drzewce przebiegaja fale pulsujace w rytmie oszalalego serca napelniajace cie energia\./,
      '  widly lecza  ',
      c34,
    ],
    ['uzdrawiajaca', /Czujesz jak uzdrawiajaca energia przepelnia twe cialo\./, '  plaszcz leczy  ', c34],
  ];

  for (const [tokens, pattern, label, c] of HEALS) {
    registerTokenGate(api, tokens, pattern, (line) => prependLabel(line, label, c), TAG);
  }

  // Preserve the amulet message's existing colors, including the client's HP+ marker.
  registerTokenGate(
    api,
    'amuletu',
    /Od twojego amuletu emanuje przyjemne cieplo\./,
    (line) => {
      const buf = new api.AnsiAwareBuffer();
      buf.append('  amulet leczy  ', c34);
      line.prepend(' ');
      return line.prependBuffer(buf);
    },
    TAG,
  );

  // Kruczek sword heal (full-line color)
  registerTokenGate(
    api,
    'iskrzyc',
    /Nagle kamienie na rekojesci miecza zaczynaja iskrzyc purpurowym swiatlem, zas jego ostrze pokrywa pajeczyna mieniacych sie na czerwono, pulsujacych zylek\. Zdaja sie one plynac lekko po czarnej stali, z kazdym ruchem blask od nich bijacy staje sie coraz bardziej intensywny by w koncu wystrzelic miriada jaskrawoczerwonych, swietlistych okruchow\. Czujesz przyjemne mrowienie gdy jakas magiczna sila przenika przez twoje cialo\./,
    (line) => col(line, c99),
    TAG,
  );

  // --- Earth elemental hit notifications ---

  registerTokenGate(
    api,
    'omszalym',
    /Jedno z nich, zakonczone omszalym glazem trafia wprost w (.*)! Widzisz, jak bezwladnie odrywa sie od ziemi i wymachujac rekami przelatuje dosc spory kawalek, by tam gruchnac o ziemie\./,
    (line) => {
      api.command.send('sig Ktos polecial!');
      return line;
    },
    TAG,
  );
  registerTokenGate(
    api,
    'omszalym',
    /Jedno z nich, zakonczone omszalym glazem trafia wprost w ciebie! Bezwladnie odrywasz sie od ziemi i wymachujac rekami przelatujesz dosc spory kawalek, by gruchnac o ziemie\. Czujesz, jak wszystkie bebechy wywrocily sie w twoim ciele\./,
    (line) => {
      api.command.send('sig Aucik!');
      return line;
    },
    TAG,
  );

  // --- Blacksmith work end ---

  registerTokenGate(
    api,
    ['konczy', 'czytac'],
    /^(?:Nie jestes w stanie dluzej czytac|.* konczy prace)\./,
    (line) => {
      api.command.send('play_tink');
      return col(line, c43);
    },
    TAG,
  );
}
