import type { PluginApi } from '@arkadia/plugin-types';
import { getCharName } from '../../lib/getCharName';
import { registerTokenGate } from '../../lib/registerTokenGate';
import { withDelay } from '../../lib/withDelay';

const TAG = 'karczma';
const TAG_SIAD = 'siad_oneshot';

const PREPOSITION = /^(przy|na|za|w|przed|po|obok|pod|kolo|wokol|miedzy|nad)\b/i;

/**
 * Trigger the "Gdzie chcesz usiasc?" prompt and pick a random available spot.
 * Shared between `siad` and `karcz` aliases.
 */
function triggerSiadPrompt(api: PluginApi): void {
  api.triggers.removeByTag(TAG_SIAD);
  api.triggers.registerOneTime(
    /Gdzie chcesz usiasc\?/,
    (line) => {
      const text = line.text;
      const qIdx = text.indexOf('?');
      if (qIdx === -1) return line;

      const optionsPart = text
        .slice(qIdx + 1)
        .replace(/\?$/, '')
        .trim();
      const options = optionsPart
        .split(/,\s*|\s+czy\s+/)
        .map((s) => s.trim().toLowerCase())
        .filter((s) => PREPOSITION.test(s));

      if (options.length === 0) return line;

      const chosen = options[Math.floor(Math.random() * options.length)];
      withDelay(400, 1200, () => api.command.send(`usiadz ${chosen}`, false));
      return line;
    },
    TAG_SIAD,
  );

  api.command.send('usiadz');
}

export function setupKarczmaAliases(api: PluginApi): {
  onEatingLimit: () => void;
  cleanup: () => void;
} {
  let seated = false;
  let waitingForEatingLimit = false;
  let mealBind: string | null = null;

  registerTokenGate(api, 'siadasz', /^Siadasz\b/, (line) => {
    seated = true;
    return line;
  }, TAG);
  registerTokenGate(api, 'wstajesz', /^Wstajesz\b/, (line) => {
    seated = false;
    return line;
  }, TAG);

  const resetVisit = () => {
    seated = false;
    waitingForEatingLimit = false;
  };
  const clearMealBind = () => {
    if (mealBind !== null && api.bind.get() === mealBind) api.bind.clear();
    mealBind = null;
  };
  const onDisconnect = () => {
    resetVisit();
    clearMealBind();
  };
  api.events.on('mapMove', resetVisit);
  api.events.on('client.disconnect', onDisconnect);

  // ── Siad ────────────────────────────────────────────────────────────────────
  // `siad` sits down, picking a random spot from the game's "Gdzie chcesz
  // usiasc?" prompt (one-shot trigger), then sends `usiadz <spot>` after a
  // short randomized delay.

  api.aliases.register(/^siad$/i, () => {
    triggerSiadPrompt(api);
    return true;
  });

  // ── Karcz ───────────────────────────────────────────────────────────────────
  // `karcz` — sit, look around, sit at a random spot, open the menu.
  api.aliases.register(/^karcz$/i, () => {
    clearMealBind();
    waitingForEatingLimit = true;
    api.command.send('usiadz');
    api.command.send('rozejrzyj sie z namyslem');
    withDelay(367, 867, () => {
      triggerSiadPrompt(api);
      api.command.send(getCharName(api) === 'jens' ? 'smmenu' : 'on menu');
      api.command.send('otm');
    });
    return true;
  });

  return {
    onEatingLimit: () => {
      if (!waitingForEatingLimit) return;
      waitingForEatingLimit = false;
      mealBind = seated ? 'wstan;ztm' : 'ztm';
      api.bind.set(mealBind, () => {
        mealBind = null;
        if (seated) api.command.send('wstan');
        api.command.send('ztm');
      }, true);
    },
    cleanup: () => {
      api.events.off('mapMove', resetVisit);
      api.events.off('client.disconnect', onDisconnect);
      onDisconnect();
    },
  };
}
