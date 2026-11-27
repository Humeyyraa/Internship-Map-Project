import { useEffect, useMemo, useState } from "react";
import axios from "axios";
import { API_URL } from "../../config";

const API_BASE_URL = `${API_URL}`;

function PoiManagementPage() {
  const token = localStorage.getItem("token");

  const config = useMemo(
    () => ({
      headers: {
        Authorization: `Bearer ${token}`,
      },
    }),
    [token]
  );

  const [activeTab, setActiveTab] = useState("pois");

  const [pois, setPois] = useState([]);
  const [categories, setCategories] = useState([]);

  const [loadingPois, setLoadingPois] = useState(false);
  const [loadingCategories, setLoadingCategories] = useState(false);

  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState("success");

  const [categoryForm, setCategoryForm] = useState({
    id: null,
    name: "",
    description: "",
    parentCategoryId: "",
    isActive: true,
  });

  const [showCategoryModal, setShowCategoryModal] = useState(false);
  const [deleteCategory, setDeleteCategory] = useState(null);

  useEffect(() => {
    loadPois();
    loadCategories();
  }, []);

  const showMessage = (text, type = "success") => {
    setMessage(text);
    setMessageType(type);

    setTimeout(() => {
      setMessage("");
    }, 3000);
  };

  const loadPois = async () => {
    setLoadingPois(true);

    try {
      const response = await axios.get(
        `${API_BASE_URL}/api/Pois`,
        config
      );

      setPois(Array.isArray(response.data) ? response.data : []);
    } catch (err) {
      console.error(err);

      showMessage(
        err.response?.data ||
          "POI kayıtları alınırken bir hata oluştu.",
        "error"
      );
    } finally {
      setLoadingPois(false);
    }
  };

  const loadCategories = async () => {
    setLoadingCategories(true);

    try {
      const response = await axios.get(
        `${API_BASE_URL}/api/PoiCategories`,
        config
      );

      setCategories(
        Array.isArray(response.data) ? response.data : []
      );
    } catch (err) {
      console.error(err);

      showMessage(
        err.response?.data ||
          "Kategoriler alınırken bir hata oluştu.",
        "error"
      );
    } finally {
      setLoadingCategories(false);
    }
  };

  const mainCategories = categories.filter(
    (category) => category.parentCategoryId == null
  );

  const normalizeCategoryName = (value) =>
    String(value || "")
      .trim()
      .toLocaleLowerCase("tr-TR");

  const getMainCategoryColor = (mainCategoryName) => {
    const colors = {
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

    return colors[normalizeCategoryName(mainCategoryName)] || "#64748b";
  };

  const getCategoryIcon = (categoryName, mainCategoryName) => {
    const category = normalizeCategoryName(categoryName);
    const mainCategory = normalizeCategoryName(mainCategoryName);

    const categoryIcons = {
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
      lokanta: "🍲",
      pastane: "🧁",
      "fast food": "🍔",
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

    const mainCategoryIcons = {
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

    return categoryIcons[category] || mainCategoryIcons[mainCategory] || "📍";
  };

  const getPoiMainCategoryName = (poi) =>
    poi.parentCategoryName || poi.categoryName || "Diğer";

  const getPoiSubCategoryName = (poi) =>
    poi.parentCategoryName ? poi.categoryName : "-";

  const getCategoryPath = (category) => {
    if (!category) {
      return "-";
    }

    if (category.parentCategoryName) {
      return `${category.parentCategoryName} / ${category.name}`;
    }

    return category.name;
  };

  const resetCategoryForm = () => {
    setCategoryForm({
      id: null,
      name: "",
      description: "",
      parentCategoryId: "",
      isActive: true,
    });
  };

  const openCreateCategoryModal = () => {
    resetCategoryForm();
    setShowCategoryModal(true);
  };

  const openEditCategoryModal = (category) => {
    setCategoryForm({
      id: category.id,
      name: category.name ?? "",
      description: category.description ?? "",
      parentCategoryId:
        category.parentCategoryId != null
          ? String(category.parentCategoryId)
          : "",
      isActive: Boolean(category.isActive),
    });

    setShowCategoryModal(true);
  };

  const closeCategoryModal = () => {
    setShowCategoryModal(false);
    resetCategoryForm();
  };

  const handleCategoryInputChange = (event) => {
    const { name, value, type, checked } = event.target;

    setCategoryForm((previous) => ({
      ...previous,
      [name]: type === "checkbox" ? checked : value,
    }));
  };

  const saveCategory = async (event) => {
    event.preventDefault();

    if (!categoryForm.name.trim()) {
      showMessage("Kategori adı zorunludur.", "error");
      return;
    }

    const requestBody = {
      name: categoryForm.name.trim(),
      description: categoryForm.description.trim(),
      parentCategoryId: categoryForm.parentCategoryId
        ? Number(categoryForm.parentCategoryId)
        : null,
      isActive: categoryForm.isActive,
    };

    try {
      if (categoryForm.id) {
        await axios.put(
          `${API_BASE_URL}/api/PoiCategories/${categoryForm.id}`,
          requestBody,
          config
        );

        showMessage("Kategori başarıyla güncellendi.");
      } else {
        await axios.post(
          `${API_BASE_URL}/api/PoiCategories`,
          requestBody,
          config
        );

        showMessage("Kategori başarıyla eklendi.");
      }

      closeCategoryModal();
      await loadCategories();
    } catch (err) {
      console.error(err);

      showMessage(
        err.response?.data ||
          "Kategori kaydedilirken bir hata oluştu.",
        "error"
      );
    }
  };

  const confirmDeleteCategory = async () => {
    if (!deleteCategory) {
      return;
    }

    try {
      await axios.delete(
        `${API_BASE_URL}/api/PoiCategories/${deleteCategory.id}`,
        config
      );

      showMessage("Kategori başarıyla silindi.");
      setDeleteCategory(null);
      await loadCategories();
    } catch (err) {
      console.error(err);

      showMessage(
        err.response?.data ||
          "Kategori silinirken bir hata oluştu.",
        "error"
      );
    }
  };

  const orderedCategories = useMemo(() => {
    const result = [];

    mainCategories
      .sort((a, b) =>
        String(a.name).localeCompare(String(b.name), "tr")
      )
      .forEach((mainCategory) => {
        result.push({
          ...mainCategory,
          level: 0,
        });

        categories
          .filter(
            (category) =>
              category.parentCategoryId === mainCategory.id
          )
          .sort((a, b) =>
            String(a.name).localeCompare(String(b.name), "tr")
          )
          .forEach((subCategory) => {
            result.push({
              ...subCategory,
              level: 1,
            });
          });
      });

    const orphanCategories = categories.filter(
      (category) =>
        category.parentCategoryId != null &&
        !categories.some(
          (parent) => parent.id === category.parentCategoryId
        )
    );

    orphanCategories.forEach((category) => {
      result.push({
        ...category,
        level: 1,
      });
    });

    return result;
  }, [categories]);

  return (
    <div className="admin-page">
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: "16px",
          marginBottom: "24px",
        }}
      >
        <div>
          <h2 style={{ marginBottom: "6px" }}>📍 POI Yönetimi</h2>
          <p style={{ margin: 0, opacity: 0.7 }}>
            POI kayıtlarını ve kategori yapısını yönetin.
          </p>
        </div>

        {activeTab === "categories" && (
          <button
            type="button"
            className="admin-primary-btn"
            onClick={openCreateCategoryModal}
          >
            + Yeni Kategori
          </button>
        )}
      </div>

      {message && (
        <div
          style={{
            marginBottom: "18px",
            padding: "12px 16px",
            borderRadius: "12px",
            background:
              messageType === "error"
                ? "rgba(239, 68, 68, 0.12)"
                : "rgba(34, 197, 94, 0.12)",
            border:
              messageType === "error"
                ? "1px solid rgba(239, 68, 68, 0.35)"
                : "1px solid rgba(34, 197, 94, 0.35)",
            color:
              messageType === "error" ? "#b91c1c" : "#166534",
          }}
        >
          {message}
        </div>
      )}

      <div
        style={{
          display: "flex",
          gap: "12px",
          marginBottom: "22px",
          flexWrap: "wrap",
        }}
      >
        <button
          type="button"
          className={
            activeTab === "pois"
              ? "admin-primary-btn"
              : "admin-secondary-btn"
          }
          onClick={() => setActiveTab("pois")}
        >
          POI Listesi
        </button>

        <button
          type="button"
          className={
            activeTab === "categories"
              ? "admin-primary-btn"
              : "admin-secondary-btn"
          }
          onClick={() => setActiveTab("categories")}
        >
          Kategori Yönetimi
        </button>
      </div>

      {activeTab === "pois" && (
        <div>
          {loadingPois ? (
            <p>POI kayıtları yükleniyor...</p>
          ) : pois.length === 0 ? (
            <div
              style={{
                padding: "32px",
                borderRadius: "16px",
                background: "rgba(255,255,255,0.55)",
                textAlign: "center",
              }}
            >
              Henüz eklenmiş bir POI bulunmuyor.
            </div>
          ) : (
            <div
              style={{
                overflowX: "auto",
                borderRadius: "18px",
                boxShadow: "0 18px 48px rgba(76, 29, 149, 0.10)",
                border: "1px solid rgba(124, 58, 237, 0.10)",
              }}
            >
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Ad</th>
                    <th>Ana Kategori</th>
                    <th>Alt Kategori</th>
                    <th>Mesai</th>
                    <th>Ekleyen</th>
                    <th>Durum</th>
                    <th>Tarih</th>
                  </tr>
                </thead>

                <tbody>
                  {pois.map((poi) => {
                    const mainCategoryName = getPoiMainCategoryName(poi);
                    const subCategoryName = getPoiSubCategoryName(poi);
                    const categoryColor =
                      getMainCategoryColor(mainCategoryName);
                    const categoryIcon = getCategoryIcon(
                      subCategoryName,
                      mainCategoryName
                    );

                    return (
                    <tr
                      key={poi.id}
                      style={{
                        transition:
                          "transform 160ms ease, box-shadow 160ms ease, background 160ms ease",
                      }}
                      onMouseEnter={(event) => {
                        event.currentTarget.style.background =
                          "rgba(124, 58, 237, 0.055)";
                        event.currentTarget.style.transform =
                          "translateY(-1px)";
                        event.currentTarget.style.boxShadow =
                          "0 8px 20px rgba(76, 29, 149, 0.08)";
                      }}
                      onMouseLeave={(event) => {
                        event.currentTarget.style.background = "";
                        event.currentTarget.style.transform = "";
                        event.currentTarget.style.boxShadow = "";
                      }}
                    >
                      <td>{poi.id}</td>

                      <td>
                        <div
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: "11px",
                            minWidth: "190px",
                          }}
                        >
                          <div
                            title={`${mainCategoryName} / ${subCategoryName}`}
                            style={{
                              width: "38px",
                              height: "38px",
                              minWidth: "38px",
                              borderRadius: "50%",
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "center",
                              background: categoryColor,
                              border: "3px solid rgba(255,255,255,0.92)",
                              boxShadow:
                                "0 5px 14px rgba(15, 23, 42, 0.18)",
                              fontSize: "18px",
                            }}
                          >
                            {categoryIcon}
                          </div>

                         <div>
  <div
    style={{
      fontWeight: 500,
      fontSize: "17px",
      letterSpacing: "-0.2px",
      color: "#2e2347",
      lineHeight: "1.25",
      marginBottom: "2px",
    }}
  >
    {poi.name}
  </div>

  <div
    style={{
      fontSize: "11px",
      fontWeight: 400,
      color: "#81769a",
      lineHeight: "1",
    }}
  >
                        
                              POI #{poi.id}
                            </div>
                          </div>
                        </div>
                      </td>

                      <td>
                        <span
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: "8px",
                            padding: "7px 11px",
                            borderRadius: "999px",
                            background: `${categoryColor}18`,
                            border: `1px solid ${categoryColor}38`,
                            color: "#43385c",
                            fontWeight: 700,
                            whiteSpace: "nowrap",
                          }}
                        >
                          <span
                            style={{
                              width: "10px",
                              height: "10px",
                              borderRadius: "50%",
                              background: categoryColor,
                              boxShadow: `0 0 0 3px ${categoryColor}20`,
                            }}
                          />
                          {mainCategoryName}
                        </span>
                      </td>

                      <td>
                        <span
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: "7px",
                            fontWeight: 650,
                            color: "#4d4560",
                            whiteSpace: "nowrap",
                          }}
                        >
                          <span style={{ fontSize: "17px" }}>
                            {categoryIcon}
                          </span>
                          {subCategoryName}
                        </span>
                      </td>

                      <td>
                        <span
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: "7px",
                            whiteSpace: "nowrap",
                          }}
                        >
                          <span>🕒</span>
                          {poi.workingHours || "-"}
                        </span>
                      </td>

                      <td>
                        <span
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: "7px",
                          }}
                        >
                          <span
                            style={{
                              width: "27px",
                              height: "27px",
                              borderRadius: "50%",
                              display: "inline-flex",
                              alignItems: "center",
                              justifyContent: "center",
                              background:
                                "linear-gradient(135deg, #8b5cf6, #6366f1)",
                              color: "#fff",
                              fontSize: "12px",
                              fontWeight: 800,
                            }}
                          >
                            {(poi.username || "?")
                              .charAt(0)
                              .toUpperCase()}
                          </span>
                          {poi.username || "-"}
                        </span>
                      </td>
                      <td>
                        <span
                          style={{
                            display: "inline-block",
                            padding: "5px 10px",
                            borderRadius: "999px",
                            fontSize: "12px",
                            fontWeight: 700,
                            background: poi.isActive
                              ? "rgba(34, 197, 94, 0.14)"
                              : "rgba(239, 68, 68, 0.14)",
                            color: poi.isActive
                              ? "#15803d"
                              : "#b91c1c",
                          }}
                        >
                          {poi.isActive ? "Aktif" : "Pasif"}
                        </span>
                      </td>
                      <td>
                        {poi.createdDate
                          ? new Date(
                              poi.createdDate
                            ).toLocaleString("tr-TR")
                          : "-"}
                      </td>
                    </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {activeTab === "categories" && (
        <div>
          {loadingCategories ? (
            <p>Kategoriler yükleniyor...</p>
          ) : orderedCategories.length === 0 ? (
            <div
              style={{
                padding: "32px",
                borderRadius: "16px",
                background: "rgba(255,255,255,0.55)",
                textAlign: "center",
              }}
            >
              Henüz kategori bulunmuyor.
            </div>
          ) : (
            <div style={{ overflowX: "auto" }}>
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Kategori</th>
                    <th>Üst Kategori</th>
                    <th>Açıklama</th>
                    <th>Durum</th>
                    <th>Oluşturulma Tarihi</th>
                    <th>İşlemler</th>
                  </tr>
                </thead>

                <tbody>
                  {orderedCategories.map((category) => (
                    <tr key={category.id}>
                      <td>{category.id}</td>

                      <td>
                        <span
                          style={{
                            paddingLeft:
                              category.level === 1
                                ? "28px"
                                : "0",
                            fontWeight:
                              category.level === 0
                                ? 700
                                : 500,
                          }}
                        >
                          {category.level === 1 ? "↳ " : ""}
                          {category.name}
                        </span>
                      </td>

                      <td>
                        {category.parentCategoryName ||
                          (category.parentCategoryId
                            ? categories.find(
                                (item) =>
                                  item.id ===
                                  category.parentCategoryId
                              )?.name || "-"
                            : "Ana Kategori")}
                      </td>

                      <td>{category.description || "-"}</td>

                      <td>
                        <span
                          style={{
                            display: "inline-block",
                            padding: "5px 10px",
                            borderRadius: "999px",
                            fontSize: "12px",
                            fontWeight: 700,
                            background: category.isActive
                              ? "rgba(34, 197, 94, 0.14)"
                              : "rgba(239, 68, 68, 0.14)",
                            color: category.isActive
                              ? "#15803d"
                              : "#b91c1c",
                          }}
                        >
                          {category.isActive ? "Aktif" : "Pasif"}
                        </span>
                      </td>

                      <td>
                        {category.createdDate
                          ? new Date(
                              category.createdDate
                            ).toLocaleString("tr-TR")
                          : "-"}
                      </td>

                      <td>
                        <div
                          style={{
                            display: "flex",
                            gap: "8px",
                            flexWrap: "wrap",
                          }}
                        >
                          <button
                            type="button"
                            className="admin-primary-btn"
                            onClick={() =>
                              openEditCategoryModal(category)
                            }
                          >
                            Düzenle
                          </button>

                          <button
                            type="button"
                            className="admin-danger-btn"
                            onClick={() =>
                              setDeleteCategory(category)
                            }
                          >
                            Sil
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {showCategoryModal && (
        <div className="admin-modal-overlay">
          <div className="admin-modal">
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                gap: "16px",
                alignItems: "center",
                marginBottom: "20px",
              }}
            >
              <h3 style={{ margin: 0 }}>
                {categoryForm.id
                  ? "Kategori Düzenle"
                  : "Yeni Kategori"}
              </h3>

              <button
                type="button"
                onClick={closeCategoryModal}
                style={{
                  border: "none",
                  background: "transparent",
                  cursor: "pointer",
                  fontSize: "22px",
                }}
              >
                ×
              </button>
            </div>

            <form onSubmit={saveCategory}>
              <div className="admin-form-group">
                <label htmlFor="name">Kategori Adı</label>
                <input
                  id="name"
                  name="name"
                  type="text"
                  value={categoryForm.name}
                  onChange={handleCategoryInputChange}
                  placeholder="Kategori adını girin"
                />
              </div>

              <div className="admin-form-group">
                <label htmlFor="description">Açıklama</label>
                <textarea
                  id="description"
                  name="description"
                  value={categoryForm.description}
                  onChange={handleCategoryInputChange}
                  placeholder="Kategori açıklamasını girin"
                  rows={4}
                />
              </div>

              <div className="admin-form-group">
                <label htmlFor="parentCategoryId">
                  Üst Kategori
                </label>

                <select
                  id="parentCategoryId"
                  name="parentCategoryId"
                  value={categoryForm.parentCategoryId}
                  onChange={handleCategoryInputChange}
                >
                  <option value="">
                    Ana kategori olarak oluştur
                  </option>

                  {mainCategories
                    .filter(
                      (category) =>
                        category.id !== categoryForm.id
                    )
                    .map((category) => (
                      <option
                        key={category.id}
                        value={category.id}
                      >
                        {category.name}
                      </option>
                    ))}
                </select>
              </div>

              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "10px",
                  marginBottom: "22px",
                }}
              >
                <input
                  id="isActive"
                  name="isActive"
                  type="checkbox"
                  checked={categoryForm.isActive}
                  onChange={handleCategoryInputChange}
                />

                <label htmlFor="isActive">
                  Kategori aktif olsun
                </label>
              </div>

              <div
                style={{
                  display: "flex",
                  justifyContent: "flex-end",
                  gap: "10px",
                  flexWrap: "wrap",
                }}
              >
                <button
                  type="button"
                  className="admin-secondary-btn"
                  onClick={closeCategoryModal}
                >
                  İptal
                </button>

                <button
                  type="submit"
                  className="admin-primary-btn"
                >
                  {categoryForm.id
                    ? "Güncelle"
                    : "Kaydet"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {deleteCategory && (
        <div className="admin-modal-overlay">
          <div className="admin-modal">
            <h3>Kategoriyi Sil</h3>

            <p>
              <strong>{getCategoryPath(deleteCategory)}</strong>{" "}
              kategorisini silmek istediğine emin misin?
            </p>

            <p style={{ opacity: 0.7 }}>
              Alt kategorisi veya bağlı POI kaydı varsa backend
              silme işlemine izin vermeyecektir.
            </p>

            <div
              style={{
                display: "flex",
                justifyContent: "flex-end",
                gap: "10px",
                marginTop: "22px",
              }}
            >
              <button
                type="button"
                className="admin-secondary-btn"
                onClick={() => setDeleteCategory(null)}
              >
                Vazgeç
              </button>

              <button
                type="button"
                className="admin-danger-btn"
                onClick={confirmDeleteCategory}
              >
                Sil
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default PoiManagementPage;