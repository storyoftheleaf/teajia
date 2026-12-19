import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { describe, expect, it } from 'vitest';
import { faceVendorLine, fileNameWords, filterFaceVendors, orderFaceVendors, suggestVendorForFile, toFaceVendor, vendorFacePhoto, vendorInitials } from './vendorFaces';
import { VendorFace } from './VendorFace';
import { VendorFaceGallery } from './VendorFaceGallery';

describe('vendor faces', () => {
  it('shows the face first, then the shop, then the business card', () => {
    expect(vendorFacePhoto({ face_photo: 'face.jpg', storefront_photo: 'shop.jpg', business_card_photo: 'card.jpg' })).toBe('face.jpg');
    expect(vendorFacePhoto({ storefront_photo: 'shop.jpg', business_card_photo: 'card.jpg' })).toBe('shop.jpg');
    expect(vendorFacePhoto({ business_card_photo: 'card.jpg' })).toBe('card.jpg');
    expect(vendorFacePhoto({ face_photo: '', storefront_photo: null })).toBeUndefined();
    expect(vendorFacePhoto(undefined)).toBeUndefined();
  });

  it('only counts the vendor\'s own face as a face', () => {
    expect(toFaceVendor({ id: 'a', name: 'Master Bo', storefront_photo: 'shop.jpg' })).toMatchObject({ photo: 'shop.jpg', hasFace: false });
    expect(toFaceVendor({ id: 'a', name: 'Master Bo', face_photo: 'face.jpg' })).toMatchObject({ photo: 'face.jpg', hasFace: true });
  });

  it('narrows by name, shop, Chinese name or country', () => {
    const vendors = [
      toFaceVendor({ id: '1', name: 'Master Bo', company: 'Bo Tea House', country: 'China' }),
      toFaceVendor({ id: '2', name: 'Lin', chinese_name: '林', country: 'Taiwan' }),
    ];
    expect(filterFaceVendors(vendors, 'tea house').map(v => v.id)).toEqual(['1']);
    expect(filterFaceVendors(vendors, '林').map(v => v.id)).toEqual(['2']);
    expect(filterFaceVendors(vendors, 'taiwan').map(v => v.id)).toEqual(['2']);
    expect(filterFaceVendors(vendors, '  ')).toHaveLength(2);
  });

  it('finds a vendor by V code and shows the Chinese name under the face', () => {
    const pin = toFaceVendor({ id: '34', name: 'Pin Zhi Jia', chinese_name: '品之家', country: 'China', vendor_short_code: 'V34' });
    const song = toFaceVendor({ id: '33', name: 'Song Shang Pin', chinese_name: '宋上品', company: 'Song Shang Pin', vendorCode: 'V33' });
    expect(pin.code).toBe('V34');
    expect(filterFaceVendors([pin, song], 'v34').map(v => v.id)).toEqual(['34']);
    expect(filterFaceVendors([pin, song], 'V3')).toHaveLength(0);
    expect(faceVendorLine(pin)).toBe('品之家 · China');
    expect(faceVendorLine(song)).toBe('宋上品');
  });

  it('puts the vendors with a photo first, each group in name order', () => {
    const { withPhoto, withoutPhoto } = orderFaceVendors([
      toFaceVendor({ name: 'Zhang' }),
      toFaceVendor({ name: 'Wu', face_photo: 'w.jpg' }),
      toFaceVendor({ name: 'Bo', storefront_photo: 'b.jpg' }),
      toFaceVendor({ name: 'An' }),
    ]);
    expect(withPhoto.map(v => v.name)).toEqual(['Bo', 'Wu']);
    expect(withoutPhoto.map(v => v.name)).toEqual(['An', 'Zhang']);
  });

  it('falls back to initials when there is no photo', () => {
    expect(vendorInitials('Master Bo')).toBe('MB');
    expect(vendorInitials('Lin')).toBe('LI');
    expect(vendorInitials('')).toBe('·');
    const html = renderToStaticMarkup(<VendorFace name="Master Bo" />);
    expect(html).toContain('MB');
    expect(html).not.toContain('<img');
  });

  it('renders the face when there is one', () => {
    const html = renderToStaticMarkup(<VendorFace name="Master Bo" photo="https://img.example/face.jpg" shape="tile" />);
    expect(html).toContain('<img');
    expect(html).toContain('alt="Master Bo"');
  });

  it('puts the vendors still needing a face first, links each face to its vendor, and offers a camera on every tile', () => {
    const html = renderToStaticMarkup(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter>
          <VendorFaceGallery vendors={[
            toFaceVendor({ id: 'v1', name: 'Zhang' }),
            toFaceVendor({ id: 'v2', name: 'Wu', face_photo: 'https://img.example/w.jpg' }),
          ]} />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(html.indexOf('Zhang')).toBeLessThan(html.indexOf('Wu'));
    expect(html).toContain('With a face');
    expect(html).toContain('href="/admin/vendors/v1"');
    expect(html).toContain('href="/admin/vendors/v2"');
    expect(html).toContain('No photo yet');
    expect(html).toContain('One vendor has no face photo yet');
    expect(html).toContain('Add face photo: Zhang');
    expect(html).toContain('Change face photo: Wu');
    // A face already there can be reframed from the grid itself; a tile with nothing to frame cannot.
    expect(html).toContain('Crop and reposition: Wu');
    expect(html).not.toContain('Crop and reposition: Zhang');
  });

  it('reads a photo file name as words', () => {
    expect(fileNameWords('huang-wei-weeee36.jpeg')).toEqual(['huang', 'wei', 'weeee36']);
    expect(fileNameWords('林 老师.JPG')).toEqual(['林', '老师']);
  });

  it('points a face at the one vendor its file name names, and at nobody when it is unclear', () => {
    const vendors = [
      toFaceVendor({ id: 'hw', name: 'Huang Wei' }),
      toFaceVendor({ id: 'hl', name: 'Huang Li' }),
      toFaceVendor({ id: 'lin', name: 'Teacher Lin', chinese_name: '林老师' }),
    ];
    expect(suggestVendorForFile('huang-wei-weeee36.jpg', vendors)?.id).toBe('hw');
    expect(suggestVendorForFile('林老师.jpg', vendors)?.id).toBe('lin');
    expect(suggestVendorForFile('huang.jpg', vendors)).toBeUndefined();
    expect(suggestVendorForFile('IMG_2041.jpg', vendors)).toBeUndefined();
  });

  it('offers a tray for placing a batch of faces above the vendors', () => {
    const html = renderToStaticMarkup(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter>
          <VendorFaceGallery vendors={[toFaceVendor({ id: 'v1', name: 'Zhang' })]} />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(html).toContain('data-testid="face-tray"');
    expect(html).toContain('Add photos to place');
    expect(html).toContain('multiple');
    expect(html.indexOf('face-tray')).toBeLessThan(html.indexOf('face-tile-v1'));
  });
});

describe('face photo files', () => {
  it('takes HEIC photos even when the computer gives them no type', async () => {
    const { looksLikePhoto, looksLikeHeic } = await import('./facePhotoFile');
    expect(looksLikePhoto({ name: 'IMG_4321.HEIC', type: '' })).toBe(true);
    expect(looksLikeHeic({ name: 'IMG_4321.HEIC', type: '' })).toBe(true);
    expect(looksLikeHeic({ name: 'face.jpg', type: 'image/heic' })).toBe(true);
    expect(looksLikeHeic({ name: 'face.jpg', type: 'image/jpeg' })).toBe(false);
    expect(looksLikePhoto({ name: 'notes.pdf', type: 'application/pdf' })).toBe(false);
  });
});

describe('pasted face photos', () => {
  it('gives each copied picture its own name and leaves copied files and text alone', async () => {
    const { pastedPhotos } = await import('./facePhotoFile');
    const shot = new File(['x'], 'image.png', { type: 'image/png' });
    const named = new File(['y'], 'huang-wei.jpg', { type: 'image/jpeg' });
    const text = new File(['z'], 'notes.txt', { type: 'text/plain' });
    const data = { files: [shot, named, text], items: [] } as unknown as DataTransfer;
    const out = pastedPhotos(data);
    expect(out).toHaveLength(2);
    expect(out[0].name).toMatch(/^pasted-\d+-\d+\.png$/);
    expect(out[1].name).toBe('huang-wei.jpg');
    expect(pastedPhotos(null)).toEqual([]);
  });
});
