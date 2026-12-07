import assert from 'node:assert/strict';
import test from 'node:test';
import { proxyConfig, proxyPlatform } from '../src/lib/platform/proxy.ts';
import { DEFAULT_VISIBLE_PROJECT_IDS, projectPathScope, projectVisible, visibleProjectIds } from '../src/lib/platform/project-scope.ts';

const [IDOS, INFRA_GLOBAL] = DEFAULT_VISIBLE_PROJECT_IDS;
const OTHER = 'a9fe2a14-93a5-4a77-bbf3-91440fe5c411';
const env = { PLATFORM_API_BASE: 'https://api.example/v1', PLATFORM_APP_ORIGIN: 'https://app.example', REID_APP_URL: 'https://reid.example' };
const config = proxyConfig(env);
const request = path => new Request(`https://app.example/api/platform/${path}`);
const page = (ids, nextCursor = null) => new Response(JSON.stringify({ items: ids.map(id => ({ id, title: id })), nextCursor }), { headers: { 'Content-Type': 'application/json' } });

test('defaults to IDOS and INFRA Global, and accepts a valid override only', () => {
  assert.deepEqual([...visibleProjectIds({})], [IDOS, INFRA_GLOBAL]);
  assert.deepEqual([...visibleProjectIds({ VISIBLE_PROJECT_IDS: ` ${OTHER.toUpperCase()} ` })], [OTHER]);
  assert.deepEqual([...visibleProjectIds({ VISIBLE_PROJECT_IDS: `${OTHER},not-a-uuid` })], [IDOS, INFRA_GLOBAL]);
  assert.equal(projectVisible(IDOS, {}), true);
  assert.equal(projectVisible(OTHER, {}), false);
  assert.deepEqual(projectPathScope('projects?cursor=x'), { kind: 'list' });
  assert.deepEqual(projectPathScope(`projects/${OTHER}/supply`), { kind: 'project', id: OTHER });
  assert.equal(projectPathScope('multichain/portfolio'), null);
});

test('BFF list returns only the visible projects from every backend page as one page', async () => {
  const pages = [page([OTHER, IDOS], OTHER.replace('a', 'b')), page([INFRA_GLOBAL, 'c30fb05e-18dc-4eca-a2d8-f44b1df914d3'])];
  const urls = [];
  const res = await proxyPlatform(request('projects'), ['projects'], config, async url => { urls.push(String(url)); return pages.shift(); });
  assert.equal(res.status, 200);
  assert.equal(urls.length, 2);
  assert.match(urls[1], /\?cursor=/);
  const body = await res.json();
  assert.deepEqual(body.items.map(item => item.id), [IDOS, INFRA_GLOBAL]);
  assert.equal(body.nextCursor, null);
  assert.equal(res.headers.get('cache-control'), 'private, no-store, max-age=0');
});

test('BFF refuses hidden project details and quotes without calling the backend', async () => {
  let calls = 0;
  const fetcher = async () => { calls++; return page([]); };
  for (const path of [`projects/${OTHER}`, `projects/${OTHER}/supply`, `projects/${OTHER}/multichain-quote`]) {
    assert.equal((await proxyPlatform(request(path), path.split('/'), config, fetcher)).status, 404);
  }
  assert.equal(calls, 0);
  assert.equal((await proxyPlatform(request(`projects/${IDOS}`), ['projects', IDOS], config, async () => new Response('{}'))).status, 200);
});

test('a cursor request gets an empty final page, and backend failures stay failures', async () => {
  const cursor = await proxyPlatform(new Request(`https://app.example/api/platform/projects?cursor=${IDOS}`), ['projects'], config, async () => { throw new Error('must not fetch'); });
  assert.deepEqual(await cursor.json(), { items: [], nextCursor: null });
  assert.equal((await proxyPlatform(request('projects'), ['projects'], config, async () => new Response('', { status: 500 }))).status, 503);
  assert.equal((await proxyPlatform(request('projects'), ['projects'], config, async () => new Response('not json'))).status, 502);
});
