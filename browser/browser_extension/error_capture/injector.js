// This script runs in the ISOLATED world and can access the chrome.runtime API
// It receives messages from the background script and forwards them to the MAIN world

// Listen for messages coming from the background script
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  // Handle every network related message (success and error)
  if ((message.action === 'logNetworkError' || message.action === 'logNetworkSuccess') && message.data) {
    // Forward the payload to the MAIN world using postMessage
    window.postMessage({
      type: message.action === 'logNetworkSuccess' ? 'ERROR_CAPTURE_API_SUCCESS_LOG' : 'ERROR_CAPTURE_ERROR_LOG',
      data: message.data
    }, '*');
  }
  // Acknowledge that the message has been handled
  sendResponse({ received: true });
  return true;
});
