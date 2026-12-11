import { t, partName } from './strings.js';
import { round, dimensions, motifs, roofProfiles, profileName, secrets } from './geometry.js';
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
  dispose,
  working = '',
  notice = null,
  selected = null,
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
function silhouette(ev, d) {
  const faces = projectFaces(
    d,
    ev.parts,
    ev.parts.map(() => state.settings.minT),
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
    faces.map((f) => '<polygon points="' + f.points.map(([x, y]) => x + ',' + y).join(' ') + '"/>').join('') +
    '</svg>'
  );
}
function visibleHouse() {
  return state.proposal && showProposal ? state.proposal : state;
}
function chatChoices() {
  if (selected) return '';
  const hints = visibleHouse().nextIdeas ?? [];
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
    delta(p.delta) +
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
function render() {
  dispose?.();
  dispose = null;
  document.documentElement.lang = lang;
  document.title = tr('title');
  const displayed = visibleHouse();
  const ev = displayed.evaluation,
    s = state.settings,
    flat = view === 'flat',
    sketchSrc = selected || displayed.image;
  const message = notice ? tr(notice.code, notice.args) : '';
  app.innerHTML = `
    <header class="mast"><div class="wrap mastinner"><div class="brand"><img src="/icon.svg" width="32" height="37" alt=""><span>${h(tr('office'))}</span></div><div class="lang" aria-label="Suomi / English"><button id="fi" lang="fi" aria-pressed="${lang === 'fi'}">FI</button><button id="en" lang="en" aria-pressed="${lang === 'en'}">EN</button></div></div></header>
    <div class="wrap"><div class="pageTitle"><div><div class="eyebrow"><span class="dash"></span>${h(tr('desk'))}</div><h1>${h(tr('title'))}</h1><p>${h(tr('intro'))}</p></div><div class="fileStamp"><strong>PP–007</strong><span>${h(tr('case'))}</span></div></div>
    <section class="workgrid"><article class="card sketchCard"><div class="cardHead"><h2>${h(tr('sketch'))}</h2></div>
    <div class="sketchBody"><div class="sketchPaper"><img id="sketch-img" src="${h(sketchSrc)}" alt="${h(tr(sketchSrc === '/example.png' ? 'example' : 'ownSketch'))}"><span class="tape"></span><span class="photoCaption">${h(tr(sketchSrc === '/example.png' ? 'example' : 'ownSketch'))}</span></div>
    <div class="actions">${btn('submit', 'submit', 'upload', 'primary')}${btn('choose', 'choose', '', 'minor')}<input hidden type="file" id="upload" accept="image/png,image/jpeg,image/webp"></div>
    <small class="hint">${h(tr('imageHint'))} · ${h(tr('codexNote'))}</small></div>
    <div class="chat"><div class="chatTitle">${ico('chat')}<h3>${h(tr('inspector'))}</h3></div><div class="log">${state.history.map((r) => `${r.request ? '<p class="userline"><b>' + h(tr('you')) + '</b> ' + h(bi(r.request)) + '</p>' : ''}<div class="minute"><span class="insignia">M</span><div><b>${h(tr('inspectorName'))}</b><p>${h(bi(r.verdict))}</p>${r.delta ? '<details class="changeRecord"><summary>' + h(tr('changeRecord')) + '</summary>' + delta(r.delta) + '</details>' : ''}</div></div>`).join('')}</div>
    <div class="choices">${chatChoices()}${btn('surprise', 'surprise', 'snow', 'chip surprise')}</div>
    <label class="sr" for="request">${h(tr('requestLabel'))}</label><textarea rows="2" maxlength="1500" id="request" placeholder="${h(tr(selected || state.history.at(-1)?.event === 'initial' ? 'sketchBrief' : 'placeholder'))}">${h(request)}</textarea>
    <div class="actions">${btn('revise', 'request', 'chat', 'secondary')}${btn('undo', 'undo', 'undo', 'minor', state.canUndo ? '' : 'disabled')}</div>
    <details class="permissions"><summary>${h(tr('resize'))} / ${h(tr('opening'))}</summary>${check('allowResize', 'resize', allowResize)}${check('allowHole', 'allowHole', allowHole)}</details></div></article>
    <article class="card modelCard"><div class="cardHead"><h2>${h(tr('model'))}</h2><span class="folio">${h(tr('revision'))} ${mono(state.revision)}</span></div>
    ${pitchCard()}${ev.issue ? '<p class="fitIssue">' + h(tr(ev.issue.code, ev.issue.args)) + '</p>' : ''}<div class="viewTabs">${['assembled', 'exploded', 'flat'].map((v, i) => btn(v, v, ['cube', 'explode', 'flat'][i], 'tab', 'aria-pressed="' + (view === v) + '"')).join('')}</div>
    <div class="board"><div class="boardTag">PP–007 <span>/</span> R${mono(state.revision)}</div><span class="reg tl"></span><span class="reg tr"></span><span class="reg bl"></span><span class="reg br"></span>
    <div id="viewport">${flat ? (ev[kind].length ? flatView(ev, s, kind, sheet, showCut, showMark) : '<p>' + h(tr('noLayout')) + '</p>') : ''}</div></div>
    <div class="modelTools">${flat ? '<div class="actions">' + ['food', 'laser'].map((k) => btn('stock-' + k, k, '', 'tab', 'aria-pressed="' + (k === kind) + '"')).join('') + '<select id="sheet" aria-label="' + tr('sheet') + '">' + ev[kind].map((board, i) => '<option value="' + i + '" ' + (sheet === i ? 'selected' : '') + '>' + tr('sheet') + ' ' + (i + 1) + ' / ' + ev[kind].length + ' · ' + dims([board.width, board.height]) + '</option>').join('') + '</select></div>' + check('showCut', 'cut', showCut) + check('showMark', 'engrave', showMark) : '<span>' + ico('orbit') + h(tr('orbit')) + '</span><button class="iconBtn" id="resetView" title="' + tr('resetView') + '" aria-label="' + tr('resetView') + '">' + ico('reset') + '</button>'}</div>
    <div class="metrics"><div><span>${h(tr('parts'))}</span><b>${mono(ev.parts.length)}</b></div><div><span>${h(tr('foodStock'))}</span><b>${ev.food.length ? mono(ev.food.length) : '—'}</b></div><div><span>${h(tr('laserStock'))}</span><b>${ev.laser.length ? mono(ev.laser.length) : '—'}</b></div></div>
    ${displayed.otherTitle && (!state.proposal || showProposal) ? '<div class="otherDesign"><button id="alternative" class="minor">' + ico('cube') + h(tr('compareOther', { title: bi(displayed.otherTitle) })) + '</button></div>' : ''}
    <div class="observations"><div><b>${h(tr('features'))}</b><p>${h(bi(displayed.features))}</p></div><div><b>${h(tr('assumptions'))}</b><p>${h(bi(displayed.assumptions))}</p></div></div>
    <details class="modelDetails"><summary>${h(tr('modelInfo'))}</summary>${select('thickness', 'thickness', ['thin', 'nominal', 'thick', 'mixed', 'mock'], thickness)}<p>${h(bi(displayed.title))}</p><p>${h(tr('outside'))} · ${dims(ev.structure.low)} – ${dims(ev.structure.high)}</p><p>${h(tr('body'))} · ${ev.structure.body ? dims(ev.structure.body) : '—'}</p><p>${h(tr('laser'))} · ${dims(ev.structure.mockOutside)}</p><p>${h(tr('tolerance'))} · ${h(tr('minOverhang'))} ${ev.structure.food.overhang == null ? '—' : round(ev.structure.food.overhang) + ' mm'}. ${h(tr('fitNote'))}</p><table><thead><tr><th>ID</th><th>${tr('parts')}</th><th>${tr('flatDims')}</th></tr></thead><tbody>${ev.parts.map((p) => '<tr><td>' + p.id + '</td><td>' + h(partName(lang, p)) + '</td><td>' + dims([p.w, p.h]) + '</td></tr>').join('')}</tbody></table></details></article></section>
    <section class="card drawer"><button id="toggleManual" aria-expanded="${manual}"><span>${ico('edit', 22)}<b>${h(tr('manual'))}</b></span>${ico('arrow')}</button>${manual ? manualForm() : ''}</section>
    <section class="card drawer"><button id="toggleSheets" aria-expanded="${drawer}"><span>${ico('ruler', 22)}<b>${h(tr('sheets'))}</b><small>${badge()}</small></span>${ico('arrow')}</button>${drawer ? settingsForm() : ''}</section>
    <section class="permit"><div class="permitSeal">${ico('stamp', 36)}</div><div><h2>${h(tr('permitTitle'))}</h2><p>${h(tr('permitHint'))}</p>${check('guide', 'icing', guide)}</div><div>${btn('permit', 'permit', 'stamp', 'red')}${download ? '<a class="download" href="/api/download" download>' + ico('download') + h(tr('download')) + '</a>' : ''}</div></section>
    <footer><span>${h(tr('office'))} · PP–007</span><div class="actions">${btn('example', 'chooseExample', '', 'minor')}${btn('archive', 'archive', '', 'minor')}${btn('sharkArchive', 'sharkArchive', '', 'minor')}${btn('starWorks', 'starWorks', '', 'minor')}</div></footer></div>
    <div id="notice" role="status" aria-live="polite" class="${message || working ? 'visible ' : ''}${notice?.bad ? 'bad' : ''}">${h(working ? tr(working) : message)}${message && !working ? '<button id="dismiss" aria-label="' + h(tr('close')) + '">×</button>' : ''}</div>`;
  if (!flat)
    dispose = modelView(
      document.querySelector('#viewport'),
      displayed.design,
      ev,
      s,
      view,
      thickness,
      angles,
      tr('orbit'),
    );
  app.querySelector('.log').scrollTop = app.querySelector('.log').scrollHeight;
  bind();
}
const el = (id) => document.getElementById(id);
function click(id, fn) {
  el(id)?.addEventListener('click', fn);
}
function message(code, bad = false, args = {}) {
  notice = { code, bad, args };
  render();
}
async function action(route, payload, success) {
  if (working) return;
  const inspectTurn = route === 'turn' || route === 'surprise';
  if (inspectTurn && state.proposal) payload.fromCurrent = !showProposal;
  working = route === 'permit' ? 'packing' : 'working';
  notice = null;
  render();
  let listening = true;
  const reportProgress = async () => {
    try {
      const response = await fetch('/api/progress');
      if (!response.ok) return;
      const { stage } = await response.json();
      const label = stage === 'drawing' ? 'drawingStage' : stage;
      if (listening && ['drawing', 'repairing', 'reviewing'].includes(stage) && working !== label) {
        working = label;
        el('notice').textContent = tr(label);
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
    if (!response.ok) {
      notice = { code: result.code, args: result.args, bad: true };
      return;
    }
    state = result;
    if (state.proposal) showProposal = true;
    download = result.download || '';
    settingsDraft = structuredClone(state.settings);
    designDraft = structuredClone(state.design);
    dirty = false;
    if (['turn', 'manual', 'example'].includes(route)) {
      selected = null;
      request = '';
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
    render();
  }
}
function bind() {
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
  el('thickness').onchange = (e) => {
    thickness = e.target.value;
    render();
    app.querySelector('.modelDetails').open = true;
  };
  el('request').oninput = (e) => (request = e.target.value);
  click('choose', () => el('upload').click());
  el('upload').onchange = async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(f.type) || f.size > 5 * 1024 * 1024)
      return message('imageError', true);
    try {
      const im = await createImageBitmap(f);
      const area = im.width * im.height;
      im.close();
      if (area > 16000000) throw Error();
      const reader = new FileReader();
      reader.onload = () => {
        selected = reader.result;
        message('imageReady');
      };
      reader.readAsDataURL(f);
    } catch {
      message('imageError', true);
    }
  };
  const clean = (fn) => () => (dirty ? message('dirty', true) : fn());
  const submitSketch = () =>
    action('turn', {
      first: true,
      image: selected || undefined,
      request: request.trim(),
      allowResize,
      allowHole,
    });
  click('submit', clean(submitSketch));
  click(
    'revise',
    clean(() =>
      selected
        ? submitSketch()
        : request.trim()
          ? action('turn', { request, allowResize, allowHole })
          : message('empty', true),
    ),
  );
  for (const [i, hint] of (visibleHouse().nextIdeas ?? []).entries())
    click(
      'nextIdea-' + i,
      clean(() => {
        if (selected) return message('pendingImage', true);
        // The suggestion is editable before it becomes the child's request.
        request = bi(hint);
        el('request').value = request;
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
        message('confirmError', true);
        el('toggleSheets').scrollIntoView({ block: 'start' });
        return;
      }
      if (selected) return message('pendingImage', true);
      return action('permit', { guide }, 'issued');
    }),
  );
  for (const id of ['surprise', 'another'])
    click(
      id,
      clean(() => (selected ? message('pendingImage', true) : action('surprise', {}))),
    );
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
  if (manual) {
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
      clean(() => action('manual', { design: designDraft, image: selected }, 'manualSaved')),
    );
  }
  if (drawer) {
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
  if (working)
    for (const button of app.querySelectorAll('button,input,textarea,select'))
      if (!['fi', 'en'].includes(button.id)) button.disabled = true;
}
try {
  const res = await fetch('/api/state');
  if (!res.ok) throw Error();
  state = await res.json();
  settingsDraft = structuredClone(state.settings);
  designDraft = structuredClone(state.design);
  render();
} catch (e) {
  app.textContent = tr('invalid');
  console.error(e);
}
