const articleImageSelector = '.post-content img, .post-abstract img';
const fallbackImage = new URL('/post-images/site/image-unavailable.jpg', document.baseURI).href;
const replacedImages = new WeakSet();

function replaceFailedImage(image) {
  if (!(image instanceof HTMLImageElement) || !image.matches(articleImageSelector) ||
      !image.getAttribute('src')?.trim() || image.src === fallbackImage || replacedImages.has(image)) {
    return;
  }
  replacedImages.add(image);
  image.removeAttribute('srcset');
  image.src = fallbackImage;
}

document.addEventListener('error', event => replaceFailedImage(event.target), true);
for (const image of document.querySelectorAll(articleImageSelector)) {
  if (image.complete && image.naturalWidth === 0) replaceFailedImage(image);
}

const menuButton = document.querySelector('.menu-btn');
const toggleMenu = () => {
  const expanded = menuButton.closest('.sidebar').classList.toggle('full-height');
  menuButton.setAttribute('aria-expanded', String(expanded));
};
menuButton?.addEventListener('click', toggleMenu);
menuButton?.addEventListener('keydown', event => {
  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault();
    toggleMenu();
  }
});

function setupSidebarBrand(sidebar) {
  const top = sidebar.querySelector('.top-container');
  const header = sidebar.querySelector('.top-header-container');
  const brand = header.querySelector('.site-title-container');
  const parts = [...brand.querySelectorAll('.site-logo, .site-title span')];
  const nav = sidebar.querySelector('#site-nav');
  const footer = sidebar.querySelector('.bottom-container');
  const mobile = window.matchMedia('(max-width: 800px)');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let frame = 0;

  function needsCompactBrand() {
    const scrollTop = sidebar.scrollTop;
    const wasCompact = sidebar.classList.contains('compact-brand');
    // Measure the full layout without a scrollbar narrowing the content.
    // The brand itself retains its natural height during the header animation.
    sidebar.classList.add('is-measuring-brand');
    sidebar.classList.remove('compact-brand');
    const { paddingTop, paddingBottom } = getComputedStyle(top);
    const requiredHeight = parseFloat(paddingTop) + parseFloat(paddingBottom) +
      brand.getBoundingClientRect().height + nav.getBoundingClientRect().height +
      parseFloat(getComputedStyle(footer).height);
    const isTooShort = Math.round(requiredHeight) > sidebar.clientHeight;
    sidebar.classList.toggle('compact-brand', wasCompact);
    sidebar.classList.remove('is-measuring-brand');
    sidebar.scrollTop = scrollTop;
    return isTooShort;
  }

  function update(animate) {
    const compact = !mobile.matches && needsCompactBrand();
    if (mobile.matches) header.classList.remove('animating-brand');
    if (compact === sidebar.classList.contains('compact-brand')) return;
    const shouldAnimate = animate && !mobile.matches && !reducedMotion.matches;
    const startHeight = shouldAnimate && header.getBoundingClientRect().height;
    const start = shouldAnimate && parts.map(part => part.getBoundingClientRect());

    header.classList.remove('animating-brand');
    sidebar.classList.toggle('compact-brand', compact);
    if (!shouldAnimate) return;

    const endHeight = header.getBoundingClientRect().height;
    header.style.setProperty('--brand-start-height', `${startHeight}px`);
    header.style.setProperty('--brand-end-height', `${endHeight}px`);
    parts.forEach((part, index) => {
      const from = start[index];
      const to = part.getBoundingClientRect();
      const translation = `translate(${from.left - to.left}px, ${from.top - to.top}px)`;
      const scale = `scale(${from.width / to.width}, ${from.height / to.height})`;
      part.style.setProperty('--brand-start-transform', `${translation} ${scale}`);
    });
    header.classList.add('animating-brand');
  }

  function scheduleUpdate() {
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      update(true);
    });
  }

  header.addEventListener('animationend', event => {
    if (event.target === header && event.animationName === 'sidebar-brand-height') {
      header.classList.remove('animating-brand');
    }
  });
  reducedMotion.addEventListener('change', () => {
    if (reducedMotion.matches) header.classList.remove('animating-brand');
  });
  update(false);
  const observer = new ResizeObserver(scheduleUpdate);
  for (const element of [sidebar, nav, footer]) observer.observe(element);
  mobile.addEventListener('change', scheduleUpdate);
  document.fonts.addEventListener('loadingdone', scheduleUpdate);
}

const sidebar = document.querySelector('.sidebar');
if (sidebar) setupSidebarBrand(sidebar);

window.AOS?.init();
window.hljs?.highlightAll();

const backToTop = document.querySelector('.back-to-top');
if (backToTop) {
  const app = document.getElementById('app');
  const updateBackToTop = () => {
    backToTop.hidden = window.scrollY < 300;
  };
  window.addEventListener('scroll', updateBackToTop, { passive: true });
  updateBackToTop();
  backToTop.addEventListener('click', () => {
    app.focus({ preventScroll: true });
    window.scrollTo({
      top: 0,
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    });
  });
}

const nextLink = document.querySelector('.pagination-container .next');
if (nextLink && 'IntersectionObserver' in window && 'fetch' in window) {
  const posts = document.querySelector('[data-paginated-list]');
  const listSelector = `[data-paginated-list="${posts.dataset.paginatedList}"]`;
  const loadingArea = document.querySelector('.page-loading');
  const status = loadingArea.querySelector('[role="status"]');
  const retry = loadingArea.querySelector('.page-retry');
  const katexStyles = 'link[href="/styles/katex/katex.min.css"]';
  const loadedPages = new Set();
  let next = nextLink.href;
  let loading = false;

  async function loadNextPage() {
    if (loading || !next) return;
    loading = true;
    observer.unobserve(loadingArea);
    status.textContent = '正在加载文章…';

    let page;
    let items;
    let articles;
    let following;
    try {
      const response = await fetch(next, { mode: 'same-origin' });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      page = new DOMParser().parseFromString(await response.text(), 'text/html');
      const list = page.querySelector(listSelector);
      articles = list?.querySelectorAll(':scope > article');
      if (!articles?.length) throw new Error('Missing posts');
      items = Array.from(list.children);
      const href = page.querySelector('.pagination-container .next')?.getAttribute('href');
      following = href ? new URL(href, response.url).href : null;
      if (following && (new URL(following).origin !== location.origin ||
          following === next || loadedPages.has(following))) {
        throw new Error('Invalid next page');
      }
    } catch {
      status.textContent = '文章加载失败，请重试。';
      retry.hidden = false;
      return;
    } finally {
      loading = false;
    }

    const math = page.querySelector(katexStyles);
    if (math && !document.querySelector(katexStyles)) document.head.append(math);
    if (items[0]?.matches('.year')) {
      const lastYear = posts.querySelector(':scope > .year:last-of-type');
      if (lastYear?.textContent === items[0].textContent) items.shift();
    }
    posts.append(...items);
    loadedPages.add(next);
    next = following;
    if (document.activeElement === retry) {
      articles[0].querySelector('.post-title')?.closest('a')?.focus({ preventScroll: true });
    }
    retry.hidden = true;
    status.textContent = next ? '' : '已加载全部文章';
    if (next) observer.observe(loadingArea);

    for (const article of articles) {
      for (const image of article.querySelectorAll('.post-abstract img')) {
        if (image.complete && image.naturalWidth === 0) replaceFailedImage(image);
      }
      for (const code of article.querySelectorAll('pre code')) {
        window.hljs?.highlightElement(code);
      }
    }
  }

  const observer = new IntersectionObserver(entries => {
    if (entries.some(entry => entry.isIntersecting)) void loadNextPage();
  });
  retry.addEventListener('click', loadNextPage);
  nextLink.hidden = true;
  loadingArea.hidden = false;
  observer.observe(loadingArea);
}

// Collect the existing site's analytics only on its public hosts.
if (['blog.sethome.cc', 'sethome2.github.io'].includes(location.hostname)) {
  const load = src => {
    const script = document.createElement('script');
    script.src = src;
    script.async = true;
    document.head.append(script);
  };
  window.dataLayer ??= [];
  const gtag = function () { window.dataLayer.push(arguments); };
  window.dataLayer.push({ 'gtm.start': Date.now(), event: 'gtm.js' });
  load('https://www.googletagmanager.com/gtm.js?id=GTM-P786JZL');
  gtag('js', new Date());
  gtag('config', 'G-GGN093XZS4');
  load('https://www.googletagmanager.com/gtag/js?id=G-GGN093XZS4');
  if (location.pathname.startsWith('/archives/')) {
    window._hmt ??= [];
    load('https://hm.baidu.com/hm.js?962ffd213ed43ff588cf9a794c723d58');
  }
}
