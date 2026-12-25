import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import sharp from 'sharp';
import { createClient } from '@supabase/supabase-js';
import { GoogleGenAI } from '@google/genai';
import {
  checkGenerationGuard,
  recordGenerationLog,
} from '@/lib/generation-guard';

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
]);
const MAX_FILE_BYTES = 5 * 1024 * 1024;

function getSupabaseAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    console.error("Missing Supabase admin env:", { hasUrl: Boolean(url), hasServiceKey: Boolean(serviceKey) });
  }
  return createClient(
    url!,
    serviceKey || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { auth: { persistSession: false } }
  );
}

function getAi() {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is missing");
  }
  return new GoogleGenAI({ apiKey, vertexai: false });
}

async function checkImageSafetyWithGemini(
  inputBuffer: Buffer,
  mimeType: string
/* NEKO_ANIMAL_COUNT_V1 */
): Promise<{ ok: boolean; reason: 'ok' | 'human' | 'nsfw' | 'other' | 'multiple_animals' }> {
  const base64Image = inputBuffer.toString('base64');

  const response = await getAi().models.generateContent({
    model: 'gemini-3.5-flash-lite',
    contents: [
      {
        role: 'user',
        parts: [
          { inlineData: { mimeType, data: base64Image } },
          {
            text: [
              'この画像が「猫の集会」アプリに投稿可能か判定してください。',
              'ルール：猫・犬・亀・鳥・小動物などのペット単体（1匹だけ）はOK。動物が2匹以上写っている場合はNG。',
              '人間の顔・自撮り・人物が主役の写真、わいせつ/性的、暴力的、グロテスク、文字だらけのスクショはNG。',
              'JSONのみで返答: {"ok":boolean,"animalCount":number,"reason":"ok|human|nsfw|multiple_animals|other"}',
            ].join('\n'),
          },
        ],
      },
    ],
    config: { responseMimeType: 'application/json' },
  });

  try {
    const parsed = JSON.parse(response.text ?? '{}');
    const animalCount = typeof parsed.animalCount === 'number' && Number.isFinite(parsed.animalCount) ? parsed.animalCount : 1;
    if (animalCount >= 2 || parsed.reason === 'multiple_animals') {
      return { ok: false, reason: 'multiple_animals' };
    }
    return {
      ok: Boolean(parsed.ok),
      reason:
        parsed.reason === 'human' ||
        parsed.reason === 'nsfw' ||
        parsed.reason === 'other'
          ? parsed.reason
          : 'other',
    };
  } catch {
    return { ok: false, reason: 'other' };
  }
}

async function convertCatWithGemini(
  inputBuffer: Buffer,
  mimeType: string
): Promise<Buffer> {
  const base64Image = inputBuffer.toString('base64');

  const prompt = [
    'この写真に写っている猫を、絵柄だけ「日本の和室（2Dゲーム背景）に馴染む、細いこげ茶色の輪郭線がある繊細なピクセルアート風イラスト」に変換してください。',
    '最優先事項（絶対守ること）:',
    '- 別の猫に描き換えないこと。デフォルメや過度なキャラクター化はしないこと。',
    '- 写真の猫の「毛柄の左右の配置・色の割合・顔の形・耳の形や角度・目の色と形・鼻の色・体型（ふっくら/細身）」を忠実に再現し、飼い主が見て「うちの子そのまま」と分かるようにすること。',
    '- ポーズはおすわり（sitting）で全身が途切れず画面中央に収まること。',
    '- 背景透過処理のため、背景は必ず完全な単色の鮮やかな黄緑（#00FF00）にし、床の影・模様・テキスト・枠線は一切描かないこと。',
  ].join('\n');

  const response = await getAi().models.generateContent({
    model: 'gemini-2.5-flash-image',
    contents: [
      {
        role: 'user',
        parts: [
          { text: prompt },
          {
            inlineData: {
              mimeType: mimeType || 'image/jpeg',
              data: base64Image,
            },
          },
        ],
      },
    ],
    config: { responseModalities: ['IMAGE'] },
  });

  const parts = response.candidates?.[0]?.content?.parts ?? [];
  const imagePart = parts.find((p) => p.inlineData?.data);

  if (!imagePart?.inlineData?.data) {
    throw new Error('Gemini から画像が返ってきませんでした');
  }

  return Buffer.from(imagePart.inlineData.data, 'base64');
}

async function removeBgFloodFill(
  inputBuffer: Buffer,
  tolerance = 40,
  targetHeight = 384
): Promise<Buffer> {
  const { data, info } = await sharp(inputBuffer)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const { width, height, channels } = info;
  const cornerOffsets = [
    0,
    (width - 1) * channels,
    (height - 1) * width * channels,
    ((height - 1) * width + (width - 1)) * channels,
  ];
  const bgR = Math.round(cornerOffsets.reduce((s, o) => s + data[o], 0) / cornerOffsets.length);
  const bgG = Math.round(cornerOffsets.reduce((s, o) => s + data[o + 1], 0) / cornerOffsets.length);
  const bgB = Math.round(cornerOffsets.reduce((s, o) => s + data[o + 2], 0) / cornerOffsets.length);

  const isBg = (idx: number) => {
    const r = data[idx];
    const g = data[idx + 1];
    const b = data[idx + 2];
    const nearCorner =
      Math.abs(r - bgR) <= tolerance &&
      Math.abs(g - bgG) <= tolerance &&
      Math.abs(b - bgB) <= tolerance;
    const isGreenScreen = g > 65 && g - r > 15 && g - b > 15;
    return nearCorner || isGreenScreen;
  };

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
    .resize({ height: targetHeight, kernel: sharp.kernel.lanczos3 })
    .sharpen({ sigma: 1.5 })
    .png()
    .toBuffer();
}

export async function POST(req: NextRequest) {
  try {
    const supabaseAdmin = getSupabaseAdmin();
    const guard = await checkGenerationGuard(supabaseAdmin, req);
    if (!guard.ok) {
      return NextResponse.json({ error: guard.error }, { status: guard.status });
    }

    const formData = await req.formData();
    const file = formData.get('image');

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: 'image ファイルが指定されていません' },
        { status: 400 }
      );
    }

    if (!ALLOWED_MIME_TYPES.has(file.type)) {
      return NextResponse.json(
        { error: 'JPEG / PNG / WebP の画像を選んでください' },
        { status: 400 }
      );
    }

    if (file.size > MAX_FILE_BYTES) {
      return NextResponse.json(
        { error: '画像サイズは 5MB 以下にしてください' },
        { status: 400 }
      );
    }

    const inputBuffer = Buffer.from(await file.arrayBuffer());

    const metadata = await sharp(inputBuffer).metadata();
    if (!metadata.width || !metadata.height) {
      return NextResponse.json(
        { error: '画像を読み込めませんでした' },
        { status: 400 }
      );
    }

    const safety = await checkImageSafetyWithGemini(inputBuffer, file.type);
    if (!safety.ok) {
      return NextResponse.json(
        {
          error:
            safety.reason === 'multiple_animals'
              ? '動物は1匹だけ写っている写真を選んでください。'
              : safety.reason === 'human'
                ? '人物や顔写真は登録できません。ペットの写真を選んでください。'
                : 'この画像は登録できませんでした。',
        },
        { status: 400 }
      );
    }

    await recordGenerationLog(supabaseAdmin, guard.clientKey);

    const generatedBuffer = await convertCatWithGemini(inputBuffer, file.type);
    const outputBuffer = await removeBgFloodFill(generatedBuffer, 25, 384);

    const fileName = `cat-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.png`;
    const { error: uploadError } = await supabaseAdmin.storage
      .from('cats')
      .upload(fileName, outputBuffer, {
        contentType: 'image/png',
        upsert: false,
      });

    if (uploadError) {
      throw uploadError;
    }

    const { data: urlData } = supabaseAdmin.storage
      .from('cats')
      .getPublicUrl(fileName);

    const posX = Math.floor(15 + Math.random() * 70);
    const ownerToken = crypto.randomUUID();
    const posY = Math.floor(45 + Math.random() * 35);
    const flipX = Math.random() > 0.5;

    const { data: inserted, error: insertError } = await supabaseAdmin
      .from('cats')
      .insert({
        owner_token: ownerToken,
        is_in_room: true,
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

    return NextResponse.json({ cat: inserted, ownerToken }, { status: 200 });
  } catch (err) {
    console.error('Convert/Save error:', err);
    return NextResponse.json(
      {
        error: '画像の変換・透過・保存に失敗しました',
        detail: err instanceof Error ? err.message : (typeof err === "object" && err !== null && "message" in err ? String((err as { message: unknown }).message) : JSON.stringify(err)),
      },
      { status: 500 }
    );
  }
}
