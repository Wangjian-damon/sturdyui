# @sturdyui/probes-host

Host-side render probes (H5 WebKit, WeChat Mini Program, iOS Simulator), zero-CDN single-file HTML signoff boards, and human-by-exception handoff briefs for **[Sturdy UI](https://github.com/Wangjian-damon/sturdyui)**.

## Install

```bash
npm i @sturdyui/probes-host
npx playwright install webkit
```

Requires **Node.js `>= 22.13.0`**.

## Purpose

Completes Sturdy UI's slow-loop verification and stakeholder reporting:
- Captures real host-engine screenshots and DOM/accessibility trees via Playwright WebKit (`H5WebKitProbe`), WeChat Mini Program Automator or custom headless drivers (`WeappHostProbe`), and macOS iOS Simulator `xcrun simctl` + `idb` (`IosSimulatorProbe`).
- Exports self-contained, zero-CDN HTML signoff dashboards (`sturdyui-signoff-report.html`) and concise Markdown handoff briefs.

## Key Exports

- **Host Render Probes:** `H5WebKitProbe`, `WeappHostProbe`, `IosSimulatorProbe`, `parseIdbAccessibilityTree`
- **Zero-CDN Signoff Dashboards:** `generateSignoffBoardHtml`, `generateMultiPageSignoffHtml`
- **Human-by-Exception Handoff:** `formatHumanHandoffBriefMarkdown`

## Example

```ts
import { H5WebKitProbe, generateSignoffBoardHtml } from '@sturdyui/probes-host';

const probe = new H5WebKitProbe({ outputDir: './.sturdyui-out/webkit' });
const snapshot = await probe.mountAndCapture('http://127.0.0.1:4173/', 'BASELINE');

console.log(snapshot.platform, snapshot.screenshotPath);
```

## Links

- **Main Repository:** https://github.com/Wangjian-damon/sturdyui
- **Live Demo:** https://wangjian-damon.github.io/sturdyui/
- **CLI & MCP Server:** [`sturdyui`](https://www.npmjs.com/package/sturdyui)
- **License:** [MIT](./LICENSE)
