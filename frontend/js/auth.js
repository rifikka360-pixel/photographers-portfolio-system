async function handleRegister (e) {
  e.preventDefault()
  hideAlert('form-alert')

  const form = e.target
  const data = {
    full_name: form.full_name.value.trim(),
    email: form.email.value.trim().toLowerCase(),
    password: form.password.value,
    district: form.district.value,
    role: form.role.value
  }

  if (!data.full_name || !data.email || !data.password || !data.district || !data.role) {
    showAlert('form-alert', 'Please fill in all fields')
    return
  }

  if (data.password.length < 8) {
    showAlert('form-alert', 'Password must be at least 8 characters')
    return
  }

  const btn = form.querySelector('button[type="submit"]')
  btn.disabled = true
  btn.textContent = 'Creating account...'

  try {
    await apiRequest('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(data)
    })
    showAlert('form-alert', 'Account created! Redirecting to login...', 'success')
    setTimeout(() => { window.location.href = 'login.html' }, 1500)
  } catch (err) {
    showAlert('form-alert', err.message)
    btn.disabled = false
    btn.textContent = 'Create Account'
  }
}

let pendingReactivation = null

function showReactivationModal (result, email, password) {
  pendingReactivation = { email, password, user: result.user }

  const modal = document.getElementById('reactivation-modal')
  const message = document.getElementById('reactivation-message')
  if (!modal || !message) return

  const days = result.days_remaining ?? 0
  const deadline = result.reactivation_deadline
    ? formatDate(result.reactivation_deadline.split('T')[0])
    : ''

  message.textContent = `Your Pixora account is currently deactivated. You have ${days} day${days === 1 ? '' : 's'} left to reactivate (until ${deadline}). Would you like to restore your account?`

  modal.classList.remove('hidden')
}

function hideReactivationModal () {
  document.getElementById('reactivation-modal')?.classList.add('hidden')
  pendingReactivation = null
}

async function confirmReactivation () {
  if (!pendingReactivation) return

  const btn = document.getElementById('reactivation-confirm-btn')
  if (btn) {
    btn.disabled = true
    btn.textContent = 'Reactivating...'
  }

  try {
    const result = await apiRequest('/api/auth/reactivate', {
      method: 'POST',
      body: JSON.stringify({
        email: pendingReactivation.email,
        password: pendingReactivation.password
      })
    })

    setAuth(result.token, result.user)
    hideReactivationModal()

    const params = new URLSearchParams(window.location.search)
    const redirect = params.get('redirect')
    window.location.href = redirect || getPostLoginUrl(result.user.role)
  } catch (err) {
    showAlert('form-alert', err.message)
    if (btn) {
      btn.disabled = false
      btn.textContent = 'Yes, reactivate my account'
    }
  }
}

function initReactivationModal () {
  document.getElementById('reactivation-confirm-btn')?.addEventListener('click', confirmReactivation)
  document.getElementById('reactivation-cancel-btn')?.addEventListener('click', () => {
    hideReactivationModal()
    showAlert('form-alert', 'Sign in cancelled. Your account remains deactivated.', 'info')
  })
  document.getElementById('reactivation-modal')?.addEventListener('click', (e) => {
    if (e.target.id === 'reactivation-modal') hideReactivationModal()
  })
}

async function handleLogin (e) {
  e.preventDefault()
  hideAlert('form-alert')
  hideReactivationModal()

  const form = e.target
  const email = form.email.value.trim().toLowerCase()
  const password = form.password.value

  if (!email || !password) {
    showAlert('form-alert', 'Please enter email and password')
    return
  }

  const btn = form.querySelector('button[type="submit"]')
  btn.disabled = true
  btn.textContent = 'Signing in...'

  try {
    const result = await apiRequest('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password })
    })

    if (result.requires_reactivation) {
      showReactivationModal(result, email, password)
      btn.disabled = false
      btn.textContent = 'Sign In'
      return
    }

    setAuth(result.token, result.user)

    const params = new URLSearchParams(window.location.search)
    const redirect = params.get('redirect')

    if (redirect) {
      window.location.href = redirect
    } else {
      window.location.href = getPostLoginUrl(result.user.role)
    }
  } catch (err) {
    showAlert('form-alert', err.message)
    btn.disabled = false
    btn.textContent = 'Sign In'
  }
}

async function deactivateAccount () {
  if (!confirm(
    'Deactivate your account?\n\n' +
    '• You will be signed out immediately\n' +
    '• Your profile will be hidden from Pixora\n' +
    '• You can reactivate within 30 days by logging in again\n\n' +
    'Continue?'
  )) return

  try {
    await apiRequest('/api/auth/deactivate', { method: 'POST' })
    clearAuth()
    window.location.href = 'index.html?deactivated=1'
  } catch (err) {
    throw err
  }
}

document.addEventListener('DOMContentLoaded', initReactivationModal)

async function populateDistricts (selectId) {
  const select = document.getElementById(selectId)
  if (!select) return

  try {
    const data = await apiRequest('/api/auth/districts')
    data.districts.forEach(d => {
      const opt = document.createElement('option')
      opt.value = d
      opt.textContent = d
      select.appendChild(opt)
    })
  } catch {
    const fallback = ['Colombo', 'Kandy', 'Galle', 'Jaffna', 'Matara', 'Kurunegala']
    fallback.forEach(d => {
      const opt = document.createElement('option')
      opt.value = d
      opt.textContent = d
      select.appendChild(opt)
    })
  }
}
