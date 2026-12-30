import React from 'react';
import { Outlet } from 'react-router-dom';
import { ACCENTS, ImmersiveRoot, ReadRoomBar, useImmersiveChrome, useReadingProgress } from '../read/immersive';

/**
 * The room every /wisdom page sits in: Read's own ground, top bar and shelf
 * row, the same as Stories and Lessons, so Wisdom looks like the rest of Read
 * (Adrian, 2026-12-02: "wisdom needs the header like the rest in read and look
 * like it"). The pages inside keep their own reference layout.
 */
const WisdomRoom: React.FC = () => {
  useImmersiveChrome(ACCENTS[0]);
  const progress = useReadingProgress();
  return (
    <ImmersiveRoot>
      <ReadRoomBar here="wisdom" progress={progress} />
      <div style={{ position: 'relative', zIndex: 1 }}>
        {/* The room's gutter, the same as Stories' and Lessons' columns, named so `page-bleed` can reach the edges. */}
        <div style={{ '--main-pad-x': 'clamp(24px,5vw,56px)', padding: '0 var(--main-pad-x)' } as React.CSSProperties}>
          <Outlet />
        </div>
      </div>
    </ImmersiveRoot>
  );
};

export default WisdomRoom;
