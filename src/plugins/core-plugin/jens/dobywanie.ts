import type { PluginApi } from '@arkadia/plugin-types';
import { storage } from '../../../lib/storage';
import { registerTextAlias } from '../../../lib/registerTextAlias';
import type { DobywanieState } from '../dobywanie/state';

const LOADOUT_KEY = 'jens_dob_loadout';
type Loadout = 'miecz' | 'miecz_tarcza';

export function setupJensDobywanie(api: PluginApi, state: DobywanieState): void {
  let loadout = storage.get<Loadout>(LOADOUT_KEY) ?? 'miecz';
  let armorWorn = true;

  const drawSword = (): void => {
    state.drawn = true;
    api.command.send('gzdobadz demonstracyjnie');
    api.command.send('dobadz miecza');
  };

  const drawCurrent = (): void => {
    if (loadout === 'miecz_tarcza') {
      api.command.send('wyj tarcze');
      api.command.send('zaloz tarcze');
    }
    drawSword();
  };

  // Let the shared `c` kill aliases auto-draw the selected loadout.
  state.drawCurrent = drawCurrent;

  // dob / db — draw the selected loadout
  api.aliases.register(/^(?:dob|db)$/, () => {
    drawCurrent();
    return true;
  });

  // dobm — draw the sword without equipping the shield
  api.aliases.register(/^dobm$/, () => {
    drawSword();
    return true;
  });

  // dob1 / dob2 — select the loadout used by dob and db
  api.aliases.register(/^dob1$/, () => {
    loadout = 'miecz';
    storage.set(LOADOUT_KEY, loadout);
    api.output.print('--> Miecz dwureczny');
    return true;
  });

  api.aliases.register(/^dob2$/, () => {
    loadout = 'miecz_tarcza';
    storage.set(LOADOUT_KEY, loadout);
    api.output.print('--> Miecz + tarcza');
    return true;
  });

  // opu — sling the two-handed sword across the back and wrap in cloak
  api.aliases.register(/^opu$/, () => {
    state.drawn = false;
    api.command.send('gzprzewies miecz');
    api.command.send('otu');
    return true;
  });

  // dobs — draw dagger from ornate scabbard
  registerTextAlias(api, /^dobs$/, 'podobadz sztyletu z wyszukanej pochwy');

  // opus — sheathe dagger into ornate scabbard
  registerTextAlias(api, /^opus$/, 'powsun sztylet do wyszukanej pochwy');

  // dobny — discard broken weapons and draw the selected loadout
  api.aliases.register(/^dobny$/, () => {
    api.command.send('odloz zlamane bronie');
    drawCurrent();
    return true;
  });

  // skift — swap shield: take spare from bag, drop worn one into bag, wear spare
  api.aliases.register(/^skift$/, () => {
    api.command.send('ot');
    api.command.send('wyj tarcze');
    api.command.send('zdejmij tarcze');
    api.command.send('wlz ja');
    api.command.send('zaloz tarcze');
    api.command.send('zt');
    return true;
  });

  // nytarcz — drop damaged shield, equip fresh one from bag
  api.aliases.register(/^nytarcz$/, () => {
    api.command.send('odloz zniszczona tarcze');
    api.command.send('ot');
    api.command.send('wyj tarcze');
    api.command.send('zaloz tarcze');
    return true;
  });

  // zb! — toggle armor set on/off
  api.aliases.register(/^zb!$/, () => {
    if (!armorWorn) {
      api.command.send('wlz kapelusz');
      api.command.send('wyj wszystkie zbroje');
      api.command.send('zaloz je');
      armorWorn = true;
    } else {
      api.command.send('wlz wszystkie zbroje');
      api.command.send('wyj kapelusz');
      api.command.send('zaloz kapelusz');
      api.command.send('przekrzyw kapelusz nonszalancko');
      armorWorn = false;
    }
    return true;
  });
}
