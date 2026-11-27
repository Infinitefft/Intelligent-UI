import { TodoList } from './components/TodoList/TodoList';
import type { UIBlock } from './types/ui-block';

interface UIBlockViewProps {
  block: UIBlock;
}

export function UIBlockView({ block }: UIBlockViewProps) {
  switch (block.type) {
    case 'todoList':
      return <TodoList block={block} />;
  }
}
