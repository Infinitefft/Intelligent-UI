import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { setTimeout as delay } from 'node:timers/promises';
import { test } from 'node:test';
import { buildApp } from '../src/app.js';
import type { AdapterEvent } from '../src/types.js';

const uiTail = 'ui\n{"id":"study","initialState":{"read":false}}\n{"id":"card","parentId":null,"type":"card","label":"学习"}\n{"id":"read","parentId":"card","type":"checkbox","label":"阅读","bind":"read"}\n:::endui\n';

test('未配置凭据仍可健康检查，请求输入在调用模型前校验', async () => {
  const app = buildApp({ baseURL: 'http://127.0.0.1', apiKey: '', model: '', timeoutMs: 1000 });
  try {
    assert.equal((await app.inject('/health')).statusCode, 200);
    for (const payload of [{}, { message: '' }, { message: '   ' }]) {
      assert.equal((await app.inject({ method: 'POST', url: '/api/chat', payload })).statusCode, 400);
    }
    assert.equal((await app.inject({ method: 'POST', url: '/api/chat', payload: { message: 'hello' } })).statusCode, 503);
  } finally {
    await app.close();
  }
});

test('UI 原文不在 Node 校验，模型截断或异常结束不发送 done', async () => {
  const raw = '前文\n:::ui\n{"id":"unfinished"';
  const upstream = createServer(async (request, response) => {
    let body = '';
    for await (const chunk of request) body += chunk;
    const message = JSON.parse(body).messages.at(-1).content;
    response.writeHead(200, { 'Content-Type': 'text/event-stream' });
    response.write(`data: ${JSON.stringify({ choices: [{ delta: { content: raw }, finish_reason: null }] })}\n\n`);
    if (message !== 'disconnected') {
      response.write(`data: ${JSON.stringify({ choices: [{ delta: {}, finish_reason: message === 'limited' ? 'length' : 'stop' }] })}\n\n`);
    }
    response.end('data: [DONE]\n\n');
  });
  await new Promise<void>((resolve) => upstream.listen(0, '127.0.0.1', resolve));
  const address = upstream.address();
  assert.ok(address && typeof address === 'object');
  const app = buildApp({ baseURL: `http://127.0.0.1:${address.port}/v1`, apiKey: 'test', model: 'test', timeoutMs: 3000 });
  try {
    for (const message of ['invalid-ui', 'limited', 'disconnected']) {
      const response = await app.inject({ method: 'POST', url: '/api/chat', payload: { message } });
      const events: AdapterEvent[] = response.body.trim().split('\n').map((line) => JSON.parse(line));
      assert.deepEqual(events[0], { type: 'model.delta', text: raw });
      assert.equal(events.length, 2);
      assert.equal(events[1].type, message === 'invalid-ui' ? 'done' : 'error');
    }
  } finally {
    await app.close();
    upstream.closeAllConnections();
    await new Promise<void>((resolve, reject) => upstream.close((error) => error ? reject(error) : resolve()));
  }
});

test('模型原文立即转发，保留分片边界、失败、超时和独立请求取消', async () => {
  let calls = 0;
  let closed = 0;
  let releaseContinuation: () => void = () => {};
  const continuation = new Promise<void>((resolve) => { releaseContinuation = resolve; });
  const upstream = createServer(async (request, response) => {
    let body = '';
    for await (const chunk of request) body += chunk;
    const payload = JSON.parse(body);
    assert.equal(payload.stream, true);
    assert.equal(payload.model, 'test-model');
    calls += 1;
    const question = payload.messages.at(-1).content;
    if (question === 'fail') {
      response.writeHead(401).end('{"error":{"message":"private error body"}}');
      return;
    }
    response.writeHead(200, { 'Content-Type': 'text/event-stream' });
    response.on('close', () => { closed += 1; });
    function send(text: string) {
      response.write(`data: ${JSON.stringify({ choices: [{ delta: { content: text }, finish_reason: null }] })}\n\n`);
    }
    send('前文\n');
    if (question === 'wait') return;
    send(':::');
    // 分隔符只到了一半就等待下游确认，验证没有缓存到行结束。
    await continuation;
    if (response.destroyed) return;
    send(uiTail);
    send('后文');
    response.end(`data: ${JSON.stringify({ choices: [{ delta: {}, finish_reason: 'stop' }] })}\n\ndata: [DONE]\n\n`);
  });
  await new Promise<void>((resolve) => upstream.listen(0, '127.0.0.1', resolve));
  const address = upstream.address();
  assert.ok(address && typeof address === 'object');
  const config = { baseURL: `http://127.0.0.1:${address.port}/v1`, apiKey: 'test-key', model: 'test-model', timeoutMs: 3000 };
  const app = buildApp(config);
  const timeoutApp = buildApp({ ...config, timeoutMs: 300 });
  try {
    const appURL = await app.listen({ host: '127.0.0.1', port: 0 });
    const timeoutURL = await timeoutApp.listen({ host: '127.0.0.1', port: 0 });
    async function post(url: string, message: string, signal?: AbortSignal) {
      return fetch(`${url}/api/chat`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message }), signal,
      });
    }

    const cancel = new AbortController();
    const cancelled = await post(appURL, 'wait', cancel.signal);
    const reader = cancelled.body!.getReader();
    await reader.read();
    cancel.abort();
    reader.releaseLock();

    const response = await post(appURL, 'normal');
    assert.match(response.headers.get('content-type')!, /application\/x-ndjson/);
    const output = response.body!.pipeThrough(new TextDecoderStream()).getReader();
    let received = '';
    while (received.trim().split('\n').length < 2) {
      const { value, done } = await output.read();
      assert.equal(done, false);
      received += value;
    }
    assert.ok(!received.includes('后文'));
    releaseContinuation();
    while (true) {
      const { value, done } = await output.read();
      if (done) break;
      received += value;
    }
    output.releaseLock();
    const events: AdapterEvent[] = received.trim().split('\n').map((line) => JSON.parse(line));
    assert.deepEqual(events, [
      { type: 'model.delta', text: '前文\n' },
      { type: 'model.delta', text: ':::' },
      { type: 'model.delta', text: uiTail },
      { type: 'model.delta', text: '后文' },
      { type: 'done' },
    ]);

    const failed = await post(appURL, 'fail');
    const failure = await failed.text();
    assert.match(failure, /401/);
    assert.ok(!failure.includes('private error body'));

    const timedOut = await post(timeoutURL, 'wait');
    const timeoutEvents = (await timedOut.text()).trim().split('\n').map((line) => JSON.parse(line));
    assert.equal(timeoutEvents.at(-1).type, 'error');
    assert.equal(timeoutEvents.at(-1).message, '模型请求超时');
    await delay(100);
    assert.equal(calls, 4);
    assert.equal(closed, 3);
  } finally {
    releaseContinuation();
    await app.close();
    await timeoutApp.close();
    upstream.closeAllConnections();
    await new Promise<void>((resolve, reject) => upstream.close((error) => error ? reject(error) : resolve()));
  }
});
