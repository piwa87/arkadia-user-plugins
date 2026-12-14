export const POK_CLOUD_PATH = '/api/pokoniuchy';
export const POK_STATUS_PATH = `${POK_CLOUD_PATH}/status`;
export const POK_IMPORT_KEY_HEADER = 'X-Poko-Key';
export const POK_CLIENT_HEADER = 'X-Poko-Client';
export const POK_MAX_SHARED_FINDINGS = 2_000;

export const POK_SHORTS = [
  'Dluga grozna bestia',
  'Galezowaty pokoniunkcyjny klabart',
  'Omszala jadowita kergulena',
  'Pokoniunkcyjny glazowy stwor',
  'Potezna skrzydlata bestia',
  'Rdzawofutra masywna mantikora',
  'Wezowaty grozny stwor',
] as const;

export const VARIABLE_CREATURE_NOUNS = ['endriaga', 'harpia', 'oszluzg', 'smok', 'widlogon', 'wipper', 'wiwerna'] as const;
export const IGNORED_VARIABLE_SHORTS = new Set(['kolczasta mloda wiwerna']);
export const VARIABLE_SHORT_SOURCE = `[A-Za-z]+ [A-Za-z]+ (?:${VARIABLE_CREATURE_NOUNS.join('|')})`;
const variableShort = new RegExp(`^${VARIABLE_SHORT_SOURCE}$`, 'i');
const fixedShorts = new Set<string>(POK_SHORTS.map((short) => short.toLowerCase()));

export interface SharedPokFinding {
  roomId: number;
  short: string;
}

export interface SharedPokList {
  worldRebirth: number;
  findings: SharedPokFinding[];
}

export interface SharedPokStatus {
  worldRebirth: number;
  hasOtherUploads: boolean;
  hasUnattributedUploads: boolean;
}

export function isWorldRebirthId(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
}

export function pokCreatureId(short: string): string | null {
  const normalized = short.toLowerCase();
  if (fixedShorts.has(normalized)) return normalized;
  if (normalized.length > 80 || IGNORED_VARIABLE_SHORTS.has(normalized) || !variableShort.test(normalized)) return null;
  return normalized.slice(normalized.lastIndexOf(' ') + 1);
}

export function isSharedPokFinding(value: unknown): value is SharedPokFinding {
  if (!value || typeof value !== 'object') return false;
  const { roomId, short } = value as Partial<SharedPokFinding>;
  return typeof roomId === 'number' && Number.isSafeInteger(roomId) && roomId > 0
    && typeof short === 'string' && pokCreatureId(short) !== null;
}
