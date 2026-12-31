import { useCallback, useRef } from 'react';

// For fe-core's SearcherPane, which keeps the first handlers it is given.
export default function useLatestCallback(fn) {
  const latest = useRef(fn);
  latest.current = fn;
  return useCallback((...args) => latest.current(...args), []);
}
