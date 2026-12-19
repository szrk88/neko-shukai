import { NextRequest, NextResponse } from 'next/server';
import sharp from 'sharp';
import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

/**
 * 四隅からつながっている背景色だけを透明化する（フラッドフィル）
 */
async function removeBgFloodFill(
  inputBuffer: Buffer,
  tolerance = 40,
  targetHeight = 256
): Promise<Buffer> {
  const { data, info } = await sharp(inputBuffer)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const { width, height, channels } = info;
  const bgR = data[0];
  const bgG = data[1];
  const bgB = data[2];

  const isBg = (idx: number) =>
    Math.abs(data[idx] - bgR) <= tolerance &&
    Math.abs(data[idx + 1] - bgG) <= tolerance &&
    Math.abs(data[idx + 2] - bgB) <= tolerance;

  const visited = new Uint8Array(width * height);
  const queue: number[] = [
    0,
    width - 1,
    (height - 1) * width,
    height * width - 1,
  ];
  for (const p of queue) visited[p] = 1;

  while (queue.length > 0) {
    const pos = queue.shift()!;
    const idx = pos * channels;

    if (isBg(idx)) {
      data[idx + 3] = 0;
      const x = pos % width;
      const y = Math.floor(pos / width);

      const neighbors = [
        [x - 1, y],
        [x + 1, y],
        [x, y - 1],
        [x, y + 1],
      ];
      for (const [nx, ny] of neighbors) {
        if (nx >= 0 && nx < width && ny >= 0 && ny < height) {
          const nPos = ny * width + nx;
          if (!visited[nPos]) {
            visited[nPos] = 1;
            queue.push(nPos);
          }
        }
      }
    }
  }

  return sharp(data, { raw: { width, height, channels } })
    .trim()
    .resize({
      height: targetHeight,
      kernel: sharp.kernel.lanczos3,
    })
    .sharpen(1.2)
    .png()
    .toBuffer();
}

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const file = formData.get('image');

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: 'image ファイルが指定されていません' },
        { status: 400 }
      );
    }

    const inputArrayBuffer = await file.arrayBuffer();
    // 仮モード：AIを通さず、そのまま透過＆64px化（0円検証用）
    const outputBuffer = await removeBgFloodFill(
      Buffer.from(inputArrayBuffer),
      40,
      64
    );

    // 1. Supabase Storage の 'cats' バケットに保存
    const fileName = `cat-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.png`;
    const { error: uploadError } = await supabase.storage
      .from('cats')
      .upload(fileName, outputBuffer, {
        contentType: 'image/png',
        upsert: false,
      });

    if (uploadError) {
      throw uploadError;
    }

    // 2. 公開URLを取得
    const { data: urlData } = supabase.storage
      .from('cats')
      .getPublicUrl(fileName);

    // 3. 和室のランダムな位置に配置して DB に登録
    const posX = Math.floor(15 + Math.random() * 70); // 15%〜85%
    const posY = Math.floor(45 + Math.random() * 35); // 45%〜80%
    const flipX = Math.random() > 0.5;

    const { data: inserted, error: insertError } = await supabase
      .from('cats')
      .insert({
        image_url: urlData.publicUrl,
        pose: 'sitting',
        pos_x: posX,
        pos_y: posY,
        flip_x: flipX,
        scale: 1.0,
      })
      .select()
      .single();

    if (insertError) {
      throw insertError;
    }

    return NextResponse.json({ cat: inserted }, { status: 200 });
  } catch (err) {
    console.error('Convert/Save error:', err);
    return NextResponse.json(
      {
        error: '画像の透過・保存に失敗しました',
        detail: err instanceof Error ? err.message : String(err),
      },
      { status: 500 }
    );
  }
}
