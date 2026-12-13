// Idempotent error capture implementation
(function () {
  // Return immediately when the script is already initialized
  if (window.__error_capture_errors_initialized__) return;
  window.__error_capture_errors_initialized__ = true;

  // Initialize the error storage array
  if (!window.__error_capture_errors__) {
    window.__error_capture_errors__ = [];
  }

  // Initialize the successful API response storage array
  if (!window.__error_capture_api_success__) {
    window.__error_capture_api_success__ = [];
  }

  // Data truncation configuration
  const TRUNCATE_CONFIG = {
    maxStringLength: 1000,
    maxArrayLength: 50,
    maxObjectKeys: 20,
    maxStackLines: 20,
  };

  // Helper function that truncates data
  function truncateData(data, depth = 0) {
    if (depth > 3) return '[Max Depth Exceeded]';

    if (typeof data === 'string') {
      if (data.length > TRUNCATE_CONFIG.maxStringLength) {
        return data.substring(0, TRUNCATE_CONFIG.maxStringLength) + `... [truncated ${data.length - TRUNCATE_CONFIG.maxStringLength} chars]`;
      }
      return data;
    }

    if (Array.isArray(data)) {
      if (data.length > TRUNCATE_CONFIG.maxArrayLength) {
        return data
          .slice(0, TRUNCATE_CONFIG.maxArrayLength)
          .map(item => truncateData(item, depth + 1))
          .concat([`... [truncated ${data.length - TRUNCATE_CONFIG.maxArrayLength} items]`]);
      }
      return data.map(item => truncateData(item, depth + 1));
    }

    if (data && typeof data === 'object') {
      const keys = Object.keys(data);
      if (keys.length > TRUNCATE_CONFIG.maxObjectKeys) {
        const truncatedObj = {};
        keys.slice(0, TRUNCATE_CONFIG.maxObjectKeys).forEach(key => {
          truncatedObj[key] = truncateData(data[key], depth + 1);
        });
        truncatedObj['__truncated'] = `[${keys.length - TRUNCATE_CONFIG.maxObjectKeys} more fields]`;
        return truncatedObj;
      }
      const processedObj = {};
      keys.forEach(key => {
        processedObj[key] = truncateData(data[key], depth + 1);
      });
      return processedObj;
    }

    return data;
  }

  // Truncate an error stack
  function truncateStack(stack) {
    if (!stack) return null;
    const lines = stack.split('\n');
    if (lines.length > TRUNCATE_CONFIG.maxStackLines) {
      return lines
        .slice(0, TRUNCATE_CONFIG.maxStackLines)
        .concat([`... [truncated ${lines.length - TRUNCATE_CONFIG.maxStackLines} stack lines]`])
        .join('\n');
    }
    return stack;
  }

  // Safely record an error
  function safeLogError(error) {
    if (!window.__error_capture_errors__) {
      window.__error_capture_errors__ = [];
    }
    // Cap the array size
    if (window.__error_capture_errors__.length >= 1000) {
      window.__error_capture_errors__.shift(); // Drop the oldest error
    }
    window.__error_capture_errors__.push(truncateData(error));
  }

  // Safely record a successful API response
  function safeLogApiSuccess(apiResponse) {
    if (!window.__error_capture_api_success__) {
      window.__error_capture_api_success__ = [];
    }
    // Cap the array size
    if (window.__error_capture_api_success__.length >= 500) {
      window.__error_capture_api_success__.shift(); // Drop the oldest entry
    }
    window.__error_capture_api_success__.push(truncateData(apiResponse));
  }

  // Preserve the original console methods (if not already saved)
  if (!window.__original_console_error__) {
    window.__original_console_error__ = console.error;
  }

  if (!window.__original_console_log__) {
    window.__original_console_log__ = console.log;
  }

  // Listen for messages coming from injector.js
  window.addEventListener('message', function (event) {
    // Make sure the message source is trusted and the type is expected
    if (event.source === window && event.data) {
      if (event.data.type === 'ERROR_CAPTURE_ERROR_LOG') {
        safeLogError(event.data.data);
      } else if (event.data.type === 'ERROR_CAPTURE_API_SUCCESS_LOG') {
        safeLogApiSuccess(event.data.data);
      }
    }
  });

  // Override console.error
  console.error = function (...args) {
    safeLogError({
      type: 'console.error',
      message: truncateData(args.join(' ')),
      timestamp: new Date().toISOString(),
      stack: truncateStack(new Error().stack)
    });
    window.__original_console_error__.apply(console, args);
  };

  // Override console.log
  console.log = function (...args) {
    safeLogError({
      type: 'console.log',
      message: truncateData(args.join(' ')),
      timestamp: new Date().toISOString()
    });
    window.__original_console_log__.apply(console, args);
  };

  // Capture image loading failures
  document.addEventListener('error', function (event) {
    if (event.target.tagName === 'IMG') {
      safeLogError({
        type: 'image.error',
        message: `Failed to load image: ${event.target.src}`,
        timestamp: new Date().toISOString(),
        stack: truncateStack(new Error().stack),
        element: truncateData({
          tagName: event.target.tagName,
          src: event.target.src,
          id: event.target.id,
          className: event.target.className
        })
      });
    }
  }, true);

  // Capture unhandled errors
  window.addEventListener('error', function (event) {
    safeLogError({
      type: 'uncaught.error',
      message: event.message,
      filename: event.filename,
      lineno: event.lineno,
      colno: event.colno,
      timestamp: new Date().toISOString(),
      stack: truncateStack(event.error ? event.error.stack : null)
    });
    return false;
  }, true);

  // Capture unhandled promise rejections
  window.addEventListener('unhandledrejection', function (event) {
    let message = 'Promise rejection: ';
    if (typeof event.reason === 'object') {
      message += truncateData(event.reason.message || JSON.stringify(event.reason));
    } else {
      message += truncateData(String(event.reason));
    }

    safeLogError({
      type: 'unhandled.promise',
      message: message,
      timestamp: new Date().toISOString(),
      stack: truncateStack(event.reason && event.reason.stack ? event.reason.stack : null)
    });
  });
})();
