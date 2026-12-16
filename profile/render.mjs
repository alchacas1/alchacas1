import { access, mkdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import subsetFont from 'subset-font';
import * as simpleIcons from 'simple-icons';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const config = JSON.parse(await readFile(resolve(root, 'profile/config.json'), 'utf8'));
const dataPath = resolve(root, 'profile/data/github.json');
async function fileExists(path) {
  try {
    await access(path);
    return true;
  } catch (error) {
    if (error.code === 'ENOENT') return false;
    throw error;
  }
}

const hasFetchedData = await fileExists(dataPath);
function createSampleContributions() {
  const today = new Date();
  const end = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()));
  const start = new Date(end.getTime() - 365 * 24 * 60 * 60 * 1000);
  const counts = new Map();
  for (let index = 0; index < 366; index += 5) counts.set(index, 2);
  for (let index = 180; index < 192; index += 1) {
    if (!counts.has(index)) counts.set(index, 1);
  }
  for (let index = 362; index < 366; index += 1) {
    if (!counts.has(index)) counts.set(index, 1);
  }
  [...counts.keys()].slice(0, 22).forEach((index) => counts.set(index, counts.get(index) + 1));
  const days = Array.from({ length: 366 }, (_, index) => ({
    date: new Date(start.getTime() + index * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
    contributionCount: counts.get(index) ?? 0,
  }));
  return {
    total: days.reduce((sum, day) => sum + day.contributionCount, 0),
    days,
    currentStreak: 4,
    longestStreak: { length: 12, start: days[180].date, end: days[191].date },
  };
}

const sampleContributions = createSampleContributions();
const github = hasFetchedData ? JSON.parse(await readFile(dataPath, 'utf8')) : {
  username: config.username,
  sample: true,
  stats: { commits: 128, pullRequests: 16, issues: 4, stars: 42, repositories: 7, followers: 12 },
  contributions: sampleContributions,
  languages: [
    { name: 'JavaScript', bytes: 50 },
    { name: 'TypeScript', bytes: 25 },
    { name: 'Python', bytes: 15 },
    { name: 'CSS', bytes: 10 },
  ],
  repositories: [],
};
const sample = github.sample === true;
const cardDir = resolve(root, 'profile/cards');
const fontPath = resolve(root, 'node_modules/@fontsource/jetbrains-mono/files/jetbrains-mono-latin-400-normal.woff2');
const fontBuffer = await readFile(fontPath);
const fontCache = new Map();
const icons = Object.values(simpleIcons).filter((icon) => icon && typeof icon === 'object' && typeof icon.path === 'string');

const theme = {
  light: {
    bg: '#FBF3EC',
    border: '#EAD3CC',
    text: '#1E0B0C',
    muted: '#7A5E5A',
    empty: '#F1E2DD',
    squares: ['#F7C6BF', '#F08A80', '#E1141A', '#9A0B10'],
    accent: '#E1141A',
    accent2: '#9A0B10',
  },
  dark: {
    bg: '#140A0B',
    border: '#2E1A1C',
    text: '#FBF3EC',
    muted: '#A98F8B',
    empty: '#24100F',
    squares: ['#5A0D12', '#9A1218', '#E1141A', '#FF5A5E'],
    accent: '#FF5A5E',
    accent2: '#E1141A',
  },
};

const pixelFont = {
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  B: ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
  C: ['01111', '10000', '10000', '10000', '10000', '10000', '01111'],
  D: ['11110', '10001', '10001', '10001', '10001', '10001', '11110'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  F: ['11111', '10000', '10000', '11110', '10000', '10000', '10000'],
  G: ['01111', '10000', '10000', '10111', '10001', '10001', '01111'],
  H: ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
  I: ['11111', '00100', '00100', '00100', '00100', '00100', '11111'],
  J: ['00111', '00010', '00010', '00010', '10010', '10010', '01100'],
  K: ['10001', '10010', '10100', '11000', '10100', '10010', '10001'],
  L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  M: ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
  N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
  O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  Q: ['01110', '10001', '10001', '10001', '10101', '10010', '01101'],
  R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  U: ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
  V: ['10001', '10001', '10001', '10001', '10001', '01010', '00100'],
  W: ['10001', '10001', '10001', '10101', '10101', '11011', '10001'],
  X: ['10001', '10001', '01010', '00100', '01010', '10001', '10001'],
  Y: ['10001', '10001', '01010', '00100', '00100', '00100', '00100'],
  Z: ['11111', '00001', '00010', '00100', '01000', '10000', '11111'],
};

const xml = (value) => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&apos;');
const text = (x, y, value, size = 16, fill = 'var(--text)', weight = 400, anchor = 'start') =>
  `<text x="${x}" y="${y}" fill="${fill}" font-size="${size}" font-weight="${weight}" text-anchor="${anchor}">${xml(value)}</text>`;
const rect = (x, y, width, height, fill, radius = 0, extra = '') =>
  `<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="${radius}" fill="${fill}" ${extra}/>`;
const cardBase = (width, height, palette) =>
  `${rect(1, 1, width - 2, height - 2, palette.bg, 18, `stroke="${palette.border}" stroke-width="2"`)}<style>
    text{font-family:"JetBrains Mono",monospace}
    .sq{opacity:1}
    @keyframes square-cycle{0%,10%,100%{opacity:1}10.1%,15%{opacity:0}25%,90%{opacity:1}97%,99%{opacity:0}}
    @media(prefers-reduced-motion:no-preference){.sq{animation:square-cycle 12s steps(1,end) infinite;animation-delay:calc(var(--i)*.025s);animation-fill-mode:both}}
    @media(prefers-reduced-motion:reduce){.sq{opacity:1!important;animation:none!important}}
  </style>`;

async function writeCard(name, width, height, palette, label, glyphs, body) {
  let fontData = fontCache.get(glyphs);
  if (!fontData) {
    fontData = (await subsetFont(fontBuffer, glyphs, { targetFormat: 'woff2' })).toString('base64');
    fontCache.set(glyphs, fontData);
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${xml(label)}"><style>@font-face{font-family:"JetBrains Mono";src:url(data:font/woff2;base64,${fontData}) format("woff2");font-weight:400}</style>${body}</svg>`;
  const output = resolve(cardDir, name);
  await writeFile(output, `${svg}\n`);
  const metadata = await sharp(Buffer.from(svg)).metadata();
  if (metadata.width !== width || metadata.height !== height) {
    throw new Error(`Invalid SVG dimensions for ${name}.`);
  }
}

function badge(palette, label = 'Sample data', x = 0, y = 0) {
  return `${rect(x, y, 132, 28, palette.empty, 8)}${text(x + 12, y + 19, label, 12, palette.muted)}`;
}

function animatedSquare(x, y, size, fill, index, radius = 2) {
  return rect(x, y, size, size, fill, radius, `class="sq" style="--i:${index % 48}"`);
}

function iconFor(label) {
  const normalized = label.toLowerCase().replace(/[^a-z0-9]/g, '');
  return icons.find((icon) => icon.title?.toLowerCase().replace(/[^a-z0-9]/g, '') === normalized);
}

function iconMarkup(label, x, y, size, fill) {
  const icon = iconFor(label);
  if (!icon) {
    return `<circle cx="${x + size / 2}" cy="${y + size / 2}" r="${size / 2 - 2}" fill="none" stroke="${fill}" stroke-width="3"/><path d="M${x + 8} ${y + size / 2}h${size - 16}M${x + size / 2} ${y + 8}v${size - 16}" stroke="${fill}" stroke-width="3"/>`;
  }
  return `<svg x="${x}" y="${y}" width="${size}" height="${size}" viewBox="0 0 ${icon.hex ? 24 : 24} 24"><path fill="#${icon.hex}" d="${icon.path}"/></svg>`;
}

function hash(message) {
  return createHash('sha1').update(message).digest('hex').slice(0, 7);
}

async function avatarSquares(palette) {
  const avatarPath = resolve(root, config.avatar);
  const exists = await fileExists(avatarPath);
  let pixels;
  if (exists) {
    const { data: raw, info } = await sharp(avatarPath).resize(40, 40, { fit: 'cover' }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    pixels = Array.from({ length: 1600 }, (_, index) => {
      const offset = index * info.channels;
      const luminance = raw[offset] * 0.2126 + raw[offset + 1] * 0.7152 + raw[offset + 2] * 0.0722;
      return luminance > 232 ? -1 : Math.min(3, Math.floor((255 - luminance) / 58));
    });
  } else {
    pixels = Array.from({ length: 1600 }, (_, index) => {
      const x = index % 40;
      const y = Math.floor(index / 40);
      const face = ((x - 20) / 13) ** 2 + ((y - 21) / 17) ** 2 < 1;
      const hair = y < 14 && x > 9 && x < 31 && ((x + y) % 4 !== 0);
      const shoulders = y > 30 && y < 39 && x > 6 && x < 34;
      return face || hair || shoulders ? ((x * 7 + y * 3) % 4) : -1;
    });
  }

  return pixels.map((tone, index) => {
    if (tone < 0) return '';
    const x = 72 + (index % 40) * 9.5;
    const y = 90 + Math.floor(index / 40) * 9.5;
    return animatedSquare(x, y, 8, palette.squares[tone], index, 2);
  }).join('');
}

function renderName(name, palette, x, y) {
  const letters = name.toUpperCase().slice(0, 8);
  let result = '';
  let index = 0;
  const cell = 11;
  for (let charIndex = 0; charIndex < letters.length; charIndex += 1) {
    const pattern = pixelFont[letters[charIndex]] ?? pixelFont.A;
    for (let row = 0; row < 7; row += 1) {
      for (let col = 0; col < 5; col += 1) {
        const active = pattern[row][col] === '1';
        const fill = active ? palette.accent : ((row * 11 + col * 7 + charIndex * 13) % 9 === 0 ? palette.empty : palette.bg);
        result += animatedSquare(x + charIndex * 68 + col * cell, y + row * cell, 9, fill, index);
        index += 1;
      }
    }
  }
  return result;
}

async function renderHeader(palette, mode) {
  const label = `${config.name} profile header`;
  const avatar = await avatarSquares(palette);
  const hasAvatar = await fileExists(resolve(root, config.avatar));
  const glyphs = `${config.name}${config.role}${config.location}GitHub profileAdd profile/avatar.jpgSample data`;
  const sampleTag = hasAvatar ? '' : text(72, 478, 'Add profile/avatar.jpg', 12, palette.muted);
  const sampleBadge = !hasAvatar || config.role.startsWith('Add ') || config.location.startsWith('Add ')
    ? badge(palette, 'Sample data', 1108, 24)
    : '';
  const body = `${cardBase(1280, 520, palette)}
    ${avatar}
    ${rect(60, 78, 410, 410, 'none', 16, `stroke="${palette.border}" stroke-width="2"`)}
    ${sampleBadge}
    ${text(540, 114, 'GITHUB PROFILE', 13, palette.muted)}
    ${renderName(config.name, palette, 540, 145)}
    ${text(540, 270, config.role, 18, palette.text)}
    ${text(540, 306, config.location, 15, palette.muted)}
    ${rect(540, 344, 650, 1, palette.border)}
    ${text(540, 385, `@${config.username}`, 16, palette.accent)}
    ${sampleTag}
    ${mode === 'dark' ? '' : ''}`;
  await writeCard(`header-${mode}.svg`, 1280, 520, palette, label, glyphs, body);
}

async function renderAbout(palette, mode) {
  const lines = Array.isArray(config.about) ? config.about : [];
  const log = lines.slice(0, 4);
  const glyphs = `ABOUT git log HEAD -> main ${log.map((entry) => `${entry.message} ${entry.date}`).join(' ')}`;
  let body = cardBase(1280, 330, palette);
  body += text(42, 48, 'ABOUT / git log --graph', 16, palette.muted);
  body += rect(48, 73, 2, 194, palette.accent);
  if (log.some((entry) => entry.message.startsWith('Add '))) body += badge(palette, 'Sample data', 1100, 24);
  log.forEach((entry, index) => {
    const y = 106 + index * 47;
    body += `<circle cx="49" cy="${y - 5}" r="6" fill="${palette.accent}"/>`;
    body += text(76, y, hash(entry.message), 14, palette.accent);
    body += text(151, y, entry.message, 15, palette.text);
    body += text(1060, y, entry.date, 12, palette.muted);
    if (index === 0) body += text(935, y + 21, '(HEAD -> main)', 11, palette.muted);
  });
  if (sample) body += '';
  await writeCard(`about-${mode}.svg`, 1280, 330, palette, 'About profile card shown as a git log', glyphs, body);
}

async function renderStack(palette, mode) {
  const stack = config.stack.length ? config.stack.slice(0, 16) : ['Add tools in config.json'];
  const glyphs = `STACK ${stack.join(' ')} Sample data`;
  let body = cardBase(1280, 300, palette);
  body += text(40, 46, 'STACK / tools I use', 16, palette.muted);
  if (!config.stack.length) body += badge(palette, 'Sample data', 1110, 20);
  stack.forEach((tool, index) => {
    const col = index % 8;
    const row = Math.floor(index / 8);
    const x = 40 + col * 151;
    const y = 76 + row * 104;
    body += `${rect(x, y, 132, 84, palette.empty, 12, `stroke="${palette.border}"`)}
      ${iconMarkup(tool, x + 47, y + 11, 38, palette.accent)}
      ${text(x + 66, y + 72, tool.slice(0, 18), 10, palette.text, 400, 'middle')}`;
  });
  await writeCard(`stack-${mode}.svg`, 1280, 300, palette, 'Technology stack card', glyphs, body);
}

async function renderStats(palette, mode) {
  const entries = [
    ['Commits / 12mo', github.stats.commits],
    ['PRs', github.stats.pullRequests],
    ['Issues', github.stats.issues],
    ['Stars', github.stats.stars],
    ['Repos', github.stats.repositories],
  ];
  const glyphs = `GITHUB STATS ${entries.flat().join(' ')} Sample data`;
  let body = cardBase(630, 330, palette);
  body += text(30, 44, 'STATS / public GitHub activity', 15, palette.muted);
  if (sample) body += badge(palette, 'Sample data', 470, 20);
  const max = Math.max(1, ...entries.map(([, value]) => Number(value) || 0));
  entries.forEach(([label, rawValue], index) => {
    const value = Number(rawValue) || 0;
    const x = 48 + index * 111;
    const barHeight = 38 + (Math.log10(value + 1) / Math.log10(max + 1)) * 122;
    const y = 252 - barHeight;
    body += `${rect(x, y, 58, barHeight, palette.squares[Math.min(3, Math.floor(index * 4 / entries.length))], 6, `class="sq" style="--i:${index * 6}"`)}
      ${text(x + 2, y - 10, value.toLocaleString('en-US'), 13, palette.text)}
      ${text(x - 4, 279, label, 11, palette.muted)}`;
  });
  await writeCard(`stats-${mode}.svg`, 630, 330, palette, 'Public GitHub statistics', glyphs, body);
}

async function renderLanguages(palette, mode) {
  const languages = github.languages.filter((language) => language.bytes > 0).slice(0, 5);
  const totalBytes = languages.reduce((sum, language) => sum + language.bytes, 0) || 1;
  const percentages = languages.map((language) => ({
    ...language,
    percent: Math.round(language.bytes / totalBytes * 100),
  }));
  const colors = [palette.accent2, palette.accent, palette.squares[1], palette.squares[0], palette.muted];
  const glyphs = `LANGUAGES ${percentages.map((language) => `${language.name} ${language.percent}%`).join(' ')} Sample data`;
  let body = cardBase(630, 330, palette);
  body += text(30, 44, 'LANGUAGES / 100 squares = 100%', 15, palette.muted);
  if (sample) body += badge(palette, 'Sample data', 470, 20);
  const squareValues = Array(100).fill(0);
  let cursor = 0;
  percentages.forEach((language, index) => {
    const count = index === percentages.length - 1
      ? 100 - cursor
      : Math.round(language.percent);
    for (let offset = 0; offset < count && cursor < 100; offset += 1) {
      squareValues[cursor] = index;
      cursor += 1;
    }
  });
  while (cursor < 100) {
    squareValues[cursor] = Math.max(0, percentages.length - 1);
    cursor += 1;
  }
  squareValues.forEach((languageIndex, index) => {
    body += animatedSquare(34 + (index % 10) * 25, 72 + Math.floor(index / 10) * 22, 18, colors[languageIndex], index, 4);
  });
  percentages.forEach((language, index) => {
    const x = 315 + (index % 2) * 150;
    const y = 93 + Math.floor(index / 2) * 50;
    body += `${rect(x, y - 13, 10, 10, colors[index], 3)}${text(x + 18, y - 4, `${language.name} ${language.percent}%`, 11, palette.text)}`;
  });
  await writeCard(`languages-${mode}.svg`, 630, 330, palette, 'Programming languages by code size', glyphs, body);
}

async function renderStreak(palette, mode) {
  const days = new Map(github.contributions.days.map((day) => [day.date, day.contributionCount]));
  const today = new Date();
  const start = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()));
  start.setUTCDate(start.getUTCDate() - 364);
  start.setUTCDate(start.getUTCDate() - start.getUTCDay());
  const glyphs = `CONTRIBUTIONS ${github.contributions.total} Current streak ${github.contributions.currentStreak} Longest streak ${github.contributions.longestStreak.length} days Sample data`;
  let body = cardBase(1280, 270, palette);
  body += text(32, 43, 'STREAK / last 12 months', 15, palette.muted);
  if (sample) body += badge(palette, 'Sample data', 1108, 18);
  for (let index = 0; index < 371; index += 1) {
    const date = new Date(start.getTime() + index * 24 * 60 * 60 * 1000);
    if (date > today) break;
    const dateKey = date.toISOString().slice(0, 10);
    const count = days.get(dateKey) ?? 0;
    const level = count === 0 ? -1 : Math.min(3, Math.floor(Math.log2(count)) + 1);
    const fill = level < 0 ? palette.empty : palette.squares[level];
    body += animatedSquare(32 + Math.floor(index / 7) * 15, 70 + (index % 7) * 15, 10, fill, index, 2);
  }
  body += text(860, 100, 'Contributions', 13, palette.muted);
  body += text(860, 129, Number(github.contributions.total).toLocaleString('en-US'), 22, palette.text);
  body += text(860, 168, 'Current streak', 13, palette.muted);
  body += text(860, 197, `${github.contributions.currentStreak} days`, 20, palette.accent);
  body += text(1060, 168, 'Longest streak', 13, palette.muted);
  body += text(1060, 197, `${github.contributions.longestStreak.length} days`, 20, palette.accent);
  body += text(1060, 222, `${github.contributions.longestStreak.start || 'Date unavailable'} - ${github.contributions.longestStreak.end || ''}`, 10, palette.muted);
  await writeCard(`streak-${mode}.svg`, 1280, 270, palette, 'GitHub contribution calendar and streaks', glyphs, body);
}

async function renderProjects(palette, mode) {
  const configured = config.projects.slice(0, 4);
  const repositories = configured.length ? configured : github.repositories;
  const projects = Array.from({ length: 4 }, (_, index) => repositories[index] ?? {
    name: 'Add project in config.json',
    description: 'Project description goes here.',
    language: 'Add language',
    tags: [],
    url: '',
    placeholder: true,
  });
  const glyphs = `SELECTED PROJECTS ${projects.map((project) => `${project.name} ${project.description} ${project.language} ${(project.tags ?? []).join(' ')}`).join(' ')} Sample data`;
  const heading = `${cardBase(1280, 92, palette)}${text(38, 56, 'SELECTED PROJECTS / four repositories', 16, palette.muted)}${sample && !configured.length ? badge(palette, 'Sample data', 1110, 28) : ''}`;
  await writeCard(`projects-heading-${mode}.svg`, 1280, 92, palette, 'Selected projects', glyphs, heading);
  for (const [index, project] of projects.entries()) {
    let body = cardBase(630, 190, palette);
    body += text(26, 42, project.name.slice(0, 38), 15, palette.text, 700);
    const description = String(project.description ?? '').slice(0, 68);
    body += text(26, 77, description, 11, palette.muted);
    body += `${rect(26, 111, 10, 10, project.languageColor ?? palette.accent, 5)}${text(44, 121, project.language ?? 'Language', 11, palette.text)}`;
    (project.tags ?? []).slice(0, 3).forEach((tag, tagIndex) => {
      const x = 180 + tagIndex * 122;
      body += `${rect(x, 101, 110, 30, palette.empty, 8)}${text(x + 12, 121, String(tag).slice(0, 14), 10, palette.muted)}`;
    });
    if (sample && !configured.length) body += badge(palette, 'Sample data', 470, 145);
    await writeCard(`project-${index + 1}-${mode}.svg`, 630, 190, palette, `Project ${index + 1}: ${project.name}`, glyphs, body);
  }
}

async function renderLinks(palette, mode) {
  const links = [
    ['github', 'GitHub', config.links.github],
    ['instagram', 'Instagram', config.links.instagram],
    ['linkedin', 'LinkedIn', config.links.linkedin],
    ['email', 'Email', config.links.email],
  ];
  for (const [key, label, href] of links) {
    const labelText = href ? label : `${label} / add link`;
    const body = `${cardBase(300, 100, palette)}
      ${rect(15, 15, 270, 70, palette.empty, 12, `stroke="${palette.border}"`)}
      ${iconMarkup(label, 38, 34, 30, palette.accent)}
      ${text(86, 59, labelText, 14, palette.text)}`;
    await writeCard(`link-${key}-${mode}.svg`, 300, 100, palette, `${label} link${href ? '' : ' placeholder'}`, labelText, body);
  }
}

async function renderFooter(palette, mode) {
  let squares = '';
  for (let index = 0; index < 24; index += 1) {
    squares += animatedSquare(44 + index * 20, 52, 13, palette.squares[index % palette.squares.length], index);
  }
  const glyphs = 'git push origin main Everything up-to-date';
  const body = `${cardBase(1280, 120, palette)}
    ${text(42, 38, '$ git push origin main', 14, palette.muted)}
    ${squares}
    ${text(575, 61, 'Everything up-to-date', 14, palette.text)}`;
  await writeCard(`footer-${mode}.svg`, 1280, 120, palette, 'Git push completed', glyphs, body);
}

await mkdir(cardDir, { recursive: true });
for (const [mode, palette] of Object.entries(theme)) {
  await renderHeader(palette, mode);
  await renderAbout(palette, mode);
  await renderStack(palette, mode);
  await renderStats(palette, mode);
  await renderLanguages(palette, mode);
  await renderStreak(palette, mode);
  await renderProjects(palette, mode);
  await renderLinks(palette, mode);
  await renderFooter(palette, mode);
}

const previewPicture = (name, label) => `<picture><source media="(prefers-color-scheme: dark)" srcset="../cards/${name}-dark.svg"><img class="card-image" src="../cards/${name}-light.svg" alt="${label}"></picture>`;
const preview = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>alchacas1 profile cards preview</title>
  <style>
    :root{color-scheme:light dark;font:14px system-ui,sans-serif}
    body{margin:0 auto;padding:24px;max-width:1280px;background:#FBF3EC;color:#1E0B0C}
    @media(prefers-color-scheme:dark){body{background:#140A0B;color:#FBF3EC}}
    picture{display:block;min-width:0}
    .card-image{display:block;width:100%;height:auto;margin:12px 0;border-radius:12px}
    .pair{display:grid;grid-template-columns:1fr 1fr;gap:12px}
  </style>
</head>
<body>
  ${previewPicture('header', 'Header')}
  ${previewPicture('about', 'About')}
  ${previewPicture('stack', 'Stack')}
  <div class="pair">${previewPicture('stats', 'Stats')}${previewPicture('languages', 'Languages')}</div>
  ${previewPicture('streak', 'Streak')}
  ${previewPicture('projects-heading', 'Projects')}
  <div class="pair">${previewPicture('project-1', 'Project 1')}${previewPicture('project-2', 'Project 2')}</div>
  <div class="pair">${previewPicture('project-3', 'Project 3')}${previewPicture('project-4', 'Project 4')}</div>
  <div class="pair">${previewPicture('link-github', 'GitHub')}${previewPicture('link-instagram', 'Instagram')}</div>
  <div class="pair">${previewPicture('link-linkedin', 'LinkedIn')}${previewPicture('link-email', 'Email')}</div>
  ${previewPicture('footer', 'Footer')}
</body>
</html>
`;
await mkdir(resolve(root, 'profile/preview'), { recursive: true });
await writeFile(resolve(root, 'profile/preview/index.html'), preview);

let readme = '<!-- Generated by profile/render.mjs. Edit profile/config.json to customize. -->\n';
readme += `<p align="center">\n  <picture>\n    <source media="(prefers-color-scheme: dark)" srcset="profile/cards/header-dark.svg">\n    <img src="profile/cards/header-light.svg" width="100%" alt="GitHub profile header for ${xml(config.username)}">\n  </picture>\n</p>\n\n`;
const fullCards = [
  ['about', 'About profile card'],
  ['stack', 'Technology stack card'],
  ['streak', 'GitHub contribution streak card'],
];
for (const [key, alt] of fullCards) {
  readme += `<p align="center">\n  <picture>\n    <source media="(prefers-color-scheme: dark)" srcset="profile/cards/${key}-dark.svg">\n    <img src="profile/cards/${key}-light.svg" width="100%" alt="${alt}">\n  </picture>\n</p>\n\n`;
}
readme += '<p align="center">\n';
for (const [key, alt] of [['stats', 'GitHub statistics card'], ['languages', 'Programming languages card']]) {
  readme += `  <picture>\n    <source media="(prefers-color-scheme: dark)" srcset="profile/cards/${key}-dark.svg">\n    <img src="profile/cards/${key}-light.svg" width="49%" alt="${alt}">\n  </picture>\n`;
}
readme += '</p>\n\n<p align="center">\n  <picture>\n    <source media="(prefers-color-scheme: dark)" srcset="profile/cards/projects-heading-dark.svg">\n    <img src="profile/cards/projects-heading-light.svg" width="100%" alt="Selected projects">\n  </picture>\n</p>\n\n<p align="center">\n';
for (let index = 1; index <= 4; index += 1) {
  const project = (config.projects[index - 1] ?? github.repositories[index - 1] ?? {});
  const url = project.url && /^https:\/\//.test(project.url) ? project.url : '';
  if (url) readme += `  <a href="${xml(url)}">\n`;
  readme += `    <picture>\n      <source media="(prefers-color-scheme: dark)" srcset="profile/cards/project-${index}-dark.svg">\n      <img src="profile/cards/project-${index}-light.svg" width="49%" alt="Project ${index}${project.name ? `: ${xml(project.name)}` : ''}">\n    </picture>\n`;
  if (url) readme += '  </a>\n';
}
readme += '</p>\n\n<p align="center">\n';
for (const [key, label] of [['github', 'GitHub'], ['instagram', 'Instagram'], ['linkedin', 'LinkedIn'], ['email', 'Email']]) {
  const href = config.links[key];
  const safeHref = key === 'email' && href && !href.startsWith('mailto:') ? `mailto:${href}` : href;
  if (safeHref && /^(https:\/\/|mailto:)/.test(safeHref)) readme += `  <a href="${xml(safeHref)}">\n`;
  readme += `    <picture>\n      <source media="(prefers-color-scheme: dark)" srcset="profile/cards/link-${key}-dark.svg">\n      <img src="profile/cards/link-${key}-light.svg" width="23%" alt="${label}${safeHref ? '' : ' placeholder'}">\n    </picture>\n`;
  if (safeHref && /^(https:\/\/|mailto:)/.test(safeHref)) readme += '  </a>\n';
}
readme += '</p>\n\n<p align="center">\n  <picture>\n    <source media="(prefers-color-scheme: dark)" srcset="profile/cards/footer-dark.svg">\n    <img src="profile/cards/footer-light.svg" width="100%" alt="Git push progress">\n  </picture>\n</p>\n';
await writeFile(resolve(root, 'README.md'), readme);
console.log(`Rendered ${Object.keys(theme).length * 16} SVG cards and README.md${sample ? ' with clearly labeled sample data' : ''}.`);
