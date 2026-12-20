import { useLayoutEffect, useRef } from 'react';

/** Each flex item is a whole descriptor. The dot lives in the gap, so showing
 * it never changes where the browser wraps the row. */
export function CharacterTerms({ labels, className, onChoose }: {
  labels: string[];
  className: string;
  onChoose?: (index: number) => void;
}) {
  const list = useRef<HTMLUListElement>(null);
  useLayoutEffect(() => {
    const root = list.current;
    if (!root) return;
    const items = Array.from(root.children) as HTMLLIElement[];
    const markLines = () => {
      const tops = items.map(item => item.offsetTop);
      items.forEach((item, index) => item.toggleAttribute('data-joined', index > 0 && tops[index] === tops[index - 1]));
    };
    markLines();
    const observer = new ResizeObserver(markLines);
    observer.observe(root);
    // A font can change term widths without changing the container dimensions.
    items.forEach(item => observer.observe(item));
    return () => observer.disconnect();
  }, [labels]);

  return (
    <ul className={`alcove-character-terms ${className}`} ref={list} role="list">
      {labels.map((label, index) => (
        <li key={`${label}-${index}`}>
          {index > 0 && <span className="alcove-character-dot" aria-hidden="true">·</span>}
          {onChoose ? <button type="button" className="alcove-term-btn" onClick={() => onChoose(index)}>{label}</button> : label}
        </li>
      ))}
    </ul>
  );
}
