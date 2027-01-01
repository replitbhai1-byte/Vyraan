import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveBrandLogoUrl, VYRAAN_EMBLEM } from '../src/lib/brandAssets.ts';

test('VYRAAN uses the supplied emblem for the default and former logo', () => {
  assert.equal(resolveBrandLogoUrl(''), VYRAAN_EMBLEM);
  assert.equal(resolveBrandLogoUrl('/media/brand-logo/98a6b738146694a31d05a1796cf73ad61c1fe2dc4929a16f74e7fb9a95bd568b'), VYRAAN_EMBLEM);
});

test('future custom logos are preserved', () => {
  assert.equal(resolveBrandLogoUrl('/custom-logo.png'), '/custom-logo.png');
  assert.equal(resolveBrandLogoUrl('', 'Other brand'), '');
});
