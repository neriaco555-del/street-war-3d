// Graphics presets. Each one changes the things that actually cost frames:
// render resolution, shadow maps, bloom, draw distance, rain density,
// how much traffic and how many civilians roam, and how many high-poly cars load.
export const PRESETS = {
  ultra: {
    label: 'מקסימלית', pixel: 2.0, shadows: 4096, bloom: true, grade: true, ao: true,
    fog: 0.0024, far: 1800, rain: 1.0, traffic: 9, peds: 13, aniso: 8, ferraris: 3,
  },
  high: {
    label: 'גבוהה', pixel: 1.5, shadows: 2048, bloom: true, grade: true, ao: true,
    fog: 0.0032, far: 1500, rain: 0.8, traffic: 6, peds: 9, aniso: 8, ferraris: 2,
  },
  medium: {
    label: 'בינונית', pixel: 1.0, shadows: 1024, bloom: true, grade: true, ao: false,
    fog: 0.0040, far: 1100, rain: 0.5, traffic: 4, peds: 6, aniso: 4, ferraris: 1,
  },
  low: {
    label: 'נמוכה', pixel: 0.7, shadows: 0, bloom: false, grade: false, ao: false,
    fog: 0.0058, far: 700, rain: 0.22, traffic: 3, peds: 3, aniso: 1, ferraris: 0,
  },
};

export const QUALITY_ORDER = ['ultra', 'high', 'medium', 'low'];

// Reads what the machine reports and guesses a preset. Cheap and synchronous.
export function detectQuality(renderer) {
  let gpu = '';
  try {
    const gl = renderer.getContext();
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    gpu = (ext && gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) || '';
  } catch (e) { /* ignore */ }
  const name = String(gpu).toLowerCase();
  const cores = navigator.hardwareConcurrency || 4;
  const mem = navigator.deviceMemory || 4;
  const mobile = /android|iphone|ipad|mobile/i.test(navigator.userAgent);

  if (/swiftshader|software|llvmpipe|basic render/.test(name)) return { q: 'low', gpu };
  if (/intel|uhd|hd graphics|iris|mali|adreno|powervr/.test(name)) {
    return { q: cores >= 8 && mem >= 8 ? 'medium' : cores >= 4 ? 'medium' : 'low', gpu };
  }
  if (mobile) return { q: 'medium', gpu };
  if (/rtx|radeon rx|geforce gtx|geforce rtx|apple m\d|arc a/.test(name) && cores >= 8) {
    return { q: 'ultra', gpu };
  }
  if (cores >= 8 && mem >= 8) return { q: 'high', gpu };
  return { q: 'medium', gpu };
}
