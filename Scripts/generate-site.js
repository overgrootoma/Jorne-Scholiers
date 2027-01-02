const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');

// "?v=<hash>" behind the stylesheet and scripts, so browsers load the new version after a change.
const assetUrl = (file) => {
  try {
    const hash = require('crypto').createHash('md5').update(fs.readFileSync(path.join(root, file))).digest('hex').slice(0, 8);
    return `${file}?v=${hash}`;
  } catch (err) {
    return file;
  }
};
const projectsDir = path.join(root, 'Projects');
const archiveDir = path.join(root, 'Archive');
const photographyDir = path.join(root, 'photography');

// The live domain (see CNAME). Canonical links, the sitemap and social previews all use it.
const siteUrl = (process.env.SITE_URL || 'https://jornescholiers.be/').replace(/\/?$/, '/');
const siteName = 'Jorne Scholiers';
const profileImage = 'images/Jorne%20Scholiers%20about%20picture.jpg';
const profileImageFile = path.join(root, 'images', 'Jorne Scholiers about picture.jpg');
const defaultSocialImage = 'images/ME.webp';
const defaultDescription = 'Jorne Scholiers is a graphic and visual designer in Ghent (Gent), Belgium, making experimental work across visual identity, editorial design, typography, creative coding and photography.';

const palette = ['#0000FF'];
// Editable content (also through Pages CMS, see .pages.yml):
// - content/site.json           homepage information columns
// - content/projects/*.json     one file per project: title, order, text, images, ...
// - content/archive/*.json      one file per Archive year: order, texts and hidden images
const contentDir = path.join(root, 'content');
const cmsProjectsDir = path.join(contentDir, 'projects');
const cmsArchiveDir = path.join(contentDir, 'archive');

const mediaSizeOverrides = {
  projects: {
    // '2025 BrilliantBooks': {
    //   'PortfolioFotos_Team6_1 groot.jpeg': 6,
    //   'PortfolioFotos_Team6_10 groot.jpeg': 2,
    // },
  },
  archive: {
    // '2026': {
    //   '63.webp': 6,
    // },
  },
  photography: {
    // 'Photo 2025': {
    //   'wildlife1.webp': 6,
    // },
  },
};

const imageExts = new Set(['.jpg', '.jpeg', '.png', '.gif', '.webp', '.avif', '.bmp', '.svg']);
const videoExts = new Set(['.mp4', '.webm', '.mov', '.m4v', '.ogv']);
const descriptionFiles = ['description.md', 'description.txt', 'info.txt', 'about.txt', 'README.md'];
const pageConfigFile = 'page.json';

function readDirSafe(dir) {
  try {
    return fs.readdirSync(dir, { withFileTypes: true });
  } catch (err) {
    return [];
  }
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function stripHtml(value) {
  return String(value || '')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function truncateDescription(value, maxLength = 160) {
  const text = stripHtml(value);
  if (text.length <= maxLength) return text;
  const shortened = text.slice(0, maxLength - 1).replace(/\s+\S*$/, '');
  return `${shortened}…`;
}

function firstSentence(value) {
  const text = stripHtml(value);
  const match = text.match(/^.*?[.!?](?=\s|$)/);
  return match ? match[0] : text;
}

function absoluteUrl(relativePath = '') {
  return new URL(relativePath, siteUrl).href;
}

function jsonForHtml(value) {
  return JSON.stringify(value).replace(/</g, '\\u003c');
}

function personSchema() {
  return {
    '@type': 'Person',
    '@id': `${siteUrl}#jorne-scholiers`,
    name: siteName,
    url: siteUrl,
    image: absoluteUrl(profileImage),
    jobTitle: 'Graphic and Visual Designer',
    description: defaultDescription,
    email: 'mailto:info@jornescholiers.be',
    sameAs: [
      'https://www.instagram.com/byjorne/',
      'https://www.linkedin.com/in/jorne-scholiers-28555923b/',
    ],
    affiliation: {
      '@type': 'EducationalOrganization',
      name: 'LUCA School of Arts',
      url: 'https://www.luca-arts.be/',
    },
    alumniOf: {
      '@type': 'EducationalOrganization',
      name: 'LUCA School of Arts',
    },
    address: {
      '@type': 'PostalAddress',
      addressLocality: 'Ghent',
      addressRegion: 'East Flanders',
      addressCountry: 'BE',
    },
    homeLocation: {
      '@type': 'Place',
      name: 'Ghent, Belgium',
    },
    knowsAbout: [
      'Graphic design', 'Visual design', 'Experimental graphic design', 'Visual identity', 'Editorial design',
      'Book design', 'Typography', 'Poster design', 'Creative coding', 'Generative design', 'Experimental photography',
    ],
  };
}

function toUrlPath(...parts) {
  return parts.map((part) => encodeURIComponent(part)).join('/');
}

function normalizeTitle(value) {
  return value.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
}

function parseFolderName(name) {
  const trimmed = name.trim();
  let match = trimmed.match(/^(\d+)[-_ ]+(\d{4})[-_ ]+(.+)$/);
  if (match) {
    return {
      index: Number(match[1]),
      year: Number(match[2]),
      title: normalizeTitle(match[3]),
    };
  }
  match = trimmed.match(/^(\d{4})[-_ ]+(.+)$/);
  if (match) {
    return {
      index: 0,
      year: Number(match[1]),
      title: normalizeTitle(match[2]),
    };
  }
  return {
    index: 0,
    year: 0,
    title: normalizeTitle(trimmed),
  };
}

function slugify(value) {
  const slug = value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || 'item';
}

function listFiles(dir) {
  return readDirSafe(dir)
    .filter((entry) => entry.isFile())
    .map((entry) => entry.name)
    .filter((name) => !name.startsWith('.'));
}

function isImage(file) {
  return imageExts.has(path.extname(file).toLowerCase());
}

function imageDimensions(filePath) {
  if (!fs.existsSync(filePath)) return null;
  const buffer = fs.readFileSync(filePath);

  if (
    buffer.length >= 24
    && buffer[0] === 0x89
    && buffer.toString('ascii', 1, 4) === 'PNG'
  ) {
    return {
      width: buffer.readUInt32BE(16),
      height: buffer.readUInt32BE(20),
    };
  }

  const gifSignature = buffer.toString('ascii', 0, 6);
  if (buffer.length >= 10 && (gifSignature === 'GIF87a' || gifSignature === 'GIF89a')) {
    return {
      width: buffer.readUInt16LE(6),
      height: buffer.readUInt16LE(8),
    };
  }

  if (buffer.length >= 4 && buffer[0] === 0xff && buffer[1] === 0xd8) {
    let offset = 2;
    while (offset < buffer.length) {
      while (offset < buffer.length && buffer[offset] === 0xff) offset += 1;
      if (offset >= buffer.length) break;
      const marker = buffer[offset];
      offset += 1;
      if (marker === 0xd8 || marker === 0xd9) continue;
      if (offset + 2 > buffer.length) break;
      const length = buffer.readUInt16BE(offset);
      if (length < 2 || offset + length > buffer.length) break;
      if (
        marker === 0xc0 || marker === 0xc1 || marker === 0xc2 || marker === 0xc3
        || marker === 0xc5 || marker === 0xc6 || marker === 0xc7
        || marker === 0xc9 || marker === 0xca || marker === 0xcb
        || marker === 0xcd || marker === 0xce || marker === 0xcf
      ) {
        return {
          width: buffer.readUInt16BE(offset + 5),
          height: buffer.readUInt16BE(offset + 3),
        };
      }
      offset += length;
    }
  }

  if (
    buffer.length >= 30
    && buffer.toString('ascii', 0, 4) === 'RIFF'
    && buffer.toString('ascii', 8, 12) === 'WEBP'
  ) {
    const chunkType = buffer.toString('ascii', 12, 16);
    if (chunkType === 'VP8X' && buffer.length >= 30) {
      return {
        width: 1 + buffer.readUIntLE(24, 3),
        height: 1 + buffer.readUIntLE(27, 3),
      };
    }
    if (chunkType === 'VP8L' && buffer.length >= 25 && buffer[20] === 0x2f) {
      const bits = buffer.readUInt32LE(21);
      return {
        width: 1 + (bits & 0x3fff),
        height: 1 + ((bits >>> 14) & 0x3fff),
      };
    }
    if (
      chunkType === 'VP8 '
      && buffer.length >= 30
      && buffer[23] === 0x9d
      && buffer[24] === 0x01
      && buffer[25] === 0x2a
    ) {
      return {
        width: buffer.readUInt16LE(26) & 0x3fff,
        height: buffer.readUInt16LE(28) & 0x3fff,
      };
    }
  }

  return null;
}

function imageDimensionAttributes(filePath) {
  const dimensions = imageDimensions(filePath);
  return dimensions ? ` width="${dimensions.width}" height="${dimensions.height}"` : '';
}

function imageOrientation(filePath) {
  const dimensions = imageDimensions(filePath);
  if (!dimensions) return '';
  if (dimensions.width > dimensions.height) return 'landscape';
  if (dimensions.width < dimensions.height) return 'portrait';
  return 'square';
}

function imageSpanForOrientation(orientation) {
  return orientation === 'landscape' ? 2 : 1;
}

function readDescription(dir) {
  for (const file of descriptionFiles) {
    const fullPath = path.join(dir, file);
    if (fs.existsSync(fullPath)) {
      return fs.readFileSync(fullPath, 'utf8').trim();
    }
  }
  return '';
}

function relativeToRoot(fullPath) {
  return path.relative(root, fullPath).split(path.sep).join('/');
}

// Invalid JSON stops the build (and so the deploy), keeping the live site as it was.
function readJsonFile(fullPath, fallback) {
  if (!fs.existsSync(fullPath)) return fallback;
  try {
    return JSON.parse(fs.readFileSync(fullPath, 'utf8'));
  } catch (err) {
    throw new Error(`${relativeToRoot(fullPath)} is not valid JSON: ${err.message}`);
  }
}

function readPageConfig(dir) {
  return readJsonFile(path.join(dir, pageConfigFile), {});
}

function warn(message) {
  console.warn(`Warning: ${message}`);
}

// Project files are stored relative to their project folder, or as "/path/from/site/root"
// when they are picked in the CMS.
function projectFileParts(item, base, file) {
  if (typeof file === 'string' && file.startsWith('/')) return file.slice(1).split('/');
  return [base, item.dirName, file];
}

function previewImagePath(project) {
  const preferred = project.pageConfig?.preview_image;
  if (preferred && rootImageDimensionAttributes(preferred)) return preferred;
  return project.images[0]
    ? toUrlPath(...projectFileParts(project, 'Projects', project.images[0]))
    : '';
}

function projectIndexImagePath(project) {
  const preferred = project.pageConfig?.index_image;
  if (preferred && rootImageDimensionAttributes(preferred)) return preferred;
  return previewImagePath(project);
}

// Photo that fills the tile on the Projects overview: the "overview image"
// from the CMS, or the cover when there is none.
function overviewImagePath(project) {
  const overviewImage = project.pageConfig?.overview_image;
  if (overviewImage && rootImageDimensionAttributes(overviewImage)) return overviewImage;
  return projectIndexImagePath(project);
}

function rootImageDimensionAttributes(urlPath) {
  try {
    return imageDimensionAttributes(path.join(root, decodeURIComponent(urlPath)));
  } catch (err) {
    return '';
  }
}

function homepageImages(project) {
  if (project.cmsHomepageImages?.length) return project.cmsHomepageImages;
  if (!project.dirName) return project.images.slice(0, 5);
  const homepageDir = readDirSafe(path.join(projectsDir, project.dirName))
    .filter((entry) => entry.isDirectory() && /^homepage/i.test(entry.name))
    .map((entry) => entry.name)
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))[0];
  if (homepageDir) {
    const homepageFiles = listFiles(path.join(projectsDir, project.dirName, homepageDir))
      .filter(isImage)
      .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
      .map((file) => `${homepageDir}/${file}`);
    if (homepageFiles.length) return homepageFiles;
  }

  const preferred = project.pageConfig?.homepage_images;
  if (!Array.isArray(preferred) || !preferred.length) {
    return project.images.slice(0, 5);
  }
  const projectDir = path.join(projectsDir, project.dirName);
  const selected = preferred.filter((file) => {
    if (typeof file !== 'string' || !isImage(file)) return false;
    const normalized = path.normalize(file);
    if (path.isAbsolute(normalized) || normalized.startsWith('..')) return false;
    return fs.existsSync(path.join(projectDir, normalized));
  });
  return selected.length ? selected : project.images.slice(0, 5);
}

// Phones show the homepage project images full screen and upright. A hand-made upright crop
// (1080x2340) is used there when it exists: images/homepage-mobile/<project slug>/<image name>.webp
// Without one, the normal image is cropped around its center. Desktop never uses these.
const mobileCropMedia = ['(max-width: 900px)', '(hover: none)', '(pointer: coarse)']
  .map((query) => `${query} and (max-aspect-ratio: 2/3)`)
  .join(', ');

function homepageMobileCrop(project, file) {
  const parts = ['images', 'homepage-mobile', project.slug, `${path.parse(file).name}.webp`];
  return fs.existsSync(path.join(root, ...parts)) ? toUrlPath(...parts) : '';
}

function textToHtml(text) {
  if (!text) return '';
  const escaped = escapeHtml(text);
  // Empty lines separate paragraphs (each extra empty line adds a line of space); a single
  // enter is a line break.
  const paragraphs = escaped.replace(/\r\n?/g, '\n').trim().split(/\n[ \t]*\n/);
  return paragraphs
    .map((para) => {
      const extra = para.match(/^(\s*\n)*/)[0].split('\n').length - 1;
      return `<p>${'<br>'.repeat(extra)}${para.replace(/^\s*\n/, '').replace(/\n/g, '<br>')}</p>`;
    })
    .join('\n');
}

function normalizeMediaSpan(value) {
  if (typeof value === 'number' && Number.isFinite(value)) {
    const rounded = Math.round(value);
    return rounded >= 1 && rounded <= 6 ? rounded : null;
  }
  if (typeof value !== 'string') return null;
  const normalized = value.trim().toLowerCase();
  return /^[1-6]$/.test(normalized) ? Number(normalized) : null;
}

function resolveMediaSpan({ type, dirName, fileName, pageConfig, kind = 'image', fallback = 4 }) {
  const fileSpanKey = kind === 'image' ? 'image_spans' : 'other_file_spans';
  const defaultSpanKey = kind === 'image' ? 'default_image_span' : 'default_other_file_span';
  const requested = pageConfig?.[fileSpanKey]?.[fileName]
    ?? pageConfig?.[defaultSpanKey]
    ?? mediaSizeOverrides[type]?.[dirName]?.[fileName];
  return normalizeMediaSpan(requested) ?? fallback;
}

function orderFilesByPreference(files, preferredOrder) {
  if (!Array.isArray(preferredOrder) || !preferredOrder.length) return files;
  const remaining = new Set(files);
  const ordered = [];
  preferredOrder.forEach((file) => {
    if (remaining.has(file)) {
      ordered.push(file);
      remaining.delete(file);
    }
  });
  files.forEach((file) => {
    if (remaining.has(file)) {
      ordered.push(file);
      remaining.delete(file);
    }
  });
  return ordered;
}

// Display name for a file link; set "file_labels" in page.json to override the file name.
function fileLabel(pageConfig, file) {
  const label = pageConfig?.file_labels?.[file];
  return typeof label === 'string' && label.trim() ? label.trim() : path.basename(file);
}

function youtubeVideoId(value) {
  if (typeof value !== 'string') return '';
  const trimmed = value.trim();
  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) return trimmed;
  const match = trimmed.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|shorts\/))([a-zA-Z0-9_-]{11})/);
  return match ? match[1] : '';
}

function buildItems(baseDir, type) {
  const dirs = readDirSafe(baseDir).filter((entry) => entry.isDirectory());
  const items = [];
  for (const dirent of dirs) {
    const fullPath = path.join(baseDir, dirent.name);
    const parsed = parseFolderName(dirent.name);
    const pageConfig = readPageConfig(fullPath);
    const ignoredFiles = new Set(Array.isArray(pageConfig.ignored_files) ? pageConfig.ignored_files : []);
    const files = listFiles(fullPath)
      .filter((file) => file !== pageConfigFile && !ignoredFiles.has(file))
      .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
    const orderedFiles = type === 'archive' || type === 'photography' ? [...files].reverse() : files;
    const images = orderedFiles.filter(isImage);
    const otherFiles = orderedFiles.filter((file) => !isImage(file) && !descriptionFiles.includes(file));
    const thumbnailConfig = pageConfig.thumbnail_gallery;
    const thumbnailDir = typeof thumbnailConfig?.directory === 'string'
      ? thumbnailConfig.directory
      : '';
    const thumbnailImages = thumbnailDir
      ? listFiles(path.join(fullPath, thumbnailDir))
        .filter(isImage)
        .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
      : [];
    const description = type === 'projects' ? readDescription(fullPath) : '';
    const slugBase = `${parsed.year || '0000'}-${parsed.index || 0}-${parsed.title || dirent.name}`;
    const slug = slugify(slugBase);

    items.push({
      dirName: dirent.name,
      title: parsed.title || dirent.name,
      year: parsed.year,
      index: parsed.index,
      slug,
      images,
      otherFiles,
      thumbnailDir,
      thumbnailImages,
      description,
      pageConfig,
    });
  }

  items.sort((a, b) => {
    if (a.year !== b.year) return b.year - a.year;
    if (a.index !== b.index) return b.index - a.index;
    return a.title.localeCompare(b.title);
  });

  return items;
}

function renderHead({
  title,
  description = defaultDescription,
  fileName = '',
  canonicalFile = fileName,
  image = defaultSocialImage,
  imageAlt = `${siteName} visual design portfolio`,
  pageType = 'website',
  schema = null,
  noIndex = false,
  bodyClass = '',
}) {
  const canonicalUrl = absoluteUrl(canonicalFile);
  const socialImage = absoluteUrl(image);
  const safeDescription = truncateDescription(description);
  const robots = noIndex ? 'noindex, follow' : 'index, follow, max-image-preview:large';
  const structuredData = schema
    ? `\n  <script type="application/ld+json">${jsonForHtml({ '@context': 'https://schema.org', ...schema })}</script>`
    : '';
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="business-profile-verification" content="4Po5KI0Z3anIGsfkEeAql4-qa8v-zjGL3Ej82eOJvMc">
  <title>${escapeHtml(title)}</title>
  <meta name="description" content="${escapeHtml(safeDescription)}">
  <meta name="author" content="${siteName}">
  <meta name="robots" content="${robots}">
  <link rel="canonical" href="${escapeHtml(canonicalUrl)}">
  <meta property="og:locale" content="en_BE">
  <meta property="og:type" content="${escapeHtml(pageType)}">
  <meta property="og:site_name" content="${siteName}">
  <meta property="og:title" content="${escapeHtml(title)}">
  <meta property="og:description" content="${escapeHtml(safeDescription)}">
  <meta property="og:url" content="${escapeHtml(canonicalUrl)}">
  <meta property="og:image" content="${escapeHtml(socialImage)}">
  <meta property="og:image:alt" content="${escapeHtml(imageAlt)}">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${escapeHtml(title)}">
  <meta name="twitter:description" content="${escapeHtml(safeDescription)}">
  <meta name="twitter:image" content="${escapeHtml(socialImage)}">
  <meta name="theme-color" content="#ebebeb">
  <link rel="icon" href="/favicon.ico?v=2" sizes="48x48">
  <link rel="icon" type="image/svg+xml" href="/favicon.svg?v=2">
  <link rel="icon" type="image/png" sizes="32x32" href="/images/favicon-dot-32.png?v=2">
  <link rel="apple-touch-icon" href="/apple-touch-icon.png?v=2">
  <!-- Google tag (gtag.js) -->
  <script async src="https://www.googletagmanager.com/gtag/js?id=G-RELMELQ5K1"></script>
  <script>
    window.dataLayer = window.dataLayer || [];
    function gtag(){dataLayer.push(arguments);}
    gtag('js', new Date());

    gtag('config', 'G-RELMELQ5K1');
  </script>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Silkscreen&amp;family=Open+Sans:wght@300..800&amp;display=swap" rel="stylesheet">
  <script>
    // Arriving through a link click: keep the blue page transition covering the page until site.js opens it.
    try {
      var swoosh = JSON.parse(sessionStorage.getItem('swoosh') || 'null');
      if (swoosh && Date.now() - swoosh.t < 5000) {
        document.documentElement.classList.add('swoosh-in');
        document.documentElement.style.setProperty('--swoosh-x', swoosh.x + '%');
        document.documentElement.style.setProperty('--swoosh-y', swoosh.y + '%');
        // The last frame of the logo flight, held above the blue until this page's 3D logo is drawn.
        var snap = JSON.parse(sessionStorage.getItem('swooshLogo') || 'null');
        if (snap && swoosh.logo && Date.now() - snap.t < 5000) {
          var img = new Image();
          img.className = 'swoosh-logo-snapshot';
          img.alt = '';
          img.setAttribute('aria-hidden', 'true');
          img.style.cssText = 'position:fixed;margin:0;z-index:10002;pointer-events:none;mix-blend-mode:multiply;left:' + snap.left + 'px;top:' + snap.top + 'px;width:' + snap.width + 'px;height:' + snap.height + 'px;filter:' + snap.filter;
          img.src = snap.src;
          document.documentElement.appendChild(img);
          var dropped = false;
          var dropSnap = function () {
            // Cross-fade into the live 3D logo underneath, so the hand-over never jumps.
            if (dropped) return;
            dropped = true;
            requestAnimationFrame(function () {
              requestAnimationFrame(function () {
                img.style.transition = 'opacity 350ms ease';
                img.style.opacity = '0';
                setTimeout(function () { img.remove(); }, 400);
              });
            });
          };
          document.addEventListener('logo3d:ready', dropSnap);
          document.addEventListener('logo3d:failed', dropSnap);
          setTimeout(dropSnap, 4000);
        }
      }
      sessionStorage.removeItem('swoosh');
      sessionStorage.removeItem('swooshLogo');
    } catch (err) {}
  </script>
  <script type="importmap">{"imports":{"three":"https://cdn.jsdelivr.net/npm/three@0.169.0/build/three.module.js","three/addons/":"https://cdn.jsdelivr.net/npm/three@0.169.0/examples/jsm/"}}</script>
  <script type="module" src="${assetUrl(bodyClass === 'page-home' ? 'Scripts/bg3d.js' : 'Scripts/logo3d.js')}"></script>
  <link rel="stylesheet" href="${assetUrl('Css/style.css')}">${structuredData}
</head>`;
}




function renderProjectRows(projects, { compact = false } = {}) {
  return projects.map((project, index) => {
    const displayTitle = project.pageConfig?.index_title || project.title;
    const image = projectIndexImagePath(project);
    const dimensions = rootImageDimensionAttributes(image);
    const loading = index === 0 ? ' loading="eager" fetchpriority="high"' : ' loading="lazy"';
    const summary = compact
      ? '<span class="project-row-action">View project</span>'
      : `<p class="project-summary">${escapeHtml(firstSentence(project.description || `${project.title}, a visual design project by Jorne Scholiers.`))}</p>`;
    return `
      <a class="project-row" href="project-${project.slug}.html">
        <div class="project-info">
          <h2>${escapeHtml(displayTitle)}</h2>
          <div class="project-year">${escapeHtml(project.year)}</div>
          ${summary}
        </div>
        <div class="project-thumb">
          <img src="${image}" alt="Preview of ${escapeHtml(displayTitle)} by Jorne Scholiers"${dimensions}${loading} decoding="async">
        </div>
      </a>`;
  }).join('');
}

function renderProjectRail(projects, { linkToSections = false, currentSlug = null } = {}) {
  const railBlocks = projects
    .map((project) => {
      const previewImage = projectIndexImagePath(project);
      const title = escapeHtml(project.title);
      const href = linkToSections ? `#project-${project.slug}` : `project-${project.slug}.html`;
      const current = project.slug === currentSlug ? ' is-current' : '';
      const ariaCurrent = project.slug === currentSlug ? ' aria-current="page"' : '';
      return `<a class="rail-block${current}" href="${href}" style="--rail-color: ${project.accent}; --rail-text-color: ${railTextColor(project.accent)}" data-title="${title}" data-image="${previewImage}" aria-label="${title}"${ariaCurrent}><span>${title}</span></a>`;
    })
    .join('\n');

  return `<aside class="project-rail" aria-label="Project quick navigation">
      ${railBlocks || '<div class="rail-empty"></div>'}
    </aside>
    <div class="rail-preview" id="rail-preview">
      <div class="rail-preview-title"></div>
      <img alt="Project preview" />
    </div>`;
}


function renderHome(projects, homepageProfile) {
  const renderTextList = (items, { interactiveFirst = false } = {}) => items.map((item, index) => {
    if (interactiveFirst && index === 0) {
      return `<li>${escapeHtml(item)}</li>`;
    }
    return `<li>${escapeHtml(item)}</li>`;
  }).join('');
  const renderLinkList = (items) => items.map((item) => {
    if (!item.label) return '<li class="home-link-spacer" aria-hidden="true">&nbsp;</li>';
    if (!item.href) return `<li><span>${escapeHtml(item.label)}</span></li>`;
    const external = /^https?:/i.test(item.href) ? ' target="_blank" rel="noopener"' : '';
    return `<li><a href="${escapeHtml(item.href)}"${external}>${escapeHtml(item.label)}</a></li>`;
  }).join('');

  // "2025  Antwerp Art Weekend", laid out like the project list (year, space, text).
  const renderDatedList = (items) => items.map((item) => {
    const external = /^https?:/i.test(item.href) ? ' target="_blank" rel="noopener"' : '';
    const label = item.href
      ? `<a href="${escapeHtml(item.href)}"${external}>${escapeHtml(item.label)}</a>`
      : escapeHtml(item.label);
    return `<li class="home-dated-item"><small>${escapeHtml(item.date)}</small><span>${label}</span></li>`;
  }).join('');

  const projectLinks = projects.map((project, projectIndex) => {
    const page = `project-${project.slug}.html`;
    const displayTitle = project.pageConfig?.index_title || project.title;
    const preferredImages = homepageImages(project);
    const previewImages = preferredImages.slice(0, 4);
    const images = previewImages.map((file, imageIndex) => {
        const fileParts = file.startsWith('/')
          ? file.slice(1).split('/')
          : ['Projects', project.dirName, ...file.split(/[\\/]/).filter(Boolean)];
        const src = toUrlPath(...fileParts);
        const dimensions = imageDimensionAttributes(path.join(root, ...fileParts));
        const loading = projectIndex === 0 && imageIndex === 0 ? ' loading="eager" fetchpriority="high"' : ' loading="lazy"';
        const img = `<img src="${src}" alt="${escapeHtml(project.title)}, image ${imageIndex + 1}"${dimensions}${loading} decoding="async">`;
        const mobileCrop = homepageMobileCrop(project, file);
        return mobileCrop ? `<picture><source media="${mobileCropMedia}" srcset="${mobileCrop}">${img}</picture>` : img;
      }).join('\n');

    return `<li>
      <a class="home-project-link" href="${page}" data-home-project="${escapeHtml(project.slug)}" aria-describedby="home-project-year-${escapeHtml(project.slug)}">
        <small id="home-project-year-${escapeHtml(project.slug)}">${escapeHtml(project.year || '')}</small>
        <span>${escapeHtml(displayTitle)}</span>
      </a>
      <div class="home-project-preview" data-home-preview="${escapeHtml(project.slug)}" aria-hidden="true">
        ${images}
      </div>
    </li>`;
  }).join('\n');

  return `
<main class="page-home home-exhibition">
  <h1 class="visually-hidden">Jorne Scholiers — graphic and visual designer in Ghent, Belgium</h1>
  <aside class="home-information" aria-label="Information">
    <div class="home-about-columns">
      <section class="home-about-primary">
        <h2>About</h2>
        <img class="home-about-portrait" src="${profileImage}" alt="Portrait of Jorne Scholiers"${imageDimensionAttributes(profileImageFile)} loading="lazy" decoding="async">
        <ul class="home-info-list">${renderTextList(homepageProfile.personal, { interactiveFirst: true })}</ul>
        <nav class="home-profile-links" aria-label="Important links">
          <ul>${renderLinkList(homepageProfile.links)}</ul>
        </nav>
      </section>
      <div class="home-about-secondary">
        <section>
          <h2>Exhibitions</h2>
          <ul class="home-info-list">${renderDatedList(homepageProfile.exhibitions)}</ul>
        </section>
        <section class="home-experience">
          <h2>Experience</h2>
          <ul class="home-info-list">${renderDatedList(homepageProfile.experience)}</ul>
        </section>
        <section class="home-education">
          <h2>Education</h2>
          <ul class="home-info-list">${renderDatedList(homepageProfile.education)}</ul>
        </section>
      </div>
    </div>
  </aside>
  <section class="home-project-index" aria-labelledby="home-projects-title">
    <h2 class="home-projects-heading" id="home-projects-title"><a href="projects.html">Projects</a></h2>
    <ol>${projectLinks || '<li>No projects yet.</li>'}</ol>
  </section>
  <div class="home-portrait-preview" data-home-portrait aria-hidden="true">
    <img src="${profileImage}" alt="Portrait of Jorne Scholiers"${imageDimensionAttributes(profileImageFile)} loading="eager" decoding="async">
  </div>
  <a class="home-archive-link" href="archive.html">Archive</a>
</main>`;
}

function archiveSortValue(item) {
  if (item.year) return item.year;
  const match = String(item.title || '').match(/\b(19|20)\d{2}\b/);
  return match ? Number(match[0]) : 0;
}

function railTextColor(accent) {
  return accent === '#1e2ede' ? 'rgba(235, 235, 235, 0.92)' : 'rgba(0, 0, 0, 0.75)';
}

function collectionPreviewPath(baseDirName, item) {
  return item.images[0] ? toUrlPath(...collectionFileParts(baseDirName, item, item.images[0])) : '';
}

// Text of an archive image (CMS). Hidden on the page itself; Scripts/site.js shows it next to the
// image in the large view.
function archiveCaption(entry) {
  if (!entry?.text) return '';
  return `
        <div class="archive-caption" hidden>${archiveTextToHtml(entry.text)}</div>`;
}

// The text as a description for Google and screen readers (links without their address).
function archiveAlt(entry, fallback) {
  const plain = (entry?.text || '').replace(/\[([^\]\n]+)\]\([^\s)]+\)/g, '$1').replace(/\s+/g, ' ').trim();
  return escapeHtml(plain ? truncateDescription(plain) : fallback);
}

// [word](https://...) in an archive text becomes a link.
function archiveTextToHtml(text) {
  return textToHtml(text)
    .replace(/\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
}

// Path of a file in a year folder; files picked in the CMS can also sit elsewhere ("/Archive/...").
function collectionFileParts(baseDirName, item, file) {
  return file.startsWith('/') ? file.slice(1).split('/') : [baseDirName, item.dirName, file];
}

function renderCollectionIndex(items, {
  heading,
  introText,
  activeCollection,
  railAriaLabel,
  sectionPrefix,
  baseDirName,
  collectionType,
  previewPrefix,
  emptyState,
}) {
  const orderedItems = [...items].sort((a, b) => {
    const yearDiff = archiveSortValue(b) - archiveSortValue(a);
    if (yearDiff !== 0) return yearDiff;
    if (a.index !== b.index) return b.index - a.index;
    return b.title.localeCompare(a.title, undefined, { numeric: true });
  });
  const railLinks = orderedItems
    .map((item) => {
      const yearLabel = archiveSortValue(item) || item.title;
      const accent = item.accent || palette[0];
      return `<a class="archive-rail-block" href="#${sectionPrefix}-${item.slug}" style="--rail-color: ${accent}; --rail-text-color: ${railTextColor(accent)}" data-title="${escapeHtml(previewPrefix)} ${escapeHtml(String(yearLabel))}" data-image="${collectionPreviewPath(baseDirName, item)}" aria-label="${escapeHtml(String(yearLabel))}"><span>${escapeHtml(String(yearLabel))}</span></a>`;
    })
    .join('\n');

  const sections = orderedItems
    .map((item) => {
      const accent = item.accent || palette[0];
      const markerText = railTextColor(accent);
      // Videos shown in the grid like a gif (autoplay, muted, loop, no controls): every video with a row
      // in the CMS, or "gif_videos" in page.json. They open large in the same viewer as the images.
      const gifVideos = new Set(item.otherFiles.filter((file) => videoExts.has(path.extname(file).toLowerCase())
        && (item.entries?.has(file) || (item.pageConfig?.gif_videos || []).includes(file))));
      const orderedImages = orderFilesByPreference([...gifVideos, ...item.images], item.pageConfig?.image_order);
      const orderedOtherFiles = orderFilesByPreference(item.otherFiles.filter((file) => !gifVideos.has(file)), item.pageConfig?.other_file_order);
      const gallery = orderedImages
        .map((file, idx) => {
          const src = toUrlPath(...collectionFileParts(baseDirName, item, file));
          const entry = item.entries?.get(file);
          if (gifVideos.has(file)) {
            const videoSpan = resolveMediaSpan({
              type: collectionType,
              dirName: item.dirName,
              fileName: file,
              pageConfig: item.pageConfig,
              kind: 'image',
              fallback: 1,
            });
            return `
      <figure data-span="${videoSpan}" class="media-gif">
        <div class="media-frame">
          <video src="${src}" autoplay muted loop playsinline webkit-playsinline disablepictureinpicture disableremoteplayback preload="${fs.statSync(path.join(root, ...collectionFileParts(baseDirName, item, file))).size > 8e6 ? 'none' : 'auto'}" aria-label="${archiveAlt(entry, `${item.title} video`)}"></video>
        </div>${archiveCaption(entry)}
      </figure>`;
          }
          const orientation = imageOrientation(path.join(root, ...collectionFileParts(baseDirName, item, file)));
          const span = resolveMediaSpan({
            type: collectionType,
            dirName: item.dirName,
            fileName: file,
            pageConfig: item.pageConfig,
            kind: 'image',
            fallback: imageSpanForOrientation(orientation),
          });
          const orientationAttr = orientation ? ` data-orientation="${orientation}"` : '';
          const dimensions = imageDimensionAttributes(path.join(root, ...collectionFileParts(baseDirName, item, file)));
          return `
      <figure data-span="${span}"${orientationAttr}>
        <div class="media-frame">
          <img src="${src}" alt="${archiveAlt(entry, `${item.title} image ${idx + 1}`)}"${dimensions} loading="lazy" decoding="async">
        </div>${archiveCaption(entry)}
      </figure>`;
        })
        .join('\n');

      const mediaBlocks = [];
      const downloadLinks = [];

      orderedOtherFiles.forEach((file) => {
        const href = toUrlPath(...collectionFileParts(baseDirName, item, file));
        const ext = path.extname(file).toLowerCase();
        const span = resolveMediaSpan({
          type: collectionType,
          dirName: item.dirName,
          fileName: file,
          pageConfig: item.pageConfig,
          kind: 'other',
          fallback: 2,
        });
        if (ext === '.pdf') {
          mediaBlocks.push(`
      <figure data-span="${span}" class="media-card">
        <div class="media-frame">
          <iframe class="media-embed media-embed--pdf" src="${href}" title="${escapeHtml(fileLabel(item.pageConfig, file))}" loading="lazy"></iframe>
        </div>
        <figcaption class="media-caption">${escapeHtml(fileLabel(item.pageConfig, file))}</figcaption>
      </figure>`);
          return;
        }
        if (videoExts.has(ext)) {
          mediaBlocks.push(`
      <figure data-span="${span}" class="media-card">
        <div class="media-frame">
          <video class="media-embed media-embed--video" controls preload="metadata">
            <source src="${href}" type="video/${ext.replace('.', '')}">
          </video>
        </div>
      </figure>`);
          return;
        }
        downloadLinks.push(`<li><a href="${href}" target="_blank" rel="noopener">${escapeHtml(fileLabel(item.pageConfig, file))}</a></li>`);
      });

      const mediaSection = mediaBlocks.length
        ? `<section class="detail-media">\n    ${mediaBlocks.join('\n')}\n  </section>`
        : '';

      const filesBlock = downloadLinks.length
        ? `<section class="detail-files"><h3 class="title-font">Files</h3><ul>${downloadLinks.join('')}</ul></section>`
        : '';
      const yearLabel = archiveSortValue(item) || item.title;
      return `
    <article class="archive-entry" id="${sectionPrefix}-${item.slug}" style="--archive-accent: ${accent}; --archive-marker-text: ${markerText}">
      <div class="archive-entry-content">
        <section class="detail-gallery archive-entry-gallery">
          ${gallery || '<div class="empty-state">No images yet.</div>'}
        </section>
        ${mediaSection}
        ${filesBlock}
      </div>
    </article>`;
    })
    .join('\n');
  const headingMarkup = heading
    ? `<h1 class="title-font"><a class="archive-heading-link" href="index.html" aria-label="Back to homepage">${escapeHtml(heading)}</a></h1>`
    : '';

  // Without a heading (Archive): no header bar, the same "Back to home" link as on project pages
  // (outside <main>, so its difference blend sees the images and the page behind it).
  return `${heading ? '' : '<a class="project-back-link" href="index.html">&lt; Back to home</a>'}
<main class="page-archive" id="${sectionPrefix}-top">
  <aside class="archive-rail" aria-label="${escapeHtml(railAriaLabel)}">
    ${railLinks || '<div class="rail-empty"></div>'}
  </aside>
  <div class="rail-preview" id="rail-preview">
    <div class="rail-preview-title"></div>
    <img alt="Preview" />
  </div>
  ${heading ? `<section class="archive-intro">
    ${headingMarkup}
  </section>` : ''}
  <section class="archive-list">
    ${sections || `<div class="empty-state">${escapeHtml(emptyState)}</div>`}
  </section>
</main>`;
}

function renderArchiveIndex(items) {
  return renderCollectionIndex(items, {
    heading: '',
    introText: 'Experiments, drafts, and side quests.',
    activeCollection: 'designs',
    railAriaLabel: 'Archive years navigation',
    sectionPrefix: 'archive',
    baseDirName: 'Archive',
    collectionType: 'archive',
    previewPrefix: 'Archive',
    emptyState: 'Add folders inside the Archive directory to populate this page.',
  });
}

function renderPhotographyIndex(items) {
  return renderCollectionIndex(items, {
    heading: '',
    introText: 'Selected photography work and ongoing series.',
    activeCollection: 'photography',
    railAriaLabel: 'Photography years navigation',
    sectionPrefix: 'photography',
    baseDirName: 'photography',
    collectionType: 'photography',
    previewPrefix: 'Photography',
    emptyState: 'Add folders inside the photography directory to populate this page.',
  });
}


function renderProjectOverview(projects) {
  const items = projects.map((project, index) => {
    const title = project.pageConfig?.index_title || project.title;
    const image = overviewImagePath(project);
    const dimensions = rootImageDimensionAttributes(image);
    const loading = index < 5 ? ' loading="eager"' : ' loading="lazy"';
    return `<li>
      <a class="project-overview-item" href="project-${project.slug}.html">
        <span class="project-overview-image"><img src="${escapeHtml(image)}" alt="Preview of ${escapeHtml(title)} by Jorne Scholiers"${dimensions}${loading} decoding="async"></span>
        <span class="project-overview-name">${escapeHtml(title)}</span>
      </a>
    </li>`;
  }).join('\n');

  return `
<main class="page-project-overview">
  <h1 class="project-overview-title"><a href="index.html" aria-label="Back to homepage">Projects</a></h1>
  <ol class="project-overview-list">
    ${items || '<li>No projects yet.</li>'}
  </ol>
</main>`;
}

function renderProjectStepNav(nav) {
  if (!nav) return '';
  return `
  <nav class="project-step-nav" aria-label="Project navigation">
    <a class="project-step project-step--prev" href="${nav.prev.href}" aria-label="Previous project: ${escapeHtml(nav.prev.title)}">
      <span class="project-step-arrow" aria-hidden="true">&lt;</span>
      <span class="project-step-label">${escapeHtml(nav.prev.label || nav.prev.title)}</span>
    </a>
    <a class="project-step project-step--next" href="${nav.next.href}" aria-label="Next project: ${escapeHtml(nav.next.title)}">
      <span class="project-step-label">${escapeHtml(nav.next.label || nav.next.title)}</span>
      <span class="project-step-arrow" aria-hidden="true">&gt;</span>
    </a>
  </nav>`;
}

// Desktop grid position picked per image in the CMS: 1-6 columns wide, an optional start
// column (leaves the columns before it empty) and "start a new row".
function layoutAttribute(item, file) {
  return layoutAttributes(item.imageLayouts?.[file]);
}

function layoutAttributes(layout) {
  if (!layout) return '';
  let attributes = '';
  if (layout.columns !== 6) attributes += ` data-cols="${layout.columns}"`;
  if (layout.start) attributes += ` data-start="${layout.start}"`;
  if (layout.newRow) attributes += ' data-new-row';
  return attributes;
}

function hasCustomGrid(item) {
  const custom = (layout) => layout && (layout.columns !== 6 || layout.start || layout.newRow);
  return Object.values(item.imageLayouts || {}).some(custom)
    || (item.gallery || []).some((block) => block.text && custom(block.layout));
}

// Alt text set per image in the CMS, or "Isolation, creative coding by Jorne Scholiers — image 3".
function imageAlt(item, file, index) {
  const custom = item.imageAlts?.[file];
  if (custom) return escapeHtml(custom);
  const keyword = item.keywords?.[0] ? `, ${item.keywords[0]}` : '';
  return escapeHtml(`${item.title}${keyword} by Jorne Scholiers — image ${index + 1}`);
}

function renderProjectPage(item, type, nav = null) {
  const title = escapeHtml(item.title);
  const base = type === 'projects' ? 'Projects' : 'Archive';
  const pageConfig = item.pageConfig || {};
  const galleryClass = `${pageConfig.gallery_class || 'detail-gallery'}${hasCustomGrid(item) ? ' detail-gallery--grid' : ''}`;
  const orderedImages = orderFilesByPreference(item.images, pageConfig.image_order);
  const orderedOtherFiles = orderFilesByPreference(item.otherFiles, pageConfig.other_file_order);
  const renderFigure = (file, idx) => {
      const src = toUrlPath(...projectFileParts(item, base, file));
      const dimensions = imageDimensionAttributes(path.join(root, ...projectFileParts(item, base, file)));
      const loading = idx === 0 ? ' loading="eager" fetchpriority="high"' : ' loading="lazy"';
      const span = resolveMediaSpan({
        type,
        dirName: item.dirName,
        fileName: path.basename(file),
        pageConfig,
        kind: 'image',
        fallback: 4,
      });
      return `
      <figure data-span="${span}"${layoutAttribute(item, file)}>
        <div class="media-frame">
          <img src="${src}" alt="${imageAlt(item, file, idx)}"${dimensions}${loading} decoding="async">
        </div>
        ${type === 'projects' ? '' : `<figcaption>${escapeHtml(file)}</figcaption>`}
      </figure>`;
  };
  // Text blocks set in the CMS sit between the images, on the same grid.
  const renderTextBlock = (block) => `
      <div class="detail-gallery-text"${block.text.title ? ` id="${slugify(block.text.title)}"` : ''}${layoutAttributes(block.layout)}>
        ${block.text.title ? `<h2 class="detail-gallery-text__title">${escapeHtml(block.text.title)}</h2>` : ''}
        ${block.text.intro ? `<div class="detail-gallery-text__intro">${textToHtml(block.text.intro)}</div>` : ''}
        ${block.text.body ? `<div class="detail-gallery-text__body">${textToHtml(block.text.body)}</div>` : ''}
      </div>`;
  let imageIndex = 0;
  const images = item.gallery?.length
    ? item.gallery
      .map((block) => {
        if (block.video) return '<!--project-video-->';
        return block.image ? renderFigure(block.image, imageIndex++) : renderTextBlock(block);
      })
      .join('\n')
    : orderedImages.map(renderFigure).join('\n');

  const mediaBlocks = [];
  const downloadLinks = [];

  orderedOtherFiles.forEach((file) => {
    const href = toUrlPath(...projectFileParts(item, base, file));
    const ext = path.extname(file).toLowerCase();
    const span = resolveMediaSpan({
      type,
      dirName: item.dirName,
      fileName: path.basename(file),
      pageConfig,
      kind: 'other',
      fallback: 4,
    });
    if (type === 'projects') {
      if (videoExts.has(ext)) {
        mediaBlocks.push(`
      <figure data-span="${span}" class="media-card">
        <div class="media-frame">
          <video class="media-embed media-embed--video" controls preload="metadata">
            <source src="${href}" type="video/${ext.replace('.', '')}">
          </video>
        </div>
      </figure>`);
        return;
      }
      downloadLinks.push(`<li><a class="media-link" href="${href}" target="_blank" rel="noopener">${escapeHtml(fileLabel(pageConfig, file))}</a></li>`);
      return;
    }
    if (ext === '.pdf') {
      mediaBlocks.push(`
      <figure data-span="${span}" class="media-card">
        <div class="media-frame">
          <iframe class="media-embed media-embed--pdf" src="${href}" title="${escapeHtml(fileLabel(pageConfig, file))}" loading="lazy"></iframe>
        </div>
        <figcaption class="media-caption">${escapeHtml(fileLabel(pageConfig, file))}</figcaption>
      </figure>`);
      return;
    }
    if (videoExts.has(ext)) {
      mediaBlocks.push(`
      <figure data-span="${span}" class="media-card">
        <div class="media-frame">
          <video class="media-embed media-embed--video" controls preload="metadata">
            <source src="${href}" type="video/${ext.replace('.', '')}">
          </video>
        </div>
      </figure>`);
      return;
    }
    downloadLinks.push(`<li><a href="${href}" target="_blank" rel="noopener">${escapeHtml(fileLabel(pageConfig, file))}</a></li>`);
  });

  const descriptionHtml = type === 'projects'
    ? textToHtml(item.description || 'Project information will be added here.')
    : '';

  const descriptionBlock = descriptionHtml
    ? `<section class="detail-description">${descriptionHtml}</section>`
    : '';

  const showcaseConfig = type === 'projects' ? pageConfig.youtube_showcase : null;
  const showcaseId = youtubeVideoId(showcaseConfig?.url || showcaseConfig?.id || '');
  const showcaseTitle = escapeHtml(showcaseConfig?.title || 'Video showcase');
  const showcaseStart = Number.parseInt(showcaseConfig?.start, 10);
  const showcaseStartParam = Number.isFinite(showcaseStart) && showcaseStart > 0
    ? `&amp;start=${showcaseStart}`
    : '';
  const showcaseBlock = showcaseId
    ? `<section class="detail-showcase" aria-label="${showcaseTitle}">
    <div class="youtube-frame">
      <iframe src="https://www.youtube-nocookie.com/embed/${showcaseId}?rel=0${showcaseStartParam}" title="${showcaseTitle}" loading="lazy" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe>
    </div>
  </section>`
    : '';
  // A "YouTube video" block in the CMS puts the video between the images (full width);
  // otherwise it follows after the images.
  const videoInGallery = images.includes('<!--project-video-->');
  const galleryHtml = images.replace('<!--project-video-->', showcaseBlock
    ? `<div class="detail-gallery-video">${showcaseBlock}</div>`
    : '');
  const showcaseAfter = videoInGallery ? '' : showcaseBlock;

  const thumbnailTitle = escapeHtml(pageConfig.thumbnail_gallery?.title || 'All images');
  const thumbnailItems = (item.thumbnailImages || []).map((file, idx) => {
    const src = toUrlPath(base, item.dirName, item.thumbnailDir, file);
    const dimensions = imageDimensionAttributes(path.join(root, base, item.dirName, item.thumbnailDir, file));
    return `<figure>
      <img src="${src}" alt="${title} generated image ${idx + 1}"${dimensions} loading="lazy" decoding="async">
    </figure>`;
  }).join('\n');
  const thumbnailBlock = thumbnailItems
    ? `<section class="detail-thumbnail-section" aria-label="${thumbnailTitle}">
    <div class="detail-gallery detail-thumbnail-gallery">
      ${thumbnailItems}
    </div>
  </section>`
    : '';

  const mediaSection = mediaBlocks.length
    ? `<section class="detail-media">\n    ${mediaBlocks.join('\n')}\n  </section>`
    : '';

  const filesBlock = downloadLinks.length
    ? (type === 'projects'
      ? `<section class="detail-files"><ul>${downloadLinks.join('')}</ul></section>`
      : `<section class="detail-files"><h2 class="title-font">Files</h2><ul>${downloadLinks.join('')}</ul></section>`)
    : '';
  const visualFilesBlock = type === 'projects' || !filesBlock ? '' : `\n      ${filesBlock}`;
  const informationFilesBlock = type === 'projects' && filesBlock ? `\n        ${filesBlock}` : '';

  const backLink = type === 'projects'
    ? '<a class="project-back-link" href="index.html">&lt; Back to home</a>'
    : '';

  const showreelExt = pageConfig.showreel ? path.extname(decodeURIComponent(pageConfig.showreel)).toLowerCase() : '';
  const showreelType = { '.mov': 'video/quicktime', '.m4v': 'video/mp4', '.ogv': 'video/ogg' }[showreelExt] || `video/${showreelExt.slice(1)}`;
  const showreelBlock = type === 'projects' && pageConfig.showreel
    ? `<section class="project-showreel" aria-label="${title} showreel">
    <video autoplay muted loop playsinline preload="auto"${pageConfig.index_image ? ` poster="${pageConfig.index_image}"` : ''}>
      <source src="${pageConfig.showreel}" type="${showreelType}">
    </video>
    <a class="project-showreel__scroll" href="#project-visuals" aria-label="Scroll to the project">&darr;</a>
  </section>`
    : '';

  // Project information sits at the top of the page (no side panel any more): title and tags
  // on the left, the text next to it. More text can go between the images as text sections.
  const projectIntro = type === 'projects'
    ? `<header class="project-intro">
        <div class="project-intro__heading">
          <h1 class="title-font">${title}</h1>
          ${item.tags?.length
    ? `<ul class="project-tags" aria-label="Type of project">${item.tags.map((tag) => `<li>${escapeHtml(tag)}</li>`).join('')}</ul>`
    : (item.oneLiner ? `<p class="project-one-liner">${escapeHtml(item.oneLiner)}</p>` : '')}
        </div>
        <div class="project-intro__text">
          ${descriptionBlock}${informationFilesBlock}
        </div>
      </header>`
    : '';

  return `
<main class="page-detail${showreelBlock ? ' page-detail--showreel' : ''}">
  ${showreelBlock}
  ${type === 'projects' && nav?.projects ? renderProjectRail(nav.projects, { currentSlug: item.slug }) : ''}
  ${type === 'projects' && nav?.projects ? `<div class="rail-current-label" aria-hidden="true" style="--rail-index: ${Math.max(0, nav.projects.findIndex((project) => project.slug === item.slug))}; --rail-count: ${nav.projects.length}">${title}</div>` : ''}
  ${backLink}
  <div class="project-detail-layout">
    <div class="project-visual-zone" id="project-visuals">
      ${projectIntro}
      <section class="${galleryClass}">
        ${galleryHtml || '<div class="empty-state">No images yet.</div>'}
      </section>
      ${mediaSection}
      ${showcaseAfter}
      ${thumbnailBlock}${visualFilesBlock}
      ${type === 'projects' ? renderProjectStepNav(nav) : ''}
    </div>
  </div>
</main>`;
}


function renderAboutPage() {
  return `
<main class="page-simple">
  <section class="about-intro" tabindex="0" aria-label="Biography and contact information">
    <a class="back-link" href="index.html">&lt; Index</a>
    <h1 class="title-font">About</h1>
    <p>I&#39;m Jorne Scholiers, I am studying Visual Design at LUCA School of Arts in Ghent. My creative style is best described as abstract, experimental and bold. I&#39;ve always been drawn to visually dense work, the kind that invites you to look closer and keep discovering new details.</p>
    <p>I&#39;m always open to opportunities or collaborations. Feel free to contact me.</p>
    <p><a href="mailto:info@jornescholiers.be">info@jornescholiers.be</a></p>
  </section>
  <section class="about-details" tabindex="0" aria-label="Education, experience, and exhibitions">
    <section class="about-section" aria-labelledby="about-education-title">
      <h2 class="title-font" id="about-education-title">Education</h2>
      <ul class="about-list">
        <li>
          <span class="about-role">Visual Design, LUCA School of Arts Ghent</span>
          <span class="about-year">2023-Now</span>
        </li>
      </ul>
    </section>
    <section class="about-section" aria-labelledby="about-experience-title">
      <h2 class="title-font" id="about-experience-title">Experience</h2>
      <ul class="about-list">
        <li>
          <span class="about-role">Internship at Broos</span>
          <span class="about-year">2026</span>
        </li>
      </ul>
    </section>
    <section class="about-section" aria-labelledby="about-exhibitions-title">
      <h2 class="title-font" id="about-exhibitions-title">Exhibitions</h2>
      <ul class="about-list">
        <li>
          <span class="about-role"><a class="about-link" href="project-2025-0-big-summer-energy.html">Antwerp Art Weekend at Monar x UGG</a></span>
          <span class="about-year">2025</span>
        </li>
      </ul>
    </section>
  </section>
  <div class="about-portrait" tabindex="0" aria-label="Portrait of Jorne Scholiers">
    <img class="about-portrait-base" src="${profileImage}" alt="Blurred portrait of Jorne Scholiers"${imageDimensionAttributes(profileImageFile)} loading="eager" fetchpriority="high" decoding="async">
    <img class="about-portrait-hover" src="${profileImage}" alt="Portrait of Jorne Scholiers"${imageDimensionAttributes(profileImageFile)} loading="lazy" decoding="async">
  </div>
</main>`;
}

function renderFooter() {
  return `<footer class="site-footer">
    <div class="site-footer-copy">
      <div>&copy; 2026 Jorne Scholiers.</div>
      <div class="site-footer-rights">All rights reserved.</div>
    </div>
  </footer>`;
}

function renderLogoSlot() {
  return `<a class="site-logo-slot" href="index.html" aria-label="Back to homepage">
    <img src="images/Asset%201.svg" alt="" width="560" height="198">
    <canvas class="site-logo-canvas" aria-hidden="true"></canvas>
  </a>`;
}

function renderLayout({ title, description, fileName, canonicalFile, image, imageAlt, pageType, schema, noIndex, bodyClass, main }) {
  const accessibleMain = main.replace('<main', '<main id="main-content"');
  return `${renderHead({ title, description, fileName, canonicalFile, image, imageAlt, pageType, schema, noIndex, bodyClass })}
<body class="${bodyClass}">${bodyClass === 'page-home' ? '\n  <canvas class="home-bg-canvas" aria-hidden="true"></canvas>' : ''}
  ${renderLogoSlot()}
  ${accessibleMain}
  ${renderFooter()}
  <script src="https://cdn.jsdelivr.net/npm/lenis@1.1.13/dist/lenis.min.js" defer></script>
  <script src="${assetUrl('Scripts/smooth-scroll.js')}" defer></script>
  <script src="${assetUrl('Scripts/site.js')}" defer></script>
</body>
</html>`;
}

function writeFile(fileName, content) {
  fs.writeFileSync(path.join(root, fileName), content.replace(/[ \t]+$/gm, ''), 'utf8');
}

function writeSearchFiles(pageNames) {
  const urls = pageNames.map((fileName) => `  <url><loc>${escapeHtml(absoluteUrl(fileName))}</loc></url>`).join('\n');
  writeFile('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls}
</urlset>
`);
  writeFile('robots.txt', `# Search engines and AI crawlers are welcome.
# AI summary of this site: ${absoluteUrl('llms.txt')}

User-agent: *
Allow: /
Disallow: /email-signature/
Disallow: /editor/
Disallow: /content/

Sitemap: ${absoluteUrl('sitemap.xml')}
`);
}

function writeLegacyRedirect(fileName, canonicalFile, label) {
  const destination = escapeHtml(canonicalFile);
  const head = renderHead({
    title: `${label} | ${siteName}`,
    description: `This page has moved to the current ${label} project page.`,
    fileName,
    canonicalFile,
    noIndex: true,
  }).replace('</head>', `  <meta http-equiv="refresh" content="0; url=${destination}">\n</head>`);
  writeFile(fileName, `${head}
<body>
  ${renderLogoSlot()}
  <main class="page-simple">
    <p>This page has moved to <a href="${destination}">${escapeHtml(label)}</a>.</p>
  </main>
  ${renderFooter()}
</body>
</html>`);
}

function stringList(value) {
  return Array.isArray(value)
    ? value.filter((entry) => typeof entry === 'string' && entry.trim()).map((entry) => entry.trim())
    : [];
}

function linkList(value) {
  return Array.isArray(value)
    ? value
      // A row without text (and without link) is kept as an empty line between groups of links.
      .filter((entry) => entry && typeof entry === 'object')
      .map((entry) => ({ label: typeof entry.label === 'string' ? entry.label.trim() : '', href: typeof entry.href === 'string' ? entry.href.trim() : '' }))
      .filter((entry) => entry.label || !entry.href)
    : [];
}

// Dated homepage entries: { date, label, href } (plain strings still work).
function datedList(value) {
  return Array.isArray(value)
    ? value
      .map((entry) => (typeof entry === 'string' ? { label: entry } : entry))
      .filter((entry) => entry && typeof entry.label === 'string' && entry.label.trim())
      .map((entry) => ({
        date: typeof entry.date === 'string' || typeof entry.date === 'number' ? String(entry.date).trim() : '',
        label: entry.label.trim(),
        href: typeof entry.href === 'string' ? entry.href.trim() : '',
      }))
    : [];
}

function readSiteContent() {
  const site = readJsonFile(path.join(contentDir, 'site.json'), {});
  return {
    personal: stringList(site.personal),
    exhibitions: datedList(site.exhibitions),
    experience: datedList(site.experience),
    education: datedList(site.education),
    links: linkList(site.links),
  };
}

// Turns a path picked in the CMS ("/Projects/2027 Name/photo.jpg", URL-encoded or not)
// into "/Projects/2027 Name/photo.jpg" when that file exists, or '' with a warning.
function cmsFilePath(value, context) {
  if (typeof value !== 'string' || !value.trim()) return '';
  let cleaned = value.trim().split(/[?#]/)[0];
  try {
    cleaned = decodeURIComponent(cleaned);
  } catch (err) {
    // Keep the raw value.
  }
  cleaned = path.posix.normalize(cleaned.replace(/\\/g, '/').replace(/^\/+/, ''));
  if (!cleaned || cleaned.startsWith('..')) {
    warn(`${context}: "${value}" is not a file inside the site.`);
    return '';
  }
  if (!fs.existsSync(path.join(root, cleaned))) {
    warn(`${context}: "${value}" does not exist and was skipped.`);
    return '';
  }
  return `/${cleaned}`;
}

function readCmsProjects() {
  return readDirSafe(cmsProjectsDir)
    .filter((entry) => entry.isFile() && entry.name.endsWith('.json'))
    .map((entry) => entry.name)
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
    .map((file) => ({ file: `content/projects/${file}`, data: readJsonFile(path.join(cmsProjectsDir, file), {}) }));
}

// Keeps content/archive/<year>.json in step with the files in Archive/<year>/, so every upload has
// a row in the CMS to write a text. New files get a row at the top; a file that was uploaded or
// added twice keeps one row; a row whose file moved into the year folder follows it. On GitHub the
// deploy workflow commits the result.
function syncCmsArchive(items) {
  const hashes = new Map();
  const contentKey = (file) => {
    if (!hashes.has(file)) {
      hashes.set(file, require('crypto').createHash('md5').update(fs.readFileSync(path.join(root, file))).digest('hex'));
    }
    return hashes.get(file);
  };
  const exists = (key) => Boolean(key) && fs.existsSync(path.join(root, key));
  const hasText = (row) => Boolean(String(row.text || '').trim());

  items.filter((item) => /^\d{4}$/.test(item.dirName)).forEach((item) => {
    const folder = `Archive/${item.dirName}`;
    const file = path.join(cmsArchiveDir, `${item.dirName}.json`);
    const data = readJsonFile(file, { year: Number(item.dirName), images: [] });
    const before = JSON.stringify(data);
    const rows = [];
    const seen = new Map();
    (Array.isArray(data.images) ? data.images : []).forEach((row) => {
      let key = cmsPathKey(row?.image);
      if (key && !exists(key) && exists(`${folder}/${path.posix.basename(key)}`)) {
        key = `${folder}/${path.posix.basename(key)}`;
        row = { ...row, image: `/${key}` };
      }
      if (!exists(key)) {
        if (row && hasText(row)) rows.push(row); // the file is gone, but never throw away a text
        return;
      }
      const same = seen.get(contentKey(key));
      if (same === undefined) {
        seen.set(contentKey(key), rows.length);
        rows.push(row);
      } else if (hasText(row) && !hasText(rows[same])) {
        rows[same] = row;
      }
    });
    const added = [...item.images, ...item.otherFiles]
      .filter((name) => isImage(name) || videoExts.has(path.extname(name).toLowerCase()))
      .map((name) => `${folder}/${name}`)
      .filter((key) => {
        if (seen.has(contentKey(key))) return false;
        seen.set(contentKey(key), -1);
        return true;
      })
      .map((key) => ({ image: `/${key}`, text: '', hidden: false, name: '' }));
    data.images = [...added, ...rows];
    if (JSON.stringify(data) === before) return;
    fs.mkdirSync(cmsArchiveDir, { recursive: true });
    fs.writeFileSync(file, `${JSON.stringify(data, null, 2)}\n`);
  });
  return items;
}

// Archive years edited in the CMS: the rows set the order, the text per image and what is hidden.
function mergeCmsArchive(items) {
  const years = readDirSafe(cmsArchiveDir)
    .filter((entry) => entry.isFile() && entry.name.endsWith('.json'))
    .map((entry) => ({ file: `content/archive/${entry.name}`, data: readJsonFile(path.join(cmsArchiveDir, entry.name), {}) }))
    .map(({ file, data }) => ({
      year: String(data.year || path.basename(file, '.json')),
      rows: (Array.isArray(data.images) ? data.images : [])
        .map((row) => ({ ...row, path: cmsFilePath(row?.image, file) }))
        .filter((row) => row.path),
    }));

  years.forEach(({ year, rows }) => {
    let item = items.find((candidate) => candidate.dirName === year);
    if (!item) {
      const parsed = parseFolderName(year);
      item = {
        dirName: year, title: year, year: parsed.year, index: 0, slug: slugify(`${parsed.year || '0000'}-0-${year}`), images: [], otherFiles: [], pageConfig: {},
      };
      items.push(item);
    }
    const folder = `/Archive/${item.dirName}/`;
    const entries = new Map();
    rows.forEach((row) => {
      const key = row.path.startsWith(folder) ? row.path.slice(folder.length) : row.path;
      if (!entries.has(key)) {
        entries.set(key, {
          text: typeof row.text === 'string' ? row.text.trim() : '',
          hidden: row.hidden === true,
        });
      }
    });
    item.entries = entries;
    item.pageConfig = { ...item.pageConfig, image_order: undefined, other_file_order: undefined };
  });

  items.forEach((item) => {
    if (!item.entries) return;
    const { entries } = item;
    const shown = [...entries.keys()].filter((file) => !entries.get(file).hidden);
    // Other files (e.g. a PDF) have no row and always show.
    const rest = item.otherFiles.filter((file) => !videoExts.has(path.extname(file).toLowerCase()));
    item.pageConfig.image_order = shown;
    item.pageConfig.other_file_order = shown;
    item.images = shown.filter(isImage);
    item.otherFiles = [...shown.filter((file) => !isImage(file)), ...rest];
  });
  return items.filter((item) => item.images.length || item.otherFiles.length);
}

function cmsPathKey(value) {
  if (typeof value !== 'string' || !value.trim()) return '';
  let cleaned = value.trim().split(/[?#]/)[0];
  try {
    cleaned = decodeURIComponent(cleaned);
  } catch (err) {
    // Keep the raw value.
  }
  return path.posix.normalize(cleaned.replace(/\\/g, '/').replace(/^\/+/, ''));
}

// "photo_order" holds the drag-and-drop thumbnails in the CMS and sets the order of the images.
// Text sections keep their place in the list; the images fill the other places in tile order,
// each with its own width and position settings. A tile without an image block becomes a
// full-width image; image blocks without a tile follow after the ordered ones.
function orderBlocksByTiles(blocks, tiles) {
  const order = (Array.isArray(tiles) ? tiles : []).map(cmsPathKey).filter(Boolean);
  if (!order.length) return blocks;
  const blockImage = (entry) => cmsPathKey(typeof entry === 'string' ? entry : entry?.image);
  const isImageBlock = (entry) => Boolean(blockImage(entry)) && !(entry && typeof entry === 'object' && entry.type === 'text');
  const unused = blocks.filter(isImageBlock);
  const ordered = order.map((key) => {
    const index = unused.findIndex((entry) => blockImage(entry) === key);
    if (index === -1) return { type: 'image', image: `/${key}` };
    return unused.splice(index, 1)[0];
  });
  const imagesInOrder = [...ordered, ...unused];
  const result = blocks.map((entry) => (isImageBlock(entry) ? imagesInOrder.shift() : entry));
  return [...result, ...imagesInOrder];
}

function gridLayout(entry) {
  const legacyColumns = { full: 6, half: 3, third: 2 };
  let columns = Number.parseInt(entry.columns, 10);
  if (!(columns >= 1 && columns <= 6)) columns = legacyColumns[String(entry.layout || '').toLowerCase()] || 6;
  let start = Number.parseInt(entry.start, 10);
  if (!(start >= 1 && start <= 6)) start = 0;
  if (start && start + columns - 1 > 6) start = 7 - columns;
  return { columns, start, newRow: entry.new_row === true };
}

function applyCmsProject(item, data, file) {
  if (typeof data.title === 'string' && data.title.trim()) item.title = data.title.trim();
  const year = Number(data.year);
  if (Number.isFinite(year) && year > 0) item.year = year;
  const order = Number(data.order);
  item.order = Number.isFinite(order) && data.order !== '' && data.order !== null ? order : Infinity;
  if (typeof data.description === 'string' && data.description.trim()) item.description = data.description.trim();
  // Two separate CMS switches. Only an explicit "off" hides, so files without them keep showing.
  item.onHomepage = data.show_on_homepage !== false;
  item.inOverview = data.show_in_overview !== false;
  const keywords = stringList(data.keywords);
  if (keywords.length) item.keywords = keywords;
  if (typeof data.one_liner === 'string' && data.one_liner.trim()) item.oneLiner = data.one_liner.trim();
  if (typeof data.seo_title === 'string' && data.seo_title.trim()) item.seoTitle = data.seo_title.trim();
  if (typeof data.seo_description === 'string' && data.seo_description.trim()) item.seoDescription = data.seo_description.trim();

  const pageConfig = { ...item.pageConfig };
  if (typeof data.short_title === 'string' && data.short_title.trim()) pageConfig.index_title = data.short_title.trim();

  // Optional fullscreen showreel video that opens the project page.
  const showreel = cmsFilePath(data.showreel, `${file} showreel`);
  if (showreel && videoExts.has(path.extname(showreel).toLowerCase())) {
    pageConfig.showreel = toUrlPath(...showreel.slice(1).split('/'));
  }

  const cover = cmsFilePath(data.cover, `${file} cover`);
  if (cover) {
    pageConfig.index_image = toUrlPath(...cover.slice(1).split('/'));
    if (!pageConfig.preview_image) pageConfig.preview_image = pageConfig.index_image;
  }

  // Photo for the Projects overview page only.
  const overviewImage = cmsFilePath(data.overview_image, `${file} overview image`);
  if (overviewImage) pageConfig.overview_image = toUrlPath(...overviewImage.slice(1).split('/'));

  // Each entry is a block: { type: "image", image, alt, columns, start, new_row } or
  // { type: "text", title, intro, body, columns, start, new_row }. Text sections sit between
  // the images on the same grid. (Rows without a type, or an image row with "text", still work.)
  const imageLayoutsByPath = {};
  const imageAltsByPath = {};
  const images = [];
  const gallery = [];
  orderBlocksByTiles(Array.isArray(data.images) ? data.images : [], data.photo_order).forEach((entry) => {
    // "YouTube video" block: the project's YouTube video is shown at this place in the images.
    if (entry && typeof entry === 'object' && entry.type === 'video') {
      gallery.push({ video: true });
      return;
    }
    const source = typeof entry === 'string' ? entry : entry?.image;
    const imagePath = cmsFilePath(source, `${file} images`);
    const hasImage = Boolean(imagePath && isImage(imagePath));
    if (hasImage) {
      images.push(imagePath);
      gallery.push({ image: imagePath });
      if (entry && typeof entry === 'object') {
        imageLayoutsByPath[imagePath] = gridLayout(entry);
        if (typeof entry.alt === 'string' && entry.alt.trim()) imageAltsByPath[imagePath] = entry.alt.trim();
      }
    }
    const field = (name) => (typeof entry?.[name] === 'string' ? entry[name].trim() : '');
    const section = { title: field('title'), intro: field('intro'), body: field('body') || field('text') };
    if (section.title || section.intro || section.body) {
      const layout = gridLayout(entry);
      gallery.push({ text: section, layout: hasImage ? { columns: layout.columns, start: 0, newRow: false } : layout });
    }
  });
  if (images.length) {
    item.images = images;
    item.imageLayouts = imageLayoutsByPath;
    item.imageAlts = imageAltsByPath;
    if (gallery.some((block) => block.text || block.video)) item.gallery = gallery;
  }
  const tags = stringList(data.tags);
  if (tags.length) item.tags = tags;

  item.cmsHomepageImages = (Array.isArray(data.homepage_images) ? data.homepage_images : [])
    .map((image) => cmsFilePath(image, `${file} homepage_images`))
    .filter((image) => image && isImage(image));

  const files = (Array.isArray(data.files) ? data.files : [])
    .map((entry) => {
      const source = typeof entry === 'string' ? entry : entry?.file;
      const filePath = cmsFilePath(source, `${file} files`);
      return filePath ? { filePath, label: typeof entry?.label === 'string' ? entry.label.trim() : '' } : null;
    })
    .filter(Boolean);
  if (files.length) {
    item.otherFiles = files.map((entry) => entry.filePath);
    pageConfig.file_labels = { ...pageConfig.file_labels };
    files.forEach((entry) => {
      if (entry.label) pageConfig.file_labels[entry.filePath] = entry.label;
    });
  }

  if (typeof data.youtube === 'string' && youtubeVideoId(data.youtube)) {
    pageConfig.youtube_showcase = { ...pageConfig.youtube_showcase, url: data.youtube.trim() };
  }

  item.pageConfig = pageConfig;
}

// Combines the project folders with content/projects/*.json. A JSON file linked to a folder
// ("folder") adds its title, order, text and images to that folder; a JSON file without a
// folder is a project of its own. Folders without a JSON file still appear, after the rest.
function mergeCmsProjects(folderItems) {
  const folderKey = (name) => String(name || '').trim().toLowerCase();
  const byFolder = new Map(folderItems.map((item) => [folderKey(item.dirName), item]));
  const usedSlugs = new Set();
  const merged = [];

  readCmsProjects().forEach(({ file, data }) => {
    const key = folderKey(data.folder);
    let item = key ? byFolder.get(key) : null;
    if (key && item) byFolder.delete(key);
    if (key && !item) warn(`${file}: folder "${data.folder}" not found in Projects/.`);
    if (data.hidden === true) return;
    if (!item) {
      if (typeof data.title !== 'string' || !data.title.trim()) {
        warn(`${file}: a project needs a title; skipped.`);
        return;
      }
      item = {
        dirName: '', title: '', year: 0, index: 0, slug: '', images: [], otherFiles: [],
        thumbnailDir: '', thumbnailImages: [], description: '', pageConfig: {},
      };
    }
    applyCmsProject(item, data, file);
    if (!item.slug) {
      const base = slugify(`${item.year || '0000'}-0-${item.title}`);
      let slug = base;
      for (let n = 2; usedSlugs.has(slug); n += 1) slug = `${base}-${n}`;
      item.slug = slug;
    }
    usedSlugs.add(item.slug);
    merged.push(item);
  });

  merged.sort((a, b) => (a.order - b.order) || (b.year - a.year) || a.title.localeCompare(b.title));
  const remaining = folderItems.filter((item) => byFolder.has(folderKey(item.dirName)));
  return [...merged, ...remaining];
}

// "Isolation – Creative Coding | Jorne Scholiers", or the SEO title set in the CMS.
function projectPageTitle(project) {
  if (project.seoTitle) return `${project.seoTitle} | ${siteName}`;
  const keyword = project.keywords?.[0];
  const topic = keyword ? keyword.replace(/\b\w/g, (letter) => letter.toUpperCase()) : 'Graphic Design';
  return `${project.title} – ${topic} | ${siteName}`;
}

function buildSite() {
  const homepageProfile = readSiteContent();
  const projects = mergeCmsProjects(buildItems(projectsDir, 'projects'));
  const archive = mergeCmsArchive(syncCmsArchive(buildItems(archiveDir, 'archive')));
  const photography = buildItems(photographyDir, 'photography');

  const homeProjects = projects.filter((project) => project.onHomepage !== false);
  const overviewProjects = projects.filter((project) => project.inOverview !== false);
  // Projects on neither page keep their own page, but only for people who have the link.
  const listedProjects = projects.filter((project) => homeProjects.includes(project) || overviewProjects.includes(project));

  projects.forEach((project, index) => {
    project.accent = palette[index % palette.length];
  });

  archive.forEach((item, index) => {
    item.accent = palette[index % palette.length];
  });

  photography.forEach((item, index) => {
    item.accent = palette[index % palette.length];
  });

  const homeHtml = renderLayout({
    title: 'Jorne Scholiers — Graphic & Visual Designer in Ghent, Belgium',
    description: defaultDescription,
    fileName: '',
    image: homeProjects[0] ? previewImagePath(homeProjects[0]) : defaultSocialImage,
    imageAlt: 'Selected visual design work by Jorne Scholiers',
    schema: {
      '@graph': [
        personSchema(),
        {
          '@type': 'WebSite',
          '@id': `${siteUrl}#website`,
          name: siteName,
          alternateName: `${siteName} — Graphic Design Portfolio`,
          url: siteUrl,
          description: defaultDescription,
          author: { '@id': `${siteUrl}#jorne-scholiers` },
          inLanguage: 'en',
        },
      ],
    },
    bodyClass: 'page-home',
    main: renderHome(homeProjects, homepageProfile),
  });

  const archiveHtml = renderLayout({
    title: 'Experimental Design Archive | Jorne Scholiers',
    description: 'Experiments, drafts, visual studies and side projects by Jorne Scholiers, an experimental graphic designer in Ghent, Belgium.',
    fileName: 'archive.html',
    schema: { '@type': 'CollectionPage', name: 'Design Archive by Jorne Scholiers', url: absoluteUrl('archive.html') },
    bodyClass: 'page-archive',
    main: renderArchiveIndex(archive),
  });

  const aboutHtml = renderLayout({
    title: 'About Jorne Scholiers | Graphic Designer in Ghent',
    description: 'Meet Jorne Scholiers, a visual and graphic designer studying at LUCA School of Arts in Ghent, Belgium, with a bold and experimental practice.',
    fileName: 'about.html',
    image: profileImage,
    imageAlt: 'Portrait of visual designer Jorne Scholiers',
    schema: personSchema(),
    // Old About page: nothing links to it any more (the homepage has About), so keep it out of Google.
    noIndex: true,
    bodyClass: 'page-simple page-about',
    main: renderAboutPage(),
  });

  const photographyHtml = renderLayout({
    title: 'Experimental Photography | Jorne Scholiers',
    description: 'Experimental photography and ongoing photographic series by Jorne Scholiers, a graphic and visual designer in Ghent, Belgium.',
    fileName: 'photography.html',
    image: photography[0]?.images[0] ? toUrlPath('photography', photography[0].dirName, photography[0].images[0]) : defaultSocialImage,
    schema: { '@type': 'CollectionPage', name: 'Photography by Jorne Scholiers', url: absoluteUrl('photography.html') },
    // Photography is kept on the site but hidden: no links to it, not in Google.
    noIndex: true,
    bodyClass: 'page-archive page-photography',
    main: renderPhotographyIndex(photography),
  });

  const projectsHtml = renderLayout({
    title: 'Projects — Graphic Design & Experimental Work | Jorne Scholiers',
    description: 'All graphic design projects by Jorne Scholiers in Ghent, Belgium: visual identities, books, posters, packaging, creative coding and experimental work.',
    fileName: 'projects.html',
    image: overviewProjects[0] ? previewImagePath(overviewProjects[0]) : defaultSocialImage,
    schema: {
      '@type': 'CollectionPage',
      name: 'Projects by Jorne Scholiers',
      url: absoluteUrl('projects.html'),
      mainEntity: {
        '@type': 'ItemList',
        itemListElement: overviewProjects.map((project, index) => ({
          '@type': 'ListItem',
          position: index + 1,
          url: absoluteUrl(`project-${project.slug}.html`),
          name: project.title,
        })),
      },
    },
    bodyClass: 'page-project-overview',
    main: renderProjectOverview(overviewProjects),
  });

  writeFile('index.html', homeHtml);
  writeFile('projects.html', projectsHtml);
  writeFile('archive.html', archiveHtml);
  writeFile('about.html', aboutHtml);
  writeFile('photography.html', photographyHtml);

  projects.forEach((project) => {
    const isListed = listedProjects.includes(project);
    const navProjects = isListed ? listedProjects : [...listedProjects, project];
    const index = navProjects.indexOf(project);
    const prevProject = navProjects[(index - 1 + navProjects.length) % navProjects.length];
    const nextProject = navProjects[(index + 1) % navProjects.length];
    const projectHtml = renderLayout({
      title: projectPageTitle(project),
      description: project.seoDescription || project.description || `${project.title}, a graphic design project by Jorne Scholiers in Ghent, Belgium.`,
      fileName: `project-${project.slug}.html`,
      image: previewImagePath(project) || defaultSocialImage,
      imageAlt: `${project.title}, a project by Jorne Scholiers`,
      pageType: 'article',
      noIndex: !isListed,
      schema: {
        '@type': 'CreativeWork',
        name: project.title,
        url: absoluteUrl(`project-${project.slug}.html`),
        description: truncateDescription(project.seoDescription || project.description || `${project.title}, a graphic design project by Jorne Scholiers.`, 300),
        image: absoluteUrl(previewImagePath(project) || defaultSocialImage),
        dateCreated: String(project.year || ''),
        creator: { '@id': `${siteUrl}#jorne-scholiers` },
        author: { '@type': 'Person', name: siteName, url: siteUrl },
        locationCreated: { '@type': 'Place', name: 'Ghent, Belgium' },
        inLanguage: 'en',
        keywords: (project.keywords?.length ? project.keywords : ['graphic design', 'visual design']).join(', '),
      },
      bodyClass: 'page-detail',
      main: renderProjectPage(project, 'projects', {
        projects: navProjects,
        prev: {
          href: `project-${prevProject.slug}.html`,
          title: prevProject.title,
          label: prevProject.pageConfig?.index_title || prevProject.title,
        },
        next: {
          href: `project-${nextProject.slug}.html`,
          title: nextProject.title,
          label: nextProject.pageConfig?.index_title || nextProject.title,
        },
      }),
    });
    writeFile(`project-${project.slug}.html`, projectHtml);
  });

  // Old addresses keep working while their project is on the site.
  const projectPages = new Set(projects.map((project) => `project-${project.slug}.html`));
  const legacyRedirects = [
    ['project-poster-party.html', 'project-2024-0-poster-party.html', 'Poster Party'],
    ['project-yesyoucan.html', 'project-2024-0-yesyoucan.html', 'YesYouCan'],
  ].filter(([, target]) => projectPages.has(target));
  legacyRedirects.forEach(([fileName, target, label]) => writeLegacyRedirect(fileName, target, label));

  // Remove pages of projects that were hidden, renamed or deleted, so they disappear from Google too.
  const keepPages = new Set([...projectPages, ...legacyRedirects.map(([fileName]) => fileName)]);
  fs.readdirSync(root)
    .filter((file) => /^project-.+\.html$/.test(file) && !keepPages.has(file))
    .forEach((file) => fs.rmSync(path.join(root, file), { force: true }));

  writeSearchFiles([
    '',
    'projects.html',
    'archive.html',
    ...listedProjects.map((project) => `project-${project.slug}.html`),
  ]);
}

if (require.main === module) {
  try {
    buildSite();
  } catch (err) {
    console.error(`Build stopped: ${err.message}`);
    process.exit(1);
  }
}

module.exports = { buildSite, buildItems, homepageImages, orderFilesByPreference };
