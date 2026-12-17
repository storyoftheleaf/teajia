import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { mediaUrl } from '../../../lib/mediaUrl';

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
  /** Where the small photos go instead of beside the large one: a tea's row under its facts on a laptop (Folio, 2026-12-17). Tapping one still swaps it into the large place. */
  thumbsInto?: HTMLElement | null;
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
                <img src={url} alt="" className="alcove-thumb-img" />
              </button>
            ))}
            {addPhoto}
          </div>
        )}
      </div>
    );
  }


  if (layout === 'page' && squarePage) {
    // First photo larger, the rest beside it (Adrian, 2026-12-16, look 2): a
    // small photo tapped swaps into the large place, the large one tapped opens
    // full size. Photos are shown as taken; the writing leads the page.
    const leadIndex = Math.max(0, selectedImage === null ? 0 : imageUrls.indexOf(selectedImage));
    const leadUrl = imageUrls[leadIndex];
    const others = imageUrls.map((url, index) => ({ url, index })).filter(({ index }) => index !== leadIndex);
    const hasSide = others.length > 0 || Boolean(addPhoto) || Boolean(trailing);
    const side = (
      <div role="group" aria-label="Photo thumbnails" className="alcove-page-gallery-thumbnails alcove-page-lead__side">
        {others.map(({ url, index }) => (
          <button
            key={url}
            type="button"
            className="alcove-thumb-btn alcove-page-lead__thumb"
            aria-label={`Show photo ${index + 1} of ${imageUrls.length} in the large place`}
            onClick={() => setSelectedImage(url)}
          >
            <img src={url} alt="" loading="lazy" className="alcove-thumb-img !opacity-100" />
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
            onClick={() => onExpandImage(leadUrl)}
            aria-label={itemName ? `View ${itemName} larger` : 'View photo larger'}
          >
            <img src={leadUrl} alt={altFor(leadIndex)} className="alcove-thumb-img !opacity-100" />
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
