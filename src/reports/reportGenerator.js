import { tradesStorage, setupsStorage, accountsStorage } from '../storage/index.js';
import { recordLog } from '../utils/logger.js';

export class ReportGenerator {
  static generateTradeStats(accountId = 'paper') {
    try {
      const trades = tradesStorage.read().trades || [];
      const account = accountsStorage.getAccount(accountId);
      
      const accountTrades = trades.filter(t => t.accountId === accountId || t.status === 'closed');
      
      if (!accountTrades.length) {
        return {
          totalTrades: 0,
          closedTrades: 0,
          winningTrades: 0,
          losingTrades: 0,
          winRate: 0,
          totalPnl: 0,
          avgWin: 0,
          avgLoss: 0,
          balance: account?.balance || 200,
          initialCapital: account?.initialCapital || 200,
          riskRewardRatio: 0,
          accountType: account?.type || 'paper'
        };
      }

      const closedTrades = accountTrades.filter(t => t.status === 'closed');
      const trades_pnl = [];

      for (const trade of closedTrades) {
        if (trade.fillPrice && trade.closePrice) {
          const directionSign = trade.direction === 'buy' ? 1 : -1;
          const pnl = (trade.closePrice - trade.fillPrice) * directionSign * trade.quantity * 10;
          trades_pnl.push(pnl);
        }
      }

      const winningTrades = trades_pnl.filter(p => p > 0).length;
      const losingTrades = trades_pnl.filter(p => p < 0).length;
      const totalPnl = trades_pnl.reduce((sum, p) => sum + p, 0);
      const avgWin = winningTrades > 0 ? trades_pnl.filter(p => p > 0).reduce((sum, p) => sum + p, 0) / winningTrades : 0;
      const avgLoss = losingTrades > 0 ? Math.abs(trades_pnl.filter(p => p < 0).reduce((sum, p) => sum + p, 0)) / losingTrades : 0;

      return {
        totalTrades: closedTrades.length,
        closedTrades: closedTrades.length,
        winningTrades,
        losingTrades,
        winRate: closedTrades.length > 0 ? ((winningTrades / closedTrades.length) * 100).toFixed(2) : 0,
        totalPnl: totalPnl.toFixed(2),
        avgWin: avgWin.toFixed(2),
        avgLoss: avgLoss.toFixed(2),
        balance: (account?.balance || 200).toFixed(2),
        initialCapital: account?.initialCapital || 200,
        riskRewardRatio: avgLoss > 0 ? (avgWin / avgLoss).toFixed(2) : 0,
        accountType: account?.type || 'paper'
      };
    } catch (err) {
      recordLog('error', 'Failed generating trade stats', { err: err.message });
      return null;
    }
  }

  static generateHTMLReport(accountId = 'paper') {
    const stats = ReportGenerator.generateTradeStats(accountId);
    if (!stats) return null;

    const reportDate = new Date().toLocaleString('en-US', { 
      timeZone: 'UTC',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    });

    const modeLabel = stats.accountType === 'paper' ? '📊 PAPER TRADING REPORT' : '💰 LIVE TRADING REPORT';
    const modeColor = stats.accountType === 'paper' ? '#3498db' : '#e74c3c';

    const pnlColor = stats.totalPnl >= 0 ? '#27ae60' : '#e74c3c';
    const pnlSymbol = stats.totalPnl >= 0 ? '✅' : '❌';

    const html = `
<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8">
    <style>
        body {
            font-family: Arial, sans-serif;
            background-color: #1a1a1a;
            color: #fff;
            padding: 0;
            margin: 0;
        }
        .container {
            max-width: 600px;
            margin: 0 auto;
            background-color: #2a2a2a;
            border-radius: 8px;
            overflow: hidden;
            box-shadow: 0 0 20px rgba(0,0,0,0.5);
        }
        .header {
            background: linear-gradient(135deg, ${modeColor} 0%, #1a1a1a 100%);
            padding: 20px;
            text-align: center;
            border-bottom: 3px solid ${modeColor};
        }
        .header h1 {
            margin: 0;
            font-size: 24px;
            font-weight: bold;
            letter-spacing: 1px;
        }
        .header p {
            margin: 5px 0 0 0;
            font-size: 12px;
            opacity: 0.8;
        }
        .section {
            padding: 20px;
            border-bottom: 1px solid #444;
        }
        .section:last-child {
            border-bottom: none;
        }
        .section-title {
            font-size: 14px;
            font-weight: bold;
            color: ${modeColor};
            margin-bottom: 12px;
            text-transform: uppercase;
            letter-spacing: 0.5px;
        }
        .stat-row {
            display: flex;
            justify-content: space-between;
            margin-bottom: 8px;
            padding: 8px;
            background-color: #333;
            border-radius: 4px;
            font-size: 13px;
        }
        .stat-label {
            color: #aaa;
        }
        .stat-value {
            font-weight: bold;
            color: #fff;
        }
        .stat-value.positive {
            color: #27ae60;
        }
        .stat-value.negative {
            color: #e74c3c;
        }
        .stat-value.neutral {
            color: #f39c12;
        }
        .summary-box {
            background: linear-gradient(135deg, #333 0%, #1a1a1a 100%);
            padding: 15px;
            border-radius: 6px;
            text-align: center;
            margin-top: 10px;
        }
        .pnl-value {
            font-size: 28px;
            font-weight: bold;
            margin: 10px 0;
        }
        .balance-value {
            font-size: 18px;
            font-weight: bold;
            color: #3498db;
        }
        .footer {
            background-color: #1a1a1a;
            padding: 15px;
            text-align: center;
            font-size: 11px;
            color: #666;
        }
        .divider {
            height: 1px;
            background: linear-gradient(90deg, transparent, #444, transparent);
            margin: 10px 0;
        }
    </style>
</head>
<body>
    <div class="container">
        <div class="header">
            <h1>${modeLabel}</h1>
            <p>${reportDate} UTC</p>
        </div>
        
        <div class="section">
            <div class="section-title">📈 Account Summary</div>
            <div class="stat-row">
                <span class="stat-label">Current Balance:</span>
                <span class="stat-value balance-value">$${stats.balance}</span>
            </div>
            <div class="stat-row">
                <span class="stat-label">Initial Capital:</span>
                <span class="stat-value">$${stats.initialCapital}</span>
            </div>
            <div class="divider"></div>
            <div class="summary-box">
                <div class="stat-label">Total P&L</div>
                <div class="pnl-value ${stats.totalPnl >= 0 ? 'positive' : 'negative'}">
                    ${pnlSymbol} $${stats.totalPnl}
                </div>
                <div style="font-size: 12px; color: #aaa;">
                    ${((stats.totalPnl / stats.initialCapital) * 100).toFixed(2)}% Return
                </div>
            </div>
        </div>

        <div class="section">
            <div class="section-title">📊 Trade Statistics</div>
            <div class="stat-row">
                <span class="stat-label">Total Trades:</span>
                <span class="stat-value">${stats.totalTrades}</span>
            </div>
            <div class="stat-row">
                <span class="stat-label">Winning Trades:</span>
                <span class="stat-value positive">${stats.winningTrades}</span>
            </div>
            <div class="stat-row">
                <span class="stat-label">Losing Trades:</span>
                <span class="stat-value negative">${stats.losingTrades}</span>
            </div>
            <div class="divider"></div>
            <div class="stat-row">
                <span class="stat-label">Win Rate:</span>
                <span class="stat-value neutral">${stats.winRate}%</span>
            </div>
            <div class="stat-row">
                <span class="stat-label">Average Win:</span>
                <span class="stat-value positive">$${stats.avgWin}</span>
            </div>
            <div class="stat-row">
                <span class="stat-label">Average Loss:</span>
                <span class="stat-value negative">-$${stats.avgLoss}</span>
            </div>
            <div class="stat-row">
                <span class="stat-label">Risk/Reward Ratio:</span>
                <span class="stat-value">${stats.riskRewardRatio}</span>
            </div>
        </div>

        <div class="footer">
            <p>🤖 Automated Trading System | XAUUSD Fibonacci Basket Strategy</p>
            <p>Report generated automatically</p>
        </div>
    </div>
</body>
</html>
    `.trim();

    return html;
  }

  static generateTextReport(accountId = 'paper') {
    const stats = ReportGenerator.generateTradeStats(accountId);
    if (!stats) return null;

    const reportDate = new Date().toLocaleString('en-US', { timeZone: 'UTC' });
    const modeLabel = stats.accountType === 'paper' ? 'PAPER TRADING' : 'LIVE TRADING';

    const text = `
╔════════════════════════════════════╗
║ ${modeLabel.padEnd(34)} ║
║ ${reportDate.padEnd(34)} ║
╚════════════════════════════════════╝

📈 ACCOUNT SUMMARY
─────────────────────────────────────
Current Balance:  $${stats.balance}
Initial Capital:  $${stats.initialCapital}
Total P&L:        $${stats.totalPnl} (${((stats.totalPnl / stats.initialCapital) * 100).toFixed(2)}%)

📊 TRADE STATISTICS
─────────────────────────────────────
Total Trades:     ${stats.totalTrades}
Winning:          ${stats.winningTrades}
Losing:           ${stats.losingTrades}
Win Rate:         ${stats.winRate}%

💹 PERFORMANCE METRICS
─────────────────────────────────────
Average Win:      $${stats.avgWin}
Average Loss:     $${stats.avgLoss}
Risk/Reward:      ${stats.riskRewardRatio}

🤖 Automated Trading System
    `.trim();

    return text;
  }
}
