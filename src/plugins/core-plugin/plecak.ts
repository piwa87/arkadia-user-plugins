import type { PluginApi } from '@arkadia/plugin-types';
import { setupWornContainerAliases } from './worn_container';

/** Worn-backpack aliases shared by Jens and Gertruda. */
export function setupPlecakAliases(api: PluginApi): () => void {
  return setupWornContainerAliases(api, {
    acc: 'zalozony plecak',
    gen: 'zalozonego plecaka',
  });
}
