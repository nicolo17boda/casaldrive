import { regionalVisibility } from '../world/regionalVisibility';
import { createPedestrians, pedestrianPaths } from './pedestrians';
import { createWalkers } from '../world/walkers';
import type { MovingBody } from './collision';
import { trafficRoutes } from '../world/trafficRoutes';
import { createTraffic } from './traffic';
import { parkedPlan } from '../world/parkedPlan';
import { createParkedCars, createMovingCars } from '../world/parkedCars';
import { views, type Landmark } from '../world/landmarks';
import { treePlan } from '../world/treePlan';
import { createTrees } from '../world/trees';
import { streetPlan } from '../world/streetPlan';
import { daylight } from './daylight';
import { createStreetFurniture } from '../world/streetFurniture';
import { SpotLight } from '@babylonjs/core/Lights/spotLight';
import { Scene } from '@babylonjs/core/scene';
import type { AbstractEngine } from '@babylonjs/core/Engines/abstractEngine';
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import { ArcRotateCamera } from '@babylonjs/core/Cameras/arcRotateCamera';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight';
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';
import { CascadedShadowGenerator } from '@babylonjs/core/Lights/Shadows/cascadedShadowGenerator';
import { ShadowGenerator } from '@babylonjs/core/Lights/Shadows/shadowGenerator';
import '@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent';
import { ImageProcessingConfiguration } from '@babylonjs/core/Materials/imageProcessingConfiguration';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color';
import { createMercedesA45 } from './mercedesA45';
import { createCityWorld } from '../world/babylonWorld';
import { MotionInterpolator, FIXED_STEP } from './interpolation';
import { stepVehicle, steeringAngle, type VehicleState } from './physics';
import { A45S } from './vehicleSpecs';
import { controls } from './input';
import { cameraTravelFraction } from './cameraCollision';
import type { City } from '../geo/types';
import { terrainHeight } from '../geo/terrain';
import { drivingPose } from '../geo/roadElevation';

export interface GameProps {
  dayNightEnabled?: boolean;
  landmark?: Landmark;
  city: City;
  vehicle: VehicleState;
  paused: boolean;
  cameraMode: number;
  cameraDistance: number;
  engineVolume: number;
}

export function createGameScene(engine: AbstractEngine, initial: GameProps, canvas?: HTMLCanvasElement) {
  const stages = buildGameScene(engine, initial, canvas);
  let step = stages.next();
  while (!step.done) step = stages.next();
  return step.value;
}

/** The browser yields for paint between CPU-heavy stages. Benchmarks and
 * headless tests consume the same builder synchronously. */
export function* buildGameScene(engine: AbstractEngine, initial: GameProps, canvas?: HTMLCanvasElement) {
  yield 'city' as const;
  const scene = new Scene(engine);
  // OSM geometry and vehicle headings use X east, Y up, Z south.
  scene.useRightHandedSystem = true;
  // Input operates on the canvas, never on individual city meshes.
  scene.skipPointerMovePicking = true;
  scene.skipPointerDownPicking = true;
  scene.skipPointerUpPicking = true;
  scene.clearColor = Color4.FromHexString('#c8dae9ff');
  scene.fogMode = Scene.FOGMODE_LINEAR;
  scene.fogColor = Color3.FromHexString('#c8dae9');
  scene.imageProcessingConfiguration.toneMappingEnabled = true;
  scene.imageProcessingConfiguration.toneMappingType = ImageProcessingConfiguration.TONEMAPPING_ACES;
  scene.imageProcessingConfiguration.exposure = 1.05;
  scene.imageProcessingConfiguration.contrast = 1.12;
  const ambient = new HemisphericLight('sky', Vector3.Up(), scene);
  ambient.intensity = 0.65;
  ambient.diffuse = Color3.FromHexString('#d8e8ff');
  ambient.groundColor = Color3.FromHexString('#777568');
  const sun = new DirectionalLight('sun', new Vector3(-80, -110, -60).normalize(), scene);
  sun.diffuse = Color3.FromHexString('#fff0d6');
  sun.intensity = 1.8;
  const landmarks=createCityWorld(scene, initial.city);
  yield 'streets' as const;
  const layout=streetPlan(initial.city);
  const street = createStreetFurniture(scene, initial.city, layout);
  const trees=treePlan(initial.city,layout);
  createTrees(scene,trees);
  const parked=parkedPlan(initial.city,layout,trees);
  createParkedCars(scene,parked);
  // Only driving and camera collision queries need the additional footprints.
  const collisionCity=parked.length?{...initial.city,
    buildings:[...initial.city.buildings,...parked.map(c=>c.obstacle)]}:initial.city;
  const traffic=createTraffic(collisionCity,trafficRoutes(collisionCity,layout),initial.vehicle);
  const drawTraffic=createMovingCars(scene,traffic.cars);
  const crowd=createPedestrians(pedestrianPaths(initial.city,layout,trees));
  const walkers=crowd.walkers.length?createWalkers(scene,initial.city):undefined;
  const obstacles:MovingBody[]=[...traffic.cars];
  let walkTime=0;
  const headlights=new SpotLight('headlights',Vector3.Zero(),new Vector3(0,-0.08,-1),0.9,2,scene);
  headlights.diffuse=Color3.FromHexString('#f0f3ff');headlights.range=65;headlights.intensity=0;
  for(const surface of scene.materials) {
    if('maxSimultaneousLights' in surface) surface.maxSimultaneousLights=6;
  }

  yield 'vehicle' as const;
  const { car, brake, wheels } = createMercedesA45(scene);

  const chase = new FreeCamera('driving-camera', new Vector3(0, 6, 12), scene);
  const [left, top, right, bottom] = initial.city.bounds;
  const extent = Math.max(right - left, bottom - top);
  const center = new Vector3((left + right) / 2, terrainHeight(initial.city, (left + right) / 2, (top + bottom) / 2), (top + bottom) / 2);
  const overview = new ArcRotateCamera('city-overview', 1, 0.7, extent, center, scene);
  overview.lowerRadiusLimit = 40;
  overview.upperRadiusLimit = extent * 3;
  overview.lowerBetaLimit = 0.05;
  overview.upperBetaLimit = Math.PI / 2.4;
  overview.wheelDeltaPercentage = 0.01;
  overview.panningSensibility = 15;
  overview.inertia = 0.85;
  // Arrow keys belong to the car, not the overview camera.
  overview.inputs.removeByType('ArcRotateCameraKeyboardMoveInput');
  for (const camera of [chase, overview]) {
    camera.fov = 58 * Math.PI / 180;
    camera.minZ = 0.2;
    camera.maxZ = 6000;
  }
  // A city-wide view needs more depth precision than the close driving camera:
  // keep asphalt (6 cm above terrain) from flickering against the ground.
  overview.minZ = 5;
  overview.maxZ = Math.max(6000, extent * 5);
  // Two local cascades instead of shadow maps covering the entire city.
  // Unsupported renderers retain the same materials and lighting without CSM.
  scene.activeCamera = chase;
  if (CascadedShadowGenerator.IsSupported) {
    const shadows = new CascadedShadowGenerator(1024, sun);
    shadows.numCascades = 2;
    shadows.shadowMaxZ = 180;
    shadows.stabilizeCascades = true;
    shadows.usePercentageCloserFiltering = true;
    shadows.filteringQuality = ShadowGenerator.QUALITY_MEDIUM;
    shadows.bias = 0.001;
    shadows.normalBias = 0.08;
    for (const mesh of scene.meshes) {
      if (mesh===walkers?.mesh || mesh.name.startsWith('buildings-') || mesh.name.startsWith('traffic-') || mesh.name.startsWith('parked-') || mesh.name.startsWith('trees-') || mesh.isDescendantOf(car)) {
        shadows.addShadowCaster(mesh, false);
        mesh.receiveShadows = true;
      }
    }
  }
  const visible=initial.city.places?regionalVisibility(scene):undefined;
  const tower=scene.getMeshByName('buildings-tower-clock');
  let previousView:Landmark|undefined;
  let previousMode = -1;
  let attached = false;
  let initialized = false;
  Object.assign(initial.vehicle, drivingPose(initial.city, initial.vehicle.x, initial.vehicle.z, initial.vehicle.yaw, initial.vehicle.y));
  const motion = new MotionInterpolator(initial.vehicle);
  const desired = new Vector3();
  const target = new Vector3();
  const smoothTarget = new Vector3();
  const anchor = new Vector3();
  let materialsFrozen = false;
  const thawMaterials = () => {
    for (const surface of scene.materials) surface.unfreeze();
    materialsFrozen = false;
  };
  scene.onAfterRenderObservable.add(() => {
    // Startup already waits for shaders. Freezing after submission still
    // permits first-time compilation of newly visible submeshes and avoids
    // polling readiness of the entire city during driving.
    if (!materialsFrozen) {
      // Stop lights change every frame and must keep their material mutable.
      for (const surface of scene.materials) if (surface !== brake && !landmarks.some(m=>m===surface) && !street.mutable.some(m=>m===surface)) surface.freeze();
      materialsFrozen = true;
    }
  });
  let lastSunUpdate = -Infinity;
  let previousDayNight: boolean | undefined;
  let night = 0;
  function update(props: GameProps, delta: number) {
    const { vehicle, city, paused, cameraMode, cameraDistance } = props;
    const focus=cameraMode===3 ? props.landmark : undefined;
    if (cameraMode !== previousMode || focus!==previousView) {
      thawMaterials();
      scene.activeCamera = cameraMode === 3 ? overview : chase;
      scene.shadowsEnabled = cameraMode !== 3;
      scene.fogStart = cameraMode === 3 ? 1800 : 300;
      scene.fogEnd = cameraMode === 3 ? Math.max(5000, extent * 4) : 1250;
      if (cameraMode === 3) {
        overview.inertialAlphaOffset=overview.inertialBetaOffset=overview.inertialRadiusOffset=0;
        overview.inertialPanningX=overview.inertialPanningY=0;
        overview.upperBetaLimit=focus==='roma'?Math.PI/2-0.02:Math.PI/2.4;
        overview.lowerRadiusLimit=focus?9:40;
        overview.minZ=focus?0.35:5;
      }
      if (focus==='tower' && tower) {
        const dial=tower.getBoundingInfo().boundingBox.centerWorld;
        overview.setTarget(dial.clone());
        overview.setPosition(dial.add(new Vector3(-19,12,-27)));
      } else if (focus && focus!=='tower') {
        const [x,y,z,dx,dy,dz]=views[focus];
        const target=new Vector3(x,terrainHeight(city,x,z)+y,z);
        overview.setTarget(target);
        overview.setPosition(target.add(new Vector3(dx,dy,dz)));
      } else if (cameraMode === 3) {
        const distance = extent * Math.max(1, engine.getRenderHeight() / engine.getRenderWidth());
        overview.setTarget(center.clone());
        overview.setPosition(center.add(new Vector3(distance * 0.35, distance * 0.95, distance * 0.7)));
      }
      initialized = false;
      previousMode = cameraMode;
      previousView=focus;
    }
    const interactive = cameraMode === 3 && !paused;
    if (canvas && interactive !== attached) {
      if (interactive) overview.attachControl(canvas, false);
      else {
        overview.detachControl();
        overview.inertialAlphaOffset = overview.inertialBetaOffset = overview.inertialRadiusOffset = 0;
        overview.inertialPanningX = overview.inertialPanningY = 0;
      }
      attached = interactive;
    }
    const now = new Date();
    const pose = motion.advance(vehicle, delta, paused || cameraMode === 3, () => {
      walkTime+=FIXED_STEP;
      if(walkTime>=1/30) {
        crowd.step(walkTime,now.getTime()/1000,vehicle,traffic.cars);
        walkTime=0;
        obstacles.length=traffic.cars.length;
        obstacles.push(...crowd.near);
      }
      traffic.step(FIXED_STEP,now.getTime()/1000,vehicle,crowd.gates,crowd.near);
      stepVehicle(vehicle, controls, FIXED_STEP, collisionCity,obstacles);
    });
    const dayNightEnabled = props.dayNightEnabled ?? true;
    if(dayNightEnabled !== previousDayNight || Math.abs(now.getTime()-lastSunUpdate)>=1000) {
      if(dayNightEnabled !== previousDayNight) thawMaterials();
      previousDayNight = dayNightEnabled;
      lastSunUpdate=now.getTime();
      const light=dayNightEnabled ? daylight(now,city.origin[1],city.origin[0])
        : { direction: [-0.45,-0.82,-0.35] as [number,number,number], altitude:55, sun:1, day:1, night:0 };
      night=light.night;
      for(const m of landmarks) {
        const glow=night*(m.name==='shop-glass'?0.94:m.name==='tower-stone'?0.55:0.31);
        m.emissiveColor.set(glow,glow*0.76,glow*0.47);
      }
      sun.direction.set(...light.direction);
      sun.intensity=1.8*light.sun;
      sun.diffuse=Color3.Lerp(Color3.FromHexString('#ffad69'),Color3.FromHexString('#fff0d6'),Math.max(0,Math.min(1,light.altitude/25)));
      ambient.intensity=0.20+0.45*light.day;
      const sky=Color3.Lerp(Color3.FromHexString('#080f20'),Color3.FromHexString('#c8dae9'),light.day);
      scene.clearColor=new Color4(sky.r,sky.g,sky.b,1);scene.fogColor=sky;
    }
    scene.shadowsEnabled=cameraMode!==3 && night<0.99;
    walkers?.draw(crowd.near,pose.x,pose.z,cameraMode===3);
    traffic.align();
    drawTraffic(night,now.getTime()/1000);
    visible?.(pose.x,pose.z,cameraMode===3);
    const streetFocus=cameraMode===3 && overview.radius<800?overview.target:new Vector3(pose.x,pose.y,pose.z);
    street.update(now,night,streetFocus);
    headlights.position.set(pose.x-Math.sin(pose.yaw)*1.8,pose.y+0.75,pose.z-Math.cos(pose.yaw)*1.8);
    headlights.direction.set(-Math.sin(pose.yaw),-0.10,-Math.cos(pose.yaw));
    headlights.intensity=cameraMode===3?0:night*4;
    car.position.set(pose.x, pose.y, pose.z);
    car.rotation.set(pose.pitch, pose.yaw, pose.roll);
    for (const { pivot, tire, front } of wheels) {
      if (front) pivot.rotation.y = steeringAngle(vehicle.steering, vehicle.speed);
      if (!paused && cameraMode !== 3) tire.rotation.x -= vehicle.speed * Math.min(delta, 0.1) / A45S.wheelRadius;
    }
    const braking = (controls.brake && vehicle.speed > 0.3)
      || (controls.throttle && vehicle.speed < -0.3) || controls.handbrake;
    brake.emissiveColor.set(braking ? 1 : 0.12, braking ? 0.08 : 0.01, 0.01);
    if (cameraMode === 3) return;
    const distance = cameraMode === 1 ? 5 : cameraMode === 2 ? 22 : cameraDistance;
    const sin = Math.sin(pose.yaw), cos = Math.cos(pose.yaw);
    desired.set(pose.x + sin * distance, pose.y + (cameraMode === 2 ? 28 : cameraMode === 1 ? 3.6 : 5.5),
      pose.z + cos * distance);
    target.set(pose.x - sin * 5, pose.y + 1.2, pose.z - cos * 5);
    const damping = 1 - Math.exp(-5 * Math.min(delta, 0.1));
    if (!initialized || Vector3.Distance(chase.position, desired) > 90) {
      chase.position.copyFrom(desired);
      smoothTarget.copyFrom(target);
      initialized = true;
    } else {
      Vector3.LerpToRef(chase.position, desired, damping, chase.position);
      Vector3.LerpToRef(smoothTarget, target, damping, smoothTarget);
    }
    anchor.set(pose.x, pose.y + 1.8, pose.z);
    const travel = cameraTravelFraction(anchor, chase.position, collisionCity);
    Vector3.LerpToRef(anchor, chase.position, travel, chase.position);
    chase.setTarget(smoothTarget);
  }
  update(initial, 0);
  return { scene, update, thawMaterials, dispose: () => scene.dispose() };
}
