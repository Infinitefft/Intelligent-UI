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

func TestValidateInputBlock(t *testing.T) {
	const source = `{
		"id":"profile",
		"initialState":{"name":""},
		"tree":{
			"id":"name-input","type":"input","label":"姓名","bind":"name",
			"required":true,"minLength":1,"maxLength":20
		}
	}`
	tests := []struct {
		name string
		input string
		wantErr bool
	}{
		{name: "必填字段允许空的初始值", input: source},
		{name: "绑定不存在的状态", input: strings.Replace(source, `"bind":"name"`, `"bind":"missing"`, 1), wantErr: true},
		{name: "绑定非字符串状态", input: strings.Replace(source, `"name":""`, `"name":false`, 1), wantErr: true},
		{name: "最小长度为负数", input: strings.Replace(source, `"minLength":1`, `"minLength":-1`, 1), wantErr: true},
		{name: "最大长度为负数", input: strings.Replace(source, `"maxLength":20`, `"maxLength":-1`, 1), wantErr: true},
		{name: "最小长度超过最大长度", input: strings.Replace(source, `"minLength":1`, `"minLength":21`, 1), wantErr: true},
		{name: "允许零长度约束", input: strings.ReplaceAll(strings.Replace(source, `"minLength":1`, `"minLength":0`, 1), `"maxLength":20`, `"maxLength":0`)},
	}
	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			var block Block
			if err := json.Unmarshal([]byte(test.input), &block); err != nil {
				t.Fatalf("解析测试输入失败: %v", err)
			}
			if err := ValidateBlock(block); (err != nil) != test.wantErr {
				t.Fatalf("ValidateBlock() = %v，期望出错 = %v", err, test.wantErr)
			}
		})
	}
}

func TestValidateSelectBlock(t *testing.T) {
	const source = `{
		"id":"study",
		"initialState":{"level":""},
		"tree":{
			"id":"level-select","type":"select","label":"学习阶段","bind":"level",
			"required":true,
			"options":[{"label":"入门","value":"beginner"},{"label":"进阶","value":"advanced"}]
		}
	}`
	tests := []struct {
		name    string
		input   string
		wantErr bool
	}{
		{name: "必填下拉框允许空初始值", input: source},
		{name: "初始值对应真实选项", input: strings.Replace(source, `"level":""`, `"level":"advanced"`, 1)},
		{name: "绑定不存在的状态", input: strings.Replace(source, `"bind":"level"`, `"bind":"missing"`, 1), wantErr: true},
		{name: "绑定非字符串状态", input: strings.Replace(source, `"level":""`, `"level":2`, 1), wantErr: true},
		{name: "初始值不在选项中", input: strings.Replace(source, `"level":""`, `"level":"missing"`, 1), wantErr: true},
		{name: "选项标签为空白", input: strings.Replace(source, `"label":"入门"`, `"label":" "`, 1), wantErr: true},
		{name: "选项值为空", input: strings.Replace(source, `"value":"beginner"`, `"value":""`, 1), wantErr: true},
		{name: "选项值为空白", input: strings.Replace(source, `"value":"beginner"`, `"value":" "`, 1), wantErr: true},
		{name: "选项值重复", input: strings.Replace(source, `"value":"advanced"`, `"value":"beginner"`, 1), wantErr: true},
		{name: "选项为空数组", input: strings.Replace(source, `[{"label":"入门","value":"beginner"},{"label":"进阶","value":"advanced"}]`, `[]`, 1), wantErr: true},
		{name: "选项为null", input: strings.Replace(source, `[{"label":"入门","value":"beginner"},{"label":"进阶","value":"advanced"}]`, `null`, 1), wantErr: true},
		{name: "缺少选项", input: strings.Replace(source, `"options":[{"label":"入门","value":"beginner"},{"label":"进阶","value":"advanced"}]`, `"unused":true`, 1), wantErr: true},
	}
	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			var block Block
			if err := json.Unmarshal([]byte(test.input), &block); err != nil {
				t.Fatalf("解析测试输入失败: %v", err)
			}
			if err := ValidateBlock(block); (err != nil) != test.wantErr {
				t.Fatalf("ValidateBlock() = %v，期望出错 = %v", err, test.wantErr)
			}
		})
	}
}

func TestValidateButtonBlock(t *testing.T) {
	const source = `{
		"id":"submit",
		"initialState":{"name":"","days":3,"practice":false},
		"tree":{
			"id":"submit-button","type":"button","label":"生成计划",
			"keys":["name","days","practice"],
			"promptTemplate":"为{{name}}制定{{days}}天计划，需要练习：{{practice}}。"
		}
	}`
	tests := []struct {
		name    string
		input   string
		wantErr bool
	}{
		{name: "收集字符串数字和布尔状态", input: source},
		{name: "允许重复引用同一占位符", input: strings.Replace(source, "为{{name}}", "{{name}}，为{{name}}", 1)},
		{name: "允许模板只使用部分声明的键", input: strings.Replace(source, "为{{name}}制定{{days}}天计划，需要练习：{{practice}}。", "为{{name}}制定计划。", 1)},
		{name: "允许纯文字模板", input: strings.Replace(source, "为{{name}}制定{{days}}天计划，需要练习：{{practice}}。", "请继续制定计划。", 1)},
		{name: "键列表为空", input: strings.Replace(source, `["name","days","practice"]`, `[]`, 1), wantErr: true},
		{name: "键列表为null", input: strings.Replace(source, `["name","days","practice"]`, `null`, 1), wantErr: true},
		{name: "缺少键列表", input: strings.Replace(source, `"keys":["name","days","practice"],`, ``, 1), wantErr: true},
		{name: "键不存在", input: strings.Replace(source, `["name","days","practice"]`, `["missing"]`, 1), wantErr: true},
		{name: "键为空", input: strings.Replace(source, `["name","days","practice"]`, `[""]`, 1), wantErr: true},
		{name: "键重复", input: strings.Replace(source, `["name","days","practice"]`, `["name","days","practice","name"]`, 1), wantErr: true},
		{name: "模板为空白", input: strings.Replace(source, "为{{name}}制定{{days}}天计划，需要练习：{{practice}}。", " ", 1), wantErr: true},
		{name: "缺少模板", input: strings.Replace(source, `"promptTemplate":`, `"unused":`, 1), wantErr: true},
		{name: "占位符未闭合", input: strings.Replace(source, "{{practice}}", "{{practice", 1), wantErr: true},
		{name: "占位符为空", input: strings.Replace(source, "{{name}}", "{{}}", 1), wantErr: true},
		{name: "占位符引用存在但未声明的键", input: strings.Replace(source, `["name","days","practice"]`, `["days","practice"]`, 1), wantErr: true},
		{name: "占位符引用不存在的键", input: strings.Replace(source, "{{name}}", "{{missing}}", 1), wantErr: true},
		{name: "占位符嵌套", input: strings.Replace(source, "{{name}}", "{{name{{days}}}}", 1), wantErr: true},
	}
	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			var block Block
			if err := json.Unmarshal([]byte(test.input), &block); err != nil {
				t.Fatalf("解析测试输入失败: %v", err)
			}
			if err := ValidateBlock(block); (err != nil) != test.wantErr {
				t.Fatalf("ValidateBlock() = %v，期望出错 = %v", err, test.wantErr)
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
