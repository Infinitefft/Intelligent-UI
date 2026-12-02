package chat

import (
	"context"

	"encoding/json"
	"fmt"

	"github.com/Infinitefft/Intelligent-UI/server/internal/generativeui"
	"github.com/Infinitefft/Intelligent-UI/server/internal/modelclient"
)

type Event struct {
	Name    string                 `json:"-"`
	Text    string                 `json:"text,omitempty"`
	Block   *generativeui.Block    `json:"block,omitempty"`
	BlockID string                 `json:"blockId,omitempty"`
	Node    *generativeui.FlatNode `json:"node,omitempty"`
	Message string                 `json:"message,omitempty"`
	Code    string                 `json:"code,omitempty"`
}

func StreamModel(
	ctx context.Context,
	endpoint string,
	message string,
	emit func(Event) error,
) error {
	blockIDs := make(map[string]struct{})
	var block *generativeui.Block
	var nodes map[string]generativeui.FlatNode
	skipBlock := false

	// 模型记录无效时，保留已发布内容，跳过当前块的剩余记录。
	// 发布失败则向上传递错误，不能当作 UI 无效继续处理。
	rejectUI := func(err error) error {
		skipBlock = true
		event := Event{Name: "warning", Code: "invalid_ui", Message: err.Error()}
		if block != nil {
			event.BlockID = block.ID
		}
		return emit(event)
	}

	parser := generativeui.NewParser(func(part generativeui.ParsedPart) error {
		switch part.Kind {
		case "text":
			return emit(Event{Name: "text.delta", Text: part.Text})
		case "ui.start":
			// :::ui 只表示进入新块；块信息通过校验后再通知浏览器。
			block = nil
			nodes = make(map[string]generativeui.FlatNode)
			skipBlock = false
			return nil
		case "ui.line":
			if skipBlock {
				return nil
			}
			if block == nil {
				var received generativeui.Block
				if err := json.Unmarshal([]byte(part.Text), &received); err != nil {
					return rejectUI(fmt.Errorf("decode UI block: %w", err))
				}
				if err := generativeui.ValidateBlock(received); err != nil {
					return rejectUI(err)
				}
				if _, exists := blockIDs[received.ID]; exists {
					return rejectUI(fmt.Errorf("duplicate UI block id: %q", received.ID))
				}
				block = &received
				blockIDs[received.ID] = struct{}{}
				return emit(Event{Name: "ui.start", Block: block})
			}

			// 一次解码整个节点，组件属性和父子关系由现有校验函数检查。
			var node generativeui.FlatNode
			if err := json.Unmarshal([]byte(part.Text), &node); err != nil {
				return rejectUI(fmt.Errorf("decode UI node: %w", err))
			}
			if err := generativeui.ValidateFlatNode(node, block.InitialState, nodes); err != nil {
				return rejectUI(err)
			}
			// 只有合法节点才能成为后续节点的父节点。
			nodes[node.ID] = node
			return emit(Event{Name: "ui.node", BlockID: block.ID, Node: &node})
		case "ui.end":
			if !skipBlock && (block == nil || len(nodes) == 0) {
				if err := rejectUI(fmt.Errorf("UI block must contain a root node")); err != nil {
					return err
				}
			}
			// ui.end 表示本块停止接收节点，错误情况通过前面的 warning 表达。
			if block != nil {
				return emit(Event{Name: "ui.end", BlockID: block.ID})
			}
			return nil
		default:
			return fmt.Errorf("unsupported parsed part: %q", part.Kind)
		}
	})

	return modelclient.Stream(ctx, endpoint, message, func(upstream modelclient.Event) error {
		switch upstream.Type {
		case "model.delta":
			return parser.Push(upstream.Text)
		case "done":
			// 处理最后没有换行的结束标记；未闭合时不发布成功结束事件。
			if err := parser.Finish(); err != nil {
				return err
			}
			return emit(Event{Name: "done"})
		default:
			return fmt.Errorf("unsupported model event: %q", upstream.Type)
		}
	})
}
