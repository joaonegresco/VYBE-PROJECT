const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');

const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const html = read('index.html');
const scriptFiles = [...html.matchAll(/<script\b[^>]*\bsrc="([^"]+)"[^>]*>\s*<\/script>/g)].map(match => match[1]);
const styles = [...html.matchAll(/<link\b[^>]*href="([^"]+\.css)"[^>]*>/g)].map(match => match[1]);
assert.equal((html.match(/<script\b/g) || []).length, scriptFiles.length, 'O HTML contém JavaScript inline.');
assert.ok(!/<style\b|\sstyle=|\son(?:click|load|mouseover)=/i.test(html), 'Há estilos ou eventos inline no HTML.');
assert.equal(scriptFiles.length, 7);
assert.equal(styles.length, 4);
assert.ok(html.indexOf('id="sobre"') < html.indexOf('id="projetos"'), 'Projetos deve vir depois de Sobre.');
assert.equal((html.match(/id="projetos"/g) || []).length, 1);
assert.ok(!html.includes('class="next"'), 'A seção temporária ainda está na página.');
const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(match => match[1]);
assert.equal(new Set(ids).size, ids.length, 'Existem IDs duplicados.');

const localFiles = [...scriptFiles, ...styles];
for (const match of html.matchAll(/<img\b[^>]*\bsrc="([^"]+)"/g)) localFiles.push(match[1]);
for (const relative of localFiles) {
  assert.ok(!relative.startsWith('/'), `Caminho absoluto incompatível com GitHub Pages: ${relative}`);
  assert.ok(fs.statSync(path.join(root, relative)).isFile(), `Arquivo ausente: ${relative}`);
}
for (const relative of scriptFiles) {
  const source = read(relative);
  assert.ok(!source.includes('\ufffd'), `Codificação inválida em ${relative}`);
  new vm.Script(source, { filename: relative });
}

const script = read('assets/js/flex-carousel.js');
const mathSource = script.slice(0, script.indexOf('function initFlexCarousels'));
const math = vm.runInNewContext(`${mathSource}\nVYBECarouselMath;`);
const stride = 420;
const count = 4;
assert.equal(math.index(-stride, stride, count), 3, 'Navegação para trás não retorna ao último projeto.');
assert.equal(math.index(count * stride, stride, count), 0, 'O loop não retorna ao primeiro projeto.');
for (const position of [-100000, -stride * 3.6, 0, stride * 1.2, 100000]) {
  for (let index = 0; index < count; index++) {
    const a = math.wrap(index * stride - position, stride * count);
    const b = math.wrap(index * stride - position - stride * count, stride * count);
    assert.ok(Math.abs(a - b) < 1e-8, 'Descontinuidade na repetição do carrossel.');
  }
}

// Guard the earlier requirement: hover/focus must never replay the top wordmark.
const app = read('assets/js/app.js');
const wordmark = app.slice(app.indexOf("safeInit('Stroke Text'"), app.indexOf('// 2. Blur Text'));
assert.ok(!/addEventListener\(['"](?:pointerenter|mouseenter|focus)/.test(wordmark));
const projectCount = (html.match(/class="project-card"/g) || []).length;
assert.ok(projectCount > 0, 'Adicione pelo menos um cartão ao carrossel.');
assert.ok(!html.includes('\ufffd'), 'Codificação inválida no HTML.');
assert.ok(!html.includes('project-carousel__open'), 'O botão Ver projeto ainda existe.');
assert.ok(!/<dialog\b|project-dialog__description|data-description=/.test(html), 'A galeria ainda possui uma janela de descrição.');
assert.ok(html.includes('class="preloader"'), 'Pré-load ausente.');
assert.ok(app.includes('entranceReady.then(revealPage)'), 'A entrada do site não está sincronizada com o pré-load.');

// Natural image ratios and continuity must survive looping and responsive resize.
const natural = math.metrics([4 / 3, .75, 1, 16 / 9], 560);
const compact = math.metrics([4 / 3, .75, 1, 16 / 9], 380);
assert.equal(natural.cardH, 280);
assert.ok(Math.abs(natural.widths[1] - 210) < 1e-8);
for (let cycle = -25; cycle <= 25; cycle++) {
  natural.centers.forEach((center, index) => {
    const at = center + cycle * natural.loop;
    assert.equal(math.nearest(natural, at), index);
    const mapped = math.remap(natural, compact, at);
    assert.equal(math.nearest(compact, mapped), index);
    assert.ok(Math.abs(mapped - compact.centers[index] - cycle * compact.loop) < 1e-7);
  });
}
assert.equal(math.nearest(natural, math.step(natural, natural.centers[3], 1)), 0);
assert.equal(math.nearest(natural, math.step(natural, natural.centers[0], -1)), 3);

console.log('OK — HTML, CSS e JS separados; sintaxe e caminhos locais válidos.');
console.log(`OK — Sobre antes de Projetos; IDs únicos; ${projectCount} projetos disponíveis.`);
console.log('OK — Loop infinito consistente nos dois sentidos; logo do topo sem repetição por hover/foco.');

async function checkPreloadGate() {
  const classes = new Set();
  const events = [];
  const timers = [];
  const page = { inert: true, removeAttribute() {} };
  const context = {
    document: {
      documentElement: { classList: { add: (...names) => names.forEach(name => classes.add(name)), remove: (...names) => names.forEach(name => classes.delete(name)) } },
      querySelector: selector => selector === '.page' ? page : null
    },
    window: { dispatchEvent: event => events.push(event.type) },
    Promise,
    Event: class { constructor(type) { this.type = type; } },
    setTimeout: (callback, ms) => timers.push({ callback, ms })
  };
  vm.runInNewContext(read('assets/js/bootstrap.js'), context);
  let ready = false;
  context.window.VYBEReady.then(() => { ready = true; });
  await Promise.resolve();
  assert.equal(ready, false, 'A entrada foi liberada antes do pré-load.');
  assert.ok(classes.has('is-preloading'));
  context.window.finishVybePreload();
  await Promise.resolve();
  assert.equal(ready, true);
  assert.equal(page.inert, false);
  assert.ok(!classes.has('is-preloading') && classes.has('is-entering'));
  context.window.finishVybePreload();
  assert.deepEqual(events, ['vybe:ready'], 'O encerramento do pré-load deve ocorrer apenas uma vez.');
  assert.ok(timers.some(timer => timer.ms === 8000), 'Alternativa contra tela preta não foi registrada.');

  let release;
  let draws = 0;
  const entranceReady = new Promise(resolve => { release = resolve; });
  const svg = { classList: { add: () => draws++ } };
  vm.runInNewContext(wordmark, {
    safeInit: (_, init) => init(),
    document: { querySelector: () => ({ querySelector: () => svg }) },
    motion: { matches: false },
    entranceReady,
    requestAnimationFrame: callback => callback()
  });
  await Promise.resolve();
  assert.equal(draws, 0, 'A animação do cabeçalho começou atrás do pré-load.');
  release();
  await Promise.resolve();
  assert.equal(draws, 1);
  console.log('OK — Pré-load libera a página uma vez; animação do cabeçalho aguarda sua conclusão.');
  console.log('OK — Imagens preservam proporções e ampliam sem botão ou janela de descrição.');
}
checkPreloadGate().catch(error => { console.error(error); process.exitCode = 1; });
