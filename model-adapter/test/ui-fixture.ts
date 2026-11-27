import type { UIBlock } from '../src/types.js';

export const block = {
  id: 'todo',
  initialState: { plan: false },
  tree: {
    id: 'todo-card',
    type: 'card',
    label: '开发待办',
    children: [
      { id: 'plan-checkbox', type: 'checkbox', label: '列出任务', bind: 'plan' },
      {
        id: 'todo-progress', type: 'progress', label: '完成进度', max: 1,
        valueFrom: { fn: 'countChecked', args: ['plan'] },
      },
    ],
  },
} satisfies UIBlock;
