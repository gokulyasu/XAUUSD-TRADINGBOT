import fetch from 'node-fetch';

(async () => {
  try {
    // Test 1: Get accounts
    const accountsRes = await fetch('http://localhost:4010/api/accounts');
    console.log('Accounts:', await accountsRes.json());

    // Test 2: Get current mode
    const modeRes = await fetch('http://localhost:4010/api/config/mode');
    console.log('Current mode:', await modeRes.json());

    // Test 3: Switch to live mode
    const switchRes = await fetch('http://localhost:4010/api/config/mode', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode: 'live' })
    });
    console.log('Mode switched:', await switchRes.json());

    // Test 4: Verify mode changed
    const newModeRes = await fetch('http://localhost:4010/api/config/mode');
    console.log('New mode:', await newModeRes.json());

    // Test 5: Reset paper account
    const resetRes = await fetch('http://localhost:4010/api/accounts/paper/reset', {
      method: 'POST'
    });
    console.log('Paper account reset:', await resetRes.json());

    // Test 6: Switch back to paper
    const backRes = await fetch('http://localhost:4010/api/config/mode', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode: 'paper' })
    });
    console.log('Back to paper:', await backRes.json());

  } catch (err) {
    console.error('Test error:', err.message);
  }
})();
