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
