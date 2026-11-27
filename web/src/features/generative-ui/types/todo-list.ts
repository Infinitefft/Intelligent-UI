export interface TodoListItem {
  // 稳定的待办标识，用于勾选状态和 React key。
  id: string;
  label: string;
  // 仅作为首次显示时的勾选值，用户修改保存在组件内部。
  checked: boolean;
}

export interface TodoListBlock {
  // 当前回复内的 UI 块标识。
  id: string;
  type: 'todoList';
  title: string;
  items: TodoListItem[];
}
