package chat

import (
	"fmt"
	"strings"
)

func validateUIBlock(block uiBlock) error {
	if strings.TrimSpace(block.ID) == "" {
		return fmt.Errorf("UI block id is required")
	}

	if block.InitialState == nil {
		return fmt.Errorf("initialState is required")
	}

	if len(block.InitialState) > 200 {
		return fmt.Errorf("too many state keys")
	}

	for key := range block.InitialState {
		if strings.TrimSpace(key) == "" {
			return fmt.Errorf("state key must not be empty")
		}
	}

	ids := make(map[string]struct{})

	return validateUINode(block.Tree, block.InitialState, ids, 1)
}

func validateUINode(
	node uiNode,
	state map[string]bool,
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
		if _, exists := state[node.Bind]; !exists {
			return fmt.Errorf("unknown checkbox state: %q", node.Bind)
		}

	case "progress":
		if node.Max <= 0 {
			return fmt.Errorf("progress max must be positive")
		}

		if node.ValueFrom == nil || node.ValueFrom.Fn != "countChecked" {
			return fmt.Errorf("unsupported progress expression")
		}

		if node.ValueFrom.Args == nil {
			return fmt.Errorf("countChecked args are required")
		}

		for _, key := range node.ValueFrom.Args {
			if _, exists := state[key]; !exists {
				return fmt.Errorf("unknown progress state: %q", key)
			}
		}
		
	default:
		return fmt.Errorf("unsupported node type: %q", node.Type)
	}

	return nil
}