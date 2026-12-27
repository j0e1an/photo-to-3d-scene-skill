# Measure and review architecture

## 1. Separate evidence from estimates

For each fixed landmark in match.json keep the existing name, x, y and at fields. Add basis, source and region. For example, these fields describe a door measured from a dimensioned drawing.

```json
{"name":"west door upper hinge corner","x":21.4,"y":34.2,"at":[-3,2.1,-1],"basis":"official","source":"Building plan A2, west doorway grid B3","region":"west entrance"}
```

Use the weakest basis among the coordinates. An exact width alone does not make the entire position exact. Cite an actual dimensioned source for official or manufacturer (weight 1), a visible reference and scale for measured (0.8), or state an assumption for estimated (0.4, also the legacy default). Human height is a loose scale hint only. Keep people and generated images out of the camera fit.

1. Run `npm run dimensions`. Repair conflicting measurements first. Keep one name per fixed point.
2. Run `npm run regions` before fitting to see coverage. Give at least two independent points to each major visible structure where supported. Never invent points for an empty sky or an occluded wall.
3. Run `npm run match` and follow the enlarged click checks. Rerun `npm run regions`. It checks overlapping image bands and your named structures. A region fails for a residual above 10%, or with two or more readings when the median exceeds 3% or fewer than half fit within 2.5%. Areas with too few readings remain unverified. Global agreement cannot override a regional failure.
4. A good floor with a bad balcony suggests checking the balcony depth, level, or identity before changing the camera. For an entire side displaced in the same direction, check axis signs, lens and focal point. Keep evidence fixed while correcting a mistaken interpretation. If still unsupported, state the missing measurement.

## 2. Build in local metres

In rough.mjs use the kit passed to the object function. Positive y points up. The front is the LOW edge of a flight or seating section. A section west of the court faces +x. The same section east of it faces -x. Use world [x,z] for faces in panel.json even though the geometry uses local coordinates.

```js
const bank = { front: '+x', width: 18, rows: 12, rowDepth: 0.85, rowRise: 0.35, aisles: 2 }
export default {
  'west seating': k => k.stadiumStand(bank),
  'entry steps': k => k.stairFlight({ front: '+z', width: 3, rows: 6, rowDepth: 0.3, rowRise: 0.16 }),
  'bookshelf': k => k.bay({ width: 2, height: 2.2, depth: 0.4, count: 5, axis: 'y' }),
  'railing': k => k.bay({ width: 4, height: 1.1, depth: 0.05, count: 16, axis: 'x' })
}
```

Set kind to stadiumStand or stairs and faces to the low-end target, for example [0,0] for a court centred at the origin. For stairs the target is required. Recognized grandstands default toward the room centre. The seating example occupies [10.2,5.06,18] metres because rows rise by 12 × 0.35 m and seat backs add 0.86 m. Run `npm run orientation`. The tool samples heights across the actual geometry. It expects straight sections. Divide curved banks into sections with their own targets.

For finished objects use K.stadiumStand(b, bank), K.stairFlight(b, spec), K.bay(b, spec) and K.repeat(count, pitch, (offset, index) => ...). Repeat offsets are centred on zero. The finished seating helper creates individual seat bases, pans and backs. The rough helper shows continuous rows. Adjust finishes, add actual supports and fittings and test the performance of dense arrays. These are geometry helpers. Define the walking surface, stairs, passages and collision separately in the scene. Recheck movement from both ends.

## 3. Review without relying on the builder's score

Run `npm run panel`. Open shots/inspect/panel.jpg first. Compare the left and right crop of each row before reading the metrics. A different building, generated panel or unobserved back is never photographic evidence. For a separate reviewer, provide only the paired crops, original photo and approved changes. Ask for the biggest visible discrepancy per region and the first repair. Never claim a second review took place unless it did.

- `npm run inspect` compares the original to the clean camera render. The five overlapping bands are locations, not semantic labels. Check the correct object is present and faces the right way. Severe loss of edge detail with low overlap blocks progress.
- `npm run silhouette` produces the edge overlay. Orange marks reference edges without a nearby model edge. Cyan marks model edges. White indicates overlap. Texture and shadows can also create edges. Confirm the actual outline on the paired crops.
- `npm run repeat` compares peaks in rows and columns. Verify counts manually because perspective, shadows and texture can split or merge peaks. Direction bins, average colours and peak positions are available in shots/inspect/panel.json.
- `npm run repair` lists measurement conflicts, bad regions, reversed slopes and image discrepancies in that order. Rerender after geometry edits. Add `-- --final` to the image commands after capturing the finished daytime view.

Under ## Regional review in REVIEW.md write a bullet for overhead, left, background, right and floor. For each give the observed structure, what the rendered view shows, and the correction or remaining uncertainty. For an unseen area say why and mark it unverified. If the sky is open in the original and closed by a slab, fix the opening and rebake before refining the material.
