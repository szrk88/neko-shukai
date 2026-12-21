'use client';

import { Camera, FlipHorizontal2, Minus, Plus, Share2, X } from 'lucide-react';
import { MAX_CAT_SCALE, MIN_CAT_SCALE } from '@/lib/cat-ui';

type Props = {
  selectedCatId: string | null;
  selectedScale: number;
  isPhotoMode: boolean;
  shareMessage: string | null;
  onChangeScale: (delta: number) => void;
  onToggleFlip: () => void;
  onTogglePhotoMode: () => void;
  onShare: () => void;
};

export function CatRoomControls({
  selectedCatId,
  selectedScale,
  isPhotoMode,
  shareMessage,
  onChangeScale,
  onToggleFlip,
  onTogglePhotoMode,
  onShare,
}: Props) {
  if (isPhotoMode) {
    return (
      <button
        type="button"
        onClick={onTogglePhotoMode}
        aria-label="撮影モードを終了"
        className="fixed bottom-4 right-4 z-40 flex items-center gap-1.5 rounded-full bg-black/60 px-3.5 py-2 text-xs font-medium text-white backdrop-blur-sm"
      >
        <X className="h-4 w-4" />
        撮影モード終了
      </button>
    );
  }

  return (
    <>
      <div className="fixed top-3 right-3 z-30 flex items-center gap-2">
        <button
          type="button"
          onClick={onTogglePhotoMode}
          className="flex items-center gap-1.5 rounded-full bg-white/90 px-3 py-1.5 text-xs font-medium text-stone-800 shadow-sm backdrop-blur-sm"
        >
          <Camera className="h-3.5 w-3.5" />
          撮影モード
        </button>
        <button
          type="button"
          onClick={onShare}
          className="flex items-center gap-1.5 rounded-full bg-white/90 px-3 py-1.5 text-xs font-medium text-stone-800 shadow-sm backdrop-blur-sm"
        >
          <Share2 className="h-3.5 w-3.5" />
          共有
        </button>
      </div>

      {shareMessage && (
        <div className="fixed top-14 right-3 z-40 rounded-full bg-stone-900/85 px-3 py-1 text-xs text-white">
          {shareMessage}
        </div>
      )}

      {selectedCatId && (
        <div className="fixed bottom-20 left-1/2 z-30 flex -translate-x-1/2 items-center gap-2 rounded-full bg-white/95 px-3 py-1.5 shadow-md backdrop-blur-sm">
          <button
            type="button"
            onClick={() => onChangeScale(-0.1)}
            disabled={selectedScale <= MIN_CAT_SCALE}
            aria-label="小さくする"
            className="rounded-full p-1.5 text-stone-700 hover:bg-stone-100 disabled:opacity-40"
          >
            <Minus className="h-4 w-4" />
          </button>
          <span className="min-w-11 text-center text-xs font-medium text-stone-700">
            {Math.round(selectedScale * 100)}%
          </span>
          <button
            type="button"
            onClick={() => onChangeScale(0.1)}
            disabled={selectedScale >= MAX_CAT_SCALE}
            aria-label="大きくする"
            className="rounded-full p-1.5 text-stone-700 hover:bg-stone-100 disabled:opacity-40"
          >
            <Plus className="h-4 w-4" />
          </button>
          <div className="h-4 w-px bg-stone-200" />
          <button
            type="button"
            onClick={onToggleFlip}
            aria-label="左右反転"
            className="flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium text-stone-700 hover:bg-stone-100"
          >
            <FlipHorizontal2 className="h-4 w-4" />
            反転
          </button>
        </div>
      )}
    </>
  );
}
