import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { DRACOLoader } from "three/examples/jsm/loaders/DRACOLoader.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import {
  vertexPars,
  vertexMain,
  fragmentPars,
  fragmentMain,
} from "./shaders.js";

const spotlight = document.querySelector(".spotlight");
const loader = document.querySelector(".loader");
const loaderCounter = document.querySelector(".loader-counter");
const loaderNumber = document.querySelector(".loader-counter h1");
const loaderProgressFill = document.querySelector(".loader-progress-fill");

let modelLoaded = false;
const preload = { start: null, done: false, duration: 2.5 };

function easeOutPower3(t) {
  return 1 - Math.pow(1 - t, 3);
}

function tickPreloader(now) {
  if (preload.start === null) preload.start = now;
  const t = Math.min((now - preload.start) / (preload.duration * 1000), 1);
  const e = easeOutPower3(t);

  if (loaderNumber) loaderNumber.textContent = Math.floor(e * 100);
  if (loaderCounter) loaderCounter.style.transform = `scale(${0.25 + e * 0.75})`;
  if (loaderProgressFill) loaderProgressFill.style.transform = `scaleX(${e})`;

  if (t < 1) {
    requestAnimationFrame(tickPreloader);
  } else {
    preload.done = true;
    maybeHideLoader();
  }
}

function maybeHideLoader() {
  if (preload.done && modelLoaded && loader) {
    loader.classList.add("hidden");
    document.body.classList.add("reveal");
  }
}

function splitLines(el) {
  if (!el) return;
  const words = el.textContent.trim().split(/\s+/);

  const wordEls = words.map((w) => {
    const span = document.createElement("span");
    span.textContent = w;
    return span;
  });

  el.textContent = "";
  const frag = document.createDocumentFragment();
  wordEls.forEach((w, i) => {
    frag.appendChild(w);
    if (i < wordEls.length - 1) frag.appendChild(document.createTextNode(" "));
  });
  el.appendChild(frag);

  const lines = [];
  let current = [];
  let lastTop = null;
  for (const w of wordEls) {
    const top = w.offsetTop;
    if (lastTop === null || Math.abs(top - lastTop) < 2) {
      current.push(w);
    } else {
      lines.push(current);
      current = [w];
    }
    lastTop = top;
  }
  if (current.length) lines.push(current);

  el.textContent = "";
  lines.forEach((lineWords, li) => {
    const line = document.createElement("span");
    line.className = "line";
    const inner = document.createElement("span");
    inner.className = "line-inner";
    inner.style.transitionDelay = `${0.3 + li * 0.12}s`;
    line.appendChild(inner);
    lineWords.forEach((w, i) => {
      inner.appendChild(w);
      if (i < lineWords.length - 1) inner.appendChild(document.createTextNode(" "));
    });
    el.appendChild(line);
  });
}

requestAnimationFrame(() => splitLines(document.querySelector(".site-header p")));
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(
  45,
  spotlight.clientWidth / spotlight.clientHeight,
  0.1,
  100,
);
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });

renderer.setSize(spotlight.clientWidth, spotlight.clientHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setClearColor(0x000000, 0);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.65;
spotlight.appendChild(renderer.domElement);

const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment()).texture;
pmrem.dispose();

const config = { radius: 0.15, softness: 0.35, lerp: 0.05 };
const shaders = [];
const uHit = new THREE.Vector3(0, 100, 0);
const target = new THREE.Vector3(0, 100, 0);
const mouse = new THREE.Vector2();
const raycaster = new THREE.Raycaster();
const plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
const planeHit = new THREE.Vector3();
let uActive = 0;
let active = false;
let model;
let targetRotX = 0;
let targetRotY = 0;

const dracoLoader = new DRACOLoader();
dracoLoader.setDecoderPath("/draco/");
const gltfLoader = new GLTFLoader();
gltfLoader.setDRACOLoader(dracoLoader);

gltfLoader.load("/model.glb", (gltf) => {
  model = gltf.scene;
  const box = new THREE.Box3().setFromObject(model);
  const size = box.getSize(new THREE.Vector3());
  model.position.sub(box.getCenter(new THREE.Vector3()));

  const isMobile = window.innerWidth <= 640;

  if (isMobile) {
    model.position.y -= size.y * 0.24;
  }

  const dist =
    Math.max(size.x, size.y, size.z) /
    (2 * Math.tan((camera.fov * Math.PI) / 180 / 2));
  camera.position.set(0, 0, dist * (isMobile ? 2.25 : 1.75));
  camera.lookAt(0, 0, 0);

  model.traverse((node) => {
    if (!node.isMesh) return;
    node.material.roughness = 0.95;
    node.material.onBeforeCompile = (shader) => {
      shader.uniforms.uHitPoint = { value: uHit };
      shader.uniforms.uActive = { value: 0 };
      shader.uniforms.uRadius = { value: config.radius };
      shader.uniforms.uSoftness = { value: config.softness };
      shader.uniforms.uGradMin = { value: -size.y / 2 };
      shader.uniforms.uGradMax = { value: size.y / 2 };

      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", `#include <common>\n${vertexPars}`)
        .replace(
          "#include <worldpos_vertex>",
          `#include <worldpos_vertex>\n${vertexMain}`,
        );

      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", `#include <common>\n${fragmentPars}`)
        .replace(
          "#include <roughnessmap_fragment>",
          `#include <roughnessmap_fragment>\n${fragmentMain}`,
        );

      shaders.push(shader);
    };
    node.material.needsUpdate = true;
  });

  scene.add(model);

  modelLoaded = true;
  maybeHideLoader();
});

function handleMove(x, y) {
  const r = spotlight.getBoundingClientRect();
  mouse.x = ((x - r.left) / r.width) * 2 - 1;
  mouse.y = -((y - r.top) / r.height) * 2 + 1;
  targetRotY = mouse.x * 0.3;
  targetRotX = mouse.y * 0.2;
  active = true;
}

spotlight.addEventListener("mousemove", (e) => {
  handleMove(e.clientX, e.clientY);
});

spotlight.addEventListener("mouseleave", () => {
  active = false;
});

spotlight.addEventListener(
  "touchstart",
  (e) => {
    if (e.touches.length > 0) handleMove(e.touches[0].clientX, e.touches[0].clientY);
  },
  { passive: true },
);

spotlight.addEventListener(
  "touchmove",
  (e) => {
    if (e.touches.length > 0) handleMove(e.touches[0].clientX, e.touches[0].clientY);
    e.preventDefault();
  },
  { passive: false },
);

spotlight.addEventListener("touchend", () => {
  active = false;
});

spotlight.addEventListener("touchcancel", () => {
  active = false;
});

function animate() {
  requestAnimationFrame(animate);

  raycaster.setFromCamera(mouse, camera);
  raycaster.ray.intersectPlane(plane, planeHit);
  target.copy(planeHit);

  uHit.lerp(target, config.lerp);
  uActive += ((active ? 1 : 0) - uActive) * config.lerp;

  if (model) {
    model.rotation.y += (targetRotY - model.rotation.y) * 0.05;
    model.rotation.x += (targetRotX - model.rotation.x) * 0.05;
  }

  for (const s of shaders) {
    s.uniforms.uHitPoint.value.copy(uHit);
    s.uniforms.uActive.value = uActive;
  }

  renderer.render(scene, camera);
}

requestAnimationFrame(tickPreloader);
animate();

window.addEventListener("resize", () => {
  camera.aspect = spotlight.clientWidth / spotlight.clientHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(spotlight.clientWidth, spotlight.clientHeight);
});
