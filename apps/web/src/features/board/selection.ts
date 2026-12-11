import { create } from "zustand";

/**
 * Which cards are selected. Pure UI state (the server never hears about it until
 * you act), so it lives here in a tiny client store, not in TanStack Query.
 */
type Selection = {
  ids: Set<string>;
  anchor: { id: string; stageId: string } | null; // where a Shift-click range starts
  toggle: (id: string, stageId: string) => void;
  selectRange: (toId: string, stageId: string, columnIds: string[]) => void;
  retain: (existing: Set<string>) => void;
  clear: () => void;
};

export const useSelection = create<Selection>((set, get) => ({
  ids: new Set(),
  anchor: null,
  toggle: (id, stageId) =>
    set((s) => {
      const ids = new Set(s.ids);
      if (ids.has(id)) ids.delete(id);
      else ids.add(id);
      return { ids, anchor: { id, stageId } };
    }),
  selectRange: (toId, stageId, columnIds) => {
    const { anchor, toggle } = get();
    // Ranges only make sense within one column; otherwise behave like a toggle.
    if (!anchor || anchor.stageId !== stageId) return toggle(toId, stageId);
    const a = columnIds.indexOf(anchor.id), b = columnIds.indexOf(toId);
    if (a < 0 || b < 0) return toggle(toId, stageId);
    set((s) => ({ ids: new Set([...s.ids, ...columnIds.slice(Math.min(a, b), Math.max(a, b) + 1)]) }));
  },
  // Drop ids that vanished (closed elsewhere, board refetched) so the count stays honest.
  retain: (existing) =>
    set((s) => {
      const ids = new Set([...s.ids].filter((id) => existing.has(id)));
      return ids.size === s.ids.size ? s : { ids };
    }),
  clear: () => set({ ids: new Set(), anchor: null }),
}));

/** Read outside React (e.g. inside drag callbacks) without re-rendering. */
export const selectionActive = () => useSelection.getState().ids.size > 0;
