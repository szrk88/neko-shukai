'use client';

import { useEffect, useRef, useState } from 'react';
import { supabase } from '@/lib/supabase';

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
  { x: 50, y: 66, scale: 0.95 }, // こたつの上（中央）
  { x: 32, y: 74, scale: 1.0 },  // 左手前の座布団あたり
  { x: 66, y: 76, scale: 1.0 },  // 右手前の座布団あたり
  { x: 62, y: 58, scale: 0.85 }, // 右奥の座布団あたり
  { x: 38, y: 60, scale: 0.85 }, // 左奥の座布団あたり
  { x: 58, y: 47, scale: 0.72 }, // 縁側（奥）
  { x: 45, y: 83, scale: 1.05 }, // 手前のたたみ
  { x: 24, y: 66, scale: 0.9 },  // 左のたたみ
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

  const movedRef = useRef(false);
  const startPosRef = useRef<{ x: number; y: number } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const fetchCats = async () => {
    const { data, error } = await supabase
      .from('cats')
      .select('*')
      .order('created_at', { ascending: true });
    if (!error && data) {
      setCats(data);
    }
  };

  useEffect(() => {
    fetchCats();
    setCurrentHour(new Date().getHours());
  }, []);

  const activePeriod = timeMode === 'auto' ? getTimePeriod(currentHour) : timeMode;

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
        };
        await supabase
          .from('cats')
          .update({ pos_x: spot.x, pos_y: spot.y, scale: spot.scale })
          .eq('id', newCat.id);

        setCats((prev) => [...prev, newCat]);
        setMessage('新しい猫が集会に参加しました！');
      }
    } catch {
      setMessage('通信エラーが発生しました');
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

  // 時間帯ごとの色味オーバーレイ
  const overlayClass =
    activePeriod === 'evening'
      ? 'bg-orange-500/20 mix-blend-multiply'
      : activePeriod === 'night'
      ? 'bg-indigo-950/35'
      : 'bg-transparent';

  return (
    <main className="min-h-screen bg-[#f5efe6] flex flex-col items-center p-4 gap-4">
      <h1 className="text-xl font-bold text-[#4a3b2c]">猫の集会</h1>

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
          const isSelected = selectedId === cat.id;
          return (
            <div
              key={cat.id}
              onPointerDown={(e) => {
                e.stopPropagation();
                setDraggingId(cat.id);
                movedRef.current = false;
                startPosRef.current = { x: e.clientX, y: e.clientY };
              }}
              className="absolute cursor-grab active:cursor-grabbing select-none"
              style={{
                left: `${cat.pos_x}%`,
                top: `${cat.pos_y}%`,
                transform: 'translate(-50%, -100%)',
                height: '18%',
              }}
            >
              {reaction && (
                <div
                  key={reaction.key}
                  className="absolute -top-7 left-1/2 -translate-x-1/2 whitespace-nowrap bg-white/95 text-[#4a3b2c] text-xs font-bold px-2 py-0.5 rounded-full border border-[#8c6b4a]/40 shadow-sm pointer-events-none animate-bounce"
                >
                  {reaction.text}
                </div>
              )}

              {/* 呼吸モーション用ラッパー */}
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
                    imageRendering: 'pixelated',
                  }}
                />
              </div>
            </div>
          );
        })}

        {/* 時間帯オーバーレイ（操作の邪魔をしないよう pointer-events-none） */}
        <div
          className={`absolute inset-0 pointer-events-none transition-colors duration-700 ${overlayClass}`}
        />
      </div>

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

      {/* 隠れたファイル選択input */}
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
