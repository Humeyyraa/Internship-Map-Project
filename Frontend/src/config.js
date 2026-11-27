// Canlı (production) ortamında Vercel'deki VITE_API_URL ayarı kullanılır.
// Yerelde ayar yoksa eski adres (http://localhost:5165) kullanılır.
export const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5165";

// GeoServer canlıda çalışmadığı için POI WMS katmanı ve Sorgulama gizlenir.
// Yerelde (varsayılan) açık kalır.
export const GEOSERVER_ENABLED = import.meta.env.VITE_GEOSERVER_ENABLED !== "false";
