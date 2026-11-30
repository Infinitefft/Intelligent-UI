import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { setTimeout as delay } from 'node:timers/promises';
import { test } from 'node:test';
import { buildApp } from '../src/app.js';
import type { ModelEvent } from '../src/types.js';
import { block } from './ui-fixture.js';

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

test('模拟真实模型 SSE 协议，验证转换、失败、超时和独立请求取消', async () => {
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
    send(`ui\n${JSON.stringify(block)}\n:::endui\n`);
    // 测试端收到完整 UI 后才允许模型继续输出，验证适配器没有等整轮完成。
    await continuation;
    if (response.destroyed) return;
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
    while (!received.includes('"type":"ui.block"')) {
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
    const events: ModelEvent[] = received.trim().split('\n').map((line) => JSON.parse(line));
    assert.deepEqual(events.map((event) => event.type), ['text.delta', 'ui.block', 'text.delta', 'done']);
    assert.deepEqual(events[1], { type: 'ui.block', block });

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
