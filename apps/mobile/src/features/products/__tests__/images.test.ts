import { base64ToBytes, productImagePath } from '@/features/products/images';

jest.mock('expo-image-picker', () => ({}));
jest.mock('expo-image-manipulator', () => ({ ImageManipulator: {}, SaveFormat: { JPEG: 'jpeg' } }));

describe('productImagePath', () => {
  it('matches the shape the database validates: <product id>/<timestamp>.jpg', () => {
    const id = '8c5f1c2e-1111-4222-8333-444455556666';
    const path = productImagePath(id, 1765100000000);
    expect(path).toBe(`${id}/1765100000000.jpg`);
    expect(new RegExp(`^${id}/[0-9]+\\.(jpg|jpeg|png|webp)$`).test(path)).toBe(true);
  });
});

describe('base64ToBytes', () => {
  it('decodes into the original bytes', () => {
    // "JFIF" header bytes of a JPEG, base64-encoded
    expect(Array.from(base64ToBytes('/9j/4A=='))).toEqual([0xff, 0xd8, 0xff, 0xe0]);
  });
});
