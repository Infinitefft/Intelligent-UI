package generativeui

type Block struct {
	ID           string          `json:"id"`
	InitialState map[string]any `json:"initialState"`
	Tree         Node          `json:"tree"`
}

type BlockInfo struct {
	ID string `json:"id"`
	InitialState map[string]any `json:"initialState"`
}