package chat

import (
	"encoding/json"
	"strings"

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
	c.Status(200)
	StreamFixed(c.Request.Context(), func(event Event) {
		c.SSEvent(event.Name, event)
		c.Writer.Flush()
	})
}