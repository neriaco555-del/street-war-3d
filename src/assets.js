import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';

// Photoscanned CC0 PBR textures (Poly Haven). Loaded once before the world is
// built; if anything fails the procedural textures in world.js take over.
export const assets = { textures: {}, images: {}, models: {}, ready: false };

const DIR = './assets/tex/';
const loader = new THREE.TextureLoader();

function tex(url, srgb) {
  return new Promise((resolve, reject) => {
    loader.load(url, (t) => {
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      t.anisotropy = 8;
      resolve(t);
    }, undefined, reject);
  });
}

function img(url) {
  return new Promise((resolve, reject) => {
    const i = new Image();
    i.onload = () => resolve(i);
    i.onerror = reject;
    i.src = url;
  });
}

async function set(name, tint) {
  const base = DIR + name;
  const [map, normalMap, roughnessMap, image] = await Promise.all([
    tex(`${base}_diff.jpg`, true),
    tex(`${base}_nor_gl.jpg`, false),
    tex(`${base}_rough.jpg`, false),
    img(`${base}_diff.jpg`),
  ]);
  assets.textures[name] = { map, normalMap, roughnessMap };
  assets.images[name] = image;
}

async function loadModels() {
  try {
    const loader = new GLTFLoader();
    const draco = new DRACOLoader();
    draco.setDecoderPath('./vendor/addons/libs/draco/gltf/');
    loader.setDRACOLoader(draco);
    const gltf = await loader.loadAsync('./assets/models/ferrari.glb');
    const scene = gltf.scene;
    // the model faces -Z; our cars face +Z
    scene.rotation.y = Math.PI;
    scene.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
        if (o.material) o.material.envMapIntensity = 1.2;
      }
    });
    assets.models.ferrari = scene;
  } catch (e) {
    console.warn('Ferrari model failed to load, falling back to the procedural sports car.', e);
  }

  // Downloaded Sketchfab models (CC-BY). Each one is optional: a failure just leaves
  // the procedural builder in charge.
  const plain = new GLTFLoader();
  const jobs = [
    ['carPack', './assets/models/car_pack.glb'],
    ['copCar', './assets/models/cop_cruiser.glb'],
    ['cityTrees', './assets/models/city_trees.glb'],
    ['buildingsA', './assets/models/buildings_a.glb'],
    ['buildingsB', './assets/models/buildings_b.glb'],
    ['buildingsC', './assets/models/buildings_c.glb'],
    ['parkBench', './assets/models/park_bench.glb'],
  ];
  await Promise.allSettled(jobs.map(async ([key, url]) => {
    try {
      const gltf = await plain.loadAsync(url);
      gltf.scene.traverse((o) => {
        if (o.isMesh) {
          o.castShadow = true;
          o.receiveShadow = true;
        }
      });
      assets.models[key] = gltf.scene;
    } catch (e) {
      console.warn(`${key} model failed to load`, e);
    }
  }));
}

export async function preloadTextures() {
  const jobs = [
    set('asphalt_04'),
    set('brushed_concrete_03'),
    set('rectangular_facade_tiles_02'),
    set('brick_4'),
  ];
  const results = await Promise.allSettled(jobs);
  await loadModels();
  assets.ready = results.every((r) => r.status === 'fulfilled');
  if (!assets.ready) console.warn('Some PBR textures failed to load, using procedural fallbacks.');
  return assets;
}
