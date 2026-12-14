import type { PluginApi } from '@arkadia/plugin-types';
import { escapeRegex } from '../../../lib/escapeRegex';
import { createRoomDistanceLookup } from '../../../lib/mapDistance';
import { createMapPreviewController } from '../../../lib/mapPreview';
import { printOutputTable } from '../../../lib/outputTable';
import { registerTokenGate } from '../../../lib/registerTokenGate';
import { storage } from '../../../lib/storage';
import {
  IGNORED_VARIABLE_SHORTS,
  POK_SHORTS,
  VARIABLE_SHORT_SOURCE,
  isWorldRebirthId,
} from '../../../shared/pokoniuchy-api';
import { runVid } from '../movement/movement_aliases';
import { createPokSharing } from './sharing';
import { createPokView, type PokView } from './view';

export { POK_SHORTS };
export const POK_TAG = 'pokoniuchy';
export const POK_PLUGIN_VERSION = '1.3.0';
export const POK_STORAGE_KEY = 'pokoniuchy:findings';
export const POK_WORLD_REBIRTH_STORAGE_KEY = 'pokoniuchy:lastWorldRebirth';
export const WORLD_REBIRTH_STORAGE_KEY = 'last_world_rebirth';
const LEGACY_POK_STORAGE_KEY = 'mod_pok:findings';
const ISSUES_URL = 'https://github.com/piwa87/arkadia-user-plugins/issues';
const BUG_REPORT_URL = `${ISSUES_URL}/new?template=pokoniuchy_bug.yml&version=${POK_PLUGIN_VERSION}`;
const FEATURE_REQUEST_URL = `${ISSUES_URL}/new?template=pokoniuchy_feature.yml&version=${POK_PLUGIN_VERSION}`;

const EXACT_SHORT_SOURCE = POK_SHORTS.map(escapeRegex).join('|');
const SHORT_SOURCE = `(?:${EXACT_SHORT_SOURCE}|^${VARIABLE_SHORT_SOURCE})`;
const SHORT_SCAN_SOURCE = `(?:${EXACT_SHORT_SOURCE}|${VARIABLE_SHORT_SOURCE})`;
const GATE_WORDS = ['bestia', 'endriaga', 'harpia', 'kergulena', 'klabart', 'mantikora', 'oszluzg', 'smok', 'stwor', 'widlogon', 'wipper', 'wiwerna'];
const SHORT_PATTERN = new RegExp(`\\b${SHORT_SOURCE}\\b`, 'i');
const SHORT_SCAN_PATTERN = new RegExp(`\\b${SHORT_SCAN_SOURCE}\\b`, 'gi');
const DEATH_PATTERN = new RegExp(`^(${SHORT_SCAN_SOURCE}) (?:umarl|umarla|umarlo)\\.$`, 'i');
const VIEW_MOVE_REFRESH_DEBOUNCE_MS = 400;

export interface PokFinding {
  roomId: number;
  short: string;
  areaId: number;
  areaName: string;
  slain?: boolean;
  worldRebirth?: number;
}

export interface PokState {
  active: boolean;
  findings: PokFinding[];
}

function loadFindings(): PokFinding[] {
  const current = storage.get<unknown>(POK_STORAGE_KEY);
  const legacy = current === null ? storage.get<unknown>(LEGACY_POK_STORAGE_KEY) : null;
  const stored = current ?? legacy;
  if (!Array.isArray(stored)) return [];

  const validFindings = stored.filter((entry): entry is PokFinding => {
    if (!entry || typeof entry !== 'object') return false;
    const finding = entry as Partial<PokFinding>;
    return (
      Number.isInteger(finding.roomId) &&
      typeof finding.short === 'string' &&
      Number.isInteger(finding.areaId) &&
      typeof finding.areaName === 'string' &&
      (finding.slain === undefined || typeof finding.slain === 'boolean') &&
      (finding.worldRebirth === undefined || isWorldRebirthId(finding.worldRebirth))
    );
  });
  const shouldNormalizeWidlogon = validFindings.some((finding) => finding.short === 'Szybki agresywny wildogon');
  const findings = validFindings.map((finding) => (
    finding.short === 'Szybki agresywny wildogon'
      ? { ...finding, short: 'Szybki agresywny widlogon' }
      : finding
  ));

  if ((current === null && legacy !== null) || shouldNormalizeWidlogon) {
    try {
      storage.set(POK_STORAGE_KEY, findings);
      storage.remove(LEGACY_POK_STORAGE_KEY);
    } catch {
      // Keep the loaded legacy data in memory if localStorage is unavailable.
    }
  }

  return findings;
}

export function createPokState(): PokState {
  return { active: false, findings: loadFindings() };
}

function readWorldRebirth(): number | null {
  try {
    const raw = localStorage.getItem(WORLD_REBIRTH_STORAGE_KEY);
    if (raw === null) return null;
    const timestamp = Number(raw);
    return Number.isInteger(timestamp) && timestamp > 0 ? timestamp : null;
  } catch {
    return null;
  }
}

function getWorldRebirthId(timestamp = readWorldRebirth()): number | null {
  if (timestamp === null) return null;
  // The client parses the game's date in the browser's timezone. Re-encode
  // those calendar fields in UTC so players use the same ID across timezones.
  const date = new Date(timestamp * 1_000);
  const id = Date.UTC(
    date.getFullYear(), date.getMonth(), date.getDate(),
    date.getHours(), date.getMinutes(), date.getSeconds(),
  ) / 1_000;
  return isWorldRebirthId(id) ? id : null;
}

function loadKnownWorldRebirth(): number | null {
  const timestamp = storage.get<unknown>(POK_WORLD_REBIRTH_STORAGE_KEY);
  return typeof timestamp === 'number' && Number.isInteger(timestamp) && timestamp > 0
    ? timestamp
    : null;
}

function getAreaName(api: PluginApi, areaId: number): string {
  const areas = api.map.getAreas();
  if (!Array.isArray(areas)) return `Obszar ${areaId}`;
  return areas.find((area) => area.areaId === areaId)?.areaName ?? `Obszar ${areaId}`;
}

type FindingHandler = (finding: PokFinding) => void;

interface ListActions {
  preview: FindingHandler;
  leadAndWalk: FindingHandler;
  refresh: () => void;
}

interface PendingLocalUpdate {
  roomId: number;
  findingIndex: number;
}

function descriptionWords(description: string): Set<string> {
  return new Set(description.toLowerCase().match(/[a-z]{4,}/g) ?? []);
}

function selectCreatureDescription(currentShort: string, descriptions: string[]): string | null {
  if (descriptions.length === 1) return descriptions[0];

  const currentWords = descriptionWords(currentShort);
  const scored = descriptions.map((description) => ({
    description,
    score: [...descriptionWords(description)].filter((word) => currentWords.has(word)).length,
  }));
  const bestScore = Math.max(0, ...scored.map((candidate) => candidate.score));
  const best = scored.filter((candidate) => candidate.score === bestScore);
  return bestScore > 0 && best.length === 1 ? best[0].description : null;
}

function capitalizeFirst(description: string): string {
  const [first = '', ...rest] = [...description];
  return first.toLocaleUpperCase('pl-PL') + rest.join('');
}

function canonicalizeShort(short: string): string {
  return POK_SHORTS.find((candidate) => candidate.toLowerCase() === short.toLowerCase())
    ?? capitalizeFirst(short);
}

function findFindingIndex(state: PokState, finding: PokFinding): number {
  return state.findings.findIndex(
    (candidate) => candidate.roomId === finding.roomId && candidate.short.toLowerCase() === finding.short.toLowerCase(),
  );
}

function toggleSlain(
  api: PluginApi,
  state: PokState,
  finding: PokFinding,
  actions: ListActions,
  printAfter = true,
): void {
  try {
    const index = findFindingIndex(state, finding);
    if (index === -1) return;

    const next = state.findings.map((candidate, candidateIndex) =>
      candidateIndex === index ? { ...candidate, slain: !candidate.slain } : candidate,
    );
    storage.set(POK_STORAGE_KEY, next);
    state.findings.splice(0, state.findings.length, ...next);
    actions.refresh();
    if (printAfter) printList(api, state, actions);
  } catch {
    api.output.print('[poko] Nie udalo sie zmienic statusu znaleziska.');
  }
}

function clearSlainStatuses(api: PluginApi, state: PokState, actions: ListActions, printAfter = true): void {
  try {
    const next = state.findings.map((finding) => ({ ...finding, slain: false }));
    storage.set(POK_STORAGE_KEY, next);
    state.findings.splice(0, state.findings.length, ...next);
    actions.refresh();
    if (printAfter) printList(api, state, actions);
  } catch {
    api.output.print('[poko] Nie udalo sie odznaczyc stworow.');
  }
}

function removeFinding(
  api: PluginApi,
  state: PokState,
  finding: PokFinding,
  actions: ListActions,
  printAfter = true,
): void {
  try {
    const index = findFindingIndex(state, finding);
    if (index === -1) return;

    const next = state.findings.filter((_, findingIndex) => findingIndex !== index);
    storage.set(POK_STORAGE_KEY, next);
    state.findings.splice(0, state.findings.length, ...next);
    api.output.print(`[poko] Usunieto #${index + 1}: ${finding.short} (${finding.roomId}).`);
    actions.refresh();
    if (printAfter) printList(api, state, actions);
  } catch {
    api.output.print('[poko] Nie udalo sie usunac znaleziska.');
  }
}

function getOrderedFindings(api: PluginApi, state: PokState) {
  const currentRoomId = api.map.getRoom()?.id;
  const getDistance = currentRoomId === undefined
    ? () => null
    : createRoomDistanceLookup(api.map, currentRoomId);
  return state.findings
    .map((finding, savedIndex) => ({
      finding,
      savedIndex,
      distance: getDistance(finding.roomId),
    }))
    .sort(
      (left, right) =>
        (left.distance ?? Number.POSITIVE_INFINITY) - (right.distance ?? Number.POSITIVE_INFINITY) ||
        left.savedIndex - right.savedIndex,
    );
}

function printList(api: PluginApi, state: PokState, actions: ListActions): void {
  if (state.findings.length === 0) {
    api.output.print('[poko] Brak zapisanych stworow.');
    return;
  }

  const rows = getOrderedFindings(api, state);
  const borderColor = api.colors.fromHex('#777777');
  const idColor = api.colors.fromHex('#2f855a');
  const rowColor = api.colors.fromHex('#929292');
  const completedRowColor = api.colors.fromHex('#484848');
  const currentRowColor = api.colors.fromHex('#6f8f78');
  const completedCurrentRowColor = api.colors.fromHex('#4e6454');
  const aliveMarkerColor = api.colors.fromHex('#777777');
  const deadMarkerColor = api.colors.fromHex('#8f4a4a');
  const completedColor = api.colors.fromHex('#4f8a65');
  const previewColor = api.colors.fromHex('#607d9b');
  const deleteColor = api.colors.fromHex('#8f4a4a');

  printOutputTable({
    api,
    rows,
    borderState: borderColor,
    rowState: ({ finding, distance }) => finding.slain
      ? distance === 0 ? completedCurrentRowColor : completedRowColor
      : distance === 0 ? currentRowColor : rowColor,
    columns: [
      {
        cell: ({ finding }) => ({
          text: String(finding.roomId),
          state: {
            ...idColor,
            underline: true,
            hyperlink: {
              title: `/prowadz ${finding.roomId}`,
              onClick: () => { void api.command.send(`/prowadz ${finding.roomId}`); },
            },
          },
        }),
      },
      {
        align: 'right',
        cell: ({ finding, distance }) => ({
          text: distance === null ? '-' : `${distance} lok.`,
          state: {
            underline: true,
            hyperlink: {
              title: `/prowadz ${finding.roomId}, potem vid`,
              onClick: () => actions.leadAndWalk(finding),
            },
          },
        }),
      },
      { cell: ({ finding }) => ({ text: finding.short }) },
      { cell: ({ finding }) => ({ text: finding.areaName }) },
      {
        cell: ({ finding }) => {
          const isSlain = finding.slain === true;
          return {
            text: isSlain ? '💀' : '  ',
            state: {
              ...(isSlain ? deadMarkerColor : aliveMarkerColor),
              underline: false,
              hyperlink: {
                title: isSlain ? 'Oznacz jako zywego' : 'Oznacz jako ubitego',
                onClick: () => toggleSlain(api, state, finding, actions),
              },
            },
          };
        },
      },
      {
        cell: ({ finding }) => ({
          text: '👁',
          state: {
            ...previewColor,
            hyperlink: {
              title: `Podglad przez 3 sekundy: ${finding.short} (${finding.roomId})`,
              onClick: () => actions.preview(finding),
            },
          },
        }),
      },
      {
        cell: ({ finding }) => ({
          text: '🗑',
          state: {
            ...deleteColor,
            hyperlink: {
              title: `Usun: ${finding.short} (${finding.roomId})`,
              onClick: () => removeFinding(api, state, finding, actions),
            },
          },
        }),
      },
    ],
  });
  const clearButton = new api.AnsiAwareBuffer();
  clearButton.append('[CLEAR]', {
    ...completedColor,
    underline: true,
    hyperlink: {
      title: 'Odznacz wszystkie zabite/odwiedzone stwory',
      onClick: () => clearSlainStatuses(api, state, actions),
    },
  });
  api.output.print(clearButton);
}

function printHelp(api: PluginApi, share: () => void): void {
  const commandColor = api.colors.fromHex('#7dd3fc');
  const borderColor = api.colors.fromHex('#4b5563');
  const rows = [
    ['poko+', 'wlacz wyszukiwanie i zapisywanie stworow'],
    ['poko-', 'wylacz wyszukiwanie'],
    ['poko / poko_lista', 'pokaz zapisane stwory i odleglosci'],
    ['pokow', 'otworz okno zapisanych stworow'],
    ['poko_dodaj <opis>', 'dodaj dowolny wpis w biezacej lokacji'],
    ['poko_dodaj <ID> <opis>', 'dodaj wpis pod wskazanym ID (spacje lub _ w opisie)'],
    ['poko_tu', 'odswiez opis stwora w biezacej lokacji'],
    ['poko_status', 'sprawdz, czy inni udostepnili znaleziska'],
    ['poko_reset', 'usun wszystkie zapisane stwory'],
    ['poko_zglos', 'zglos blad lub pomysl na GitHubie'],
    ['poko_help', 'pokaz ten help'],
    ['ID lokacji', 'kliknij, aby wykonac /prowadz'],
    ['odleglosc', 'kliknij, aby wykonac /prowadz, potem vid'],
    ['puste / \ud83d\udc80', 'oznacz stwora jako zywego / ubitego'],
    ['\ud83d\udc41', 'pokaz lokacje na mapie przez 3 sekundy'],
    ['\ud83d\uddd1', 'usun pojedynczy wpis'],
    ['CLEAR', 'oznacz wszystkie ubite stwory jako zywe'],
  ] as const;
  const commandWidth = Math.max(...rows.map(([command]) => command.length));
  const lineWidth = Math.max(...rows.map(([command, description]) => commandWidth + 2 + description.length));

  const printBorder = (text: string) => {
    const buffer = new api.AnsiAwareBuffer(text);
    buffer.color([0, text.length], borderColor);
    api.output.print(buffer);
  };

  printBorder('\u2500'.repeat(lineWidth));
  printBorder(' POKONIUCHY');
  printBorder('\u2500'.repeat(lineWidth));
  for (const [command, description] of rows) {
    const line = `${command.padEnd(commandWidth)}  ${description}`;
    const buffer = new api.AnsiAwareBuffer(line);
    buffer.color([0, command.length], commandColor);
    api.output.print(buffer);
  }
  printBorder('\u2500'.repeat(lineWidth));

  const shareLine = new api.AnsiAwareBuffer('Nie bądź sknerą, podziel się znaleziskami! ');
  shareLine.append('[Podziel się znaleziskami]', {
    ...commandColor,
    underline: true,
    hyperlink: {
      title: 'Wyślij zapisane znaleziska z bieżącej apokalipsy',
      onClick: share,
    },
  });
  api.output.print(shareLine);
}

function printReportMenu(api: PluginApi): void {
  const labelColor = api.colors.fromHex('#929292');
  const bugColor = api.colors.fromHex('#d06b64');
  const ideaColor = api.colors.fromHex('#6f9f72');
  const issuesColor = api.colors.fromHex('#607d9b');
  const buffer = new api.AnsiAwareBuffer('[poko] Zgloszenie: ', labelColor);

  const appendLink = (label: string, url: string, color: ReturnType<PluginApi['colors']['fromHex']>) => {
    buffer.append(label, {
      ...color,
      underline: true,
      hyperlink: {
        title: url,
        onClick: () => {
          try {
            window.open(url, '_blank', 'noopener,noreferrer');
          } catch {
            api.output.print(`[poko] Otworz w przegladarce: ${url}`);
          }
        },
      },
    });
  };

  appendLink('[BLAD]', BUG_REPORT_URL, bugColor);
  buffer.append('  ', labelColor);
  appendLink('[POMYSL]', FEATURE_REQUEST_URL, ideaColor);
  buffer.append('  ', labelColor);
  appendLink('[ZGLOSZENIA]', ISSUES_URL, issuesColor);
  api.output.print(buffer);
}

function saveFinding(
  api: PluginApi,
  state: PokState,
  short: string,
  onSaved?: () => void,
  roomId?: number,
): void {
  const room = roomId === undefined ? api.map.getRoom() : api.map.getRoomById(roomId);
  if (!room) {
    api.output.print(roomId === undefined
      ? `[poko] Znaleziono: ${short}, ale mapa nie zna biezacej lokacji.`
      : `[poko] Mapa nie zna lokacji o ID ${roomId}.`);
    return;
  }

  const index = state.findings.findIndex(
    (finding) => finding.roomId === room.id && finding.short.toLowerCase() === short.toLowerCase(),
  );
  const worldRebirth = getWorldRebirthId() ?? undefined;
  if (index !== -1) {
    if (worldRebirth !== undefined && state.findings[index].worldRebirth !== worldRebirth) {
      const next = [...state.findings];
      next[index] = { ...next[index], worldRebirth };
      storage.set(POK_STORAGE_KEY, next);
      state.findings = next;
      onSaved?.();
    }
    return;
  }

  const finding: PokFinding = {
    roomId: room.id,
    short,
    areaId: room.area,
    areaName: getAreaName(api, room.area),
    worldRebirth,
  };
  const next = [...state.findings, finding];
  storage.set(POK_STORAGE_KEY, next);
  state.findings = next;
  onSaved?.();
  api.output.print(`[poko] #${state.findings.length}: ${short} (${room.id}, ${finding.areaName})`);
}

export function setupPok(api: PluginApi, triggerTag = POK_TAG): () => void {
  const state = createPokState();
  const mapPreview = createMapPreviewController(api, {
    durationMs: 3_000,
    missingRoomMessage: '[poko] Nie mozna uruchomic podgladu: mapa nie zna biezacej lokacji.',
  });
  let leadAndWalkTimer: ReturnType<typeof setTimeout> | null = null;
  let pendingLocalUpdate: PendingLocalUpdate | null = null;
  let localUpdateTimer: ReturnType<typeof setTimeout> | null = null;
  let worldRebirthCheckTimer: ReturnType<typeof setTimeout> | null = null;
  let viewMoveRefreshTimer: ReturnType<typeof setTimeout> | null = null;
  let knownWorldRebirth = loadKnownWorldRebirth();

  const preview: FindingHandler = (finding) => mapPreview.preview(finding.roomId);

  const leadAndWalk: FindingHandler = (finding) => {
    if (leadAndWalkTimer !== null) clearTimeout(leadAndWalkTimer);
    void api.command.send(`/prowadz ${finding.roomId}`);
    leadAndWalkTimer = setTimeout(() => {
      leadAndWalkTimer = null;
      runVid(api);
    }, 500);
  };

  let view: PokView | null = null;
  const listActions: ListActions = {
    preview,
    leadAndWalk,
    refresh: () => view?.refresh(),
  };
  const sharing = createPokSharing({
    api,
    state,
    storageKey: POK_STORAGE_KEY,
    getWorldRebirth: getWorldRebirthId,
    getAreaName: (areaId) => getAreaName(api, areaId),
    refresh: listActions.refresh,
  });
  view = createPokView({
    api,
    getRows: () => getOrderedFindings(api, state).map(({ finding, distance }) => ({
      finding,
      distance,
      current: distance === 0,
    })),
    setTarget: ({ finding }) => { void api.command.send(`/prowadz ${finding.roomId}`); },
    startWalking: ({ finding }) => leadAndWalk(finding),
    toggle: ({ finding }) => toggleSlain(api, state, finding, listActions, false),
    preview: ({ finding }) => preview(finding),
    remove: ({ finding }) => removeFinding(api, state, finding, listActions, false),
    reviveAll: () => clearSlainStatuses(api, state, listActions, false),
  });
  const menuEntry = api.ui.addPopupMenuEntry('Pokoniuchy', () => void view?.open());
  const refreshViewOnMove = () => {
    if (viewMoveRefreshTimer !== null) clearTimeout(viewMoveRefreshTimer);
    viewMoveRefreshTimer = setTimeout(() => {
      viewMoveRefreshTimer = null;
      view?.refresh();
    }, VIEW_MOVE_REFRESH_DEBOUNCE_MS);
  };
  api.events.on('mapMove', refreshViewOnMove);

  const clearPendingLocalUpdate = () => {
    pendingLocalUpdate = null;
    if (localUpdateTimer !== null) clearTimeout(localUpdateTimer);
    localUpdateTimer = null;
  };

  const checkWorldRebirth = () => {
    const timestamp = readWorldRebirth();
    if (timestamp === null || (knownWorldRebirth !== null && timestamp < knownWorldRebirth)) return;
    const worldRebirth = getWorldRebirthId(timestamp);
    if (worldRebirth === null) return;

    const reborn = knownWorldRebirth !== null && timestamp > knownWorldRebirth;
    const current = state.findings.filter((finding) => (
      finding.worldRebirth === undefined ? !reborn : finding.worldRebirth >= worldRebirth
    ));
    const removed = state.findings.length - current.length;
    try {
      if (removed > 0) storage.set(POK_STORAGE_KEY, current);
      if (timestamp !== knownWorldRebirth) storage.set(POK_WORLD_REBIRTH_STORAGE_KEY, timestamp);
      knownWorldRebirth = timestamp;
    } catch {
      api.output.print('[poko] Nie udało się zapisać zmiany apokalipsy.');
    }

    if (removed > 0) {
      clearPendingLocalUpdate();
      state.findings = current;
      view?.refresh();
      api.output.print(`[poko] Usunięto wpisy ze starszej apokalipsy: ${removed}.`);
    }
  };
  checkWorldRebirth();

  const applyPendingLocalUpdate = (description: string): boolean => {
    const pending = pendingLocalUpdate;
    if (!pending) return false;

    const currentRoomId = api.map.getRoom()?.id;
    const finding = state.findings[pending.findingIndex];
    if (currentRoomId !== pending.roomId || !finding || finding.roomId !== pending.roomId) {
      clearPendingLocalUpdate();
      api.output.print('[poko] Lokacja zmienila sie przed odczytaniem stwora.');
      return false;
    }

    clearPendingLocalUpdate();
    const previousShort = finding.short;
    const normalizedDescription = capitalizeFirst(description);
    const next = state.findings.map((candidate, index) => (
      index === pending.findingIndex
        ? { ...candidate, short: normalizedDescription, worldRebirth: getWorldRebirthId() ?? undefined }
        : candidate
    ));
    try {
      storage.set(POK_STORAGE_KEY, next);
      state.findings.splice(0, state.findings.length, ...next);
      view?.refresh();
      printList(api, state, listActions);
      api.output.print(`[poko] Wpis zostal nadpisany: ${previousShort} -> ${normalizedDescription}.`);
      return true;
    } catch {
      api.output.print('[poko] Nie udalo sie zapisac nowego opisu.');
      return false;
    }
  };

  const onParsedObjects = () => {
    const pending = pendingLocalUpdate;
    if (!pending) return;

    const currentRoomId = api.map.getRoom()?.id;
    const finding = state.findings[pending.findingIndex];
    if (currentRoomId !== pending.roomId || !finding || finding.roomId !== pending.roomId) {
      clearPendingLocalUpdate();
      api.output.print('[poko] Lokacja zmienila sie przed odczytaniem stwora.');
      return;
    }

    const descriptions = api.objects.getObjectsOnLocation()
      .filter((object) => object.__category === 'rest' || object.__category === 'rest-noncombat')
      .map((object) => object.desc?.trim())
      .filter((description): description is string => Boolean(description));
    const description = selectCreatureDescription(finding.short, descriptions);
    if (description) applyPendingLocalUpdate(description);
  };

  api.events.on('parsedObjects', onParsedObjects);

  registerTokenGate(
    api,
    ['umarl', 'umarla', 'umarlo'],
    DEATH_PATTERN,
    (line, matches) => {
      try {
        const roomId = api.map.getRoom()?.id;
        const short = matches[1];
        if (roomId === undefined || !short) return line;

        const index = state.findings.findIndex((finding) => (
          finding.roomId === roomId
          && finding.short.toLowerCase() === short.toLowerCase()
        ));
        if (index === -1 || state.findings[index].slain) return line;

        const next = state.findings.map((finding, findingIndex) => (
          findingIndex === index ? { ...finding, slain: true } : finding
        ));
        storage.set(POK_STORAGE_KEY, next);
        state.findings.splice(0, state.findings.length, ...next);
        view?.refresh();
        api.output.print(`[poko] Oznaczono jako zabitego: ${short} (${roomId}).`);
      } catch {
        api.output.print('[poko] Nie udalo sie zapisac statusu zabitego stwora.');
      }
      return line;
    },
    triggerTag,
  );

  registerTokenGate(
    api,
    'odrodzil',
    /Swiat odrodzil sie\s*:/,
    (line) => {
      try {
        if (worldRebirthCheckTimer !== null) clearTimeout(worldRebirthCheckTimer);
        worldRebirthCheckTimer = setTimeout(() => {
          worldRebirthCheckTimer = null;
          checkWorldRebirth();
        }, 0);
      } catch {
        // Rebirth detection must never interrupt processing the output batch.
      }
      return line;
    },
    triggerTag,
  );

  registerTokenGate(
    api,
    GATE_WORDS,
    SHORT_PATTERN,
    (line, _matches, _type, originalLine) => {
      // Trigger callbacks must never leak errors into the client's output batch.
      try {
        const text = originalLine ?? line.text;
        if (DEATH_PATTERN.test(text.trimEnd())) return line;
        SHORT_SCAN_PATTERN.lastIndex = 0;
        const foundShorts: string[] = [];
        let match: RegExpExecArray | null;
        while ((match = SHORT_SCAN_PATTERN.exec(text)) !== null) {
          if (IGNORED_VARIABLE_SHORTS.has(match[0].toLowerCase())) continue;
          foundShorts.push(canonicalizeShort(match[0]));
        }

        if (pendingLocalUpdate && foundShorts.length === 1) {
          applyPendingLocalUpdate(foundShorts[0]);
        }
        if (state.active) {
          for (const canonical of foundShorts) saveFinding(api, state, canonical, () => view?.refresh());
        }
      } catch {
        // Searching should never interrupt processing the remaining game output.
      }
      return line;
    },
    triggerTag,
  );

  api.aliases.register(/^poko\+$/i, () => {
    state.active = true;
    api.output.print(`[poko] Szukanie wlaczone. Zapisano dotad: ${state.findings.length}.`);
    return true;
  });

  api.aliases.register(/^poko-$/i, () => {
    state.active = false;
    api.output.print('[poko] Szukanie wylaczone.');
    return true;
  });

  api.aliases.register(/^(?:poko_lista|poko)$/i, () => {
    printList(api, state, listActions);
    return true;
  });

  api.aliases.register(/^pokow$/i, () => {
    void view?.open();
    return true;
  });

  api.aliases.register(/^poko_dodaj(?:\s+(.+))?$/i, (matches) => {
    const input = matches?.[1]?.trim() ?? '';
    const target = input.match(/^([+-]?\d+)(?:\s+(.+))?$/);
    const description = target ? (target[2] ?? '').replace(/_+/g, ' ').trim() : input;
    if (!description) {
      api.output.print('[poko] Uzycie: poko_dodaj <opis> lub poko_dodaj <ID> <opis>');
      return true;
    }

    const roomId = target ? Number(target[1]) : undefined;
    if (roomId !== undefined && (!Number.isSafeInteger(roomId) || roomId <= 0)) {
      api.output.print('[poko] ID lokacji musi byc dodatnia liczba calkowita.');
      return true;
    }

    const short = target && description === description.toUpperCase() ? description.toLowerCase() : description;
    saveFinding(api, state, short, () => view?.refresh(), roomId);
    return true;
  });

  api.aliases.register(/^poko_tu$/i, () => {
    const roomId = api.map.getRoom()?.id;
    if (roomId === undefined) {
      api.output.print('[poko] Mapa nie zna biezacej lokacji.');
      return true;
    }

    const matchingIndexes = state.findings
      .map((finding, index) => finding.roomId === roomId ? index : -1)
      .filter((index) => index !== -1);
    if (matchingIndexes.length === 0) {
      api.output.print('[poko] Brak zapisanego stwora na tej lokacji.');
      return true;
    }
    if (matchingIndexes.length > 1) {
      api.output.print('[poko] Na tej lokacji jest kilka zapisanych wpisow.');
      return true;
    }

    clearPendingLocalUpdate();
    pendingLocalUpdate = { roomId, findingIndex: matchingIndexes[0] };
    localUpdateTimer = setTimeout(() => {
      pendingLocalUpdate = null;
      localUpdateTimer = null;
      api.output.print('[poko] Nie otrzymano listy stworow po komendzie zerknij.');
    }, 5000);
    void api.command.send('zerknij');
    return true;
  });

  api.aliases.register(/^poko_reset$/i, () => {
    storage.remove(POK_STORAGE_KEY);
    state.findings.splice(0, state.findings.length);
    view?.refresh();
    api.output.print('[poko] Lista zostala wyzerowana.');
    return true;
  });

  api.aliases.register(/^poko_zglos$/i, () => {
    printReportMenu(api);
    return true;
  });

  api.aliases.register(/^poko_help$/i, () => {
    printHelp(api, () => void sharing.share());
    return true;
  });

  api.aliases.register(/^poko_pobierz$/i, () => {
    void sharing.openImport();
    return true;
  });

  api.aliases.register(/^poko_status$/i, () => {
    void sharing.checkStatus();
    return true;
  });

  return () => {
    sharing.stop();
    mapPreview.dispose();
    if (leadAndWalkTimer !== null) clearTimeout(leadAndWalkTimer);
    if (worldRebirthCheckTimer !== null) clearTimeout(worldRebirthCheckTimer);
    if (viewMoveRefreshTimer !== null) clearTimeout(viewMoveRefreshTimer);
    clearPendingLocalUpdate();
    api.events.off('parsedObjects', onParsedObjects);
    api.events.off('mapMove', refreshViewOnMove);
    menuEntry.remove();
    view?.stop();
    view = null;
  };
}
