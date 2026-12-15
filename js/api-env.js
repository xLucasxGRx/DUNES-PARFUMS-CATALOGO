(function () {
    if (typeof window === 'undefined') return;
    if (window.DUNES_CATALOG_API_BASE_URL) return;
    const host = (window.location && window.location.hostname) || '';
    if (host === '127.0.0.1' || host === 'localhost') {
        window.DUNES_CATALOG_API_BASE_URL = 'http://127.0.0.1:8000/api/v1/catalog';
    }
})();
