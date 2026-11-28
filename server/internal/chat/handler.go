package chat

import (
	"encoding/json"
	"strings"
	"fmt"
	"log"
	"github.com/gin-gonic/gin"
)

type chatRequest struct {
	// json 标签将请求中的 message 键映射到 Go 字段 Message。
	Message string `json:"message"`
}

func handleChat(c *gin.Context) {
	// GetRawData 读取请求体，返回原始字节和读取错误。
	body, err := c.GetRawData()
	if err != nil {
		c.JSON(400, gin.H{"error": "could not read request body"})
		return
	}

	// &req 传入结构体地址，让 Unmarshal 能写入解析结果。
	var req chatRequest
	if err := json.Unmarshal(body, &req); err != nil {
		c.JSON(400, gin.H{"error": "invalid JSON request body"})
		return
	}

	// 用去掉首尾空白后的结果校验，回显仍保留原文。
	if strings.TrimSpace(req.Message) == "" {
		c.JSON(400, gin.H{"error": "message is required"})
		return
	}

	// Status 只设置状态码，由第一条 SSE 事件写出响应头和响应体。
	ctx := c.Request.Context()
	emit := func(event Event) error {
		if err := ctx.Err(); err != nil {
			return err
		}

		data, err := json.Marshal(event)
		if err != nil {
			return err
		}

		c.Header("Content-Type", "text/event-stream; charset=utf-8")
		c.Header("Cache-Control", "no-cache")

		if _, err := fmt.Fprintf(c.Writer, "event:%s\ndata:%s\n\n", event.Name, data); err != nil {
			return err
		}

		c.Writer.Flush()
		return nil
	}

	err = StreamModel(
		ctx,
		"http://127.0.0.1:3001/api/chat",
		req.Message,
		emit,
	)
	if err != nil {
		if ctx.Err() != nil {
			return
		}

		log.Printf("chat stream failed: %v", err)

		// 尚未发送流时，可以正常返回 HTTP 错误。
		// 已开始流时，通过 error 事件通知前端结束加载。
		if !c.Writer.Written() {
			c.JSON(502, gin.H{"error": "模型服务暂时不可用"})
			return
		}

		if writeErr := emit(Event{
			Name:    "error",
			Message: "模型生成中断，请重试",
		}); writeErr != nil {
			log.Printf("write chat error event failed: %v", writeErr)
		}
	}
}