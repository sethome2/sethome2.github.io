import PhotoSwipeLightbox from './gallery/photoswipe-lightbox.esm.min.js';

const wall = document.querySelector('.gallery-wall');

if (wall && typeof window.Masonry === 'function') {
  const masonry = new window.Masonry(wall, {
    itemSelector: '.gallery-item',
    columnWidth: '.gallery-column-size',
    gutter: '.gallery-gutter-size',
    percentPosition: true,
    transitionDuration: 0,
  });

  let frame;
  function scheduleLayout() {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => masonry.layout());
  }

  // Local thumbnails reserve their space. An external image can change the
  // height of a card once it finishes loading.
  wall.addEventListener('load', scheduleLayout, true);
  wall.addEventListener('error', scheduleLayout, true);
  document.fonts?.ready.then(scheduleLayout);
}

if (wall) {
  const lightbox = new PhotoSwipeLightbox({
    gallery: wall,
    children: '.gallery-photo[data-pswp-width]',
    pswpModule: () => import('./gallery/photoswipe.esm.min.js'),
    closeTitle: '关闭',
    zoomTitle: '缩放',
    arrowPrevTitle: '上一张',
    arrowNextTitle: '下一张',
    errorMsg: '图片加载失败',
  });

  lightbox.on('uiRegister', () => {
    lightbox.pswp.ui.registerElement({
      name: 'gallery-source',
      className: 'gallery-source',
      tagName: 'a',
      order: 8,
      onInit(link, pswp) {
        link.textContent = '查看原文';
        pswp.on('change', () => {
          const article = pswp.currSlide.data.element.closest('figure').querySelector('figcaption a');
          link.href = article.href;
          link.title = article.textContent;
          link.setAttribute('aria-label', '查看原文 · ' + article.textContent);
        });
      },
    });
  });

  lightbox.init();
}
