# Plan: 3D dice that follow the device

**Goal.** The dice bounce off the edges of the screen and are always visible, roll while the device moves, and show the
result after 3 seconds of stillness. Out of scope: other dice, sound.

**Today.** Three.js and Rapier are in place. In 300 simulated throws per screen size, phones held upright hid part of a
die in every throw. One shake starts one throw, whatever the device does next. The overlay closes 1.3 s after the dice
stop, and the server rolls other numbers than the dice show.

**Decisions.**

1. The faces on screen are the roll; the server checks them and counts the hits (ADR 07.01). (default, to confirm)
2. The walls are the edges of the view, so a die bounces where the screen ends. A lid keeps the dice in. (user)
3. The camera looks straight down. Turning the device moves the walls and brings the dice back inside. (default)
4. The device's movement pushes the dice for as long as it lasts. The table stays level, so a tilted phone does not
   pile the dice up on one side. (user; level table: default)
5. The result shows when dice and device have been still for 3 seconds; any movement restarts the count. (user)
6. A die leaning on another or on a wall is nudged until it lies flat. (default)
7. The result shows over the dice; a tap closes it. The room gets it at the same moment. (default)
8. Each attribute has its own dice colour and the luck die a third, with a legend. An attribute at 0 has no dice. (default)
9. A 1 on the luck die: only that die is thrown again, as the rules say. (default)
10. iPhones ask for motion access on a tap. If refused, or without a sensor, "Roll" throws the dice. (default)
11. A close button leaves without rolling before the throw. Offline, the roll is not sent and the app says so. (default)

**Architecture.** In this order:

- `shared/dice.ts`: `rollFromFaces(sheet, a, b, faces)`, refusing a wrong count, value or
  luck sequence. `shared/protocol.ts`: `roll` gets an optional `faces`; without it the server rolls, as now.
- `server/src/hub.ts`: use the faces when present, `bad_request` when invalid.
- `client/src/room/dice3d.ts` is split: `dicephysics.ts` (world, walls, stillness, faces; no DOM, so it can be tested),
  `dicescene.ts` (Three.js), `motion.ts` (sensor and permission), and `dice3d.ts` (overlay and flow).
- `client/src/room/player.ts`: send the faces, handle offline. `sheet.ts` and `rolls.ts` only where needed.
- `i18n.ts`, `style.css`, `README.md`.
- Tests: unit for `rollFromFaces` and for the physics (every corner of every die inside the view at each step, on four
  screen sizes); integration for refused faces; e2e with simulated motion events.
- `e2e/_diag.spec.ts` checks nothing and only prints; remove it.

No database change, so a rollback is safe. Deploy the server with the client: an old server ignores the faces.

**Risks.**

- Sensors differ and hands tremble: test the stillness limit on a real iPhone and a real Android.
