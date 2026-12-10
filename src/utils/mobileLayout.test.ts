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
