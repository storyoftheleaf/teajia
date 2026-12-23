import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { mediaUrl } from '../../../lib/mediaUrl';
import { smallShopPhoto } from '../../../lib/smallShopPhoto';

interface AlcoveGalleryProps {
  allImages: string[];
  onExpandImage: (url: string) => void;
  itemName?: string;
  layout?: 'card' | 'page';
  squarePage?: boolean;
  featured?: boolean;
  addPhoto?: React.ReactNode;
  /** Thumbnails that follow the shop's own in the same strip, before the add tile. */
  trailing?: React.ReactNode;
  /** Where the small photos go instead of beside the large one: a tea's row under its facts on a laptop (Folio, 2026-12-17). Tapping one shows it in the large place; the row never moves. */
  thumbsInto?: HTMLElement | null;
  /** A photo shown cut out along its own edge when it stands in the large place (the cup). */
  cutout?: { photo: string; cutout: string } | null;
}

export const AlcoveGallery: React.FC<AlcoveGalleryProps> = ({
  allImages,
  onExpandImage,
  itemName = '',
  layout = 'card',
  squarePage = false,
  featured = false,
  addPhoto,
  trailing,
  thumbsInto,
  cutout,
}) => {
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  if (allImages.length === 0) return null;

  const imageUrls = allImages.map(url => mediaUrl(url));

  const altFor = (i: number) =>
    i === 0
      ? itemName
      : itemName
        ? `${itemName}, view ${i + 1}`
        : '';

  if (featured) {
    const activeIndex = Math.max(0, imageUrls.indexOf(selectedImage ?? ''));
    const activeUrl = imageUrls[activeIndex];
    return (
      <div className="alcove-gallery mx-auto w-full max-w-lg px-3 pt-3">
        <button
          type="button"
          className="alcove-thumb-btn-single !h-auto aspect-square bg-tea-surface"
          aria-label={`Enlarge photo ${activeIndex + 1} of ${itemName}`}
          onClick={() => onExpandImage(activeUrl)}
        >
          <img src={activeUrl} alt={altFor(activeIndex)} className="alcove-thumb-img !object-contain" />
        </button>
        {(imageUrls.length > 1 || addPhoto) && (
          <div role="group" aria-label="Product photos" className="alcove-featured-thumbnails mt-3 flex flex-wrap justify-center gap-2">
            {imageUrls.map((url, i) => (
              <button
                key={i}
                type="button"
                aria-label={`Show photo ${i + 1} of ${itemName}`}
                aria-pressed={i === activeIndex}
                onClick={() => setSelectedImage(url)}
                className={`alcove-thumb-btn w-16 !flex-none !border !border-solid ${i === activeIndex ? '!border-tea-gold' : '!border-tea-border'}`}
              >
                <img src={smallShopPhoto(url)} alt="" className="alcove-thumb-img" />
              </button>
            ))}
            {addPhoto}
          </div>
        )}
      </div>
    );
  }


  if (layout === 'page' && squarePage) {
    // First photo larger, every photo small beside it (Adrian, 2026-12-16, look 2).
    // The small photos stay where they are (Adrian, 2026-12-18: "the images should
    // stay where they are and not keep on swapping"): tapping one shows it in the
    // large place and marks it, and nothing in the row moves. The large one tapped
    // opens full size. Photos are shown as taken; the writing leads the page.
    const leadIndex = Math.max(0, selectedImage === null ? 0 : imageUrls.indexOf(selectedImage));
    const leadUrl = imageUrls[leadIndex];
    const leadCutout = cutout && allImages[leadIndex] === cutout.photo ? cutout.cutout : null;
    const thumbs = imageUrls.length > 1 ? imageUrls : [];
    const hasSide = thumbs.length > 0 || Boolean(addPhoto) || Boolean(trailing);
    const side = (
      <div role="group" aria-label="Photo thumbnails" className="alcove-page-gallery-thumbnails alcove-page-lead__side">
        {thumbs.map((url, index) => (
          <button
            key={`${index}-${url}`}
            type="button"
            className={`alcove-thumb-btn alcove-page-lead__thumb${index === leadIndex ? ' alcove-page-lead__thumb--showing' : ''}`}
            aria-label={`Show photo ${index + 1} of ${imageUrls.length} in the large place`}
            aria-pressed={index === leadIndex}
            onClick={() => setSelectedImage(url)}
          >
            <img src={smallShopPhoto(url)} alt="" loading="lazy" className="alcove-thumb-img !opacity-100" />
          </button>
        ))}
        {trailing}
        {addPhoto}
      </div>
    );

    return (
      <div className="alcove-gallery px-3 pt-3">
        <div role="group" aria-label="Product gallery" className={`alcove-page-lead ${hasSide && !thumbsInto ? 'alcove-page-lead--with-side' : ''}`}>
          <button
            type="button"
            className="alcove-thumb-btn-single !aspect-square !h-auto min-w-0"
            data-cutout={leadCutout ? '' : undefined}
            onClick={() => onExpandImage(leadUrl)}
            aria-label={itemName ? `View ${itemName} larger` : 'View photo larger'}
          >
            <img key={leadCutout ?? leadUrl} src={leadCutout ?? leadUrl} alt={altFor(leadIndex)} className="alcove-thumb-img !opacity-100" />
          </button>
          {hasSide && !thumbsInto && side}
          {hasSide && thumbsInto && createPortal(side, thumbsInto)}
        </div>
      </div>
    );
  }

  return (
    <div className="alcove-gallery px-3 pt-3 flex-shrink-0">
      {imageUrls.length === 1 ? (
        <button
          type="button"
          onClick={() => onExpandImage(imageUrls[0])}
          aria-label={itemName ? `View ${itemName} larger` : 'View image larger'}
          className="alcove-thumb-btn-single"
          data-shop-frame={layout === 'page' ? 'page' : undefined}
        >
          <img
            src={imageUrls[0]}
            alt={altFor(0)}
            loading="lazy"
            className="alcove-thumb-img"
          />
        </button>
      ) : (
        <div role="group" aria-label="Product gallery" className="flex flex-wrap justify-center gap-1">
          {imageUrls.map((img, i) => (
            <button
              key={i}
              type="button"
              onClick={() => onExpandImage(img)}
              aria-label={
                itemName ? `View ${itemName} image ${i + 1} larger` : `View image ${i + 1} larger`
              }
              className="alcove-thumb-btn"
            >
              <img src={img} alt={altFor(i)} loading="lazy" className="alcove-thumb-img" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
