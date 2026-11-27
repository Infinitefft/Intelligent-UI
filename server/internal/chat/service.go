package chat

import (
	"context"
	"time"
)

type Event struct {
	Name string `json:"-"`
	Text string `json:"text,omitempty"`
}

func StreamFixed(ctx context.Context, emit func(Event)) {
	emit(Event{Name: "text.delta", Text: "第一段文字已经到达"})

	timer := time.NewTimer(3 * time.Second)
	defer timer.Stop()

	select {
	case <-ctx.Done():
		return
	case <-timer.C:
	}
	emit(Event{Name: "done"})
}