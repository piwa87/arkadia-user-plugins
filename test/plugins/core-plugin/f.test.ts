import { describe, expect, it } from 'vitest';
import { setupBindAliases } from '../../../src/plugins/core-plugin/f';
import { createMockApi, createMockLine } from '../../helpers/mockApi';

describe('location-specific functional binds', () => {
  it('sets napwsz in room 20892 and clears it after leaving', () => {
    const room = { id: 20892 };
    const mock = createMockApi({ room });
    const cleanup = setupBindAliases(mock.api);

    expect(mock.api.bind.set).toHaveBeenCalledWith('napwsz');

    room.id = 20889;
    mock.api.events.emit('mapMove');
    expect(mock.api.bind.clear).toHaveBeenCalledTimes(1);

    cleanup();
    expect(mock.api.events.off).toHaveBeenCalledWith('mapMove', expect.any(Function));
  });

  it.each([
    'Piekarnia.',
    'Piekarnia w Ebino.',
    'Piekarnia w Nuln.',
    'W piekarni.',
    'W piekarni w Nuln.',
  ])('binds piek! for the short description %s', (title) => {
    const { api } = createMockApi();
    setupBindAliases(api);

    api.events.emit('gmcp_msg.comm', createMockLine(title));
    expect(api.bind.set).not.toHaveBeenCalled();

    api.events.emit('gmcp_msg.room.short', createMockLine(title));
    expect(api.bind.set).toHaveBeenCalledExactlyOnceWith('piek!');
    expect(api.command.send).not.toHaveBeenCalled();

    api.events.emit('gmcp_msg.room.short', createMockLine('Ulica w Ebino.'));
    expect(api.bind.clear).toHaveBeenCalledTimes(1);
  });

  it('keeps the bakery bind through the map update and preserves a replacement bind on exit', () => {
    const room = { id: 20892 };
    const { api } = createMockApi({ room });
    const cleanup = setupBindAliases(api);

    api.events.emit('gmcp_msg.room.short', createMockLine('Piekarnia w Ebino.'));
    room.id = 20889;
    api.events.emit('mapMove');
    expect(api.bind.get()).toBe('piek!');

    api.bind.set('inny bind');
    api.events.emit('gmcp_msg.room.short', createMockLine('Przed piekarnia.'));
    cleanup();
    expect(api.bind.get()).toBe('inny bind');
    expect(api.bind.clear).not.toHaveBeenCalled();
  });
});
