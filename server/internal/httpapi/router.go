package httpapi

import (
	"github.com/gin-gonic/gin"

	"github.com/Infinitefft/Intelligent-UI/server/internal/chat"
	"github.com/Infinitefft/Intelligent-UI/server/internal/health"
	"github.com/Infinitefft/Intelligent-UI/server/internal/im"
)

func NewRouter() *gin.Engine {
	router := gin.Default()

	// 健康检查注册到根路由，路径保持为 GET /health。
	health.RegisterRoutes(router)

	api := router.Group("/api")
	chat.RegisterRoutes(api)
	im.RegisterRoutes(api)

	return router
}