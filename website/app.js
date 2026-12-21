(function () {
  const cfg = window.TIMEFLOW_CONFIG || {
    githubOwner: 'future-forging',
    githubRepo: 'timeflow',
    fallbackVersion: '1.0.1',
    copyright: '大连未来筑造科技有限公司',
    icpNumber: '辽ICP备2025069085号-1',
    icpUrl: 'https://beian.miit.gov.cn/',
    policeNumber: '辽公网安备21021702000840号',
    policeUrl: 'https://beian.mps.gov.cn/#/query/webSearch?code=21021702000840'
  }

  const repoUrl = `https://github.com/${cfg.githubOwner}/${cfg.githubRepo}`
  const releasesUrl = `${repoUrl}/releases`
  const latestReleasePage = `${releasesUrl}/latest`
  const latestApiUrl = `https://api.github.com/repos/${cfg.githubOwner}/${cfg.githubRepo}/releases/latest`

  function applyStaticConfig() {
    const linkPairs = [
      ['nav-github-link', repoUrl],
      ['footer-github', repoUrl],
      ['releases-all-link', releasesUrl],
      ['footer-releases', releasesUrl],
      ['footer-icp', cfg.icpUrl],
      ['footer-police', cfg.policeUrl]
    ]
    for (const [id, href] of linkPairs) {
      const el = document.getElementById(id)
      if (el && href) el.setAttribute('href', href)
    }

    const icpEl = document.getElementById('footer-icp')
    if (icpEl && cfg.icpNumber) icpEl.textContent = cfg.icpNumber

    const policeTextEl = document.getElementById('footer-police-text')
    if (policeTextEl && cfg.policeNumber) policeTextEl.textContent = cfg.policeNumber

    const copyEl = document.getElementById('footer-copyright')
    if (copyEl && cfg.copyright) {
      copyEl.textContent = `© ${new Date().getFullYear()} ${cfg.copyright} 版权所有`
    }
  }

  function detectPlatform() {
    const ua = navigator.userAgent || ''
    const platform = (navigator.userAgentData && navigator.userAgentData.platform) || navigator.platform || ''

    if (/Win/i.test(platform) || /Windows/i.test(ua)) {
      return 'win'
    }

    if (/Mac/i.test(platform) || /Macintosh/i.test(ua)) {
      try {
        const canvas = document.createElement('canvas')
        const gl = canvas.getContext('webgl')
        if (gl) {
          const debugInfo = gl.getExtension('WEBGL_debug_renderer_info')
          if (debugInfo) {
            const renderer = gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL) || ''
            if (/Intel/i.test(renderer)) {
              return 'mac-x64'
            }
          }
        }
      } catch {
        // Default to Apple Silicon on modern Macs
      }
      return 'mac-arm64'
    }

    return 'mac-arm64'
  }

  function formatSize(bytes) {
    if (!bytes || bytes <= 0) return ''
    const mb = bytes / (1024 * 1024)
    return `${mb.toFixed(1)} MB`
  }

  function applyDownloadLinks(release, detectedPlatform) {
    const tag = (release && release.tag_name) || `v${cfg.fallbackVersion}`
    const versionNum = tag.replace(/^v/, '')
    const assets = (release && Array.isArray(release.assets) && release.assets) || []

    const findAsset = (predicate) => assets.find((a) => a && a.name && predicate(a.name.toLowerCase()))

    const macArmAsset = findAsset((n) => n.endsWith('.dmg') && n.includes('arm64'))
    const macX64Asset = findAsset((n) => n.endsWith('.dmg') && (n.includes('x64') || !n.includes('arm64')))
    const winAsset = findAsset((n) => n.endsWith('.exe'))

    const fallbackBase = `${releasesUrl}/download/${tag}`
    const downloads = {
      'mac-arm64': {
        url: (macArmAsset && macArmAsset.browser_download_url) || `${fallbackBase}/timeflow-${versionNum}-arm64.dmg`,
        hint: macArmAsset ? formatSize(macArmAsset.size) : 'arm64 · .dmg',
        ctaLabel: '下载 macOS (Apple Silicon)'
      },
      'mac-x64': {
        url: (macX64Asset && macX64Asset.browser_download_url) || `${fallbackBase}/timeflow-${versionNum}-x64.dmg`,
        hint: macX64Asset ? formatSize(macX64Asset.size) : 'x64 · .dmg',
        ctaLabel: '下载 macOS (Intel)'
      },
      win: {
        url: (winAsset && winAsset.browser_download_url) || `${fallbackBase}/timeflow-${versionNum}-setup.exe`,
        hint: winAsset ? formatSize(winAsset.size) : '64位 · .exe',
        ctaLabel: '下载 Windows 版'
      }
    }

    const mapping = [
      ['mac-arm64', 'dl-mac-arm64', 'hint-mac-arm64'],
      ['mac-x64', 'dl-mac-x64', 'hint-mac-x64'],
      ['win', 'dl-win', 'hint-win']
    ]

    for (const [key, linkId, hintId] of mapping) {
      const link = document.getElementById(linkId)
      const hint = document.getElementById(hintId)
      if (link) link.setAttribute('href', downloads[key].url || latestReleasePage)
      if (hint) hint.textContent = downloads[key].hint
    }

    const recommended = downloads[detectedPlatform] || downloads['mac-arm64']
    const primaryBtn = document.getElementById('primary-download-btn')
    const primaryLabel = document.getElementById('primary-download-label')
    if (primaryBtn && recommended.url) {
      primaryBtn.setAttribute('href', recommended.url)
    }
    if (primaryLabel) {
      primaryLabel.textContent = recommended.ctaLabel
    }

    document.querySelectorAll('.download-row').forEach((row) => {
      const isRec = row.getAttribute('data-platform') === detectedPlatform
      row.classList.toggle('is-recommended', isRec)
    })
  }

  async function loadLatestRelease(detectedPlatform) {
    applyDownloadLinks(null, detectedPlatform)

    try {
      const controller = new AbortController()
      const timer = setTimeout(() => controller.abort(), 6000)
      const res = await fetch(latestApiUrl, {
        headers: { Accept: 'application/vnd.github+json' },
        signal: controller.signal
      })
      clearTimeout(timer)
      if (!res.ok) return
      const data = await res.json()
      if (data && data.tag_name) {
        applyDownloadLinks(data, detectedPlatform)
      }
    } catch {
      // Keep fallback links silently
    }
  }

  function setupShowcaseScrollMotion() {
    const stage = document.getElementById('showcase-stage')
    if (!stage) return

    const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduceMotion) {
      stage.style.setProperty('--reveal-p', '1')
      return
    }

    let rafId = 0
    const updateProgress = () => {
      rafId = 0
      const rect = stage.getBoundingClientRect()
      const vh = window.innerHeight || 800
      // At initial load (top of page), stage starts near bottom half of hero (~0.52*vh).
      // As user scrolls down until stage top reaches ~0.12*vh, progress smoothly eases 0 -> 1.
      const startTop = vh * 0.54
      const endTop = vh * 0.12
      const raw = (startTop - rect.top) / Math.max(1, startTop - endTop)
      const clamped = Math.max(0, Math.min(1, raw))
      // Smooth ease-out curve so the window pops forward naturally
      const eased = 1 - Math.pow(1 - clamped, 3)
      stage.style.setProperty('--reveal-p', eased.toFixed(4))
    }

    const onScroll = () => {
      if (!rafId) {
        rafId = window.requestAnimationFrame(updateProgress)
      }
    }

    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll, { passive: true })
    updateProgress()
  }

  function setupScrollReveal() {
    const targets = document.querySelectorAll('.reveal-item')
    if (!targets.length) return

    if (!('IntersectionObserver' in window)) {
      targets.forEach((el) => el.classList.add('is-visible'))
      return
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible')
            observer.unobserve(entry.target)
          }
        })
      },
      {
        threshold: 0.12,
        rootMargin: '0px 0px -40px 0px'
      }
    )

    targets.forEach((el) => observer.observe(el))
  }

  function setupPreviewTabs() {
    const tabs = Array.from(document.querySelectorAll('[role="tab"]'))
    const panels = Array.from(document.querySelectorAll('[role="tabpanel"]'))

    function activateTab(tab) {
      const targetId = tab.getAttribute('aria-controls')
      for (const t of tabs) {
        const selected = t === tab
        t.setAttribute('aria-selected', String(selected))
        t.classList.toggle('active', selected)
      }
      for (const p of panels) {
        const isTarget = p.id === targetId
        p.hidden = !isTarget
        p.classList.toggle('active', isTarget)
      }
    }

    tabs.forEach((tab, index) => {
      tab.addEventListener('click', () => activateTab(tab))
      tab.addEventListener('keydown', (event) => {
        if (event.key === 'ArrowDown' || event.key === 'ArrowRight') {
          event.preventDefault()
          const next = tabs[(index + 1) % tabs.length]
          next.focus()
          activateTab(next)
        } else if (event.key === 'ArrowUp' || event.key === 'ArrowLeft') {
          event.preventDefault()
          const prev = tabs[(index - 1 + tabs.length) % tabs.length]
          prev.focus()
          activateTab(prev)
        }
      })
    })
  }

  function setupDemoChecklist() {
    const list = document.getElementById('demo-task-list')
    const progressText = document.getElementById('demo-progress-text')
    const progressFill = document.getElementById('demo-progress-fill')
    const pendingTab = document.getElementById('demo-pending-tab')
    const doneTab = document.getElementById('demo-done-tab')
    if (!list) return

    const baseDone = 8

    function refreshCount() {
      const totalVisible = list.querySelectorAll('.mock-task-card').length
      const newlyDone = list.querySelectorAll('.mock-task-card.is-done').length
      const totalTasks = baseDone + totalVisible
      const doneTotal = baseDone + newlyDone
      const pendingTotal = totalVisible - newlyDone
      const pct = Math.round((doneTotal / totalTasks) * 100)

      if (progressText) progressText.textContent = `已完成 ${doneTotal}/${totalTasks} (${pct}%)`
      if (progressFill) progressFill.style.setProperty('--progress-pct', `${pct}%`)
      if (pendingTab) pendingTab.textContent = `待完成 (${pendingTotal})`
      if (doneTab) doneTab.textContent = `已完成 (${doneTotal})`
    }

    list.addEventListener('click', (event) => {
      const btn = event.target.closest('.demo-check')
      if (!btn) return
      const card = btn.closest('.mock-task-card')
      if (!card) return
      const isDone = card.classList.toggle('is-done')
      btn.setAttribute('aria-pressed', String(isDone))
      refreshCount()
    })

    refreshCount()
  }

  function renderDemoHeatmap() {
    const container = document.getElementById('demo-heatmap')
    if (!container) return

    const pattern = [
      0, 1, 2, 1, 3, 0, 0,
      1, 2, 3, 2, 1, 1, 0,
      0, 2, 4, 3, 2, 0, 1,
      2, 3, 2, 4, 3, 1, 0,
      1, 1, 3, 2, 2, 0, 1,
      2, 4, 3, 3, 2, 1, 2,
      1, 2, 2, 1, 3, 0, 0,
      0, 3, 4, 2, 2, 1, 1,
      2, 2, 3, 4, 3, 2, 0,
      1, 3, 2, 2, 1, 0, 1,
      2, 4, 4, 3, 2, 1, 0,
      1, 2, 3, 2, 3, 1, 2,
      0, 2, 1, 3, 2, 0, 1,
      2, 3, 4, 3, 2, 1, 0,
      1, 2, 3, 2, 4, 2, 1,
      2, 3, 2, 3, 1, 0, 0,
      1, 4, 3, 2, 3, 1, 1,
      2, 3, 4, 4, 2, 2, 0,
      1, 2, 2, 3, 3, 1, 1,
      2, 4, 3, 3, 2, 0, 1,
      3, 3, 4, 2, 3, 1, 2,
      2, 2, 3, 4, 3, 1, 1,
      1, 3, 4, 3, 2, 2, 0,
      2, 3, 4, 3, 4, 2, 2,
      1, 2, 4, 3, 3, 1, 0,
      2, 3, 4, 4, 3, 2, 1
    ]

    const frag = document.createDocumentFragment()
    for (const level of pattern) {
      const cell = document.createElement('span')
      cell.className = `hm-cell l${level}`
      frag.appendChild(cell)
    }
    container.appendChild(frag)
  }

  document.addEventListener('DOMContentLoaded', () => {
    const platform = detectPlatform()
    applyStaticConfig()
    setupShowcaseScrollMotion()
    setupScrollReveal()
    setupPreviewTabs()
    setupDemoChecklist()
    renderDemoHeatmap()
    void loadLatestRelease(platform)
  })
})()
