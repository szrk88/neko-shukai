const MAX_DIMENSION = 768;
const JPEG_QUALITY = 0.8;
const MAX_UPLOAD_BYTES = 15 * 1024 * 1024;

export const CONVERT_LOADING_STEPS = [
  { at: 0, label: '写真を整えています…', tip: 'こたつで丸くなる準備中' },
  { at: 25, label: '柄や首輪を読み取り中…', tip: '毛色と特徴をドット絵に落とし込みます' },
  { at: 60, label: '背景を透過しています…', tip: '和室になじむように切り抜き中' },
  { at: 85, label: '畳の上へ案内しています…', tip: 'もうすぐひょっこり現れます' },
];

export async function prepareCatImageForUpload(file: File): Promise<File> {
  if (file.size > MAX_UPLOAD_BYTES) {
    throw new Error('画像サイズが大きすぎます（15MB以下にしてください）');
  }

  let bitmap: ImageBitmap | null = null;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    return file;
  }

  try {
    const scale = Math.min(1, MAX_DIMENSION / Math.max(bitmap.width, bitmap.height));
    const targetW = Math.max(1, Math.round(bitmap.width * scale));
    const targetH = Math.max(1, Math.round(bitmap.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;

    const ctx = canvas.getContext('2d');
    if (!ctx) return file;

    ctx.drawImage(bitmap, 0, 0, targetW, targetH);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', JPEG_QUALITY)
    );
    if (!blob) return file;

    const baseName = file.name.replace(/\.[^.]+$/, '') || 'cat';
    return new File([blob], `${baseName}.jpg`, { type: 'image/jpeg' });
  } finally {
    bitmap.close();
  }
}
