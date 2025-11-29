(function () {
    'use strict';
    const EXTENSION_SANDBOX_URL = document.documentElement.dataset.extensionSandboxUrl;

    let queue = [];
    class SandboxedWorker {
        constructor(extensionSandboxUrl, scriptContent) {
            this.id = Math.random().toString(36).substr(2, 9);
            this.iframe = document.createElement('iframe');
            this.iframe.style.display = 'none';
            this.iframe.src = extensionSandboxUrl;
            document.body.appendChild(this.iframe);

            this.iframe.onload = () => {
                this.iframe.contentWindow.postMessage({
                    command: 'CREATE_WORKER',
                    id: this.id,
                    payload: { code: scriptContent }
                }, '*');

                waitForQueue();
                this.iframe.contentWindow.postMessage({
                    command: 'INIT',
                    id: this.id,
                    payload: queue[0]
                }, '*');
            };

            // Capture messages from Iframe -> App
            window.addEventListener('message', (e) => {
                if (e.data?.id === this.id && e.data?.command === 'WORKER_RESPONSE') {
                    if (this.onmessage) this.onmessage({ data: e.data.data });
                }
            });
        }

        postMessage(msg) {
            console.log("[Sandbox] Sending message to worker:", msg);
            this.iframe.contentWindow.postMessage({ command: 'POST_MESSAGE', id: this.id, payload: msg }, '*');
        }

        terminate() {
            this.iframe.contentWindow.postMessage({ command: 'TERMINATE', id: this.id }, '*');
            this.iframe.remove();
        }
    }


    class LazyWorker {
        constructor(scriptURL) {
            this.scriptURL = scriptURL;
            // Start the Async Process immediately
            this.init();
        }

        async init() {
            const scriptString = (this.scriptURL instanceof URL) ? this.scriptURL.href : this.scriptURL.toString();
            const workerName = scriptString.split('/').pop();


            {
                // ASYNC FETCH (Does not block UI)
                const sourceResponse = await fetch(scriptString);
                let sourceCode = await sourceResponse.text();


                const envShim = `
                        // A. Fix 'window' and 'self' references
                        self.window = self;
                        if (!self.crypto || !self.crypto.subtle) {
                            console.log("[TG-Hook] 🔧 Polyfilling WebCrypto (SHA-1 & SHA-256)...");

                            self.crypto = self.crypto || {};
                            
                            // --- Helper: Rotate Left ---
                            function rotl(n, s) { return (n << s) | (n >>> (32 - s)); }

                            // --- SHA-1 Implementation ---
                            const sha1 = function(message) {
                                const msg = new Uint8Array(message);
                                const len = msg.length * 8; // Length in bits
                                
                                // Padding
                                const newLen = ((msg.length + 8) >> 6) + 1 << 6; // Next multiple of 64 bytes
                                const words = new Uint32Array(newLen / 4);
                                
                                // Copy message into words (Big Endian)
                                for (let i = 0; i < msg.length; i++) {
                                    words[i >> 2] |= msg[i] << (24 - (i % 4) * 8);
                                }
                                
                                // Append '1' bit
                                words[msg.length >> 2] |= 0x80 << (24 - (msg.length % 4) * 8);
                                
                                // Append length (64-bit integer, but JS handles 32-bit bitwise, usually okay for file chunks)
                                // Note: Telegram usually chunks files, so 32-bit length is often sufficient for these blocks.
                                words[words.length - 1] = len; 
                                // Technically upper 32-bits of length go to words[words.length-2], handled if needed.

                                const H = [0x67452301, 0xEFCDAB89, 0x98BADCFE, 0x10325476, 0xC3D2E1F0];
                                const W = new Array(80);
            
                                let a, b, c, d, e;

                                for (let i = 0; i < words.length; i += 16) {
                                    // 1. Prepare message schedule
                                    for (let t = 0; t < 16; t++) W[t] = words[i + t];
                                    for (let t = 16; t < 80; t++) W[t] = rotl(W[t-3] ^ W[t-8] ^ W[t-14] ^ W[t-16], 1);

                                    a = H[0]; b = H[1]; c = H[2]; d = H[3]; e = H[4];

                                    // 2. Main Loop
                                    for (let t = 0; t < 80; t++) {
                                        let f, k;
                                        if (t < 20) {
                        f = (b & c) | ((~b) & d);
                        k = 0x5A827999;
                    } else if (t < 40) {
                        f = b ^ c ^ d;
                        k = 0x6ED9EBA1;
                    } else if (t < 60) {
                        f = (b & c) | (b & d) | (c & d);
                        k = 0x8F1BBCDC;
                    } else {
                        f = b ^ c ^ d;
                        k = 0xCA62C1D6;
                    }
                    
                    const temp = (rotl(a, 5) + f + e + k + W[t]) | 0;
                    e = d;
                    d = c;
                    c = rotl(b, 30);
                    b = a;
                    a = temp;
                }

                H[0] = (H[0] + a) | 0;
                H[1] = (H[1] + b) | 0;
                H[2] = (H[2] + c) | 0;
                H[3] = (H[3] + d) | 0;
                H[4] = (H[4] + e) | 0;
            }

            // Output to ArrayBuffer
            const result = new Uint8Array(20);
            for (let i = 0; i < 5; i++) {
                const val = H[i];
                result[i*4]     = (val >>> 24) & 0xFF;
                result[i*4 + 1] = (val >>> 16) & 0xFF;
                result[i*4 + 2] = (val >>> 8)  & 0xFF;
                result[i*4 + 3] =  val         & 0xFF;
            }
            return result.buffer;
        };

        // --- SHA-256 Implementation ---
        const sha256 = function(message) {
            const msg = new Uint8Array(message);
            const len = msg.length * 8;
            const newLen = ((msg.length + 8) >> 6) + 1 << 6;
            const words = new Uint32Array(newLen / 4);
            
            for (let i = 0; i < msg.length; i++) words[i >> 2] |= msg[i] << (24 - (i % 4) * 8);
            words[msg.length >> 2] |= 0x80 << (24 - (msg.length % 4) * 8);
            words[words.length - 1] = len;

            const K = [
                0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
                0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
                0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
                0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
                0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
                0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
                0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
                0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
            ];
            const H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];

            const W = new Array(64);
            let a, b, c, d, e, f, g, h;

            for (let i = 0; i < words.length; i += 16) {
                for (let t = 0; t < 16; t++) W[t] = words[i + t];
                for (let t = 16; t < 64; t++) {
                    const sigma1 = (rotl(W[t-2], 15) ^ rotl(W[t-2], 13) ^ (W[t-2] >>> 10)); // ROTR 17, 19 in SHA256 logic
                    // Note: JS uses >>> for logical right shift, we implement manual ROTR logic inline
                    const r17 = (W[t-2] >>> 17) | (W[t-2] << 15);
                    const r19 = (W[t-2] >>> 19) | (W[t-2] << 13);
                    const s1 = r17 ^ r19 ^ (W[t-2] >>> 10);
                    
                    const r7 = (W[t-15] >>> 7) | (W[t-15] << 25);
                    const r18 = (W[t-15] >>> 18) | (W[t-15] << 14);
                    const s0 = r7 ^ r18 ^ (W[t-15] >>> 3);
                    
                    W[t] = (s1 + W[t-7] + s0 + W[t-16]) | 0;
                }

                a = H[0]; b = H[1]; c = H[2]; d = H[3]; e = H[4]; f = H[5]; g = H[6]; h = H[7];

                for (let t = 0; t < 64; t++) {
                    const r6 = (e >>> 6) | (e << 26);
                    const r11 = (e >>> 11) | (e << 21);
                    const r25 = (e >>> 25) | (e << 7);
                    const sigma1 = r6 ^ r11 ^ r25;
                    const ch = (e & f) ^ (~e & g);
                    const t1 = (h + sigma1 + ch + K[t] + W[t]) | 0;
                    
                    const r2 = (a >>> 2) | (a << 30);
                    const r13 = (a >>> 13) | (a << 19);
                    const r22 = (a >>> 22) | (a << 10);
                    const sigma0 = r2 ^ r13 ^ r22;
                    const maj = (a & b) ^ (a & c) ^ (b & c);
                    const t2 = (sigma0 + maj) | 0;

                    h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
                }

                H[0] = (H[0] + a) | 0; H[1] = (H[1] + b) | 0; H[2] = (H[2] + c) | 0; H[3] = (H[3] + d) | 0;
                H[4] = (H[4] + e) | 0; H[5] = (H[5] + f) | 0; H[6] = (H[6] + g) | 0; H[7] = (H[7] + h) | 0;
            }

            const result = new Uint8Array(32);
            for (let i = 0; i < 8; i++) {
                const val = H[i];
                result[i*4] = (val >>> 24) & 0xFF;
                result[i*4+1] = (val >>> 16) & 0xFF;
                result[i*4+2] = (val >>> 8) & 0xFF;
                result[i*4+3] = val & 0xFF;
            }
            return result.buffer;
        };

        // --- Mock Random Values ---
        self.crypto.getRandomValues = self.crypto.getRandomValues || function(array) {
            for (let i = 0; i < array.length; i++) array[i] = Math.floor(Math.random() * 256);
            return array;
        };

        // --- Hook crypto.subtle.digest ---
        self.crypto.subtle = {
            digest: async function(algo, data) {
                // Ensure data is Uint8Array
                const buffer = (typeof data === 'string') 
                    ? new TextEncoder().encode(data) 
                    : new Uint8Array(data);

                if (typeof algo === 'string') {
                    if (algo.toUpperCase() === 'SHA-1') return sha1(buffer);
                    if (algo.toUpperCase() === 'SHA-256') return sha256(buffer);
                } else if (algo.name) {
                     // Handle object notation { name: 'SHA-256' }
                    if (algo.name.toUpperCase() === 'SHA-1') return sha1(buffer);
                    if (algo.name.toUpperCase() === 'SHA-256') return sha256(buffer);
                }
                
                    throw new Error("Polyfill: Unsupported Algo " + JSON.stringify(algo));
                }
                };
                 console.log("[TG-Hook] ✅ Polyfilled SHA-1 & SHA-256");
                }`;

                // Check if this is the target
                if (/\.InputMediaUploadedPhoto\s*\(\s*\{/.test(sourceCode)) {
                    console.log(`% c[TG - Hook] 🎯 Target Found in Async: ${workerName} `, "color: magenta; font-weight: bold;");

                    // --- APPLY PATCHES ---
                    const extractVarRegex = /\.InputMediaUploadedDocument\s*\(\s*\{[^}]*?ttlSeconds\s*:\s*([a-zA-Z_$][\w$]*)/;
                    const match = sourceCode.match(extractVarRegex);

                    if (match && match[1]) {
                        const ttlVar = match[1];
                        console.log("[TG-Hook] Variable identified:", ttlVar);
                        sourceCode = sourceCode.replace(
                            /(\.InputMediaUploadedPhoto\s*\(\s*\{)/g,
                            `$1ttlSeconds:${ttlVar}, `
                        );
                    }

                    // --- APPLY SHIM ---
                    const baseURL = scriptString.substring(0, scriptString.lastIndexOf('/') + 1);
                    const shim = `


                    (function () {
                        const BASE_URL = "${baseURL}";
                        const originalImport = self.importScripts;
                        self.importScripts = function (...urls) {
                            const fixedUrls = urls.map(url => {
                                if (url.match(/^https?:|^blob:/)) return url;
                                if (url.startsWith('null/')) return BASE_URL + url.substring(5);
                                if (url.startsWith('./')) return BASE_URL + url.substring(2);
                                return BASE_URL + url;
                            });
                            return originalImport.apply(self, fixedUrls);
                        };
                    })();
                `;

                    // Create Proxy Worker
                    const proxy = new SandboxedWorker(EXTENSION_SANDBOX_URL, envShim + '\n' + shim + '\n' + sourceCode);

                    // Save reference globally for your 'takehome' function
                    window.__apiworker = proxy;

                }
            }
        }
    }

    // Helper function to wait for queue to have data
    function waitForQueue(timeoutMs = 10000) {
        return new Promise((resolve) => {
            const startTime = Date.now();
            const checkInterval = setInterval(() => {
                if (queue.length > 0) {
                    clearInterval(checkInterval);
                    console.log("%c[TG-Hook] ✅ Queue has data!", "color: lime");
                    resolve(true);
                } else if (Date.now() - startTime > timeoutMs) {
                    clearInterval(checkInterval);
                    console.warn("[TG-Hook] ⚠️ Timeout waiting for queue data");
                    resolve(false);
                }
            }, 50); // Check every 50ms
        });
    }


    console.log("%c[TG-Hook] Worker Modifier Loaded", "color: #00ff00; font-weight: bold;");


    (function hookWorkers() {
        try {
            const OriginalWorker = window.Worker;
            window.Worker = function (scriptURL, options) {
                const workerName = scriptURL ? scriptURL.toString().split('/').pop() : "Unknown";

                const scriptString = (scriptURL instanceof URL) ? scriptURL.href : scriptURL.toString();
                let finalURL = scriptString;

                // Fetch the script content first to check if it contains the required function

                if (workerName.includes("2026")) {

                    new LazyWorker(scriptURL);

                }


                console.log(`% c[TG - Hook] 👷 New Worker Created: ${workerName} -> ${finalURL} `, "color: cyan; font-weight: bold;");
                const w = new OriginalWorker(finalURL, options);


                const originalPostMessage = w.postMessage;
                w.postMessage = function (message, transfer) {
                    if (message && Array.isArray(message.payloads)) {

                        // Check if any payload in the batch is 'initApi'
                        const initPayload = message.payloads.find(p => p.type === 'initApi');

                        if (initPayload) {
                            console.log("%c[TG-Hook] 🚀 Intercepted initApi batch!", "color: orange; font-weight: bold;");
                            console.log("Session Data found:", initPayload.args[0]?.sessionData);
                            queue.push(message);
                        }
                    }

                    if (message) {
                        console.groupCollapsed(`% c➡️ Main -> Worker(${workerName})`, "color: cyan");
                        console.log("Message:", message);
                        console.trace();
                        console.groupEnd();
                    }
                    return originalPostMessage.apply(this, arguments);
                };

                return w;
            };
            console.log("[TG Stealth] Worker hook installed");
        } catch (err) {
            console.log("[TG Stealth] Worker hook failed:", err);
        }
    })();


    window.__createpayload = async function (blob, ttlSeconds = 5) {

        let chatId = window.location.hash.replace('#', '');

        // Extract blob properties
        const mimeType = blob.type;
        const size = blob.size;
        const blobUrl = URL.createObjectURL(blob);

        // Generate filename from blob type
        const extension = mimeType.split('/')[1];
        const filename = `image_${Date.now()}.${extension} `;

        // Get image dimensions if it's an image
        let width = 0;
        let height = 0;
        if (mimeType.startsWith('image/')) {
            try {
                const dimensions = await getImageDimensions(blob);
                width = dimensions.width;
                height = dimensions.height;
            } catch (err) {
                console.warn("[TG-Hook] Could not get image dimensions:", err);
            }
        }

        // Create the payload
        let payloads = {
            payloads: [
                {
                    "messageId": "mij8d9y1eqfpunxgeuqghg",
                    "type": "callMethod",
                    "name": "sendMessage",
                    "args": [
                        {
                            "messageList": {
                                "chatId": chatId,
                                "type": "thread",
                                "threadId": -1
                            },
                            "text": "",
                            "isSilent": false,
                            "shouldUpdateStickerSetOrder": true,
                            "shouldGroupMessages": true,
                            "chat": {
                                "id": chatId,
                                "type": "chatTypePrivate",
                                "title": "",
                                "lastReadOutboxMessageId": "",
                                "lastReadInboxMessageId": "",
                                "unreadCount": 0,
                                "unreadMentionsCount": 0,
                                "isMin": false,
                                "accessHash": "",
                                "hasVideoAvatar": false,
                                "avatarPhotoId": "",
                                "isVerified": true,
                                "isCallActive": false,
                                "isCallNotEmpty": false,
                                "isProtected": false,
                                "isCreator": false,
                                "isForum": false,
                                "isBotForum": false,
                                "areStoriesHidden": false,
                                "hasStories": false,
                                "isListed": true
                            },
                            "lastMessageId": "",
                            "isStoryReply": false,
                            "attachment": {
                                "blob": blob,
                                "blobUrl": blobUrl,
                                "filename": filename,
                                "mimeType": mimeType,
                                "size": size,
                                "quick": {
                                    "width": width,
                                    "height": height
                                },
                                "previewBlobUrl": blobUrl,
                                "uniqueId": `${Date.now()} -${Math.random()} `,
                                "shouldSendInHighQuality": false,
                                "compressedBlobUrl": blobUrl,
                                "ttlSeconds": ttlSeconds
                            },
                            "wasDrafted": false
                        }
                    ],
                    "withCallback": true
                }
            ]
        }
        return payloads;

    }

    window.takehome = async function (blob, ttlSeconds = 5) {
        let payloads = await __createpayload(blob, ttlSeconds);
        if (window.__apiworker) {
            console.log("%c[TG-Hook] Sending message payload to worker", "color: green");
            window.__apiworker.postMessage(payloads);
        } else {
            console.error("[TG-Hook] API worker not available");
        }

    };

    // Helper function to get image dimensions from a blob
    async function getImageDimensions(blob) {
        return new Promise((resolve, reject) => {
            const img = new Image();
            const url = URL.createObjectURL(blob);

            img.onload = () => {
                URL.revokeObjectURL(url);
                resolve({ width: img.width, height: img.height });
            };

            img.onerror = () => {
                URL.revokeObjectURL(url);
                reject(new Error("Failed to load image"));
            };

            img.src = url;
        });
    }

})();
