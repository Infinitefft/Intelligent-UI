package chat

import (
	"context"

	"encoding/json"
	"fmt"

	"github.com/Infinitefft/Intelligent-UI/server/internal/generativeui"
	"github.com/Infinitefft/Intelligent-UI/server/internal/modelclient"
)

type Event struct {
	Name  string   `json:"-"`
	Text  string   `json:"text,omitempty"`
	Block *generativeui.Block `json:"block,omitempty"`
	Message string `json:"message,omitempty"`
	Code string `json:"code,omitempty"`
}

func StreamModel(
	ctx context.Context,
	endpoint string,
	message string,
	emit func(Event) error,
) error {
	blockIDs := make(map[string]struct{})

	return modelclient.Stream(ctx, endpoint, message, func(upstream modelclient.Event) error {
		switch upstream.Type {
		case "text.delta":
			return emit(Event{Name: "text.delta", Text: upstream.Text})
		
		case "ui.block":
			var block generativeui.Block

			if err := json.Unmarshal(upstream.Block, &block); err != nil {
				return emit(Event{
					Name: "warning",
					Code: "invalid_ui",
					Message: "UI JSON 解析失败，已跳过",
				})
			}

			if err := generativeui.ValidateBlock(block); err != nil {
				return emit(Event{
					Name:    "warning",
					Code:    "invalid_ui",
					Message: err.Error(),
				})
			}

			if _, exists := blockIDs[block.ID]; exists {
				return emit(Event{
					Name:    "warning",
					Code:    "invalid_ui",
					Message: "UI 块 ID 重复，已跳过",
				})
			}

			blockIDs[block.ID] = struct{}{}
			return emit(Event{Name: "ui.block", Block: &block})

		case "warning":
			// 个别 UI 无效可以继续输出后面的文字。
			return emit(Event{
				Name:    "warning",
				Code:    upstream.Code,
				Message: upstream.Message,
			})

		case "done":
			return emit(Event{Name: "done"})

		default:
			return fmt.Errorf("unsupported model event: %q", upstream.Type)
		}
	})
}