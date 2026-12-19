import { describe, expect, it } from 'vitest';
import { readPhotoRoles } from './photoPlaces';

describe('photo places', () => {
  it('keeps only known places on a photo', () => {
    expect(readPhotoRoles('{"a":"label","b":"teapot","":"cup"}')).toEqual({ a: 'label' });
    expect(readPhotoRoles('not json')).toEqual({});
    expect(readPhotoRoles(['label'])).toEqual({});
  });
});
