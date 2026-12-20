import { useEffect, useState } from 'react';

export function useCheckoutHoldExpired(deadlineMs: number) {
  const [expiredDeadline, setExpiredDeadline] = useState<number | null>(null);

  useEffect(() => {
    if (!Number.isFinite(deadlineMs)) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const checkDeadline = () => {
      const remaining = deadlineMs - Date.now();
      if (remaining <= 0) setExpiredDeadline(deadlineMs);
      else timer = setTimeout(checkDeadline, Math.min(remaining, 2_147_483_647));
    };
    checkDeadline();
    return () => clearTimeout(timer);
  }, [deadlineMs]);

  return deadlineMs === expiredDeadline || deadlineMs <= Date.now();
}
