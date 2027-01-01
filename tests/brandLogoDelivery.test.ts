import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import express from 'express';
import { createBrandLogoHandler, embeddedLogoImage, embeddedLogoUrl } from '../src/lib/brandLogoDelivery.ts';

test('embedded PNG gets a stable content-specific URL and original bytes', () => {
  const bytes = Buffer.from([137, 80, 78, 71, 0, 1, 2]);
  const logo = `data:image/png;base64,${bytes.toString('base64')}`;
  const url = embeddedLogoUrl(logo);
  assert.match(url!, /^\/media\/brand-logo\/[a-f0-9]{64}$/);
  assert.equal(embeddedLogoUrl(logo), url);
  assert.notEqual(embeddedLogoUrl('data:image/png;base64,YWJj'), url);
  assert.deepEqual(embeddedLogoImage(logo), { mime: 'image/png', bytes });
});

test('external URLs and unsupported values remain unconverted', () => {
  for (const value of ['', null, undefined, '/logo.png', 'https://example.com/logo.png',
    'data:image/svg+xml;base64,YWJj', 'data:image/png;base64,invalid!']) {
    assert.equal(embeddedLogoUrl(value), null);
    assert.equal(embeddedLogoImage(value), null);
  }
});

test('supported raster formats retain their MIME type', () => {
  for (const mime of ['image/png', 'image/jpeg', 'image/webp', 'image/gif']) {
    const logo = `data:${mime};base64,YWJj`;
    assert.ok(embeddedLogoUrl(logo));
    assert.equal(embeddedLogoImage(logo)?.mime, mime);
    assert.equal(embeddedLogoImage(logo)?.bytes.toString(), 'abc');
  }
});

test('the logo route serves the matching image and rejects obsolete versions', async (t) => {
  let logo = 'data:image/png;base64,YWJj';
  const app = express();
  app.get('/media/brand-logo/:version', createBrandLogoHandler(async () => logo));
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise<void>((resolve, reject) => server.close((err) => err ? reject(err) : resolve())));
  const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const oldUrl = embeddedLogoUrl(logo)!;
  const response = await fetch(origin + oldUrl);
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type') || '', /^image\/png/);
  assert.match(response.headers.get('cache-control') || '', /immutable/);
  assert.equal(await response.text(), 'abc');
  logo = 'data:image/png;base64,ZGVm';
  const obsolete = await fetch(origin + oldUrl);
  assert.equal(obsolete.status, 404);
  assert.equal(obsolete.headers.get('cache-control'), 'no-store');
  const current = await fetch(origin + embeddedLogoUrl(logo));
  assert.equal(current.status, 200);
  assert.equal(await current.text(), 'def');
});
