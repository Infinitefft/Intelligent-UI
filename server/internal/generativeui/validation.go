package generativeui

import (
	"fmt"
	"encoding/json"
	"math"
	"strings"
)

func ValidateBlock(block Block) error {
	if strings.TrimSpace(block.ID) == "" {
		return fmt.Errorf("UI block id is required")
	}

	if block.InitialState == nil {
		return fmt.Errorf("initialState is required")
	}

	if len(block.InitialState) > 200 {
		return fmt.Errorf("too many state keys")
	}

	for key, value := range block.InitialState {
		if strings.TrimSpace(key) == "" {
			return fmt.Errorf("state key must not be empty")
		}

		// 类型 switch 检查 any 中实际保存的类型。
		// 交互状态允许布尔值、字符串和有限数字。
		switch value := value.(type) {
		case bool:
			// 布尔状态供复选框和 countChecked 使用。
		case string:
			// Input 和 Select 使用字符串状态。
			// 空字符串也是合法初始值，代表尚未填写或选择。
		case float64:
			// JSON 数字解码到 any 后是 float64。
			if math.IsNaN(value) || math.IsInf(value, 0) {
				return fmt.Errorf("state number must be finite: %q", key)
			}
		default:
			return fmt.Errorf("state must be boolean, string or number: %q", key)
		}
	}

	ids := make(map[string]struct{})

	return validateUINode(block.Tree, block.InitialState, ids, 1)
}

func validateUINode(
	node Node,
	state map[string]any,
	ids map[string]struct{},
	depth int,
) error {
	if depth > 16 || len(ids) >= 200 {
		return fmt.Errorf("UI tree exceeds depth or node limit")
	}

	if strings.TrimSpace(node.ID) == "" || strings.TrimSpace(node.Label) == "" {
		return fmt.Errorf("node id and label are required")
	}

	if _, exists := ids[node.ID]; exists {
		return fmt.Errorf("duplicate node id: %q", node.ID)
	}

	ids[node.ID] = struct{}{}

	switch node.Type {
	case "image":
		if err := validateImageItem(ImageItem{URL: node.URL, Label: node.Label, Alt: node.Alt}); err != nil {
			return err
		}

	case "imageGallery":
		if len(node.Images) == 0 || len(node.Images) > 200 {
			return fmt.Errorf("imageGallery must contain 1 to 200 images")
		}
		for _, image := range node.Images {
			if err := validateImageItem(image); err != nil {
				return err
			}
		}

	case "card":
		if node.Children == nil {
			return fmt.Errorf("card children are required")
		}

		for _, child := range *node.Children {
			if err := validateUINode(child, state, ids, depth+1); err != nil {
				return err
			}
		}
		
	case "input":
		// 这里只检查字段声明及绑定类型，不要求用户已经填写初始值。
		if _, ok := state[node.Bind].(string); !ok {
			return fmt.Errorf("input must bind to string state: %q", node.Bind)
		}

		if node.MinLength != nil && *node.MinLength < 0 {
			return fmt.Errorf("input minLength must not be negative")
		}
		if node.MaxLength != nil && *node.MaxLength < 0 {
			return fmt.Errorf("input maxLength must not be negative")
		}
		if node.MinLength != nil && node.MaxLength != nil && *node.MinLength > *node.MaxLength {
			return fmt.Errorf("input minLength must not exceed maxLength")
		}

	case "select":
		value, ok := state[node.Bind].(string)
		if !ok {
			return fmt.Errorf("select must bind to string state: %q", node.Bind)
		}
		if len(node.Options) == 0 {
			return fmt.Errorf("select options must not be empty")
		}

		values := make(map[string]struct{})
		for _, option := range node.Options {
			// 空字符串留给前端的“请选择”，真实选项使用非空值。
			if strings.TrimSpace(option.Label) == "" || strings.TrimSpace(option.Value) == "" {
				return fmt.Errorf("select option label and value must not be empty")
			}
			if _, exists := values[option.Value]; exists {
				return fmt.Errorf("duplicate select option value: %q", option.Value)
			}
			values[option.Value] = struct{}{}
		}

		// 必填字段也允许尚未选择；非空初始值必须对应一个真实选项。
		if value != "" {
			if _, exists := values[value]; !exists {
				return fmt.Errorf("select initial value must match an option: %q", node.Bind)
			}
		}

	case "button":
		if len(node.Keys) == 0 {
			return fmt.Errorf("button keys must not be empty")
		}
		keys := make(map[string]struct{})
		for _, key := range node.Keys {
			if _, exists := state[key]; !exists {
				return fmt.Errorf("button key must reference state: %q", key)
			}
			if _, exists := keys[key]; exists {
				return fmt.Errorf("duplicate button key: %q", key)
			}
			keys[key] = struct{}{}
		}

		if strings.TrimSpace(node.PromptTemplate) == "" {
			return fmt.Errorf("button promptTemplate must not be empty")
		}
		// 与前端 buildPrompt 使用相同的分隔方式，只检查原始模板。
		// 此时不替换变量，实际值由点击时的浏览器状态决定。
		parts := strings.Split(node.PromptTemplate, "{{")
		for _, part := range parts[1:] {
			// Cut 在第一个结束标记处分开，并用 found 表示是否找到。
			key, _, found := strings.Cut(part, "}}")
			if !found {
				return fmt.Errorf("button placeholder is missing closing marker")
			}
			if _, exists := keys[key]; !exists {
				return fmt.Errorf("button placeholder must reference declared key: %q", key)
			}
		}

	case "checkbox":
		// 复选框的 bind 必须引用布尔状态。
		if _, ok := state[node.Bind].(bool); !ok {
			return fmt.Errorf("checkbox must bind to boolean state: %q", node.Bind)
		}

	case "progress":
		if node.Max == nil || *node.Max <= 0 {
			return fmt.Errorf("progress max must be positive")
		}

		// valueFrom 先保留为 JSON，在 progress 分支确定使用 Value 解析。
		var expression Value
		if err := json.Unmarshal(node.ValueFrom, &expression); err != nil {
			// %w 保留原始解析错误，并增加当前失败位置的信息。
			return fmt.Errorf("decode progress expression: %w", err)
		}

		if expression.Fn != "countChecked" {
			return fmt.Errorf("unsupported progress expression")
		}

		if expression.Args == nil {
			return fmt.Errorf("countChecked args are required")
		}

		for _, key := range expression.Args {
			if _, ok := state[key].(bool); !ok {
				return fmt.Errorf("progress must reference boolean state: %q", key)
			}
		}

	case "number":
		// Number 的 valueFrom 使用数学 AST，而 Progress 使用 Value。
		// 先按当前节点类型，将原始 JSON 解析成对应结构。
		var expression *MathExpression
		if err := json.Unmarshal(node.ValueFrom, &expression); err != nil {
			return fmt.Errorf("decode number expression: %w", err)
		}

		// 从根节点开始检查，整棵表达式共用一个节点计数器。
		count := 0
		if err := validateMathExpression(expression, state, 1, &count); err != nil {
			return err
		}
	
	case "slider":
		// 三个属性都必须提供。
		// 使用指针，可以区分缺少 min 和明确提供 min: 0。
		if node.Min == nil || node.Max == nil || node.Step == nil {
			return fmt.Errorf("slider min, max and step are required")
		}

		min := *node.Min
		max := *node.Max
		step := *node.Step

		if min >= max {
			return fmt.Errorf("slider min must be less than max")
		}

		if step <= 0 {
			return fmt.Errorf("slider step must be positive")
		}

		// 初始状态已经在 ValidateBlock 中检查过类型和有限性。
		// 这里进一步要求当前绑定对应数字，而不是复选框的布尔值。
		value, ok := state[node.Bind].(float64)
		if !ok {
			return fmt.Errorf("slider must bind to numeric state: %q", node.Bind)
		}

		// 防止浏览器将越界的 input 值修正后，与状态中的数值不一致。
		if value < min || value > max {
			return fmt.Errorf("slider initial value is outside range: %q", node.Bind)
		}
		
	default:
		return fmt.Errorf("unsupported node type: %q", node.Type)
	}

	return nil
}
