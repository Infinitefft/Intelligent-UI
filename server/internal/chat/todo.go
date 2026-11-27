package chat

type uiBlock struct {
	ID string `json:"id"`
	InitialState map[string]bool `json:"initialState"`
	Tree uiNode `json:"tree"`
}

type uiNode struct {
	Type string `json:"type"`
	Label string `json:"label,omitempty"`
	Bind string `json:"bind,omitempty"`
	Max int `json:"max,omitempty"`
	ValueFrom *uiValue `json:"valueFrom,omitempty"`
	Children []uiNode `json:"children,omitempty"`
}

type uiValue struct {
	Fn string `json:"fn"`
	Args []string `json:"args"`
}

func fixedTodoBlock() *uiBlock {
	return &uiBlock{
		ID: "todo",
		InitialState: map[string]bool{
			"plan":   false,
			"write":  false,
			"verify": false,
		},
		Tree: uiNode{
			Type:  "card",
			Label: "开发待办",
			Children: []uiNode{
				{Type: "checkbox", Label: "列出任务", Bind: "plan"},
				{Type: "checkbox", Label: "完成实现", Bind: "write"},
				{Type: "checkbox", Label: "运行验证", Bind: "verify"},
				{
					Type:  "progress",
					Label: "完成进度",
					Max:   3,
					// Args 引用状态键。之后由 React 实现 countChecked，算出 0 到 3。
					ValueFrom: &uiValue{
						Fn:   "countChecked",
						Args: []string{"plan", "write", "verify"},
					},
				},
			},
		},
	}
}