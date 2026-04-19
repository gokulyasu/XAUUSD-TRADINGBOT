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

  async sendHtmlReport(html, accountId = 'paper') {
    this.refreshConfig();
    if (!this.config.botToken || !this.config.chatId) {
      recordLog('warn', 'Telegram bot configuration missing; report skipped');
      return false;
    }

    const filename = `report_${accountId}_${new Date().toISOString().slice(0, 10)}.html`;
    
    try {
      const buffer = Buffer.from(html, 'utf-8');
      const form = new FormData();
      form.append('chat_id', this.config.chatId);
      form.append('document', new File([buffer], filename, { type: 'text/html' }));
      form.append('caption', `📊 Trading Report - ${accountId.toUpperCase()}`);
      form.append('parse_mode', 'HTML');

      const url = `https://api.telegram.org/bot${this.config.botToken}/sendDocument`;
      const response = await fetch(url, {
        method: 'POST',
        body: form
      });

      const body = await response.json();
      if (!response.ok || body.ok === false) {
        recordLog('error', 'Telegram HTML report send failed', { status: response.status, body });
        
        const textReport = `📊 *Trading Report* - ${accountId.toUpperCase()}\n\nSee attached HTML file for detailed report.\n\n_Report generated: ${new Date().toUTCString()}_`;
        return await this.sendMessage(textReport);
      }

      recordLog('info', 'Telegram HTML report sent', { messageId: body.result?.message_id });
      return true;
    } catch (err) {
      recordLog('error', 'Telegram HTML report send failed', { err: err.message });
      
      const textReport = `📊 *Trading Report* - ${accountId.toUpperCase()}\n\nReport generated: ${new Date().toUTCString()}\n\n_Note: Full HTML report could not be sent. Use dashboard for detailed view._`;
      return await this.sendMessage(textReport);
    }
  }
}
