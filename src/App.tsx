import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom"
import Login from "./pages/Login"
import Register from "./pages/Register" // <-- Importação da nova página adicionada
import ResetPassword from "./pages/ResetPassword"
import Pdv from "./pages/Pdv"
import Dashboard from "./pages/Dashboard"
import Customers from "./pages/Customers"
import Settings from "./pages/Settings"

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        {/* Redireciona a raiz para o login */}
        <Route path="/" element={<Navigate to="/login" replace />} />
        
        {/* Rotas Principais */}
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} /> {/* <-- Nova Rota VIP (Link direto) */}
        <Route path="/reset-password" element={<ResetPassword />} />
        <Route path="/pdv" element={<Pdv />} />
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/customers" element={<Customers />} />
        <Route path="/settings" element={<Settings />} />
        
        {/* Rota de fallback para 404 - opcional */}
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    </BrowserRouter>
  )
}