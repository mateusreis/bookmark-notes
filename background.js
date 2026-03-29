// Background service worker for Bookmark Notes extension

// Create context menu item when extension is installed
chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({
    id: "saveToBookmarkNotes",
    title: "Add to Bookmark Notes",
    contexts: ["page", "selection", "link"]
  });
});

// Handle context menu click
chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId === "saveToBookmarkNotes") {
    // Get existing saved sites
    const result = await chrome.storage.local.get(['savedSites']);
    const savedSites = result.savedSites || [];
    
    // Check if site already exists
    const existingIndex = savedSites.findIndex(site => site.url === tab.url);
    
    const siteData = {
      title: tab.title,
      url: tab.url,
      note: info.selectionText || '', // Save selected text as note if any
      timestamp: Date.now()
    };
    
    if (existingIndex !== -1) {
      // Update existing - preserve existing note if no selection
      if (info.selectionText) {
        savedSites[existingIndex].note = info.selectionText;
      }
      savedSites[existingIndex].title = tab.title;
      savedSites[existingIndex].timestamp = Date.now();
    } else {
      // Add new site
      savedSites.unshift(siteData);
    }
    
    // Save to storage
    await chrome.storage.local.set({ savedSites });
    
    // Open the popup so user can add/edit note
    chrome.action.openPopup();
  }
});
