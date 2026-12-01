# 模型适配服务

Node.js + TypeScript + Fastify。一次请求调用一次 OpenAI 兼容 Chat Completions API，将模型原始文本增量封装为 HTTP + NDJSON 事件，交给 Go 解析项目 UI 协议。

提示词包含待办、滑块、表单和图片节点。图片 URL 使用 HTTP(S) 或站内根路径；没有用户提供的地址时可选择 `web/public/images` 中的三张本地示意插画。Node 不下载图片，也不校验模型生成的 UI。

原型阶段所有请求共享进程内的一份消息数组，每次调用附带之前成功完成的问答。保存的助手原文包含 UI 描述，便于理解下一轮表单提交。失败或取消的一轮不写入历史；不区分用户、不持久化、不裁剪上下文，重启服务清空历史。

节点生成阶段已将 Node 调整为原文转发。Go 的新解析器和 React 增量构建仍需接入，现有 Go 链路暂不兼容 `model.delta`。Node 的共享历史暂时保留，应用上下文管理将在后续步骤迁移到 Go。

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
{"type":"model.delta","text":"下面是学习清单。\n:::"}
{"type":"model.delta","text":"ui\n{\"id\":\"study\",\"initialState\":{\"read\":false}}\n"}
{"type":"model.delta","text":"{\"id\":\"read-checkbox\",\"parentId\":null,\"type\":\"checkbox\",\"label\":\"阅读教程\",\"bind\":\"read\"}\n:::endui\n可以勾选。"}
{"type":"done"}
```

`model.delta.text` 是模型原文，正文、UI 标记和 JSON 记录都可能跨多个事件，也可能在一个事件内同时出现。外层 NDJSON 每行一个完整传输事件；内层模型协议的换行保存在 text 中，两种边界互相独立。

- Node 不再发出 `ui.block`、`text.delta` 或 UI 校验警告。UI 格式错误由 Go 处理；`done` 只表示模型正常结束，不代表 UI 内容合法。
- `error` 表示模型调用失败或超时，是本次流的终止事件，后面没有 `done`。
- 流开始前，无效输入返回 `400`，缺少 Key 或模型名返回 `503`。
- 流开始后 HTTP 状态为 `200`，需要继续读取事件判断成功或失败。
- 断开这一条连接会取消对应的模型请求，其他请求独立运行。

## 从模型输出到项目事件

`src/prompt.ts` 定义模型输出约定：正文中穿插独立的 `:::ui` / `:::endui` 行；UI 内第一行是块信息及全部 initialState，后续每行是带 parentId 的完整节点。模型遵守格式的稳定性需要真实 API 验证。

`src/model.ts` 每收到非空 `delta.content` 就发出一个 `model.delta`，不等待换行或 UI 闭合。模型没有正常结束、超时或失败时发 error，不发 done。旧 `ui-parser.ts`、`ui-validation.ts` 及其测试暂保留作迁移参考，已不在请求调用链中。

`AdapterEvent` 表示当前 Node → Go 传输事件；旧 `ModelEvent` 类型仅供旧解析器及其测试使用。

`src/app.ts` 将事件编码为 NDJSON，并处理下游断开、模型超时和慢速读取。Go 通过 HTTP 读取这些事件，承担对浏览器发布 UI 前的校验和 SSE 转换。

迁移完成后，Go 将模型原文解析为正文和完整节点，再校验并通过 SSE 发布。浏览器协议的迁移与这里的原文转发是后续独立步骤。

## 检查

`npm run build` 编译 TypeScript，`npm test` 使用模拟模型服务验证协议、分隔符跨片段、异常、超时和独立请求取消。真实厂商兼容性由填入 `.env` 后的请求验证。
