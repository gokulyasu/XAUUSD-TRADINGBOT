import { useEffect, useState } from 'react';
import AccountToggle from './components/AccountToggle';
import TradeReport from './components/TradeReport';

function App() {
  const [status, setStatus] = useState({ running: false, config: {}, logs: [] });
  const [summary, setSummary] = useState({});
  const [refreshing, setRefreshing] = useState(false);
  const [trades, setTrades] = useState([]);
  const [currentMode, setCurrentMode] = useState('paper');
  const [paperBalance, setPaperBalance] = useState(200);

  const fetchStatus = async () => {
    setRefreshing(true);
    try {
      const [statusRes, tradesRes, modeRes, accountRes] = await Promise.all([
        fetch('/api/status'),
        fetch('/api/trades'),
        fetch('/api/config/mode'),
        fetch('/api/accounts/paper')
      ]);

      const statusData = await statusRes.json();
      const tradesData = await tradesRes.json();
      const modeData = await modeRes.json();
      const accountData = await accountRes.json();

      setStatus(statusData);
      setTrades(tradesData.trades || []);
      setCurrentMode(modeData.tradingMode || 'paper');
      setPaperBalance(accountData.balance || 200);

      setSummary({
        active: statusData.running,
        setups: statusData.setupCount,
        trades: statusData.trades,
        lastLog: statusData.logs[0]?.message || 'No logs yet'
      });
    } catch (err) {
      console.error(err);
    } finally {
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchStatus();
    const id = setInterval(fetchStatus, 15000);
    return () => clearInterval(id);
  }, []);

  const sendCommand = async (path) => {
    await fetch(`/api/${path}`, { method: 'POST' });
    fetchStatus();
  };

  const handleModeChange = (newMode) => {
    setCurrentMode(newMode);
    fetchStatus();
  };

  return (
    <div className="app-shell">
      <header>
        <h1>XAUUSD Fibonacci Basket Bot</h1>
        <span className={status.running ? 'badge running' : 'badge stopped'}>
          {status.running ? 'Running' : 'Stopped'}
        </span>
      </header>

      <AccountToggle 
        onModeChange={handleModeChange} 
        currentMode={currentMode}
        paperBalance={paperBalance}
      />

      <TradeReport 
        trades={trades}
        mode={currentMode}
      />

      <section className="summary-grid">
        <div>
          <h2>Active</h2>
          <p>{summary.active ? 'Yes' : 'No'}</p>
        </div>
        <div>
          <h2>Setups</h2>
          <p>{summary.setups ?? 0}</p>
        </div>
        <div>
          <h2>Trades</h2>
          <p>{summary.trades ?? 0}</p>
        </div>
        <div>
          <h2>Last Log</h2>
          <p>{summary.lastLog}</p>
        </div>
      </section>

      <section className="controls">
        <button onClick={() => sendCommand('start')} disabled={status.running}>Start Bot</button>
        <button onClick={() => sendCommand('stop')} disabled={!status.running}>Stop Bot</button>
        <button onClick={() => sendCommand('report')}>📤 Send Report</button>
        <button onClick={fetchStatus}>{refreshing ? 'Refreshing...' : 'Refresh'}</button>
      </section>

      <section className="log-panel">
        <h2>Recent Logs</h2>
        <ul>
          {status.logs?.slice(0, 20).map((log, index) => (
            <li key={index}>
              <span>{new Date(log.timestamp).toLocaleTimeString()}</span>
              <strong>{log.level}</strong>
              <span>{log.message}</span>
            </li>
          ))}
        </ul>
      </section>

      <footer>
        <p>Designed for Termux local deployment. Use safe mode and paper trading while testing.</p>
      </footer>
    </div>
  );
}

export default App;
