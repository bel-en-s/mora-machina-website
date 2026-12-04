export const vertexPars = `varying vec3 vWPos;`;

export const vertexMain = `vWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`;

export const fragmentPars = `
  uniform vec3 uHitPoint;
  uniform float uActive, uRadius, uSoftness;
  uniform float uGradMin, uGradMax;
  varying vec3 vWPos;
`;

export const fragmentMain = `
  float d = distance(vWPos, uHitPoint);
  float reveal = 1.0 - smoothstep(uRadius, uRadius + uSoftness, d);
  float mask = reveal * uActive;
  roughnessFactor = mix(0.95, 0.45, mask);
  float g = clamp((vWPos.y - uGradMin) / (uGradMax - uGradMin), 0.0, 1.0);
  vec3 gradColor = mix(vec3(0.35), vec3(0.75), g);
  diffuseColor.rgb = gradColor * mix(1.0, 0.5, mask);
`;
