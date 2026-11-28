package generativeui

import (
	"encoding/json"
	"strings"
	"testing"
)

func TestValidateSliderBlock(t *testing.T) {
	// 固定输入模拟模型返回的 UI 块。
	// people 既是滑块绑定，也是数学表达式中的变量。
	const source = `{
		"id": "budget",
		"initialState": {"people": 2},
		"tree": {
			"id": "budget-card",
			"type": "card",
			"label": "预算计算",
			"children": [
				{
					"id": "people-slider",
					"type": "slider",
					"label": "人数",
					"min": 0,
					"max": 10,
					"step": 1,
					"bind": "people"
				},
				{
					"id": "total-number",
					"type": "number",
					"label": "总预算",
					"valueFrom": {
						"type": "operator",
						"operator": "*",
						"left": {"type": "variable", "key": "people"},
						"right": {"type": "constant", "value": 100}
					}
				}
			]
		}
	}`

	// 表驱动测试：同一份合法输入，每次只改变一个条件。
	tests := []struct {
		name    string
		input   string
		wantErr bool
	}{
		{
			name:  "合法滑块和表达式",
			input: source,
		},
		{
			name:    "初始值越界",
			input:   strings.Replace(source, `"people": 2`, `"people": 20`, 1),
			wantErr: true,
		},
		{
			name:    "步长为零",
			input:   strings.Replace(source, `"step": 1`, `"step": 0`, 1),
			wantErr: true,
		},
		{
			name:    "滑块绑定布尔状态",
			input:   strings.Replace(source, `"people": 2`, `"people": false`, 1),
			wantErr: true,
		},
		{
			name:    "表达式引用不存在的变量",
			input:   strings.Replace(source, `"key": "people"`, `"key": "missing"`, 1),
			wantErr: true,
		},
		{
		name: "运算节点缺少右子表达式",
		// 用 null 模拟模型没有提供完整的右子树。
		input: strings.Replace(
			source,
			`"right": {"type": "constant", "value": 100}`,
			`"right": null`,
			1,
		),
		wantErr: true,
		},
		{
			name: "不支持的运算符",
			// 第一版不允许幂运算，不能让未知运算符进入前端求值。
			input: strings.Replace(
				source,
				`"operator": "*"`,
				`"operator": "^"`,
				1,
			),
			wantErr: true,
		},
	}

	for _, test := range tests {
		// t.Run 为每组数据创建子测试，失败时可以看出是哪种情况。
		t.Run(test.name, func(t *testing.T) {
			var block Block
			if err := json.Unmarshal([]byte(test.input), &block); err != nil {
				// Fatalf 标记失败并停止当前子测试，不再使用解析失败的数据。
				t.Fatalf("解析测试输入失败: %v", err)
			}

			err := ValidateBlock(block)
			if (err != nil) != test.wantErr {
				t.Fatalf("ValidateBlock() = %v，期望出错 = %v", err, test.wantErr)
			}

			if test.wantErr {
				return
			}

			// 合法输入还要确认重新编码时保留 min: 0。
			// 同时确认 valueFrom 输出为对象，前端不需要再解析一层字符串。
			data, err := json.Marshal(block)
			if err != nil {
				t.Fatalf("编码 UI 块失败: %v", err)
			}

			if !strings.Contains(string(data), `"min":0`) {
				t.Fatalf("输出丢失 min: 0：%s", data)
			}

			if !strings.Contains(string(data), `"valueFrom":{`) {
				t.Fatalf("valueFrom 没有编码为 JSON 对象：%s", data)
			}
		})
	}
}

func TestValidateTodoBlock(t *testing.T) {
	// 使用原来的 checkbox + progress 协议。
	// 验证新增数字状态和调整 valueFrom 后，既有功能仍被正确接受。
	const source = `{
		"id": "todo",
		"initialState": {"learnGo": false},
		"tree": {
			"id": "todo-card",
			"type": "card",
			"label": "学习待办",
			"children": [
				{
					"id": "learn-go-checkbox",
					"type": "checkbox",
					"label": "学习 Go",
					"bind": "learnGo"
				},
				{
					"id": "todo-progress",
					"type": "progress",
					"label": "完成进度",
					"max": 1,
					"valueFrom": {
						"fn": "countChecked",
						"args": ["learnGo"]
					}
				}
			]
		}
	}`

	var block Block
	if err := json.Unmarshal([]byte(source), &block); err != nil {
		t.Fatalf("解析待办输入失败: %v", err)
	}

	if err := ValidateBlock(block); err != nil {
		t.Fatalf("合法待办未通过校验: %v", err)
	}
}