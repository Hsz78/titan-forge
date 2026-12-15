import { StrictMode, useMemo } from 'react'
import { createRoot } from 'react-dom/client'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { RigidPartBuilder } from '../utils/meshBuilder'
import { addDragonHeadShoulder } from '../utils/dragonReliefGeometry'

/** 零件隔离预览：?part=dragon&view=iso|side|front|top|back 用于快速核对单件造型 */

const PALETTE: Record<number, string> = {
  0: '#215345',
  1: '#2e564a',
  2: '#262e31',
  3: '#c2d6cd',
  4: '#d0a75f',
  5: '#a32934',
  6: '#b07542',
  7: '#121a1b',
  8: '#ffd98a',
  9: '#ff3b30',
  10: '#ffe3a8',
  11: '#7a0c0c',
  12: '#cc1111',
  13: '#ff2222',
  14: '#182620',
  15: '#d8e2eb',
}

const VIEWS: Record<string, [number, number, number]> = {
  iso: [1.0, 0.7, 1.05],
  side: [0, 0.05, 1],
  front: [-1, 0.12, 0.1],
  top: [0, 1, 0.05],
  back: [1, 0.3, -0.15],
  hero: [-0.55, 0.35, 0.9],
}

function CameraRig({ pos, target }: { pos: THREE.Vector3; target: THREE.Vector3 }) {
  const { camera } = useThree()
  useFrame(() => {
    camera.position.copy(pos)
    camera.lookAt(target)
    camera.updateMatrixWorld()
  })
  return null
}

function Part() {
  const params = new URLSearchParams(location.search)
  const view = params.get('view') ?? 'iso'

  const { groups, center, radius } = useMemo(() => {
    const b = new RigidPartBuilder()
    addDragonHeadShoulder(b)
    const geo = b.build()
    const arr: { geo: THREE.BufferGeometry; color: string; emissive: number }[] = []
    for (const g of geo.groups) {
      const sub = new THREE.BufferGeometry()
      sub.setAttribute(
        'position',
        new THREE.BufferAttribute(
          (geo.getAttribute('position').array as Float32Array).slice(
            g.start * 3,
            (g.start + g.count) * 3,
          ),
          3,
        ),
      )
      sub.computeVertexNormals()
      sub.computeBoundingSphere()
      const mi = g.materialIndex ?? 0
      arr.push({
        geo: sub,
        color: PALETTE[mi] ?? '#888',
        emissive: mi >= 8 ? 0.8 : 0,
      })
    }
    geo.computeBoundingBox()
    const bb = geo.boundingBox!
    return {
      groups: arr,
      center: bb.getCenter(new THREE.Vector3()),
      radius: bb.getSize(new THREE.Vector3()).length() / 2,
    }
  }, [])

  const dir = new THREE.Vector3(...(VIEWS[view] ?? VIEWS.iso)).normalize()
  const camPos = center.clone().add(dir.multiplyScalar(radius * 2.2))

  return (
    <>
      <color attach="background" args={['#1b2123']} />
      <ambientLight intensity={1.2} />
      <directionalLight position={[14, 18, 16]} intensity={3.4} />
      <directionalLight position={[-12, 9, -10]} intensity={1.5} color="#a8cfc4" />
      <directionalLight position={[0, -12, 2]} intensity={0.8} color="#4a6b62" />
      <group>
        {groups.map((g, i) => (
          <mesh key={i} geometry={g.geo}>
            <meshStandardMaterial
              color={g.color}
              metalness={0.45}
              roughness={0.42}
              emissive={g.color}
              emissiveIntensity={g.emissive}
            />
          </mesh>
        ))}
      </group>
      <axesHelper args={[radius * 0.7]} />
      <CameraRig pos={camPos} target={center} />
    </>
  )
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Canvas
      dpr={1}
      camera={{ fov: 32, position: [0, 0, 20] }}
      gl={{ antialias: true, toneMappingExposure: 1.2 }}
    >
      <Part />
    </Canvas>
  </StrictMode>,
)

