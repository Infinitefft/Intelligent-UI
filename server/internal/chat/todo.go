package chat

type todoListItem struct {
	ID      string `json:"id"`
	Label   string `json:"label"`
	Checked bool   `json:"checked"`
}

// 服务端下发清单内容和初始勾选值，浏览器负责勾选和进度计算。
type todoListBlock struct {
	ID    string         `json:"id"`
	Type  string         `json:"type"`
	Title string         `json:"title"`
	Items []todoListItem `json:"items"`
}

func fixedTodoBlock() *todoListBlock {
	return &todoListBlock{
		ID:    "todo",
		Type:  "todoList",
		Title: "开发待办",
		Items: []todoListItem{
			{ID: "plan", Label: "列出任务", Checked: false},
			{ID: "write", Label: "完成实现", Checked: false},
			{ID: "verify", Label: "运行验证", Checked: false},
		},
	}
}
