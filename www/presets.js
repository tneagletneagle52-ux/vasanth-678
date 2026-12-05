const VS_DEFAULTS = {
  enabled: true, boost: 4, autoGain: false, preAmp: 1,
  eq: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  gate: false, gateDb: -50, noiseCancel: false, clarity: false,
  comp: false, compDb: -24, compRatio: 4,
  pitch: 0, effect: 'none', drive: 0,
  echo: false, echoMs: 260, echoFb: 30, echoMix: 35,
  reverb: false, revMix: 35, revSec: 2.5,
  musicVol: 60, sfxVol: 60, sfxHear: true, sfxLoop: false
};

const VS_EQ_LABELS = ['60', '90', '150', '350', '800', '2k', '4k', '7k', '10k', '16k'];

/* Fields every preset and voice starts from, so nothing carries over between picks. */
const VS_CLEAN = { pitch: 0, effect: 'none', drive: 0, echo: false, reverb: false };
const VS_FLAT = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0];

const VS_MODES = {
  'Clean':       { boost: 1,   autoGain: false, gate: false, eq: VS_FLAT },
  'Vasanth':     { boost: 8,   autoGain: true,  gate: true, gateDb: -45, clarity: true, eq: [-4,-4,-2,-1,3,5,4,3,0,0] },
  'Indoor':      { boost: 4,   autoGain: false, gate: false, eq: [-2,-2,-1,0,2,3,3,3,1,0] },
  'Outdoor':     { boost: 10,  autoGain: false, gate: true, gateDb: -42, eq: [-6,-6,-4,-2,3,4,4,4,2,0] },
  'Loudest':     { boost: 40,  autoGain: false, gate: true, gateDb: -48, drive: 15, eq: [-1,-1,0,1,4,5,5,5,3,1] },
  'God Level':   { boost: 100, autoGain: false, gate: true, gateDb: -50, drive: 30, eq: [0,0,1,2,5,6,6,6,4,2] },
  'King':        { boost: 300, autoGain: false, gate: true, gateDb: -50, drive: 40, eq: [2,2,2,3,6,7,7,7,5,3] },
  'Beast':       { boost: 20,  autoGain: false, gate: false, drive: 55, pitch: -6, echo: true, echoMs: 150, echoFb: 15, echoMix: 15, eq: VS_FLAT },
  'Broadcaster': { boost: 3,   autoGain: false, comp: true, compDb: -24, compRatio: 4, eq: [1,2,1,-2,0,2,3,2,1,0] }
};

const VS_VOICES = {
  'Natural':     {},
  'Deep':        { pitch: -6 },
  'Deep Male':   { pitch: -5, effect: 'deep' },
  'Male':        { pitch: -3, drive: 8 },
  'Female':      { pitch: 4 },
  'Real Female': { pitch: 6, eq: [-3, -3, -2, 0, 1, 2, 3, 2, 0, 0], clarity: true },
  'Child':       { pitch: 8 },
  'Baby':        { pitch: 10 },
  'Chipmunk':    { pitch: 7 },
  'Helium':      { pitch: 9 },
  'Anime':       { pitch: 11, effect: 'vocalizer' },
  'Monster':     { pitch: -9, effect: 'growl', echo: true, echoMs: 180, echoFb: 25, echoMix: 25 },
  'Demon':       { pitch: -7, effect: 'distort', reverb: true, revMix: 45, revSec: 4 },
  'Robot':       { effect: 'robot' },
  'Alien':       { pitch: 4, effect: 'alien' },
  'Ghost':       { pitch: 3, effect: 'whisper', reverb: true, revMix: 55, revSec: 4 },
  'Radio':       { effect: 'radio' },
  'Megaphone':   { effect: 'megaphone' },
  'Echo':        { echo: true, echoMs: 280, echoFb: 30, echoMix: 35 },
  'Cave':        { pitch: -2, effect: 'cave' },
  'Vijay':       { pitch: -2, effect: 'deep', drive: 15, echo: true, echoMs: 220, echoFb: 20, echoMix: 20 },
  'Gemini':      { pitch: 1, effect: 'chorus' }
};

const VS_EFFECTS = ['none','robot','megaphone','telephone','deep','distort','alien','chorus','flanger',
  'bitcrush','tremolo','cave','radio','vocalizer','whisper','growl','underwater'];

const VS_SOUNDS = ['Beep','Air Horn','Laser','Coin','Drum Roll','Applause','Boing','Buzzer','Siren','Ding','Explosion','Sad Horn','Police Horn','Police Wail'];

/* Sounds shipped as files inside the extension: [pad name, path]. Loaded the first time the pad is tapped. */
const VS_FILES = [
  ['001', 'assets/sounds/001.mp3'], ['002', 'assets/sounds/002.mp3'], ['003', 'assets/sounds/003.mp3'],
  ['004', 'assets/sounds/004.mp3'], ['005', 'assets/sounds/005.mp3'], ['006', 'assets/sounds/006.mp3'],
  ['007', 'assets/sounds/007.mp3'], ['008', 'assets/sounds/008.mp3'],
  ['Appa Sollu', 'assets/sounds/009.mp3'], ['010', 'assets/sounds/010.mp3'],
  ['Dark', 'assets/sounds/011.mp3'], ['Dark 2', 'assets/sounds/012.mp3'],
  ['Phone', 'assets/sounds/phone.mp3'], ['Mr Bean', 'assets/sounds/mr_bean.mp3']
];

/* Long tracks for the Music tab: [label, path]. Loaded and looped when tapped. */
const VS_TRACKS = [
  ['Dark Boogeyman V2', 'assets/music/dark_boogeyman_v2.mp3'],
  ['Dark Boogeyman V3', 'assets/music/dark_boogeyman_v3.mp3'],
  ['Drak', 'assets/music/drak.mp3'],
  ['Drak 2', 'assets/music/drak2.mp3']
];
