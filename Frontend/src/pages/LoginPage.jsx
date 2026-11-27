import { useState } from "react";
import { Link } from "react-router-dom";
import axios from "axios";
import { API_URL } from "../config";

function LoginPage() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  const handleLogin = async (e) => {
    e.preventDefault();

    setMessage("");
    setLoading(true);

    try {
      const response = await axios.post(
        `${API_URL}/api/Auth/login`,
        {
          username: username.trim(),
          password,
        }
      );

      localStorage.setItem("token", response.data.token);

      window.location.href = "/map";
    } catch (err) {
      const status = err.response?.status;
      const backendMessage = err.response?.data;

      if (status === 404) {
        setMessage(
          typeof backendMessage === "string"
            ? backendMessage
            : "Böyle bir kullanıcı bulunamadı."
        );
        return;
      }

      if (status === 403) {
        setMessage(
          typeof backendMessage === "string"
            ? backendMessage
            : "Şu an sisteme erişim yetkiniz bulunmuyor."
        );
        return;
      }

      if (status === 400) {
        setMessage(
          typeof backendMessage === "string"
            ? backendMessage
            : "Kullanıcı adı veya şifre hatalı."
        );
        return;
      }

      setMessage("Sunucuya ulaşılamadı.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-card">
        <h1>Giriş Yap</h1>

        <p>Harita sistemine erişmek için giriş yapın.</p>

        <form onSubmit={handleLogin}>
          <div className="input-group">
            <span>👤</span>

            <input
              type="text"
              placeholder="Kullanıcı Adı"
              value={username}
              onChange={(e) => {
                setUsername(e.target.value);
                setMessage("");
              }}
              disabled={loading}
              autoComplete="username"
              required
            />
          </div>

          <div className="input-group">
            <span>🔒</span>

            <input
              type="password"
              placeholder="Şifre"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                setMessage("");
              }}
              disabled={loading}
              autoComplete="current-password"
              required
            />
          </div>

          {message && (
            <div className="error" role="alert">
              {message}
            </div>
          )}

          <button type="submit" disabled={loading}>
            {loading ? "Giriş yapılıyor..." : "Haritaya Giriş Yap"}
          </button>
        </form>

        <div className="switch-text">
          Hesabın yok mu? <Link to="/register">Kayıt Ol</Link>
        </div>

        <div className="auth-note">
          JWT korumalı OpenLayers harita sistemi
        </div>
      </div>
    </div>
  );
}

export default LoginPage;