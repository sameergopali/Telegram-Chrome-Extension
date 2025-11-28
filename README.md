

## 🔧 How It Works


#### 1. **Worker Interception**
- Hooks the native `Worker` constructor
- Fetches and analyzes worker scripts before they execute
- Identifies workers containing `InputMediaUploadedPhoto` functionality
- Dynamically patches the code to add TTL support

#### 2. **CSP Bypass**
The extension bypasses Telegram's Content Security Policy (CSP) using a page override in the debugger:
- Modified CSP headers to allow `blob:` in `script-src`
- Enables execution of dynamically modified worker scripts via blob URLs

To fully enable the extension's functionality:

1. Open Chrome DevTools on Telegram Web
2. Go to **Sources** → **Page** → **Overrides**
3. Enable local overrides
4. Modify the CSP header to include `blob:` in `script-src`:
   ```
   script-src 'self' blob: 'unsafe-inline' 'unsafe-eval';
   ```

## 📖 Usage

### Basic API

Once installed and Telegram Web is loaded, the extension exposes a global `window.takehome()` function:

```javascript
// Send a blob with default 5-second TTL
await window.takehome(myBlob);

// Send with custom TTL
await window.takehome(myBlob, 10); // 10 seconds
```

