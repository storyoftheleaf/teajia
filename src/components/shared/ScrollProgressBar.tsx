import React from 'react';
import { motion, useScroll, useSpring } from 'framer-motion';
import { shopTagAt } from '../../../shared/shopTagPath';

/** Reading pages carry their own; the shop is a list, and its bar already has one gold line (Adrian, 2026-12-23).
 *  Manage scrolls inside its own panes, so the line would stand full there and mean nothing. */
export const shouldShowGlobalScrollProgress = (pathname: string) =>
  !pathname.startsWith('/admin') && pathname !== '/shop' && !shopTagAt(pathname) && !pathname.startsWith('/store/') && pathname !== '/read' && !pathname.startsWith('/read/');

/** Thin gold progress bar fixed at the top of the viewport. */
export const ScrollProgressBar: React.FC = () => {
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, { stiffness: 100, damping: 30, restDelta: 0.001 });

  return (
    <motion.div
      className="fixed top-[var(--bar-top)] left-0 right-0 h-[2px] bg-tea-gold/80 origin-left z-priority"
      style={{ scaleX }}
    />
  );
};
