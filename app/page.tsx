'use client';

import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';

type Cat = {
  id: string;
  image_url: string;
  pos_x: number;
  pos_y: number;
  flip_x: boolean;
  scale: number;
};

// 和室（クォータービュー）の座りやすいスポット（%指定）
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

export default function Home() {
  const [cats, setCats] = useState<Cat[]>([]);
  const [uploading, setUploading] = useState(false);
  const [message, setMessage] = useState('');
  const [draggingId, setDraggingId] = useState<string | null>(null);

  const fetchCats = async () => {
    const { data, error } = await supabase
      .from('cats')
      .select('*')
      .order('created_at', { ascending: true });
    if (!error && data) {
      // すでにある猫も、一旦きれいなスポットに割り当てて表示
      const placed = data.map((cat, i) => {
        const spot = ROOM_SPOTS[i % ROOM_SPOTS.length];
        return { ...cat, pos_x: spot.x, pos_y: spot.y, scale: spot.scale };
      });
      setCats(placed);
    }
  };

  useEffect(() => {
    fetchCats();
  }, []);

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
        setCats((prev) => [
          ...prev,
          { ...json.cat, pos_x: spot.x, pos_y: spot.y, scale: spot.scale },
        ]);
        setMessage('新しい猫が集会に参加しました！ドラッグで位置を動かせます');
      }
    } catch {
      setMessage('通信エラーが発生しました');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  // ドラッグ移動
  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingId) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.max(5, Math.min(95, ((e.clientX - rect.left) / rect.width) * 100));
    const y = Math.max(20, Math.min(95, ((e.clientY - rect.top) / rect.height) * 100));

    setCats((prev) =>
      prev.map((cat) => (cat.id === draggingId ? { ...cat, pos_x: x, pos_y: y } : cat))
    );
  };

  // 手前にいる猫ほど上に重なるように並び替え（遠近感）
  const sortedCats = [...cats].sort((a, b) => a.pos_y - b.pos_y);

  return (
    <main className="min-h-screen bg-[#f5efe6] flex flex-col items-center p-4 gap-4">
      <h1 className="text-xl font-bold text-[#4a3b2c]">猫の集会（仮モード）</h1>

      {/* 和室エリア */}
      <div
        className="relative w-full max-w-md aspect-square bg-[#d8c39e] rounded-xl overflow-hidden border-4 border-[#8c6b4a] shadow-md touch-none"
        onPointerMove={handlePointerMove}
        onPointerUp={() => setDraggingId(null)}
        onPointerLeave={() => setDraggingId(null)}
      >
        <img
          src="/rooms/washitsu-kotatsu.jpg"
          alt="和室"
          className="absolute inset-0 w-full h-full object-cover pointer-events-none select-none"
          style={{ imageRendering: 'pixelated' }}
        />

        {sortedCats.map((cat) => (
          <img
            key={cat.id}
            src={cat.image_url}
            alt="猫"
            onPointerDown={(e) => {
              e.stopPropagation();
              setDraggingId(cat.id);
            }}
            className="absolute cursor-grab active:cursor-grabbing select-none"
            style={{
              left: `${cat.pos_x}%`,
              top: `${cat.pos_y}%`,
              transform: `translate(-50%, -100%) scaleX(${cat.flip_x ? -1 : 1}) scale(${cat.scale})`,
              transformOrigin: 'bottom center',
              imageRendering: 'pixelated',
              height: '18%', // 全体のサイズを少し小さめに調整（18%）
              width: 'auto',
            }}
          />
        ))}
      </div>

      <label className="cursor-pointer bg-[#8c6b4a] hover:bg-[#73563a] text-white font-bold py-2.5 px-5 rounded-full shadow">
        {uploading ? '処理中...' : '猫の画像を追加する'}
        <input
          type="file"
          accept="image/*"
          className="hidden"
          disabled={uploading}
          onChange={handleFileChange}
        />
      </label>

      {message && <p className="text-sm text-[#4a3b2c]">{message}</p>}
      <p className="text-xs text-[#7a6855]">
        現在の参加数：{cats.length} 匹（猫はドラッグで動かせます）
      </p>
    </main>
  );
}
