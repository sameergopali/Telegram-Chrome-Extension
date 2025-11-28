(function () {
    'use strict';



    console.log("%c[TG-Hook] Worker Modifier Loaded", "color: #00ff00; font-weight: bold;");


    (function hookWorkers() {
        try {
            const OriginalWorker = window.Worker;


            window.Worker = function (scriptURL, options) {
                const workerName = scriptURL ? scriptURL.toString().split('/').pop() : "Unknown";

                const scriptString = (scriptURL instanceof URL) ? scriptURL.href : scriptURL.toString();
                let finalURL = scriptString;
                let isModifiedWorker = false; // Track if THIS worker was modified

                // Fetch the script content first to check if it contains the required function
                const xhr = new XMLHttpRequest();
                xhr.open('GET', scriptString, false); // false = Synchronous
                xhr.send();

                if (xhr.status === 200) {
                    let sourceCode = xhr.responseText;

                    // Check if the script contains the function we want to modify
                    const containsTargetFunction = /\.InputMediaUploadedPhoto\s*\(\s*\{/.test(sourceCode);

                    if (containsTargetFunction) {
                        console.log(`%c[TG-Hook] Intercepting: ${scriptURL} (contains InputMediaUploadedPhoto)`, "color: yellow");


                        const extractVarRegex = /\.InputMediaUploadedDocument\s*\(\s*\{[^}]*?ttlSeconds\s*:\s*([a-zA-Z_$][\w$]*)/;
                        const match = sourceCode.match(extractVarRegex);

                        if (match && match[1]) {
                            const ttlVar = match[1]; // This captures 'f' (or whatever variable is used)
                            console.log("Found ttlSeconds variable:", ttlVar);

                            // 2. Apply the fix to InputMediaUploadedPhoto using the found variable
                            sourceCode = sourceCode.replace(
                                /(\.InputMediaUploadedPhoto\s*\(\s*\{)/g,
                                `$1ttlSeconds:${ttlVar},`
                            );
                        } else {
                            console.error("Could not find the variable for ttlSeconds inside InputMediaUploadedDocument.");
                        }


                        // 1. Calculate the base path of the original script
                        const baseURL = scriptString.substring(0, scriptString.lastIndexOf('/') + 1);

                        // 2. Inject a shim to fix 'importScripts'
                        // This intercepts calls like importScripts('./7784.js') and converts them 
                        const injection = `
                            (function() {
                            console.log("%%%% I AM INSIDE THE WORKER CONTEXT %%%%");

                            const base = "${baseURL}";
                            const appOrigin = "${window.location.origin}";
                            const originalImportScripts = self.importScripts;
                            console.log("Original ImportScripts:", originalImportScripts);

                            self.importScripts = function(...urls) {
                                const newUrls = urls.map(url => {
                                    // Case A: Relative URL (e.g. "./chunk.js") -> Prepend Base
                                    if (!url.match(/^https?:|^blob:/)) {
                                        return base + url;
                                    }

                                    // Case B: Incorrect Absolute URL (The Fix for your error)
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
                        console.log("[TG-Hook] 🔧 Modified worker URL:", finalURL);
                        isModifiedWorker = true; // Mark this worker as modified
                    }
                }



                console.log(`%c[TG-Hook] 👷 New Worker Created: ${workerName} -> ${finalURL}`, "color: cyan; font-weight: bold;");
                const w = new OriginalWorker(finalURL, options);

                // Save the modified worker as the API worker
                if (isModifiedWorker) {
                    console.log(`%c[TG-Hook] ✅ API Worker saved: ${workerName}`, "color: lime; font-weight: bold;");
                    window.__apiworker = w;
                }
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

                return w;
            };
            console.log("[TG Stealth] Worker hook installed");
        } catch (err) {
            console.log("[TG Stealth] Worker hook failed:", err);
        }
    })();


    window.takehome = async function (blob, ttlSeconds = 5) {
        let chatId = window.location.hash.replace('#', '');

        // Extract blob properties
        const mimeType = blob.type;
        const size = blob.size;
        const blobUrl = URL.createObjectURL(blob);

        // Generate filename from blob type
        const extension = mimeType.split('/')[1];
        const filename = `image_${Date.now()}.${extension}`;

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
                                "uniqueId": `${Date.now()}-${Math.random()}`,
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
