package chat

import (
	"context"
	"time"

	"encoding/json"
	"fmt"

	"github.com/Infinitefft/Intelligent-UI/server/internal/modelclient"
)

type Event struct {
	Name  string   `json:"-"`
	Text  string   `json:"text,omitempty"`
	Block *uiBlock `json:"block,omitempty"`
	Message string `json:"message,omitempty"`
	Code string `json:"code,omitempty"`
}

func StreamFixed(ctx context.Context, emit func(Event)) {
	emit(Event{Name: "text.delta", Text: "下面是一份开发待办。"})
	emit(Event{Name: "ui.block", Block: fixedTodoBlock()})

	timer := time.NewTimer(3 * time.Second)
	defer timer.Stop()

	select {
	case <-ctx.Done():
		return
	case <-timer.C:
	}

	emit(Event{Name: "text.delta", Text: "你可以逐项勾选，进度会随之更新。"})
	emit(Event{Name: "done"})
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
			var block uiBlock

			if err := json.Unmarshal(upstream.Block, &block); err != nil {
				return emit(Event{
					Name: "warning",
					Code: "invalid_ui",
					Message: "UI JSON 解析失败，已跳过",
				})
			}

			if err := validateUIBlock(block); err != nil {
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