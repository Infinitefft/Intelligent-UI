package im

import (
	"log"

	"github.com/gin-gonic/gin"
	"github.com/gorilla/websocket"
)

var upgrader = websocket.Upgrader{}

func handleIM(c *gin.Context) {
	conn, err := upgrader.Upgrade(c.Writer, c.Request, nil)

	if err != nil {
		log.Println("WebSocket 升级失败:", err)
		return
	}

	log.Println("WebSocket 连接成功")
	connection := NewConnection(conn)
	connection.Run()
}