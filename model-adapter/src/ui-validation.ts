import type { UIBlock, UINode } from './types.js';

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isText(value: unknown): value is string {
  return typeof value === 'string' && value.trim() !== '';
}

// 这里校验模型生成的数据边界，渲染器只接收允许的节点和状态引用。
export function parseUiBlock(json: string): UIBlock {
  const value: unknown = JSON.parse(json);
  if (!isObject(value) || !isText(value.id) || !isObject(value.initialState)) {
    throw new Error('UI 块必须包含非空 id、initialState 和 tree');
  }

  const entries = Object.entries(value.initialState);
  if (entries.length > 200) throw new Error('UI 块最多包含 200 个状态键');
  const initialState = Object.fromEntries(entries.map(([key, checked]) => {
    if (!isText(key) || typeof checked !== 'boolean') {
      throw new Error('initialState 的键必须非空，值必须是布尔值');
    }
    return [key, checked] as const;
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
        if (!isText(input.bind) || !Object.hasOwn(initialState, input.bind)) {
          throw new Error('checkbox.bind 必须引用 initialState 中的键');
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
          if (!isText(key) || !Object.hasOwn(initialState, key)) {
            throw new Error('countChecked.args 必须引用 initialState 中的键');
          }
          return key;
        });
        return { id, type: 'progress', label, max: input.max, valueFrom: { fn: 'countChecked', args } };
      }

      default:
        throw new Error('当前只允许 card、checkbox 和 progress 节点');
    }
  }

  return { id: value.id, initialState, tree: parseNode(value.tree, 1) };
}
