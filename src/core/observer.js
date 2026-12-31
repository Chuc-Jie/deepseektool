    function observeDOM(signal) {
        const observer = new MutationObserver(records => {
            const added = [];
            for (const record of records) {
                if (record.type !== 'childList') continue;
                for (const node of record.addedNodes) {
                    if (node.nodeType === Node.ELEMENT_NODE && node.isConnected) added.push(node);
                }
            }
            runtime.dispatch('onMutation', { records, added });
        });
        observer.observe(document.body, { childList: true, subtree: true, characterData: true });
        signal.addEventListener('abort', () => observer.disconnect(), { once: true });
    }
