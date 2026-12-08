import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { clientRenderer } from './client-renderer.mjs';
import { revenueSeries } from './revenue-fixtures.mjs';

const { loadLanding, verifiedLandingProject, landingTotals, calculatorQuote } = clientRenderer().load('src/lib/platform/landing-data.ts');
const id = 'f0e5fac9-540a-4efd-b85a-3b877785389d';
const project = (n = id) => ({ id: n, title: 'reID', description: 'Published project', status: 'PUBLISHED', contractAddress: `0x${'3'.repeat(40)}`, publicationBlock: '100', publicationTxHash: `0x${'4'.repeat(64)}`, maxFractions: '10000', totalValueUsdtAtomic: '10000000', unitPriceUsdtAtomic: '1000', unitPriceReaedAtomic: '3600000000000000' });
const chain = changes => ({ chainId: 15324, source: 'INFRA RPC', headBlock: '7337162', totalSupply: '1000', remainingSupply: '9000', maxFractions: '10000', totalValueUSDT: '10000000', unitPriceUSDT: '1000', saleOpen: true, purchasePaused: false, indicativeYieldBps: 0, yieldEffectiveAt: '0', yieldPeriod: `0x${'0'.repeat(64)}`, ...changes });
function revenue(zero = false) {
  const series = revenueSeries(zero);
  for (const row of series.assets) row.last30DaysAtomic = row.thisMonthAtomic;
  return { series, assets: series.assets.map(a => ({ asset: a.asset, decimals: a.decimals, fundedAtomic: a.thisMonthAtomic, claimedTotalAtomic: '0', reserveAtomic: a.thisMonthAtomic })), history: { status: 'available', items: zero ? [] : [{ tx_hash: `0x${'8'.repeat(64)}`, block_number: '500', args_json: { asset: 1, amount: '105000000' } }] } };
}
const now = Date.parse(revenue().series.asOf);
const row = (p = project(), c = chain(), r = revenue(), at = now) => verifiedLandingProject(p, c, r, at);

test('exact project price and maximum ownership replace invented fixed share price and sold-pool participation', () => {
  const quote = calculatorQuote(row(), 20);
  assert.equal(quote.cost, '$0.02'); assert.equal(quote.ownership, '0.20%');
  assert.equal(calculatorQuote(row(), 1).cost, '$0.001');
  for (const q of [0, -1, 1.5, 9001, Number.MAX_SAFE_INTEGER + 1]) assert.equal(calculatorQuote(row(), q), null);
  assert.equal(calculatorQuote(row(project(), chain({ purchasePaused: true })), 1), null);
});
test('funded, claimed and reserve require two exact asset ledgers and fresh canonical series', () => {
  assert.equal(row().funded.USDT, 105000000n); assert.equal(landingTotals([row()]).last30.USDT, 105000000n);
  assert.equal(landingTotals([row()]).minimum, '$0.001'); assert.equal(landingTotals([row()]).sold, '10.00%');
  for (const mutate of [r => r.assets.pop(), r => r.assets[1].reserveAtomic = '1', r => r.assets[1].fundedAtomic = '104999999', r => r.series.confirmedBlock = '99', r => r.series.asOf = '2026-10-19T12:01:00Z']) {
    const r = revenue(); mutate(r); assert.equal(row(project(), chain(), r).funded, null);
  }
  assert.equal(row(project(), chain(), revenue(), now + 300001).series, null);
  // A fresh block from yesterday must not be labelled today's revenue.
  assert.equal(row(project(), chain(), revenue(), Date.parse('2026-10-20T00:00:01Z')).series, null);
});
test('unknown totals stay unknown; known zero is a genuine zero and no-funded percentage is undefined', () => {
  const zero = row(project(), chain(), revenue(true));
  const empty = landingTotals([]), known = landingTotals([zero]), unknown = landingTotals(null);
  assert.equal(empty.open, 0); assert.equal(empty.minimum, '—'); assert.equal(empty.funded.USDT, 0n);
  assert.equal(known.funded.USDT, 0n); assert.deepEqual([...known.payments], []); assert.equal(known.claimedPercent, null);
  assert.equal(unknown.funded, null); assert.equal(unknown.open, null);
  assert.equal(landingTotals([row(), row(project('00000000-0000-4000-8000-000000000001'), null, null)]).funded, null);
});
test('truncated/malformed funding history cannot invent record counts or a fake latest payment', () => {
  assert.equal(row().payments[0].block, '500'); assert.equal(row().payments[0].display, '105 USDT');
  for (const mutate of [r => r.history.items = [], r => r.history.items[0].args_json.amount = '1', r => r.history.items[0].tx_hash = '0xfake', r => r.history.items[0].block_number = '99', r => r.history.items[0].block_number = '7337162', r => r.history.items[0].args_json.asset = 2]) {
    const r = revenue(); mutate(r); const p = row(project(), chain(), r);
    assert.equal(p.payments, null); assert.equal(p.funded.USDT, 105000000n);
  }
  const r = revenue(); r.series.assets[1].last30DaysAtomic = '104999999'; assert.equal(row(project(), chain(), r).last30, null);
});
test('catalogue reads every page, refuses drafts/duplicates/cursor cycles, isolates project endpoint failures', async () => {
  const keys = [];
  const reader = async path => { keys.push(path); return path === 'projects' ? { items: [project()], nextCursor: null } : path.endsWith('/chain') ? chain() : revenue(); };
  const result = await loadLanding(reader, () => now);
  assert.equal(result.projects.length, 1); assert.equal(result.projects[0].funded.USDT, 105000000n);
  assert.deepEqual(keys.sort(), ['projects', `projects/${id}/chain`, `projects/${id}/revenue`].sort());
  for (const items of [[project(), project()], [{ ...project(), status: 'DRAFT' }], [{ ...project(), publicationTxHash: null }]]) await assert.rejects(loadLanding(async () => ({ items, nextCursor: null })));
  await assert.rejects(loadLanding(async () => ({ items: [project()], nextCursor: id })));
  const failed = await loadLanding(async path => { if (path === 'projects') return { items: [project()], nextCursor: null }; throw Error('Dependency unavailable'); }, () => now);
  assert.equal(failed.projects.length, 1); assert.equal(failed.projects[0].chain, null); assert.equal(failed.projects[0].funded, null);
});
test('public fan-out is bounded to three project workers and never reads personal account resources', async () => {
  const p = Array.from({ length: 8 }, (_, i) => project(`00000000-0000-4000-8000-${String(i).padStart(12, '0')}`));
  let running = 0, peak = 0;
  await loadLanding(async path => {
    if (path === 'projects') return { items: p, nextCursor: null };
    assert.match(path, /^projects\/[0-9a-f-]{36}\/(chain|revenue)$/);
    running++; peak = Math.max(peak, running); await new Promise(resolve => setTimeout(resolve, 2)); running--;
    return path.endsWith('/chain') ? chain() : revenue();
  }, () => now);
  assert.ok(peak <= 6); assert.ok(peak > 2);
});
test('all landing modules render production markup from the same public snapshot; no fake feed, quotes or unpublished financial claims', () => {
  const projects = [row()], totals = landingTotals(projects);
  const context = { useLanding: () => ({ projects, totals, loading: false, error: false, retry() {} }) };
  const renderer = clientRenderer({
    './LandingData': context, '../LandingData': context,
    'react-dom': {},
    'next/image': { __esModule: true, default: ({ src, alt }) => React.createElement('img', { src, alt }) },
  });
  const text = [];
  for (const name of ['Products', 'Calculator', 'MoneyFlow', 'Hero', 'Stats', 'Compare', 'CtaBanner']) {
    const C = renderer.load(`src/components/${name}.tsx`)[name]; text.push(renderToStaticMarkup(React.createElement(C)));
  }
  const html = text.join('\n');
  assert.match(html, /0\.001/); assert.match(html, /105\.00/); assert.match(html, /uat.scan.infraworld.org\/tx\/0x8{64}/);
  assert.doesNotMatch(html.replace(/<[^>]+>/g, ""), /\$2,000|\$353\.06|25 shares just claimed|Pre-Launch Price|Post-Launch Price|0\.50|0\.75|Illustrative example|Twelve products/);
  assert.match(html, /Your share of the project/); assert.match(html, /New fractions earn only from future allocations/);
  assert.match(html, /\/projects\/reid/);
});

test('public transport makes one credential-free snapshot request, rejects redirects/errors and caps streamed response bytes', async () => {
  const transport = clientRenderer().load('src/lib/platform/landing-public.ts');
  const original = globalThis.fetch;
  try {
    globalThis.fetch = async (url, options) => {
      assert.equal(url, '/api/public/catalogue'); assert.equal(options.method, 'GET'); assert.equal(options.credentials, 'omit'); assert.equal(options.redirect, 'error'); assert.equal(options.cache, 'no-store'); assert.ok(options.signal instanceof AbortSignal); assert.deepEqual(Object.keys(options.headers), ['Accept']);
      return Response.json({ items: [], fetchedAt: Date.now() });
    };
    assert.equal((await transport.fetchLanding()).projects.length, 0);
    globalThis.fetch = async () => Response.json({ error: 'private upstream content' }, { status: 500 });
    await assert.rejects(transport.fetchLanding(), /Public project data unavailable/);
    let cancelled = false;
    globalThis.fetch = async () => new Response(new ReadableStream({ start(c) { c.enqueue(new Uint8Array(8 * 1024 * 1024 + 1)); }, cancel() { cancelled = true; } }));
    await assert.rejects(transport.fetchLanding(), /exceeds limit/); assert.equal(cancelled, true);
  } finally { globalThis.fetch = original; }
});

test('a newly published project beyond the first 50 records is discoverable and a broken next page cannot masquerade as a full catalogue', async () => {
  const idAt = i => `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`;
  const first = Array.from({ length: 50 }, (_, i) => project(idAt(i)));
  const added = { ...project(idAt(50)), title: 'New publication beyond page one' };
  const paths = [];
  const reader = async path => {
    if (path.includes('/')) throw Error('Independent public detail unavailable');
    paths.push(path);
    return path === 'projects' ? { items: first, nextCursor: idAt(49) } : { items: [added], nextCursor: null };
  };
  const data = await loadLanding(reader, () => now);
  assert.equal(data.projects.length, 51); assert.equal(data.projects[50].project.title, added.title);
  assert.deepEqual(paths, ['projects', `projects?cursor=${idAt(49)}`]);
  await assert.rejects(loadLanding(async path => path === 'projects' ? { items: first, nextCursor: idAt(49) } : { items: [{ ...added, status: 'DRAFT' }], nextCursor: null }));
});

test('a 31-day calendar month can exceed the trailing 30-day total without hiding valid revenue', () => {
  const r = revenue(); r.series.asOf = '2026-10-31T12:00:00Z';
  r.series.days.forEach((day, i) => { day.date = `2026-10-${String(i + 18).padStart(2, '0')}`; });
  const usdt = r.series.assets[1], scale = 10n ** 27n;
  usdt.thisMonthAtomic = '110000000';
  usdt.monthPerShareScaled = usdt.cumulativePerShareScaled = (110000000n * scale / 1000n).toString();
  // Five USDT on 1 October belong to the calendar month but fall outside the trailing 30 days.
  usdt.last30DaysAtomic = '105000000';
  r.assets[1].fundedAtomic = r.assets[1].reserveAtomic = '110000000';
  const verified = row(project(), chain(), r, Date.parse(r.series.asOf));
  assert.equal(verified.last30.USDT, 105000000n); assert.equal(verified.series.totals.month.USDT, 110000000n);
  const bad = structuredClone(r); bad.series.assets[1].last30DaysAtomic = '104999999';
  assert.equal(row(project(), chain(), bad, Date.parse(bad.series.asOf)).last30, null);
});

test('landing quotes use the open phase capacity and reviewed price after supply expansion', () => {
  const p = {...project(),maxFractions:'20001',businessOpportunity:true,reservedBlocks:'6001',currentPhase:'Pre-launch',phasePriceAtomic:'30000000',phaseRemaining:'2',unitPriceUsdtAtomic:'30000000'};
  const c = chain({maxFractions:'20001',totalSupply:'2',remainingSupply:'13998'});
  const live = row(p,c);
  assert.equal(calculatorQuote(live,2).cost,'$60');
  assert.equal(calculatorQuote(live,3),null);
  assert.equal(calculatorQuote(row({...p,phasePriceAtomic:null},c),1),null);
});



test('a project category from the API wins, with the built-in list as fallback', () => {
  const { projectCategory } = clientRenderer().load('src/data/products.ts');
  const row = (p) => ({ project: { ...project(), ...p }, chain: null, series: null, stats: {} });
  assert.equal(projectCategory(row({ id: 'a0000000-0000-4000-8000-000000000000', category: 'Real-world assets' })), 'Real-world assets');
  assert.equal(projectCategory(row({ category: null })), 'Identity');
  assert.equal(projectCategory(row({ category: 'Nope' })), 'Identity');
  assert.equal(projectCategory(row({ category: 'Infrastructure' })), 'Infrastructure');
  assert.equal(projectCategory(row({ id: 'a0000000-0000-4000-8000-000000000000' })), null);
});

test('multichain projects read USDT revenue from every network, link each payment to its explorer and hide stale reads', () => {
  const at = Date.parse('2026-11-20T12:00:00Z');
  const mc = { ...project(), deploymentMode: 'MULTICHAIN', contractAddress: null, publicationBlock: null, publicationTxHash: null };
  const supply = { projectId: id, maxFractions: '10000', reservedBlocks: '3000', saleable: '7000', sold: '100', pendingReservations: '0', available: '6900', issuedOnChains: '100', chains: [{ chainId: 97, network: 'bsc-testnet', name: 'BSC', status: 'DEPLOYED', contract: '0x' + '1'.repeat(40), explorerUrl: 'https://b', issued: '100', chainCap: '7000', saleOpen: false }], phases: [] };
  const days = Array.from({ length: 30 }, (_, i) => ({ date: new Date(Date.parse('2026-10-22T00:00:00Z') + i * 86400000).toISOString().slice(0, 10), usdtMicros: i === 29 ? '3000000' : i === 27 ? '5000000' : '0' }));
  const revenue = (changes = {}) => ({ projectId: id, fresh: true, complete: true, readAt: '2026-11-20T11:59:00Z',
    totals: { fundedUsdtMicros: '8000000', claimedUsdtMicros: '1000000', unclaimedUsdtMicros: '7000000', last30DaysUsdtMicros: '8000000', todayUsdtMicros: '3000000', monthUsdtMicros: '8000000' },
    chains: [], days, paymentsTruncated: false,
    payments: [
      { chainId: 3448148188, network: 'tron-nile', name: 'TRON Nile', txHash: '0x' + '2'.repeat(64), explorerUrl: 'https://nile.tronscan.org/#/transaction/' + '2'.repeat(64), block: '20', at: '2026-11-20T08:00:00Z', usdtMicros: '3000000' },
      { chainId: 97, network: 'bsc-testnet', name: 'BSC', txHash: '0x' + '1'.repeat(64), explorerUrl: 'https://testnet.bscscan.com/tx/0x' + '1'.repeat(64), block: '900000', at: '2026-11-18T08:00:00Z', usdtMicros: '5000000' },
    ], ...changes });
  const live = verifiedLandingProject(mc, supply, revenue(), at);
  assert.equal(live.funded.USDT, 8000000n); assert.equal(live.claimed.USDT, 1000000n); assert.equal(live.reserve.USDT, 7000000n); assert.equal(live.last30.USDT, 8000000n);
  assert.equal(live.series.days.length, 14); assert.equal(live.series.totals.today.USDT, 3000000n); assert.equal(live.series.totals.cumulativePerShare.USDT, 80000n);
  assert.deepEqual(live.payments.map(p => [p.network, p.amount, new URL(p.url).host]), [['TRON Nile', '3000000', 'nile.tronscan.org'], ['BSC', '5000000', 'testnet.bscscan.com']]);
  const totals = landingTotals([live]);
  assert.equal(totals.payments[0].network, 'TRON Nile'); assert.equal(totals.funded.USDT, 8000000n); assert.equal(totals.claimedPercent, 12.5);
  for (const bad of [revenue({ fresh: false }), revenue({ complete: false }), revenue({ readAt: '2026-11-20T11:00:00Z' }), revenue({ projectId: '00000000-0000-4000-8000-000000000000' }), revenue({ days: days.slice(1) }), null]) {
    const r = verifiedLandingProject(mc, supply, bad, at);
    assert.equal(r.funded, null); assert.equal(r.payments, null); assert.equal(r.chain.totalSupply, '100');
  }
  assert.equal(verifiedLandingProject(mc, supply, revenue({ paymentsTruncated: true }), at).payments, null);
  assert.equal(verifiedLandingProject(mc, supply, revenue({ payments: revenue().payments.slice(1) }), at).payments, null);
});
