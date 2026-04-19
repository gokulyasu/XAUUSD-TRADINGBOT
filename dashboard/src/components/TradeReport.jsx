import React, { useState, useEffect } from 'react';

export default function TradeReport({ trades = [], mode = 'paper' }) {
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    calculateStats();
  }, [trades, mode]);

  const calculateStats = () => {
    if (!trades || trades.length === 0) {
      setStats({
        totalTrades: 0,
        closedTrades: 0,
        winningTrades: 0,
        losingTrades: 0,
        winRate: 0,
        totalPnl: 0,
        avgWin: 0,
        avgLoss: 0,
        riskRewardRatio: 0
      });
      return;
    }

    const closedTrades = trades.filter(t => t.status === 'closed');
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

    setStats({
      totalTrades: closedTrades.length,
      closedTrades: closedTrades.length,
      winningTrades,
      losingTrades,
      winRate: closedTrades.length > 0 ? ((winningTrades / closedTrades.length) * 100).toFixed(2) : 0,
      totalPnl: totalPnl.toFixed(2),
      avgWin: avgWin.toFixed(2),
      avgLoss: avgLoss.toFixed(2),
      riskRewardRatio: avgLoss > 0 ? (avgWin / avgLoss).toFixed(2) : 0
    });
  };

  const handleSendReport = async () => {
    setLoading(true);
    try {
      const response = await fetch('/api/report', { method: 'POST' });
      const data = await response.json();
      if (data.success) {
        alert('Report sent to Telegram!');
      }
    } catch (err) {
      console.error('Failed to send report:', err);
      alert('Failed to send report');
    } finally {
      setLoading(false);
    }
  };

  if (!stats) return <div>Loading...</div>;

  const modeLabel = mode === 'paper' ? '📊 Paper Trading' : '💰 Live Trading';
  const modeColor = mode === 'paper' ? '#3498db' : '#e74c3c';

  return (
    <div style={styles.container}>
      <div style={{ ...styles.header, borderLeftColor: modeColor }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h3 style={styles.title}>{modeLabel} Report</h3>
          <button
            onClick={handleSendReport}
            disabled={loading}
            style={{
              ...styles.sendButton,
              opacity: loading ? 0.6 : 1,
              cursor: loading ? 'not-allowed' : 'pointer'
            }}
          >
            {loading ? '⏳ Sending...' : '📤 Send to Telegram'}
          </button>
        </div>
      </div>

      <div style={styles.content}>
        <div style={styles.section}>
          <div style={styles.sectionTitle}>📊 Statistics</div>
          <div style={styles.statGrid}>
            <StatBox label="Total Trades" value={stats.totalTrades} />
            <StatBox label="Winning" value={stats.winningTrades} positive />
            <StatBox label="Losing" value={stats.losingTrades} negative />
            <StatBox label="Win Rate" value={`${stats.winRate}%`} neutral />
          </div>
        </div>

        <div style={styles.section}>
          <div style={styles.sectionTitle}>💹 P&L Metrics</div>
          <div style={styles.statGrid}>
            <StatBox 
              label="Total P&L" 
              value={`$${stats.totalPnl}`}
              positive={stats.totalPnl >= 0}
              large
            />
            <StatBox label="Avg Win" value={`$${stats.avgWin}`} positive />
            <StatBox label="Avg Loss" value={`$${stats.avgLoss}`} negative />
            <StatBox label="R:R Ratio" value={stats.riskRewardRatio} />
          </div>
        </div>

        {stats.totalTrades === 0 && (
          <div style={styles.noTrades}>
            No trades yet. Start the bot to begin trading.
          </div>
        )}
      </div>
    </div>
  );
}

function StatBox({ label, value, positive, negative, large, neutral }) {
  let color = '#999';
  if (positive) color = '#27ae60';
  if (negative) color = '#e74c3c';
  if (neutral) color = '#f39c12';

  return (
    <div style={styles.statBox}>
      <div style={styles.statLabel}>{label}</div>
      <div
        style={{
          ...styles.statValue,
          color,
          fontSize: large ? '20px' : '16px'
        }}
      >
        {value}
      </div>
    </div>
  );
}

const styles = {
  container: {
    backgroundColor: '#2a2a2a',
    borderRadius: '8px',
    overflow: 'hidden',
    border: '1px solid #444'
  },
  header: {
    padding: '15px',
    borderBottom: '2px solid #444',
    borderLeft: '4px solid #3498db',
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center'
  },
  title: {
    margin: 0,
    fontSize: '16px',
    fontWeight: 'bold',
    color: '#fff'
  },
  sendButton: {
    padding: '8px 15px',
    backgroundColor: '#27ae60',
    color: '#fff',
    border: 'none',
    borderRadius: '4px',
    cursor: 'pointer',
    fontSize: '12px',
    fontWeight: 'bold',
    transition: 'background-color 0.2s'
  },
  content: {
    padding: '15px'
  },
  section: {
    marginBottom: '15px'
  },
  sectionTitle: {
    fontSize: '12px',
    fontWeight: 'bold',
    color: '#aaa',
    textTransform: 'uppercase',
    marginBottom: '10px',
    letterSpacing: '0.5px'
  },
  statGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))',
    gap: '10px'
  },
  statBox: {
    backgroundColor: '#333',
    padding: '12px',
    borderRadius: '6px',
    textAlign: 'center',
    border: '1px solid #444'
  },
  statLabel: {
    fontSize: '11px',
    color: '#888',
    marginBottom: '5px',
    textTransform: 'uppercase'
  },
  statValue: {
    fontSize: '16px',
    fontWeight: 'bold',
    color: '#fff'
  },
  noTrades: {
    textAlign: 'center',
    padding: '20px',
    color: '#888',
    fontSize: '14px',
    backgroundColor: '#333',
    borderRadius: '6px'
  }
};
