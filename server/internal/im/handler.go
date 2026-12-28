package im

import (
	"context"
	"log"
	"sync"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/gorilla/websocket"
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

	
	log.Println("WebSocket 连接成功")

	ch := make(chan Message, 10)
	var wg sync.WaitGroup
	wg.Add(2)
	ctx, cancel := context.WithCancel(context.Background())

	ticker := time.NewTicker(30 * time.Second)
	defer ticker.Stop()

	conn.SetReadDeadline(time.Now().Add(60 * time.Second))

	conn.SetPongHandler(func(data string) error {
		return conn.SetReadDeadline(time.Now().Add(60 * time.Second))
	})

	go func() {
		defer wg.Done()
		defer cancel()
		defer conn.Close()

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

				select {
				case <-time.After(3 * time.Second):
					log.Println(message.Content)

				case <-ctx.Done():
					return
				}

				// 业务完成后，等待发送结果，期间仍然允许取消
				select {
				case ch <- message:

				case <-ctx.Done():
					return
				}
			}(Message{
				Type: messageType,
				Content: string(data),
			})
			
			log.Println("收到消息", string(data))
		}
	}()

	go func() {
		defer wg.Done()
		defer cancel()
		defer conn.Close()

		for {
			select {
			case <-ctx.Done():
				return

			case message := <-ch:
				err := conn.WriteMessage(message.Type, []byte(message.Content))
				if err != nil {
					log.Println("发送消息失败", err)
					return
				}
			case <-ticker.C:
				err := conn.WriteControl(
					websocket.PingMessage,
					nil,
					time.Now().Add(5*time.Second),
				)

				if err != nil {
					log.Println("心跳写入出错:", err)
					return
				}
			}
		}
	}()

	wg.Wait()
}