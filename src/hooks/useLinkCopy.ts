import { useCallback, useEffect, useRef, useState } from 'react';

/** Tie feedback to the link actually copied. A delayed clipboard prompt must
 * not replace a newer choice or confirm a different invitation. */
export function useLinkCopy() {
  const [result, setResult] = useState<{ url: string; copied: boolean } | null>(null);
  const latest = useRef(0);

  const reset = useCallback(() => {
    latest.current += 1;
    setResult(null);
  }, []);

  const copy = useCallback(async (url: string) => {
    const attempt = ++latest.current;
    setResult(null);
    try {
      await navigator.clipboard.writeText(url);
      if (attempt === latest.current) setResult({ url, copied: true });
      return true;
    } catch {
      if (attempt === latest.current) setResult({ url, copied: false });
      return false;
    }
  }, []);

  useEffect(() => {
    if (!result?.copied) return;
    const timer = window.setTimeout(() => setResult(current => current === result ? null : current), 2000);
    return () => window.clearTimeout(timer);
  }, [result]);

  return {
    copy, reset,
    copiedUrl: result?.copied ? result.url : null,
    manualUrl: result && !result.copied ? result.url : null,
  };
}
