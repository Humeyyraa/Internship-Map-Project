import { useEffect, useState } from "react";
import axios from "axios";

function RolePermissionsPage() {
  const [roles, setRoles] = useState([]);
  const [permissions, setPermissions] = useState([]);
  const [rolePermissions, setRolePermissions] = useState([]);

  const [modalOpen, setModalOpen] = useState(false);
  const [selectedRoleId, setSelectedRoleId] = useState("");
  const [selectedPermissionIds, setSelectedPermissionIds] = useState([]);

  const [detailModalOpen, setDetailModalOpen] = useState(false);
  const [selectedRoleDetail, setSelectedRoleDetail] = useState(null);

  useEffect(() => {
    getRoles();
    getPermissions();
    getRolePermissions();
  }, []);

  const getRoles = async () => {
    const response = await axios.get("http://localhost:5165/api/Roles");
    setRoles(response.data);
  };

  const getPermissions = async () => {
    const response = await axios.get("http://localhost:5165/api/Permissions");
    setPermissions(response.data);
  };

  const getRolePermissions = async () => {
    const response = await axios.get("http://localhost:5165/api/RolePermissions");
    setRolePermissions(response.data);
  };

  const handleRoleChange = (roleId) => {
    setSelectedRoleId(roleId);

    const existingPermissionIds = rolePermissions
      .filter((rp) => rp.roleId === Number(roleId))
      .map((rp) => rp.permissionId);

    setSelectedPermissionIds(existingPermissionIds);
  };

  const togglePermission = (permissionId) => {
    if (selectedPermissionIds.includes(permissionId)) {
      setSelectedPermissionIds(
        selectedPermissionIds.filter((id) => id !== permissionId)
      );
    } else {
      setSelectedPermissionIds([...selectedPermissionIds, permissionId]);
    }
  };

  const saveRolePermissions = async () => {
    if (!selectedRoleId) {
      alert("Lütfen rol seçiniz.");
      return;
    }

    try {
      await axios.post("http://localhost:5165/api/RolePermissions/bulk", {
        roleId: Number(selectedRoleId),
        permissionIds: selectedPermissionIds,
      });

      setModalOpen(false);
      setSelectedRoleId("");
      setSelectedPermissionIds([]);
      getRolePermissions();

      alert("Rol yetkileri başarıyla güncellendi.");
    } catch {
      alert("Rol yetkileri kaydedilirken hata oluştu.");
    }
  };

  const groupedRoles = roles.map((role) => {
    const permissionsOfRole = rolePermissions.filter(
      (rp) => rp.roleId === role.id
    );

    return {
      ...role,
      permissions: permissionsOfRole,
    };
  });

  return (
    <div>
      <div className="admin-page-header">
        <div>
          <h1>Rol Yetkileri</h1>
          <p className="admin-subtitle">Rollere yetki atama ekranı.</p>
        </div>

        <button
          className="admin-primary-btn"
          onClick={() => {
            setSelectedRoleId("");
            setSelectedPermissionIds([]);
            setModalOpen(true);
          }}
        >
          + Yetki Ata
        </button>
      </div>

      <div className="admin-table-card">
        <table className="admin-table">
          <thead>
            <tr>
              <th>ID</th>
              <th>Rol</th>
              <th>Yetki Sayısı</th>
              <th>Durum</th>
              <th>İşlem</th>
            </tr>
          </thead>

          <tbody>
            {groupedRoles.map((role) => (
              <tr key={role.id}>
                <td>{role.id}</td>
                <td>{role.name}</td>
                <td>
                  <span className="admin-badge">
                    {role.permissions.length} Yetki
                  </span>
                </td>
                <td>
                  <span className="admin-badge">
                    {role.isActive ? "Aktif" : "Pasif"}
                  </span>
                </td>
                <td>
                  <button
                    className="admin-edit-btn"
                    onClick={() => {
                      setSelectedRoleDetail(role);
                      setDetailModalOpen(true);
                    }}
                  >
                    Görüntüle
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {modalOpen && (
        <div className="admin-modal-overlay">
          <div className="admin-modal admin-modal-large">
            <h2>Role Yetki Ata</h2>

            <label>Rol</label>
            <select
              value={selectedRoleId}
              onChange={(e) => handleRoleChange(e.target.value)}
            >
              <option value="">Rol seçiniz</option>
              {roles.map((role) => (
                <option key={role.id} value={role.id}>
                  {role.name}
                </option>
              ))}
            </select>

            <label>Yetkiler</label>

            <div className="permission-checkbox-list">
              {permissions.map((permission) => (
                <label key={permission.id} className="permission-checkbox-item">
                  <input
                    type="checkbox"
                    checked={selectedPermissionIds.includes(permission.id)}
                    onChange={() => togglePermission(permission.id)}
                  />

                  <div>
                    <strong>{permission.name}</strong>
                    <p>{permission.description}</p>
                  </div>
                </label>
              ))}
            </div>

            <div className="admin-modal-actions">
              <button
                className="admin-cancel-btn"
                onClick={() => {
                  setModalOpen(false);
                  setSelectedRoleId("");
                  setSelectedPermissionIds([]);
                }}
              >
                İptal
              </button>

              <button className="admin-primary-btn" onClick={saveRolePermissions}>
                Kaydet
              </button>
            </div>
          </div>
        </div>
      )}

      {detailModalOpen && selectedRoleDetail && (
        <div className="admin-modal-overlay">
          <div className="admin-modal admin-modal-large">
            <h2>{selectedRoleDetail.name}</h2>
            <p className="admin-subtitle">Bu role atanmış yetkiler</p>

            <div className="permission-checkbox-list">
              {selectedRoleDetail.permissions.length === 0 ? (
                <p className="admin-empty-text">
                  Bu role henüz yetki atanmamış.
                </p>
              ) : (
                selectedRoleDetail.permissions.map((item) => (
                  <div key={item.id} className="permission-checkbox-item">
                    <input type="checkbox" checked readOnly />

                    <div>
                      <strong>{item.permissionName}</strong>
                      <p>{item.permissionDescription}</p>
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="admin-modal-actions">
              <button
                className="admin-cancel-btn"
                onClick={() => {
                  setDetailModalOpen(false);
                  setSelectedRoleDetail(null);
                }}
              >
                Kapat
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default RolePermissionsPage;