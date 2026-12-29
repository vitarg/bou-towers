import { readFile } from 'node:fs/promises'
import { Texture } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { prepareTowers } from '../src/tower-models.js'

const bytes = await readFile(new URL('../art/towers/defences.glb', import.meta.url))
const { scene } = await new GLTFLoader().parseAsync(new Uint8Array(bytes).buffer, '')
prepareTowers(scene, new Texture())
