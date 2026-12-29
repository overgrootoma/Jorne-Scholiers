(() => {
  const nav = document.querySelector('[data-nav]');
  if (nav) {
    const legacyToggle = nav.querySelector('.menu-toggle');
    const menuPanel = nav.querySelector('.menu-panel');
    const titleLink = nav.querySelector('.site-title');
    const navLinks = Array.from(nav.querySelectorAll('.menu-panel a'));
    const normalizePath = (value) => {
      const file = (value || '').split('/').pop()?.toLowerCase() || '';
      return file || 'index.html';
    };

    if (legacyToggle) {
      legacyToggle.setAttribute('aria-hidden', 'true');
      legacyToggle.tabIndex = -1;
    }
    menuPanel?.removeAttribute('role');
    navLinks.forEach((link) => link.removeAttribute('role'));

    const currentPath = normalizePath(window.location.pathname);

    let currentNavPath = null;
    if (currentPath === 'about.html') {
      currentNavPath = 'about.html';
    } else if (currentPath.startsWith('project-') || currentPath === 'index.html') {
      currentNavPath = 'index.html';
    } else if (
      currentPath === 'archive.html' ||
      currentPath === 'photography.html' ||
      currentPath.startsWith('archive-')
    ) {
      currentNavPath = 'archive.html';
    }

    const currentLink = currentNavPath
      ? navLinks.find((link) => normalizePath(new URL(link.href, window.location.href).pathname) === currentNavPath)
      : null;

    if (currentLink) {
      currentLink.classList.add('is-current');
      currentLink.setAttribute('aria-current', 'page');
    }
  }

  const normalizeMediaSpan = (value) => {
    if (typeof value === 'number' && Number.isFinite(value)) {
      const rounded = Math.round(value);
      return rounded >= 1 && rounded <= 6 ? rounded : null;
    }
    if (typeof value !== 'string') return null;
    const normalized = value.trim().toLowerCase();
    return /^[1-6]$/.test(normalized) ? Number(normalized) : null;
  };

  const clearLegacyMediaClasses = (figure) => {
    Array.from(figure.classList)
      .filter((className) => className.startsWith('media-span-') || className.startsWith('media-size-'))
      .forEach((className) => figure.classList.remove(className));
    delete figure.dataset.size;
  };

  const applyMediaSpan = (figure, span) => {
    const safeSpan = normalizeMediaSpan(span);
    if (!safeSpan) return;
    clearLegacyMediaClasses(figure);
    figure.dataset.span = String(safeSpan);
  };

  const inlineMediaSpan = (figure) => {
    if (!figure) return null;
    const nestedAsset = figure.querySelector('[data-span]');
    return normalizeMediaSpan(
      figure.dataset.span
      ?? nestedAsset?.dataset?.span
    );
  };

  const configuredMediaSpan = (config, fileName, kind) => {
    if (!config || !fileName) return null;
    const fileSpanKey = kind === 'image' ? 'image_spans' : 'other_file_spans';
    const defaultSpanKey = kind === 'image' ? 'default_image_span' : 'default_other_file_span';
    return normalizeMediaSpan(
      config?.[fileSpanKey]?.[fileName]
      ?? config?.[defaultSpanKey],
    );
  };

  const configuredMediaOrder = (config, kind) => {
    if (!config) return [];
    const orderKey = kind === 'image' ? 'image_order' : 'other_file_order';
    return Array.isArray(config?.[orderKey]) ? config[orderKey] : [];
  };

  const figureAssetSource = (figure) => {
    const asset = figure.querySelector('img[src], iframe[src], video[src], video source[src]');
    return asset?.getAttribute('src') || '';
  };

  const figureAssetFileName = (figure) => {
    const src = figureAssetSource(figure);
    if (!src) return '';
    try {
      const url = new URL(src, window.location.href);
      const pathname = decodeURIComponent(url.pathname);
      return pathname.split('/').pop() || '';
    } catch {
      return '';
    }
  };

  const pageConfigCache = new Map();

  const loadConfigForSection = async (section) => {
    const firstFigure = section?.querySelector('figure');
    const src = firstFigure ? figureAssetSource(firstFigure) : '';
    if (!src) return null;

    let configUrl = '';
    try {
      configUrl = new URL('page.json', new URL(src, window.location.href)).toString();
    } catch {
      return null;
    }

    if (!pageConfigCache.has(configUrl)) {
      pageConfigCache.set(
        configUrl,
        fetch(configUrl)
          .then((response) => (response.ok ? response.json() : null))
          .catch(() => null),
      );
    }

    return pageConfigCache.get(configUrl);
  };

  const reorderSectionByConfig = (section, config, kind) => {
    if (!section || !config) return;
    const preferredOrder = configuredMediaOrder(config, kind);
    if (!preferredOrder.length) return;

    const directFigures = Array.from(section.children).filter((child) => child.tagName === 'FIGURE');
    if (directFigures.length < 2) return;

    const orderIndex = new Map(preferredOrder.map((file, index) => [file, index]));
    const sortedFigures = [...directFigures].sort((a, b) => {
      const aFile = figureAssetFileName(a);
      const bFile = figureAssetFileName(b);
      const aIndex = orderIndex.has(aFile) ? orderIndex.get(aFile) : Number.POSITIVE_INFINITY;
      const bIndex = orderIndex.has(bFile) ? orderIndex.get(bFile) : Number.POSITIVE_INFINITY;
      if (aIndex !== bIndex) return aIndex - bIndex;
      return aFile.localeCompare(bFile, undefined, { numeric: true, sensitivity: 'base' });
    });

    if (sortedFigures.every((figure, index) => figure === directFigures[index])) return;

    const fragment = document.createDocumentFragment();
    sortedFigures.forEach((figure) => fragment.appendChild(figure));
    section.appendChild(fragment);
  };

  const applyConfiguredSpans = async (section, kind) => {
    if (!section) return;
    const figures = Array.from(section.querySelectorAll('figure'));
    if (!figures.length) return;

    figures.forEach((figure) => {
      const span = inlineMediaSpan(figure);
      if (span) {
        applyMediaSpan(figure, span);
      }
    });

    const config = await loadConfigForSection(section);
    if (!config) return;

    reorderSectionByConfig(section, config, kind);

    const orderedFigures = Array.from(section.querySelectorAll('figure'));

    orderedFigures.forEach((figure) => {
      if (inlineMediaSpan(figure)) return;
      const fileName = figureAssetFileName(figure);
      const span = configuredMediaSpan(config, fileName, kind);
      if (span) {
        applyMediaSpan(figure, span);
      }
    });
  };

  const setupConfigurableMediaSpans = async () => {
    const tasks = [];
    if (document.body.classList.contains('page-detail')) {
      tasks.push(applyConfiguredSpans(document.querySelector('.detail-gallery'), 'image'));
      tasks.push(applyConfiguredSpans(document.querySelector('.detail-media'), 'other'));
    }

    document.querySelectorAll('.archive-entry').forEach((entry) => {
      tasks.push(applyConfiguredSpans(entry.querySelector('.archive-entry-gallery'), 'image'));
      tasks.push(applyConfiguredSpans(entry.querySelector('.detail-media'), 'other'));
    });

    await Promise.all(tasks);
  };

  const setupArchiveOrientationSpans = () => {
    const galleries = Array.from(document.querySelectorAll('.archive-entry-gallery'));
    if (!galleries.length) return;

    const figureSpan = (figure) => normalizeMediaSpan(figure.dataset.span) || 1;
    const figureOrientation = (figure) => (
      figure.dataset.orientation === 'landscape' ? 'landscape' : 'portrait'
    );
    const createSpacer = (span) => {
      const spacer = document.createElement('div');
      spacer.className = 'archive-grid-spacer';
      spacer.dataset.span = String(span);
      spacer.setAttribute('aria-hidden', 'true');
      return spacer;
    };

    const layoutGallery = (gallery) => {
      gallery.querySelectorAll('.archive-grid-spacer').forEach((spacer) => spacer.remove());
      const figures = Array.from(gallery.children).filter((child) => child.tagName === 'FIGURE');
      let rowSpan = 0;
      let rowOrientation = '';
      let rowItems = 0;

      figures.forEach((figure) => {
        const span = figureSpan(figure);
        const orientation = figureOrientation(figure);

        if (!rowSpan) {
          rowSpan = span;
          rowOrientation = orientation;
          rowItems = 1;
          if (rowSpan >= 4) rowSpan = 0;
          return;
        }

        if (rowOrientation === orientation && rowSpan + span <= 4) {
          rowSpan += span;
          rowItems += 1;
          if (rowSpan >= 4) rowSpan = 0;
          return;
        }

        if (rowItems === 1 && rowSpan + span <= 3) {
          const remaining = 4 - rowSpan - span;
          if (remaining > 0) {
            figure.after(createSpacer(remaining));
          }
          rowSpan = 0;
          rowOrientation = '';
          rowItems = 0;
          return;
        }

        const remaining = 4 - rowSpan;
        if (remaining > 0 && remaining < 4) {
          figure.before(createSpacer(remaining));
        }
        rowSpan = span >= 4 ? 0 : span;
        rowOrientation = orientation;
        rowItems = span >= 4 ? 0 : 1;
      });
    };

    galleries.forEach((gallery) => {
      const figures = Array.from(gallery.querySelectorAll('figure'));
      let layoutQueued = false;
      const queueLayout = () => {
        if (layoutQueued) return;
        layoutQueued = true;
        window.requestAnimationFrame(() => {
          layoutQueued = false;
          layoutGallery(gallery);
        });
      };

      figures.forEach((figure) => {
        const img = figure.querySelector('img');
        if (!img) return;

        const apply = () => {
          if (!img.naturalWidth || !img.naturalHeight) return;
          const orientation = img.naturalWidth > img.naturalHeight
            ? 'landscape'
            : img.naturalWidth < img.naturalHeight
              ? 'portrait'
              : 'square';
          figure.dataset.orientation = orientation;
          applyMediaSpan(figure, orientation === 'landscape' ? 2 : 1);
          queueLayout();
        };

        if (img.complete) {
          apply();
        } else {
          img.addEventListener('load', apply, { once: true });
        }
      });

      queueLayout();
    });
  };

  const titleEls = Array.from(document.querySelectorAll('.title-font:not(.site-title)'))
    .filter((el) => !el.closest('.page-home .project-sticky'));
  const baseWeight = 620;
  const baseAxes = {
    slnt: 0,
    crsv: 0.5,
    elsh: 0,
    elxp: 0,
    szp1: 0,
    szp2: 0,
    xpn1: 0,
    xpn2: 0,
    ypn1: 0,
    ypn2: 0,
  };

  const applyAxes = (el, weight, axes) => {
    el.style.setProperty('--title-weight', weight);
    el.style.setProperty('--axis-slnt', axes.slnt);
    el.style.setProperty('--axis-crsv', axes.crsv);
    el.style.setProperty('--axis-elsh', axes.elsh);
    el.style.setProperty('--axis-elxp', axes.elxp);
    el.style.setProperty('--axis-szp1', axes.szp1);
    el.style.setProperty('--axis-szp2', axes.szp2);
    el.style.setProperty('--axis-xpn1', axes.xpn1);
    el.style.setProperty('--axis-xpn2', axes.xpn2);
    el.style.setProperty('--axis-ypn1', axes.ypn1);
    el.style.setProperty('--axis-ypn2', axes.ypn2);
  };

  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  titleEls.forEach((el) => {
    applyAxes(el, baseWeight, baseAxes);
  });

  const railTitleEls = Array.from(document.querySelectorAll('.project-rail .rail-block span'));
  const siteTitle = document.querySelector('.site-title');
  siteTitle?.style.setProperty('--title-weight', 650);
  railTitleEls.forEach((el) => el.style.setProperty('--rail-title-weight', 650));

  const rail = document.querySelector('.project-rail, .archive-rail');
  const preview = document.getElementById('rail-preview');

  if (rail && preview) {
    const previewTitle = preview.querySelector('.rail-preview-title');
    const previewImage = preview.querySelector('img');

    const showPreview = (block) => {
      const title = block.dataset.title || '';
      const image = block.dataset.image || '';
      previewTitle.textContent = title;
      if (rail.classList.contains('project-rail')) {
        const railColor = getComputedStyle(block).getPropertyValue('--rail-color').trim();
        preview.style.setProperty('--preview-color', railColor || 'var(--bg)');
        const positionPreview = () => {
          const blockRect = block.getBoundingClientRect();
          const maximumTop = Math.max(64, window.innerHeight - preview.offsetHeight - 12);
          preview.style.top = `${Math.round(clamp(blockRect.top, 64, maximumTop))}px`;
        };
        window.requestAnimationFrame(positionPreview);
        previewImage.addEventListener('load', positionPreview, { once: true });
      }
      if (image) {
        previewImage.src = image;
        previewImage.style.display = 'block';
      } else {
        previewImage.removeAttribute('src');
        previewImage.style.display = 'none';
      }
      preview.classList.add('visible');
    };

    const hidePreview = () => {
      preview.classList.remove('visible');
    };

    rail.querySelectorAll('[data-title], [data-image]').forEach((block) => {
      block.addEventListener('mouseenter', () => showPreview(block));
      block.addEventListener('focus', () => showPreview(block));
      block.addEventListener('mouseleave', hidePreview);
      block.addEventListener('blur', hidePreview);
    });

    rail.addEventListener('mouseleave', hidePreview);
  }

  const homeSections = Array.from(document.querySelectorAll('.page-home .project-section'));
  const homeRailBlocks = Array.from(document.querySelectorAll('.page-home .project-rail .rail-block'));

  if (homeSections.length && homeRailBlocks.length) {
    const railBlockBySection = new Map(homeRailBlocks.map((block) => [
      block.getAttribute('href')?.replace(/^#/, ''),
      block,
    ]));
    let homeScrollUpdateQueued = false;

    const updateHomeSectionState = () => {
      homeScrollUpdateQueued = false;
      const viewportAnchor = window.innerHeight * 0.52;
      let activeSection = null;

      homeSections.forEach((section) => {
        const rect = section.getBoundingClientRect();
        if (rect.top <= viewportAnchor && rect.bottom > viewportAnchor) {
          activeSection = section;
        }
      });

      homeRailBlocks.forEach((block) => {
        const isActive = activeSection && railBlockBySection.get(activeSection.id) === block;
        block.classList.toggle('is-active', Boolean(isActive));
        if (isActive) {
          block.setAttribute('aria-current', 'location');
        } else {
          block.removeAttribute('aria-current');
        }
      });
    };

    const queueHomeSectionState = () => {
      if (homeScrollUpdateQueued) return;
      homeScrollUpdateQueued = true;
      window.requestAnimationFrame(updateHomeSectionState);
    };

    window.addEventListener('scroll', queueHomeSectionState, { passive: true });
    window.addEventListener('resize', queueHomeSectionState);
    queueHomeSectionState();
  }

  const archiveSections = Array.from(document.querySelectorAll('.page-archive .archive-entry'));
  const archiveRailBlocks = Array.from(document.querySelectorAll('.archive-rail .archive-rail-block'));

  if (archiveSections.length && archiveRailBlocks.length) {
    const railBlockBySection = new Map(archiveRailBlocks.map((block) => [
      block.getAttribute('href')?.replace(/^#/, ''),
      block,
    ]));
    let archiveScrollUpdateQueued = false;

    const updateArchiveSectionState = () => {
      archiveScrollUpdateQueued = false;
      const viewportAnchor = window.innerHeight * 0.45;
      let activeSection = archiveSections[0];

      archiveSections.forEach((section) => {
        if (section.getBoundingClientRect().top <= viewportAnchor) {
          activeSection = section;
        }
      });

      archiveRailBlocks.forEach((block) => {
        const isActive = railBlockBySection.get(activeSection.id) === block;
        block.classList.toggle('is-active', isActive);
        if (isActive) {
          block.setAttribute('aria-current', 'location');
        } else {
          block.removeAttribute('aria-current');
        }
      });
    };

    const queueArchiveSectionState = () => {
      if (archiveScrollUpdateQueued) return;
      archiveScrollUpdateQueued = true;
      window.requestAnimationFrame(updateArchiveSectionState);
    };

    window.addEventListener('scroll', queueArchiveSectionState, { passive: true });
    window.addEventListener('resize', queueArchiveSectionState);
    queueArchiveSectionState();
  }

  const clamp = (value, min, max) => Math.min(Math.max(value, min), max);
  const overlaps = (a, b, padding = 16) => {
    return !(
      a.x + a.w + padding < b.x ||
      a.x > b.x + b.w + padding ||
      a.y + a.h + padding < b.y ||
      a.y > b.y + b.h + padding
    );
  };

  const HOME_SCATTER_BREAKPOINT = 900;
  const HOME_SCATTER_VIEWPORT_MARGIN = 18;
  const HOME_SCATTER_PATTERNS = {
    1: [
      { xSide: 'left', ySide: 'bottom', xDepth: 0.42, yDepth: 0.38 },
    ],
    2: [
      { xSide: 'left', ySide: 'top', xDepth: 0.24, yDepth: 0.3 },
      { xSide: 'right', ySide: 'bottom', xDepth: 0.5, yDepth: 0.42 },
    ],
    3: [
      { xSide: 'left', ySide: 'top', xDepth: 0.18, yDepth: 0.2 },
      { xSide: 'right', ySide: 'top', xDepth: 0.58, yDepth: 0.68 },
      { xSide: 'left', ySide: 'bottom', xDepth: 0.7, yDepth: 0.32 },
    ],
    4: [
      { xSide: 'left', ySide: 'top', xDepth: 0.16, yDepth: 0.18 },
      { xSide: 'right', ySide: 'top', xDepth: 0.64, yDepth: 0.72 },
      { xSide: 'left', ySide: 'bottom', xDepth: 0.72, yDepth: 0.42 },
      { xSide: 'right', ySide: 'bottom', xDepth: 0.2, yDepth: 0.16 },
    ],
    5: [
      { xSide: 'left', ySide: 'top', xDepth: 0.12, yDepth: 0.12 },
      { xSide: 'right', ySide: 'top', xDepth: 0.62, yDepth: 0.74 },
      { xSide: 'left', ySide: 'bottom', xDepth: 0.68, yDepth: 0.48 },
      { xSide: 'right', ySide: 'bottom', xDepth: 0.16, yDepth: 0.14 },
      { xSide: 'left', ySide: 'top', xDepth: 0.86, yDepth: 0.9 },
    ],
  };

  const interpolate = (from, to, amount) => from + (to - from) * amount;

  const horizontalViewportBounds = (gallery, itemWidth, margin = HOME_SCATTER_VIEWPORT_MARGIN) => {
    const width = gallery.clientWidth;
    const rect = gallery.getBoundingClientRect();
    const viewportWidth = window.innerWidth || document.documentElement.clientWidth || width;
    const minX = margin - rect.left;
    const maxX = viewportWidth - margin - rect.left - itemWidth;

    if (maxX <= minX) {
      const fallback = (minX + maxX) / 2;
      return { minX: fallback, maxX: fallback };
    }

    return { minX, maxX };
  };

  const axisPositionWithinSafeLanes = ({
    nearEdge,
    nearSafe,
    depth,
    jitter,
    min,
    max,
  }) => {
    const target = interpolate(nearEdge, nearSafe, depth);
    return clamp(Math.round(target + jitter), min, max);
  };

  const setupScatterGallery = (gallery) => {
    const images = Array.from(gallery.querySelectorAll('img'));
    if (!images.length) return;

    const resetImagesToFlow = () => {
      gallery.style.removeProperty('height');
      images.forEach((img) => {
        img.draggable = false;
        img.style.removeProperty('width');
        img.style.removeProperty('height');
        img.style.removeProperty('left');
        img.style.removeProperty('top');
        img.style.removeProperty('transform');
        img.style.removeProperty('z-index');
        delete img.dataset.homeScatter;
      });
    };

    const placeImages = () => {
      if (window.innerWidth <= HOME_SCATTER_BREAKPOINT) {
        resetImagesToFlow();
        return;
      }

      const width = gallery.clientWidth;
      const count = images.length;
      const margin = 16;
      const galleryRect = gallery.getBoundingClientRect();
      const viewportWidth = window.innerWidth || document.documentElement.clientWidth || width;
      const viewportHeight = window.innerHeight || document.documentElement.clientHeight || 800;
      const height = Math.max(560, Math.min(920, viewportHeight - 120));
      const safeZoneWidth = clamp(width * 0.24, 220, 360);
      const safeZoneHeight = clamp(height * 0.18, 140, 210);
      const maxBySide = (width - safeZoneWidth - margin * 4) / 2;
      const maxByRows = (height - safeZoneHeight - margin * 4) / 2;
      const sizeFromCount = count >= 5 ? 210 : count === 4 ? 225 : count === 3 ? 245 : 270;
      const baseSize = Math.max(160, Math.min(sizeFromCount, maxBySide * 1.04, maxByRows * 1.16));
      const pattern = HOME_SCATTER_PATTERNS[Math.min(count, 5)] || HOME_SCATTER_PATTERNS[5];
      const safeGapX = clamp(width * 0.012, 8, 18);
      const safeGapY = clamp(height * 0.018, 10, 18);
      const safeHalfWidth = Math.round(safeZoneWidth / 2);
      const safeCenterX = clamp(
        Math.round(viewportWidth * 0.46 - galleryRect.left),
        safeHalfWidth + margin,
        Math.max(safeHalfWidth + margin, width - safeHalfWidth - margin),
      );
      const safeLeft = safeCenterX - safeHalfWidth;
      const safeRight = safeLeft + safeZoneWidth;
      const safeCenterY = Math.round(height * 0.46);
      const safeTop = clamp(
        Math.round(safeCenterY - safeZoneHeight / 2),
        margin,
        Math.max(margin, height - safeZoneHeight - margin),
      );
      const safeBottom = safeTop + safeZoneHeight;

      gallery.style.height = `${height}px`;

      const placed = [];
      images.forEach((img, index) => {
        img.draggable = false;
        const requestedScale = Number.parseFloat(img.dataset.homeScale || '1');
        const imageScale = Number.isFinite(requestedScale) ? clamp(requestedScale, 0.45, 1.4) : 1;
        const imgW = Math.round(baseSize * imageScale);
        const imgH = imgW;
        const { minX, maxX } = horizontalViewportBounds(gallery, imgW, margin);
        const maxY = Math.max(margin, height - imgH - margin);
        const leftSafeX = clamp(safeLeft - imgW - safeGapX, minX, maxX);
        const rightSafeX = clamp(safeRight + safeGapX, minX, maxX);
        const topSafeY = clamp(safeTop - imgH - safeGapY, margin, maxY);
        const bottomSafeY = clamp(safeBottom + safeGapY, margin, maxY);
        const anchor = pattern[index] || pattern[pattern.length - 1];
        const xDepth = clamp(anchor.xDepth ?? 0.5, 0.08, 0.94);
        const yDepth = clamp(anchor.yDepth ?? 0.5, 0.08, 0.94);
        let x = axisPositionWithinSafeLanes({
          nearEdge: anchor.xSide === 'left' ? minX : maxX,
          nearSafe: anchor.xSide === 'left' ? leftSafeX : rightSafeX,
          depth: xDepth,
          jitter: 0,
          min: minX,
          max: maxX,
        });
        let y = axisPositionWithinSafeLanes({
          nearEdge: anchor.ySide === 'top' ? margin : maxY,
          nearSafe: anchor.ySide === 'top' ? topSafeY : bottomSafeY,
          depth: yDepth,
          jitter: 0,
          min: margin,
          max: maxY,
        });
        let candidate = { x, y, w: imgW, h: imgH };
        const overlapPadding = Math.max(14, Math.round(imgW * 0.08));
        const originX = x;
        const originY = y;

        for (let attempt = 0; attempt < 28 && placed.some((item) => overlaps(candidate, item, overlapPadding)); attempt += 1) {
          const shift = Math.max(18, Math.round(imgW * 0.12));
          const ring = Math.floor(attempt / 4) + 1;
          const directionX = attempt % 2 === 0 ? 1 : -1;
          const directionY = attempt % 4 < 2 ? 1 : -1;
          const nextX = clamp(originX + directionX * shift * ring, minX, maxX);
          const nextY = clamp(originY + directionY * Math.round(shift * 0.72) * ring, margin, Math.max(margin, height - imgH - margin));
          candidate = { x: nextX, y: nextY, w: imgW, h: imgH };
        }

        placed.push(candidate);

        img.style.width = `${Math.round(imgW)}px`;
        img.style.height = `${Math.round(imgH)}px`;
        img.style.left = `${Math.round(candidate.x)}px`;
        img.style.top = `${Math.round(candidate.y)}px`;
        img.style.transform = 'none';
        img.style.zIndex = String(index + 1);
        img.dataset.homeScatter = 'true';
      });

      gallery.dispatchEvent(new CustomEvent('home-scatter-placed'));
    };

    const ensurePlaced = () => {
      const unloaded = images.filter((img) => !img.complete);
      if (!unloaded.length) {
        placeImages();
        return;
      }
      let remaining = unloaded.length;
      const onLoad = () => {
        remaining -= 1;
        if (remaining <= 0) {
          placeImages();
        }
      };
      unloaded.forEach((img) => img.addEventListener('load', onLoad, { once: true }));
    };

    ensurePlaced();

    let resizeTimer = null;
    window.addEventListener('resize', () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(placeImages, 150);
    });
  };

  const setupBlueCursor = () => {
    const desktopPointer = window.matchMedia('(min-width: 901px) and (hover: hover) and (pointer: fine)');
    const pointer = { x: 0, y: 0, active: false, enabled: false };
    if (!desktopPointer.matches || prefersReducedMotion) return pointer;

    const cursor = document.createElement('div');
    cursor.className = 'home-cursor-ball';
    cursor.setAttribute('aria-hidden', 'true');
    document.body.appendChild(cursor);
    document.body.classList.add('has-home-cursor');
    pointer.enabled = true;

    window.addEventListener('pointermove', (event) => {
      pointer.x = event.clientX;
      pointer.y = event.clientY;
      pointer.active = true;
      cursor.style.left = `${event.clientX}px`;
      cursor.style.top = `${event.clientY}px`;
      cursor.classList.add('is-visible');
    }, { passive: true });

    document.documentElement.addEventListener('mouseleave', () => {
      pointer.active = false;
      cursor.classList.remove('is-visible');
    });

    window.addEventListener('blur', () => {
      pointer.active = false;
      cursor.classList.remove('is-visible');
    });

    return pointer;
  };

  const setupHomeCursorDrift = (pointer) => {
    const images = Array.from(document.querySelectorAll('.page-home .project-gallery img'));
    if (!images.length || !pointer?.enabled) return;

    const states = new Map(images.map((img) => [img, { x: 0, y: 0 }]));
    const influenceRadius = 420;
    const maximumShift = 130;
    const followAmount = 0.72;

    const resetImageDrift = (img) => {
      const state = states.get(img);
      if (!state) return;
      state.x = 0;
      state.y = 0;
      img.style.transform = 'none';
    };

    images.forEach((img) => {
      img.addEventListener('home-drift-reset', () => resetImageDrift(img));
      img.closest('.project-gallery')?.addEventListener('home-scatter-placed', () => resetImageDrift(img));
    });

    const animate = () => {
      images.forEach((img) => {
        const state = states.get(img);
        if (!state) return;

        let targetX = 0;
        let targetY = 0;
        if (pointer.active && img.dataset.homeScatter === 'true' && !img.classList.contains('is-dragging')) {
          const gallery = img.closest('.project-gallery');
          const galleryRect = gallery?.getBoundingClientRect();
          if (galleryRect) {
            const centerX = galleryRect.left + img.offsetLeft + img.offsetWidth / 2;
            const centerY = galleryRect.top + img.offsetTop + img.offsetHeight / 2;
            const deltaX = pointer.x - centerX;
            const deltaY = pointer.y - centerY;
            const distance = Math.hypot(deltaX, deltaY);
            if (distance > 0 && distance < influenceRadius) {
              const strength = 1 - distance / influenceRadius;
              targetX = clamp(deltaX * followAmount, -maximumShift, maximumShift) * strength;
              targetY = clamp(deltaY * followAmount, -maximumShift, maximumShift) * strength;
            }
          }
        }

        state.x += (targetX - state.x) * 0.065;
        state.y += (targetY - state.y) * 0.065;
        if (Math.abs(state.x) < 0.02 && Math.abs(state.y) < 0.02 && targetX === 0 && targetY === 0) {
          state.x = 0;
          state.y = 0;
          img.style.transform = 'none';
        } else if (!img.classList.contains('is-dragging')) {
          img.style.transform = `translate3d(${state.x.toFixed(2)}px, ${state.y.toFixed(2)}px, 0)`;
        }
      });
      window.requestAnimationFrame(animate);
    };

    window.requestAnimationFrame(animate);
  };

  const setupDrag = () => {
    const images = document.querySelectorAll('.page-home .project-gallery img');
    if (!images.length) return;

    let zCounter = 10;
    const clearDragging = () => {
      images.forEach((img) => {
        img.classList.remove('is-dragging');
      });
    };

    clearDragging();

    images.forEach((img) => {
      const projectUrl = img.dataset.projectUrl;
      let suppressClickUntil = 0;

      img.draggable = false;
      if (projectUrl) {
        img.tabIndex = 0;
        img.setAttribute('role', 'link');
        img.setAttribute('aria-label', `${img.alt}. Open project information.`);
        img.title = 'Click to view project information or drag to reposition';
        img.addEventListener('click', (event) => {
          if (Date.now() < suppressClickUntil) {
            event.preventDefault();
            return;
          }
          window.location.assign(projectUrl);
        });
        img.addEventListener('keydown', (event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            window.location.assign(projectUrl);
          }
        });
      }
      img.addEventListener('dragstart', (event) => event.preventDefault());
      img.addEventListener('pointerdown', (event) => {
        const gallery = img.closest('.project-gallery');
        if (!gallery) return;
        if (event.button !== 0) return;
        if (img.dataset.homeScatter !== 'true') return;

        img.setPointerCapture(event.pointerId);
        img.classList.add('is-dragging');
        img.style.zIndex = String(zCounter++);
        const galleryRect = gallery.getBoundingClientRect();
        const imgRect = img.getBoundingClientRect();
        img.style.left = `${Math.round(imgRect.left - galleryRect.left)}px`;
        img.style.top = `${Math.round(imgRect.top - galleryRect.top)}px`;
        img.style.transform = 'none';
        img.dispatchEvent(new CustomEvent('home-drift-reset'));
        const offsetX = event.clientX - imgRect.left;
        const offsetY = event.clientY - imgRect.top;
        const startX = event.clientX;
        const startY = event.clientY;
        let hasMoved = false;

        const onMove = (moveEvent) => {
          if (!hasMoved) {
            const dx = moveEvent.clientX - startX;
            const dy = moveEvent.clientY - startY;
            if (Math.hypot(dx, dy) < 5) {
              return;
            }
            hasMoved = true;
          }
          moveEvent.preventDefault();
          const width = img.offsetWidth;
          const height = img.offsetHeight;
          const { minX, maxX } = horizontalViewportBounds(gallery, width, 0);
          const maxY = Math.max(0, gallery.clientHeight - height);
          const nextX = clamp(moveEvent.clientX - galleryRect.left - offsetX, minX, maxX);
          const nextY = clamp(moveEvent.clientY - galleryRect.top - offsetY, 0, maxY);
          img.style.left = `${Math.round(nextX)}px`;
          img.style.top = `${Math.round(nextY)}px`;
        };

        const onUp = (upEvent) => {
          if (hasMoved && upEvent.type !== 'pointercancel') {
            suppressClickUntil = Date.now() + 400;
          }
          img.classList.remove('is-dragging');
          img.removeEventListener('pointermove', onMove);
          img.removeEventListener('pointerup', onUp);
          img.removeEventListener('pointercancel', onUp);
        };

        img.addEventListener('pointermove', onMove);
        img.addEventListener('pointerup', onUp);
        img.addEventListener('pointercancel', onUp);
      });
    });

    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        clearDragging();
      }
    });
  };

  const sitePointer = setupBlueCursor();
  const homeGalleries = document.querySelectorAll('.page-home .project-gallery');
  if (homeGalleries.length) {
    homeGalleries.forEach(setupScatterGallery);
    setupHomeCursorDrift(sitePointer);
    setupDrag();
  }

  // Archive: the text of an image or video (set in the CMS) next to it in the large view.
  const showLightboxCaption = (viewer, media) => {
    const source = media.closest('figure')?.querySelector('.archive-caption');
    let caption = viewer.querySelector('.lightbox-caption');
    if (source && !caption) {
      caption = document.createElement('div');
      caption.className = 'lightbox-caption';
      caption.setAttribute('aria-live', 'polite');
      viewer.querySelector('.lightbox-stage').after(caption);
    }
    if (caption) {
      caption.innerHTML = source ? source.innerHTML : '';
      caption.scrollTop = 0;
    }
    viewer.classList.toggle('has-caption', Boolean(source));
  };

  const setupLightbox = () => {
    const isDetailPage = document.body.classList.contains('page-detail');
    const isArchivePage = document.body.classList.contains('page-archive');
    if (!isDetailPage && !isArchivePage) return;

    const selector = isDetailPage
      ? '.detail-gallery img'
      : '.archive-entry-gallery img';
    const images = Array.from(document.querySelectorAll(selector));
    if (!images.length) return;

    const lightbox = document.createElement('div');
    lightbox.className = 'image-lightbox';
    lightbox.setAttribute('role', 'dialog');
    lightbox.setAttribute('aria-modal', 'true');
    lightbox.setAttribute('aria-label', 'Project image viewer');
    lightbox.setAttribute('aria-hidden', 'true');
    lightbox.inert = true;
    lightbox.innerHTML = `
      <button class="lightbox-close" type="button" aria-label="Close image viewer"><span aria-hidden="true">×</span></button>
      <div class="lightbox-toolbar lightbox-zoom" role="group" aria-label="Zoom">
        <button class="lightbox-tool" type="button" data-zoom="out" aria-label="Zoom out">-</button>
        <button class="lightbox-tool lightbox-zoom-level" type="button" data-zoom="reset" aria-label="Reset zoom">100%</button>
        <button class="lightbox-tool" type="button" data-zoom="in" aria-label="Zoom in">+</button>
      </div>
      <button class="lightbox-control lightbox-control--prev" type="button" aria-label="Previous image">
        <span aria-hidden="true">&lt;</span>
      </button>
      <div class="lightbox-stage">
        <img alt="Enlarged project image">
      </div>
      <button class="lightbox-control lightbox-control--next" type="button" aria-label="Next image">
        <span aria-hidden="true">&gt;</span>
      </button>
    `;
    document.body.appendChild(lightbox);
    const lightboxImg = lightbox.querySelector('img');
    const stage = lightbox.querySelector('.lightbox-stage');
    const closeButton = lightbox.querySelector('.lightbox-close');
    const prevButton = lightbox.querySelector('.lightbox-control--prev');
    const nextButton = lightbox.querySelector('.lightbox-control--next');
    const zoomLevel = lightbox.querySelector('.lightbox-zoom-level');
    const maxImageScale = 4;
    let currentIndex = 0;
    let lastFocusedElement = null;
    let swipeStart = null;
    let suppressImageClick = false;
    let imageScale = 1;
    let imageTranslate = { x: 0, y: 0 };
    let panStart = null;
    let pinchStart = null;
    let wheelTargetScale = null;
    let wheelAnchor = { x: 0, y: 0 };
    let wheelFrame = 0;
    let gestureStartScale = null;
    const activeLightboxPointers = new Map();
    const touchLightboxQuery = window.matchMedia('(hover: none), (pointer: coarse)');

    const isOpen = () => lightbox.classList.contains('is-visible');
    const clamp = (value, min, max) => Math.min(Math.max(value, min), max);
    const pointerDistance = (first, second) => Math.hypot(first.x - second.x, first.y - second.y);
    const clampImageTranslate = () => {
      if (imageScale <= 1.01) {
        imageTranslate = { x: 0, y: 0 };
        return;
      }
      const maxX = Math.max(0, (lightboxImg.offsetWidth * (imageScale - 1)) / 2);
      const maxY = Math.max(0, (lightboxImg.offsetHeight * (imageScale - 1)) / 2);
      imageTranslate = {
        x: clamp(imageTranslate.x, -maxX, maxX),
        y: clamp(imageTranslate.y, -maxY, maxY),
      };
    };
    const applyImageTransform = () => {
      const isZoomed = imageScale > 1.01;
      clampImageTranslate();
      lightboxImg.style.transform = isZoomed
        ? `translate3d(${imageTranslate.x}px, ${imageTranslate.y}px, 0) scale(${imageScale})`
        : '';
      lightbox.classList.toggle('is-image-zoomed', isZoomed);
      if (zoomLevel) zoomLevel.textContent = `${Math.round(imageScale * 100)}%`;
    };
    const resetImageTransform = () => {
      if (wheelFrame) window.cancelAnimationFrame(wheelFrame);
      wheelFrame = 0;
      wheelTargetScale = null;
      gestureStartScale = null;
      imageScale = 1;
      imageTranslate = { x: 0, y: 0 };
      panStart = null;
      pinchStart = null;
      activeLightboxPointers.clear();
      applyImageTransform();
    };
    const syncLightboxViewport = () => {
      lightbox.classList.toggle('is-touch-viewer', touchLightboxQuery.matches);
    };
    const zoomAt = (clientX, clientY, nextScale) => {
      const clampedScale = clamp(nextScale, 1, maxImageScale);
      if (Math.abs(clampedScale - imageScale) < 0.01) return;
      const rect = lightboxImg.getBoundingClientRect();
      const originX = clientX - (rect.left + rect.width / 2);
      const originY = clientY - (rect.top + rect.height / 2);
      const scaleRatio = clampedScale / imageScale;
      imageTranslate = {
        x: imageTranslate.x * scaleRatio - originX * (scaleRatio - 1),
        y: imageTranslate.y * scaleRatio - originY * (scaleRatio - 1),
      };
      imageScale = clampedScale;
      applyImageTransform();
    };

    const close = () => {
      if (typeof endSwap === 'function') endSwap();
      lightbox.classList.remove('is-visible');
      lightbox.setAttribute('aria-hidden', 'true');
      lightbox.inert = true;
      resetImageTransform();
      lightboxImg.removeAttribute('src');
      document.body.classList.remove('overlay-open');
      if (lastFocusedElement instanceof HTMLElement) {
        lastFocusedElement.focus();
      }
      lastFocusedElement = null;
    };

    // Switching images with the arrows: the old image dissolves away with the threshold effect
    // (dark parts first) while the new one grows in from its brightest parts. It is drawn by the
    // graphics card (WebGL) in one layer, so nothing flickers. The two images before and after the
    // current one are always loaded and decoded, with a texture-sized copy ready, so the
    // transition starts straight away.
    const TEXTURE_MAX = 1600;
    const SWAP_DURATION = 620;
    const loaded = new Map();
    const makeSmall = (entry) => {
      if (entry.small || !entry.image.naturalWidth) return entry.small;
      const scale = Math.min(1, TEXTURE_MAX / Math.max(entry.image.naturalWidth, entry.image.naturalHeight));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(entry.image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(entry.image.naturalHeight * scale));
      canvas.getContext('2d').drawImage(entry.image, 0, 0, canvas.width, canvas.height);
      entry.small = canvas;
      return canvas;
    };
    const entryFor = (src) => {
      if (!loaded.has(src)) {
        const image = new Image();
        image.decoding = 'async';
        image.src = src;
        const entry = { image, small: null };
        entry.ready = image.decode()
          .catch(() => new Promise((resolve) => { if (image.complete) resolve(); else image.addEventListener('load', resolve, { once: true }); }))
          .then(() => {
            const idle = window.requestIdleCallback || ((callback) => window.setTimeout(callback, 30));
            idle(() => makeSmall(entry));
          })
          .catch(() => {});
        loaded.set(src, entry);
      }
      return loaded.get(src);
    };
    const preloadAround = (index) => {
      [0, 1, -1, 2, -2].forEach((offset) => {
        entryFor(images[(index + offset + images.length) % images.length].src);
      });
    };

    let swapGl = null;
    const setupSwapGl = () => {
      if (swapGl !== null) return swapGl;
      swapGl = false;
      const canvas = document.createElement('canvas');
      canvas.className = 'lightbox-swap-canvas';
      const gl = canvas.getContext('webgl', { premultipliedAlpha: false, alpha: true });
      if (!gl) return swapGl;
      const compile = (type, source) => {
        const shader = gl.createShader(type);
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        return shader;
      };
      const program = gl.createProgram();
      gl.attachShader(program, compile(gl.VERTEX_SHADER, 'attribute vec2 p; void main(){ gl_Position = vec4(p, 0.0, 1.0); }'));
      gl.attachShader(program, compile(gl.FRAGMENT_SHADER, `
        precision mediump float;
        uniform sampler2D uOld; uniform sampler2D uNew;
        uniform vec4 rOld; uniform vec4 rNew; uniform vec2 res; uniform float t;
        const float soft = 0.14;
        float inside(vec2 uv) { return step(0.0, uv.x) * step(0.0, uv.y) * step(uv.x, 1.0) * step(uv.y, 1.0); }
        void main() {
          vec2 f = vec2(gl_FragCoord.x, res.y - gl_FragCoord.y);
          vec2 uo = (f - rOld.xy) / rOld.zw;
          vec2 un = (f - rNew.xy) / rNew.zw;
          vec4 co = texture2D(uOld, clamp(uo, 0.0, 1.0));
          vec4 cn = texture2D(uNew, clamp(un, 0.0, 1.0));
          vec3 w = vec3(0.2126, 0.7152, 0.0722);
          float lo = dot(co.rgb, w);
          float ln = dot(cn.rgb, w);
          float to = t * (1.0 + 2.0 * soft) - soft;
          float tn = (1.0 - t) * (1.0 + 2.0 * soft) - soft;
          float ao = inside(uo) * smoothstep(to - soft, to + soft, lo);
          float an = inside(un) * smoothstep(tn - soft, tn + soft, ln);
          float a = an + ao * (1.0 - an);
          vec3 c = a > 0.0 ? (cn.rgb * an + co.rgb * ao * (1.0 - an)) / a : vec3(0.0);
          gl_FragColor = vec4(c, a);
        }`));
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return swapGl;
      gl.useProgram(program);
      const buffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      const loc = gl.getAttribLocation(program, 'p');
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      const texture = (unit) => {
        const tex = gl.createTexture();
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        return tex;
      };
      const textures = [texture(0), texture(1)];
      gl.uniform1i(gl.getUniformLocation(program, 'uOld'), 0);
      gl.uniform1i(gl.getUniformLocation(program, 'uNew'), 1);
      const u = (name) => gl.getUniformLocation(program, name);
      swapGl = { canvas, gl, textures, uOldRect: u('rOld'), uNewRect: u('rNew'), uRes: u('res'), uT: u('t') };
      lightbox.appendChild(canvas);
      return swapGl;
    };

    let swapFrame = 0;
    let swapToken = 0;
    const endSwap = () => {
      window.cancelAnimationFrame(swapFrame);
      lightboxImg.style.visibility = '';
      if (swapGl) swapGl.canvas.classList.remove('is-active');
    };
    const thresholdSwap = (oldRect, oldEntry, nextEntry) => {
      const token = ++swapToken;
      endSwap();
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      const swap = setupSwapGl();
      if (!swap || !oldRect.width) return;
      lightboxImg.style.visibility = 'hidden';
      const start = () => {
        if (token !== swapToken) return;
        const oldSource = makeSmall(oldEntry);
        const newSource = makeSmall(nextEntry);
        const newRect = lightboxImg.getBoundingClientRect();
        if (!oldSource || !newSource || !newRect.width) { endSwap(); return; }
        const { gl, canvas } = swap;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = Math.round(window.innerWidth * dpr);
        canvas.height = Math.round(window.innerHeight * dpr);
        gl.viewport(0, 0, canvas.width, canvas.height);
        [oldSource, newSource].forEach((source, unit) => {
          gl.activeTexture(gl.TEXTURE0 + unit);
          gl.bindTexture(gl.TEXTURE_2D, swap.textures[unit]);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
        });
        const rect = (r) => [r.left * dpr, r.top * dpr, r.width * dpr, r.height * dpr];
        gl.uniform4fv(swap.uOldRect, rect(oldRect));
        gl.uniform4fv(swap.uNewRect, rect(newRect));
        gl.uniform2f(swap.uRes, canvas.width, canvas.height);
        const draw = (t) => {
          gl.uniform1f(swap.uT, t);
          gl.clearColor(0, 0, 0, 0);
          gl.clear(gl.COLOR_BUFFER_BIT);
          gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        };
        draw(0);
        canvas.classList.add('is-active');
        const startTime = performance.now();
        const tick = (now) => {
          if (token !== swapToken) return;
          const progress = Math.min(1, (now - startTime) / SWAP_DURATION);
          draw(0.5 - Math.cos(Math.PI * progress) / 2);
          if (progress >= 1) { endSwap(); return; }
          swapFrame = window.requestAnimationFrame(tick);
        };
        swapFrame = window.requestAnimationFrame(tick);
      };
      Promise.all([oldEntry.ready, nextEntry.ready]).then(() => {
        if (lightboxImg.complete && lightboxImg.naturalWidth) window.requestAnimationFrame(start);
        else lightboxImg.addEventListener('load', () => window.requestAnimationFrame(start), { once: true });
      });
      // Never leave the image hidden for long if something goes wrong.
      window.setTimeout(() => { if (token === swapToken && !swap.canvas.classList.contains('is-active')) endSwap(); }, 1500);
    };

    const showAt = (index) => {
      if (!images.length) return;
      const wasOpen = isOpen();
      if (!wasOpen) {
        lastFocusedElement = document.activeElement;
      }
      currentIndex = (index + images.length) % images.length;
      const img = images[currentIndex];
      const previousSrc = lightboxImg.src;
      const previousRect = lightboxImg.getBoundingClientRect();
      preloadAround(currentIndex);
      if (wasOpen && previousSrc && previousSrc !== img.src) {
        thresholdSwap(previousRect, entryFor(previousSrc), entryFor(img.src));
      }
      resetImageTransform();
      showLightboxCaption(lightbox, img);
      lightboxImg.src = img.src;
      lightboxImg.alt = img.alt || (isArchivePage ? 'Archive image' : 'Project image');
      lightbox.classList.add('is-visible');
      lightbox.setAttribute('aria-hidden', 'false');
      lightbox.inert = false;
      document.body.classList.add('overlay-open');
      if (!wasOpen) {
        // Focus the viewer itself (not the close button), so using the arrow keys never
        // shows the keyboard focus ring on the ×.
        lightbox.tabIndex = -1;
        window.requestAnimationFrame(() => lightbox.focus({ preventScroll: true }));
      }
    };

    images.forEach((img, index) => {
      img.tabIndex = 0;
      img.setAttribute('role', 'button');
      img.setAttribute('aria-label', `${img.alt || 'Project image'}. Open larger image.`);
      img.addEventListener('click', () => {
        showAt(index);
      });
      img.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          showAt(index);
        }
      });
    });

    closeButton.addEventListener('click', (event) => {
      event.stopPropagation();
      close();
    });

    prevButton.addEventListener('click', (event) => {
      event.stopPropagation();
      showAt(currentIndex - 1);
      lightbox.focus({ preventScroll: true });
    });

    nextButton.addEventListener('click', (event) => {
      event.stopPropagation();
      showAt(currentIndex + 1);
      lightbox.focus({ preventScroll: true });
    });

    stage.addEventListener('pointerdown', (event) => {
      if (event.target.closest('button, input, label, a')) return;
      activeLightboxPointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      suppressImageClick = false;
      if (
        typeof stage.hasPointerCapture === 'function'
        && typeof stage.setPointerCapture === 'function'
        && !stage.hasPointerCapture(event.pointerId)
      ) {
        stage.setPointerCapture(event.pointerId);
      }
      if (activeLightboxPointers.size === 1 && imageScale <= 1.01) {
        swipeStart = {
          pointerId: event.pointerId,
          x: event.clientX,
          y: event.clientY,
        };
      } else if (activeLightboxPointers.size === 1) {
        panStart = {
          pointerId: event.pointerId,
          x: event.clientX,
          y: event.clientY,
          translateX: imageTranslate.x,
          translateY: imageTranslate.y,
        };
      }
      if (activeLightboxPointers.size === 2) {
        const points = Array.from(activeLightboxPointers.values());
        pinchStart = {
          distance: pointerDistance(points[0], points[1]),
          scale: imageScale,
        };
        panStart = null;
        swipeStart = null;
        suppressImageClick = true;
      }
    });

    stage.addEventListener('pointermove', (event) => {
      if (!activeLightboxPointers.has(event.pointerId)) return;
      activeLightboxPointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (pinchStart && activeLightboxPointers.size >= 2) {
        const points = Array.from(activeLightboxPointers.values());
        const distance = pointerDistance(points[0], points[1]);
        if (pinchStart.distance > 0) {
          // Dampen the finger spread a little so pinching feels calmer on phones.
          const ratio = Math.pow(distance / pinchStart.distance, 0.7);
          imageScale = clamp(pinchStart.scale * ratio, 1, maxImageScale);
          applyImageTransform();
          suppressImageClick = true;
          event.preventDefault();
        }
        return;
      }
      if (panStart && event.pointerId === panStart.pointerId && imageScale > 1.01) {
        imageTranslate = {
          x: panStart.translateX + event.clientX - panStart.x,
          y: panStart.translateY + event.clientY - panStart.y,
        };
        applyImageTransform();
        suppressImageClick = true;
        event.preventDefault();
        return;
      }
      if (!swipeStart || event.pointerId !== swipeStart.pointerId || imageScale > 1.01) return;
      const deltaX = event.clientX - swipeStart.x;
      const deltaY = event.clientY - swipeStart.y;
      if (Math.abs(deltaX) > 12 && Math.abs(deltaX) > Math.abs(deltaY)) {
        event.preventDefault();
      }
    });

    const finishSwipe = (event) => {
      const wasPinching = Boolean(pinchStart);
      const wasPanning = Boolean(panStart && event.pointerId === panStart.pointerId);
      activeLightboxPointers.delete(event.pointerId);
      if (wasPinching) {
        pinchStart = null;
        panStart = null;
        swipeStart = null;
        suppressImageClick = true;
        if (imageScale < 1.04) {
          imageScale = 1;
          applyImageTransform();
        }
        if (typeof stage.hasPointerCapture === 'function' && stage.hasPointerCapture(event.pointerId)) {
          stage.releasePointerCapture(event.pointerId);
        }
        window.setTimeout(() => {
          suppressImageClick = false;
        }, 350);
        return;
      }
      if (wasPanning) {
        panStart = null;
        suppressImageClick = true;
        if (typeof stage.hasPointerCapture === 'function' && stage.hasPointerCapture(event.pointerId)) {
          stage.releasePointerCapture(event.pointerId);
        }
        window.setTimeout(() => {
          suppressImageClick = false;
        }, 350);
        return;
      }
      if (!swipeStart || event.pointerId !== swipeStart.pointerId) {
        panStart = null;
        if (typeof stage.hasPointerCapture === 'function' && stage.hasPointerCapture(event.pointerId)) {
          stage.releasePointerCapture(event.pointerId);
        }
        return;
      }
      const deltaX = event.clientX - swipeStart.x;
      const deltaY = event.clientY - swipeStart.y;
      swipeStart = null;
      if (typeof stage.hasPointerCapture === 'function' && stage.hasPointerCapture(event.pointerId)) {
        stage.releasePointerCapture(event.pointerId);
      }
      if (imageScale > 1.01) return;
      if (Math.abs(deltaX) < 48 || Math.abs(deltaX) < Math.abs(deltaY) * 1.15) return;
      suppressImageClick = true;
      showAt(currentIndex + (deltaX < 0 ? 1 : -1));
      window.setTimeout(() => {
        suppressImageClick = false;
      }, 350);
    };

    stage.addEventListener('pointerup', finishSwipe);
    stage.addEventListener('pointercancel', (event) => {
      activeLightboxPointers.delete(event.pointerId);
      panStart = null;
      swipeStart = null;
      pinchStart = null;
    });

    // Smooth wheel / trackpad zoom: every event nudges a target scale in proportion
    // to how far the wheel or trackpad actually moved, and the image eases towards
    // that target frame by frame. This keeps fast trackpads from jumping in big steps.
    const stepWheelZoom = () => {
      wheelFrame = 0;
      if (wheelTargetScale === null || !isOpen()) {
        wheelTargetScale = null;
        return;
      }
      const diff = wheelTargetScale - imageScale;
      if (Math.abs(diff) < 0.004) {
        zoomAt(wheelAnchor.x, wheelAnchor.y, wheelTargetScale);
        wheelTargetScale = null;
        return;
      }
      zoomAt(wheelAnchor.x, wheelAnchor.y, imageScale + diff * 0.2);
      wheelFrame = window.requestAnimationFrame(stepWheelZoom);
    };
    const zoomTowards = (clientX, clientY, nextScale) => {
      wheelTargetScale = clamp(nextScale, 1, maxImageScale);
      wheelAnchor = { x: clientX, y: clientY };
      if (!wheelFrame) wheelFrame = window.requestAnimationFrame(stepWheelZoom);
    };

    stage.addEventListener('wheel', (event) => {
      if (!isOpen()) return;
      event.preventDefault();
      if (gestureStartScale !== null) return;
      let delta = event.deltaY;
      if (event.deltaMode === 1) delta *= 16;
      if (event.deltaMode === 2) delta *= window.innerHeight;
      // Trackpad pinch arrives as ctrl+wheel with small deltas; scroll wheels and
      // two-finger scrolling send larger ones, so they get a gentler factor.
      const sensitivity = event.ctrlKey ? 0.0045 : 0.0012;
      delta = clamp(delta, -120, 120);
      const base = wheelTargetScale === null ? imageScale : wheelTargetScale;
      zoomTowards(event.clientX, event.clientY, base * Math.exp(-delta * sensitivity));
    }, { passive: false });

    // Desktop Safari reports trackpad pinches as gesture events instead of wheel events.
    stage.addEventListener('gesturestart', (event) => {
      if (!isOpen() || activeLightboxPointers.size > 0) return;
      event.preventDefault();
      gestureStartScale = imageScale;
    });
    stage.addEventListener('gesturechange', (event) => {
      if (gestureStartScale === null) return;
      event.preventDefault();
      const dampened = Math.pow(event.scale || 1, 0.6);
      zoomTowards(event.clientX, event.clientY, gestureStartScale * dampened);
    });
    stage.addEventListener('gestureend', (event) => {
      if (gestureStartScale === null) return;
      event.preventDefault();
      gestureStartScale = null;
    });

    lightboxImg.addEventListener('click', (event) => {
      event.stopPropagation();
      if (suppressImageClick) {
        suppressImageClick = false;
        return;
      }
      if (imageScale > 1.01) {
        resetImageTransform();
      } else {
        zoomAt(event.clientX, event.clientY, touchLightboxQuery.matches ? 2.4 : 2.8);
      }
    });

    // Zoom buttons scale around the centre of the image.
    const zoomFromCentre = (factor) => {
      wheelTargetScale = null;
      const rect = lightboxImg.getBoundingClientRect();
      zoomAt(rect.left + rect.width / 2, rect.top + rect.height / 2, imageScale * factor);
    };
    lightbox.querySelectorAll('[data-zoom]').forEach((button) => {
      button.addEventListener('click', (event) => {
        event.stopPropagation();
        const action = button.dataset.zoom;
        if (action === 'in') zoomFromCentre(1.5);
        if (action === 'out') zoomFromCentre(1 / 1.5);
        if (action === 'reset') resetImageTransform();
      });
    });

    lightbox.addEventListener('click', (event) => {
      if (event.target === lightbox) close();
    });
    document.addEventListener('keydown', (event) => {
      if (!isOpen()) return;
      if (event.key === 'Escape') {
        close();
      }
      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        showAt(currentIndex - 1);
      }
      if (event.key === 'ArrowRight') {
        event.preventDefault();
        showAt(currentIndex + 1);
      }
      if (event.key === '+' || event.key === '=') zoomFromCentre(1.5);
      if (event.key === '-') zoomFromCentre(1 / 1.5);
      if (event.key === '0') resetImageTransform();
      if (event.key === 'Tab') {
        const focusable = Array.from(lightbox.querySelectorAll('button, input')).filter((element) => !element.disabled);
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    });
    syncLightboxViewport();
    if (typeof touchLightboxQuery.addEventListener === 'function') {
      touchLightboxQuery.addEventListener('change', syncLightboxViewport);
    } else if (typeof touchLightboxQuery.addListener === 'function') {
      touchLightboxQuery.addListener(syncLightboxViewport);
    }
  };

  const setupPdfOverlay = () => {
    if (!document.body.classList.contains('page-detail')) return;
    const pdfLinks = Array.from(document.querySelectorAll('.detail-files a[href$=".pdf"], .detail-files a[href$=".PDF"]'));
    if (!pdfLinks.length) return;
    // Phones and tablets only show the first page of a PDF inside an iframe,
    // so there the link opens the PDF in the browser's own viewer instead.
    const touchDevice = window.matchMedia('(max-width: 900px), (hover: none), (pointer: coarse)');
    if (touchDevice.matches) return;

    const overlay = document.createElement('div');
    overlay.className = 'pdf-lightbox';
    overlay.setAttribute('aria-hidden', 'true');
    overlay.inert = true;
    overlay.innerHTML = `
      <div class="pdf-lightbox__panel" role="dialog" aria-modal="true" aria-label="PDF preview">
        <button class="pdf-lightbox__close" type="button" aria-label="Close PDF">Close</button>
        <iframe class="pdf-lightbox__frame" title="PDF preview"></iframe>
      </div>
    `;
    document.body.appendChild(overlay);

    const frame = overlay.querySelector('.pdf-lightbox__frame');
    const closeButton = overlay.querySelector('.pdf-lightbox__close');
    let lastFocusedElement = null;

    const isOpen = () => overlay.classList.contains('is-visible');

    const open = (href, label) => {
      lastFocusedElement = document.activeElement;
      frame.src = href;
      frame.setAttribute('title', label || 'PDF preview');
      overlay.classList.add('is-visible');
      overlay.setAttribute('aria-hidden', 'false');
      overlay.inert = false;
      document.body.classList.add('overlay-open');
      window.requestAnimationFrame(() => closeButton.focus());
    };

    const close = () => {
      overlay.classList.remove('is-visible');
      overlay.setAttribute('aria-hidden', 'true');
      overlay.inert = true;
      frame.removeAttribute('src');
      document.body.classList.remove('overlay-open');
      if (lastFocusedElement instanceof HTMLElement) {
        lastFocusedElement.focus();
      }
      lastFocusedElement = null;
    };

    pdfLinks.forEach((link) => {
      link.addEventListener('click', (event) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        open(link.href, link.textContent.trim());
      });
    });

    closeButton.addEventListener('click', (event) => {
      event.stopPropagation();
      close();
    });

    overlay.addEventListener('click', (event) => {
      if (event.target === overlay) close();
    });

    document.addEventListener('keydown', (event) => {
      if (!isOpen()) return;
      if (event.key === 'Escape') {
        close();
      }
      if (event.key === 'Tab') {
        event.preventDefault();
        closeButton.focus();
      }
    });
  };

  const setupAboutPortraitReveal = () => {
    const portrait = document.querySelector('.page-about .about-portrait');
    if (!portrait) return;
    const touchPortrait = window.matchMedia('(hover: none), (pointer: coarse)');
    if (touchPortrait.matches) {
      portrait.classList.remove('is-revealing');
      document.body.classList.remove('about-cursor-hidden');
      return;
    }

    const updatePosition = (event) => {
      const rect = portrait.getBoundingClientRect();
      const x = clamp(event.clientX - rect.left, 0, rect.width);
      const y = clamp(event.clientY - rect.top, 0, rect.height);
      portrait.style.setProperty('--about-reveal-x', `${Math.round(x)}px`);
      portrait.style.setProperty('--about-reveal-y', `${Math.round(y)}px`);
      portrait.classList.add('is-revealing');
      document.body.classList.add('about-cursor-hidden');
    };

    const resetPosition = () => {
      portrait.classList.remove('is-revealing');
      document.body.classList.remove('about-cursor-hidden');
      portrait.style.setProperty('--about-reveal-x', '50%');
      portrait.style.setProperty('--about-reveal-y', '50%');
    };

    portrait.addEventListener('pointerenter', updatePosition);
    portrait.addEventListener('pointermove', updatePosition);
    portrait.addEventListener('pointerleave', resetPosition);
    portrait.addEventListener('blur', resetPosition);
    portrait.addEventListener('focus', () => {
      portrait.style.setProperty('--about-reveal-x', '50%');
      portrait.style.setProperty('--about-reveal-y', '50%');
    });

    resetPosition();
  };

  const setupFooterVisibility = () => {
    const footer = document.querySelector('.site-footer');
    if (!footer) return;
    footer.classList.add('is-visible');
    footer.inert = false;
    footer.setAttribute('aria-hidden', 'false');
  };

  const setupArchiveHeaderVisibility = () => {
    if (!document.body.classList.contains('page-archive')) return;
    const header = document.querySelector('.archive-intro');
    if (!header) return;

    let lastScrollY = Math.max(window.scrollY, 0);
    let framePending = false;

    const update = () => {
      const currentScrollY = Math.max(window.scrollY, 0);
      const delta = currentScrollY - lastScrollY;

      if (currentScrollY <= 12 || delta < -2) {
        document.body.classList.remove('archive-header-hidden');
      } else if (currentScrollY > 36 && delta > 2) {
        document.body.classList.add('archive-header-hidden');
      }

      lastScrollY = currentScrollY;
      framePending = false;
    };

    window.addEventListener('scroll', () => {
      if (framePending) return;
      framePending = true;
      window.requestAnimationFrame(update);
    }, { passive: true });
  };

  const setupProjectsViewToggle = () => {
    const projectsList = document.querySelector('[data-projects-list]');
    const buttons = Array.from(document.querySelectorAll('[data-projects-view]'));
    if (!projectsList || !buttons.length) return;

    const setView = (view) => {
      projectsList.dataset.view = view;
      buttons.forEach((button) => {
        const isActive = button.dataset.projectsView === view;
        button.classList.toggle('is-active', isActive);
        button.setAttribute('aria-pressed', String(isActive));
      });
      window.dispatchEvent(new Event('portfolio:layoutchange'));
    };

    buttons.forEach((button) => {
      button.addEventListener('click', () => setView(button.dataset.projectsView));
    });
  };

  const setupWidowPrevention = () => {
    // Short labels (homepage lists, overview, tags, titles): keep each phrase together, so a line
    // only breaks at a comma or a dash, e.g. "Antwerp Art Weekend —" / "Monar x UGG" and
    // "LUCA, Visual Design," / "Graphic Design". Phrases longer than 4 words may still break.
    const keepPhrases = (text) => text
      .split(/(,\s+|\s+[—–-]\s+)/u)
      .map((part, index) => {
        if (index % 2 === 1) return part.replace(/^\s+/u, ' ').replace(/\s+$/u, ' ');
        const words = part.trim().split(/\s+/u);
        return words.length <= 4 ? part.replace(/\s+/gu, ' ') : part;
      })
      .join('');
    document.querySelectorAll([
      '.home-information li',
      '.home-information li span',
      '.home-information li a',
      '.home-project-link span',
      '.project-overview-label > span',
      '.project-tags li',
      '.rail-current-label',
      '.project-step-label',
    ].join(', ')).forEach((label) => {
      label.childNodes.forEach((node) => {
        if (node.nodeType === Node.TEXT_NODE && node.nodeValue.trim()) node.nodeValue = keepPhrases(node.nodeValue);
      });
    });

    const textBlocks = document.querySelectorAll('p, .project-summary, .project-overview-summary, .site-footer-copy > div');
    textBlocks.forEach((block) => {
      const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
      const textNodes = [];
      let currentNode = walker.nextNode();
      while (currentNode) {
        if (currentNode.nodeValue?.trim()) textNodes.push(currentNode);
        currentNode = walker.nextNode();
      }

      for (let index = textNodes.length - 1; index >= 0; index -= 1) {
        const node = textNodes[index];
        const value = node.nodeValue || '';
        const finalWords = value.match(/(\S+)(\s+)(\S+)(\s*)$/u);
        if (!finalWords) continue;
        const start = finalWords.index ?? 0;
        node.nodeValue = `${value.slice(0, start)}${finalWords[1]}\u00A0${finalWords[3]}${finalWords[4]}`;
        break;
      }
    });
  };

  const setupHomeProjectGrid = () => {
    const grid = document.getElementById('project-grid');
    const toggle = document.querySelector('.home-overview-toggle');
    if (!grid || !toggle) return;

    const setOpen = (open) => {
      grid.hidden = !open;
      toggle.setAttribute('aria-expanded', String(open));
      toggle.textContent = open ? 'Close overview' : 'Overview';

      window.dispatchEvent(new Event('portfolio:layoutchange'));
    };

    toggle.addEventListener('click', () => {
      const open = grid.hidden;
      setOpen(open);
      if (!open && window.location.hash === '#project-grid') {
        window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);
      }
    });

    window.addEventListener('hashchange', () => {
      if (window.location.hash === '#project-grid') setOpen(true);
    });

    setOpen(window.location.hash === '#project-grid');
  };

  const setupHomeProjectPreviews = () => {
    const links = Array.from(document.querySelectorAll('[data-home-project]'));
    if (!links.length) return;
    // Phones, touch screens and narrow windows (same query as the mobile homepage in style.css):
    // the previews follow the scroll position. Elsewhere they follow the mouse.
    const scrollMode = window.matchMedia('(max-width: 900px), (hover: none), (pointer: coarse)');

    let activeLink = null;
    let activePreview = null;
    let activeIndex = 0;
    let rotationTimer = null;

    const stopRotation = () => {
      if (rotationTimer) window.clearInterval(rotationTimer);
      rotationTimer = null;
    };

    const showImage = (index) => {
      if (!activePreview) return;
      const images = Array.from(activePreview.querySelectorAll('img'));
      if (!images.length) return;
      activeIndex = (index + images.length) % images.length;
      images.forEach((image, imageIndex) => {
        image.classList.toggle('is-current', imageIndex === activeIndex);
      });
    };

    // Previews ease in after a short pause, and moving from one project to the next
    // crossfades (the old image stays underneath until the new one is in), so quick
    // movements over the list no longer make the images jump.
    const enterDelay = 90;
    const leaveDelay = 140;
    const crossfadeTime = 650;
    let enterTimer = null;
    let leaveTimer = null;

    const clearTimers = () => {
      window.clearTimeout(enterTimer);
      window.clearTimeout(leaveTimer);
      enterTimer = null;
      leaveTimer = null;
    };

    const releasePreview = (preview, { keepUnderneath = false } = {}) => {
      if (!preview) return;
      if (keepUnderneath) {
        // Freeze the preview at its current opacity (it may still be fading in) and keep it
        // under the next one until that has faded in, so nothing flashes in between.
        preview.style.opacity = window.getComputedStyle(preview).opacity;
        preview.classList.remove('is-visible');
        preview.classList.add('is-leaving');
        window.setTimeout(() => {
          if (preview === activePreview) return;
          preview.classList.remove('is-leaving');
          preview.style.removeProperty('opacity');
          preview.querySelectorAll('img').forEach((image) => image.classList.remove('is-current'));
        }, crossfadeTime);
      } else {
        preview.classList.remove('is-visible');
        window.setTimeout(() => {
          if (preview === activePreview) return;
          preview.querySelectorAll('img').forEach((image) => image.classList.remove('is-current'));
        }, crossfadeTime);
      }
    };

    // Show a preview only once its first image is loaded, so it never fades in empty.
    const whenFirstImageReady = (preview, callback) => {
      const first = preview.querySelector('img');
      if (!first || (first.complete && first.naturalWidth)) {
        callback();
        return;
      }
      first.loading = 'eager';
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        callback();
      };
      first.addEventListener('load', finish, { once: true });
      first.addEventListener('error', finish, { once: true });
      window.setTimeout(finish, 1200);
    };

    // Warm up the first image of every project once the page has loaded.
    window.addEventListener('load', () => {
      if (scrollMode.matches) return; // there, images load as you get close (see updateFromScroll)
      const warmUp = () => links.forEach((link) => {
        const preview = document.querySelector(`[data-home-preview="${CSS.escape(link.dataset.homeProject)}"]`);
        const first = preview?.querySelector('img');
        if (first) first.loading = 'eager';
      });
      if ('requestIdleCallback' in window) window.requestIdleCallback(warmUp);
      else window.setTimeout(warmUp, 800);
    });

    const deactivate = () => {
      stopRotation();
      activeLink?.classList.remove('is-active');
      releasePreview(activePreview);
      activeLink = null;
      activePreview = null;
      document.body.classList.remove('home-preview-active');
    };

    const activate = (link) => {
      const projectId = link.dataset.homeProject;
      const preview = document.querySelector(`[data-home-preview="${CSS.escape(projectId)}"]`);
      if (!preview || activeLink === link) return;
      stopRotation();
      const previousPreview = activePreview;
      activeLink?.classList.remove('is-active');
      releasePreview(previousPreview, { keepUnderneath: true });
      activeLink = link;
      activePreview = preview;
      activeIndex = 0;
      preview.classList.remove('is-leaving');
      preview.style.removeProperty('opacity');
      link.classList.add('is-active');
      document.body.classList.add('home-preview-active');
      showImage(0);
      whenFirstImageReady(preview, () => {
        if (activePreview === preview) preview.classList.add('is-visible');
      });
      if (preview.querySelectorAll('img').length > 1) {
        rotationTimer = window.setInterval(() => showImage(activeIndex + 1), 2400);
      }
    };

    const scheduleActivate = (link) => {
      clearTimers();
      // Already showing a project: switch right away (it crossfades); otherwise wait a moment.
      const delay = activeLink ? 0 : enterDelay;
      enterTimer = window.setTimeout(() => activate(link), delay);
    };

    const scheduleDeactivate = () => {
      window.clearTimeout(enterTimer);
      window.clearTimeout(leaveTimer);
      leaveTimer = window.setTimeout(deactivate, leaveDelay);
    };

    const onHover = (callback) => () => { if (!scrollMode.matches) callback(); };
    links.forEach((link) => {
      link.addEventListener('pointerenter', onHover(() => scheduleActivate(link)));
      link.addEventListener('pointerleave', onHover(scheduleDeactivate));
      link.addEventListener('focus', onHover(() => { clearTimers(); activate(link); }));
      link.addEventListener('blur', onHover(scheduleDeactivate));
    });

    // Mobile: the project in the middle of the screen opens as the full background.
    let scrollTarget = null;
    const updateFromScroll = () => {
      if (!scrollMode.matches) return;
      const middle = window.innerHeight / 2;
      let target = null;
      links.forEach((link) => {
        const rect = link.getBoundingClientRect();
        if (rect.top <= middle && rect.bottom > middle) target = link;
        // One screen ahead: put the preview on the page, so its images are loaded in time.
        if (rect.top < window.innerHeight * 1.5 && rect.bottom > -window.innerHeight / 2) {
          link.parentElement.querySelector('.home-project-preview')?.classList.add('is-near');
        }
      });
      if (target === scrollTarget) return;
      scrollTarget = target;
      clearTimers();
      // The short wait skips projects that only fly past during a fast scroll.
      if (target) enterTimer = window.setTimeout(() => activate(target), enterDelay);
      else leaveTimer = window.setTimeout(deactivate, enterDelay);
    };
    let scrollFrame = null;
    const requestScrollUpdate = () => {
      if (scrollFrame) return;
      scrollFrame = window.requestAnimationFrame(() => {
        scrollFrame = null;
        updateFromScroll();
      });
    };
    window.addEventListener('scroll', requestScrollUpdate, { passive: true });
    window.addEventListener('resize', requestScrollUpdate);
    scrollMode.addEventListener('change', () => {
      clearTimers();
      deactivate();
      scrollTarget = null;
      requestScrollUpdate();
    });
    requestScrollUpdate();

    window.addEventListener('pagehide', stopRotation);
    // Back from a project page (restored from the browser's cache): start the image cycle again.
    window.addEventListener('pageshow', (event) => {
      if (!event.persisted || !scrollMode.matches) return;
      deactivate();
      scrollTarget = null;
      requestScrollUpdate();
    });
  };

  // The portrait "forms" itself: a threshold of the photo is used as its mask and goes from
  // 0 to 100%, lightest parts first. At 100% the photo is shown as it is.
  const thresholdReveal = (img, duration = 450) => {
    const noop = () => {};
    if (!img || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return noop;
    const steps = 30;
    const softness = 48; // width of the soft edge, in brightness levels (0-255)
    let masks = null;
    let frame = 0;

    const buildMasks = () => {
      if (masks) return masks;
      const width = 320;
      const height = Math.max(1, Math.round(width * (img.naturalHeight / img.naturalWidth)));
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext('2d', { willReadFrequently: true });
      context.drawImage(img, 0, 0, width, height);
      let pixels;
      try {
        pixels = context.getImageData(0, 0, width, height).data;
      } catch (err) {
        return null;
      }
      const luminance = new Uint8ClampedArray(width * height);
      for (let i = 0; i < luminance.length; i += 1) {
        luminance[i] = 0.2126 * pixels[i * 4] + 0.7152 * pixels[i * 4 + 1] + 0.0722 * pixels[i * 4 + 2];
      }
      const mask = context.createImageData(width, height);
      masks = [];
      for (let step = 1; step < steps; step += 1) {
        // The edge runs from fully hidden to fully visible over "softness" levels, so the shape
        // grows smoothly instead of with a hard cut.
        const limit = (255 + softness) * (1 - step / steps) - softness / 2;
        for (let i = 0; i < luminance.length; i += 1) {
          const t = Math.min(1, Math.max(0, (luminance[i] - limit) / softness + 0.5));
          mask.data[i * 4 + 3] = Math.round(255 * t * t * (3 - 2 * t));
        }
        context.putImageData(mask, 0, 0);
        masks.push(`url("${canvas.toDataURL('image/png')}")`);
      }
      return masks;
    };

    const setMask = (el, value) => {
      el.style.webkitMaskImage = value;
      el.style.maskImage = value;
    };
    const prepareMaskStyle = (el) => {
      el.style.webkitMaskSize = 'contain';
      el.style.maskSize = 'contain';
      el.style.webkitMaskRepeat = 'no-repeat';
      el.style.maskRepeat = 'no-repeat';
      el.style.webkitMaskPosition = getComputedStyle(el).objectPosition || 'center';
      el.style.maskPosition = el.style.webkitMaskPosition;
    };

    // Prepare the masks while the browser is idle, so the first hover starts right away.
    const prepare = () => {
      const idle = window.requestIdleCallback || ((callback) => window.setTimeout(callback, 200));
      idle(() => { if (img.naturalWidth) buildMasks(); });
    };
    if (img.complete) prepare();
    else img.addEventListener('load', prepare, { once: true });

    // play() reveals the image; play({ reverse: true, onDone }) hides it the same way, backwards.
    // "target" applies the masks (made from this image) to another element showing the same picture.
    return ({ reverse = false, onDone = null, target = img } = {}) => {
      const finish = () => { if (onDone) onDone(); };
      if (!img.complete || !img.naturalWidth) { finish(); return; }
      const list = buildMasks();
      if (!list) { finish(); return; }
      window.cancelAnimationFrame(frame);
      prepareMaskStyle(target);
      const start = performance.now();
      if (reverse) {
        const tickHide = (now) => {
          const progress = Math.min(1, (now - start) / duration);
          const eased = 0.5 - Math.cos(Math.PI * progress) / 2;
          if (progress >= 1) {
            setMask(target, 'linear-gradient(transparent, transparent)');
            finish();
            return;
          }
          setMask(target, list[Math.max(0, list.length - 1 - Math.floor(eased * list.length))]);
          frame = window.requestAnimationFrame(tickHide);
        };
        frame = window.requestAnimationFrame(tickHide);
        return;
      }
      setMask(target, list[0]);
      const tick = (now) => {
        const progress = Math.min(1, (now - start) / duration);
        const eased = 0.5 - Math.cos(Math.PI * progress) / 2;
        if (progress >= 1) {
          setMask(target, '');
          finish();
          return;
        }
        setMask(target, list[Math.min(list.length - 1, Math.floor(eased * list.length))]);
        frame = window.requestAnimationFrame(tick);
      };
      frame = window.requestAnimationFrame(tick);
    };
  };

  const setupHomePortraitPreview = () => {
    const smallPortrait = document.querySelector('.page-home .home-about-portrait');
    if (smallPortrait && smallPortrait.offsetWidth) {
      const playSmall = thresholdReveal(smallPortrait);
      const instant = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      let away = window.scrollY > 80;
      smallPortrait.classList.toggle('is-away', away);
      const reveal = () => { if (!away) playSmall(); };
      if (smallPortrait.complete) reveal();
      else smallPortrait.addEventListener('load', reveal, { once: true });

      // Scrolling away from the top hides the portrait with the same effect; back at the top it returns.
      window.addEventListener('scroll', () => {
        if (!away && window.scrollY > 80) {
          away = true;
          const hide = () => { if (away) smallPortrait.classList.add('is-away'); };
          if (instant) hide();
          else playSmall({ reverse: true, onDone: hide });
        } else if (away && window.scrollY < 40) {
          away = false;
          smallPortrait.classList.remove('is-away');
          playSmall();
        }
      }, { passive: true });
    }

    const trigger = document.querySelector('.home-about-primary') || document.querySelector('[data-home-portrait-trigger]');
    const preview = document.querySelector('[data-home-portrait]');
    if (!trigger || !preview) return;
    const touchPreview = window.matchMedia('(hover: none), (pointer: coarse)');
    if (touchPreview.matches) {
      preview.classList.add('is-visible');
      return;
    }

    const play = thresholdReveal(preview.querySelector('img'));
    // Appears and disappears with the same threshold effect (no slide).
    let hiding = false;
    const show = () => {
      if (!preview.classList.contains('is-visible') || hiding) play();
      hiding = false;
      preview.classList.add('is-visible');
    };
    const hide = () => {
      if (!preview.classList.contains('is-visible') || hiding) return;
      hiding = true;
      play({
        reverse: true,
        onDone: () => {
          if (!hiding) return;
          hiding = false;
          preview.classList.remove('is-visible');
        },
      });
    };

    // Only the part from "About" down to the end of the info list (…Belgium) shows the portrait;
    // the links below it (e-mail, phone, socials) do not.
    const infoList = trigger.querySelector('.home-info-list');
    const update = (event) => {
      const limit = infoList ? infoList.getBoundingClientRect().bottom : Infinity;
      if (event.clientY <= limit) show();
      else hide();
    };
    trigger.addEventListener('pointerenter', update);
    trigger.addEventListener('pointermove', update);
    trigger.addEventListener('pointerleave', hide);
    trigger.addEventListener('focus', show);
    trigger.addEventListener('blur', hide);
  };

  // Soft motion in the blue theme: a blue page transition from the click point, images that
  // ease in while scrolling. Skipped entirely when the visitor prefers reduced motion.
  const setupMotion = () => {
    const root = document.documentElement;
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const openPage = () => {
      if (!root.classList.contains('swoosh-in')) return;
      window.requestAnimationFrame(() => window.requestAnimationFrame(() => root.classList.add('swoosh-out')));
      window.setTimeout(() => root.classList.remove('swoosh-in', 'swoosh-out'), 700);
    };
    openPage();

    const overlay = document.createElement('div');
    overlay.className = 'page-swoosh';
    overlay.setAttribute('aria-hidden', 'true');
    document.body.appendChild(overlay);

    window.addEventListener('pageshow', (event) => {
      if (!event.persisted) return;
      overlay.classList.remove('is-active');
      root.classList.remove('swoosh-in', 'swoosh-out');
    });

    if (!reduceMotion) {
      document.addEventListener('click', (event) => {
        if (event.defaultPrevented || event.button !== 0) return;
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        const link = event.target.closest('a[href]');
        if (!link || link.hasAttribute('download')) return;
        if (link.target && link.target !== '_self') return;
        const url = new URL(link.href, window.location.href);
        if (url.origin !== window.location.origin) return;
        if (!/(\.html|\/)$/.test(url.pathname)) return;
        if (url.pathname === window.location.pathname && url.hash) return;

        event.preventDefault();
        const rect = link.getBoundingClientRect();
        const clientX = event.clientX || rect.left + rect.width / 2;
        const clientY = event.clientY || rect.top + rect.height / 2;
        const x = Math.round((clientX / window.innerWidth) * 100);
        const y = Math.round((clientY / window.innerHeight) * 100);
        overlay.style.setProperty('--swoosh-x', `${x}%`);
        overlay.style.setProperty('--swoosh-y', `${y}%`);
        try {
          sessionStorage.setItem('swoosh', JSON.stringify({ x, y, t: Date.now() }));
        } catch (err) {
          // Private mode: the next page simply appears without the transition.
        }
        overlay.classList.add('is-active');
        window.setTimeout(() => {
          window.location.href = url.href;
        }, 460);
      });
    }

    // Hover fill grows from where the pointer enters and shrinks back to where it leaves.
    const hoverTargets = [
      '.home-archive-link', '.home-information a', '.back-link', '.about-link', '.about-intro a',
      '.detail-files a', '.project-overview-title a', '.archive-heading-link', '.simple-block a',
      '.site-footer a', '.page-home .home-project-link', '.home-projects-heading a',
      '.project-overview-item', '.project-step', '.projects-view-toggle__button',
    ].join(', ');
    const placeHoverOrigin = (event) => {
      const target = event.target.closest?.(hoverTargets);
      if (!target || target.contains(event.relatedTarget)) return;
      const fill = target.classList.contains('project-overview-item')
        ? target.querySelector('.project-overview-label') || target
        : target;
      const rect = fill.getBoundingClientRect();
      const x = Math.min(Math.max(event.clientX - rect.left, 0), rect.width);
      const y = Math.min(Math.max(event.clientY - rect.top, 0), rect.height);
      const reach = Math.hypot(Math.max(x, rect.width - x), Math.max(y, rect.height - y));
      fill.style.setProperty('--hover-x', `${x}px`);
      fill.style.setProperty('--hover-y', `${y}px`);
      fill.style.setProperty('--hover-max', `${Math.ceil(reach) + 2}px`);
    };
    document.addEventListener('pointerover', placeHoverOrigin);
    document.addEventListener('pointerout', placeHoverOrigin);

    const revealTargets = Array.from(document.querySelectorAll([
      '.page-detail .detail-gallery > figure',
      '.page-detail .detail-media > figure',
      '.page-detail .detail-thumbnail-gallery > figure',
      '.archive-entry-gallery > figure',
      '.project-overview-list > li',
    ].join(', ')));
    if (reduceMotion || !revealTargets.length || !('IntersectionObserver' in window)) return;
    // Archive on phones: no fade-in per image, so the full-width images scroll by without interruption.
    if (document.body.classList.contains('page-archive') && window.matchMedia('(max-width: 900px)').matches) return;

    root.classList.add('has-reveal');
    revealTargets.forEach((target) => target.classList.add('reveal'));
    const observer = new IntersectionObserver((entries) => {
      const entering = entries.filter((entry) => entry.isIntersecting);
      entering.forEach((entry, index) => {
        entry.target.style.transitionDelay = `${Math.min(index, 5) * 70}ms`;
        entry.target.classList.add('is-revealed');
        observer.unobserve(entry.target);
      });
    }, { rootMargin: '0px 0px -6% 0px', threshold: 0.06 });
    revealTargets.forEach((target) => observer.observe(target));
  };

  // Project pages: the title of the current project sits next to its (blue) rail block, as its
  // own layer so it can invert over the images like the logo.
  const setupRailCurrentLabel = () => {
    // Archive: the year of the active block, next to it (follows the scroll position).
    const archiveRail = document.querySelector('.archive-rail');
    if (archiveRail) {
      const yearLabel = document.createElement('div');
      yearLabel.className = 'rail-current-label rail-current-label--archive';
      yearLabel.setAttribute('aria-hidden', 'true');
      document.body.appendChild(yearLabel);
      const placeYear = () => {
        const active = archiveRail.querySelector('.archive-rail-block.is-active') || archiveRail.querySelector('.archive-rail-block');
        if (!active) return;
        const rect = active.getBoundingClientRect();
        yearLabel.textContent = active.textContent.trim();
        yearLabel.style.top = `${rect.top + rect.height / 2}px`;
      };
      placeYear();
      new MutationObserver(placeYear).observe(archiveRail, { subtree: true, attributes: true, attributeFilter: ['class'] });
      window.addEventListener('resize', placeYear);
      return;
    }

    const label = document.querySelector('.rail-current-label');
    const rail = document.querySelector('.page-detail .project-rail');
    const current = rail?.querySelector('.rail-block.is-current');
    if (!label || !current) return;
    const place = () => {
      const rect = current.getBoundingClientRect();
      if (rect.height) label.style.top = `${rect.top + rect.height / 2}px`;
    };
    place();
    window.addEventListener('resize', place);
    rail.addEventListener('scroll', place, { passive: true });
  };

  const setupProjectInformation = () => {
    const panel = document.querySelector('[data-project-information]');
    const toggle = panel?.querySelector('.project-information-toggle');
    if (!panel) return;
    panel.classList.remove('is-collapsed');
    document.body.classList.remove('has-collapsed-information');
    toggle?.setAttribute('aria-expanded', 'true');
  };

  setupConfigurableMediaSpans().finally(() => {
    setupArchiveOrientationSpans();
    setupLightbox();
  });
  setupPdfOverlay();
  setupAboutPortraitReveal();
  setupWidowPrevention();
  setupFooterVisibility();
  setupArchiveHeaderVisibility();
  setupProjectsViewToggle();
  setupHomeProjectGrid();
  setupHomeProjectPreviews();
  // Projects overview: the name and one-liner sit inside the image. They are filled with a black and
  // white map of that image: white where the image (laid over the page background, for cut-outs) is
  // dark, black where it is light. No greys, so the text stays readable on every part of the image.
  const pageBackground = (() => {
    const match = getComputedStyle(document.body).backgroundColor.match(/[\d.]+/g) || [];
    const [r = 248, g = 248, b = 246, a = 1] = match.map(Number);
    return a === 0 ? [248, 248, 246] : [r, g, b];
  })();
  const makeTextMap = (img) => {
    // Small map (about 4 screen pixels per cell): averages small areas, so a letter does not break
    // up into black and white bits on busy photos. Shown sharp (image-rendering: pixelated).
    const scale = Math.min(1, 160 / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const context = canvas.getContext('2d', { willReadFrequently: true });
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = 'high';
    context.fillStyle = `rgb(${pageBackground.join(',')})`;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(img, 0, 0, canvas.width, canvas.height);
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
    const data = pixels.data;
    // Relative luminance (WCAG). Black and white text are equally readable at about 0.18; the
    // switch sits higher (0.28), so mid-tones get white text: black only on clearly light areas.
    const linear = (channel) => {
      const c = channel / 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    };
    for (let i = 0; i < data.length; i += 4) {
      const luminance = 0.2126 * linear(data[i]) + 0.7152 * linear(data[i + 1]) + 0.0722 * linear(data[i + 2]);
      const value = luminance > 0.28 ? 0 : 255; // light image → black text, otherwise white text
      data[i] = value;
      data[i + 1] = value;
      data[i + 2] = value;
      data[i + 3] = 255;
    }
    context.putImageData(pixels, 0, 0);
    return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob && URL.createObjectURL(blob))));
  };
  document.querySelectorAll('.project-overview-item').forEach((item) => {
    const img = item.querySelector('.project-overview-image img');
    if (!img) return;
    const apply = () => {
      try {
        makeTextMap(img).then((url) => {
          if (url) item.style.setProperty('--overview-image', `url("${url}")`);
        });
      } catch (error) {
        // Image could not be read: the text simply stays black.
      }
    };
    if (img.complete && img.naturalWidth) apply();
    else img.addEventListener('load', apply, { once: true });
  });

  // Archive on phones: load the images a few screens ahead, so they are there when you scroll to them.
  if (document.body.classList.contains('page-archive') && 'IntersectionObserver' in window
    && window.matchMedia('(max-width: 900px)').matches) {
    const loadAhead = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.loading = 'eager';
        loadAhead.unobserve(entry.target);
      });
    }, { rootMargin: '0px 0px 300% 0px' });
    document.querySelectorAll('.archive-entry-gallery img[loading="lazy"]').forEach((img) => loadAhead.observe(img));
  }

  // Archive "gif" videos: make sure they always play (muted autoplay can be skipped by the browser,
  // e.g. when off-screen at load, after a tab switch, or in iOS Low Power Mode until the first tap).
  function setupGifVideos() {
    const videos = Array.from(document.querySelectorAll('.media-gif video'));
    if (!videos.length) return;
    const visible = new Set();
    const tryPlay = (video) => {
      video.muted = true;
      video.defaultMuted = true;
      video.playsInline = true;
      if (!video.paused) return;
      const attempt = video.play();
      if (attempt && typeof attempt.catch === 'function') attempt.catch(() => {});
    };
    videos.forEach((video) => {
      video.setAttribute('muted', '');
      video.setAttribute('playsinline', '');
      video.setAttribute('webkit-playsinline', '');
      ['loadeddata', 'canplay', 'pause', 'stalled', 'suspend'].forEach((type) => {
        video.addEventListener(type, () => {
          if (document.visibilityState === 'visible' && (visible.has(video) || !('IntersectionObserver' in window))) {
            tryPlay(video);
          }
        });
      });
      tryPlay(video);
    });
    if ('IntersectionObserver' in window) {
      const observer = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            visible.add(entry.target);
            tryPlay(entry.target);
          } else {
            // Out of view: pause, so scrolling stays smooth on phones.
            visible.delete(entry.target);
            entry.target.pause();
          }
        });
      }, { rootMargin: '200px 0px' });
      videos.forEach((video) => observer.observe(video));
    }
    const playAll = () => {
      videos.forEach((video) => {
        if (visible.has(video) || !('IntersectionObserver' in window)) tryPlay(video);
      });
    };
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') playAll();
    });
    window.addEventListener('pageshow', playAll);
    // iOS Low Power Mode only allows playback after a user gesture: start everything on the first one.
    ['touchstart', 'pointerdown', 'click', 'scroll', 'keydown'].forEach((type) => {
      window.addEventListener(type, playAll, { passive: true, capture: true });
    });
    // Click a video to see it large, in the same viewer style as the photos (arrows step through the videos).
    const viewer = document.createElement('div');
    viewer.className = 'image-lightbox video-lightbox';
    viewer.setAttribute('role', 'dialog');
    viewer.setAttribute('aria-modal', 'true');
    viewer.setAttribute('aria-label', 'Video viewer');
    viewer.setAttribute('aria-hidden', 'true');
    viewer.inert = true;
    viewer.tabIndex = -1;
    viewer.innerHTML = `
      <button class="lightbox-close" type="button" aria-label="Close video viewer"><span aria-hidden="true">×</span></button>
      <button class="lightbox-control lightbox-control--prev" type="button" aria-label="Previous video"><span aria-hidden="true">&lt;</span></button>
      <div class="lightbox-stage">
        <video muted loop playsinline webkit-playsinline disablepictureinpicture disableremoteplayback preload="auto"></video>
      </div>
      <button class="lightbox-control lightbox-control--next" type="button" aria-label="Next video"><span aria-hidden="true">&gt;</span></button>
    `;
    document.body.appendChild(viewer);
    const bigVideo = viewer.querySelector('video');
    bigVideo.muted = true;
    bigVideo.defaultMuted = true;
    let viewerIndex = 0;
    let viewerOpener = null;
    const viewerOpen = () => viewer.classList.contains('is-visible');
    const playBig = () => {
      const attempt = bigVideo.play();
      if (attempt && typeof attempt.catch === 'function') attempt.catch(() => {});
    };
    const showVideo = (index) => {
      viewerIndex = (index + videos.length) % videos.length;
      const source = videos[viewerIndex];
      showLightboxCaption(viewer, source);
      bigVideo.src = source.currentSrc || source.src;
      bigVideo.setAttribute('aria-label', source.getAttribute('aria-label') || 'Archive video');
      bigVideo.addEventListener('loadedmetadata', () => {
        try { bigVideo.currentTime = source.currentTime || 0; } catch (error) { /* start from the beginning */ }
        playBig();
      }, { once: true });
      playBig();
      if (!viewerOpen()) {
        viewerOpener = document.activeElement;
        viewer.classList.add('is-visible');
        viewer.setAttribute('aria-hidden', 'false');
        viewer.inert = false;
        document.body.classList.add('overlay-open');
        window.requestAnimationFrame(() => viewer.focus({ preventScroll: true }));
      }
    };
    const closeVideo = () => {
      viewer.classList.remove('is-visible');
      viewer.setAttribute('aria-hidden', 'true');
      viewer.inert = true;
      bigVideo.pause();
      bigVideo.removeAttribute('src');
      bigVideo.load();
      document.body.classList.remove('overlay-open');
      if (viewerOpener instanceof HTMLElement) viewerOpener.focus({ preventScroll: true });
      viewerOpener = null;
    };
    bigVideo.addEventListener('pause', () => { if (viewerOpen()) playBig(); });
    videos.forEach((video, index) => {
      video.tabIndex = 0;
      video.setAttribute('role', 'button');
      video.addEventListener('click', () => showVideo(index));
      video.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          showVideo(index);
        }
      });
    });
    viewer.querySelector('.lightbox-close').addEventListener('click', (event) => { event.stopPropagation(); closeVideo(); });
    viewer.querySelector('.lightbox-control--prev').addEventListener('click', (event) => { event.stopPropagation(); showVideo(viewerIndex - 1); });
    viewer.querySelector('.lightbox-control--next').addEventListener('click', (event) => { event.stopPropagation(); showVideo(viewerIndex + 1); });
    viewer.addEventListener('click', (event) => { if (event.target === viewer || event.target.classList.contains('lightbox-stage')) closeVideo(); });
    document.addEventListener('keydown', (event) => {
      if (!viewerOpen()) return;
      if (event.key === 'Escape') closeVideo();
      else if (event.key === 'ArrowLeft') showVideo(viewerIndex - 1);
      else if (event.key === 'ArrowRight') showVideo(viewerIndex + 1);
    });
    let swipe = null;
    viewer.addEventListener('touchstart', (event) => {
      if (event.touches.length === 1) swipe = { x: event.touches[0].clientX, y: event.touches[0].clientY };
    }, { passive: true });
    viewer.addEventListener('touchend', (event) => {
      if (!swipe || !event.changedTouches.length) return;
      const dx = event.changedTouches[0].clientX - swipe.x;
      const dy = event.changedTouches[0].clientY - swipe.y;
      swipe = null;
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) showVideo(viewerIndex + (dx < 0 ? 1 : -1));
    }, { passive: true });

    // Safety net: some browsers silently drop a play() call.
    window.setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      videos.forEach((video) => {
        if (video.paused && (visible.has(video) || !('IntersectionObserver' in window))) tryPlay(video);
      });
    }, 1500);
  }

  setupHomePortraitPreview();
  setupProjectInformation();
  setupRailCurrentLabel();
  setupMotion();
  setupGifVideos();
})();
