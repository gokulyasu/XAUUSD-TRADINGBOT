import { useEffect, useState } from 'react';

function App() {
  const [status, setStatus] = useState({ running: false, config: {}, logs: [] });
  const [summary, setSummary] = useState({});
  const [refreshing, setRefreshing] = useState(false);

  const fetchStatus = async () => {
    setRefreshing(true);
    try {
      const res = await fetch('/api/status');
      const data = await res.json();
      setStatus(data);
      setSummary({
        active: data.running,
        setups: data.setupCount,
        trades: data.trades,
        lastLog: data.logs[0]?.message || 'No logs yet'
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

  return (
    <div className="app-shell">
      <header>
        <h1>XAUUSD Fibonacci Basket Bot</h1>
        <span className={status.running ? 'badge running' : 'badge stopped'}>
          {status.running ? 'Running' : 'Stopped'}
        </span>
      </header>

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
        <button onClick={() => sendCommand('report')}>Send Report</button>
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
