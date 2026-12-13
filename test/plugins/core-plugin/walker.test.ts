import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  WALKER_ROUTE_ARRIVED_EVENT,
  WALKER_ROUTE_START_EVENT,
  setupWalker,
} from '../../../src/plugins/core-plugin/movement/walker';
import { createMockApi, MockAnsiAwareBuffer } from '../../helpers/mockApi';
import { notify } from '../../../src/lib/notifications';

vi.mock('../../../src/lib/notifications', () => ({ notify: vi.fn(), requestPermission: vi.fn() }));

function printedText(mock: ReturnType<typeof createMockApi>): string[] {
  return (vi.mocked(mock.api.output.print).mock.calls as unknown[][]).map(([line]) =>
    line instanceof MockAnsiAwareBuffer ? line.text : String(line),
  );
}

function stubLocalStorage(initial: Record<string, string>) {
  const values = new Map(Object.entries(initial));
  const localStorage = {
    getItem: vi.fn((key: string) => values.get(key) ?? null),
    setItem: vi.fn((key: string, value: string) => values.set(key, value)),
    removeItem: vi.fn((key: string) => values.delete(key)),
  };
  vi.stubGlobal('localStorage', localStorage);
  return { values, localStorage };
}

describe('client walker shortcuts', () => {
  afterEach(() => {
    vi.clearAllMocks();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('routes a saved wk shortcut through the built-in walker while in Ziemie Czaszki', () => {
    const room1 = { id: 1, area: 12, name: 'start', x: 0, y: 0, z: 0, exits: { east: 22759 } } as any;
    stubLocalStorage({
      shortcuts: JSON.stringify([{ key: 'home', id: 22759, label: 'Pokoik w Kle' }]),
    });

    const mock = createMockApi({ room: room1 });
    mock.api.map.getAreas = vi.fn(() => [{ areaId: 12, areaName: 'Ziemie Czaszki', rooms: [] }]) as any;
    mock.api.gmcp.get = vi.fn(() => ({ char: { info: { name: 'Jens' } } }));

    const cleanup = setupWalker(mock.api);
    expect(mock.commandHooks[0].callback('wk home')).toBeNull();
    expect(vi.mocked(mock.api.command.send).mock.calls.map(([command]) => command)).toEqual([
      '/walk 1',
      '/prowadz 22759',
      '/idz 22759 2',
    ]);
    cleanup();
  });

  it.each(['Ziemie Czaszki', 'Pustkowia - okolice', 'Pustkowia Chaosu'])(
    'confirms arrival without a notification for a walk-mode trip in %s',
    async (areaName) => {
      vi.useFakeTimers();
      let currentRoomId = 1;
      const mock = createMockApi();
      mock.api.map.getRoom = vi.fn(() => ({ id: currentRoomId, area: 12 })) as any;
      mock.api.map.getAreas = vi.fn(() => [{ areaId: 12, areaName, rooms: [] }]) as any;
      const cleanup = setupWalker(mock.api);

      (mock.api.events as any).emit(WALKER_ROUTE_START_EVENT, { roomId: 22759 });
      expect(vi.mocked(mock.api.command.send).mock.calls.map(([command]) => command)).toEqual([
        '/walk 1', '/prowadz 22759', '/idz 22759 0.5',
      ]);
      (mock.api.events as any).emit('walker.update', { active: true, paused: false, path: [], currentIndex: 0, target: 22759, delay: 0.5 });
      currentRoomId = 22759;
      (mock.api.events as any).emit('walker.update', { active: false, paused: false, path: [], currentIndex: 0, target: null, delay: 0.5 });
      expect(mock.api.events.emit).not.toHaveBeenCalledWith(WALKER_ROUTE_ARRIVED_EVENT, expect.anything());
      await vi.advanceTimersByTimeAsync(400);
      expect(mock.api.events.emit).toHaveBeenCalledWith(WALKER_ROUTE_ARRIVED_EVENT, { roomId: 22759 });
      expect(mock.api.command.send).toHaveBeenLastCalledWith('/walk 0');
      expect(notify).not.toHaveBeenCalled();
      cleanup();
    },
  );

  it('sets a troll target without starting either walker when its ID is clicked', () => {
    const mock = createMockApi({ room: { id: 1, area: 12 } });
    const cleanup = setupWalker(mock.api);

    (mock.api.events as any).emit(WALKER_ROUTE_START_EVENT, { roomId: 22759, automatic: false });
    expect(mock.api.command.send).toHaveBeenCalledExactlyOnceWith('/prowadz 22759');
    expect(mock.aliases.some(({ pattern }) => ['/zcwalk 22759', 'step!', 'step!!', '/zcstop'].some((command) => pattern.test(command)))).toBe(false);
    cleanup();
  });

  it('restarts an unfinished route from the actual room and reports arrival only at the target', async () => {
    vi.useFakeTimers();
    let currentRoomId = 1;
    const mock = createMockApi();
    mock.api.map.getRoom = vi.fn(() => ({ id: currentRoomId, area: 12 })) as any;
    mock.api.map.getAreas = vi.fn(() => [{ areaId: 12, areaName: 'Ziemie Czaszki', rooms: [] }]) as any;
    mock.api.map.findPath = vi.fn((from, to) => [from, to]);
    const cleanup = setupWalker(mock.api);
    const update = (active: boolean) => (mock.api.events as any).emit('walker.update', {
      active, paused: false, path: [], currentIndex: 0, target: active ? 99 : null, delay: 0.5,
    });

    (mock.api.events as any).emit(WALKER_ROUTE_START_EVENT, { roomId: 99 });
    update(true);
    currentRoomId = 95;
    update(false);
    await vi.advanceTimersByTimeAsync(400);
    expect(mock.api.command.send).toHaveBeenCalledWith('/idz 99 0.5');
    expect(vi.mocked(mock.api.command.send).mock.calls.map(([command]) => command)).toEqual([
      '/walk 1', '/prowadz 99', '/idz 99 0.5', '/idz 99 0.5',
    ]);
    expect(mock.api.events.emit).not.toHaveBeenCalledWith(WALKER_ROUTE_ARRIVED_EVENT, expect.anything());

    update(true);
    currentRoomId = 99;
    update(false);
    await vi.advanceTimersByTimeAsync(400);
    expect(mock.api.events.emit).toHaveBeenCalledWith(WALKER_ROUTE_ARRIVED_EVENT, { roomId: 99 });
    expect(mock.api.command.send).toHaveBeenLastCalledWith('/walk 0');
    cleanup();
  });

  it('uses GMCP position when the map cursor optimistically reached the target', async () => {
    vi.useFakeTimers();
    let currentRoomId = 1;
    const mock = createMockApi();
    const rooms = [
      { id: 1, x: 1, y: 1, name: 'start', hash: '1:1:0:start', area: 12 },
      { id: 95, x: 50, y: 50, name: 'middle', hash: '5:5:0:middle', area: 12 },
      { id: 99, x: 9, y: 9, name: 'target', hash: '9:9:0:target', area: 12 },
    ];
    mock.api.map.getRoom = vi.fn(() => rooms.find(({ id }) => id === currentRoomId)) as any;
    mock.api.map.getAreas = vi.fn(() => [{ areaId: 12, areaName: 'Ziemie Czaszki', rooms }]) as any;
    mock.api.map.setLocation = vi.fn((id) => { currentRoomId = id; });
    mock.api.map.findPath = vi.fn((from, to) => [from, to]);
    mock.api.gmcp.get = vi.fn(() => ({ room: { info: { map: { x: 5, y: 5, name: 'middle' } } } }));
    const cleanup = setupWalker(mock.api);

    (mock.api.events as any).emit(WALKER_ROUTE_START_EVENT, { roomId: 99 });
    // The client can move the map cursor ahead of the server response.
    currentRoomId = 99;
    (mock.api.events as any).emit('walker.update', { active: true, paused: false, path: [], currentIndex: 0, target: 99, delay: 0.5 });
    (mock.api.events as any).emit('walker.update', { active: false, paused: false, path: [], currentIndex: 0, target: null, delay: 0.5 });
    await vi.advanceTimersByTimeAsync(400);

    expect(notify).not.toHaveBeenCalled();
    expect(mock.api.map.setLocation).toHaveBeenCalledWith(95);
    expect(mock.api.command.send).toHaveBeenCalledWith('/idz 99 0.5');
    expect(mock.api.events.emit).not.toHaveBeenCalledWith(WALKER_ROUTE_ARRIVED_EVENT, expect.anything());
    cleanup();
  });

  it('confirms arrival using the GMCP hash even when map drawing coordinates differ', async () => {
    vi.useFakeTimers();
    let currentRoomId = 1;
    const mock = createMockApi();
    const rooms = [
      { id: 1, x: 0, y: 0, name: 'start', hash: '0:0:0:start', area: 7 },
      { id: 927, x: 100, y: 200, name: 'Przystan rzeczna.', hash: '5:6:0:Przystan rzeczna', area: 7 },
    ];
    mock.api.map.getRoom = vi.fn(() => rooms.find(({ id }) => id === currentRoomId)) as any;
    mock.api.map.getAreas = vi.fn(() => [{ areaId: 7, areaName: 'Kaedwen', rooms }]) as any;
    mock.api.gmcp.get = vi.fn(() => ({ room: { info: { map: { x: 5, y: 6, z: 3, name: 'Przystan rzeczna' } } } }));
    const cleanup = setupWalker(mock.api);

    (mock.api.events as any).emit(WALKER_ROUTE_START_EVENT, { roomId: 927 });
    (mock.api.events as any).emit('walker.update', { active: true, paused: false, delay: 2 });
    currentRoomId = 927;
    (mock.api.events as any).emit('walker.update', { active: false, paused: false, delay: 2 });
    expect(notify).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(400);

    expect(mock.api.events.emit).toHaveBeenCalledWith(WALKER_ROUTE_ARRIVED_EVENT, { roomId: 927 });
    expect(notify).toHaveBeenCalledExactlyOnceWith('Arrived 🏁');
    expect(printedText(mock)).toEqual([]);
    expect(mock.api.map.setLocation).not.toHaveBeenCalled();
    cleanup();
  });

  it('does not confirm arrival from drawing coordinates when the GMCP hash is unknown', async () => {
    vi.useFakeTimers();
    let currentRoomId = 1;
    const mock = createMockApi();
    const room = { id: 927, x: 5, y: 6, name: 'target', hash: '100:200:0:target', area: 7 };
    mock.api.map.getRoom = vi.fn(() => ({ ...room, id: currentRoomId })) as any;
    mock.api.map.getAreas = vi.fn(() => [{ areaId: 7, areaName: 'Kaedwen', rooms: [room] }]) as any;
    mock.api.gmcp.get = vi.fn(() => ({ room: { info: { map: { x: 5, y: 6, name: 'target' } } } }));
    const cleanup = setupWalker(mock.api);

    (mock.api.events as any).emit(WALKER_ROUTE_START_EVENT, { roomId: 927 });
    (mock.api.events as any).emit('walker.update', { active: true, paused: false, delay: 2 });
    currentRoomId = 927;
    (mock.api.events as any).emit('walker.update', { active: false, paused: false, delay: 2 });
    await vi.advanceTimersByTimeAsync(400);

    expect(notify).not.toHaveBeenCalled();
    expect(mock.api.events.emit).not.toHaveBeenCalledWith(WALKER_ROUTE_ARRIVED_EVENT, expect.anything());
    expect(printedText(mock)).toContain('[walker] nie dotarto do 927; obecna lokacja: nieznana');
    cleanup();
  });

  it('keeps arrival notifications for walks started directly in the client', () => {
    const mock = createMockApi();
    const cleanup = setupWalker(mock.api);
    (mock.api.events as any).emit('walker.update', { active: true, paused: false, delay: 2 });
    (mock.api.events as any).emit('walker.update', { active: false, paused: false, delay: 2 });
    expect(notify).toHaveBeenCalledExactlyOnceWith('Arrived 🏁');
    cleanup();
  });

  it('does not resume a route after /stop', async () => {
    vi.useFakeTimers();
    const mock = createMockApi({ room: { id: 1, area: 12 } });
    mock.api.map.getAreas = vi.fn(() => [{ areaId: 12, areaName: 'Ziemie Czaszki', rooms: [] }]) as any;
    const cleanup = setupWalker(mock.api);
    (mock.api.events as any).emit(WALKER_ROUTE_START_EVENT, { roomId: 99 });
    (mock.api.events as any).emit('walker.update', { active: true, paused: false, path: [], currentIndex: 0, target: 99, delay: 0.5 });
    (mock.api.events as any).emit('walker.update', { active: false, paused: false, path: [], currentIndex: 0, target: null, delay: 0.5 });
    expect(mock.commandHooks[0].callback('/stop')).toBeUndefined();
    await vi.advanceTimersByTimeAsync(400);
    expect(vi.mocked(mock.api.command.send).mock.calls.map(([command]) => command)).toEqual([
      '/walk 1', '/prowadz 99', '/idz 99 0.5', '/walk 0',
    ]);
    cleanup();
  });

  it('stops retrying after three unfinished client walks', async () => {
    vi.useFakeTimers();
    const mock = createMockApi({ room: { id: 95, area: 12 } });
    mock.api.map.getAreas = vi.fn(() => [{ areaId: 12, areaName: 'Ziemie Czaszki', rooms: [] }]) as any;
    mock.api.map.findPath = vi.fn(() => [95, 99]);
    const cleanup = setupWalker(mock.api);
    (mock.api.events as any).emit(WALKER_ROUTE_START_EVENT, { roomId: 99 });

    for (let attempt = 0; attempt < 4; attempt += 1) {
      (mock.api.events as any).emit('walker.update', { active: true, paused: false, path: [], currentIndex: 0, target: 99, delay: 0.5 });
      (mock.api.events as any).emit('walker.update', { active: false, paused: false, path: [], currentIndex: 0, target: null, delay: 0.5 });
      await vi.advanceTimersByTimeAsync(400);
    }

    expect(vi.mocked(mock.api.command.send).mock.calls.filter(([command]) => command === '/idz 99 0.5')).toHaveLength(4);
    expect(printedText(mock)).toContain('[walker] nie dotarto do 99; obecna lokacja: 95');
    expect(mock.api.command.send).toHaveBeenLastCalledWith('/walk 0');
    cleanup();
  });

  it('disables /walk once the target is confirmed after a wk trip', async () => {
    vi.useFakeTimers();
    const room1 = { id: 1, area: 12, name: 'start', x: 0, y: 0, z: 0, exits: { east: 22759 } } as any;
    stubLocalStorage({
      shortcuts: JSON.stringify([{ key: 'home', id: 22759, label: 'Pokoik w Kle' }]),
    });

    let currentRoomId = 1;
    const mock = createMockApi();
    mock.api.map.getRoom = vi.fn(() => ({ ...room1, id: currentRoomId })) as any;
    mock.api.map.getAreas = vi.fn(() => [{ areaId: 12, areaName: 'Ziemie Czaszki', rooms: [] }]) as any;
    mock.api.gmcp.get = vi.fn(() => ({ char: { info: { name: 'Jens' } } }));

    const cleanup = setupWalker(mock.api);
    expect(mock.commandHooks[0].callback('wk home')).toBeNull();
    expect(vi.mocked(mock.api.command.send).mock.calls.map(([command]) => command)).toEqual([
      '/walk 1',
      '/prowadz 22759',
      '/idz 22759 2',
    ]);

    (mock.api.events as any).emit('walker.update', { active: true, paused: false, path: [], currentIndex: 0, target: 22759, delay: 2 });
    currentRoomId = 22759;
    (mock.api.events as any).emit('walker.update', { active: false, paused: false, path: [], currentIndex: 0, target: null, delay: 2 });
    await vi.advanceTimersByTimeAsync(400);

    expect(vi.mocked(mock.api.command.send).mock.calls.map(([command]) => command)).toEqual([
      '/walk 1',
      '/prowadz 22759',
      '/idz 22759 2',
      '/walk 0',
    ]);
    cleanup();
  });

  it('routes wk through the built-in walker in Pustkowia - okolice', () => {
    const room13191 = { id: 13191, area: 62, name: '13191', x: 265, y: 67, z: 1, exits: {} } as any;
    stubLocalStorage({
      shortcuts: JSON.stringify([{ key: 'up', id: 13192, label: 'Wyzej' }]),
    });
    const mock = createMockApi({ room: room13191 });
    mock.api.map.getAreas = vi.fn(() => [{ areaId: 62, areaName: 'Pustkowia - okolice', rooms: [] }]) as any;
    mock.api.gmcp.get = vi.fn(() => ({ char: { info: { name: 'Jens' } } }));

    const cleanup = setupWalker(mock.api);
    expect(mock.commandHooks[0].callback('wk up')).toBeNull();
    expect(vi.mocked(mock.api.command.send).mock.calls.map(([command]) => command)).toEqual([
      '/walk 1',
      '/prowadz 13192',
      '/idz 13192 2',
    ]);
    cleanup();
  });

  it('routes wk through the built-in walker in Pustkowia Chaosu', () => {
    const room13116 = { id: 13116, area: 63, name: '13116', x: 276, y: 84, z: 0, exits: {} } as any;
    stubLocalStorage({
      shortcuts: JSON.stringify([{ key: 'chaos', id: 13112, label: 'Polnoc' }]),
    });
    const mock = createMockApi({ room: room13116 });
    mock.api.map.getAreas = vi.fn(() => [{ areaId: 63, areaName: 'Pustkowia Chaosu', rooms: [] }]) as any;
    mock.api.gmcp.get = vi.fn(() => ({ char: { info: { name: 'Jens' } } }));

    const cleanup = setupWalker(mock.api);
    expect(mock.commandHooks[0].callback('wk chaos')).toBeNull();
    expect(vi.mocked(mock.api.command.send).mock.calls.map(([command]) => command)).toEqual([
      '/walk 1',
      '/prowadz 13112',
      '/idz 13112 2',
    ]);
    cleanup();
  });

  it('only enables /walk once while replacing an active route in the same special area', () => {
    const room1 = { id: 1, area: 12, name: 'start', x: 0, y: 0, z: 0, exits: {} } as any;
    stubLocalStorage({
      shortcuts: JSON.stringify([
        { key: 'home', id: 22759, label: 'Pokoik w Kle' },
        { key: 'b', id: 15922, label: 'Benicjooo' },
      ]),
    });
    const mock = createMockApi({ room: room1 });
    mock.api.map.getAreas = vi.fn(() => [{ areaId: 12, areaName: 'Ziemie Czaszki', rooms: [] }]) as any;
    mock.api.gmcp.get = vi.fn(() => ({ char: { info: { name: 'Jens' } } }));

    const cleanup = setupWalker(mock.api);
    expect(mock.commandHooks[0].callback('wk home 0,75')).toBeNull();
    expect(mock.commandHooks[0].callback('wk b')).toBeNull();
    expect(vi.mocked(mock.api.command.send).mock.calls.map(([command]) => command)).toEqual([
      '/walk 1',
      '/prowadz 22759',
      '/idz 22759 0.75',
      '/prowadz 15922',
      '/idz 15922 2',
    ]);
    cleanup();
  });

  it('disables special walk mode before replacing the route outside its areas', () => {
    let currentRoom = { id: 1, area: 12, name: 'start', x: 0, y: 0, z: 0, exits: {} } as any;
    stubLocalStorage({
      shortcuts: JSON.stringify([
        { key: 'zc', id: 99, label: 'ZC' },
        { key: 'outside', id: 100, label: 'Poza ZC' },
      ]),
    });
    const mock = createMockApi();
    mock.api.map.getRoom = vi.fn(() => currentRoom) as any;
    mock.api.map.getAreas = vi.fn(() => [
      { areaId: 12, areaName: 'Ziemie Czaszki', rooms: [] },
      { areaId: 7, areaName: 'Kaedwen', rooms: [] },
    ]) as any;
    mock.api.gmcp.get = vi.fn(() => ({ char: { info: { name: 'Jens' } } }));

    const cleanup = setupWalker(mock.api);
    expect(mock.commandHooks[0].callback('wk zc')).toBeNull();
    currentRoom = { ...currentRoom, area: 7 };
    expect(mock.commandHooks[0].callback('wk outside')).toBeNull();

    expect(vi.mocked(mock.api.command.send).mock.calls.map(([command]) => command)).toEqual([
      '/walk 1',
      '/prowadz 99',
      '/idz 99 2',
      '/walk 0',
      '/idz 100 2',
    ]);
    cleanup();
  });

  it('disables special walk mode when the plugin is unloaded during a route', () => {
    const mock = createMockApi({ room: { id: 1, area: 12 } });
    mock.api.map.getAreas = vi.fn(() => [{ areaId: 12, areaName: 'Ziemie Czaszki', rooms: [] }]) as any;
    const cleanup = setupWalker(mock.api);

    (mock.api.events as any).emit(WALKER_ROUTE_START_EVENT, { roomId: 99 });
    cleanup();

    expect(mock.api.command.send).toHaveBeenLastCalledWith('/walk 0');
  });

  it.each([
    ['wk home', '2'],
    ['wk home !', '2'],
    ['wk home 1.25', '1.25'],
    ['wk home 3', '3'],
  ])('starts the normal client walker for %s outside Ziemie Czaszki', (command, delay) => {
    const room = { id: 1, area: 7, name: 'outside', x: 0, y: 0, z: 0, exits: {} } as any;
    stubLocalStorage({
      shortcuts: JSON.stringify([{ key: 'home', id: 22759, label: 'Pokoik w Kle' }]),
    });

    const mock = createMockApi({ room });
    mock.api.map.getAreas = vi.fn(() => [{ areaId: 7, areaName: 'Kaedwen', rooms: [] }]) as any;
    mock.api.gmcp.get = vi.fn(() => ({ char: { info: { name: 'Jens' } } }));
    const cleanup = setupWalker(mock.api);

    expect(mock.commandHooks[0].callback(command)).toBeNull();
    expect(vi.mocked(mock.api.command.send).mock.calls.map(([command]) => command)).toEqual([
      `/idz 22759 ${delay}`,
    ]);
    cleanup();
  });

  it('prints shortcuts as a table with lead, walk, preview and delete actions', async () => {
    vi.useFakeTimers();
    const shortcuts = [
      { key: 'home', id: 22759, label: 'Pokoik w Kle' },
      { key: 'b', id: 15922, label: 'Benicjooo' },
      { key: 'remote', id: 99999, label: 'Inna domena' },
    ];
    const storage = stubLocalStorage({ shortcuts: JSON.stringify(shortcuts) });

    const mock = createMockApi({ room: { id: 1, area: 7 } });
    mock.api.map.getAreas = vi.fn(() => [{ areaId: 7, areaName: 'Kaedwen', rooms: [] }]) as any;
    mock.api.map.findPath = vi.fn((_from, to) => {
      if (to === 22759) return [1, 10, 22759];
      if (to === 15922) return [1, 15922];
      return null;
    });
    mock.api.gmcp.get = vi.fn(() => ({ char: { info: { name: 'Jens' } } }));
    const cleanup = setupWalker(mock.api);
    expect(mock.commandHooks[0].callback('wk')).toBeNull();

    const rows = (vi.mocked(mock.api.output.print).mock.calls as unknown[][])
      .map(([line]) => line)
      .filter((line): line is MockAnsiAwareBuffer => line instanceof MockAnsiAwareBuffer);
    expect(rows.map((row) => row.text)).toEqual([
      '+------+-------+--------+--------------+-------------+---------+----+----+',
      '| b    | 15922 | 1 lok. | Benicjooo    | [ prowadz ] | [ idz ] | 👁 | 🗑 |',
      '| home | 22759 | 2 lok. | Pokoik w Kle | [ prowadz ] | [ idz ] | 👁 | 🗑 |',
      '+------+-------+--------+--------------+-------------+---------+----+----+',
    ]);
    const homeRow = rows.find((row) => row.text.includes('| home |'))!;
    expect(homeRow.segments.find((segment) => segment.text === 'home')?.state).toMatchObject({ foreground: { space: 'hex', color: '#2f855a' } });
    expect(homeRow.segments.find((segment) => segment.text === '[ prowadz ]')?.state).toMatchObject({
      foreground: { space: 'hex', color: '#4f8a65' },
      underline: true,
    });
    expect(homeRow.segments.find((segment) => segment.text === '[ idz ]')?.state).toMatchObject({
      foreground: { space: 'hex', color: '#b08b57' },
      underline: true,
    });
    expect(homeRow.segments.find((segment) => segment.text === '👁')?.state).toMatchObject({ foreground: { space: 'hex', color: '#607d9b' } });
    expect(homeRow.segments.find((segment) => segment.text === '🗑')?.state).toMatchObject({ foreground: { space: 'hex', color: '#8f4a4a' } });

    homeRow.klik('[ prowadz ]');
    homeRow.klik('[ idz ]');
    homeRow.klik('👁');
    await vi.advanceTimersByTimeAsync(2_000);
    expect(vi.mocked(mock.api.command.send).mock.calls.map(([command]) => command)).toEqual([
      '/prowadz 22759',
      '/idz 22759 2',
      '/ustaw 22759',
      '/ustaw 1',
    ]);

    homeRow.klik('🗑');
    expect(JSON.parse(storage.values.get('p:walker:shortcuts:jens')!)).toEqual([
      { key: 'b', id: 15922, label: 'Benicjooo' },
      { key: 'remote', id: 99999, label: 'Inna domena' },
    ]);
    expect(printedText(mock)).toContain('[walker] usunieto skrot home: Pokoik w Kle (22759)');

    const printedBorders = (vi.mocked(mock.api.output.print).mock.calls as unknown[][])
      .map(([line]) => line)
      .filter((line): line is MockAnsiAwareBuffer => line instanceof MockAnsiAwareBuffer && line.text.startsWith('+'))
      .map((line) => line.text);
    expect(printedBorders).toEqual([
      '+------+-------+--------+--------------+-------------+---------+----+----+',
      '+------+-------+--------+--------------+-------------+---------+----+----+',
      '+---+-------+--------+-----------+-------------+---------+----+----+',
      '+---+-------+--------+-----------+-------------+---------+----+----+',
    ]);
    expect(JSON.parse(storage.values.get('shortcuts')!)).toEqual([
      { key: 'b', id: 15922, label: 'Benicjooo' },
      { key: 'remote', id: 99999, label: 'Inna domena' },
    ]);
    cleanup();
  });

  it('fits a bordered shortcut table within a narrow output pane', () => {
    const outputPane = { clientWidth: 402, classList: { contains: () => false } };
    vi.stubGlobal('document', {
      getElementById: () => outputPane,
    });
    vi.stubGlobal('window', {
      innerWidth: 1024,
      getComputedStyle: () => ({ fontSize: '16px', paddingLeft: '8px', paddingRight: '8px' }),
    });
    const shortcuts = [
      { key: 'home', id: 22759, label: 'Pokoik w Kle obok bramy miejskiej' },
      { key: 'remote', id: 99999, label: 'Inna domena' },
    ];
    stubLocalStorage({ shortcuts: JSON.stringify(shortcuts) });
    const mock = createMockApi({ room: { id: 1, area: 7 } });
    mock.api.map.findPath = vi.fn((_from, to) => (to === 22759 ? [1, 10, 22759] : null));
    mock.api.gmcp.get = vi.fn(() => ({ char: { info: { name: 'Jens' } } }));
    const cleanup = setupWalker(mock.api);
    const run = mock.commandHooks[0].callback;

    expect(run('wk')).toBeNull();
    expect(printedText(mock)).toEqual([
      '+----+-+---------+-----+---+--+--+',
      '|home|2|Pokoik w…|Prow.|Idź|👁|🗑|',
      '+----+-+---------+-----+---+--+--+',
    ]);
    const [, [homeRow]] = vi.mocked(mock.api.output.print).mock.calls;
    if (!(homeRow instanceof MockAnsiAwareBuffer)) throw new Error('Expected a clickable Walker row');
    homeRow.klik('Prow.');
    homeRow.klik('Idź');
    expect(vi.mocked(mock.api.command.send).mock.calls.map(([command]) => command)).toEqual([
      '/prowadz 22759',
      '/idz 22759 2',
    ]);

    vi.mocked(mock.api.output.print).mockClear();
    expect(run('wk_all')).toBeNull();
    const table = printedText(mock);
    expect(table).toEqual([
      '+------+-+----------+-----+---+--+--+',
      '|home  |2|Pokoik w… |Prow.|Idź|👁|🗑|',
      '|remote|-|Inna dome…|Prow.|Idź|👁|🗑|',
      '+------+-+----------+-----+---+--+--+',
    ]);
    expect(table.every((line) => line.length <= 37)).toBe(true);

    window.innerWidth = 320;
    vi.mocked(mock.api.output.print).mockClear();
    expect(run('wk_all')).toBeNull();
    const narrowTable = printedText(mock);
    expect(narrowTable).toHaveLength(4);
    expect(narrowTable.every((line) => line.length === narrowTable[0].length && line.length <= 29)).toBe(true);

    window.innerWidth = 1024;
    outputPane.clientWidth = 900;
    vi.mocked(mock.api.output.print).mockClear();
    expect(run('WK_MOBILE')).toBeNull();
    expect(printedText(mock)).toEqual([
      '+----+-+---------+-----+---+--+--+',
      '|home|2|Pokoik w…|Prow.|Idź|👁|🗑|',
      '+----+-+---------+-----+---+--+--+',
    ]);
    const [, [forcedRow]] = vi.mocked(mock.api.output.print).mock.calls;
    if (!(forcedRow instanceof MockAnsiAwareBuffer)) throw new Error('Expected a clickable Walker row');
    vi.mocked(mock.api.map.findPath).mockImplementation((_from, to) => [1, to]);

    vi.mocked(mock.api.output.print).mockClear();
    forcedRow.klik('🗑');
    expect(printedText(mock)).toContain('|remote|1|Inna dome…|Prow.|Idź|👁|🗑|');

    vi.mocked(mock.api.output.print).mockClear();
    expect(run('wk')).toBeNull();
    expect(printedText(mock)).toContain('| remote | 99999 | 1 lok. | Inna domena | [ prowadz ] | [ idz ] | 👁 | 🗑 |');
    cleanup();
  });

  it('shows unreachable shortcuts in wk_all and lets them be deleted', () => {
    const shortcuts = [
      { key: 'home', id: 22759, label: 'Pokoik w Kle' },
      { key: 'remote', id: 99999, label: 'Inna domena' },
    ];
    const storage = stubLocalStorage({ shortcuts: JSON.stringify(shortcuts) });
    const mock = createMockApi({ room: { id: 1, area: 7 } });
    mock.api.map.findPath = vi.fn((_from, to) => (to === 22759 ? [1, 10, 22759] : null));
    mock.api.gmcp.get = vi.fn(() => ({ char: { info: { name: 'Gertruda' } } }));

    const cleanup = setupWalker(mock.api);
    expect(mock.commandHooks[0].callback('wk_all')).toBeNull();

    const rows = (vi.mocked(mock.api.output.print).mock.calls as unknown[][])
      .map(([line]) => line)
      .filter((line): line is MockAnsiAwareBuffer => line instanceof MockAnsiAwareBuffer);
    const remoteRow = rows.find((row) => row.text.includes('| remote |'))!;
    expect(remoteRow.text).toContain('|      - | Inna domena  |');

    remoteRow.klik('🗑');
    expect(JSON.parse(storage.values.get('p:walker:shortcuts:gertruda')!)).toEqual([
      { key: 'home', id: 22759, label: 'Pokoik w Kle' },
    ]);
    expect(JSON.parse(storage.values.get('shortcuts')!)).toEqual([{ key: 'home', id: 22759, label: 'Pokoik w Kle' }]);
    cleanup();
  });

  it('replaces client shortcuts with the current character shortcuts', () => {
    const jensShortcuts = [{ key: 'j', id: 10, label: 'Jensowe' }];
    const gertrudaShortcuts = [{ key: 'g', id: 20, label: 'Gertrudowe' }];
    const storage = stubLocalStorage({
      'p:walker:shortcuts:jens': JSON.stringify(jensShortcuts),
      'p:walker:shortcuts:gertruda': JSON.stringify(gertrudaShortcuts),
      'p:walker:shortcuts:migrated': 'jens,gertruda',
      shortcuts: JSON.stringify([{ key: 'old', id: 1, label: 'Stare' }]),
    });
    let character = 'Jens';
    const mock = createMockApi();
    mock.api.gmcp.get = vi.fn(() => ({ char: { info: { name: character } } }));

    const cleanup = setupWalker(mock.api);
    expect(JSON.parse(storage.values.get('shortcuts')!)).toEqual(jensShortcuts);

    character = 'Gertruda';
    mock.api.events.emit('gmcp.char.info', { name: character });
    expect(JSON.parse(storage.values.get('shortcuts')!)).toEqual(gertrudaShortcuts);
    cleanup();
  });

  it('adds the current room with wk+ and an optional custom label', () => {
    const room = { id: 22759, area: 12, name: 'Nazwa z mapy', x: 0, y: 0, z: 0, exits: {} } as any;
    const storage = stubLocalStorage({
      shortcuts: JSON.stringify([{ key: 'market', id: 100, label: 'Targ' }]),
    });

    const mock = createMockApi({ room });
    mock.api.gmcp.get = vi.fn(() => ({ char: { info: { name: 'Jens' } } }));
    const cleanup = setupWalker(mock.api);
    expect(mock.commandHooks[0].callback('wk+ home Pokoik w Kle')).toBeNull();

    expect(JSON.parse(storage.values.get('p:walker:shortcuts:jens')!)).toEqual([
      { key: 'market', id: 100, label: 'Targ' },
      { key: 'home', id: 22759, label: 'Pokoik w Kle' },
    ]);
    expect(JSON.parse(storage.values.get('p:walker:shortcuts:gertruda')!)).toEqual([
      { key: 'market', id: 100, label: 'Targ' },
    ]);
    expect(JSON.parse(storage.values.get('shortcuts')!)).toEqual([
      { key: 'market', id: 100, label: 'Targ' },
      { key: 'home', id: 22759, label: 'Pokoik w Kle' },
    ]);
    expect(mock.api.command.send).toHaveBeenCalledWith('/dodaj_skrot 22759 "home" Pokoik w Kle');
    expect(printedText(mock)).toContain('[walker] zapisano skrot home: Pokoik w Kle (22759)');
    cleanup();
  });

  it('migrates only the active character and keeps Walker edits in the client character store', () => {
    const home = { key: 'home', id: 20, label: 'Dom' };
    const market = { key: 'market', id: 30, label: 'Targ' };
    const legacy = stubLocalStorage({
      'p:walker:shortcuts:jens': JSON.stringify([home]),
      'p:walker:shortcuts:gertruda': JSON.stringify([market]),
      shortcuts: JSON.stringify([market]),
    });
    const mock = createMockApi({ room: { id: 1, area: 7 } });
    const characterLists = new Map<string, unknown>();
    let activeCharacter = 'Jens';
    const store = {
      get: vi.fn(() => characterLists.get(activeCharacter)),
      set: vi.fn((_key: string, value: unknown) => characterLists.set(activeCharacter, value)),
    };
    const cleanup = setupWalker(Object.assign(mock.api, {
      character: { getName: () => activeCharacter },
      storage: { character: store },
    }));
    const run = mock.commandHooks[0].callback;

    expect(store.set).not.toHaveBeenCalled();
    expect(run('wk_all')).toBeNull();
    expect(store.set).toHaveBeenLastCalledWith('walkerShortcuts', [home]);
    expect(run('wk+ nr1 Lokacja')).toBeNull();
    expect(characterLists.get('Jens')).toEqual([home, { key: 'nr1', id: 1, label: 'Lokacja' }]);
    expect(legacy.values.get('shortcuts')).toBe(JSON.stringify([market]));
    expect(mock.api.command.send).not.toHaveBeenCalled();

    activeCharacter = 'Gertruda';
    expect(run('wk_all')).toBeNull();
    expect(characterLists.get('Gertruda')).toEqual([market]);
    expect(legacy.values.get('p:walker:shortcuts:jens')).toBe(JSON.stringify([home]));
    cleanup();
  });

  it('leaves a fresh device unseeded and uses shortcut changes received from the client store', () => {
    stubLocalStorage({});
    const mock = createMockApi({ room: { id: 1, area: 7 } });
    let saved: unknown;
    const store = {
      get: vi.fn(() => saved),
      set: vi.fn((_key: string, value: unknown) => { saved = value; }),
    };
    const cleanup = setupWalker(Object.assign(mock.api, {
      character: { getName: () => 'Jens' },
      storage: { character: store },
    }));
    const run = mock.commandHooks[0].callback;
    const findRow = (text: string) => (vi.mocked(mock.api.output.print).mock.calls as unknown[][])
      .map(([line]) => line)
      .find((line): line is MockAnsiAwareBuffer => line instanceof MockAnsiAwareBuffer && line.text.includes(text));

    expect(run('wk_all')).toBeNull();
    expect(store.set).not.toHaveBeenCalled();
    saved = [{ key: 'home', id: 20, label: 'Dom' }];
    expect(run('wk_all')).toBeNull();
    const oldRow = findRow('| home |')!;
    expect(oldRow.text).toContain('Dom');

    saved = [{ key: 'home', id: 30, label: 'Nowy dom' }];
    oldRow.klik('🗑');
    expect(store.set).not.toHaveBeenCalled();
    expect(printedText(mock)).toContain('[walker] skrot sie zmienil; odswiezono liste');
    const updatedRow = findRow('Nowy dom')!;
    updatedRow.klik('🗑');
    expect(store.set).toHaveBeenLastCalledWith('walkerShortcuts', []);
    expect(run('wk_all')).toBeNull();
    expect(store.set).toHaveBeenCalledTimes(1);
    cleanup();
  });
});
