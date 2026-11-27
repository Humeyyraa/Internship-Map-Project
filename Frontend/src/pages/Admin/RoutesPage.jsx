import { useCallback, useEffect, useState } from "react";
import axios from "axios";
import { API_URL } from "../../config";

const API_BASE_URL = `${API_URL}/api`;

const DEFAULT_FORM = {
  name: "",
  color: "#7c3aed",
  dailyTripCount: 0,
};

function RoutesPage() {
  const [routes, setRoutes] = useState([]);
  const [form, setForm] = useState(DEFAULT_FORM);

  const [selectedRoute, setSelectedRoute] = useState(null);
  const [deleteRoute, setDeleteRoute] = useState(null);

  const [expandedRouteId, setExpandedRouteId] = useState(null);
  const [routeStops, setRouteStops] = useState({});
  const [stopsLoading, setStopsLoading] = useState(false);

  const [draggedStopId, setDraggedStopId] = useState(null);
  const [dragOverStopId, setDragOverStopId] = useState(null);
  const [reorderingRouteId, setReorderingRouteId] = useState(null);

  const [isFormModalOpen, setIsFormModalOpen] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [generatingRouteId, setGeneratingRouteId] = useState(null);
  const [startingSimulationId, setStartingSimulationId] = useState(null);

  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState("");

  const getToken = () => localStorage.getItem("token");

  const getAuthHeaders = () => ({
    headers: {
      Authorization: `Bearer ${getToken()}`,
    },
  });

  const getRouteValue = (
    route,
    camelCase,
    pascalCase
  ) => {
    return route?.[camelCase] ?? route?.[pascalCase];
  };

  const getErrorMessage = (error) => {
    const responseData = error?.response?.data;

    if (typeof responseData === "string") {
      return responseData;
    }

    if (responseData?.message) {
      return responseData.message;
    }

    if (responseData?.title) {
      return responseData.title;
    }

    return "İşlem sırasında beklenmeyen bir hata oluştu.";
  };

  const showMessage = (
    text,
    type = "success"
  ) => {
    setMessage(text);
    setMessageType(type);

    window.clearTimeout(showMessage.timeoutId);

    showMessage.timeoutId =
      window.setTimeout(() => {
        setMessage("");
        setMessageType("");
      }, 3500);
  };

  const loadRoutes = useCallback(async () => {
    setLoading(true);

    try {
      const response = await axios.get(
        `${API_BASE_URL}/Routes`,
        getAuthHeaders()
      );

      setRoutes(
        Array.isArray(response.data)
          ? response.data
          : []
      );
    } catch (error) {
      console.error(
        "Güzergahlar yüklenemedi:",
        error
      );

      showMessage(
        getErrorMessage(error),
        "error"
      );
    } finally {
      setLoading(false);
    }
  }, []);

  const generateRoute = async (routeId) => {
    if (!routeId) {
      showMessage(
        "Rota oluşturulacak güzergah bulunamadı.",
        "error"
      );

      return;
    }

    setGeneratingRouteId(routeId);

    try {
      const response = await axios.post(
        `${API_BASE_URL}/Routes/${routeId}/generate`,
        {},
        getAuthHeaders()
      );

      const successMessage =
        response?.data?.message ??
        response?.data?.Message ??
        "Rota başarıyla oluşturuldu.";

      showMessage(successMessage);

      await loadRoutes();

      if (expandedRouteId === routeId) {
        await loadRouteStops(routeId);
      }
    } catch (error) {
      console.error(
        "Rota oluşturulamadı:",
        error
      );

      showMessage(
        getErrorMessage(error),
        "error"
      );
    } finally {
      setGeneratingRouteId(null);
    }
  };

  const startSimulation = async (routeId) => {
    if (!routeId) {
      showMessage(
        "Simülasyon başlatılacak güzergah bulunamadı.",
        "error"
      );

      return;
    }

    setStartingSimulationId(routeId);

    try {
      const response = await axios.post(
        `${API_BASE_URL}/VehicleSimulation/routes/${routeId}/start`,
        {},
        getAuthHeaders()
      );

      const successMessage =
        response?.data?.message ??
        response?.data?.Message ??
        "Araç simülasyonu başarıyla başlatıldı.";

      showMessage(successMessage);
    } catch (error) {
      console.error(
        "Araç simülasyonu başlatılamadı:",
        error
      );

      showMessage(
        getErrorMessage(error),
        "error"
      );
    } finally {
      setStartingSimulationId(null);
    }
  };

  useEffect(() => {
    loadRoutes();
  }, [loadRoutes]);

  const loadRouteStops = async (routeId) => {
    setStopsLoading(true);

    try {
      /*
       * Route detay endpointi güzergahın
       * içindeki durakları da döndürüyor.
       */
      const response = await axios.get(
        `${API_BASE_URL}/Routes/${routeId}`,
        getAuthHeaders()
      );

      const routeDetail = response.data;

      const stops =
        routeDetail?.stops ??
        routeDetail?.Stops ??
        [];

      const orderedStops = Array.isArray(stops)
        ? [...stops].sort((first, second) => {
            const firstOrder = Number(
              first?.orderNumber ??
                first?.OrderNumber ??
                0
            );

            const secondOrder = Number(
              second?.orderNumber ??
                second?.OrderNumber ??
                0
            );

            return firstOrder - secondOrder;
          })
        : [];

      setRouteStops((previous) => ({
        ...previous,
        [routeId]: orderedStops,
      }));
    } catch (error) {
      console.error(
        "Güzergah durakları yüklenemedi:",
        error
      );

      showMessage(
        getErrorMessage(error),
        "error"
      );
    } finally {
      setStopsLoading(false);
    }
  };

  const toggleRouteStops = async (route) => {
    const routeId =
      getRouteValue(route, "id", "Id");

    if (!routeId) {
      showMessage(
        "Güzergah bilgisi bulunamadı.",
        "error"
      );

      return;
    }

    if (expandedRouteId === routeId) {
      setExpandedRouteId(null);
      return;
    }

    setExpandedRouteId(routeId);

    await loadRouteStops(routeId);
  };

  const getStopId = (stop) =>
    Number(stop?.id ?? stop?.Id ?? 0);

  const moveStop = (
    stops,
    draggedId,
    targetId
  ) => {
    const draggedIndex = stops.findIndex(
      (stop) => getStopId(stop) === Number(draggedId)
    );

    const targetIndex = stops.findIndex(
      (stop) => getStopId(stop) === Number(targetId)
    );

    if (
      draggedIndex < 0 ||
      targetIndex < 0 ||
      draggedIndex === targetIndex
    ) {
      return stops;
    }

    const nextStops = [...stops];
    const [draggedStop] = nextStops.splice(
      draggedIndex,
      1
    );

    nextStops.splice(
      targetIndex,
      0,
      draggedStop
    );

    return nextStops.map((stop, index) => ({
      ...stop,
      orderNumber: index + 1,
      OrderNumber: index + 1,
    }));
  };

  const handleStopDragStart = (
    event,
    stopId
  ) => {
    setDraggedStopId(Number(stopId));

    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData(
      "text/plain",
      String(stopId)
    );
  };

  const handleStopDragOver = (
    event,
    stopId
  ) => {
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";

    setDragOverStopId(Number(stopId));
  };

  const handleStopDragLeave = (
    event,
    stopId
  ) => {
    const currentTarget = event.currentTarget;
    const relatedTarget = event.relatedTarget;

    if (
      relatedTarget &&
      currentTarget.contains(relatedTarget)
    ) {
      return;
    }

    if (
      Number(dragOverStopId) === Number(stopId)
    ) {
      setDragOverStopId(null);
    }
  };

  const handleStopDragEnd = () => {
    setDraggedStopId(null);
    setDragOverStopId(null);
  };

  const handleStopDrop = async (
    event,
    routeId,
    targetStopId
  ) => {
    event.preventDefault();

    const draggedId = Number(
      draggedStopId ||
        event.dataTransfer.getData("text/plain")
    );

    const targetId = Number(targetStopId);

    setDraggedStopId(null);
    setDragOverStopId(null);

    if (
      !draggedId ||
      !targetId ||
      draggedId === targetId
    ) {
      return;
    }

    const currentStops = routeStops[routeId] ?? [];
    const reorderedStops = moveStop(
      currentStops,
      draggedId,
      targetId
    );

    if (reorderedStops === currentStops) {
      return;
    }

    setRouteStops((previous) => ({
      ...previous,
      [routeId]: reorderedStops,
    }));

    setReorderingRouteId(routeId);

    try {
      await axios.post(
        `${API_BASE_URL}/Stops/reorder`,
        {
          routeId: Number(routeId),
          stopIds: reorderedStops.map((stop) =>
            getStopId(stop)
          ),
        },
        getAuthHeaders()
      );

      showMessage(
        "Durak sıralaması başarıyla güncellendi."
      );

      await loadRouteStops(routeId);
    } catch (error) {
      console.error(
        "Durak sıralaması güncellenemedi:",
        error
      );

      setRouteStops((previous) => ({
        ...previous,
        [routeId]: currentStops,
      }));

      showMessage(
        getErrorMessage(error),
        "error"
      );
    } finally {
      setReorderingRouteId(null);
    }
  };

  const openCreateModal = () => {
    setSelectedRoute(null);
    setForm(DEFAULT_FORM);
    setIsFormModalOpen(true);
  };

  const openEditModal = (route) => {
    setSelectedRoute(route);

    setForm({
      name:
        getRouteValue(
          route,
          "name",
          "Name"
        ) ?? "",

      color:
        getRouteValue(
          route,
          "color",
          "Color"
        ) ?? "#7c3aed",

      dailyTripCount: Number(
        getRouteValue(
          route,
          "dailyTripCount",
          "DailyTripCount"
        ) ?? 0
      ),
    });

    setIsFormModalOpen(true);
  };

  const closeFormModal = () => {
    if (saving) return;

    setSelectedRoute(null);
    setForm(DEFAULT_FORM);
    setIsFormModalOpen(false);
  };

  const handleFormChange = (event) => {
    const { name, value } = event.target;

    setForm((previous) => ({
      ...previous,
      [name]: value,
    }));
  };

  const validateForm = () => {
    const routeName = form.name.trim();

    if (!routeName) {
      showMessage(
        "Güzergah adı boş bırakılamaz.",
        "error"
      );

      return false;
    }

    if (routeName.length > 150) {
      showMessage(
        "Güzergah adı en fazla 150 karakter olabilir.",
        "error"
      );

      return false;
    }

    const colorPattern =
      /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

    if (!colorPattern.test(form.color)) {
      showMessage(
        "Geçerli bir renk seçmelisiniz.",
        "error"
      );

      return false;
    }

    return true;
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (!validateForm()) return;

    setSaving(true);

    const payload = {
      name: form.name.trim(),
      color: form.color,
      dailyTripCount: Number(form.dailyTripCount) || 0,
    };

    try {
      const selectedRouteId =
        selectedRoute?.id ??
        selectedRoute?.Id;

      if (selectedRouteId) {
        await axios.put(
          `${API_BASE_URL}/Routes/${selectedRouteId}`,
          payload,
          getAuthHeaders()
        );

        showMessage(
          "Güzergah başarıyla güncellendi."
        );
      } else {
        await axios.post(
          `${API_BASE_URL}/Routes`,
          payload,
          getAuthHeaders()
        );

        showMessage(
          "Güzergah başarıyla oluşturuldu."
        );
      }

      setIsFormModalOpen(false);
      setSelectedRoute(null);
      setForm(DEFAULT_FORM);

      await loadRoutes();

      if (
        selectedRouteId &&
        expandedRouteId === selectedRouteId
      ) {
        await loadRouteStops(
          selectedRouteId
        );
      }
    } catch (error) {
      console.error(
        "Güzergah kaydedilemedi:",
        error
      );

      showMessage(
        getErrorMessage(error),
        "error"
      );
    } finally {
      setSaving(false);
    }
  };

  const openDeleteModal = (route) => {
    setDeleteRoute(route);
    setIsDeleteModalOpen(true);
  };

  const closeDeleteModal = () => {
    if (deleting) return;

    setDeleteRoute(null);
    setIsDeleteModalOpen(false);
  };

  const handleDelete = async () => {
    const routeId =
      deleteRoute?.id ??
      deleteRoute?.Id;

    if (!routeId) {
      showMessage(
        "Silinecek güzergah bulunamadı.",
        "error"
      );

      return;
    }

    setDeleting(true);

    try {
      await axios.delete(
        `${API_BASE_URL}/Routes/${routeId}`,
        getAuthHeaders()
      );

      showMessage(
        "Güzergah başarıyla silindi."
      );

      setIsDeleteModalOpen(false);
      setDeleteRoute(null);

      if (expandedRouteId === routeId) {
        setExpandedRouteId(null);
      }

      await loadRoutes();
    } catch (error) {
      console.error(
        "Güzergah silinemedi:",
        error
      );

      showMessage(
        getErrorMessage(error),
        "error"
      );
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="admin-page routes-page">
      <div className="admin-page-header routes-page-header">
        <div>
          <h1>Güzergah Yönetimi</h1>

          <p className="admin-subtitle">
            Ulaşım güzergahlarını ve bu
            güzergahlara bağlı durakları
            yönetebilirsiniz.
          </p>
        </div>

        <button
          type="button"
          className="admin-primary-btn"
          onClick={openCreateModal}
        >
          Yeni Güzergah
        </button>
      </div>

      {message && (
        <div
          className={`route-message ${
            messageType === "error"
              ? "route-message-error"
              : "route-message-success"
          }`}
        >
          {message}
        </div>
      )}

      <div className="routes-summary">
        <div className="routes-summary-card">
          <span>Toplam Güzergah</span>
          <strong>{routes.length}</strong>
        </div>

        <div className="routes-summary-card">
          <span>Toplam Durak</span>

          <strong>
            {routes.reduce(
              (total, route) => {
                const stopCount = Number(
                  getRouteValue(
                    route,
                    "stopCount",
                    "StopCount"
                  ) ?? 0
                );

                return total + stopCount;
              },
              0
            )}
          </strong>
        </div>
      </div>

      <div className="admin-table-card routes-table-card">
        {loading ? (
          <div className="routes-loading">
            Güzergahlar yükleniyor...
          </div>
        ) : routes.length === 0 ? (
          <div className="routes-empty">
            <div className="routes-empty-icon">
              🚍
            </div>

            <h3>
              Henüz güzergah bulunmuyor
            </h3>

            <p>
              İlk güzergahı oluşturmak için
              “Yeni Güzergah” butonunu kullanın.
            </p>
          </div>
        ) : (
          <div className="routes-table-wrapper">
            <table className="admin-table routes-table">
              <thead>
                <tr>
                  <th>Renk</th>
                  <th>Güzergah Adı</th>
                  <th>Durak Sayısı</th>
                  <th>Oluşturan</th>
                  <th>Oluşturulma Tarihi</th>
                  <th>İşlemler</th>
                </tr>
              </thead>

              <tbody>
                {routes.map((route) => {
                  const routeId =
                    getRouteValue(
                      route,
                      "id",
                      "Id"
                    );

                  const routeName =
                    getRouteValue(
                      route,
                      "name",
                      "Name"
                    ) ?? "-";

                  const routeColor =
                    getRouteValue(
                      route,
                      "color",
                      "Color"
                    ) ?? "#7c3aed";

                  const stopCount =
                    getRouteValue(
                      route,
                      "stopCount",
                      "StopCount"
                    ) ?? 0;

                  const username =
                    getRouteValue(
                      route,
                      "username",
                      "Username"
                    ) ?? "-";

                  const createdDate =
                    getRouteValue(
                      route,
                      "createdDate",
                      "CreatedDate"
                    );

                  const isExpanded =
                    expandedRouteId === routeId;

                  const stops =
                    routeStops[routeId] ?? [];

                  return (
                    <>
                      <tr key={`route-${routeId}`}>
                        <td>
                          <div className="route-color-cell">
                            <span
                              className="route-color-preview"
                              style={{
                                backgroundColor:
                                  routeColor,
                              }}
                            />

                            <span className="route-color-code">
                              {routeColor}
                            </span>
                          </div>
                        </td>

                        <td>
                          <strong>{routeName}</strong>
                        </td>

                        <td>
                          <span className="route-stop-badge">
                            {stopCount} durak
                          </span>
                        </td>

                        <td>{username}</td>

                        <td>
                          {createdDate
                            ? new Date(
                                createdDate
                              ).toLocaleString(
                                "tr-TR"
                              )
                            : "-"}
                        </td>

                        <td>
                          <div className="route-action-buttons">
                            <button
                              type="button"
                              className="route-stops-btn"
                              onClick={() =>
                                toggleRouteStops(
                                  route
                                )
                              }
                            >
                              {isExpanded
                                ? "Durakları Gizle"
                                : "Durakları Gör"}
                            </button>

                            <button
                              type="button"
                              className="admin-primary-btn"
                              onClick={() =>
                                generateRoute(routeId)
                              }
                              disabled={
                                generatingRouteId ===
                                  routeId ||
                                Number(stopCount) < 2
                              }
                              title={
                                Number(stopCount) < 2
                                  ? "Rota oluşturmak için en az 2 durak gereklidir."
                                  : "Durak sırasına göre rota oluştur"
                              }
                            >
                              {generatingRouteId ===
                              routeId
                                ? "Rota Oluşturuluyor..."
                                : "Rota Oluştur"}
                            </button>

                            <button
                              type="button"
                              className="admin-primary-btn"
                              onClick={() =>
                                startSimulation(routeId)
                              }
                              disabled={
                                startingSimulationId ===
                                  routeId
                              }
                              title="Araç simülasyonunu başlat"
                            >
                              {startingSimulationId ===
                              routeId
                                ? "Başlatılıyor..."
                                : "Simülasyonu Başlat"}
                            </button>

                            <button
                              type="button"
                              className="admin-edit-btn"
                              onClick={() =>
                                openEditModal(route)
                              }
                            >
                              Düzenle
                            </button>

                            <button
                              type="button"
                              className="admin-delete-btn"
                              onClick={() =>
                                openDeleteModal(
                                  route
                                )
                              }
                            >
                              Sil
                            </button>
                          </div>
                        </td>
                      </tr>

                      {isExpanded && (
                        <tr
                          key={`route-stops-${routeId}`}
                          className="route-stops-row"
                        >
                          <td colSpan="6">
                            <div className="route-stops-panel">
                              <div className="route-stops-header">
                                <div>
                                  <h3>
                                    {routeName} Durakları
                                  </h3>

                                  <p>
                                    Durakları tutup sürükleyerek
                                    sıralamayı değiştirebilirsiniz.
                                  </p>
                                </div>

                                <div
                                  className="route-line-preview"
                                  style={{
                                    backgroundColor:
                                      routeColor,
                                  }}
                                />
                              </div>

                              {reorderingRouteId === routeId && (
                                <div className="route-reorder-saving">
                                  Durak sırası kaydediliyor...
                                </div>
                              )}

                              {stopsLoading ? (
                                <div className="route-stops-loading">
                                  Duraklar
                                  yükleniyor...
                                </div>
                              ) : stops.length === 0 ? (
                                <div className="route-stops-empty">
                                  Bu güzergaha henüz
                                  durak eklenmemiş.
                                </div>
                              ) : (
                                <div className="route-stop-list">
                                  {stops.map(
                                    (
                                      stop,
                                      index
                                    ) => {
                                      const stopId =
                                        stop?.id ??
                                        stop?.Id;

                                      const stopName =
                                        stop?.name ??
                                        stop?.Name ??
                                        "İsimsiz Durak";

                                      const orderNumber =
                                        stop?.orderNumber ??
                                        stop?.OrderNumber ??
                                        index + 1;

                                      return (
                                        <div
                                          key={
                                            stopId ??
                                            index
                                          }
                                          className={`route-stop-item ${
                                            Number(draggedStopId) ===
                                            Number(stopId)
                                              ? "route-stop-item-dragging"
                                              : ""
                                          } ${
                                            Number(dragOverStopId) ===
                                            Number(stopId)
                                              ? "route-stop-item-over"
                                              : ""
                                          }`}
                                          draggable={
                                            reorderingRouteId !== routeId
                                          }
                                          onDragStart={(event) =>
                                            handleStopDragStart(
                                              event,
                                              stopId
                                            )
                                          }
                                          onDragOver={(event) =>
                                            handleStopDragOver(
                                              event,
                                              stopId
                                            )
                                          }
                                          onDragLeave={(event) =>
                                            handleStopDragLeave(
                                              event,
                                              stopId
                                            )
                                          }
                                          onDrop={(event) =>
                                            handleStopDrop(
                                              event,
                                              routeId,
                                              stopId
                                            )
                                          }
                                          onDragEnd={
                                            handleStopDragEnd
                                          }
                                        >
                                          <div
                                            className="route-stop-drag-handle"
                                            title="Sürükleyerek sırala"
                                            aria-label="Sürükleyerek sırala"
                                          >
                                            ⋮⋮
                                          </div>
                                          <div
                                            className="route-stop-order"
                                            style={{
                                              borderColor:
                                                routeColor,
                                              color:
                                                routeColor,
                                            }}
                                          >
                                            {
                                              orderNumber
                                            }
                                          </div>

                                          <div className="route-stop-icon">
                                            🚏
                                          </div>

                                          <div className="route-stop-info">
                                            <strong>
                                              {stopName}
                                            </strong>

                                            <span>
                                              {
                                                routeName
                                              }
                                            </span>
                                          </div>
                                        </div>
                                      );
                                    }
                                  )}
                                </div>
                              )}
                            </div>
                          </td>
                        </tr>
                      )}
                    </>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {isFormModalOpen && (
        <div
          className="admin-modal-overlay"
          onMouseDown={closeFormModal}
        >
          <div
            className="admin-modal route-form-modal"
            onMouseDown={(event) =>
              event.stopPropagation()
            }
          >
            <div className="route-modal-header">
              <div>
                <h2>
                  {selectedRoute
                    ? "Güzergahı Düzenle"
                    : "Yeni Güzergah"}
                </h2>

                <p>
                  Güzergah adını ve haritada
                  kullanılacak rengini
                  belirleyin.
                </p>
              </div>

              <button
                type="button"
                className="route-modal-close"
                onClick={closeFormModal}
                disabled={saving}
              >
                ×
              </button>
            </div>

            <form onSubmit={handleSubmit}>
              <div className="admin-form-group">
                <label htmlFor="route-name">
                  Güzergah Adı
                </label>

                <input
                  id="route-name"
                  name="name"
                  type="text"
                  value={form.name}
                  onChange={handleFormChange}
                  placeholder="Örneğin: İstanbul - Ankara"
                  maxLength={150}
                  autoFocus
                />
              </div>

              <div className="admin-form-group">
                <label htmlFor="route-color">
                  Güzergah Rengi
                </label>

                <div className="route-color-input-row">
                  <input
                    id="route-color"
                    name="color"
                    type="color"
                    value={form.color}
                    onChange={handleFormChange}
                    className="route-color-input"
                  />

                  <input
                    name="color"
                    type="text"
                    value={form.color}
                    onChange={handleFormChange}
                    className="route-color-text-input"
                    maxLength={7}
                  />
                </div>
              </div>

              <div className="admin-form-group">
                <label htmlFor="route-daily-trip-count">
                  Günlük Sefer Sayısı
                </label>

                <input
                  id="route-daily-trip-count"
                  name="dailyTripCount"
                  type="number"
                  min="0"
                  max="500"
                  value={form.dailyTripCount}
                  onChange={handleFormChange}
                  placeholder="Örneğin: 12"
                />
              </div>

              <div className="route-preview-box">
                <span
                  className="route-preview-line"
                  style={{
                    backgroundColor:
                      form.color,
                  }}
                />

                <div>
                  <strong>
                    {form.name.trim() ||
                      "Güzergah ön izlemesi"}
                  </strong>

                  <small>
                    Haritadaki güzergah bu
                    renkle gösterilecek.
                  </small>
                </div>
              </div>

              <div className="admin-modal-actions">
                <button
                  type="button"
                  className="admin-cancel-btn"
                  onClick={closeFormModal}
                  disabled={saving}
                >
                  Vazgeç
                </button>

                <button
                  type="submit"
                  className="admin-primary-btn"
                  disabled={saving}
                >
                  {saving
                    ? "Kaydediliyor..."
                    : selectedRoute
                      ? "Güncelle"
                      : "Güzergah Oluştur"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {isDeleteModalOpen &&
        deleteRoute && (
          <div
            className="admin-modal-overlay"
            onMouseDown={closeDeleteModal}
          >
            <div
              className="admin-modal delete-confirm-modal"
              onMouseDown={(event) =>
                event.stopPropagation()
              }
            >
              <div className="delete-confirm-icon">
                🗑
              </div>

              <h2>
                Güzergah silinsin mi?
              </h2>

              <p className="status-confirm-text">
                <strong>
                  {getRouteValue(
                    deleteRoute,
                    "name",
                    "Name"
                  )}
                </strong>{" "}
                isimli güzergah silinecek.
              </p>

              <div className="delete-warning-box">
                Güzergaha bağlı aktif
                duraklar varsa önce bu
                durakları silmeniz gerekir.
              </div>

              <div className="admin-modal-actions">
                <button
                  type="button"
                  className="admin-cancel-btn"
                  onClick={closeDeleteModal}
                  disabled={deleting}
                >
                  Vazgeç
                </button>

                <button
                  type="button"
                  className="confirm-delete-user-btn"
                  onClick={handleDelete}
                  disabled={deleting}
                >
                  {deleting
                    ? "Siliniyor..."
                    : "Güzergahı Sil"}
                </button>
              </div>
            </div>
          </div>
        )}
    </div>
  );
}

export default RoutesPage;