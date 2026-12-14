import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { JSDOM } from 'jsdom';
import React from 'react';
import { clientRenderer } from './client-renderer.mjs';
import { proxyConfig, proxyPlatform } from '../src/lib/platform/proxy.ts';
import { businessOpportunityTarget, parseReferralCode, readReferralCookie, referralCookie, referralFromUrl, REF_COOKIE, REF_MAX_AGE } from '../src/lib/referral-link.ts';
import { indicativeYieldLabel, formatShares, lowestQuantity, meetsMinimum, minimumBlocks, purchaseNotice, totalShares, unitsPerBlockOf, KYC_NOTICE, HNI_NOTICE, COMING_SOON_NOTICE } from '../src/lib/platform/portal.ts';
import { investmentPortalEnabled } from '../src/lib/platform/features.ts';

const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'https://investor.example.invalid' });
for (const [key, value] of Object.entries({ window: dom.window, self: dom.window, document: dom.window.document, navigator: dom.window.navigator, HTMLElement: dom.window.HTMLElement })) Object.defineProperty(globalThis, key, { value, configurable: true });
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const { cleanup, fireEvent, render, waitFor } = await import('@testing-library/react');
const require = createRequire(import.meta.url);
afterEach(() => { cleanup(); document.cookie = `${REF_COOKIE}=; Max-Age=0; Path=/`; });

// ---------- Referral link capture ----------
test('referral codes follow the backend rule: 6-16 letters or digits, case-insensitive', () => {
  for (const [raw, expected] of [['abc123', 'ABC123'], [' Ab12Cd34 ', 'AB12CD34'], ['A'.repeat(16), 'A'.repeat(16)], ['abc12', null], ['A'.repeat(17), null], ['abc-123', null], ['', null], [null, null], [42, null], ['ab c123', null]]) assert.equal(parseReferralCode(raw), expected, String(raw));
  assert.equal(referralFromUrl('https://x.example/?ref=abc123&utm=1'), 'ABC123');
  assert.equal(referralFromUrl('https://x.example/?ref=<script>'), null);
  assert.equal(referralFromUrl('not a url'), null);
});

test('the referral cookie is first-party, readable by checkout, Lax, 30 days, and Secure only in production', () => {
  assert.deepEqual(referralCookie('ABC123', true), { name: 'resystem_ref', value: 'ABC123', maxAge: 30 * 86400, path: '/', sameSite: 'lax', secure: true, httpOnly: false });
  assert.equal(referralCookie('ABC123', false).secure, false);
  assert.equal(REF_MAX_AGE, 2592000);
  assert.equal(readReferralCookie('a=1; resystem_ref=abc123; b=2'), 'ABC123');
  assert.equal(readReferralCookie('resystem_ref=bad!'), null);
  assert.equal(readReferralCookie('resystem_ref=%E0%A4%A'), null);
  assert.equal(readReferralCookie(''), null);
});

test('/business-opportunity opens the catalogue and keeps only a valid ?ref= code', async () => {
  assert.equal(businessOpportunityTarget('https://x.example/business-opportunity?ref=abc123'), '/?ref=ABC123#where');
  assert.equal(businessOpportunityTarget('https://x.example/business-opportunity?ref=..%2F'), '/#where');
  assert.equal(businessOpportunityTarget('https://x.example/business-opportunity'), '/#where');
  const route = clientRenderer({}, {}, {}, { Response }).load('src/app/business-opportunity/route.ts');
  const response = await route.GET(new Request('https://investor.example.invalid/business-opportunity?ref=abc123'));
  assert.equal(response.status, 307);
  assert.equal(response.headers.get('location'), 'https://investor.example.invalid/?ref=ABC123#where');
  const external = await route.GET(new Request('https://investor.example.invalid/business-opportunity?ref=https://evil.example'));
  assert.equal(new URL(external.headers.get('location')).origin, 'https://investor.example.invalid');
});

const plain = value => JSON.parse(JSON.stringify(value));
function loadProxy(env) {
  return clientRenderer({
    'next/server': require('next/server'),
    '@/lib/auth/security': { openSession: async () => null, safeInvestorPath: path => path, SESSION_COOKIE: 'resystem_investor_session' },
  }, {}, {}, { process: { env } }).load('src/proxy.ts');
}

test('reID is the only way in: no password, entry screen without a session, dashboard with one', async () => {
  const { NextRequest } = require('next/server');
  const { proxy } = loadProxy({ NODE_ENV: 'production', SITE_ACCESS_PASSWORD: 'anything' });
  const at = (path, cookie) => proxy(new NextRequest(`https://investor.example.invalid${path}`, cookie ? { headers: { cookie } } : undefined));
  assert.match((await at('/')).headers.get('location'), /\/access$/);
  assert.match((await at('/projects/idos-1')).headers.get('location'), /\/access\?next=%2Fprojects%2Fidos-1$/);
  assert.match((await at('/', 're_site_access=whatever')).headers.get('location'), /\/access$/);
  assert.match((await at('/', 'resystem_session=s')).headers.get('location'), /\/invest\/home$/);
  assert.match((await at('/access', 'resystem_session=s')).headers.get('location'), /\/invest\/home$/);
  assert.match((await at('/projects/idos-1', 'resystem_session=s')).headers.get('location'), /\/invest\/products\/idos-1$/);
  assert.equal((await at('/access')).headers.get('location'), null);
});

test('the proxy stores a ?ref= code on any page (last link wins), sends visitors without reID to the entry screen, and keeps the investor sign-in gate', async () => {
  const { NextRequest } = require('next/server');
  const env = { NODE_ENV: 'production' };
  const { proxy, config } = loadProxy(env);
  {
    const landing = await proxy(new NextRequest('https://investor.example.invalid/?ref=abc123', { headers: { cookie: 'resystem_ref=OLDCODE1' } }));
    const cookie = landing.headers.get('set-cookie');
    assert.match(cookie, /^resystem_ref=ABC123;/);
    assert.match(cookie, /Max-Age=2592000/);
    assert.match(cookie, /SameSite=lax/i);
    assert.match(cookie, /Path=\//);
    assert.doesNotMatch(cookie, /HttpOnly/i);
    assert.match(cookie, /Secure/);
    env.NODE_ENV = 'development';
    assert.doesNotMatch((await proxy(new NextRequest('http://localhost:3000/?ref=abc123'))).headers.get('set-cookie'), /Secure/);
    assert.match(landing.headers.get('location'), /\/access$/); // reID-only entry screen; the referral cookie still rides on the redirect
    assert.equal((await proxy(new NextRequest('https://investor.example.invalid/?ref=x'))).headers.get('set-cookie'), null);
    const gated = await proxy(new NextRequest('https://investor.example.invalid/invest/home?ref=abc123'));
    assert.equal(gated.status, 307);
    assert.match(gated.headers.get('location'), /\/invest\?next=/);
    assert.match(gated.headers.get('set-cookie'), /resystem_ref=ABC123/);
    assert.equal((await proxy(new NextRequest('https://investor.example.invalid/invest'))).headers.get('location'), null);
  }
  assert.equal(config.matcher[0], '/invest/:path*');
  assert.deepEqual(plain(config.matcher[1].has), [{ type: 'query', key: 'ref' }]);
  const source = new RegExp(`^${config.matcher[1].source}$`);
  for (const path of ['/', '/projects/abc', '/business-opportunity']) assert.ok(source.test(path), path);
  for (const path of ['/api/platform/referral', '/_next/static/a.js', '/images/social-share-seed.png', '/invest/home']) assert.ok(!source.test(path), path);
});

// ---------- BFF allowlist ----------
const config = proxyConfig({ PLATFORM_API_BASE: 'http://127.0.0.1:3005/v1', PLATFORM_APP_ORIGIN: 'https://localhost:3002', INVESTMENT_PORTAL_ENABLED: 'true' });
const bff = (path, options = {}) => new Request(`https://localhost:3002/api/platform/${path}`, options);
test('the BFF allows only the investor referral routes, with Origin and CSRF on the choice', async () => {
  const seen = [];
  const fetcher = async (url, init) => { seen.push([url, init.method, init.headers.get('x-csrf-token'), init.body ? new TextDecoder().decode(init.body) : null]); return Response.json({ ok: true }); };
  assert.equal((await proxyPlatform(bff('referral'), ['referral'], config, fetcher)).status, 200);
  assert.equal((await proxyPlatform(bff('referral/commissions?cursor=abc'), ['referral', 'commissions'], config, fetcher)).status, 200);
  const choice = { method: 'POST', headers: { Origin: config.origin, 'X-CSRF-Token': 'csrf', 'Content-Type': 'application/json' }, body: '{"choice":"CASH"}' };
  assert.equal((await proxyPlatform(bff('referral/commissions/c_1/choice', choice), ['referral', 'commissions', 'c_1', 'choice'], config, fetcher)).status, 200);
  assert.deepEqual(seen, [
    ['http://127.0.0.1:3005/v1/referral', 'GET', null, null],
    ['http://127.0.0.1:3005/v1/referral/commissions?cursor=abc', 'GET', null, null],
    ['http://127.0.0.1:3005/v1/referral/commissions/c_1/choice', 'POST', 'csrf', '{"choice":"CASH"}'],
  ]);
  const before = seen.length;
  const noCsrf = { ...choice, headers: { Origin: config.origin, 'Content-Type': 'application/json' } };
  assert.equal((await proxyPlatform(bff('referral/commissions/c_1/choice', noCsrf), ['referral', 'commissions', 'c_1', 'choice'], config, fetcher)).status, 403);
  const foreign = { ...choice, headers: { ...choice.headers, Origin: 'https://attacker.example' } };
  assert.equal((await proxyPlatform(bff('referral/commissions/c_1/choice', foreign), ['referral', 'commissions', 'c_1', 'choice'], config, fetcher)).status, 403);
  for (const [path, method] of [['referral', 'POST'], ['referral/commissions/c_1/choice', 'GET'], ['referral/commissions', 'POST'], ['admin/referral/commissions', 'GET'], ['admin/referral/cash-claims/x/complete', 'POST']]) {
    const init = method === 'GET' ? {} : { method, headers: { Origin: config.origin, 'X-CSRF-Token': 'csrf', 'Content-Type': 'application/json' }, body: '{}' };
    assert.equal((await proxyPlatform(bff(path, init), path.split('/'), config, fetcher)).status, 404, `${method} ${path}`);
  }
  assert.equal(seen.length, before);
});

test('the vendored OpenAPI bundle carries the referral routes, purchase referral code and portal fields', () => {
  const api = JSON.parse(readFileSync(new URL('../artifacts/platform/openapi.json', import.meta.url)));
  for (const path of ['/v1/referral', '/v1/referral/commissions', '/v1/referral/commissions/{id}/choice']) assert.ok(api.paths[path], path);
  const generated = readFileSync(new URL('../src/lib/platform/api.generated.ts', import.meta.url), 'utf8');
  assert.match(generated, /"listingStatus"\?: "LIVE" \| "COMING_SOON"/);
  assert.match(generated, /"minBlocks"\?: number/);
  assert.match(generated, /"requiresHni": boolean/);
  assert.match(generated, /"kycStatus": "approved" \| "pending" \| "rejected" \| "incomplete" \| "not_requested"/);
});

// ---------- Purchase rules and fractional shares ----------
test('formatShares shows 1/100-block units for V5 and leaves V4 whole shares unchanged', () => {
  assert.equal(formatShares('120', 100), '1.2');
  assert.equal(formatShares('5', 100), '0.05');
  assert.equal(formatShares('100', 100), '1');
  assert.equal(formatShares('1200'), '1,200');
  assert.equal(formatShares('1200', 1), '1,200');
  assert.equal(formatShares('12', 7), '12');
  assert.equal(unitsPerBlockOf({ unitsPerBlock: 100 }), 100);
  for (const value of [undefined, null, {}, { unitsPerBlock: '100' }, { unitsPerBlock: 0 }, { unitsPerBlock: 50 }, { unitsPerBlock: 1.5 }]) assert.equal(unitsPerBlockOf(value), 1);
  assert.equal(totalShares([{ totalShares: '3' }, { totalShares: '120', unitsPerBlock: 100 }]), '4.2');
  assert.equal(totalShares([{ totalShares: '3' }, { totalShares: '4' }]), '7');
  assert.equal(totalShares([]), '0');
});

test('the minimum mirrors the backend: at least minBlocks, or exactly the rest when fewer remain', () => {
  assert.equal(minimumBlocks({ minBlocks: 4 }), 4);
  // No per-project floor here: the minimum staff set in the admin is the one that applies.
  assert.equal(minimumBlocks({ id: 'd940abd9-257c-4776-9bd3-38cf07208476', minBlocks: 1 }), 1);
  assert.equal(minimumBlocks({ id: 'd940abd9-257c-4776-9bd3-38cf07208476', minBlocks: 4 }), 4);
  for (const value of [undefined, null, { minBlocks: 0 }, { minBlocks: -2 }, { minBlocks: 1.5 }]) assert.equal(minimumBlocks(value), 1);
  const cases = [[4n, 4, 100n, true], [3n, 4, 100n, false], [10n, 4, 100n, true], [2n, 4, 2n, true], [1n, 4, 2n, false], [3n, 4, 2n, false], [1n, 1, 0n, true], [3n, 4, null, false]];
  for (const [quantity, min, remaining, ok] of cases) assert.equal(meetsMinimum(quantity, min, remaining), ok, `${quantity}/${min}/${remaining}`);
  assert.equal(lowestQuantity(4, 100n), 4n);
  assert.equal(lowestQuantity(4, 2n), 2n);
  assert.equal(lowestQuantity(4, 0n), 4n);
  assert.equal(lowestQuantity(4, null), 4n);
});

test('an expected yearly return reads as a range, one figure or not set', () => {
  const label = (low, high, deploymentMode = 'MULTICHAIN') => indicativeYieldLabel({ deploymentMode, indicativeYieldBps: low, indicativeYieldMaxBps: high });
  assert.equal(label(1000, 3000), '10–30%');
  assert.equal(label(1250, 4050), '12.5–40.5%');
  assert.equal(label(0, 500), '0–5%');
  assert.equal(label(1200, null), '12%');
  assert.equal(label(1200), '12%');
  for (const [low, high] of [[null, null], [undefined, undefined], [null, 3000], [3000, 1000], [-1, 100], [10.5, 100], [1000, 10001], [300001000, undefined]]) assert.equal(label(low, high), null);
  assert.equal(label(1000000, null, 'INFRA'), '10,000%');
  assert.equal(indicativeYieldLabel(null), null);
});

test('eligibility notices follow the backend refusal order', () => {
  assert.equal(purchaseNotice({ listingStatus: 'COMING_SOON', kycStatus: 'pending', requiresHni: true }), 'coming_soon');
  for (const kycStatus of ['pending', 'rejected', 'incomplete', 'not_requested', undefined]) assert.equal(purchaseNotice({ listingStatus: 'LIVE', kycStatus, requiresHni: true }), 'kyc');
  assert.equal(purchaseNotice({ listingStatus: 'LIVE', kycStatus: 'approved', requiresHni: true }), 'hni');
  assert.equal(purchaseNotice({ kycStatus: 'approved', requiresHni: false }), null);
});

// ---------- Checkout ----------
class PlatformError extends Error { constructor(message, status, code) { super(message); this.status = status; this.code = code; } }
const children = ({ children }) => React.createElement(React.Fragment, null, children);
const ui = {
  InvestorShell: children, Panel: children, Tag: ({ children }) => React.createElement('span', { 'data-tag': '' }, children), Asset: () => null,
  Modal: ({ title, children }) => React.createElement('section', { role: 'dialog', 'aria-label': title }, children),
  DataState: ({ error }) => (error ? React.createElement('p', { role: 'alert' }, error.message) : null),
  CopyButton: ({ value, children }) => React.createElement('button', { type: 'button', 'data-copy': value }, children),
};
const resource = data => ({ data, error: undefined, isLoading: false, mutate: async () => {} });
const wallet = `0x${'1'.repeat(40)}`;
// `portal` is the INVESTMENT_PORTAL_ENABLED flag; `legacy` drops every portal field, as the current production backend does.
function checkout({ project = {}, phase = {}, kycStatus = 'approved', api, portal = true, session = null, legacy = false } = {}) {
  const strip = (value, keys) => legacy ? Object.fromEntries(Object.entries(value).filter(([key]) => !keys.includes(key))) : value;
  const resources = {
    'projects/p1': strip({ id: 'p1', title: 'Portal Project', deploymentMode: 'MULTICHAIN', maxFractions: '1000', minBlocks: 4, listingStatus: 'LIVE', media: [], ...project }, ['minBlocks', 'listingStatus']),
    'projects/p1/supply': { projectId: 'p1', maxFractions: '1000', reservedBlocks: '0', saleable: '1000', sold: '0', pendingReservations: '0', available: '1000', issuedOnChains: '0',
      chains: [{ chainId: 97, network: 'bsc-testnet', name: 'BNB Smart Chain Testnet', status: 'DEPLOYED', contract: '0xc', explorerUrl: null, issued: '0', chainCap: null, saleOpen: true }],
      phases: [strip({ number: 1, name: 'Seed', status: 'ACTIVE', whitelist: false, blocks: '1000', sold: '0', reserved: '0', available: '100', priceUsdtMicros: '25000000', startsAt: null, endsAt: null, tier: 'SEED', requiresHni: false, ...phase }, ['requiresHni'])] },
    chains: { chains: [{ chainId: 97, network: 'bsc-testnet', name: 'BNB Smart Chain Testnet', kind: 'evm', nativeSymbol: 'BNB', nativeDecimals: 18 }] },
    'multichain/wallet': { wallet, tronWallet: null, readAt: '2026-12-05T00:00:00Z', usdtTotalAtomic: '1000000000', usdtTotalDecimals: 6, complete: true, networks: [{ chainId: 97, network: 'bsc-testnet', status: 'ok', usdt: { balanceAtomic: '1000000000', decimals: 6 }, native: { balanceAtomic: '1000000000000000000', decimals: 18 } }] },
    'multichain/portfolio': { wallet, tronWallet: null, items: [] },
  };
  const calls = [];
  const { MultichainProduct } = clientRenderer({
    './PlatformProvider': {
      usePlatform: () => ({ user: { id: 'u1', name: 'QA', wallet, kycStatus }, live: true, portal, approvalOrigin: 'https://app.reidentity.example', session }),
      useResource: path => {
        if (path?.startsWith('projects/p1/multichain-quote')) { const q = new URL(path, 'https://x').searchParams.get('quantity'); return resource({ quantity: q, asset: 'USDT', chainId: 97, symbol: 'USDT', costDisplay: String(25 * Number(q)), costAtomic: String(25000000 * Number(q)), usdMicros: String(25000000 * Number(q)) }); }
        return resource(path ? resources[path] : undefined);
      },
    },
    '../ActionFeedback': { useActionFeedback: () => ({ notify() {} }) },
    './platform/ReidMobile': { ReidApprovalQr: () => null },
    './InvestorUI': ui,
    './ProjectOverview': { ProjectOverview: () => null, SupplyTiles: () => null },
    './PublicProject': { DashboardProjectStory: ({ buy }) => React.createElement('section', { id: 'invest' }, buy.panel) },
    './ShareAllocation': { ShareAllocation: () => null },
    'next/link': ({ href, children, ...rest }) => React.createElement('a', { href, ...rest }, children),
    '@/lib/platform/client': { PlatformError, api: async (path, options = {}) => { calls.push([path, options.body]); if (api) return api(path, options); return { id: 't1', status: 'AWAITING_APPROVAL', approvalUrl: null }; } },
  }).load('src/components/invest/MultichainProduct.tsx');
  return { view: render(React.createElement(MultichainProduct, { id: 'p1' })), calls };
}
const buyButton = view => view.getByRole('button', { name: /^Buy / });

test('checkout starts at the project minimum and disables smaller presets and decrements', () => {
  const { view } = checkout();
  assert.equal(view.getByLabelText('Share quantity').value, '4');
  assert.equal(view.getByRole('button', { name: '1' }).disabled, true);
  assert.equal(view.getByRole('button', { name: '10' }).disabled, false);
  assert.equal(view.getByLabelText('Decrease share quantity').disabled, true);
  assert.match(buyButton(view).textContent, /Buy 4 shares · 100 USDT/);
  fireEvent.change(view.getByLabelText('Share quantity'), { target: { value: '3' } });
  assert.ok(view.getByText('The minimum purchase for this project is 4 shares.'));
  assert.equal(buyButton(view).disabled, true);
  assert.equal(view.queryByText(/Referral code/), null);
  assert.ok(view.getByRole('button', { name: 'Add a referral code' }));
});

test('when fewer blocks than the minimum remain, checkout offers exactly the rest', () => {
  const { view } = checkout({ phase: { available: '2' } });
  assert.equal(view.getByLabelText('Share quantity').value, '2');
  assert.equal(view.getByRole('button', { name: '1' }).disabled, true);
  assert.equal(view.getByRole('button', { name: '10' }).disabled, true);
  assert.equal(buyButton(view).disabled, false);
});

test('the referral link code is shown read-only, sent with BUY, and backend refusals use the existing error slot', async () => {
  document.cookie = 'resystem_ref=abc123; Path=/';
  const { view, calls } = checkout({ api: async () => { throw new PlatformError('This referral code was not found.', 400); } });
  assert.ok(view.getByText('Referral code'));
  assert.ok(view.getByText(/ABC123/));
  assert.equal(view.queryByLabelText('Referral code'), null);
  fireEvent.click(buyButton(view));
  await waitFor(() => assert.ok(view.getByText('This referral code was not found.')));
  assert.equal(calls[0][0], 'multichain/transactions');
  assert.deepEqual(plain(calls[0][1]), { type: 'BUY', projectId: 'p1', chainId: 97, asset: 'USDT', quantity: '4', amountAtomic: '100000000', referralCode: 'ABC123' });
});

test('Change reveals one input; an invalid code blocks buying and an empty one buys without a code', async () => {
  document.cookie = 'resystem_ref=abc123; Path=/';
  const { view, calls } = checkout();
  fireEvent.click(view.getByRole('button', { name: 'Change' }));
  const input = view.getByLabelText('Referral code');
  assert.equal(input.value, 'ABC123');
  assert.equal(view.getAllByRole('textbox').filter(node => node.getAttribute('aria-label') === 'Referral code').length, 1);
  fireEvent.change(input, { target: { value: 'ab-1' } });
  assert.equal(input.value, 'AB1');
  assert.ok(view.getByText(/Enter a referral code of 6 to 16 letters or numbers/));
  assert.equal(buyButton(view).disabled, true);
  fireEvent.change(input, { target: { value: 'friend77' } });
  assert.equal(buyButton(view).disabled, false);
  fireEvent.change(input, { target: { value: '' } });
  fireEvent.click(buyButton(view));
  await waitFor(() => assert.equal(calls.length > 0, true));
  assert.equal('referralCode' in calls[0][1], false);
});

test('a Coming soon project shows the coming-soon treatment and no buy button', () => {
  const { view } = checkout({ project: { listingStatus: 'COMING_SOON' } });
  assert.equal(view.queryByRole('button', { name: /^Buy / }), null);
  assert.ok(view.getByText('Coming soon'));
  assert.ok(view.getByText(COMING_SOON_NOTICE));
  assert.equal(view.queryByRole('button', { name: 'Add a referral code' }), null);
});

test('KYC and HNI notices appear in the existing notice slot, with the support link for HNI tiers', () => {
  const pending = checkout({ kycStatus: 'pending' });
  assert.ok(pending.view.getByText(KYC_NOTICE));
  cleanup();
  const hni = checkout({ phase: { requiresHni: true, tier: 'PRIVATE' } });
  assert.ok(hni.view.getByText(new RegExp(HNI_NOTICE.replace(/\./g, '\\.'))));
  assert.equal(hni.view.getByRole('link', { name: 'Contact support' }).getAttribute('href'), '/invest/support');
  cleanup();
  const open = checkout();
  assert.ok(open.view.getByText(/You'll approve the payment in your reID app/));
});

// ---------- Referral page ----------
const commission = (id, extra) => ({ id, orderId: `o-${id}`, projectId: 'p1', projectTitle: 'Portal Project', level: 1, baseUsdtMicros: '100000000', unitPriceUsdtMicros: '25000000', sharesRateBps: 3000, cashRateBps: 1500, sharesValueUsdtMicros: '30000000', cashUsdtMicros: '15000000', choice: null, amountUsdtMicros: null, shareUnits: null, payoutChainId: null, status: 'PENDING_CHOICE', payableAfter: '2026-12-19T00:00:00Z', chosenAt: null, paidAt: null, cancelledAt: null, cashClaimStatus: null, createdAt: '2026-12-05T00:00:00Z', ...extra });
function referrals(summary, items, api) {
  const calls = [];
  const resources = { referral: summary, 'referral/commissions': { items, nextCursor: null } };
  const mod = clientRenderer({
    './PlatformProvider': { useResource: path => resource(resources[path]) },
    '../ActionFeedback': { useActionFeedback: () => ({ notify() {} }) },
    './InvestorUI': ui,
    '@/lib/platform/client': { api: async (path, options) => { calls.push([path, options]); return api(path, options); } },
  }).load('src/components/invest/Referrals.tsx');
  return { view: render(React.createElement(mod.InvestorReferrals)), calls, mod };
}

test('the referral page explains verification when the investor is not eligible yet', () => {
  const { view, mod } = referrals({ referralCode: null, referralLink: null, eligible: false, direct: [], tier2: [] }, [], async () => ({}));
  assert.ok(view.getByText('Your referral link appears once your identity is verified in reID.'));
  assert.equal(view.queryByRole('button', { name: 'Copy link' }), null);
  assert.ok(view.getByText(mod.REFERRAL_RATES));
});

test('the referral page shows code, link, the masked two-level tree and a locked one-time choice', async () => {
  const summary = { referralCode: 'ABCD2345', referralLink: 'https://invest.example/?ref=ABCD2345', eligible: true, direct: [{ name: 'Al***e', joinedAt: '2026-12-01T00:00:00Z', referredValueUsdtMicros: '100000000' }], tier2: [{ name: 'Bo***b', joinedAt: null, referredValueUsdtMicros: '0' }] };
  const rows = [commission('c1'), commission('c2', { status: 'APPROVED', choice: 'SHARES', amountUsdtMicros: '30000000', shareUnits: '120', level: 2 })];
  const { view, calls } = referrals(summary, rows, async () => commission('c1', { status: 'APPROVED', choice: 'CASH', amountUsdtMicros: '15000000', payoutChainId: 97, cashClaimStatus: 'PENDING' }));
  assert.ok(view.getByText('ABCD2345'));
  assert.ok(view.getByText('https://invest.example/?ref=ABCD2345'));
  assert.equal(view.getByRole('button', { name: 'Copy code' }).dataset.copy, 'ABCD2345');
  assert.equal(view.getByRole('button', { name: 'Copy link' }).dataset.copy, 'https://invest.example/?ref=ABCD2345');
  assert.ok(view.getByText('Al***e'));
  assert.ok(view.getByText('Bo***b'));
  assert.ok(view.getByText(/30% of their purchase in shares or 15% in cash/));
  assert.ok(view.getByText('1.2 shares'));
  assert.equal(view.getAllByRole('button', { name: 'Take shares' }).length, 1);
  fireEvent.click(view.getByRole('button', { name: 'Take cash' }));
  const dialog = view.getByRole('dialog', { name: 'Take cash' });
  assert.match(dialog.textContent, /15 USDT in cash \(15%\).*final/);
  assert.equal(calls.length, 0);
  fireEvent.click(dialog.querySelector('.iv-primary'));
  await waitFor(() => assert.ok(view.getByText('15 USDT in cash')));
  assert.deepEqual(plain(calls), [['referral/commissions/c1/choice', { method: 'POST', body: { choice: 'CASH' } }]]);
  assert.equal(view.queryByRole('button', { name: 'Take cash' }), null);
  assert.equal(view.queryByRole('dialog'), null);
});

test('a refused choice stays open with the backend message and can be retried', async () => {
  const summary = { referralCode: 'ABCD2345', referralLink: 'https://invest.example/?ref=ABCD2345', eligible: true, direct: [], tier2: [] };
  const { view, calls } = referrals(summary, [commission('c1')], async () => { throw new Error('This commission choice is already saved'); });
  fireEvent.click(view.getByRole('button', { name: 'Take shares' }));
  fireEvent.click(view.getByRole('dialog', { name: 'Take shares' }).querySelector('.iv-primary'));
  await waitFor(() => assert.ok(view.getByText('This commission choice is already saved')));
  assert.equal(calls.length, 1);
  assert.ok(view.getByText('No one has joined with your link yet.'));
});

// ---------- Account menu entry ----------
function shell(portal) {
  const { InvestorShell } = clientRenderer({
    './PlatformProvider': { usePlatform: () => ({ user: { id: 'u1', name: 'Synthetic QA', wallet, kycStatus: 'not_requested' }, live: true, portal, prefetch() {} }), useResource: () => resource({ items: [], nextCursor: null }) },
    '../ActionFeedback': { useActionFeedback: () => ({ notify() {}, registerDialog: () => () => {}, available: true }), useFeedbackMessage() {} },
    'next/image': props => React.createElement('img', { alt: props.alt }),
    'next/navigation': { usePathname: () => '/invest/home', useRouter: () => ({ replace() {}, refresh() {} }) },
    'next/link': ({ href, children }) => React.createElement('a', { href }, children),
    '@/components/Logo': { Logo: () => null },
    '@/lib/platform/client': { api: async () => ({}) },
  }).load('src/components/invest/InvestorUI.tsx');
  return render(React.createElement(InvestorShell, { title: 'Home', subtitle: 'x', page: 'home' }, null));
}

test('Referrals is an account-menu item; the six navigation tabs are unchanged', () => {
  const view = shell(true);
  const nav = view.getByRole('navigation', { name: 'Investor navigation' });
  assert.deepEqual([...nav.querySelectorAll('a')].map(a => a.textContent), ['Home', 'Wallet', 'My dividends', 'Support']);
  assert.equal(view.queryByRole('link', { name: 'Referrals' }), null);
  fireEvent.click(view.getByRole('button', { name: /Synthetic QA/ }));
  assert.equal(view.getByRole('link', { name: 'Referrals' }).getAttribute('href'), '/invest/referrals');
});

// ---------- INVESTMENT_PORTAL_ENABLED off (production until the portal backend ships) ----------
test('the Investment Portal flag is server-side, off by default and on only for exactly "true"', () => {
  assert.equal(investmentPortalEnabled({}), false);
  for (const value of ['', 'false', '1', 'TRUE', 'yes', ' true']) assert.equal(investmentPortalEnabled({ INVESTMENT_PORTAL_ENABLED: value }), false, value);
  assert.equal(investmentPortalEnabled({ INVESTMENT_PORTAL_ENABLED: 'true' }), true);
  assert.equal(proxyConfig({ PLATFORM_API_BASE: 'http://127.0.0.1:3005/v1', PLATFORM_APP_ORIGIN: 'https://localhost:3002' }).portal, false);
  assert.equal(config.portal, true);
  const example = readFileSync(new URL('../.env.example', import.meta.url), 'utf8');
  assert.match(example, /^INVESTMENT_PORTAL_ENABLED=$/m);
  assert.doesNotMatch(example, /NEXT_PUBLIC_INVESTMENT_PORTAL/);
  for (const file of ['src/components/invest/MultichainProduct.tsx', 'src/components/invest/InvestorUI.tsx', 'src/components/invest/PlatformProvider.tsx']) assert.doesNotMatch(readFileSync(new URL(`../${file}`, import.meta.url), 'utf8'), /process\.env|lib\/platform\/features/, file);
  assert.match(readFileSync(new URL('../src/app/invest/(authenticated)/layout.tsx', import.meta.url), 'utf8'), /portal=\{investmentPortalEnabled\(\)\}/);
});

test('with the flag off the BFF returns 404 for every referral route and never calls the backend', async () => {
  const off = proxyConfig({ PLATFORM_API_BASE: 'http://127.0.0.1:3005/v1', PLATFORM_APP_ORIGIN: 'https://localhost:3002', INVESTMENT_PORTAL_ENABLED: 'false' });
  const seen = [];
  const fetcher = async url => { seen.push(url); return Response.json({ ok: true }); };
  const write = { method: 'POST', headers: { Origin: off.origin, 'X-CSRF-Token': 'csrf', 'Content-Type': 'application/json' }, body: '{"choice":"CASH"}' };
  for (const [path, init] of [['referral', {}], ['referral/commissions', {}], ['referral/commissions?cursor=abc', {}], ['referral/commissions/c_1/choice', write]]) {
    const response = await proxyPlatform(bff(path, init), path.split('?')[0].split('/'), off, fetcher);
    assert.equal(response.status, 404, path);
  }
  assert.deepEqual(seen, []);
  assert.equal((await proxyPlatform(bff('notifications'), ['notifications'], off, fetcher)).status, 200);
  assert.deepEqual(seen, ['http://127.0.0.1:3005/v1/notifications']);
  // A hand-built config without the flag also stays closed.
  const { portal, ...bare } = config;
  assert.equal(portal, true);
  assert.equal((await proxyPlatform(bff('referral'), ['referral'], bare, fetcher)).status, 404);
});

function referralPage(env) {
  const notFound = () => { throw new Error('NEXT_HTTP_ERROR_FALLBACK;404'); };
  let connected = 0;
  const { default: Page } = clientRenderer({
    'next/navigation': { notFound },
    'next/server': { connection: async () => { connected += 1; } },
    '@/components/invest/Referrals': { InvestorReferrals: () => null },
  }, {}, {}, { process: { env } }).load('src/app/invest/(authenticated)/referrals/page.tsx');
  return { Page, connected: () => connected };
}

test('/invest/referrals is the normal not-found page with the flag off and renders with it on', async () => {
  for (const env of [{}, { INVESTMENT_PORTAL_ENABLED: 'false' }]) {
    const page = referralPage(env);
    await assert.rejects(page.Page(), /NEXT_HTTP_ERROR_FALLBACK;404/);
    assert.equal(page.connected(), 1, 'the flag is read at request time');
  }
  const on = referralPage({ INVESTMENT_PORTAL_ENABLED: 'true' });
  const element = await on.Page();
  assert.equal(element.type.name, 'InvestorReferrals');
  assert.equal(on.connected(), 1);
});

test('with the flag off the account menu has no Referrals item and keeps its original links', () => {
  const view = shell(false);
  fireEvent.click(view.getByRole('button', { name: /Synthetic QA/ }));
  assert.equal(view.queryByRole('link', { name: 'Referrals' }), null);
  const menu = view.getByText('Verification: Not requested').parentElement;
  assert.deepEqual([...menu.querySelectorAll('a')].map(a => a.textContent), ['Resale marketplace', 'Back to website']);
  assert.equal(view.container.querySelector('a[href="/invest/referrals"]'), null);
});

test('PlatformProvider exposes the flag to client components and defaults it to off', () => {
  const { PlatformProvider, usePlatform } = clientRenderer().load('src/components/invest/PlatformProvider.tsx');
  const user = { id: 'u1', name: 'QA', wallet, kycStatus: 'not_requested' };
  const seen = [];
  function Probe() { seen.push(usePlatform().portal); return null; }
  for (const props of [{}, { portal: true }]) { render(React.createElement(PlatformProvider, { user, live: false, approvalOrigin: 'https://app.reidentity.net', ...props }, React.createElement(Probe))); cleanup(); }
  assert.deepEqual([seen[0], seen.at(-1)], [false, true]);
});

test('with the flag off and today\'s backend, checkout is unchanged: no referral line, code or KYC notice', async () => {
  document.cookie = 'resystem_ref=abc123; Path=/';
  const { view, calls } = checkout({ portal: false, legacy: true, kycStatus: 'not_requested', session: { user: { kycStatus: 'not_requested' } } });
  assert.equal(view.getByLabelText('Share quantity').value, '1');
  for (const value of ['1', '10', '50']) assert.equal(view.getByRole('button', { name: value }).disabled, false, value);
  assert.equal(view.getByLabelText('Decrease share quantity').disabled, true);
  assert.equal(view.queryByText(/Referral code/), null);
  assert.equal(view.queryByText(/ABC123/), null);
  assert.equal(view.queryByRole('button', { name: 'Change' }), null);
  assert.equal(view.queryByRole('button', { name: 'Add a referral code' }), null);
  assert.equal(view.queryByText(KYC_NOTICE), null);
  assert.equal(view.queryByText(/HNI/), null);
  assert.equal(view.queryByText('Coming soon'), null);
  assert.ok(view.getByText(/You'll approve the payment in your reID app/));
  assert.deepEqual([...view.container.querySelectorAll('.iv-order-summary dt')].map(node => node.textContent), ['Shares', 'Price per share']);
  fireEvent.click(buyButton(view));
  await waitFor(() => assert.equal(calls.length > 0, true));
  assert.deepEqual(plain(calls[0][1]), { type: 'BUY', projectId: 'p1', chainId: 97, asset: 'USDT', quantity: '1', amountAtomic: '25000000' });
});

test('with the flag off, portal notices and the minimum appear only when the backend supplies their fields', () => {
  const kyc = checkout({ portal: false, legacy: true, kycStatus: 'pending', session: { user: { kycStatus: 'pending', kycRequired: true } } });
  assert.ok(kyc.view.getByText(KYC_NOTICE));
  cleanup();
  const soon = checkout({ portal: false, project: { listingStatus: 'COMING_SOON' } });
  assert.ok(soon.view.getByText(COMING_SOON_NOTICE));
  assert.equal(soon.view.queryByRole('button', { name: /^Buy / }), null);
  cleanup();
  const minimum = checkout({ portal: false });
  assert.equal(minimum.view.getByLabelText('Share quantity').value, '4');
  assert.equal(minimum.view.queryByRole('button', { name: 'Add a referral code' }), null);
  cleanup();
  const hni = checkout({ portal: false, phase: { requiresHni: true } });
  assert.ok(hni.view.getByText(new RegExp(HNI_NOTICE.replace(/\./g, '\\.'))));
});

test('flag-off notices need their backend field; a session saying KYC is not required or the investor is HNI hides that notice', () => {
  for (const kycStatus of ['not_requested', 'pending', 'incomplete', undefined]) assert.equal(purchaseNotice({ kycStatus, requiresHni: undefined }, false), null, String(kycStatus));
  assert.equal(purchaseNotice({ kycStatus: 'pending', kycRequired: true }, false), 'kyc');
  assert.equal(purchaseNotice({ kycStatus: 'approved', kycRequired: true }, false), null);
  assert.equal(purchaseNotice({ listingStatus: 'COMING_SOON' }, false), 'coming_soon');
  assert.equal(purchaseNotice({ kycStatus: 'not_requested', requiresHni: true }, false), 'hni');
  assert.equal(purchaseNotice({ kycStatus: 'not_requested', requiresHni: true, isHni: true }, false), null);
  // Flag on: unchanged unless the backend says otherwise.
  assert.equal(purchaseNotice({ kycStatus: 'not_requested' }), 'kyc');
  assert.equal(purchaseNotice({ kycStatus: 'not_requested', kycRequired: false }), null);
  assert.equal(purchaseNotice({ kycStatus: 'approved', requiresHni: true, isHni: true }), null);
});
