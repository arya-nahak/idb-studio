function refresh() {
	chrome.runtime.sendMessage({ type: 'popup:get-status' }, (res) => {
		const badge = document.getElementById('status-badge');
		const info = document.getElementById('info');
		if (!res) return;
		if (res.connected) {
			badge.textContent = 'Connected';
			badge.className = 'badge ok';
			info.textContent = `Connected to IDB Desktop View. Sharing ${res.tabs.length} Chrome tab(s).`;
		} else {
			badge.textContent = 'Waiting';
			badge.className = 'badge off';
			info.textContent =
				'Open IDB Desktop View and select "Chrome Extension" mode to inspect your logged-in tabs.';
		}
	});
}

document.getElementById('btn-reconnect').addEventListener('click', () => {
	chrome.runtime.sendMessage({ type: 'popup:reconnect' }, () => {
		setTimeout(refresh, 400);
	});
});

refresh();
