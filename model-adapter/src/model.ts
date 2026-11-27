import OpenAI from 'openai';
import { systemPrompt } from './prompt.js';
import { UiParser } from './ui-parser.js';
import type { ModelConfig, ModelEvent } from './types.js';

export async function* generateEvents(
  message: string,
  config: ModelConfig,
  signal: AbortSignal,
): AsyncGenerator<ModelEvent> {
  const client = new OpenAI({
    apiKey: config.apiKey,
    baseURL: config.baseURL,
    // 一次验证只发起一次模型调用，失败时交给调用方处理。
    maxRetries: 0,
    timeout: config.timeoutMs,
  });

  const stream = await client.chat.completions.create({
    model: config.model,
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: message },
    ],
    stream: true,
  }, { signal });

  const parser = new UiParser();
  let finished = false;
  try {
    for await (const chunk of stream) {
      const choice = chunk.choices[0];
      if (!choice) continue;
      if (choice.delta.content) {
        // 模型文本在这里被拆成正文增量和完整 UI 块。
        yield* parser.push(choice.delta.content);
      }
      if (choice.finish_reason) {
        if (choice.finish_reason !== 'stop') {
          throw new Error('模型未正常完成回答（可能达到输出长度限制或返回了工具调用）');
        }
        finished = true;
      }
    }
    if (!finished) throw new Error('模型连接在正常结束标记之前关闭');
    yield* parser.finish();
    yield { type: 'done' };
  } finally {
    // 下游取消或处理异常时，也要停止上游模型流。
    stream.controller.abort();
  }
}
