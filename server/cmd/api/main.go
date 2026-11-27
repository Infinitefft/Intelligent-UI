package main

import (
	"log"

	"github.com/Infinitefft/Intelligent-UI/server/internal/httpapi"
)

func main() {
	router := httpapi.NewRouter()

	if err := router.Run("127.0.0.1:8080"); err != nil {
		log.Fatalf("start HTTP server: %v", err)
	}
}
