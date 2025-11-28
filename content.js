// Content script - injects the CSP stripper into the page context
(function () {
    'use strict';




    console.log('[TG-Extension] Content script loaded');

    // Inject the script into the page context
    const script = document.createElement('script');
    script.src = chrome.runtime.getURL('injected.js');
    script.onload = function () {
        console.log('[TG-Extension] Injected script loaded successfully');
        this.remove();
    };

    //Inject before any other scripts run

    (document.head || document.documentElement).appendChild(script);

})();
