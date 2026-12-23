import { ENGINE_CONFIG } from '../../core/GameConfig';

export interface PerformanceSnapshot {
  fps: number;
  averageFrameMs: number;
  worstFrameMs: number;
  samples: number;
  drawCalls: number;
  triangles: number;
  geometries: number;
  textures: number;
}
interface RendererInfoLike {
  render?: { calls?: number; triangles?: number };
  memory?: { geometries?: number; textures?: number };
}

/** Rolling CPU frame time plus latest Three.js renderer counters. */
export class PerformanceMonitor {
  private samples: number[] = [];
  private worst = 0;
  private drawCalls = 0;
  private triangles = 0;
  private geometries = 0;
  private textures = 0;

  constructor(private capacity = ENGINE_CONFIG.performanceSampleCount) {
    this.capacity = Number.isInteger(capacity) && capacity > 0 ? capacity : ENGINE_CONFIG.performanceSampleCount;
  }

  recordFrame(deltaSeconds: number) {
    if (!Number.isFinite(deltaSeconds) || deltaSeconds <= 0) return;
    const frameMs = deltaSeconds * 1000;
    this.samples.push(frameMs);
    if (this.samples.length > this.capacity) this.samples.shift();
    this.worst = Math.max(this.worst, frameMs);
  }

  recordRendererInfo(info: RendererInfoLike) {
    this.drawCalls = Number.isFinite(info.render?.calls) ? Number(info.render?.calls) : 0;
    this.triangles = Number.isFinite(info.render?.triangles) ? Number(info.render?.triangles) : 0;
    this.geometries = Number.isFinite(info.memory?.geometries) ? Number(info.memory?.geometries) : 0;
    this.textures = Number.isFinite(info.memory?.textures) ? Number(info.memory?.textures) : 0;
  }

  snapshot(): PerformanceSnapshot {
    const average = this.samples.length
      ? this.samples.reduce((sum, value) => sum + value, 0) / this.samples.length : 0;
    return {
      fps: average > 0 ? 1000 / average : 0,
      averageFrameMs: average,
      worstFrameMs: this.worst,
      samples: this.samples.length,
      drawCalls: this.drawCalls,
      triangles: this.triangles,
      geometries: this.geometries,
      textures: this.textures,
    };
  }

  reset() {
    this.samples = [];
    this.worst = 0;
    this.drawCalls = this.triangles = this.geometries = this.textures = 0;
  }
}
