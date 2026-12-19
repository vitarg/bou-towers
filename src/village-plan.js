// Local coordinates, before the village on the last map is mirrored.
export function villagePlan(inhabited) {
  const parapet = inhabited ? .14 : -.2
  return {
    // House centre, rotation around Y, width and depth.
    houses: [
      [-2.02, .597, inhabited ? -1.66 : -1.33, .072, 1.54, 1.61],
      [1.995, .597, -1.493, -.073, 1.57, 1.61],
      [1.65, .21, .733, -.064, 2.042, 1.442],
    ],
    tower: [-.108, -1.377, 2.06, 2.07],
    parapets: [[-2.87, parapet, -.72, parapet], [.17, -.2, 2.84, -.2]],
    // Wall endpoints, base, height and courses. The gap is the entrance.
    walls: [
      [-1, 2.344, 2.33, 2.344, -.084, .589, 4],
      [2.33, 2.344, 2.99, 1.71, -.084, .589, 4],
      [2.99, 1.71, 2.99, -2.37, -.113, .892, 5],
      [-2.977, 2.333, -2.977, -2.34, -.111, .848, 5],
    ],
    posts: [-2.982, -1.02],
    well: {x:-.44, z:1.698, diameter:.823},
  }
}
