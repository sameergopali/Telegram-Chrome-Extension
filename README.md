# Telegram Disappearing Images Extension

A Chrome extension that enables sending disappearing images on Telegram Web by intercepting and patching Telegram's Web Workers to add TTL (Time To Live) support to photos.

---

## 🎯 Overview

Telegram's official web client doesn't support sending disappearing photos (self-destructing images). This extension patches Telegram's Web Workers at runtime to add the `ttlSeconds` parameter to photo uploads, enabling this feature.



## 🏗️ Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                    Telegram Web Page                        │
│  ┌──────────────────────────────────────────────────────┐  │
│  │              injected.js (Content Script)            │  │
│  │                                                       │  │
│  │  1. Hooks Worker constructor                         │  │
│  │  2. Intercepts worker creation                       │  │
│  │  3. Fetches & patches worker code                    │  │
│  │  4. Creates SandboxedWorker                          │  │
│  └──────────────────┬───────────────────────────────────┘  │
│                     │                                       │
│                     ▼                                       │
│  ┌──────────────────────────────────────────────────────┐  │
│  │           Sandboxed Iframe (sandbox.html)            │  │
│  │  ┌────────────────────────────────────────────────┐  │  │
│  │  │            sandbox.js                          │  │  │
│  │  │                                                 │  │  │
│  │  │  1. Receives patched worker code               │  │  │
│  │  │  2. Creates real Web Worker                    │  │  │
│  │  │  3. Handles message routing                    │  │  │
│  │  │  4. Regenerates blob URLs                      │  │  │
│  │  └────────────────────────────────────────────────┘  │  │
│  │                     │                                 │  │
│  │                     ▼                                 │  │
│  │  ┌────────────────────────────────────────────────┐  │  │
│  │  │      Real Web Worker (Patched Telegram Code)  │  │  │
│  │  │                                                 │  │  │
│  │  │  - Telegram's API logic                        │  │  │
│  │  │  - Modified to support ttlSeconds              │  │  │
│  │  └────────────────────────────────────────────────┘  │  │
│  └──────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────┘
```

---

For patching the worker code, the extension intercepts the worker constructor and patches the code at runtime. To load the worker code, the extension uses a sandboxed iframe which allows to set our own Content Security Policy. The patched code is then sent to the sandboxed iframe, where it is executed in a sandboxed environment.


---




## 🔍 Implementation Details

### Code Patching Strategy

The extension patches Telegram's worker code by:

1. **Finding the ttlSeconds variable:**
   ```javascript
   // Telegram's code for documents (has ttlSeconds)
   .InputMediaUploadedDocument({ ttlSeconds: f, ... })
   
   // Extract variable 'f'
   const match = sourceCode.match(/ttlSeconds\s*:\s*([a-zA-Z_$][\w$]*)/);
   const ttlVar = match[1]; // 'f'
   ```

2. **Applying the patch:**
   ```javascript
   // Telegram's code for photos (missing ttlSeconds)
   .InputMediaUploadedPhoto({ file: x, ... })
   
   // Patched to include ttlSeconds
   .InputMediaUploadedPhoto({ ttlSeconds: f, file: x, ... })
   ```

### Crypto Polyfill

The sandbox doesn't have access to `crypto.subtle`, so we polyfill SHA-1 and SHA-256:

```javascript
self.crypto.subtle = {
    digest: async function(algo, data) {
        if (algo === 'SHA-1') return sha1(data);
        if (algo === 'SHA-256') return sha256(data);
    }
};
```

This is needed because Telegram's worker uses crypto for file hashing.

### Import Scripts Shim

Workers in the sandbox have `origin = "null"`, which breaks relative imports:

```javascript
self.importScripts = function(...urls) {
    const fixedUrls = urls.map(url => {
        // Fix "null/chunk.js" → "https://web.telegram.org/chunk.js"
        if (url.startsWith('null/')) {
            return BASE_URL + url.substring(5);
        }
        return url;
    });
    return originalImport.apply(self, fixedUrls);
};

---


### Testing

```javascript
// Test with a simple blob
const blob = new Blob(['test'], { type: 'text/plain' });
await window.takehome(blob, 5);
```

---




