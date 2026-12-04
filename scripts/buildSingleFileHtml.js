import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { build as viteBuild } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');
const distDir = path.resolve(rootDir, 'dist');

console.log('📦 Starting Dual-Mode Single-File HTML packaging...');

const distHtmlPath = path.join(distDir, 'index.html');
if (!fs.existsSync(distHtmlPath)) {
  console.error('❌ dist/index.html not found! Please run npm run build first.');
  process.exit(1);
}

// 1. Copy code-split dist/index.html to dist/404.html first for GitHub Pages SPA support
fs.copyFileSync(distHtmlPath, path.join(distDir, '404.html'));
console.log('✅ Created dist/404.html from code-split dist/index.html');

// 2. Run dedicated programmatic in-memory Vite build with codeSplitting: false
const buildResult = await viteBuild({
  configFile: path.resolve(rootDir, 'vite.config.js'),
  logLevel: 'warn',
  build: {
    write: false,
    emptyOutDir: false,
    copyPublicDir: false,
    assetsInlineLimit: 100_000_000,
    rolldownOptions: {
      output: {
        codeSplitting: false
      }
    }
  }
});

const bundle = Array.isArray(buildResult) ? buildResult[0] : buildResult;
const outputs = bundle?.output || [];

const htmlAsset = outputs.find((item) => item.type === 'asset' && item.fileName === 'index.html');
if (!htmlAsset) {
  console.error('❌ In-memory single-file build did not produce index.html');
  process.exit(1);
}

const cssMap = new Map();
const jsMap = new Map();

for (const item of outputs) {
  if (item.type === 'asset' && item.fileName.endsWith('.css')) {
    const content = typeof item.source === 'string' ? item.source : Buffer.from(item.source).toString('utf-8');
    cssMap.set(item.fileName, content);
  } else if (item.type === 'chunk') {
    jsMap.set(item.fileName, item.code);
  }
}

let html = typeof htmlAsset.source === 'string' ? htmlAsset.source : Buffer.from(htmlAsset.source).toString('utf-8');

// Strip modulepreload links since all code is bundled into a single entry script
html = html.replace(/<link[^>]+rel=["']modulepreload["'][^>]*>\s*/gi, '');

// Inline CSS links
html = html.replace(/<link[^>]+rel=["']stylesheet["'][^>]+href=["']\.\/(assets\/[^"']+)["'][^>]*>/gi, (match, assetPath) => {
  const cssContent = cssMap.get(assetPath);
  if (cssContent !== undefined) {
    console.log(`✅ Inlined CSS: ${assetPath} (${(cssContent.length / 1024).toFixed(1)} KB)`);
    return `<style>\n${cssContent}\n</style>`;
  }
  return match;
});

// Inline JS scripts (escape literal </script sequences)
html = html.replace(/<script[^>]+src=["']\.\/(assets\/[^"']+)["'][^>]*><\/script>/gi, (match, assetPath) => {
  const jsContent = jsMap.get(assetPath);
  if (jsContent !== undefined) {
    const safeJs = jsContent.replace(/<\/script/gi, '<\\/script');
    console.log(`✅ Inlined JS: ${assetPath} (${(jsContent.length / 1024).toFixed(1)} KB)`);
    return `<script type="module">\n${safeJs}\n</script>`;
  }
  return match;
});

// Inline favicon.svg as data URI for self-contained offline viewing
const faviconPath = fs.existsSync(path.join(distDir, 'favicon.svg'))
  ? path.join(distDir, 'favicon.svg')
  : path.join(rootDir, 'public', 'favicon.svg');

if (fs.existsSync(faviconPath)) {
  const svgBase64 = fs.readFileSync(faviconPath).toString('base64');
  const dataUri = `data:image/svg+xml;base64,${svgBase64}`;
  html = html.replace(/(<link[^>]+href=["'])\.\/favicon\.svg(["'][^>]*>)/gi, `$1${dataUri}$2`);
  console.log(`✅ Inlined favicon.svg (${(svgBase64.length / 1024).toFixed(1)} KB base64)`);
}

// Verify zero remaining ./assets/ references
if (/\.\/assets\//.test(html)) {
  console.error('❌ Single-file HTML still contains external ./assets/ references!');
  process.exit(1);
}

// 3. Save outputs
const outTargets = [
  path.join(distDir, 'index_singlefile.html'),
  path.join(distDir, 'standalone.html'),
  path.join(rootDir, '艺术与建筑史研考平台_单文件离线版.html'),
  path.join(rootDir, 'art_learning_platform_portable.html')
];

for (const target of outTargets) {
  fs.writeFileSync(target, html, 'utf-8');
  console.log(`🎉 Packaged single-file HTML saved to: ${target} (${(Buffer.byteLength(html, 'utf-8') / 1024).toFixed(1)} KB)`);
}

console.log('✨ All single-file HTML versions packaged successfully!');
