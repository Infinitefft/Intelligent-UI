package chat

import (
	"context"
	"time"
)

type Event struct {
	Name  string         `json:"-"`
	Text  string         `json:"text,omitempty"`
	Block *todoListBlock `json:"block,omitempty"`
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
