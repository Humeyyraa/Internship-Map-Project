import { jwtDecode } from "jwt-decode";
import { useEffect, useRef, useState } from "react";
import axios from "axios";
import * as signalR from "@microsoft/signalr";
import { useNavigate } from "react-router-dom";
import Map from "ol/Map";
import Feature from "ol/Feature";
import View from "ol/View";
import TileLayer from "ol/layer/Tile";
import OSM from "ol/source/OSM";
import VectorLayer from "ol/layer/Vector";
import VectorSource from "ol/source/Vector";
import Draw from "ol/interaction/Draw"; 
import HeatmapLayer from "ol/layer/Heatmap";
import Modify from "ol/interaction/Modify";
import Collection from "ol/Collection";
import TileWMS from "ol/source/TileWMS";
import { fromLonLat, toLonLat } from "ol/proj";
import { createEmpty, extend, isEmpty } from "ol/extent";
import WKT from "ol/format/WKT";
import GeoJSON from "ol/format/GeoJSON";
import Style from "ol/style/Style";
import Stroke from "ol/style/Stroke";
import LineString from "ol/geom/LineString";
import { boundingExtent } from "ol/extent";
import Fill from "ol/style/Fill";
import CircleStyle from "ol/style/Circle";
import Text from "ol/style/Text";
import Point from "ol/geom/Point";
import QueryPanel from "./QueryPanel";
import "ol/ol.css";
import { API_URL, GEOSERVER_ENABLED } from "../config";




function MapComponent() {
  const showStopServiceScoreMap = () => {
  if (!mapRef.current || !vectorSourceRef.current) {
    return;
  }

  // Önceden açık hizmet skoru katmanı varsa kaldır
  if (stopServiceScoreLayerRef.current) {
    mapRef.current.removeLayer(
      stopServiceScoreLayerRef.current
    );

    stopServiceScoreLayerRef.current = null;
  }

  const allFeatures =
    vectorSourceRef.current.getFeatures();

  const stopFeatures = allFeatures.filter(
    (feature) =>
      feature.get("type") === "Stop" &&
      feature.getGeometry()?.getType() === "Point"
  );

  const poiFeatures = allFeatures.filter(
    (feature) =>
      feature.get("type") === "POI" &&
      feature.getGeometry()?.getType() === "Point"
  );

  if (stopFeatures.length === 0) {
    window.alert(
      "Durak hizmet skoru oluşturmak için durak bulunamadı."
    );
    return;
  }

  /*
   * EPSG:3857 metre tabanlı.
   */
  const poiSearchRadiusMeters = 750;
  const nearbyStopRadiusMeters = 500;

  /*
   * Aynı fiziksel durağın farklı routeId kayıtları
   * bulunabileceği için yakın duraklardan farklı
   * routeId'leri toplayacağız.
   */
  const calculatedStops = stopFeatures.map(
    (stopFeature) => {
      const stopGeometry =
        stopFeature.getGeometry();

      const stopCoordinate =
        stopGeometry.getCoordinates();

      const [stopX, stopY] = stopCoordinate;

      // -------------------------
      // 1. YAKIN POI SAYISI
      // -------------------------

      let nearbyPoiCount = 0;

      poiFeatures.forEach((poiFeature) => {
        const poiCoordinate =
          poiFeature
            .getGeometry()
            ?.getCoordinates();

        if (!poiCoordinate) {
          return;
        }

        const dx =
          poiCoordinate[0] - stopX;

        const dy =
          poiCoordinate[1] - stopY;

        const distance =
          Math.sqrt(
            dx * dx +
            dy * dy
          );

        if (
          distance <=
          poiSearchRadiusMeters
        ) {
          nearbyPoiCount++;
        }
      });

      // -------------------------
      // 2. HAT SAYISI
      // -------------------------

      const routeIds =
        new globalThis.Set();

      const ownRouteId =
        Number(
          stopFeature.get("routeId")
        );

      if (ownRouteId) {
        routeIds.add(ownRouteId);
      }

      /*
       * Aynı / çok yakın fiziksel durakta
       * başka hatlara ait durak kayıtları varsa
       * onları da hizmet veren hat kabul ediyoruz.
       */
      stopFeatures.forEach(
        (otherStopFeature) => {
          const otherCoordinate =
            otherStopFeature
              .getGeometry()
              ?.getCoordinates();

          if (!otherCoordinate) {
            return;
          }

          const dx =
            otherCoordinate[0] - stopX;

          const dy =
            otherCoordinate[1] - stopY;

          const distance =
            Math.sqrt(
              dx * dx +
              dy * dy
            );

          /*
           * 80 metre içinde bulunan durakları
           * aynı durak/aktarma noktası kabul ediyoruz.
           */
          if (distance <= 80) {
            const routeId =
              Number(
                otherStopFeature.get(
                  "routeId"
                )
              );

            if (routeId) {
              routeIds.add(routeId);
            }
          }
        }
      );

      const routeCount =
        routeIds.size;

      // -------------------------
      // 3. YAKIN DURAK SAYISI
      // -------------------------

      let nearbyStopCount = 0;

      stopFeatures.forEach(
        (otherStopFeature) => {
          if (
            otherStopFeature ===
            stopFeature
          ) {
            return;
          }

          const otherCoordinate =
            otherStopFeature
              .getGeometry()
              ?.getCoordinates();

          if (!otherCoordinate) {
            return;
          }

          const dx =
            otherCoordinate[0] - stopX;

          const dy =
            otherCoordinate[1] - stopY;

          const distance =
            Math.sqrt(
              dx * dx +
              dy * dy
            );

          if (
            distance <=
            nearbyStopRadiusMeters
          ) {
            nearbyStopCount++;
          }
        }
      );

      return {
        feature: stopFeature,

        nearbyPoiCount,
        routeCount,
        nearbyStopCount,
      };
    }
  );

  /*
   * Normalizasyon için veri kümesindeki
   * maksimum değerleri buluyoruz.
   */
  const maxPoiCount = Math.max(
    1,
    ...calculatedStops.map(
      (item) =>
        item.nearbyPoiCount
    )
  );

  const maxRouteCount = Math.max(
    1,
    ...calculatedStops.map(
      (item) =>
        item.routeCount
    )
  );

  const maxNearbyStopCount =
    Math.max(
      1,
      ...calculatedStops.map(
        (item) =>
          item.nearbyStopCount
      )
    );

  const scoreFeatures =
    calculatedStops.map((item) => {
      /*
       * Her kriteri 0-100 arasına
       * normalize ediyoruz.
       */

      const poiScore =
        (item.nearbyPoiCount /
          maxPoiCount) *
        100;

      const routeScore =
        (item.routeCount /
          maxRouteCount) *
        100;

      const nearbyStopScore =
        (item.nearbyStopCount /
          maxNearbyStopCount) *
        100;

      /*
       * Nihai ağırlıklı skor.
       */
      const serviceScore =
        poiScore * 0.4 +
        routeScore * 0.4 +
        nearbyStopScore * 0.2;

      const score =
        Math.round(serviceScore);

      const scoreFeature =
        item.feature.clone();

      scoreFeature.setProperties({
        serviceScore: score,

        nearbyPoiCount:
          item.nearbyPoiCount,

        serviceRouteCount:
          item.routeCount,

        nearbyStopCount:
          item.nearbyStopCount,

        thematicType:
          "StopServiceScore",
      });

      return scoreFeature;
    });

  const source =
    new VectorSource({
      features: scoreFeatures,
    });

  const layer =
    new VectorLayer({
      source,

      style: (feature) => {
        const score =
          Number(
            feature.get(
              "serviceScore"
            )
          ) || 0;

        let color =
          "#dc2626";

        if (score >= 76) {
          color = "#16a34a";
        } else if (score >= 51) {
          color = "#eab308";
        } else if (score >= 26) {
          color = "#f97316";
        }

        /*
         * Puan yükseldikçe daire de
         * biraz büyüyor.
         */
        const radius =
          8 + score / 12;

        return new Style({
          image: new CircleStyle({
            radius,

            fill: new Fill({
              color,
            }),

            stroke: new Stroke({
              color:
                "rgba(255,255,255,0.95)",
              width: 2,
            }),
          }),
        });
      },
    });

  layer.setZIndex(7200);

  mapRef.current.addLayer(layer);

  stopServiceScoreLayerRef.current =
    layer;

  console.table(
    scoreFeatures.map(
      (feature) => ({
        Durak:
          feature.get("name"),

        Skor:
          feature.get(
            "serviceScore"
          ),

        POI:
          feature.get(
            "nearbyPoiCount"
          ),

        Hat:
          feature.get(
            "serviceRouteCount"
          ),

        "Yakın Durak":
          feature.get(
            "nearbyStopCount"
          ),
      })
    )
  );
};
 const authHeader = () => ({
  headers: {
    Authorization: `Bearer ${localStorage.getItem("token")}`,
  },
});
  const navigate = useNavigate();
const mapRef = useRef(null);
const stopDensityHeatmapLayerRef = useRef(null);

// Alternatif güzergah planlama
const [routePlannerMode, setRoutePlannerMode] = useState("driving");
const stopServiceScoreLayerRef = useRef(null);
const [routePlannerOpen, setRoutePlannerOpen] = useState(false);
const [routePlannerSelectionMode, setRoutePlannerSelectionMode] =
  useState(null);

const thematicMenuTimeoutRef = useRef(null);

const [routePlannerStartCoordinate, setRoutePlannerStartCoordinate] =
  useState(null);
const [routePlannerEndCoordinate, setRoutePlannerEndCoordinate] =
  useState(null);
const [routePlannerRoutes, setRoutePlannerRoutes] = useState([]);
const [selectedPlannedRouteIndex, setSelectedPlannedRouteIndex] =
  useState(0);

const routeDensityLayerRef = useRef(null);
const [routePlannerLoading, setRoutePlannerLoading] = useState(false);

const vectorSourceRef = useRef(new VectorSource());
const vehicleSourceRef = useRef(new VectorSource());
const vehicleLayerRef = useRef(null);
const routePlannerRouteFeaturesRef = useRef([]);
const signalRConnectionRef = useRef(null);

const [thematicMenuOpen, setThematicMenuOpen] = useState(false);
const [activeThematicLayer, setActiveThematicLayer] = useState(null);
const [transitAlternatives, setTransitAlternatives] = useState([]);
const [selectedTransitAlternative, setSelectedTransitAlternative] =
  useState(null);

const [isTransitLoading, setIsTransitLoading] = useState(false);
const followedVehicleRouteIdRef = useRef(null);
const drawRef = useRef(null);
const modifyRef = useRef(null);
const routePlannerSelectionModeRef = useRef(null);
const isDrawingRef = useRef(false);
  const routePlannerStartFeatureRef = useRef(null);
const routePlannerEndFeatureRef = useRef(null);
  const [username, setUsername] = useState("");
  const [followedVehicleRouteId, setFollowedVehicleRouteId] = useState(null);
  const [followedVehicleData, setFollowedVehicleData] = useState(null);
  const [followedRouteDetail, setFollowedRouteDetail] = useState(null);
  const [followPanelLoading, setFollowPanelLoading] = useState(false);
  const [queryPanelOpen, setQueryPanelOpen] = useState(false);
const [selectedResult, setSelectedResult] = useState(null);
  const [activeTool, setActiveTool] = useState("");
  const [drawMenuOpen, setDrawMenuOpen] = useState(false);
  const [poiMenuOpen, setPoiMenuOpen] = useState(false);
  const [linesMenuOpen, setLinesMenuOpen] = useState(false);
  const [popupOpen, setPopupOpen] = useState(false);
  const [infoPopupOpen, setInfoPopupOpen] = useState(false);
const [permissions, setPermissions] = useState([]);
const [permissionsLoaded, setPermissionsLoaded] = useState(false);
const [visitorNoticeClosed, setVisitorNoticeClosed] = useState(false);
const heatmapLayerRef = useRef(null);
const locationAnalysisHeatmapLayerRef = useRef(null);
const poiWmsLayerRef = useRef(null);
const [heatmapType, setHeatmapType] = useState(null);
const [heatmapOpen, setHeatmapOpen] = useState(false);
const [showHeatmapMenu, setShowHeatmapMenu] = useState(false);
const [reviewModalOpen, setReviewModalOpen] = useState(false);
const [reviewScore, setReviewScore] = useState(0);
const [reviewComment, setReviewComment] = useState("");
const [poiReviews, setPoiReviews] = useState([]);
const [poiAverageScore, setPoiAverageScore] = useState(0);
const [poiReviewCount, setPoiReviewCount] = useState(0);
const [reviewLoading, setReviewLoading] = useState(false);
const [reviewPhoto, setReviewPhoto] = useState(null);
const [reviewPhotoPreview, setReviewPhotoPreview] = useState("");
const [poiPhotos, setPoiPhotos] = useState([]);
const [poiPhotosLoading, setPoiPhotosLoading] = useState(false);

const authorityLayerRef = useRef(null);
const [authorityOpen, setAuthorityOpen] = useState(false);
const [authorityMessage, setAuthorityMessage] = useState("");
const [authorityPopupType, setAuthorityPopupType] = useState("success");
const [showAuthorityPopup, setShowAuthorityPopup] = useState(false);
  const [pendingData, setPendingData] = useState(null);
  const [selectedFeature, setSelectedFeature] = useState(null);
  const [analysisResult, setAnalysisResult] = useState(null);
  const [analysisFeature, setAnalysisFeature] = useState(null);
  const [featureSelectionOpen, setFeatureSelectionOpen] = useState(false);
const [clickedFeatures, setClickedFeatures] = useState([]);
const [poiPopupOpen, setPoiPopupOpen] = useState(false);
const [poiCategories, setPoiCategories] = useState([]);
const [poiName, setPoiName] = useState("");
const [poiCategoryId, setPoiCategoryId] = useState("");
const [poiMainCategoryId, setPoiMainCategoryId] = useState("");
const [poiOpeningTime, setPoiOpeningTime] = useState("09:00");
const [poiClosingTime, setPoiClosingTime] = useState("18:00");
const [pendingPoiFeature, setPendingPoiFeature] = useState(null);
const [pendingPoiWkt, setPendingPoiWkt] = useState("");
const [poiFilterOpen, setPoiFilterOpen] = useState(false);
const [poiFilterMainCategoryId, setPoiFilterMainCategoryId] = useState("");
const [poiFilterCategoryId, setPoiFilterCategoryId] = useState("");

// Ulaşım modülü
const [routes, setRoutes] = useState([]);
const [selectedRouteId, setSelectedRouteId] = useState("");
const [stopPopupOpen, setStopPopupOpen] = useState(false);
const [stopName, setStopName] = useState("");
const [pendingStopFeature, setPendingStopFeature] = useState(null);
const [pendingStopWkt, setPendingStopWkt] = useState("");
const [stopSaving, setStopSaving] = useState(false);

// Araç simülasyonu yönetimi
const [simulationMenuOpen, setSimulationMenuOpen] = useState(false);
const [simulationModalOpen, setSimulationModalOpen] = useState(false);
const [simulationAction, setSimulationAction] = useState("start");
const [simulationRouteId, setSimulationRouteId] = useState("");
const [simulationActionLoading, setSimulationActionLoading] = useState(false);
const [simulationStatusLoading, setSimulationStatusLoading] = useState(false);
const [selectedSimulationStatus, setSelectedSimulationStatus] = useState(null);

const [locationAnalysisOpen, setLocationAnalysisOpen] = useState(false);
const [analysisCriteria, setAnalysisCriteria] = useState([
  { categoryId: "", score: "" },
  { categoryId: "", score: "" },
]);
const [analysisPolygon, setAnalysisPolygon] = useState(null);
const [analysisPolygonWkt, setAnalysisPolygonWkt] = useState("");
const [isDrawingAnalysisArea, setIsDrawingAnalysisArea] = useState(false);
const [locationAnalysisResult, setLocationAnalysisResult] = useState(null);
const [locationAnalysisLoading, setLocationAnalysisLoading] = useState(false);

  const [name, setName] = useState("");
  const [color, setColor] = useState("#2563eb");
  const [note, setNote] = useState("");
  const [isEditingInfo, setIsEditingInfo] = useState(false);
const [adminLoginOpen, setAdminLoginOpen] = useState(false);
const [adminPassword, setAdminPassword] = useState("");
const [isAdmin, setIsAdmin] = useState(false);
const [editName, setEditName] = useState("");
const [editColor, setEditColor] = useState("#2563eb");
const [editNote, setEditNote] = useState("");
const [
  selectedTransitAlternativeIndex,
  setSelectedTransitAlternativeIndex,
] = useState(0);
const [layerVisibility, setLayerVisibility] = useState({
  Point: true,
  LineString: true,
  Polygon: true,
  POI: false,
  Stop: true,
  RouteLine: true,
});

const showStopDensityHeatmap = () => {
  if (!mapRef.current) {
    return;
  }

  if (stopDensityHeatmapLayerRef.current) {
    mapRef.current.removeLayer(
      stopDensityHeatmapLayerRef.current
    );

    stopDensityHeatmapLayerRef.current = null;
  }

  const stopFeatures = [];

  if (vectorSourceRef.current) {
    vectorSourceRef.current
      .getFeatures()
      .forEach((feature) => {
        const featureType =
          feature.get("featureType") ||
          feature.get("type");

        if (featureType !== "Stop") {
          return;
        }

        const geometry = feature.getGeometry();

        if (!geometry) {
          return;
        }

        const heatFeature = feature.clone();

        heatFeature.set("weight", 1);

        stopFeatures.push(heatFeature);
      });
  }

  if (stopFeatures.length === 0) {
    window.alert(
      "Isı haritası oluşturmak için durak bulunamadı."
    );
    return;
  }

  const heatmapSource = new VectorSource({
    features: stopFeatures,
  });

  const heatmapLayer = new HeatmapLayer({
    source: heatmapSource,

    blur: 28,
    radius: 18,

    weight: (feature) =>
      Number(feature.get("weight") ?? 1),

    gradient: [
      "#312e81",
      "#2563eb",
      "#22c55e",
      "#facc15",
      "#f97316",
      "#dc2626",
    ],
  });

  heatmapLayer.setZIndex(7000);

  mapRef.current.addLayer(heatmapLayer);

  stopDensityHeatmapLayerRef.current =
    heatmapLayer;
};

const showPoiDensityHeatmap = () => {
  if (!mapRef.current) {
    return;
  }

  // Önceden açık POI heatmap varsa kaldır
  if (poiDensityHeatmapLayerRef.current) {
    mapRef.current.removeLayer(
      poiDensityHeatmapLayerRef.current
    );

    poiDensityHeatmapLayerRef.current = null;
  }

  const poiFeatures = [];

  if (vectorSourceRef.current) {
    vectorSourceRef.current
      .getFeatures()
      .forEach((feature) => {
        const featureType =
          feature.get("featureType") ||
          feature.get("type");

        if (featureType !== "POI") {
          return;
        }

        const geometry = feature.getGeometry();

        if (!geometry) {
          return;
        }

        const heatFeature = feature.clone();

        heatFeature.set("weight", 1);

        poiFeatures.push(heatFeature);
      });
  }

  if (poiFeatures.length === 0) {
    window.alert(
      "POI yoğunluk haritası oluşturmak için POI bulunamadı."
    );
    return;
  }

  const heatmapSource = new VectorSource({
    features: poiFeatures,
  });

  const heatmapLayer = new HeatmapLayer({
    source: heatmapSource,

    blur: 30,
    radius: 20,

    weight: (feature) =>
      Number(feature.get("weight") ?? 1),

    gradient: [
      "#312e81",
      "#2563eb",
      "#22c55e",
      "#facc15",
      "#f97316",
      "#dc2626",
    ],
  });

  heatmapLayer.setZIndex(7000);

  mapRef.current.addLayer(heatmapLayer);

  poiDensityHeatmapLayerRef.current =
    heatmapLayer;
};
console.log("🔥 showRouteDensityMap ÇALIŞTI");
const showRouteDensityMap = () => {
  if (!mapRef.current || !vectorSourceRef.current) {
    return;
  }

  if (routeDensityLayerRef.current) {
    mapRef.current.removeLayer(
      routeDensityLayerRef.current
    );

    routeDensityLayerRef.current = null;
  }

  const routeFeatures =
    vectorSourceRef.current
      .getFeatures()
      .filter(
        (feature) =>
          feature.get("type") === "RouteLine"
      )
     .map((feature) => {
  const clone = feature.clone();

  clone.setProperties(
    feature.getProperties()
  );

  // Orijinal güzergah rengini kaldır.
  // Böylece aşağıdaki VectorLayer style fonksiyonu çalışır.
  clone.setStyle(undefined);

  return clone;
});
      console.table(
  routeFeatures.map((feature) => ({
    routeId: feature.get("routeId"),
    routeName: feature.get("routeName"),
    dailyTripCount: feature.get("dailyTripCount"),
  }))
);

  if (routeFeatures.length === 0) {
    window.alert(
      "Hat yoğunluğu oluşturmak için güzergah bulunamadı."
    );
    return;
  }

  const source = new VectorSource({
    features: routeFeatures,
  });

  const layer = new VectorLayer({
    source,

    style: (feature) => {
      const dailyTripCount =
        Number(
          feature.get("dailyTripCount")
        ) || 0;

      let width = 4;
      let color =
        "rgba(34, 197, 94, 0.90)";

      // 0 - 5 sefer
      if (dailyTripCount <= 5) {
        width = 4;
        color =
          "rgba(34, 197, 94, 0.90)";
      }

      // 6 - 10 sefer
      else if (dailyTripCount <= 10) {
        width = 6;
        color =
          "rgba(250, 204, 21, 0.95)";
      }

      // 11 - 20 sefer
      else if (dailyTripCount <= 20) {
        width = 8;
        color =
          "rgba(249, 115, 22, 0.95)";
      }

      // 21+ sefer
      else {
        width = 10;
        color =
          "rgba(220, 38, 38, 0.96)";
      }

      return new Style({
        stroke: new Stroke({
          color,
          width,
        }),
      });
    },
  });

  layer.setZIndex(7100);

  mapRef.current.addLayer(layer);

  routeDensityLayerRef.current = layer;
};

const formatRouteDistance = (distanceMeters) => {
  const value = Number(distanceMeters);

  if (!Number.isFinite(value)) {
    return "-";
  }

  if (value < 1000) {
    return `${Math.round(value)} m`;
  }

  return `${(value / 1000).toFixed(1)} km`;
};

const formatRouteDuration = (durationSeconds) => {
  const value = Number(durationSeconds);

  if (!Number.isFinite(value)) {
    return "-";
  }

  const totalMinutes = Math.round(value / 60);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;

  if (hours <= 0) {
    return `${minutes} dk`;
  }

  if (minutes === 0) {
    return `${hours} sa`;
  }

  return `${hours} sa ${minutes} dk`;
};

const handleSelectPlannedRoute = (selectedIndex) => {
  setSelectedPlannedRouteIndex(selectedIndex);

  routePlannerRouteFeaturesRef.current.forEach(
    (feature, index) => {
      const isSelected = index === selectedIndex;

      feature.setStyle(
        new Style({
          stroke: new Stroke({
            color: isSelected
              ? "#2563eb"
              : "rgba(148, 163, 184, 0.9)",
            width: isSelected ? 7 : 5,
            lineDash: isSelected
              ? undefined
              : [10, 8],
          }),
          zIndex: isSelected ? 30 : 10,
        })
      );
    }
  );

  const selectedFeature =
    routePlannerRouteFeaturesRef.current[
      selectedIndex
    ];

  if (
    selectedFeature &&
    mapRef.current
  ) {
    const geometry =
      selectedFeature.getGeometry();

    if (geometry) {
      mapRef.current.getView().fit(
        geometry.getExtent(),
        {
          padding: [100, 380, 100, 100],
          duration: 500,
          maxZoom: 16,
        }
      );
    }
  }
};

const [userStats, setUserStats] = useState({
  pointCount: 0,
  lineCount: 0,
  polygonCount: 0,
});
const handleGetAlternativeRoutes = async () => {
  if (
    !routePlannerStartCoordinate ||
    !routePlannerEndCoordinate
  ) {
   window.alert(
  "Lütfen başlangıç ve bitiş noktalarını seçin."
);
    return;
  }

  if (!vectorSourceRef.current) {
    return;
  }

  setRoutePlannerLoading(true);

  try {
    clearRoutePlannerRouteFeatures();

    /*
      OpenLayers harita tıklamasından gelen koordinatlar
      EPSG:3857 biçimindedir.

      Backend ve OSRM ise:
      [boylam, enlem] yani EPSG:4326 bekler.
    */
    const startLonLat = toLonLat(
      routePlannerStartCoordinate
    );

    const endLonLat = toLonLat(
      routePlannerEndCoordinate
    );

    const token = localStorage.getItem("token");

    const response = await axios.post(
`${API_URL}/api/routes/alternatives`, 
  {
        coordinates: [
          {
            longitude: startLonLat[0],
            latitude: startLonLat[1],
          },
          {
            longitude: endLonLat[0],
            latitude: endLonLat[1],
          },
        ],
      },
      {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      }
    );

    const routes = Array.isArray(response.data)
      ? response.data
      : [];

    if (routes.length === 0) {
      throw new Error(
        "OSRM servisinden rota bulunamadı."
      );
    }

    const createdFeatures = [];
    const allRouteCoordinates = [];

    routes.forEach((route, index) => {
      const geometryCoordinates =
        route?.geometry?.coordinates;

      if (
        !Array.isArray(geometryCoordinates) ||
        geometryCoordinates.length < 2
      ) {
        return;
      }

      /*
        Backend koordinatları EPSG:4326 döndürüyor.
        Haritada göstermek için EPSG:3857'ye çeviriyoruz.
      */
      const mapCoordinates =
        geometryCoordinates.map((coordinate) =>
          fromLonLat([
            coordinate[0],
            coordinate[1],
          ])
        );

      allRouteCoordinates.push(...mapCoordinates);

      const routeFeature = new Feature({
        geometry: new LineString(mapCoordinates),
        type: "RoutePlannerRoute",
        routePlannerIndex: index,
        distanceMeters: route.distanceMeters,
        durationSeconds: route.durationSeconds,
      });

      routeFeature.setStyle(
        new Style({
          stroke: new Stroke({
            color:
              index === 0
                ? "#2563eb"
                : "rgba(148, 163, 184, 0.85)",
            width: index === 0 ? 7 : 5,
            lineDash:
              index === 0
                ? undefined
                : [10, 8],
          }),
          zIndex: index === 0 ? 20 : 10,
        })
      );

      vectorSourceRef.current.addFeature(
        routeFeature
      );

      createdFeatures.push(routeFeature);
    });

    if (createdFeatures.length === 0) {
      throw new Error(
        "Rotaların harita geometrisi oluşturulamadı."
      );
    }

    routePlannerRouteFeaturesRef.current =
      createdFeatures;

    setRoutePlannerRoutes(routes);
    setSelectedPlannedRouteIndex(0);

    /*
      Haritayı alternatif rotaların tamamına sığdırır.
    */
    if (
      mapRef.current &&
      allRouteCoordinates.length > 1
    ) {
      const routeExtent =
        boundingExtent(allRouteCoordinates);

      mapRef.current.getView().fit(routeExtent, {
        padding: [100, 380, 100, 100],
        duration: 700,
        maxZoom: 16,
      });
    }
  } catch (error) {
    console.error(
      "Alternatif rotalar alınamadı:",
      error
    );

    const errorMessage =
      typeof error.response?.data === "string"
        ? error.response.data
        : error.response?.data?.message ||
          error.message ||
          "Alternatif rotalar alınamadı.";

window.alert(errorMessage);  } finally {
    setRoutePlannerLoading(false);
  }
};


const drawTransitAlternative = (alternative) => {
  if (
    !mapRef.current ||
    !vectorSourceRef.current ||
    !alternative ||
    !Array.isArray(alternative.segments)
  ) {
    return;
  }

  clearRoutePlannerRouteFeatures();

  const createdFeatures = [];
  const allCoordinates = [];

  alternative.segments
    .sort(
      (a, b) =>
        Number(a.orderNumber) -
        Number(b.orderNumber)
    )
    .forEach((segment) => {
      if (
        !Array.isArray(segment.coordinates) ||
        segment.coordinates.length < 2
      ) {
        return;
      }

      const mapCoordinates =
        segment.coordinates.map((coordinate) =>
          fromLonLat([
            coordinate[0],
            coordinate[1],
          ])
        );

      allCoordinates.push(...mapCoordinates);

      const segmentType =
        String(segment.type || "").toUpperCase();

      const feature = new Feature({
        geometry: new LineString(mapCoordinates),
      });

      if (segmentType === "WALKING") {
  feature.setStyle(
    new Style({
      stroke: new Stroke({
        color: "#2563eb",
        width: 5,
        lineDash: [10, 8],
      }),
    })
  );
} else if (segmentType === "BUS") {
  feature.setStyle(
    new Style({
      stroke: new Stroke({
        color: "#2563eb",
        width: 14,
        lineCap: "round",
        lineJoin: "round",
      }),
    })
  );
}
      feature.setProperties({
        type: "TransitRouteSegment",
        segmentType,
      });

      vectorSourceRef.current.addFeature(feature);

      createdFeatures.push(feature);
    });

  routePlannerRouteFeaturesRef.current =
    createdFeatures;

  if (
    mapRef.current &&
    allCoordinates.length > 1
  ) {
    const extent =
      boundingExtent(allCoordinates);

    mapRef.current.getView().fit(extent, {
      padding: [90, 380, 90, 90],
      duration: 700,
      maxZoom: 17,
    });
  }
};


const handleGetTransitRoutes = async () => {
  if (!routePlannerStartCoordinate || !routePlannerEndCoordinate) {
    window.alert(
      "Lütfen başlangıç ve bitiş noktalarını seçin."
    );
    return;
  }

  try {
    setIsTransitLoading(true);

    clearRoutePlannerRouteFeatures();

    /*
     * OpenLayers harita koordinatları EPSG:3857 formatındadır.
     * Backend ise longitude-latitude, yani EPSG:4326 bekler.
     */
    const startLonLat = toLonLat(
      routePlannerStartCoordinate
    );

    const endLonLat = toLonLat(
      routePlannerEndCoordinate
    );

    const token = localStorage.getItem("token");

    const response = await axios.post(
  `${API_URL}/api/TransitRoutes/plan`,
  {
    startLongitude: startLonLat[0],
    startLatitude: startLonLat[1],

    endLongitude: endLonLat[0],
    endLatitude: endLonLat[1],

    maximumWalkingDistanceMeters: 3000,
    alternativeCount: 3,
  },
      {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      }
    );

    console.log(
      "Transit API cevabı:",
      response.data
    );

    const alternatives = Array.isArray(
      response.data?.alternatives
    )
      ? response.data.alternatives
      : [];

 setTransitAlternatives(alternatives);

if (alternatives.length > 0) {
  setSelectedTransitAlternative(
    alternatives[0]
  );

  setSelectedTransitAlternativeIndex(0);

  // En iyi rota olan ilk alternatifi
  // haritada çiz ve otomatik zoom yap.
  drawTransitAlternative(
    alternatives[0]
  );
} else {
  setSelectedTransitAlternative(null);
  setSelectedTransitAlternativeIndex(0);

  window.alert(
    response.data?.message ||
      "Uygun toplu taşıma rotası bulunamadı."
  );
}
}
   catch (error) {
    console.error(
      "Transit rota hatası:",
      error
    );

    setTransitAlternatives([]);
    setSelectedTransitAlternative(null);
    setSelectedTransitAlternativeIndex(0);

    const errorMessage =
      typeof error.response?.data === "string"
        ? error.response.data
        : error.response?.data?.message ??
          error.response?.data?.title ??
          error.message ??
          "Toplu taşıma rotası alınamadı.";

    window.alert(errorMessage);
  } finally {
    setIsTransitLoading(false);
  }

};

const poiMainCategories = poiCategories.filter(
  (category) => category.parentCategoryId == null
);
const clearRoutePlannerRouteFeatures = () => {
  if (!vectorSourceRef.current) return;

  routePlannerRouteFeaturesRef.current.forEach((feature) => {
    vectorSourceRef.current.removeFeature(feature);
  });

  routePlannerRouteFeaturesRef.current = [];
};
const poiSubCategories = poiCategories.filter(
  (category) =>
    Number(category.parentCategoryId) === Number(poiMainCategoryId)
);

const poiFilterSubCategories = poiCategories.filter(
  (category) =>
    Number(category.parentCategoryId) === Number(poiFilterMainCategoryId)
);

const totalAnalysisScore = analysisCriteria.reduce(
  (sum, item) => sum + (Number(item.score) || 0),
  0
);

const loadPoiReviews = async (poiId) => {
  if (!poiId) return;

  try {
    const [reviewsResponse, averageResponse] = await Promise.all([
      axios.get(
        `${API_URL}/api/PoiReviews/${poiId}/reviews`,
        authHeader()
      ),
      axios.get(
        `${API_URL}/api/PoiReviews/${poiId}/average`,
        authHeader()
      ),
    ]);

    setPoiReviews(
      Array.isArray(reviewsResponse.data) ? reviewsResponse.data : []
    );
    setPoiAverageScore(
      Number(averageResponse.data?.averageScore) || 0
    );
    setPoiReviewCount(
      Number(averageResponse.data?.reviewCount) || 0
    );
  } catch (error) {
    console.error("POI değerlendirmeleri alınamadı:", error);
    setPoiReviews([]);
    setPoiAverageScore(0);
    setPoiReviewCount(0);
  }
};

const clearReviewPhoto = () => {
  if (reviewPhotoPreview) {
    URL.revokeObjectURL(reviewPhotoPreview);
  }

  setReviewPhoto(null);
  setReviewPhotoPreview("");
};

const handleReviewPhotoChange = (event) => {
  const file = event.target.files?.[0] || null;

  if (!file) {
    clearReviewPhoto();
    return;
  }

  const allowedTypes = ["image/jpeg", "image/png", "image/webp"];
  const maxFileSize = 5 * 1024 * 1024;

  if (!allowedTypes.includes(file.type)) {
    event.target.value = "";
    setAuthorityPopupType("warning");
    setAuthorityMessage("Sadece JPG, PNG veya WEBP fotoğraf seçebilirsiniz.");
    setShowAuthorityPopup(true);
    return;
  }

  if (file.size > maxFileSize) {
    event.target.value = "";
    setAuthorityPopupType("warning");
    setAuthorityMessage("Fotoğraf en fazla 5 MB olabilir.");
    setShowAuthorityPopup(true);
    return;
  }

  if (reviewPhotoPreview) {
    URL.revokeObjectURL(reviewPhotoPreview);
  }

  setReviewPhoto(file);
  setReviewPhotoPreview(URL.createObjectURL(file));
};

const loadPoiPhotos = async (poiId) => {
  if (!poiId) {
    setPoiPhotos([]);
    return;
  }

  try {
    setPoiPhotosLoading(true);

    const response = await axios.get(
      `${API_URL}/api/PoiPhotos/${poiId}`,
      authHeader()
    );

    setPoiPhotos(Array.isArray(response.data) ? response.data : []);
  } catch (error) {
    console.error("POI fotoğrafları alınamadı:", error);
    setPoiPhotos([]);
  } finally {
    setPoiPhotosLoading(false);
  }
};

const openReviewModal = async () => {
  if (!selectedFeature) return;

  const poiId = selectedFeature.get("id");

  if (!poiId) {
    setAuthorityPopupType("warning");
    setAuthorityMessage("POI bilgisi bulunamadı.");
    setShowAuthorityPopup(true);
    return;
  }

  setReviewScore(0);
  setReviewComment("");
  clearReviewPhoto();
  setReviewModalOpen(true);
  await Promise.all([loadPoiReviews(poiId), loadPoiPhotos(poiId)]);
};

const savePoiReview = async () => {
  if (!selectedFeature) return;

  const poiId = selectedFeature.get("id");

  if (!poiId) {
    setAuthorityPopupType("warning");
    setAuthorityMessage("POI bilgisi bulunamadı.");
    setShowAuthorityPopup(true);
    return;
  }

  if (reviewScore < 1 || reviewScore > 5) {
    setAuthorityPopupType("warning");
    setAuthorityMessage("Lütfen 1 ile 5 arasında yıldız seçiniz.");
    setShowAuthorityPopup(true);
    return;
  }

  try {
    setReviewLoading(true);

    await axios.post(
      `${API_URL}/api/PoiReviews`,
      {
        poiId: Number(poiId),
        score: Number(reviewScore),
        comment: reviewComment.trim(),
      },
      authHeader()
    );

    if (reviewPhoto) {
      const formData = new FormData();
      formData.append("file", reviewPhoto);

      await axios.post(
        `${API_URL}/api/PoiPhotos/${poiId}`,
        formData,
        {
          headers: {
            Authorization: `Bearer ${localStorage.getItem("token")}`,
          },
        }
      );
    }

    await Promise.all([loadPoiReviews(poiId), loadPoiPhotos(poiId)]);

    setReviewModalOpen(false);
    setReviewScore(0);
    setReviewComment("");
    clearReviewPhoto();

    setAuthorityPopupType("success");
    setAuthorityMessage(
      reviewPhoto
        ? "Değerlendirmeniz ve fotoğrafınız başarıyla kaydedildi."
        : "Değerlendirmeniz başarıyla kaydedildi."
    );
    setShowAuthorityPopup(true);

    window.setTimeout(() => {
      setShowAuthorityPopup(false);
    }, 3000);
  } catch (error) {
    console.error("Değerlendirme kaydedilemedi:", error);

    setAuthorityPopupType("warning");
    setAuthorityMessage(
      error.response?.data?.message ||
        "Değerlendirme kaydedilirken hata oluştu."
    );
    setShowAuthorityPopup(true);
  } finally {
    setReviewLoading(false);
  }
};

const analysisCriteriaValid =
  analysisCriteria.length >= 2 &&
  analysisCriteria.length <= 5 &&
  analysisCriteria.every(
    (item) =>
      item.categoryId &&
      Number(item.score) > 0 &&
      Number(item.score) <= 100
  ) &&
  new Set(analysisCriteria.map((item) => String(item.categoryId))).size ===
    analysisCriteria.length &&
  totalAnalysisScore === 100 &&
  Boolean(analysisPolygonWkt);

const updateAnalysisCriterion = (index, field, value) => {
  setAnalysisCriteria((previous) =>
    previous.map((item, itemIndex) =>
      itemIndex === index
        ? {
            ...item,
            [field]:
              field === "score"
                ? value === ""
                  ? ""
                  : Math.min(100, Math.max(0, Number(value)))
                : value,
          }
        : item
    )
  );
};

const addAnalysisCriterion = () => {
  setAnalysisCriteria((previous) => {
    if (previous.length >= 5) return previous;

    return [...previous, { categoryId: "", score: "" }];
  });
};

const removeAnalysisCriterion = (index) => {
  setAnalysisCriteria((previous) => {
    if (previous.length <= 2) return previous;

    return previous.filter((_, itemIndex) => itemIndex !== index);
  });
};

const clearLocationAnalysisResultStyles = () => {
  if (mapRef.current && locationAnalysisHeatmapLayerRef.current) {
    mapRef.current.removeLayer(locationAnalysisHeatmapLayerRef.current);
    locationAnalysisHeatmapLayerRef.current = null;
  }

  vectorSourceRef.current.getFeatures().forEach((feature) => {
    if (feature.get("type") !== "POI") return;

    feature.unset("analysisScore", true);
    feature.unset("criterionScore", true);
    feature.unset("averageReviewScore", true);
    feature.unset("reviewCount", true);

    if (layerVisibility.POI) {
      feature.setStyle(
        getPoiStyle(
          feature.get("categoryName"),
          feature.get("parentCategoryName")
        )
      );
    } else {
      feature.setStyle(new Style({}));
    }
  });

  setLocationAnalysisResult(null);
};

const resetLocationAnalysis = () => {
  setAnalysisCriteria([
    { categoryId: "", score: "" },
    { categoryId: "", score: "" },
  ]);

  if (analysisPolygon) {
    vectorSourceRef.current.removeFeature(analysisPolygon);
  }

  clearLocationAnalysisResultStyles();
  setAnalysisPolygon(null);
  setAnalysisPolygonWkt("");
  setIsDrawingAnalysisArea(false);
  setLocationAnalysisLoading(false);
};

const startLocationAnalysis = async () => {
  if (!analysisPolygonWkt) {
    setAuthorityPopupType("warning");
    setAuthorityMessage("Lütfen önce hedef bölgeyi çiziniz.");
    setShowAuthorityPopup(true);
    return;
  }

  if (!analysisCriteriaValid) {
    setAuthorityPopupType("warning");
    setAuthorityMessage(
      "En az 2 kriter seçilmeli ve kriter puanlarının toplamı 100 olmalıdır."
    );
    setShowAuthorityPopup(true);
    return;
  }

  try {
    setLocationAnalysisLoading(true);
    setShowAuthorityPopup(false);

    clearLocationAnalysisResultStyles();

    const response = await axios.post(
      `${API_URL}/api/LocationAnalysis`,
      {
        polygonWkt: analysisPolygonWkt,
        criteria: analysisCriteria.map((criterion) => ({
          categoryId: Number(criterion.categoryId),
          score: Number(criterion.score),
        })),
      },
      authHeader()
    );

    const result = response.data;
    const resultPois = Array.isArray(result?.pois) ? result.pois : [];

    setLocationAnalysisOpen(false);

    if (resultPois.length === 0) {
      setAuthorityPopupType("warning");
      setAuthorityMessage(
        "Çizilen alanda kriterlere uygun POI bulunamadı."
      );
      setShowAuthorityPopup(true);
      return;
    }

    const maximumScore = Math.max(
      ...resultPois.map((poi) => Number(poi.score) || 0),
      1
    );

    const resultPoiMap = new globalThis.Map(
      resultPois.map((poi) => [Number(poi.id), poi])
    );

    const heatmapSource = new VectorSource();

    let bestPoi = null;
    let bestPoiFeature = null;

    vectorSourceRef.current.getFeatures().forEach((feature) => {
      if (feature.get("type") !== "POI") return;

      const featureId = Number(feature.get("id"));
      const matchedPoi = resultPoiMap.get(featureId);

      if (!matchedPoi) {
        feature.unset("analysisScore", true);
        feature.unset("criterionScore", true);
        feature.unset("averageReviewScore", true);
        feature.unset("reviewCount", true);
        feature.setStyle(new Style({}));
        return;
      }

      const score = Number(matchedPoi.score) || 0;
      const criterionScore = Number(matchedPoi.criterionScore) || 0;
      const averageReviewScore =
        Number(matchedPoi.averageReviewScore) || 0;
      const reviewCount = Number(matchedPoi.reviewCount) || 0;

      feature.setProperties({
        analysisScore: score,
        criterionScore,
        averageReviewScore,
        reviewCount,
      });

      const scoreRatio = maximumScore > 0 ? score / maximumScore : 0;

      feature.setStyle(
        new Style({
          image: new CircleStyle({
            radius: scoreRatio >= 0.999 ? 12 : 9,
            fill: new Fill({
              color:
                scoreRatio >= 0.999
                  ? "rgba(220, 38, 38, 1)"
                  : scoreRatio >= 0.8
                  ? "rgba(249, 115, 22, 0.98)"
                  : scoreRatio >= 0.6
                  ? "rgba(234, 179, 8, 0.98)"
                  : scoreRatio >= 0.4
                  ? "rgba(34, 197, 94, 0.98)"
                  : "rgba(37, 99, 235, 0.98)",
            }),
            stroke: new Stroke({
              color: scoreRatio >= 0.999 ? "#ffffff" : "rgba(255,255,255,0.9)",
              width: scoreRatio >= 0.999 ? 4 : 2,
            }),
          }),
          zIndex: scoreRatio >= 0.999 ? 140 : 120,
        })
      );

      const heatFeature = feature.clone();

    const normalizedWeight =
  score > 0
    ? Math.max(
        0.20,
        Math.min(1, score / maximumScore)
      )
    : 0.05;

      heatFeature.set("heatWeight", normalizedWeight);
      heatFeature.set("analysisScore", score);
      heatmapSource.addFeature(heatFeature);

      const currentBestScore = Number(bestPoi?.score) || -1;
      const currentBestAverage =
        Number(bestPoi?.averageReviewScore) || -1;

      if (
        !bestPoi ||
        score > currentBestScore ||
        (score === currentBestScore &&
          averageReviewScore > currentBestAverage)
      ) {
        bestPoi = matchedPoi;
        bestPoiFeature = feature;
      }
    });

    const sortedPois = [...resultPois].sort((firstPoi, secondPoi) => {
      const scoreDifference =
        (Number(secondPoi.score) || 0) - (Number(firstPoi.score) || 0);

      if (scoreDifference !== 0) return scoreDifference;

      return (Number(secondPoi.averageReviewScore) || 0) -
        (Number(firstPoi.averageReviewScore) || 0);
    });

    const bestPoisByCriterion = (result.criteria || []).map((criterion) => {
      const criterionCategoryId = Number(criterion.categoryId);

      const matchingPois = sortedPois.filter(
        (poi) =>
          Number(poi.categoryId ?? poi.poiCategoryId) === criterionCategoryId
      );

      return {
        ...criterion,
        bestPoi: matchingPois[0] || null,
      };
    });

    setLocationAnalysisResult({
      ...result,
      pois: sortedPois,
      bestPoi,
      bestPoisByCriterion,
    });

    const heatmapLayer = new HeatmapLayer({
      source: heatmapSource,
      blur: 24,
      radius: 18,
      weight: (feature) =>
        Number(feature.get("heatWeight")) || 0,
      gradient: [
        "rgba(37, 99, 235, 0.15)",
        "rgba(14, 165, 233, 0.65)",
        "rgba(34, 197, 94, 0.78)",
        "rgba(234, 179, 8, 0.86)",
        "rgba(249, 115, 22, 0.94)",
        "rgba(220, 38, 38, 1)",
      ],
      opacity: 0.88,
      zIndex: 90,
    });

    locationAnalysisHeatmapLayerRef.current = heatmapLayer;
    mapRef.current.addLayer(heatmapLayer);

    if (bestPoiFeature) {
      const bestGeometry = bestPoiFeature.getGeometry();

      if (bestGeometry) {
        mapRef.current.getView().animate({
          center: bestGeometry.getCoordinates(),
          zoom: 10,
          duration: 1100,
        });
      }
    } else if (analysisPolygon) {
      mapRef.current.getView().fit(
        analysisPolygon.getGeometry().getExtent(),
        {
          padding: [110, 110, 110, 110],
          duration: 900,
          maxZoom: 10,
        }
      );
    }

    setAuthorityPopupType("success");
    setAuthorityMessage(
      bestPoi
        ? `Isı haritası oluşturuldu. En yüksek sonuç: ${
            bestPoi.name
          } (${Number(bestPoi.score).toFixed(1)} puan).`
        : `Konum analizi tamamlandı. ${resultPois.length} POI eşleşti.`
    );
    setShowAuthorityPopup(true);

    window.setTimeout(() => {
      setShowAuthorityPopup(false);
    }, 4500);
  } catch (error) {
    console.error("Konum analizi yapılamadı:", error);

    const errorMessage =
      typeof error.response?.data === "string"
        ? error.response.data
        : error.response?.data?.message ||
          "Konum analizi yapılırken bir hata oluştu.";

    setAuthorityPopupType("warning");
    setAuthorityMessage(errorMessage);
    setShowAuthorityPopup(true);
  } finally {
    setLocationAnalysisLoading(false);
  }
};

const getVehicleStyle = () => {
  return new Style({
    image: new CircleStyle({
      radius: 19,
      fill: new Fill({
        color: "#f59e0b",
      }),
      stroke: new Stroke({
        color: "#ffffff",
        width: 4,
      }),
    }),
    text: new Text({
      text: "🚌",
      font: '21px "Segoe UI Emoji", "Apple Color Emoji", sans-serif',
      textAlign: "center",
      textBaseline: "middle",
      offsetY: 1,
    }),
    zIndex: 500,
  });
};

const toRadians = (value) => (Number(value) * Math.PI) / 180;

const getDistanceMeters = (firstCoordinate, secondCoordinate) => {
  if (!firstCoordinate || !secondCoordinate) return 0;

  const [firstLongitude, firstLatitude] = firstCoordinate;
  const [secondLongitude, secondLatitude] = secondCoordinate;
  const earthRadius = 6371000;
  const latitudeDelta = toRadians(secondLatitude - firstLatitude);
  const longitudeDelta = toRadians(secondLongitude - firstLongitude);

  const value =
    Math.sin(latitudeDelta / 2) ** 2 +
    Math.cos(toRadians(firstLatitude)) *
      Math.cos(toRadians(secondLatitude)) *
      Math.sin(longitudeDelta / 2) ** 2;

  return earthRadius * 2 * Math.atan2(Math.sqrt(value), Math.sqrt(1 - value));
};

const getLineCoordinatesFromWkt = (routeWkt) => {
  if (!routeWkt) return [];

  try {
    const geometry = new WKT().readGeometry(routeWkt, {
      dataProjection: "EPSG:4326",
      featureProjection: "EPSG:4326",
    });

    if (geometry?.getType() === "LineString") {
      return geometry.getCoordinates();
    }

    if (geometry?.getType() === "MultiLineString") {
      return geometry.getLineStrings().flatMap((line) => line.getCoordinates());
    }
  } catch (error) {
    console.error("Güzergah geometrisi okunamadı:", error);
  }

  return [];
};

const getPointCoordinateFromWkt = (pointWkt) => {
  if (!pointWkt) return null;

  try {
    const geometry = new WKT().readGeometry(pointWkt, {
      dataProjection: "EPSG:4326",
      featureProjection: "EPSG:4326",
    });

    return geometry?.getType() === "Point" ? geometry.getCoordinates() : null;
  } catch (error) {
    console.error("Durak geometrisi okunamadı:", error);
    return null;
  }
};

const buildFollowStopData = (routeDetail, vehicleData) => {
  if (!routeDetail || !vehicleData) return [];

  const routeWkt = routeDetail.routeWkt ?? routeDetail.RouteWkt;
  const routeCoordinates = getLineCoordinatesFromWkt(routeWkt);
  const rawStops = routeDetail.stops ?? routeDetail.Stops ?? [];

  if (routeCoordinates.length < 2 || !Array.isArray(rawStops)) return [];

  const cumulativeDistances = [0];
  for (let index = 1; index < routeCoordinates.length; index += 1) {
    cumulativeDistances[index] =
      cumulativeDistances[index - 1] +
      getDistanceMeters(routeCoordinates[index - 1], routeCoordinates[index]);
  }

  const calculatedTotalDistance = cumulativeDistances.at(-1) || 0;
  const totalDistance = Number(
    routeDetail.distanceMeters ?? routeDetail.DistanceMeters ?? calculatedTotalDistance
  ) || calculatedTotalDistance;
  const totalDurationSeconds = Number(
    routeDetail.durationSeconds ?? routeDetail.DurationSeconds ?? 0
  );

  const vehicleCoordinate = [
    Number(vehicleData.longitude ?? vehicleData.currentLongitude),
    Number(vehicleData.latitude ?? vehicleData.currentLatitude),
  ];

  let vehicleRouteIndex = 0;
  let vehicleNearestDistance = Number.POSITIVE_INFINITY;

  routeCoordinates.forEach((coordinate, index) => {
    const distance = getDistanceMeters(vehicleCoordinate, coordinate);
    if (distance < vehicleNearestDistance) {
      vehicleNearestDistance = distance;
      vehicleRouteIndex = index;
    }
  });

  const vehicleDistanceOnRoute = cumulativeDistances[vehicleRouteIndex] || 0;

  return [...rawStops]
    .sort(
      (first, second) =>
        Number(first.orderNumber ?? first.OrderNumber ?? 0) -
        Number(second.orderNumber ?? second.OrderNumber ?? 0)
    )
    .map((stop) => {
      const stopCoordinate = getPointCoordinateFromWkt(stop.wkt ?? stop.Wkt);
      let stopRouteIndex = 0;
      let stopNearestDistance = Number.POSITIVE_INFINITY;

      routeCoordinates.forEach((coordinate, index) => {
        const distance = getDistanceMeters(stopCoordinate, coordinate);
        if (distance < stopNearestDistance) {
          stopNearestDistance = distance;
          stopRouteIndex = index;
        }
      });

      const stopDistanceOnRoute = cumulativeDistances[stopRouteIndex] || 0;
      const remainingDistance = Math.max(0, stopDistanceOnRoute - vehicleDistanceOnRoute);
      const passed = stopDistanceOnRoute + 20 < vehicleDistanceOnRoute;
    const maximumSpeedKmh =
  Number(vehicleData.maximumSpeedKmh ?? 100);

// Ortalama hız ≈ maksimum hızın %82'si
const averageSpeedKmh =
  Math.max(1, maximumSpeedKmh * 0.82);

const etaSeconds =
  (remainingDistance / 1000 / averageSpeedKmh) * 3600;

      return {
        id: stop.id ?? stop.Id,
        name: stop.name ?? stop.Name ?? "Durak",
        orderNumber: Number(stop.orderNumber ?? stop.OrderNumber ?? 0),
        passed,
        remainingDistance,
        etaMinutes: etaSeconds > 0 ? Math.max(1, Math.ceil(etaSeconds / 60)) : 0,
      };
    });
};

const formatFollowDistance = (distanceMeters) => {
  const distance = Math.max(
    0,
    Number(distanceMeters) || 0
  );

  return distance < 1000
    ? `${Math.round(distance)} m`
    : `${(distance / 1000).toFixed(
        distance < 10000 ? 1 : 0
      )} km`;
};

const updateVehicleOnMap = (vehicleData) => {
  const routeId = Number(
    vehicleData?.routeId ??
      vehicleData?.RouteId ??
      0
  );

  const longitude = Number(
    vehicleData?.longitude ??
      vehicleData?.currentLongitude ??
      vehicleData?.CurrentLongitude
  );

  const latitude = Number(
    vehicleData?.latitude ??
      vehicleData?.currentLatitude ??
      vehicleData?.CurrentLatitude
  );

  if (
    !routeId ||
    !Number.isFinite(longitude) ||
    !Number.isFinite(latitude)
  ) {
    return;
  }

  const simulationId =
    vehicleData?.simulationId ??
    vehicleData?.id ??
    vehicleData?.Id ??
    `route-${routeId}`;

  const matchingRoute = routes.find(
    (route) =>
      Number(route.id ?? route.Id) === routeId
  );

  const routeName =
    vehicleData?.routeName ??
    vehicleData?.RouteName ??
    matchingRoute?.name ??
    matchingRoute?.Name ??
    `Güzergah ${routeId}`;

  const progressPercent = Number(
    vehicleData?.progressPercent ??
      vehicleData?.ProgressPercent ??
      0
  );

  const isRunning = Boolean(
    vehicleData?.isRunning ??
      vehicleData?.IsRunning
  );

  const currentSpeedKmh = Number(
    vehicleData?.currentSpeedKmh ??
      vehicleData?.CurrentSpeedKmh ??
      0
  );

  const maximumSpeedKmh = Number(
    vehicleData?.maximumSpeedKmh ??
      vehicleData?.MaximumSpeedKmh ??
      50
  );

  const vehicleStatus =
    vehicleData?.vehicleStatus ??
    vehicleData?.VehicleStatus ??
    "";

  const isWaitingAtStop = Boolean(
    vehicleData?.isWaitingAtStop ??
      vehicleData?.IsWaitingAtStop
  );

  const nextStopName =
    vehicleData?.nextStopName ??
    vehicleData?.NextStopName ??
    null;

  const distanceToNextStopMetersRaw =
    vehicleData?.distanceToNextStopMeters ??
    vehicleData?.DistanceToNextStopMeters ??
    null;

  const distanceToNextStopMeters =
    distanceToNextStopMetersRaw === null ||
    distanceToNextStopMetersRaw === undefined
      ? null
      : Number(distanceToNextStopMetersRaw);

  const updatedDate =
    vehicleData?.updatedDate ??
    vehicleData?.lastUpdatedDate ??
    vehicleData?.LastUpdatedDate ??
    new Date().toISOString();

  const projectedCoordinate = fromLonLat([
    longitude,
    latitude,
  ]);

  let vehicleFeature =
    vehicleSourceRef.current
      .getFeatures()
      .find(
        (feature) =>
          Number(feature.get("routeId")) === routeId
      );

  if (!vehicleFeature) {
    vehicleFeature = new Feature({
      geometry: new Point(projectedCoordinate),
    });

    vehicleFeature.setStyle(getVehicleStyle());

    vehicleSourceRef.current.addFeature(
      vehicleFeature
    );
  } else {
    vehicleFeature
      .getGeometry()
      ?.setCoordinates(projectedCoordinate);
  }

  vehicleFeature.setProperties({
    id: `vehicle-${simulationId}`,
    type: "Vehicle",
    simulationId,
    routeId,
    name: routeName,
    routeName,
    longitude,
    latitude,
    progressPercent,
    isRunning,

    currentSpeedKmh,
    maximumSpeedKmh,
    vehicleStatus,
    isWaitingAtStop,

    nextStopName,
    distanceToNextStopMeters,

    updatedDate,
  });

  vehicleFeature.changed();

  if (
    followedVehicleRouteIdRef.current === routeId
  ) {
    setFollowedVehicleData({
      routeId,
      routeName,
      longitude,
      latitude,
      progressPercent,
      isRunning,

      currentSpeedKmh,
      maximumSpeedKmh,
      vehicleStatus,
      isWaitingAtStop,

      nextStopName,
      distanceToNextStopMeters,

      updatedDate,
    });
  }

  if (
    followedVehicleRouteIdRef.current === routeId &&
    mapRef.current
  ) {
    const view = mapRef.current.getView();

    view.cancelAnimations();
    view.setCenter(projectedCoordinate);
  }
};

const getSimulationStatus = async (routeId, showLoading = true) => {
  const numericRouteId = Number(routeId);

  if (!numericRouteId) {
    setSelectedSimulationStatus(null);
    return null;
  }

  try {
    if (showLoading) setSimulationStatusLoading(true);

    const response = await axios.get(
      `${API_URL}/api/VehicleSimulation/routes/${numericRouteId}/status`,
      authHeader()
    );

    const status = response.data || null;
    setSelectedSimulationStatus(status);

    if (status && (status.isRunning ?? status.IsRunning)) {
      updateVehicleOnMap(status);
    }

    return status;
  } catch (error) {
    if (error?.response?.status === 404) {
      setSelectedSimulationStatus(null);
      return null;
    }

    console.error("Simülasyon durumu alınamadı:", error);
    setSelectedSimulationStatus(null);
    return null;
  } finally {
    if (showLoading) setSimulationStatusLoading(false);
  }
};

const openSimulationModal = async (action) => {
  const routeList = routes.length > 0 ? routes : await loadRoutes();

  if (routeList.length === 0) {
    setAuthorityPopupType("warning");
    setAuthorityMessage("Simülasyon için kullanılabilir güzergah bulunamadı.");
    setShowAuthorityPopup(true);
    return;
  }

  const firstRouteId = String(
    simulationRouteId || routeList[0]?.id || routeList[0]?.Id || ""
  );

  setSimulationAction(action);
  setSimulationRouteId(firstRouteId);
  setSimulationMenuOpen(false);
  setSimulationModalOpen(true);
  await getSimulationStatus(firstRouteId);
};

const closeSimulationModal = () => {
  if (simulationActionLoading) return;

  setSimulationModalOpen(false);
  setSelectedSimulationStatus(null);
};

const runSimulationAction = async () => {
  const routeId = Number(simulationRouteId);

  if (!routeId) {
    setAuthorityPopupType("warning");
    setAuthorityMessage("Lütfen bir güzergah seçiniz.");
    setShowAuthorityPopup(true);
    return;
  }

  try {
    setSimulationActionLoading(true);

    const endpoint =
      simulationAction === "start"
        ? `${API_URL}/api/VehicleSimulation/routes/${routeId}/start`
        : `${API_URL}/api/VehicleSimulation/routes/${routeId}/stop`;

    const response = await axios.post(endpoint, {}, authHeader());

    if (simulationAction === "start") {
      const status = response.data || (await getSimulationStatus(routeId, false));

      if (status) {
        updateVehicleOnMap(status);
        setSelectedSimulationStatus(status);
      }

      setAuthorityPopupType("success");
      setAuthorityMessage("Araç simülasyonu başarıyla başlatıldı.");
    } else {
      const vehicleFeature = vehicleSourceRef.current
        .getFeatures()
        .find((feature) => Number(feature.get("routeId")) === routeId);

      if (vehicleFeature) {
        vehicleSourceRef.current.removeFeature(vehicleFeature);
      }

      if (followedVehicleRouteIdRef.current === routeId) {
        stopFollowingVehicle();
      }

      setSelectedSimulationStatus(null);
      setAuthorityPopupType("success");
      setAuthorityMessage("Araç simülasyonu başarıyla durduruldu.");
    }

    setShowAuthorityPopup(true);
    setSimulationModalOpen(false);

    window.setTimeout(() => {
      setShowAuthorityPopup(false);
    }, 3500);
  } catch (error) {
    console.error("Simülasyon işlemi başarısız:", error);

    const message =
      typeof error.response?.data === "string"
        ? error.response.data
        : error.response?.data?.message ||
          (simulationAction === "start"
            ? "Simülasyon başlatılırken hata oluştu."
            : "Simülasyon durdurulurken hata oluştu.");

    setAuthorityPopupType("warning");
    setAuthorityMessage(message);
    setShowAuthorityPopup(true);
  } finally {
    setSimulationActionLoading(false);
  }
};

const startFollowingVehicle = async (routeId) => {
  const numericRouteId = Number(routeId);

  if (!numericRouteId || !mapRef.current) return;

  followedVehicleRouteIdRef.current = numericRouteId;
  setFollowedVehicleRouteId(numericRouteId);
  setFollowPanelLoading(true);

  const vehicleFeature = vehicleSourceRef.current
    .getFeatures()
    .find(
      (feature) =>
        Number(feature.get("routeId")) === numericRouteId
    );

  const coordinate = vehicleFeature
    ?.getGeometry()
    ?.getCoordinates();

  if (!coordinate) {
    followedVehicleRouteIdRef.current = null;
    setFollowedVehicleRouteId(null);
    setFollowPanelLoading(false);
    setAuthorityPopupType("warning");
    setAuthorityMessage(
      "Araç konumu henüz alınamadı. Birkaç saniye sonra tekrar deneyiniz."
    );
    setShowAuthorityPopup(true);

    window.setTimeout(() => {
      setShowAuthorityPopup(false);
    }, 3000);

    return;
  }

  setFollowedVehicleData({
    routeId: numericRouteId,
    routeName: vehicleFeature.get("routeName") || `Güzergah ${numericRouteId}`,
    longitude: vehicleFeature.get("longitude"),
    latitude: vehicleFeature.get("latitude"),
    progressPercent: Number(vehicleFeature.get("progressPercent") || 0),
    isRunning: Boolean(vehicleFeature.get("isRunning")),
    updatedDate: vehicleFeature.get("updatedDate"),
currentSpeedKmh: Number(
  vehicleFeature.get("currentSpeedKmh") ?? 0
),

maximumSpeedKmh: Number(
  vehicleFeature.get("maximumSpeedKmh") ?? 50
),

vehicleStatus:
  vehicleFeature.get("vehicleStatus") ?? "",

isWaitingAtStop: Boolean(
  vehicleFeature.get("isWaitingAtStop")
),
  });

  try {
    const response = await axios.get(
      `${API_URL}/api/Routes/${numericRouteId}`,
      authHeader()
    );
    setFollowedRouteDetail(response.data || null);
  } catch (error) {
    console.error("Takip güzergahı ayrıntıları alınamadı:", error);
    setFollowedRouteDetail(null);
  } finally {
    setFollowPanelLoading(false);
  }

  const view = mapRef.current.getView();
  view.cancelAnimations();
  view.setZoom(17);
  view.setCenter(coordinate);
};

const stopFollowingVehicle = () => {
  followedVehicleRouteIdRef.current = null;
  setFollowedVehicleRouteId(null);
  setFollowedVehicleData(null);
  setFollowedRouteDetail(null);
  setFollowPanelLoading(false);
};

const joinVehicleRouteGroups = async (
  connection,
  routeList
) => {
  const uniqueRouteIds = [
    ...new Set(
      (Array.isArray(routeList) ? routeList : [])
        .map((route) =>
          Number(route.id ?? route.Id ?? 0)
        )
        .filter(Boolean)
    ),
  ];

  for (const routeId of uniqueRouteIds) {
    try {
      await connection.invoke(
        "FollowRoute",
        routeId
      );
    } catch (error) {
      console.error(
        `SignalR route-${routeId} grubuna katılınamadı:`,
        error
      );
    }
  }
};

const poiDensityHeatmapLayerRef = useRef(null);

const activeSimulationVehiclesRef = useRef(
  new globalThis.Map()
);
const loadActiveVehicleStatuses = async (
  routeList
) => {
  const routeIds = [
    ...new Set(
      (Array.isArray(routeList) ? routeList : [])
        .map((route) =>
          Number(route.id ?? route.Id ?? 0)
        )
        .filter(Boolean)
    ),
  ];

  await Promise.all(
    routeIds.map(async (routeId) => {
      try {
        const response = await axios.get(
          `${API_URL}/api/VehicleSimulation/routes/${routeId}/status`,
          authHeader()
        );

        const status = response.data;

        if (
          status?.isRunning ??
          status?.IsRunning
        ) {
          updateVehicleOnMap(status);
        }
      } catch (error) {
        if (error?.response?.status !== 404) {
          console.error(
            `Güzergah ${routeId} araç durumu alınamadı:`,
            error
          );
        }
      }
    })
  );
};

  useEffect(() => {
const token = localStorage.getItem("token");

if (token) {
    const decoded = jwtDecode(token);

    console.log(decoded);

const currentUsername =
  decoded[
    "http://schemas.xmlsoap.org/ws/2005/05/identity/claims/name"
  ] ||
  decoded.name ||
  decoded.unique_name ||
  "";

setUsername(currentUsername);

// Yönetim butonu yalnızca kullanıcı adı "admin" olan hesapta görünür.
setIsAdmin(
  currentUsername.trim().toLocaleLowerCase("tr-TR") === "admin"
);

const userId =
  decoded[
    "http://schemas.xmlsoap.org/ws/2005/05/identity/claims/nameidentifier"
  ] ||
  decoded.nameid ||
  decoded.sub;

if (userId) {
  axios
    .get(
      `${API_URL}/api/UserPermissions/user/${userId}/all-permissions`,
      authHeader()
    )
    .then((res) => {
      setPermissions(res.data);
      setPermissionsLoaded(true);
    })
    .catch((err) => {
      console.error("Yetkiler alınamadı:", err);
      setPermissions([]);
      setPermissionsLoaded(true);
    });
}
}

    const vectorLayer = new VectorLayer({
      source: vectorSourceRef.current,
      zIndex: 50,
    });

    const vehicleLayer = new VectorLayer({
      source: vehicleSourceRef.current,
      zIndex: 500,
    });

    vehicleLayerRef.current = vehicleLayer;

    const map = new Map({
      target: "map",
      layers: [
        new TileLayer({ source: new OSM() }),
        vectorLayer,
        vehicleLayer,
      ],
      view: new View({
        center: fromLonLat([35.2433, 38.9637]),
        zoom: 6,
        minZoom: 3,
        maxZoom: 20,
      }),
    });

    mapRef.current = map;

    const poiWmsLayer = new TileLayer({
  source: new TileWMS({
    url: "/geoserver/mapapi/wms",
    params: {
      LAYERS: "mapapi:PoiGeoView",
      STYLES: "mapapi:poi_test_style",
      TILED: true,
      FORMAT: "image/png",
      TRANSPARENT: true,
    },
    serverType: "geoserver",
    crossOrigin: "anonymous",
  }),
  visible: false,
  opacity: 1,
  zIndex: 5,
});

    // React/OpenLayers POI ikonları her zaman GeoServer WMS katmanının üstünde kalsın.
    vectorLayer.setZIndex(50);
    poiWmsLayer.setZIndex(5);

    if (GEOSERVER_ENABLED) {
      poiWmsLayerRef.current = poiWmsLayer;
      map.addLayer(poiWmsLayer);
    }

    loadSavedGeometries();
    loadPoiCategories();

    let componentDisposed = false;

    const startVehicleSignalR = async () => {
      try {
        const routeList = await loadRoutes();

        if (componentDisposed) return;

        const connection =
          new signalR.HubConnectionBuilder()
            .withUrl(
              `${API_URL}/hubs/vehicle-simulation`,
              {
                accessTokenFactory: () =>
                  localStorage.getItem("token") || "",
              }
            )
            .withAutomaticReconnect()
            .configureLogging(
              signalR.LogLevel.Information
            )
            .build();

       connection.on(
  "VehiclePositionUpdated",
  (vehicleData) => {
    console.log(
      "🚍 GELEN ARAÇ VERİSİ:",
      vehicleData
    );

    const simulationId =
      Number(vehicleData?.simulationId);

    const routeId =
      Number(vehicleData?.routeId);

    if (simulationId && routeId) {
      if (vehicleData?.isRunning === false) {
        activeSimulationVehiclesRef.current.delete(
          simulationId
        );
      } else {
        activeSimulationVehiclesRef.current.set(
          simulationId,
          {
            simulationId,
            routeId,
            routeName:
              vehicleData?.routeName ?? "",
            updatedDate:
              vehicleData?.updatedDate ?? null,
          }
        );
      }
    }
console.log(
  "AKTİF ARAÇLAR:",
  Array.from(
    activeSimulationVehiclesRef.current.values()
  )
);
    updateVehicleOnMap(vehicleData);
  }
);

        connection.onreconnected(async () => {
          await joinVehicleRouteGroups(
            connection,
            routeList
          );
          await loadActiveVehicleStatuses(
            routeList
          );
        });

        await connection.start();

        if (componentDisposed) {
          await connection.stop();
          return;
        }

        signalRConnectionRef.current =
          connection;

        await joinVehicleRouteGroups(
          connection,
          routeList
        );

        await loadActiveVehicleStatuses(
          routeList
        );

        console.log(
          "Araç simülasyonu SignalR bağlantısı kuruldu."
        );
      } catch (error) {
        console.error(
          "Araç simülasyonu SignalR bağlantısı kurulamadı:",
          error
        );
      }
    };

    startVehicleSignalR();

    map.on("singleclick", (event) => {
  if (isDrawingRef.current) return;
  if (drawRef.current) return;

  // Rota planlama için başlangıç veya bitiş noktası seçiliyorsa
  if (routePlannerSelectionModeRef.current) {
  const clickedCoordinate = event.coordinate;
  const selectionMode = routePlannerSelectionModeRef.current;

  if (selectionMode === "start") {
    // Daha önce seçilmiş başlangıç marker'ı varsa kaldır.
    if (routePlannerStartFeatureRef.current) {
      vectorSourceRef.current.removeFeature(
        routePlannerStartFeatureRef.current
      );
    }

    const startFeature = new Feature({
      geometry: new Point(clickedCoordinate),
      type: "RoutePlannerStart",
    });

    startFeature.setStyle(
      new Style({
        image: new CircleStyle({
          radius: 10,
          fill: new Fill({
            color: "#22c55e",
          }),
          stroke: new Stroke({
            color: "#ffffff",
            width: 3,
          }),
        }),
      })
    );

    routePlannerStartFeatureRef.current = startFeature;
    vectorSourceRef.current.addFeature(startFeature);

    setRoutePlannerStartCoordinate([...clickedCoordinate]);
  }

  if (selectionMode === "end") {
    // Daha önce seçilmiş bitiş marker'ı varsa kaldır.
    if (routePlannerEndFeatureRef.current) {
      vectorSourceRef.current.removeFeature(
        routePlannerEndFeatureRef.current
      );
    }

    const endFeature = new Feature({
      geometry: new Point(clickedCoordinate),
      type: "RoutePlannerEnd",
    });

    endFeature.setStyle(
      new Style({
        image: new CircleStyle({
          radius: 10,
          fill: new Fill({
            color: "#ef4444",
          }),
          stroke: new Stroke({
            color: "#ffffff",
            width: 3,
          }),
        }),
      })
    );

    routePlannerEndFeatureRef.current = endFeature;
    vectorSourceRef.current.addFeature(endFeature);

    setRoutePlannerEndCoordinate([...clickedCoordinate]);
  }

  routePlannerSelectionModeRef.current = null;
  setRoutePlannerSelectionMode(null);

  setInfoPopupOpen(false);
  setFeatureSelectionOpen(false);

  map.getViewport().style.cursor = "";

  return;
}

  const features = [];
  const featureKeys = new Set();

  map.forEachFeatureAtPixel(
    event.pixel,
    (feature) => {
      const id = feature.get("id");
      const type =
        feature.get("type") || feature.getGeometry().getType();

      if (!id) return;

      const key = `${type}-${id}`;

      if (!featureKeys.has(key)) {
        featureKeys.add(key);
        features.push(feature);
      }
    },
    { hitTolerance: 8 }
  );

  if (features.length === 0) {
    setInfoPopupOpen(false);
    setFeatureSelectionOpen(false);
    return;
  }

  if (features.length === 1) {
    const clickedFeature = features[0];

    setSelectedFeature(clickedFeature);
    setFeatureSelectionOpen(false);
    setInfoPopupOpen(true);

    if (clickedFeature.get("type") === "POI") {
      const poiId = clickedFeature.get("id");
      loadPoiReviews(poiId);
      loadPoiPhotos(poiId);
    } else {
      setPoiReviews([]);
      setPoiAverageScore(0);
      setPoiReviewCount(0);
      setPoiPhotos([]);
    }

    return;
  }

  setClickedFeatures(features);
  setFeatureSelectionOpen(true);
});
    return () => {
      componentDisposed = true;

      if (signalRConnectionRef.current) {
        signalRConnectionRef.current
          .stop()
          .catch((error) =>
            console.error(
              "SignalR bağlantısı kapatılamadı:",
              error
            )
          );

        signalRConnectionRef.current = null;
      }

      vehicleSourceRef.current.clear();
      vehicleLayerRef.current = null;

      if (poiWmsLayerRef.current) {
        map.removeLayer(poiWmsLayerRef.current);
        poiWmsLayerRef.current = null;
      }

      if (locationAnalysisHeatmapLayerRef.current) {
        map.removeLayer(locationAnalysisHeatmapLayerRef.current);
        locationAnalysisHeatmapLayerRef.current = null;
      }

      map.setTarget(null);
    };
  }, []);
  useEffect(() => {
  routePlannerSelectionModeRef.current =
    routePlannerSelectionMode;
}, [routePlannerSelectionMode]);

useEffect(() => {
  if (!mapRef.current) {
    return;
  }

  // Durak heatmap
  if (
    stopDensityHeatmapLayerRef.current
  ) {
    mapRef.current.removeLayer(
      stopDensityHeatmapLayerRef.current
    );

    stopDensityHeatmapLayerRef.current =
      null;
  }

  // POI heatmap
  if (
    poiDensityHeatmapLayerRef.current
  ) {
    mapRef.current.removeLayer(
      poiDensityHeatmapLayerRef.current
    );

    poiDensityHeatmapLayerRef.current =
      null;
  }

  // Güzergah yoğunluğu
  if (
    routeDensityLayerRef.current
  ) {
    mapRef.current.removeLayer(
      routeDensityLayerRef.current
    );

    routeDensityLayerRef.current =
      null;
  }

  // Durak hizmet skoru
  if (
    stopServiceScoreLayerRef.current
  ) {
    mapRef.current.removeLayer(
      stopServiceScoreLayerRef.current
    );

    stopServiceScoreLayerRef.current =
      null;
  }

  if (
    activeThematicLayer ===
    "stop-density"
  ) {
    showStopDensityHeatmap();
    return;
  }

  if (
    activeThematicLayer ===
    "poi-density"
  ) {
    showPoiDensityHeatmap();
    return;
  }

  if (
    activeThematicLayer ===
    "route-density"
  ) {
    showRouteDensityMap();
    return;
  }

  if (
    activeThematicLayer ===
    "stop-service-score"
  ) {
    showStopServiceScoreMap();
  }
}, [activeThematicLayer]);


useEffect(() => {
  if (!mapRef.current) return;

  const viewport = mapRef.current.getViewport();

  if (routePlannerSelectionMode) {
    viewport.style.cursor = "crosshair";
  } else {
    viewport.style.cursor = "";
  }

  return () => {
    viewport.style.cursor = "";
  };
}, [routePlannerSelectionMode]);

  const getGeometryStyle = (colorValue) => {
    const selectedColor = colorValue || "#2563eb";

    return new Style({
      image: new CircleStyle({
        radius: 7,
        fill: new Fill({ color: selectedColor }),
        stroke: new Stroke({ color: "#ffffff", width: 2 }),
      }),
      stroke: new Stroke({
        color: selectedColor,
        width: 4,
      }),
      fill: new Fill({
        color: selectedColor + "55",
      }),
    });
  };

  const getPoiIcon = (categoryName, parentCategoryName) => {
    const category = String(categoryName || "")
      .trim()
      .toLocaleLowerCase("tr-TR");

    const parent = String(parentCategoryName || "")
      .trim()
      .toLocaleLowerCase("tr-TR");

    const iconByCategory = {
      hastane: "🏥",
      eczane: "💊",
      "sağlık ocağı": "🩺",
      "aşı merkezi": "💉",
      "diş kliniği": "🦷",
      "özel klinik": "🩺",

      kreş: "🧸",
      anaokulu: "🧸",
      ilkokul: "🏫",
      ortaokul: "🏫",
      lise: "🏫",
      üniversite: "🎓",
      "kurs merkezi": "📚",
      kütüphane: "📚",

      cafe: "☕",
      kafe: "☕",
      restoran: "🍽️",
      pastane: "🧁",
      "fast food": "🍔",
      lokanta: "🍲",
      fırın: "🥖",
      tatlıcı: "🍰",

      sinema: "🎬",
      tiyatro: "🎭",
      "oyun alanı": "🎮",
      "eğlence merkezi": "🎡",
      lunapark: "🎠",
      "gece kulübü": "🎵",
      bowling: "🎳",

      avm: "🏬",
      market: "🛒",
      süpermarket: "🛒",
      "giyim mağazası": "👕",
      "elektronik mağazası": "💻",
      kitapçı: "📖",
      kuyumcu: "💍",

      "otobüs durağı": "🚌",
      "metro istasyonu": "🚇",
      "tren garı": "🚆",
      havalimanı: "✈️",
      "taksi durağı": "🚕",
      otopark: "🅿️",
      "akaryakıt istasyonu": "⛽",

      belediye: "🏛️",
      kaymakamlık: "🏛️",
      valilik: "🏛️",
      "polis merkezi": "🚓",
      itfaiye: "🚒",
      postane: "📮",
      adliye: "⚖️",

      otel: "🏨",
      pansiyon: "🛏️",
      apart: "🏢",
      "öğrenci yurdu": "🏠",
      "kamp alanı": "⛺",

      "spor salonu": "🏋️",
      stadyum: "🏟️",
      "halı saha": "⚽",
      "yüzme havuzu": "🏊",
      "tenis kortu": "🎾",
      "basketbol sahası": "🏀",

      müze: "🏛️",
      "tarihi yer": "🏺",
      anıt: "🗿",
      "seyir terası": "🔭",
      "turizm danışma": "ℹ️",
      "ören yeri": "🏺",
    };

    const iconByParent = {
      sağlık: "🏥",
      eğitim: "🏫",
      "yeme içme": "🍽️",
      eğlence: "🎭",
      alışveriş: "🛍️",
      ulaşım: "🚏",
      kamu: "🏛️",
      konaklama: "🏨",
      spor: "⚽",
      turizm: "🗺️",
    };

    return iconByCategory[category] || iconByParent[parent] || "📍";
  };

  const getPoiMainCategoryColor = (parentCategoryName) => {
    const parent = String(parentCategoryName || "")
      .trim()
      .toLocaleLowerCase("tr-TR");

    const colorByParentCategory = {
      sağlık: "#ef4444",
      eğitim: "#3b82f6",
      "yeme içme": "#f97316",
      eğlence: "#8b5cf6",
      alışveriş: "#ec4899",
      ulaşım: "#eab308",
      kamu: "#1e40af",
      konaklama: "#92400e",
      spor: "#22c55e",
      turizm: "#06b6d4",
    };

    return colorByParentCategory[parent] || "#64748b";
  };

  const getPoiStyle = (categoryName, parentCategoryName) => {
    const icon = getPoiIcon(categoryName, parentCategoryName);
    const backgroundColor =
      getPoiMainCategoryColor(parentCategoryName);

    return new Style({
      image: new CircleStyle({
        radius: 18,
        fill: new Fill({
          color: backgroundColor,
        }),
        stroke: new Stroke({
          color: "#ffffff",
          width: 3,
        }),
      }),
      text: new Text({
        text: icon,
        font: '19px "Segoe UI Emoji", "Apple Color Emoji", sans-serif',
        textAlign: "center",
        textBaseline: "middle",
        offsetY: 1,
      }),
      zIndex: 50,
    });
  };

  const getCoordinateInfo = (geometry, type) => {
    const coordinates = geometry.getCoordinates();

    if (type === "Point") {
      return `Koordinat: ${coordinates[0].toFixed(6)}, ${coordinates[1].toFixed(6)}`;
    }

    if (type === "LineString") {
      const start = coordinates[0];
      const end = coordinates[coordinates.length - 1];

      return `Başlangıç: ${start[0].toFixed(6)}, ${start[1].toFixed(6)} | Bitiş: ${end[0].toFixed(6)}, ${end[1].toFixed(6)}`;
    }

    if (type === "Polygon") {
      const points = coordinates[0];
      const first = points[0];

      return `Köşe sayısı: ${points.length - 1} | İlk nokta: ${first[0].toFixed(6)}, ${first[1].toFixed(6)}`;
    }

    return "";
  };

  
const loadPoiCategories = async () => {
  try {
    const response = await axios.get(
      `${API_URL}/api/PoiCategories`,
      authHeader()
    );

    const activeCategories = Array.isArray(response.data)
      ? response.data.filter((category) => category.isActive)
      : [];

    setPoiCategories(activeCategories);
  } catch (error) {
    console.error("POI kategorileri alınamadı:", error);
    setPoiCategories([]);
  }
};

const loadSavedPois = async () => {
  try {
    const response = await axios.get(
      `${API_URL}/api/Pois`,
      authHeader()
    );

    const pois = Array.isArray(response.data) ? response.data : [];
    const wktFormat = new WKT();

    pois.forEach((poi) => {
      if (!poi.wkt) return;

      const alreadyExists = vectorSourceRef.current
        .getFeatures()
        .some(
          (feature) =>
            feature.get("type") === "POI" &&
            Number(feature.get("id")) === Number(poi.id)
        );

      if (alreadyExists) return;

      const feature = wktFormat.readFeature(poi.wkt, {
        dataProjection: "EPSG:4326",
        featureProjection: "EPSG:3857",
      });

      const mainCategoryName =
        poi.parentCategoryName ||
        poi.mainCategoryName ||
        poi.parentName ||
        poi.mainCategory ||
        "";

     if (layerVisibility.POI) {
  feature.setStyle(
    getPoiStyle(poi.categoryName, mainCategoryName)
  );
} else {
  feature.setStyle(new Style({}));
}
      feature.setProperties({
        id: poi.id,
        type: "POI",
        name: poi.name,
        categoryId: poi.categoryId,
        categoryName: poi.categoryName,
        parentCategoryName: mainCategoryName,
        workingHours: poi.workingHours,
        username: poi.username,
        userId: poi.userId,
        createdDate: poi.createdDate,
      });

      vectorSourceRef.current.addFeature(feature);
    });
  } catch (error) {
    console.error("POI kayıtları yüklenemedi:", error);
  }
};

const getRouteLineStyle = (routeColor = "#7c3aed") => {
  const selectedColor = routeColor || "#7c3aed";

  return new Style({
    stroke: new Stroke({
      color: selectedColor,
      width: 6,
      lineCap: "round",
      lineJoin: "round",
    }),
    zIndex: 60,
  });
};

const getStopStyle = (routeColor = "#7c3aed") => {
  return new Style({
    image: new CircleStyle({
      radius: 13,
      fill: new Fill({ color: routeColor || "#7c3aed" }),
      stroke: new Stroke({ color: "#ffffff", width: 3 }),
    }),
    text: new Text({
      text: "🚏",
      font: '15px "Segoe UI Emoji", "Apple Color Emoji", sans-serif',
      textAlign: "center",
      textBaseline: "middle",
      offsetY: 1,
    }),
    zIndex: 70,
  });
};

const loadRoutes = async () => {
  try {
    const response = await axios.get(
      `${API_URL}/api/Routes`,
      authHeader()
    );

    const routeList = Array.isArray(response.data) ? response.data : [];
    setRoutes(routeList);

    if (
      selectedRouteId &&
      !routeList.some(
        (route) => Number(route.id ?? route.Id) === Number(selectedRouteId)
      )
    ) {
      setSelectedRouteId("");
    }

    return routeList;
  } catch (error) {
    console.error("Güzergahlar yüklenemedi:", error);
    setRoutes([]);
    return [];
  }
};

const loadSavedStops = async () => {
  try {
    const [stopsResponse, routesResponse] = await Promise.all([
      axios.get(
        `${API_URL}/api/Stops`,
        authHeader()
      ),
      axios.get(
        `${API_URL}/api/Routes`,
        authHeader()
      ),
    ]);

    const stops = Array.isArray(stopsResponse.data)
      ? stopsResponse.data
      : [];

    const routeList = Array.isArray(routesResponse.data)
      ? routesResponse.data
      : [];

    setRoutes(routeList);

    const wktFormat = new WKT();

    // Yalnızca mevcut durak ve güzergah çizgilerini temizler.
    vectorSourceRef.current
      .getFeatures()
      .filter((feature) =>
        ["Stop", "RouteLine"].includes(feature.get("type"))
      )
      .forEach((feature) => {
        vectorSourceRef.current.removeFeature(feature);
      });

    // Durak noktalarını mevcut görünümü bozmadan tekrar ekler.
    stops.forEach((stop) => {
      const stopId = stop.id ?? stop.Id;
      const stopWkt = stop.wkt ?? stop.Wkt;
      const routeId = Number(
        stop.routeId ?? stop.RouteId ?? 0
      );

      if (!stopId || !stopWkt || !routeId) return;

      const matchedRoute = routeList.find(
        (route) =>
          Number(route.id ?? route.Id) === routeId
      );

      const routeName =
        stop.routeName ??
        stop.RouteName ??
        matchedRoute?.name ??
        matchedRoute?.Name ??
        "";

      const routeColor =
        stop.routeColor ??
        stop.RouteColor ??
        matchedRoute?.color ??
        matchedRoute?.Color ??
        "#7c3aed";

      const orderNumber = Number(
        stop.orderNumber ??
          stop.OrderNumber ??
          0
      );

      const stopFeature = wktFormat.readFeature(
        stopWkt,
        {
          dataProjection: "EPSG:4326",
          featureProjection: "EPSG:3857",
        }
      );

      stopFeature.setStyle(
        getStopStyle(routeColor)
      );

      stopFeature.setProperties({
        id: stopId,
        type: "Stop",
        name: stop.name ?? stop.Name ?? "",
        routeId,
        routeName,
        routeColor,
        orderNumber,
        userId: stop.userId ?? stop.UserId,
        username:
          stop.username ??
          stop.Username ??
          "",
        createdDate:
          stop.createdDate ??
          stop.CreatedDate,
      });

      vectorSourceRef.current.addFeature(
        stopFeature
      );
    });

    // Sadece OSRM tarafından oluşturulmuş RouteWkt rotalarını çizer.
    // RouteWkt boşsa durakları düz çizgiyle bağlamaz.
    routeList.forEach((route) => {
      const routeId = Number(
        route.id ?? route.Id ?? 0
      );

      const routeWkt =
        route.routeWkt ??
        route.RouteWkt ??
        "";

      if (!routeId || !routeWkt) return;

      const routeName =
        route.name ??
        route.Name ??
        "";

      const routeColor =
        route.color ??
        route.Color ??
        "#7c3aed";

      try {
        const routeFeature =
          wktFormat.readFeature(routeWkt, {
            dataProjection: "EPSG:4326",
            featureProjection: "EPSG:3857",
          });

        routeFeature.setStyle(
          getRouteLineStyle(routeColor)
        );

   routeFeature.setProperties({
  id: `route-${routeId}`,
  type: "RouteLine",
  routeId,
  name: routeName,
  routeName,
  routeColor,
  color: routeColor,

  dailyTripCount: Number(
    route.dailyTripCount ??
      route.DailyTripCount ??
      0
  ),

  stopCount: Number(
    route.stopCount ??
      route.StopCount ??
      0
  ),

  distanceMeters:
    route.distanceMeters ??
    route.DistanceMeters ??
    null,

  durationSeconds:
    route.durationSeconds ??
    route.DurationSeconds ??
    null,

  routeUpdatedDate:
    route.routeUpdatedDate ??
    route.RouteUpdatedDate ??
    null,
});

        vectorSourceRef.current.addFeature(
          routeFeature
        );
      } catch (routeError) {
        console.error(
          `Güzergah ${routeId} RouteWkt çizilemedi:`,
          routeError
        );
      }
    });
  } catch (error) {
    console.error(
      "Duraklar ve OSRM güzergahları yüklenemedi:",
      error
    );
  }
};

const loadSavedGeometries = async () => {
  try {
    vectorSourceRef.current.clear();

    const token = localStorage.getItem("token");
    const decoded = token ? jwtDecode(token) : null;

    const currentUserId = decoded
      ? Number(
          decoded[
            "http://schemas.xmlsoap.org/ws/2005/05/identity/claims/nameidentifier"
          ] ||
            decoded.nameid ||
            decoded.sub
        )
      : null;

    const geoJsonFormat = new GeoJSON();

    const getWfsUrl = (layerName) =>
      `/geoserver/mapapi/ows?service=WFS&version=1.0.0&request=GetFeature&typeName=mapapi:${layerName}&outputFormat=application/json`;

    if (!GEOSERVER_ENABLED) {
      // Canlı ortam: GeoServer yok, çizimler doğrudan API'den yüklenir.
      const wktFormat = new WKT();
      const res = await axios.get(`${API_URL}/api/Geometry/all`, authHeader());
      const data = res.data || {};
      const all = [
        ...(data.points || []),
        ...(data.lines || []),
        ...(data.polygons || []),
      ];

      all.forEach((item) => {
        if (!item?.wkt) return;
        const feature = wktFormat.readFeature(item.wkt, {
          dataProjection: "EPSG:4326",
          featureProjection: "EPSG:3857",
        });
        const geometry = feature.getGeometry();
        if (!geometry) return;

        feature.setStyle(getGeometryStyle(item.color));
        feature.setProperties({
          id: item.id?.toString(),
          name: item.name,
          color: item.color,
          note: item.note,
          coordinateInfo: item.coordinateInfo,
          createdDate: item.createdDate,
          type: geometry.getType(),
          userId: Number(item.userId),
        });
        vectorSourceRef.current.addFeature(feature);
      });

      await loadSavedPois();
      await loadSavedStops();
      updateUserStats();
      return;
    }

    const [pointsRes, linesRes, polygonsRes] = await Promise.all([
      axios.get(getWfsUrl("Points")),
      axios.get(getWfsUrl("Lines")),
      axios.get(getWfsUrl("Polygons")),
    ]);

    const addGeoServerFeatures = (geojsonData) => {
      const features = geoJsonFormat.readFeatures(geojsonData, {
        dataProjection: "EPSG:4326",
        featureProjection: "EPSG:3857",
      });

      features.forEach((feature) => {
        const userId = Number(feature.get("UserId"));

        if (currentUserId && userId !== currentUserId) return;

        const geometry = feature.getGeometry();

        if (!geometry) {
          console.warn("Geometry boş geldi, bu kayıt atlandı:", feature);
          return;
        }

        const geometryType = geometry.getType();
        const rawId = feature.get("Id") || feature.getId();

        feature.setStyle(getGeometryStyle(feature.get("Color")));

        feature.setProperties({
          id: rawId?.toString().split(".").pop(),
          name: feature.get("Name"),
          color: feature.get("Color"),
          note: feature.get("Note"),
          coordinateInfo: feature.get("CoordinateInfo"),
          createdDate: feature.get("CreatedDate"),
          type: geometryType,
          userId: userId,
        });

        vectorSourceRef.current.addFeature(feature);
      });
    };

    addGeoServerFeatures(pointsRes.data);
    addGeoServerFeatures(linesRes.data);
    addGeoServerFeatures(polygonsRes.data);

    await loadSavedPois();
    await loadSavedStops();
    updateUserStats();
  } catch (error) {
    console.error("GeoServer çizimleri yüklenemedi:", error);
  }
};

const startDrawing = (type) => {
  isDrawingRef.current = true;

  setActiveTool(type);
  setInfoPopupOpen(false);
  setPopupOpen(false);
  setSelectedFeature(null);

  if (drawRef.current) {
    mapRef.current.removeInteraction(drawRef.current);
    drawRef.current = null;
  }

  const draw = new Draw({
    source: vectorSourceRef.current,
    type: type,
    maxPoints: type === "LineString" ? 2 : undefined,
  });

  drawRef.current = draw;
  mapRef.current.addInteraction(draw);

  draw.on("drawend", (event) => {
    const feature = event.feature;
    const geometry = feature.getGeometry().clone();

    if (drawRef.current) {
      mapRef.current.removeInteraction(drawRef.current);
      drawRef.current = null;
    }

    setTimeout(() => {
      isDrawingRef.current = false;
    }, 300);

    geometry.transform("EPSG:3857", "EPSG:4326");

    const wktFormat = new WKT();
    const wkt = wktFormat.writeGeometry(geometry);

    let url = "";

    if (type === "Point") {
      url = `${API_URL}/api/Geometry/point`;
    } else if (type === "LineString") {
      url = `${API_URL}/api/Geometry/line`;
    } else if (type === "Polygon") {
      url = `${API_URL}/api/Geometry/polygon`;
    }

    setPendingData({
      type,
      url,
      wkt,
      coordinateInfo: getCoordinateInfo(geometry, type),
      feature,
    });

    setName("");
    setColor("#2563eb");
    setNote("");
    setPopupOpen(true);
  });
};
const startPoiDrawing = async () => {
  isDrawingRef.current = true;

  setActiveTool("POI");
  setInfoPopupOpen(false);
  setPopupOpen(false);
  setPoiPopupOpen(false);
  setSelectedFeature(null);

  await loadPoiCategories();

  if (drawRef.current) {
    mapRef.current.removeInteraction(drawRef.current);
    drawRef.current = null;
  }

  const draw = new Draw({
    source: vectorSourceRef.current,
    type: "Point",
  });

  drawRef.current = draw;
  mapRef.current.addInteraction(draw);

  draw.on("drawend", (event) => {
    const feature = event.feature;

    if (drawRef.current) {
      mapRef.current.removeInteraction(drawRef.current);
      drawRef.current = null;
    }

    window.setTimeout(() => {
      isDrawingRef.current = false;
    }, 300);

    const geometry = feature.getGeometry().clone();
    geometry.transform("EPSG:3857", "EPSG:4326");

    const wktFormat = new WKT();
    const wkt = wktFormat.writeGeometry(geometry);

    feature.setStyle(getPoiStyle());

    setPendingPoiFeature(feature);
    setPendingPoiWkt(wkt);
    setPoiName("");
    setPoiMainCategoryId("");
    setPoiCategoryId("");
    setPoiOpeningTime("09:00");
    setPoiClosingTime("18:00");
    setPoiPopupOpen(true);
  });
};

const startStopDrawing = async () => {
  if (!hasPermission("Stop.Create")) {
    setAuthorityPopupType("warning");
    setAuthorityMessage("Durak ekleme yetkiniz bulunmuyor.");
    setShowAuthorityPopup(true);
    return;
  }

  if (!mapRef.current) return;

  const routeList = await loadRoutes();

  if (routeList.length === 0) {
    setAuthorityPopupType("warning");
    setAuthorityMessage(
      "Durak ekleyebilmek için önce bir güzergah oluşturmalısınız."
    );
    setShowAuthorityPopup(true);
    return;
  }

  isDrawingRef.current = true;
  setActiveTool("Stop");
  setInfoPopupOpen(false);
  setPopupOpen(false);
  setPoiPopupOpen(false);
  setStopPopupOpen(false);
  setSelectedFeature(null);

  if (drawRef.current) {
    mapRef.current.removeInteraction(drawRef.current);
    drawRef.current = null;
  }

  const draw = new Draw({
    source: vectorSourceRef.current,
    type: "Point",
  });

  drawRef.current = draw;
  mapRef.current.addInteraction(draw);

  draw.on("drawend", (event) => {
    const feature = event.feature;

    if (drawRef.current) {
      mapRef.current.removeInteraction(drawRef.current);
      drawRef.current = null;
    }

    window.setTimeout(() => {
      isDrawingRef.current = false;
    }, 300);

    const geometry = feature.getGeometry().clone();
    geometry.transform("EPSG:3857", "EPSG:4326");

    const wkt = new WKT().writeGeometry(geometry);
    const selectedRoute = routeList.find(
      (route) =>
        Number(route.id ?? route.Id) === Number(selectedRouteId)
    );

    feature.setStyle(
      getStopStyle(selectedRoute?.color ?? selectedRoute?.Color ?? "#7c3aed")
    );

    setPendingStopFeature(feature);
    setPendingStopWkt(wkt);
    setStopName("");
    setStopPopupOpen(true);
  });
};

const startAnalysisPolygonDrawing = () => {
  if (!mapRef.current) return;

  isDrawingRef.current = true;

  setLocationAnalysisOpen(false);
  setIsDrawingAnalysisArea(true);
  setActiveTool("LocationAnalysisPolygon");
  setInfoPopupOpen(false);
  setPopupOpen(false);
  setSelectedFeature(null);

  if (drawRef.current) {
    mapRef.current.removeInteraction(drawRef.current);
    drawRef.current = null;
  }

  if (analysisPolygon) {
    vectorSourceRef.current.removeFeature(analysisPolygon);
    setAnalysisPolygon(null);
    setAnalysisPolygonWkt("");
  }

  const draw = new Draw({
    source: vectorSourceRef.current,
    type: "Polygon",
  });

  drawRef.current = draw;
  mapRef.current.addInteraction(draw);

  draw.on("drawend", (event) => {
    const feature = event.feature;

    if (drawRef.current) {
      mapRef.current.removeInteraction(drawRef.current);
      drawRef.current = null;
    }

    feature.setStyle(
      new Style({
        stroke: new Stroke({
          color: "#38bdf8",
          width: 3,
        }),
        fill: new Fill({
          color: "rgba(56, 189, 248, 0.18)",
        }),
      })
    );

    feature.setProperties({
      type: "LocationAnalysisPolygon",
    });

    const geometry = feature.getGeometry().clone();
    geometry.transform("EPSG:3857", "EPSG:4326");

    const wkt = new WKT().writeGeometry(geometry);

    setAnalysisPolygon(feature);
    setAnalysisPolygonWkt(wkt);
    setIsDrawingAnalysisArea(false);
    setActiveTool("");

    window.setTimeout(() => {
      isDrawingRef.current = false;
      setLocationAnalysisOpen(true);
    }, 250);
  });
};

  const startInventoryAnalysis = () => {
  isDrawingRef.current = true;

  setActiveTool("InventoryAnalysis");
  setInfoPopupOpen(false);
  setPopupOpen(false);
  setSelectedFeature(null);
  setAnalysisResult(null);

  if (drawRef.current) {
    mapRef.current.removeInteraction(drawRef.current);
    drawRef.current = null;
  }

  if (analysisFeature) {
    vectorSourceRef.current.removeFeature(analysisFeature);
    setAnalysisFeature(null);
  }

  const draw = new Draw({
    source: vectorSourceRef.current,
    type: "Polygon",
  });

  drawRef.current = draw;
  mapRef.current.addInteraction(draw);

  draw.on("drawend", (event) => {
    const polygonFeature = event.feature;

    if (drawRef.current) {
      mapRef.current.removeInteraction(drawRef.current);
      drawRef.current = null;
    }

    setTimeout(() => {
      isDrawingRef.current = false;
    }, 300);

    polygonFeature.setStyle(
      new Style({
        stroke: new Stroke({
          color: "#ff0000",
          width: 3,
        }),
        fill: new Fill({
          color: "#ff000033",
        }),
      })
    );

    polygonFeature.setProperties({
      type: "AnalysisPolygon",
    });

    const result = getPolygonAnalysis(polygonFeature);

    setAnalysisFeature(polygonFeature);
    setAnalysisResult(result);
  });
};






const getPolygonAnalysis = (polygonFeature) => {
  const analysisGeometry = polygonFeature.getGeometry();
  const analysisExtent = analysisGeometry.getExtent();

  const selectedId = polygonFeature.get("id");
  const selectedType = polygonFeature.get("type");

  let pointCount = 0;
  let lineCount = 0;
  let polygonCount = 0;

  const countedItems = new Set();

  vectorSourceRef.current.getFeatures().forEach((feature) => {
    if (feature === polygonFeature) return;

    const geometry = feature.getGeometry();
    if (!geometry) return;

    const id = feature.get("id");
    const type = feature.get("type") || geometry.getType();

    if (!id) return;
    if (id === selectedId && type === selectedType) return;
    if (
      type === "AnalysisPolygon" ||
      type === "LocationAnalysisPolygon" ||
      type === "GeoAuthorityDisplay"
    ) {
      return;
    }

    const uniqueKey = `${type}-${id}`;
    if (countedItems.has(uniqueKey)) return;

    if (!geometry.intersectsExtent(analysisExtent)) return;

    if (type === "Point") {
      if (analysisGeometry.intersectsCoordinate(geometry.getCoordinates())) {
        pointCount++;
        countedItems.add(uniqueKey);
      }
    } else if (type === "LineString") {
      const lineCoords = geometry.getCoordinates();

      const lineIntersectsPolygon = lineCoords.some((coord) =>
        analysisGeometry.intersectsCoordinate(coord)
      );

      if (lineIntersectsPolygon) {
        lineCount++;
        countedItems.add(uniqueKey);
      }
    } else if (type === "Polygon") {
      const targetCoords = geometry.getCoordinates()[0];

      const hasTargetCornerInsideAnalysis = targetCoords.some((coord) =>
        analysisGeometry.intersectsCoordinate(coord)
      );

      const analysisCoords = analysisGeometry.getCoordinates()[0];

      const hasAnalysisCornerInsideTarget = analysisCoords.some((coord) =>
        geometry.intersectsCoordinate(coord)
      );

      if (hasTargetCornerInsideAnalysis || hasAnalysisCornerInsideTarget) {
        polygonCount++;
        countedItems.add(uniqueKey);
      }
    }
  });

  return {
    pointCount,
    lineCount,
    polygonCount,
    total: pointCount + lineCount + polygonCount,
  };
};






  const saveGeometry = async () => {
    if (!name.trim()) {
      alert("Lütfen isim giriniz.");
      return;
    }

    pendingData.feature.setStyle(getGeometryStyle(color));

try {
  const response = await axios.post(
    pendingData.url,
    {
      wkt: pendingData.wkt,
      name: name,
      color: color,
      note: note,
      coordinateInfo: pendingData.coordinateInfo,
    },
    authHeader()
  );

  pendingData.feature.setProperties({
    id: response.data.id,
    name: name,
    color: color,
    note: note,
    coordinateInfo: pendingData.coordinateInfo,
    createdDate: response.data.createdDate,
    type: pendingData.type,
  });

  setPopupOpen(false);
  setPendingData(null);
  setActiveTool("");

  updateUserStats();

  alert("Çizim başarıyla kaydedildi.");
}  catch (error) {
  console.error("Çizim kaydedilemedi:", error);

  if (pendingData?.feature) {
    vectorSourceRef.current.removeFeature(pendingData.feature);
  }

  setPopupOpen(false);
  setPendingData(null);
  setActiveTool("");

  setAuthorityPopupType("warning");
  setAuthorityMessage(
    error.response?.data ||
      "Çizim kaydedilirken hata oluştu."
  );
  setShowAuthorityPopup(true);

  setTimeout(() => {
    setShowAuthorityPopup(false);
  }, 4000);
}

  };
const savePoi = async () => {
  if (!poiName.trim()) {
    setAuthorityPopupType("warning");
    setAuthorityMessage("Lütfen POI adını giriniz.");
    setShowAuthorityPopup(true);
    return;
  }

  if (!poiMainCategoryId) {
    setAuthorityPopupType("warning");
    setAuthorityMessage("Lütfen ana kategori seçiniz.");
    setShowAuthorityPopup(true);
    return;
  }

  if (!poiCategoryId) {
    setAuthorityPopupType("warning");
    setAuthorityMessage("Lütfen alt kategori seçiniz.");
    setShowAuthorityPopup(true);
    return;
  }

  if (!pendingPoiFeature || !pendingPoiWkt) {
    setAuthorityPopupType("warning");
    setAuthorityMessage("POI konumu bulunamadı.");
    setShowAuthorityPopup(true);
    return;
  }

  try {
    const response = await axios.post(
      `${API_URL}/api/Pois`,
      {
        name: poiName.trim(),
        categoryId: Number(poiCategoryId),
        workingHours: `${poiOpeningTime} - ${poiClosingTime}`,
        wkt: pendingPoiWkt,
      },
      authHeader()
    );

    const selectedCategory = poiCategories.find(
      (category) => Number(category.id) === Number(poiCategoryId)
    );

    const parentCategory = selectedCategory?.parentCategoryId
      ? poiCategories.find(
          (category) => Number(category.id) === Number(selectedCategory.parentCategoryId)
        )
      : null;

    pendingPoiFeature.setStyle(
      getPoiStyle(
        selectedCategory?.name,
        selectedCategory?.parentCategoryName || parentCategory?.name
      )
    );
    pendingPoiFeature.setProperties({
      id: response.data.id,
      type: "POI",
      name: poiName.trim(),
      categoryId: Number(poiCategoryId),
      categoryName: selectedCategory?.name || "",
      parentCategoryName:
        selectedCategory?.parentCategoryName || parentCategory?.name || null,
      workingHours: `${poiOpeningTime} - ${poiClosingTime}`,
      username,
      createdDate: response.data.createdDate,
    });

    setPoiPopupOpen(false);
    setPendingPoiFeature(null);
    setPendingPoiWkt("");
    setActiveTool("");

    setAuthorityPopupType("success");
    setAuthorityMessage("POI başarıyla kaydedildi.");
    setShowAuthorityPopup(true);

    window.setTimeout(() => {
      setShowAuthorityPopup(false);
    }, 3000);
  } catch (error) {
    console.error("POI kaydedilemedi:", error);

    if (pendingPoiFeature) {
      vectorSourceRef.current.removeFeature(pendingPoiFeature);
    }

    setPoiPopupOpen(false);
    setPendingPoiFeature(null);
    setPendingPoiWkt("");
    setActiveTool("");

    setAuthorityPopupType("warning");
    setAuthorityMessage(
      typeof error.response?.data === "string"
        ? error.response.data
        : "POI kaydedilirken bir hata oluştu."
    );
    setShowAuthorityPopup(true);
  }
};

const saveStop = async () => {
  if (!hasPermission("Stop.Create")) {
    setAuthorityPopupType("warning");
    setAuthorityMessage("Durak ekleme yetkiniz bulunmuyor.");
    setShowAuthorityPopup(true);
    return;
  }

  if (!stopName.trim()) {
    setAuthorityPopupType("warning");
    setAuthorityMessage("Lütfen durak adını giriniz.");
    setShowAuthorityPopup(true);
    return;
  }

  if (!selectedRouteId) {
    setAuthorityPopupType("warning");
    setAuthorityMessage("Lütfen güzergah seçiniz.");
    setShowAuthorityPopup(true);
    return;
  }

  if (!pendingStopFeature || !pendingStopWkt) {
    setAuthorityPopupType("warning");
    setAuthorityMessage("Durak konumu bulunamadı.");
    setShowAuthorityPopup(true);
    return;
  }

  try {
    setStopSaving(true);

    const response = await axios.post(
      `${API_URL}/api/Stops`,
      {
        name: stopName.trim(),
        routeId: Number(selectedRouteId),
        wkt: pendingStopWkt,
      },
      authHeader()
    );

    const selectedRoute = routes.find(
      (route) =>
        Number(route.id ?? route.Id) === Number(selectedRouteId)
    );

    const routeName = selectedRoute?.name ?? selectedRoute?.Name ?? "";
    const routeColor =
      selectedRoute?.color ?? selectedRoute?.Color ?? "#7c3aed";

    pendingStopFeature.setStyle(getStopStyle(routeColor));
    pendingStopFeature.setProperties({
      id: response.data?.id ?? response.data?.Id,
      type: "Stop",
      name: stopName.trim(),
      routeId: Number(selectedRouteId),
      routeName,
      routeColor,
      orderNumber: response.data?.orderNumber ?? response.data?.OrderNumber,
      username,
      createdDate: response.data?.createdDate ?? response.data?.CreatedDate,
    });

    setStopPopupOpen(false);
    setPendingStopFeature(null);
    setPendingStopWkt("");
    setStopName("");
    setActiveTool("");

    await loadRoutes();
    await loadSavedStops();

    setAuthorityPopupType("success");
    setAuthorityMessage("Durak başarıyla kaydedildi.");
    setShowAuthorityPopup(true);

    window.setTimeout(() => {
      setShowAuthorityPopup(false);
    }, 3000);
  } catch (error) {
    console.error("Durak kaydedilemedi:", error);

    if (pendingStopFeature) {
      vectorSourceRef.current.removeFeature(pendingStopFeature);
    }

    setStopPopupOpen(false);
    setPendingStopFeature(null);
    setPendingStopWkt("");
    setStopName("");
    setActiveTool("");

    setAuthorityPopupType("warning");
    setAuthorityMessage(
      typeof error.response?.data === "string"
        ? error.response.data
        : error.response?.data?.message ||
          "Durak kaydedilirken bir hata oluştu."
    );
    setShowAuthorityPopup(true);
  } finally {
    setStopSaving(false);
  }
};

const cancelStopPopup = () => {
  if (pendingStopFeature) {
    vectorSourceRef.current.removeFeature(pendingStopFeature);
  }

  setStopPopupOpen(false);
  setPendingStopFeature(null);
  setPendingStopWkt("");
  setStopName("");
  setActiveTool("");
};

const applyPoiFilter = () => {
  const selectedMainCategory = poiCategories.find(
    (category) =>
      Number(category.id) === Number(poiFilterMainCategoryId)
  );

  const selectedMainCategoryName = String(
    selectedMainCategory?.name || ""
  )
    .trim()
    .toLocaleLowerCase("tr-TR");

  let cqlFilter = "INCLUDE";

  if (poiFilterCategoryId) {
    const selectedSubCategory = poiCategories.find(
      (category) =>
        Number(category.id) === Number(poiFilterCategoryId)
    );

    if (selectedSubCategory?.name) {
      const safeCategoryName = String(selectedSubCategory.name).replace(
        /'/g,
        "''"
      );

      cqlFilter = `"CategoryName" = '${safeCategoryName}'`;
    }
  } else if (poiFilterMainCategoryId && selectedMainCategory?.name) {
    const safeMainCategoryName = String(selectedMainCategory.name).replace(
      /'/g,
      "''"
    );

    cqlFilter = `"MainCategoryName" = '${safeMainCategoryName}'`;
  }

  if (poiWmsLayerRef.current) {
    poiWmsLayerRef.current.getSource().updateParams({
      CQL_FILTER: cqlFilter,
      _refresh: Date.now(),
    });
  }

  const visiblePoiFeatures = [];

  vectorSourceRef.current.getFeatures().forEach((feature) => {
    if (feature.get("type") !== "POI") return;

    const featureCategoryId = Number(feature.get("categoryId"));
    const featureParentCategoryName = String(
      feature.get("parentCategoryName") || ""
    )
      .trim()
      .toLocaleLowerCase("tr-TR");

    let visible = true;

    if (poiFilterCategoryId) {
      visible =
        featureCategoryId === Number(poiFilterCategoryId);
    } else if (poiFilterMainCategoryId) {
      visible =
        featureParentCategoryName === selectedMainCategoryName;
    }

    if (visible && layerVisibility.POI) {
      feature.setStyle(
        getPoiStyle(
          feature.get("categoryName"),
          feature.get("parentCategoryName")
        )
      );

      visiblePoiFeatures.push(feature);
    } else {
      feature.setStyle(new Style({}));
    }
  });

  setPoiFilterOpen(false);

  if (!mapRef.current || visiblePoiFeatures.length === 0) {
    setAuthorityPopupType("warning");
    setAuthorityMessage("Seçilen filtreye uygun POI kaydı bulunamadı.");
    setShowAuthorityPopup(true);

    window.setTimeout(() => {
      setShowAuthorityPopup(false);
    }, 3000);

    return;
  }

  if (visiblePoiFeatures.length === 1) {
    const geometry = visiblePoiFeatures[0].getGeometry();

    if (geometry) {
      mapRef.current.getView().animate({
        center: geometry.getCoordinates(),
        zoom: 16,
        duration: 800,
      });
    }

    return;
  }

  const filteredExtent = createEmpty();

  visiblePoiFeatures.forEach((feature) => {
    const geometry = feature.getGeometry();

    if (geometry) {
      extend(filteredExtent, geometry.getExtent());
    }
  });

  if (!isEmpty(filteredExtent)) {
    mapRef.current.getView().fit(filteredExtent, {
      padding: [120, 120, 120, 120],
      duration: 800,
      maxZoom: 15,
    });
  }
};

const clearPoiFilter = () => {
  setPoiFilterMainCategoryId("");
  setPoiFilterCategoryId("");

  if (poiWmsLayerRef.current) {
    poiWmsLayerRef.current.getSource().updateParams({
      CQL_FILTER: "INCLUDE",
      _refresh: Date.now(),
    });
  }

  vectorSourceRef.current.getFeatures().forEach((feature) => {
    if (feature.get("type") !== "POI") return;

    if (layerVisibility.POI) {
      feature.setStyle(
        getPoiStyle(
          feature.get("categoryName"),
          feature.get("parentCategoryName")
        )
      );
    } else {
      feature.setStyle(new Style({}));
    }
  });

  setPoiFilterOpen(false);
};

const cancelPoiPopup = () => {
  if (pendingPoiFeature) {
    vectorSourceRef.current.removeFeature(pendingPoiFeature);
  }

  setPoiPopupOpen(false);
  setPendingPoiFeature(null);
  setPendingPoiWkt("");
  setPoiName("");
  setPoiMainCategoryId("");
  setPoiCategoryId("");
  setActiveTool("");
};

const startEditFeature = () => {
  if (!selectedFeature) return;

  setEditName(selectedFeature.get("name") || "");
  setEditColor(selectedFeature.get("color") || "#2563eb");
  setEditNote(selectedFeature.get("note") || "");

  setIsEditingInfo(true);
};

const startLocationEdit = () => {
  if (!selectedFeature || !mapRef.current) return;

  setIsEditingInfo(false);

  if (drawRef.current) {
    mapRef.current.removeInteraction(drawRef.current);
    drawRef.current = null;
  }

  if (modifyRef.current) {
    mapRef.current.removeInteraction(modifyRef.current);
    modifyRef.current = null;
  }

  const modify = new Modify({
    features: new Collection([selectedFeature]),
  });

  modify.on("modifyend", async (event) => {
    try {
      const editedFeature = event.features.item(0);

      const id = editedFeature.get("id");
      const type = editedFeature.get("type");

      const geometry = editedFeature.getGeometry().clone();
      geometry.transform("EPSG:3857", "EPSG:4326");

      const wktFormat = new WKT();
      const newWkt = wktFormat.writeGeometry(geometry);

      let url = "";

      if (type === "Point") {
        url = `${API_URL}/api/Geometry/point/${id}`;
      } else if (type === "LineString") {
        url = `${API_URL}/api/Geometry/line/${id}`;
      } else if (type === "Polygon") {
        url = `${API_URL}/api/Geometry/polygon/${id}`;
      }

      await axios.put(url, { wkt: newWkt }, authHeader());

      if (modifyRef.current) {
        mapRef.current.removeInteraction(modifyRef.current);
        modifyRef.current = null;
      }

      vectorSourceRef.current.clear();
      await loadSavedGeometries();

      setSelectedFeature(null);
      setInfoPopupOpen(false);
      setActiveTool("");

      alert("Konum başarıyla güncellendi.");
    } catch (error) {
      console.error("Konum güncellenemedi:", error);
      alert("Konum güncellenirken hata oluştu.");
    }
  });

  modifyRef.current = modify;
  mapRef.current.addInteraction(modify);

  setInfoPopupOpen(false);
  setActiveTool("Edit");

  alert("Konum düzenleme modu aktif. Çizimi harita üzerinde sürükleyin veya köşelerini taşıyın.");
};

const saveFeatureInfo = async () => {
  if (!selectedFeature) return;

  if (!editName.trim()) {
    alert("Lütfen isim giriniz.");
    return;
  }

  const id = selectedFeature.get("id");
  const type = selectedFeature.get("type");

  let url = "";

  if (type === "Point") {
    url = `${API_URL}/api/Geometry/point/${id}/info`;
  } else if (type === "LineString") {
    url = `${API_URL}/api/Geometry/line/${id}/info`;
  } else if (type === "Polygon") {
    url = `${API_URL}/api/Geometry/polygon/${id}/info`;
  }

  try {
    await axios.put(
      url,
      {
        name: editName,
        color: editColor,
        note: editNote,
      },
      authHeader()
    );

    vectorSourceRef.current.clear();
    await loadSavedGeometries();

    setSelectedFeature(null);
    setInfoPopupOpen(false);
    setIsEditingInfo(false);
    setActiveTool("");

    alert("Çizim bilgileri başarıyla güncellendi.");
  } catch (error) {
    console.error("Bilgiler güncellenemedi:", error);
    alert("Bilgiler güncellenirken hata oluştu.");
  }
};
  const deleteSelectedFeature = async () => {
    if (!selectedFeature) return;

    const id = selectedFeature.get("id");
    const type = selectedFeature.get("type");

    if (!id || !type) {
      alert("Bu çizim veritabanında kayıtlı olmadığı için silinemedi.");
      return;
    }

    const confirmDelete = window.confirm("Bu çizimi silmek istediğine emin misin?");
    if (!confirmDelete) return;

    let url = "";

    if (type === "Point") {
      url = `${API_URL}/api/Geometry/point/${id}`;
    } else if (type === "LineString") {
      url = `${API_URL}/api/Geometry/line/${id}`;
    } else if (type === "Polygon") {
      url = `${API_URL}/api/Geometry/polygon/${id}`;
    }

    await axios.delete(url, authHeader());

    vectorSourceRef.current.removeFeature(selectedFeature);

    setSelectedFeature(null);
    setInfoPopupOpen(false);

    alert("Çizim başarıyla silindi.");
  };

  const cancelPopup = () => {
    setPopupOpen(false);
    setActiveTool("");

    if (pendingData?.feature) {
      vectorSourceRef.current.removeFeature(pendingData.feature);
    }

    setPendingData(null);
  };
const updateUserStats = () => {
  const features = vectorSourceRef.current.getFeatures();

  const unique = new Set();

  features.forEach((f) => {
    const id = f.get("id");
    const type = f.get("type");

    if (!id || !type) return;
    if (
      type === "AnalysisPolygon" ||
      type === "LocationAnalysisPolygon" ||
      type === "GeoAuthorityDisplay"
    ) {
      return;
    }

    unique.add(`${type}-${id}`);
  });

  setUserStats({
    pointCount: [...unique].filter((x) => x.startsWith("Point-")).length,
    lineCount: [...unique].filter((x) => x.startsWith("LineString-")).length,
    polygonCount: [...unique].filter((x) => x.startsWith("Polygon-")).length,
  });
};
  const clearMap = () => {
    vectorSourceRef.current.clear();
  };

  const logout = () => {
    localStorage.removeItem("token");
    window.location.href = "/login";
  };

  const handleAdminLogin = async () => {
  if (!adminPassword.trim()) {
    alert("Lütfen admin şifresini giriniz.");
    return;
  }

  try {
    await axios.post(`${API_URL}/api/Admin/login`, {
      password: adminPassword,
    });

    setAdminLoginOpen(false);
    setAdminPassword("");
    navigate("/admin");
  } catch {
  alert("Admin şifresi hatalı!");
}
};
useEffect(() => {
  if (!vectorSourceRef.current) return;

  if (poiWmsLayerRef.current) {
    poiWmsLayerRef.current.setVisible(layerVisibility.POI);
  }

  vectorSourceRef.current.getFeatures().forEach((feature) => {
    const type = feature.get("type");

    if (type === "AnalysisPolygon") return;

    if (layerVisibility[type]) {
      if (type === "POI") {
        feature.setStyle(
          getPoiStyle(
            feature.get("categoryName"),
            feature.get("parentCategoryName")
          )
        );
      } else if (type === "Stop") {
        feature.setStyle(getStopStyle(feature.get("routeColor")));
      } else if (type === "RouteLine") {
        feature.setStyle(
          getRouteLineStyle(feature.get("routeColor"))
        );
      } else {
        feature.setStyle(getGeometryStyle(feature.get("color")));
      }
    } else {
      feature.setStyle(new Style({}));
    }
  });
}, [layerVisibility]);

const hasPermission = (permissionName) => {
  return permissions.includes(permissionName);
};

// "Hatlar" menüsü: güzergahları Trenler ve Metro İstanbul olarak gruplar.
const METRO_PREFIX = "Metro İstanbul - ";

const getRouteName = (route) => route.name ?? route.Name ?? "";

const getMetroLineOrder = (name) => {
  const match = name.replace(METRO_PREFIX, "").match(/^M(\d+)([A-Z]*)/i);
  if (!match) return [9999, ""];
  return [Number(match[1]), match[2].toUpperCase()];
};

const trainRoutes = routes
  .filter((route) => !getRouteName(route).startsWith(METRO_PREFIX))
  .sort((a, b) => getRouteName(a).localeCompare(getRouteName(b), "tr"));

const metroRoutes = routes
  .filter((route) => getRouteName(route).startsWith(METRO_PREFIX))
  .sort((a, b) => {
    const [numberA, suffixA] = getMetroLineOrder(getRouteName(a));
    const [numberB, suffixB] = getMetroLineOrder(getRouteName(b));
    return numberA - numberB || suffixA.localeCompare(suffixB);
  });

// Seçilen güzergahı haritada ortalar.
const focusRouteOnMap = (route) => {
  const routeId = Number(route.id ?? route.Id ?? 0);
  if (!routeId || !mapRef.current || !vectorSourceRef.current) return;

  const features = vectorSourceRef.current
    .getFeatures()
    .filter(
      (feature) =>
        ["RouteLine", "Stop"].includes(feature.get("type")) &&
        Number(feature.get("routeId")) === routeId
    );

  if (features.length === 0) return;

  const coordinates = features.flatMap((feature) => {
    const extent = feature.getGeometry().getExtent();
    return [
      [extent[0], extent[1]],
      [extent[2], extent[3]],
    ];
  });

  mapRef.current.getView().fit(boundingExtent(coordinates), {
    padding: [160, 80, 80, 80],
    duration: 700,
    maxZoom: 14,
  });

  setLinesMenuOpen(false);
};

const renderLineMenuItem = (route) => {
  const name = getRouteName(route);
  const label = name.startsWith(METRO_PREFIX)
    ? name.slice(METRO_PREFIX.length)
    : name;

  return (
    <button
      key={route.id ?? route.Id}
      type="button"
      className="tool-btn"
      style={{
        width: "100%",
        marginBottom: "6px",
        justifyContent: "flex-start",
        textAlign: "left",
        fontSize: "13px",
      }}
      onClick={() => focusRouteOnMap(route)}
    >
      <span
        style={{
          display: "inline-block",
          width: "10px",
          height: "10px",
          borderRadius: "50%",
          marginRight: "8px",
          flexShrink: 0,
          background: route.color ?? route.Color ?? "#7c3aed",
        }}
      />
      {label}
    </button>
  );
};

const lineMenuHeaderStyle = {
  fontSize: "11px",
  fontWeight: 800,
  letterSpacing: "0.06em",
  color: "#64748b",
  textTransform: "uppercase",
  padding: "6px 8px 6px",
};

// Düzenleme yetkisi olmayan (ziyaretçi) kullanıcılara bilgilendirme gösterilir.
const isVisitor =
  permissionsLoaded &&
  !isAdmin &&
  ![
    "Point Oluştur",
    "Line Oluştur",
    "Polygon Oluştur",
    "Poi.Create",
    "Stop.Create",
    "VehicleSimulation.Manage",
  ].some(hasPermission);

const toggleHeatmap = () => {
  setShowHeatmapMenu((prev) => !prev);
};

const showHeatmap = (type) => {
  if (!mapRef.current) return;

  const token = localStorage.getItem("token");

  if (!token) {
    alert("Kullanıcı bilgisi bulunamadı.");
    return;
  }

  const decoded = jwtDecode(token);

  const currentUserId =
    decoded[
      "http://schemas.xmlsoap.org/ws/2005/05/identity/claims/nameidentifier"
    ] ||
    decoded.nameid ||
    decoded.sub;

  if (!currentUserId) {
    alert("Kullanıcı kimliği bulunamadı.");
    return;
  }

  if (heatmapLayerRef.current) {
    mapRef.current.removeLayer(heatmapLayerRef.current);
    heatmapLayerRef.current = null;
  }

  const configs = {
    point: {
      layer: "mapapi:Points",
      style: "mapapi:point_heatmap",
    },
    line: {
      layer: "mapapi:LineHeatmapPoints",
      style: "mapapi:line_heatmap",
    },
    polygon: {
      layer: "mapapi:PolygonHeatmapPoints",
      style: "mapapi:polygon_heatmap",
    },
  };

  const cfg = configs[type];

  if (!cfg) {
    console.error("Geçersiz ısı haritası tipi:", type);
    return;
  }

  const heatmapLayer = new TileLayer({
    source: new TileWMS({
      url: "/geoserver/mapapi/wms",
      params: {
        LAYERS: cfg.layer,
        STYLES: cfg.style,
        TILED: true,
        FORMAT: "image/png",
        TRANSPARENT: true,

        // Sadece giriş yapan kullanıcının verilerini getirir
        CQL_FILTER: `"UserId" = ${Number(currentUserId)}`,
      },
      serverType: "geoserver",
      crossOrigin: "anonymous",
    }),
    opacity: 0.75,
  });

  heatmapLayerRef.current = heatmapLayer;
  mapRef.current.addLayer(heatmapLayer);

  setHeatmapType(type);
  setHeatmapOpen(true);
  setShowHeatmapMenu(false);
};

const closeHeatmap = () => {
  if (!mapRef.current) return;

  if (heatmapLayerRef.current) {
    mapRef.current.removeLayer(heatmapLayerRef.current);
    heatmapLayerRef.current = null;
  }

  setHeatmapType(null);
  setHeatmapOpen(false);
  setShowHeatmapMenu(false);
};

const closeMyAuthorities = () => {
  if (!mapRef.current) return;

  if (authorityLayerRef.current) {
    mapRef.current.removeLayer(authorityLayerRef.current);
    authorityLayerRef.current = null;
  }

  setAuthorityOpen(false);
};
const showMyAuthorities = async () => {
  if (!mapRef.current) return;

  if (authorityLayerRef.current) {
    closeMyAuthorities();
    return;
  }

  try {
    const response = await axios.get(
      `${API_URL}/api/GeoAuthorities/my-authorities`,
      authHeader()
    );

    const authorities = Array.isArray(response.data)
      ? response.data
      : [];

    if (authorities.length === 0) {
      setAuthorityPopupType("warning");
      setAuthorityMessage(
        "Size tanımlanmış aktif bir coğrafi yetki alanı bulunamadı."
      );
      setShowAuthorityPopup(true);

      window.setTimeout(() => {
        setShowAuthorityPopup(false);
      }, 4000);

      return;
    }

    const authoritySource = new VectorSource();
    const wktFormat = new WKT();

    authorities.forEach((authority) => {
      if (!authority.wkt) return;

      const feature = wktFormat.readFeature(authority.wkt, {
        dataProjection: "EPSG:4326",
        featureProjection: "EPSG:3857",
      });

      const isUserAuthority =
        String(authority.sourceType || "").toLowerCase() === "user";

      feature.setStyle(
        new Style({
          stroke: new Stroke({
            color: isUserAuthority ? "#7c3aed" : "#0ea5e9",
            width: 4,
            lineDash: isUserAuthority ? undefined : [10, 7],
          }),
          fill: new Fill({
            color: isUserAuthority
              ? "rgba(124, 58, 237, 0.18)"
              : "rgba(14, 165, 233, 0.16)",
          }),
        })
      );

      feature.setProperties({
        authorityId: authority.id,
        authorityName: authority.name,
        authoritySource: authority.sourceLabel,
        authoritySourceType: authority.sourceType,
        type: "GeoAuthorityDisplay",
      });

      authoritySource.addFeature(feature);
    });

    if (authoritySource.getFeatures().length === 0) {
      alert("Yetki alanı geometrileri görüntülenemedi.");
      return;
    }

    const authorityLayer = new VectorLayer({
      source: authoritySource,
      zIndex: 20,
    });

    authorityLayerRef.current = authorityLayer;
    mapRef.current.addLayer(authorityLayer);

    const extent = authoritySource.getExtent();

    if (extent && extent.every(Number.isFinite)) {
      mapRef.current.getView().fit(extent, {
        padding: [80, 80, 80, 80],
        duration: 700,
        maxZoom: 10,
      });
    }

    setAuthorityOpen(true);

    const authorityNames = authorities
      .map((item) => `${item.name} (${item.sourceLabel})`)
      .join("\n");

    setAuthorityPopupType("success");
    setAuthorityMessage(authorityNames);
    setShowAuthorityPopup(true);

    window.setTimeout(() => {
      setShowAuthorityPopup(false);
    }, 4000);
  } catch (error) {
    console.error("Yetki alanları alınamadı:", error);

    alert(
      typeof error.response?.data === "string"
        ? error.response.data
        : "Yetki alanlarınız alınırken bir hata oluştu."
    );
  }
};

  const polygonAnalysis =
    selectedFeature?.get("type") === "Polygon"
      ? getPolygonAnalysis(selectedFeature)
      : null;

  // Araç takip panelinde gösterilecek durak bilgilerini güvenli şekilde hesapla.
  // Bu değişkenler tanımlı olmadığı için takip butonuna basıldığında React çöküyordu.
  const followStops = buildFollowStopData(
    followedRouteDetail,
    followedVehicleData
  );

  const nextFollowStop =
    followStops.find((stop) => !stop.passed) ?? null;

  const visibleFollowStops = followStops;

return (
 <div className="map-wrapper">
  {isVisitor && !visitorNoticeClosed && (
    <div
      style={{
        position: "fixed",
        bottom: "24px",
        left: "50%",
        transform: "translateX(-50%)",
        zIndex: 2000,
        maxWidth: "560px",
        background: "rgba(255, 255, 255, 0.97)",
        borderLeft: "5px solid #8b5cf6",
        borderRadius: "12px",
        boxShadow: "0 8px 24px rgba(0, 0, 0, 0.18)",
        padding: "14px 40px 14px 18px",
        color: "#2d2350",
        fontSize: "14px",
        lineHeight: 1.5,
      }}
    >
      <strong>Ziyaretçi hesabıyla giriş yaptınız.</strong>
      <br />
      Haritayı inceleyebilir; sorgulama, analiz ve katman araçlarını
      kullanabilirsiniz. Çizim ve düzenleme yetkileri için lütfen
      yönetici tarafından yetkilendirilmeyi bekleyin.
      <button
        onClick={() => setVisitorNoticeClosed(true)}
        aria-label="Kapat"
        style={{
          position: "absolute",
          top: "8px",
          right: "10px",
          border: "none",
          background: "transparent",
          fontSize: "18px",
          cursor: "pointer",
          color: "#6b5b95",
        }}
      >
        ×
      </button>
    </div>
  )}
  <div className="toolbar">
    <div className="logo">

      <div className="logo-title">
        Türkiye Haritası
      </div>

      <div className="user-card">

        <div className="avatar-wrapper">
          <div className="avatar">
            {username?.charAt(0).toUpperCase()}
          </div>

          <div className="user-dropdown">
            <div className="dropdown-title">Çizim Özeti</div>

            <div className="stats-item">
              📍 Point sayısı
              <span>{userStats.pointCount}</span>
            </div>

            <div className="stats-item">
              📏 Line sayısı
              <span>{userStats.lineCount}</span>
            </div>

            <div className="stats-item">
              ⬡ Polygon sayısı
              <span>{userStats.polygonCount}</span>
            </div>

            <hr />

            <button className="dropdown-action">
              Şifremi Değiştir
            </button>

            <button
              className="dropdown-logout"
              onClick={logout}
            >
              Çıkış
            </button>
            {isAdmin && (
              <button
                className="admin-panel-btn"
                onClick={() => {
                  setAdminPassword("");
                  setAdminLoginOpen(true);
                }}
              >
                Yönetim
              </button>
            )}
          </div>
        </div>

        <div className="user-text">
          <span className="user-label">Hoş geldin,</span>
          <span className="user-name">{username}</span>
        </div>

      </div>

    </div>
    
<div className="tools">
  {hasPermission("VehicleSimulation.Manage") && (
    <div
      style={{
        position: "relative",
        display: "flex",
        alignItems: "center",
        alignSelf: "center",
        zIndex: 1300,
      }}
      onMouseEnter={() => setSimulationMenuOpen(true)}
      onMouseLeave={() => setSimulationMenuOpen(false)}
    >
      <button
        type="button"
        className={simulationMenuOpen ? "tool-btn active" : "tool-btn"}
        onClick={() => setSimulationMenuOpen((previous) => !previous)}
      >
        Simülasyon ▾
      </button>

      {simulationMenuOpen && (
        <div
          style={{
            position: "absolute",
            top: "100%",
            left: "50%",
            transform: "translateX(-50%)",
            minWidth: "210px",
            padding: "8px",
            borderRadius: "16px",
            background: "rgba(255,255,255,0.97)",
            border: "1px solid rgba(148,163,184,.28)",
            boxShadow: "0 16px 38px rgba(15,23,42,.20)",
            backdropFilter: "blur(14px)",
            WebkitBackdropFilter: "blur(14px)",
          }}
        >
          <button
            type="button"
            className="tool-btn"
            style={{
              width: "100%",
              marginBottom: "6px",
              justifyContent: "flex-start",
            }}
            onClick={() => openSimulationModal("start")}
          >
            ▶️ Simülasyonu Başlat
          </button>

          <button
            type="button"
            className="tool-btn"
            style={{
              width: "100%",
              justifyContent: "flex-start",
            }}
            onClick={() => openSimulationModal("stop")}
          >
            ⏹️ Simülasyonu Durdur
          </button>
        </div>
      )}
    </div>
  )}

  <button
    type="button"
    className={routePlannerOpen ? "tool-btn active" : "tool-btn"}
    onClick={() => {
      setRoutePlannerOpen((previous) => !previous);
      setRoutePlannerSelectionMode(null);
      setSimulationMenuOpen(false);
      setPoiMenuOpen(false);
      setDrawMenuOpen(false);
    }}
  >
    Rota Planla
  </button>

  {hasPermission("Stop.Create") && (
    <button
      type="button"
      className={activeTool === "Stop" ? "tool-btn active" : "tool-btn"}
      onClick={startStopDrawing}
    >
      Durak Ekle
    </button>
  )}

<div
  style={{
    position: "relative",
    display: "flex",
    alignItems: "center",
    alignSelf: "center",
    zIndex: 1200,
  }}
  onMouseEnter={() => setLinesMenuOpen(true)}
  onMouseLeave={() => setLinesMenuOpen(false)}
>
  <button
    type="button"
    className={linesMenuOpen ? "tool-btn active" : "tool-btn"}
    onClick={() => setLinesMenuOpen((prev) => !prev)}
  >
    Hatlar ▾
  </button>

  {linesMenuOpen && (
    <div
      style={{
        position: "absolute",
        top: "100%",
        left: "50%",
        transform: "translateX(-50%)",
        minWidth: "300px",
        maxHeight: "70vh",
        overflowY: "auto",
        padding: "8px",
        borderRadius: "16px",
        background: "rgba(255,255,255,0.97)",
        border: "1px solid rgba(148,163,184,.28)",
        boxShadow: "0 16px 38px rgba(15,23,42,.20)",
        backdropFilter: "blur(14px)",
        WebkitBackdropFilter: "blur(14px)",
      }}
    >
      <div style={lineMenuHeaderStyle}>Trenler</div>
      {trainRoutes.length > 0 ? (
        trainRoutes.map(renderLineMenuItem)
      ) : (
        <div style={{ padding: "4px 8px 10px", fontSize: "13px", color: "#94a3b8" }}>
          Henüz tren hattı yok.
        </div>
      )}

      <div style={{ ...lineMenuHeaderStyle, marginTop: "6px" }}>
        Metro İstanbul
      </div>
      {metroRoutes.length > 0 ? (
        metroRoutes.map(renderLineMenuItem)
      ) : (
        <div style={{ padding: "4px 8px 10px", fontSize: "13px", color: "#94a3b8" }}>
          Henüz metro hattı yok.
        </div>
      )}
    </div>
  )}
</div>

<div
  style={{
    position: "relative",
    display: "flex",
    alignItems: "center",
    alignSelf: "center",
    zIndex: 1200,
  }}
  onMouseEnter={() => setPoiMenuOpen(true)}
  onMouseLeave={() => setPoiMenuOpen(false)}
>
  <button
    type="button"
    className={
      poiMenuOpen ||
      activeTool === "POI" ||
      poiFilterOpen ||
      locationAnalysisOpen
        ? "tool-btn active"
        : "tool-btn"
    }
    onClick={() => setPoiMenuOpen((prev) => !prev)}
  >
    POI ▾
  </button>

  {poiMenuOpen && (
    <div
      style={{
        position: "absolute",
        top: "100%",
        left: "50%",
        transform: "translateX(-50%)",
        minWidth: "190px",
        padding: "8px",
        borderRadius: "16px",
        background: "rgba(255,255,255,0.97)",
        border: "1px solid rgba(148,163,184,.28)",
        boxShadow: "0 16px 38px rgba(15,23,42,.20)",
        backdropFilter: "blur(14px)",
        WebkitBackdropFilter: "blur(14px)",
      }}
    >
      {(isAdmin || hasPermission("Poi.Create")) && (
        <button
          type="button"
          className="tool-btn"
          style={{
            width: "100%",
            marginBottom: "6px",
            justifyContent: "flex-start",
          }}
          onClick={() => {
            startPoiDrawing();
            setPoiMenuOpen(false);
          }}
        >
          POI Ekle
        </button>
      )}

      <button
        type="button"
        className={poiFilterOpen ? "tool-btn active" : "tool-btn"}
        style={{
          width: "100%",
          marginBottom: "6px",
          justifyContent: "flex-start",
        }}
        onClick={() => {
          setPoiFilterOpen(true);
          setPoiMenuOpen(false);
        }}
      >
        POI Filtrele
      </button>

      <button
        type="button"
        className={locationAnalysisOpen ? "tool-btn active" : "tool-btn"}
        style={{
          width: "100%",
          justifyContent: "flex-start",
        }}
        onClick={() => {
          setLocationAnalysisOpen(true);
          loadPoiCategories();
          setPoiMenuOpen(false);
        }}
      >
        Konum Analizi
      </button>
    </div>
  )}
</div>

  {(hasPermission("Point Oluştur") ||
    hasPermission("Line Oluştur") ||
    hasPermission("Polygon Oluştur")) && (
    <div
      style={{
        position: "relative",
        display: "flex",
        alignItems: "center",
        alignSelf: "center",
        height: "100%",
        margin: 0,
        padding: 0,
        zIndex: 1200,
      }}
      onMouseEnter={() => setDrawMenuOpen(true)}
      onMouseLeave={() => setDrawMenuOpen(false)}
    >
      <button
        type="button"
        className={
          drawMenuOpen ||
          ["Point", "LineString", "Polygon"].includes(activeTool)
            ? "tool-btn active"
            : "tool-btn"
        }
        onClick={() => setDrawMenuOpen((previous) => !previous)}
        style={{
          margin: 0,
          alignSelf: "center",
        }}
      >
        Çizim ▾
      </button>

      {drawMenuOpen && (
  <div
    style={{
      position: "absolute",
      top: "calc(100% + 8px)",
      left: "50%",
      transform: "translateX(-50%)",
      minWidth: "175px",
      padding: "8px",
      borderRadius: "16px",
      background: "rgba(255,255,255,.97)",
      border: "1px solid rgba(148,163,184,.28)",
      boxShadow: "0 16px 38px rgba(15,23,42,.20)",
      backdropFilter: "blur(14px)",
      WebkitBackdropFilter: "blur(14px)",
    }}
  >
    {hasPermission("Point Oluştur") && (
      <button
        className={activeTool === "Point" ? "tool-btn active" : "tool-btn"}
        style={{ width: "100%", marginBottom: "6px", justifyContent: "flex-start" }}
        onClick={() => {
          startDrawing("Point");
          setDrawMenuOpen(false);
        }}
      >
        📍 Point
      </button>
    )}

    {hasPermission("Line Oluştur") && (
      <button
        className={activeTool === "LineString" ? "tool-btn active" : "tool-btn"}
        style={{ width: "100%", marginBottom: "6px", justifyContent: "flex-start" }}
        onClick={() => {
          startDrawing("LineString");
          setDrawMenuOpen(false);
        }}
      >
        📏 Line
      </button>
    )}

    {hasPermission("Polygon Oluştur") && (
      <button
        className={activeTool === "Polygon" ? "tool-btn active" : "tool-btn"}
        style={{ width: "100%", marginBottom: "6px", justifyContent: "flex-start" }}
        onClick={() => {
          startDrawing("Polygon");
          setDrawMenuOpen(false);
        }}
      >
        ⬠ Polygon
      </button>
    )}

    <hr
      style={{
        border: "none",
        borderTop: "1px solid rgba(148,163,184,.25)",
        margin: "8px 0",
      }}
    />

    {hasPermission("Sorgulama") && (
      <button
        className="tool-btn"
        style={{ width: "100%", justifyContent: "flex-start" }}
        onClick={() => {
          setQueryPanelOpen(true);
          setDrawMenuOpen(false);
        }}
      >
        📋 Sorgulama
      </button>
    )}
  </div>
)}

</div>
)}
  {hasPermission("Envanter Analizi") && (
    <button
      className={
        activeTool === "InventoryAnalysis" ? "tool-btn active" : "tool-btn"
      }
      onClick={startInventoryAnalysis}
    >
      Tampon Bölge Analizi
    </button>
  )}
{GEOSERVER_ENABLED && hasPermission("Isı Haritası Analizi") && (
  <div className="heatmap-control">
    <button
      type="button"
      className={heatmapOpen ? "tool-btn active" : "tool-btn"}
      onClick={toggleHeatmap}
    >
      Isı Haritası Analizi
    </button>

    {showHeatmapMenu && (
      <div className="heatmap-menu">
        <button type="button" onClick={() => showHeatmap("point")}>
          📍 Point
        </button>

        <button type="button" onClick={() => showHeatmap("line")}>
          ➖ Line
        </button>

        <button type="button" onClick={() => showHeatmap("polygon")}>
          ⬛ Polygon
        </button>

        {heatmapOpen && (
          <button type="button" onClick={closeHeatmap}>
            ❌ Isı Haritasını Kapat
          </button>
        )}
      </div>
    )}
  </div>
)}
{hasPermission("Katman Yönetimi") && (
  <div className="layer-control">
    <button className="tool-btn layer-btn">Katmanlar ▾</button>

    <div className="layer-menu">
      <label>
        <input
          type="checkbox"
          checked={layerVisibility.Point}
          onChange={() =>
            setLayerVisibility((prev) => ({
              ...prev,
              Point: !prev.Point,
            }))
          }
        />
        Point
      </label>

      <label>
        <input
          type="checkbox"
          checked={layerVisibility.LineString}
          onChange={() =>
            setLayerVisibility((prev) => ({
              ...prev,
              LineString: !prev.LineString,
            }))
          }
        />
        Line
      </label>

      <label>
        <input
          type="checkbox"
          checked={layerVisibility.Polygon}
          onChange={() =>
            setLayerVisibility((prev) => ({
              ...prev,
              Polygon: !prev.Polygon,
            }))
          }
        />
        Polygon
      </label>

      <label>
        <input
          type="checkbox"
          checked={layerVisibility.POI}
          onChange={() =>
            setLayerVisibility((prev) => ({
              ...prev,
              POI: !prev.POI,
            }))
          }
        />
        POI
      </label>

      <label>
        <input
          type="checkbox"
          checked={layerVisibility.Stop}
          onChange={() =>
            setLayerVisibility((prev) => ({
              ...prev,
              Stop: !prev.Stop,
            }))
          }
        />
        Duraklar
      </label>

      <label>
        <input
          type="checkbox"
          checked={layerVisibility.RouteLine}
          onChange={() =>
            setLayerVisibility((prev) => ({
              ...prev,
              RouteLine: !prev.RouteLine,
            }))
          }
        />
        Güzergahlar
      </label>
    </div>
  </div>
)}



  <button
    type="button"
    className={authorityOpen ? "tool-btn active" : "tool-btn"}
    onClick={showMyAuthorities}
  >
    Yetki Alanım
  </button>


  
  <div className="heatmap-control">
  <button
    type="button"
    className={thematicMenuOpen ? "tool-btn active" : "tool-btn"}
    onClick={() => {
      setThematicMenuOpen((previous) => !previous);
    }}
  >
    Tematik Harita 
  </button>

  {thematicMenuOpen && (
    <div className="heatmap-menu thematic-menu-small">
      <button
        type="button"
        onClick={() => {
          setActiveThematicLayer("stop-density");
          setThematicMenuOpen(false);
        }}
      >
        Durak Yoğunluğu
      </button>

      <button
        type="button"
        onClick={() => {
          setActiveThematicLayer("poi-density");
          setThematicMenuOpen(false);
        }}
      >
        POI Yoğunluğu
      </button>

      <button
        type="button"
        onClick={() => {
          setActiveThematicLayer("route-density");
          setThematicMenuOpen(false);
        }}
      >
        Hat Yoğunluğu
      </button>
    </div>
  )}
</div>
</div>



</div>
      <div id="map" className="map-container"></div>
      {activeThematicLayer === "route-density" && (
  <div className="route-density-legend">
    <div className="route-density-legend-title">
      📊 Hat Yoğunluğu
    </div>

    <div className="route-density-legend-item">
      <span className="density-dot density-low" />
      <span>0–5 sefer</span>
      <strong>Düşük</strong>
    </div>

    <div className="route-density-legend-item">
      <span className="density-dot density-medium" />
      <span>6–10 sefer</span>
      <strong>Orta</strong>
    </div>

    <div className="route-density-legend-item">
      <span className="density-dot density-high" />
      <span>11–20 sefer</span>
      <strong>Yüksek</strong>
    </div>

    <div className="route-density-legend-item">
      <span className="density-dot density-very-high" />
      <span>21+ sefer</span>
      <strong>Çok Yüksek</strong>
    </div>

    <div className="route-density-legend-note">
      Günlük sefer sayısı
    </div>
  </div>
)}
   {routePlannerOpen && (
  <div
    onPointerDown={(event) => event.stopPropagation()}
    onClick={(event) => event.stopPropagation()}
 style={{
  position: "absolute",
  top: "118px",
  left: "26px",
  zIndex: 9100,
  width: "320px",
  maxWidth: "calc(100vw - 52px)",
  maxHeight: "calc(100vh - 140px)",
  overflowY: "auto",
  padding: "16px",
  borderRadius: "18px",
  background:
    "linear-gradient(145deg, rgba(58, 43, 83, 0.96), rgba(38, 29, 61, 0.96))",
  color: "#ffffff",
  border: "1px solid rgba(196, 181, 253, 0.24)",
  boxShadow: "0 16px 40px rgba(35, 18, 57, 0.36)",
  backdropFilter: "blur(14px)",
  WebkitBackdropFilter: "blur(14px)",
}}
  >
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: "12px",
      }}
    >
      <div>
        <div
          style={{
            fontSize: "11px",
            color: "#c4b5fd",
            fontWeight: 800,
            letterSpacing: "0.06em",
          }}
        >
          ALTERNATİF GÜZERGAH
        </div>

        <div
          style={{
            marginTop: "4px",
            fontSize: "20px",
            fontWeight: 800,
          }}
        >
          🗺️ Rota Planlama
        </div>
      </div>

      <button
        type="button"
        aria-label="Rota planlama panelini kapat"
        onClick={() => {
          setRoutePlannerOpen(false);
          setRoutePlannerSelectionMode(null);
        }}
        style={{
          width: "34px",
          height: "34px",
          flex: "0 0 34px",
          display: "grid",
          placeItems: "center",
          border: "1px solid rgba(255,255,255,0.18)",
          borderRadius: "10px",
          background: "rgba(239,68,68,0.16)",
          color: "#fecaca",
          fontSize: "18px",
          cursor: "pointer",
        }}
      >
        ×
      </button>
    </div>

    {/* ARAÇ / TOPLU TAŞIMA SEÇİMİ */}
    <div
      style={{
        display: "grid",
        gridTemplateColumns: "1fr 1fr",
        gap: "8px",
        marginTop: "16px",
      }}
    >
      <button
        type="button"
        onClick={(event) => {
          event.stopPropagation();

          setRoutePlannerMode("driving");
          setTransitAlternatives([]);
          setSelectedTransitAlternative(null);
        }}
        style={{
          padding: "10px",
          borderRadius: "12px",
          border:
            routePlannerMode === "driving"
              ? "2px solid #60a5fa"
              : "1px solid rgba(255,255,255,0.14)",
          background:
            routePlannerMode === "driving"
              ? "rgba(37, 99, 235, 0.26)"
              : "rgba(255,255,255,0.07)",
          color: "#ffffff",
          fontWeight: 700,
          cursor: "pointer",
        }}
      >
        🚗 Araç
      </button>

      <button
        type="button"
        onClick={(event) => {
          event.stopPropagation();

          setRoutePlannerMode("transit");

          setRoutePlannerRoutes([]);
          setSelectedPlannedRouteIndex(0);
          clearRoutePlannerRouteFeatures();
        }}
        style={{
          padding: "10px",
          borderRadius: "12px",
          border:
            routePlannerMode === "transit"
              ? "2px solid #4ade80"
              : "1px solid rgba(255,255,255,0.14)",
          background:
            routePlannerMode === "transit"
              ? "rgba(22, 163, 74, 0.26)"
              : "rgba(255,255,255,0.07)",
          color: "#ffffff",
          fontWeight: 700,
          cursor: "pointer",
        }}
      >
        🚌 Toplu Taşıma
      </button>
    </div>

    <div
      style={{
        marginTop: "18px",
        padding: "14px",
        borderRadius: "15px",
        background: "rgba(255,255,255,0.07)",
        border: "1px solid rgba(255,255,255,0.10)",
      }}
    >
      <label
        style={{
          display: "block",
          marginBottom: "7px",
          color: "rgba(255,255,255,0.75)",
          fontSize: "12px",
          fontWeight: 700,
        }}
      >
        Başlangıç noktası
      </label>

      <button
        type="button"
        className={
          routePlannerSelectionMode === "start"
            ? "save-btn"
            : "cancel-btn"
        }
        onClick={(event) => {
          event.stopPropagation();

          routePlannerSelectionModeRef.current = "start";
          setRoutePlannerSelectionMode("start");

          setInfoPopupOpen(false);
          setFeatureSelectionOpen(false);
        }}
        style={{
          width: "100%",
          margin: 0,
        }}
      >
        {routePlannerStartCoordinate
          ? "✅ Başlangıç Seçildi"
          : "📍 Haritadan Başlangıç Seç"}
      </button>
    </div>

    <div
      style={{
        marginTop: "10px",
        padding: "14px",
        borderRadius: "15px",
        background: "rgba(255,255,255,0.07)",
        border: "1px solid rgba(255,255,255,0.10)",
      }}
    >
      <label
        style={{
          display: "block",
          marginBottom: "7px",
          color: "rgba(255,255,255,0.75)",
          fontSize: "12px",
          fontWeight: 700,
        }}
      >
        Bitiş noktası
      </label>

      <button
        type="button"
        className={
          routePlannerSelectionMode === "end"
            ? "save-btn"
            : "cancel-btn"
        }
        onClick={(event) => {
          event.stopPropagation();

          routePlannerSelectionModeRef.current = "end";
          setRoutePlannerSelectionMode("end");

          setInfoPopupOpen(false);
          setFeatureSelectionOpen(false);
        }}
        style={{
          width: "100%",
          margin: 0,
        }}
      >
        {routePlannerEndCoordinate
          ? "✅ Bitiş Seçildi"
          : "🏁 Haritadan Bitiş Seç"}
      </button>
    </div>

    {routePlannerSelectionMode && (
      <div
        style={{
          marginTop: "11px",
          padding: "10px 12px",
          borderRadius: "12px",
          background: "rgba(139,92,246,0.18)",
          border: "1px solid rgba(167,139,250,0.28)",
          color: "#ddd6fe",
          fontSize: "12px",
          lineHeight: 1.45,
        }}
      >
        {routePlannerSelectionMode === "start"
          ? "Haritada başlangıç olarak kullanmak istediğiniz noktaya tıklayın."
          : "Haritada bitiş olarak kullanmak istediğiniz noktaya tıklayın."}
      </div>
    )}

    <button
      type="button"
      className="save-btn"
      disabled={
        routePlannerLoading ||
        isTransitLoading ||
        !routePlannerStartCoordinate ||
        !routePlannerEndCoordinate
      }
      onClick={(event) => {
        event.stopPropagation();

        if (routePlannerMode === "transit") {
          handleGetTransitRoutes();
        } else {
          handleGetAlternativeRoutes();
        }
      }}
      style={{
        width: "100%",
        marginTop: "14px",
        background:
          routePlannerMode === "transit"
            ? "#16a34a"
            : undefined,
        opacity:
          routePlannerStartCoordinate &&
          routePlannerEndCoordinate &&
          !routePlannerLoading &&
          !isTransitLoading
            ? 1
            : 0.45,
        cursor:
          routePlannerStartCoordinate &&
          routePlannerEndCoordinate &&
          !routePlannerLoading &&
          !isTransitLoading
            ? "pointer"
            : "not-allowed",
      }}
    >
      {routePlannerMode === "transit"
        ? isTransitLoading
          ? "Toplu taşıma rotası hesaplanıyor..."
          : "Toplu Taşıma Rotası Bul"
        : routePlannerLoading
          ? "Güzergahlar hesaplanıyor..."
          : "Alternatif Güzergahları Getir"}
    </button>

    {/* ARAÇ ROTALARI */}
    {routePlannerMode === "driving" &&
      routePlannerRoutes.length > 0 && (
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "8px",
            marginTop: "12px",
          }}
        >
          {routePlannerRoutes.map((route, index) => {
            const isSelected =
              selectedPlannedRouteIndex === index;

            const isRecommended = index === 0;

            return (
              <button
                key={`planned-route-${index}`}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleSelectPlannedRoute(index);
                }}
                style={{
                  width: "100%",
                  border: isSelected
                    ? "2px solid #60a5fa"
                    : "1px solid rgba(255,255,255,0.14)",
                  borderRadius: "12px",
                  padding: "11px 12px",
                  background: isSelected
                    ? "rgba(37, 99, 235, 0.22)"
                    : "rgba(255,255,255,0.07)",
                  color: "#ffffff",
                  cursor: "pointer",
                  textAlign: "left",
                  boxShadow: isSelected
                    ? "0 0 0 2px rgba(96,165,250,0.12)"
                    : "none",
                  transition: "all 0.18s ease",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: "8px",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "8px",
                      fontWeight: 600,
                      fontSize: "14px",
                    }}
                  >
                    <span
                      style={{
                        width: "11px",
                        height: "11px",
                        borderRadius: "3px",
                        background: isSelected
                          ? "#2563eb"
                          : "#94a3b8",
                        display: "inline-block",
                        flexShrink: 0,
                      }}
                    />

                    <span>
                      Rota {index + 1}
                      {isRecommended
                        ? " (Önerilen)"
                        : ""}
                    </span>
                  </div>

                  {isSelected && (
                    <span
                      style={{
                        fontSize: "11px",
                        fontWeight: 600,
                        color: "#bfdbfe",
                      }}
                    >
                      Seçili
                    </span>
                  )}
                </div>

                <div
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: "5px",
                    marginTop: "9px",
                    fontSize: "13px",
                    color: "rgba(255,255,255,0.88)",
                  }}
                >
                  <div>
                    ⏱️{" "}
                    {formatRouteDuration(
                      route.durationSeconds
                    )}
                  </div>

                  <div>
                    📍{" "}
                    {formatRouteDistance(
                      route.distanceMeters
                    )}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}

    {/* TOPLU TAŞIMA SONUCU */}
    {routePlannerMode === "transit" &&
      transitAlternatives.length > 0 && (
        <div
          style={{
            maxHeight: "80vh",
overflowY: "auto",
            marginTop: "12px",
            padding: "12px",
            borderRadius: "12px",
            background: "rgba(22, 163, 74, 0.18)",
            border: "1px solid rgba(74, 222, 128, 0.34)",
            color: "#ffffff",
          }}
        >
          <div
            style={{
              fontWeight: 800,
              fontSize: "14px",
            }}
          >
            🚌 {transitAlternatives.length} alternatif bulundu
          </div>
          {transitAlternatives.length > 1 && (
  <div
    style={{
      display: "grid",
      gridTemplateColumns: `repeat(${transitAlternatives.length}, 1fr)`,
      gap: "6px",
      marginTop: "10px",
      marginBottom: "12px",
    }}
  >
    {transitAlternatives.map((alternative, index) => (
      <button
        key={alternative.id ?? index}
        type="button"
       onClick={() => {
  setSelectedTransitAlternative(alternative);
  setSelectedTransitAlternativeIndex(index);

  drawTransitAlternative(alternative);
}}
        style={{
          padding: "8px 4px",
          borderRadius: "9px",
          border:
            selectedTransitAlternativeIndex === index
              ? "2px solid #4ade80"
              : "1px solid rgba(255,255,255,0.18)",
          background:
            selectedTransitAlternativeIndex === index
              ? "rgba(34,197,94,0.25)"
              : "rgba(255,255,255,0.08)",
          color: "#ffffff",
          fontSize: "12px",
          fontWeight: 800,
          cursor: "pointer",
        }}
      >
        Rota {index + 1}
      </button>
    ))}
  </div>
)}

          {selectedTransitAlternative && (
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: "6px",
                marginTop: "10px",
                fontSize: "13px",
                color: "rgba(255,255,255,0.88)",
              }}
            >
              <div>
                ⏱️{" "}
                {formatRouteDuration(
                  selectedTransitAlternative.totalDurationSeconds
                )}
              </div>

              <div>
                📍{" "}
                {formatRouteDistance(
                  selectedTransitAlternative.totalDistanceMeters
                )}
              </div>

              <div>
                🚌 Hat:{" "}
                {selectedTransitAlternative.routeName || "-"}
              </div>

              <div>
                🚏 Biniş:{" "}
                {selectedTransitAlternative.boardingStopName || "-"}
              </div>

              <div>
                🏁 İniş:{" "}
                {selectedTransitAlternative.alightingStopName || "-"}
              </div>
              {Array.isArray(selectedTransitAlternative?.segments) &&
  selectedTransitAlternative.segments.length > 0 && (
   <div
  style={{
    marginTop: "12px",
    paddingTop: "10px",
    borderTop: "1px solid rgba(255, 255, 255, 0.18)",

    maxHeight: "220px",
    overflowY: "auto",
    paddingRight: "4px",
  }}
>
      <div
        style={{
          fontWeight: "700",
          marginBottom: "8px",
        }}
      >
        🧭 Yolculuk adımları
      </div>

      {selectedTransitAlternative.segments
        .sort(
          (firstSegment, secondSegment) =>
            Number(firstSegment.orderNumber) -
            Number(secondSegment.orderNumber)
        )
        .map((segment, index) => {
          const segmentType =
            String(segment.type || "").toUpperCase();

          const icon =
            segmentType === "WALKING"
              ? "🚶"
              : segmentType === "BUS"
              ? "🚌"
              : "📍";

          const title =
            segmentType === "WALKING"
              ? "Yürüme"
              : segmentType === "BUS"
              ? "Otobüs"
              : "Yolculuk";

          return (
            <div
              key={`${segmentType}-${index}`}
              style={{
                marginBottom: "9px",
                padding: "9px",
                borderRadius: "8px",
                background:
                  "rgba(255, 255, 255, 0.08)",
              }}
            >
              <div
                style={{
                  fontWeight: "700",
                  marginBottom: "3px",
                }}
              >
                {icon} {index + 1}. {title}
              </div>

              <div>
                {segment.instruction ||
                  `${segment.fromName} → ${segment.toName}`}
              </div>

              <div
                style={{
                  marginTop: "3px",
                  fontSize: "12px",
                  opacity: 0.85,
                }}
              >
                {formatRouteDistance(
                  segment.distanceMeters
                )}
                {" • "}
                {formatRouteDuration(
                  segment.durationSeconds
                )}
              </div>
            </div>
          );
        })}
    </div>
  )}
            </div>
          )}
        </div>
      )}

    <button
      type="button"
      className="cancel-btn"
      onClick={(e) => {
        e.stopPropagation();

        routePlannerSelectionModeRef.current = null;
        setRoutePlannerSelectionMode(null);

        clearRoutePlannerRouteFeatures();

        if (
          routePlannerStartFeatureRef.current &&
          vectorSourceRef.current
        ) {
          vectorSourceRef.current.removeFeature(
            routePlannerStartFeatureRef.current
          );
        }

        if (
          routePlannerEndFeatureRef.current &&
          vectorSourceRef.current
        ) {
          vectorSourceRef.current.removeFeature(
            routePlannerEndFeatureRef.current
          );
        }

        routePlannerStartFeatureRef.current = null;
        routePlannerEndFeatureRef.current = null;

        setRoutePlannerStartCoordinate(null);
        setRoutePlannerEndCoordinate(null);
        setRoutePlannerRoutes([]);
        setSelectedPlannedRouteIndex(0);

        setTransitAlternatives([]);
        setSelectedTransitAlternative(null);
        setIsTransitLoading(false);
      }}
      style={{
        width: "100%",
        marginTop: "8px",
      }}
    >
      Temizle
    </button>
  </div>
)}

      {followedVehicleRouteId && (
        <div
          style={{
            position: "absolute",
            top: "94px",
            right: "22px",
            zIndex: 9200,
            width: "330px",
            maxHeight: "calc(100vh - 125px)",
            overflowY: "auto",
            padding: "16px",
            borderRadius: "18px",
            background:
              "linear-gradient(145deg, rgba(42, 24, 67, 0.98), rgba(28, 18, 48, 0.98))",
            color: "#ffffff",
            border: "1px solid rgba(196, 181, 253, 0.32)",
            boxShadow: "0 20px 48px rgba(35, 18, 57, 0.48)",
            backdropFilter: "blur(16px)",
          }}
        >
          <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: "12px" }}>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: "12px", color: "#c4b5fd", fontWeight: 800, letterSpacing: "0.04em" }}>
                CANLI ARAÇ TAKİBİ
              </div>
              <div style={{ marginTop: "4px", fontSize: "18px", fontWeight: 800, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                🚌 {followedVehicleData?.routeName || `Güzergah ${followedVehicleRouteId}`}
              </div>
            </div>
            <button
              type="button"
              onClick={stopFollowingVehicle}
              aria-label="Takibi bırak"
              style={{
                width: "34px",
                height: "34px",
                flex: "0 0 34px",
                border: "1px solid rgba(255,255,255,0.18)",
                borderRadius: "10px",
                background: "rgba(239,68,68,0.18)",
                color: "#fecaca",
                fontSize: "18px",
                cursor: "pointer",
              }}
            >
              ×
            </button>
          </div>

          {followPanelLoading ? (
            <div style={{ marginTop: "16px", padding: "18px", borderRadius: "14px", background: "rgba(255,255,255,0.06)", textAlign: "center", color: "rgba(255,255,255,0.72)", fontSize: "13px" }}>
              Durak bilgileri yükleniyor...
            </div>
          ) : (
            <>
              <div
                style={{
                  marginTop: "15px",
                  padding: "14px",
                  borderRadius: "15px",
                  background: "linear-gradient(135deg, rgba(124,58,237,0.32), rgba(59,130,246,0.18))",
                  border: "1px solid rgba(167,139,250,0.32)",
                }}
              >
                <div style={{ color: "#ddd6fe", fontSize: "11px", fontWeight: 800, letterSpacing: "0.05em" }}>
                  SONRAKİ DURAK
                </div>
                <div style={{ marginTop: "5px", fontSize: "17px", fontWeight: 800 }}>
                  {nextFollowStop?.name || "Güzergah tamamlandı"}
                </div>
                {nextFollowStop && (
                  <div style={{ display: "flex", gap: "8px", marginTop: "10px" }}>
                    <span style={{ padding: "6px 9px", borderRadius: "9px", background: "rgba(255,255,255,0.10)", fontSize: "12px", fontWeight: 700 }}>
                      📏 {formatFollowDistance(nextFollowStop.remainingDistance)}
                    </span>
                    <span style={{ padding: "6px 9px", borderRadius: "9px", background: "rgba(255,255,255,0.10)", fontSize: "12px", fontWeight: 700 }}>
                      ⏱ {nextFollowStop.etaMinutes > 0 ? `${nextFollowStop.etaMinutes} dk` : "Varış"}
                    </span>
                  </div>
                )}
              </div>
              <div className="vehicle-speed-card">
  <div className="vehicle-speed-card__header">
    <span>ANLIK HIZ</span>

    <span>
      {followedVehicleData?.vehicleStatus ||
        "Hareket ediyor"}
    </span>
  </div>

  <div className="vehicle-speed-card__value">
    <strong>
      {Math.round(
        Number(
          followedVehicleData?.currentSpeedKmh ?? 0
        )
      )}
    </strong>

    <span>km/sa</span>
  </div>

  <div className="vehicle-speed-card__bar">
    <div
      className="vehicle-speed-card__fill"
      style={{
        width: `${Math.min(
          100,
          (
            Number(
              followedVehicleData?.currentSpeedKmh ?? 0
            ) /
            Math.max(
              1,
              Number(
                followedVehicleData?.maximumSpeedKmh ?? 50
              )
            )
          ) * 100
        )}%`,
      }}
    />
  </div>

  <div className="vehicle-speed-card__footer">
    <span>
      {followedVehicleData?.isWaitingAtStop
        ? "🚏 Durakta bekliyor"
        : "🚌 Hareket halinde"}
    </span>

    <span>
      Maks.{" "}
      {Math.round(
        Number(
          followedVehicleData?.maximumSpeedKmh ?? 50
        )
      )}{" "}
      km/sa
    </span>
  </div>
</div>

              <div style={{ marginTop: "15px", fontSize: "12px", fontWeight: 800, color: "rgba(255,255,255,0.72)" }}>
                DURAKLAR
              </div>

              <div style={{ marginTop: "9px" }}>
                {visibleFollowStops.length > 0 ? visibleFollowStops.map((stop, index) => {
                  const isCurrent = !stop.passed && stop.id === nextFollowStop?.id;
                  return (
                    <div key={stop.id ?? `${stop.name}-${index}`} style={{ position: "relative", display: "grid", gridTemplateColumns: "28px 1fr auto", gap: "9px", minHeight: "55px" }}>
                      {index < visibleFollowStops.length - 1 && (
                        <div style={{ position: "absolute", left: "13px", top: "25px", bottom: "-4px", width: "2px", background: stop.passed ? "rgba(34,197,94,0.55)" : "rgba(255,255,255,0.16)" }} />
                      )}
                      <div style={{ width: "28px", height: "28px", display: "grid", placeItems: "center", borderRadius: "50%", zIndex: 1, background: stop.passed ? "#22c55e" : isCurrent ? "#8b5cf6" : "rgba(255,255,255,0.10)", border: isCurrent ? "3px solid rgba(221,214,254,0.55)" : "2px solid rgba(255,255,255,0.18)", fontSize: "12px" }}>
                        {stop.passed ? "✓" : isCurrent ? "🚌" : ""}
                      </div>
                      <div style={{ paddingTop: "3px", minWidth: 0 }}>
                        <div style={{ fontSize: "13px", fontWeight: isCurrent ? 800 : 650, color: stop.passed ? "rgba(255,255,255,0.52)" : "#ffffff", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                          {stop.name}
                        </div>
                        {!stop.passed && (
                          <div style={{ marginTop: "3px", fontSize: "11px", color: isCurrent ? "#c4b5fd" : "rgba(255,255,255,0.55)" }}>
                            {formatFollowDistance(stop.remainingDistance)} • {stop.etaMinutes > 0 ? `${stop.etaMinutes} dk` : "Varış"}
                          </div>
                        )}
                      </div>
                      <div style={{ paddingTop: "4px", color: "rgba(255,255,255,0.38)", fontSize: "11px" }}>
                        {stop.orderNumber || index + 1}
                      </div>
                    </div>
                  );
                }) : (
                  <div style={{ padding: "13px", borderRadius: "12px", background: "rgba(255,255,255,0.06)", color: "rgba(255,255,255,0.65)", fontSize: "12px" }}>
                    Bu güzergah için durak veya rota geometrisi bulunamadı.
                  </div>
                )}
              </div>

              <div style={{ marginTop: "12px" }}>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: "11px", color: "rgba(255,255,255,0.62)", marginBottom: "6px" }}>
                  <span>Güzergah ilerlemesi</span>
                  <span>%{Number(followedVehicleData?.progressPercent || 0).toFixed(1)}</span>
                </div>
                <div style={{ height: "8px", borderRadius: "999px", overflow: "hidden", background: "rgba(255,255,255,0.12)" }}>
                  <div style={{ width: `${Math.min(100, Math.max(0, Number(followedVehicleData?.progressPercent || 0)))}%`, height: "100%", borderRadius: "999px", background: "linear-gradient(90deg, #8b5cf6, #22c55e)", transition: "width 250ms linear" }} />
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {locationAnalysisResult && locationAnalysisHeatmapLayerRef.current && (
        <div
          style={{
            position: "absolute",
            right: "22px",
            bottom: "24px",
            zIndex: 8500,
            width: "210px",
            padding: "14px",
            borderRadius: "16px",
            background: "rgba(62, 42, 88, 0.96)",
            color: "#ffffff",
            border: "1px solid rgba(192, 132, 252, 0.35)",
            boxShadow: "0 16px 35px rgba(45, 24, 70, 0.45)",
            backdropFilter: "blur(12px)",
          }}
        >
          <div
            style={{
              fontSize: "13px",
              fontWeight: 800,
              marginBottom: "10px",
            }}
          >
            🔥 Konum Analizi Isı Haritası
          </div>

          <div
            style={{
              height: "12px",
              borderRadius: "999px",
              background:
                "linear-gradient(90deg, #7c3aed 0%, #a855f7 20%, #22c55e 40%, #eab308 60%, #f97316 80%, #dc2626 100%)",
              border: "1px solid rgba(255,255,255,0.2)",
            }}
          />

          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              marginTop: "6px",
              fontSize: "10px",
              color: "rgba(255,255,255,0.72)",
            }}
          >
            <span>Düşük</span>
            <span>Orta</span>
            <span>Yüksek</span>
          </div>

          <div
            style={{
              marginTop: "9px",
              fontSize: "10px",
              lineHeight: 1.4,
              color: "rgba(255,255,255,0.62)",
            }}
          >
            Renk yoğunluğu, kriter ağırlığı ve kullanıcı puanına göre
            hesaplanan analiz sonucunu gösterir.
          </div>
        </div>
      )}

      {isDrawingAnalysisArea && (
        <div
          style={{
            position: "absolute",
            top: "105px",
            left: "50%",
            transform: "translateX(-50%)",
            zIndex: 9000,
            padding: "12px 18px",
            borderRadius: "14px",
            background: "rgba(30, 41, 59, 0.92)",
            color: "#ffffff",
            fontSize: "14px",
            fontWeight: 700,
            boxShadow: "0 14px 35px rgba(15, 23, 42, 0.3)",
            backdropFilter: "blur(10px)",
            pointerEvents: "none",
          }}
        >
          📐 Hedef bölgeyi çiziniz. Çizimi bitirmek için başlangıç
          noktasına tıklayın.
        </div>
      )}
{adminLoginOpen && (
  <div className="draw-popup-overlay">
    <div className="draw-popup">
      <h2>Admin Girişi</h2>

      <label>Kullanıcı</label>
      <input type="text" value="admin" readOnly />

      <label>Lütfen şifrenizi giriniz</label>
      <input
        type="password"
        placeholder="Admin şifresi"
        value={adminPassword}
        onChange={(e) => setAdminPassword(e.target.value)}
      />

      <div className="popup-actions">
        <button
          className="cancel-btn"
          onClick={() => {
            setAdminLoginOpen(false);
            setAdminPassword("");
          }}
        >
          İptal
        </button>

        <button className="save-btn" onClick={handleAdminLogin}>
          Giriş Yap
        </button>
      </div>
    </div>
  </div>
)}
      {locationAnalysisOpen && (
        <div className="draw-popup-overlay">
          <div
            className="draw-popup"
            style={{
              width: "520px",
              maxWidth: "calc(100vw - 28px)",
              maxHeight: "90vh",
              overflowY: "auto",
              padding: "22px",
            }}
          >
            <h2
              style={{
                marginBottom: "16px",
                fontSize: "26px",
              }}
            >
              📍 Konum Analizi
            </h2>

            <div
              className="projection-box"
              style={{
                padding: "14px 16px",
                marginBottom: "16px",
              }}
            >
              <div
                style={{
                  fontWeight: 800,
                  marginBottom: "4px",
                  color: "#ffffff",
                }}
              >
                1. Hedef Bölge
              </div>

              {analysisPolygon ? (
                <>
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "8px",
                      marginBottom: "10px",
                      color: "#86efac",
                      fontSize: "13px",
                      fontWeight: 700,
                    }}
                  >
                    <span>✅</span>
                    <span>Hedef bölge başarıyla seçildi.</span>
                  </div>

                  <div
                    style={{
                      display: "flex",
                      gap: "8px",
                      flexWrap: "wrap",
                    }}
                  >
                    <button
                      type="button"
                      className="save-btn"
                      onClick={startAnalysisPolygonDrawing}
                      style={{
                        width: "auto",
                        minWidth: "130px",
                        margin: 0,
                        padding: "8px 12px",
                        fontSize: "12px",
                      }}
                    >
                      ✏️ Yeniden Çiz
                    </button>

                    <button
                      type="button"
                      className="cancel-btn"
                      onClick={() => {
                        if (analysisPolygon) {
                          vectorSourceRef.current.removeFeature(
                            analysisPolygon
                          );
                        }

                        setAnalysisPolygon(null);
                        setAnalysisPolygonWkt("");
                      }}
                      style={{
                        width: "auto",
                        minWidth: "110px",
                        margin: 0,
                        padding: "8px 12px",
                        fontSize: "12px",
                      }}
                    >
                      Alanı Sil
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <div
                    style={{
                      marginBottom: "10px",
                      fontSize: "13px",
                      lineHeight: 1.45,
                      color: "rgba(255,255,255,0.78)",
                    }}
                  >
                    Analiz yapılacak hedef bölgeyi harita üzerinde polygon
                    çizerek belirleyiniz.
                  </div>

                  <button
                    type="button"
                    className="save-btn"
                    onClick={startAnalysisPolygonDrawing}
                    style={{
                      width: "100%",
                      margin: 0,
                      padding: "9px 12px",
                      fontSize: "13px",
                    }}
                  >
                    📐 Alan Çizmeye Başla
                  </button>
                </>
              )}
            </div>

            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "12px",
                marginBottom: "12px",
              }}
            >
              <div style={{ minWidth: 0 }}>
                <div
                  style={{
                    fontWeight: 800,
                    fontSize: "17px",
                    color: "#ffffff",
                  }}
                >
                  2. Analiz Kriterleri
                </div>

                <div
                  style={{
                    marginTop: "2px",
                    color: "rgba(255,255,255,0.58)",
                    fontSize: "12px",
                  }}
                >
                  En az 2, en fazla 5 farklı kategori seçiniz.
                </div>
              </div>

              <button
                type="button"
                className="save-btn"
                disabled={analysisCriteria.length >= 5}
                onClick={addAnalysisCriterion}
                style={{
                  width: "auto",
                  minWidth: "120px",
                  padding: "9px 13px",
                  margin: 0,
                  fontSize: "13px",
                  opacity: analysisCriteria.length >= 5 ? 0.45 : 1,
                  cursor:
                    analysisCriteria.length >= 5
                      ? "not-allowed"
                      : "pointer",
                  whiteSpace: "nowrap",
                }}
              >
                + Kriter Ekle
              </button>
            </div>

            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: "10px",
              }}
            >
              {analysisCriteria.map((criterion, index) => {
                const selectedElsewhere = analysisCriteria
                  .filter((_, itemIndex) => itemIndex !== index)
                  .map((item) => String(item.categoryId))
                  .filter(Boolean);

                return (
                  <div
                    key={index}
                    style={{
                      padding: "12px",
                      borderRadius: "14px",
                      border: "1px solid rgba(255,255,255,0.12)",
                      background: "rgba(255,255,255,0.08)",
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: "10px",
                        marginBottom: "9px",
                      }}
                    >
                      <strong
                        style={{
                          color: "#ffffff",
                          fontSize: "14px",
                        }}
                      >
                        Kriter {index + 1}
                      </strong>

                      <button
                        type="button"
                        disabled={analysisCriteria.length <= 2}
                        onClick={() => removeAnalysisCriterion(index)}
                        style={{
                          width: "auto",
                          minWidth: "58px",
                          padding: "6px 10px",
                          margin: 0,
                          border: "none",
                          borderRadius: "9px",
                          background:
                            analysisCriteria.length <= 2
                              ? "rgba(239,68,68,0.22)"
                              : "#ef4444",
                          color: "#ffffff",
                          fontSize: "12px",
                          fontWeight: 700,
                          cursor:
                            analysisCriteria.length <= 2
                              ? "not-allowed"
                              : "pointer",
                          opacity:
                            analysisCriteria.length <= 2 ? 0.45 : 1,
                        }}
                      >
                        Sil
                      </button>
                    </div>

                    <div
                      style={{
                        display: "grid",
                        gridTemplateColumns: "minmax(0, 1fr) 112px",
                        gap: "10px",
                        alignItems: "end",
                      }}
                    >
                      <div style={{ minWidth: 0 }}>
                        <label
                          style={{
                            display: "block",
                            marginBottom: "5px",
                            color: "rgba(255,255,255,0.82)",
                            fontSize: "12px",
                            fontWeight: 700,
                          }}
                        >
                          Kategori
                        </label>

                        <select
                          value={criterion.categoryId}
                          onChange={(event) =>
                            updateAnalysisCriterion(
                              index,
                              "categoryId",
                              event.target.value
                            )
                          }
                          style={{
                            width: "100%",
                            height: "42px",
                            margin: 0,
                            padding: "0 11px",
                            borderRadius: "11px",
                            background: "rgba(255,255,255,0.96)",
                            color: "#334155",
                            fontSize: "13px",
                          }}
                        >
                          <option value="">Kategori seçiniz</option>

                          {poiMainCategories.map((mainCategory) => (
                            <optgroup
                              key={`main-${mainCategory.id}`}
                              label={mainCategory.name}
                            >
                              <option
                                value={mainCategory.id}
                                disabled={selectedElsewhere.includes(
                                  String(mainCategory.id)
                                )}
                              >
                                {mainCategory.name} (Ana)
                              </option>

                              {poiCategories
                                .filter(
                                  (category) =>
                                    Number(category.parentCategoryId) ===
                                    Number(mainCategory.id)
                                )
                                .map((subCategory) => (
                                  <option
                                    key={subCategory.id}
                                    value={subCategory.id}
                                    disabled={selectedElsewhere.includes(
                                      String(subCategory.id)
                                    )}
                                  >
                                    {subCategory.name}
                                  </option>
                                ))}
                            </optgroup>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label
                          style={{
                            display: "block",
                            marginBottom: "5px",
                            color: "rgba(255,255,255,0.82)",
                            fontSize: "12px",
                            fontWeight: 700,
                          }}
                        >
                          Puan
                        </label>

                        <input
                          type="number"
                          min="1"
                          max="100"
                          placeholder="0-100"
                          value={criterion.score}
                          onChange={(event) =>
                            updateAnalysisCriterion(
                              index,
                              "score",
                              event.target.value
                            )
                          }
                          style={{
                            width: "100%",
                            height: "42px",
                            margin: 0,
                            padding: "0 10px",
                            borderRadius: "11px",
                            background: "rgba(255,255,255,0.96)",
                            color: "#334155",
                            fontSize: "13px",
                          }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <div
              style={{
                marginTop: "13px",
                padding: "12px 14px",
                borderRadius: "13px",
                border:
                  totalAnalysisScore === 100
                    ? "1px solid rgba(34,197,94,0.45)"
                    : "1px solid rgba(245,158,11,0.42)",
                background:
                  totalAnalysisScore === 100
                    ? "rgba(34,197,94,0.14)"
                    : "rgba(245,158,11,0.12)",
              }}
            >
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  gap: "12px",
                  color: "#ffffff",
                  fontWeight: 800,
                  fontSize: "14px",
                }}
              >
                <span>Toplam Puan</span>
                <span>
                  {totalAnalysisScore} / 100{" "}
                  {totalAnalysisScore === 100 ? "✅" : "⚠️"}
                </span>
              </div>

              <div
                style={{
                  marginTop: "4px",
                  fontSize: "12px",
                  color: "rgba(255,255,255,0.70)",
                }}
              >
                {totalAnalysisScore < 100 &&
                  `${100 - totalAnalysisScore} puan daha vermelisiniz.`}

                {totalAnalysisScore > 100 &&
                  `Toplam puanı ${
                    totalAnalysisScore - 100
                  } azaltmalısınız.`}

                {totalAnalysisScore === 100 &&
                  "Puan dağılımı analize hazır."}
              </div>
            </div>

            <div
              className="popup-actions"
              style={{
                position: "sticky",
                bottom: "-22px",
                margin: "14px -22px -22px",
                padding: "13px 22px 18px",
                background:
                  "linear-gradient(180deg, rgba(58,43,83,0.15), #3a2b53 38%)",
                zIndex: 2,
              }}
            >
              <button
                type="button"
                className="cancel-btn"
                onClick={() => setLocationAnalysisOpen(false)}
              >
                Kapat
              </button>

              <button
                type="button"
                className="cancel-btn"
                onClick={resetLocationAnalysis}
              >
                Temizle
              </button>

              <button
                type="button"
                className="save-btn"
                disabled={!analysisCriteriaValid}
                onClick={startLocationAnalysis}
                style={{
                  opacity: analysisCriteriaValid ? 1 : 0.45,
                  cursor: analysisCriteriaValid
                    ? "pointer"
                    : "not-allowed",
                }}
              >
                Analizi Başlat
              </button>
            </div>
          </div>
        </div>
      )}

      {poiFilterOpen && (
        <div className="draw-popup-overlay">
          <div className="draw-popup">
            <h2>POI Filtreleme</h2>

            <label>Ana Kategori</label>
            <select
              value={poiFilterMainCategoryId}
              onChange={(event) => {
                setPoiFilterMainCategoryId(event.target.value);
                setPoiFilterCategoryId("");
              }}
            >
              <option value="">Tüm ana kategoriler</option>

              {poiMainCategories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>

            <label>Alt Kategori</label>
            <select
              value={poiFilterCategoryId}
              disabled={!poiFilterMainCategoryId}
              onChange={(event) =>
                setPoiFilterCategoryId(event.target.value)
              }
            >
              <option value="">
                {poiFilterMainCategoryId
                  ? "Tüm alt kategoriler"
                  : "Önce ana kategori seçiniz"}
              </option>

              {poiFilterSubCategories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>

            <div className="projection-box">
              <div>
                {!poiFilterMainCategoryId
                  ? "Tüm POI kayıtları gösterilecek."
                  : poiFilterCategoryId
                    ? "Yalnızca seçilen alt kategori gösterilecek."
                    : "Seçilen ana kategoriye ait tüm POI kayıtları gösterilecek."}
              </div>
            </div>

            <div className="popup-actions">
              <button
                type="button"
                className="cancel-btn"
                onClick={() => setPoiFilterOpen(false)}
              >
                Kapat
              </button>

              <button
                type="button"
                className="cancel-btn"
                onClick={clearPoiFilter}
              >
                Filtreyi Temizle
              </button>

              <button
                type="button"
                className="save-btn"
                onClick={applyPoiFilter}
              >
                Filtrele
              </button>
            </div>
          </div>
        </div>
      )}

      {simulationModalOpen && (
        <div className="draw-popup-overlay" style={{ zIndex: 12500 }}>
          <div
            className="draw-popup"
            style={{
              width: "440px",
              maxWidth: "calc(100vw - 30px)",
            }}
          >
            <h2>
              {simulationAction === "start"
                ? "▶️ Araç Simülasyonunu Başlat"
                : "⏹️ Araç Simülasyonunu Durdur"}
            </h2>

            <label>Güzergah</label>
            <select
              value={simulationRouteId}
              disabled={simulationActionLoading}
              onChange={async (event) => {
                const routeId = event.target.value;
                setSimulationRouteId(routeId);
                await getSimulationStatus(routeId);
              }}
            >
              <option value="">Güzergah seçiniz</option>
              {routes.map((route) => {
                const routeId = route.id ?? route.Id;
                const routeName = route.name ?? route.Name ?? `Güzergah ${routeId}`;

                return (
                  <option key={routeId} value={routeId}>
                    {routeName}
                  </option>
                );
              })}
            </select>

            <div className="projection-box">
              {simulationStatusLoading ? (
                <div>Simülasyon durumu kontrol ediliyor...</div>
              ) : selectedSimulationStatus &&
                (selectedSimulationStatus.isRunning ??
                  selectedSimulationStatus.IsRunning) ? (
                <>
                  <div>
                    <strong>Durum:</strong> Aktif
                  </div>
                  <div>
                    <strong>İlerleme:</strong>{" "}
                    %{Number(
                      selectedSimulationStatus.progressPercent ??
                        selectedSimulationStatus.ProgressPercent ??
                        0
                    ).toFixed(1)}
                  </div>
                </>
              ) : (
                <div>Bu güzergah için aktif simülasyon bulunmuyor.</div>
              )}
            </div>

            <div
              style={{
                marginTop: "10px",
                fontSize: "12px",
                lineHeight: 1.5,
                color: "rgba(255,255,255,0.72)",
              }}
            >
              {simulationAction === "start"
                ? "Araç, seçilen güzergahın OSRM rota geometrisi üzerinde hareket etmeye başlayacaktır."
                : "Seçilen güzergahın aktif araç simülasyonu durdurulacaktır."}
            </div>

            <div className="popup-actions">
              <button
                type="button"
                className="cancel-btn"
                disabled={simulationActionLoading}
                onClick={closeSimulationModal}
              >
                İptal
              </button>

              <button
                type="button"
                className={simulationAction === "start" ? "save-btn" : "delete-btn"}
                disabled={
                  simulationActionLoading ||
                  !simulationRouteId ||
                  (simulationAction === "start" &&
                    Boolean(
                      selectedSimulationStatus?.isRunning ??
                        selectedSimulationStatus?.IsRunning
                    )) ||
                  (simulationAction === "stop" &&
                    !Boolean(
                      selectedSimulationStatus?.isRunning ??
                        selectedSimulationStatus?.IsRunning
                    ))
                }
                onClick={runSimulationAction}
              >
                {simulationActionLoading
                  ? "İşlem yapılıyor..."
                  : simulationAction === "start"
                    ? "Simülasyonu Başlat"
                    : "Simülasyonu Durdur"}
              </button>
            </div>
          </div>
        </div>
      )}

      {stopPopupOpen && (
        <div className="draw-popup-overlay">
          <div className="draw-popup">
            <h2>Yeni Durak Ekle</h2>

            <label>Durak Adı</label>
            <input
              type="text"
              placeholder="Örn: Merkez Durağı"
              value={stopName}
              onChange={(event) => setStopName(event.target.value)}
            />

            <label>Güzergah</label>
            <select
              value={selectedRouteId}
              onChange={(event) => setSelectedRouteId(event.target.value)}
            >
              <option value="">Güzergah seçiniz</option>

              {routes.map((route) => {
                const routeId = route.id ?? route.Id;
                const routeName = route.name ?? route.Name;

                return (
                  <option key={routeId} value={routeId}>
                    {routeName}
                  </option>
                );
              })}
            </select>

            <div className="projection-box">
              <div>
                Seçtiğiniz nokta, seçilen güzergaha durak olarak eklenecek.
              </div>
            </div>

            <div className="popup-actions">
              <button
                type="button"
                className="cancel-btn"
                disabled={stopSaving}
                onClick={cancelStopPopup}
              >
                İptal
              </button>

              <button
                type="button"
                className="save-btn"
                disabled={stopSaving}
                onClick={saveStop}
              >
                {stopSaving ? "Kaydediliyor..." : "Durak Kaydet"}
              </button>
            </div>
          </div>
        </div>
      )}

      {poiPopupOpen && (
        <div className="draw-popup-overlay">
          <div className="draw-popup">
            <h2>Yeni POI Ekle</h2>

            <label>POI Adı</label>
            <input
              type="text"
              placeholder="Örn: Merkez Cafe"
              value={poiName}
              onChange={(event) => setPoiName(event.target.value)}
            />

            <label>Ana Kategori</label>
            <select
              value={poiMainCategoryId}
              onChange={(event) => {
                setPoiMainCategoryId(event.target.value);
                setPoiCategoryId("");
              }}
            >
              <option value="">Ana kategori seçiniz</option>

              {poiMainCategories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>

            <label>Alt Kategori</label>
            <select
              value={poiCategoryId}
              disabled={!poiMainCategoryId}
              onChange={(event) => setPoiCategoryId(event.target.value)}
            >
              <option value="">
                {poiMainCategoryId
                  ? "Alt kategori seçiniz"
                  : "Önce ana kategori seçiniz"}
              </option>

              {poiSubCategories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>

            <label>Açılış Saati</label>
            <input
              type="time"
              value={poiOpeningTime}
              onChange={(event) => setPoiOpeningTime(event.target.value)}
            />

            <label>Kapanış Saati</label>
            <input
              type="time"
              value={poiClosingTime}
              onChange={(event) => setPoiClosingTime(event.target.value)}
            />

            <div className="projection-box">
              <div>
                Mesai: {poiOpeningTime} - {poiClosingTime}
              </div>
            </div>

            <div className="popup-actions">
              <button
                type="button"
                className="cancel-btn"
                onClick={cancelPoiPopup}
              >
                İptal
              </button>

              <button type="button" className="save-btn" onClick={savePoi}>
                POI Kaydet
              </button>
            </div>
          </div>
        </div>
      )}

      {popupOpen && (
        <div className="draw-popup-overlay">
          <div className="draw-popup">
            <h2>Yeni {pendingData?.type}</h2>

            <label>İsim</label>
            <input
              type="text"
              placeholder="Örn: Okul, Yol, Bölge"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
<label>Renk</label>
<div className="color-picker-row">
  <input
    type="color"
    value={color}
    onChange={(e) => setColor(e.target.value)}
  />
  <span>{color}</span>
</div>

            <label>Not</label>
            <textarea
              placeholder="Açıklama ekleyebilirsiniz"
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />

            <div className="coordinate-box">{pendingData?.coordinateInfo}</div>

            <div className="projection-box">
              <div>{new Date().toLocaleString("tr-TR")}</div>
            </div>

            <div className="popup-actions">
              <button className="cancel-btn" onClick={cancelPopup}>
                İptal
              </button>
              <button className="save-btn" onClick={saveGeometry}>
                Kaydet
              </button>
            </div>
          </div>
        </div>
      )}

      {infoPopupOpen && selectedFeature && (
        <div className="draw-popup-overlay">
          <div
            className="draw-popup"
            style={{
              maxHeight: "88vh",
              overflowY: "auto",
            }}
          >
            <h2>
              {selectedFeature.get("type") === "POI"
                ? `${getPoiIcon(
                    selectedFeature.get("categoryName"),
                    selectedFeature.get("parentCategoryName")
                  )} POI Bilgisi`
                : selectedFeature.get("type") === "Stop"
                  ? "🚏 Durak Bilgisi"
                  : selectedFeature.get("type") === "RouteLine"
                    ? "🚌 Güzergah Bilgisi"
                    : selectedFeature.get("type") === "Vehicle"
                      ? "🚌 Araç Simülasyonu"
                      : "Çizim Bilgisi"}
            </h2>

            {selectedFeature.get("type") === "POI" ? (
              <>
                <div className="projection-box">
                  <div>
                    <strong>POI Adı:</strong>{" "}
                    {selectedFeature.get("name") || "-"}
                  </div>

                  <div>
                    <strong>Kategori:</strong>{" "}
                    {selectedFeature.get("parentCategoryName")
                      ? `${selectedFeature.get(
                          "parentCategoryName"
                        )} / ${selectedFeature.get("categoryName")}`
                      : selectedFeature.get("categoryName") || "-"}
                  </div>

                  <div>
                    <strong>Mesai Saatleri:</strong>{" "}
                    {selectedFeature.get("workingHours") || "-"}
                  </div>

                  <div>
                    <strong>Ekleyen:</strong>{" "}
                    {selectedFeature.get("username") || "-"}
                  </div>

                  {selectedFeature.get("analysisScore") !== undefined && (
                    <div
                      style={{
                        marginTop: "12px",
                        padding: "12px",
                        borderRadius: "12px",
                        background: "rgba(249, 115, 22, 0.12)",
                        border: "1px solid rgba(249, 115, 22, 0.3)",
                      }}
                    >
                      <div style={{ fontWeight: 800, marginBottom: "8px" }}>
                        📊 Analiz Sonucu
                      </div>
                      <div>
                        <strong>Analiz Puanı:</strong>{" "}
                        {Number(selectedFeature.get("analysisScore") || 0).toFixed(1)}
                      </div>
                      <div>
                        <strong>Kriter Ağırlığı:</strong>{" "}
                        {selectedFeature.get("criterionScore") || 0}
                      </div>
                      <div>
                        <strong>Kullanıcı Ortalaması:</strong>{" "}
                        ⭐ {Number(selectedFeature.get("averageReviewScore") || 0).toFixed(1)} / 5
                      </div>
                      <div>
                        <strong>Değerlendirme:</strong>{" "}
                        {selectedFeature.get("reviewCount") || 0}
                      </div>
                    </div>
                  )}
                </div>

                <div className="projection-box">
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: "12px",
                    }}
                  >
                    <strong>Ortalama Puan:</strong>

                    <div
                      style={{
                        color: "#facc15",
                        fontSize: "18px",
                        fontWeight: 800,
                      }}
                    >
                      ⭐ {poiAverageScore.toFixed(1)} / 5
                    </div>
                  </div>

                  <div
                    style={{
                      marginTop: "6px",
                      fontSize: "13px",
                      opacity: 0.8,
                    }}
                  >
                    {poiReviewCount} değerlendirme
                  </div>
                </div>

                <div
                  className="projection-box"
                  style={{
                    maxHeight: "210px",
                    overflowY: "auto",
                  }}
                >
                  <strong>Yorumlar</strong>

                  {poiReviews.length === 0 ? (
                    <div
                      style={{
                        marginTop: "10px",
                        fontSize: "13px",
                        opacity: 0.72,
                      }}
                    >
                      Bu POI için henüz yorum yapılmamış.
                    </div>
                  ) : (
                    <div
                      style={{
                        display: "flex",
                        flexDirection: "column",
                        gap: "10px",
                        marginTop: "10px",
                      }}
                    >
                      {poiReviews.map((review) => {
                        const score = Math.min(
                          5,
                          Math.max(0, Number(review.score) || 0)
                        );

                        return (
                          <div
                            key={review.id}
                            style={{
                              padding: "10px",
                              borderRadius: "10px",
                              background: "rgba(90, 61, 126, 0.35)",
                            }}
                          >
                            <div
                              style={{
                                display: "flex",
                                justifyContent: "space-between",
                                gap: "10px",
                              }}
                            >
                              <strong>
                                {review.username || "Kullanıcı"}
                              </strong>

                              <span style={{ color: "#facc15" }}>
                                {"★".repeat(score)}
                                {"☆".repeat(5 - score)}
                              </span>
                            </div>

                            {review.comment && (
                              <div
                                style={{
                                  marginTop: "6px",
                                  fontSize: "13px",
                                  lineHeight: 1.4,
                                  whiteSpace: "pre-wrap",
                                  overflowWrap: "anywhere",
                                }}
                              >
                                {review.comment}
                              </div>
                            )}

                            <div
                              style={{
                                marginTop: "6px",
                                fontSize: "11px",
                                opacity: 0.6,
                              }}
                            >
                              {review.createdDate
                                ? new Date(
                                    review.createdDate
                                  ).toLocaleString("tr-TR")
                                : ""}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div
                  className="projection-box"
                  style={{
                    maxHeight: "260px",
                    overflowY: "auto",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: "10px",
                    }}
                  >
                    <strong>📷 Fotoğraflar</strong>
                    <span style={{ fontSize: "12px", opacity: 0.7 }}>
                      {poiPhotos.length} fotoğraf
                    </span>
                  </div>

                  {poiPhotosLoading ? (
                    <div style={{ marginTop: "10px", fontSize: "13px", opacity: 0.72 }}>
                      Fotoğraflar yükleniyor...
                    </div>
                  ) : poiPhotos.length === 0 ? (
                    <div style={{ marginTop: "10px", fontSize: "13px", opacity: 0.72 }}>
                      Bu POI için henüz fotoğraf eklenmemiş.
                    </div>
                  ) : (
                    <div
                      style={{
                        display: "grid",
                        gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
                        gap: "10px",
                        marginTop: "12px",
                      }}
                    >
                      {poiPhotos.map((photo) => (
                        <a
                          key={photo.id}
                          href={photo.url}
                          target="_blank"
                          rel="noreferrer"
                          style={{
                            display: "block",
                            color: "inherit",
                            textDecoration: "none",
                          }}
                        >
                          <img
                            src={photo.url}
                            alt={`${selectedFeature.get("name") || "POI"} fotoğrafı`}
                            loading="lazy"
                            style={{
                              width: "100%",
                              height: "110px",
                              objectFit: "cover",
                              borderRadius: "10px",
                              border: "1px solid rgba(255,255,255,0.16)",
                              display: "block",
                            }}
                          />
                          <div
                            style={{
                              marginTop: "5px",
                              fontSize: "11px",
                              opacity: 0.72,
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                              whiteSpace: "nowrap",
                            }}
                          >
                            {photo.username || "Kullanıcı"}
                          </div>
                        </a>
                      ))}
                    </div>
                  )}
                </div>
              </>
            ) : selectedFeature.get("type") === "Stop" ? (
              <div className="projection-box">
                <div>
                  <strong>Durak Adı:</strong>{" "}
                  {selectedFeature.get("name") || "-"}
                </div>

                <div>
                  <strong>Güzergah:</strong>{" "}
                  {selectedFeature.get("routeName") || "-"}
                </div>

                <div>
                  <strong>Sıra:</strong>{" "}
                  {selectedFeature.get("orderNumber") || "-"}
                </div>
                <div>
  <strong>Günlük Sefer Sayısı:</strong>{" "}
  {Number(
    selectedFeature.get("dailyTripCount") ?? 0
  )}
</div>

                <div>
                  <strong>Ekleyen:</strong>{" "}
                  {selectedFeature.get("username") || "-"}
                </div>
              </div>
) : selectedFeature.get("type") === "RouteLine" ? (
  <div className="projection-box">
    <div>
      <strong>Güzergah:</strong>{" "}
      {selectedFeature.get("routeName") ||
        selectedFeature.get("name") ||
        "-"}
    </div>

    <div style={{ marginTop: "8px" }}>
      <strong>Günlük Sefer Sayısı:</strong>{" "}
      {selectedFeature.get("dailyTripCount") ?? "-"}
    </div>
    <div style={{ marginTop: "8px" }}>
  <strong>Yoğunluk:</strong>{" "}
  {(() => {
    const count = Number(
      selectedFeature.get("dailyTripCount") ?? 0
    );

    if (count <= 5) {
      return "🟢 Düşük";
    }

    if (count <= 10) {
      return "🟡 Orta";
    }

    if (count <= 20) {
      return "🟠 Yüksek";
    }

    return "🔴 Çok Yüksek";
  })()}
</div>
  </div>

            ) : selectedFeature.get("type") === "Vehicle" ? (
              <div className="projection-box">
                <div>
                  <strong>Güzergah:</strong>{" "}
                  {selectedFeature.get("routeName") || "-"}
                </div>

                <div>
                  <strong>İlerleme:</strong>{" "}
                  %{Number(
                    selectedFeature.get("progressPercent") || 0
                  ).toFixed(1)}
                </div>

                <div
                  style={{
                    height: "10px",
                    marginTop: "10px",
                    borderRadius: "999px",
                    overflow: "hidden",
                    background: "rgba(255,255,255,0.16)",
                  }}
                >
                  <div
                    style={{
                      width: `${Math.min(
                        100,
                        Math.max(
                          0,
                          Number(
                            selectedFeature.get("progressPercent") || 0
                          )
                        )
                      )}%`,
                      height: "100%",
                      borderRadius: "999px",
                      background:
                        "linear-gradient(90deg, #f59e0b, #22c55e)",
                      transition: "width 250ms linear",
                    }}
                  />
                </div>

                <div style={{ marginTop: "10px" }}>
                  <strong>Durum:</strong>{" "}
                  {selectedFeature.get("isRunning")
                    ? "Hareket ediyor"
                    : "Simülasyon tamamlandı"}
                </div>
              </div>
            ) : (
              <>
                <input
                  type="text"
                  value={
                    isEditingInfo
                      ? editName
                      : selectedFeature.get("name") || "İsimsiz"
                  }
                  readOnly={!isEditingInfo}
                  onChange={(e) => setEditName(e.target.value)}
                />

                <label>Renk</label>
                <div className="color-picker-row">
                  <input
                    type="color"
                    value={
                      isEditingInfo
                        ? editColor
                        : selectedFeature.get("color") || "#2563eb"
                    }
                    disabled={!isEditingInfo}
                    onChange={(e) => setEditColor(e.target.value)}
                  />
                  <span>
                    {isEditingInfo
                      ? editColor
                      : selectedFeature.get("color") || "#2563eb"}
                  </span>
                </div>

                <label>Not</label>
                <textarea
                  value={
                    isEditingInfo
                      ? editNote
                      : selectedFeature.get("note") || "Not girilmemiş."
                  }
                  readOnly={!isEditingInfo}
                  onChange={(e) => setEditNote(e.target.value)}
                />

                <div className="coordinate-box">
                  {selectedFeature.get("coordinateInfo") ||
                    "Koordinat bilgisi yok."}
                </div>
              </>
            )}

            {polygonAnalysis && (
              <div className="projection-box">
                <div>
                  Polygon içindeki/kesişen nokta: {polygonAnalysis.pointCount}
                </div>
                <div>Polygon ile kesişen line: {polygonAnalysis.lineCount}</div>
                <div>
                  Polygon ile kesişen polygon: {polygonAnalysis.polygonCount}
                </div>
                <div>Toplam: {polygonAnalysis.total}</div>
              </div>
            )}

            <div className="projection-box">
              <div>
                {selectedFeature.get("type") === "Vehicle"
                  ? selectedFeature.get("updatedDate")
                    ? `Son güncelleme: ${new Date(
                        selectedFeature.get("updatedDate")
                      ).toLocaleString("tr-TR")}`
                    : "Güncelleme bilgisi yok"
                  : selectedFeature.get("createdDate")
                    ? new Date(
                        selectedFeature.get("createdDate")
                      ).toLocaleString("tr-TR")
                    : "Tarih bilgisi yok"}
              </div>
            </div>

            <div className="popup-actions">
              {selectedFeature.get("type") === "POI" ? (
                <>
                  <button className="save-btn" onClick={openReviewModal}>
                    ⭐ Puan Ver
                  </button>

                  <button
                    className="cancel-btn"
                    onClick={() => {
                      setInfoPopupOpen(false);
                      setPoiReviews([]);
                      setPoiAverageScore(0);
                      setPoiReviewCount(0);
                      setPoiPhotos([]);
                    }}
                  >
                    Kapat
                  </button>
                </>
              ) : selectedFeature.get("type") === "Vehicle" ? (
                <>
                  <button
                    className="save-btn"
                    onClick={() => {
                      const routeId = Number(
                        selectedFeature.get("routeId")
                      );

                      if (followedVehicleRouteId === routeId) {
                        stopFollowingVehicle();
                      } else {
                        startFollowingVehicle(routeId);
                      }

                      setInfoPopupOpen(false);
                    }}
                  >
                    {followedVehicleRouteId ===
                    Number(selectedFeature.get("routeId"))
                      ? "Takibi Bırak"
                      : "🧭 Aracı Takip Et"}
                  </button>

                  <button
                    className="cancel-btn"
                    onClick={() => setInfoPopupOpen(false)}
                  >
                    Kapat
                  </button>
                </>
              ) : selectedFeature.get("type") === "Stop" ? (
                <button
                  className="cancel-btn"
                  onClick={() => setInfoPopupOpen(false)}
                >
                  Kapat
                </button>
              ) : !isEditingInfo ? (
                <>
                  <button className="delete-btn" onClick={deleteSelectedFeature}>
                    Sil
                  </button>

                  <button className="save-btn" onClick={startEditFeature}>
                    Düzenle
                  </button>

                  <button
                    className="cancel-btn"
                    onClick={() => setInfoPopupOpen(false)}
                  >
                    Kapat
                  </button>
                </>
              ) : (
                <>
                  <button className="save-btn" onClick={saveFeatureInfo}>
                    Kaydet
                  </button>

                  <button className="save-btn" onClick={startLocationEdit}>
                    Konumu Düzenle
                  </button>

                  <button
                    className="cancel-btn"
                    onClick={() => setIsEditingInfo(false)}
                  >
                    Vazgeç
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {reviewModalOpen && selectedFeature?.get("type") === "POI" && (
        <div
          className="draw-popup-overlay"
          style={{ zIndex: 12000 }}
        >
          <div
            className="draw-popup"
            style={{
              width: "420px",
              maxWidth: "calc(100vw - 30px)",
            }}
          >
            <h2>⭐ POI Değerlendir</h2>

            <div
              style={{
                textAlign: "center",
                margin: "16px 0 20px",
                whiteSpace: "nowrap",
              }}
            >
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  aria-label={`${star} yıldız`}
                  onClick={() => setReviewScore(star)}
                  style={{
                    border: "none",
                    background: "transparent",
                    padding: "0 3px",
                    cursor: "pointer",
                    fontSize: "38px",
                    lineHeight: 1,
                    color:
                      star <= reviewScore
                        ? "#facc15"
                        : "rgba(255,255,255,0.25)",
                  }}
                >
                  ★
                </button>
              ))}
            </div>

            <div
              style={{
                textAlign: "center",
                marginBottom: "14px",
                fontWeight: 700,
              }}
            >
              {reviewScore > 0
                ? `${reviewScore} / 5`
                : "Bir puan seçiniz"}
            </div>

            <label>Yorumunuz</label>
            <textarea
              value={reviewComment}
              onChange={(event) =>
                setReviewComment(event.target.value)
              }
              placeholder="Bu POI hakkındaki görüşünüzü yazınız..."
              maxLength={500}
              rows={5}
            />

            <div
              style={{
                textAlign: "right",
                fontSize: "11px",
                opacity: 0.6,
                marginTop: "4px",
              }}
            >
              {reviewComment.length}/500
            </div>

            <div
              style={{
                marginTop: "14px",
                padding: "12px",
                borderRadius: "14px",
                background: "rgba(90, 61, 126, 0.35)",
                border: "1px solid rgba(255,255,255,0.14)",
              }}
            >
              <label
                htmlFor="poi-review-photo"
                style={{
                  display: "block",
                  marginBottom: "8px",
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                📷 Fotoğraf Ekle <span style={{ opacity: 0.6, fontWeight: 500 }}>(isteğe bağlı)</span>
              </label>

              <input
                id="poi-review-photo"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                disabled={reviewLoading}
                onChange={handleReviewPhotoChange}
                style={{
                  width: "100%",
                  fontSize: "13px",
                }}
              />

              <div
                style={{
                  marginTop: "7px",
                  fontSize: "11px",
                  opacity: 0.65,
                }}
              >
                JPG, PNG veya WEBP · en fazla 5 MB
              </div>

              {reviewPhotoPreview && (
                <div style={{ position: "relative", marginTop: "12px" }}>
                  <img
                    src={reviewPhotoPreview}
                    alt="Seçilen fotoğraf önizlemesi"
                    style={{
                      width: "100%",
                      maxHeight: "190px",
                      objectFit: "cover",
                      borderRadius: "12px",
                      display: "block",
                    }}
                  />

                  <button
                    type="button"
                    disabled={reviewLoading}
                    onClick={clearReviewPhoto}
                    style={{
                      position: "absolute",
                      top: "8px",
                      right: "8px",
                      width: "32px",
                      height: "32px",
                      borderRadius: "50%",
                      border: "1px solid rgba(255,255,255,0.28)",
                      background: "rgba(15,23,42,0.82)",
                      color: "#fff",
                      cursor: "pointer",
                      fontWeight: 800,
                    }}
                    aria-label="Seçilen fotoğrafı kaldır"
                  >
                    ×
                  </button>
                </div>
              )}
            </div>

            <div className="popup-actions">
              <button
                type="button"
                className="cancel-btn"
                disabled={reviewLoading}
                onClick={() => {
                  setReviewModalOpen(false);
                  setReviewScore(0);
                  setReviewComment("");
                  clearReviewPhoto();
                }}
              >
                İptal
              </button>

              <button
                type="button"
                className="save-btn"
                disabled={reviewLoading || reviewScore === 0}
                onClick={savePoiReview}
              >
                {reviewLoading ? "Kaydediliyor..." : "Kaydet"}
              </button>
            </div>
          </div>
        </div>
      )}

      {featureSelectionOpen && (
  <div className="draw-popup-overlay">
    <div className="draw-popup">
      <h2>Çizim Seç</h2>

      <div className="projection-box">
        {clickedFeatures.map((feature, index) => (
          <div key={index} style={{ marginBottom: "12px" }}>
            <b>{feature.get("type") || feature.getGeometry().getType()}</b>
            <br />
            {feature.get("name") || "İsimsiz çizim"}

            <button
              className="save-btn"
              style={{ marginTop: "8px", width: "100%" }}
              onClick={() => {
                setSelectedFeature(feature);
                setFeatureSelectionOpen(false);
                setClickedFeatures([]);
                setInfoPopupOpen(true);

                if (feature.get("type") === "POI") {
                  const poiId = feature.get("id");
                  loadPoiReviews(poiId);
                  loadPoiPhotos(poiId);
                } else {
                  setPoiReviews([]);
                  setPoiAverageScore(0);
                  setPoiReviewCount(0);
                  setPoiPhotos([]);
                }
              }}
            >
              Bu Çizimi Aç
            </button>
          </div>
        ))}
      </div>

      <div className="popup-actions">
        <button
          className="cancel-btn"
          onClick={() => {
            setFeatureSelectionOpen(false);
            setClickedFeatures([]);
          }}
        >
          Kapat
        </button>
      </div>
    </div>
  </div>
)}

      {analysisResult && (
        <div className="draw-popup-overlay">
          <div className="draw-popup">
            <h2>Tampon Bölge Analizi</h2>

            <div className="projection-box">
              <div>Point Sayısı: {analysisResult.pointCount}</div>
              <div>Line Sayısı: {analysisResult.lineCount}</div>
              <div>Polygon Sayısı: {analysisResult.polygonCount}</div>
              <div>Toplam Envanter: {analysisResult.total}</div>
            </div>

            <div className="popup-actions">
              <button
                className="delete-btn"
                onClick={() => {
                  if (analysisFeature) {
                    vectorSourceRef.current.removeFeature(analysisFeature);
                  }

                  setAnalysisFeature(null);
                  setAnalysisResult(null);
                  setActiveTool("");
                }}
              >
                Analizi Temizle
              </button>

              <button
                className="cancel-btn"
                onClick={() => setAnalysisResult(null)}
              >
                Kapat
              </button>
            </div>
          </div>
        </div>
      )}
    <QueryPanel
      open={queryPanelOpen}
      onClose={() => {
        setQueryPanelOpen(false);
        setSelectedResult(null);
      }}
      selectedResult={selectedResult}
      onSelectResult={setSelectedResult}
    />

    {locationAnalysisResult && (
      <div
        style={{
          position: "absolute",
          left: "24px",
          bottom: "24px",
          width: "350px",
          maxWidth: "calc(100vw - 48px)",
          maxHeight: "420px",
          overflowY: "auto",
          zIndex: 8500,
          padding: "18px",
          borderRadius: "18px",
        background: "linear-gradient(135deg, #4b2f6b 0%, #5b3b82 100%)",
border: "1px solid rgba(210, 170, 255, 0.35)",
boxShadow: "0 20px 45px rgba(84, 42, 130, 0.35)",
          color: "#ffffff",
          backdropFilter: "blur(12px)",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "flex-start",
            justifyContent: "space-between",
            gap: "12px",
            marginBottom: "14px",
          }}
        >
          <div>
            <div style={{ fontSize: "17px", fontWeight: 800 }}>
              📍 Konum Analizi Sonucu
            </div>
            <div
              style={{
                marginTop: "4px",
                fontSize: "12px",
                color: "rgba(255,255,255,0.62)",
              }}
            >
              {locationAnalysisResult.matchedPoiCount || 0} eşleşen POI
            </div>
          </div>

          <button
            type="button"
            onClick={clearLocationAnalysisResultStyles}
            style={{
              border: "none",
              background: "transparent",
              color: "#ffffff",
              fontSize: "20px",
              cursor: "pointer",
              lineHeight: 1,
            }}
          >
            ×
          </button>
        </div>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            gap: "9px",
            marginBottom: "14px",
          }}
        >
          <div
            style={{
              padding: "11px",
              borderRadius: "12px",
              background: "rgba(56, 189, 248, 0.12)",
            }}
          >
            <div style={{ fontSize: "11px", opacity: 0.68 }}>
              Kriter sayısı
            </div>
            <strong>{locationAnalysisResult.criteriaCount || 0}</strong>
          </div>

          <div
            style={{
              padding: "11px",
              borderRadius: "12px",
              background: "rgba(34, 197, 94, 0.12)",
            }}
          >
            <div style={{ fontSize: "11px", opacity: 0.68 }}>
              Toplam POI puanı
            </div>
            <strong>{locationAnalysisResult.totalPoiScore || 0}</strong>
          </div>
        </div>

   
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "8px",
          }}
        >
          {(locationAnalysisResult.bestPoisByCriterion || []).map((criterion) => {
            const bestCriterionPoi = criterion.bestPoi;

            return (
              <div
                key={`analysis-result-${criterion.categoryId}`}
                style={{
                  padding: "11px 12px",
                  borderRadius: "12px",
                  background: "rgba(90, 61, 126, 0.35)",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: "10px",
                  }}
                >
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: "11px", color: "rgba(255,255,255,0.58)" }}>
                      {criterion.categoryName} · En yüksek POI
                    </div>
                    <div
                      style={{
                        marginTop: "3px",
                        fontSize: "14px",
                        fontWeight: 800,
                        whiteSpace: "nowrap",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                      }}
                    >
                      {bestCriterionPoi?.name || "Uygun POI bulunamadı"}
                    </div>
                    <div
                      style={{
                        marginTop: "3px",
                        fontSize: "11px",
                        color: "rgba(255,255,255,0.62)",
                      }}
                    >
                      {bestCriterionPoi
                        ? `${Number(bestCriterionPoi.averageReviewScore || 0).toFixed(1)} yıldız · ${Number(bestCriterionPoi.reviewCount || 0)} değerlendirme`
                        : `${criterion.poiCount || 0} POI bulundu`}
                    </div>
                  </div>

                  <div
                    style={{
                      minWidth: "58px",
                      padding: "7px 10px",
                      borderRadius: "9px",
                      textAlign: "center",
                      background: bestCriterionPoi &&
                        Number(bestCriterionPoi.score) === Number(locationAnalysisResult.bestPoi?.score)
                          ? "rgba(220,38,38,0.32)"
                          : "rgba(249,115,22,0.24)",
                      fontWeight: 800,
                    }}
                  >
                    {bestCriterionPoi
                      ? Number(bestCriterionPoi.score || 0).toFixed(1)
                      : "0.0"}
                  </div>
                </div>

                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    gap: "10px",
                    marginTop: "8px",
                    paddingTop: "8px",
                    borderTop: "1px solid rgba(255,255,255,0.08)",
                    fontSize: "11px",
                    color: "rgba(255,255,255,0.7)",
                  }}
                >
                  <span>Kriter ağırlığı: {criterion.score}</span>
                  <span>{criterion.poiCount || 0} POI içinden</span>
                </div>
              </div>
            );
          })}
        </div>

        {(locationAnalysisResult.pois || []).length === 0 && (
          <div
            style={{
              marginTop: "12px",
              padding: "11px",
              borderRadius: "12px",
              background: "rgba(245, 158, 11, 0.12)",
              color: "#fde68a",
              fontSize: "12px",
              lineHeight: 1.45,
            }}
          >
            Çizilen hedef bölgede seçilen kriterlere uygun POI bulunamadı.
          </div>
        )}
      </div>
    )}

    {heatmapOpen && (
      <div className="heatmap-legend">
        <div className="legend-title">🔥 Isı Yoğunluğu</div>

        <div className="legend-bar"></div>

        <div className="legend-labels">
          <span>0 - Düşük</span>
          <span>1 - Yüksek</span>
        </div>
      </div>
    )}

    {showAuthorityPopup && (
      <div
        style={{
          position: "absolute",
          top: "105px",
          right: "28px",
          width: "330px",
          maxWidth: "calc(100vw - 40px)",
          background: "rgba(255, 255, 255, 0.97)",
          border:
            authorityPopupType === "warning"
              ? "1px solid rgba(245, 158, 11, 0.28)"
              : "1px solid rgba(124, 58, 237, 0.18)",
          borderRadius: "18px",
          padding: "16px 18px",
          display: "flex",
          alignItems: "flex-start",
          gap: "13px",
          boxShadow: "0 18px 45px rgba(15, 23, 42, 0.22)",
          zIndex: 9999,
          backdropFilter: "blur(10px)",
        }}
      >
        <div
          style={{
            width: "44px",
            height: "44px",
            minWidth: "44px",
            borderRadius: "50%",
            background:
              authorityPopupType === "warning" ? "#fff7df" : "#ede9fe",
            color:
              authorityPopupType === "warning" ? "#b45309" : "#6d28d9",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontSize: "21px",
          }}
        >
          {authorityPopupType === "warning" ? "!" : "🛡"}
        </div>

        <div style={{ flex: 1, minWidth: 0 }}>
          <div
            style={{
              color: "#2e2347",
              fontWeight: 800,
              fontSize: "16px",
              marginBottom: "5px",
            }}
          >
            {authorityPopupType === "warning"
              ? "Yetki Alanı Bulunamadı"
              : "Yetki Alanı Gösterildi"}
          </div>

          <div
            style={{
              color: "#6b6380",
              fontSize: "13px",
              lineHeight: 1.5,
              whiteSpace: "pre-line",
              overflowWrap: "anywhere",
            }}
          >
            {authorityMessage}
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowAuthorityPopup(false)}
          aria-label="Bildirimi kapat"
          style={{
            border: "none",
            background: "transparent",
            color: "#7c718f",
            fontSize: "18px",
            cursor: "pointer",
            padding: 0,
            lineHeight: 1,
          }}
        >
          ×
        </button>
      </div>
    )}
  </div>
);

//console.log(document.location.host)
};export default MapComponent;