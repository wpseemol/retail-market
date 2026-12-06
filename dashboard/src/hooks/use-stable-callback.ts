import { useCallback, useEffect, useRef } from "react";

/**
 * Returns a function with a fixed identity that always calls the latest `fn`.
 *
 * Pages pass fresh `onError` / `onSuccess` closures on every render. If an editor lists them as
 * effect dependencies, each toast re-runs the load effect, which refetches and resets the form
 * (wiping unsaved edits and disabling Save). Wrap them with this hook instead.
 */
export function useStableCallback<Args extends unknown[], R>(
  fn: (...args: Args) => R,
): (...args: Args) => R {
  const ref = useRef(fn);
  useEffect(() => {
    ref.current = fn;
  });
  return useCallback((...args: Args) => ref.current(...args), []);
}
