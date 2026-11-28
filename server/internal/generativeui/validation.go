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
		// 不允许字符串、null、数组或对象进入交互状态。
		switch value := value.(type) {
		case bool:
			// 布尔状态供复选框和 countChecked 使用。
		case float64:
			// JSON 数字解码到 any 后是 float64。
			if math.IsNaN(value) || math.IsInf(value, 0) {
				return fmt.Errorf("state number must be finite: %q", key)
			}
		default:
			return fmt.Errorf("state must be boolean or number: %q", key)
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
	case "card":
		if node.Children == nil {
			return fmt.Errorf("card children are required")
		}

		for _, child := range *node.Children {
			if err := validateUINode(child, state, ids, depth+1); err != nil {
				return err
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