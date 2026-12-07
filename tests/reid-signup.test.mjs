import assert from 'node:assert/strict';
import test from 'node:test';
import { appDownloads, registerReid, signupConfig, SignupError, validateSignup, verifyEmail } from '../src/lib/reid/signup.ts';

const config = signupConfig({});
const jwt = (n) => `aaa.${'b'.repeat(n)}.ccc`;
const reply = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const good = { username: 'Amira7', email: ' Amira@Example.com ', password: 'Secret123', acceptTerms: true };

test('defaults to the UAT gateway, this site\'s web app id and the UAT app slug', () => {
  assert.deepEqual(config, { gateway: 'https://uat-user-gateway.reidentity.net', appId: 'investments-portal', applicationSlug: 'reid-app' });
  assert.throws(() => signupConfig({ REID_USERS_GATEWAY_URL: 'http://insecure.example' }));
});

test('validation follows the reID app rules', () => {
  assert.deepEqual(validateSignup(good).value, { username: 'amira7', email: 'amira@example.com', password: 'Secret123', acceptTerms: true });
  const errors = (body) => validateSignup({ ...good, ...body }).errors;
  assert.equal(errors({ username: 'amira' }).username, 'Add at least one number');
  assert.equal(errors({ username: 'am ira7' }).username, 'Usernames can’t contain spaces');
  assert.equal(errors({ username: 'a'.repeat(30) + '1' }).username, 'Keep it under 30 characters');
  assert.equal(errors({ email: 'nope' }).email, 'Enter a valid email address');
  assert.equal(errors({ password: 'Short1' }).password, 'Use at least 8 characters');
  assert.equal(errors({ password: 'lowercase1' }).password, 'Add an uppercase letter');
  assert.equal(errors({ password: 'NoNumberHere' }).password, 'Add a number');
  assert.ok(errors({ acceptTerms: false }).acceptTerms);
});

test('register gets a web app token, registers, then emails the code with the new session', async () => {
  const calls = [];
  const fetcher = async (url, init) => {
    calls.push({ url, method: init.method, auth: init.headers.Authorization, body: init.body ? JSON.parse(init.body) : null });
    if (url.endsWith('/mobile/app_token')) return reply(200, { statusCode: 200, app_token: jwt(20) });
    if (url.endsWith('/public/auth/register')) return reply(201, { statusCode: 201, token: jwt(40) });
    return reply(200, { statusCode: 200 });
  };
  const result = await registerReid(validateSignup(good).value, config, fetcher);
  assert.deepEqual(result, { token: jwt(40), email: 'amira@example.com', codeSent: true });
  assert.deepEqual(calls.map(c => `${c.method} ${c.url.replace(config.gateway, '')}`), ['POST /mobile/app_token', 'POST /public/auth/register', 'GET /auth/email_code?category=email_verification']);
  assert.equal(calls[0].body.platform, 'web'); assert.equal(calls[0].body.app_id, 'investments-portal'); assert.match(calls[0].body.install_id, /^[0-9a-f-]{36}$/);
  assert.equal(calls[1].auth, `Bearer ${jwt(20)}`);
  assert.deepEqual(calls[1].body, { username: 'amira7', email: 'amira@example.com', password: 'Secret123', accept_terms: true, platform: 'web', application_slug: 'reid-app' });
  assert.equal(calls[2].auth, `Bearer ${jwt(40)}`);
});

test('gateway refusals become safe, field-specific messages that never echo the password', async () => {
  const fetcher = async (url) => url.endsWith('/mobile/app_token') ? reply(200, { app_token: jwt(20) }) : reply(400, { statusCode: 400, message: 'Username already exists' });
  await assert.rejects(registerReid(validateSignup(good).value, config, fetcher), error => error instanceof SignupError && error.field === 'username' && error.message === 'Username already exists' && !error.message.includes('Secret123'));
  const leaky = async (url) => url.endsWith('/mobile/app_token') ? reply(200, { app_token: jwt(20) }) : reply(500, { message: 'MongoServerError: E11000 duplicate key' });
  await assert.rejects(registerReid(validateSignup(good).value, config, leaky), error => error.status === 502 && !/Mongo/.test(error.message));
  const notAllowed = async () => reply(400, { message: 'Unknown app' });
  await assert.rejects(registerReid(validateSignup(good).value, config, notAllowed), error => error.status === 503);
  const down = async () => { throw new Error('ECONNREFUSED'); };
  await assert.rejects(registerReid(validateSignup(good).value, config, down), error => error.status === 503 && !/ECONN/.test(error.message));
});

test('a failed code email still returns the new account so the user can resend', async () => {
  const fetcher = async (url) => url.endsWith('/mobile/app_token') ? reply(200, { app_token: jwt(20) }) : url.endsWith('/register') ? reply(201, { token: jwt(40) }) : reply(500, {});
  assert.equal((await registerReid(validateSignup(good).value, config, fetcher)).codeSent, false);
});

test('verify checks the code shape and posts it with the session token', async () => {
  await assert.rejects(verifyEmail(jwt(40), '12345', config, async () => reply(200, {})), /6-digit/);
  let seen;
  await verifyEmail(jwt(40), '123456', config, async (url, init) => { seen = { url, auth: init.headers.Authorization, body: JSON.parse(init.body) }; return reply(200, { statusCode: 200 }); });
  assert.deepEqual(seen, { url: `${config.gateway}/auth/verify_email`, auth: `Bearer ${jwt(40)}`, body: { code: '123456' } });
  await assert.rejects(verifyEmail(jwt(40), '123456', config, async () => reply(400, { message: 'Invalid code' })), /Invalid code/);
});

test('download links accept https only', () => {
  assert.deepEqual(appDownloads({}), { ios: null, android: null });
  assert.deepEqual(appDownloads({ REID_IOS_APP_URL: 'https://testflight.apple.com/join/AbCd1234', REID_ANDROID_APP_URL: 'javascript:alert(1)' }), { ios: 'https://testflight.apple.com/join/AbCd1234', android: null });
});
