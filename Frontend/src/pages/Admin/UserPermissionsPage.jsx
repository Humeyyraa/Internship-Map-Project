import { useEffect, useState } from "react";
import axios from "axios";

function UserPermissionsPage() {
  const [users, setUsers] = useState([]);
  const [permissions, setPermissions] = useState([]);
  const [userPermissions, setUserPermissions] = useState([]);

  const [selectedUserId, setSelectedUserId] = useState("");
  const [rolePermissionIds, setRolePermissionIds] = useState([]);
  const [selectedPermissionIds, setSelectedPermissionIds] = useState([]);

  useEffect(() => {
    getUsers();
    getPermissions();
    getUserPermissions();
  }, []);

  const getUsers = async () => {
    const response = await axios.get("http://localhost:5165/api/Users");
    setUsers(response.data);
  };

  const getPermissions = async () => {
    const response = await axios.get("http://localhost:5165/api/Permissions");
    setPermissions(response.data);
  };

  const getUserPermissions = async () => {
    const response = await axios.get("http://localhost:5165/api/UserPermissions");
    setUserPermissions(response.data);
  };

  const handleUserChange = async (userId) => {
    setSelectedUserId(userId);

    if (!userId) {
      setRolePermissionIds([]);
      setSelectedPermissionIds([]);
      return;
    }

    const roleResponse = await axios.get(
      `http://localhost:5165/api/UserPermissions/user/${userId}/role-permissions`
    );

    const roleIds = roleResponse.data.map((p) => p.id);
    setRolePermissionIds(roleIds);

    const userExtraIds = userPermissions
      .filter((up) => up.userId === Number(userId))
      .map((up) => up.permissionId);

    setSelectedPermissionIds(userExtraIds);
  };

  const togglePermission = (permissionId) => {
    if (rolePermissionIds.includes(permissionId)) {
      return;
    }

    if (selectedPermissionIds.includes(permissionId)) {
      setSelectedPermissionIds(
        selectedPermissionIds.filter((id) => id !== permissionId)
      );
    } else {
      setSelectedPermissionIds([...selectedPermissionIds, permissionId]);
    }
  };

  const saveUserPermissions = async () => {
    if (!selectedUserId) {
      alert("Lütfen kullanıcı seçiniz.");
      return;
    }

    try {
      await axios.post("http://localhost:5165/api/UserPermissions/bulk", {
        userId: Number(selectedUserId),
        permissionIds: selectedPermissionIds,
      });

      getUserPermissions();
      alert("Kullanıcı yetkileri güncellendi.");
    } catch {
      alert("Kullanıcı yetkileri kaydedilirken hata oluştu.");
    }
  };

  return (
    <div>
      <div className="admin-page-header">
        <div>
          <h1>Kullanıcı Yetkileri</h1>
          <p className="admin-subtitle">
            Kullanıcıya özel yetki verme ekranı. Rolden gelen yetkiler tekrar seçilemez.
          </p>
        </div>

        <button className="admin-primary-btn" onClick={saveUserPermissions}>
          Kaydet
        </button>
      </div>

      <div className="admin-table-card">
        <label className="admin-form-label">Kullanıcı Seç</label>

        <select
          className="admin-select"
          value={selectedUserId}
          onChange={(e) => handleUserChange(e.target.value)}
        >
          <option value="">Kullanıcı seçiniz</option>
          {users.map((user) => (
            <option key={user.id} value={user.id}>
              {user.username}
            </option>
          ))}
        </select>

        <div className="permission-checkbox-list user-permission-list">
          {permissions.map((permission) => {
            const comesFromRole = rolePermissionIds.includes(permission.id);
            const isChecked =
              comesFromRole || selectedPermissionIds.includes(permission.id);

            return (
              <label
                key={permission.id}
                className={
                  comesFromRole
                    ? "permission-checkbox-item permission-disabled"
                    : "permission-checkbox-item"
                }
              >
                <input
                  type="checkbox"
                  checked={isChecked}
                  disabled={comesFromRole}
                  onChange={() => togglePermission(permission.id)}
                />

                <div>
                  <strong>{permission.name}</strong>
                  <p>{permission.description}</p>

                  {comesFromRole && (
                    <span className="role-source-badge">
                      Rol Yetkinliği
                    </span>
                  )}
                </div>
              </label>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export default UserPermissionsPage;