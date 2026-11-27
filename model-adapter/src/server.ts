import { buildApp } from './app.js';

const port = Number(process.env.PORT ?? 3001);
const timeoutMs = Number(process.env.MODEL_TIMEOUT_MS ?? 120000);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('PORT 必须是 1 到 65535 的整数');
if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) throw new Error('MODEL_TIMEOUT_MS 必须为正数');

const baseURL = process.env.MODEL_BASE_URL ?? 'https://api.openai.com/v1';
const modelURL = new URL(baseURL);
if (!['http:', 'https:'].includes(modelURL.protocol) || modelURL.username || modelURL.password) {
  throw new Error('MODEL_BASE_URL 必须是不包含账号密码的 HTTP(S) 地址');
}

const app = buildApp({
  baseURL,
  apiKey: process.env.MODEL_API_KEY ?? '',
  model: process.env.MODEL_NAME ?? '',
  timeoutMs,
});

await app.listen({ host: '127.0.0.1', port });
console.log(`Model adapter listening on http://127.0.0.1:${port}`);
