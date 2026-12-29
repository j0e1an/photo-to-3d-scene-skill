// The kinds of artwork `npm run paint` can make: size in pixels, and how the picture has to look so that it fits the shape in src/engine/goods.ts.
const FLAT =
  'Flat print design that fills the whole image from edge to edge, like the artwork file sent to a printer. Seen exactly from the front. A plain rectangle of artwork with colour right into all four corners. No product shape, no background, no border, no shadow, no glare, no folds. '
const label = (what) => (d) => `${FLAT}${what} ${d.look}.${d.text ? ` Very large product name "${d.text}".` : ''} Loud mass-market design as in a supermarket: strong colours, thick outlines round the letters, a burst badge, a coloured stripe, small lines of fine print.`
export const FORMS = {
  bag: { w: 640, h: 832, ask: label('Front of a bag. A big appetising or attractive picture of the contents in the lower half. Theme:') },
  cup: { w: 896, h: 608, ask: label('Label that goes round a cup. Everything important is in the middle third: the name above, a picture of the contents below it. Left and right only background colour and pattern. Theme:') },
  can: { w: 704, h: 704, ask: label('Square label. The name is in the middle third, left and right only background colour and pattern. Theme:') },
  bottle: { w: 832, h: 608, ask: label('Label. The name and a small picture are in the middle third, left and right only background colour and pattern. Theme:') },
  carton: { w: 640, h: 832, ask: label('Front of a box. Theme:') },
  wrap: { w: 704, h: 704, ask: label('Square front of a wrapped piece of food or goods, the name in the middle, the lower part shows the contents. Theme:') },
  book: { w: 640, h: 832, ask: label('Cover of a magazine or book with a large picture and several headlines. Theme:') },
  tray: {
    w: 832, h: 576,
    ask: (d) => `Photograph straight from above that fills the whole image from edge to edge: ${d.look}. Even soft light, no table, no hands.${d.text ? ` A small label sticker in one corner with the text "${d.text}".` : ''}`,
  },
  dish: { w: 768, h: 768, ask: (d) => `Photograph straight from above of food that fills the whole square image from edge to edge, no bowl, no plate, no rim, no table visible: ${d.look}. Sharp, natural warm light, glossy, appetizing, real restaurant food.` },
  poster: { w: 832, h: 1184, ask: (d) => `${FLAT}Poster. ${d.look}.${d.text ? ` Large headline "${d.text}".` : ''} Clear layout with a few small lines.` },
  banner: { w: 1408, h: 512, ask: (d) => `${FLAT}Wide banner. ${d.look}.${d.text ? ` Large headline "${d.text}".` : ''}` },
  mural: { w: 1408, h: 704, ask: (d) => `${FLAT}Artwork for a wall mosaic of a public building, large clear shapes, strong flat colours, no small detail, no letters. ${d.look}.` },
  picture: { w: 1024, h: 768, ask: (d) => `${d.look}. Fills the whole image, no frame.` },
}
