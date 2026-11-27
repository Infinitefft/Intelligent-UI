package chat

type uiBlock struct {
	ID           string          `json:"id"`
	InitialState map[string]bool `json:"initialState"`
	Tree         uiNode          `json:"tree"`
}

type uiNode struct {
	ID        string   `json:"id"`
	Type      string   `json:"type"`
	Label     string   `json:"label"`
	Bind      string   `json:"bind,omitempty"`
	Max       int      `json:"max,omitempty"`
	ValueFrom *uiValue `json:"valueFrom,omitempty"`
	// card 即使没有子节点也输出 children: []，与前端协议保持一致。
	Children *[]uiNode `json:"children,omitempty"`
}

type uiValue struct {
	Fn   string   `json:"fn"`
	Args []string `json:"args"`
}

func fixedTodoBlock() *uiBlock {
	children := []uiNode{
		{ID: "plan-checkbox", Type: "checkbox", Label: "列出任务", Bind: "plan"},
		{ID: "write-checkbox", Type: "checkbox", Label: "完成实现", Bind: "write"},
		{ID: "verify-checkbox", Type: "checkbox", Label: "运行验证", Bind: "verify"},
		{
			ID: "todo-progress", Type: "progress", Label: "完成进度", Max: 3,
			ValueFrom: &uiValue{Fn: "countChecked", Args: []string{"plan", "write", "verify"}},
		},
	}
	return &uiBlock{
		ID:           "todo",
		InitialState: map[string]bool{"plan": false, "write": false, "verify": false},
		Tree:         uiNode{ID: "todo-card", Type: "card", Label: "开发待办", Children: &children},
	}
}
