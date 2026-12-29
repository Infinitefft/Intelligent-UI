package im

import (
	"context"
	"sync"
	"log"
	"time"

	"github.com/gorilla/websocket"
)

type Message struct {
	Type int `json:"type"`
	Content string `json:"content"`
}

type Connection struct {
	conn *websocket.Conn
	send chan Message
	wg sync.WaitGroup
	cancel context.CancelFunc
	closeOnce sync.Once
}

func NewConnection(conn *websocket.Conn) *Connection {
	return &Connection{
		conn: conn,
		send: make(chan Message, 10),
	}
}

func (c *Connection) Run() {
	ctx, cancel := context.WithCancel(context.Background())
	c.cancel = cancel

	c.wg.Add(2)

	go c.readLoop(ctx)
	go c.writeLoop(ctx)

	c.wg.Wait()
}

func (c *Connection) Close() {
	c.closeOnce.Do(func() {
		c.cancel()
		c.conn.Close()
	})
}

func (c *Connection) readLoop(ctx context.Context) {
	defer c.wg.Done()
	defer c.Close()
	
	c.conn.SetReadLimit(64 * 1024)
	if err := c.conn.SetReadDeadline(time.Now().Add(60 * time.Second)); err != nil {
    log.Println("设置读取截止时间失败:", err)
    return
	}
	c.conn.SetPongHandler(func (data string) error {
		return c.conn.SetReadDeadline(time.Now().Add(60 * time.Second))
	})

	for {
		messageType, data, err := c.conn.ReadMessage()

		if err != nil {
			if websocket.IsCloseError(
				err, 
				websocket.CloseNormalClosure, 
				websocket.CloseGoingAway,
			) {
				log.Println("正常关闭", err)
			} else {
				log.Println("异常关闭", err)
			}
			return
		}

		c.wg.Add(1)
		go func(message Message) {
			defer c.wg.Done()

			select {
			case <-ctx.Done():
				return
			case <-time.After(3 * time.Second):
				log.Println("业务完成")
			}

			select {
			case c.send <- message:
			case <-ctx.Done():
			}
		}(Message{
			Type: messageType,
			Content: string(data),
		})
	}
}

func (c *Connection) writeLoop(ctx context.Context) {
	defer c.wg.Done()
	defer c.Close()
	
	ticker := time.NewTicker(30 * time.Second)
	defer ticker.Stop()

	for {
		select {
		case <-ctx.Done():
			return

		case <-ticker.C:
			err := c.conn.WriteControl(
				websocket.PingMessage,
				nil,
				time.Now().Add(5*time.Second),
			)

			if err != nil {
				log.Println("心跳写入出错:", err)
				return
			}

		case message := <-c.send:
			err := c.conn.SetWriteDeadline(time.Now().Add(5 * time.Second))
			if err != nil {
				log.Println("设置心跳写入截至时间失败", err)
				return
			}

			err = c.conn.WriteMessage(message.Type, []byte(message.Content))

			if err != nil {
				log.Println("发送消息出错", err)
				return
			}
		}
	}
}