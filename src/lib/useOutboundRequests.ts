import { useEffect, useState } from 'react';

const DATA_INITIATORS = new Set(['fetch', 'xmlhttprequest', 'beacon']);

/**
 * Counts fetch/XHR/beacon requests this page sent to another origin. Uploading
 * a document would need one of these, so zero means nothing left the browser.
 * (The CSP `connect-src 'none'` blocks them in production as well.)
 */
export function useOutboundRequests(): number {
  const [count, setCount] = useState(0);

  useEffect(() => {
    if (typeof PerformanceObserver === 'undefined') return;
    const isOutbound = (entry: PerformanceEntry) => {
      const resource = entry as PerformanceResourceTiming;
      if (!DATA_INITIATORS.has(resource.initiatorType)) return false;
      try {
        return new URL(entry.name, location.href).origin !== location.origin;
      } catch {
        return false;
      }
    };

    setCount(performance.getEntriesByType('resource').filter(isOutbound).length);
    const observer = new PerformanceObserver((list) => {
      const added = list.getEntries().filter(isOutbound).length;
      if (added > 0) setCount((n) => n + added);
    });
    try {
      observer.observe({ type: 'resource', buffered: false });
    } catch {
      return;
    }
    return () => observer.disconnect();
  }, []);

  return count;
}
