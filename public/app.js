import { t, partName } from './strings.js';
import { round, dimensions, motifs, roofProfiles, profileName, secrets, panels } from './geometry.js';
import { projectFaces } from './views.js';
import { modelView, flatView } from './model.js';
const app = document.querySelector('#app');
let lang = localStorage.getItem('desk-language') === 'en' ? 'en' : 'fi',
  state,
  view = 'assembled',
  kind = 'food',
  sheet = 0,
  showCut = true,
  showMark = true;
let thickness = 'nominal',
  angles = { yaw: 0.67, pitch: 0.42 },
  viewer,
  working = '',
  notice = null,
  selected = null,
  brief = '',
  request = '',
  allowResize = false,
  allowHole = false;
let drawer = false,
  manual = false,
  settingsDraft,
  designDraft,
  dirty = false,
  guide = true,
  download = '';
let page = 'drawing';
let turnId = null;
let stopping = false;
let reading = false;
let exampleDrawings;
const steps = [
  ['drawing', 'stepDrawing', 'helpDrawing'],
  ['model', 'stepModel', 'helpModel'],
  ['files', 'stepFiles', 'helpFiles'],
];
const tr = (key, args) => t(lang, key, args),
  h = (value) =>
    String(value ?? '').replace(
      /[&<>"']/g,
      (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
    );
const bi = (v) => (typeof v === 'string' ? v : v?.[lang] || '');
const dims = (arr) =>
  arr.map((n) => new Intl.NumberFormat(lang, { maximumFractionDigits: 1 }).format(n)).join(' × ') + ' mm';
const mono = (n) => String(n).padStart(2, '0');
const iconPaths = {
  help: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M9 9a3 3 0 0 1 6 0c0 2-3 2-3 5m0 3h.01',
  plus: 'M5 12h14M12 5v14',
  cross: 'm6 6 12 12M6 18 18 6',
  right: 'M3 12h17m-7-7 7 7-7 7',
  left: 'M21 12H4m7-7-7 7 7 7',
  send: 'M21 3 3 10l8 3 3 8zM11 13 21 3',
  upload: 'M4 16v4h16v-4M12 16V4m-5 5 5-5 5 5',
  chat: 'M4 5h16v12H9l-5 4z',
  undo: 'm9 6-5 5 5 5m-4-5h10a5 5 0 0 1 5 5',
  cube: 'm12 2 9 5v10l-9 5-9-5V7zm0 10 9-5m-9 5L3 7m9 5v10',
  explode: 'm12 2 8 4-8 4-8-4zm-8 9 8 4 8-4m-16 5 8 4 8-4',
  flat: 'M3 4h18v16H3zM6 7h6v5H6zm9 0v9m-9 0h6',
  arrow: 'm9 5 7 7-7 7',
  orbit: 'M3 13c1-5 16-10 18-5s-10 13-16 9m2-4-3 4 5 2',
  file: 'M6 3h8l4 4v14H6zm8 0v5h5',
  ruler: 'm3 16 13-13 5 5L8 21zm5-5 3 3m1-7 3 3',
  stamp: 'M5 18h14v3H5zm2-3c0-2 3-3 3-5 0-1-2-2-2-5a4 4 0 0 1 8 0c0 3-2 4-2 5 0 2 3 3 3 5z',
  snow: 'M12 2v20M3 7l18 10M3 17 21 7m-12-3 3 3 3-3m-6 16 3-3 3 3',
  circuit: 'M3 7h7l4 5h7M3 15h5l4 4h8',
  pin: 'm9 2 6 2-1 5 3 5-12-3 5-3zM10 12l-3 9',
  edit: 'm4 15 11-11 5 5L9 20l-6 1zm8-8 5 5',
  check: 'm4 12 5 5L20 6',
  download: 'M12 3v12m-5-5 5 5 5-5M4 18v3h16v-3',
  reset: 'M4 11a8 8 0 1 1 2 7M4 4v7h7',
};
const ico = (k, size = 17) =>
  '<svg aria-hidden="true" width="' +
  size +
  '" height="' +
  size +
  '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="' +
  iconPaths[k] +
  '"/></svg>';
const btn = (id, label, icon = '', cls = '', attrs = '') =>
  '<button id="' +
  id +
  '" class="' +
  cls +
  '" ' +
  attrs +
  '>' +
  (icon ? ico(icon) : '') +
  h(tr(label)) +
  '</button>';
const check = (id, key, on, attr = '') =>
  '<label class="check"><input type="checkbox" id="' +
  id +
  '" ' +
  (on ? 'checked ' : '') +
  attr +
  '> ' +
  h(tr(key)) +
  '</label>';
const num = (id, label, v, unit = 'mm') =>
  '<label class="field">' +
  h(tr(label)) +
  '<span><input id="' +
  id +
  '" type="number" step="any" value="' +
  h(v) +
  '"><small>' +
  unit +
  '</small></span></label>';
const select = (id, key, values, val) =>
  '<label class="field">' +
  h(tr(key)) +
  '<select id="' +
  id +
  '">' +
  values
    .map((x) => '<option value="' + x + '" ' + (val === x ? 'selected' : '') + '>' + h(tr(x)) + '</option>')
    .join('') +
  '</select></label>';
let showProposal = true;
function silhouette(ev, d, thickness = state.settings.minT) {
  const faces = projectFaces(
    d,
    ev.parts,
    ev.parts.map(() => thickness),
    0.57,
    0.35,
  );
  const points = faces.flatMap((f) => f.points),
    xs = points.map((p) => p[0]),
    ys = points.map((p) => p[1]);
  const left = Math.min(...xs),
    top = Math.min(...ys);
  return (
    '<svg aria-hidden="true" viewBox="' +
    [left - 3, top - 3, Math.max(...xs) - left + 6, Math.max(...ys) - top + 6].join(' ') +
    '">' +
    faces.map((f) => {
      const points = (line) => line.map(([x, y]) => round(x) + ',' + round(y)).join(' ');
      const surface = f.type === 'edge' ? 'edge' : f.id.startsWith('R') ? 'roof' : 'wall';
      return '<polygon class="' + surface + '" points="' + points(f.points) + '"/>' +
        f.lines.map((l) => '<polyline points="' + points(l) + '"/>').join('');
    }).join('') +
    '</svg>'
  );
}
function visibleHouse() {
  return state.proposal && showProposal ? state.proposal : state;
}
function chatChoices() {
  if (selected) return '';
  const hints = visibleHouse().nextIdeas ?? [];
  if (!hints.length && state.proposal) return '';
  if (!hints.length)
    return btn('snow', 'addSnow', 'snow', 'chip') + btn('circuits', 'addCircuits', 'circuit', 'chip');
  return hints
    .map((hint, i) => '<button class="chip" id="nextIdea-' + i + '">' + h(bi(hint)) + '</button>')
    .join('');
}
function pitchCard() {
  const p = state.proposal;
  if (!p) return '';
  const pick = (proposed, ev) =>
    '<button class="silhouette" id="' +
    (proposed ? 'pick-proposal' : 'pick-current') +
    '" aria-pressed="' +
    (proposed === showProposal) +
    '">' +
    silhouette(ev, proposed ? p.design : state.design) +
    '<span>' +
    tr(proposed ? 'candidate' : 'compare') +
    '<small>' +
    tr('parts') +
    ' · ' +
    ev.parts.length +
    '</small></span></button>';
  return (
    '<section class="pitch"><span class="eyebrow">' +
    h(tr(p.study ? 'study' : 'idea')) +
    '</span><h3>' +
    h(bi(p.title)) +
    '</h3><p>' +
    h(bi(p.verdict)) +
    '</p>' +
    '<div class="compareShapes">' +
    pick(false, state.evaluation) +
    pick(true, p.evaluation) +
    '</div>' +
    '<details class="changeRecord"><summary>' + h(tr('changeRecord')) + '</summary>' + delta(p.delta) + '</details>' +
    '<div class="actions">' +
    (p.study ? '<p>' + h(tr('studyOnly')) + '</p>' : btn('accept', 'keepIdea', 'check', 'primary')) +
    btn('discardIdea', 'keepCurrent', '', 'minor') +
    btn('another', 'another', '', 'minor') +
    '</div></section>'
  );
}
function placementText(p) {
  const on = p.on === 'ground' ? tr('ground') : p.on;
  if (p.size)
    return (
      p.id + ' · ' + tr(p.size.length === 3 ? 'formDimensions' : 'flatDims') + ' ' + dims(p.size) + ' · ' + on
    );
  if (p.wasOn) return p.id + ' · ' + (p.wasOn === 'ground' ? tr('ground') : p.wasOn) + ' → ' + on;
  const moves = [];
  if (p.dx) moves.push(tr(p.dx > 0 ? 'moveRight' : 'moveLeft', { mm: dims([Math.abs(p.dx)]) }));
  if (p.dz) moves.push(tr(p.dz > 0 ? 'moveForward' : 'moveBack', { mm: dims([Math.abs(p.dz)]) }));
  return p.id + ' · ' + moves.join(', ') + ' · ' + on;
}
function delta(change) {
  if (!change) return '';
  const count = ([a, b]) => (a === b ? String(b ?? '—') : (a ?? '—') + ' → ' + (b ?? '—'));
  return (
    '<small class="delta">' +
    (change.placements ?? []).map((p) => h(placementText(p)) + '. ').join('') +
    (change.engraved?.length ? h(tr('changedEngraving', { ids: change.engraved.join(', ') })) + '. ' : '') +
    (change.count ? h(tr('parts')) + ' ' + count(change.count) + '. ' : '') +
    (change.added?.length ? h(tr('added')) + ' ' + change.added.join(', ') + '. ' : '') +
    (change.removed?.length ? h(tr('removed')) + ' ' + change.removed.join(', ') + '. ' : '') +
    (change.outside
      ? h(tr('changedOutside')) + ' ' + dims(change.outside[0]) + ' → ' + dims(change.outside[1]) + '. '
      : '') +
    (change.profile ? h(tr('newOutline')) + ' ' : '') +
    (change.parts.length
      ? h(tr('changeSizes')) +
        ' · ' +
        change.parts.map((p) => p.id + ' ' + dims(p.old) + ' → ' + dims(p.now)).join(', ')
      : h(tr('sameSize'))) +
    ' ' +
    h(tr('sheetCount', { food: count(change.food), laser: count(change.laser) })) +
    '.</small>'
  );
}
function stockFields(k) {
  const a = settingsDraft[k];
  const sizeRow = (row, i) =>
    '<div class="formgrid three">' +
    ['width', 'height', 'count']
      .map((key, j) =>
        num(
          k + '-' + i + '-' + key,
          ['stockWidth', 'stockHeight', 'count'][j],
          row[key],
          key === 'count' ? '' : 'mm',
        ),
      )
      .join('') +
    '</div>';
  return (
    '<fieldset><legend>' +
    h(tr(k === 'food' ? 'foodStock' : 'laserStock')) +
    '</legend>' +
    sizeRow(a, 0) +
    (a.extra || [])
      .map((b, i) => sizeRow(b, i + 1) + btn(k + '-remove-' + i, 'remove', '', 'minor'))
      .join('') +
    btn(k + '-add', 'addSize', '', 'minor') +
    '<button id="' +
    k +
    '-small" class="minor">' +
    h(tr('demoStack', { count: state.demoBoards[k].count, margin: state.demoBoards[k].margin })) +
    '</button>' +
    '<div class="formgrid">' +
    num(k + '-margin', 'margin', a.margin) +
    num(k + '-gap', 'gap', a.gap) +
    '</div>' +
    check(k + '-rotate', 'rotate', a.rotate) +
    '</fieldset>'
  );
}
function settingsForm() {
  const s = settingsDraft;
  return (
    '<div class="drawerBody" id="settings-body"><p>' +
    h(tr('units')) +
    '. ' +
    h(tr('sampleWarn')) +
    ' ' +
    h(tr('stockPolicy')) +
    '</p><div class="stockgrid">' +
    stockFields('food') +
    stockFields('laser') +
    '</div><div class="formgrid three">' +
    ['bedWidth', 'bedHeight', 'scale', 'minT', 'maxT', 'mockT']
      .map((k) => num(k, k, s[k], k === 'scale' ? '×' : 'mm'))
      .join('') +
    '</div><fieldset><legend>' +
    h(tr('detailLimits')) +
    '</legend><div class="formgrid">' +
    ['minDetail', 'cutClearance', 'minWeb', 'foodWeb'].map((k) => num(k, k, s[k])).join('') +
    '</div><div class="formgrid three">' +
    ['cut', 'engrave']
      .map(
        (k) =>
          '<label class="field">' +
          tr(k + 'Color') +
          '<span><i class="swatch" style="background:' +
          (/^#[0-9a-f]{6}$/i.test(s[k]) ? s[k] : '#888') +
          '"></i><input id="' +
          k +
          'Color" maxlength="7" value="' +
          h(s[k]) +
          '"></span></label>',
      )
      .join('') +
    select('mode', 'mode', ['unset', 'line', 'fill'], s.mode) +
    '</div></fieldset>' +
    '<fieldset><legend>' +
    h(tr('titleBlock')) +
    '</legend><div class="formgrid">' +
    ['projectName', 'drawnBy']
      .map(
        (key) =>
          '<label class="field">' +
          h(tr(key)) +
          '<span><input id="' +
          key +
          '" maxlength="32" value="' +
          h(s[key] || '') +
          '"></span></label>',
      )
      .join('') +
    '</div></fieldset>' +
    check('confirmed', 'confirmed', s.confirmed) +
    check('layersConfirmed', 'layersConfirmed', s.layersConfirmed) +
    '<div class="actions">' +
    btn('saveSettings', 'saveSettings', 'check', 'primary') +
    (notice?.bad &&
    [
      'stockSmall',
      'addSheet',
      'bearing',
      'detail',
      'clearance',
      'fragile',
      'formEdge',
      'formNarrow',
      'profileWeb',
      'crestValley',
      'crestPeak',
      'braceEdge',
      'braceContact',
    ].includes(notice.code)
      ? btn('fixedStock', 'fixedStock', '', 'minor')
      : '') +
    btn('discard', 'cancel', '', 'minor') +
    '</div></div>'
  );
}
function manualForm() {
  const d = designDraft;
  return (
    '<div class="manualForm"><div class="formgrid">' +
    select(
      'd-profile',
      'roofline',
      [...Object.keys(roofProfiles), ...(profileName(d) === 'drawnRoof' ? ['drawnRoof'] : [])],
      profileName(d),
    ) +
    select('d-secret', 'secret', secrets, d.secret ?? 'none') +
    dimensions.map((k) => num('d-' + k, k, d[k])).join('') +
    '</div><div class="formgrid">' +
    Object.entries(motifs)
      .map(([k, vals]) =>
        select(
          'd-' + k,
          k,
          vals.filter((v) => v !== 'sketchMotif' || d.sketchMarks?.some((m) => m.target === k)),
          k === 'rear' ? (d.rear ?? 'rearWindow') : d[k],
        ),
      )
      .join('') +
    '</div>' +
    [...(d.forms ?? []), ...(d.silhouettes ?? [])]
      .map(
        (item) =>
          '<fieldset><legend>' +
          h(item.id + ' · ' + (bi(item.name) || tr('editAddition'))) +
          '</legend><div class="formgrid">' +
          ['x', 'z', 'width', ...('depth' in item ? ['depth'] : []), 'height']
            .map((k) =>
              num(
                item.id + '-' + k,
                {
                  x: 'positionX',
                  z: 'positionZ',
                  width: 'partWidth',
                  depth: 'partDepth',
                  height: 'partHeight',
                }[k],
                item[k],
              ),
            )
            .join('') +
          '</div></fieldset>',
      )
      .join('') +
    check('d-opening', 'opening', d.opening) +
    btn('apply', 'apply', 'check', 'primary') +
    '</div>'
  );
}
function badge() {
  return (
    '<span class="statusdot"></span>' +
    h(tr(state.settings.confirmed && state.settings.layersConfirmed ? 'measured' : 'demo'))
  );
}
function hasModel() {
  return state.proposal || state.history.at(-1)?.event !== 'initial';
}

function header() {
  const active = steps.findIndex(([id]) => id === page);
  const links = steps.map(([id, label], index) => {
    const current = index === active;
    const complete = index < active;
    const unavailable = (index > 0 && (!hasModel() || selected)) || (id === 'files' && state.proposal);
    return `<button id="step-${id}" ${current ? 'aria-current="step"' : ''}
      ${unavailable || turnId ? 'disabled' : ''}>
      <span class="stepIndex">${complete ? ico('check', 16) : index + 1}</span>${h(tr(label))}
    </button>`;
  }).join('<span class="connector"></span>');
  return `<header class="mast"><div class="wrap mastinner">
    <button id="home" class="brand" ${turnId ? 'disabled' : ''}><img src="/icon.svg" width="38" height="42" alt="">${h(tr('title'))}</button>
    <nav class="steps" aria-label="${h(tr('steps'))}">${links}</nav>
    <div class="utilities">
      <button id="help" aria-label="${tr('help')}" title="${tr('help')}">${ico('help', 21)}<span>${tr('help')}</span></button>
      <div class="lang" role="group" aria-label="Suomi / English">${['fi', 'en'].map((l) =>
        `<button id="${l}" lang="${l}" aria-label="${l === 'fi' ? 'Suomi' : 'English'}" aria-pressed="${lang === l}">${l.toUpperCase()}</button>`).join('')}</div>
    </div>
  </div></header>
  <dialog id="instructions" aria-labelledby="helpTitle">
    <div class="cardHead"><h2 id="helpTitle">${tr('help')}</h2>
      <button id="closeHelp" aria-label="${tr('close')}">${ico('cross', 22)}</button></div>
    <ol>${steps.map(([, label, detail]) =>
      `<li><b>${tr(label)}</b><p>${tr(detail)}</p></li>`).join('')}</ol>
  </dialog>`;
}

function gallery() {
  const examples = [
    ['example', 'robotHouse'], ['sharkArchive', 'finHouse'],
    ['archive', 'starHouse'], ['starWorks', 'launchHouse'],
  ];
  return `<section class="gallery">
    <h2>${tr('gallery')}</h2>
    <div class="examples">${examples.map(([id, key]) =>
      `<button id="${id}" class="example" title="${tr('instant')}">
        <span class="mini">${exampleDrawings[id]}</span>
        <span>${tr(key)}</span>${ico('right', 19)}
      </button>`).join('')}</div>
  </section>`;
}

function drawingPage() {
  const input = '<input hidden type="file" id="upload" accept="image/png,image/jpeg,image/webp">';
  if (selected) {
    return `${input}
      <section class="review">
        <div class="previewPaper"><img id="sketch-img" src="${selected.src}" alt="${tr('ownSketch')}"></div>
        <div class="brief">
          <h1>${tr('previewDrawing')}</h1>
          <div class="filename">${ico('file')}<span>${h(selected.name)}</span></div>
          <div class="actions fileActions">
            ${btn('choose','changeImage','upload','minor')}
            ${btn('removeImage','removeImage','cross','minor')}
          </div>
          <label for="request">${tr('wishes')} <span>(${tr('optionalField')})</span></label>
          <textarea id="request" rows="3" maxlength="1500" placeholder="${tr('wishHint')}">${h(brief)}</textarea>
          <details class="permissions"><summary>${tr('editOptions')}</summary>${check('allowHole','allowHole',allowHole)}</details>
          ${turnId ? progress() : `<p class="hint">${tr('startHint')}</p>
            ${btn('submit','submit','cube','primary large', reading ? 'disabled' : '')}`}
        </div>
      </section>
      ${turnId ? '' : toolsPanel()}`;
  }
  return `${input}
    <section class="hero">
      <div class="welcome">
        <h1>${tr('heroStart')} <em>${tr('heroEnd')}</em></h1>
        <p>${tr('heroIntro')}</p>
        <button id="choose" class="drop" ${reading ? 'disabled' : ''}>
          <span class="primary large">${ico('upload',21)}${tr('choose')}</span>
          <span class="dropHint">${tr('dropHint')}</span>
          <span class="formats">${tr('imageHint')}</span>
        </button>
        ${hasModel() ? btn('resume','resume','undo','resume') : ''}
      </div>
      <img class="heroArt" src="/workshop.webp" alt="" width="1448" height="1086" fetchpriority="high">
    </section>
    ${state.proposal ? '' : gallery()}`;
}

function progress() {
  return `<div class="progress">
    <span class="spinner" aria-hidden="true"></span>
    <div role="status"><b id="progressLabel">${tr(working)}</b>
    <p>${tr('modelInProgress')}</p></div>
    ${btn('stop', stopping ? 'stopping' : 'stopTurn', 'cross', 'stop', stopping ? 'disabled' : '')}
  </div>`;
}

function toolsPanel() {
  return `<div class="tools">
    ${!state.proposal && page !== 'files' ? `<section class="card drawer"><button id="toggleManual" aria-expanded="${manual}"><span>${ico('edit', 21)}<b>${h(tr('manual'))}</b></span>${ico('arrow')}</button>${manual ? manualForm() : ''}</section>` : ''}
    <section class="card drawer"><button id="toggleSheets" aria-expanded="${drawer}"><span>${ico('ruler', 21)}<b>${h(tr('sheets'))}</b><small>${badge()}</small></span>${ico('arrow')}</button>${drawer ? settingsForm() : ''}</section>
  </div>`;
}

function sketchCard(displayed) {
  const sketch = displayed.image;
  const sketchLabel = tr(sketch === '/example.png' ? 'example' : 'original');
  const history = sketch === state.image ? state.history : [];
  const entry = (r) => `
    ${r.request ? '<p class="userline">' + h(bi(r.request)) + '</p>' : ''}
    <div class="minute"><b>${h(tr('inspectorName'))}</b><p>${h(bi(r.verdict))}</p>
      ${r.delta ? '<details class="changeRecord"><summary>' + h(tr('changeRecord')) + '</summary>' + delta(r.delta) + '</details>' : ''}
    </div>`;
  return `<article class="card sketchCard">
    <details class="source" open>
      <summary>${h(sketchLabel)}</summary>
      <div class="sketchPaper"><img id="sketch-img" src="${h(sketch)}" alt="${h(sketchLabel)}"></div>
    </details>
    <div class="chat">
      <div class="chatTitle">${ico('chat', 20)}<h2>${h(tr('inspector'))}</h2></div>
      ${history.length > 1 ? `<details class="earlier"><summary>${tr('earlier')}</summary>
        <div class="log">${history.slice(0, -1).map(entry).join('')}</div></details>` : ''}
      ${history.length ? entry(history.at(-1)) : ''}
      <div class="choices">${chatChoices()}</div>
      <label class="sr" for="request">${h(tr('requestLabel'))}</label>
      <textarea rows="3" maxlength="1500" id="request" placeholder="${h(tr('placeholder'))}">${h(request)}</textarea>
      <div class="actions">${btn('revise','sendChanges','send','primary', request.trim() ? '' : 'disabled')}${btn('undo','undo','undo','minor', state.canUndo && !state.proposal ? '' : 'disabled')}</div>
      <details class="permissions"><summary>${tr('editOptions')}</summary>${check('allowResize', 'resize', allowResize)}${check('allowHole', 'allowHole', allowHole)}</details>
      ${btn('surprise','surprise','snow','surprise')}
    </div>
  </article>`;
}

function modelCard(displayed) {
  const ev = displayed.evaluation, s = state.settings, flat = view === 'flat';
  return `<article class="card modelCard">
    ${pitchCard()}${ev.issue ? '<p class="fitIssue">' + h(tr(ev.issue.code, ev.issue.args)) + '</p>' : ''}
    <div class="viewTabs">${['assembled','exploded','flat'].map((v,i) =>
      btn(v, v, ['cube','explode','flat'][i], 'tab', 'aria-pressed="' + (view === v) + '"')).join('')}</div>
    <div class="board ${flat ? 'flat' : ''}">
    <div id="viewport">${flat ? (ev[kind].length ? flatView(ev, s, kind, sheet, showCut, showMark) : '<p>' + h(tr('noLayout')) + '</p>') : ''}</div></div>
    <div class="modelTools">${flat ? '<div class="actions">' + ['food', 'laser'].map((k) => btn('stock-' + k, k, '', 'tab', 'aria-pressed="' + (k === kind) + '"')).join('') + '<select id="sheet" aria-label="' + tr('sheet') + '">' + ev[kind].map((board, i) => '<option value="' + i + '" ' + (sheet === i ? 'selected' : '') + '>' + tr('sheet') + ' ' + (i + 1) + ' / ' + ev[kind].length + ' · ' + dims([board.width, board.height]) + '</option>').join('') + '</select></div>' + check('showCut', 'cut', showCut) + check('showMark', 'engrave', showMark) : '<span>' + ico('orbit') + h(tr('orbit')) + '</span><button class="iconBtn" id="resetView" title="' + tr('resetView') + '" aria-label="' + tr('resetView') + '">' + ico('reset') + '</button>'}</div>
    <div class="metrics"><div><span>${h(tr('parts'))}</span><b>${mono(ev.parts.length)}</b></div><div><span>${h(tr('foodStock'))}</span><b>${ev.food.length ? mono(ev.food.length) : '—'}</b></div><div><span>${h(tr('laserStock'))}</span><b>${ev.laser.length ? mono(ev.laser.length) : '—'}</b></div></div>
    ${displayed.otherTitle && (!state.proposal || showProposal) ? '<div class="otherDesign"><button id="alternative" class="minor">' + ico('cube') + h(tr('compareOther', { title: bi(displayed.otherTitle) })) + '</button></div>' : ''}
    <div class="observations"><div><b>${h(tr('features'))}</b><p>${h(bi(displayed.features))}</p></div><div><b>${h(tr('assumptions'))}</b><p>${h(bi(displayed.assumptions))}</p></div></div>
    <details class="modelDetails"><summary>${h(tr('modelInfo'))}</summary>${select('thickness', 'thickness', ['thin', 'nominal', 'thick', 'mixed', 'mock'], thickness)}<p>${h(bi(displayed.title))}</p><p>${h(tr('outside'))} · ${dims(ev.structure.low)} – ${dims(ev.structure.high)}</p><p>${h(tr('body'))} · ${ev.structure.body ? dims(ev.structure.body) : '—'}</p><p>${h(tr('laser'))} · ${dims(ev.structure.mockOutside)}</p><p>${h(tr('tolerance'))} · ${h(tr('minOverhang'))} ${ev.structure.food.overhang == null ? '—' : round(ev.structure.food.overhang) + ' mm'}. ${h(tr('fitNote'))}</p><table><thead><tr><th>ID</th><th>${tr('parts')}</th><th>${tr('flatDims')}</th></tr></thead><tbody>${ev.parts.map((p) => '<tr><td>' + p.id + '</td><td>' + h(partName(lang, p)) + '</td><td>' + dims([p.w, p.h]) + '</td></tr>').join('')}</tbody></table></details>
  </article>`;
}

function modelPage() {
  const displayed = visibleHouse();
  return `<div class="pageTitle">
    <div><h1>${state.proposal ? tr('reviewModel') : h(bi(displayed.title) || tr('modelHeading'))}</h1>
      <span class="revision">${tr('revision')} ${mono(state.revision)}</span></div>
    <div class="actions">${btn('newDrawing','newDrawing','plus','secondary')}
      ${state.proposal ? '' : btn('openFiles','openFiles','right','primary')}</div>
  </div>
  ${turnId ? progress() : ''}
  <section class="workgrid">${sketchCard(displayed)}${modelCard(displayed)}</section>
  ${toolsPanel()}
  <dialog id="newIdea" aria-labelledby="ideaTitle">
    <h2 id="ideaTitle">${tr('askIdea')}</h2>
    <p>${tr('ideaHint')}</p>
    <div class="actions">
      ${btn('closeIdea', 'close', '', 'secondary')}
      ${btn('confirmSurprise', 'createIdea', 'snow', 'primary')}
    </div>
  </dialog>`;
}

function filesPage() {
  const ready = state.settings.confirmed && state.settings.layersConfirmed;
  return `<div class="pageTitle">
    <div><h1>${tr('filesHeading')}</h1><p>${tr('filesIntro')}</p></div>
    ${btn('returnModel','returnModel','left','secondary')}
  </div>
  <section class="permit"><div class="permitSeal">${ico('stamp', 32)}</div>
    <div><h2>${tr('permitTitle')}</h2><p>${tr('permitHint')}</p>${check('guide','icing',guide)}</div>
    <div>${btn('permit', ready ? 'permit' : 'checkMeasurements', ready ? 'download' : 'ruler', 'primary')}
      ${download ? '<a class="download" href="/api/download" download>' + ico('download') + h(tr('download')) + '</a>' : ''}</div>
  </section>
  ${toolsPanel()}
  ${modelCard(state)}`;
}

function render() {
  document.documentElement.lang = lang;
  document.title = tr('title');
  const message = notice ? tr(notice.code, notice.args) : '';
  const content = page === 'drawing' ? drawingPage() : page === 'files' ? filesPage() : modelPage();
  app.innerHTML = `${header()}<div class="wrap content ${page}">${content}</div>
    <div id="notice" role="status" aria-live="polite" class="${message || (working && !turnId) ? 'visible ' : ''}${notice?.bad ? 'bad' : ''}">${h(turnId ? '' : working ? tr(working) : message)}${message && !working ? '<button id="dismiss" aria-label="' + h(tr('close')) + '">×</button>' : ''}</div>`;
  const banner = el('notice');
  if (drawer && el('toggleSheets')) el('toggleSheets').after(banner);
  else if (selected) app.querySelector('.brief').append(banner);
  else if (el('choose')) el('choose').after(banner);
  else app.querySelector('.pageTitle').after(banner);
  // Keep the 3D canvas and its GPU resources when only the surrounding controls changed.
  const host = el('viewport');
  const { design, evaluation } = visibleHouse();
  const inputs = [design, evaluation, state.settings, view, thickness, angles, tr('orbit')];
  if (host && view !== 'flat' && viewer && inputs.every((v, i) => v === viewer.inputs[i])) {
    host.replaceWith(viewer.host);
  } else {
    viewer?.dispose();
    viewer = host && view !== 'flat' ? { host, inputs, dispose: modelView(host, ...inputs) } : null;
  }
  bind();
}
const el = (id) => document.getElementById(id);
function click(id, fn) {
  el(id)?.addEventListener('click', fn);
}
function message(code, bad = false, args = {}) {
  notice = { code, bad, args };
  render();
  el('notice').scrollIntoView({ block: 'nearest' });
}
function setPage(next) {
  page = next;
  history.replaceState(null, '', page === 'drawing' ? location.pathname : '#' + page);
  drawer = manual = false;
  sheet = 0;
  view = next === 'files' ? 'flat' : 'assembled';
  if (next === 'files') kind = 'food';
  allowHole = allowResize = false;
}

function navigate(next) {
  if (working) return;
  if (dirty) return message('dirty', true);
  if (next === page) return;
  notice = null;
  setPage(next);
  render();
  window.scrollTo(0, 0);
  document.querySelector('h1')?.focus({ preventScroll: true });
}

async function chooseImage(file) {
  if (!file || working || reading) return;
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024)
    return message('imageError', true);
  reading = true;
  notice = null;
  render();
  try {
    const bitmap = await createImageBitmap(file);
    const area = bitmap.width * bitmap.height;
    bitmap.close();
    if (area > 16000000) throw Error();
    const src = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
    selected = { src, name: file.name };
  } catch {
    notice = { code: 'imageError', bad: true };
  } finally {
    reading = false;
    render();
  }
  if (selected) {
    window.scrollTo(0, 0);
    document.querySelector('h1')?.focus({ preventScroll: true });
  }
}

async function cancelTurn() {
  if (!turnId || stopping) return;
  const id = turnId;
  stopping = true;
  el('stop').disabled = true;
  el('stop').textContent = tr('stopping');
  try {
    const response = await fetch('/api/cancel', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ turnId: id }),
    });
    if (!response.ok) throw Error();
  } catch {
    if (turnId !== id) return;
    stopping = false;
    el('stop').disabled = false;
    el('stop').textContent = tr('stopTurn');
    el('progressLabel').textContent = tr('cancelFailed');
  }
}

async function action(route, payload, success) {
  if (working || reading) return;
  const inspectTurn = route === 'turn' || route === 'surprise';
  if (inspectTurn) {
    turnId = crypto.randomUUID();
    payload.turnId = turnId;
    if (state.proposal) payload.fromCurrent = !showProposal;
  }
  working = route === 'permit' ? 'packing' : 'working';
  notice = null;
  render();
  if (turnId) app.querySelector('.progress').scrollIntoView({ block: 'nearest' });
  let listening = true;
  let focusModel = false;
  const reportProgress = async () => {
    try {
      const response = await fetch('/api/progress');
      if (!response.ok) return;
      const { stage, repairAttempt } = await response.json();
      const label = stage === 'drawing' ? 'drawingStage' : stage;
      if (listening && ['drawing', 'repairing', 'reviewing'].includes(stage)) {
        working = label;
        const status = stage === 'repairing' ? tr('fitAttempt', { n: repairAttempt }) : tr(label);
        if (el('progressLabel').textContent !== status) el('progressLabel').textContent = status;
      }
    } catch {
      /* The turn itself owns connection errors. */
    }
  };
  const timer = inspectTurn ? setInterval(reportProgress, 2000) : null;
  try {
    const response = await fetch('/api/' + route, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ seq: state.seq, lang, ...payload }),
    });
    const result = await response.json();
    if (!response.ok || result.code === 'cancelled') {
      notice = { code: result.code, args: result.args, bad: result.code !== 'cancelled' };
      return;
    }
    state = result;
    if (state.proposal) showProposal = true;
    download = result.download || '';
    settingsDraft = structuredClone(state.settings);
    designDraft = structuredClone(state.design);
    dirty = false;
    if (inspectTurn || route === 'example' || route === 'manual') {
      focusModel = page !== 'model' || inspectTurn;
      setPage('model');
      selected = null;
      brief = request = '';
      allowHole = false;
      allowResize = false;
    }
    if (route === 'settings') drawer = false;
    if (route === 'manual') manual = false;
    if (route === 'permit') {
      const a = document.createElement('a');
      a.href = result.download;
      a.download = result.name;
      a.click();
    }
    notice = success ? { code: success } : null;
    sheet = 0;
  } catch {
    notice = { code: 'invalid', bad: true };
  } finally {
    listening = false;
    clearInterval(timer);
    working = '';
    turnId = null;
    stopping = false;
    render();
    if (focusModel) {
      window.scrollTo(0, 0);
      document.querySelector('h1')?.focus({ preventScroll: true });
    } else if (notice) el('notice').scrollIntoView({ block: 'nearest' });
  }
}
function bind() {
  document.querySelector('h1')?.setAttribute('tabindex', '-1');
  click('help', () => el('instructions').showModal());
  click('closeHelp', () => el('instructions').close());
  click('stop', cancelTurn);
  for (const [step] of steps) click('step-' + step, () => navigate(step));
  for (const id of ['resume', 'returnModel']) click(id, () => navigate('model'));
  for (const id of ['home', 'newDrawing']) click(id, () => navigate('drawing'));
  click('openFiles', () => navigate('files'));
  for (const l of ['fi', 'en'])
    click(l, () => {
      lang = l;
      localStorage.setItem('desk-language', l);
      render();
    });
  for (const v of ['assembled', 'exploded', 'flat'])
    click(v, () => {
      view = v;
      render();
    });
  click('resetView', () => {
    angles = { yaw: 0.67, pitch: 0.42 };
    render();
  });
  click('dismiss', () => {
    notice = null;
    render();
  });
  for (const k of ['food', 'laser'])
    click('stock-' + k, () => {
      kind = k;
      sheet = 0;
      render();
    });
  if (el('sheet'))
    el('sheet').onchange = (e) => {
      sheet = Number(e.target.value);
      render();
    };
  for (const [id, fn] of [
    ['showCut', (v) => (showCut = v)],
    ['showMark', (v) => (showMark = v)],
    ['allowResize', (v) => (allowResize = v)],
    ['allowHole', (v) => (allowHole = v)],
    ['guide', (v) => (guide = v)],
  ])
    if (el(id))
      el(id).onchange = (e) => {
        fn(e.target.checked);
        if (id.startsWith('show')) render();
      };
  if (el('thickness')) el('thickness').onchange = (e) => {
    thickness = e.target.value;
    render();
    app.querySelector('.modelDetails').open = true;
  };
  if (el('request')) el('request').oninput = (e) => {
    if (selected) brief = e.target.value;
    else {
      request = e.target.value;
      el('revise').disabled = !request.trim();
    }
  };
  click('choose', () => el('upload').click());
  click('removeImage', () => {
    if (dirty) return message('dirty', true);
    selected = null;
    brief = '';
    allowHole = false;
    manual = false;
    notice = null;
    render();
    el('choose').focus();
  });
  if (el('upload')) el('upload').onchange = (e) => chooseImage(e.target.files[0]);
  const drop = app.querySelector('.drop, .previewPaper');
  if (drop) {
    drop.ondragover = (e) => {
      e.preventDefault();
      if (!working && !reading) drop.classList.add('dragging');
    };
    drop.ondragleave = () => drop.classList.remove('dragging');
    drop.ondrop = (e) => {
      e.preventDefault();
      drop.classList.remove('dragging');
      chooseImage(e.dataTransfer.files[0]);
    };
  }
  const clean = (fn) => () => (dirty ? message('dirty', true) : fn());
  click('submit', clean(() => {
    if (!selected) return message('chooseDrawing', true);
    return action('turn', { first: true, image: selected.src, request: brief.trim(), allowHole });
  }));
  click('revise', clean(() => {
    if (!request.trim()) return message('empty', true);
    return action('turn', { request, allowResize, allowHole });
  }));
  for (const [i, hint] of (visibleHouse().nextIdeas ?? []).entries())
    click(
      'nextIdea-' + i,
      clean(() => {
        if (selected) return message('pendingImage', true);
        // The suggestion is editable before it becomes the child's request.
        request = bi(hint);
        el('request').value = request;
        el('revise').disabled = false;
        el('request').focus();
      }),
    );
  for (const k of ['snow', 'circuits'])
    click(
      k,
      clean(() =>
        selected ? message('pendingImage', true) : action('manual', { choice: k }, 'localChoice'),
      ),
    );
  click(
    'undo',
    clean(() => action('undo', {}, 'undoDone')),
  );
  click(
    'example',
    clean(() => action('example', {}, 'localExample')),
  );
  click(
    'archive',
    clean(() => action('example', { variant: 'star-radar' }, 'localExample')),
  );
  click(
    'starWorks',
    clean(() => action('example', { variant: 'star-works' }, 'localExample')),
  );
  click(
    'sharkArchive',
    clean(() => action('example', { variant: 'shark-fountain' }, 'localExample')),
  );
  click('toggleManual', () => {
    manual = !manual;
    render();
  });
  click('toggleSheets', () => {
    drawer = !drawer;
    render();
  });
  click(
    'permit',
    clean(() => {
      if (state.proposal) return message('chooseIdea', true);
      if (!state.settings.confirmed || !state.settings.layersConfirmed) {
        drawer = true;
        message('confirmError');
        el('toggleSheets').scrollIntoView({ block: 'start' });
        return;
      }
      if (selected) return message('pendingImage', true);
      return action('permit', { guide }, 'issued');
    }),
  );
  for (const id of ['surprise', 'another'])
    click(id, clean(() => el('newIdea').showModal()));
  click('closeIdea', () => el('newIdea').close());
  click('confirmSurprise', () => action('surprise', {}));
  click(
    'alternative',
    clean(() => (selected ? message('pendingImage', true) : action('alternative', {}))),
  );
  click('accept', () => action('accept', {}, 'ideaKept'));
  click('discardIdea', () => action('discard', {}, 'ideaClosed'));
  for (const id of ['pick-proposal', 'pick-current'])
    click(id, () => {
      showProposal = id === 'pick-proposal';
      sheet = 0;
      render();
    });
  if (el('apply')) {
    for (const item of [...(designDraft.forms ?? []), ...(designDraft.silhouettes ?? [])])
      for (const k of ['x', 'z', 'width', 'depth', 'height'])
        if (el(item.id + '-' + k))
          el(item.id + '-' + k).oninput = (e) => {
            item[k] = e.target.valueAsNumber;
          };
    el('d-profile').onchange = (e) => {
      designDraft.roofline = structuredClone(roofProfiles[e.target.value] ?? state.design.roofline);
    };
    el('d-secret').onchange = (e) => {
      designDraft.secret = e.target.value;
    };
    for (const k of [...dimensions, ...Object.keys(motifs), 'opening'])
      el('d-' + k).oninput = (e) => {
        designDraft[k] =
          k === 'opening'
            ? e.target.checked
            : dimensions.includes(k)
              ? e.target.valueAsNumber
              : e.target.value;
      };
    click(
      'apply',
      clean(() => action('manual', { design: designDraft, image: selected?.src }, 'manualSaved')),
    );
  }
  if (el('settings-body')) {
    function field(id, obj, key, group) {
      const input = el(id);
      input.oninput = () => {
        obj[key] =
          input.type === 'checkbox'
            ? input.checked
            : input.type === 'number'
              ? input.valueAsNumber
              : input.value;
        dirty = true;
        if (group) {
          settingsDraft[group] = false;
          el(group).checked = false;
        }
      };
    }
    for (const k of ['food', 'laser']) {
      const a = settingsDraft[k];
      [a, ...(a.extra || [])].forEach((row, i) => {
        for (const key of ['width', 'height', 'count']) field(k + '-' + i + '-' + key, row, key, 'confirmed');
        if (i)
          click(k + '-remove-' + (i - 1), () => {
            a.extra.splice(i - 1, 1);
            dirty = true;
            settingsDraft.confirmed = false;
            render();
          });
      });
      click(k + '-small', () => {
        const { width, height, count, margin } = state.demoBoards[k];
        Object.assign(a, { width, height, count, margin });
        settingsDraft.confirmed = false;
        dirty = true;
        render();
      });
      click(k + '-add', () => {
        a.extra ??= [];
        if (a.extra.length < 4) a.extra.push({ width: a.width, height: a.height, count: 1 });
        dirty = true;
        settingsDraft.confirmed = false;
        render();
      });
      for (const key of ['margin', 'gap', 'rotate']) field(k + '-' + key, a, key, 'confirmed');
    }
    for (const key of ['bedWidth', 'bedHeight', 'scale', 'minT', 'maxT', 'mockT'])
      field(key, settingsDraft, key, 'confirmed');
    for (const key of ['minDetail', 'cutClearance', 'minWeb', 'foodWeb', 'mode', 'cut', 'engrave'])
      field(['cut', 'engrave'].includes(key) ? key + 'Color' : key, settingsDraft, key, 'layersConfirmed');
    for (const key of ['confirmed', 'layersConfirmed', 'projectName', 'drawnBy'])
      field(key, settingsDraft, key);
    click('fixedStock', () =>
      action('settings', { settings: settingsDraft, fixedStock: true }, 'settingsSaved'),
    );
    click('saveSettings', () => action('settings', { settings: settingsDraft }, 'settingsSaved'));
    click('discard', () => {
      settingsDraft = structuredClone(state.settings);
      dirty = false;
      drawer = false;
      notice = null;
      render();
    });
  }
  if (working || reading) {
    for (const control of app.querySelectorAll('button,input,textarea,select')) {
      if (control.matches('#fi, #en, #help, #closeHelp, #stop')) continue;
      if (turnId && control.matches('.tab, #sheet, #showCut, #showMark, #thickness, #resetView')) continue;
      control.disabled = true;
    }
  }
}
try {
  const [res, examples] = await Promise.all([fetch('/api/state'), fetch('/api/examples')]);
  if (!res.ok || !examples.ok) throw Error();
  state = await res.json();
  exampleDrawings = Object.fromEntries(Object.entries(await examples.json()).map(([key, design]) =>
    [key, silhouette({ parts: panels(design) }, design, 7)]));
  if (hasModel() && ['#model', '#files'].includes(location.hash)) {
    setPage(location.hash === '#files' && !state.proposal ? 'files' : 'model');
  }
  settingsDraft = structuredClone(state.settings);
  designDraft = structuredClone(state.design);
  render();
} catch (e) {
  app.textContent = tr('invalid');
  console.error(e);
}
