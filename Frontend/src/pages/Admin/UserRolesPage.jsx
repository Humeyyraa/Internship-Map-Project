import { useEffect, useState } from "react";
import axios from "axios";

function UserRolesPage() {
  const [users, setUsers] = useState([]);
  const [roles, setRoles] = useState([]);
  const [userRoles, setUserRoles] = useState([]);

  const [modalOpen, setModalOpen] = useState(false);
  const [selectedUserId, setSelectedUserId] = useState("");
  const [selectedRoleId, setSelectedRoleId] = useState("");

  useEffect(() => {
    getUsers();
    getRoles();
    getUserRoles();
  }, []);

  const getUsers = async () => {
    const response = await axios.get("http://localhost:5165/api/Users");
    setUsers(response.data);
  };

  const getRoles = async () => {
    const response = await axios.get("http://localhost:5165/api/Roles");
    setRoles(response.data);
  };

  const getUserRoles = async () => {
    const response = await axios.get("http://localhost:5165/api/UserRoles");
    setUserRoles(response.data);
  };

  const assignRole = async () => {
    if (!selectedUserId || !selectedRoleId) {
      alert("Lütfen kullanıcı ve rol seçiniz.");
      return;
    }

    try {
      await axios.post("http://localhost:5165/api/UserRoles", {
        userId: Number(selectedUserId),
        roleId: Number(selectedRoleId),
      });

      setSelectedUserId("");
      setSelectedRoleId("");
      setModalOpen(false);
      getUserRoles();

      alert("Rol başarıyla atandı.");
    } catch {
      alert("Rol atanırken hata oluştu.");
    }
  };

  return (
    <div>
      <div className="admin-page-header">
        <div>
          <h1>Kullanıcı Rolleri</h1>
          <p className="admin-subtitle">
            Kullanıcıya rol atama ekranı.
          </p>
        </div>

        <button
          className="admin-primary-btn"
          onClick={() => setModalOpen(true)}
        >
          + Rol Ata
        </button>
      </div>

      <div className="admin-table-card">
        <table className="admin-table">
          <thead>
            <tr>
              <th>ID</th>
              <th>Kullanıcı</th>
              <th>Rol</th>
              <th>Durum</th>
            </tr>
          </thead>

          <tbody>
            {userRoles.map((item) => (
              <tr key={item.id}>
                <td>{item.id}</td>
                <td>{item.username}</td>
                <td>
                  <span className="admin-badge">{item.roleName}</span>
                </td>
                <td>
                  <span className="admin-badge">
                    {item.isActive ? "Aktif" : "Pasif"}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        {userRoles.length === 0 && (
          <p className="admin-empty-text">
            Henüz kullanıcıya rol atanmamış.
          </p>
        )}
      </div>

      {modalOpen && (
        <div className="admin-modal-overlay">
          <div className="admin-modal">
            <h2>Kullanıcıya Rol Ata</h2>

            <label>Kullanıcı</label>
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

            <label>Rol</label>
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

            <div className="admin-modal-actions">
              <button
                className="admin-cancel-btn"
                onClick={() => {
                  setModalOpen(false);
                  setSelectedUserId("");
                  setSelectedRoleId("");
                }}
              >
                İptal
              </button>

              <button className="admin-primary-btn" onClick={assignRole}>
                Kaydet
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default UserRolesPage;