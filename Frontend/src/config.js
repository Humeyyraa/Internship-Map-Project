import axios from "axios";

// Canlı (production) ortamında Vercel'deki VITE_API_URL ayarı kullanılır.
// Yerelde ayar yoksa eski adres (http://localhost:5165) kullanılır.
export const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5165";

// GeoServer canlıda çalışmadığı için POI WMS katmanı ve Sorgulama gizlenir.
// Yerelde (varsayılan) açık kalır.
export const GEOSERVER_ENABLED = import.meta.env.VITE_GEOSERVER_ENABLED !== "false";

// Backend'e giden her isteğe giriş anahtarını (JWT) otomatik ekler.
// Böylece admin sayfaları da korumalı API'leri kullanabilir.
axios.interceptors.request.use((config) => {
  const token = localStorage.getItem("token");
  if (token && config.url && config.url.startsWith(API_URL)) {
    config.headers = config.headers || {};
    if (!config.headers.Authorization) {
      config.headers.Authorization = `Bearer ${token}`;
    }
  }
  return config;
});
