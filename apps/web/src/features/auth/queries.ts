import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { authClient } from "@/lib/auth-client";
import { keys } from "@/lib/keys";

export type Me = { id: string; email: string; name: string; isDemo: boolean };

export const useMe = () => useQuery({ queryKey: keys.me, queryFn: () => api<Me>("/me"), staleTime: Infinity });

export function useDemoLogin() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api<{ ok: true }>("/demo/login", { method: "POST" }),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.me }),
  });
}

export function useSignOut() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => authClient.signOut(),
    onSuccess: () => qc.clear(), // drop every cached board/job so nothing leaks to the next user
  });
}

export const signInWithGoogle = () =>
  authClient.signIn.social({
    provider: "google",
    callbackURL: `${window.location.origin}/`,
    // On failure (e.g. a Google account that isn't the owner's), come back here with ?error=...
    errorCallbackURL: `${window.location.origin}/login`,
  });
