import test from 'node:test';
import assert from 'node:assert/strict';
import { computeViewportHelperVisibility } from './viewportVisibility';

test('computeViewportHelperVisibility hides floor grid, axes, blocks, mobs, locator, and gizmo while recording preview', () => {
  const vis = computeViewportHelperVisibility({
    isRecordingPreview: true,
    showBlockColliders: true,
    blockEnvironment: 'obstacles',
    showEntityCollider: true,
    mobEntity: 'steve',
    gizmoEnabled: true,
    viewMode: 'default',
    isVfxMode: true,
    useCustomDirections: true,
    customDirections: ['Facing Direction'],
  });

  assert.equal(vis.showFloorAndGrid, false);
  assert.equal(vis.showOriginAxes, false);
  assert.equal(vis.showObstacles, false);
  assert.equal(vis.showHollow4, false);
  assert.equal(vis.showHollow8, false);
  assert.equal(vis.showSteve, false);
  assert.equal(vis.showWarden, false);
  assert.equal(vis.showEnderman, false);
  assert.equal(vis.showLocator, false);
  assert.equal(vis.showGizmo, false);
  assert.equal(vis.showFacingArrow, false);
});

test('computeViewportHelperVisibility preserves normal scene helpers when not recording preview', () => {
  const vis = computeViewportHelperVisibility({
    isRecordingPreview: false,
    showBlockColliders: true,
    blockEnvironment: 'hollow_4x4',
    showEntityCollider: true,
    mobEntity: 'warden',
    gizmoEnabled: true,
    viewMode: 'default',
    isVfxMode: false,
    useCustomDirections: true,
    customDirections: ['Facing Direction'],
  });

  assert.equal(vis.showFloorAndGrid, true);
  assert.equal(vis.showOriginAxes, true);
  assert.equal(vis.showObstacles, false);
  assert.equal(vis.showHollow4, true);
  assert.equal(vis.showHollow8, false);
  assert.equal(vis.showSteve, false);
  assert.equal(vis.showWarden, true);
  assert.equal(vis.showEnderman, false);
  assert.equal(vis.showLocator, true);
  assert.equal(vis.showGizmo, true);
  assert.equal(vis.showFacingArrow, true);
});
