import { BlockEnvironment, MobEntity, ViewMode } from '../types/particle';

export interface ViewportHelperVisibilityInput {
  isRecordingPreview: boolean;
  showBlockColliders: boolean;
  blockEnvironment: BlockEnvironment;
  showEntityCollider: boolean;
  mobEntity: MobEntity;
  gizmoEnabled: boolean;
  viewMode: ViewMode;
  isVfxMode: boolean;
  useCustomDirections: boolean;
  customDirections: string[];
}

export interface ViewportHelperVisibility {
  showFloorAndGrid: boolean;
  showOriginAxes: boolean;
  showObstacles: boolean;
  showHollow4: boolean;
  showHollow8: boolean;
  showSteve: boolean;
  showWarden: boolean;
  showEnderman: boolean;
  showLocator: boolean;
  showGizmo: boolean;
  showFacingArrow: boolean;
}

/**
 * Computes Three.js scene helper visibility so rendered preview videos
 * capture pure particles/VFX without floor grids, origin axes, gizmos,
 * block obstacles, or mob entities.
 */
export function computeViewportHelperVisibility(
  input: ViewportHelperVisibilityInput
): ViewportHelperVisibility {
  if (input.isRecordingPreview) {
    return {
      showFloorAndGrid: false,
      showOriginAxes: false,
      showObstacles: false,
      showHollow4: false,
      showHollow8: false,
      showSteve: false,
      showWarden: false,
      showEnderman: false,
      showLocator: false,
      showGizmo: false,
      showFacingArrow: false,
    };
  }

  const canGizmo = input.gizmoEnabled && input.viewMode === 'default';
  const showFacingArrow =
    input.isVfxMode ||
    (input.useCustomDirections && input.customDirections.includes('Facing Direction'));

  return {
    showFloorAndGrid: true,
    showOriginAxes: true,
    showObstacles: input.showBlockColliders && input.blockEnvironment === 'obstacles',
    showHollow4: input.showBlockColliders && input.blockEnvironment === 'hollow_4x4',
    showHollow8: input.showBlockColliders && input.blockEnvironment === 'hollow_8x8',
    showSteve: input.showEntityCollider && input.mobEntity === 'steve',
    showWarden: input.showEntityCollider && input.mobEntity === 'warden',
    showEnderman: input.showEntityCollider && input.mobEntity === 'enderman',
    showLocator: true,
    showGizmo: canGizmo,
    showFacingArrow,
  };
}
