import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";

import LoginPage from "./pages/LoginPage";
import RegisterPage from "./pages/RegisterPage";
import MapPage from "./pages/MapPage";

import GeoAuthoritiesPage from "./pages/Admin/GeoAuthoritiesPage";
import AdminLayout from "./pages/Admin/AdminLayout";
import AdminDashboard from "./pages/Admin/AdminDashboard";
import UsersPage from "./pages/Admin/UsersPage";
import RolesPage from "./pages/Admin/RolesPage";
import UserRolesPage from "./pages/Admin/UserRolesPage";
import PermissionsPage from "./pages/Admin/PermissionsPage";
import RolePermissionsPage from "./pages/Admin/RolePermissionsPage";
import UserPermissionsPage from "./pages/Admin/UserPermissionsPage";
import PoiManagementPage from "./pages/Admin/PoiManagementPage";
import RoutesPage from "./pages/Admin/RoutesPage";

import "./App.css";

function App() {
  const token = localStorage.getItem("token");

  return (
    <BrowserRouter>
      <Routes>
        <Route
          path="/"
          element={
            <Navigate
              to={token ? "/map" : "/login"}
            />
          }
        />

        <Route
          path="/login"
          element={<LoginPage />}
        />

        <Route
          path="/register"
          element={<RegisterPage />}
        />

        <Route
          path="/map"
          element={
            token
              ? <MapPage />
              : <Navigate to="/login" />
          }
        />

        <Route
          path="/admin"
          element={
            token
              ? <AdminLayout />
              : <Navigate to="/login" />
          }
        >
          <Route
            index
            element={<AdminDashboard />}
          />

          <Route
            path="users"
            element={<UsersPage />}
          />

          <Route
            path="roles"
            element={<RolesPage />}
          />

          <Route
            path="user-roles"
            element={<UserRolesPage />}
          />

          <Route
            path="geo-authorities"
            element={<GeoAuthoritiesPage />}
          />

          <Route
            path="permissions"
            element={<PermissionsPage />}
          />

          <Route
            path="role-permissions"
            element={<RolePermissionsPage />}
          />

          <Route
            path="user-permissions"
            element={<UserPermissionsPage />}
          />

          <Route
            path="poi-management"
            element={<PoiManagementPage />}
          />

          <Route
            path="routes"
            element={<RoutesPage />}
          />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}

export default App;