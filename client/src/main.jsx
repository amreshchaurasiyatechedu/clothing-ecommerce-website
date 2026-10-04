import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import './storefront.css'
import App from './App.jsx'

const githubPagesRoute = window.sessionStorage.getItem('github-pages-route')
if (githubPagesRoute) {
  window.sessionStorage.removeItem('github-pages-route')
  const basePath = import.meta.env.BASE_URL.replace(/\/$/, '')
  window.history.replaceState(null, '', `${basePath}${githubPagesRoute}`)
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
