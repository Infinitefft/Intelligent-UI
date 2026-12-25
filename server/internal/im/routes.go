package im

import "github.com/gin-gonic/gin"

func RegisterRoutes(routes *gin.RouterGroup) {
	routes.GET("/ws", handleIM)
}