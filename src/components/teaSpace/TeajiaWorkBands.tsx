import React from 'react';
import { Link } from 'react-router-dom';
import { BandLine, BandPhoto, BandRun, SplitBand } from './TeaSpaceBands';
import { isTeajiaWork, useTeaSpaces } from '../../lib/teaHousesApi';
import { mediaUrl } from '../../lib/mediaUrl';
import { teaSpacePath } from '../../pages/teaHouses/teaSpacePath';

/**
 * Teajia's work at houses of their own (Intaaya first), one photographed band
 * each, read from the tea space records: the space's cover photograph, its
 * name and area, what Teajia brought to it, and a way to its own page. No
 * words of its own: every line is the record's or TeaSpacePage's.
 */
export const TeajiaWorkBands: React.FC = () => {
  const spaces = useTeaSpaces();
  const work = (spaces.data?.spaces ?? []).filter(isTeajiaWork).filter(space => space.photos[0]);
  if (work.length === 0) return null;
  return (
    <BandRun>
      {work.map(space => (
        <SplitBand
          key={space.id}
          kicker={['Set up by Teajia', space.area].filter(Boolean).join(' · ')}
          title={<Link to={teaSpacePath(space.id)} className="tap-target">{space.name}</Link>}
          level={2}
          media={<BandPhoto src={mediaUrl(space.photos[0])} />}
        >
          <div data-testid="teajia-work-band">
            {(space.teajia ?? space.line) && <BandLine>{space.teajia ?? space.line}</BandLine>}
            <p className="tsb-meta">
              <Link to={teaSpacePath(space.id)} className="tap-target inline-flex items-center">See the space</Link>
            </p>
          </div>
        </SplitBand>
      ))}
    </BandRun>
  );
};
