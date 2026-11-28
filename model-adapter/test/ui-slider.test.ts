import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { MathExpression, UIBlock } from '../src/types.js';
import { UiParser } from '../src/ui-parser.js';
import { parseUiBlock } from '../src/ui-validation.js';

const slider = {
  id: 'people-slider', type: 'slider' as const, label: '人数',
  min: 0, max: 10, step: 1, bind: 'people',
};
const expression: MathExpression = {
  type: 'operator', operator: '*',
  left: { type: 'variable', key: 'people' },
  right: {
    type: 'operator', operator: '+',
    left: { type: 'variable', key: 'price' },
    right: { type: 'constant', value: 0 },
  },
};
const number = {
  id: 'total', type: 'number' as const, label: '总价', valueFrom: expression,
};
const block: UIBlock = {
  id: 'budget',
  initialState: { people: 2, price: 0.5, checked: false },
  tree: {
    id: 'budget-card', type: 'card', label: '预算',
    children: [
      slider,
      { ...slider, id: 'price-slider', min: 0, max: 1, step: 0.1, bind: 'price' },
      number,
      { id: 'check', type: 'checkbox', label: '确认', bind: 'checked' },
      { id: 'progress', type: 'progress', label: '进度', max: 1, valueFrom: { fn: 'countChecked', args: ['checked'] } },
    ],
  },
};

test('数字和布尔状态共存，支持小数滑块、嵌套 AST 和零常量', () => {
  assert.deepEqual(parseUiBlock(JSON.stringify(block)), block);
  const parser = new UiParser();
  const events = [];
  for (const character of `前文\n:::ui\n${JSON.stringify(block)}\n:::endui\n后文`) {
    events.push(...parser.push(character));
  }
  events.push(...parser.finish());
  assert.deepEqual(events.filter((event) => event.type === 'ui.block'), [{ type: 'ui.block', block }]);
  assert.equal(events.some((event) => event.type === 'warning'), false);
  assert.equal(events.filter((event) => event.type === 'text.delta').map((event) => event.text).join(''), '前文\n后文');
});

test('拒绝非法范围、步长、状态类型和表达式', () => {
  const invalidNodes = [
    { ...slider, min: null },
    { ...slider, max: 0 },
    { ...slider, step: 0 },
    { ...slider, max: 1 },
    { ...slider, bind: 'checked' },
    { ...slider, bind: 'missing' },
    { ...slider, bind: 'toString' },
    { id: 'check', type: 'checkbox', label: '错误', bind: 'people' },
    { id: 'progress', type: 'progress', label: '错误', max: 1, valueFrom: { fn: 'countChecked', args: ['people'] } },
    ...[
      null,
      { type: 'constant' },
      { type: 'variable', key: 'checked' },
      { type: 'variable', key: 'missing' },
      { type: 'variable', key: 'toString' },
      { ...expression, operator: '^' },
      { ...expression, right: null },
      { ...expression, left: undefined },
    ].map((valueFrom) => ({ ...number, valueFrom })),
  ];
  for (const tree of invalidNodes) {
    assert.throws(() => parseUiBlock(JSON.stringify({ ...block, tree })), JSON.stringify(tree));
  }
});

test('数学表达式分别限制深度和节点总数', () => {
  let deep: MathExpression = { type: 'constant', value: 0 };
  for (let index = 0; index < 16; index += 1) {
    deep = { type: 'operator', operator: '+', left: deep, right: { type: 'constant', value: 1 } };
  }
  assert.throws(() => parseUiBlock(JSON.stringify({ ...block, tree: { ...number, valueFrom: deep } })), /16 层/);

  // 平衡树深度小，但 255 个节点超过总数上限。
  let wide: MathExpression = { type: 'constant', value: 1 };
  for (let index = 0; index < 7; index += 1) {
    wide = { type: 'operator', operator: '+', left: wide, right: wide };
  }
  assert.throws(() => parseUiBlock(JSON.stringify({ ...block, tree: { ...number, valueFrom: wide } })), /200 个节点/);
});
