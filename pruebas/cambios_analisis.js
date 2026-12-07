// Prueba automática de IA-NAMI (Playwright). Ejecutar desde la carpeta pruebas: node cambios_analisis.js
// Análisis de «Lo que cambió»: se abre desde el ícono con cada «Comparar con», con filtro de país, estado y región,
// en ficha horizontal, vertical y bullets; revisa que nada se desborde, que las cifras cuadren con el Pulso y que bajen imagen y PDF.
const { chromium } = require('playwright'); const fs=require('fs'); const path=require('path'); const dir=path.resolve(__dirname,'..');
const CASOS = ['per=shein&cmp=30', 'per=shein&cmp=sem', 'per=shein&cmp=90', 'per=trump&cmp=30', 'per=shein&cmp=30&l=n3', 'per=shein&cmp=30&l=e4', 'per=shein&cmp=sem&l=e4',
  'per=shein&cmp=30&r=CA', 'per=anio&a=2026', 'per=pers&de=2026-11-01&a=2026-12-02', 'per=shein&cmp=90&l=n3'];
(async()=>{ const b=await chromium.launch({executablePath:process.env.CHROMIUM || undefined}); const errs=[]; let mal=0;
  const ctx = await b.newContext({viewport:{width:1600,height:1000}, acceptDownloads:true}); const p=await ctx.newPage(); p.on('pageerror',e=>errs.push(e.message+' '+(e.stack||'').split('\n')[1]));
  await p.route('**/*', r=>{ const u=r.request().url();
    for (const [k,f] of [['echarts.min.js','echarts/dist/echarts.min.js'],['html2canvas.min.js','html2canvas/dist/html2canvas.min.js'],['jspdf.umd.min.js','jspdf/dist/jspdf.umd.min.js']]) if(u.includes(k)) return r.fulfill({body:fs.readFileSync(path.join(dir,'lib',path.basename(f))),contentType:'application/javascript'});
    if(u.startsWith('file://')) return r.continue(); return r.abort(); });
  for (const c of CASOS){
    await p.goto('file://'+dir+'/index.html?'+c); await p.waitForTimeout(1800);
    if (!(await p.$('[data-analizar]')) || !(await p.isVisible('[data-analizar]')) || !(await p.evaluate(() => { const r = document.querySelector('[data-analizar]').getBoundingClientRect(); return r.right>0 && r.left<innerWidth; }))){   // periodo pasado: «Lo que cambió» queda oculto
       console.log('sin   '+c.padEnd(42)+'sin ícono: el periodo no llega al último día o no tiene con qué compararse'); continue; }
    await p.click('[data-analizar]'); await p.waitForSelector('#cq-hw .t-cambios', {timeout:120000}); await p.waitForTimeout(300);
    const r = await p.evaluate(() => { const h = document.querySelector('#cq-hw .cq-hoja'), filas = h.querySelectorAll('.cmb-r');
      return { tit:h.querySelector('.cq-tit').innerText, n:filas.length, sin:[...filas].filter(f => !f.querySelector('.cmb-tag')).length, over:h.scrollHeight-h.clientHeight, boton:document.querySelector('#cq-ir span').textContent }; });
    const v = await (async () => { await p.click('[data-cqfmt="v"]'); await p.waitForTimeout(250); const o = await p.evaluate(() => { const h = document.querySelector('#cq-hw .cq-hoja'); return h.scrollHeight-h.clientHeight; }); await p.click('[data-cqfmt="h"]'); return o; })();
    const rs = await (async () => { await p.click('[data-cqmodo="r"]'); await p.waitForTimeout(250); const o = [];   // Resumen: tarjetas y vertical sin desbordar ni cortar texto
      for (const f of ['h','v']){ await p.click('[data-cqfmt="'+f+'"]'); await p.waitForTimeout(200); o.push(await p.evaluate(() => { const h = document.querySelector('#cq-hw .cq-hoja'), k = h.querySelectorAll('.rs-k,.rv-r');
        return Math.max(h.scrollHeight-h.clientHeight, ...[...k].map(x => x.scrollHeight-x.clientHeight)) + (k.length ? 0 : 99); })); }
      await p.click('[data-cqfmt="h"]'); await p.click('[data-cqmodo="f"]'); return Math.max(...o); })();
    await p.click('[data-cqmodo="b"]'); await p.waitForTimeout(250); const bul = await p.evaluate(() => document.querySelectorAll('#cq-hw .cq-bul li').length); await p.click('[data-cqmodo="f"]');
    const ok = r.n>=5 && !r.sin && r.over<=2 && v<=2 && rs<=2 && bul>=2 && r.boton==='Volver al tablero'; if (!ok) mal++;
    console.log((ok ? 'bien  ' : 'MAL   ')+c.padEnd(42)+r.n+' indicadores · resumen '+(rs<=2 ? 'ok' : 'desborda '+rs)+' · '+r.tit);
    await p.keyboard.press('Escape'); }
  // Las cifras de la ficha son las del Pulso: Rescatados de los últimos 30 días contra los 30 anteriores
  await p.goto('file://'+dir+'/index.html?per=shein&cmp=30'); await p.waitForTimeout(1800);
  const pulso = await p.evaluate(() => { const t = [...document.querySelectorAll('.kc')].find(k => /Rescatados/.test(k.innerText)); return t ? (t.innerText.match(/▲\s*([\d.]+)%|▼\s*([\d.]+)%/) || [])[0] : null; });
  await p.click('[data-analizar]'); await p.waitForSelector('#cq-hw .t-cambios', {timeout:120000});
  const ficha = await p.evaluate(() => { const f = [...document.querySelectorAll('.cmb-r')].find(r => /Rescatados/.test(r.querySelector('.nm').innerText)); return f.querySelector('.pc').childNodes[0].textContent; });
  const cuadra = pulso && Math.abs(parseFloat(pulso.replace(/[▲▼\s%]/g,'')) - Math.abs(parseFloat(ficha.replace(/[+−%]/g,''))))<1; if (!cuadra) mal++;
  console.log((cuadra ? 'bien  ' : 'MAL   ')+'Rescatados: tarjeta '+pulso+' · ficha '+ficha);
  // Descargas
  const baja = async (acc, ruta) => { const [d] = await Promise.all([p.waitForEvent('download', {timeout:60000}), p.click('[data-cqacc="'+acc+'"]')]); await d.saveAs(ruta); return fs.statSync(ruta).size; };
  const t = [await baja('img', __dirname+'/capturas/cmb-h.png'), await baja('pdf', __dirname+'/capturas/cmb-h.pdf')];
  await p.click('[data-cqfmt="v"]'); await p.waitForTimeout(200); t.push(await baja('img', __dirname+'/capturas/cmb-v.png'));
  await p.click('[data-cqmodo="r"]'); await p.waitForTimeout(200); t.push(await baja('img', __dirname+'/capturas/cmb-res-v.png')); await p.click('[data-cqfmt="h"]'); await p.waitForTimeout(200); t.push(await baja('img', __dirname+'/capturas/cmb-res-h.png')); await p.click('[data-cqmodo="f"]');
  if (t.some(x => x<20000)) mal++; console.log('descargas', JSON.stringify(t));
  // Celular
  const m = await b.newPage({viewport:{width:390,height:844}, deviceScaleFactor:2, isMobile:true, hasTouch:true}); m.on('pageerror',e=>errs.push(e.message));
  await m.goto('file://'+dir+'/index.html?per=shein&cmp=30'); await m.waitForTimeout(1800);
  await m.evaluate(() => document.querySelector('[data-analizar]').scrollIntoView()); await m.tap('[data-analizar]'); await m.waitForSelector('#cq-hw .t-cambios', {timeout:120000});
  const anchoOk = await m.evaluate(() => { const w = document.querySelector('#cq-hw'), r = [...w.querySelectorAll('.cmb-r')];   // ni a lo ancho ni filas encimadas
    return w.scrollWidth<=w.clientWidth+2 && r.every(x => x.scrollHeight<=x.clientHeight+2) && r.every((x,i) => !i || x.getBoundingClientRect().top>=r[i-1].getBoundingClientRect().bottom-1); }); if (!anchoOk) mal++;
  await m.screenshot({ path:__dirname+'/capturas/cmb-celular.png', fullPage:false }); console.log((anchoOk ? 'bien  ' : 'MAL   ')+'celular sin desbordar ni encimar filas');
  console.log('con problemas', mal); console.log('errores', JSON.stringify(errs)); await b.close(); })();
