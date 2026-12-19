import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { JSDOM } from 'jsdom';
import { clientRenderer } from './client-renderer.mjs';
import { COMING_SOON_LABEL, COMING_SOON_NOTICE, isComingSoon, liveFirst } from '../src/lib/platform/portal.ts';

// Coming soon comes from the backend's `listingStatus` and is not gated by
// INVESTMENT_PORTAL_ENABLED: every render below uses `portal: false`.
const live = 'aaaaaaaa-1111-4111-8111-111111111111', soon = 'bbbbbbbb-2222-4222-8222-222222222222', old = 'cccccccc-3333-4333-8333-333333333333';
const project = (id, title, listingStatus) => ({ id, title, description: `${title} description`, status: 'PUBLISHED', deploymentMode: 'MULTICHAIN', maxFractions: '10000', totalValueUsdtAtomic: '250000000000', unitPriceUsdtAtomic: '25000000', unitPriceReaedAtomic: '90000000000000000000', category: 'Finance', media: [], ...(listingStatus ? { listingStatus } : {}) });
const supply = id => ({ projectId: id, maxFractions: '10000', reservedBlocks: '3000', saleable: '7000', sold: '37', pendingReservations: '0', available: '6963', issuedOnChains: '37',
  chains: [{ chainId: 97, network: 'bsc-testnet', name: 'BNB Smart Chain Testnet', status: 'DEPLOYED', contract: `0x${'7'.repeat(40)}`, explorerUrl: 'https://testnet.bscscan.com/address/x', issued: '37', chainCap: null, saleOpen: true }],
  phases: [{ number: 2, name: 'Public sale', status: 'ACTIVE', whitelist: false, blocks: '4000', sold: '37', reserved: '0', available: '3963', priceUsdtMicros: '25000000', startsAt: null, endsAt: null }] });
const chains = { chains: [{ chainId: 97, network: 'bsc-testnet', name: 'BNB Smart Chain Testnet', kind: 'evm', nativeSymbol: 'BNB', nativeDecimals: 18 }] };
const wallet = `0x${'1'.repeat(40)}`;
const now = Date.parse('2026-12-05T12:00:00Z');
const resource = data => ({ data, error: undefined, isLoading: false, mutate: async () => {} });
const link = ({ href, children, ...rest }) => { delete rest.prefetch; return React.createElement('a', { href, ...rest }, children); };
const image = { __esModule: true, default: ({ src, alt }) => React.createElement('img', { src, alt }) };
const children = ({ children }) => React.createElement(React.Fragment, null, children);
const ui = {
  InvestorShell: children, Panel: ({ children }) => React.createElement('section', null, children), Asset: () => null, InvestorLogo: () => null,
  Tag: ({ children, tone = 'green' }) => React.createElement('span', { className: `iv-tag iv-tag-${tone}` }, children),
  Modal: ({ title, children }) => React.createElement('section', { role: 'dialog', 'aria-label': title }, children),
  DataState: () => null, CopyButton: ({ value }) => React.createElement('button', { type: 'button', 'data-copy': value }, 'Copy address'),
};
const doc = html => new JSDOM(`<body>${html}</body>`).window.document;
const text = html => doc(html).body.textContent;
const plain = value => JSON.parse(JSON.stringify(value));

test('only an explicit COMING_SOON closes a project; LIVE and older backends without the field stay open', () => {
  assert.equal(isComingSoon({ listingStatus: 'COMING_SOON' }), true);
  for (const value of [{ listingStatus: 'LIVE' }, {}, { listingStatus: null }, null, undefined]) assert.equal(isComingSoon(value), false);
  const rows = [{ id: 1, listingStatus: 'COMING_SOON' }, { id: 2 }, { id: 3, listingStatus: 'LIVE' }, { id: 4, listingStatus: 'COMING_SOON' }];
  assert.deepEqual(liveFirst(rows, row => row).map(row => row.id), [2, 3, 1, 4]);
  assert.deepEqual(liveFirst(rows.slice(1, 3), row => row).map(row => row.id), [2, 3]);
});

test('landing data shows a Coming soon stage and never counts the project as open, even with supply on sale', () => {
  const { verifiedLandingProject, landingTotals, calculatorQuote, purchasableBlocks } = clientRenderer().load('src/lib/platform/landing-data.ts');
  const open = verifiedLandingProject(project(live, 'Live', 'LIVE'), supply(live), null, now);
  const legacy = verifiedLandingProject(project(old, 'Old'), supply(old), null, now);
  const closed = verifiedLandingProject(project(soon, 'Soon', 'COMING_SOON'), supply(soon), null, now);
  assert.equal(open.stats.stage, 'Public sale open'); assert.equal(open.stats.sale, 'Open');
  assert.deepEqual(plain(legacy.stats), plain(open.stats));
  assert.equal(closed.stats.stage, COMING_SOON_LABEL); assert.equal(closed.stats.sale, 'Closed');
  assert.equal(closed.stats.sold, open.stats.sold);
  assert.equal(purchasableBlocks(closed), 0n); assert.equal(calculatorQuote(closed, 1), null);
  assert.ok(calculatorQuote(open, 1));
  assert.equal(landingTotals([open, legacy, closed]).open, 2);
  // Before any supply read, the stage is already known and the sale stays unverified.
  const seed = verifiedLandingProject(project(soon, 'Soon', 'COMING_SOON'), null, null, now);
  assert.equal(seed.stats.stage, COMING_SOON_LABEL); assert.equal(seed.stats.sale, null);
  assert.equal(verifiedLandingProject(project(live, 'Live', 'LIVE'), null, null, now).stats.stage, null);
});

test('the landing order puts Live projects first only where the page chooses the order; a saved order is kept', () => {
  const { verifiedLandingProject } = clientRenderer().load('src/lib/platform/landing-data.ts');
  const { orderedCatalogue } = clientRenderer().load('src/data/products.ts');
  const row = (id, status, extra = {}) => verifiedLandingProject({ ...project(id, id, status), ...extra }, null, null, now);
  const reid = 'f0e5fac9-540a-4efd-b85a-3b877785389d';
  assert.deepEqual(plain(orderedCatalogue([row(soon, 'COMING_SOON'), row(reid, 'COMING_SOON'), row(live, 'LIVE'), row(old)]).map(r => r.project.id)), [live, old, reid, soon]);
  assert.deepEqual(plain(orderedCatalogue([row(soon, 'LIVE'), row(reid), row(live, 'LIVE')]).map(r => r.project.id)), [reid, soon, live]);
  const saved = [row(soon, 'COMING_SOON', { displayOrder: 1 }), row(live, 'LIVE', { displayOrder: 2 })];
  assert.deepEqual(plain(orderedCatalogue(saved).map(r => r.project.id)), [soon, live]);
});

function landingCards(rows) {
  const context = { useLanding: () => ({ projects: rows, totals: null, loading: false, error: false, retry() {} }) };
  const { Products } = clientRenderer({ './LandingData': context, 'react-dom': {}, 'next/image': image }).load('src/components/Products.tsx');
  return doc(renderToStaticMarkup(React.createElement(Products)));
}

test('a landing card for a Coming soon project uses the INFRA coming-soon badge; a Live card keeps its sale badge', () => {
  const { verifiedLandingProject } = clientRenderer().load('src/lib/platform/landing-data.ts');
  const page = landingCards([verifiedLandingProject(project(live, 'Live', 'LIVE'), supply(live), null, now), verifiedLandingProject(project(soon, 'Soon', 'COMING_SOON'), supply(soon), null, now)]);
  const [liveBadge, soonBadge] = [...page.querySelectorAll('.product-badge')];
  assert.equal(liveBadge.textContent, 'Public sale open'); assert.match(liveBadge.className, /text-forest/); assert.ok(liveBadge.querySelector('span'));
  assert.equal(soonBadge.textContent, COMING_SOON_LABEL); assert.equal(soonBadge.getAttribute('aria-label'), 'Sale status: Coming soon');
  assert.match(soonBadge.className, /text-ink-soft/); assert.equal(soonBadge.querySelector('span'), null);
  // Same classes as the existing INFRA · coming soon badge.
  const infra = landingCards([verifiedLandingProject({ ...project(old, 'Infra'), deploymentMode: 'INFRA' }, null, null, now)]).querySelector('.product-badge');
  assert.equal(infra.textContent, 'INFRA · coming soon'); assert.equal(infra.className, soonBadge.className);
});

function explore(items) {
  const requested = [];
  const { ProjectCard } = clientRenderer({
    'next/image': props => React.createElement('img', props), 'next/link': link, './InvestorUI': ui, './ProductSlots': { ProductSlots: () => null },
    './PlatformProvider': { useResource(path) {
      requested.push(path);
      if (path === 'projects') return resource({ items, nextCursor: null });
      if (path === 'multichain/portfolio') return resource({ wallet, tronWallet: null, items: [] });
      if (path?.endsWith('/supply')) return resource(supply(path.split('/')[1]));
      return resource(undefined);
    } },
  }).load('src/components/invest/HomeExplore.tsx');
  // The project card (used by the portfolio and project lists) renders each project the same way.
  return { page: doc(renderToStaticMarkup(React.createElement('div', null, items.map(p => React.createElement(ProjectCard, { key: p.id, project: p }))))), requested };
}

test('A project card shows Coming soon like the INFRA card, without sale figures, while Live cards keep theirs', () => {
  const { page, requested } = explore([project(live, 'Live', 'LIVE'), project(soon, 'Soon', 'COMING_SOON'), { ...project(old, 'Infra'), deploymentMode: 'INFRA' }]);
  const [liveCard, soonCard, infraCard] = [...page.querySelectorAll('.iv-explore-card')];
  assert.equal(liveCard.querySelector('.iv-tag').textContent, 'Public sale open');
  assert.match(liveCard.textContent, /25 USDT/); assert.match(liveCard.textContent, /3,963 blocks remaining/);
  assert.equal(soonCard.querySelector('.iv-tag').className, 'iv-tag iv-tag-neutral');
  assert.equal(soonCard.querySelector('.iv-tag').textContent, COMING_SOON_LABEL);
  assert.equal(soonCard.querySelector('.iv-product-supply, .iv-progress, .iv-product-revenue'), null);
  assert.doesNotMatch(soonCard.textContent, /USDT|blocks remaining|issued/);
  assert.equal(soonCard.getAttribute('href'), `/invest/products/${soon}`);
  assert.deepEqual([...soonCard.children].map(node => node.tagName), [...infraCard.children].map(node => node.tagName));
  assert.ok(requested.includes(`projects/${live}/supply`)); assert.ok(!requested.includes(`projects/${soon}/supply`));
});

function publicPage(p) {
  const { PublicProject } = clientRenderer({
    swr: { __esModule: true, default: key => resource(key ? { 'public-project': p, 'public-project-supply': supply(p.id), 'public-chains': chains }[key[0]] : undefined) },
    'next/image': image, 'next/link': link, './InvestorUI': ui,
    './PlatformProvider': { usePlatform: () => { throw new Error('Private session accessed by public page'); }, useResource: () => { throw new Error('Private resource requested by public page'); } },
  }).load('src/components/invest/PublicProject.tsx');
  return renderToStaticMarkup(React.createElement(PublicProject, { id: p.id }));
}

test('a public Coming soon project page has no buy path; sign-in and project details stay available', () => {
  const html = publicPage(project(soon, 'Soon', 'COMING_SOON')), page = doc(html), body = text(html);
  for (const absent of [/Open to whitelisted investors/, /SHARES ON SALE/, /Choose your blocks/, /Connect to check your access/, /3,963 shares/, /on sale now/]) assert.doesNotMatch(body, absent);
  assert.equal([...page.querySelectorAll('a')].find(a => a.textContent === 'Contribute'), undefined);
  assert.match(body, /Coming soon/);
  assert.ok(body.includes(COMING_SOON_NOTICE));
  assert.deepEqual([...page.querySelectorAll('a.iv-button.iv-primary')].map(a => a.textContent), ['Invest now']);
  assert.ok(page.querySelector('header a.iv-button.iv-primary').textContent === 'Invest now');
  assert.match(body, /Soon description/); assert.match(body, /Total project shares/); assert.match(body, /0x7{40}/);
});

test('a public Live project page keeps its invest actions', () => {
  for (const p of [project(live, 'Live', 'LIVE'), project(old, 'Old')]) {
    const html = publicPage(p), body = text(html);
    assert.match(body, /open to whitelisted investors/); assert.match(body, /Available now3,963/); assert.match(body, /Price per block25 USDT/); assert.match(body, /Invest now/);
    assert.ok([...doc(html).querySelectorAll('a')].some(a => a.textContent.startsWith('Invest now')));
    assert.equal([...doc(html).querySelectorAll('a')].find(a => a.textContent === 'Contribute'), undefined);
    assert.doesNotMatch(body, /Coming soon|COMING SOON/);
  }
});

function checkout(p) {
  const resources = { [`projects/${p.id}`]: p, [`projects/${p.id}/supply`]: supply(p.id), chains,
    'multichain/wallet': { wallet, tronWallet: null, readAt: '2026-12-05T00:00:00Z', usdtTotalAtomic: '1000000000', usdtTotalDecimals: 6, complete: true, networks: [{ chainId: 97, network: 'bsc-testnet', status: 'ok', usdt: { balanceAtomic: '1000000000', decimals: 6 }, native: { balanceAtomic: '1000000000000000000', decimals: 18 } }] },
    'multichain/portfolio': { wallet, tronWallet: null, items: [] } };
  const requested = [];
  const { MultichainProduct } = clientRenderer({
    'next/link': link, 'next/image': image, './InvestorUI': ui, './platform/ReidMobile': { ReidApprovalQr: () => null },
    '../ActionFeedback': { useActionFeedback: () => ({ notify() {} }) },
    './PublicProject': { DashboardProjectStory: ({ buy }) => React.createElement('section', { id: 'invest' }, buy.panel) },
    './PlatformProvider': { usePlatform: () => ({ user: { id: 'u1', name: 'QA', wallet, kycStatus: 'approved' }, live: true, portal: false, session: null }), useResource: path => {
      requested.push(path);
      if (path?.includes('multichain-quote')) return resource({ quantity: '1', asset: 'USDT', chainId: 97, symbol: 'USDT', costDisplay: '25', costAtomic: '25000000', usdMicros: '25000000' });
      return resource(path ? resources[path] : undefined);
    } },
  }).load('src/components/invest/MultichainProduct.tsx');
  const html = renderToStaticMarkup(React.createElement(MultichainProduct, { id: p.id }));
  return { html, page: doc(html), body: text(html), requested };
}

test('a deep link into checkout for a Coming soon project shows the coming-soon state, not a purchase form (flag off)', () => {
  const { page, body, requested } = checkout(project(soon, 'Soon', 'COMING_SOON'));
  assert.equal(page.querySelector('#buy-quantity, .iv-block-controls, .iv-pay-options, .iv-order-total, input[name="pay-with"]'), null);
  assert.equal([...page.querySelectorAll('button')].find(b => /^Buy|Add a referral code/.test(b.textContent)), undefined);
  assert.ok(!requested.some(path => path?.includes('multichain-quote')));
  assert.equal(page.querySelector('.iv-order-summary .iv-tag-neutral').textContent, COMING_SOON_LABEL);
  assert.ok(page.querySelector('.iv-order-summary .iv-muted').textContent === COMING_SOON_NOTICE);
  assert.doesNotMatch(body, /Open to whitelisted investors|SHARES ON SALE|Choose your blocks/);
  assert.ok(page.querySelector('#invest'));
});

test('a Live checkout keeps its quantity, payment and buy controls', () => {
  for (const p of [project(live, 'Live', 'LIVE'), project(old, 'Old')]) {
    const { page, body } = checkout(p);
    const labels = [...page.querySelectorAll('button')].map(b => b.textContent);
    assert.ok(labels.includes('Add to cart')); assert.ok(labels.includes('Buy now →'));
    assert.doesNotMatch(body, /Coming soon|COMING SOON/);
  }
});

test('the allocation cards lock every phase with the coming-soon note and offer no contribution link', () => {
  const { ProjectAllocation } = clientRenderer({ 'next/link': link }).load('src/components/invest/ProjectAllocation.tsx');
  const view = { mode: 'phased', totalBlocks: '10000', reservedBlocks: '3000', allocatedBlocks: '7000', unallocatedBlocks: '3000', whitelistBlocks: '0', publicBlocks: '4000', walletApproved: null, nextPage: null,
    current: { id: '2', name: 'Public sale', status: 'Active', open: true, whitelist: false, blocks: '4000', sold: '37', remaining: '3963', unitPriceAtomic: '25000000' }, phases: [] };
  const props = { total: '10000', issued: '37', remaining: '6963', phased: true, view, publicView: true, contributionHref: '/invest' };
  const open = doc(renderToStaticMarkup(React.createElement(ProjectAllocation, { ...props, saleLimit: 3963n })));
  assert.match(open.body.textContent, /3,963 on sale now/); assert.ok([...open.querySelectorAll('a')].some(a => /Connect with reID/.test(a.textContent)));
  const closed = doc(renderToStaticMarkup(React.createElement(ProjectAllocation, { ...props, saleLimit: 0n, comingSoon: true })));
  assert.equal(closed.querySelectorAll('a').length, 0);
  assert.match(closed.body.textContent, /Coming soonThis project is coming soon\. Purchases open when it launches\./);
  assert.doesNotMatch(closed.body.textContent, /on sale now|Connect to check your access/);
});
