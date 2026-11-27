import { useEffect, useState } from "react";
import axios from "axios";
import { API_URL } from "../../config";

function RolesPage() {
  const [roles, setRoles] = useState([]);
  const [roleModalOpen, setRoleModalOpen] = useState(false);
  const [roleName, setRoleName] = useState("");
  const [roleDescription, setRoleDescription] = useState("");

  useEffect(() => {
    getRoles();
  }, []);

  const getRoles = async () => {
    try {
      const response = await axios.get(`${API_URL}/api/Roles`);
      setRoles(response.data);
    } catch (error) {
      console.error("Roller alınamadı:", error);
    }
  };

  const createRole = async () => {
    if (!roleName.trim()) {
      alert("Rol adı boş olamaz.");
      return;
    }

    try {
      await axios.post(`${API_URL}/api/Roles`, {
        name: roleName,
        description: roleDescription,
      });

      setRoleName("");
      setRoleDescription("");
      setRoleModalOpen(false);
      getRoles();

      alert("Rol başarıyla eklendi.");
    } catch {
    alert("Rol eklenirken hata oluştu.");
}
  };

  return (
    <div>
      <div className="admin-page-header">
        <div>
          <h1>Roller</h1>
          <p className="admin-subtitle">
            Rol listeleme, ekleme, silme ve güncelleme ekranı.
          </p>
        </div>

        <button
          className="admin-primary-btn"
          onClick={() => setRoleModalOpen(true)}
        >
          + Yeni Rol
        </button>
      </div>

      <div className="admin-table-card">
        <table className="admin-table">
          <thead>
            <tr>
              <th>ID</th>
              <th>Rol Adı</th>
              <th>Açıklama</th>
              <th>Durum</th>
              <th>İşlemler</th>
            </tr>
          </thead>

          <tbody>
            {roles.map((role) => (
              <tr key={role.id}>
                <td>{role.id}</td>
                <td>{role.name}</td>
                <td>{role.description}</td>
                <td>
                  <span className="admin-badge">
                    {role.isActive ? "Aktif" : "Pasif"}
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

        {roles.length === 0 && (
          <p className="admin-empty-text">Henüz rol bulunamadı.</p>
        )}
      </div>

      {roleModalOpen && (
        <div className="admin-modal-overlay">
          <div className="admin-modal">
            <h2>Yeni Rol Ekle</h2>

            <label>Rol Adı</label>
            <input
              type="text"
              placeholder="Örn: Sistem Yöneticisi"
              value={roleName}
              onChange={(e) => setRoleName(e.target.value)}
            />

            <label>Açıklama</label>
            <textarea
              placeholder="Rol açıklaması"
              value={roleDescription}
              onChange={(e) => setRoleDescription(e.target.value)}
            />

            <div className="admin-modal-actions">
              <button
                className="admin-cancel-btn"
                onClick={() => {
                  setRoleModalOpen(false);
                  setRoleName("");
                  setRoleDescription("");
                }}
              >
                İptal
              </button>

              <button className="admin-primary-btn" onClick={createRole}>
                Kaydet
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default RolesPage;