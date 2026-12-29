/** Website designs. Only the Super Admin gives a design to a clinic. The looks themselves live in frontend/src/site/themes.js */
export const THEMES = [
  { key: 'classic', name: 'Classic', description: 'Clean and calm. Suits every clinic.', primary: '#033956', secondary: '#16A6A0' },
  { key: 'atlas', name: 'Atlas', description: 'A turning 3D face drawn in map lines. Visitors tap an area to see its treatments.', primary: '#3A1230', secondary: '#F4A78F' },
  { key: 'compass', name: 'Compass', description: 'A real 3D gold compass on cream paper. Its needle points to each treatment group as visitors scroll.', primary: '#2A1B0D', secondary: '#C4944A' },
  { key: 'layers', name: 'Layers', description: 'A 3D block of skin that opens layer by layer as visitors scroll, with treatments for each layer.', primary: '#23235B', secondary: '#FF7F6B' },
  { key: 'silk', name: 'Silk', description: 'Green and gold silk moves across the whole screen. Treatment panels slide past sideways.', primary: '#0F3B2E', secondary: '#D3A95C' },
  { key: 'butterfly', name: 'Butterfly', description: 'A 3D butterfly flies across the page and its wings open into a flower, one petal for each treatment.', primary: '#0E5E73', secondary: '#D2345F' },
  { key: 'strands', name: 'Strands', description: 'Hundreds of violet strands draw a flower with a hidden face, then turn into skin, hair, nails and laser light as visitors scroll.', primary: '#4A1650', secondary: '#93278F' },
  { key: 'glow', name: 'Glow', description: 'Bright and soft, with floating serum drops. Suits facial and beauty clinics.', primary: '#8A2A54', secondary: '#FF8FA8' },
  { key: 'noir', name: 'Noir', description: 'Black, with a laser line that lights up the heading. Suits laser and premium clinics.', primary: '#0D0E12', secondary: '#C6F24E' },
];
export const themeKeys = THEMES.map((t) => t.key);
export const AREAS = ['scalp', 'forehead', 'eyes', 'nose', 'face', 'lips', 'chin', 'jaw', 'neck', 'arms', 'underarms', 'chest', 'back', 'abdomen', 'bikini', 'legs', 'feet', 'body'];
