const PAGE_SIZE = 9

let currentPage = 1
let hasMore = false
let isLoading = false
let scrollObserver = null
let totalResults = 0
let cardIndex = 0
let filterOptions = null
let selectedFeatures = new Set()
let selectedSpecialty = ''
let selectedStudioType = ''
let selectedMinRating = ''
let searchDebounceTimer = null

function getFilterState () {
  return {
    q: document.getElementById('filter-query')?.value.trim() || '',
    district: document.getElementById('filter-district')?.value || '',
    sort: document.getElementById('filter-sort')?.value || 'high_ranking',
    availableDate: document.getElementById('filter-available-date')?.value || '',
    specialty: selectedSpecialty,
    studioType: selectedStudioType,
    hasStudio: document.getElementById('filter-has-studio')?.checked || false,
    features: [...selectedFeatures],
    priceMin: document.getElementById('filter-price-min')?.value || '',
    priceMax: document.getElementById('filter-price-max')?.value || '',
    minRating: selectedMinRating
  }
}

function buildSearchParams (page) {
  const state = getFilterState()
  const params = new URLSearchParams()

  if (state.q) params.set('q', state.q)
  if (state.district) params.set('district', state.district)
  if (state.availableDate) params.set('available_date', state.availableDate)
  if (state.specialty) params.set('specialty', state.specialty)
  if (state.studioType) params.set('studio_type', state.studioType)
  if (state.hasStudio) params.set('has_studio', 'true')
  if (state.features.length) params.set('features', state.features.join(','))
  if (state.priceMin) params.set('price_min', state.priceMin)
  if (state.priceMax) params.set('price_max', state.priceMax)
  if (state.minRating) params.set('min_rating', state.minRating)

  params.set('sort', state.sort)
  params.set('page', page)
  params.set('limit', PAGE_SIZE)

  return params
}

function countActiveFilters () {
  const state = getFilterState()
  let count = 0
  if (state.q) count++
  if (state.district) count++
  if (state.availableDate) count++
  if (state.specialty) count++
  if (state.studioType) count++
  if (state.hasStudio) count++
  count += state.features.length
  if (state.priceMin || state.priceMax) count++
  if (state.minRating) count++
  return count
}

function updateActiveFilterUI () {
  const count = countActiveFilters()
  const badge = document.getElementById('active-filter-count')
  const bar = document.getElementById('active-filters-bar')

  badge?.classList.toggle('hidden', count === 0)
  if (badge) badge.textContent = count

  if (!bar) return

  if (count === 0) {
    bar.classList.add('hidden')
    bar.innerHTML = ''
    return
  }

  bar.classList.remove('hidden')
  const state = getFilterState()
  const pills = []

  if (state.q) {
    pills.push({ label: `"${state.q}"`, clear: () => { document.getElementById('filter-query').value = '' } })
  }
  if (state.district) {
    pills.push({ label: state.district, clear: () => { document.getElementById('filter-district').value = '' } })
  }
  if (state.availableDate) {
    pills.push({
      label: `Available ${formatDate(state.availableDate)}`,
      clear: () => { document.getElementById('filter-available-date').value = '' }
    })
  }
  if (state.specialty) {
    const spec = filterOptions?.specialties?.find(s => s.key === state.specialty)
    pills.push({
      label: spec ? `${spec.icon} ${spec.label}` : state.specialty,
      clear: () => { selectedSpecialty = ''; renderSpecialtyChips() }
    })
  }
  if (state.studioType) {
    const studio = filterOptions?.studio_types?.find(s => s.key === state.studioType)
    pills.push({
      label: studio ? `${studio.icon} ${studio.label}` : state.studioType,
      clear: () => { selectedStudioType = ''; renderStudioChips() }
    })
  }
  if (state.hasStudio) {
    pills.push({
      label: 'Has Studio',
      clear: () => { document.getElementById('filter-has-studio').checked = false }
    })
  }
  state.features.forEach(key => {
    const feat = filterOptions?.features?.find(f => f.key === key)
    pills.push({
      label: feat ? `${feat.icon} ${feat.label}` : key,
      clear: () => { selectedFeatures.delete(key); syncFeatureChips() }
    })
  })
  if (state.priceMin || state.priceMax) {
    const min = state.priceMin ? formatLKR(state.priceMin) : 'Any'
    const max = state.priceMax ? formatLKR(state.priceMax) : 'Any'
    pills.push({
      label: `${min} – ${max}`,
      clear: () => {
        document.getElementById('filter-price-min').value = ''
        document.getElementById('filter-price-max').value = ''
      }
    })
  }
  if (state.minRating) {
    pills.push({
      label: `${state.minRating}+ ★`,
      clear: () => { selectedMinRating = ''; syncRatingChips() }
    })
  }

  bar.innerHTML = pills.map((pill, i) => `
    <button type="button" class="active-filter-pill" data-pill-index="${i}">
      ${pill.label}
      <span class="active-filter-pill-x">×</span>
    </button>
  `).join('')

  bar.querySelectorAll('.active-filter-pill').forEach((btn, i) => {
    btn.addEventListener('click', () => {
      pills[i].clear()
      updateActiveFilterUI()
      searchPhotographers()
    })
  })
}

async function fetchPhotographers (page, append = false) {
  if (isLoading) return

  const grid = document.getElementById('photographers-grid')
  const loading = document.getElementById('search-loading')
  const loadMore = document.getElementById('search-load-more')
  const empty = document.getElementById('search-empty')
  const endMsg = document.getElementById('search-end')

  if (!grid) return

  isLoading = true
  updateActiveFilterUI()

  if (append) {
    loadMore?.classList.remove('hidden')
  } else {
    grid.classList.add('home-grid--fading')
    grid.innerHTML = ''
    cardIndex = 0
    loading?.classList.remove('hidden')
    empty?.classList.add('hidden')
    endMsg?.classList.add('hidden')
    document.getElementById('results-count').textContent = ''
  }

  const district = document.getElementById('filter-district')?.value || ''

  try {
    const params = buildSearchParams(page)
    const data = await apiRequest(`/api/photographers/search?${params}`)

    loading?.classList.add('hidden')
    loadMore?.classList.add('hidden')

    totalResults = data.total || 0
    updateResultsCount()
    updateQuickBadges(district)

    const activePhotographers = data.photographers.filter(
      p => p.is_active !== false
    )

    if (!append && !activePhotographers.length) {
      showEmptyState()
      hasMore = false
      grid.classList.remove('home-grid--fading')
      return
    }

    if (!append) {
      grid.classList.remove('home-grid--fading')
      grid.classList.add('animate-grid-fade-in')
      setTimeout(() => grid.classList.remove('animate-grid-fade-in'), 500)
    }

    activePhotographers.forEach(p => {
      grid.appendChild(createPhotographerCard(p, cardIndex))
      cardIndex++
    })

    hasMore = data.has_more && activePhotographers.length > 0
    currentPage = page

    if (!hasMore && activePhotographers.length > 0) {
      endMsg?.classList.remove('hidden')
    } else {
      endMsg?.classList.add('hidden')
    }
  } catch (err) {
    loading?.classList.add('hidden')
    loadMore?.classList.add('hidden')
    grid.classList.remove('home-grid--fading')

    if (!append) {
      empty?.classList.remove('hidden')
      const msg = document.getElementById('search-empty-message')
      if (msg) msg.textContent = `Error loading photographers: ${err.message}`
    }
  } finally {
    isLoading = false
  }
}

function showEmptyState () {
  const empty = document.getElementById('search-empty')
  const msg = document.getElementById('search-empty-message')
  empty?.classList.remove('hidden')

  if (msg) {
    const count = countActiveFilters()
    msg.textContent = count > 0
      ? 'No photographers match your filters. Try removing a filter or broadening your search.'
      : 'No photographers found yet. Check back soon or reset your filters.'
  }
}

function updateResultsCount () {
  const el = document.getElementById('results-count')
  if (!el) return

  if (totalResults === 0) {
    el.textContent = ''
    return
  }

  const state = getFilterState()
  let text = `${totalResults} photographer${totalResults !== 1 ? 's' : ''}`

  if (state.availableDate) {
    text += ` available on ${formatDate(state.availableDate)}`
  } else if (state.district) {
    text += ` in ${state.district}`
  } else {
    text += ' found'
  }

  el.textContent = text
}

function updateQuickBadges (activeDistrict) {
  document.querySelectorAll('.home-badge[data-district]').forEach(btn => {
    const district = btn.dataset.district
    const isActive = district === activeDistrict || (!district && !activeDistrict && !btn.classList.contains('home-badge--all'))
    if (btn.dataset.district !== undefined) {
      btn.classList.toggle('home-badge--active', isActive && !selectedFeatures.size && !selectedSpecialty)
    }
  })

  document.querySelectorAll('.home-badge[data-feature]').forEach(btn => {
    btn.classList.toggle('home-badge--active', selectedFeatures.has(btn.dataset.feature))
  })

  document.querySelectorAll('.home-badge[data-specialty]').forEach(btn => {
    btn.classList.toggle('home-badge--active', selectedSpecialty === btn.dataset.specialty)
  })
}

function searchPhotographers () {
  currentPage = 1
  hasMore = false
  fetchPhotographers(1, false)
}

function debouncedSearch () {
  clearTimeout(searchDebounceTimer)
  searchDebounceTimer = setTimeout(searchPhotographers, 400)
}

function loadMorePhotographers () {
  if (!hasMore || isLoading) return
  fetchPhotographers(currentPage + 1, true)
}

function resetFilters () {
  document.getElementById('filter-query').value = ''
  document.getElementById('filter-district').value = ''
  document.getElementById('filter-sort').value = 'high_ranking'
  document.getElementById('filter-available-date').value = ''
  document.getElementById('filter-has-studio').checked = false
  document.getElementById('filter-price-min').value = ''
  document.getElementById('filter-price-max').value = ''

  selectedFeatures.clear()
  selectedSpecialty = ''
  selectedStudioType = ''
  selectedMinRating = ''

  syncAllChips()
  searchPhotographers()
}

function selectDistrict (district) {
  document.getElementById('filter-district').value = district
  searchPhotographers()
}

function toggleFeature (key) {
  if (selectedFeatures.has(key)) {
    selectedFeatures.delete(key)
  } else {
    selectedFeatures.add(key)
  }
  syncFeatureChips()
  searchPhotographers()
}

function createFilterChip (item, isActive, onClick) {
  const btn = document.createElement('button')
  btn.type = 'button'
  btn.className = `filter-chip${isActive ? ' filter-chip--active' : ''}`
  btn.dataset.key = item.key
  btn.innerHTML = `<span class="filter-chip-icon">${item.icon || ''}</span> ${item.label}`
  btn.addEventListener('click', onClick)
  return btn
}

function renderSpecialtyChips () {
  const container = document.getElementById('filter-specialty-chips')
  if (!container || !filterOptions) return
  container.innerHTML = ''
  filterOptions.specialties.forEach(item => {
    container.appendChild(createFilterChip(item, selectedSpecialty === item.key, () => {
      selectedSpecialty = selectedSpecialty === item.key ? '' : item.key
      renderSpecialtyChips()
      searchPhotographers()
    }))
  })
}

function renderStudioChips () {
  const container = document.getElementById('filter-studio-chips')
  if (!container || !filterOptions) return
  container.innerHTML = ''
  filterOptions.studio_types.forEach(item => {
    container.appendChild(createFilterChip(item, selectedStudioType === item.key, () => {
      selectedStudioType = selectedStudioType === item.key ? '' : item.key
      renderStudioChips()
      searchPhotographers()
    }))
  })
}

function renderFeatureChips (category, containerId) {
  const container = document.getElementById(containerId)
  if (!container || !filterOptions) return
  container.innerHTML = ''
  filterOptions.features
    .filter(f => f.category === category)
    .forEach(item => {
      container.appendChild(createFilterChip(item, selectedFeatures.has(item.key), () => {
        toggleFeature(item.key)
      }))
    })
}

function syncFeatureChips () {
  renderFeatureChips('equipment', 'filter-equipment-chips')
  renderFeatureChips('service', 'filter-service-chips')
  updateQuickBadges(document.getElementById('filter-district')?.value || '')
}

function syncRatingChips () {
  document.querySelectorAll('#filter-rating-chips .filter-chip').forEach(btn => {
    const rating = btn.dataset.rating
    const isActive = rating === selectedMinRating || (!rating && !selectedMinRating)
    btn.classList.toggle('filter-chip--active', isActive)
  })
}

function syncAllChips () {
  renderSpecialtyChips()
  renderStudioChips()
  syncFeatureChips()
  syncRatingChips()
}

function getFeatureLabel (key) {
  const feat = filterOptions?.features?.find(f => f.key === key)
  return feat ? `${feat.icon} ${feat.label}` : key
}

function createPhotographerCard (p, index) {
  const card = document.createElement('a')
  card.href = `photographer-profile.html?id=${p.id}`
  card.className = 'home-photo-card opacity-0 animate-card-fade-in'
  card.style.animationDelay = `${Math.min(index * 0.07, 0.5)}s`

  const imgSrc = p.thumbnail_url || 'assets/pixora-logo.jpeg'
  const rating = Number(p.average_rating) || 5
  const bookings = p.confirmed_bookings_count || 0
  const priceText = p.starting_from_lkr
    ? `From ${formatLKR(p.starting_from_lkr)}`
    : 'Contact for pricing'

  const features = (p.features || []).slice(0, 3)
  const featureBadges = features.map(key => {
    const label = getFeatureLabel(key)
    return `<span class="home-photo-feature-tag">${label}</span>`
  }).join('')

  const specialtyBadge = p.specialty
    ? `<span class="home-photo-specialty-tag">${p.specialty.replace('_', ' ')}</span>`
    : ''

  card.innerHTML = `
    <div class="home-photo-card-image-wrap">
      <img
        src="${imgSrc}"
        alt="${p.full_name}"
        class="home-photo-card-img"
        loading="lazy"
        onerror="this.src='assets/pixora-logo.jpeg'"
      >
      <div class="home-photo-card-overlay">
        <span class="home-photo-metric home-photo-metric--rating">⭐ ${rating.toFixed(1)}</span>
        <span class="home-photo-metric home-photo-metric--bookings">🎉 ${bookings} Booking${bookings !== 1 ? 's' : ''}</span>
      </div>
      ${specialtyBadge ? `<div class="home-photo-card-tags">${specialtyBadge}</div>` : ''}
    </div>
    <div class="home-photo-card-body">
      <div class="home-photo-card-top">
        <h3 class="home-photo-card-name">${p.full_name}</h3>
        <span class="home-photo-card-stars">${renderStars(p.average_rating)}</span>
      </div>
      <p class="home-photo-card-district">📍 ${p.district}${p.years_experience ? ` · ${p.years_experience} yrs exp` : ''}</p>
      <p class="home-photo-card-bio">${p.bio || 'Professional photographer'}</p>
      ${featureBadges ? `<div class="home-photo-card-features">${featureBadges}</div>` : ''}
      <div class="home-photo-card-footer">
        <span class="home-photo-card-price">${priceText}</span>
        ${p.has_studio ? '<span class="home-photo-studio-badge">🏛️ Studio</span>' : ''}
      </div>
    </div>
  `

  return card
}

function setupScrollPagination () {
  const sentinel = document.getElementById('scroll-sentinel')
  if (!sentinel) return

  if (scrollObserver) scrollObserver.disconnect()

  scrollObserver = new IntersectionObserver((entries) => {
    if (entries[0].isIntersecting) loadMorePhotographers()
  }, { rootMargin: '200px' })

  scrollObserver.observe(sentinel)
}

function toggleAdvancedPanel () {
  const panel = document.getElementById('advanced-filters-panel')
  const btn = document.getElementById('toggle-filters-btn')
  if (!panel || !btn) return

  const isHidden = panel.classList.contains('hidden')
  panel.classList.toggle('hidden', !isHidden)
  panel.setAttribute('aria-hidden', isHidden ? 'false' : 'true')
  btn.setAttribute('aria-expanded', isHidden ? 'true' : 'false')
  btn.classList.toggle('search-hub-toggle--active', isHidden)
}

function setupLiveFilters () {
  document.getElementById('filter-district')?.addEventListener('change', searchPhotographers)
  document.getElementById('filter-sort')?.addEventListener('change', searchPhotographers)
  document.getElementById('filter-available-date')?.addEventListener('change', searchPhotographers)
  document.getElementById('filter-has-studio')?.addEventListener('change', searchPhotographers)
  document.getElementById('filter-query')?.addEventListener('input', debouncedSearch)

  document.getElementById('filter-price-min')?.addEventListener('change', searchPhotographers)
  document.getElementById('filter-price-max')?.addEventListener('change', searchPhotographers)

  document.querySelectorAll('#filter-rating-chips .filter-chip').forEach(btn => {
    btn.addEventListener('click', () => {
      selectedMinRating = btn.dataset.rating || ''
      syncRatingChips()
      searchPhotographers()
    })
  })
}

function setupQuickBadges () {
  document.querySelectorAll('.home-badge').forEach(btn => {
    btn.addEventListener('click', () => {
      if (btn.dataset.district !== undefined) {
        selectDistrict(btn.dataset.district || '')
        selectedFeatures.clear()
        selectedSpecialty = ''
        syncAllChips()
        return
      }
      if (btn.dataset.feature) {
        toggleFeature(btn.dataset.feature)
        return
      }
      if (btn.dataset.specialty) {
        selectedSpecialty = selectedSpecialty === btn.dataset.specialty ? '' : btn.dataset.specialty
        renderSpecialtyChips()
        searchPhotographers()
      }
    })
  })
}

async function loadFilterOptions () {
  try {
    filterOptions = await apiRequest('/api/photographers/filters')
    syncAllChips()
  } catch (err) {
    console.warn('Could not load filter options:', err.message)
  }
}

function initSearch () {
  const dateInput = document.getElementById('filter-available-date')
  if (dateInput) dateInput.min = getMinDate()

  document.getElementById('search-btn')?.addEventListener('click', searchPhotographers)
  document.getElementById('reset-filters-btn')?.addEventListener('click', resetFilters)
  document.getElementById('toggle-filters-btn')?.addEventListener('click', toggleAdvancedPanel)
  document.getElementById('clear-advanced-filters')?.addEventListener('click', resetFilters)

  setupLiveFilters()
  setupQuickBadges()

  Promise.all([
    populateDistricts('filter-district'),
    loadFilterOptions()
  ]).then(() => {
    const select = document.getElementById('filter-district')
    if (!select) return

    const allOpt = document.createElement('option')
    allOpt.value = ''
    allOpt.textContent = 'All Districts'
    select.prepend(allOpt)
    select.value = ''

    searchPhotographers()
    setupScrollPagination()
  })
}

document.addEventListener('DOMContentLoaded', () => {
  if (document.getElementById('photographers-grid')) {
    initSearch()
  }
})
