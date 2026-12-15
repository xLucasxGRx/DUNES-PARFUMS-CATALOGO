const CONFIG = {
  // Fuente única oficial de datos comerciales: DUNES CONTROL API v1
  DUNES_CATALOG_API_BASE_URL: (() => {
    const base = (typeof window !== 'undefined' && window.DUNES_CATALOG_API_BASE_URL)
      ? String(window.DUNES_CATALOG_API_BASE_URL).trim()
      : 'https://dunesparfums.duckdns.org/api/v1/catalog';
    return base.replace(/\/+$/, '');
  })(),
  API_SOURCE: 'dunes-control-api',
  ALLOW_LEGACY_FALLBACK: false,
};

const CONFIG_CUPONES = {
  timeoutMs: 8000,
  source: 'dunes-control-api'
};

const CONFIG_ANUNCIOS = {
  timeoutMs: 8000,
  rotationIntervalMs: 4000,
  source: 'dunes-control-api'
};

const CONFIG_PREVENTA = {
  respaldoJsonUrl: null,
  permitirFallback: false,
  timeoutMs: 8000,
  source: 'dunes-control-api'
};

if (typeof window !== 'undefined') {
  window.CONFIG = CONFIG;
  window.CONFIG_CUPONES = CONFIG_CUPONES;
  window.CONFIG_ANUNCIOS = CONFIG_ANUNCIOS;
  window.CONFIG_PREVENTA = CONFIG_PREVENTA;
}
