import test from 'node:test';
import assert from 'node:assert/strict';
import { computeStudioLayout } from './mobileLayout';

test('mobile landscape phones (iPhone / Android) resolve to landscape_split with side-by-side inspector', () => {
  // iPhone 14/15 Pro landscape: 844x390
  const iphone = computeStudioLayout({ width: 844, height: 390 });
  assert.equal(iphone.mode, 'landscape_split');
  assert.equal(iphone.isLandscape, true);
  assert.equal(iphone.isCompactHeight, true);
  assert.ok(iphone.inspectorWidthPx >= 240 && iphone.inspectorWidthPx <= 312);
  assert.ok(844 - iphone.inspectorWidthPx >= 500, '3D viewport must retain majority width');

  // iPhone SE landscape: 667x375
  const se = computeStudioLayout({ width: 667, height: 375 });
  assert.equal(se.mode, 'landscape_split');
  assert.equal(se.isLandscape, true);
  assert.ok(667 - se.inspectorWidthPx >= 400);

  // Android Pixel landscape: 915x412
  const pixel = computeStudioLayout({ width: 915, height: 412 });
  assert.equal(pixel.mode, 'landscape_split');
  assert.equal(pixel.isLandscape, true);
});

test('narrow vertical portrait phones resolve to portrait tab-switching mode', () => {
  const iphonePort = computeStudioLayout({ width: 390, height: 844 });
  assert.equal(iphonePort.mode, 'portrait');
  assert.equal(iphonePort.isLandscape, false);
  assert.equal(iphonePort.isCompactHeight, false);

  const sePort = computeStudioLayout({ width: 375, height: 667 });
  assert.equal(sePort.mode, 'portrait');
});

test('large tablets and desktop resolve to full 3-column desktop layout', () => {
  const desktop = computeStudioLayout({ width: 1440, height: 900 });
  assert.equal(desktop.mode, 'desktop');
  assert.equal(desktop.isLandscape, true);
  assert.equal(desktop.isCompactHeight, false);

  const ipad = computeStudioLayout({ width: 1024, height: 768 });
  assert.equal(ipad.mode, 'desktop');

  // Wide low-height phone landscape (e.g. 1040x430) stays landscape_split so two sidebars do not squeeze 3D view
  const ultraWidePhone = computeStudioLayout({ width: 1040, height: 430 });
  assert.equal(ultraWidePhone.mode, 'landscape_split');
});

test('mobile icon generator produces valid Android mipmap & iOS AppIcon assets from src/assets/icon.png', async () => {
  const fs = await import('node:fs');
  const os = await import('node:os');
  const path = await import('node:path');
  const { decodePng, generateAndroidIcons, generateIosAppIcon } = await import(
    '../../scripts/generate-mobile-icons.mjs'
  );

  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'blockstorm-icons-'));
  try {
    const androidRes = path.join(tmpRoot, 'android-res');
    // Seed stale Capacitor stock drawables to verify cleanup
    fs.mkdirSync(path.join(androidRes, 'drawable'), { recursive: true });
    fs.mkdirSync(path.join(androidRes, 'drawable-v24'), { recursive: true });
    fs.writeFileSync(path.join(androidRes, 'drawable', 'ic_launcher_background.xml'), '<vector/>');
    fs.writeFileSync(path.join(androidRes, 'drawable', 'ic_launcher_foreground.xml'), '<vector/>');
    fs.writeFileSync(path.join(androidRes, 'drawable-v24', 'ic_launcher_foreground.xml'), '<vector/>');

    const { bgHex } = generateAndroidIcons('src/assets/icon.png', androidRes);
    assert.match(bgHex, /^#[0-9a-f]{6}$/);

    assert.equal(fs.existsSync(path.join(androidRes, 'drawable', 'ic_launcher_background.xml')), false);
    assert.equal(fs.existsSync(path.join(androidRes, 'drawable', 'ic_launcher_foreground.xml')), false);
    assert.equal(fs.existsSync(path.join(androidRes, 'drawable-v24', 'ic_launcher_foreground.xml')), false);

    const legacySizes: Record<string, number> = {
      'mipmap-mdpi': 48,
      'mipmap-hdpi': 72,
      'mipmap-xhdpi': 96,
      'mipmap-xxhdpi': 144,
      'mipmap-xxxhdpi': 192,
    };
    for (const [folder, size] of Object.entries(legacySizes)) {
      const legacy = decodePng(fs.readFileSync(path.join(androidRes, folder, 'ic_launcher.png')));
      assert.equal(legacy.width, size);
      assert.equal(legacy.height, size);

      const round = decodePng(fs.readFileSync(path.join(androidRes, folder, 'ic_launcher_round.png')));
      assert.equal(round.width, size);
      assert.equal(round.height, size);
      // Top-left corner (0, 0) outside circle must be transparent
      assert.equal(round.data[3], 0);
    }

    const fgXxxhdpi = decodePng(
      fs.readFileSync(path.join(androidRes, 'mipmap-xxxhdpi', 'ic_launcher_foreground.png'))
    );
    assert.equal(fgXxxhdpi.width, 432);
    assert.equal(fgXxxhdpi.height, 432);

    const bgXml = fs.readFileSync(path.join(androidRes, 'values', 'ic_launcher_background.xml'), 'utf8');
    assert.ok(bgXml.startsWith('<?xml version="1.0"'));
    assert.ok(bgXml.includes(bgHex));

    const adaptiveXml = fs.readFileSync(
      path.join(androidRes, 'mipmap-anydpi-v26', 'ic_launcher.xml'),
      'utf8'
    );
    assert.ok(adaptiveXml.includes('@color/ic_launcher_background'));
    assert.ok(adaptiveXml.includes('@mipmap/ic_launcher_foreground'));

    const iosDir = path.join(tmpRoot, 'ios-appicon');
    const { outPath } = generateIosAppIcon('src/assets/icon.png', iosDir);
    const iosPng = decodePng(fs.readFileSync(outPath));
    assert.equal(iosPng.width, 1024);
    assert.equal(iosPng.height, 1024);
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

