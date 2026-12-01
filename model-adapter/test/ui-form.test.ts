import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { test } from 'node:test';
import { buildApp } from '../src/app.js';
import { parseUiBlock } from '../src/ui-validation.js';
import { UiParser } from '../src/ui-parser.js';
import type { ModelEvent, UIBlock } from '../src/types.js';

const block = {
  id: 'form',
  initialState: { goal: '', level: '', days: 7, practice: false },
  tree: {
    id: 'card', type: 'card', label: '学习偏好', children: [
      { id: 'goal', type: 'input', label: '目标', bind: 'goal', required: true, minLength: 2, maxLength: 100 },
      { id: 'level', type: 'select', label: '基础', bind: 'level', required: true, options: [{ label: '入门', value: 'beginner' }] },
      { id: 'days', type: 'slider', label: '天数', bind: 'days', min: 1, max: 30, step: 1 },
      { id: 'practice', type: 'checkbox', label: '加入练习', bind: 'practice' },
      { id: 'submit', type: 'button', label: '提交', keys: ['goal', 'level', 'days', 'practice'], promptTemplate: '目标{{goal}}，基础{{level}}，天数{{days}}，练习{{practice}}。' },
    ],
  },
} satisfies UIBlock;
const answer = `请填写。\n:::ui\n${JSON.stringify(block)}\n:::endui\n提交后继续。`;

test('混合表单经过分片解析保留字段，允许必填字段初始为空', () => {
  assert.deepEqual(JSON.parse(JSON.stringify(parseUiBlock(JSON.stringify(block)))), block);
  const parser = new UiParser();
  const events: ModelEvent[] = [];
  for (const character of answer) events.push(...parser.push(character));
  events.push(...parser.finish());
  assert.equal(events.some((event) => event.type === 'warning'), false);
  assert.deepEqual(JSON.parse(JSON.stringify(events.find((event) => event.type === 'ui.block'))), { type: 'ui.block', block });
});

test('拦截非法表单字段、选项、状态引用和消息模板', () => {
  const [input, select, , , button] = block.tree.children;
  const invalid = [
    { ...input, bind: 'days' }, { ...input, bind: 'missing' },
    { ...input, required: 'true' }, { ...input, minLength: -1 },
    { ...input, maxLength: 0 }, { ...input, minLength: 0.5 },
    { ...select, options: [] }, { ...select, options: null },
    { ...select, options: [{ label: '入门', value: '' }] },
    { ...select, options: [{ label: '', value: 'a' }] },
    { ...select, options: [{ label: '一', value: 'a' }, { label: '二', value: 'a' }] },
    { ...button, keys: [] }, { ...button, keys: ['goal', 'goal'] },
    { ...button, keys: ['missing'] }, { ...button, keys: ['toString'] },
    { ...button, promptTemplate: ' ' }, { ...button, promptTemplate: '{{goal' },
    { ...button, promptTemplate: '{{}}' }, { ...button, promptTemplate: '{{missing}}' },
    { ...button, keys: ['days'], promptTemplate: '{{goal}}' },
  ];
  for (const tree of invalid) {
    assert.throws(() => parseUiBlock(JSON.stringify({ ...block, tree })), JSON.stringify(tree));
  }
  assert.throws(() => parseUiBlock(JSON.stringify({ ...block, initialState: { ...block.initialState, level: 'missing' } })));
  assert.doesNotThrow(() => parseUiBlock(JSON.stringify({ ...block, tree: { ...button, promptTemplate: '{{goal}}和{{goal}}' } })));
});

test('两轮模型请求携带原始表单历史，失败一轮不写入历史', async () => {
  const { children, ...root } = block.tree;
  const rawAnswer = [
    '请填写。', ':::ui',
    JSON.stringify({ id: block.id, initialState: block.initialState }),
    JSON.stringify({ ...root, parentId: null }),
    ...children.map((node) => JSON.stringify({ ...node, parentId: root.id })),
    ':::endui', '提交后继续。',
  ].join('\n');
  const requests: { role: string; content: string }[][] = [];
  const upstream = createServer(async (request, response) => {
    let body = '';
    for await (const chunk of request) body += chunk;
    const payload = JSON.parse(body);
    requests.push(payload.messages);
    const message = payload.messages.at(-1).content;
    if (message === 'fail') {
      response.writeHead(500).end('{"error":{"message":"failed"}}');
      return;
    }
    const text = message === '生成表单' ? rawAnswer : '根据你的填写内容生成计划。';
    response.writeHead(200, { 'Content-Type': 'text/event-stream' });
    // 模拟两段模型增量，而非一次返回完整结果。
    for (const content of [text.slice(0, 20), text.slice(20)]) {
      response.write(`data: ${JSON.stringify({ choices: [{ delta: { content }, finish_reason: null }] })}\n\n`);
    }
    response.end(`data: ${JSON.stringify({ choices: [{ delta: {}, finish_reason: 'stop' }] })}\n\ndata: [DONE]\n\n`);
  });
  await new Promise<void>((resolve) => upstream.listen(0, '127.0.0.1', resolve));
  const address = upstream.address();
  assert.ok(address && typeof address === 'object');
  const app = buildApp({ baseURL: `http://127.0.0.1:${address.port}/v1`, apiKey: 'test', model: 'test', timeoutMs: 3000 });
  try {
    const first = await app.inject({ method: 'POST', url: '/api/chat', payload: { message: '生成表单' } });
    const events = first.body.trim().split('\n').map((line) => JSON.parse(line));
    assert.deepEqual(events.map((event) => event.type), ['model.delta', 'model.delta', 'done']);
    assert.equal(events.slice(0, -1).map((event) => event.text).join(''), rawAnswer);
    assert.equal(events.at(-1).type, 'done');
    const failed = await app.inject({ method: 'POST', url: '/api/chat', payload: { message: 'fail' } });
    assert.equal(JSON.parse(failed.body).type, 'error');
    const submitted = '目标学习Go，基础beginner，天数7，练习是。';
    const second = await app.inject({ method: 'POST', url: '/api/chat', payload: { message: submitted } });
    assert.equal(JSON.parse(second.body.trim().split('\n').at(-1)!).type, 'done');
    assert.deepEqual(requests[2], [
      ...requests[0].slice(0, -1),
      { role: 'user', content: '生成表单' },
      { role: 'assistant', content: rawAnswer },
      { role: 'user', content: submitted },
    ]);
  } finally {
    await app.close();
    upstream.closeAllConnections();
    await new Promise<void>((resolve, reject) => upstream.close((error) => error ? reject(error) : resolve()));
  }
});
