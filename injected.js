(function () {
    'use strict';



    console.log("%c[TG-Hook] Worker Modifier Loaded", "color: #00ff00; font-weight: bold;");


    (function hookWorkers() {
        try {
            const OriginalWorker = window.Worker;
            const workers = [];
            window.__tgWorkers = workers;

            window.Worker = function (scriptURL, options) {
                const workerName = scriptURL ? scriptURL.toString().split('/').pop() : "Unknown";

                const scriptString = (scriptURL instanceof URL) ? scriptURL.href : scriptURL.toString();
                let finalURL = scriptString;
                if (workerName.includes('2026')) {
                    console.log(`%c[TG-Hook] Intercepting: ${scriptURL}`, "color: yellow");

                    const xhr = new XMLHttpRequest();
                    xhr.open('GET', scriptString, false); // false = Synchronous
                    xhr.send();
                    if (xhr.status === 200) {
                        let sourceCode = xhr.responseText;
                        sourceCode = sourceCode.replace(
                            /(\.InputMediaUploadedPhoto\s*\(\s*\{)/g,
                            '$1ttlSeconds:3,'
                        );

                        // 1. Calculate the base path of the original script
                        // e.g., "https://web.telegram.org/k/"
                        const baseURL = scriptString.substring(0, scriptString.lastIndexOf('/') + 1);

                        // 2. Inject a shim to fix 'importScripts'
                        // This intercepts calls like importScripts('./7784.js') and converts them 
                        // to importScripts('https://web.telegram.org/k/7784.js')
                        const injection = `
                            (function() {
                            console.log("%%%% I AM INSIDE THE WORKER CONTEXT %%%%");
                            
                            const base = "${baseURL}";
                            const appOrigin = "${window.location.origin}";
                            const originalImportScripts = self.importScripts;

                            self.importScripts = function(...urls) {
                                const newUrls = urls.map(url => {
                                    // Case A: Relative URL (e.g. "./chunk.js") -> Prepend Base
                                    if (!url.match(/^https?:|^blob:/)) {
                                        return base + url;
                                    }
                                    
                                    // Case B: Incorrect Absolute URL (The Fix for your error)
                                    // If Webpack requests "https://web.telegram.org/8287.js" (Root)
                                    // but the real file is at "https://web.telegram.org/k/8287.js" (Base),
                                    // we rewrite it.
                                    if (url.startsWith(appOrigin) && !url.startsWith(base)) {
                                        const filename = url.substring(url.lastIndexOf('/') + 1);
                                        console.log("[TG-Hook] 🔧 Redirecting root request to base:", filename);
                                        return base + filename;
                                    }

                                    return url;
                                });
                                
                                return originalImportScripts.apply(self, newUrls);
                            };
                            })();
                        `;

                        sourceCode = injection + sourceCode;
                        const blob = new Blob([sourceCode], { type: 'application/javascript' });
                        finalURL = URL.createObjectURL(blob);

                    }
                }
                console.log(`%c[TG-Hook] 👷 New Worker Created: ${workerName} -> ${finalURL}`, "color: cyan; font-weight: bold;");
                const w = new OriginalWorker(finalURL, options);
                window.__tgWorkers.push(w);
                const originalPostMessage = w.postMessage;
                w.postMessage = function (message, transfer) {
                    if (message) {
                        console.groupCollapsed(`%c➡️ Main -> Worker (${workerName})`, "color: cyan");
                        console.log("Message:", message);
                        console.trace();
                        console.groupEnd();
                    }
                    return originalPostMessage.apply(this, arguments);
                };


                w.addEventListener('message', function (e) {
                    if (e.data) {
                        console.groupCollapsed(`%c⬅️ Worker -> Main (${workerName})`, "color: orange");
                        console.log("Payload:", e.data);
                        console.groupEnd();
                    }
                });
                return w;
            };
            console.log("[TG Stealth] Worker hook installed");
        } catch (err) {
            console.log("[TG Stealth] Worker hook failed:", err);
        }
    })();


    function checkFilter(data) {
        if (!data || typeof data !== 'object') return false;

        // Case A: Structure is { payloads: [ ... ] }
        if (Array.isArray(data.payloads)) {
            return data.payloads.some(item =>
                item.name && typeof item.name === 'string' && item.name.startsWith('sendMessage')
            );
        }

        // Case B: Structure is directly { name: "sendMessage", ... } (rare but possible)
        if (data.name && typeof data.name === 'string' && data.name.startsWith('send')) {
            return true;
        }

        return false;
    }

    /**
     * Helper to get the method name for the console label
     */
    function extractMethodName(data) {
        if (Array.isArray(data.payloads)) {
            const match = data.payloads.find(item => item.name && item.name.startsWith('send'));
            return match ? match.name : "Unknown Send Method";
        }
        return data.name || "Unknown";
    }

})();
