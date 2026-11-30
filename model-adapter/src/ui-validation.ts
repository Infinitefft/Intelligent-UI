import type { ImageItem, MathExpression, UIBlock, UINode, UIState } from './types.js';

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
    if (!isText(key) || (typeof stateValue !== 'boolean' && typeof stateValue !== 'string' && !isFiniteNumber(stateValue))) {
      throw new Error('initialState 的键必须非空，值必须是字符串、布尔值或有限数字');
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
      case 'image':
        return { ...parseImageItem(input), id, type: 'image' };

      case 'imageGallery': {
        if (!Array.isArray(input.images) || input.images.length === 0 || input.images.length > 200) {
          throw new Error('imageGallery 必须包含 1 到 200 张图片');
        }
        return { id, type: 'imageGallery', label, images: input.images.map(parseImageItem) };
      }

      case 'card': {
        if (!Array.isArray(input.children)) throw new Error('card.children 必须是数组');
        const children = input.children.map((child: unknown) => parseNode(child, depth + 1));
        return { id, type: 'card', label, children };
      }

      case 'input':
      case 'select': {
        const { bind, required } = input;
        if (!isText(bind) || !Object.hasOwn(initialState, bind) || typeof initialState[bind] !== 'string') {
          throw new Error(`${input.type}.bind 必须引用字符串状态`);
        }
        if (required !== undefined && typeof required !== 'boolean') {
          throw new Error('required 必须是布尔值');
        }
        if (input.type === 'input') {
          const { minLength, maxLength } = input;
          for (const length of [minLength, maxLength]) {
            if (length !== undefined && (typeof length !== 'number' || !Number.isSafeInteger(length) || length < 0)) {
              throw new Error('Input 长度限制必须是非负安全整数');
            }
          }
          if (typeof minLength === 'number' && typeof maxLength === 'number' && minLength > maxLength) {
            throw new Error('minLength 不能超过 maxLength');
          }
          return {
            id, type: 'input', label, bind, required,
            minLength: minLength as number | undefined,
            maxLength: maxLength as number | undefined,
          };
        }
        if (!Array.isArray(input.options) || input.options.length === 0) {
          throw new Error('Select 必须提供非空选项数组');
        }
        const values = new Set<string>();
        const options = input.options.map((option: unknown) => {
          if (!isObject(option) || !isText(option.label) || !isText(option.value)) {
            throw new Error('Select 选项 label 和 value 必须非空');
          }
          if (values.has(option.value)) throw new Error('Select 选项 value 不能重复');
          values.add(option.value);
          return { label: option.label, value: option.value };
        });
        // 空字符串代表未选择，必填规则由用户提交时的前端校验执行。
        if (initialState[bind] !== '' && !values.has(initialState[bind] as string)) {
          throw new Error('Select 非空初始值必须匹配一个选项');
        }
        return { id, type: 'select', label, bind, required, options };
      }

      case 'button': {
        if (!Array.isArray(input.keys) || input.keys.length === 0) {
          throw new Error('Button keys 必须是非空数组');
        }
        const seen = new Set<string>();
        const keys = input.keys.map((key: unknown) => {
          if (!isText(key) || !Object.hasOwn(initialState, key)) {
            throw new Error('Button key 必须引用当前块状态');
          }
          if (seen.has(key)) throw new Error('Button keys 不能重复');
          seen.add(key);
          return key;
        });
        if (!isText(input.promptTemplate)) throw new Error('Button promptTemplate 必须非空');
        // 与浏览器 buildPrompt 一致，只解析模板本身，不执行代码。
        for (const part of input.promptTemplate.split('{{').slice(1)) {
          const end = part.indexOf('}}');
          if (end === -1) throw new Error('Button 占位符缺少结束标记');
          if (!seen.has(part.slice(0, end))) throw new Error('Button 占位符必须引用已声明的 key');
        }
        return { id, type: 'button', label, keys, promptTemplate: input.promptTemplate };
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
        throw new Error('不支持的 UI 节点类型');
    }
  }

  return { id: value.id, initialState, tree: parseNode(value.tree, 1) };
}

function parseImageItem(input: unknown): ImageItem {
  if (!isObject(input) || !isText(input.label) || !isText(input.alt) || !isText(input.url)) {
    throw new Error('图片必须提供非空 url、label 和 alt');
  }
  const url = input.url;
  if (url.trim() !== url || url.includes('\\') || [...url].some((character) => character.charCodeAt(0) < 32 || character.charCodeAt(0) === 127)) {
    throw new Error('图片 URL 格式不合法');
  }
  if (url.startsWith('/') && !url.startsWith('//')) {
    return { url, label: input.label, alt: input.alt };
  }
  const parsed = new URL(url);
  if ((!url.startsWith('http://') && !url.startsWith('https://')) || !parsed.hostname || parsed.username || parsed.password) {
    throw new Error('图片 URL 必须使用 HTTP(S) 或站内根路径');
  }
  return { url, label: input.label, alt: input.alt };
}
