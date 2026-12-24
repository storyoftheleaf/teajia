// Scroll the window back to a saved position once the page is tall enough to
// hold it. A page that loads its words and photographs after it mounts (a
// story, a lazily filled list) is short for its first frames, so one
// scrollTo lands short; this keeps trying for a moment, and stops as soon as
// the reader scrolls themselves.
export function restoreWindowScroll(target: number, options: { timeoutMs?: number } = {}): () => void {
  const deadline = Date.now() + (options.timeoutMs ?? 3000);
  let frame = 0;
  let stopped = false;
  const stop = () => {
    stopped = true;
    cancelAnimationFrame(frame);
    window.removeEventListener('wheel', stop);
    window.removeEventListener('touchstart', stop);
    window.removeEventListener('keydown', stop);
    window.removeEventListener('pointerdown', stop);
  };
  window.addEventListener('wheel', stop, { passive: true });
  window.addEventListener('touchstart', stop, { passive: true });
  window.addEventListener('keydown', stop);
  window.addEventListener('pointerdown', stop, { passive: true });
  const attempt = () => {
    if (stopped) return;
    // Root CSS smooths ordinary links. Animating every retry would keep
    // moving the page after Back, even as the reader focuses another link.
    window.scrollTo({ left: 0, top: target, behavior: 'instant' });
    if (Math.abs(window.scrollY - target) <= 2 || Date.now() > deadline) { stop(); return; }
    frame = requestAnimationFrame(attempt);
  };
  frame = requestAnimationFrame(attempt);
  return stop;
}
