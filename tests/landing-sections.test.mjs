import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

const read = path => fs.readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test('landing page omits the ecosystem, stats, why-invest, money-flow and calculator sections', () => {
  const page = read('src/app/page.tsx');
  for (const name of ['Ecosystem', 'Stats', 'WhyInvest', 'MoneyFlow', 'Calculator']) assert.doesNotMatch(page, new RegExp(`<${name}\\b`));
  for (const name of ['Hero', 'Products', 'Compare', 'HowItWorks', 'Faq', 'CtaBanner']) assert.match(page, new RegExp(`<${name} />`));
});

test('no navigation points at a removed section', () => {
  for (const file of ['src/components/Header.tsx', 'src/components/Hero.tsx', 'src/components/Footer.tsx']) {
    assert.doesNotMatch(read(file), /href="#(?:why|how-much|money-flow)"/, file);
  }
});

test('header link width rules match the number of header links', () => {
  const links = [...read('src/components/Header.tsx').matchAll(/\{ label: "[^"]+", href: "#[^"]+" \}/g)].length;
  const slots = [...read('src/app/design.css').matchAll(/\.header-nav a:nth-child\((\d+)\)/g)].map(match => Number(match[1]));
  assert.equal(links, 4);
  assert.deepEqual([...new Set(slots)].sort(), [1, 2, 3, 4]);
});

test('footer has no reSystem or re-branded items and links only to this page and the policies', () => {
  const footer = read('src/components/Footer.tsx');
  assert.doesNotMatch(footer, /ReSuit|RePatner|ReProduct|reEcosystem|reECOSYSTEM|Resystem\.org|>Resystem<|Members|News & Press/);
  const hrefs = [...footer.matchAll(/href: "([^"]+)"/g)].map(match => match[1]);
  assert.deepEqual(hrefs.filter(href => href.startsWith('#')), ['#where', '#advantages', '#how-it-works', '#faq']);
  assert.ok(hrefs.filter(href => !href.startsWith('#')).every(href => /\/(privacy-policy|terms-condition|cookie-policy)$/.test(href)));
});

test('titles, share text and landing copy do not mention reSystem', () => {
  for (const file of ['src/app/layout.tsx', 'src/app/invest/layout.tsx', 'src/app/projects/[slug]/page.tsx', 'src/lib/share-metadata.ts', 'src/components/Hero.tsx', 'src/components/Compare.tsx', 'src/components/Footer.tsx', 'docs/design/social-share-image.html']) {
    assert.doesNotMatch(read(file), /reSystem|System Investment/, file);
  }
});

test('wipe reveals clip an inner curtain, never the observed element', () => {
  const css = read('src/app/globals.css');
  assert.match(read('src/components/Reveal.tsx'), /variant === "wipe" \? <div className="reveal-wipe-curtain">/);
  assert.doesNotMatch(css, /\[data-reveal="wipe"\]\s*\{[^}]*clip-path/);
  assert.match(css, /\[data-reveal="wipe"\]\[data-in="true"\] > \.reveal-wipe-curtain \{[^}]*clip-path: inset\(0 0 0 0[^}]*transform: none/);
});
