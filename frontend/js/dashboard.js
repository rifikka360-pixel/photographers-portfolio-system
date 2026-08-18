async function loadCustomerBookings () {
  const loading = document.getElementById('bookings-loading')
  const empty = document.getElementById('bookings-empty')

  try {
    const data = await apiRequest('/api/customer/bookings')
    customerBookingsState = data.bookings || []
    loading?.classList.add('hidden')

    updateCustomerMetrics(customerBookingsState)
    renderCustomerBookings()

    if (!customerBookingsState.length) {
      empty?.classList.remove('hidden')
    }
  } catch (err) {
    loading?.classList.add('hidden')
    showAlert('dashboard-alert', err.message)
  }
}

let customerBookingsState = []
let customerActiveStatusFilter = 'All'
let customerSearchQuery = ''

function getTimeOfDayGreeting () {
  const hour = new Date().getHours()
  if (hour < 12) return 'Good morning'
  if (hour < 17) return 'Good afternoon'
  return 'Good evening'
}

function updateCustomerGreeting () {
  const el = document.getElementById('customer-greeting')
  if (!el) return
  const user = getUser()
  const name = user?.full_name?.split(' ')[0] || 'there'
  el.textContent = `${getTimeOfDayGreeting()}, ${name}! ✨`
}

function updateCustomerMetrics (bookings) {
  const totalEl = document.getElementById('metric-total-bookings')
  const confirmedEl = document.getElementById('metric-confirmed')
  const investedEl = document.getElementById('metric-invested')

  const confirmed = bookings.filter(b => b.status === 'Confirmed')
  const totalInvested = confirmed.reduce((sum, b) => sum + (Number(b.price_lkr) || 0), 0)

  if (totalEl) totalEl.textContent = bookings.length
  if (confirmedEl) confirmedEl.textContent = confirmed.length
  if (investedEl) investedEl.textContent = formatLKR(totalInvested)
}

function getFilteredBookings () {
  return customerBookingsState.filter(b => {
    const matchesStatus = customerActiveStatusFilter === 'All' || b.status === customerActiveStatusFilter
    const query = customerSearchQuery.toLowerCase().trim()
    const matchesSearch = !query || (b.photographer_name || '').toLowerCase().includes(query)
    return matchesStatus && matchesSearch
  })
}

function renderPhotographerAvatar (booking) {
  const url = booking.photographer_profile_image_url
  if (url) {
    return `<img src="${url}" alt="${booking.photographer_name}" class="booking-photographer-avatar">`
  }
  return `<div class="booking-photographer-avatar booking-photographer-avatar--placeholder">📸</div>`
}

function renderNextStepsBox (booking) {
  const dateStr = formatDate(booking.event_date)
  return `
    <div class="next-steps-box">
      <p class="next-steps-title">🗹 Next Steps Checklist</p>
      <ul class="next-steps-list">
        <li><span class="next-steps-check">✓</span> Confirm shoot location via phone with ${booking.photographer_name}</li>
        <li><span class="next-steps-check">✓</span> Arrange offline bank transfer or cash payment</li>
        <li><span class="next-steps-check">✓</span> Session reminder: ${dateStr}</li>
      </ul>
    </div>
  `
}

function renderBookingCard (booking) {
  const statusClass = booking.status.toLowerCase()
  return `
    <article class="booking-timeline-card" data-status="${booking.status}">
      <div class="booking-card-header">
        <div class="booking-photographer-info">
          ${renderPhotographerAvatar(booking)}
          <div>
            <h3 class="booking-photographer-name">${booking.photographer_name}</h3>
            <p class="booking-photographer-district">📍 ${booking.photographer_district || 'Sri Lanka'}</p>
          </div>
        </div>
        <span class="glass-badge glass-badge--${statusClass}">
          <span class="glass-badge-dot"></span>
          ${booking.status}
        </span>
      </div>
      <div class="booking-card-details">
        <div class="booking-detail-item">
          <span class="booking-detail-label">Package</span>
          <span class="booking-detail-value">${booking.package_name}</span>
        </div>
        <div class="booking-detail-item">
          <span class="booking-detail-label">Event Date</span>
          <span class="booking-detail-value">${formatDate(booking.event_date)}</span>
        </div>
        <div class="booking-detail-item">
          <span class="booking-detail-label">Price</span>
          <span class="booking-detail-value booking-detail-value--price">${formatLKR(booking.price_lkr)}</span>
        </div>
      </div>
      ${booking.status === 'Confirmed' ? renderNextStepsBox(booking) : ''}
    </article>
  `
}

function renderCustomerBookings () {
  const container = document.getElementById('bookings-list')
  const empty = document.getElementById('bookings-empty')
  const filterEmpty = document.getElementById('bookings-filter-empty')
  if (!container) return

  const filtered = getFilteredBookings()

  if (!customerBookingsState.length) {
    empty?.classList.remove('hidden')
    filterEmpty?.classList.add('hidden')
    container.innerHTML = ''
    return
  }

  empty?.classList.add('hidden')

  if (!filtered.length) {
    filterEmpty?.classList.remove('hidden')
    container.innerHTML = ''
    return
  }

  filterEmpty?.classList.add('hidden')
  container.innerHTML = filtered.map(renderBookingCard).join('')
}

function initCustomerFilters () {
  const searchInput = document.getElementById('booking-search')
  searchInput?.addEventListener('input', (e) => {
    customerSearchQuery = e.target.value
    renderCustomerBookings()
  })

  document.querySelectorAll('.status-filter-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.status-filter-btn').forEach(b => b.classList.remove('active'))
      btn.classList.add('active')
      customerActiveStatusFilter = btn.dataset.status
      renderCustomerBookings()
    })
  })

  document.getElementById('clear-filters-btn')?.addEventListener('click', () => {
    customerSearchQuery = ''
    customerActiveStatusFilter = 'All'
    if (searchInput) searchInput.value = ''
    document.querySelectorAll('.status-filter-btn').forEach(b => {
      b.classList.toggle('active', b.dataset.status === 'All')
    })
    renderCustomerBookings()
  })
}

function initCustomerTabs () {
  document.querySelectorAll('.customer-tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.customer-tab-btn').forEach(b => b.classList.remove('active'))
      document.querySelectorAll('.customer-tab-panel').forEach(p => p.classList.add('hidden'))
      btn.classList.add('active')
      document.getElementById(btn.dataset.tab)?.classList.remove('hidden')
    })
  })
}

async function loadCustomerProfile () {
  try {
    const data = await apiRequest('/api/auth/me')
    const user = data.user
    const form = document.getElementById('customer-profile-form')
    if (!form) return

    form.full_name.value = user.full_name || ''
    form.email.value = user.email || ''
    form.district.value = user.district || ''
  } catch (err) {
    showAlert('preferences-alert', err.message)
  }
}

async function handleCustomerProfileUpdate (e) {
  e.preventDefault()
  hideAlert('preferences-alert')

  const form = e.target
  const saveBtn = document.getElementById('customer-profile-save-btn')
  const savingEl = document.getElementById('preferences-saving')

  saveBtn.disabled = true
  savingEl?.classList.remove('hidden')

  try {
    const result = await apiRequest('/api/customer/profile', {
      method: 'PUT',
      body: JSON.stringify({
        full_name: form.full_name.value.trim(),
        district: form.district.value
      })
    })

    const profile = result.profile
    const token = getToken()
    if (token && profile) {
      setAuth(token, { ...getUser(), ...profile })
      updateCustomerGreeting()
    }

    showAlert('preferences-alert', 'Profile updated successfully!', 'success')
  } catch (err) {
    showAlert('preferences-alert', err.message)
  } finally {
    saveBtn.disabled = false
    savingEl?.classList.add('hidden')
  }
}

async function initCustomerDashboard () {
  updateCustomerGreeting()
  initCustomerTabs()
  initCustomerFilters()
  populateDistricts('customer-district')
  await Promise.all([
    loadCustomerBookings(),
    loadCustomerProfile()
  ])
}

async function loadPhotographerDashboard () {
  await Promise.all([
    loadPhotographerBookings(),
    loadPhotographerPortfolio(),
    loadPhotographerPackages(),
    loadPhotographerProfile(),
    loadPhotographerStudio()
  ])
}

async function loadPhotographerProfile () {
  try {
    const data = await apiRequest('/api/auth/me')
    const p = data.user
    const form = document.getElementById('profile-form')
    if (form) {
      form.full_name.value = p.full_name || ''
      form.bio.value = p.bio || ''
      form.district.value = p.district || ''
    }
    updateProfilePhotoPreview(p.profile_image_url)
  } catch (err) {
    showAlert('dashboard-alert', err.message)
  }
}

function updateProfilePhotoPreview (url) {
  const img = document.getElementById('profile-photo-img')
  const placeholder = document.getElementById('profile-photo-placeholder')
  const removeBtn = document.getElementById('profile-photo-remove-btn')

  if (!img || !placeholder) return

  if (url) {
    img.src = url
    img.classList.remove('hidden')
    placeholder.classList.add('hidden')
    removeBtn?.classList.remove('hidden')
  } else {
    img.src = ''
    img.classList.add('hidden')
    placeholder.classList.remove('hidden')
    removeBtn?.classList.add('hidden')
  }
}

async function handleProfilePhotoUpload () {
  hideAlert('profile-alert')

  const input = document.getElementById('profile-photo-input')
  if (!input?.files?.length) {
    showAlert('profile-alert', 'Please select a profile photo first')
    return
  }

  const formData = new FormData()
  formData.append('image', input.files[0])

  const btn = document.getElementById('profile-photo-upload-btn')
  btn.disabled = true

  try {
    const result = await apiRequest('/api/photographer/profile/photo', {
      method: 'POST',
      body: formData,
      headers: {}
    })
    input.value = ''
    updateProfilePhotoPreview(result.profile_image_url)
    showAlert('profile-alert', 'Profile photo updated!', 'success')
  } catch (err) {
    showAlert('profile-alert', err.message)
  } finally {
    btn.disabled = false
  }
}

async function handleProfilePhotoRemove () {
  if (!confirm('Remove your profile photo?')) return
  hideAlert('profile-alert')

  try {
    await apiRequest('/api/photographer/profile/photo', { method: 'DELETE' })
    updateProfilePhotoPreview('')
    document.getElementById('profile-photo-input').value = ''
    showAlert('profile-alert', 'Profile photo removed.', 'success')
  } catch (err) {
    showAlert('profile-alert', err.message)
  }
}

async function handleProfileUpdate (e) {
  e.preventDefault()
  hideAlert('profile-alert')
  const form = e.target

  try {
    await apiRequest('/api/photographer/profile', {
      method: 'PUT',
      body: JSON.stringify({
        full_name: form.full_name.value.trim(),
        bio: form.bio.value.trim(),
        district: form.district.value
      })
    })
    showAlert('profile-alert', 'Profile updated successfully!', 'success')
  } catch (err) {
    showAlert('profile-alert', err.message)
  }
}

let photographerFilterOptions = null
let photographerSelectedFeatures = new Set()
let photographerBlockedDates = []

async function loadFilterOptionsForDashboard () {
  if (photographerFilterOptions) return photographerFilterOptions
  photographerFilterOptions = await apiRequest('/api/photographers/filters')
  return photographerFilterOptions
}

function populateStudioSelects (options) {
  const specialtySelect = document.getElementById('studio-specialty')
  const studioTypeSelect = document.getElementById('studio-type')

  if (specialtySelect && specialtySelect.options.length <= 1) {
    options.specialties.forEach(s => {
      const opt = document.createElement('option')
      opt.value = s.key
      opt.textContent = `${s.icon} ${s.label}`
      specialtySelect.appendChild(opt)
    })
  }

  if (studioTypeSelect && studioTypeSelect.options.length <= 1) {
    options.studio_types.forEach(s => {
      const opt = document.createElement('option')
      opt.value = s.key
      opt.textContent = `${s.icon} ${s.label}`
      studioTypeSelect.appendChild(opt)
    })
  }
}

function renderPhotographerFeatureChips () {
  const container = document.getElementById('photographer-feature-chips')
  if (!container || !photographerFilterOptions) return

  container.innerHTML = ''
  photographerFilterOptions.features.forEach(item => {
    const btn = document.createElement('button')
    btn.type = 'button'
    btn.className = `filter-chip${photographerSelectedFeatures.has(item.key) ? ' filter-chip--active' : ''}`
    btn.innerHTML = `<span class="filter-chip-icon">${item.icon}</span> ${item.label}`
    btn.addEventListener('click', () => {
      if (photographerSelectedFeatures.has(item.key)) {
        photographerSelectedFeatures.delete(item.key)
      } else {
        photographerSelectedFeatures.add(item.key)
      }
      renderPhotographerFeatureChips()
    })
    container.appendChild(btn)
  })
}

function renderBlockedDatesList () {
  const list = document.getElementById('blocked-dates-list')
  if (!list) return

  if (!photographerBlockedDates.length) {
    list.innerHTML = '<p class="text-sm text-gray-400">No blocked dates yet.</p>'
    return
  }

  list.innerHTML = photographerBlockedDates.map((date, i) => `
    <span class="blocked-date-pill">
      ${formatDate(date)}
      <button type="button" data-index="${i}" aria-label="Remove blocked date">×</button>
    </span>
  `).join('')

  list.querySelectorAll('button[data-index]').forEach(btn => {
    btn.addEventListener('click', () => {
      photographerBlockedDates.splice(Number(btn.dataset.index), 1)
      renderBlockedDatesList()
    })
  })
}

async function loadPhotographerStudio () {
  const blockInput = document.getElementById('block-date-input')
  if (blockInput) blockInput.min = getMinDate()

  try {
    const options = await loadFilterOptionsForDashboard()
    populateStudioSelects(options)

    const profileData = await apiRequest('/api/auth/me')
    const profile = profileData.user

    document.getElementById('studio-specialty').value = profile.specialty || ''
    document.getElementById('studio-type').value = profile.studio_type || ''
    document.getElementById('studio-years').value = profile.years_experience || ''
    document.getElementById('studio-has-studio').checked = !!profile.has_studio

    const featuresData = await apiRequest('/api/photographer/features')
    photographerSelectedFeatures = new Set(featuresData.features || [])
    renderPhotographerFeatureChips()

    const availData = await apiRequest('/api/photographer/availability')
    photographerBlockedDates = availData.blocked_dates || []
    renderBlockedDatesList()
  } catch (err) {
    showAlert('studio-alert', err.message)
  }
}

async function handleStudioInfoUpdate (e) {
  e.preventDefault()
  hideAlert('studio-alert')

  try {
    await apiRequest('/api/photographer/profile', {
      method: 'PUT',
      body: JSON.stringify({
        specialty: document.getElementById('studio-specialty').value,
        studio_type: document.getElementById('studio-type').value,
        years_experience: parseInt(document.getElementById('studio-years').value, 10) || 0,
        has_studio: document.getElementById('studio-has-studio').checked
      })
    })
    showAlert('studio-alert', 'Studio info saved!', 'success')
  } catch (err) {
    showAlert('studio-alert', err.message)
  }
}

async function handleSaveFeatures () {
  hideAlert('studio-alert')
  try {
    await apiRequest('/api/photographer/features', {
      method: 'PUT',
      body: JSON.stringify({ features: [...photographerSelectedFeatures] })
    })
    showAlert('studio-alert', 'Features saved! Clients can now filter by your skills.', 'success')
  } catch (err) {
    showAlert('studio-alert', err.message)
  }
}

function handleAddBlockedDate () {
  const input = document.getElementById('block-date-input')
  const date = input?.value
  if (!date) {
    showAlert('studio-alert', 'Please select a date to block')
    return
  }
  if (photographerBlockedDates.includes(date)) {
    showAlert('studio-alert', 'This date is already blocked')
    return
  }
  photographerBlockedDates.push(date)
  photographerBlockedDates.sort()
  input.value = ''
  renderBlockedDatesList()
  hideAlert('studio-alert')
}

async function handleSaveAvailability () {
  hideAlert('studio-alert')
  try {
    await apiRequest('/api/photographer/availability', {
      method: 'PUT',
      body: JSON.stringify({ blocked_dates: photographerBlockedDates })
    })
    showAlert('studio-alert', 'Availability calendar saved!', 'success')
  } catch (err) {
    showAlert('studio-alert', err.message)
  }
}

async function loadPhotographerBookings () {
  const container = document.getElementById('bookings-list')
  const loading = document.getElementById('bookings-loading')

  try {
    const data = await apiRequest('/api/photographer/bookings')
    loading?.classList.add('hidden')

    const grouped = { Pending: [], Confirmed: [], Declined: [] }
    data.bookings.forEach(b => grouped[b.status]?.push(b))

    container.innerHTML = ['Pending', 'Confirmed', 'Declined'].map(status => {
      const items = grouped[status]
      if (!items.length) return ''

      return `
        <div class="mb-6">
          <h3 class="text-lg font-semibold mb-3">${status} (${items.length})</h3>
          ${items.map(b => `
            <div class="card p-4 mb-3">
              <div class="flex flex-wrap justify-between items-start gap-2">
                <div>
                  <h4 class="font-medium">${b.customer_name}</h4>
                  <p class="text-sm text-gray-500">${b.package_name} — ${formatLKR(b.price_lkr)}</p>
                  <p class="text-sm text-gray-500">📅 ${formatDate(b.event_date)}</p>
                </div>
                ${status === 'Pending' ? `
                  <div class="flex gap-2">
                    <button class="btn-success accept-btn" data-id="${b.id}">Accept</button>
                    <button class="btn-danger decline-btn" data-id="${b.id}">Decline</button>
                  </div>
                ` : `<span class="status-badge status-${status.toLowerCase()}">${status}</span>`}
              </div>
            </div>
          `).join('')}
        </div>
      `
    }).join('') || '<p class="text-gray-500 text-center py-8">No bookings yet.</p>'

    container.querySelectorAll('.accept-btn').forEach(btn => {
      btn.addEventListener('click', () => updateBookingStatus(btn.dataset.id, 'accept'))
    })
    container.querySelectorAll('.decline-btn').forEach(btn => {
      btn.addEventListener('click', () => updateBookingStatus(btn.dataset.id, 'decline'))
    })
  } catch (err) {
    loading?.classList.add('hidden')
    showAlert('dashboard-alert', err.message)
  }
}

async function updateBookingStatus (id, action) {
  try {
    await apiRequest(`/api/bookings/${id}/${action}`, { method: 'PUT' })
    loadPhotographerBookings()
  } catch (err) {
    showAlert('dashboard-alert', err.message)
  }
}

async function loadPhotographerPortfolio () {
  const grid = document.getElementById('portfolio-grid')

  try {
    const data = await apiRequest('/api/photographer/portfolio')

    if (!data.images.length) {
      grid.innerHTML = '<p class="text-gray-500 col-span-full">No images uploaded yet.</p>'
      return
    }

    grid.innerHTML = data.images.map(img => `
      <div class="relative group">
        <img src="${img.image_url}" alt="Portfolio" class="rounded-lg w-full h-40 object-cover">
        <button class="delete-image-btn absolute top-2 right-2 bg-red-500 text-white rounded-full w-7 h-7 text-sm opacity-0 group-hover:opacity-100 transition" data-id="${img.id}">×</button>
      </div>
    `).join('')

    grid.querySelectorAll('.delete-image-btn').forEach(btn => {
      btn.addEventListener('click', async () => {
        if (!confirm('Delete this image?')) return
        try {
          await apiRequest(`/api/photographer/portfolio/${btn.dataset.id}`, { method: 'DELETE' })
          loadPhotographerPortfolio()
        } catch (err) {
          showAlert('dashboard-alert', err.message)
        }
      })
    })
  } catch (err) {
    grid.innerHTML = `<p class="text-red-500">${err.message}</p>`
  }
}

async function handlePortfolioUpload (e) {
  e.preventDefault()
  hideAlert('portfolio-alert')

  const input = document.getElementById('portfolio-upload')
  if (!input.files.length) {
    showAlert('portfolio-alert', 'Please select at least one image')
    return
  }

  const formData = new FormData()
  for (const file of input.files) {
    formData.append('images', file)
  }

  const btn = e.target.querySelector('button[type="submit"]')
  btn.disabled = true

  try {
    await apiRequest('/api/photographer/portfolio/upload', {
      method: 'POST',
      body: formData,
      headers: {}
    })
    input.value = ''
    showAlert('portfolio-alert', 'Images uploaded!', 'success')
    loadPhotographerPortfolio()
  } catch (err) {
    showAlert('portfolio-alert', err.message)
  } finally {
    btn.disabled = false
  }
}

async function loadPhotographerPackages () {
  const list = document.getElementById('packages-list')

  try {
    const data = await apiRequest('/api/photographer/packages')

    if (!data.packages.length) {
      list.innerHTML = '<p class="text-gray-500">No packages yet. Add one below.</p>'
      return
    }

    list.innerHTML = data.packages.map(pkg => `
      <div class="card p-4 mb-3 flex justify-between items-start gap-3">
        <div>
          <h4 class="font-semibold">${pkg.package_name}</h4>
          <p class="text-sm text-gray-600">${pkg.description || ''}</p>
          <p class="font-bold pixora-gradient-text mt-1">${formatLKR(pkg.price_lkr)}</p>
        </div>
        <button class="btn-danger text-sm delete-pkg-btn" data-id="${pkg.id}">Delete</button>
      </div>
    `).join('')

    list.querySelectorAll('.delete-pkg-btn').forEach(btn => {
      btn.addEventListener('click', async () => {
        if (!confirm('Delete this package?')) return
        try {
          await apiRequest(`/api/photographer/packages/${btn.dataset.id}`, { method: 'DELETE' })
          loadPhotographerPackages()
        } catch (err) {
          showAlert('packages-alert', err.message)
        }
      })
    })
  } catch (err) {
    list.innerHTML = `<p class="text-red-500">${err.message}</p>`
  }
}

async function handlePackageCreate (e) {
  e.preventDefault()
  hideAlert('packages-alert')

  const form = e.target
  const price = parseFloat(form.price_lkr.value)

  if (!form.package_name.value.trim()) {
    showAlert('packages-alert', 'Package name is required')
    return
  }
  if (!price || price <= 0) {
    showAlert('packages-alert', 'Price must be greater than 0')
    return
  }

  try {
    await apiRequest('/api/photographer/packages', {
      method: 'POST',
      body: JSON.stringify({
        package_name: form.package_name.value.trim(),
        description: form.description.value.trim(),
        price_lkr: price
      })
    })
    form.reset()
    showAlert('packages-alert', 'Package created!', 'success')
    loadPhotographerPackages()
  } catch (err) {
    showAlert('packages-alert', err.message)
  }
}

function initDashboardTabs () {
  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'))
      document.querySelectorAll('.tab-panel').forEach(p => p.classList.add('hidden'))
      btn.classList.add('active')
      document.getElementById(btn.dataset.tab)?.classList.remove('hidden')
    })
  })
}

document.addEventListener('DOMContentLoaded', () => {
  if (document.getElementById('customer-bookings-page')) {
    if (requireAuth(['customer'])) {
      initCustomerDashboard()
      document.getElementById('customer-profile-form')?.addEventListener('submit', handleCustomerProfileUpdate)
      document.getElementById('deactivate-account-btn')?.addEventListener('click', handleDeactivateAccount)
    }
  }

  if (document.getElementById('photographer-dashboard-page')) {
    if (requireAuth(['photographer'])) {
      populateDistricts('profile-district')
      initDashboardTabs()
      loadPhotographerDashboard()

      document.getElementById('profile-form')?.addEventListener('submit', handleProfileUpdate)
      document.getElementById('profile-photo-upload-btn')?.addEventListener('click', handleProfilePhotoUpload)
      document.getElementById('profile-photo-remove-btn')?.addEventListener('click', handleProfilePhotoRemove)
      document.getElementById('portfolio-form')?.addEventListener('submit', handlePortfolioUpload)
      document.getElementById('package-form')?.addEventListener('submit', handlePackageCreate)
      document.getElementById('studio-info-form')?.addEventListener('submit', handleStudioInfoUpdate)
      document.getElementById('save-features-btn')?.addEventListener('click', handleSaveFeatures)
      document.getElementById('add-blocked-date-btn')?.addEventListener('click', handleAddBlockedDate)
      document.getElementById('save-availability-btn')?.addEventListener('click', handleSaveAvailability)
      document.getElementById('deactivate-account-btn')?.addEventListener('click', handleDeactivateAccount)
    }
  }
})

async function handleDeactivateAccount () {
  const alertId = document.getElementById('preferences-alert')
    ? 'preferences-alert'
    : 'profile-alert'

  try {
    await deactivateAccount()
  } catch (err) {
    if (document.getElementById('dashboard-alert')) {
      showAlert('dashboard-alert', err.message)
    } else {
      showAlert(alertId, err.message)
    }
  }
}
