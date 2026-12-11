import type { PluginApi } from '@arkadia/plugin-types';
import { HP_STATES } from './kondycje_triggers';

export function setupKondycjeAliases(api: PluginApi): void {
  // k — show condition of all characters + fatigue
  api.aliases.register(/^k$/, () => {
    api.command.send('kondycja wszystkich');
    api.command.send('zmeczenie');
    return true;
  });

  // kon — test all 7 HP states for a male and female character via /fake
  api.aliases.register(/^kon\!$/, () => {
    const states = HP_STATES;
    const maleSuffix = ['y', 'y', '', 'y', 'y', '', ''];
    const femaleSuffix = ['a', 'a', '', 'a', 'a', '', ''];

    api.command.send('');
    api.command.send(`/fake Jestes w swietnej kondycji.`);

    for (let i = 0; i < states.length; i++) {
      api.command.send(`/fake Bohater jest ${states[i]}${maleSuffix[i]}.`);
    }
    api.command.send('');
    for (let i = 0; i < states.length; i++) {
      api.command.send(`/fake Bohaterka jest ${states[i]}${femaleSuffix[i]}.`);
    }
    return true;
  });
}
