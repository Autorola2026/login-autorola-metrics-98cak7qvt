import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { Toaster } from '@/components/ui/toaster'
import { Toaster as Sonner } from '@/components/ui/sonner'
import { TooltipProvider } from '@/components/ui/tooltip'
import { AuthProvider } from '@/contexts/AuthContext'
import Index from './pages/Index'
import Dashboard from './pages/Dashboard'
import Posts from './pages/Posts'
import Relatorios from './pages/Relatorios'
import Competidores from './pages/Competidores'
import Configuracoes from './pages/Configuracoes'
import NotFound from './pages/NotFound'
import Layout from './components/Layout'
import ProtectedRoute from './components/ProtectedRoute'

const App = () => (
  <BrowserRouter>
    <AuthProvider>
      <TooltipProvider>
        <Toaster />
        <Sonner />
        <Routes>
          {/* Rota pública de Login: "/" split-screen */}
          <Route path="/" element={<Index />} />

          {/* Rotas protegidas dentro do Layout da Autorola com Sidebar */}
          <Route element={<ProtectedRoute />}>
            <Route element={<Layout />}>
              <Route path="/dashboard" element={<Dashboard />} />
              <Route path="/posts" element={<Posts />} />
              {/* Links antigos de /metricas continuam funcionando */}
              <Route path="/metricas" element={<Navigate to="/posts" replace />} />
              <Route path="/relatorios" element={<Relatorios />} />
              <Route path="/competidores" element={<Competidores />} />
              <Route path="/configuracoes" element={<Configuracoes />} />
            </Route>
          </Route>

          <Route path="*" element={<NotFound />} />
        </Routes>
      </TooltipProvider>
    </AuthProvider>
  </BrowserRouter>
)

export default App
