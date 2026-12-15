(function () {
    if (typeof window === 'undefined') return;
    if (window.DUNES_CATALOG_API_BASE_URL) return;

    const host = String((window.location && window.location.hostname) || '').toLowerCase();
    const isLocal = host === '127.0.0.1' || host === 'localhost';

    window.DUNES_CATALOG_API_BASE_URL = isLocal
        ? 'http://127.0.0.1:8000/api/v1/catalog'
        : 'https://dunesparfums.duckdns.org/api/v1/catalog';
})();
