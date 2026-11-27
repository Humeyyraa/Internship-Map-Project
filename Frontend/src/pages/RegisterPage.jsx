import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import axios from "axios";
import { API_URL } from "../config";

function RegisterPage() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");

  const navigate = useNavigate();

  const handleRegister = async (e) => {
    e.preventDefault();

    try {
      await axios.post(`${API_URL}/api/Auth/register`, {
        username,
        password,
      });

      setMessage("Kayıt başarılı. Giriş sayfasına yönlendiriliyorsunuz...");

      setTimeout(() => {
        navigate("/login");
      }, 1200);
    } catch {
      setMessage("Bu kullanıcı adı zaten kayıtlı olabilir.");
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-card">
        <h1>Kayıt Ol</h1>
        <p>Yeni hesap oluşturun ve harita sistemine başlayın.</p>

        <form onSubmit={handleRegister}>
          <div className="input-group">
            <span>👤</span>
            <input
              type="text"
              placeholder="Kullanıcı Adı"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required
            />
          </div>

          <div className="input-group">
            <span>🔒</span>
            <input
              type="password"
              placeholder="Şifre"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>

          {message && <div className="error">{message}</div>}

          <button type="submit">Kayıt Ol</button>
        </form>

        <div className="switch-text">
          Zaten hesabın var mı? <Link to="/login">Giriş Yap</Link>
        </div>

        <div className="auth-note">
          PostgreSQL veritabanına güvenli kayıt
        </div>
      </div>
    </div>
  );
}

export default RegisterPage;