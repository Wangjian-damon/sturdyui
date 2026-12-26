const BACK_CHEVRON_SVG = `<svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M12.5 4.5L7 10L12.5 15.5" stroke="#1F2329" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

const SHARED_BASE_CSS = `
  *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
  html, body { width: 100%; background: #F6F7F9; color: #1F2329; font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Helvetica Neue", Arial, sans-serif; -webkit-font-smoothing: antialiased; }
`;

/**
 * Renders the canonical 375x812 Figma Design Reference frame for `sample-order-detail-raw-tree.json`.
 */
export function buildFigmaReferenceHtml() {
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Figma Reference — Order Repayment Detail</title>
  <style>
    ${SHARED_BASE_CSS}
    .page-root { min-height: 812px; width: 100%; background: #F6F7F9; padding-bottom: 96px; display: flex; flex-direction: column; gap: 12px; }
    .nav-bar { width: 100%; height: 88px; padding: 44px 16px 10px 16px; background: #FFFFFF; border-bottom: 1px solid #EAECEF; display: flex; align-items: center; justify-content: space-between; }
    .nav-back { width: 44px; height: 44px; border: none; background: transparent; display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0; }
    .nav-title { flex: 1 1 auto; min-width: 0; text-align: center; font-size: 17px; font-weight: 600; line-height: 24px; color: #1F2329; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .nav-spacer { width: 44px; height: 44px; flex-shrink: 0; }
    .content { padding: 0 16px; display: flex; flex-direction: column; gap: 12px; }
    .card { width: 100%; background: #FFFFFF; border-radius: 12px; padding: 16px; display: flex; flex-direction: column; gap: 10px; box-shadow: 0 1px 2px rgba(31, 35, 41, 0.04); }
    .row-header { width: 100%; min-height: 22px; display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }
    .merchant-title { flex: 1 1 auto; min-width: 0; font-size: 15px; font-weight: 600; line-height: 22px; color: #1F2329; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; overflow-wrap: anywhere; }
    .amount-badge { flex-shrink: 0; white-space: nowrap; font-size: 16px; font-weight: 700; line-height: 22px; color: #1677FF; text-align: right; }
    .meta-group { width: 100%; border-top: 1px solid #F0F2F5; padding-top: 10px; display: flex; flex-direction: column; gap: 8px; }
    .meta-row { min-height: 20px; display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; font-size: 13px; line-height: 20px; }
    .meta-label { flex: 1 1 auto; min-width: 0; color: #4E5969; overflow-wrap: anywhere; }
    .meta-val { flex: 0 1 auto; min-width: 0; max-width: 60%; text-align: right; color: #1F2329; font-weight: 500; overflow-wrap: anywhere; }
    .meta-val-price { flex-shrink: 0; white-space: nowrap; text-align: right; color: #1F2329; font-weight: 500; }
    .status-pill { display: inline-block; padding: 2px 8px; border-radius: 4px; background: #E8F3FF; color: #0E58CC; font-size: 12px; font-weight: 600; flex-shrink: 0; white-space: nowrap; }
    .card-heading { font-size: 15px; font-weight: 600; line-height: 22px; color: #1F2329; overflow-wrap: anywhere; }
    .notice-text { font-size: 13px; line-height: 20px; color: #4E5969; overflow-wrap: anywhere; }
    .bottom-bar { position: fixed; left: 0; right: 0; bottom: 0; min-height: 68px; background: #FFFFFF; border-top: 1px solid #EAECEF; padding: 12px 16px calc(12px + env(safe-area-inset-bottom, 0px)) 16px; display: flex; align-items: center; }
    .btn-pay { width: 100%; min-height: 44px; height: 44px; padding: 0 12px; overflow: hidden; background: #1677FF; border: none; border-radius: 8px; display: flex; align-items: center; justify-content: center; }
    .btn-pay-label { display: block; max-width: 100%; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; font-size: 16px; font-weight: 700; line-height: 22px; color: #FFFFFF; text-align: center; }
  </style>
</head>
<body>
  <div class="page-root">
    <header class="nav-bar">
      <div class="nav-back">${BACK_CHEVRON_SVG}</div>
      <div class="nav-title">账单还款详情</div>
      <div class="nav-spacer"></div>
    </header>
    <main class="content">
      <section class="card">
        <div class="row-header">
          <div class="merchant-title">优选分期消费账单 (第3/12期)</div>
          <div class="amount-badge">¥ 1,280.00</div>
        </div>
        <div class="meta-group">
          <div class="meta-row">
            <span class="meta-label">最后还款日</span>
            <span class="meta-val">2026-12-20</span>
          </div>
          <div class="meta-row">
            <span class="meta-label">自动扣款账户</span>
            <span class="meta-val">招商银行储蓄卡 (8821)</span>
          </div>
          <div class="meta-row">
            <span class="meta-label">本期状态</span>
            <span class="status-pill">待还款</span>
          </div>
        </div>
      </section>
      <section class="card">
        <div class="card-heading">账单构成明细</div>
        <div class="meta-row">
          <span class="meta-label">本期应还本金</span>
          <span class="meta-val-price">¥ 1,200.00</span>
        </div>
        <div class="meta-row">
          <span class="meta-label">本期分期手续费</span>
          <span class="meta-val-price">¥ 80.00</span>
        </div>
        <div class="meta-row">
          <span class="meta-label">逾期违约金</span>
          <span class="meta-val-price">¥ 0.00</span>
        </div>
      </section>
      <section class="card">
        <div class="card-heading">还款提示</div>
        <p class="notice-text">按时足额还款可保持良好信用记录，还款成功后账单状态将实时更新。</p>
      </section>
    </main>
    <footer class="bottom-bar">
      <div class="btn-pay"><span class="btn-pay-label">立即还款</span></div>
    </footer>
  </div>
</body>
</html>`;
}

/**
 * PASS Paradigm Page: Elastic H5/Taro-compliant implementation matching every DesignIntentDocument
 * node (`data-sturdy-id`) with `data-sturdy-loc` source tracking, anti-squeeze flex rows, 44x44pt touch
 * targets, sticky-footer bottom padding compensation, high WCAG contrast, and clean runtime hygiene.
 */
export function buildPassOrderDetailHtml() {
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>PASS Paradigm — Elastic Order Repayment Detail</title>
  <style>
    ${SHARED_BASE_CSS}
    .page-root { min-height: 812px; width: 100%; background: #F6F7F9; padding-bottom: calc(96px + env(safe-area-inset-bottom, 0px)); display: flex; flex-direction: column; gap: 12px; }
    .nav-bar { width: 100%; height: 88px; padding: 44px 16px 10px 16px; background: #FFFFFF; border-bottom: 1px solid #EAECEF; display: flex; align-items: center; justify-content: space-between; }
    .nav-back { min-width: 44px; min-height: 44px; width: 44px; height: 44px; border: none; background: transparent; display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0; cursor: pointer; }
    .nav-title { flex: 1 1 auto; min-width: 0; text-align: center; font-size: 17px; font-weight: 600; line-height: 24px; color: #1F2329; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .nav-spacer { width: 44px; height: 44px; flex-shrink: 0; }
    .content { padding: 0 16px; display: flex; flex-direction: column; gap: 12px; }
    .card { width: 100%; background: #FFFFFF; border-radius: 12px; padding: 16px; display: flex; flex-direction: column; gap: 10px; box-shadow: 0 1px 2px rgba(31, 35, 41, 0.04); }
    .row-header { width: 100%; min-height: 22px; display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }
    .merchant-title { flex: 1 1 auto; min-width: 0; font-size: 15px; font-weight: 600; line-height: 22px; color: #1F2329; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; overflow-wrap: anywhere; }
    .amount-badge { flex-shrink: 0; white-space: nowrap; font-size: 16px; font-weight: 700; line-height: 22px; color: #1677FF; text-align: right; }
    .meta-group { width: 100%; border-top: 1px solid #F0F2F5; padding-top: 10px; display: flex; flex-direction: column; gap: 8px; }
    .meta-row { min-height: 20px; display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; font-size: 13px; line-height: 20px; }
    .meta-label { flex: 1 1 auto; min-width: 0; color: #4E5969; overflow-wrap: anywhere; }
    .meta-val { flex: 0 1 auto; min-width: 0; max-width: 60%; text-align: right; color: #1F2329; font-weight: 500; overflow-wrap: anywhere; }
    .meta-val-price { flex-shrink: 0; white-space: nowrap; text-align: right; color: #1F2329; font-weight: 500; }
    .status-pill { display: inline-block; padding: 2px 8px; border-radius: 4px; background: #E8F3FF; color: #0E58CC; font-size: 12px; font-weight: 600; flex-shrink: 0; max-width: 140px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .card-heading { font-size: 15px; font-weight: 600; line-height: 22px; color: #1F2329; overflow-wrap: anywhere; }
    .notice-text { font-size: 13px; line-height: 20px; color: #4E5969; overflow-wrap: anywhere; }
    .bottom-bar { position: fixed; left: 0; right: 0; bottom: 0; min-height: 68px; background: #FFFFFF; border-top: 1px solid #EAECEF; padding: 12px 16px calc(12px + env(safe-area-inset-bottom, 0px)) 16px; display: flex; align-items: center; }
    .btn-pay { width: 100%; min-height: 44px; height: 44px; padding: 0 12px; overflow: hidden; background: #1677FF; border: none; border-radius: 8px; display: flex; align-items: center; justify-content: center; cursor: pointer; }
    .btn-pay-label { display: block; max-width: 100%; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; font-size: 16px; font-weight: 700; line-height: 22px; color: #FFFFFF; text-align: center; }
  </style>
</head>
<body>
  <div class="page-root" data-sturdy-id="page-1" data-sturdy-loc="src/pages/OrderRepaymentDetail.tsx:12:4">
    <header class="nav-bar" data-sturdy-id="nav-1" data-sturdy-loc="src/pages/OrderRepaymentDetail.tsx:15:6">
      <button type="button" class="nav-back" data-sturdy-id="nav-back-btn" data-sturdy-loc="src/pages/OrderRepaymentDetail.tsx:16:8" aria-label="返回">${BACK_CHEVRON_SVG}</button>
      <div class="nav-title" data-sturdy-id="nav-title" data-sturdy-loc="src/pages/OrderRepaymentDetail.tsx:19:8">账单还款详情</div>
      <div class="nav-spacer" aria-hidden="true"></div>
    </header>
    <main class="content">
      <section class="card" data-sturdy-id="card-plan" data-sturdy-loc="src/pages/OrderRepaymentDetail.tsx:24:6">
        <div class="row-header" data-sturdy-id="row-header" data-sturdy-loc="src/pages/OrderRepaymentDetail.tsx:25:8">
          <div class="merchant-title" data-sturdy-id="merchant-title" data-sturdy-loc="src/pages/OrderRepaymentDetail.tsx:26:10">优选分期消费账单 (第3/12期)</div>
          <div class="amount-badge" data-sturdy-id="amount-badge" data-sturdy-loc="src/pages/OrderRepaymentDetail.tsx:27:10">¥ 1,280.00</div>
        </div>
        <div class="meta-group">
          <div class="meta-row" data-sturdy-loc="src/pages/OrderRepaymentDetail.tsx:31:8">
            <span class="meta-label">最后还款日</span>
            <span class="meta-val">2026-12-20</span>
          </div>
          <div class="meta-row" data-sturdy-loc="src/pages/OrderRepaymentDetail.tsx:35:8">
            <span class="meta-label">自动扣款账户</span>
            <span class="meta-val">招商银行储蓄卡 (8821)</span>
          </div>
          <div class="meta-row" data-sturdy-loc="src/pages/OrderRepaymentDetail.tsx:39:8">
            <span class="meta-label">本期状态</span>
            <span class="status-pill">待还款</span>
          </div>
        </div>
      </section>
      <section class="card" data-sturdy-loc="src/pages/OrderRepaymentDetail.tsx:45:6">
        <div class="card-heading">账单构成明细</div>
        <div class="meta-row">
          <span class="meta-label">本期应还本金</span>
          <span class="meta-val-price">¥ 1,200.00</span>
        </div>
        <div class="meta-row">
          <span class="meta-label">本期分期手续费</span>
          <span class="meta-val-price">¥ 80.00</span>
        </div>
        <div class="meta-row">
          <span class="meta-label">逾期违约金</span>
          <span class="meta-val-price">¥ 0.00</span>
        </div>
      </section>
      <section class="card" data-sturdy-loc="src/pages/OrderRepaymentDetail.tsx:60:6">
        <div class="card-heading">还款提示</div>
        <p class="notice-text">按时足额还款可保持良好信用记录，还款成功后账单状态将实时更新。</p>
      </section>
    </main>
    <footer class="bottom-bar" data-sturdy-id="bottom-bar" data-sturdy-loc="src/pages/OrderRepaymentDetail.tsx:66:6">
      <button type="button" class="btn-pay" data-sturdy-id="btn-pay" data-sturdy-loc="src/pages/OrderRepaymentDetail.tsx:67:8">
        <span class="btn-pay-label" data-sturdy-id="btn-pay-label" data-sturdy-loc="src/pages/OrderRepaymentDetail.tsx:68:10">立即还款</span>
      </button>
    </footer>
  </div>
</body>
</html>`;
}

/**
 * FAIL Paradigm Page: Intentionally reproduces real H5/Taro production regressions across ALL 3
 * runtime gates with exact `data-sturdy-loc` source mappings:
 * - Gate L1 Intent: missing `amount-badge` node, severe color/font drift on card & CTA, low WCAG contrast text
 * - Gate L1 Hygiene: runtime `console.error` + broken `<img>` asset
 * - Gate L2 Chaos Geometry: sibling AABB collision, horizontal viewport bleed, unhandled text clip,
 *   fixed footer occlusion, and undersized 22x22pt touch target
 * - Gate L3 Pixel Perceptual: severe theme/layout/content drift generating bright diff heatmap hotspots
 */
export function buildFailOrderDetailHtml() {
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>FAIL Paradigm — Broken Order Repayment Detail</title>
  <style>
    ${SHARED_BASE_CSS}
    .page-root { min-height: 920px; width: 100%; background: #FEF3C7; padding-bottom: 0; display: flex; flex-direction: column; gap: 12px; }
    .nav-bar { width: 100%; height: 88px; padding: 44px 16px 10px 16px; background: #FFFBEB; border-bottom: 1px solid #FCD34D; display: flex; align-items: center; justify-content: space-between; }
    /* Undersized 22x22 touch target -> TOUCH_TARGET_UNDERSIZED */
    .nav-back { width: 22px; height: 22px; border: 1px solid #CBD5E1; background: #F8FAFC; border-radius: 4px; display: inline-flex; align-items: center; justify-content: center; }
    .nav-title { font-size: 17px; font-weight: 600; color: #1F2329; }
    .content { padding: 0 16px; display: flex; flex-direction: column; gap: 12px; }
    /* Severe color & radius drift (#FDE68A + 0px radius vs #FFFFFF + 12px) */
    .card-broken { width: 100%; background: #FDE68A; border-radius: 0; padding: 16px; display: flex; flex-direction: column; gap: 10px; }
    /* Sibling AABB collision via negative margin */
    .row-collision { display: flex; align-items: center; }
    .merchant-title-bad { font-size: 21px; font-weight: 600; color: #1F2329; width: 240px; white-space: nowrap; overflow: hidden; }
    .colliding-tag { margin-left: -48px; background: #F97316; color: #FFFFFF; padding: 4px 10px; font-size: 13px; font-weight: 700; white-space: nowrap; }
    /* Low WCAG contrast (#D8DCE3 on #FFFFFF -> ~1.35:1 blocker) */
    .low-contrast-card { background: #FFFFFF; border-radius: 12px; padding: 16px; }
    .low-contrast-text { font-size: 13px; color: #D8DCE3; margin-top: 6px; }
    /* Horizontal viewport bleed (440px fixed banner on 375px viewport) */
    .overflow-strip { width: 440px; background: #FEE2E2; color: #991B1B; padding: 12px; font-size: 13px; font-weight: 600; border-radius: 8px; }
    .spacer-tall { height: 420px; background: #FFFFFF; border-radius: 12px; padding: 16px; display: flex; flex-direction: column; justify-content: space-between; }
    .broken-logo-row { display: flex; align-items: center; gap: 8px; font-size: 13px; color: #4E5969; }
    .occluded-cta { width: 100%; min-height: 44px; background: #1F2329; color: #FFFFFF; border: none; border-radius: 8px; font-size: 14px; font-weight: 600; }
    .bottom-bar { position: fixed; left: 0; right: 0; bottom: 0; height: 68px; background: #FFFFFF; border-top: 1px solid #EAECEF; padding: 12px 16px; display: flex; align-items: center; }
    /* Severe CTA color drift (#EA580C instead of #1677FF) */
    .btn-pay-bad { width: 100%; height: 44px; background: #EA580C; border: none; border-radius: 2px; display: flex; align-items: center; justify-content: center; }
    .btn-pay-label { font-size: 16px; font-weight: 600; color: #FFFFFF; }
  </style>
</head>
<body>
  <div class="page-root" data-sturdy-id="page-1" data-sturdy-loc="src/pages/BrokenOrderDetail.tsx:10:4">
    <header class="nav-bar" data-sturdy-id="nav-1" data-sturdy-loc="src/pages/BrokenOrderDetail.tsx:13:6">
      <button type="button" class="nav-back" data-sturdy-id="nav-back-btn" data-sturdy-loc="src/pages/BrokenOrderDetail.tsx:14:8" aria-label="返回">&lt;</button>
      <div class="nav-title" data-sturdy-id="nav-title" data-sturdy-loc="src/pages/BrokenOrderDetail.tsx:17:8">账单还款详情</div>
      <div style="width:22px;"></div>
    </header>
    <main class="content">
      <section class="card-broken" data-sturdy-id="card-plan" data-sturdy-loc="src/pages/BrokenOrderDetail.tsx:22:6">
        <div class="row-collision" data-sturdy-id="row-header" data-sturdy-loc="src/pages/BrokenOrderDetail.tsx:23:8">
          <div class="merchant-title-bad" data-sturdy-id="merchant-title" data-sturdy-loc="src/pages/BrokenOrderDetail.tsx:24:10">优选分期消费账单 (第3/12期) 账单超长标题未截断测试</div>
          <div class="colliding-tag" data-sturdy-loc="src/pages/BrokenOrderDetail.tsx:25:10">已逾期标签</div>
        </div>
        <!-- Deliberately omitted data-sturdy-id="amount-badge" -> INTENT_NODE_MISSING -->
      </section>

      <section class="low-contrast-card" data-sturdy-loc="src/pages/BrokenOrderDetail.tsx:31:6">
        <div class="broken-logo-row">
          <img src="./missing-merchant-logo.png" alt="商户图标" width="24" height="24" data-sturdy-loc="src/pages/BrokenOrderDetail.tsx:33:10" />
          <span>商户收款说明</span>
        </div>
        <p class="low-contrast-text" data-sturdy-loc="src/pages/BrokenOrderDetail.tsx:36:8">低对比度不可读提示文案：请于最后还款日前完成还款以免影响征信。</p>
      </section>

      <div class="overflow-strip" data-sturdy-loc="src/pages/BrokenOrderDetail.tsx:40:6">固定宽度 440px 横向溢出风险提示条（超出 375pt 移动端视口）</div>

      <section class="spacer-tall" data-sturdy-loc="src/pages/BrokenOrderDetail.tsx:43:6">
        <div>账单底部协议确认区（缺少底部安全区 padding-bottom 补偿）</div>
        <button type="button" class="occluded-cta" data-sturdy-id="occluded-help-btn" data-sturdy-loc="src/pages/BrokenOrderDetail.tsx:48:8">查看分期服务协议（被吸底栏遮挡）</button>
      </section>
    </main>
    <footer class="bottom-bar" data-sturdy-id="bottom-bar" data-sturdy-loc="src/pages/BrokenOrderDetail.tsx:53:6">
      <button type="button" class="btn-pay-bad" data-sturdy-id="btn-pay" data-sturdy-loc="src/pages/BrokenOrderDetail.tsx:54:8">
        <span class="btn-pay-label" data-sturdy-id="btn-pay-label" data-sturdy-loc="src/pages/BrokenOrderDetail.tsx:55:10">立即还款</span>
      </button>
    </footer>
  </div>
  <script>
    console.error('[Sturdy UI Demo] Failed to hydrate installment repayment schedule API (HTTP 500)');
  </script>
</body>
</html>`;
}
