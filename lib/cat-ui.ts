export const MIN_CAT_SCALE = 0.75;
export const MAX_CAT_SCALE = 1.35;
export const CAT_SCALE_STEP = 0.1;

export function clampCatScale(value: number): number {
  const rounded = Math.round(value * 100) / 100;
  return Math.min(MAX_CAT_SCALE, Math.max(MIN_CAT_SCALE, rounded));
}

export function getCatTransform(scale = 1, flipX = false): string {
  const sx = flipX ? -scale : scale;
  return `translate(-50%, -50%) scaleX(${sx}) scaleY(${scale})`;
}

export async function shareRoomUrl(title = '猫の集会'): Promise<'shared' | 'copied' | 'failed'> {
  const url = window.location.href;
  try {
    if (navigator.share) {
      await navigator.share({ title, url });
      return 'shared';
    }
  } catch (err) {
    // ユーザーが共有シートをキャンセルした場合はコピーに落とさない
    if (err instanceof Error && err.name === 'AbortError') {
      return 'failed';
    }
  }

  try {
    await navigator.clipboard.writeText(url);
    return 'copied';
  } catch {
    return 'failed';
  }
}
