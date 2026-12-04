// 審稿頁：所有權限判斷都在資料庫（igr_review_get / igr_review_decide）。前端只負責顯示。
(() => {
  const cfg = window.IGR_REVIEW_CONFIG || {};
  const $ = (id) => document.getElementById(id);
  const sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabasePublishableKey, { auth: { persistSession: true, detectSessionInUrl: true, flowType: 'pkce' } });
  const qs = new URLSearchParams(location.search);
  const versionId = qs.get('v');
  // 直達動作：?v=<版本>&action=approve|reject。只負責「顯示確認」，一定要按鈕才會送出；權限仍由資料庫檢查。
  let action = ['approve', 'reject'].includes(qs.get('action')) ? qs.get('action') : null;
  const ERR = {
    IGR_NOT_LOGGED_IN: '請用 Google 帳號登入。', IGR_FORBIDDEN: '這個帳號沒有權限查看這篇稿件。',
    IGR_NOT_FOUND: '找不到這個版本（連結可能不完整）。', IGR_NOT_REVIEWER: '只有指定的審核人可以核准或退回。',
    IGR_SELF_REVIEW: '投稿人不能審核自己的稿件。', IGR_NOT_CURRENT_VERSION: '這是舊版本的連結：投稿人已修改內容，請改用最新一封審稿信的連結。',
    IGR_NOT_PENDING: '這個版本已經不是「待審」狀態。', IGR_ALREADY_DECIDED: '這個版本已經審過了。',
    IGR_REASON_REQUIRED: '退回時請填寫原因。', IGR_TOO_LATE: '發文時間太近或已過，無法核准；請投稿人改時間後重新送審。',
  };
  const STATUS = { pending_review: '待審', approved: '已核准排程', rejected: '已退回', superseded: '已被新版取代', invalidated: '核准已失效',
    withdrawn: '已撤回', cancelled: '已取消', published: '已發布', missed_schedule: '錯過排程', publish_failed: '發布失敗' };
  const say = (text, kind = 'err') => { $('notice').innerHTML = ''; if (!text) return; const d = document.createElement('div'); d.className = 'msg ' + kind; d.textContent = text; $('notice').appendChild(d); };
  const errText = (e) => { const m = String((e && (e.message || e.details)) || e); const k = Object.keys(ERR).find(x => m.includes(x)); return k ? ERR[k] : '發生錯誤：' + m; };

  async function load() {
    if (!versionId || !/^[0-9a-f-]{36}$/i.test(versionId)) { say('連結不完整：缺少版本參數。請從審稿信重新開啟。'); return; }
    const { data: { session } } = await sb.auth.getSession();
    if (!session) { $('login').hidden = false; $('view').hidden = true; $('actions').hidden = true; return; }
    $('login').hidden = true;
    const { data, error } = await sb.rpc('igr_review_get', { p_version_id: versionId });
    if (error) { say(errText(error)); $('me').textContent = session.user.email; return; }
    render(data);
  }
  async function render(d) {
    $('view').hidden = false; say('');
    $('title').textContent = d.title; $('status').textContent = STATUS[d.status] || d.status;
    $('ig').textContent = '@' + d.ig_username; $('when').textContent = d.publish_at_tw; $('who').textContent = d.submitter_email;
    $('ver').textContent = 'v' + d.version_no + (d.is_current ? '（目前版本）' : '（舊版本，不能審核）');
    $('mode').textContent = d.caption_mode + (d.ai_generated ? '（AI 擬稿）' : '');
    $('caption').textContent = d.caption; $('me').textContent = d.viewer_email + (d.viewer_role === 'reviewer' ? '（審核人）' : '（投稿人，只能檢視）');
    const { data: signed, error: e2 } = await sb.storage.from(d.bucket).createSignedUrl(d.image_path, 600);
    if (e2) { $('imgNote').textContent = '圖片載入失敗：' + e2.message; } else { $('img').src = signed.signedUrl; $('imgNote').textContent = '圖片 SHA-256：' + d.image_sha256.slice(0, 16) + '…（發布時用同一份副本）'; }
    if (d.decision) { $('decision').hidden = false; $('decision').textContent = (d.decision.decision === 'approve' ? '✅ 已核准' : '↩️ 已退回') + (d.decision.reason ? '：' + d.decision.reason : ''); }
    $('actions').hidden = !d.can_decide;
    if (!d.can_decide && !d.decision && d.viewer_role === 'reviewer' && d.is_current === false) say(ERR.IGR_NOT_CURRENT_VERSION);
    if (d.viewer_role === 'submitter') say('你是投稿人，只能檢視，不能審核自己的稿件。', 'ok');
    showAction(d);
  }
  function whyNot(d) {
    if (d.viewer_role !== 'reviewer') return '你是投稿人，只能檢視，不能審核自己的稿件。';
    if (d.decision) return '這個版本已經審過了（' + (d.decision.decision === 'approve' ? '已核准' : '已退回') + '），不能再送出。';
    if (!d.is_current) return ERR.IGR_NOT_CURRENT_VERSION + '（此版本狀態：' + (STATUS[d.status] || d.status) + '）';
    if (d.status !== 'pending_review') return '這個版本目前是「' + (STATUS[d.status] || d.status) + '」，不是待審，不能核准或退回。';
    return ERR.IGR_TOO_LATE;
  }
  function showAction(d) {
    $('actionCard').hidden = true;
    if (!action) return;
    const label = action === 'approve' ? '核准' : '退回';
    if (!d.can_decide) {
      $('actions').hidden = true; $('rejectBox').hidden = true;
      say('無法' + label + '：' + whyNot(d) + '（沒有送出任何動作）');
      return;
    }
    $('actions').hidden = true;
    if (action === 'approve') {
      $('actionTitle').textContent = '確認核准這篇貼文？';
      $('actionText').textContent = '「' + d.title + '」v' + d.version_no + '，預計 ' + d.publish_at_tw + ' 發布到 @' + d.ig_username + '。請先看上面的圖片與完整文案；按下確認才會送出。';
      $('actionCard').hidden = false; $('rejectBox').hidden = true;
    } else {
      $('rejectBox').hidden = false; $('actionCard').hidden = true;
      $('reason').focus();
    }
  }
  function leaveActionMode() {
    action = null;
    const u = new URL(location.href); u.searchParams.delete('action'); history.replaceState(null, '', u.toString());
    $('actionCard').hidden = true;
  }
  async function decide(decision, reason) {
    $('btnApprove').disabled = $('btnReject').disabled = $('btnRejectSend').disabled = $('btnActApprove').disabled = true;
    const { error } = await sb.rpc('igr_review_decide', { p_version_id: versionId, p_decision: decision, p_reason: reason || null });
    $('btnApprove').disabled = $('btnReject').disabled = $('btnRejectSend').disabled = $('btnActApprove').disabled = false;
    if (error) { say(errText(error)); return; }
    $('rejectBox').hidden = true; leaveActionMode(); await load();
    say(decision === 'approve' ? '已核准。系統會在發文時間前再核對一次內容，然後發布。' : '已退回，投稿人會收到你寫的原因。', 'ok');
  }
  $('btnLogin').onclick = () => sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.href } });
  $('btnLogout').onclick = async (e) => { e.preventDefault(); await sb.auth.signOut(); location.reload(); };
  $('btnApprove').onclick = () => { if (confirm('確定核准這個版本並排程發布？')) decide('approve'); };
  $('btnReject').onclick = () => { $('rejectBox').hidden = false; $('reason').focus(); };
  $('btnRejectCancel').onclick = () => { $('rejectBox').hidden = true; if (action) { leaveActionMode(); load(); } };
  $('btnActApprove').onclick = () => decide('approve');
  $('btnActCancel').onclick = () => { leaveActionMode(); load(); };
  $('btnRejectSend').onclick = () => { const r = $('reason').value.trim(); if (r.length < 2) { say(ERR.IGR_REASON_REQUIRED); return; } decide('reject', r); };
  sb.auth.onAuthStateChange((ev) => { if (ev === 'SIGNED_IN') load(); });
  load();
})();
