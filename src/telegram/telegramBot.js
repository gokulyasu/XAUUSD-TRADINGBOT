import fetch from 'node-fetch';
import { configStorage } from '../storage/index.js';
import { recordLog } from '../utils/logger.js';

export class TelegramBot {
  constructor() {
    this.config = configStorage.read().telegram || {};
  }

  refreshConfig() {
    this.config = configStorage.read().telegram || {};
  }

  async sendMessage(text) {
    this.refreshConfig();
    if (!this.config.botToken || !this.config.chatId) {
      recordLog('warn', 'Telegram bot configuration missing; message skipped');
      return;
    }
    const url = `https://api.telegram.org/bot${this.config.botToken}/sendMessage`;
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: this.config.chatId, text, parse_mode: 'Markdown' })
      });
      const body = await response.json();
      if (!response.ok || body.ok === false) {
        recordLog('error', 'Telegram send failed', { status: response.status, body });
        return false;
      }
      recordLog('info', 'Telegram message sent', { messageId: body.result?.message_id });
      return true;
    } catch (err) {
      recordLog('error', 'Telegram send failed', { err: err.message });
      return false;
    }
  }
}
