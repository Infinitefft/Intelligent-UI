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

	
	return nil
}

func validateNodeProperties(node Node, state map[string]any) error {
	if strings.TrimSpace(node.ID) == "" || strings.TrimSpace(node.Label) == "" {
		return fmt.Errorf("node id and label are required")
	}

	switch node.Type {
	case "card":
		// 这里只检查当前节点的属性。
		// children 或 parentId 的层级规则由对应入口负责。

	case "checkbox":
		// bind 引用的状态必须是布尔值。
		if _, ok := state[node.Bind].(bool); !ok {
			return fmt.Errorf("checkbox must bind to boolean state: %q", node.Bind)
		}

	case "progress":
		if node.Max == nil || *node.Max <= 0 {
			return fmt.Errorf("progress max must be positive")
		}

		// Progress 的 valueFrom 使用 countChecked 格式。
		var expression Value
		if err := json.Unmarshal(node.ValueFrom, &expression); err != nil {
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

	case "slider":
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

		value, ok := state[node.Bind].(float64)
		if !ok {
			return fmt.Errorf("slider must bind to numeric state: %q", node.Bind)
		}

		if value < min || value > max {
			return fmt.Errorf("slider initial value is outside range: %q", node.Bind)
		}

	case "number":
		// Number 的 valueFrom 是数学 AST，继续调用已有的表达式校验。
		var expression *MathExpression
		if err := json.Unmarshal(node.ValueFrom, &expression); err != nil {
			return fmt.Errorf("decode number expression: %w", err)
		}

		count := 0
		if err := validateMathExpression(expression, state, 1, &count); err != nil {
			return err
		}

	case "input":
		// 初始值允许为空；这里检查声明，不检查用户是否已经填写完成。
		if _, ok := state[node.Bind].(string); !ok {
			return fmt.Errorf("input must bind to string state: %q", node.Bind)
		}

		if node.MinLength != nil && *node.MinLength < 0 {
			return fmt.Errorf("input minLength must not be negative")
		}

		if node.MaxLength != nil && *node.MaxLength < 0 {
			return fmt.Errorf("input maxLength must not be negative")
		}

		if node.MinLength != nil && node.MaxLength != nil &&
			*node.MinLength > *node.MaxLength {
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
			// 空字符串保留给“未选择”，不能作为真实选项值。
			if strings.TrimSpace(option.Label) == "" ||
				strings.TrimSpace(option.Value) == "" {
				return fmt.Errorf("select option label and value must not be empty")
			}

			if _, exists := values[option.Value]; exists {
				return fmt.Errorf("duplicate select option value: %q", option.Value)
			}

			values[option.Value] = struct{}{}
		}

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

		// 只检查模板中的占位符，不在后端替换用户当前值。
		parts := strings.Split(node.PromptTemplate, "{{")
		for _, part := range parts[1:] {
			key, _, found := strings.Cut(part, "}}")
			if !found {
				return fmt.Errorf("button placeholder is missing closing marker")
			}

			if _, exists := keys[key]; !exists {
				return fmt.Errorf("button placeholder must reference declared key: %q", key)
			}
		}

	case "image":
		if err := validateImageItem(ImageItem{
			URL:   node.URL,
			Label: node.Label,
			Alt:   node.Alt,
		}); err != nil {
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

	default:
		return fmt.Errorf("unsupported node type: %q", node.Type)
	}

	return nil
}

func ValidateFlatNode(
	node FlatNode,
	state map[string]any,
	nodes map[string]FlatNode,
) error {
	// nodes 是当前块已通过校验的节点，key 是节点自己的 ID。
	if len(nodes) >= 200 {
		return fmt.Errorf("UI node limit exceeded")
	}

	// 新节点不能覆盖已经接收的节点。
	if _, exists := nodes[node.ID]; exists {
		return fmt.Errorf("duplicate node id: %q", node.ID)
	}

	if node.ParentID == nil {
		// 根节点必须是第一个节点，一个块不能出现第二个根节点。
		if len(nodes) != 0 {
			return fmt.Errorf("UI block must have exactly one root")
		}
	} else {
		// 根据当前节点的 parentId，查找已经保存的父节点。
		parent, exists := nodes[*node.ParentID]
		if !exists {
			return fmt.Errorf("parent node must appear first: %q", *node.ParentID)
		}

		// 只有 Card 可以承载子节点。
		if parent.Type != "card" {
			return fmt.Errorf("parent node must be a card: %q", *node.ParentID)
		}

		// 当前节点先计为一层，每向上找到一个祖先再加一层。
		// 只沿父节点链检查，不遍历其他兄弟节点或整张卡片。
		depth := 1
		for {
			depth++
			if depth > 16 {
				return fmt.Errorf("UI tree exceeds depth limit")
			}

			if parent.ParentID == nil {
				break
			}

			// 集合里只有已通过校验的节点，因此祖先关系已经检查过。
			parent = nodes[*parent.ParentID]
		}
	}

	// 最后检查当前组件的属性，复用已有的各个 case。
	// node.Node 取出 FlatNode 中嵌入的 Node。
	return validateNodeProperties(node.Node, state)
}