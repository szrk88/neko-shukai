import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

function getAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false } });
}

export async function POST(req: Request) {
  const supabaseAdmin = getAdminClient();
  if (!supabaseAdmin) {
    return NextResponse.json({ error: 'server_config_missing' }, { status: 500 });
  }

  let body: {
    catId?: string;
    ownerToken?: string;
    isInRoom?: boolean;
    posX?: number;
    posY?: number;
    scale?: number;
    flipX?: boolean;
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 });
  }

  const { catId, ownerToken, isInRoom, posX, posY, scale, flipX } = body;
  if (!catId || !ownerToken) {
    return NextResponse.json({ error: 'invalid_request' }, { status: 400 });
  }

  const patch: Record<string, unknown> = {};
  if (typeof isInRoom === 'boolean') {
    if (isInRoom) {
      const maxCats = Number(process.env.MAX_CATS ?? 12);
      const { count, error: countError } = await supabaseAdmin
        .from('cats')
        .select('id', { count: 'exact', head: true })
        .eq('is_in_room', true);

      if (countError) {
        return NextResponse.json({ error: 'count_failed' }, { status: 500 });
      }
      if ((count ?? 0) >= maxCats) {
        return NextResponse.json({ error: 'room_full' }, { status: 409 });
      }
    }
    patch.is_in_room = isInRoom;
  }
  if (typeof posX === 'number' && Number.isFinite(posX)) patch.pos_x = posX;
  if (typeof posY === 'number' && Number.isFinite(posY)) patch.pos_y = posY;
  if (typeof scale === 'number' && Number.isFinite(scale)) patch.scale = scale;
  if (typeof flipX === 'boolean') patch.flip_x = flipX;

  if (Object.keys(patch).length === 0) {
    return NextResponse.json({ error: 'nothing_to_update' }, { status: 400 });
  }

  const { data, error } = await supabaseAdmin
    .from('cats')
    .update(patch)
    .eq('id', catId)
    .eq('owner_token', ownerToken)
    .select('id, is_in_room, pos_x, pos_y, scale, flip_x')
    .maybeSingle();

  if (error) {
    return NextResponse.json({ error: 'update_failed' }, { status: 500 });
  }
  if (!data) {
    return NextResponse.json({ error: 'forbidden_or_not_found' }, { status: 403 });
  }

  return NextResponse.json({ ok: true, cat: data });
}
