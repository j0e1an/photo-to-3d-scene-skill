# Verify the room in motion

Use the [Afterlight walkthrough](https://developers.openai.com/blog/building-afterlight-with-astra) as a method for investigating light and materials. Each scene keeps its own architecture, age, atmosphere and intended effects. See [light and water](light-and-water.md) for the engine controls.

## Before modeling

Choose a continuous route with a wide entry, a close approach, a turn looking back and the most demanding transition. For each requested effect record where it should be visible, what causes it, how the player can test it and what must change with movement. Keep these requirements in BRIEF.md above the object table.

Keep three kinds of information separate.

- **Observed** — cite a reviewed original and point to a specific region. A photograph from a different room demonstrates a material or fitting only.
- **Design** — quote the requested feature or approved change. A generated image can suggest a shape. Ignore incidental doors, text, fixtures and shadows it invented.
- **Inferred** — identify an unseen surface and its physical constraints. Extend the same floor grid, wall thickness, structure, service runs and lighting through hidden regions. Check dimensions independently.

Example: the user wants a wet floor in a dry hall. Keep the original camera, drain positions and window geometry. Record wet patches as DESIGN. Constrain them by floor slope and drainage. A generated reflection cannot establish a second window. Inspect the actual reflection from both ends of the hall.

## During construction

1. Use one model for all viewpoints. Define openings once and keep the wall cut, frame, glazing, occlusion, collision and transmitted light aligned. Look back through each opening. Inspect the thickness at grazing angles.
2. Trace sunlight back to the opening. Check adjacent shadowed surfaces for credible bounced light, local color and contact shadows. Check for light crossing sealed walls. Compare a controlled lighting change at fixed exposure, restore the intended state and rebake before judging. Preserve direct and indirect contributions.
3. Derive material scale from dimensions. Separate albedo, relief, roughness and reflection. Give important edges actual depth. Walk sideways and check that highlights travel while surface marks stay fixed. Inspect glass, mirrors and water for wrong reflected objects, clipping and missing geometry behind the camera.
4. Place wear where use, gravity and water explain it. Inspect corners, backs, fasteners, thresholds, ceiling junctions and contact points. Resolve visible repetition and floating clutter. Keep walkways usable.
5. Exercise interactive lights, doors, animated props and sound from both sides. Check occlusion, timing, collision, distance and room transitions. Verify keyboard and touch where supported. Measure frame pacing on the target hardware when available. Optimize repeated geometry and resource use without losing visible effects.

## Before delivery

Run the existing comparison, around, walkaround, flicker and final checks as directed by npm run next. Walk the route in both directions at full quality. Pause at the same landmarks in both lighting states. Capture a close view and a displaced view for each critical effect. A still image cannot demonstrate motion, input, sound or performance.

In REVIEW.md under Atmosphere, record one line per requested check using the labels printed by npm run next. Include the shot IDs or route, expected behavior, observed result and repair. Example format:

    - motion: [shot IDs] [surface] [what moved and what stayed fixed] [repair and retest]

Use UNTESTED for unavailable devices or unobserved behavior and FAILED for unresolved defects. Report both explicitly. A draft bake, missing effect or simplified proxy cannot satisfy a full-quality requirement.
