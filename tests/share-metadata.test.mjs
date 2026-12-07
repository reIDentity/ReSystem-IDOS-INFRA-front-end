import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { clientRenderer } from './client-renderer.mjs';

const origin = 'https://resystem-idos-infra-front-end.vercel.app';
const read = path => fs.readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const share = clientRenderer().load('src/lib/share-metadata.ts');
const plain = value => JSON.parse(JSON.stringify(value));

// Execute the real route modules; only fonts, server reads and components are mocked.
function routeMetadata(path) {
  const mocks = { 'next/font/local': { __esModule: true, default: () => ({ variable: '' }) }, 'next/server': { connection: async () => {} } };
  for (const [, name] of read(path).matchAll(/from "(@\/(?:components|lib\/platform)\/[^"]+)"/g)) mocks[name] = {};
  return clientRenderer(mocks).load(path).metadata;
}

test('root metadata supplies complete share tags on the live domain, without a canonical children would inherit', () => {
  const root = routeMetadata('src/app/layout.tsx');
  assert.equal(root.metadataBase.toString(), `${origin}/`);
  assert.equal(root.description, share.SHARE_DESCRIPTION);
  assert.equal(root.openGraph.title, 'reSystem Investment — Own project fractions');
  assert.equal(root.openGraph.description, share.SHARE_DESCRIPTION);
  assert.equal(root.openGraph.siteName, 'reSystem Investment');
  assert.equal(root.openGraph.type, 'website');
  assert.equal(root.openGraph.locale, 'en_US');
  assert.equal(root.twitter.card, 'summary_large_image');
  for (const image of [root.openGraph.images[0], root.twitter.images[0]]) {
    assert.equal(image.url, `${origin}/images/social-share.png`);
    assert.equal(image.width, 1200); assert.equal(image.height, 630);
    assert.equal(image.type, 'image/png');
    assert.match(image.alt, /reSystem Investment logo/);
  }
  assert.equal(root.alternates, undefined);
  assert.equal(root.openGraph.url, undefined);
});

test('the landing page sets its own canonical and og:url without dropping the image or other shared tags', () => {
  const home = routeMetadata('src/app/page.tsx');
  assert.equal(home.alternates.canonical, '/');
  assert.deepEqual(plain(home.openGraph), { ...plain(share.shareOpenGraph), url: '/' });
  assert.equal(home.twitter, undefined);
});

test('sign-in and private investor routes only ever inherit the fixed share tags', () => {
  const invest = routeMetadata('src/app/invest/layout.tsx');
  assert.deepEqual(Object.keys(invest).sort(), ['description', 'title']);
  const files = fs.readdirSync(new URL('../src/app/invest/', import.meta.url), { recursive: true }).filter(name => /\.tsx?$/.test(name) && name !== 'layout.tsx');
  assert.ok(files.length > 10);
  for (const name of files) assert.doesNotMatch(read(`src/app/invest/${name}`), /generateMetadata|export const metadata|openGraph/, name);
});

test('share copy fits previews and makes no return, price, guarantee or regulatory claims', () => {
  assert.ok(share.SHARE_TITLE.length <= 60);
  assert.ok(share.SHARE_DESCRIPTION.length <= 160);
  for (const copy of [share.SHARE_TITLE, share.SHARE_DESCRIPTION, share.SHARE_IMAGE.alt]) {
    assert.doesNotMatch(copy, /return|yield|profit|earn|reward|revenue|income|price|guarantee|partner|regulat|licen[cs]|\d|%|\$/i);
  }
});

test('the share image is a small 1200x630 PNG served as a public file outside the sign-in proxy', () => {
  const image = fs.readFileSync(new URL('../public/images/social-share.png', import.meta.url));
  assert.equal(image.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
  assert.equal(image.readUInt32BE(16), share.SHARE_IMAGE.width);
  assert.equal(image.readUInt32BE(20), share.SHARE_IMAGE.height);
  assert.ok(image.length < 300 * 1024);
  // The sign-in gate covers /invest only; the referral-link matcher never runs for public images.
  assert.match(read('src/proxy.ts'), /matcher: \[\s*"\/invest\/:path\*",/);
  assert.match(read('src/proxy.ts'), /\(\?!invest\/\|api\/\|_next\/\|images\//);
});

test('the sitemap lists live-domain addresses even when the sign-in origin differs', async () => {
  const sitemap = clientRenderer({
    'next/server': { connection: async () => {} },
    '@/lib/platform/public-project-server': { getPublicCatalogue: async () => [{ id: 'example' }], publicSiteOrigin: () => 'https://sign-in.example.invalid' },
    '@/lib/platform/public-project': { catalogueProjectPath: () => '/projects/example' },
  }).load('src/app/sitemap.ts');
  assert.deepEqual(plain(await sitemap.default()).map(entry => entry.url), [`${origin}/`, `${origin}/projects/example`]);
});
