import type { PluginApi } from '@arkadia/plugin-types';

/**
 * Commands automatically assigned to the functional bind in particular rooms.
 * Add future room-specific binds here.
 */
const LOCATION_BINDS: ReadonlyMap<number, string> = new Map([
  [20892, 'napwsz'],
]);
const BAKERY_BIND = 'piek!';
const BAKERY_SHORT_DESCRIPTION = /^(?:Piekarnia|W piekarni)(?:\s+[^.\r\n]+)?\.$/i;

export function setBind(api: PluginApi, command: string, options?: { once?: boolean; label?: string }): void {
  const once = options?.once ?? false;
  api.bind.set(command, undefined, once || undefined);

  if (once) {
    const buffer = new api.AnsiAwareBuffer();
    buffer.append('one time bind', api.colors.fromHex('#ff7675'));
    api.output.print(buffer);
  }
}

export function setupBindAliases(api: PluginApi): () => void {
  // f+ <command>   — persistent bind
  // f+! <command>  — one-shot bind (clears after use)
  // Use | as separator for multi-commands (e.g. f+ cmd1|cmd2|cmd3)
  api.aliases.register(/^f\+(!?)\s+(.+)$/i, (matches) => {
    const once = matches?.[1] === '!';
    let command = matches?.[2]?.trim();

    if (!command) {
      api.output.print('Usage: f+ <command>  |  f+! <command> (one-shot)');
      return true;
    }

    // Replace | separator with ; for multi-commands
    command = command.replace(/\|/g, ';');

    setBind(api, command, { once });
    return true;
  });

  api.aliases.register(/^f$/i, () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (api.events.emit as any)('executeFunctionalBind');
    return true;
  });

  api.aliases.register(/^f-$/i, () => {
    api.bind.clear();
    api.output.print('Bind cleared');
    return true;
  });

  // Location-specific binds are deliberately cleared on leaving the room, so
  // their action cannot accidentally be used somewhere else while travelling.
  let locationBind: string | undefined;
  const clearLocationBind = () => {
    if (locationBind && api.bind.get() === locationBind) api.bind.clear();
    locationBind = undefined;
  };
  const syncLocationBind = () => {
    const room = api.map.getRoom();
    const command = room && LOCATION_BINDS.get(room.id);

    if (command) {
      api.bind.set(command);
      locationBind = command;
    } else if (locationBind !== BAKERY_BIND) {
      clearLocationBind();
    }
  };
  const onRoomShort = (description: { text: string }) => {
    if (BAKERY_SHORT_DESCRIPTION.test(description.text.trim())) {
      if (api.bind.get() === BAKERY_BIND) return;
      api.bind.set(BAKERY_BIND);
      locationBind = BAKERY_BIND;
    } else if (locationBind === BAKERY_BIND) {
      clearLocationBind();
    }
  };

  api.events.on('mapMove', syncLocationBind);
  api.events.on('gmcp_msg.room.short', onRoomShort);
  api.events.on('client.disconnect', clearLocationBind);
  syncLocationBind();

  return () => {
    api.events.off('mapMove', syncLocationBind);
    api.events.off('gmcp_msg.room.short', onRoomShort);
    api.events.off('client.disconnect', clearLocationBind);
    clearLocationBind();
  };
}
