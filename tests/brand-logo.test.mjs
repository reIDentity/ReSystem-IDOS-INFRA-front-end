import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

const read = path => fs.readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test('Logo uses the Investment lockup for both tones', () => {
  const logo = read('src/components/Logo.tsx');
  assert.match(logo, /\/images\/brand\/investment-logo\.svg/);
  assert.match(logo, /\/images\/brand\/investment-logo-light\.svg/);
  assert.doesNotMatch(logo, /images\/figma|System Investment/);
});

test('cropped logo files keep the artwork and drop the badge', () => {
  const badge = read('public/images/brand/investment-logo-badge.svg');
  const dark = read('public/images/brand/investment-logo.svg');
  const light = read('public/images/brand/investment-logo-light.svg');
  assert.match(badge, /viewBox="0 0 74 20"/);
  for (const svg of [dark, light]) {
    assert.match(svg, /viewBox="5\.9 6\.0 61\.17 7\.53"/);
    assert.doesNotMatch(svg, /stroke="#F6F6F6"|<script|<image|href=/);
    assert.equal((svg.match(/fill="#0091FF"/g) || []).length, 12);
  }
  assert.match(dark, /fill="#454545"/);
  assert.doesNotMatch(light, /#454545/);
});
