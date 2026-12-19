'use client';

type CatSprite = {
  id: string;
  name: string;
  src: string;
  x: number;
  y: number;
  scale?: number;
  flipX?: boolean;
};

const SAMPLE_CATS: CatSprite[] = [
  { id: '1', name: 'キジ白', src: '/cats/kijishiro.png', x: 30, y: 52, scale: 1 },
  { id: '2', name: '黒猫',   src: '/cats/black.png',     x: 58, y: 58, scale: 0.95 },
  { id: '3', name: '白猫',   src: '/cats/white.png',     x: 72, y: 50, scale: 0.9, flipX: true },
  { id: '4', name: '三毛',   src: '/cats/calico.png',    x: 64, y: 68, scale: 1 },
  { id: '5', name: '茶トラ', src: '/cats/ginger.png',    x: 34, y: 66, scale: 1 },
];

export function CatGatheringRoom() {
  return (
    <div className="relative mx-auto w-full max-w-[430px] aspect-[9/16] overflow-hidden bg-[#1e2430] select-none">
      {/* 和室背景（9:16） */}
      <img
        src="/rooms/washitsu-kotatsu.png"
        alt="こたつのある和室"
        className="pixelated absolute inset-0 h-full w-full object-cover pointer-events-none"
        draggable={false}
      />

      {/* 猫レイヤー */}
      {SAMPLE_CATS.map((cat) => (
        <div
          key={cat.id}
          className="absolute"
          style={{
            left: `${cat.x}%`,
            top: `${cat.y}%`,
            zIndex: Math.round(cat.y),
            transform: `translate(-50%, -100%) scale(${cat.scale ?? 1})`,
          }}
        >
          <img
            src={cat.src}
            alt={cat.name}
            className="pixelated h-16 w-auto drop-shadow-[0_2px_0_rgba(0,0,0,0.25)]"
            style={{
              transform: cat.flipX ? 'scaleX(-1)' : undefined,
            }}
            draggable={false}
          />
        </div>
      ))}
    </div>
  );
}