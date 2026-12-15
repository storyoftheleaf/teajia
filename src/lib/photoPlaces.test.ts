import { describe, expect, it } from 'vitest';
import { carryPhotoPlace, photoInPlace, placePhoto, readPhotoRoles } from './photoPlaces';

describe('photo places', () => {
  it('keeps only known places on a photo', () => {
    expect(readPhotoRoles('{"a":"label","b":"teapot","":"cup"}')).toEqual({ a: 'label' });
    expect(readPhotoRoles('not json')).toEqual({});
    expect(readPhotoRoles(['label'])).toEqual({});
  });

  it('gives a place to one photo at a time and sends the last holder to Other', () => {
    const photos = ['a', 'b', 'c'];
    const roles = placePhoto({ a: 'leaf', gone: 'cup' }, photos, 'b', 'leaf');
    expect(roles).toEqual({ b: 'leaf' });
    expect(photoInPlace(roles, photos, 'leaf')).toBe('b');
    expect(placePhoto(roles, photos, 'b', null)).toEqual({});
  });

  it('carries a place to a reframed photo', () => {
    expect(carryPhotoPlace({ a: 'cup' }, 'a', 'a2')).toEqual({ a2: 'cup' });
  });
});
