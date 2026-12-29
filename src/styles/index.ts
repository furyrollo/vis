import type { VisualizerStyleId, VisualizerStyleModule } from '../types/project';
import { barsStyle } from './bars';
import { circularBarsStyle } from './circularBars';
import { circularLineStyle } from './circularLine';
import { dotsStyle } from './dots';
import { filledWaveStyle } from './filledWave';
import { lineStyle } from './line';
import { mirroredBarsStyle } from './mirroredBars';
import { particlesStyle } from './particles';

export const STYLES: VisualizerStyleModule[] = [
  barsStyle,
  mirroredBarsStyle,
  lineStyle,
  filledWaveStyle,
  circularBarsStyle,
  circularLineStyle,
  dotsStyle,
  particlesStyle,
];

export const STYLE_MAP = new Map<VisualizerStyleId, VisualizerStyleModule>(
  STYLES.map((s) => [s.id, s]),
);

export function getStyle(id: VisualizerStyleId): VisualizerStyleModule {
  return STYLE_MAP.get(id) ?? barsStyle;
}
