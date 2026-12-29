import { DynamicDrawUsage, Group, InstancedMesh, MathUtils } from 'three'

// Keep articulated models off the scene graph and draw their parts together.
// Material is part of the key so a hit only lights up the affected unit.
export class Instances extends Group {
  batches = new Map()

  collect(model) {
    model.root.updateMatrixWorld()
    for (const part of model.meshes) {
      let materials = this.batches.get(part.geometry)
      if (!materials) this.batches.set(part.geometry, materials = new Map())
      let batch = materials.get(part.material)
      if (!batch) materials.set(part.material, batch = { matrices: [] })
      batch.matrices.push(part.matrixWorld)
    }
  }

  flush(palette) {
    for (const [geometry, materials] of this.batches) {
      for (const [material, batch] of materials) {
        const { matrices } = batch
        let mesh = batch.mesh
        if (!mesh || matrices.length > mesh.instanceMatrix.count) {
          if (mesh) {
            this.remove(mesh)
            mesh.dispose()
          }
          const capacity = MathUtils.ceilPowerOfTwo(Math.max(8, matrices.length))
          mesh = batch.mesh = new InstancedMesh(geometry, material, capacity)
          mesh.motionKeys = []
          mesh.instanceMatrix.setUsage(DynamicDrawUsage)
          mesh.castShadow = mesh.receiveShadow = true
          // The matrices are already in world space. A moving group has no fixed bounds.
          mesh.matrixAutoUpdate = mesh.matrixWorldAutoUpdate = mesh.frustumCulled = false
          this.add(mesh)
        }
        mesh.count = matrices.length
        mesh.visible = mesh.count > 0
        // Keep the persistent batches keyed by the original material, so
        // a scene-specific palette can be detached without rebuilding them.
        mesh.material = palette?.get(material) ?? material
        // A hit can transfer a part to a different batch. Follow the actual
        // joint across palette changes, never the slot vacated by another unit.
        mesh.motionKeys.length = mesh.count
        if (!mesh.visible) continue
        for (let i = 0; i < mesh.count; i++) {
          mesh.motionKeys[i] = matrices[i]
          mesh.setMatrixAt(i, matrices[i])
        }
        mesh.instanceMatrix.needsUpdate = true
        matrices.length = 0
      }
    }
  }
}
