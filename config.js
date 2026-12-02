// 複製成 config.js 後填入。這兩個值本來就是「公開」的（Publishable key 設計上可放前端），
// 真正的保護靠資料庫 RLS + RPC 的後端檢查。絕對不要把 secret key / service_role 放這裡。
window.IGR_REVIEW_CONFIG = {
  supabaseUrl: 'https://hzxfzsihegnzwlostovm.supabase.co',
  supabasePublishableKey: 'sb_publishable_zNSE3vjIQ6AaCTvASR-5pg_kYTEFTSH',
};
