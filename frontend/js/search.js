const PAGE_SIZE = 9

let currentPage = 1
let hasMore = false
let isLoading = false
let scrollObserver = null
let totalResults = 0
let cardIndex = 0

async function fetchPhotographers (page, append = false) {
  if (isLoading) return

  const grid = document.getElementById('photographers-grid')
  const loading = document.getElementById('search-loading')
  const loadMore = document.getElementById('search-load-more')
  const empty = document.getElementById('search-empty')
  const endMsg = document.getElementById('search-end')
  const resultsCount = document.getElementById('results-count')

  if (!grid) return

  isLoading = true

  if (append) {
    loadMore?.classList.remove('hidden')
  } else {
    grid.classList.add('home-grid--fading')
    grid.innerHTML = ''
    cardIndex = 0
    loading?.classList.remove('hidden')
    empty?.classList.add('hidden')
    endMsg?.classList.add('hidden')
    if (resultsCount) resultsCount.textContent = ''
  }

  const district = document.getElementById('filter-district')?.value || ''
  const sort = document.getElementById('filter-sort')?.value || 'high_ranking'

  try {
    const params = new URLSearchParams()
    if (district) params.set('district', district)
    params.set('sort', sort)
    params.set('page', page)
    params.set('limit', PAGE_SIZE)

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
      showEmptyState(district)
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

    if (!append) {
      totalResults = activePhotographers.length
      updateResultsCount()
    }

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

function showEmptyState (district) {
  const empty = document.getElementById('search-empty')
  const msg = document.getElementById('search-empty-message')
  empty?.classList.remove('hidden')

  if (msg) {
    msg.textContent = district
      ? `No photographers found in ${district}. Try a different district or reset your filters.`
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

  const district = document.getElementById('filter-district')?.value || ''
  el.textContent = district
    ? `${totalResults} photographer${totalResults !== 1 ? 's' : ''} in ${district}`
    : `${totalResults} photographer${totalResults !== 1 ? 's' : ''} available`
}

function updateQuickBadges (activeDistrict) {
  document.querySelectorAll('.home-badge').forEach(btn => {
    const district = btn.dataset.district
    const isActive = district === activeDistrict || (!district && !activeDistrict)
    btn.classList.toggle('home-badge--active', isActive)
  })
}

function searchPhotographers () {
  currentPage = 1
  hasMore = false
  fetchPhotographers(1, false)
}

function loadMorePhotographers () {
  if (!hasMore || isLoading) return
  fetchPhotographers(currentPage + 1, true)
}

function resetFilters () {
  const districtSelect = document.getElementById('filter-district')
  const sortSelect = document.getElementById('filter-sort')

  if (districtSelect) districtSelect.value = ''
  if (sortSelect) sortSelect.value = 'high_ranking'

  searchPhotographers()
}

function selectDistrict (district) {
  const select = document.getElementById('filter-district')
  if (select) select.value = district
  searchPhotographers()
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
        <span class="home-photo-metric home-photo-metric--rating">⭐ ${rating.toFixed(1)} Rating</span>
        <span class="home-photo-metric home-photo-metric--bookings">🎉 ${bookings} Booking${bookings !== 1 ? 's' : ''} Confirmed</span>
      </div>
    </div>
    <div class="home-photo-card-body">
      <div class="home-photo-card-top">
        <h3 class="home-photo-card-name">${p.full_name}</h3>
        <span class="home-photo-card-stars">${renderStars(p.average_rating)}</span>
      </div>
      <p class="home-photo-card-district">📍 ${p.district}</p>
      <p class="home-photo-card-bio">${p.bio || 'Professional photographer'}</p>
      <div class="home-photo-card-footer">
        <span class="home-photo-card-price">${priceText}</span>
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

function setupLiveFilters () {
  const districtSelect = document.getElementById('filter-district')
  const sortSelect = document.getElementById('filter-sort')

  districtSelect?.addEventListener('change', searchPhotographers)
  sortSelect?.addEventListener('change', searchPhotographers)
}

function setupQuickBadges () {
  document.querySelectorAll('.home-badge').forEach(btn => {
    btn.addEventListener('click', () => {
      selectDistrict(btn.dataset.district || '')
    })
  })
}

function initSearch () {
  document.getElementById('search-btn')?.addEventListener('click', searchPhotographers)
  document.getElementById('reset-filters-btn')?.addEventListener('click', resetFilters)

  setupLiveFilters()
  setupQuickBadges()

  populateDistricts('filter-district').then(() => {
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
