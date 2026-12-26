export class SoundManager {
  private sounds: Map<string, string> = new Map();
  private audioContext: AudioContext | null = null;
  private nextPlay = new Map<string, number>();
  private soundEnabled: boolean = false;
  private lastError = '';

  get status() {
    if (!this.soundEnabled) return 'off (s+ to enable)';
    const state = this.audioContext?.state ?? 'waiting for a tap';
    return `on, audio: ${state}${this.lastError ? ', error: ' + this.lastError : ''}`;
  }

  // Safari may require resume() directly in a gesture, before any async work.
  private unlock = () => {
    if (!this.soundEnabled || this.audioContext?.state === 'running') return;
    try {
      const browser: Window & { webkitAudioContext?: typeof AudioContext } = window;
      const Context = window.AudioContext || browser.webkitAudioContext;
      const context = (this.audioContext ??= new Context());
      if (context.state !== 'running') {
        void context.resume().catch((error: unknown) => {
          if (context === this.audioContext) this.lastError = String(error);
        });
      }
    } catch (error) {
      this.lastError = String(error);
    }
  };

  private onVisibilityChange = () => {
    if (document.visibilityState === 'visible' && this.audioContext) this.unlock();
  };

  register(name: string, base64Data: string) {
    this.sounds.set(name, base64Data);
  }

  setSoundEnabled(enabled: boolean) {
    this.soundEnabled = enabled;
    const method = enabled ? 'addEventListener' : 'removeEventListener';
    for (const event of ['touchend', 'click', 'keydown']) {
      document[method](event, this.unlock, true);
    }
    document[method]('visibilitychange', this.onVisibilityChange);
    if (!enabled) this.nextPlay.clear();
  }

  enableFromCommand() {
    this.setSoundEnabled(true);
    this.unlock();
  }

  async play(soundName: string, volume: number = 1.0) {
    if (!this.soundEnabled) return;

    const base64Data = this.sounds.get(soundName);
    if (!base64Data) {
      console.warn(`Sound "${soundName}" not found`);
      return;
    }

    try {
      this.unlock();
      const context = this.audioContext;
      if (!context) return;

      const binaryString = atob(base64Data);
      const bytes = new Uint8Array(binaryString.length);
      for (let i = 0; i < binaryString.length; i++) {
        bytes[i] = binaryString.charCodeAt(i);
      }

      const audioBuffer = await context.decodeAudioData(bytes.buffer);
      // Don't queue stale alerts while Safari is waiting for a gesture.
      if (!this.soundEnabled || context !== this.audioContext || context.state !== 'running') return;
      const source = context.createBufferSource();
      const gainNode = context.createGain();

      source.buffer = audioBuffer;
      gainNode.gain.value = volume;

      source.connect(gainNode);
      gainNode.connect(context.destination);
      source.start(0);
      this.lastError = '';
      return true;
    } catch (error) {
      this.lastError = String(error);
      console.error(`Failed to play sound "${soundName}":`, error);
    }
  }

  async playDebounced(soundName: string, debounceMs: number = 1000, volume: number = 1.0) {
    if (!this.soundEnabled) return;

    const now = performance.now();
    if (now < (this.nextPlay.get(soundName) ?? 0)) return;
    this.nextPlay.set(soundName, now + debounceMs);
    const played = await this.play(soundName, volume);
    if (!played) this.nextPlay.delete(soundName);
  }

  stop() {
    this.setSoundEnabled(false);
    if (this.audioContext) {
      this.audioContext.close();
      this.audioContext = null;
    }
  }
}
