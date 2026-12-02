package generativeui

import "encoding/json"

type Node struct {
	ID        string   `json:"id"`
	Type      string   `json:"type"`
	Label     string   `json:"label"`
	Bind      string   `json:"bind,omitempty"`
	// 滑块允许小数范围和步长，因此使用 float64。
	// 指针区分“属性缺失”和“明确提供数字 0”。
	// Max 同时供 Progress 使用，两种节点分别校验自己的规则。
	Min  *float64 `json:"min,omitempty"`
	Max  *float64 `json:"max,omitempty"`
	Step *float64 `json:"step,omitempty"`
		// Input 和 Select 可以声明必填；Checkbox 不使用这个字段。
	// 未提供时为 false，omitempty 会在重新编码时省略 false。
	Required bool `json:"required,omitempty"`

	// Input 的长度约束。指针用于区分“未设置”和“明确设置为 0”。
	MinLength *int `json:"minLength,omitempty"`
	MaxLength *int `json:"maxLength,omitempty"`

	// Select 的选项列表；选中的 value 保存在 initialState 对应的 bind 中。
	Options []SelectOption `json:"options,omitempty"`

	// Button 收集的状态键，以及将这些值组织成下一条消息的模板。
	// 例如 keys: ["name"]，promptTemplate: "请给 {{name}} 制定学习计划"。
	Keys           []string `json:"keys,omitempty"`
	PromptTemplate string   `json:"promptTemplate,omitempty"`
	ValueFrom json.RawMessage `json:"valueFrom,omitempty"`
	// card 即使没有子节点也输出 children: []，与前端协议保持一致。
	Children *[]Node `json:"children,omitempty"`
	// 单张大图使用 URL/Alt，横向图库使用 Images；不保存业务状态。
	URL string `json:"url,omitempty"`
	Alt string `json:"alt,omitempty"`
	Images []ImageItem `json:"images,omitempty"`
}

type FlatNode struct {
	// 匿名嵌入直接写类型名，后面没有逗号。
	Node

	ParentID *string `json:"parentId"`
}

type ImageItem struct {
	URL string `json:"url"`
	Label string `json:"label"`
	Alt string `json:"alt"`
}

type SelectOption struct {
	// Label 是用户看到的文字，Value 是选择后写入状态的值。
	Label string `json:"label"`
	Value string `json:"value"`
}
