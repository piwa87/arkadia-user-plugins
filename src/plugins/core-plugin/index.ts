import type { PluginApi, PluginInfo } from '@arkadia/plugin-types';
import {
  setupBramy,
  setupBrokilon,
  setupBronieAliases,
  setupBuklakAliases,
  setupColCialo,
  setupCiosyKolory,
  setupColEkwipunek,
  setupColEventy,
  setupColMovements,
  setupDebugAliases,
  createDobywanieState,
  setupDooAliases,
  setupEquipmentAliases,
  setupBattleAliases,
  setupBindAliases,
  createCombatState,
  setupGmcpCombat,
  setupHelpAliases,
  setupJensDobywanie,
  setupJensEmotes,
  setupJensMisc,
  setupJensOcenaSprzetu,
  setupPalenie,
  setupTorbaAliases,
  setupGertrudaEmotes,
  setupGertrudaDobywanie,
  setupGertrudaMoby,
  setupPlecakAliases,
  setupKaraksonDobywanie,
  setupSakwaAliases,
  onCharName,
  setupKarczmaAliases,
  setupKondycjeAliases,
  createKondycjeState,
  setupKondycjeTriggers,
  setupHpBar,
  createZmeczenieState,
  setupZmeczenieTriggers,
  setupLampAliases,
  setupLocationsAliases,
  setupKnowledgeReportData,
  setupNearestKnowledgeAlias,
  setupLocationCommands,
  setupLootAliases,
  setupLootShitAliases,
  setupMapAliases,
  setupMorze,
  setupPok,
  megaphone,
  setupMgfnAlias,
  setupMieszekAliases,
  setupMiscAliases,
  setupGhoule,
  setupMovementAliases,
  setupKeyboardBindings,
  teardownKeyboardBindings,
  setCenterCommand,
  setupOptionsAliases,
  setupPostAliases,
  setupPustyniaKierunki,
  setupGlassSounds,
  setupPingSounds,
  setupStatsAliases,
  setupStun,
  setupTeam,
  destroyTeam,
  setupTmpk,
  setupTravelAliases,
  setupDylizansy,
  setupTro,
  setupWsiadaczAliases,
  setupWycinanieAliases,
  setupEventTriggers,
  setupLocationTriggers,
  setupMiscTriggers,
  setupFooter,
  setupAtakPyk,
  setupAutoCover,
  setupAntyflood,
  setupAtakiTriggers,
  setupCombatAliases,
  setupKillAlias,
  setupKompas,
  setupPartyShieldAliases,
  setupPrzelamAliases,
  setupWalker,
  setupZiolaAliases,
  storage,
} from './modules';
import { setupGertrudaZiizc } from './gertruda/ziizc';
import { setupBd } from './walka/bd';
import { setupBossLoot } from './loot-boss';
import { TEMP_TRIGGER_TAG } from '../../lib/registerTempTrigger';

// Every trigger tag registered by core-plugin modules. The client's cleanup()
// auto-removes aliases/UI/hooks on unload but NOT triggers, so destroy() must
// removeByTag each of these or reloading the plugin duplicates every trigger.
// Completeness is enforced by test/plugins/core-plugin/destroy.test.ts.
const TRIGGER_TAGS = [
  'lootBoss',
  'antyflood',
  'autoCover',
  'bramy',
  'brokilon',
  'brokilonSearch',
  'ciosyKolory',
  'colCialo',
  'colEkwipunek',
  'colEventy',
  'colMovements',
  'col_ziola',
  'dylizansy',
  'eventTriggers',
  'gertrudaMoby',
  'gertrudaZiizc',
  'kol_druzyna',
  'mod_team',
  'mod_team:wylap',
  'glassSounds',
  'ghoule',
  'kondycje',
  'kompas',
  'pustyniaKierunki',
  'miscTriggers',
  'morze',
  'pokoniuchy',
  'pingSounds',
  'karczma',
  'pakujZiolaWoreczekGag',
  'stun',
  'tmpk',
  'zlecenia',
  'atakTriggers',
  'zmeczenie',
  // Armed-on-demand one-shot triggers that may be waiting for a match:
  'damaris',
  TEMP_TRIGGER_TAG,
  'na_statek_oneshot',
  'wsiadacz_statek',
  'wsiadacz_woz',
  'wsiadacz_woz_boarding',
  'wsiadacz_statek_ned',
  'wsiadacz_transport_arrival',
  'siad_oneshot',
  'wycinanie',
  'tro',
];

let cleanupBd: (() => void) | null = null;
let cleanupBossLoot: (() => void) | null = null;
let cleanupZiizc: (() => void) | null = null;
let cleanupCombat: (() => void) | null = null;
let cleanupBrokilon: (() => void) | null = null;
let cleanupPalenie: (() => void) | null = null;
let cleanupAtakPyk: (() => void) | null = null;
let cleanupAutoCover: (() => void) | null = null;
let cleanupAntyflood: (() => void) | null = null;
let cleanupGhoule: (() => void) | null = null;
let cleanupMorze: (() => void) | null = null;
let cleanupPok: (() => void) | null = null;
let cleanupTro: (() => void) | null = null;
let cleanupWalker: (() => void) | null = null;
let cleanupZiola: (() => void) | null = null;
let cleanupHpBar: (() => void) | null = null;
let cleanupCharName: (() => void) | null = null;
let cleanupTorba: (() => void) | null = null;
let cleanupPlecak: (() => void) | null = null;
let cleanupLocationTriggers: (() => void) | null = null;
let cleanupLocationCommands: (() => void) | null = null;
let cleanupDoo: (() => void) | null = null;
let cleanupKarczma: (() => void) | null = null;
let cleanupMiscAliases: (() => void) | null = null;
let cleanupAtakiTriggers: (() => void) | null = null;
let cleanupTriggerTags: (() => void) | null = null;
let cleanupTeam: (() => void) | null = null;
let cleanupBindAliases: (() => void) | null = null;
let cleanupKnowledgeReport: (() => void) | null = null;
let cleanupNearestKnowledgeAlias: (() => void) | null = null;

export async function init(api: PluginApi): Promise<PluginInfo> {
  const ORDINALS = ['', '2. ', '3. ', '4. '];
  const targets = storage.get<string[]>('targets') ?? ['INIT', 'cel2', 'cel3', 'cel4'];

  const { update: updateFooter } = setupFooter(api, targets);

  const combatState = createCombatState();
  const dobywanieState = createDobywanieState();
  const kondycjeState = createKondycjeState();
  const zmeczenieState = createZmeczenieState();

  cleanupAtakPyk = setupAtakPyk(api);
  cleanupAutoCover = setupAutoCover(api);
  cleanupAntyflood = setupAntyflood(api);
  cleanupGhoule = setupGhoule(api);
  cleanupAtakiTriggers = setupAtakiTriggers(api, kondycjeState);
  setupBattleAliases(api);
  cleanupBindAliases = setupBindAliases(api);
  setupBramy(api);
  cleanupBrokilon = setupBrokilon(api);
  setupBronieAliases(api);
  setupBuklakAliases(api);
  setupCiosyKolory(api);
  setupColCialo(api);
  setupColEkwipunek(api);
  setupColEventy(api);
  setupColMovements(api);
  setupCombatAliases(api, targets, ORDINALS, updateFooter);
  setupDebugAliases(api);
  // Weapon-drawing (dobywanie) aliases are character-specific and registered in
  // onCharName below; the kill alias only needs the shared drawn/drawCurrent state.
  setupKillAlias(api, targets, dobywanieState);
  setupKompas(api);
  setupPustyniaKierunki(api);
  setupPrzelamAliases(api);
  cleanupDoo = setupDooAliases(api);
  setupEquipmentAliases(api);
  setupGlassSounds(api);
  setupHelpAliases(api);
  const karczma = setupKarczmaAliases(api);
  cleanupKarczma = karczma.cleanup;
  setupEventTriggers(api, karczma.onEatingLimit);
  setupKeyboardBindings(api);
  setCenterCommand('c1');
  setupKondycjeAliases(api, kondycjeState);
  setupKondycjeTriggers(api, kondycjeState);
  cleanupHpBar = setupHpBar(api);
  cleanupMorze = setupMorze(api);
  cleanupPok = setupPok(api);
  cleanupTro = setupTro(api);
  setupLampAliases(api);
  cleanupLocationTriggers = setupLocationTriggers(api);
  cleanupLocationCommands = setupLocationCommands(api);
  setupLocationsAliases(api);
  cleanupKnowledgeReport = await setupKnowledgeReportData(api);
  cleanupNearestKnowledgeAlias = setupNearestKnowledgeAlias(api);
  setupLootAliases(api);
  cleanupBossLoot = setupBossLoot(api);
  cleanupBd = setupBd(api);
  setupLootShitAliases(api);
  setupMapAliases(api);
  setupMgfnAlias(api);
  setupMieszekAliases(api);
  cleanupMiscAliases = setupMiscAliases(api);
  setupMiscTriggers(api);
  setupMovementAliases(api);
  setupOptionsAliases(api);
  setupPartyShieldAliases(api);
  setupPingSounds(api);
  setupPostAliases(api);
  setupStatsAliases(api);
  setupStun(api);
  setupTeam(api); // mod_team: declensions, shield/attack banners, leadership, wylap
  setupTmpk(api);
  setupTravelAliases(api);
  setupDylizansy(api);
  cleanupWalker = setupWalker(api);
  setupWsiadaczAliases(api);
  setupWycinanieAliases(api);
  cleanupZiola = setupZiolaAliases(api);
  setupZmeczenieTriggers(api, zmeczenieState);
  cleanupCombat = setupGmcpCombat(api, combatState, () => megaphone(api, 'ciemno'));
  cleanupTeam = () => destroyTeam(api);
  cleanupTriggerTags = () => {
    for (const tag of TRIGGER_TAGS) api.triggers.removeByTag(tag);
  };

  // Character-specific aliases — registered once the char name is known via GMCP.
  cleanupCharName = onCharName(api, (name) => {
    if (name === 'jens') {
      setupJensEmotes(api);
      setupJensDobywanie(api, dobywanieState);
      setupJensMisc(api);
      setupJensOcenaSprzetu(api);
      cleanupPalenie = setupPalenie(api);
      cleanupTorba = setupTorbaAliases(api);
    } else if (name === 'gertruda') {
      setupGertrudaEmotes(api);
      setupGertrudaDobywanie(api, dobywanieState);
      setupGertrudaMoby(api);
      cleanupZiizc = setupGertrudaZiizc(api);
      cleanupPlecak = setupPlecakAliases(api);
    } else if (name === 'karakson') {
      setupKaraksonDobywanie(api, dobywanieState);
      cleanupPlecak = setupSakwaAliases(api);
    }
    api.output.print(`[Core Plugin] character: ${name}`);
  });

  const info: PluginInfo = {
    name: 'Core Plugin',
    version: '0.3.1',
    author: 'vonhookin',
    description: 'Wszystko wazne, yo!',
  };
  api.output.print(`[${info.name} v${info.version}] loaded`);
  return info;
}

export async function destroy(): Promise<void> {
  cleanupBd?.();
  cleanupBd = null;
  cleanupBossLoot?.();
  cleanupBossLoot = null;
  cleanupZiizc?.();
  cleanupZiizc = null;
  cleanupBindAliases?.();
  cleanupBindAliases = null;
  cleanupCombat?.();
  cleanupCombat = null;
  cleanupBrokilon?.();
  cleanupBrokilon = null;
  cleanupPalenie?.();
  cleanupPalenie = null;
  cleanupAtakPyk?.();
  cleanupAtakPyk = null;
  cleanupAutoCover?.();
  cleanupAutoCover = null;
  cleanupAntyflood?.();
  cleanupAntyflood = null;
  cleanupGhoule?.();
  cleanupGhoule = null;
  cleanupMorze?.();
  cleanupMorze = null;
  cleanupPok?.();
  cleanupPok = null;
  cleanupTro?.();
  cleanupTro = null;
  cleanupWalker?.();
  cleanupWalker = null;
  cleanupZiola?.();
  cleanupZiola = null;
  cleanupHpBar?.();
  cleanupHpBar = null;
  cleanupCharName?.();
  cleanupCharName = null;
  cleanupTorba?.();
  cleanupTorba = null;
  cleanupPlecak?.();
  cleanupPlecak = null;
  cleanupLocationTriggers?.();
  cleanupLocationTriggers = null;
  cleanupLocationCommands?.();
  cleanupLocationCommands = null;
  cleanupKnowledgeReport?.();
  cleanupKnowledgeReport = null;
  cleanupNearestKnowledgeAlias?.();
  cleanupNearestKnowledgeAlias = null;
  cleanupDoo?.();
  cleanupDoo = null;
  cleanupKarczma?.();
  cleanupKarczma = null;
  cleanupMiscAliases?.();
  cleanupMiscAliases = null;
  cleanupAtakiTriggers?.();
  cleanupAtakiTriggers = null;
  cleanupTeam?.(); // detaches teamChange, clears the wylap capture and the bind
  cleanupTeam = null;
  cleanupTriggerTags?.();
  cleanupTriggerTags = null;
  teardownKeyboardBindings();
}
