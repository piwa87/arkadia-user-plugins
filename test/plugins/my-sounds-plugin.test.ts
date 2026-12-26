import { afterEach, expect, it, vi } from 'vitest';
import { init, destroy } from '../../src/plugins/my-sounds-plugin';
import { createMockApi } from '../helpers/mockApi';

async function setup(saved: boolean) {
  const mock = createMockApi();
  const start = vi.fn();
  const context = {
    state: 'suspended',
    resume: vi.fn(async () => { context.state = 'running'; }),
    close: vi.fn(async () => { context.state = 'closed'; }),
    decodeAudioData: vi.fn(async () => ({})),
    createBufferSource: () => ({ connect: vi.fn(), start }),
    createGain: () => ({ gain: {}, connect: vi.fn() }),
  };
  const page = Object.assign(new EventTarget(), { visibilityState: 'visible' });
  vi.stubGlobal('document', page);
  vi.stubGlobal('window', { AudioContext: class { constructor() { return context; } } });
  vi.stubGlobal('localStorage', { getItem: () => saved ? 'true' : null, setItem: vi.fn() });
  await init(mock.api);
  const send = (cmd: string) => mock.aliases.find(a => a.pattern.test(cmd))!.callback();
  return { page, context, start, send, print: mock.api.output.print };
}

afterEach(async () => {
  await destroy();
  vi.unstubAllGlobals();
});

it('shows the default off state and unlocks during s+', async () => {
  const { page, context, start, send, print } = await setup(false);
  page.dispatchEvent(new Event('touchend'));
  send('play_ping');
  send('?sounds');
  expect(print).toHaveBeenCalledWith('[Sounds] off (s+ to enable)');
  expect(context.resume).not.toHaveBeenCalled();
  send('s+');
  expect(context.resume).toHaveBeenCalledOnce();
  send('play_ping');
  send('play_ping');
  await Promise.resolve();
  expect(start).toHaveBeenCalledOnce();
  send('s-');
  context.state = 'suspended';
  page.dispatchEvent(new Event('touchend'));
  expect(context.resume).toHaveBeenCalledOnce();
});

it('unlocks saved audio on touch and resumes after an iOS interruption', async () => {
  const { page, context, send, print } = await setup(true);
  page.dispatchEvent(new Event('touchend'));
  expect(context.resume).toHaveBeenCalledOnce();
  context.state = 'interrupted';
  send('?sounds');
  expect(print).toHaveBeenCalledWith('[Sounds] on, audio: interrupted');
  page.dispatchEvent(new Event('visibilitychange'));
  expect(context.resume).toHaveBeenCalledTimes(2);
  await destroy();
  page.dispatchEvent(new Event('touchend'));
  expect(context.close).toHaveBeenCalledOnce();
  expect(context.resume).toHaveBeenCalledTimes(2);
});

it('allows immediate retry after blocked audio without replaying old alerts', async () => {
  const { context, page, send, start } = await setup(true);
  context.resume.mockImplementationOnce(() => new Promise<void>(() => {}));
  send('play_ping');
  await Promise.resolve();
  await Promise.resolve();
  page.dispatchEvent(new Event('touchend'));
  expect(start).not.toHaveBeenCalled();
  send('play_ping');
  await Promise.resolve();
  expect(start).toHaveBeenCalledOnce();
});
