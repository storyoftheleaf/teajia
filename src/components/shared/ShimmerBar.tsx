import React from 'react';

/** One outline shape. `.shimmer-warm` carries the soft gold sweep that says words are on their way. */
export const ShimmerBar: React.FC<{ className?: string; style?: React.CSSProperties }> = ({ className = '', style }) => (
  <div aria-hidden="true" className={`shimmer-warm ${className}`} style={style} />
);
