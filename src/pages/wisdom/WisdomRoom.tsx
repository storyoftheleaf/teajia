import React from 'react';
import { Outlet } from 'react-router-dom';
import { ReadShelves } from '../../components/shared/ReadShelves';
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
      <ReadRoomBar room="Wisdom" progress={progress} />
      <div style={{ position: 'relative', zIndex: 1 }}>
        <ReadShelves here="wisdom" />
        {/* The room's gutter, the same as Stories' and Lessons' columns. */}
        <div style={{ padding: '0 clamp(24px,5vw,56px)' }}>
          <Outlet />
        </div>
      </div>
    </ImmersiveRoot>
  );
};

export default WisdomRoom;
