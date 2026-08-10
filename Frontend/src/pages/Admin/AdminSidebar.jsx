import { NavLink, useNavigate } from "react-router-dom";

function AdminSidebar() {
  const navigate = useNavigate();

  return (
    <aside className="admin-sidebar">
      <div className="admin-logo">
        <div className="admin-logo-icon">A</div>

        <div>
          <h2>Admin Panel</h2>
          <p>Yönetim Sistemi</p>
        </div>
      </div>

      <nav className="admin-menu">
        <NavLink to="/admin" end>
          🏠 Yönetim
        </NavLink>

        <NavLink to="/admin/users">
          👤 Kullanıcılar
        </NavLink>

        <NavLink to="/admin/roles">
          🛡 Roller
        </NavLink>

        <NavLink to="/admin/user-roles">
          👥 Kullanıcı Rolleri
        </NavLink>

        <NavLink to="/admin/permissions">
          🔑 Yetkiler
        </NavLink>

        <NavLink to="/admin/role-permissions">
          🛡 Rol Yetkileri
        </NavLink>

        <NavLink to="/admin/user-permissions">
          👤 Kullanıcı Yetkileri
        </NavLink>

        <NavLink to="/admin/geo-authorities">
          🗺️ Coğrafi Yetkiler
        </NavLink>

        <NavLink to="/admin/poi-management">
          📍 POI Yönetimi
        </NavLink>

        <NavLink to="/admin/routes">
          🚍 Güzergah Yönetimi
        </NavLink>
      </nav>

      <button
        className="back-map-btn"
        onClick={() => navigate("/map")}
      >
        ← Haritaya Dön
      </button>
    </aside>
  );
}

export default AdminSidebar;