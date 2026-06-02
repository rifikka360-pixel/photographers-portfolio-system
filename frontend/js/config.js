// API base URL — only set for production hosting (Vercel, etc.)
// When running locally at http://127.0.0.1:5000, api.js uses window.location.origin automatically.
(function () {
  const isLocal = window.location.hostname === 'localhost' ||
    window.location.hostname === '127.0.0.1'

  if (!isLocal) {
    window.PIXORA_API_URL = 'https://photographers-portfolio-system-production.up.railway.app'
  }
})()
