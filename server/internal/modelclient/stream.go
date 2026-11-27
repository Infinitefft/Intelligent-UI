package modelclient

import (
	"bufio"
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"time"
)

// Event 对应 Fastify 返回的一行 JSON。
// UI 块先保留原始 JSON，之后由聊天模块解析和校验。
type Event struct {
	Type string `json:"type"`
	Text string `json:"text"`
	Block json.RawMessage `json:"block"`
	Code string `json:"code"`
	Message string `json:"message"`
}

func Stream(
	ctx context.Context,
	endpoint string,
	message string,
	onEvent func(Event) error,
) error {
	body, err := json.Marshal(map[string]string{"message": message})
	if err != nil {
		return fmt.Errorf("encode chat request: %w", err)
	}

	ctx, cancel := context.WithTimeout(ctx, 3*time.Minute)
	defer cancel()

	request, err := http.NewRequestWithContext(
		ctx,
		"POST",
		endpoint,
		bytes.NewReader(body),
	)

	if err != nil {
		return fmt.Errorf("create model request: %w", err)
	}

	request.Header.Set("Content-Type", "application/json")

	response, err := http.DefaultClient.Do(request)
	if err != nil {
		return fmt.Errorf("request model adapter: %w", err)
	}

	defer response.Body.Close()

	if response.StatusCode != 200 {
		return fmt.Errorf("model adapter returned HTTP: %d", response.StatusCode)
	}

	scanner := bufio.NewScanner(response.Body)

	scanner.Buffer(make([]byte, 4096), 1024*1024)

	for scanner.Scan() {
		var event Event
		
		if err := json.Unmarshal(scanner.Bytes(), &event); err != nil {
			return fmt.Errorf("decode model evnet: %w", err)
		}

		if event.Type == "error" {
			return fmt.Errorf("model generation failed: %s", event.Message)
		}

		if err := onEvent(event); err != nil {
			return err
		}

		if event.Type == "done" {
			return nil
		}
	}

	if err := scanner.Err(); err != nil {
		return fmt.Errorf("read model stream: %w", err)
	}

	return io.ErrUnexpectedEOF
}