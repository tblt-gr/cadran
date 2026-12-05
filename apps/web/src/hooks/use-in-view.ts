import { useEffect, useRef, useState } from 'react';

/**
 * True once the element has entered the viewport, and for good: a card that was seen keeps its data.
 * Where the platform has no IntersectionObserver the element counts as visible.
 */
export function useInView<T extends Element>() {
  const ref = useRef<T>(null);
  const [seen, setSeen] = useState(() => typeof IntersectionObserver === 'undefined');

  useEffect(() => {
    const node = ref.current;
    if (seen || node === null) return undefined;
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) setSeen(true);
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, [seen]);

  return { ref, seen };
}
