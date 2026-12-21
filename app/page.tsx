'use client';

import { useEffect, useRef, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { CatRoomControls } from '@/components/CatRoomControls';
import { clampCatScale, CAT_SCALE_STEP, shareRoomUrl } from '@/lib/cat-ui';

type Cat = {
  id: string;
  image_url: string;
  pos_x: number;
  pos_y: number;
  flip_x: boolean;
  scale: number;
};

type Reaction = {
  text: string;
  key: number;
};

type TimeMode = 'auto' | 'day' | 'evening' | 'night';

const ROOM_SPOTS = [
  { x: 50, y: 66, scale: 0.95 },
  { x: 32, y: 74, scale: 1.0 },
  { x: 66, y: 76, scale: 1.0 },
  { x: 62, y: 58, scale: 0.85 },
  { x: 38, y: 60, scale: 0.85 },
  { x: 58, y: 47, scale: 0.72 },
  { x: 45, y: 83, scale: 1.05 },
  { x: 24, y: 66, scale: 0.9 },
];

const REACTION_TEXTS = ['にゃあ', 'ごろごろ…', '♡', 'ふぁあ…', 'くるっ', '♪', '…ん？'];

function getTimePeriod(hour: number): 'day' | 'evening' | 'night' {
  if (hour >= 6 && hour < 16) return 'day';
  if (hour >= 16 && hour < 19) return 'evening';
  return 'night';
}

export default function Home() {
  const [cats, setCats] = useState<Cat[]>([]);
  const [uploading, setUploading] = useState(false);
  const [message, setMessage] = useState('');
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [reactions, setReactions] = useState<Record<string, Reaction>>({});
  const [showRuleModal, setShowRuleModal] = useState(false);
  const [timeMode, setTimeMode] = useState<TimeMode>('auto');
  const [currentHour, setCurrentHour] = useState<number>(12);
  const [isPhotoMode, setIsPhotoMode] = useState(false);
  const [shareMessage, setShareMessage] = useState<string | null>(null);

  const movedRef = useRef(false);
  const startPosRef = useRef<{ x: number; y: number } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const fetchCats = async () => {
    const { data, error } = await supabase
      .from('cats')
      .select('*')
      .order('created_at', { ascending: true });
    if (!error && data) {
      setCats(
        data.map((c) => ({
          ...c,
          scale: typeof c.scale === 'number' ? c.scale : 1.0,
          flip_x: Boolean(c.flip_x),
        }))
      );
    }
  };

  useEffect(() => {
    fetchCats();
    setCurrentHour(new Date().getHours());
  }, []);

  const activePeriod = timeMode === 'auto' ? getTimePeriod(currentHour) : timeMode;
  const selectedCat = cats.find((c) => c.id === selectedId) ?? null;

  const showToast = (text: string) => {
    setShareMessage(text);
    setTimeout(() => {
      setShareMessage((prev) => (prev === text ? null : prev));
    }, 2000);
  };

  const triggerReaction = (catId: string) => {
    const text = REACTION_TEXTS[Math.floor(Math.random() * REACTION_TEXTS.length)];
    const key = Date.now();
    setReactions((prev) => ({ ...prev, [catId]: { text, key } }));

    setTimeout(() => {
      setReactions((prev) => {
        if (prev[catId]?.key !== key) return prev;
        const next = { ...prev };
        delete next[catId];
        return next;
      });
    }, 1400);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploading(true);
    setMessage('透過して和室に配置中...');

    try {
      const formData = new FormData();
      formData.append('image', file);

      const res = await fetch('/api/cats/convert', {
        method: 'POST',
        body: formData,
      });
      const json = await res.json();

      if (!res.ok) {
        setMessage(`エラー: ${json.detail || json.error}`);
      } else {
        const spot = ROOM_SPOTS[cats.length % ROOM_SPOTS.length];
        const newCat: Cat = {
          ...json.cat,
          pos_x: spot.x,
          pos_y: spot.y,
          scale: spot.scale,
          flip_x: Boolean(json.cat?.flip_x),
        };
        await supabase
          .from('cats')
          .update({ pos_x: spot.x, pos_y: spot.y, scale: spot.scale })
          .eq('id', newCat.id);

        setCats((prev) => [...prev, newCat]);
        setMessage('新しい猫が集会に参加しました！');
      }
    } catch (err) {
      setMessage('通信エラー: ' + (err instanceof Error ? err.message : String(err)));
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleDeleteSelected = async () => {
    if (!selectedId) return;
    if (!confirm('この猫を和室から退出させますか？')) return;

    const { error } = await supabase.from('cats').delete().eq('id', selectedId);
    if (error) {
      setMessage('退出に失敗しました（SupabaseのDELETE権限を確認してください）');
    } else {
      setCats((prev) => prev.filter((c) => c.id !== selectedId));
      setSelectedId(null);
      setMessage('猫が和室から退出しました');
    }
  };

  const handleChangeScale = async (delta: number) => {
    if (!selectedCat) return;
    const nextScale = clampCatScale(selectedCat.scale + delta);
    setCats((prev) =>
      prev.map((c) => (c.id === selectedCat.id ? { ...c, scale: nextScale } : c))
    );
    const { error } = await supabase
      .from('cats')
      .update({ scale: nextScale })
      .eq('id', selectedCat.id);
    if (error) {
      setMessage('サイズの保存に失敗しました');
    }
  };

  const handleToggleFlip = async () => {
    if (!selectedCat) return;
    const nextFlip = !selectedCat.flip_x;
    setCats((prev) =>
      prev.map((c) => (c.id === selectedCat.id ? { ...c, flip_x: nextFlip } : c))
    );
    const { error } = await supabase
      .from('cats')
      .update({ flip_x: nextFlip })
      .eq('id', selectedCat.id);
    if (error) {
      setMessage('向きの保存に失敗しました');
    }
  };

  const handleShare = async () => {
    const result = await shareRoomUrl('猫の集会');
    if (result === 'copied') {
      showToast('リンクをコピーしました');
    } else if (result === 'shared') {
      showToast('共有しました');
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingId) return;

    if (startPosRef.current) {
      const dx = Math.abs(e.clientX - startPosRef.current.x);
      const dy = Math.abs(e.clientY - startPosRef.current.y);
      if (dx > 5 || dy > 5) {
        movedRef.current = true;
      }
    }

    if (!movedRef.current) return;

    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.max(5, Math.min(95, ((e.clientX - rect.left) / rect.width) * 100));
    const y = Math.max(20, Math.min(95, ((e.clientY - rect.top) / rect.height) * 100));

    setCats((prev) =>
      prev.map((cat) => (cat.id === draggingId ? { ...cat, pos_x: x, pos_y: y } : cat))
    );
  };

  const handlePointerUp = async () => {
    if (!draggingId) return;
    const targetId = draggingId;
    const wasMoved = movedRef.current;
    setDraggingId(null);
    movedRef.current = false;
    startPosRef.current = null;

    if (!wasMoved) {
      setSelectedId(targetId);
      triggerReaction(targetId);
      return;
    }

    const movedCat = cats.find((c) => c.id === targetId);
    if (movedCat) {
      const { error } = await supabase
        .from('cats')
        .update({
          pos_x: Math.round(movedCat.pos_x * 10) / 10,
          pos_y: Math.round(movedCat.pos_y * 10) / 10,
        })
        .eq('id', movedCat.id);

      if (error) {
        setMessage('位置の保存に失敗しました');
      } else {
        setMessage('位置を保存しました');
      }
    }
  };

  const sortedCats = [...cats].sort((a, b) => a.pos_y - b.pos_y);

  const overlayClass =
    activePeriod === 'evening'
      ? 'bg-orange-500/20 mix-blend-multiply'
      : activePeriod === 'night'
      ? 'bg-indigo-950/35'
      : 'bg-transparent';

  return (
    <main className="min-h-screen bg-[#f5efe6] flex flex-col items-center p-4 gap-4">
      <CatRoomControls
        selectedCatId={isPhotoMode ? null : selectedCat?.id ?? null}
        selectedScale={selectedCat?.scale ?? 1.0}
        isPhotoMode={isPhotoMode}
        shareMessage={shareMessage}
        onChangeScale={handleChangeScale}
        onToggleFlip={handleToggleFlip}
        onTogglePhotoMode={() => {
          setSelectedId(null);
          setIsPhotoMode((prev) => !prev);
        }}
        onShare={handleShare}
      />

      {!isPhotoMode && (
        <h1 className="text-xl font-bold text-[#4a3b2c]">猫の集会</h1>
      )}

      {/* 和室エリア */}
      <div
        className="relative w-full max-w-md aspect-square bg-[#d8c39e] rounded-xl overflow-hidden border-4 border-[#8c6b4a] shadow-md touch-none"
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerUp}
        onPointerDown={() => setSelectedId(null)}
      >
        <img
          src="/rooms/washitsu-kotatsu.jpg"
          alt="和室"
          className="absolute inset-0 w-full h-full object-cover pointer-events-none select-none"
          style={{ imageRendering: 'pixelated' }}
        />

        {sortedCats.map((cat, idx) => {
          const reaction = reactions[cat.id];
          const isSelected = !isPhotoMode && selectedId === cat.id;
          return (
            <div
              key={cat.id}
              onPointerDown={(e) => {
                if (isPhotoMode) return;
                e.stopPropagation();
                setDraggingId(cat.id);
                movedRef.current = false;
                startPosRef.current = { x: e.clientX, y: e.clientY };
              }}
              className={`absolute select-none ${
                isPhotoMode ? 'pointer-events-none' : 'cursor-grab active:cursor-grabbing'
              }`}
              style={{
                left: `${cat.pos_x}%`,
                top: `${cat.pos_y}%`,
                transform: 'translate(-50%, -100%)',
                height: '22%',
              }}
            >
              {reaction && !isPhotoMode && (
                <div
                  key={reaction.key}
                  className="absolute -top-7 left-1/2 -translate-x-1/2 whitespace-nowrap bg-white/95 text-[#4a3b2c] text-xs font-bold px-2 py-0.5 rounded-full border border-[#8c6b4a]/40 shadow-sm pointer-events-none animate-bounce"
                >
                  {reaction.text}
                </div>
              )}

              <div
                className="h-full"
                style={{ animationDelay: `${(idx * 0.7) % 3}s` }}
              >
                <img
                  src={cat.image_url}
                  alt="猫"
                  className={`h-full w-auto pointer-events-none select-none transition-transform duration-150 ${
                    isSelected ? 'drop-shadow-[0_0_4px_rgba(255,200,100,0.95)]' : ''
                  }`}
                  style={{
                    transform: `scaleX(${cat.flip_x ? -1 : 1}) scale(${cat.scale}) ${
                      reaction ? 'translateY(-6px)' : ''
                    }`,
                    transformOrigin: 'bottom center',
                    imageRendering: 'auto',
                  }}
                />
              </div>
            </div>
          );
        })}

        <div
          className={`absolute inset-0 pointer-events-none transition-colors duration-700 ${overlayClass}`}
        />
      </div>

      {!isPhotoMode && (
        <>
          {/* 時間帯の切り替えボタン */}
          <div className="flex items-center gap-1.5 bg-[#e8dfd2] p-1 rounded-full text-xs">
            {(
              [
                ['auto', '自動'],
                ['day', '昼'],
                ['evening', '夕方'],
                ['night', '夜'],
              ] as [TimeMode, string][]
            ).map(([mode, label]) => (
              <button
                key={mode}
                onClick={() => setTimeMode(mode)}
                className={`px-3 py-1 rounded-full font-bold transition-colors ${
                  timeMode === mode
                    ? 'bg-[#8c6b4a] text-white shadow-sm'
                    : 'text-[#6e5a46] hover:bg-white/50'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            disabled={uploading}
            onChange={handleFileChange}
          />

          <div className="flex items-center gap-3">
            <button
              onClick={() => setShowRuleModal(true)}
              disabled={uploading}
              className="cursor-pointer bg-[#8c6b4a] hover:bg-[#73563a] disabled:opacity-60 text-white font-bold py-2.5 px-5 rounded-full shadow"
            >
              {uploading ? '処理中...' : '猫の画像を追加する'}
            </button>

            {selectedId && (
              <button
                onClick={handleDeleteSelected}
                className="bg-white hover:bg-red-50 text-red-600 border border-red-200 text-sm font-bold py-2.5 px-4 rounded-full shadow-sm"
              >
                退出させる
              </button>
            )}
          </div>

          {message && <p className="text-sm text-[#4a3b2c]">{message}</p>}
          <p className="text-xs text-[#7a6855]">
            現在の参加数：{cats.length} 匹（タップでなでる・選択／ドラッグで移動）
          </p>
        </>
      )}

      {/* ルール確認モーダル */}
      {showRuleModal && (
        <div
          className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4"
          onClick={() => setShowRuleModal(false)}
        >
          <div
            className="bg-[#faf6f0] border-2 border-[#8c6b4a] rounded-2xl max-w-xs w-full p-5 shadow-xl flex flex-col gap-4"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="text-base font-bold text-[#4a3b2c] text-center">
              参加まえの小さなお願い
            </h2>

            <ul className="text-sm text-[#4a3b2c] space-y-2 list-disc pl-5">
              <li>
                <strong>1匹だけ</strong>が写っている写真を選んでください
              </li>
              <li>
                <strong>人や顔</strong>が写り込んでいないものを使ってください
              </li>
              <li>
                和室には<strong>変換後のドット絵のみ</strong>が公開されます
              </li>
            </ul>

            <div className="flex flex-col gap-2 pt-1">
              <button
                onClick={() => {
                  setShowRuleModal(false);
                  fileInputRef.current?.click();
                }}
                className="w-full bg-[#8c6b4a] hover:bg-[#73563a] text-white font-bold py-2.5 rounded-full shadow text-sm"
              >
                OK、画像を選ぶ
              </button>
              <button
                onClick={() => setShowRuleModal(false)}
                className="w-full bg-transparent hover:bg-[#e8dfd2] text-[#7a6855] font-bold py-2 rounded-full text-sm"
              >
                やめる
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
