import { createRoot } from 'react-dom/client'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { useMemo } from 'react'
import { MAT_SLOT } from '../utils/meshBuilder'
import {
  buildGuanYuWarBeard,
  buildGuanYuWarHelm,
} from '../utils/headGeometry'
import { JGR_PIVOTS } from '../utils/jaegerGeometries'

const COLORS: Record<number, string> = {
  [MAT_SLOT.ARMOR_MAIN]: '#183c32',
  [MAT_SLOT.ARMOR_SECONDARY]: '#202629',
  [MAT_SLOT.OILED_GUNMETAL]: '#2b3136',
  [MAT_SLOT.COLD_STEEL]: '#b9c9d2',
  [MAT_SLOT.ANTIQUE_BRONZE]: '#b18a42',
  [MAT_SLOT.JUJUBE_RED]: '#801f27',
  [MAT_SLOT.COPPER_COIL]: '#8f3a26',
  [MAT_SLOT.DARK_CAVITY]: '#0b1014',
  [MAT_SLOT.PLASMA_CORE]: '#ffd98a',
  [MAT_SLOT.VISOR_EMISSIVE]: '#ff5a24',
  [MAT_SLOT.BLADE_EMISSIVE]: '#ffd98a',
  [MAT_SLOT.DRAGON_MAW]: '#7a0c0c',
  [MAT_SLOT.DRAGON_MAW_GLOW]: '#cc1111',
  [MAT_SLOT.DRAGON_EYE]: '#ff2222',
  [MAT_SLOT.GUANDAO_BLADE]: '#182620',
  [MAT_SLOT.GUANDAO_EDGE]: '#d8e2eb',
}

const VIEWS: Record<string, { p: [number, number, number]; t: [number, number, number] }> = {
  front: { p: [0.02, 9.86, 4.7], t: [0, 9.82, 0.32] },
  face: { p: [0.02, 9.56, 2.9], t: [0, 9.53, 0.4] },
  crown: { p: [0.02, 10.32, 3.5], t: [0, 10.1, -0.12] },
  beard: { p: [0.05, 8.78, 4.3], t: [0, 8.78, 0.55] },
  q: { p: [3.1, 9.98, 4.2], t: [0, 9.82, 0.25] },
  side: { p: [4.9, 9.92, 0.9], t: [0, 9.86, 0.0] },
  back: { p: [2.8, 10.12, -4.2], t: [0, 9.86, 0.05] },
  top: { p: [0.02, 11.7, 2.7], t: [0, 9.96, -0.12] },
  bust: { p: [0.5, 9.5, 8.2], t: [0, 9.35, 0.38] },
}

function CameraRig({
  pos,
  target,
}: {
  pos: THREE.Vector3
  target: THREE.Vector3
}) {
  const { camera } = useThree()
  useFrame(() => {
    camera.position.copy(pos)
    camera.lookAt(target)
    camera.updateMatrixWorld()
  })
  return null
}

const VIEW = new URLSearchParams(location.search).get('view') ?? 'front'

function Head() {

  const { head, beard, plumes, materials } = useMemo(() => {
    const helm = buildGuanYuWarHelm()
    const beardBundle = buildGuanYuWarBeard()
    const mats = Object.keys(COLORS)
      .map(Number)
      .sort((a, b) => a - b)
      .map((slot) => {
        const emissiveSlot =
          slot === MAT_SLOT.VISOR_EMISSIVE ||
          slot === MAT_SLOT.PLASMA_CORE ||
          slot === MAT_SLOT.BLADE_EMISSIVE ||
          slot === MAT_SLOT.DRAGON_MAW_GLOW ||
          slot === MAT_SLOT.DRAGON_EYE
        return new THREE.MeshStandardMaterial({
          color: COLORS[slot],
          emissive: emissiveSlot ? COLORS[slot] : '#000000',
          emissiveIntensity:
            slot === MAT_SLOT.VISOR_EMISSIVE
              ? 1.9
              : emissiveSlot
                ? 1.2
                : 0,
          metalness: slot === MAT_SLOT.DARK_CAVITY ? 0.55 : 0.72,
          roughness:
            slot === MAT_SLOT.ANTIQUE_BRONZE
              ? 0.3
              : slot === MAT_SLOT.JUJUBE_RED
                ? 0.36
                : 0.38,
          vertexColors: true,
          envMapIntensity: 1.4,
        })
      })
    return {
      head: {
        armor: helm.headArmor,
        visor: helm.headVisor,
        sensors: helm.headSensors,
        plumeUpper: helm.plumeUpperGeo,
        plumeLower: helm.plumeLowerGeo,
        plumeLowerOffset: helm.plumeLowerOffset,
      },
      beard: {
        upper: beardBundle.upperGeo,
        lower: beardBundle.lowerGeo,
        lowerOffset: beardBundle.lowerOffset,
        ring: beardBundle.ringGeo,
      },
      plumes: JGR_PIVOTS.plumeMounts,
      materials: mats,
    }
  }, [])

  return (
    <group>
      <mesh geometry={head.armor} material={materials} />
      <mesh geometry={head.visor} material={materials} />
      <mesh geometry={head.sensors} material={materials} />
      {JGR_PIVOTS.beardMounts.map((bPos, idx) => {
        const lenS = [0.62, 0.78, 0.92, 1.04, 0.92, 0.78, 0.62][idx]
        const widthS = [0.7, 0.85, 0.95, 1.0, 0.95, 0.85, 0.7][idx]
        return (
          <group
            key={`beard_${idx}`}
            position={[bPos[0], bPos[1], bPos[2]]}
            scale={[widthS, lenS, 1]}
          >
            <mesh geometry={beard.upper} material={materials} />
            <group
              position={[
                beard.lowerOffset[0],
                beard.lowerOffset[1],
                beard.lowerOffset[2],
              ]}
            >
              <mesh geometry={beard.lower} material={materials} />
            </group>
            {(idx === 0 || idx === 6) && (
              <mesh geometry={beard.ring} material={materials} />
            )}
          </group>
        )
      })}
      {plumes.map((pPos, idx) => {
        const side = idx === 0 ? 1 : -1
        return (
          <group
            key={`plume_${idx}`}
            position={[pPos[0], pPos[1], pPos[2]]}
            rotation={[0, side * -0.42, 0]}
            scale={[side, 1, 1]}
          >
            <mesh geometry={head.plumeUpper} material={materials} />
            <group
              position={[
                head.plumeLowerOffset[0],
                head.plumeLowerOffset[1],
                head.plumeLowerOffset[2],
              ]}
            >
              <mesh geometry={head.plumeLower} material={materials} />
            </group>
          </group>
        )
      })}
    </group>
  )
}

createRoot(document.getElementById('root')!).render(
  <Canvas
    dpr={1}
    camera={{ fov: 32, position: [0, 10, 7] }}
    gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.1 }}
  >
    <color attach="background" args={['#dfe6ed']} />
    <ambientLight intensity={0.85} />
    <directionalLight position={[9, 14, 10]} intensity={3.2} />
    <directionalLight position={[-9, 9, 6]} intensity={1.4} color="#a9d0ff" />
    <directionalLight position={[0, 6, -12]} intensity={2.2} color="#ffd9a0" />
    <directionalLight position={[0, -6, 2]} intensity={0.5} color="#7c9b90" />
    <Head />
    <CameraRig
      pos={new THREE.Vector3(...(VIEWS[VIEW] ?? VIEWS.front).p)}
      target={new THREE.Vector3(...(VIEWS[VIEW] ?? VIEWS.front).t)}
    />
  </Canvas>,
)
