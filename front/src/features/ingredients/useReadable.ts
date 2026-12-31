import { useEffect, useState } from "react";

const UNREAD_MS = 600;

/**
 * Whether `state` has been in view long enough to be read. Until then nothing may check it: the second tap of a double
 * tap, or one meant for what was there before, would check it unread.
 */
export function useReadable(state: string): boolean {
  const [readableState, setReadableState] = useState<string>();
  useEffect(() => {
    const timer = setTimeout(() => setReadableState(state), UNREAD_MS);
    return () => clearTimeout(timer);
  }, [state]);
  return readableState === state;
}
