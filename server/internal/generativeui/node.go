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
	ValueFrom json.RawMessage `json:"valueFrom,omitempty"`
	// card 即使没有子节点也输出 children: []，与前端协议保持一致。
	Children *[]Node `json:"children,omitempty"`
}

