// ============================================================================
// SANDBOX WORKER MANAGER
// Manages Web Workers in a sandboxed iframe context
// ============================================================================

const workers = new Map();

// ============================================================================
// MESSAGE HANDLERS
// ============================================================================

const messageHandlers = {
    /**
     * Creates a new worker from provided code
     */
    CREATE_WORKER: (id, payload, event) => {
        try {
            const blob = new Blob([payload.code], { type: 'application/javascript' });
            const blobUrl = URL.createObjectURL(blob);
            const worker = new Worker(blobUrl);

            workers.set(id, worker);
            console.log("[Sandbox] ✅ Worker created:", id);

            // Forward messages from Worker → Page
            worker.onmessage = (e) => {
                event.source.postMessage({
                    command: 'WORKER_RESPONSE',
                    id: id,
                    data: e.data
                }, event.origin);
            };

            // Forward errors
            worker.onerror = (e) => {
                console.error("[Sandbox] ❌ Worker error:", e);
            };

        } catch (err) {
            console.error("[Sandbox] Failed to create worker:", err);
        }
    },

    /**
     * Initializes the worker with session data
     */
    INIT: (id, payload) => {
        console.log("[Sandbox] 🚀 Initializing worker:", id);
        const worker = workers.get(id);

        if (worker) {
            // Enable the second payload (if it exists)
            if (payload.payloads && payload.payloads[1]) {
                payload.payloads[1].isEnabled = true;
            }

            worker.postMessage(payload);
            console.log("[Sandbox] ✅ Init message sent");
        } else {
            console.error("[Sandbox] Worker not found:", id);
        }
    },

    /**
     * Sends a message to an existing worker
     */
    POST_MESSAGE: (id, payload) => {
        const worker = workers.get(id);

        if (!worker) {
            console.error("[Sandbox] Worker not found:", id);
            return;
        }

        console.log("[Sandbox] 📤 Sending message to worker:", id);

        // Process payload to fix blob URLs if needed
        const processedPayload = processBlobUrls(payload);

        worker.postMessage(processedPayload);
    },

    /**
     * Terminates a worker
     */
    TERMINATE: (id) => {
        const worker = workers.get(id);

        if (worker) {
            worker.terminate();
            workers.delete(id);
            console.log("[Sandbox] 🛑 Worker terminated:", id);
        } else {
            console.error("[Sandbox] Worker not found:", id);
        }
    }
};

// ============================================================================
// BLOB URL PROCESSING
// ============================================================================

/**
 * Processes payloads to regenerate blob URLs in the sandbox context
 * Telegram blob URLs from the main page are not accessible in the sandbox,
 * so we need to create new URLs from the blob objects
 */
function processBlobUrls(payload) {
    if (!payload.payloads) {
        return payload;
    }

    payload.payloads.forEach(p => {
        // Check if this is a sendMessage with an attachment
        if (p.name === 'sendMessage' && p.args?.[0]?.attachment) {
            const attachment = p.args[0].attachment;

            if (attachment.blob instanceof Blob) {
                console.log("[Sandbox] 🔄 Regenerating blob URL for sandbox context");

                // Create a new URL valid inside this sandbox
                const newUrl = URL.createObjectURL(attachment.blob);

                // Replace all blob URL references
                attachment.blobUrl = newUrl;
                attachment.previewBlobUrl = newUrl;
                attachment.compressedBlobUrl = newUrl;

                console.log("[Sandbox] ✅ New blob URL:", newUrl);
            }
        }
    });

    return payload;
}

// ============================================================================
// MESSAGE LISTENER
// ============================================================================

window.addEventListener('message', async (event) => {
    const { command, id, payload } = event.data;

    if (!command) {
        return;
    }

    // Route to appropriate handler
    const handler = messageHandlers[command];

    if (handler) {
        handler(id, payload, event);
    } else {
        console.warn("[Sandbox] Unknown command:", command);
    }
});

console.log("[Sandbox] 🔧 Sandbox script loaded");
