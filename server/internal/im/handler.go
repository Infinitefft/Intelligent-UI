package im

import (
	"log"
	"github.com/gorilla/websocket"
	"github.com/gin-gonic/gin"
	"time"
	"sync"
)

type Message struct {
	Type int `json:"type"`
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

	ch := make(chan Message, 10)
	var wg sync.WaitGroup
	wg.Add(2)

	go func() {
		defer wg.Done()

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
				break;
			}

			wg.Add(1)
			go func(message Message) {
				defer wg.Done()
				time.Sleep(3 * time.Second)
				log.Println(message.Content)
				ch <- message
			}(Message{
				Type: messageType,
				Content: string(data),
			})
			
			log.Println("收到消息", string(data))
		}
	}()

	go func() {
		defer wg.Done()

		for {
			message := <-ch
			err := conn.WriteMessage(message.Type, []byte(message.Content))
			if err != nil {
				log.Println("发送消息失败", err)
				break
			}
		}
	}()

	wg.Wait()
}