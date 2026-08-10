import { useEffect, useState } from "react";
import axios from "axios";

function UsersPage() {
  const [users, setUsers] = useState([]);

  const [statusModalOpen, setStatusModalOpen] = useState(false);
  const [selectedUser, setSelectedUser] = useState(null);
  const [statusChanging, setStatusChanging] = useState(false);

  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [userToDelete, setUserToDelete] = useState(null);
  const [deletingUser, setDeletingUser] = useState(false);

  const [resultPopupOpen, setResultPopupOpen] = useState(false);
  const [resultPopupType, setResultPopupType] = useState("success");
  const [resultPopupTitle, setResultPopupTitle] = useState("");
  const [resultPopupMessage, setResultPopupMessage] = useState("");

  const [inventoryInfoOpen, setInventoryInfoOpen] = useState(false);
  const [inventoryInfoLoading, setInventoryInfoLoading] = useState(false);
  const [inventoryInfo, setInventoryInfo] = useState(null);

  const [detailPopupOpen, setDetailPopupOpen] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailTitle, setDetailTitle] = useState("");
  const [detailList, setDetailList] = useState([]);

  const [geometryPopupOpen, setGeometryPopupOpen] = useState(false);
  const [selectedGeometry, setSelectedGeometry] = useState(null);

  useEffect(() => {
    getUsers();
  }, []);

  const getAuthConfig = () => {
    const token = localStorage.getItem("token");

    return {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    };
  };

  const showResultPopup = ({
    type = "success",
    title,
    message,
  }) => {
    setResultPopupType(type);
    setResultPopupTitle(title);
    setResultPopupMessage(message);
    setResultPopupOpen(true);
  };

  const closeResultPopup = () => {
    setResultPopupOpen(false);
    setResultPopupTitle("");
    setResultPopupMessage("");
  };

  const getUsers = async () => {
    try {
      const response = await axios.get(
        "http://localhost:5165/api/Users",
        getAuthConfig()
      );

      setUsers(response.data);
    } catch (error) {
      console.error("Kullanıcılar alınamadı:", error);

      showResultPopup({
        type: "error",
        title: "Veriler Alınamadı",
        message:
          typeof error.response?.data === "string"
            ? error.response.data
            : "Kullanıcılar alınırken bir hata oluştu.",
      });
    }
  };

  const openStatusModal = (user) => {
    setSelectedUser(user);
    setStatusModalOpen(true);
  };

  const closeStatusModal = () => {
    if (statusChanging) return;

    setStatusModalOpen(false);
    setSelectedUser(null);
  };

  const changeUserStatus = async () => {
    if (!selectedUser) return;

    const changedUser = selectedUser;
    const wasActive = selectedUser.isActive;

    try {
      setStatusChanging(true);

      const response = await axios.put(
        `http://localhost:5165/api/Users/${selectedUser.id}/status`,
        {},
        getAuthConfig()
      );

      setUsers((currentUsers) =>
        currentUsers.map((user) =>
          user.id === selectedUser.id
            ? {
                ...user,
                isActive: response.data.isActive,
              }
            : user
        )
      );

      setStatusModalOpen(false);
      setSelectedUser(null);

      showResultPopup({
        type: "success",
        title: wasActive
          ? "Erişim Kapatıldı"
          : "Erişim Açıldı",
        message: wasActive
          ? `${changedUser.username} adlı kullanıcının sistem erişimi kapatıldı.`
          : `${changedUser.username} adlı kullanıcının sistem erişimi yeniden açıldı.`,
      });
    } catch (error) {
      console.error("Kullanıcı durumu değiştirilemedi:", error);

      showResultPopup({
        type: "error",
        title: "İşlem Başarısız",
        message:
          typeof error.response?.data === "string"
            ? error.response.data
            : "Kullanıcı erişimi değiştirilirken bir hata oluştu.",
      });
    } finally {
      setStatusChanging(false);
    }
  };

  const openDeleteModal = (user) => {
    setUserToDelete(user);
    setDeleteModalOpen(true);
  };

  const closeDeleteModal = () => {
    if (deletingUser) return;

    setDeleteModalOpen(false);
    setUserToDelete(null);
  };

  const deleteUser = async () => {
    if (!userToDelete) return;

    const deletedUsername = userToDelete.username;

    try {
      setDeletingUser(true);

      await axios.delete(
        `http://localhost:5165/api/Users/${userToDelete.id}`,
        getAuthConfig()
      );

      setUsers((currentUsers) =>
        currentUsers.filter(
          (user) => user.id !== userToDelete.id
        )
      );

      setDeleteModalOpen(false);
      setUserToDelete(null);

      showResultPopup({
        type: "success",
        title: "Kullanıcı Silindi",
        message: `${deletedUsername} adlı kullanıcı sistemden kaldırıldı.`,
      });
    } catch (error) {
      console.error("Kullanıcı silinemedi:", error);

      showResultPopup({
        type: "error",
        title: "Silme İşlemi Başarısız",
        message:
          typeof error.response?.data === "string"
            ? error.response.data
            : "Kullanıcı silinirken bir hata oluştu.",
      });
    } finally {
      setDeletingUser(false);
    }
  };

  const openInventoryInfo = async (user) => {
    try {
      setInventoryInfoOpen(true);
      setInventoryInfoLoading(true);
      setInventoryInfo({
        id: user.id,
        username: user.username,
        pointCount: 0,
        lineCount: 0,
        polygonCount: 0,
        totalCount: 0,
      });

      const response = await axios.get(
        `http://localhost:5165/api/Users/${user.id}/inventory-summary`,
        getAuthConfig()
      );

      setInventoryInfo(response.data);
    } catch (error) {
      console.error("Kullanıcı envanter bilgisi alınamadı:", error);

      setInventoryInfoOpen(false);
      setInventoryInfo(null);

      showResultPopup({
        type: "error",
        title: "Bilgiler Alınamadı",
        message:
          typeof error.response?.data === "string"
            ? error.response.data
            : "Kullanıcının envanter bilgileri alınırken bir hata oluştu.",
      });
    } finally {
      setInventoryInfoLoading(false);
    }
  };

  const closeInventoryInfo = () => {
    if (inventoryInfoLoading) return;

    setInventoryInfoOpen(false);
    setInventoryInfo(null);
  };

  const openGeometryDetails = async (type) => {
    if (!inventoryInfo) return;

    const endpointMap = {
      Point: "point",
      Line: "line",
      Polygon: "polygon",
    };

    const endpoint = endpointMap[type];

    if (!endpoint) return;

    try {
      setDetailLoading(true);
      setDetailTitle(type);
      setDetailList([]);
      setDetailPopupOpen(true);

      const response = await axios.get(
        `http://localhost:5165/api/Users/${inventoryInfo.id}/inventory-details/${endpoint}`,
        getAuthConfig()
      );

      setDetailList(Array.isArray(response.data) ? response.data : []);
    } catch (error) {
      console.error(`${type} detayları alınamadı:`, error);

      setDetailPopupOpen(false);
      setDetailList([]);

      showResultPopup({
        type: "error",
        title: "Detaylar Alınamadı",
        message:
          typeof error.response?.data === "string"
            ? error.response.data
            : `${type} detayları alınırken bir hata oluştu.`,
      });
    } finally {
      setDetailLoading(false);
    }
  };

  const closeDetailPopup = () => {
    if (detailLoading) return;

    setDetailPopupOpen(false);
    setDetailTitle("");
    setDetailList([]);
  };

  const openSelectedGeometry = (item) => {
    setSelectedGeometry(item);
    setGeometryPopupOpen(true);
  };

  const closeSelectedGeometry = () => {
    setGeometryPopupOpen(false);
    setSelectedGeometry(null);
  };

  return (
    <div>
      <div className="admin-page-header">
        <div>
          <h1>Kullanıcılar</h1>

          <p className="admin-subtitle">
            Kullanıcı listeleme, ekleme, silme ve güncelleme ekranı.
          </p>
        </div>

        <button
          type="button"
          className="admin-primary-btn"
        >
          + Yeni Kullanıcı
        </button>
      </div>

      <div className="admin-table-card">
        <table className="admin-table">
          <thead>
            <tr>
              <th>ID</th>
              <th>Kullanıcı Adı</th>
              <th>Cinsiyet</th>
              <th>Durum</th>
              <th>İşlemler</th>
            </tr>
          </thead>

          <tbody>
            {users.map((user) => (
              <tr key={user.id}>
                <td>{user.id}</td>
                <td>{user.username}</td>
                <td>{user.gender || "Belirtilmemiş"}</td>

                <td>
                  <button
                    type="button"
                    className={
                      user.isActive
                        ? "admin-status-btn status-active"
                        : "admin-status-btn status-passive"
                    }
                    onClick={() => openStatusModal(user)}
                    title={
                      user.isActive
                        ? "Kullanıcının sistem erişimini kapat"
                        : "Kullanıcının sistem erişimini aç"
                    }
                  >
                    {user.isActive ? "Aktif" : "Pasif"}
                  </button>
                </td>

                <td>
                  <button
                    type="button"
                    className="admin-primary-btn"
                    onClick={() => openInventoryInfo(user)}
                    style={{ marginRight: "8px" }}
                  >
                    𝑖
                  </button>

               

                  <button
                    type="button"
                    className="admin-delete-btn"
                    onClick={() => openDeleteModal(user)}
                  >
                    Sil
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        {users.length === 0 && (
          <p className="admin-empty-text">
            Kullanıcı bulunamadı.
          </p>
        )}
      </div>

      {statusModalOpen && selectedUser && (
        <div className="admin-modal-overlay">
          <div className="admin-modal status-confirm-modal">
            <div
              className={
                selectedUser.isActive
                  ? "status-confirm-icon status-confirm-disable"
                  : "status-confirm-icon status-confirm-enable"
              }
            >
              {selectedUser.isActive ? "!" : "✓"}
            </div>

            <h2>
              {selectedUser.isActive
                ? "Kullanıcı Erişimini Kapat"
                : "Kullanıcı Erişimini Aç"}
            </h2>

            <p className="status-confirm-text">
              <strong>{selectedUser.username}</strong> adlı kullanıcının
              sistem erişimini{" "}
              {selectedUser.isActive
                ? "kapatmak istiyor musunuz?"
                : "yeniden açmak istiyor musunuz?"}
            </p>

            {selectedUser.isActive ? (
              <div className="status-warning-box">
                Erişim kapatıldığında kullanıcı sisteme giriş yapamaz.
              </div>
            ) : (
              <div className="status-success-box">
                Erişim açıldığında kullanıcı sisteme tekrar giriş yapabilir.
              </div>
            )}

            <div className="admin-modal-actions">
              <button
                type="button"
                className="admin-cancel-btn"
                onClick={closeStatusModal}
                disabled={statusChanging}
              >
                İptal
              </button>

              <button
                type="button"
                className={
                  selectedUser.isActive
                    ? "status-confirm-btn disable-user-btn"
                    : "status-confirm-btn enable-user-btn"
                }
                onClick={changeUserStatus}
                disabled={statusChanging}
              >
                {statusChanging
                  ? "İşleniyor..."
                  : selectedUser.isActive
                    ? "Erişimi Kapat"
                    : "Erişimi Aç"}
              </button>
            </div>
          </div>
        </div>
      )}

      {deleteModalOpen && userToDelete && (
        <div className="admin-modal-overlay">
          <div className="admin-modal delete-confirm-modal">
            <div className="delete-confirm-icon">
              🗑
            </div>

            <h2>Kullanıcıyı Sil</h2>

            <p className="status-confirm-text">
              <strong>{userToDelete.username}</strong> adlı kullanıcıyı
              sistemden silmek istiyor musunuz?
            </p>

            <div className="delete-warning-box">
              Kullanıcı sistemden kaldırılacak ve artık giriş
              yapamayacaktır.
            </div>

            <div className="admin-modal-actions">
              <button
                type="button"
                className="admin-cancel-btn"
                onClick={closeDeleteModal}
                disabled={deletingUser}
              >
                İptal
              </button>

              <button
                type="button"
                className="confirm-delete-user-btn"
                onClick={deleteUser}
                disabled={deletingUser}
              >
                {deletingUser
                  ? "Siliniyor..."
                  : "Kullanıcıyı Sil"}
              </button>
            </div>
          </div>
        </div>
      )}

      {inventoryInfoOpen && inventoryInfo && (
        <div className="admin-modal-overlay">
          <div className="admin-modal">
            <div
              className="result-popup-icon result-icon-success"
              style={{ marginBottom: "14px" }}
            >
              ℹ
            </div>

            <h2>Kullanıcı Envanter Bilgisi</h2>

            <p className="status-confirm-text">
              <strong>{inventoryInfo.username}</strong> adlı kullanıcının çizim özeti
            </p>

            {inventoryInfoLoading ? (
              <div className="status-success-box">
                Envanter bilgileri yükleniyor...
              </div>
            ) : (
              <div
                className="company-info-list"
                style={{ marginTop: "18px" }}
              >
                <div className="company-info-item">
                  <span>📍 Point sayısı</span>

                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "10px",
                    }}
                  >
                    <strong>{inventoryInfo.pointCount || 0}</strong>

                    <button
                      type="button"
                      className="admin-edit-btn"
                      onClick={() => openGeometryDetails("Point")}
                      disabled={(inventoryInfo.pointCount || 0) === 0}
                    >
                      Daha Fazlası
                    </button>
                  </div>
                </div>

                <div className="company-info-item">
                  <span>📏 Line sayısı</span>

                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "10px",
                    }}
                  >
                    <strong>{inventoryInfo.lineCount || 0}</strong>

                    <button
                      type="button"
                      className="admin-edit-btn"
                      onClick={() => openGeometryDetails("Line")}
                      disabled={(inventoryInfo.lineCount || 0) === 0}
                    >
                      Daha Fazlası
                    </button>
                  </div>
                </div>

                <div className="company-info-item">
                  <span>⬡ Polygon sayısı</span>

                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "10px",
                    }}
                  >
                    <strong>{inventoryInfo.polygonCount || 0}</strong>

                    <button
                      type="button"
                      className="admin-edit-btn"
                      onClick={() => openGeometryDetails("Polygon")}
                      disabled={(inventoryInfo.polygonCount || 0) === 0}
                    >
                      Daha Fazlası
                    </button>
                  </div>
                </div>

                <div className="company-info-item">
                  <span>🗺️ Toplam çizim</span>
                  <strong>{inventoryInfo.totalCount || 0}</strong>
                </div>
              </div>
            )}

            <div className="admin-modal-actions">
              <button
                type="button"
                className="admin-primary-btn"
                onClick={closeInventoryInfo}
                disabled={inventoryInfoLoading}
              >
                Kapat
              </button>
            </div>
          </div>
        </div>
      )}

      {detailPopupOpen && (
        <div className="admin-modal-overlay">
          <div
            className="admin-modal"
            style={{
              width: "min(720px, 92vw)",
              maxHeight: "85vh",
              overflow: "hidden",
            }}
          >
            <h2>{detailTitle} Detayları</h2>

            <p className="status-confirm-text">
              <strong>{inventoryInfo?.username}</strong> adlı kullanıcıya ait{" "}
              {detailTitle.toLocaleLowerCase("tr-TR")} kayıtları
            </p>

            {detailLoading ? (
              <div className="status-success-box">
                Detaylar yükleniyor...
              </div>
            ) : detailList.length === 0 ? (
              <div className="status-warning-box">
                Bu kullanıcıya ait {detailTitle.toLocaleLowerCase("tr-TR")} kaydı bulunamadı.
              </div>
            ) : (
              <div
                style={{
                  maxHeight: "52vh",
                  overflowY: "auto",
                  paddingRight: "6px",
                  marginTop: "18px",
                }}
              >
                {detailList.map((item) => (
                  <div
                    key={item.id}
                    style={{
                      border: "1px solid #ece8f8",
                      borderRadius: "14px",
                      padding: "16px",
                      marginBottom: "14px",
                      background: "#ffffff",
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: "12px",
                        marginBottom: "12px",
                      }}
                    >
                      <strong style={{ fontSize: "17px" }}>
                        {item.name || "İsimsiz çizim"}
                      </strong>

                      <span
                        title={item.color || "#2563eb"}
                        style={{
                          width: "24px",
                          height: "24px",
                          borderRadius: "50%",
                          background: item.color || "#2563eb",
                          border: "2px solid #ffffff",
                          boxShadow: "0 0 0 1px #d8d2ee",
                          flexShrink: 0,
                        }}
                      />
                    </div>

                    <div
                      style={{
                        display: "grid",
                        gap: "8px",
                        color: "#6f658c",
                      }}
                    >
                      <div>
                        🎨 Renk: <strong>{item.color || "#2563eb"}</strong>
                      </div>

                      <div>
                        📝 Not: <strong>{item.note || "Not girilmemiş."}</strong>
                      </div>

                      <div>
                        📅 Tarih:{" "}
                        <strong>
                          {item.createdDate
                            ? new Date(item.createdDate).toLocaleString("tr-TR")
                            : "Tarih bilgisi yok"}
                        </strong>
                      </div>

                      <div>
                        📌 Koordinat:{" "}
                        <strong
                          style={{
                            overflowWrap: "anywhere",
                          }}
                        >
                          {item.coordinateInfo || "Koordinat bilgisi yok."}
                        </strong>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="admin-modal-actions">
              <button
                type="button"
                className="admin-primary-btn"
                onClick={closeDetailPopup}
                disabled={detailLoading}
              >
                Kapat
              </button>
            </div>
          </div>
        </div>
      )}

      {geometryPopupOpen && selectedGeometry && (
        <div
          className="admin-modal-overlay"
          style={{ zIndex: 1001 }}
        >
          <div
            className="admin-modal"
            style={{
              width: "min(620px, 92vw)",
              maxHeight: "85vh",
              overflowY: "auto",
            }}
          >
            <h2>Çizim Bilgileri</h2>

            <div
              className="company-info-list"
              style={{ marginTop: "18px" }}
            >
              <div className="company-info-item">
                <span>ID</span>
                <strong>{selectedGeometry.id}</strong>
              </div>

              <div className="company-info-item">
                <span>İsim</span>
                <strong>{selectedGeometry.name || "İsimsiz çizim"}</strong>
              </div>

              <div className="company-info-item">
                <span>Renk</span>

                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "10px",
                  }}
                >
                  <span
                    style={{
                      width: "22px",
                      height: "22px",
                      borderRadius: "50%",
                      background: selectedGeometry.color || "#2563eb",
                      border: "1px solid #d8d2ee",
                    }}
                  />

                  <strong>{selectedGeometry.color || "#2563eb"}</strong>
                </div>
              </div>

              <div className="company-info-item">
                <span>Not</span>
                <strong>{selectedGeometry.note || "Not girilmemiş."}</strong>
              </div>

              <div className="company-info-item">
                <span>Koordinat Bilgisi</span>
                <strong
                  style={{
                    maxWidth: "330px",
                    textAlign: "right",
                    overflowWrap: "anywhere",
                  }}
                >
                  {selectedGeometry.coordinateInfo || "Koordinat bilgisi yok."}
                </strong>
              </div>

              <div className="company-info-item">
                <span>Oluşturulma Tarihi</span>
                <strong>
                  {selectedGeometry.createdDate
                    ? new Date(selectedGeometry.createdDate).toLocaleString("tr-TR")
                    : "Tarih bilgisi yok"}
                </strong>
              </div>
            </div>

            <div className="admin-modal-actions">
              <button
                type="button"
                className="admin-primary-btn"
                onClick={closeSelectedGeometry}
              >
                Kapat
              </button>
            </div>
          </div>
        </div>
      )}

      {resultPopupOpen && (
        <div className="admin-modal-overlay">
          <div
            className={`admin-modal result-popup ${
              resultPopupType === "success"
                ? "result-popup-success"
                : "result-popup-error"
            }`}
          >
            <div
              className={`result-popup-icon ${
                resultPopupType === "success"
                  ? "result-icon-success"
                  : "result-icon-error"
              }`}
            >
              {resultPopupType === "success" ? "✓" : "!"}
            </div>

            <h2>{resultPopupTitle}</h2>

            <p>{resultPopupMessage}</p>

            <div className="admin-modal-actions result-popup-actions">
              <button
                type="button"
                className={
                  resultPopupType === "success"
                    ? "admin-primary-btn"
                    : "result-error-btn"
                }
                onClick={closeResultPopup}
              >
                Tamam
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default UsersPage;