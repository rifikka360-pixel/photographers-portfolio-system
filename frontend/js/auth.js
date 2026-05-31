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

async function handleLogin (e) {
  e.preventDefault()
  hideAlert('form-alert')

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

    setAuth(result.token, result.user)

    const params = new URLSearchParams(window.location.search)
    const redirect = params.get('redirect')

    if (redirect) {
      window.location.href = redirect
    } else if (result.user.role === 'photographer') {
      window.location.href = 'photographer-dashboard.html'
    } else {
      window.location.href = 'customer-dashboard.html'
    }
  } catch (err) {
    showAlert('form-alert', err.message)
    btn.disabled = false
    btn.textContent = 'Sign In'
  }
}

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
