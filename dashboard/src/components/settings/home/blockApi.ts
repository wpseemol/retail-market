import { useCallback, useEffect, useState } from "react";
import { ApiError, apiFetch } from "@/lib/api";
import { useStableCallback } from "@/hooks/use-stable-callback";

export type BlockResponse = {
  key: string;
  content: Record<string, unknown>;
  message?: string;
};

export async function loadBlock(token: string, key: string) {
  return apiFetch<BlockResponse>(`/api/dashboard/home-blocks/${key}`, {
    token,
  });
}

export async function saveBlock(
  token: string,
  key: string,
  content: Record<string, unknown>,
) {
  return apiFetch<BlockResponse>(`/api/dashboard/home-blocks/${key}`, {
    method: "PATCH",
    token,
    body: { content },
  });
}

export async function resetBlock(token: string, key: string) {
  return apiFetch<BlockResponse>(`/api/dashboard/home-blocks/${key}/reset`, {
    method: "POST",
    token,
  });
}

/** Load / save / reset one home block (`/api/dashboard/home-blocks/:key`) for a form editor. */
export function useBlockFormLifecycle(
  token: string,
  key: string,
  onErrorProp: (message: string) => void,
  onSuccessProp: (message: string) => void,
  resetForm: (content: Record<string, unknown>) => void,
) {
  const [loading, setLoading] = useState(true);
  // Stable identities: parents pass new closures each render, which must not reload the form.
  const onError = useStableCallback(onErrorProp);
  const onSuccess = useStableCallback(onSuccessProp);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      setLoading(true);
      try {
        const data = await loadBlock(token, key);
        if (!cancelled) resetForm(data.content ?? {});
      } catch (err) {
        if (!cancelled) {
          onError(
            err instanceof ApiError ? err.message : `Failed to load ${key}`,
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [token, key, onError, resetForm]);

  const persist = useCallback(
    async (content: Record<string, unknown>) => {
      try {
        const data = await saveBlock(token, key, content);
        resetForm(data.content ?? content);
        onSuccess(data.message ?? "Section saved");
      } catch (err) {
        onError(err instanceof ApiError ? err.message : "Save failed");
      }
    },
    [token, key, onError, onSuccess, resetForm],
  );

  const reset = useCallback(async () => {
    try {
      const data = await resetBlock(token, key);
      resetForm(data.content ?? {});
      onSuccess(data.message ?? "Reset to defaults");
    } catch (err) {
      onError(err instanceof ApiError ? err.message : "Reset failed");
    }
  }, [token, key, onError, onSuccess, resetForm]);

  return { loading, persist, reset };
}
