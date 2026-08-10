import { useEffect, useState } from "react";
import axios from "axios";

function AdminDashboard() {
  const [loading, setLoading] = useState(true);

  const [userCount, setUserCount] = useState(0);
  const [roleCount, setRoleCount] = useState(0);
  const [permissionCount, setPermissionCount] = useState(0);
  const [inventoryCount, setInventoryCount] = useState(0);

  const [activeUserCount, setActiveUserCount] = useState(0);
  const [passiveUserCount, setPassiveUserCount] = useState(0);

  const [femaleCount, setFemaleCount] = useState(0);
  const [maleCount, setMaleCount] = useState(0);
  const [unspecifiedGenderCount, setUnspecifiedGenderCount] = useState(0);

  const [pointCount, setPointCount] = useState(0);
  const [lineCount, setLineCount] = useState(0);
  const [polygonCount, setPolygonCount] = useState(0);

  const [lastUpdate, setLastUpdate] = useState("");

  useEffect(() => {
    loadDashboard();
  }, []);

  const normalizeGender = (gender) => {
    return gender
      ?.toLocaleLowerCase("tr-TR")
      .trim();
  };

  const loadDashboard = async () => {
    try {
      setLoading(true);

      const token = localStorage.getItem("token");

      const config = {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      };

      const [
        usersResponse,
        rolesResponse,
        permissionsResponse,
        inventoryResponse,
      ] = await Promise.all([
        axios.get("http://localhost:5165/api/Users", config),
        axios.get("http://localhost:5165/api/Roles", config),
        axios.get("http://localhost:5165/api/Permissions", config),
        axios.get(
          "http://localhost:5165/api/AdminDashboard/inventory-summary",
          config
        ),
      ]);

      const users = usersResponse.data || [];
      const roles = rolesResponse.data || [];
      const permissions = permissionsResponse.data || [];

      const inventory = inventoryResponse.data || {};

      const totalPointCount = inventory.pointCount || 0;
      const totalLineCount = inventory.lineCount || 0;
      const totalPolygonCount = inventory.polygonCount || 0;

      setUserCount(users.length);
      setRoleCount(roles.length);
      setPermissionCount(permissions.length);

      setPointCount(totalPointCount);
      setLineCount(totalLineCount);
      setPolygonCount(totalPolygonCount);

      setInventoryCount(
        inventory.totalCount ??
          totalPointCount +
            totalLineCount +
            totalPolygonCount
      );

      const activeUsers = users.filter(
        (user) => user.isActive === true
      );

      const passiveUsers = users.filter(
        (user) => user.isActive === false
      );

      setActiveUserCount(activeUsers.length);
      setPassiveUserCount(passiveUsers.length);

      const femaleUsers = users.filter((user) => {
        const gender = normalizeGender(user.gender);

        return (
          gender === "kadın" ||
          gender === "kadin" ||
          gender === "female"
        );
      });

      const maleUsers = users.filter((user) => {
        const gender = normalizeGender(user.gender);

        return (
          gender === "erkek" ||
          gender === "male"
        );
      });

      const unspecifiedUsers =
        users.length -
        femaleUsers.length -
        maleUsers.length;

      setFemaleCount(femaleUsers.length);
      setMaleCount(maleUsers.length);
      setUnspecifiedGenderCount(
        unspecifiedUsers > 0 ? unspecifiedUsers : 0
      );

      setLastUpdate(
        new Date().toLocaleString("tr-TR")
      );
    } catch (error) {
      console.error(
        "Dashboard verileri alınamadı:",
        error
      );
    } finally {
      setLoading(false);
    }
  };

  const calculatePercent = (value, total) => {
    if (!total || total === 0) {
      return 0;
    }

    return Math.round((value / total) * 100);
  };

  const activePercent = calculatePercent(
    activeUserCount,
    userCount
  );

  const passivePercent = calculatePercent(
    passiveUserCount,
    userCount
  );

  const femalePercent = calculatePercent(
    femaleCount,
    userCount
  );

  const malePercent = calculatePercent(
    maleCount,
    userCount
  );

  const unspecifiedPercent = calculatePercent(
    unspecifiedGenderCount,
    userCount
  );

  const pointPercent = calculatePercent(
    pointCount,
    inventoryCount
  );

  const linePercent = calculatePercent(
    lineCount,
    inventoryCount
  );

  const polygonPercent = calculatePercent(
    polygonCount,
    inventoryCount
  );

  if (loading) {
    return (
      <div className="dashboard-loading">
        Dashboard yükleniyor...
      </div>
    );
  }

  return (
    <div className="admin-dashboard">
      <div className="dashboard-header">
        <div>
          <h1>Yönetim Paneli</h1>

          <p className="admin-subtitle">
            Sistem, çalışan ve envanter bilgilerine ait genel özet.
          </p>
        </div>

        <button
          type="button"
          className="admin-primary-btn"
          onClick={loadDashboard}
        >
          ↻ Verileri Yenile
        </button>
      </div>

      <div className="admin-cards">
        <div className="admin-card">
          <div className="dashboard-card-icon">👤</div>
          <h3>Toplam Kullanıcı</h3>
          <h1>{userCount}</h1>
          <span>Sistemde kayıtlı kullanıcı</span>
        </div>

        <div className="admin-card">
          <div className="dashboard-card-icon">🛡️</div>
          <h3>Toplam Rol</h3>
          <h1>{roleCount}</h1>
          <span>Tanımlanmış sistem rolü</span>
        </div>

        <div className="admin-card">
          <div className="dashboard-card-icon">🔑</div>
          <h3>Toplam Yetki</h3>
          <h1>{permissionCount}</h1>
          <span>Tanımlanmış sistem yetkisi</span>
        </div>

        <div className="admin-card">
          <div className="dashboard-card-icon">🗺️</div>
          <h3>Toplam Envanter</h3>
          <h1>{inventoryCount}</h1>
          <span>Point, Line ve Polygon toplamı</span>
        </div>
      </div>

      <div className="dashboard-grid">
        <div className="dashboard-panel">
          <div className="dashboard-panel-header">
            <div>
              <h2>Çalışan Durumu</h2>
              <p>Aktif ve pasif kullanıcı dağılımı</p>
            </div>

            <span className="dashboard-panel-icon">📊</span>
          </div>

          <div className="dashboard-stat-row">
            <div>
              <strong>Aktif çalışan</strong>
              <span>
                {activeUserCount} kişi · %{activePercent}
              </span>
            </div>

            <div className="dashboard-progress">
              <div
                className="dashboard-progress-fill active-progress"
                style={{
                  width: `${activePercent}%`,
                }}
              />
            </div>
          </div>

          <div className="dashboard-stat-row">
            <div>
              <strong>Pasif çalışan</strong>
              <span>
                {passiveUserCount} kişi · %{passivePercent}
              </span>
            </div>

            <div className="dashboard-progress">
              <div
                className="dashboard-progress-fill passive-progress"
                style={{
                  width: `${passivePercent}%`,
                }}
              />
            </div>
          </div>
        </div>

        <div className="dashboard-panel">
          <div className="dashboard-panel-header">
            <div>
              <h2>Kadın / Erkek Dağılımı</h2>
              <p>Kullanıcı profil bilgilerine göre</p>
            </div>

            <span className="dashboard-panel-icon">👥</span>
          </div>

          <div className="dashboard-stat-row">
            <div>
              <strong>Kadın çalışan</strong>
              <span>
                {femaleCount} kişi · %{femalePercent}
              </span>
            </div>

            <div className="dashboard-progress">
              <div
                className="dashboard-progress-fill female-progress"
                style={{
                  width: `${femalePercent}%`,
                }}
              />
            </div>
          </div>

          <div className="dashboard-stat-row">
            <div>
              <strong>Erkek çalışan</strong>
              <span>
                {maleCount} kişi · %{malePercent}
              </span>
            </div>

            <div className="dashboard-progress">
              <div
                className="dashboard-progress-fill male-progress"
                style={{
                  width: `${malePercent}%`,
                }}
              />
            </div>
          </div>

          <div className="dashboard-stat-row">
            <div>
              <strong>Belirtilmemiş</strong>
              <span>
                {unspecifiedGenderCount} kişi · %{unspecifiedPercent}
              </span>
            </div>

            <div className="dashboard-progress">
              <div
                className="dashboard-progress-fill unspecified-progress"
                style={{
                  width: `${unspecifiedPercent}%`,
                }}
              />
            </div>
          </div>
        </div>

        <div className="dashboard-panel">
          <div className="dashboard-panel-header">
            <div>
              <h2>Envanter Dağılımı</h2>
              <p>Geometri türlerine göre kayıtlar</p>
            </div>

            <span className="dashboard-panel-icon">📍</span>
          </div>

          <div className="dashboard-stat-row">
            <div>
              <strong>Point</strong>
              <span>
                {pointCount} kayıt · %{pointPercent}
              </span>
            </div>

            <div className="dashboard-progress">
              <div
                className="dashboard-progress-fill point-progress"
                style={{
                  width: `${pointPercent}%`,
                }}
              />
            </div>
          </div>

          <div className="dashboard-stat-row">
            <div>
              <strong>Line</strong>
              <span>
                {lineCount} kayıt · %{linePercent}
              </span>
            </div>

            <div className="dashboard-progress">
              <div
                className="dashboard-progress-fill line-progress"
                style={{
                  width: `${linePercent}%`,
                }}
              />
            </div>
          </div>

          <div className="dashboard-stat-row">
            <div>
              <strong>Polygon</strong>
              <span>
                {polygonCount} kayıt · %{polygonPercent}
              </span>
            </div>

            <div className="dashboard-progress">
              <div
                className="dashboard-progress-fill polygon-progress"
                style={{
                  width: `${polygonPercent}%`,
                }}
              />
            </div>
          </div>
        </div>

        <div className="dashboard-panel company-panel">
          <div className="dashboard-panel-header">
            <div>
              <h2>Şirket Bilgileri</h2>
              <p>Kurumsal sistem özeti</p>
            </div>

            <span className="dashboard-panel-icon">🏢</span>
          </div>

          <div className="company-info-list">
            <div className="company-info-item">
              <span>Şirket adı</span>
              <strong>Map Teknoloji A.Ş.</strong>
            </div>

            <div className="company-info-item">
              <span>Sektör</span>
              <strong>Coğrafi Bilgi Sistemleri</strong>
            </div>

            <div className="company-info-item">
              <span>Merkez</span>
              <strong>Türkiye</strong>
            </div>

            <div className="company-info-item">
              <span>Toplam çalışan</span>
              <strong>{userCount}</strong>
            </div>

            <div className="company-info-item">
              <span>Aktif çalışan</span>
              <strong>{activeUserCount}</strong>
            </div>

            <div className="company-info-item">
              <span>Toplam envanter</span>
              <strong>{inventoryCount}</strong>
            </div>
          </div>
        </div>
      </div>

      <div className="dashboard-footer-info">
        Son güncelleme: {lastUpdate}
      </div>
    </div>
  );
}

export default AdminDashboard;