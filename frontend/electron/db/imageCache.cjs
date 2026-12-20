const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const CONTENT_TYPE_EXT = {
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
  'image/svg+xml': '.svg',
};

function resolveExtension(url, contentType = '') {
  const ct = String(contentType).split(';')[0].trim().toLowerCase();
  if (CONTENT_TYPE_EXT[ct]) return CONTENT_TYPE_EXT[ct];
  try {
    const ext = path.extname(new URL(url).pathname).toLowerCase();
    if (Object.values(CONTENT_TYPE_EXT).includes(ext)) return ext;
  } catch {
    // ignore URL parse error
  }
  return '.jpg';
}

async function downloadSingleImage(url, imagesDir, fetchImpl = fetch) {
  const hash = crypto.createHash('sha1').update(url).digest('hex');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    const response = await fetchImpl(url, { signal: controller.signal });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    const contentType = response.headers?.get?.('content-type') || 'image/jpeg';
    const ext = resolveExtension(url, contentType);
    const filename = `${hash}${ext}`;
    const targetPath = path.join(imagesDir, filename);
    const arrayBuf = await response.arrayBuffer();
    const buffer = Buffer.from(arrayBuf);
    fs.writeFileSync(targetPath, buffer);
    return {
      remoteUrl: url,
      localFilename: filename,
      mimeType: String(contentType).split(';')[0].trim(),
      byteSize: buffer.length,
    };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Downloads remote images to userData/offline-images once per unique URL.
 * Already cached files present on disk are skipped to avoid redundant downloads.
 */
async function syncImageCache({ urls = [], imagesDir, dbClient, fetchImpl = fetch } = {}) {
  fs.mkdirSync(imagesDir, { recursive: true });
  const uniqueUrls = [...new Set((urls || []).filter((u) => typeof u === 'string' && /^https?:\/\//i.test(u.trim())).map((u) => u.trim()))];

  let downloaded = 0;
  let skipped = 0;
  let failed = 0;

  for (const url of uniqueUrls) {
    const existing = dbClient.getCachedImage(url);
    if (existing?.local_filename && fs.existsSync(path.join(imagesDir, existing.local_filename))) {
      skipped += 1;
      continue;
    }

    try {
      const saved = await downloadSingleImage(url, imagesDir, fetchImpl);
      dbClient.upsertCachedImage(saved);
      downloaded += 1;
    } catch {
      failed += 1;
    }
  }

  return {
    total: uniqueUrls.length,
    downloaded,
    skipped,
    failed,
    imageMap: dbClient.getAllCachedImagesMap(),
  };
}

module.exports = {
  syncImageCache,
};
