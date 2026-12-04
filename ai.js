// 免登入 AI 操作頁：打開網址就執行一次，並把結果用純文字寫在頁面上（給 AI／人讀）。
// 網址：ai.html?t=<token>&action=approve            → 核准
//       ai.html?t=<token>&action=reject&reason=原因  → 退回（原因必填，需 URL 編碼）
// 權限全在資料庫的 igr_ai_act（只驗 token；一次性；綁定單一版本；發布時間後失效）。這裡不放任何密鑰。
(async () => {
  const cfg = window.IGR_REVIEW_CONFIG || {};
  const out = document.getElementById('out');
  const q = new URLSearchParams(location.search);
  const token = (q.get('t') || '').trim();
  const action = (q.get('action') || '').trim();
  const reason = q.get('reason');
  const show = (lines) => { const text = lines.filter(Boolean).join('\n'); out.textContent = text; document.title = text.split('\n')[0]; };
  // 先把網址上的 token 從網址列移除，避免被瀏覽器歷史／截圖外流（已讀取到變數）。
  try { history.replaceState(null, '', location.pathname); } catch (e) {}
  if (!token || !['approve', 'reject'].includes(action)) {
    show(['結果：失敗', '原因：網址不完整（需要 t 與 action=approve 或 action=reject）。', '沒有做任何動作。']); return;
  }
  if (action === 'reject' && (!reason || reason.trim().length < 2)) {
    show(['結果：尚未送出', '原因：退回需要填寫原因。請在網址後面加上 &reason=原因（原因要做 URL 編碼）後再開一次。', '沒有做任何動作；連結仍然有效。']); return;
  }
  let r;
  try {
    const res = await fetch(cfg.supabaseUrl + '/rest/v1/rpc/igr_ai_act', {
      method: 'POST', headers: { 'Content-Type': 'application/json', apikey: cfg.supabasePublishableKey },
      body: JSON.stringify({ p_token: token, p_reason: action === 'reject' ? reason : null, p_expect: action }),
    });
    r = await res.json();
    if (!res.ok) { show(['結果：失敗', '原因：伺服器回應 ' + res.status + '，' + ((r && (r.message || r.hint)) || ''), '無法確認是否已處理；請稍後再開一次這個連結，若顯示「已使用過」代表第一次已成功。']); return; }
  } catch (e) {
    show(['結果：失敗', '原因：連線失敗（' + e.message + '）。', '無法確認是否已處理；請稍後再開一次這個連結，若顯示「已使用過」代表第一次已成功。']); return;
  }
  const act = r.action === 'approve' ? '核准' : r.action === 'reject' ? '退回' : (action === 'approve' ? '核准' : '退回');
  show([
    '結果：' + (r.ok ? '成功' : '失敗') + '（代碼 ' + (r.code || '-') + '）',
    '動作：' + act,
    r.title ? '稿件：' + r.title + '（v' + r.version_no + '）' : '',
    r.publish_at_tw ? '預計發布時間：' + r.publish_at_tw : '',
    r.ig_username ? '目標 IG：@' + r.ig_username : '',
    '說明：' + (r.message || ''),
  ]);
})();
