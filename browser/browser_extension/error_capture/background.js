// Map that stores request information keyed by requestId
const requestMap = new Map();

// URL match rules for Supabase requests
const SUPABASE_PATTERNS = [
  "*://*.supabase.co/rest/*",  // REST API
  "*://*.supabase.co/functions/*",  // Edge Functions
  "*://*.supabase.co/auth/*",    // Auth API
  "*://*.supabase.co/storage/*"  // Storage API
];

// Extract the API type and path from the URL
function extractApiInfo(url) {
  try {
    const urlObj = new URL(url);
    const pathParts = urlObj.pathname.split('/');
    const apiType = pathParts[1]; // rest, functions, auth
    const apiPath = pathParts.slice(3).join('/'); // Path without the version segment
    return {
      projectId: urlObj.host.split('.')[0],
      apiType,
      apiPath,
      query: urlObj.search
    };
  } catch (e) {
    return {
      projectId: 'unknown',
      apiType: 'unknown',
      apiPath: url,
      query: ''
    };
  }
}

// Listen for the start of network requests
chrome.webRequest.onBeforeRequest.addListener(
  (details) => {
    const apiInfo = extractApiInfo(details.url);
    console.log(`[ErrorCapture] Captured Supabase ${apiInfo.apiType} request:`, {
      method: details.method,
      path: apiInfo.apiPath,
      query: apiInfo.query
    });

    requestMap.set(details.requestId, {
      requestId: details.requestId,
      url: details.url,
      method: details.method,
      tabId: details.tabId,
      timestamp: new Date().toISOString(),
      startTime: Date.now(),
      type: details.type,
      initiator: details.initiator,
      requestBody: details.requestBody
    });
  },
  { urls: SUPABASE_PATTERNS },
  ["requestBody"]
);

// Listen for request headers being sent
chrome.webRequest.onSendHeaders.addListener(
  (details) => {
    if (requestMap.has(details.requestId)) {
      const request = requestMap.get(details.requestId);
      const headers = {};
      // Store every request header because the Supabase API requires specific headers
      if (details.requestHeaders) {
        details.requestHeaders.forEach(header => {
          const name = header.name.toLowerCase();
          // Redact sensitive headers
          if (name === 'authorization' || name === 'apikey') {
            headers[name] = header.value.substring(0, 20) + '***';
          } else {
            headers[name] = header.value;
          }
        });
      }
      request.headers = headers;
      requestMap.set(details.requestId, request);
    }
  },
  { urls: SUPABASE_PATTERNS },
  ["requestHeaders"]
);

// Listen for response headers being received
chrome.webRequest.onHeadersReceived.addListener(
  (details) => {
    if (requestMap.has(details.requestId)) {
      const request = requestMap.get(details.requestId);
      const responseHeaders = {};
      if (details.responseHeaders) {
        details.responseHeaders.forEach(header => {
          responseHeaders[header.name.toLowerCase()] = header.value;
        });
      }
      request.responseHeaders = responseHeaders;
      requestMap.set(details.requestId, request);

      // Record the response status
      const apiInfo = extractApiInfo(details.url);
      console.log(`[ErrorCapture] Supabase ${apiInfo.apiType} response status:`, {
        method: request.method,
        path: apiInfo.apiPath,
        status: details.statusCode,
        contentType: responseHeaders['content-type']
      });
    }
  },
  { urls: SUPABASE_PATTERNS },
  ["responseHeaders"]
);

// Listen for completed responses
chrome.webRequest.onCompleted.addListener(
  async (details) => {
    // Handle every response, including successful 200 responses
    const isSuccess = details.statusCode >= 200 && details.statusCode < 300;
    console.log(`[ErrorCapture] Captured API response:`, {
      status: details.statusCode,
      url: details.url,
      success: isSuccess
    });
    await handleRequestComplete(details, false, isSuccess);
  },
  { urls: SUPABASE_PATTERNS },
  ["responseHeaders"]
);

// Listen for request errors
chrome.webRequest.onErrorOccurred.addListener(
  async (details) => {
    console.log(`[ErrorCapture] Captured request error:`, {
      error: details.error,
      url: details.url
    });
    await handleRequestComplete(details, true, false);
  },
  { urls: SUPABASE_PATTERNS }
);

// Format the request body
function formatRequestBody(requestBody) {
  if (!requestBody) return null;

  try {
    if (requestBody.formData) {
      const formData = {};
      for (const [key, values] of Object.entries(requestBody.formData)) {
        formData[key] = values.length === 1 ? values[0] : values;
      }
      return formData;
    } else if (requestBody.raw) {
      const decoder = new TextDecoder('utf-8');
      const text = decoder.decode(new Uint8Array(requestBody.raw[0].bytes));
      try {
        return JSON.parse(text);
      } catch {
        return text.length <= 1000 ? text : `[Body size: ${text.length} chars]`;
      }
    }
  } catch (e) {
    return '[Unable to parse body]';
  }
  return null;
}

// Handle a completed request
async function handleRequestComplete(details, isError, isSuccess = false) {
  if (!requestMap.has(details.requestId)) return;

  const request = requestMap.get(details.requestId);
  const duration = Date.now() - request.startTime;
  const apiInfo = extractApiInfo(details.url);

  // Build the log entry
  const logEntry = {
    type: isError ? 'supabase.api.error' : (isSuccess ? 'supabase.api.success' : 'supabase.api.non200'),
    timestamp: request.timestamp,
    request: {
      projectId: apiInfo.projectId,
      apiType: apiInfo.apiType,
      apiPath: apiInfo.apiPath,
      query: apiInfo.query,
      url: request.url,
      method: request.method,
      headers: request.headers || {},
      body: request.requestBody ? formatRequestBody(request.requestBody) : null,
      initiator: request.initiator
    },
    response: {
      status: details.statusCode,
      statusText: details.statusLine,
      headers: request.responseHeaders || {},
      duration: duration
    },
    success: isSuccess && !isError
  };

  // Attach the error details when the request failed
  if (isError) {
    logEntry.error = {
      message: details.error,
      name: 'NetworkError'
    };
  } else if (!isSuccess) {
    logEntry.errorMessage = `HTTP ${details.statusCode}`;
  }

  console.log(`[ErrorCapture] Recorded API log:`, logEntry);

  // Send the log entry to the matching tab
  if (request.tabId > 0) {
    try {
      await chrome.tabs.sendMessage(request.tabId, {
        action: isSuccess ? 'logNetworkSuccess' : 'logNetworkError',
        data: logEntry
      });
    } catch (error) {
      console.log('Failed to send message to tab:', error);
    }
  }

  // Clean up the stored request information
  requestMap.delete(details.requestId);
}

// Inject the script when a navigation commits
chrome.webNavigation.onCommitted.addListener(async (details) => {
  if (details.frameId === 0) {
    try {
      await chrome.scripting.executeScript({
        target: { tabId: details.tabId },
        files: ['content.js'],
        injectImmediately: true,
        world: "MAIN"
      });
    } catch (err) {
      console.error("Early script injection failed:", err);
    }
  }
});

// Register the regular content script as a fallback
chrome.runtime.onInstalled.addListener(async () => {
  await chrome.scripting.registerContentScripts([{
    id: "error-logger",
    matches: ["<all_urls>"],
    js: ["content.js"],
    runAt: "document_start",
    world: "MAIN",
    allFrames: true
  }]);
});
