// Scene map. Image coordinates are fractions of the original image (0..1, from the top-left).
// Button positions follow the brief and were checked by eye against each image.

export const CONTACT = {
  email: 'afonsodesantamaria@gmail.com',
  linkedin: 'https://www.linkedin.com/in/afonso-quintas/',
  cv: 'assets/docs/afonso-quintas-cv.pdf',
  portfolio: 'assets/docs/afonso-quintas-portfolio.pdf',
  kit: 'https://www.instagram.com/p/DMk7uuECNUe/'
};

export const SITE_TITLE = 'Afonso Quintas · Sports & Marketing Executive';
const DESC = 'Afonso Quintas, Sports & Marketing Executive. A short interactive journey from the Moon to his desk, with his CV, portfolio and contacts.';

const DESK_IMG = { full: 'assets/scenes/desk-1672.webp', small: 'assets/scenes/desk-1200.webp', data: 'assets/scenes/desk-data.png', w: 1672, h: 941, smallW: 1200 };

export const SCENES = {
  moon: {
    key: 'moon', parent: null, built: true, shader: 0,
    title: SITE_TITLE, description: DESC,
    img: { full: 'assets/scenes/moon-1672.webp', small: 'assets/scenes/moon-1200.webp', data: 'assets/scenes/moon-data.png', w: 1672, h: 941, smallW: 1200 },
    focus: { x: 0.5, y: 0.5 },
    // On narrow (portrait) screens show this much of the image width, extending the starry sky
    // above the photo, so the whole Earth is in view and centred.
    narrowWidth: 0.30,
    focal: 0.07, // the Earth stays still while the ground moves with the mouse
    geo: { earthX: 0.50003, earthY: 0.67238, earthR: 219.4, q: [0.81449, -0.40707, 0.19651] },
    buttons: [{ label: 'Meet Afonso', x: 0.49, y: 0.37, to: 'povoa', depth: 0.07 }],
    caption: { kicker: 'Sports & Marketing Executive', title: 'Afonso Quintas' },
    sr: 'Earth rising over the horizon of the Moon.'
  },
  povoa: {
    key: 'povoa', parent: 'moon', built: true, shader: 1,
    title: 'Póvoa de Varzim · Afonso Quintas',
    description: 'An aerial view of Póvoa de Varzim, Portugal, on the way to Afonso Quintas’s office.',
    img: { full: 'assets/scenes/povoa-1537.webp', small: 'assets/scenes/povoa-1200.webp', data: 'assets/scenes/povoa-data.png', w: 1537, h: 1023, smallW: 1200 },
    focus: { x: 0.48, y: 0.55 },
    focal: 0.6, // the fortress is the pivot: the sea and the near streets move in opposite directions
    buttons: [{ label: 'Office', x: 0.46, y: 0.58, to: 'office' }],
    caption: { kicker: '41.38° N · 8.76° W', title: 'Póvoa de Varzim' },
    sr: 'Aerial view of Póvoa de Varzim at sunset: the marina, the beach and the star-shaped stone fortress.'
  },
  office: {
    key: 'office', parent: 'povoa', built: true, shader: 2,
    title: 'Office · Afonso Quintas',
    description: 'Afonso Quintas’s office, overlooking a football pitch.',
    img: { full: 'assets/scenes/office-1672.webp', small: 'assets/scenes/office-1200.webp', data: 'assets/scenes/office-data.png', w: 1672, h: 941, smallW: 1200 },
    focus: { x: 0.52, y: 0.5 },
    focal: 0.5, // the desk and chair are the pivot: the view outside and the near floor move apart
    buttons: [
      { label: 'Meet me', x: 0.50, y: 0.44, to: 'desk', depth: 0.47 },
      { label: 'Space', x: 0.60, y: 0.24, to: 'space' }
    ],
    caption: { kicker: 'Sports & Marketing Executive', title: 'Office' },
    sr: 'A bright office with wooden shelves, a desk and a leather chair, and a window over a football pitch.'
  },
  desk: {
    key: 'desk', parent: 'office', built: true, shader: 3,
    title: 'Desk · Afonso Quintas',
    description: 'Afonso Quintas’s desk: his CV and his portfolio.',
    img: DESK_IMG,
    focus: { x: 0.62, y: 0.52 },
    focal: 0.5,
    // measured laptop screen in the photo, and the slide inside it (16:9, full width, the slide's blue above and below)
    screen: [[0.54285, 0.35347], [0.75096, 0.3546], [0.75063, 0.5923], [0.53879, 0.58039]],
    slide: [[0.54269, 0.36265], [0.75095, 0.3642], [0.75065, 0.58235], [0.53896, 0.57089]],
    screenColor: 'rgb(24, 122, 201)',
    paper: [[0.77901, 0.62434], [0.9049, 0.62699], [0.9997, 0.81828], [0.8134, 0.81456]],
    buttons: [
      { label: 'Portfolio', x: 0.64, y: 0.30, to: 'portfolio', depth: 0.53 },
      { label: 'CV', x: 0.88, y: 0.60, to: 'cv', depth: 0.6 }
    ],
    caption: { kicker: 'CV · Portfolio', title: 'Desk' },
    sr: 'Sitting at the desk, facing the window: a laptop showing the first slide of the portfolio, and the CV on the desk.'
  },
  cv: {
    key: 'cv', parent: 'desk', built: true, base: 'desk', shader: 3,
    title: 'CV · Afonso Quintas',
    description: 'The CV of Afonso Quintas, Sports & Marketing Executive, to read or download.',
    img: DESK_IMG,
    focus: { x: 0.89, y: 0.72 },
    fit: { x0: 0.78, y0: 0.62, x1: 1.0, y1: 0.82, fill: 0.95 },
    focal: 0.6,
    dim: 0.62,
    caption: null,
    sr: 'The CV, page by page. A download button is at the top.'
  },
  portfolio: {
    key: 'portfolio', parent: 'desk', built: true, base: 'desk', shader: 3,
    title: 'Portfolio · Afonso Quintas',
    description: 'The portfolio of Afonso Quintas, slide by slide.',
    img: DESK_IMG,
    focus: { x: 0.6467, y: 0.4729 },
    // the camera puts the photo's slide exactly where the close-up laptop's slide is drawn (view.js, slideLayout)
    get screenFit() { return SCENES.desk.slide; },
    blur: 0.55,
    dim: 0.1,
    focal: 0.53,
    caption: null,
    sr: 'The portfolio on the laptop screen. Use the arrow keys or the buttons to change slide.'
  },
  space: {
    key: 'space', parent: 'office', built: true, shader: 4,
    title: 'Space · Afonso Quintas',
    description: 'A Leça FC shirt floating in space, with the Earth rising over the Moon.',
    img: { full: 'assets/scenes/space-1672.webp', small: 'assets/scenes/space-1200.webp', data: 'assets/scenes/space-data.png', sprite: 'assets/scenes/space-shirt.webp', w: 1672, h: 941, smallW: 1200 },
    sprite: { x: 0.57715, y: 0.05420, w: 0.32596, h: 0.51222 },
    focus: { x: 0.64, y: 0.5 },
    // on phones: zoom out a little (more starry sky above) so the shirt and part of the Earth are both in view
    narrowWidth: 0.46,
    focal: 0.3,
    buttons: [{ label: 'I sent a Kit to space', x: 0.74, y: 0.59, href: CONTACT.kit, depth: 0.45 }],
    caption: { kicker: 'Leça FC', title: 'A Shirt in Space' },
    sr: 'A green and white Leça FC shirt floating in space above the Moon, with the Earth on the horizon.'
  }
};

export const PRELOAD_ORDER = ['moon', 'povoa', 'office', 'desk', 'space'];
