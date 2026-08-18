let portfolioImages = []
let lightboxIndex = 0
let photographerPackages = []
let photographerId = null

async function loadPhotographerProfile () {
  const params = new URLSearchParams(window.location.search)
  const id = params.get('id')
  if (!id) {
    window.location.href = 'index.html'
    return
  }

  photographerId = id
  const loading = document.getElementById('profile-loading')
  const content = document.getElementById('profile-content')

  try {
    const [profile, packages, portfolio, filterOpts] = await Promise.all([
      apiRequest(`/api/photographers/${id}`),
      apiRequest(`/api/photographers/${id}/packages`),
      apiRequest(`/api/photographers/${id}/portfolio`),
      apiRequest('/api/photographers/filters').catch(() => ({ features: [] }))
    ])

    loading?.classList.add('hidden')
    content?.classList.remove('hidden')

    const p = profile.photographer
    document.title = `${p.full_name} — Pixora`
    document.getElementById('profile-name').textContent = p.full_name
    document.getElementById('profile-district').textContent = p.district
    document.getElementById('profile-bio').textContent = p.bio || 'No bio provided yet.'
    document.getElementById('profile-rating').innerHTML = renderStarsHtml(p.average_rating)

    renderHeroAvatar(p.profile_image_url, p.full_name)
    renderProfilePhoto(p.profile_image_url)
    renderProfileFeatures(p.features || [], filterOpts.features || [], p)

    photographerPackages = packages.packages || []
    portfolioImages = portfolio.images || []

    renderPortfolio(portfolioImages)
    renderPackages(photographerPackages)
    setupTabs()
    setupLightbox()
    setupBookingForm(id, photographerPackages)
  } catch (err) {
    loading?.classList.add('hidden')
    showAlert('profile-alert', err.message)
  }
}

function renderStarsHtml (rating) {
  const full = Math.round(Number(rating) || 5)
  const stars = '★'.repeat(full) + '☆'.repeat(5 - full)
  return `<span class="profile-rating-stars">${stars}</span>`
}

function renderHeroAvatar (url, name) {
  const wrap = document.getElementById('hero-avatar-wrap')
  const img = document.getElementById('hero-avatar')
  const placeholder = document.getElementById('hero-avatar-placeholder')
  if (!wrap || !img || !placeholder) return

  if (url) {
    img.src = url
    img.alt = name
    wrap.classList.remove('hidden')
    placeholder.classList.add('hidden')
  } else {
    img.src = ''
    wrap.classList.add('hidden')
    placeholder.classList.remove('hidden')
  }
}

function renderProfilePhoto (url) {
  const img = document.getElementById('profile-photo')
  const placeholder = document.getElementById('about-photo-placeholder')
  if (!img || !placeholder) return

  if (url) {
    img.src = url
    img.classList.remove('hidden')
    placeholder.classList.add('hidden')
  } else {
    img.src = ''
    img.classList.add('hidden')
    placeholder.classList.remove('hidden')
  }
}

function renderProfileFeatures (featureKeys, allFeatures, profile) {
  const wrap = document.getElementById('profile-features')
  if (!wrap) return

  const items = featureKeys.map(key => {
    const feat = allFeatures.find(f => f.key === key)
    return feat ? `<span class="home-photo-feature-tag">${feat.icon} ${feat.label}</span>` : ''
  }).filter(Boolean)

  const meta = []
  if (profile.specialty) meta.push(`Specialty: ${profile.specialty.replace('_', ' ')}`)
  if (profile.studio_type) meta.push(`Studio: ${profile.studio_type.replace('_', ' ')}`)
  if (profile.years_experience) meta.push(`${profile.years_experience} years experience`)
  if (profile.has_studio) meta.push('Dedicated studio')

  if (!items.length && !meta.length) {
    wrap.classList.add('hidden')
    return
  }

  wrap.classList.remove('hidden')
  wrap.innerHTML = `
    ${meta.length ? `<p class="text-sm text-gray-500 mb-2">${meta.join(' · ')}</p>` : ''}
    ${items.length ? `<div class="home-photo-card-features">${items.join('')}</div>` : ''}
  `
}

function parseDeliverables (description) {
  if (!description || !description.trim()) {
    return ['Professional photography coverage']
  }

  const lines = description.split(/\n+/).map(s => s.trim()).filter(Boolean)
  if (lines.length > 1) return lines

  const parts = description.split(/[,;•]+/).map(s => s.trim()).filter(Boolean)
  return parts.length ? parts : [description.trim()]
}

function renderPortfolio (images) {
  const grid = document.getElementById('portfolio-grid')
  if (!grid) return

  if (!images.length) {
    grid.innerHTML = `
      <div class="gallery-empty">
        <div class="gallery-empty-icon">📷</div>
        <p>No portfolio images yet.</p>
        <p class="text-sm mt-1 opacity-75">Check back soon for new work.</p>
      </div>
    `
    return
  }

  grid.innerHTML = images.map((img, index) => `
    <div class="masonry-item" data-index="${index}" role="button" tabindex="0" aria-label="View image ${index + 1}">
      <img src="${img.image_url}" alt="Portfolio image ${index + 1}" loading="lazy">
      <div class="masonry-item-overlay" aria-hidden="true">
        <span class="masonry-zoom-icon">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <circle cx="11" cy="11" r="7"/>
            <path d="M21 21l-4.35-4.35M11 8v6M8 11h6"/>
          </svg>
        </span>
      </div>
    </div>
  `).join('')

  grid.querySelectorAll('.masonry-item').forEach(item => {
    item.addEventListener('click', () => openLightbox(Number(item.dataset.index)))
    item.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault()
        openLightbox(Number(item.dataset.index))
      }
    })
  })
}

function renderPackages (packages) {
  const list = document.getElementById('packages-list')
  if (!list) return

  if (!packages.length) {
    list.innerHTML = `
      <div class="packages-empty">
        <div class="packages-empty-icon">💰</div>
        <p class="font-medium text-stone-600">No packages listed yet</p>
        <p class="text-sm mt-1 opacity-75">This photographer hasn't published pricing packages.</p>
      </div>
    `
    return
  }

  list.innerHTML = packages.map((pkg, idx) => {
    const items = parseDeliverables(pkg.description)
    const bullets = items.map(item => `<li>${item}</li>`).join('')
    const featured = idx === 0 ? ' pricing-card--featured' : ''
    return `
      <article class="pricing-card pricing-card--glass${featured}" data-package-id="${pkg.id}">
        ${idx === 0 ? '<span class="pricing-card-badge">Popular</span>' : ''}
        <h3 class="pricing-card-name">${pkg.package_name}</h3>
        <ul class="pricing-card-list">${bullets}</ul>
        <p class="pricing-card-price">${formatLKR(pkg.price_lkr)}</p>
        <button type="button" class="pricing-select-btn" data-package-id="${pkg.id}">
          Select Package
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M5 12h14M13 6l6 6-6 6"/></svg>
        </button>
      </article>
    `
  }).join('')

  list.querySelectorAll('.pricing-select-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      selectPackage(Number(btn.dataset.packageId))
    })
  })
}

function selectPackage (packageId) {
  const packageSelect = document.getElementById('booking-package')
  if (packageSelect) {
    packageSelect.value = String(packageId)
    packageSelect.classList.add('booking-input--highlight')
    setTimeout(() => packageSelect.classList.remove('booking-input--highlight'), 1200)
  }
  switchToTab('book')
  scrollToBookSection()
}

function scrollToBookSection () {
  const bookPanel = document.getElementById('tab-book')
  if (bookPanel) {
    setTimeout(() => {
      bookPanel.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }, 100)
  }
}

function setupTabs () {
  const tabs = document.querySelectorAll('.profile-tab-btn')

  tabs.forEach(tab => {
    tab.addEventListener('click', () => switchToTab(tab.dataset.tab))
  })
}

function switchToTab (tabName) {
  const tabs = document.querySelectorAll('.profile-tab-btn')
  const panels = document.querySelectorAll('.tab-panel')

  tabs.forEach(t => {
    const isActive = t.dataset.tab === tabName
    t.classList.toggle('active', isActive)
    t.setAttribute('aria-selected', isActive ? 'true' : 'false')
  })

  panels.forEach(p => {
    const isTarget = p.id === `tab-${tabName}`
    p.classList.toggle('hidden', !isTarget)
    p.classList.remove('tab-panel--active', 'animate-tab-enter')

    if (isTarget) {
      void p.offsetWidth
      p.classList.add('tab-panel--active', 'animate-tab-enter')
    }
  })
}

window.switchToTab = switchToTab

function setupLightbox () {
  const lightbox = document.getElementById('lightbox')
  const lightboxImg = document.getElementById('lightbox-img')
  const counter = document.getElementById('lightbox-counter')
  const closeBtn = document.getElementById('lightbox-close')
  const prevBtn = document.getElementById('lightbox-prev')
  const nextBtn = document.getElementById('lightbox-next')

  if (!lightbox || !lightboxImg) return

  function updateLightbox (animate = false) {
    const img = portfolioImages[lightboxIndex]
    if (!img) return

    if (animate) {
      lightboxImg.style.opacity = '0'
      setTimeout(() => {
        lightboxImg.src = img.image_url
        lightboxImg.style.opacity = '1'
      }, 150)
    } else {
      lightboxImg.src = img.image_url
      lightboxImg.style.opacity = '1'
    }

    counter.textContent = `${lightboxIndex + 1} / ${portfolioImages.length}`
    const showNav = portfolioImages.length > 1
    prevBtn.style.visibility = showNav ? 'visible' : 'hidden'
    nextBtn.style.visibility = showNav ? 'visible' : 'hidden'
  }

  window.openLightbox = function (index) {
    if (!portfolioImages.length) return
    lightboxIndex = index
    updateLightbox()
    lightbox.classList.remove('hidden')
    lightbox.classList.add('lightbox--visible')
    document.body.style.overflow = 'hidden'
  }

  function closeLightbox () {
    lightbox.classList.remove('lightbox--visible')
    setTimeout(() => {
      lightbox.classList.add('hidden')
      lightboxImg.src = ''
      document.body.style.overflow = ''
    }, 250)
  }

  closeBtn?.addEventListener('click', closeLightbox)
  lightbox.querySelector('.lightbox-backdrop')?.addEventListener('click', closeLightbox)

  prevBtn?.addEventListener('click', (e) => {
    e.stopPropagation()
    lightboxIndex = (lightboxIndex - 1 + portfolioImages.length) % portfolioImages.length
    updateLightbox(true)
  })

  nextBtn?.addEventListener('click', (e) => {
    e.stopPropagation()
    lightboxIndex = (lightboxIndex + 1) % portfolioImages.length
    updateLightbox(true)
  })

  document.addEventListener('keydown', (e) => {
    if (lightbox.classList.contains('hidden')) return
    if (e.key === 'Escape') closeLightbox()
    if (e.key === 'ArrowLeft') prevBtn?.click()
    if (e.key === 'ArrowRight') nextBtn?.click()
  })
}

function isValidBookingDate (dateStr) {
  if (!dateStr) return false
  const selected = new Date(dateStr + 'T00:00:00')
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  return selected >= today
}

function validateBookingDate () {
  const dateInput = document.getElementById('booking-date')
  const errorEl = document.getElementById('booking-date-error')
  if (!dateInput || !errorEl) return true

  const valid = isValidBookingDate(dateInput.value)
  errorEl.classList.toggle('hidden', valid)
  dateInput.classList.toggle('booking-input--error', !valid)
  return valid
}

function setupBookingForm (id, packages) {
  const bookBtn = document.getElementById('book-btn')
  const form = document.getElementById('booking-form')
  const packageSelect = document.getElementById('booking-package')
  const dateInput = document.getElementById('booking-date')

  if (!form || !packageSelect || !dateInput) return

  packageSelect.innerHTML = packages.length
    ? '<option value="">Choose a package…</option>' + packages.map(p =>
      `<option value="${p.id}">${p.package_name} — ${formatLKR(p.price_lkr)}</option>`
    ).join('')
    : '<option value="">No packages available</option>'

  dateInput.min = getMinDate()
  dateInput.value = getMinDate()

  dateInput.addEventListener('change', validateBookingDate)
  dateInput.addEventListener('input', validateBookingDate)

  bookBtn?.addEventListener('click', () => {
    switchToTab('book')
    scrollToBookSection()
  })

  form.addEventListener('submit', async (e) => {
    e.preventDefault()
    hideAlert('booking-alert')

    if (!isLoggedIn()) {
      window.location.href = 'login.html?redirect=' + encodeURIComponent(window.location.href)
      return
    }

    const user = getUser()
    if (user.role !== 'customer') {
      showAlert('booking-alert', 'Only customers can book services. Please register as a customer.', 'info')
      return
    }

    if (!packages.length) {
      showAlert('booking-alert', 'This photographer has no packages available yet.', 'info')
      return
    }

    if (!validateBookingDate()) {
      showAlert('booking-alert', 'Please select today or a future date.', 'error')
      return
    }

    if (!packageSelect.value) {
      showAlert('booking-alert', 'Please select a package.', 'error')
      return
    }

    const btn = form.querySelector('button[type="submit"]')
    btn.disabled = true
    const originalText = btn.innerHTML
    btn.innerHTML = 'Submitting…'

    try {
      await apiRequest('/api/bookings', {
        method: 'POST',
        body: JSON.stringify({
          photographer_id: id,
          package_id: parseInt(packageSelect.value, 10),
          event_date: dateInput.value
        })
      })

      form.reset()
      dateInput.min = getMinDate()
      dateInput.value = getMinDate()
      document.getElementById('booking-notes').value = ''
      showAlert('profile-alert', 'Booking request submitted! The photographer will review it soon.', 'success')
      switchToTab('gallery')
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } catch (err) {
      showAlert('booking-alert', err.message)
    } finally {
      btn.disabled = false
      btn.innerHTML = originalText
    }
  })
}

document.addEventListener('DOMContentLoaded', () => {
  if (document.getElementById('profile-content')) {
    loadPhotographerProfile()
  }
})
