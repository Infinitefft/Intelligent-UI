import type { MathExpression, UIBlock, UINode, UIState } from './types.js';

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isText(value: unknown): value is string {
  return typeof value === 'string' && value.trim() !== '';
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

// 这里校验模型生成的数据边界，渲染器只接收允许的节点和状态引用。
export function parseUiBlock(json: string): UIBlock {
  const value: unknown = JSON.parse(json);
  if (!isObject(value) || !isText(value.id) || !isObject(value.initialState)) {
    throw new Error('UI 块必须包含非空 id、initialState 和 tree');
  }

  const entries = Object.entries(value.initialState);
  if (entries.length > 200) throw new Error('UI 块最多包含 200 个状态键');
  const initialState: UIState = Object.fromEntries(entries.map(([key, stateValue]) => {
    if (!isText(key) || (typeof stateValue !== 'boolean' && !isFiniteNumber(stateValue))) {
      throw new Error('initialState 的键必须非空，值必须是布尔值或有限数字');
    }
    return [key, stateValue] as const;
  }));

  const nodeIds = new Set<string>();

  function parseNode(input: unknown, depth: number): UINode {
    if (depth > 16 || nodeIds.size >= 200) throw new Error('UI 树最多 16 层、200 个节点');
    if (!isObject(input) || !isText(input.id) || !isText(input.label)) {
      throw new Error('每个节点必须包含非空 id 和 label');
    }
    if (nodeIds.has(input.id)) throw new Error('同一 UI 树中的节点 id 重复');
    nodeIds.add(input.id);
    const { id, label } = input;

    switch (input.type) {
      case 'card': {
        if (!Array.isArray(input.children)) throw new Error('card.children 必须是数组');
        const children = input.children.map((child: unknown) => parseNode(child, depth + 1));
        return { id, type: 'card', label, children };
      }

      case 'checkbox':
        if (!isText(input.bind) || !Object.hasOwn(initialState, input.bind) || typeof initialState[input.bind] !== 'boolean') {
          throw new Error('checkbox.bind 必须引用 initialState 中的布尔状态');
        }
        return { id, type: 'checkbox', label, bind: input.bind };

      case 'progress': {
        if (typeof input.max !== 'number' || !Number.isFinite(input.max) || input.max <= 0) {
          throw new Error('progress.max 必须是正数');
        }
        const expression = input.valueFrom;
        if (!isObject(expression) || expression.fn !== 'countChecked' || !Array.isArray(expression.args)) {
          throw new Error('progress.valueFrom 必须使用 countChecked 和状态键数组 args');
        }
        const args = expression.args.map((key: unknown) => {
          if (!isText(key) || !Object.hasOwn(initialState, key) || typeof initialState[key] !== 'boolean') {
            throw new Error('countChecked.args 必须引用 initialState 中的布尔状态');
          }
          return key;
        });
        return { id, type: 'progress', label, max: input.max, valueFrom: { fn: 'countChecked', args } };
      }

      case 'slider': {
        const { min, max, step, bind } = input;
        if (!isFiniteNumber(min) || !isFiniteNumber(max) || !isFiniteNumber(step)) {
          throw new Error('slider 必须提供有限数字 min、max 和 step');
        }
        if (min >= max || step <= 0) {
          throw new Error('slider 必须满足 min < max 且 step > 0');
        }
        if (!isText(bind) || !Object.hasOwn(initialState, bind)) {
          throw new Error('slider.bind 必须引用 initialState 中的数字状态');
        }
        const current = initialState[bind];
        if (typeof current !== 'number') {
          throw new Error('slider.bind 必须引用 initialState 中的数字状态');
        }
        if (current < min || current > max) {
          throw new Error('slider 初始值必须在 min 和 max 范围内');
        }
        return { id, type: 'slider', label, min, max, step, bind };
      }

      case 'number': {
        // 每个结果的 AST 独立计数，不执行模型提供的运算。
        let count = 0;
        function parseExpression(expression: unknown, depth: number): MathExpression {
          if (depth > 16 || count >= 200) {
            throw new Error('数学表达式最多 16 层、200 个节点');
          }
          count += 1;
          if (!isObject(expression)) throw new Error('数学表达式节点必须是对象');

          switch (expression.type) {
            case 'constant':
              if (!isFiniteNumber(expression.value)) throw new Error('constant.value 必须是有限数字');
              return { type: 'constant', value: expression.value };

            case 'variable': {
              const key = expression.key;
              if (!isText(key) || !Object.hasOwn(initialState, key) || typeof initialState[key] !== 'number') {
                throw new Error('variable.key 必须引用 initialState 中的数字状态');
              }
              return { type: 'variable', key };
            }

            case 'operator': {
              const operator = expression.operator;
              if (operator !== '+' && operator !== '-' && operator !== '*' && operator !== '/') {
                throw new Error('数学运算符只允许 +、-、*、/');
              }
              return {
                type: 'operator',
                operator,
                left: parseExpression(expression.left, depth + 1),
                right: parseExpression(expression.right, depth + 1),
              };
            }

            default:
              throw new Error('数学表达式只允许 constant、variable 和 operator');
          }
        }
        return { id, type: 'number', label, valueFrom: parseExpression(input.valueFrom, 1) };
      }

      default:
        throw new Error('当前只允许 card、checkbox、progress、slider 和 number 节点');
    }
  }

  return { id: value.id, initialState, tree: parseNode(value.tree, 1) };
}
