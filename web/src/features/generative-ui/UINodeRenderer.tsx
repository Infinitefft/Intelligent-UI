import { registry } from './registry';
import type { UINode } from './types';

interface UINodeRendererProps {
  node: UINode;
  state: Record<string, boolean>;
  onStateChange: (key: string, checked: boolean) => void;
}

export function UINodeRenderer({
  node,
  state,
  onStateChange
}: UINodeRendererProps) {
  switch (node.type) {
    case 'card': {
      const Component = registry[node.type];

      return (
        <Component label={node.label}>
          {node.children.map((child, index) => (
            <UINodeRenderer 
              key={index}
              node={child}
              state={state}
              onStateChange={onStateChange}
            />
          ))}
        </Component>
      )
    }

    case 'checkbox': {
      const Component = registry[node.type];

      return (
        <Component
          label={node.label}
          checked={state[node.bind]}
          onCheckedChange={(checked) => {
            onStateChange(node.bind, checked)
          }}
        />
      )
    }

    case 'progress': {
      const Component = registry[node.type];

      // 当前协议只支持 countChecked。
      // args 是参与统计的状态键，统计其中有多少个值为 true。
      const completed = node.valueFrom.args.filter((key) => state[key]).length;

      return (
        <Component
          label={node.label}
          value={completed}
          max={node.max}
        />
      );
    }
  }
}