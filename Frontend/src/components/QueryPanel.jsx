import { useState } from "react";
import axios from "axios";
import { API_URL } from "../config";

const authHeader = () => ({
  headers: {
    Authorization: `Bearer ${localStorage.getItem("token")}`,
  },
});

function QueryPanel({ open, onClose, onSelectResult, selectedResult }) {
  const [name, setName] = useState("");
  const [type, setType] = useState("");
  const [sortBy, setSortBy] = useState("createdDate");
  const [sortDir, setSortDir] = useState("desc");
  const [results, setResults] = useState([]);

  const searchGeometries = async () => {
    const response = await axios.get(`${API_URL}/api/Geometry/query`, {
      params: {
        name,
        type,
        sortBy,
        sortDir,
      },
      ...authHeader(),
    });

    setResults(response.data);
  };

  if (!open) return null;

  return (
    <div className="draw-popup-overlay">
      <div className="draw-popup" style={{ width: 760 }}>
        <h2>📋 Sorgulama Paneli</h2>

        <label>İsim</label>
        <input
          type="text"
          placeholder="İsme göre ara"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />

        <label>Tür</label>
        <select value={type} onChange={(e) => setType(e.target.value)}>
          <option value="">Tümü</option>
          <option value="Point">Point</option>
          <option value="LineString">Line</option>
          <option value="Polygon">Polygon</option>
        </select>

        <label>Sıralama</label>
        <div style={{ display: "flex", gap: 10 }}>
          <select value={sortBy} onChange={(e) => setSortBy(e.target.value)}>
            <option value="createdDate">Eklenme Tarihi</option>
            <option value="modifiedDate">Son Düzenleme</option>
            <option value="name">İsim</option>
          </select>

          <select value={sortDir} onChange={(e) => setSortDir(e.target.value)}>
            <option value="desc">Azalan</option>
            <option value="asc">Artan</option>
          </select>
        </div>

        <div className="popup-actions">
          <button className="save-btn" onClick={searchGeometries}>
            Ara
          </button>

          <button className="cancel-btn" onClick={onClose}>
            Kapat
          </button>
        </div>

        <div className="query-results">
          {results.map((item) => (
            <div className="query-row" key={`${item.type}-${item.id}`}>
              <div>
                <b>{item.type}</b>
                <br />
                {item.name}
              </div>

              <div>
                {item.createdDate
                  ? new Date(item.createdDate).toLocaleString("tr-TR")
                  : "-"}
              </div>

              <span
  className="detail-link"
  onClick={() => onSelectResult(item)}
>
  Daha Fazlası
</span>
            </div>
          ))}
        </div>
      </div>

      {selectedResult && (
        <div className="detail-modal-overlay">
          <div className="detail-modal">
            <h3>📄 Çizim Detayı</h3>

            <p><b>Tür:</b> {selectedResult.type}</p>
            <p><b>İsim:</b> {selectedResult.name}</p>
            <p><b>Renk:</b> {selectedResult.color}</p>
            <p><b>Not:</b> {selectedResult.note || "-"}</p>

            <p><b>Eklenme:</b></p>
            <div className="coordinate-box">
              {selectedResult.createdDate
                ? new Date(selectedResult.createdDate).toLocaleString("tr-TR")
                : "-"}
            </div>

            <p><b>Son Güncelleme:</b></p>
            <div className="coordinate-box">
              {selectedResult.modifiedDate
                ? new Date(selectedResult.modifiedDate).toLocaleString("tr-TR")
                : "-"}
            </div>

            <div className="popup-actions">
              <button
                className="cancel-btn"
                onClick={() => onSelectResult(null)}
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

export default QueryPanel;