/** "Add photo" on a Wisdom page's plate, seen by the owner only (WisdomPlate decides). */
import React, { useRef } from 'react';
import { Button } from '../../components/shared/Button';
import { usePhotoEditor } from '../../components/shared/usePhotoEditor';
import { useSaveWisdomPhoto } from './wisdomPhotos';

/** The plate's own shape, so what is framed is what shows. */
const PLATE_ASPECT = 5 / 6;

const WisdomPhotoButton: React.FC<{ pageId: string; hasPhoto: boolean }> = ({ pageId, hasPhoto }) => {
  const input = useRef<HTMLInputElement>(null);
  const { editPhoto, photoEditor } = usePhotoEditor({ aspect: PLATE_ASPECT, centreFace: false });
  const save = useSaveWisdomPhoto(pageId);
  const pick = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const picked = event.target.files?.[0];
    event.target.value = '';
    const photo = await editPhoto(picked);
    if (photo) save.mutate(photo);
  };
  return (
    <div className="plate-owner">
      <input ref={input} type="file" accept="image/*" className="sr-only" tabIndex={-1} aria-label="Choose a photo" onChange={pick} />
      <Button variant="secondary" size="sm" disabled={save.isPending} onClick={() => input.current?.click()}>
        {save.isPending ? 'Saving' : hasPhoto ? 'Change photo' : 'Add photo'}
      </Button>
      {hasPhoto && !save.isPending && (
        <Button variant="secondary" size="sm" onClick={() => save.mutate(null)}>Take off</Button>
      )}
      {save.isError && <p role="alert" className="plate-owner-said">The photo was not saved. Try again.</p>}
      {photoEditor}
    </div>
  );
};

export default WisdomPhotoButton;
