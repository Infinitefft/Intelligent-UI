export interface CountCheckedExpression {
  fn: 'countChecked';
  // 引用当前 UI 块的状态键，统计值为 true 的项数。
  args: string[];
}
