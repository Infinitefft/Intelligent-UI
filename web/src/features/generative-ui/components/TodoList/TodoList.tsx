import { useState } from 'react';
import type { TodoListBlock } from '../../types/todo-list';
import styles from './TodoList.module.css';

interface TodoListProps {
  block: TodoListBlock;
}

export function TodoList({ block }: TodoListProps) {
  // 首次挂载时建立「待办 ID → 是否勾选」，后续文字追加时保留用户的修改。
  const [checkedItems, setCheckedItems] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(block.items.map((item) => [item.id, item.checked])),
  );

  // 完成数来自勾选状态，每次渲染重新计算。
  const completed = block.items.filter((item) => checkedItems[item.id]).length;

  function handleCheckedChange(id: string, checked: boolean) {
    setCheckedItems((previous) => ({
      ...previous,
      [id]: checked,
    }));
  }

  return (
    <section className={styles.card}>
      <h2 className={styles.title}>{block.title}</h2>
      <div className={styles.content}>
        {block.items.map((item) => (
          <label className={styles.option} key={item.id}>
            <input
              className={styles.input}
              type="checkbox"
              checked={checkedItems[item.id]}
              onChange={(event) => {
                // 当前回调记住待办 ID，浏览器提供新的勾选值。
                handleCheckedChange(item.id, event.currentTarget.checked);
              }}
            />
            <span className={styles.label}>{item.label}</span>
          </label>
        ))}
        <div className={styles.progress}>
          <div className={styles.progressHeader}>
            <span className={styles.progressLabel}>完成进度</span>
            <span className={styles.count}>{completed}/{block.items.length}</span>
          </div>
          {/* progress 的 max 必须大于零，空清单显示 0/0 和空进度。 */}
          <progress
            className={styles.track}
            aria-label="完成进度"
            value={completed}
            max={Math.max(block.items.length, 1)}
          />
        </div>
      </div>
    </section>
  );
}
