import crypto from 'crypto';
import type { SupabaseClient } from '@supabase/supabase-js';

export const MAX_CATS = 12;
export const COOLDOWN_SECONDS = 60;
export const DAILY_LIMIT = 5;

export function getClientKey(req: Request): string {
  const ip =
    req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    req.headers.get('x-real-ip') ||
    'unknown';
  return crypto.createHash('sha256').update(ip).digest('hex').slice(0, 16);
}

export async function checkGenerationGuard(
  supabaseAdmin: SupabaseClient,
  req: Request
): Promise<
  | { ok: true; clientKey: string }
  | { ok: false; status: number; error: string }
> {
  const { count, error: countError } = await supabaseAdmin
    .from('cats')
    .select('*', { count: 'exact', head: true })
    .eq('is_in_room', true);

  if (countError) {
    console.error('checkGenerationGuard cats countError:', countError);
    return { ok: false, status: 500, error: 'お部屋の確認に失敗しました' };
  }
  if ((count ?? 0) >= MAX_CATS) {
    return {
      ok: false,
      status: 429,
      error: 'お部屋の猫がいっぱいです（退出が出ると追加できます）',
    };
  }

  const clientKey = getClientKey(req);
  const sinceDay = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

  const { data: recentLogs, error: logError } = await supabaseAdmin
    .from('generation_logs')
    .select('created_at')
    .eq('client_key', clientKey)
    .gte('created_at', sinceDay)
    .order('created_at', { ascending: false });

  if (logError) {
    console.error('checkGenerationGuard logError:', logError);
    return { ok: false, status: 500, error: '利用回数の確認に失敗しました' };
  }

  if (recentLogs && recentLogs.length > 0) {
    const lastMs = new Date(recentLogs[0].created_at).getTime();
    if (Date.now() - lastMs < COOLDOWN_SECONDS * 1000) {
      return {
        ok: false,
        status: 429,
        error: '少し時間を置いてから（約1分・60秒）お試しください',
      };
    }
    if (recentLogs.length >= DAILY_LIMIT) {
      return {
        ok: false,
        status: 429,
        error: '本日の追加上限に達しました',
      };
    }
  }

  return { ok: true, clientKey };
}

export async function recordGenerationLog(
  supabaseAdmin: SupabaseClient,
  clientKey: string
): Promise<void> {
  const { error } = await supabaseAdmin
    .from('generation_logs')
    .insert({ client_key: clientKey });
  if (error) {
    console.error('recordGenerationLog error:', error);
  }
}