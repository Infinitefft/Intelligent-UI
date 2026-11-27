package chat

import "github.com/gin-gonic/gin"

func RegisterRoutes(routes *gin.RouterGroup) {
	// 总路由传进的是 /api 路由组，所以这里注册出来的是 POST /api/chat。
	routes.POST("/chat", handleChat)
}