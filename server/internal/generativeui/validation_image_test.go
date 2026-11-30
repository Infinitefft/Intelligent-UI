package generativeui

import (
	"encoding/json"
	"testing"
)

func TestValidateImageNodes(t *testing.T) {
	image := ImageItem{URL: "/images/mountain.svg", Label: "山间湖泊", Alt: "群山与湖泊的插画"}
	for _, url := range []string{"/images/mountain.svg", "https://example.com/photo.jpg", "http://example.com/photo.jpg"} {
		item := image
		item.URL = url
		for _, node := range []Node{
			{ID: "image", Type: "image", Label: item.Label, URL: item.URL, Alt: item.Alt},
			{ID: "gallery", Type: "imageGallery", Label: "风景", Images: []ImageItem{item, item}},
		} {
			block := Block{ID: "scenery", InitialState: map[string]any{}, Tree: node}
			if err := ValidateBlock(block); err != nil {
				t.Fatalf("合法图片节点被拒绝: %v", err)
			}
			// 经过 Go 重新编码后，URL、alt 和图库列表仍需完整保留。
			data, err := json.Marshal(block)
			if err != nil {
				t.Fatal(err)
			}
			var decoded Block
			if err := json.Unmarshal(data, &decoded); err != nil {
				t.Fatal(err)
			}
			if decoded.Tree.Type == "image" && (decoded.Tree.URL != url || decoded.Tree.Alt != item.Alt) {
				t.Fatal("大图编码后丢失字段")
			}
			if decoded.Tree.Type == "imageGallery" && (len(decoded.Tree.Images) != 2 || decoded.Tree.Images[0] != item) {
				t.Fatal("图库编码后丢失图片数据")
			}
		}
	}
	for _, url := range []string{"", "relative.jpg", "javascript:alert(1)", "data:image/png;base64,a", "file:///tmp/a.png", "//example.com/a.jpg", "/\\example.com/a.jpg", "https://user:pass@example.com/a.jpg", "https://", " https://example.com/a.jpg", "/images/a\nb.jpg"} {
		item := image
		item.URL = url
		if err := validateImageItem(item); err == nil {
			t.Errorf("接受了非法 URL: %q", url)
		}
	}
	for _, node := range []Node{
		{ID: "image", Type: "image", Label: image.Label, URL: image.URL},
		{ID: "gallery", Type: "imageGallery", Label: "风景"},
		{ID: "gallery", Type: "imageGallery", Label: "风景", Images: []ImageItem{{URL: image.URL, Alt: image.Alt}}},
		{ID: "gallery", Type: "imageGallery", Label: "风景", Images: make([]ImageItem, 201)},
	} {
		if err := ValidateBlock(Block{ID: "invalid", InitialState: map[string]any{}, Tree: node}); err == nil {
			t.Errorf("接受了非法图片节点: %+v", node)
		}
	}
}
