// However many pages a site has, the ring around it must fit: nothing under the middle, nothing past the edge, no tile on another.
import { expect, it } from 'vitest';
import { rings } from '../web/src/visuals.tsx';

const SIZES = {
  computer: [96, 84, 72, 62, 54, 46, 38, 30, 24],
  phone: [58, 50, 42, 34, 28, 22, 17],
  dots: [30, 25, 21, 18, 15, 12, 10, 8],
};
it('fits 1, 3, 22, 80 and 200 pages around the middle, on a computer and a phone', () => {
  for (const [half, sun, sizes] of [
    [263, 86, SIZES.computer],
    [172, 52, SIZES.phone],
    [263, 86, SIZES.dots],
    [172, 52, SIZES.dots],
  ] as [number, number, number[]][])
    for (const n of [1, 2, 3, 22, 80, 200]) {
      const tile = sizes.find((s) => rings(n, s, half, sun))!;
      expect(tile, `${n} pages at ${half}`).toBeTruthy();
      const l = rings(n, tile, half, sun)!;
      expect(l.reduce((a, b) => a + b.c, 0)).toBe(n);
      for (const { r, c } of l) {
        expect(r - tile / 2).toBeGreaterThanOrEqual(sun);
        expect(r + tile / 2).toBeLessThanOrEqual(half);
        if (c > 1) expect(2 * r * Math.sin(Math.PI / c), `${n} pages, tile ${tile}`).toBeGreaterThan(tile);
      }
    }
});
