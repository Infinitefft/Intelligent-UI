import { Card } from './components/Card/Card';
import { Checkbox } from './components/Checkbox/Checkbox';
import { Progress } from './components/Progress/Progress';
import { NumberDisplay } from './components/Number/Number';
import { evaluateExpression } from './utils/evaluateExpression';
import type { UIState } from './types/ui-block';
import type { UINode } from './types/ui-node';

interface UINodeRendererProps {
  node: UINode;
  state: UIState;
  onStateChange: (key: string, value: boolean | number) => void;
}

export function UINodeRenderer({ node, state, onStateChange }: UINodeRendererProps) {
  // 组件映射、状态绑定和递归集中在这里，新增类型时增加对应分支。
  switch (node.type) {
    case 'card':
      return (
        <Card label={node.label}>
          {node.children.map((child) => (
            <UINodeRenderer
              key={child.id}
              node={child}
              state={state}
              onStateChange={onStateChange}
            />
          ))}
        </Card>
      );

    case 'checkbox':
      return (
        <Checkbox
          label={node.label}
          checked={state[node.bind] === true}
          onCheckedChange={(checked) => onStateChange(node.bind, checked)}
        />
      );

    case 'progress': {
      // 当前唯一允许的表达式为 countChecked，从共享状态统计完成数。
      const completed = node.valueFrom.args.filter((key) => state[key] === true).length;
      return <Progress label={node.label} value={completed} max={node.max} />;
    }

    case 'number': {
      const value = evaluateExpression(node.valueFrom, state);

      return <NumberDisplay label={node.label} value={value} />;
    }
  }
}
