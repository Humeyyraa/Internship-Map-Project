import { useEffect, useRef, useState } from "react";
import axios from "axios";

import Map from "ol/Map";
import View from "ol/View";
import TileLayer from "ol/layer/Tile";
import OSM from "ol/source/OSM";
import VectorLayer from "ol/layer/Vector";
import VectorSource from "ol/source/Vector";
import Draw from "ol/interaction/Draw";
import WKT from "ol/format/WKT";
import Style from "ol/style/Style";
import Stroke from "ol/style/Stroke";
import Fill from "ol/style/Fill";
import { fromLonLat } from "ol/proj";
import "ol/ol.css";

function GeoAuthoritiesPage() {
  const mapRef = useRef(null);
  const vectorSourceRef = useRef(new VectorSource());
  const drawRef = useRef(null);

  const [authorityType, setAuthorityType] = useState("role");
  const [name, setName] = useState("");
  const [selectedRoleId, setSelectedRoleId] = useState("");
  const [selectedUserId, setSelectedUserId] = useState("");
  const [wkt, setWkt] = useState("");

  const [roles, setRoles] = useState([]);
  const [users, setUsers] = useState([]);

  const [authorities, setAuthorities] = useState([]);
  const [authoritiesLoading, setAuthoritiesLoading] = useState(false);
  const [deletingAuthorityId, setDeletingAuthorityId] = useState(null);
  const [shownAuthorityId, setShownAuthorityId] = useState(null);

  useEffect(() => {
    loadRoles();
    loadUsers();
    loadAuthorities();

    const vectorLayer = new VectorLayer({
      source: vectorSourceRef.current,
    });

    const map = new Map({
      target: "geo-authority-map",
      layers: [new TileLayer({ source: new OSM() }), vectorLayer],
      view: new View({
        center: fromLonLat([35.2433, 38.9637]),
        zoom: 6,
      }),
    });

    mapRef.current = map;

    return () => {
      map.setTarget(null);
    };
  }, []);

  const loadRoles = async () => {
    try {
      const res = await axios.get("http://localhost:5165/api/Roles");
      setRoles(res.data);
    } catch (err) {
      console.error("Roller alınamadı:", err);
    }
  };

  const loadUsers = async () => {
    try {
      const res = await axios.get("http://localhost:5165/api/Users");
      setUsers(res.data);
    } catch (err) {
      console.error("Kullanıcılar alınamadı:", err);
    }
  };

  const loadAuthorities = async () => {
    try {
      setAuthoritiesLoading(true);

      const res = await axios.get(
        "http://localhost:5165/api/GeoAuthorities"
      );

      setAuthorities(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      console.error("Coğrafi yetkiler alınamadı:", err);
      setAuthorities([]);
    } finally {
      setAuthoritiesLoading(false);
    }
  };

  const startDraw = () => {
    if (!mapRef.current) return;

    vectorSourceRef.current.clear();
    setShownAuthorityId(null);
    setWkt("");

    if (drawRef.current) {
      mapRef.current.removeInteraction(drawRef.current);
      drawRef.current = null;
    }

    const draw = new Draw({
      source: vectorSourceRef.current,
      type: "Polygon",
    });

    drawRef.current = draw;
    mapRef.current.addInteraction(draw);

    draw.on("drawend", (event) => {
      const geometry = event.feature.getGeometry().clone();

      geometry.transform("EPSG:3857", "EPSG:4326");

      const wktFormat = new WKT();
      const polygonWkt = wktFormat.writeGeometry(geometry);

      setWkt(polygonWkt);

      if (drawRef.current) {
        mapRef.current.removeInteraction(drawRef.current);
        drawRef.current = null;
      }

      alert("Alan çizildi. Şimdi Kaydet butonuna basabilirsiniz.");
    });
  };

  const saveGeoAuthority = async () => {
    if (!name.trim()) {
      alert("Lütfen alan adı giriniz.");
      return;
    }

    if (!wkt) {
      alert("Lütfen haritada bir alan çiziniz.");
      return;
    }

    const body = {
      name,
      wkt,
      userId: authorityType === "user" ? Number(selectedUserId) : null,
      roleId: authorityType === "role" ? Number(selectedRoleId) : null,
    };

    if (authorityType === "role" && !selectedRoleId) {
      alert("Lütfen rol seçiniz.");
      return;
    }

    if (authorityType === "user" && !selectedUserId) {
      alert("Lütfen kullanıcı seçiniz.");
      return;
    }

    try {
      await axios.post("http://localhost:5165/api/GeoAuthorities", body);

      alert("Coğrafi yetki başarıyla kaydedildi.");

      setName("");
      setSelectedRoleId("");
      setSelectedUserId("");
      setWkt("");
      setShownAuthorityId(null);
      vectorSourceRef.current.clear();

      await loadAuthorities();
    } catch (err) {
      console.error("Coğrafi yetki kaydedilemedi:", err);
      alert(
        typeof err.response?.data === "string"
          ? err.response.data
          : "Coğrafi yetki kaydedilirken hata oluştu."
      );
    }
  };

  const showAuthorityOnMap = (authority) => {
    if (!mapRef.current || !authority?.wkt) return;

    try {
      if (drawRef.current) {
        mapRef.current.removeInteraction(drawRef.current);
        drawRef.current = null;
      }

      vectorSourceRef.current.clear();
      setWkt("");

      const feature = new WKT().readFeature(authority.wkt, {
        dataProjection: "EPSG:4326",
        featureProjection: "EPSG:3857",
      });

      feature.setStyle(
        new Style({
          stroke: new Stroke({
            color: "#7c3aed",
            width: 4,
            lineDash: [10, 7],
          }),
          fill: new Fill({
            color: "rgba(124, 58, 237, 0.20)",
          }),
        })
      );

      vectorSourceRef.current.addFeature(feature);
      setShownAuthorityId(authority.id);

      const extent = feature.getGeometry()?.getExtent();

      if (extent) {
        mapRef.current.getView().fit(extent, {
          padding: [70, 70, 70, 70],
          duration: 700,
          maxZoom: 11,
        });
      }
    } catch (err) {
      console.error("Coğrafi yetki haritada gösterilemedi:", err);
      alert("Yetki alanı haritada gösterilemedi.");
    }
  };

  const clearShownAuthority = () => {
    vectorSourceRef.current.clear();
    setShownAuthorityId(null);
    setWkt("");

    if (mapRef.current) {
      mapRef.current.getView().animate({
        center: fromLonLat([35.2433, 38.9637]),
        zoom: 6,
        duration: 500,
      });
    }
  };

  const deleteAuthority = async (authority) => {
    const confirmed = window.confirm(
      `${authority.name} adlı coğrafi yetki alanını silmek istiyor musunuz?`
    );

    if (!confirmed) return;

    try {
      setDeletingAuthorityId(authority.id);

      await axios.delete(
        `http://localhost:5165/api/GeoAuthorities/${authority.id}`
      );

      if (shownAuthorityId === authority.id) {
        clearShownAuthority();
      }

      await loadAuthorities();
      alert("Coğrafi yetki alanı silindi.");
    } catch (err) {
      console.error("Coğrafi yetki silinemedi:", err);
      alert(
        typeof err.response?.data === "string"
          ? err.response.data
          : "Coğrafi yetki silinirken hata oluştu."
      );
    } finally {
      setDeletingAuthorityId(null);
    }
  };

  const getAuthorityOwner = (authority) => {
    if (authority.userId != null) {
      return authority.username || `Kullanıcı #${authority.userId}`;
    }

    if (authority.roleId != null) {
      return authority.roleName || `Rol #${authority.roleId}`;
    }

    return "Tanımsız";
  };

  const getAuthorityTypeLabel = (authority) => {
    if (authority.userId != null) return "Kullanıcı";
    if (authority.roleId != null) return "Rol";
    return "Tanımsız";
  };

  return (
    <div className="page-card">
      <div className="page-header">
        <div>
          <h1>Coğrafi Yetkiler</h1>
          <p>Rol veya kullanıcıya özel çalışma alanı tanımlayın.</p>
        </div>
      </div>

      <div className="admin-card">
        <div className="geo-form-grid">
          <div className="form-group">
            <label>Yetki Tipi</label>
            <select
              value={authorityType}
              onChange={(e) => {
                setAuthorityType(e.target.value);
                setSelectedRoleId("");
                setSelectedUserId("");
              }}
            >
              <option value="role">Role Göre Yetki Ver</option>
              <option value="user">Kullanıcıya Göre Yetki Ver</option>
            </select>
          </div>

          {authorityType === "role" ? (
            <div className="form-group">
              <label>Rol Seç</label>
              <select
                value={selectedRoleId}
                onChange={(e) => setSelectedRoleId(e.target.value)}
              >
                <option value="">Rol seçiniz</option>
                {roles.map((role) => (
                  <option key={role.id} value={role.id}>
                    {role.name}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div className="form-group">
              <label>Kullanıcı Seç</label>
              <select
                value={selectedUserId}
                onChange={(e) => setSelectedUserId(e.target.value)}
              >
                <option value="">Kullanıcı seçiniz</option>
                {users.map((user) => (
                  <option key={user.id} value={user.id}>
                    {user.username}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="form-group">
            <label>Alan Adı</label>
            <input
              placeholder="Örn: Marmara Bölgesi"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
        </div>

        <div id="geo-authority-map" className="geo-authority-map"></div>

        {wkt && (
          <div className="geo-wkt-box">
            <b>Çizilen Alan WKT:</b> {wkt}
          </div>
        )}

        <div className="geo-actions">
          <button className="save-btn" onClick={startDraw}>
            Alan Çiz
          </button>

          <button className="save-btn" onClick={saveGeoAuthority}>
            Kaydet
          </button>

          {shownAuthorityId && (
            <button
              type="button"
              className="admin-cancel-btn"
              onClick={clearShownAuthority}
            >
              Gösterimi Temizle
            </button>
          )}
        </div>
      </div>

      <div className="admin-card" style={{ marginTop: "24px" }}>
        <div className="dashboard-panel-header">
          <div>
            <h2>Verilen Coğrafi Yetkiler</h2>
            <p>Kullanıcı ve rollere tanımlanan çalışma alanları</p>
          </div>

          <button
            type="button"
            className="admin-primary-btn"
            onClick={loadAuthorities}
            disabled={authoritiesLoading}
          >
            {authoritiesLoading ? "Yükleniyor..." : "↻ Yenile"}
          </button>
        </div>

        {authoritiesLoading ? (
          <p className="admin-empty-text">
            Coğrafi yetkiler yükleniyor...
          </p>
        ) : authorities.length === 0 ? (
          <p className="admin-empty-text">
            Henüz tanımlanmış coğrafi yetki bulunmuyor.
          </p>
        ) : (
          <div className="admin-table-card" style={{ marginTop: "18px" }}>
            <table className="admin-table">
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Alan Adı</th>
                  <th>Yetki Tipi</th>
                  <th>Kullanıcı / Rol</th>
                  <th>Durum</th>
                  <th>Oluşturulma Tarihi</th>
                  <th>İşlemler</th>
                </tr>
              </thead>

              <tbody>
                {authorities.map((authority) => (
                  <tr key={authority.id}>
                    <td>{authority.id}</td>
                    <td>{authority.name}</td>
                    <td>{getAuthorityTypeLabel(authority)}</td>
                    <td>{getAuthorityOwner(authority)}</td>
                    <td>
                      <span
                        className={
                          authority.isActive
                            ? "admin-status-btn status-active"
                            : "admin-status-btn status-passive"
                        }
                      >
                        {authority.isActive ? "Aktif" : "Pasif"}
                      </span>
                    </td>
                    <td>
                      {authority.createdDate
                        ? new Date(authority.createdDate).toLocaleString("tr-TR")
                        : "Tarih bilgisi yok"}
                    </td>
                    <td>
                      <button
                        type="button"
                        className="admin-primary-btn"
                        onClick={() => showAuthorityOnMap(authority)}
                        style={{ marginRight: "8px" }}
                      >
                        {shownAuthorityId === authority.id
                          ? "Haritada Gösteriliyor"
                          : "Haritada Göster"}
                      </button>

                      <button
                        type="button"
                        className="admin-delete-btn"
                        onClick={() => deleteAuthority(authority)}
                        disabled={deletingAuthorityId === authority.id}
                      >
                        {deletingAuthorityId === authority.id
                          ? "Siliniyor..."
                          : "Sil"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

export default GeoAuthoritiesPage;