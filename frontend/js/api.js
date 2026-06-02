const API_BASE = window.PIXORA_API_URL || window.location.origin

function getToken () {
  return localStorage.getItem('pixora_token')
}

function getUser () {
  const raw = localStorage.getItem('pixora_user')
  return raw ? JSON.parse(raw) : null
}

function setAuth (token, user) {
  localStorage.setItem('pixora_token', token)
  localStorage.setItem('pixora_user', JSON.stringify(user))
}

function clearAuth () {
  localStorage.removeItem('pixora_token')
  localStorage.removeItem('pixora_user')
}

function isLoggedIn () {
  return !!getToken()
}

async function apiRequest (path, options = {}) {
  const headers = { ...(options.headers || {}) }

  if (!(options.body instanceof FormData)) {
    headers['Content-Type'] = headers['Content-Type'] || 'application/json'
  }

  const token = getToken()
  if (token) {
    headers['Authorization'] = `Bearer ${token}`
  }

  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers
  })

  let data
  const contentType = response.headers.get('content-type')
  if (contentType && contentType.includes('application/json')) {
    data = await response.json()
  } else {
    data = await response.text()
  }

  if (!response.ok) {
    let message = 'Request failed'
    if (typeof data === 'object' && data !== null) {
      message = data.error || data.message || message
    } else if (typeof data === 'string') {
      if (data.includes('Method Not Allowed') || response.status === 405) {
        message = 'Server error (405). Restart the backend server and try again.'
      } else if (data.trim().startsWith('<')) {
        message = `Request failed (${response.status}). Check that the API server is running.`
      } else {
        message = data
      }
    }
    throw new Error(message)
  }

  return data
}

function formatLKR (amount) {
  if (amount == null) return 'N/A'
  return `Rs. ${Number(amount).toLocaleString('en-LK', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`
}

function formatDate (dateStr) {
  if (!dateStr) return ''
  const date = new Date(dateStr + 'T00:00:00')
  return date.toLocaleDateString('en-LK', { year: 'numeric', month: 'long', day: 'numeric' })
}

function renderStars (rating) {
  const full = Math.round(Number(rating) || 5)
  return '★'.repeat(full) + '☆'.repeat(5 - full)
}

function showAlert (containerId, message, type = 'error') {
  const el = document.getElementById(containerId)
  if (!el) return
  el.className = `alert alert-${type}`
  el.textContent = message
  el.classList.remove('hidden')
}

function hideAlert (containerId) {
  const el = document.getElementById(containerId)
  if (el) el.classList.add('hidden')
}

function getMinDate () {
  return new Date().toISOString().split('T')[0]
}

function getPostLoginUrl (role) {
  if (role === 'photographer') return 'photographer-dashboard.html'
  return 'index.html'
}

function getDashboardUrl (role) {
  if (role === 'photographer') return 'photographer-dashboard.html'
  return 'customer-dashboard.html'
}

function requireAuth (allowedRoles = []) {
  if (!isLoggedIn()) {
    window.location.href = 'login.html?redirect=' + encodeURIComponent(window.location.pathname + window.location.search)
    return false
  }
  const user = getUser()
  if (allowedRoles.length && !allowedRoles.includes(user.role)) {
    window.location.href = getDashboardUrl(user.role)
    return false
  }
  return true
}

function updateNavbar () {
  const navAuth = document.getElementById('nav-auth')
  if (!navAuth) return

  const user = getUser()
  if (user) {
    const dashUrl = getDashboardUrl(user.role)
    navAuth.innerHTML = `
      <a href="${dashUrl}" class="text-sm font-medium text-gray-700 hover:text-blue-600">Dashboard</a>
      <button id="logout-btn" class="text-sm font-medium text-gray-500 hover:text-red-500">Logout</button>
    `
    document.getElementById('logout-btn')?.addEventListener('click', () => {
      clearAuth()
      window.location.href = 'index.html'
    })
  } else {
    navAuth.innerHTML = `
      <a href="login.html" class="text-sm font-medium text-gray-700 hover:text-blue-600">Login</a>
      <a href="register.html" class="btn-primary text-sm py-2 px-4">Register</a>
    `
  }
}

document.addEventListener('DOMContentLoaded', updateNavbar)
