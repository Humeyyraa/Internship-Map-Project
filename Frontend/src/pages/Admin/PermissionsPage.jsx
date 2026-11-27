import { useEffect, useState } from "react";
import axios from "axios";
import { API_URL } from "../../config";

function PermissionsPage() {
  const [permissions, setPermissions] = useState([]);
  const [permissionModalOpen, setPermissionModalOpen] = useState(false);
  const [permissionName, setPermissionName] = useState("");
  const [permissionDescription, setPermissionDescription] = useState("");

  useEffect(() => {
    getPermissions();
  }, []);

  const getPermissions = async () => {
    try {
      const response = await axios.get(`${API_URL}/api/Permissions`);
      setPermissions(response.data);
    } catch (error) {
      console.error("Yetkiler alınamadı:", error);
    }
  };

  const createPermission = async () => {
    if (!permissionName.trim()) {
      alert("Yetki adı boş olamaz.");
      return;
    }

    try {
      await axios.post(`${API_URL}/api/Permissions`, {
        name: permissionName,
        description: permissionDescription,
      });

      setPermissionName("");
      setPermissionDescription("");
      setPermissionModalOpen(false);
      getPermissions();

      alert("Yetki başarıyla eklendi.");
    } catch {
      alert("Yetki eklenirken hata oluştu.");
    }
  };

  return (
    <div>
      <div className="admin-page-header">
        <div>
          <h1>Yetkiler</h1>
          <p className="admin-subtitle">
            Yetki listeleme, ekleme, silme ve güncelleme ekranı.
          </p>
        </div>

        <button
          className="admin-primary-btn"
          onClick={() => setPermissionModalOpen(true)}
        >
          + Yeni Yetki
        </button>
      </div>

      <div className="admin-table-card">
        <table className="admin-table">
          <thead>
            <tr>
              <th>ID</th>
              <th>Yetki Adı</th>
              <th>Açıklama</th>
              <th>Durum</th>
              <th>İşlemler</th>
            </tr>
          </thead>

          <tbody>
            {permissions.map((permission) => (
              <tr key={permission.id}>
                <td>{permission.id}</td>
                <td>{permission.name}</td>
                <td>{permission.description}</td>
                <td>
                  <span className="admin-badge">
                    {permission.isActive ? "Aktif" : "Pasif"}
                  </span>
                </td>
                <td>
                  <button className="admin-edit-btn">Düzenle</button>
                  <button className="admin-delete-btn">Sil</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        {permissions.length === 0 && (
          <p className="admin-empty-text">Henüz yetki bulunamadı.</p>
        )}
      </div>

      {permissionModalOpen && (
        <div className="admin-modal-overlay">
          <div className="admin-modal">
            <h2>Yeni Yetki Ekle</h2>

            <label>Yetki Adı</label>
            <input
              type="text"
              placeholder="Örn: Point Oluştur"
              value={permissionName}
              onChange={(e) => setPermissionName(e.target.value)}
            />

            <label>Açıklama</label>
            <textarea
              placeholder="Yetki açıklaması"
              value={permissionDescription}
              onChange={(e) => setPermissionDescription(e.target.value)}
            />

            <div className="admin-modal-actions">
              <button
                className="admin-cancel-btn"
                onClick={() => {
                  setPermissionModalOpen(false);
                  setPermissionName("");
                  setPermissionDescription("");
                }}
              >
                İptal
              </button>

              <button className="admin-primary-btn" onClick={createPermission}>
                Kaydet
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default PermissionsPage;