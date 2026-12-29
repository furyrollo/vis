import type { CustomFontAsset, Project, RenderAssets } from '../types/project';

const imageCache = new Map<string, HTMLImageElement>();
const pendingImages = new Map<string, Promise<HTMLImageElement | null>>();
const loadedFonts = new Set<string>();

export function loadImage(src: string): Promise<HTMLImageElement | null> {
  if (!src) return Promise.resolve(null);
  const existing = imageCache.get(src);
  if (existing && existing.complete && existing.naturalWidth > 0) {
    return Promise.resolve(existing);
  }
  const pending = pendingImages.get(src);
  if (pending) return pending;

  const promise = new Promise<HTMLImageElement | null>((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      imageCache.set(src, img);
      pendingImages.delete(src);
      resolve(img);
    };
    img.onerror = () => {
      pendingImages.delete(src);
      resolve(null);
    };
    img.src = src;
  });

  pendingImages.set(src, promise);
  return promise;
}

export async function loadCustomFont(font: CustomFontAsset): Promise<boolean> {
  if (!font.family || !font.dataUrl) return false;
  const key = `${font.family}::${font.dataUrl.slice(0, 64)}`;
  if (loadedFonts.has(key)) return true;
  try {
    const face = new FontFace(font.family, `url(${font.dataUrl})`);
    await face.load();
    document.fonts.add(face);
    loadedFonts.add(key);
    return true;
  } catch {
    return false;
  }
}

export async function ensureProjectAssets(project: Project): Promise<RenderAssets> {
  const urls = new Set<string>();
  if (project.background.imageSrc) urls.add(project.background.imageSrc);
  if (project.thumbnail.backgroundImageSrc) urls.add(project.thumbnail.backgroundImageSrc);
  for (const layer of project.layers) {
    if (layer.kind === 'image' && layer.src) {
      urls.add(layer.src);
    }
  }

  const images = new Map<string, HTMLImageElement | ImageBitmap>();
  await Promise.all(
    Array.from(urls).map(async (url) => {
      const img = await loadImage(url);
      if (img) images.set(url, img);
    }),
  );

  for (const f of project.customFonts) {
    await loadCustomFont(f);
  }

  return { images };
}

export function getCachedAssetsSync(project: Project): RenderAssets {
  const images = new Map<string, HTMLImageElement | ImageBitmap>();
  const add = (url: string) => {
    if (!url) return;
    const img = imageCache.get(url);
    if (img && img.complete && img.naturalWidth > 0) {
      images.set(url, img);
    } else if (!pendingImages.has(url)) {
      void loadImage(url);
    }
  };
  add(project.background.imageSrc);
  add(project.thumbnail.backgroundImageSrc);
  for (const layer of project.layers) {
    if (layer.kind === 'image') add(layer.src);
  }
  return { images };
}

export function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(reader.error ?? new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });
}
