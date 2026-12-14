import test from 'node:test';
import assert from 'node:assert/strict';
const { fetchPrices, readToken, tronToHex } = await import('../src/lib/wallet-chain.ts');

test('prices come from CoinGecko, falling back to Binance', async () => {
  const cg = async () => new Response(JSON.stringify({ binancecoin: { usd: 600 }, ethereum: { usd: 3000 }, tron: { usd: 0.25 }, tether: { usd: 1 } }));
  assert.deepEqual((({ BNB, ETH, TRX, USDT, source }) => ({ BNB, ETH, TRX, USDT, source }))(await fetchPrices(cg)), { BNB: 600, ETH: 3000, TRX: 0.25, USDT: 1, source: 'CoinGecko' });
  const fb = async url => String(url).includes('coingecko') ? new Response('{}', { status: 429 }) : new Response(JSON.stringify([{ symbol: 'BNBUSDT', price: '601' }, { symbol: 'ETHUSDT', price: '3001' }, { symbol: 'TRXUSDT', price: '0.26' }]));
  const p = await fetchPrices(fb); assert.equal(p.source, 'Binance'); assert.equal(p.TRX, 0.26);
});

test('TRON base58 addresses convert to hex and bad ones are refused', () => {
  assert.equal(tronToHex('TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t'), 'a614f803b6fd780986a42c78ec9c7f77e6ded13c');
  assert.throws(() => tronToHex('0x123'));
});

test('an EVM token import reads symbol, name, decimals and balance', async () => {
  const str = s => '0x' + (32).toString(16).padStart(64, '0') + s.length.toString(16).padStart(64, '0') + Buffer.from(s).toString('hex').padEnd(64, '0');
  const answers = { '0x95d89b41': str('LINK'), '0x06fdde03': str('ChainLink'), '0x313ce567': '0x' + (18).toString(16).padStart(64, '0') };
  const fetcher = async (_u, init) => { const data = JSON.parse(init.body).params[0].data; return new Response(JSON.stringify({ result: answers[data] ?? '0x' + (5n * 10n ** 18n).toString(16).padStart(64, '0') })); };
  const t = await readToken('sepolia', '0x779877A7B0D9E8603169DdbD7836e478b4624789', '0x' + '1'.repeat(40), fetcher);
  assert.deepEqual([t.symbol, t.name, t.decimals, t.balanceAtomic], ['LINK', 'ChainLink', 18, (5n * 10n ** 18n).toString()]);
  await assert.rejects(readToken('sepolia', 'nope', '0x' + '1'.repeat(40), fetcher));
});
