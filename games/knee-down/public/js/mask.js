// What the motion blur leaves alone. The picture's alpha says how far the world may be drawn out at speed (post.js):
// bikes and riders write a zero there, everything see-through leaves it as it was.

/** 0 while the picture goes through post.js, 1 when it is drawn straight to the screen. */
export const MASK = { value: 1 };

const KEEP = {
  blending: THREE.CustomBlending,
  blendEquation: THREE.AddEquation,
  blendSrcAlpha: THREE.ZeroFactor,
  blendDstAlpha: THREE.OneFactor,
};
/** Painted over what is behind it. */
export const OVER = { ...KEEP, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor };
/** Added to what is behind it. */
export const GLOWING = { ...KEEP, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneFactor };

/** A material that stays sharp at speed. */
export function sharp(m) {
  if (m.userData.sharp) return m;
  m.userData.sharp = true;
  if (m.transparent) return Object.assign(m, OVER);
  const was = m.onBeforeCompile;
  const key = m.customProgramCacheKey;
  m.onBeforeCompile = function (sh, r) {
    was.call(this, sh, r);
    sh.uniforms.kdMask = MASK;
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float kdMask;')
      .replace('#include <dithering_fragment>', '#include <dithering_fragment>\n  gl_FragColor.a = kdMask;');
  };
  m.customProgramCacheKey = function () {
    return `${key.call(this)}|sharp`;
  };
  m.needsUpdate = true;
  return m;
}
/** Every material below an object. */
export function sharpAll(o) {
  o.traverse((q) => {
    if (q.material) [].concat(q.material).forEach(sharp);
  });
}
