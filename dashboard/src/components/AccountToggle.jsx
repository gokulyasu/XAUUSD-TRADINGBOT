import React, { useState, useEffect } from 'react';

export default function AccountToggle({ onModeChange, currentMode, paperBalance }) {
  const [mode, setMode] = useState(currentMode || 'paper');
  const [balance, setBalance] = useState(paperBalance || 200);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setMode(currentMode || 'paper');
  }, [currentMode]);

  const handleModeChange = async (newMode) => {
    if (mode === newMode) return;
    
    setLoading(true);
    try {
      const response = await fetch('/api/config/mode', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: newMode })
      });
      const data = await response.json();
      if (data.success) {
        setMode(newMode);
        onModeChange?.(newMode);
      }
    } catch (err) {
      console.error('Failed to switch mode:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleResetPaper = async () => {
    if (!window.confirm('Reset paper trading account to $200?')) return;
    
    setLoading(true);
    try {
      const response = await fetch('/api/accounts/paper/reset', { method: 'POST' });
      const data = await response.json();
      if (data.success) {
        setBalance(data.account.balance);
      }
    } catch (err) {
      console.error('Failed to reset paper account:', err);
    } finally {
      setLoading(false);
    }
  };

  const modeColor = mode === 'paper' ? '#3498db' : '#e74c3c';

  return (
    <div style={styles.container}>
      <div style={styles.header}>
        <h3 style={{ margin: '0 0 15px 0', fontSize: '14px', color: '#aaa' }}>TRADING MODE</h3>
      </div>

      <div style={styles.modeToggle}>
        <button
          onClick={() => handleModeChange('paper')}
          disabled={loading}
          style={{
            ...styles.modeButton,
            ...(mode === 'paper' ? styles.modeButtonActive : styles.modeButtonInactive),
            backgroundColor: mode === 'paper' ? '#3498db' : '#444',
            borderLeft: '3px solid #3498db'
          }}
        >
          📊 Paper
        </button>
        <button
          onClick={() => handleModeChange('live')}
          disabled={loading}
          style={{
            ...styles.modeButton,
            ...(mode === 'live' ? styles.modeButtonActive : styles.modeButtonInactive),
            backgroundColor: mode === 'live' ? '#e74c3c' : '#444',
            borderLeft: '3px solid #e74c3c'
          }}
        >
          💰 Live
        </button>
      </div>

      {mode === 'paper' && (
        <div style={styles.paperSection}>
          <div style={styles.balanceBox}>
            <div style={styles.balanceLabel}>Demo Account Balance</div>
            <div style={styles.balanceValue}>${balance.toFixed(2)}</div>
            <div style={styles.balanceNote}>Initial: $200</div>
          </div>

          <button
            onClick={handleResetPaper}
            disabled={loading}
            style={{
              ...styles.resetButton,
              opacity: loading ? 0.6 : 1,
              cursor: loading ? 'not-allowed' : 'pointer'
            }}
          >
            ↻ Reset Account
          </button>
        </div>
      )}

      {mode === 'live' && (
        <div style={styles.liveWarning}>
          ⚠️ <strong>Live Trading Active</strong>
          <br />
          Real money at risk. Ensure API keys are configured.
        </div>
      )}
    </div>
  );
}

const styles = {
  container: {
    backgroundColor: '#2a2a2a',
    borderRadius: '8px',
    padding: '15px',
    marginBottom: '15px',
    border: '1px solid #444'
  },
  header: {
    marginBottom: '10px'
  },
  modeToggle: {
    display: 'grid',
    gridTemplateColumns: '1fr 1fr',
    gap: '8px',
    marginBottom: '12px'
  },
  modeButton: {
    padding: '10px 12px',
    border: 'none',
    borderRadius: '6px',
    cursor: 'pointer',
    fontSize: '13px',
    fontWeight: 'bold',
    color: '#fff',
    transition: 'all 0.2s ease',
    textAlign: 'center'
  },
  modeButtonActive: {
    boxShadow: '0 0 10px rgba(255, 255, 255, 0.2)'
  },
  modeButtonInactive: {
    opacity: 0.7
  },
  paperSection: {
    backgroundColor: '#333',
    padding: '12px',
    borderRadius: '6px',
    border: '1px solid #3498db'
  },
  balanceBox: {
    marginBottom: '10px',
    textAlign: 'center'
  },
  balanceLabel: {
    fontSize: '11px',
    color: '#888',
    marginBottom: '5px',
    textTransform: 'uppercase'
  },
  balanceValue: {
    fontSize: '22px',
    fontWeight: 'bold',
    color: '#3498db',
    marginBottom: '3px'
  },
  balanceNote: {
    fontSize: '10px',
    color: '#666'
  },
  resetButton: {
    width: '100%',
    padding: '8px',
    backgroundColor: '#f39c12',
    color: '#fff',
    border: 'none',
    borderRadius: '4px',
    cursor: 'pointer',
    fontSize: '12px',
    fontWeight: 'bold'
  },
  liveWarning: {
    backgroundColor: '#8B0000',
    color: '#fff',
    padding: '10px 12px',
    borderRadius: '6px',
    fontSize: '12px',
    borderLeft: '3px solid #e74c3c',
    lineHeight: '1.4'
  }
};
