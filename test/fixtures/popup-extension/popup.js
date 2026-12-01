chrome.storage.local.get('opens').then(({ opens = 0 }) => {
  chrome.storage.local.set({ opens: opens + 1 });
  document.getElementById('s').textContent = `ok (opened ${opens + 1}×)`;
}).catch(e => { document.getElementById('s').textContent = 'error: ' + e.message; });
