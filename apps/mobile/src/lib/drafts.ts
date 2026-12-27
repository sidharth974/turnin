/** Offline-safe draft helpers for the student answer editor (pure, unit-tested). */

export type LocalDraft = { text: string; savedAt: number; synced: boolean };

export const draftStorageKey = (assignmentId: string) => `turnin.draft.${assignmentId}`;

export function countWords(s: string): number {
  const t = s.trim();
  return t ? t.split(/\s+/).length : 0;
}

/**
 * Decide which copy of a draft to show when opening the editor. The server wins unless a local copy exists that is
 * newer than the server row and was not yet synced (the student typed offline / the tab closed mid-save).
 */
export function resolveDraft(server: { text: string; updatedAt: number | null } | null, local: LocalDraft | null): { text: string; source: 'server' | 'local' | 'empty'; needsSync: boolean } {
  if (local && !local.synced && (!server || server.updatedAt == null || local.savedAt > server.updatedAt) && local.text !== (server?.text ?? '')) {
    return { text: local.text, source: 'local', needsSync: true };
  }
  if (server) return { text: server.text, source: 'server', needsSync: false };
  return { text: '', source: 'empty', needsSync: false };
}

export function parseLocalDraft(raw: string | null): LocalDraft | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as Partial<LocalDraft>;
    if (typeof v.text === 'string' && typeof v.savedAt === 'number') return { text: v.text, savedAt: v.savedAt, synced: !!v.synced };
  } catch {
    // corrupt entry: ignore
  }
  return null;
}
