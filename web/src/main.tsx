import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { ChatPage } from './pages/chat/ChatPage'
import { UIBlockView } from './features/generative-ui/UIBlockView';
import type { UIBlock } from './features/generative-ui/types/ui-block';

const budgetBlock: UIBlock = {
  id: 'budget-demo',

  // UIBlockView 用这份数据初始化状态，后续拖动修改的是运行时状态。
  initialState: {
    people: 2,
    price: 100,
  },

  tree: {
    id: 'budget-card',
    type: 'card',
    label: '预算计算',
    children: [
      {
        id: 'people-slider',
        type: 'slider',
        label: '人数',
        min: 0,
        max: 10,
        step: 1,

        // 读取和修改运行时状态中的 people。
        bind: 'people',
      },
      {
        id: 'price-slider',
        type: 'slider',
        label: '人均预算',
        min: 0,
        max: 1000,
        step: 50,
        bind: 'price',
      },
      {
        id: 'total-number',
        type: 'number',
        label: '总预算',

        // 总预算 = 人数 × 人均预算。
        // variable.key 与上面滑块的 bind 引用相同的状态键。
        valueFrom: {
          type: 'operator',
          operator: '*',
          left: { type: 'variable', key: 'people' },
          right: { type: 'variable', key: 'price' },
        },
      },
    ],
  },
};

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <UIBlockView block={budgetBlock} />
  </StrictMode>,
)
