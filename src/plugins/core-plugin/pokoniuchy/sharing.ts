import type { PluginApi } from '@arkadia/plugin-types';
import { storage } from '../../../lib/storage';
import {
  POK_CLOUD_PATH,
  POK_CLIENT_HEADER,
  POK_IMPORT_KEY_HEADER,
  POK_MAX_SHARED_FINDINGS,
  POK_STATUS_PATH,
  isSharedPokFinding,
  pokCreatureId,
  type SharedPokFinding,
  type SharedPokList,
  type SharedPokStatus,
} from '../../../shared/pokoniuchy-api';
import { createWallClient } from '../../rkg-plugin/wall-client';
import type { PokFinding, PokState } from './index';

interface SharingOptions {
  api: PluginApi;
  state: PokState;
  storageKey: string;
  getWorldRebirth(): number | null;
  getAreaName(areaId: number): string;
  refresh(): void;
}

function findingKey(finding: SharedPokFinding): string | null {
  const creature = pokCreatureId(finding.short);
  return creature === null ? null : `${finding.roomId}:${creature}`;
}

export function createPokSharing(options: SharingOptions) {
  const { api, state, storageKey, getWorldRebirth, getAreaName, refresh } = options;
  const client = createWallClient('pokoniuchy:installationId');
  let sharing = false;
  let checking = false;
  let importing = false;
  let opening = false;
  let stopped = false;
  let popup: Awaited<ReturnType<PluginApi['ui']['createPopup']>> | null = null;

  function getCurrentWorld(): number | null {
    const worldRebirth = getWorldRebirth();
    if (worldRebirth === null) {
      api.output.print('[poko] Brak daty apokalipsy. Wpisz system, aby ja odczytac, i sprobuj ponownie.');
    }
    return worldRebirth;
  }

  async function share(): Promise<void> {
    if (stopped || sharing) return;
    const worldRebirth = getCurrentWorld();
    if (worldRebirth === null) return;
    const findings = state.findings
      .filter((finding) => finding.worldRebirth === worldRebirth && isSharedPokFinding(finding))
      .map(({ roomId, short }) => ({ roomId, short }));
    if (!findings.length) {
      api.output.print('[poko] Brak potwierdzonych znalezisk z biezacej apokalipsy do udostepnienia.');
      return;
    }
    if (findings.length > POK_MAX_SHARED_FINDINGS) {
      api.output.print(`[poko] Mozna udostepnic do ${POK_MAX_SHARED_FINDINGS} znalezisk na raz.`);
      return;
    }

    sharing = true;
    const payload: SharedPokList = { worldRebirth, findings };
    try {
      const result = await client.request<{ accepted: boolean }>(POK_CLOUD_PATH, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', [POK_CLIENT_HEADER]: client.voterId() },
        body: JSON.stringify(payload),
      });
      if (stopped) return;
      api.output.print(result.ok && result.dane?.accepted === true
        ? '[poko] Dzięki, że podzieliłeś się znaleziskami!'
        : '[poko] Nie udało się udostępnić znalezisk. Spróbuj ponownie.');
    } catch {
      api.output.print('[poko] Nie udało się udostępnić znalezisk. Spróbuj ponownie.');
    } finally {
      sharing = false;
    }
  }

  async function checkStatus(): Promise<void> {
    if (stopped || checking) return;
    const worldRebirth = getCurrentWorld();
    if (worldRebirth === null) return;
    checking = true;
    const failed = '[poko] Nie udało się sprawdzić udostępnionych znalezisk. Spróbuj ponownie.';
    try {
      const result = await client.request<SharedPokStatus>(`${POK_STATUS_PATH}?worldRebirth=${worldRebirth}`, {
        headers: { [POK_CLIENT_HEADER]: client.voterId() },
      });
      if (stopped) return;
      if (!result.ok || result.dane?.worldRebirth !== worldRebirth
        || typeof result.dane.hasOtherUploads !== 'boolean'
        || typeof result.dane.hasUnattributedUploads !== 'boolean') {
        api.output.print(failed);
        return;
      }
      if (getWorldRebirth() !== worldRebirth) {
        api.output.print('[poko] Apokalipsa zmieniła się podczas sprawdzania. Spróbuj ponownie.');
        return;
      }
      if (result.dane.hasOtherUploads) {
        api.output.print('[poko] Inni użytkownicy udostępnili znaleziska z bieżącej apokalipsy.');
      } else if (result.dane.hasUnattributedUploads) {
        api.output.print('[poko] Są udostępnione znaleziska z bieżącej apokalipsy, ale ich autorstwo jest nieznane.');
      } else {
        api.output.print('[poko] Brak znalezisk od innych użytkowników z bieżącej apokalipsy.');
      }
    } catch {
      api.output.print(failed);
    } finally {
      checking = false;
    }
  }

  function mergeFindings(worldRebirth: number, findings: SharedPokFinding[]): number {
    const next = [...state.findings];
    const indexes = new Map<string, number>();
    next.forEach((finding, index) => {
      const key = findingKey(finding);
      if (key !== null && (!indexes.has(key) || finding.worldRebirth === worldRebirth)) {
        indexes.set(key, index);
      }
    });

    let updated = false;
    for (const finding of findings) {
      const key = findingKey(finding);
      if (key === null) continue;
      const index = indexes.get(key);
      if (index !== undefined) {
        if (next[index].worldRebirth !== worldRebirth) {
          next[index] = { ...next[index], worldRebirth };
          updated = true;
        }
        continue;
      }

      const areaId = api.map.getRoomById(finding.roomId)?.area;
      const local: PokFinding = {
        roomId: finding.roomId,
        short: finding.short,
        areaId: areaId ?? -1,
        areaName: areaId === undefined ? 'Nieznany obszar' : getAreaName(areaId),
        worldRebirth,
      };
      indexes.set(key, next.length);
      next.push(local);
      updated = true;
    }

    const added = next.length - state.findings.length;
    if (updated) {
      storage.set(storageKey, next);
      state.findings = next;
      refresh();
    }
    return added;
  }

  async function importFindings(key: string): Promise<void> {
    if (stopped || importing) return;
    const worldRebirth = getCurrentWorld();
    if (worldRebirth === null) return;
    importing = true;
    try {
      const result = await client.request<SharedPokList>(`${POK_CLOUD_PATH}?worldRebirth=${worldRebirth}`, {
        headers: { [POK_IMPORT_KEY_HEADER]: key },
      });
      if (stopped) return;
      if (!result.ok && result.blad === 'brak dostepu') {
        api.output.print('[poko] Nieprawidłowy klucz dostępu.');
        return;
      }
      if (!result.ok || result.dane?.worldRebirth !== worldRebirth
        || !Array.isArray(result.dane.findings) || !result.dane.findings.every(isSharedPokFinding)) {
        api.output.print('[poko] Nie udało się pobrać znalezisk. Spróbuj ponownie.');
        return;
      }
      if (getWorldRebirth() !== worldRebirth) {
        api.output.print('[poko] Apokalipsa zmieniła się podczas pobierania. Spróbuj ponownie.');
        return;
      }
      const added = mergeFindings(worldRebirth, result.dane.findings);
      api.output.print(`[poko] Dodano nowe znaleziska: ${added}. Na liście: ${state.findings.length}.`);
    } catch {
      api.output.print('[poko] Nie udało się zapisać pobranych znalezisk.');
    } finally {
      importing = false;
    }
  }

  async function openImport(): Promise<void> {
    if (stopped || opening || importing || popup) return;
    if (getCurrentWorld() === null) return;
    opening = true;
    const form = document.createElement('form');
    const field = document.createElement('input');
    field.type = 'password';
    field.required = true;
    field.maxLength = 256;
    field.pattern = '[\\x20-\\x7e]+';
    field.autocomplete = 'off';
    const label = document.createElement('label');
    label.textContent = 'Klucz dostępu ';
    label.append(field);
    const submit = document.createElement('button');
    submit.type = 'submit';
    submit.textContent = 'Pobierz';
    form.append(label, submit);
    form.onsubmit = (event) => {
      event.preventDefault();
      const key = field.value.trim();
      field.value = '';
      if (!key) return;
      popup?.close();
      void importFindings(key);
    };

    try {
      const handle = await api.ui.createPopup('Pobierz znaleziska POKO', form);
      if (stopped) {
        handle.close();
        return;
      }
      popup = handle;
      handle.onClose(() => {
        field.value = '';
        if (popup === handle) popup = null;
      });
      field.focus();
    } catch {
      api.output.print('[poko] Nie udało się otworzyć okna pobierania.');
    } finally {
      opening = false;
    }
  }

  return {
    share,
    checkStatus,
    openImport,
    stop: () => {
      stopped = true;
      client.stop();
      popup?.close();
    },
  };
}
