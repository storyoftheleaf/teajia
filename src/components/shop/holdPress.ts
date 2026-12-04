/**
 * A press that is held: about half a second without lifting or sliding away.
 * A tap stays a tap. After a hold has fired, the click that follows lifting
 * the finger is swallowed once, so the hold does not also do what a tap does.
 */
export const HOLD_MS = 450;
const SLIDE_PX = 10;

export interface Hold {
  down: (x: number, y: number) => void;
  move: (x: number, y: number) => void;
  up: () => void;
  cancel: () => void;
  /** True once, for the click that ends a hold. */
  swallowClick: () => boolean;
}

export function createHold(onHold: () => void, delay = HOLD_MS): Hold {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let start: { x: number; y: number } | null = null;
  let held = false;
  const stop = () => {
    if (timer !== null) clearTimeout(timer);
    timer = null;
    start = null;
  };
  return {
    down(x, y) {
      stop();
      held = false;
      start = { x, y };
      timer = setTimeout(() => {
        timer = null;
        held = true;
        onHold();
      }, delay);
    },
    move(x, y) {
      // A finger that slides is scrolling the list, not holding the tile.
      if (start && Math.hypot(x - start.x, y - start.y) > SLIDE_PX) stop();
    },
    up: stop,
    cancel() {
      stop();
      held = false;
    },
    swallowClick() {
      const was = held;
      held = false;
      return was;
    },
  };
}
