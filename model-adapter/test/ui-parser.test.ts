import assert from 'node:assert/strict';
import { test } from 'node:test';
import { UiParser } from '../src/ui-parser.js';
import type { ModelEvent } from '../src/types.js';
import { block } from './ui-fixture.js';
import { parseUiBlock } from '../src/ui-validation.js';

function mergeText(events: ModelEvent[]): ModelEvent[] {
  const merged: ModelEvent[] = [];
  for (const event of events) {
    const last = merged.at(-1);
    if (event.type === 'text.delta' && last?.type === 'text.delta') last.text += event.text;
    else merged.push({ ...event });
  }
  return merged;
}

test('分隔符跨任意片段、CRLF、中文和同片段多事件均保持顺序', () => {
  for (const newline of ['\n', '\r\n']) {
    const input = ['前文', ':::ui', JSON.stringify(block), ':::endui', '后文'].join(newline);
    for (let size = 1; size <= input.length; size += 1) {
      const parser = new UiParser();
      const events: ModelEvent[] = [];
      for (let offset = 0; offset < input.length; offset += size) {
        events.push(...parser.push(input.slice(offset, offset + size)));
      }
      events.push(...parser.finish());
      assert.deepEqual(mergeText(events), [
        { type: 'text.delta', text: '前文\n' },
        { type: 'ui.block', block },
        { type: 'text.delta', text: '后文' },
      ]);
    }
  }
});

test('普通文字立即发出，行内标记和相似前缀作为正文保留', () => {
  const parser = new UiParser();
  assert.deepEqual(parser.push('hello'), [{ type: 'text.delta', text: 'hello' }]);
  const text = ' :::ui\n:::ui-extra\n';
  assert.deepEqual(parser.push(text), [{ type: 'text.delta', text }]);
});

test('无效或未闭合 UI 产生警告，正文仍保留', () => {
  const parser = new UiParser();
  const events = parser.push('前文\n:::ui\n{bad}\n:::endui\n后文');
  assert.equal(events[1].type, 'warning');
  assert.deepEqual(events[2], { type: 'text.delta', text: '后文' });
  const truncated = new UiParser();
  assert.deepEqual(truncated.push(':::ui\n{"type":'), []);
  assert.equal(truncated.finish()[0].type, 'warning');
});

test('UI Schema、重复 ID 和大小边界', () => {
  for (const invalid of [
    { ...block, tree: { ...block.tree, type: 'unknown' } },
    { ...block, initialState: { plan: 'false' } },
    { ...block, tree: { id: 'box', type: 'checkbox', label: '测试', bind: 'missing' } },
    { ...block, tree: { ...block.tree, children: [block.tree.children[0], block.tree.children[0]] } },
    { ...block, tree: { ...block.tree, label: 'x'.repeat(65536) } },
  ]) {
    const parser = new UiParser();
    assert.equal(parser.push(`:::ui\n${JSON.stringify(invalid)}\n:::endui\n`)[0].type, 'warning');
  }
  const parser = new UiParser();
  const source = `:::ui\n${JSON.stringify(block)}\n:::endui\n`;
  assert.equal(parser.push(source)[0].type, 'ui.block');
  assert.equal(parser.push(source)[0].type, 'warning');
});

test('容器可以嵌套、调整顺序和省略进度，叶子节点也能作为根节点', () => {
  const checkbox = block.tree.children[0];
  const nested = {
    ...block,
    tree: {
      ...block.tree,
      children: [{ id: 'nested', type: 'card', label: '分组', children: [checkbox] }],
    },
  };
  assert.deepEqual(parseUiBlock(JSON.stringify(nested)), nested);
  const leafRoot = { ...block, tree: checkbox };
  assert.deepEqual(parseUiBlock(JSON.stringify(leafRoot)), leafRoot);
  const reversed = { ...block, tree: { ...block.tree, children: [...block.tree.children].reverse() } };
  assert.deepEqual(parseUiBlock(JSON.stringify(reversed)), reversed);
  const empty = { ...block, initialState: {}, tree: { ...block.tree, children: [] } };
  assert.deepEqual(parseUiBlock(JSON.stringify(empty)), empty);
});

test('拦截错误的计算、状态引用和超出限制的树', () => {
  const progress = block.tree.children[1];
  for (const tree of [
    { ...progress, max: 0 },
    { ...progress, valueFrom: { fn: 'eval', args: ['plan'] } },
    { ...progress, valueFrom: { fn: 'countChecked', args: ['missing'] } },
    { id: 'bad', type: 'checkbox', label: '错误绑定', bind: 'toString' },
  ]) {
    assert.throws(() => parseUiBlock(JSON.stringify({ ...block, tree })));
  }
  let deep: unknown = block.tree;
  for (let index = 0; index < 16; index += 1) {
    deep = { id: `level-${index}`, type: 'card', label: '嵌套', children: [deep] };
  }
  assert.throws(() => parseUiBlock(JSON.stringify({ ...block, tree: deep })));
  const children = Array.from({ length: 200 }, (_, index) => ({
    id: `node-${index}`, type: 'checkbox', label: '任务', bind: 'plan',
  }));
  assert.throws(() => parseUiBlock(JSON.stringify({ ...block, tree: { ...block.tree, children } })));
});

test('结束行没有最后换行也能发布完整 UI', () => {
  const parser = new UiParser();
  assert.deepEqual(parser.push(`:::ui\n${JSON.stringify(block)}\n:::endui`), []);
  assert.deepEqual(parser.finish(), [{ type: 'ui.block', block }]);
});
