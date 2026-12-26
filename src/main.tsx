import React, { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { createBrowserRouter, RouterProvider, Navigate } from 'react-router-dom'
import './index.css'
import Home from './pages/Home'
import Setup from './pages/Setup'
import Game from './pages/Game'
import Shop from './pages/Shop'
import Ranking from './pages/Ranking'
import Login from './pages/Login'
import TeacherDashboard from './pages/TeacherDashboard'
import Hub from './pages/Hub'
import HeroSelect from './pages/HeroSelect'
import CharacterCustomizer from './pages/CharacterCustomizer'
import Arena from './pages/Arena'
import Tabuada from './pages/Tabuada'
import Battle from './pages/Battle'
import Diagnostic from './pages/Diagnostic'
import ParentDashboard from './pages/ParentDashboard'
import Inventory from './pages/Inventory'
import { BatchImporter } from './pages/BatchImporter'
import { GameProvider } from './context/GameContext'
import RootLayout from './RootLayout'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { CloudSyncProvider } from './components/CloudSyncProvider'

// Initialize TanStack Query Client
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
    },
  },
})
// Dynamic Imports for Heavy 3D Experimental Routes
const Mundo3D = React.lazy(() => import('./experimental/Mundo3D'));
const MathRunner = React.lazy(() => import('./experimental/MathRunner/MathRunner'));
const NehemiahPrototype = React.lazy(() => import('./experimental/NehemiahPrototype/NehemiahPrototype'));

const router = createBrowserRouter([
  {
    path: '/',
    element: <RootLayout />,
    children: [
      { path: '/', element: <Home /> },
      { path: '/login', element: <Login /> },
      { path: '/teacher/login', element: <Navigate to="/login" replace /> },
      { path: '/hub', element: <Hub /> },
      { path: '/heroes', element: <HeroSelect /> },
      { path: '/customizar', element: <CharacterCustomizer /> },
      { path: '/arena', element: <Arena /> },
      { path: '/tabuada', element: <Tabuada /> },
      { path: '/setup', element: <Setup /> },
      { path: '/diagnostic', element: <Diagnostic /> },
      { path: '/game', element: <Game /> },
      { path: '/shop', element: <Shop /> },
      { path: '/ranking', element: <Ranking /> },
      { path: '/teacher', element: <TeacherDashboard /> },
      { path: '/dashboard', element: <TeacherDashboard /> },
      { path: '/parent', element: <ParentDashboard /> },
      { path: '/inventory', element: <Inventory /> },
      { path: '/admin/import', element: <BatchImporter /> },
      { path: '/battle', element: <Battle /> }
    ]
  },
  { 
    path: '/experimental/3d', 
    element: (
      <React.Suspense fallback={<div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100vh', background: '#1a1a2e', color: 'white' }}><h2>Carregando Mundo 3D...</h2></div>}>
        <Mundo3D />
      </React.Suspense>
    ) 
  },
  { 
    path: '/experimental/runner', 
    element: (
      <React.Suspense fallback={<div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100vh', background: '#1a1a2e', color: 'white' }}><h2>Carregando MathRunner...</h2></div>}>
        <MathRunner />
      </React.Suspense>
    ) 
  },
  {
    path: '/prototipo-neemias',
    element: (
      <React.Suspense fallback={<div style={{ display: 'grid', placeItems: 'center', minHeight: '100vh', background: '#f3d89d', color: '#17345b' }}><h2>Preparando a jornada...</h2></div>}>
        <NehemiahPrototype />
      </React.Suspense>
    )
  }
])

import { ErrorBoundary } from './components/ErrorBoundary'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <GameProvider>
          <CloudSyncProvider />
          <RouterProvider router={router} />
        </GameProvider>
      </QueryClientProvider>
    </ErrorBoundary>
  </StrictMode>,
)
