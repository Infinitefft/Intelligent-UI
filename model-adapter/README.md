# 模型适配服务

Node.js + TypeScript + Fastify。一次请求调用一次 OpenAI 兼容 Chat Completions API，将模型文本流转换为 HTTP + NDJSON 项目事件。支持待办、滑块计算、表单、单张大图和横向图库。

图片使用 `image`（`url`、`label`、`alt`）或 `imageGallery`（`label`、`images` 图片数据数组）。前端固定样式，无需 `size` 或业务状态。URL 支持 HTTP(S) 和站内根路径；模型没有用户提供的地址时，可选择 `web/public/images` 中的三张本地黑白示意插画。Go 和适配服务只检查地址，不代理下载图片。

原型阶段所有请求共享进程内的一份消息数组，每次调用附带之前成功完成的问答。保存的助手原文包含 UI 描述，便于理解下一轮表单提交。失败或取消的一轮不写入历史；不区分用户、不持久化、不裁剪上下文，重启服务清空历史。

## 启动

需要 Node.js 22.19 或更高版本。在本目录运行 `npm install`，编辑已有的 `.env`，然后运行 `npm run dev`。如果 `.env` 丢失，可以从 `.env.example` 复制。

| 环境变量 | 含义 |
| --- | --- |
| `MODEL_BASE_URL` | 厂商的 OpenAI 兼容 API 基础地址，包含 `/v1` 或对应前缀，省略末尾 `/chat/completions` |
| `MODEL_API_KEY` | 你的模型凭据 |
| `MODEL_NAME` | 厂商支持的模型 ID |
| `PORT` | 本地监听端口，默认 `3001` |
| `MODEL_TIMEOUT_MS` | 包括输出阶段的整次请求超时，默认 `120000` 毫秒 |

`.env` 已被 Git 忽略。API Key 仅由模型适配服务读取。

## 验证

在 PowerShell 执行以下命令。使用 `curl.exe` 的 `-N` 观察每行事件到达的时机。

```powershell
curl.exe -i http://127.0.0.1:3001/health
'{"message":"给我一份包含三个步骤的 Go 学习待办清单，清单前后各写一句话。"}' | curl.exe -i -N -H 'Content-Type: application/json' --data-binary '@-' http://127.0.0.1:3001/api/chat
```

Windows PowerShell 5 如果中文请求被管道编码替换，先执行 `$OutputEncoding = [System.Text.UTF8Encoding]::new($false)`，再发请求。

响应是 `application/x-ndjson`，每行一个 JSON 对象，事件以 `type` 区分。

```json
{"type":"text.delta","text":"下面是学习清单。\n"}
{"type":"ui.block","block":{"id":"study","initialState":{"read":false},"tree":{"id":"study-card","type":"card","label":"学习清单","children":[{"id":"read-checkbox","type":"checkbox","label":"阅读教程","bind":"read"},{"id":"study-progress","type":"progress","label":"完成进度","max":1,"valueFrom":{"fn":"countChecked","args":["read"]}}]}}}
{"type":"text.delta","text":"可以逐项勾选。"}
{"type":"done"}
```

文字可能拆成多条 `text.delta`。UI 块包含 `id`、`initialState` 和 `tree`，与当前 React 渲染器的协议一致。每个树节点有块内唯一的 `id`。模型可以排列节点、嵌套卡片和省略进度条。普通问答允许只有文字和 `done`。

- `warning` 且 `code` 为 `invalid_ui` 表示模型生成了格式错误、截断或不符合 UI 树契约的内容，跳过该块后继续输出正文。
- `error` 表示模型调用失败或超时，是本次流的终止事件，后面没有 `done`。
- 流开始前，无效输入返回 `400`，缺少 Key 或模型名返回 `503`。
- 流开始后 HTTP 状态为 `200`，需要继续读取事件判断成功或失败。
- 断开这一条连接会取消对应的模型请求，其他请求独立运行。

## 从模型输出到项目事件

`src/prompt.ts` 定义模型输出约定、允许的节点、状态绑定和完整树示例。当前尝试「普通文字 + 独立行的 :::ui / :::endui JSON 块」。提示词引导格式，实际稳定性需要你的模型 API 验证。

`src/model.ts` 读取模型流的 `delta.content`。`src/ui-parser.ts` 识别完整分隔行，文字随到随发，UI JSON 到齐后由 `src/ui-validation.ts` 校验，再发出 `ui.block`。校验包括允许的组件、节点 ID、布尔状态、绑定键和 countChecked 计算引用。每个块最多 16 层、200 个节点、200 个状态键和 64 KiB 字符。分隔符可以跨模型片段。

模型提供的 `initialState` 是块内共享状态的起点。React 的 `UIBlockView` 保存用户修改后的状态，`UINodeRenderer` 解释 `bind` 和 `valueFrom`，具体组件分别显示卡片、复选框和进度。节点 ID 为后续局部更新提供身份，目前只支持完整 UI 块。

`src/app.ts` 将事件编码为 NDJSON，并处理下游断开、模型超时和慢速读取。Go 后续通过 HTTP 读取这些事件，继续承担对浏览器发布 UI 前的校验和 SSE 转换。

Go 已读取此服务的 NDJSON，并在校验 UI 块后转为浏览器 SSE。表单按钮由浏览器收集字段、替换消息模板后，通过原有聊天接口发起下一轮请求。

## 检查

`npm run build` 编译 TypeScript，`npm test` 使用模拟模型服务验证协议、分隔符跨片段、异常、超时和独立请求取消。真实厂商兼容性由填入 `.env` 后的请求验证。
