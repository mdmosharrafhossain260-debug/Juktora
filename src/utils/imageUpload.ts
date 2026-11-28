export interface CompressImageOptions {
  maxWidth?: number;
  maxHeight?: number;
  quality?: number;
}

/**
 * Reads an image file from device/gallery and compresses/resizes it via HTML5 Canvas
 * so base64 Data URLs remain crisp while safely staying well inside browser localStorage limits.
 */
export function compressImageFile(
  file: File,
  options: CompressImageOptions = {}
): Promise<string> {
  const { maxWidth = 4096, maxHeight = 4096, quality = 0.98 } = options;

  return new Promise((resolve, reject) => {
    if (!file) {
      reject(new Error('Please select a valid image file.'));
      return;
    }
    const hasImageMime = file.type ? file.type.startsWith('image/') : false;
    const hasImageExt = /\.(jpe?g|png|gif|webp|bmp|svg|heic|heif|avif)$/i.test(file.name || '');
    if (!hasImageMime && file.type && !hasImageExt) {
      reject(new Error('Please select a valid image file.'));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.onload = () => {
      const dataUrl = reader.result as string;
      // Preserve animated GIFs / SVGs / lossless originals when under max bounds
      if (file.type === 'image/gif' || file.type === 'image/svg+xml') {
        resolve(dataUrl);
        return;
      }
      const img = new Image();
      img.onerror = () => {
        resolve(dataUrl);
      };
      img.onload = () => {
        try {
          let width = img.width;
          let height = img.height;

          // If image already fits within requested bounds and high quality is requested, return exact original DataURL!
          if (width <= maxWidth && height <= maxHeight && quality >= 0.95) {
            resolve(dataUrl);
            return;
          }

          if (width > maxWidth || height > maxHeight) {
            const ratio = Math.min(maxWidth / width, maxHeight / height);
            width = Math.max(1, Math.round(width * ratio));
            height = Math.max(1, Math.round(height * ratio));
          }

          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;

          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(dataUrl);
            return;
          }

          const isTransparentFormat = file.type === 'image/png' || file.type === 'image/webp';
          if (!isTransparentFormat) {
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(0, 0, width, height);
          }
          ctx.drawImage(img, 0, 0, width, height);

          const outMime = isTransparentFormat ? file.type : 'image/jpeg';
          const compressed = canvas.toDataURL(outMime, quality);
          resolve(compressed);
        } catch {
          resolve(dataUrl);
        }
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}
