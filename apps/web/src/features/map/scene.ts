import * as THREE from 'three'
import { MapControls } from 'three/addons/controls/MapControls.js'
import type { Building } from './paint'
import { paintGround, scatterTrees } from './paint'
import type { World } from './world'

// relief reads flat at true scale over 3.75 km
const LIFT = 1.7
const CELL = 8
const SLAB = 70
const FLAT_TILT = 0.0001
const STAND_TILT = 0.84
const MIN_DISTANCE = 160
const MAX_DISTANCE = 9_500
const GRID_STEP = 250
const GRID_LINE = '#46515d'
const HEAT_WALLS = '#6d7276'

type HeatColors = [low: string, mid: string, high: string]
type SceneLayer = 'buildings' | 'trees' | 'contours'

export interface Projected {
  x: number
  y: number
  visible: boolean
}

export interface Scene {
  // world metres to pixels in the view
  project: (x: number, z: number, above?: number) => Projected
  // pixels to world metres, close enough on ground this flat
  pick: (px: number, py: number) => { x: number; z: number } | null
  distance: () => number
  flyTo: (x: number, z: number, distance: number) => void
  overview: () => void
  zoom: (factor: number) => void
  tilt: (on: boolean) => void
  setLayer: (layer: SceneLayer, on: boolean) => void
  // a square of values from 0 to 255 around the middle of the world, `metres`
  // wide, and the colours they run through
  setHeat: (
    picture: Uint8Array<ArrayBuffer>,
    metres: number,
    colors: HeatColors
  ) => void
  // Darkens the world for the heat, or brings it back with nothing given. The
  // strength is how much of the heat shows, 0 to 1.
  showHeat: (strength: number | null) => void
  dispose: () => void
}

interface Pose {
  target: THREE.Vector3
  distance: number
  tilt: number
  turn: number
}

interface Flight {
  from: Pose
  goal: Pose
  start: number
  duration: number
}

const terrainGeometry = (world: World): THREE.BufferGeometry => {
  const { limit, water } = world
  const cols = Math.round((limit * 2) / CELL) + 1
  const size = (limit * 2) / (cols - 1)
  const positions = new Float32Array(cols * cols * 3)
  const uvs = new Float32Array(cols * cols * 2)
  const index = new Uint32Array((cols - 1) ** 2 * 6)
  let n = 0
  for (let iz = 0; iz < cols; iz++) {
    for (let ix = 0; ix < cols; ix++) {
      const i = iz * cols + ix
      const x = -limit + ix * size
      const z = limit - iz * size
      positions.set(
        [x, Math.max(water, world.heightAt(x, z)) * LIFT, -z],
        i * 3
      )
      uvs.set([ix / (cols - 1), 1 - iz / (cols - 1)], i * 2)
      if (ix < cols - 1 && iz < cols - 1) {
        index.set([i, i + cols, i + 1, i + 1, i + cols, i + cols + 1], n)
        n += 6
      }
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2))
  geometry.setIndex(new THREE.BufferAttribute(index, 1))
  return geometry
}

// the cut sides of the land, so the map reads as a model on a table
const sidesGeometry = (world: World): THREE.BufferGeometry => {
  const { limit, water } = world
  const steps = 300
  const corners = [
    [-1, 1],
    [1, 1],
    [1, -1],
    [-1, -1],
    [-1, 1],
  ] as const
  const positions: number[] = []
  const colors: number[] = []
  const index: number[] = []
  for (let i = 0; i <= steps * 4; i++) {
    const side = Math.min(3, Math.floor(i / steps))
    const t = i / steps - side
    const [fromX, fromZ] = corners[side]!
    const [toX, toZ] = corners[side + 1]!
    const x = (fromX * (1 - t) + toX * t) * limit
    const z = (fromZ * (1 - t) + toZ * t) * limit
    const top = Math.max(water, world.heightAt(x, z)) * LIFT
    positions.push(x, top, -z, x, -SLAB, -z)
    colors.push(0.072, 0.08, 0.085, 0.012, 0.015, 0.019)
    const a = i * 2
    if (i) index.push(a - 2, a - 1, a, a, a - 1, a + 1)
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute(
    'position',
    new THREE.Float32BufferAttribute(positions, 3)
  )
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  geometry.setIndex(index)
  return geometry
}

const terrain = (
  world: World,
  uniforms: Record<string, THREE.IUniform>
): THREE.Mesh => {
  return new THREE.Mesh(
    terrainGeometry(world),
    new THREE.ShaderMaterial({
      uniforms,
      vertexShader: `
        uniform float heatMetres;
        varying vec2 vUv;
        varying vec2 vHeat;
        varying float vHeight;
        void main() {
          vUv = uv;
          // the heat covers its own square, not the land
          vHeat = vec2(position.x, -position.z) / heatMetres + 0.5;
          vHeight = position.y / ${LIFT.toFixed(2)};
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `
        uniform sampler2D ground, heat;
        uniform float contours, slate, glow;
        uniform vec3 low, mid, high;
        varying vec2 vUv;
        varying vec2 vHeat;
        varying float vHeight;
        float line(float gap) {
          float at = vHeight / gap;
          float width = fwidth(at);
          float edge = abs(fract(at - 0.5) - 0.5) / max(width, 1e-5);
          return (1.0 - smoothstep(0.4, 1.3, edge)) * (1.0 - smoothstep(0.18, 0.5, width));
        }
        void main() {
          vec3 color = texture2D(ground, vUv).rgb;
          float land = step(${(world.water + 0.15).toFixed(2)}, vHeight);
          color *= 1.0 - contours * land * (line(10.0) * 0.16 + line(50.0) * 0.2);
          float light = dot(color, vec3(0.3, 0.59, 0.11));
          color = mix(color, pow(light, 0.8) * vec3(0.12, 0.135, 0.15), slate);
          float t = texture2D(heat, vHeat).r;
          vec3 ramp = t < 0.5 ? mix(low, mid, t * 2.0) : mix(mid, high, t * 2.0 - 1.0);
          color = mix(color, ramp, smoothstep(0.03, 0.4, t) * 0.76 * glow);
          gl_FragColor = vec4(color, 1.0);
          #include <colorspace_fragment>
        }`,
    })
  )
}

const gridLines = (limit: number): THREE.LineSegments => {
  const points: number[] = []
  const last = Math.floor(limit / GRID_STEP) * GRID_STEP
  for (let at = -last; at <= last; at += GRID_STEP) {
    points.push(at, 1, -limit, at, 1, limit, -limit, 1, at, limit, 1, at)
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3))
  return new THREE.LineSegments(
    geometry,
    new THREE.LineBasicMaterial({ color: GRID_LINE })
  )
}

// a unit box, or the same box with a pitched roof along its longer side. The
// faces that look sideways are darker, so a light tint reads as snow on top.
const buildingGeometry = (pitched: boolean): THREE.BufferGeometry => {
  let geometry: THREE.BufferGeometry
  if (pitched) {
    const shape = new THREE.Shape()
    shape.moveTo(-0.5, 0)
    shape.lineTo(0.5, 0)
    shape.lineTo(0.5, 0.6)
    shape.lineTo(0, 1)
    shape.lineTo(-0.5, 0.6)
    geometry = new THREE.ExtrudeGeometry(shape, {
      depth: 1,
      bevelEnabled: false,
    }).translate(0, 0, -0.5)
  } else geometry = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0)
  const normals = geometry.getAttribute('normal')
  const colors = new Float32Array(normals.count * 3)
  for (let i = 0; i < normals.count; i++) {
    colors.set(normals.getY(i) > 0.3 ? [1, 1, 1] : [0.6, 0.54, 0.46], i * 3)
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  return geometry
}

const buildingMeshes = (
  world: World,
  walls: THREE.MeshLambertMaterial
): THREE.Group => {
  const group = new THREE.Group()
  const place = new THREE.Object3D()
  const roof = new THREE.Color()
  const all = world.plots.flatMap((plot) => {
    return plot.buildings as Building[]
  })
  for (const pitched of [false, true]) {
    const list = all.filter((building) => {
      return (building[7] === 1) === pitched
    })
    const mesh = new THREE.InstancedMesh(
      buildingGeometry(pitched),
      walls,
      list.length
    )
    list.forEach(([x, z, y, rotation, w, h, d], i) => {
      const alongX = pitched && w > d
      const snowy = world.groundAt(x, z)[3] > 0.5
      mesh.setColorAt(i, roof.set(snowy ? '#dfe4e8' : '#b4a993'))
      place.position.set(x, (y - 0.8) * LIFT, -z)
      place.rotation.y =
        (-rotation * Math.PI) / 180 + (alongX ? Math.PI / 2 : 0)
      place.scale.set(alongX ? d : w, (h + 0.8) * LIFT, alongX ? w : d)
      place.updateMatrix()
      mesh.setMatrixAt(i, place.matrix)
    })
    group.add(mesh)
  }
  return group
}

const treeMesh = (
  trees: ReturnType<typeof scatterTrees>
): THREE.InstancedMesh => {
  const mesh = new THREE.InstancedMesh(
    new THREE.ConeGeometry(2.7, 9, 5).translate(0, 4.5, 0),
    new THREE.MeshLambertMaterial({ color: '#ffffff' }),
    trees.length
  )
  const place = new THREE.Object3D()
  const tint = new THREE.Color()
  const frost = new THREE.Color('#c3cfd2')
  trees.forEach((tree, i) => {
    place.position.set(tree.x, tree.height * LIFT - 0.5, -tree.z)
    place.rotation.y = tree.tint * 6
    place.scale.setScalar(tree.size)
    place.updateMatrix()
    mesh.setMatrixAt(i, place.matrix)
    tint.setHSL(0.27 + tree.tint * 0.06, 0.2, 0.2 + tree.tint * 0.07)
    tint.lerp(frost, tree.snow * (0.25 + tree.tint * 0.4))
    mesh.setColorAt(i, tint)
  })
  return mesh
}

// Adds its own canvas to the box: a context that was given up stays lost for
// its canvas, so each scene needs a fresh one.
export const createScene = (
  world: World,
  box: HTMLElement,
  backdrop: string,
  onFrame: (now: number, moved: boolean) => void
): Scene => {
  const { limit } = world
  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    powerPreference: 'high-performance',
  })
  const canvas = renderer.domElement
  canvas.style.touchAction = 'none'
  box.prepend(canvas)
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio))
  renderer.setClearColor(backdrop)
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(32, 1, 10, 22_000)

  const trees = scatterTrees(world)
  const ground = new THREE.CanvasTexture(paintGround(world, trees))
  ground.colorSpace = THREE.SRGBColorSpace
  ground.anisotropy = renderer.capabilities.getMaxAnisotropy()
  const uniforms = {
    ground: { value: ground },
    contours: { value: world.grid ? 0 : 1 },
    heat: { value: null as THREE.DataTexture | null },
    heatMetres: { value: 1 },
    slate: { value: 0 },
    glow: { value: 0 },
    low: { value: new THREE.Color() },
    mid: { value: new THREE.Color() },
    high: { value: new THREE.Color() },
  }
  const walls = new THREE.MeshLambertMaterial({ vertexColors: true })
  const buildings = buildingMeshes(world, walls)
  const woods = treeMesh(trees)
  let treesOn = true
  let heatOn = false
  // thousands of small trees would speckle the heat
  const showTrees = (): void => {
    woods.visible = treesOn && !heatOn
  }
  const sun = new THREE.DirectionalLight('#fff0d8', 2.1)
  sun.position.set(-1, 1.5, -1)
  scene.add(
    terrain(world, uniforms),
    new THREE.Mesh(
      sidesGeometry(world),
      new THREE.MeshBasicMaterial({
        vertexColors: true,
        side: THREE.DoubleSide,
      })
    ),
    buildings,
    woods,
    sun,
    new THREE.HemisphereLight('#dfe6ea', '#3a3d3c', 1.7)
  )
  if (world.grid) scene.add(gridLines(limit))

  const controls = new MapControls(camera, canvas)
  controls.enableDamping = true
  controls.dampingFactor = 0.12
  controls.zoomToCursor = true
  controls.minDistance = MIN_DISTANCE
  controls.maxPolarAngle = FLAT_TILT
  controls.keyPanSpeed = 40
  controls.listenToKeyEvents(box)

  let dirty = true
  let flight: Flight | null = null
  let tilted = false
  let frame = 0
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')

  const pose = (): Pose => {
    return {
      target: controls.target.clone(),
      distance: camera.position.distanceTo(controls.target),
      tilt: controls.getPolarAngle(),
      turn: controls.getAzimuthalAngle(),
    }
  }
  const setPose = ({ target, distance, tilt, turn }: Pose): void => {
    controls.target.copy(target)
    const flat = Math.max(tilt, FLAT_TILT)
    camera.position.set(
      target.x + distance * Math.sin(flat) * Math.sin(turn),
      target.y + distance * Math.cos(flat),
      target.z + distance * Math.sin(flat) * Math.cos(turn)
    )
    camera.lookAt(target)
  }
  const fly = (to: Partial<Pose>, duration = 900): void => {
    const from = pose()
    controls.maxPolarAngle = STAND_TILT + 0.4
    flight = {
      from,
      goal: { ...(flight?.goal ?? from), ...to },
      start: performance.now(),
      duration: reduced.matches ? 1 : duration,
    }
    dirty = true
  }
  // distance at which the whole land fits the view
  const wholeDistance = (): number => {
    const tan = Math.tan((camera.fov * Math.PI) / 360)
    return tilted
      ? Math.max((limit * 1.02) / tan, (limit * 1.3) / (tan * camera.aspect))
      : (limit * 1.06) / Math.min(tan, tan * camera.aspect)
  }
  const overview = (): void => {
    // the near edge takes more room than the far one, so the middle sits a
    // little south
    fly({
      target: tilted
        ? new THREE.Vector3(limit * -0.06, 0, limit * 0.1)
        : new THREE.Vector3(),
      distance: wholeDistance(),
      tilt: tilted ? STAND_TILT : 0,
      turn: tilted ? 0.2 : 0,
    })
  }

  const resize = (): void => {
    const { clientWidth, clientHeight } = box
    if (!clientWidth || !clientHeight) return
    renderer.setSize(clientWidth, clientHeight)
    camera.aspect = clientWidth / clientHeight
    camera.updateProjectionMatrix()
    // a narrow phone has to stand further back to fit the land
    controls.maxDistance = Math.max(MAX_DISTANCE, wholeDistance() * 1.3)
    dirty = true
  }
  const observer = new ResizeObserver(resize)
  observer.observe(box)
  resize()
  setPose({
    target: new THREE.Vector3(),
    distance: wholeDistance(),
    tilt: 0,
    turn: 0,
  })
  controls.addEventListener('change', () => {
    dirty = true
  })
  canvas.addEventListener('pointerdown', () => {
    flight = null
    controls.maxPolarAngle = tilted ? STAND_TILT + 0.4 : FLAT_TILT
  })

  const advance = (now: number): void => {
    if (!flight) {
      controls.update()
      const { target } = controls
      target.x = Math.max(-limit, Math.min(limit, target.x))
      target.z = Math.max(-limit, Math.min(limit, target.z))
      return
    }
    const { from, goal, start, duration } = flight
    const t = Math.max(0, Math.min(1, (now - start) / duration))
    const k = 1 - (1 - t) ** 4
    setPose({
      target: from.target.clone().lerp(goal.target, k),
      distance: from.distance ** (1 - k) * goal.distance ** k,
      tilt: from.tilt + (goal.tilt - from.tilt) * k,
      turn: from.turn + (goal.turn - from.turn) * k,
    })
    dirty = true
    if (t < 1) return
    flight = null
    controls.maxPolarAngle = tilted ? STAND_TILT + 0.4 : FLAT_TILT
  }
  const tick = (now: number): void => {
    frame = requestAnimationFrame(tick)
    advance(now)
    const moved = dirty
    if (dirty) {
      dirty = false
      camera.updateMatrixWorld()
      renderer.render(scene, camera)
    }
    onFrame(now, moved)
  }
  frame = requestAnimationFrame(tick)

  const point = new THREE.Vector3()
  const ray = new THREE.Raycaster()
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)

  return {
    project: (x, z, above = 0) => {
      const height = Math.max(world.water, world.heightAt(x, z)) + above
      point.set(x, height * LIFT, -z).project(camera)
      return {
        x: ((point.x + 1) / 2) * canvas.clientWidth,
        y: ((1 - point.y) / 2) * canvas.clientHeight,
        visible: point.z < 1,
      }
    },
    pick: (px, py) => {
      ray.setFromCamera(
        new THREE.Vector2(
          (px / canvas.clientWidth) * 2 - 1,
          1 - (py / canvas.clientHeight) * 2
        ),
        camera
      )
      plane.constant = -world.water * LIFT
      for (let i = 0; i < 4; i++) {
        if (!ray.ray.intersectPlane(plane, point)) return null
        const height = world.heightAt(point.x, -point.z)
        plane.constant = -Math.max(world.water, height) * LIFT
      }
      if (Math.abs(point.x) > limit || Math.abs(point.z) > limit) return null
      return { x: point.x, z: -point.z }
    },
    distance: () => {
      return camera.position.distanceTo(controls.target)
    },
    flyTo: (x, z, distance) => {
      fly({
        target: new THREE.Vector3(x, world.heightAt(x, z) * LIFT, -z),
        distance: Math.min(distance, pose().distance),
      })
    },
    overview,
    zoom: (factor) => {
      const distance = pose().distance * factor
      fly(
        {
          distance: Math.max(
            MIN_DISTANCE,
            Math.min(controls.maxDistance, distance)
          ),
        },
        300
      )
    },
    tilt: (on) => {
      const whole = (flight?.goal ?? pose()).distance > wholeDistance() * 0.85
      tilted = on
      if (whole) overview()
      else fly({ tilt: on ? STAND_TILT : 0, turn: on ? 0.32 : 0 })
    },
    setLayer: (layer, on) => {
      if (layer === 'contours') uniforms.contours.value = on ? 1 : 0
      else if (layer === 'buildings') buildings.visible = on
      else {
        treesOn = on
        showTrees()
      }
      dirty = true
    },
    setHeat: (picture, metres, [low, mid, high]) => {
      const size = Math.sqrt(picture.length)
      const heat = new THREE.DataTexture(picture, size, size, THREE.RedFormat)
      heat.minFilter = THREE.LinearFilter
      heat.magFilter = THREE.LinearFilter
      heat.needsUpdate = true
      uniforms.heat.value?.dispose()
      uniforms.heat.value = heat
      uniforms.heatMetres.value = metres
      uniforms.low.value.set(low)
      uniforms.mid.value.set(mid)
      uniforms.high.value.set(high)
      dirty = true
    },
    showHeat: (strength) => {
      heatOn = strength !== null
      // the plain grid is dark enough
      uniforms.slate.value = heatOn && !world.grid ? 1 : 0
      uniforms.glow.value = strength ?? 0
      walls.color.set(heatOn ? HEAT_WALLS : '#ffffff')
      showTrees()
      dirty = true
    },
    dispose: () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
      controls.dispose()
      scene.traverse((item) => {
        if (item instanceof THREE.InstancedMesh) item.dispose()
        if (item instanceof THREE.Mesh || item instanceof THREE.LineSegments) {
          item.geometry.dispose()
          item.material.dispose()
        }
      })
      ground.dispose()
      uniforms.heat.value?.dispose()
      renderer.dispose()
      renderer.forceContextLoss()
      canvas.remove()
    },
  }
}
