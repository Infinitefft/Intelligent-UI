import { once } from 'node:events';
import Fastify from 'fastify';
import OpenAI from 'openai';
import { generateEvents } from './model.js';
import type { ModelConfig } from './types.js';

export function buildApp(config: ModelConfig) {
  const app = Fastify({ bodyLimit: 32 * 1024 });

  app.get('/health', async () => ({ status: 'ok' }));

  app.post<{ Body: { message: string } }>('/api/chat', {
    schema: {
      body: {
        type: 'object',
        required: ['message'],
        properties: { message: { type: 'string', minLength: 1, maxLength: 8000 } },
      },
    },
  }, async (request, reply) => {
    if (request.body.message.trim() === '') {
      return reply.code(400).send({ error: 'message is required' });
    }
    if (!config.apiKey || !config.model) {
      return reply.code(503).send({ error: '请在 .env 中填写 MODEL_API_KEY 和 MODEL_NAME 后重启服务' });
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(new Error('模型请求超时')), config.timeoutMs);
    const onClose = () => {
      console.info(`[${request.id}] 下游连接断开，取消对应的模型请求`);
      controller.abort();
    };
    // 响应关闭意味着本次下游流已结束，取消只影响这一次模型请求。
    reply.raw.on('close', onClose);

    reply.hijack();
    reply.raw.writeHead(200, {
      'Content-Type': 'application/x-ndjson; charset=utf-8',
      'Cache-Control': 'no-cache',
      'X-Content-Type-Options': 'nosniff',
    });
    reply.raw.flushHeaders();

    try {
      for await (const event of generateEvents(request.body.message, config, controller.signal)) {
        controller.signal.throwIfAborted();
        // 每行一个完整 JSON。等待 drain，避免下游读取慢时无界缓存。
        if (!reply.raw.write(JSON.stringify(event) + '\n')) {
          await once(reply.raw, 'drain', { signal: controller.signal });
        }
      }
    } catch (error: unknown) {
      if (!reply.raw.destroyed) {
        let message = '模型调用失败，请检查接口地址、模型名称、API Key 和网络';
        if (controller.signal.aborted) message = '模型请求超时';
        else if (error instanceof OpenAI.APIError) message = `模型 API 返回 HTTP ${error.status ?? '未知状态'}`;
        // 不向日志或下游输出上游错误体，避免回显凭据和供应商请求上下文。
        reply.raw.write(JSON.stringify({ type: 'error', message }) + '\n');
      }
    } finally {
      clearTimeout(timeout);
      reply.raw.off('close', onClose);
      controller.abort();
      reply.raw.end();
    }
  });

  return app;
}
