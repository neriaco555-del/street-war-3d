import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

// Final look pass: chromatic aberration, filmic contrast, split toning,
// vignette and grain. Runs after tone mapping, in display space.
export class GradePass extends Pass {
  constructor() {
    super();
    this.material = new THREE.ShaderMaterial({
      uniforms: {
        tDiffuse: { value: null },
        time: { value: 0 },
        chroma: { value: 0.0045 },
        contrast: { value: 1.09 },
        saturation: { value: 1.14 },
        vignette: { value: 1.05 },
        grain: { value: 0.045 },
      },
      vertexShader: /* glsl */`
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */`
        uniform sampler2D tDiffuse;
        uniform float time, chroma, contrast, saturation, vignette, grain;
        varying vec2 vUv;

        float hash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
        }

        void main() {
          vec2 uv = vUv;
          vec2 d = uv - 0.5;
          float r2 = dot(d, d);

          // lens fringing grows toward the frame edges
          float ca = chroma * r2;
          vec3 col;
          col.r = texture2D(tDiffuse, uv + d * ca).r;
          col.g = texture2D(tDiffuse, uv).g;
          col.b = texture2D(tDiffuse, uv - d * ca).b;

          float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
          col = mix(vec3(l), col, saturation);
          col = (col - 0.5) * contrast + 0.5;

          // teal shadows, warm highlights
          col += vec3(-0.010, 0.004, 0.026) * (1.0 - l);
          col += vec3(0.026, 0.010, -0.008) * l;

          float v = smoothstep(1.35, 0.25, r2 * vignette * 2.0);
          col *= mix(1.0, v, 0.55);

          float n = hash(uv * vec2(1920.0, 1080.0) + fract(time) * 91.7);
          col += (n - 0.5) * grain;

          gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
        }
      `,
    });
    this.fsQuad = new FullScreenQuad(this.material);
    this.t = 0;
  }

  render(renderer, writeBuffer, readBuffer) {
    this.material.uniforms.tDiffuse.value = readBuffer.texture;
    this.t += 0.016;
    this.material.uniforms.time.value = this.t;
    if (this.renderToScreen) {
      renderer.setRenderTarget(null);
    } else {
      renderer.setRenderTarget(writeBuffer);
      if (this.clear) renderer.clear();
    }
    this.fsQuad.render(renderer);
  }
}
