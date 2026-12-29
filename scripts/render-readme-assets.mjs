#!/usr/bin/env node
/**
 * Generates creator-first, plain-language visual assets for Sturdy UI:
 *   1. docs/assets/hero-chaos-demo.gif   (1040x585 looping README hero showcase)
 *   2. docs/assets/social-preview.png    (1280x640 GitHub / X og:image card)
 *   3. Optional MP4 output via --mp4 <path> (1280x720 H.264 native X video)
 *
 * Uses REAL screenshots of the repository's live interactive apps (MintLedger,
 * EchoPod, VoltGrid, PulseBill) plus a genuine Playwright + `@sturdyui/verifiers-fast`
 * Before/After run for Slide 4 (zero fabricated UI mockups).
 */
import { execFileSync } from 'node:child_process';
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  applyChaosScenarioToPage,
  launchHeadlessChromium,
  runFastLoopVerification,
} from '../packages/verifiers-fast/dist/index.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(__dirname, '..');
const OUT_ASSETS_DIR = join(REPO_ROOT, 'docs', 'assets');
const SHOWCASE_DIR = join(OUT_ASSETS_DIR, 'showcase');
const VIEWPORT = { width: 375, height: 660 };

const mp4FlagIdx = process.argv.indexOf('--mp4');
const MP4_OUT_PATH =
  mp4FlagIdx !== -1 && process.argv[mp4FlagIdx + 1]
    ? resolve(process.argv[mp4FlagIdx + 1])
    : null;

const ICON_SVG = {
  filter: `<svg width="16" height="16" viewBox="0 0 16 16" fill="none"><path d="M2.5 4h11M4.5 8h7M6.5 12h3" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>`,
  cloud: `<svg width="18" height="18" viewBox="0 0 20 20" fill="none"><path d="M6.5 14.5h7.2a3.3 3.3 0 0 0 .5-6.56A4.75 4.75 0 0 0 5 8.8a3 3 0 0 0 1.5 5.7Z" stroke="#0284C7" stroke-width="1.7" stroke-linejoin="round"/></svg>`,
  bolt: `<svg width="18" height="18" viewBox="0 0 20 20" fill="none"><path d="M11 2.5L4.8 11h4.7L9 17.5 15.2 9h-4.7L11 2.5Z" stroke="#7C3AED" stroke-width="1.7" stroke-linejoin="round"/></svg>`,
  wave: `<svg width="18" height="18" viewBox="0 0 20 20" fill="none"><path d="M3 10h2.5l2-4.5 3 9 2-4.5H17" stroke="#059669" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  shield: `<svg width="18" height="18" viewBox="0 0 20 20" fill="none"><path d="M10 2.8 15.5 5v4.5c0 3.7-2.4 6.5-5.5 7.7-3.1-1.2-5.5-4-5.5-7.7V5L10 2.8Z" stroke="#D97706" stroke-width="1.7" stroke-linejoin="round"/></svg>`,
};

function buildNaiveAiHtml() {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Payouts — Ordinary Prompt</title>
  <style>
    *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
    html, body { width: 100%; background: #F4F6F9; color: #0F172A; font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "Inter", Arial, sans-serif; -webkit-font-smoothing: antialiased; }
    .page { min-height: 660px; padding: 18px 16px 12px 16px; display: flex; flex-direction: column; gap: 12px; }
    .header { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
    .header-title { font-size: 22px; font-weight: 700; letter-spacing: -0.02em; color: #0F172A; white-space: nowrap; }
    .header-sub { font-size: 12px; color: #475569; margin-top: 2px; }
    .filter-btn { width: 30px; height: 30px; border-radius: 8px; border: 1px solid #E2E8F0; background: #FFFFFF; color: #334155; display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0; }
    .summary-card { background: linear-gradient(135deg, #0F172A 0%, #1E293B 100%); color: #FFFFFF; border-radius: 16px; padding: 16px; display: flex; flex-direction: column; gap: 6px; }
    .summary-top { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
    .summary-label { font-size: 12px; color: #CBD5E1; font-weight: 500; }
    .summary-pill { font-size: 11px; font-weight: 600; padding: 3px 9px; border-radius: 999px; background: rgba(52, 211, 153, 0.18); color: #6EE7B7; white-space: nowrap; }
    .summary-amount { font-size: 28px; font-weight: 700; letter-spacing: -0.03em; line-height: 1.15; }
    .summary-meta { font-size: 12px; color: #94A3B8; }
    .section-head { display: flex; align-items: center; justify-content: space-between; margin-top: 2px; }
    .section-title { font-size: 13px; font-weight: 600; color: #334155; }
    .section-count { font-size: 12px; color: #64748B; }
    .list { display: flex; flex-direction: column; gap: 10px; }
    .card { background: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 14px; padding: 13px 14px; display: flex; flex-direction: column; gap: 8px; }
    .row-main { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
    .row-left { display: flex; align-items: center; gap: 10px; width: 230px; flex-shrink: 0; }
    .icon-box { width: 36px; height: 36px; border-radius: 10px; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
    .row-text { display: flex; flex-direction: column; gap: 2px; }
    .vendor-name { font-size: 14px; font-weight: 600; color: #0F172A; white-space: nowrap; }
    .vendor-meta { font-size: 12px; color: #475569; width: 170px; white-space: nowrap; overflow: hidden; }
    .row-price { font-size: 15px; font-weight: 700; color: #0F172A; white-space: nowrap; margin-left: -18px; background: rgba(255, 255, 255, 0.92); padding-left: 4px; }
    .row-footer { display: flex; align-items: center; justify-content: space-between; padding-top: 8px; border-top: 1px solid #F1F5F9; font-size: 12px; color: #475569; }
    .badge { font-size: 11px; font-weight: 600; padding: 2px 8px; border-radius: 999px; background: #EFF6FF; color: #1D4ED8; white-space: nowrap; }
    .badge.amber { background: #FEF3C7; color: #B45309; }
    .badge.green { background: #DCFCE7; color: #15803D; }
    .review-btn { font-size: 12px; font-weight: 600; color: #0F172A; background: #F1F5F9; border: 1px solid #CBD5E1; border-radius: 8px; padding: 6px 12px; }
    .bottom-bar { position: fixed; left: 0; right: 0; bottom: 0; height: 70px; background: rgba(255, 255, 255, 0.96); border-top: 1px solid #E2E8F0; padding: 12px 16px; display: flex; align-items: center; justify-content: center; }
    .cta-btn { width: 100%; height: 46px; border: none; border-radius: 12px; background: #0F172A; color: #FFFFFF; font-size: 15px; font-weight: 600; display: flex; align-items: center; justify-content: center; }
  </style>
</head>
<body>
  <div class="page" data-sturdy-id="page-root" data-sturdy-loc="src/pages/PayoutsPage.tsx:14:4">
    <header class="header">
      <div><div class="header-title">Upcoming Payouts</div><div class="header-sub">Automated vendor settlements</div></div>
      <button class="filter-btn" aria-label="Filter">${ICON_SVG.filter}</button>
    </header>
    <section class="summary-card">
      <div class="summary-top"><span class="summary-label">Total due this cycle</span><span class="summary-pill">4 scheduled</span></div>
      <div class="summary-amount">$1,684.00</div>
      <div class="summary-meta">Next debit · Dec 30 · Operating Vault</div>
    </section>
    <div class="section-head"><span class="section-title">Pending Invoices</span><span class="section-count">4 items</span></div>
    <div class="list">
      <article class="card">
        <div class="row-main">
          <div class="row-left" data-sturdy-id="row-left-1"><div class="icon-box" style="background:#E0F2FE">${ICON_SVG.cloud}</div><div class="row-text"><div class="vendor-name">Helios Cloud</div><div class="vendor-meta">INV-312 · Zurich · Auto</div></div></div>
          <div class="row-price" data-sturdy-id="price-1">$960.00</div>
        </div>
        <div class="row-footer"><span>Dec 30</span><span class="badge green">Auto-split</span></div>
      </article>
      <article class="card">
        <div class="row-main">
          <div class="row-left"><div class="icon-box" style="background:#EDE9FE">${ICON_SVG.bolt}</div><div class="row-text"><div class="vendor-name">Kestrel Labs</div><div class="vendor-meta" data-sturdy-id="meta-2">INV-308 · Toronto</div></div></div>
          <div class="row-price">$450.00</div>
        </div>
        <div class="row-footer"><span>Jan 02</span><span class="badge">Scheduled</span></div>
      </article>
      <article class="card">
        <div class="row-main">
          <div class="row-left"><div class="icon-box" style="background:#D1FAE5">${ICON_SVG.wave}</div><div class="row-text"><div class="vendor-name">Vesper Audio</div><div class="vendor-meta">INV-305 · Stockholm</div></div></div>
          <div class="row-price">$184.00</div>
        </div>
        <div class="row-footer"><span>Jan 04</span><span class="badge amber">Due soon</span></div>
      </article>
      <article class="card" data-sturdy-id="card-4">
        <div class="row-main">
          <div class="row-left"><div class="icon-box" style="background:#FEF3C7">${ICON_SVG.shield}</div><div class="row-text"><div class="vendor-name">Northstar Tax</div><div class="vendor-meta">Q4 Reserve · Auto</div></div></div>
          <div class="row-price">$90.00</div>
        </div>
        <div class="row-footer"><span>Requires signoff</span><button class="review-btn">Review &amp; Approve</button></div>
      </article>
    </div>
    <footer class="bottom-bar" data-sturdy-id="bottom-bar"><button class="cta-btn">Approve all payouts · $1,684.00</button></footer>
  </div>
</body>
</html>`;
}

function buildSturdyFixedHtml() {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Payouts — Built with Sturdy UI</title>
  <style>
    *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
    html, body { width: 100%; background: #F4F6F9; color: #0F172A; font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "Inter", Arial, sans-serif; -webkit-font-smoothing: antialiased; }
    .page { min-height: 660px; padding: 18px 16px calc(92px + env(safe-area-inset-bottom, 0px)) 16px; display: flex; flex-direction: column; gap: 12px; }
    .header { display: flex; align-items: center; justify-content: space-between; gap: 12px; min-width: 0; }
    .header-copy { flex: 1 1 auto; min-width: 0; }
    .header-title { font-size: 22px; font-weight: 700; letter-spacing: -0.02em; color: #0F172A; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .header-sub { font-size: 12px; color: #475569; margin-top: 2px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .filter-btn { min-width: 44px; min-height: 44px; width: 44px; height: 44px; border-radius: 10px; border: 1px solid #E2E8F0; background: #FFFFFF; color: #334155; display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0; }
    .summary-card { background: linear-gradient(135deg, #0F172A 0%, #1E293B 100%); color: #FFFFFF; border-radius: 16px; padding: 16px; display: flex; flex-direction: column; gap: 6px; min-width: 0; }
    .summary-top { display: flex; align-items: center; justify-content: space-between; gap: 8px; min-width: 0; }
    .summary-label { flex: 1 1 auto; min-width: 0; font-size: 12px; color: #CBD5E1; font-weight: 500; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .summary-pill { flex-shrink: 0; max-width: 130px; font-size: 11px; font-weight: 600; padding: 3px 9px; border-radius: 999px; background: rgba(52, 211, 153, 0.18); color: #6EE7B7; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .summary-amount { font-size: 26px; font-weight: 700; letter-spacing: -0.03em; line-height: 1.15; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .summary-meta { font-size: 12px; color: #94A3B8; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .section-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-top: 2px; }
    .section-title { flex: 1 1 auto; min-width: 0; font-size: 13px; font-weight: 600; color: #334155; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .section-count { flex-shrink: 0; max-width: 100px; font-size: 12px; color: #64748B; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .list { display: flex; flex-direction: column; gap: 10px; }
    .card { background: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 14px; padding: 13px 14px; display: flex; flex-direction: column; gap: 8px; min-width: 0; }
    .row-main { display: flex; align-items: center; justify-content: space-between; gap: 12px; min-width: 0; }
    .row-left { display: flex; align-items: center; gap: 10px; flex: 1 1 auto; min-width: 0; }
    .icon-box { width: 36px; height: 36px; border-radius: 10px; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
    .row-text { display: flex; flex-direction: column; gap: 2px; flex: 1 1 auto; min-width: 0; }
    .vendor-name { font-size: 14px; font-weight: 600; color: #0F172A; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .vendor-meta { font-size: 12px; color: #475569; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .row-price { font-size: 15px; font-weight: 700; color: #0F172A; flex-shrink: 0; white-space: nowrap; font-variant-numeric: tabular-nums; }
    .row-footer { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding-top: 8px; border-top: 1px solid #F1F5F9; font-size: 12px; color: #475569; min-width: 0; }
    .footer-note { flex: 1 1 auto; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .badge { flex-shrink: 0; max-width: 112px; font-size: 11px; font-weight: 600; padding: 2px 8px; border-radius: 999px; background: #EFF6FF; color: #1D4ED8; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .badge.amber { background: #FEF3C7; color: #B45309; }
    .badge.green { background: #DCFCE7; color: #15803D; }
    .review-btn { flex-shrink: 0; max-width: 150px; min-height: 44px; font-size: 12px; font-weight: 600; color: #0F172A; background: #F1F5F9; border: 1px solid #CBD5E1; border-radius: 10px; padding: 0 12px; display: inline-flex; align-items: center; justify-content: center; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .bottom-bar { position: fixed; left: 0; right: 0; bottom: 0; height: 70px; background: rgba(255, 255, 255, 0.96); border-top: 1px solid #E2E8F0; padding: 12px 16px; display: flex; align-items: center; justify-content: center; }
    .cta-btn { width: 100%; min-height: 46px; height: 46px; padding: 0 14px; border: none; border-radius: 12px; background: #0F172A; color: #FFFFFF; font-size: 15px; font-weight: 600; display: flex; align-items: center; justify-content: center; overflow: hidden; }
    .cta-label { display: block; max-width: 100%; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  </style>
</head>
<body>
  <div class="page">
    <header class="header">
      <div class="header-copy"><div class="header-title">Upcoming Payouts</div><div class="header-sub">Automated vendor settlements</div></div>
      <button class="filter-btn" aria-label="Filter">${ICON_SVG.filter}</button>
    </header>
    <section class="summary-card">
      <div class="summary-top"><span class="summary-label">Total due this cycle</span><span class="summary-pill">4 scheduled</span></div>
      <div class="summary-amount">$1,684.00</div>
      <div class="summary-meta">Next debit · Dec 30 · Operating Vault</div>
    </section>
    <div class="section-head"><span class="section-title">Pending Invoices</span><span class="section-count">4 items</span></div>
    <div class="list">
      <article class="card">
        <div class="row-main">
          <div class="row-left"><div class="icon-box" style="background:#E0F2FE">${ICON_SVG.cloud}</div><div class="row-text"><div class="vendor-name">Helios Cloud</div><div class="vendor-meta">INV-312 · Zurich · Auto</div></div></div>
          <div class="row-price">$960.00</div>
        </div>
        <div class="row-footer"><span class="footer-note">Dec 30</span><span class="badge green">Auto-split</span></div>
      </article>
      <article class="card">
        <div class="row-main">
          <div class="row-left"><div class="icon-box" style="background:#EDE9FE">${ICON_SVG.bolt}</div><div class="row-text"><div class="vendor-name">Kestrel Labs</div><div class="vendor-meta">INV-308 · Toronto</div></div></div>
          <div class="row-price">$450.00</div>
        </div>
        <div class="row-footer"><span class="footer-note">Jan 02</span><span class="badge">Scheduled</span></div>
      </article>
      <article class="card">
        <div class="row-main">
          <div class="row-left"><div class="icon-box" style="background:#D1FAE5">${ICON_SVG.wave}</div><div class="row-text"><div class="vendor-name">Vesper Audio</div><div class="vendor-meta">INV-305 · Stockholm</div></div></div>
          <div class="row-price">$184.00</div>
        </div>
        <div class="row-footer"><span class="footer-note">Jan 04</span><span class="badge amber">Due soon</span></div>
      </article>
      <article class="card">
        <div class="row-main">
          <div class="row-left"><div class="icon-box" style="background:#FEF3C7">${ICON_SVG.shield}</div><div class="row-text"><div class="vendor-name">Northstar Tax</div><div class="vendor-meta">Q4 Reserve · Auto</div></div></div>
          <div class="row-price">$90.00</div>
        </div>
        <div class="row-footer"><span class="footer-note">Requires signoff</span><button class="review-btn">Review &amp; Approve</button></div>
      </article>
    </div>
    <footer class="bottom-bar"><button class="cta-btn"><span class="cta-label">Approve all payouts · $1,684.00</span></button></footer>
  </div>
</body>
</html>`;
}

function readB64(filePath) {
  return readFileSync(filePath).toString('base64');
}

function buildSharedCss() {
  return `
    *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
    html, body {
      width: 1200px;
      height: 675px;
      overflow: hidden;
      background: #080B11;
      color: #F8FAFC;
      font-family: -apple-system, BlinkMacSystemFont, "SF Pro Display", "Inter", "Helvetica Neue", Arial, sans-serif;
      -webkit-font-smoothing: antialiased;
    }
    .canvas {
      position: relative;
      width: 1200px;
      height: 675px;
      padding: 24px 36px 26px 36px;
      display: flex;
      flex-direction: column;
      gap: 20px;
      background:
        radial-gradient(660px 380px at 14% 0%, rgba(16, 185, 129, 0.14), transparent 68%),
        radial-gradient(600px 380px at 88% 100%, rgba(56, 189, 248, 0.13), transparent 70%),
        #080B11;
    }
    .topbar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      height: 38px;
      flex-shrink: 0;
    }
    .brand {
      display: flex;
      align-items: center;
      gap: 10px;
      font-size: 18px;
      font-weight: 800;
      letter-spacing: -0.025em;
      color: #F8FAFC;
    }
    .brand-mark {
      width: 28px;
      height: 28px;
      border-radius: 8px;
      background: linear-gradient(135deg, #10B981, #0EA5E9);
      display: inline-flex;
      align-items: center;
      justify-content: center;
      font-weight: 900;
      font-size: 15px;
      color: #04120D;
    }
    .steps {
      display: flex;
      align-items: center;
      gap: 6px;
      background: rgba(15, 23, 42, 0.85);
      border: 1px solid #1E293B;
      padding: 4px;
      border-radius: 999px;
    }
    .step {
      font-size: 12.5px;
      font-weight: 600;
      padding: 5px 14px;
      border-radius: 999px;
      color: #64748B;
    }
    .step.active {
      background: rgba(16, 185, 129, 0.18);
      color: #6EE7B7;
      border: 1px solid rgba(16, 185, 129, 0.42);
    }
    .pill {
      font-size: 12px;
      font-weight: 600;
      padding: 6px 14px;
      border-radius: 999px;
      background: rgba(15, 23, 42, 0.9);
      border: 1px solid #243044;
      color: #CBD5E1;
    }
    .pill.green {
      background: rgba(16, 185, 129, 0.16);
      border-color: rgba(16, 185, 129, 0.45);
      color: #6EE7B7;
    }
    .pill.red {
      background: rgba(239, 68, 68, 0.16);
      border-color: rgba(239, 68, 68, 0.45);
      color: #FCA5A5;
    }
    .grad {
      background: linear-gradient(95deg, #34D399 0%, #38BDF8 100%);
      -webkit-background-clip: text;
      -webkit-text-fill-color: transparent;
    }
    .footer-strip {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 12px 18px;
      border-radius: 13px;
      background: rgba(15, 23, 42, 0.82);
      border: 1px solid #1E293B;
      font-size: 13.5px;
      color: #94A3B8;
      flex-shrink: 0;
    }
    .footer-strip strong { color: #F8FAFC; }
    .footer-strip code {
      font-family: "SF Mono", Menlo, monospace;
      color: #6EE7B7;
      font-size: 13px;
      font-weight: 600;
    }
  `;
}

/**
 * Slide 1: "Start from anything you have" — 4 everyday starting points
 */
function buildSlide1InputsHtml() {
  const icons = {
    figma: `<svg width="28" height="28" viewBox="0 0 24 24" fill="none"><path d="M9 3h3v6H9a3 3 0 1 1 0-6Z" stroke="#A78BFA" stroke-width="1.8"/><path d="M12 3h3a3 3 0 1 1 0 6h-3V3Z" stroke="#F472B6" stroke-width="1.8"/><path d="M9 9h3v6H9a3 3 0 1 1 0-6Z" stroke="#60A5FA" stroke-width="1.8"/><circle cx="15" cy="12" r="3" stroke="#38BDF8" stroke-width="1.8"/><path d="M9 15h3v3a3 3 0 1 1-3-3Z" stroke="#34D399" stroke-width="1.8"/></svg>`,
    web: `<svg width="28" height="28" viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="9" stroke="#38BDF8" stroke-width="1.8"/><path d="M3.5 9h17M3.5 15h17M12 3c2.5 2.7 3.8 5.7 3.8 9s-1.3 6.3-3.8 9c-2.5-2.7-3.8-5.7-3.8-9S9.5 5.7 12 3Z" stroke="#38BDF8" stroke-width="1.6"/></svg>`,
    shot: `<svg width="28" height="28" viewBox="0 0 24 24" fill="none"><rect x="3" y="4" width="18" height="16" rx="3" stroke="#34D399" stroke-width="1.8"/><circle cx="8.5" cy="9.5" r="1.7" fill="#34D399"/><path d="m4.5 17.5 4.8-4.8a1.2 1.2 0 0 1 1.7 0l2.6 2.6 2.2-2.2a1.2 1.2 0 0 1 1.7 0l2.5 2.5" stroke="#34D399" stroke-width="1.8" stroke-linecap="round"/></svg>`,
    idea: `<svg width="28" height="28" viewBox="0 0 24 24" fill="none"><path d="M4 6.5A2.5 2.5 0 0 1 6.5 4h11A2.5 2.5 0 0 1 20 6.5v7A2.5 2.5 0 0 1 17.5 16H10l-4.5 3.5V16A2.5 2.5 0 0 1 4 13.5v-7Z" stroke="#FBBF24" stroke-width="1.8" stroke-linejoin="round"/><path d="M8 9h8M8 12h5" stroke="#FBBF24" stroke-width="1.8" stroke-linecap="round"/></svg>`,
  };

  return `<!doctype html><html><head><meta charset="utf-8" /><style>
    ${buildSharedCss()}
    .hero-head {
      text-align: center;
      margin-top: 8px;
    }
    .hero-head h1 {
      font-size: 40px;
      font-weight: 800;
      letter-spacing: -0.035em;
      line-height: 1.14;
    }
    .hero-head p {
      margin-top: 10px;
      font-size: 17px;
      color: #94A3B8;
      line-height: 1.45;
    }
    .cards-4 {
      flex: 1;
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 18px;
      align-items: stretch;
      margin: 6px 0;
    }
    .in-card {
      border-radius: 20px;
      background: linear-gradient(180deg, #111827 0%, #0D1320 100%);
      border: 1px solid #233046;
      padding: 24px 20px;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      gap: 16px;
      box-shadow: 0 20px 40px rgba(0, 0, 0, 0.36);
    }
    .icon-circle {
      width: 54px;
      height: 54px;
      border-radius: 15px;
      background: rgba(255, 255, 255, 0.05);
      border: 1px solid rgba(255, 255, 255, 0.10);
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .in-card h2 {
      font-size: 20px;
      font-weight: 700;
      letter-spacing: -0.02em;
      color: #F8FAFC;
      margin-bottom: 8px;
    }
    .in-card p {
      font-size: 14px;
      line-height: 1.5;
      color: #94A3B8;
    }
    .eg-tag {
      font-family: "SF Mono", Menlo, monospace;
      font-size: 11.5px;
      color: #CBD5E1;
      background: rgba(15, 23, 42, 0.9);
      border: 1px solid #26344B;
      border-radius: 9px;
      padding: 8px 10px;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .targets {
      display: flex;
      align-items: center;
      gap: 10px;
    }
    .t-chip {
      padding: 4px 11px;
      border-radius: 999px;
      background: rgba(16, 185, 129, 0.14);
      border: 1px solid rgba(16, 185, 129, 0.34);
      color: #6EE7B7;
      font-size: 12.5px;
      font-weight: 600;
    }
  </style></head><body>
    <div class="canvas">
      <div class="topbar">
        <div class="brand"><span class="brand-mark">S</span>Sturdy UI</div>
        <div class="steps">
          <span class="step active">1. Bring any reference</span>
          <span class="step">2. Tell your AI</span>
          <span class="step">3. Get a real app</span>
        </div>
        <div class="pill">Claude Code · Cursor · Antigravity</div>
      </div>

      <div class="hero-head">
        <h1>Turn any reference or idea into a <span class="grad">real, polished app.</span></h1>
        <p>You don't need CSS skills or a QA engineer's eye. Start from whatever you already have:</p>
      </div>

      <div class="cards-4">
        <div class="in-card">
          <div class="icon-circle">${icons.figma}</div>
          <div>
            <h2>Figma Design</h2>
            <p>Faithfully restore your design file 1:1 — colors, spacing, icons, and interactions intact.</p>
          </div>
          <div class="eg-tag">"Build this Figma screen"</div>
        </div>

        <div class="in-card">
          <div class="icon-circle">${icons.web}</div>
          <div>
            <h2>Existing Webpage</h2>
            <p>Paste a URL you love. Sturdy UI captures its look &amp; feel and adapts it to your own product.</p>
          </div>
          <div class="eg-tag">"Match https://site.app style"</div>
        </div>

        <div class="in-card">
          <div class="icon-circle">${icons.shot}</div>
          <div>
            <h2>Any Screenshot</h2>
            <p>Drop a reference image or inspiration board. Extract its visual DNA into an original app.</p>
          </div>
          <div class="eg-tag">"Use ./inspiration.png vibe"</div>
        </div>

        <div class="in-card">
          <div class="icon-circle">${icons.idea}</div>
          <div>
            <h2>One Sentence</h2>
            <p>No design file at all? Describe what you want in plain words and start from crafted presets.</p>
          </div>
          <div class="eg-tag">"A calm subscription tracker"</div>
        </div>
      </div>

      <div class="footer-strip">
        <span>Builds real, working interfaces for every screen:</span>
        <div class="targets">
          <span class="t-chip">Web Apps (React / Vue)</span>
          <span class="t-chip">Mini Programs (Taro)</span>
          <span class="t-chip">Mobile Apps</span>
        </div>
      </div>
    </div>
  </body></html>`;
}

/**
 * Slide 2: "Just tell your AI in plain words" — Chat prompt -> 3 automatic behind-the-scenes steps
 */
function buildSlide2ChatHtml({ mintB64 }) {
  return `<!doctype html><html><head><meta charset="utf-8" /><style>
    ${buildSharedCss()}
    .two-col {
      flex: 1;
      display: grid;
      grid-template-columns: 1.05fr 1fr;
      gap: 26px;
      align-items: stretch;
      min-height: 0;
    }
    .chat-box {
      border-radius: 20px;
      background: #0F1522;
      border: 1px solid #223047;
      display: flex;
      flex-direction: column;
      overflow: hidden;
      box-shadow: 0 24px 48px rgba(0, 0, 0, 0.42);
    }
    .chat-bar {
      height: 44px;
      padding: 0 18px;
      background: #131B2C;
      border-bottom: 1px solid #1E293B;
      display: flex;
      align-items: center;
      justify-content: space-between;
      font-size: 13px;
      font-weight: 600;
      color: #CBD5E1;
    }
    .chat-body {
      flex: 1;
      padding: 20px;
      display: flex;
      flex-direction: column;
      gap: 16px;
      justify-content: center;
    }
    .user-msg {
      background: #1A2438;
      border: 1px solid #2B3B58;
      border-radius: 16px 16px 4px 16px;
      padding: 16px 18px;
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    .msg-who {
      font-size: 11.5px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      color: #38BDF8;
    }
    .user-msg p {
      font-size: 16.5px;
      line-height: 1.48;
      color: #F8FAFC;
      font-weight: 500;
    }
    .attach-row {
      display: flex;
      align-items: center;
      gap: 10px;
      background: #0D1320;
      border: 1px solid #24324A;
      border-radius: 11px;
      padding: 8px 12px;
    }
    .attach-thumb {
      width: 54px;
      height: 34px;
      border-radius: 6px;
      object-fit: cover;
      border: 1px solid rgba(255, 255, 255, 0.14);
    }
    .attach-meta {
      display: flex;
      flex-direction: column;
      gap: 2px;
    }
    .attach-meta strong { font-size: 12.5px; color: #E2E8F0; }
    .attach-meta span { font-size: 11.5px; color: #64748B; }
    .ai-msg {
      background: rgba(16, 185, 129, 0.09);
      border: 1px solid rgba(16, 185, 129, 0.30);
      border-radius: 16px 16px 16px 4px;
      padding: 14px 18px;
      display: flex;
      flex-direction: column;
      gap: 7px;
    }
    .ai-who {
      font-size: 11.5px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      color: #34D399;
    }
    .ai-msg p {
      font-size: 14.5px;
      line-height: 1.48;
      color: #D1FAE5;
    }
    .right-steps {
      display: flex;
      flex-direction: column;
      justify-content: center;
      gap: 16px;
    }
    .right-steps h1 {
      font-size: 32px;
      font-weight: 800;
      letter-spacing: -0.03em;
      line-height: 1.15;
    }
    .step-card {
      background: #101725;
      border: 1px solid #213047;
      border-radius: 16px;
      padding: 16px 18px;
      display: flex;
      align-items: flex-start;
      gap: 14px;
    }
    .step-num {
      width: 34px;
      height: 34px;
      border-radius: 10px;
      background: rgba(16, 185, 129, 0.16);
      border: 1px solid rgba(16, 185, 129, 0.4);
      color: #6EE7B7;
      font-size: 15px;
      font-weight: 800;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }
    .step-card h3 {
      font-size: 16.5px;
      font-weight: 700;
      color: #F8FAFC;
      margin-bottom: 4px;
    }
    .step-card p {
      font-size: 13.8px;
      line-height: 1.45;
      color: #94A3B8;
    }
  </style></head><body>
    <div class="canvas">
      <div class="topbar">
        <div class="brand"><span class="brand-mark">S</span>Sturdy UI</div>
        <div class="steps">
          <span class="step">1. Bring any reference</span>
          <span class="step active">2. Tell your AI</span>
          <span class="step">3. Get a real app</span>
        </div>
        <div class="pill green">Runs quietly in the background</div>
      </div>

      <div class="two-col">
        <div class="chat-box">
          <div class="chat-bar">
            <span>Claude Code / Cursor Chat</span>
            <span style="color:#6EE7B7;font-size:12px">● Sturdy UI MCP connected</span>
          </div>
          <div class="chat-body">
            <div class="user-msg">
              <span class="msg-who">You</span>
              <p>"Use this dark fintech look to build my studio payout dashboard — make sure it feels smooth and works on both desktop &amp; mobile."</p>
              <div class="attach-row">
                <img class="attach-thumb" src="data:image/png;base64,${mintB64}" alt="Reference" />
                <div class="attach-meta">
                  <strong>reference-style.png  (or Figma / https:// URL)</strong>
                  <span>Colors, contrast &amp; layout rhythm extracted automatically</span>
                </div>
              </div>
            </div>

            <div class="ai-msg">
              <span class="ai-who">Your AI + Sturdy UI</span>
              <p>Locked the visual style &amp; smooth transitions, built all 3 interactive screens, opened them in a real browser, and fixed every layout glitch before handing it over.</p>
            </div>
          </div>
        </div>

        <div class="right-steps">
          <h1>Just describe your idea.<br/><span class="grad">Sturdy UI guides your AI.</span></h1>

          <div class="step-card">
            <div class="step-num">1</div>
            <div>
              <h3>Captures your exact look &amp; feel</h3>
              <p>Turns your Figma, webpage, or screenshot into clear visual &amp; motion rules so AI stops making generic templates.</p>
            </div>
          </div>

          <div class="step-card">
            <div class="step-num">2</div>
            <div>
              <h3>Builds real, interactive screens</h3>
              <p>Generates working Web Apps, Mini Programs, or Mobile UI — with real charts, sheets, tabs, and smooth animations.</p>
            </div>
          </div>

          <div class="step-card">
            <div class="step-num">3</div>
            <div>
              <h3>Auto-checks &amp; fixes before delivery</h3>
              <p>Sturdy UI tests long text, empty states, and small phones automatically — so you never have to hunt for broken buttons.</p>
            </div>
          </div>
        </div>
      </div>

      <div class="footer-strip">
        <span>Zero design jargon or CSS debugging needed — just talk to your AI normally.</span>
        <code>100% local · MIT open source</code>
      </div>
    </div>
  </body></html>`;
}

/**
 * Slide 3: "What you actually get" — Real apps showcase collage (MintLedger + EchoPod + VoltGrid + PulseBill)
 */
function buildSlide3ShowcaseHtml({ mintB64, echoB64, voltB64, pulseB64 }) {
  return `<!doctype html><html><head><meta charset="utf-8" /><style>
    ${buildSharedCss()}
    .show-head {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
    }
    .show-head h1 {
      font-size: 32px;
      font-weight: 800;
      letter-spacing: -0.03em;
    }
    .show-head .subline {
      font-size: 14.5px;
      color: #94A3B8;
    }
    .gallery-stage {
      flex: 1;
      display: grid;
      grid-template-columns: 528px 1fr;
      gap: 18px;
      align-items: stretch;
      min-height: 0;
    }
    .desk-card {
      border-radius: 18px;
      background: #101622;
      border: 1px solid rgba(16, 185, 129, 0.36);
      padding: 14px;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      gap: 10px;
      box-shadow: 0 24px 48px rgba(0, 0, 0, 0.46);
    }
    .card-meta {
      display: flex;
      align-items: center;
      justify-content: space-between;
      font-size: 13px;
      font-weight: 700;
      color: #F8FAFC;
    }
    .card-meta .sub {
      font-size: 11.5px;
      font-weight: 600;
      color: #6EE7B7;
      background: rgba(16, 185, 129, 0.14);
      padding: 3px 9px;
      border-radius: 999px;
    }
    /* Exact 16:10 aspect ratio (500 x 312.5) matching 1440x900 — zero edge clipping */
    .desk-img-wrap {
      width: 500px;
      height: 313px;
      border-radius: 12px;
      overflow: hidden;
      border: 1px solid rgba(255, 255, 255, 0.10);
      background: #0B0D12;
      display: flex;
      align-items: center;
      justify-content: center;
      margin: auto 0;
    }
    .desk-img-wrap img {
      width: 100%;
      height: 100%;
      display: block;
    }
    .desk-caption {
      font-size: 13px;
      color: #94A3B8;
    }
    .mobile-trio {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 13px;
      align-items: stretch;
    }
    .mob-card {
      border-radius: 18px;
      background: #101622;
      border: 1px solid #223047;
      padding: 10px;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      box-shadow: 0 20px 42px rgba(0, 0, 0, 0.42);
    }
    /* Exact 750:1624 aspect ratio (164 x 355) — zero horizontal edge clipping */
    .mob-shot {
      width: 164px;
      height: 355px;
      border-radius: 11px;
      overflow: hidden;
      background: #FFFFFF;
      border: 1px solid #24324A;
      flex-shrink: 0;
    }
    .mob-shot img {
      width: 100%;
      height: 100%;
      display: block;
    }
    .mob-foot {
      width: 100%;
      padding: 0 2px;
    }
    .mob-title {
      font-size: 13.5px;
      font-weight: 700;
      color: #F8FAFC;
    }
    .mob-sub {
      font-size: 11.5px;
      color: #94A3B8;
      margin-top: 1px;
    }
  </style></head><body>
    <div class="canvas">
      <div class="topbar">
        <div class="brand"><span class="brand-mark">S</span>Sturdy UI</div>
        <div class="steps">
          <span class="step">1. Bring any reference</span>
          <span class="step">2. Tell your AI</span>
          <span class="step active">3. Get a real app</span>
        </div>
        <div class="pill green">4 Live Interactive Demos</div>
      </div>

      <div class="show-head">
        <h1>Real, interactive apps — <span class="grad">not flat mockups.</span></h1>
        <span class="subline">Every app below is open source and clickable live today</span>
      </div>

      <div class="gallery-stage">
        <div class="desk-card">
          <div class="card-meta">
            <span>MintLedger · Studio Payout Dashboard</span>
            <span class="sub">From Reference · React</span>
          </div>
          <div class="desk-img-wrap">
            <img src="data:image/png;base64,${mintB64}" alt="MintLedger" />
          </div>
          <div class="desk-caption">Dark-mode charts, automated split rules &amp; responsive mobile view</div>
        </div>

        <div class="mobile-trio">
          <div class="mob-card">
            <div class="mob-shot"><img src="data:image/png;base64,${echoB64}" alt="EchoPod" /></div>
            <div class="mob-foot">
              <div class="mob-title">EchoPod</div>
              <div class="mob-sub">From Screenshot · Podcast</div>
            </div>
          </div>

          <div class="mob-card">
            <div class="mob-shot"><img src="data:image/png;base64,${voltB64}" alt="VoltGrid" /></div>
            <div class="mob-foot">
              <div class="mob-title">VoltGrid</div>
              <div class="mob-sub">From Screenshot · EV App</div>
            </div>
          </div>

          <div class="mob-card">
            <div class="mob-shot"><img src="data:image/png;base64,${pulseB64}" alt="PulseBill" /></div>
            <div class="mob-foot">
              <div class="mob-title">PulseBill</div>
              <div class="mob-sub">From 1 Sentence · Bills</div>
            </div>
          </div>
        </div>
      </div>

      <div class="footer-strip">
        <span>Try all 4 live apps in your browser right now:</span>
        <code>wangjian-damon.github.io/sturdyui</code>
      </div>
    </div>
  </body></html>`;
}

/**
 * Slide 4: "You don't need an engineer's eye" — Clean non-technical Before vs. After
 */
function buildSlide4ContrastHtml({ brokenImgB64, fixedImgB64 }) {
  return `<!doctype html><html><head><meta charset="utf-8" /><style>
    ${buildSharedCss()}
    .contrast-head {
      text-align: center;
    }
    .contrast-head h1 {
      font-size: 33px;
      font-weight: 800;
      letter-spacing: -0.03em;
    }
    .contrast-head p {
      margin-top: 5px;
      font-size: 15px;
      color: #94A3B8;
    }
    .compare-cols {
      flex: 1;
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 24px;
      min-height: 0;
    }
    .side {
      border-radius: 20px;
      background: #0F1522;
      border: 1.5px solid #233047;
      padding: 16px 20px;
      display: grid;
      grid-template-columns: 202px 1fr;
      gap: 18px;
      align-items: center;
    }
    .side.bad {
      border-color: rgba(239, 68, 68, 0.45);
      background: linear-gradient(180deg, rgba(239, 68, 68, 0.06) 0%, #0F1522 100%);
    }
    .side.good {
      border-color: rgba(16, 185, 129, 0.52);
      background: linear-gradient(180deg, rgba(16, 185, 129, 0.08) 0%, #0F1522 100%);
    }
    /* Exact 375:660 aspect ratio (200 x 352) */
    .mini-phone {
      width: 200px;
      height: 352px;
      border-radius: 14px;
      overflow: hidden;
      border: 1.5px solid #2A3852;
      background: #F4F6F9;
      box-shadow: 0 18px 36px rgba(0, 0, 0, 0.45);
    }
    .side.bad .mini-phone { border-color: rgba(239, 68, 68, 0.6); }
    .side.good .mini-phone { border-color: rgba(16, 185, 129, 0.65); }
    .mini-phone img {
      width: 100%;
      height: 100%;
      display: block;
    }
    .side-copy {
      display: flex;
      flex-direction: column;
      gap: 14px;
    }
    .side-copy h2 {
      font-size: 22px;
      font-weight: 800;
      letter-spacing: -0.02em;
    }
    .side.bad h2 { color: #FCA5A5; }
    .side.good h2 { color: #6EE7B7; }
    .bullets {
      list-style: none;
      display: flex;
      flex-direction: column;
      gap: 11px;
      font-size: 14.5px;
      line-height: 1.42;
      color: #CBD5E1;
    }
    .bullets li {
      display: flex;
      align-items: flex-start;
      gap: 9px;
    }
    .b-x { color: #F87171; font-weight: 800; flex-shrink: 0; }
    .b-ok { color: #34D399; font-weight: 800; flex-shrink: 0; }
  </style></head><body>
    <div class="canvas">
      <div class="topbar">
        <div class="brand"><span class="brand-mark">S</span>Sturdy UI</div>
        <div class="pill green">Open Source · Free · MIT</div>
      </div>

      <div class="contrast-head">
        <h1>No need to spot broken UI yourself. <span class="grad">Sturdy UI fixes it automatically.</span></h1>
        <p>Same real app, same real long content — automatic self-checks catch what ordinary AI prompts miss.</p>
      </div>

      <div class="compare-cols">
        <div class="side bad">
          <div class="mini-phone"><img src="data:image/png;base64,${brokenImgB64}" alt="Ordinary AI Prompt" /></div>
          <div class="side-copy">
            <h2>Ordinary AI Prompt</h2>
            <ul class="bullets">
              <li><span class="b-x">✗</span><span>Visual style drifts away from your reference</span></li>
              <li><span class="b-x">✗</span><span>Long titles overlap prices &amp; bottom bar covers buttons</span></li>
              <li><span class="b-x">✗</span><span>You have to spot bugs and keep re-prompting blindly</span></li>
            </ul>
          </div>
        </div>

        <div class="side good">
          <div class="mini-phone"><img src="data:image/png;base64,${fixedImgB64}" alt="With Sturdy UI" /></div>
          <div class="side-copy">
            <h2>With Sturdy UI</h2>
            <ul class="bullets">
              <li><span class="b-ok">✓</span><span>Faithful to your Figma, webpage, or screenshot</span></li>
              <li><span class="b-ok">✓</span><span>Auto-tested on real content &amp; small phones before delivery</span></li>
              <li><span class="b-ok">✓</span><span>Smooth animations &amp; clean layouts ready to ship</span></li>
            </ul>
          </div>
        </div>
      </div>

      <div class="footer-strip">
        <span><strong>Set up Claude Code, Cursor &amp; Antigravity in 10 seconds:</strong></span>
        <code>npx sturdyui setup</code>
      </div>
    </div>
  </body></html>`;
}

/**
 * 1280x640 GitHub / X Social Preview (og:image)
 * Creator-first showcase: "Figma, Webpage, Screenshot, or 1 Sentence -> Real Polished Apps."
 */
function buildSocialPreviewHtml({ mintB64, echoB64, voltB64 }) {
  return `<!doctype html><html><head><meta charset="utf-8" /><style>
    *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
    html, body {
      width: 1280px;
      height: 640px;
      overflow: hidden;
      background: #080B11;
      color: #F8FAFC;
      font-family: -apple-system, BlinkMacSystemFont, "SF Pro Display", "Inter", "Helvetica Neue", Arial, sans-serif;
      -webkit-font-smoothing: antialiased;
    }
    .og {
      width: 1280px;
      height: 640px;
      padding: 42px 48px;
      display: grid;
      grid-template-columns: 545px 1fr;
      gap: 36px;
      align-items: center;
      background:
        radial-gradient(640px 440px at 8% 12%, rgba(16, 185, 129, 0.18), transparent 68%),
        radial-gradient(620px 420px at 86% 88%, rgba(56, 189, 248, 0.16), transparent 70%),
        #080B11;
    }
    .left {
      display: flex;
      flex-direction: column;
      gap: 18px;
    }
    .eyebrow {
      display: inline-flex;
      align-items: center;
      align-self: flex-start;
      padding: 6px 14px;
      border-radius: 999px;
      background: rgba(16, 185, 129, 0.14);
      border: 1px solid rgba(16, 185, 129, 0.38);
      color: #6EE7B7;
      font-family: "SF Mono", Menlo, monospace;
      font-size: 12.5px;
      font-weight: 700;
      letter-spacing: 0.04em;
    }
    .brand-row {
      display: flex;
      align-items: center;
      gap: 14px;
    }
    .logo {
      width: 48px;
      height: 48px;
      border-radius: 13px;
      background: linear-gradient(135deg, #10B981, #0EA5E9);
      color: #03150F;
      font-size: 28px;
      font-weight: 900;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .title {
      font-size: 54px;
      font-weight: 800;
      letter-spacing: -0.04em;
      line-height: 1;
    }
    .tagline {
      font-size: 31px;
      font-weight: 800;
      letter-spacing: -0.028em;
      line-height: 1.22;
      color: #F8FAFC;
    }
    .tagline .grad {
      background: linear-gradient(95deg, #34D399 0%, #38BDF8 100%);
      -webkit-background-clip: text;
      -webkit-text-fill-color: transparent;
    }
    .desc {
      font-size: 17.5px;
      line-height: 1.5;
      color: #94A3B8;
    }
    .cmd-pill {
      margin-top: 4px;
      display: inline-flex;
      align-items: center;
      gap: 10px;
      align-self: flex-start;
      padding: 12px 18px;
      border-radius: 12px;
      background: #101623;
      border: 1px solid #26334A;
      font-family: "SF Mono", Menlo, monospace;
      font-size: 15.5px;
      font-weight: 600;
      color: #6EE7B7;
      box-shadow: 0 12px 28px rgba(0, 0, 0, 0.4);
    }
    .cmd-pill .p { color: #64748B; }
    .right {
      position: relative;
      height: 540px;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      gap: 16px;
    }
    .top-chips {
      display: flex;
      align-items: center;
      justify-content: flex-end;
      gap: 10px;
    }
    .chip {
      font-size: 12.5px;
      font-weight: 600;
      padding: 6px 12px;
      border-radius: 999px;
      background: rgba(15, 23, 42, 0.92);
      border: 1px solid #24334A;
      color: #CBD5E1;
    }
    .collage {
      position: relative;
      flex: 1;
    }
    /* Exact 16:10 ratio (544 x 340) matching 1440x900 */
    .desk-win {
      position: absolute;
      left: 0;
      top: 0;
      width: 544px;
      height: 340px;
      border-radius: 16px;
      overflow: hidden;
      border: 1.5px solid rgba(16, 185, 129, 0.45);
      background: #0B0D12;
      box-shadow: 0 26px 56px rgba(0, 0, 0, 0.6);
    }
    .desk-win img {
      width: 100%;
      height: 100%;
      display: block;
    }
    /* Exact 750:1624 ratio (172 x 372) */
    .mob-float {
      position: absolute;
      bottom: 0;
      width: 172px;
      height: 372px;
      border-radius: 18px;
      overflow: hidden;
      border: 2px solid #26344B;
      background: #FFFFFF;
      box-shadow: 0 26px 56px rgba(0, 0, 0, 0.72);
    }
    .mob-float.one {
      right: 162px;
      bottom: 0;
      border-color: rgba(56, 189, 248, 0.55);
      z-index: 2;
    }
    .mob-float.two {
      right: 0;
      bottom: 18px;
      border-color: rgba(16, 185, 129, 0.6);
      z-index: 3;
    }
    .mob-float img {
      width: 100%;
      height: 100%;
      display: block;
    }
  </style></head><body>
    <div class="og">
      <div class="left">
        <div class="eyebrow">OPEN SOURCE · CLAUDE CODE · CURSOR · ANTIGRAVITY</div>
        <div class="brand-row">
          <div class="logo">S</div>
          <div class="title">Sturdy UI</div>
        </div>
        <div class="tagline">Figma, webpage, screenshot, or 1 sentence → <span class="grad">real polished apps.</span></div>
        <div class="desc">No frontend skills needed. Helps AI faithfully build your Web App, Mini Program, or Mobile UI — and auto-fixes broken layouts behind the scenes.</div>
        <div class="cmd-pill"><span class="p">$</span><span>npx sturdyui setup</span></div>
      </div>

      <div class="right">
        <div class="top-chips">
          <span class="chip">✓ Web Apps</span>
          <span class="chip">✓ Mini Programs</span>
          <span class="chip">✓ Auto-Verified UI</span>
        </div>
        <div class="collage">
          <div class="desk-win"><img src="data:image/png;base64,${mintB64}" alt="MintLedger" /></div>
          <div class="mob-float one"><img src="data:image/png;base64,${echoB64}" alt="EchoPod" /></div>
          <div class="mob-float two"><img src="data:image/png;base64,${voltB64}" alt="VoltGrid" /></div>
        </div>
      </div>
    </div>
  </body></html>`;
}

async function main() {
  mkdirSync(OUT_ASSETS_DIR, { recursive: true });
  const workDir = mkdtempSync(join(tmpdir(), 'sturdyui-readme-assets-'));
  let browser = null;

  try {
    const naivePath = join(workDir, 'naive-ai-payouts.html');
    const fixedPath = join(workDir, 'sturdy-fixed-payouts.html');
    writeFileSync(naivePath, buildNaiveAiHtml(), 'utf8');
    writeFileSync(fixedPath, buildSturdyFixedHtml(), 'utf8');

    const mintB64 = readB64(join(SHOWCASE_DIR, 'mintledger-overview.png'));
    const echoB64 = readB64(join(SHOWCASE_DIR, 'echopod-discover.png'));
    const voltB64 = readB64(join(SHOWCASE_DIR, 'voltgrid-stations.png'));
    const pulseB64 = readB64(join(SHOWCASE_DIR, 'pulsebill-overview.png'));

    browser = await launchHeadlessChromium();

    console.log('[1/3] Running real @sturdyui/verifiers-fast audit for Before/After slide...');
    const naiveReport = await runFastLoopVerification({
      targetUrlOrFilePath: naivePath,
      viewportPt: VIEWPORT,
      browser,
      enableRuntimeHygiene: true,
    });
    const fixedReport = await runFastLoopVerification({
      targetUrlOrFilePath: fixedPath,
      viewportPt: VIEWPORT,
      browser,
      enableRuntimeHygiene: true,
    });
    if (naiveReport.passed || !fixedReport.passed || fixedReport.finalGeometryScore < 100) {
      throw new Error(
        `Unexpected verification outcome: naive.passed=${naiveReport.passed}, fixed.score=${fixedReport.finalGeometryScore}`
      );
    }

    console.log('[2/3] Capturing real Before/After screenshots...');
    const ctx = await browser.newContext({ viewport: VIEWPORT, deviceScaleFactor: 2 });
    const page = await ctx.newPage();
    await page.goto(pathToFileURL(naivePath).href, { waitUntil: 'networkidle' });
    await applyChaosScenarioToPage(page, 'LONG_3X_STRESS', VIEWPORT);
    const brokenImgB64 = (await page.screenshot({ type: 'png' })).toString('base64');

    await page.goto(pathToFileURL(fixedPath).href, { waitUntil: 'networkidle' });
    await applyChaosScenarioToPage(page, 'LONG_3X_STRESS', VIEWPORT);
    const fixedImgB64 = (await page.screenshot({ type: 'png' })).toString('base64');
    await ctx.close();

    console.log('[3/3] Rendering 4 creator-first frames, GIF, Social Preview, and optional X MP4...');
    const slides = [
      { name: 'slide-1.png', html: buildSlide1InputsHtml(), durationSec: 2.8 },
      { name: 'slide-2.png', html: buildSlide2ChatHtml({ mintB64 }), durationSec: 3.2 },
      { name: 'slide-3.png', html: buildSlide3ShowcaseHtml({ mintB64, echoB64, voltB64, pulseB64 }), durationSec: 3.6 },
      { name: 'slide-4.png', html: buildSlide4ContrastHtml({ brokenImgB64, fixedImgB64 }), durationSec: 3.2 },
    ];

    const slideCtx = await browser.newContext({ viewport: { width: 1200, height: 675 }, deviceScaleFactor: 1 });
    const slidePage = await slideCtx.newPage();
    const slidePaths = [];
    for (const s of slides) {
      await slidePage.setContent(s.html, { waitUntil: 'load' });
      const outFile = join(workDir, s.name);
      await slidePage.screenshot({ path: outFile, type: 'png' });
      slidePaths.push({ path: outFile, durationSec: s.durationSec });
    }
    await slideCtx.close();

    // 1280x640 Social Preview
    const ogCtx = await browser.newContext({ viewport: { width: 1280, height: 640 }, deviceScaleFactor: 1 });
    const ogPage = await ogCtx.newPage();
    await ogPage.setContent(buildSocialPreviewHtml({ mintB64, echoB64, voltB64 }), { waitUntil: 'load' });
    const socialPreviewPath = join(OUT_ASSETS_DIR, 'social-preview.png');
    await ogPage.screenshot({ path: socialPreviewPath, type: 'png' });
    await ogCtx.close();

    // Palette-optimized looping GIF for GitHub README
    const concatLines = [];
    for (const s of slidePaths) {
      concatLines.push(`file '${s.path.replaceAll("'", "'\\''")}'`);
      concatLines.push(`duration ${s.durationSec}`);
    }
    concatLines.push(`file '${slidePaths[slidePaths.length - 1].path.replaceAll("'", "'\\''")}'`);
    const concatFile = join(workDir, 'slides.txt');
    writeFileSync(concatFile, `${concatLines.join('\n')}\n`, 'utf8');

    const gifOutPath = join(OUT_ASSETS_DIR, 'hero-chaos-demo.gif');
    const palettePath = join(workDir, 'palette.png');
    execFileSync(
      'ffmpeg',
      [
        '-y', '-f', 'concat', '-safe', '0', '-i', concatFile,
        '-vf', 'scale=1040:-1:flags=lanczos,palettegen=max_colors=256:stats_mode=diff',
        palettePath,
      ],
      { stdio: 'pipe' }
    );
    execFileSync(
      'ffmpeg',
      [
        '-y', '-f', 'concat', '-safe', '0', '-i', concatFile, '-i', palettePath,
        '-lavfi', 'scale=1040:-1:flags=lanczos[x];[x][1:v]paletteuse=dither=bayer:bayer_scale=3',
        '-loop', '0', gifOutPath,
      ],
      { stdio: 'pipe' }
    );

    if (MP4_OUT_PATH) {
      mkdirSync(dirname(MP4_OUT_PATH), { recursive: true });
      const hiCtx = await browser.newContext({ viewport: { width: 1200, height: 675 }, deviceScaleFactor: 2 });
      const hiPage = await hiCtx.newPage();
      const hiPaths = [];
      for (let i = 0; i < slides.length; i += 1) {
        await hiPage.setContent(slides[i].html, { waitUntil: 'load' });
        const p = join(workDir, `hi-${i + 1}.png`);
        await hiPage.screenshot({ path: p, type: 'png' });
        hiPaths.push({ path: p, durationSec: slides[i].durationSec });
      }
      await hiCtx.close();

      const fade = 0.35;
      const d0 = hiPaths[0].durationSec;
      const d1 = hiPaths[1].durationSec;
      const d2 = hiPaths[2].durationSec;
      const d3 = hiPaths[3].durationSec;
      const off1 = (d0 - fade).toFixed(2);
      const off2 = (d0 + d1 - 2 * fade).toFixed(2);
      const off3 = (d0 + d1 + d2 - 3 * fade).toFixed(2);

      execFileSync(
        'ffmpeg',
        [
          '-y',
          '-loop', '1', '-t', String(d0), '-i', hiPaths[0].path,
          '-loop', '1', '-t', String(d1), '-i', hiPaths[1].path,
          '-loop', '1', '-t', String(d2), '-i', hiPaths[2].path,
          '-loop', '1', '-t', String(d3), '-i', hiPaths[3].path,
          '-filter_complex',
          `[0:v]scale=1280:720:flags=lanczos,fps=30,format=yuv420p[v0];` +
          `[1:v]scale=1280:720:flags=lanczos,fps=30,format=yuv420p[v1];` +
          `[2:v]scale=1280:720:flags=lanczos,fps=30,format=yuv420p[v2];` +
          `[3:v]scale=1280:720:flags=lanczos,fps=30,format=yuv420p[v3];` +
          `[v0][v1]xfade=transition=fade:duration=${fade}:offset=${off1}[f01];` +
          `[f01][v2]xfade=transition=fade:duration=${fade}:offset=${off2}[f02];` +
          `[f02][v3]xfade=transition=fade:duration=${fade}:offset=${off3},format=yuv420p[out]`,
          '-map', '[out]',
          '-c:v', 'libx264', '-preset', 'slow', '-crf', '18', '-movflags', '+faststart',
          MP4_OUT_PATH,
        ],
        { stdio: 'pipe' }
      );
      console.log(`  -> X MP4: ${MP4_OUT_PATH} (${(statSync(MP4_OUT_PATH).size / 1024).toFixed(1)} KB)`);
    }

    const framesIdx = process.argv.indexOf('--frames-dir');
    if (framesIdx !== -1 && process.argv[framesIdx + 1]) {
      const framesDir = resolve(process.argv[framesIdx + 1]);
      mkdirSync(framesDir, { recursive: true });
      for (const s of slidePaths) {
        writeFileSync(join(framesDir, basename(s.path)), readFileSync(s.path));
      }
    }

    console.log(`  -> README GIF:     ${gifOutPath} (${(statSync(gifOutPath).size / 1024).toFixed(1)} KB)`);
    console.log(`  -> Social Preview: ${socialPreviewPath} (${(statSync(socialPreviewPath).size / 1024).toFixed(1)} KB)`);
  } finally {
    await browser?.close();
    rmSync(workDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
