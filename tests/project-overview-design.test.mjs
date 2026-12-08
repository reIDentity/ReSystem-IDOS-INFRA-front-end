import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { JSDOM } from 'jsdom';
import { clientRenderer } from './client-renderer.mjs';

const id = 'd306fba1-1194-4791-9c96-73dc1ecac5b1';
const address = `0x${'ab'.repeat(20)}`;
const p = { id, title: 'Live project', description: 'Verified project description', maxFractions: '10000', contractAddress: address, media: [] };
const resource = data => ({ data, mutate() {} });
const assets = (native, usdt) => [
  { asset: 'REAED', decimals: 18, fundedAtomic: native, claimedTotalAtomic: '0', reserveAtomic: native },
  { asset: 'USDT', decimals: 6, fundedAtomic: usdt, claimedTotalAtomic: '0', reserveAtomic: usdt },
];
function series() {
  const dayAssets = amount => [
    { asset: 'REAED', decimals: 18, revenueAtomic: '0', perShareScaled: '0' },
    { asset: 'USDT', decimals: 6, revenueAtomic: amount, perShareScaled: '0' },
  ];
  return {
    status: 'available', chainId: 15324, source: 'confirmed canonical INFRA indexer', timezone: 'UTC',
    scale: (10n ** 27n).toString(), confirmedBlock: '500', blockHash: `0x${'cd'.repeat(32)}`, asOf: '2026-11-14T10:00:00Z',
    assets: ['REAED', 'USDT'].map(asset => ({ asset, decimals: asset === 'USDT' ? 6 : 18, todayAtomic: asset === 'USDT' ? '2000000' : '0', thisMonthAtomic: asset === 'USDT' ? '2000000' : '0', todayPerShareScaled: '0', monthPerShareScaled: '0', cumulativePerShareScaled: '0' })),
    days: Array.from({ length: 14 }, (_, i) => ({ date: `2026-11-${String(i + 1).padStart(2,'0')}`, assets: dayAssets(i === 13 ? '2000000' : '0') })),
  };
}
function render(extra = {}) {
  const { ProjectOverview } = clientRenderer({
    'next/image': props => { const image = {...props}; delete image.unoptimized; return React.createElement('img', image); },
    './InvestorUI': {
      CopyButton: ({ value }) => React.createElement('button', { 'data-copy-value': value }, 'Copy address'),
      DataState: () => null,
    },
  }).load('src/components/invest/ProjectOverview.tsx');
  const html = renderToStaticMarkup(React.createElement(ProjectOverview, {
    project: resource(p), state: resource({ totalSupply:'11', remainingSupply:'9989' }), revenue: resource({ assets:assets('3600000000000000000','1000000'), history:{status:'available',items:[]} }),
    supplyTotal:'10000', saleLimit:9989n, nativePrice:'90000000000000000000', usdtPrice:'25000000', issuedPercent:'0.11%', ...extra,
  }));
  const document = new JSDOM(html).window.document;
  return { html, document, text:document.body.textContent };
}
const section = (doc, label) => doc.querySelector(`[aria-label="${label}"]`);

test('the supplied inner-page hierarchy uses live prices, contract identity and safe contribution paths', () => {
  const { document, text } = render({ publicView:true, yourShares:'999', claimTotals:{REAED:999n,USDT:999n} });
  assert.deepEqual([...document.querySelectorAll(':scope > body > div > section, :scope > body > div > div > section')].map(s => s.getAttribute('aria-label')), [
    'Project introduction','Share pricing','Project share allocation','Project contract on INFRA',
  ]);
  assert.match(section(document,'Share pricing').textContent,/25 USDT per share/);
  assert.match(section(document,'Share pricing').textContent,/90/);
  assert.match(text,/9,989/);
  assert.doesNotMatch(text,/6,989|View as|Whitelisted user|999 shares|999 issued/);
  const contract = section(document,'Project contract on INFRA');
  assert.equal(contract.querySelector('a').href,`https://uat.scan.infraworld.org/address/${address}`);
  assert.equal(contract.querySelector('button').dataset.copyValue,address);
  assert.ok([...document.querySelectorAll('a')].filter(a=>/Sign in|Choose your shares/.test(a.textContent)).every(a=>a.getAttribute('href').includes(encodeURIComponent(id)) || a.getAttribute('href').includes(id)));
});

test('the shared overview exposes personal values only on the authenticated path', () => {
  const { document } = render({ yourShares:'42', ownsShares:true, claimTotals:{REAED:3600000000000000000n,USDT:1000000n} });
  assert.match(section(document,'Project introduction').textContent,/You own 42 shares/);
});

test('unavailable resources cannot display cached funding, prices, supply or a positive chart', () => {
  const { document, text } = render({ project:resource(p), state:{...resource({totalSupply:'11'}),error:new Error('unavailable')}, revenue:{...resource({assets:assets('999000000000000000000','999000000')}),error:new Error('unavailable')}, saleLimit:null,nativePrice:null,usdtPrice:undefined });
  assert.match(section(document,'Project introduction').textContent,/Availability unverified/);
  assert.doesNotMatch(text,/\$999|Confirmed on INFRA/);
  assert.doesNotMatch(text,/6,989|25 USDT per share/);
});

test('money flow, core features, why invest, revenue so far and how you earn are not shown', () => {
  const { document, text } = render({ revenue:resource({ assets:assets('3600000000000000000','1000000'),history:{status:'available',items:[]},series:series() }) });
  for (const label of ['Project money flow','Core features and reasons to invest','Revenue so far','How you earn']) assert.equal(section(document,label),null, label);
  assert.doesNotMatch(text,/Money flow|Core features|Why invest|Revenue so far|How you earn|No revenue trend|Revenue funded/);
});

test('IDOS and INFRA Global show their product details and why-buy points after share pricing', () => {
  for (const [projectId, title, first, reason] of [
    ['d940abd9-257c-4776-9bd3-38cf07208476', 'IDOS', 'One identity, every product', 'Limited supply'],
    ['ec716296-1b87-4df7-aa87-8e645ceffbee', 'INFRA Global', 'Stablecoin network provider', 'Earns from network activity'],
  ]) {
    const { document } = render({ project: resource({ ...p, id: projectId, title }) });
    const why = document.getElementById('why-buy');
    assert.equal(why.getAttribute('aria-label'), `Why buy ${title}`);
    const lists = why.querySelectorAll('ol');
    assert.equal(lists.length, 2);
    assert.deepEqual([...lists].map(list => list.querySelectorAll('li').length), [4, 4]);
    assert.match(lists[0].textContent, new RegExp(first));
    assert.match(lists[1].textContent, new RegExp(reason));
    const labels = [...document.querySelectorAll(':scope > body > div > section')].map(s => s.getAttribute('aria-label'));
    assert.equal(labels.indexOf(`Why buy ${title}`), labels.indexOf('Share pricing') + 1);
  }
  assert.equal(render().document.getElementById('why-buy'), null);
});
