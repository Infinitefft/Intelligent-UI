package im

import (
	"log"
	"github.com/gorilla/websocket"
	"github.com/gin-gonic/gin"
)

type Message struct {
	Content string `json:"content"`
}

var upgrader = websocket.Upgrader{}

func handleIM(c *gin.Context) {
	conn, err := upgrader.Upgrade(c.Writer, c.Request, nil)

	if err != nil {
		log.Println("WebSocket 升级失败:", err)
		return
	}

	defer conn.Close()
	
	log.Println("WebSocket 连接成功")

	for {
		messageType, data, err:= conn.ReadMessage()

		if err != nil {
			if websocket.IsCloseError(
				err, 
				websocket.CloseNormalClosure, 
				websocket.CloseGoingAway,
			) {
				log.Println("正常关闭")
			} else {
				log.Println("读取消息失败", err)
			}
			break
		}

		err = conn.WriteMessage(messageType, data)
		if err != nil {
			log.Println("发送消息失败", err)
			break
		}
	}
}