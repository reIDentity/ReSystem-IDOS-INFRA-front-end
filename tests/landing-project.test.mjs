import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { clientRenderer } from './client-renderer.mjs';
import { revenueSeries } from './revenue-fixtures.mjs';
import React from 'react';
import * as ReactDOM from 'react-dom';
import { renderToStaticMarkup } from 'react-dom/server';

const { publishedLandingProject, landingProjectStats } = clientRenderer().load('src/lib/platform/landing-project.ts');
const id = 'd306fba1-1194-4791-9c96-73dc1ecac5b1';
const project = () => ({ id, title: 'INFRA Global', description: 'Public description', status: 'PUBLISHED', contractAddress: `0x${'3'.repeat(40)}`, publicationBlock: '100', publicationTxHash: `0x${'4'.repeat(64)}`, maxFractions: '10000', totalValueUsdtAtomic: '10000000', unitPriceUsdtAtomic: '1000', unitPriceReaedAtomic: '3600000000000000' });
const chain = () => ({ chainId: 15324, source: 'INFRA RPC', headBlock: '200', totalSupply: '1234', remainingSupply: '8766', maxFractions: '10000', totalValueUSDT: '10000000', unitPriceUSDT: '1000', saleOpen: true, purchasePaused: false, indicativeYieldBps: 650, yieldEffectiveAt: '1', yieldPeriod: `0x${'5'.repeat(64)}` });

test('landing records bind only the explicit published project with a canonical publication identity', () => {
  assert.ok(publishedLandingProject(id, project()));
  for (const change of [{ id: 'another-record' }, { status: 'DRAFT' }, { status: 'ARCHIVED' }, { contractAddress: null }, { publicationTxHash: null }, { publicationBlock: '0' }, { maxFractions: '0' }, { maxFractions: '1e4' }, { totalValueUsdtAtomic: '-1' }]) assert.equal(publishedLandingProject(id, { ...project(), ...change }), null);
  assert.equal(publishedLandingProject(undefined, project()), null);
  const source = readFileSync(new URL('../src/data/products.ts', import.meta.url), 'utf8');
  const ids = [...source.matchAll(/projectId: "([a-f0-9-]+)"/g)].map(m => m[1]);
  assert.equal(ids.length, 4); assert.equal(new Set(ids).size, 4);
});

test('published multichain records need no INFRA publication identity, but INFRA records still do', () => {
  const multichain = { ...project(), deploymentMode: 'MULTICHAIN', contractAddress: null, publicationBlock: null, publicationTxHash: null };
  assert.ok(publishedLandingProject(id, multichain));
  for (const change of [{ status: 'PUBLISH_PENDING' }, { status: 'DRAFT' }, { title: ' ' }, { maxFractions: '0' }, { deploymentMode: 'INFRA' }, { deploymentMode: undefined }]) assert.equal(publishedLandingProject(id, { ...multichain, ...change }), null);
  assert.equal(landingProjectStats(multichain, null, null, Date.now()).sold, '—');
});

test('a multichain card shows the expected yearly return staff entered, as an estimate', () => {
  const stats = (low, high) => landingProjectStats({ ...project(), deploymentMode: 'MULTICHAIN', contractAddress: null, publicationBlock: null, publicationTxHash: null, indicativeYieldBps: low, indicativeYieldMaxBps: high }, null, null, Date.now());
  assert.equal(stats(1000, 3000).yieldPace, '10–30%');
  assert.match(stats(1000, 3000).yieldTitle, /estimate, not guaranteed/);
  assert.equal(stats(1250, null).yieldPace, '12.5%');
  for (const [low, high] of [[null, null], [undefined, undefined], [300001000, undefined], [3000, 1000], [null, 3000]]) assert.equal(stats(low, high).yieldPace, '—');
  // An INFRA card still needs its confirmed on-chain figure.
  assert.equal(landingProjectStats({ ...project(), indicativeYieldBps: 1000 }, null, null).yieldPace, '—');
});

test('the landing loader reads public supply and revenue for multichain projects and derives card stats from them', async () => {
  const { loadLanding } = clientRenderer().load('src/lib/platform/landing-data.ts');
  const multichain = { ...project(), deploymentMode: 'MULTICHAIN', contractAddress: null, publicationBlock: null, publicationTxHash: null };
  const supply = (changes = {}) => ({ projectId: id, maxFractions: '10000', reservedBlocks: '3000', sold: '1000', available: '6000',
    chains: [{ chainId: 97, network: 'bsc-testnet', name: 'BNB Smart Chain Testnet', status: 'DEPLOYED', contract: `0x${'7'.repeat(40)}`, explorerUrl: null, saleOpen: true }],
    phases: [{ number: 2, name: 'Public sale', status: 'ACTIVE', whitelist: false, blocks: '4000', sold: '1000', available: '3000', priceUsdtMicros: '25000000', startsAt: null, endsAt: null }], ...changes });
  const run = async (value) => { const reads = []; const snapshot = await loadLanding(async path => { reads.push(path); if (path === 'projects') return { items: [multichain], nextCursor: null }; if (path.endsWith('/supply')) return value; throw new Error('revenue unavailable'); }); return { reads, row: snapshot.projects[0] }; };
  const open = await run(supply());
  assert.deepEqual(open.reads.sort(), ['projects', `projects/${id}/multichain/revenue`, `projects/${id}/supply`]);
  assert.equal(open.row.funded, null);
  assert.equal(open.row.stats.sale, 'Open');
  assert.equal(open.row.stats.sold, '10.00%');
  assert.equal(open.row.chain.totalSupply, '1000');
  assert.equal(open.row.project.phasePriceAtomic, '25000000');
  assert.equal((await run(supply({ chains: [{ ...supply().chains[0], saleOpen: false }] }))).row.stats.sale, 'Closed');
  assert.equal((await run(supply({ projectId: 'another' }))).row.chain, null);
  assert.equal((await run(null)).row.chain, null);
});

test('featured links keep their original until retirement, then bind only the registered published replacement', () => {
  const { products, productForProject, featuredProject, orderedCatalogue } = clientRenderer().load('src/data/products.ts');
  const successors = new Set(products.map(p => p.replacementProjectId));
  assert.equal(successors.size, 4);
  for (const product of products) {
    const row = (id, status, changes = {}) => ({ project: { id, status, title: product.name, ...changes } });
    const original = row(product.projectId, 'PUBLISHED');
    const replacement = row(product.replacementProjectId, 'PUBLISHED', { businessOpportunity: true, replacesProjectId: product.projectId, title: 'Renamed published replacement' });
    const unrelated = row('another-project', 'PUBLISHED');
    assert.equal(productForProject(replacement.project.id)?.category, product.category);
    assert.equal(productForProject(unrelated.project.id), undefined);
    assert.equal(featuredProject(product, [replacement, original]), original);
    assert.deepEqual([...orderedCatalogue([unrelated, replacement, original])], [original, unrelated]);
    assert.equal(featuredProject(product, [row(product.projectId, 'ARCHIVED'), replacement]), replacement);
    assert.deepEqual([...orderedCatalogue([unrelated, row(product.projectId, 'ARCHIVED'), replacement])], [replacement, unrelated]);
    assert.equal(featuredProject(product, [row(product.replacementProjectId, 'DRAFT'), unrelated]), null);
    for (const changes of [{ businessOpportunity: false }, { replacesProjectId: null }, { replacesProjectId: 'unrelated-original' }, { id: 'same-title-unregistered-successor' }]) {
      const invalid = { project: { ...replacement.project, ...changes, title: product.name } };
      assert.equal(featuredProject(product, [invalid]), null);
    }
    assert.equal(featuredProject(product, [row(product.replacementProjectId, 'PUBLISHED')]), null);
  }
});

test('the landing grid and carousel follow the order staff saved without changing which projects show', () => {
  const { products, orderedCatalogue } = clientRenderer().load('src/data/products.ts');
  const [global, reaed] = products;
  const row = (id, changes = {}) => ({ project: { id, status: 'PUBLISHED', title: id, displayOrder: null, ...changes } });
  const original = row(global.projectId), featured = row(reaed.projectId), other = row('other-project'), newest = row('newest-project');
  const hidden = row(global.replacementProjectId, { businessOpportunity: true, replacesProjectId: global.projectId });
  const ids = rows => [...orderedCatalogue(rows)].map(r => r.project.id);
  const place = rows => rows.map((r, i) => ({ project: { ...r.project, displayOrder: i + 1 } }));

  // Nothing placed yet, or an API that does not send the field: featured products stay first.
  const unplaced = [newest, other, featured, original];
  assert.deepEqual(ids(unplaced), [global.projectId, reaed.projectId, 'newest-project', 'other-project']);
  const legacy = unplaced.map(({ project }) => ({ project: { ...project, displayOrder: undefined } }));
  assert.deepEqual(ids(legacy), ids(unplaced));

  // Once saved, API order wins, with unplaced projects last as the API returns them.
  assert.deepEqual(ids([...place([other, featured, original]), newest]), ['other-project', reaed.projectId, global.projectId, 'newest-project']);
  assert.deepEqual(ids([...place([original, other]), featured]), [global.projectId, 'other-project', reaed.projectId]);

  // A placed replacement still stays hidden while its original is published, as before.
  const before = new Set(ids([hidden, other, original, featured]));
  const after = ids(place([hidden, other, original, featured]));
  assert.deepEqual(after, ['other-project', global.projectId, reaed.projectId]);
  assert.deepEqual(new Set(after), before);

  // A position left on a project that is no longer published does not count as a saved order.
  assert.deepEqual(ids([row('retired', { status: 'ARCHIVED', displayOrder: 1 }), newest, original]), [global.projectId, 'newest-project']);
});

test('actual supply and owner-published yield populate existing slots without using marketing fixture totals', () => {
  const stats = landingProjectStats(project(), chain(), null);
  assert.equal(stats.sold, '12.34%'); assert.equal(stats.yieldPace, '6.50%'); assert.equal(stats.sale, 'Open');
  assert.match(stats.yieldTitle, /not guaranteed/); assert.equal(stats.revenue, '—');
  assert.equal(landingProjectStats(project(), { ...chain(), purchasePaused: true }, null).sale, 'Closed');
  assert.equal(landingProjectStats(project(), { ...chain(), totalSupply: '10000', remainingSupply: '0' }, null).sale, 'Closed');
  const future = { ...chain(), yieldEffectiveAt: '9999999999' };
  assert.equal(landingProjectStats(project(), future, null).yieldPace, '—');
  assert.equal(landingProjectStats(project(), { ...chain(), yieldPeriod: `0x${'0'.repeat(64)}` }, null).yieldPace, '—');
});

test('wrong chain, inconsistent supply/economics and a failed refresh fail closed independently', () => {
  for (const change of [{ chainId: 1 }, { source: 'mock' }, { headBlock: '99' }, { totalSupply: '10001' }, { totalSupply: '-1' }, { remainingSupply: '0' }, { maxFractions: '9999' }, { unitPriceUSDT: '999' }, { totalValueUSDT: '999' }]) {
    const stats = landingProjectStats(project(), { ...chain(), ...change }, null);
    assert.equal(stats.sold, '—'); assert.equal(stats.yieldPace, '—'); assert.equal(stats.sale, null);
  }
  assert.equal(landingProjectStats(project(), null, null).sold, '—');
  assert.equal(landingProjectStats(null, chain(), { series: revenueSeries() }).revenue, '—');
});

test('monthly revenue requires complete fresh canonical history, preserves verified zero and never invents yield', () => {
  const series = revenueSeries(); const now = Date.parse(series.asOf);
  const stats = landingProjectStats(project(), null, { series }, now);
  assert.equal(stats.revenue, '$105.00'); assert.equal(stats.sold, '—'); assert.equal(stats.yieldPace, '—');
  assert.match(stats.revenueTitle, /UTC calendar month/);
  const zero = revenueSeries(true);
  assert.equal(landingProjectStats(project(), null, { series: zero }, Date.parse(zero.asOf)).revenue, '$0.00');
  for (const change of [{ status: 'unavailable' }, { confirmedBlock: '99' }, { blockHash: null }, { chainId: 1 }]) assert.equal(landingProjectStats(project(), null, { series: { ...series, ...change } }, now).revenue, '—');
  assert.equal(landingProjectStats(project(), null, { series }, now + 300001).revenue, '—');
  assert.equal(landingProjectStats(project(), null, { series }, now - 5001).revenue, '—');
  const big = revenueSeries(true);
  big.assets[1].todayAtomic = big.assets[1].thisMonthAtomic = big.days[13].assets[1].revenueAtomic = '1234567890';
  const compact = landingProjectStats(project(), null, { series: big }, Date.parse(big.asOf));
  assert.equal(compact.revenue, '$1.23k'); assert.match(compact.revenueTitle, /\$1,234\.56/);
  big.assets[1].todayAtomic = big.assets[1].thisMonthAtomic = big.days[13].assets[1].revenueAtomic = '900719925474099312345678';
  assert.equal(landingProjectStats(project(), null, { series: big }, Date.parse(big.asOf)).revenue, '$9.00e17');
});

test('actual landing card renders the shared verified snapshot and removes unavailable financial fields', () => {
  const { verifiedLandingProject } = clientRenderer().load('src/lib/platform/landing-data.ts');
  const renderer = clientRenderer({
    'react-dom': ReactDOM,
    'next/image': { __esModule: true, default: ({ src, alt }) => React.createElement('img', { src, alt }) },
  }, { 'src/components/Products.tsx': ['ProductCard'] });
  const { ProductCard } = renderer.load('src/components/Products.tsx');
  const render = row => renderToStaticMarkup(React.createElement(ProductCard, { row }));
  const series = revenueSeries();
  const live = render(verifiedLandingProject(project(), chain(), { series }, Date.parse(series.asOf)));
  assert.ok(live.includes('/projects/infra-global')); assert.ok(live.includes('12.34%')); assert.ok(live.includes('6.50%')); assert.ok(!live.includes('11.2k')); assert.ok(!live.includes('37%'));
  const unavailable = render(verifiedLandingProject(project(), null, null, Date.parse(series.asOf)));
  assert.ok(unavailable.includes('/projects/infra-global')); assert.ok(!unavailable.includes('12.34%')); assert.ok(!unavailable.includes('6.50%'));
  assert.equal((unavailable.match(/aria-label="Unavailable"/g) || []).length, 3);
});

test('every multichain project gets a sale stage: not started, pre-sale, public, sold out or closed', () => {
  const { saleStage, SALE_STAGE_LABELS } = clientRenderer().load('src/lib/platform/multichain-view.ts');
  const now = Date.parse('2026-11-21T12:00:00Z');
  const phase = (number, status, whitelist, available, extra = {}) => ({ number, name: `P${number}`, status, whitelist, blocks: '400', sold: '0', reserved: '0', available, priceUsdtMicros: '10000', startsAt: null, endsAt: null, ...extra });
  const supply = (phases, saleOpen, sold = '0', available = '700') => ({ projectId: 'p', maxFractions: '1000', reservedBlocks: '300', saleable: '700', sold, pendingReservations: '0', available, issuedOnChains: sold, chains: [{ chainId: 97, network: 'bsc-testnet', name: 'BSC', status: 'DEPLOYED', contract: null, explorerUrl: null, issued: sold, chainCap: '700', saleOpen }], phases });
  const stage = (s) => SALE_STAGE_LABELS[saleStage(s, now)];
  assert.equal(stage(supply([phase(1, 'DRAFT', true, '300'), phase(2, 'DRAFT', false, '400')], false)), 'Sales not started');
  assert.equal(stage(supply([phase(1, 'ACTIVE', true, '300'), phase(2, 'DRAFT', false, '400')], false)), 'Sales not started');
  assert.equal(stage(supply([phase(1, 'ACTIVE', true, '300'), phase(2, 'DRAFT', false, '400')], true)), 'Pre-sale open');
  assert.equal(stage(supply([phase(1, 'CLOSED', true, '0'), phase(2, 'ACTIVE', false, '400')], true)), 'Public sale open');
  assert.equal(stage(supply([phase(1, 'ACTIVE', false, '400', { startsAt: '2026-12-01T00:00:00Z' })], true)), 'Sales not started');
  assert.equal(stage(supply([phase(1, 'DRAFT', true, '300'), phase(2, 'ACTIVE', false, '0', { sold: '400' })], true, '400', '300')), 'Sold out');
  assert.equal(stage(supply([phase(1, 'ACTIVE', false, '0', { reserved: '20' })], true)), 'Sold out');
  assert.equal(stage(supply([phase(1, 'CLOSED', true, '100'), phase(2, 'DRAFT', false, '400')], false, '200', '500')), 'Sales closed');
  assert.equal(stage(supply([phase(1, 'ACTIVE', false, '200')], false, '200', '500')), 'Sales closed');
  assert.equal(stage(supply([phase(1, 'CLOSED', false, '0', { sold: '700' })], false, '700', '0')), 'Sold out');
});
