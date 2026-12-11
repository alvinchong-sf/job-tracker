import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { VaultEntry, VaultEntryInput } from "@jt/shared";
import { api } from "@/lib/api";
import { keys } from "@/lib/keys";

export const useVault = () => useQuery({ queryKey: keys.vault, queryFn: () => api<VaultEntry[]>("/vault") });

export function useSaveVaultEntry() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...input }: VaultEntryInput & { id?: string }) =>
      api<VaultEntry>(id ? `/vault/${id}` : "/vault", { method: id ? "PUT" : "POST", body: input }),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.vault }),
  });
}

export function useDeleteVaultEntry() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api<void>(`/vault/${id}`, { method: "DELETE" }),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.vault }),
  });
}
