// VAZEDGAME — Human Anatomy AZE: the rooms.
//
// Each scene builds its static geometry into an empty world, sized to fit
// it (a wide screen gets a wide room, a phone a narrow one; zoom makes the
// room bigger, and the figure smaller on screen), and says where the figure
// stands. Every room has the same floor slab.

export const FLOOR = 0.3; // thickness of the floor slab, m

const solid = (look) => ({ fixed: true, look });

function floor(world) {
  world.addRect(0, world.height - FLOOR, world.width, FLOOR, solid('floor'));
  return world.height - FLOOR;
}

export const SCENES = [
  {
    id: 'lab',
    name: 'Laboratoriya',
    // An open floor and an examination table to throw things onto.
    build(world) {
      const ground = floor(world);
      const W = world.width;
      const len = Math.min(1.6, W * 0.2);
      const x = W - len - 0.35;
      world.addRect(x, ground - 0.78, len, 0.06, solid('table'));
      world.addRect(x + 0.08, ground - 0.72, 0.06, 0.72, solid('table'));
      world.addRect(x + len - 0.14, ground - 0.72, 0.06, 0.72, solid('table'));
      return { x: W * 0.35, ground };
    },
  },
  {
    id: 'stairs',
    name: 'Pilləkən',
    // The figure stands on a landing at the top of a flight of steps.
    build(world) {
      const ground = floor(world);
      const W = world.width;
      const steps = W > 8 ? 9 : 7;
      const rise = 0.2;
      const run = 0.42;
      const landing = Math.max(1.1, W * 0.2);
      const top = ground - steps * rise;
      world.addRect(0, top, landing, steps * rise, solid('stairs'));
      for (let i = 1; i < steps; i++) {
        world.addRect(landing + (i - 1) * run, top + i * rise, run, (steps - i) * rise, solid('stairs'));
      }
      return { x: landing - 0.45, ground: top };
    },
  },
  {
    id: 'tower',
    name: 'Qüllə',
    zoom: 4 / 3,
    // A tall block to fall from, the figure near its edge.
    build(world) {
      const ground = floor(world);
      const W = world.width;
      const height = Math.min(5, (world.height - FLOOR) * 0.66);
      const width = Math.max(1.2, W * 0.16);
      const x = W > 8 ? W * 0.12 : 0;
      world.addRect(x, ground - height, width, height, solid('tower'));
      return { x: x + width - 0.4, ground: ground - height };
    },
  },
];
