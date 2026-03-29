document.addEventListener('DOMContentLoaded', async () => {
  const currentTitleEl = document.getElementById('current-title');
  const currentUrlEl = document.getElementById('current-url');
  const noteInput = document.getElementById('note-input');
  const saveBtn = document.getElementById('save-btn');
  const sitesList = document.getElementById('sites-list');
  const clearAllBtn = document.getElementById('clear-all-btn');
  const exportBtn = document.getElementById('export-btn');

  let currentTabInfo = null;

  // Get current tab info
  async function getCurrentTab() {
    return new Promise((resolve) => {
      chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        if (tabs[0]) {
          resolve({
            title: tabs[0].title,
            url: tabs[0].url,
            favIconUrl: tabs[0].favIconUrl
          });
        } else {
          resolve(null);
        }
      });
    });
  }

  // Load saved sites from storage
  async function loadSavedSites() {
    return new Promise((resolve) => {
      chrome.storage.local.get(['savedSites'], (result) => {
        resolve(result.savedSites || []);
      });
    });
  }

  // Save sites to storage
  async function saveSitesToStorage(sites) {
    return new Promise((resolve) => {
      chrome.storage.local.set({ savedSites: sites }, resolve);
    });
  }

  // Display current tab info
  async function displayCurrentTab() {
    currentTabInfo = await getCurrentTab();
    
    if (currentTabInfo) {
      currentTitleEl.textContent = currentTabInfo.title || 'Unknown Title';
      currentUrlEl.textContent = currentTabInfo.url;
      
      // Check if there's an existing note for this URL
      const savedSites = await loadSavedSites();
      const existingSite = savedSites.find(site => site.url === currentTabInfo.url);
      
      if (existingSite) {
        noteInput.value = existingSite.note || '';
        // Focus on note input for quick editing
        if (!existingSite.note) {
          noteInput.focus();
        }
      } else {
        noteInput.focus();
      }
    } else {
      currentTitleEl.textContent = 'No active tab';
      currentUrlEl.textContent = '';
    }
  }

  // Render saved sites list
  async function renderSavedSites() {
    const savedSites = await loadSavedSites();
    
    if (savedSites.length === 0) {
      sitesList.innerHTML = '<p class="empty-message">No saved sites yet</p>';
      return;
    }

    sitesList.innerHTML = savedSites
      .map((site, index) => `
        <div class="site-item" data-index="${index}">
          <div class="site-item-header">
            <span class="site-item-title">${escapeHtml(site.title)}</span>
            <div class="site-item-actions">
              <button class="visit-btn" title="Visit site" data-url="${escapeHtml(site.url)}">
                <i class="fas fa-external-link-alt"></i>
              </button>
              <button class="delete-btn" title="Delete" data-index="${index}">
                <i class="fas fa-times"></i>
              </button>
            </div>
          </div>
          <p class="site-item-url">${escapeHtml(site.url)}</p>
          ${site.note ? `<div class="site-item-note">${escapeHtml(site.note)}</div>` : ''}
        </div>
      `).join('');

    // Add event listeners
    sitesList.querySelectorAll('.delete-btn').forEach(btn => {
      btn.addEventListener('click', async (e) => {
        const index = parseInt(e.target.dataset.index);
        await deleteSite(index);
      });
    });

    sitesList.querySelectorAll('.visit-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const url = e.target.dataset.url;
        chrome.tabs.create({ url });
      });
    });
  }

  // Escape HTML to prevent XSS
  function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }

  // Save note for current site
  async function saveNote() {
    if (!currentTabInfo || !currentTabInfo.url) {
      alert('No active tab to save note for');
      return;
    }

    const note = noteInput.value.trim();
    
    if (!note) {
      alert('Please enter a note');
      return;
    }

    const savedSites = await loadSavedSites();
    
    // Check if site already exists
    const existingIndex = savedSites.findIndex(site => site.url === currentTabInfo.url);
    
    if (existingIndex !== -1) {
      // Update existing
      savedSites[existingIndex].note = note;
      savedSites[existingIndex].title = currentTabInfo.title;
      savedSites[existingIndex].timestamp = Date.now();
    } else {
      // Add new
      savedSites.unshift({
        title: currentTabInfo.title,
        url: currentTabInfo.url,
        note: note,
        timestamp: Date.now()
      });
    }

    await saveSitesToStorage(savedSites);
    
    // Visual feedback
    saveBtn.classList.add('save-success');
    saveBtn.innerHTML = '<i class="fas fa-check"></i> Saved!';
    
    setTimeout(() => {
      saveBtn.classList.remove('save-success');
      saveBtn.innerHTML = '<i class="fas fa-save"></i> Save Note';
    }, 1500);

    noteInput.value = '';
    await renderSavedSites();
  }

  // Delete a site
  async function deleteSite(index) {
    const savedSites = await loadSavedSites();
    savedSites.splice(index, 1);
    await saveSitesToStorage(savedSites);
    await renderSavedSites();
    
    // Clear note input if deleted current tab's site
    if (currentTabInfo && savedSites.findIndex(s => s.url === currentTabInfo.url) === -1) {
      noteInput.value = '';
    }
  }

  // Clear all sites
  async function clearAllSites() {
    const savedSites = await loadSavedSites();
    if (savedSites.length === 0) {
      return;
    }

    if (confirm('Are you sure you want to delete all saved sites?')) {
      await saveSitesToStorage([]);
      await renderSavedSites();
      noteInput.value = '';
    }
  }

  // Export sites as text file
  async function exportSites() {
    const savedSites = await loadSavedSites();
    
    if (savedSites.length === 0) {
      alert('No saved sites to export');
      return;
    }

    // Format text content
    let content = '=======================================================\n';
    content += '           BOOKMARK NOTES - EXPORTED LIST\n';
    content += '=======================================================\n\n';
    content += `Exported: ${new Date().toLocaleString()}\n`;
    content += `Total Sites: ${savedSites.length}\n\n`;
    content += '-------------------------------------------------------\n\n';

    savedSites.forEach((site, index) => {
      content += `${site.title}\n`;
      content += `${site.url}\n`;
      if (site.note) {
        content += `${site.note}\n`;
      }
      content += '\n\n';
    });

    // content += '=======================================================\n';
    // content += '                    End of List\n';
    // content += '=======================================================\n';

    // Create and download file
    const blob = new Blob([content], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `site-notes-${new Date().toISOString().slice(0, 10)}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  // Event listeners
  saveBtn.addEventListener('click', saveNote);
  clearAllBtn.addEventListener('click', clearAllSites);
  exportBtn.addEventListener('click', exportSites);

  // Initialize
  await displayCurrentTab();
  await renderSavedSites();

  // Listen for refresh message from background script
  chrome.runtime.onMessage.addListener((message) => {
    if (message.action === 'refreshSites') {
      renderSavedSites();
      displayCurrentTab();
    }
  });
});
