import type { ModelEvent } from './types.js';
import { parseUiBlock } from './ui-validation.js';

const startMarker = ':::ui';
const endMarker = ':::endui';
const maxUiLength = 64 * 1024;

export class UiParser {
  private inUi = false;
  private atLineStart = true;
  private line = '';
  private json = '';
  private uiLength = 0;
  private skipLF = false;
  private blockIds = new Set<string>();

  push(chunk: string): ModelEvent[] {
    const events: ModelEvent[] = [];
    let text = '';

    for (const character of chunk) {
      // CRLF 跨片段时也只视作一次换行，同时支持单独的 CR。
      if (this.skipLF && character === '\n') {
        this.skipLF = false;
        continue;
      }
      this.skipLF = character === '\r';
      const current = character === '\r' ? '\n' : character;

      if (this.inUi) {
        this.uiLength += 1;
        if (current === '\n') {
          if (this.line === endMarker) {
            if (text) {
              events.push({ type: 'text.delta', text });
              text = '';
            }
            events.push(this.closeBlock());
          } else if (this.uiLength <= maxUiLength) {
            this.json += this.line + '\n';
          }
          this.line = '';
        } else if (this.line.length <= maxUiLength) {
          this.line += current;
        }
        continue;
      }

      if (this.atLineStart) {
        if (current === '\n') {
          if (this.line === startMarker) {
            this.inUi = true;
            this.json = '';
            this.uiLength = 0;
          } else {
            text += this.line + '\n';
          }
          this.line = '';
        } else {
          this.line += current;
          // 仅暂存可能是分隔行的前缀，普通文字不用等整行到齐。
          if (!startMarker.startsWith(this.line)) {
            text += this.line;
            this.line = '';
            this.atLineStart = false;
          }
        }
      } else {
        text += current;
        if (current === '\n') this.atLineStart = true;
      }
    }

    if (text) events.push({ type: 'text.delta', text });
    return events;
  }

  finish(): ModelEvent[] {
    if (this.inUi) {
      if (this.line === endMarker) return [this.closeBlock()];
      return [{ type: 'warning', code: 'invalid_ui', message: 'UI 块缺少 :::endui，已跳过该块' }];
    }
    return this.line ? [{ type: 'text.delta', text: this.line }] : [];
  }

  private closeBlock(): ModelEvent {
    this.inUi = false;
    this.atLineStart = true;
    try {
      if (this.uiLength > maxUiLength) throw new Error('UI 块超过 64 KiB 字符限制');
      const block = parseUiBlock(this.json);
      if (this.blockIds.has(block.id)) throw new Error('同一回答中的 UI 块 id 重复');
      this.blockIds.add(block.id);
      return { type: 'ui.block', block };
    } catch (error: unknown) {
      // 跳过无效卡片，前后的正文仍可继续输出。
      return {
        type: 'warning',
        code: 'invalid_ui',
        message: error instanceof SyntaxError ? 'UI 块不是合法 JSON' : (error as Error).message,
      };
    } finally {
      this.json = '';
    }
  }
}
