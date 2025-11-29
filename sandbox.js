const workers = new Map();

window.addEventListener('message', async (event) => {
    const { command, id, payload } = event.data;

    // 1. Create a new Worker from the string code sent by the page
    if (command === 'CREATE_WORKER') {
        try {
            const blob = new Blob([payload.code], { type: 'application/javascript' });
            const blobUrl = URL.createObjectURL(blob);

            const worker = new Worker(blobUrl);
            workers.set(id, worker);

            console.log("[Sandbox] Worker started:", id);

            // Forward messages from Worker -> Page
            worker.onmessage = (e) => {
                event.source.postMessage({
                    command: 'WORKER_RESPONSE',
                    id: id,
                    data: e.data
                }, event.origin);
            };

            // Forward errors
            worker.onerror = (e) => {
                console.error("[Sandbox] Worker Error:", e);
            };

        } catch (err) {
            console.error("[Sandbox] Failed to create worker:", err);
        }
    }
    if (command === 'INIT') {
        console.log("[Sandbox] Received INIT command");
        const worker = workers.get(id);
        payload.payloads[1].isEnabled = true;
        if (worker) {
            console.log("[Sandbox] Sending init message to worker:", id);
            worker.postMessage(payload);
        }
    }

    // 2. Send a message to an existing worker
    if (command === 'POST_MESSAGE') {
        console.log("[Sandbox] Sending message to worker:", payload);
        const worker = workers.get(id);
        if (worker) {
            console.log("[Sandbox] Worker found");
            let finalPayload = payload;

            finalPayload.payloads.forEach(p => {
                // Check if this is the sendMessage method containing an attachment
                if (p.name === 'sendMessage' && p.args[0]) {

                    // Drill down to the attachment

                    if (p.args[0].attachment) {
                        console.log("[Sandbox] 🔄 Regenerating Blob URL for Sandbox Context...");

                        // Create a new URL valid inside THIS sandbox
                        const newUrl = URL.createObjectURL(p.args[0].attachment.blob);

                        // Replace all references to the old main-page URL
                        p.args[0].attachment.blobUrl = newUrl;
                        p.args[0].attachment.previewBlobUrl = newUrl;
                        p.args[0].attachment.compressedBlobUrl = newUrl;

                        console.log("[Sandbox] New URL:", newUrl);
                    }
                }
            });
            console.log("[Sandbox] Sending message to worker:", finalPayload);
            worker.postMessage(finalPayload);
        }




    }
});


