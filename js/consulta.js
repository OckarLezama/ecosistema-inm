/* ==================================================================
   IA-NAMI · CONSULTAR
   Ventana para preguntar a las bases. La consulta se arma con cuatro
   combos (Qué, Desglose, Filtros, Periodo) que solo ofrecen lo que
   existe en cada base, o con texto libre que llena esos combos y avisa
   lo que no entendió. La respuesta es una hoja de una página
   (horizontal o vertical) que se descarga en PDF, se comparte como
   imagen, y que lleva a la sección del tablero que corresponde.
   Usa los datos que ya cargan los procesos: datos/control.js,
   datos/proteccion.js y datos/regulacion.js.
   ÍNDICE  [1] BASES   [2] INDICADORES   [3] CÁLCULO   [4] TEXTO LIBRE
           [5] HOJA (plantillas)   [6] VENTANA Y COMBOS   [7] DESCARGAS
   ================================================================== */
(function(){
'use strict';
const CV = window.IANAMI_CVM, PM = window.IANAMI_PMV, RG = window.IANAMI_REG;
if (!CV && !PM && !RG) return;

/* ==== [1] BASES =================================================== */
// Cada base: tabla columnar, día de inicio, número de días, dimensiones (nombre, columna, valores) y filtro de renglones
const tabla = o => { const t = {}; Object.keys(o).forEach(k => { t[k] = Int32Array.from(o[k]); }); t.N = t.d.length; return t; };
const fecha0 = s => new Date(s+'T00:00:00');
const SEXO = ['Hombres','Mujeres'];
const BASES = {};
function base(k, b){ b.ini = fecha0(b.inicio); BASES[k] = b; }
if (CV){
  const D = CV.dic, MX = D.n.indexOf('México'), E = {nom:'O.R.', col:'e', vals:D.e}, ES = {nom:'Estado', col:'e', vals:D.e}, N = {nom:'Nacionalidad', col:'n', vals:D.n};
  const T = { ing:tabla(CV.ing), seg:tabla(CV.seg), pre:tabla(CV.pre), ret:tabla(CV.ret), nna:tabla(CV.nna), adu:tabla(CV.adu), orr:tabla(CV.orr), rec:tabla(CV.rec) };
  T.orr.sd = T.orr.v.map((x,i) => Math.max(0, x-T.orr.pre[i]-T.orr.can[i]));        // rescatados sin destino registrado
  T.rec.v = T.rec.ad.map((x,i) => x+T.rec.me[i]); T.ret.v = T.ret.dep.map((x,i) => x+T.ret.ra[i]);
  const reiOR = new Set(); T.orr.rei.forEach((v,i) => { if (v>0) reiOR.add(T.orr.e[i]); });
  const c = { inicio:CV.inicio, dias:CV.dias, fuente:'DGCVM' };
  // Ingresos: el total completo (extranjeros + mexicanos, oct 2026); «ingext» es solo extranjeros (contra ella se miden los rechazos)
  base('ing', Object.assign({}, c, { T:T.ing, dims:{ e:ES, n:N, p:{nom:'Punto de internación', col:'p', vals:D.p}, via:{nom:'Vía', col:'vi', vals:['Aérea','Terrestre','Marítima (cruceros)']} } }));
  base('seg', Object.assign({}, c, { T:T.seg, ex:i => T.seg.n[i]!==MX, dims:{ e:ES, n:N, p:{nom:'Punto de internación', col:'p', vals:D.p}, res:{nom:'Resultado', col:'r', vals:['Internación','Rechazo']} } }));
  base('pre', Object.assign({}, c, { T:T.pre, dims:{ e:E, n:N, est:{nom:'Estación', col:'s', vals:D.s} } }));
  base('ret', Object.assign({}, c, { T:T.ret, dims:{ e:E, n:N } }));
  base('nna', Object.assign({}, c, { fuente:'SIRENNA', T:T.nna, dims:{ e:E, n:N, sexo:{nom:'Sexo', col:'s', vals:SEXO}, edad:{nom:'Edad', col:'g', vals:CV.edades.slice(0,3)}, cond:{nom:'Condición', col:'c', vals:CV.clases}, mot:{nom:'Motivo de salida', col:'m', vals:CV.motivos} } }));
  base('adu', Object.assign({}, c, { fuente:'SIRENNA', T:T.adu, dims:{ e:E, n:N, sexo:{nom:'Sexo', col:'s', vals:SEXO}, mot:{nom:'Motivo de salida', col:'m', vals:CV.motivos} } }));
  base('orr', Object.assign({}, c, { fuente:'DGCOR', T:T.orr, reiOR:reiOR, dims:{ e:E, n:N } }));
  base('rec', Object.assign({}, c, { fuente:'DGCOR', T:T.rec, dims:{ e:E, n:N } }));
  // cada base con su propio corte: las que llegan menos lejos no se cuentan como ceros
  if (CV.fin) Object.keys(CV.fin).forEach(k => { if (BASES[k]){ BASES[k].dias = CV.fin[k]+1; } });
  // mexicanos que ingresaron y solo extranjeros: misma base de ingresos
  const dI = { e:ES, p:{nom:'Punto de internación', col:'p', vals:D.p}, via:{nom:'Vía', col:'vi', vals:['Aérea','Terrestre','Marítima (cruceros)']} };
  base('ingmx', Object.assign({}, c, { T:T.ing, dias:BASES.ing.dias, ex:i => T.ing.n[i]===MX, dims:dI }));
  base('ingext', Object.assign({}, c, { T:T.ing, dias:BASES.ing.dias, ex:i => T.ing.n[i]!==MX, dims:Object.assign({ n:N }, dI) }));
}
if (PM) base('rep', { inicio:PM.inicio, dias:PM.dias, fuente:'DGPMV', T:tabla(PM.rep), dims:{ e:{nom:'O.R.', col:'e', vals:PM.dic.e}, p:{nom:'Punto de repatriación', col:'p', vals:PM.dic.p}, mod:{nom:'Modalidad', col:'m', vals:['Terrestre','Aérea (vuelos PRIM)']} } });
// Vuelos comerciales y Guatemala-Honduras: archivos aparte de DGPMV (no están en el total de repatriados), cada uno con su corte
if (PM && PM.otros){ const O = PM.otros, aer = s => String(s).replace(/^A\.\s*I\.?\s*(de\s+)?/,'').replace(/^CD\./,'Ciudad');
  // cada archivo empieza en su primer día (no en el de Repatriados), para que el periodo de la respuesta sea el real
  const propio = X => { const f = fecha0(PM.inicio); f.setDate(f.getDate()+X.d0); const t = Object.assign({}, X.t, { d:X.t.d.map(d => d-X.d0) }); return { inicio:f.getFullYear()+'-'+String(f.getMonth()+1).padStart(2,'0')+'-'+String(f.getDate()).padStart(2,'0'), dias:X.d1-X.d0+1, T:tabla(t) }; };
  if (O.com) base('com', { ...propio(O.com), fuente:'DGPMV · vuelos comerciales', dims:{ e:{nom:'O.R.', col:'e', vals:O.com.dic.e}, p:{nom:'Aeropuerto', col:'p', vals:O.com.dic.p.map(aer)} } });
  if (O.gh) base('gh', { ...propio(O.gh), fuente:'DGPMV · Guatemala y Honduras', dims:{ pa:{nom:'País desde donde llegan', col:'pa', vals:O.gh.dic.pa} } }); }
if (RG) base('tram', { inicio:RG.inicio, dias:RG.dias, fuente:'DGRAM', T:tabla(RG.cols), dims:{ e:{nom:'O.R.', col:'e', vals:RG.dic.e}, n:{nom:'Nacionalidad', col:'n', vals:RG.dic.n}, of:{nom:'Oficina', col:'o', vals:RG.dic.o},
  doc:{nom:'Documento', col:'c', vals:RG.condiciones}, tipo:{nom:'Tipo de trámite', col:'t', vals:RG.dic.t}, res:{nom:'Resultado', col:'r', vals:RG.dic.r}, sexo:{nom:'Sexo', col:'s', vals:RG.sexos}, edad:{nom:'Edad', col:'a', vals:RG.edades},
  ...(RG.dic.m ? { mot:{nom:'Motivo de estancia', col:'m', vals:RG.dic.m}, plz:{nom:'Plazo normativo', col:'f', vals:['Dentro del plazo','Fuera del plazo']} } : {}) } });

// Bases del Pulso (datos.js): encuentros de la CBP (en EE. UU.) y caravanas
const DD = window.IANAMI_DATOS, NATS = DD && DD.nats ? DD.nats.map(x => x[0]) : [];
if (DD && DD.cbpT && DD.cbpT.d.length){ const C = DD.cbpT, T = tabla({ d:C.d, s:C.s, a:C.a, n:C.n, v:C.v }), MXn = NATS.indexOf('México'), fin = Math.max(...C.d);
  base('cbp', { inicio:DD.inicio, dias:fin+1, fuente:'CBP', T:T, dims:{ n:{nom:'Nacionalidad', col:'n', vals:NATS}, sec:{nom:'Sector', col:'s', vals:C.sec}, ag:{nom:'Agencia', col:'a', vals:C.ag} }, mx:MXn }); }
if (DD && DD.caravanas && DD.caravanas.length){ const dif = f => Math.round((fecha0(f) - fecha0(DD.inicio))/864e5), MC = ['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic'], fTx = f => +f.slice(8)+' '+MC[+f.slice(5,7)-1]+' '+f.slice(0,4);
  const L = DD.caravanas.map(c => Object.assign({ dd:dif(c.f) }, c)).filter(c => c.dd>=0);
  const lugar = s => String(s || 'Sin dato').split(',').slice(-2).join(',').trim(), sal = [...new Set(L.map(c => lugar(c.s)))], nomC = c => /^caravana/i.test(c.n) ? c.n : /^sin nombre$/i.test(c.n) || !c.n ? 'Caravana sin nombre ('+fTx(c.f)+')' : 'Caravana «'+c.n+'»';
  const car = L.map(nomC), T = tabla({ d:L.map(c => c.dd), o:L.map(c => sal.indexOf(lugar(c.s))), k:L.map((c,i) => i), v:L.map(c => c.p || 0), c:L.map(() => 1) });
  const cc = { inicio:DD.inicio, dias:DD.dias, fuente:'DGCVM · registro de caravanas', T:T, dims:{ sal:{nom:'Lugar de salida', col:'o', vals:sal}, car:{nom:'Nombre de la caravana', col:'k', vals:car} } };
  base('carp', Object.assign({}, cc)); base('carn', Object.assign({}, cc, { med:'c' })); }
// Validación de actas del Registro Civil (Regulación migratoria): un renglón por solicitud, corte semanal
if (RG && RG.va && RG.va.length){ const V = RG.va, VD = RG.va_dic, col = j => V.map(r => r[j]);
  base('va', { inicio:RG.va_ini, dias:Math.max(...col(0))+1, fuente:'DGRAM · Registro Civil', T:tabla({ d:col(0), dr:col(1), e:col(2), en:col(3), n:col(4), t:col(5), a:col(6), r:col(7), o:col(8), v:V.map(() => 1) }),
    dims:{ e:{nom:'O.R. que reporta', col:'e', vals:VD.ofr}, ent:{nom:'Entidad de registro del acta', col:'en', vals:VD.ent}, n:{nom:'Nacionalidad', col:'n', vals:VD.n}, tr:{nom:'Trámite', col:'t', vals:VD.t},
      acto:{nom:'Acta', col:'a', vals:VD.acto}, res:{nom:'Resultado', col:'r', vals:VD.res}, sol:{nom:'Oficina solicitante', col:'o', vals:VD.sol} }, va:VD }); }
// Documentos vigentes: una foto al último corte (no sigue al periodo). Las bases traen cruces de dos en dos
// (estado × nacionalidad, nacionalidad × sexo, nacionalidad × documento, estado × sexo, estado × documento, documento × sexo);
// cada renglón dice de qué cruce viene (capa) y cada consulta usa el cruce que tiene las dimensiones que pide.
if (RG && RG.dv_m && DD && DD.docs && DD.docs.corte){ const NV = NATS.filter(n => n!=='México'), nk = x => String(x).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z]/g,''), nI = nom => { let i = NV.indexOf(nom); if (i<0) i = NV.findIndex(v => nk(v)===nk(nom)); if (i<0){ NV.push(nom); i = NV.length-1; } return i; };
  const TIP = RG.dv_nt, R = { d:[], L:[], e:[], n:[], s:[], t:[], v:[] }, fila = (L, e, n, s, t, v) => { if (!v) return; R.d.push(0); R.L.push(L); R.e.push(e); R.n.push(n); R.s.push(s); R.t.push(t); R.v.push(v); };
  const pI = RG.dv_p.map(nI), sum = a => a.reduce((x,y) => x+y, 0);
  RG.dv_m.forEach((r,e) => { r.forEach((v,j) => fila(0, e, pI[j], -1, -1, v)); fila(0, e, -2, -1, -1, RG.dv_otros[e]); });
  const nats = DD.docs.nat; let H = 0, M = 0; Object.keys(nats).forEach(j => { const x = nats[j], nm = DD.nats[+j] && DD.nats[+j][0]; if (!x || !nm || nm==='México') return; const i = nI(nm); fila(1, -1, i, 0, -1, x[1]); fila(1, -1, i, 1, -1, x[2]); H += x[1]; M += x[2]; });
  fila(1, -1, -2, 0, -1, DD.docs.h-H); fila(1, -1, -2, 1, -1, DD.docs.m-M);
  const tt = RG.dv_tipo.map(x => x[1]+x[2]), ya = TIP.map(() => 0);
  RG.dv_n.forEach(r => { const i = nI(r[0]); r.slice(3).forEach((v,t) => { fila(2, -1, i, -1, t, v); ya[t] += v; }); }); TIP.forEach((x,t) => fila(2, -1, -2, -1, t, tt[t]-ya[t]));
  RG.dv_ed.forEach((r,e) => { fila(3, e, -1, 0, -1, r[1]); fila(3, e, -1, 1, -1, r[2]); r.slice(3).forEach((v,t) => fila(4, e, -1, -1, t, v)); });
  RG.dv_tipo.forEach((x,t) => { fila(5, -1, -1, 0, t, x[1]); fila(5, -1, -1, 1, t, x[2]); });
  const CAPAS = [['n','sexo'], ['e','n'], ['e','sexo'], ['n','doc'], ['e','doc'], ['doc','sexo']], NUM = [1, 0, 3, 2, 4, 5];
  base('dv', { inicio:DD.docs.corte, dias:1, foto:true, fuente:'DGRAM', T:tabla(R), dims:{ n:{nom:'Nacionalidad', col:'n', vals:NV}, e:{nom:'Estado', col:'e', vals:RG.dv_e}, doc:{nom:'Documento', col:'t', vals:TIP}, sexo:{nom:'Sexo', col:'s', vals:SEXO} },
    capa:S => { const j = CAPAS.findIndex(c => [...S].every(d => c.indexOf(d)>=0)); return j<0 ? null : NUM[j]; } }); }

/* ==== [2] INDICADORES ============================================= */
// art/cu: artículo y «cuántos» con su género. partes: subconjuntos de la misma base (g = grupo de partes que no se traslapan).
// sin: palabras que lo reconocen en texto libre. ir: sección del tablero que lo muestra.
const MXc = CV ? CV.dic.n.indexOf('México') : -1, CBP = BASES.cbp ? DD.cbpT : null, VAD = RG && RG.va_dic;
const IND = [
  { k:'resc', nom:'rescatados', art:'los', cu:'cuántos', b:'orr', sin:['rescat'], proc:'Control migratorio · Rescates', ir:{d:'control', vista:'est', em:'res'},
    partes:[ {k:'pre', nom:'Presentados en estación', q:'fueron presentados', med:'pre', g:1, sin:['presentad']}, {k:'can', nom:'Canalizados al DIF', q:'fueron canalizados', med:'can', g:1, sin:['canaliz']},
             {k:'sd', nom:'Sin destino registrado', q:'no tienen destino registrado', med:'sd', g:1, sin:['sin destino','destino']}, {k:'pv', nom:'Primera vez', q:'eran de primera vez', med:'pv', g:2, sin:['primera vez']},
             {k:'rei', nom:'Reincidentes', q:'eran reincidentes', med:'rei', g:2, rei:true, sin:['reincid']} ] },
  { k:'ing', nom:'ingresos', art:'los', cu:'cuántos', b:'ing', sin:['internacion','ingres','entrad','llegad','todos los internaci','internaci','internaciones totales','total de internaci','gran total','internaciones de extranjeros y mexican'], proc:'Control migratorio · Ingresos', ir:{d:'control', vista:'int'}, nota:'Extranjeros y mexicanos que entraron al país por los puntos de internación.',
    partes:[ {k:'ext', nom:'Extranjeros', q:'eran extranjeros', ex:(T,i) => T.n[i]!==MXc, g:1, sin:['extranjer']}, {k:'mx', nom:'Mexicanos', q:'eran mexicanos', ex:(T,i) => T.n[i]===MXc, g:1, sin:['mexican']}, {k:'aer', nom:'Vía aérea', q:'fueron por vía aérea', ex:(T,i) => T.vi[i]===0, g:2, sin:['aere','avion','aeropuert']}, {k:'ter', nom:'Vía terrestre', q:'fueron por vía terrestre', ex:(T,i) => T.vi[i]===1, g:2, sin:['terrestre']}, {k:'mar', nom:'Cruceros', q:'fueron de cruceros', ex:(T,i) => T.vi[i]===2, g:2, sin:['crucero','maritim']} ] },
  { k:'ingext', nom:'ingresos de extranjeros', art:'los', cu:'cuántos', b:'ingext', sin:['ingresos de extranjer','extranjeros que ingres','extranjeros que entr','entradas de extranjer','internaciones de extranjer','llegadas de extranjer','extranjeros que lleg'], proc:'Control migratorio · Ingresos', ir:{d:'control', vista:'int'}, nota:'Solo extranjeros; contra esta cifra se miden los rechazos.',
    partes:[ {k:'aer', nom:'Vía aérea', q:'fueron por vía aérea', ex:(T,i) => T.vi[i]===0, g:1, sin:['aere','avion','aeropuert']}, {k:'ter', nom:'Vía terrestre', q:'fueron por vía terrestre', ex:(T,i) => T.vi[i]===1, g:1, sin:['terrestre']},
             {k:'mar', nom:'Cruceros', q:'fueron de cruceros', ex:(T,i) => T.vi[i]===2, g:1, sin:['crucero','maritim']} ] },
  { k:'ingmx', nom:'mexicanos que ingresaron', art:'los', cu:'cuántos', b:'ingmx', sin:['mexicanos que ingres','mexicanos que entr','ingresos de mexican','entradas de mexican','internaciones de mexican','mexicanos ingres'], proc:'Control migratorio · Ingresos', ir:{d:'control', vista:'int'},
    nota:'Mexicanos que entraron al país por los puntos de internación. Extranjeros + mexicanos = todos los ingresos.', partes:[ {k:'aer', nom:'Vía aérea', q:'fueron por vía aérea', ex:(T,i) => T.vi[i]===0, g:1, sin:['aere','avion','aeropuert']}, {k:'ter', nom:'Vía terrestre', q:'fueron por vía terrestre', ex:(T,i) => T.vi[i]===1, g:1, sin:['terrestre']},
             {k:'mar', nom:'Cruceros', q:'fueron de cruceros', ex:(T,i) => T.vi[i]===2, g:1, sin:['crucero','maritim']} ] },
  { k:'seg', nom:'casos de segunda revisión', art:'los', cu:'cuántos', b:'seg', sin:['segunda revision','revision'], proc:'Control migratorio · Ingresos', ir:{d:'control', vista:'int'},
    partes:[ {k:'rch', nom:'Rechazados', q:'terminaron en rechazo', ex:(T,i) => T.r[i]===1, g:1, sin:['rechaz']}, {k:'int', nom:'Internados', q:'se internaron', ex:(T,i) => T.r[i]===0, g:1, sin:['internad']} ] },
  { k:'rech', nom:'rechazos', art:'los', cu:'cuántos', b:'seg', ex:(T,i) => T.r[i]===1, sin:['rechaz','inadmi'], proc:'Control migratorio · Ingresos', ir:{d:'control', vista:'int'}, nota:'Personas a las que, en segunda revisión, se les negó la internación; no incluye mexicanos.' },
  { k:'pres', nom:'presentados en el sistema', art:'los', cu:'cuántos', b:'pre', sin:['presentad'], proc:'Control migratorio · Rescates', ir:{d:'control', vista:'est', em:'pre'}, nota:'Personas presentadas según el sistema de DGCVM.' },
  { k:'ret', nom:'retornados', art:'los', cu:'cuántos', b:'ret', sin:['retorn','deport'], proc:'Control migratorio · Rescates', ir:{d:'control', vista:'est', em:'ra'},
    partes:[ {k:'ra', nom:'Retorno asistido', q:'salieron por retorno asistido', med:'ra', g:1, sin:['retorno asistido','asistid']}, {k:'dep', nom:'Deportación', q:'fueron deportados', med:'dep', g:1, sin:['deport']} ] },
  { k:'nna', nom:'NNA canalizados', art:'los', cu:'cuántos', b:'nna', sin:['nna','menores','ninas','ninos','adolescent','canaliz'], proc:'Control migratorio · Canalizados', ir:{d:'control', vista:'can'}, nna:true, nota:'Niñas, niños y adolescentes canalizados según SIRENNA.',
    partes:[ {k:'c0', nom:'Acompañados', q:'iban acompañados', ex:(T,i) => T.c[i]===0, g:1, sin:['acompanad']}, {k:'c1', nom:'No acompañados', q:'iban no acompañados', ex:(T,i) => T.c[i]===1, g:1, sin:['no acompanad','solos']},
             {k:'c2', nom:'Separados', q:'iban separados', ex:(T,i) => T.c[i]===2, g:1, sin:['separad']}, {k:'m1', nom:'Retorno asistido', q:'salieron por retorno asistido', ex:(T,i) => T.m[i]===1, g:2, sin:['retorno asistido']},
             {k:'m2', nom:'Regularización', q:'se regularizaron', ex:(T,i) => T.m[i]===2, g:2, sin:['regulariz']} ] },
  { k:'adu', nom:'adultos que acompañan a NNA', art:'los', cu:'cuántos', b:'adu', sin:['adultos acompan','acompanantes'], proc:'Control migratorio · Canalizados', ir:{d:'control', vista:'can', can:'adu'},
    partes:[ {k:'muj', nom:'Mujeres', q:'eran mujeres', ex:(T,i) => T.s[i]===1, g:1, sin:['mujer']}, {k:'hom', nom:'Hombres', q:'eran hombres', ex:(T,i) => T.s[i]===0, g:1, sin:['hombre']} ] },
  { k:'rec', nom:'recibidos de EE. UU.', art:'los', cu:'cuántos', b:'rec', sin:['recibid'], proc:'Control migratorio · Canalizados', ir:{d:'control', vista:'can'}, nota:'Extranjeros que EE. UU. entregó a México, según las O.R. de la frontera norte.',
    partes:[ {k:'ad', nom:'Adultos', q:'eran adultos', med:'ad', g:1, sin:['adulto']}, {k:'me', nom:'Menores', q:'eran menores', med:'me', g:1, sin:['menor']} ] },
  { k:'rep', nom:'mexicanos repatriados', art:'los', cu:'cuántos', b:'rep', sin:['repatriad','repatriacion'], proc:'Protección al migrante · Repatriados', ir:{d:'proteccion'}, nna:true, nota:'Mexicanos que EE. UU. entregó a México por garitas, puentes y vuelos PRIM.',
    partes:[ {k:'ad', nom:'Adultos', q:'eran adultos', med:'ad', g:1, sin:['adulto']}, {k:'me', nom:'NNA', q:'eran NNA', med:'me', g:1, sin:['nna','menores']},
             {k:'ah', nom:'Hombres adultos', q:'eran hombres adultos', med:'ah', g:2, sin:['hombre']}, {k:'am', nom:'Mujeres adultas', q:'eran mujeres adultas', med:'am', g:2, sin:['mujer']},
             {k:'ac', nom:'NNA acompañados', q:'eran NNA acompañados', med:'ac', g:3, sin:['acompanad']}, {k:'na', nom:'NNA no acompañados', q:'eran NNA no acompañados', med:'na', g:3, sin:['no acompanad','solos']},
             {k:'aer', nom:'Vuelos PRIM', q:'llegaron en vuelos PRIM', ex:(T,i) => T.m[i]===1, g:4, sin:['vuelo','aere','prim']} ] },
  { k:'com', prio:true, nom:'mexicanos repatriados en vuelos comerciales', art:'los', cu:'cuántos', b:'com', sin:['vuelos comerciales','vuelo comercial','comerciales','comercial'], tambien:['repatriad','repatriacion','mexican','vuelo'], proc:'Protección al migrante · Repatriados · Vuelos comerciales', ir:{d:'proteccion', com:true}, nna:true,
    nota:'Mexicanos que EE. UU. regresó en vuelos comerciales (no son vuelos PRIM). Vienen en otro archivo: no están en el total de repatriados.',
    partes:[ {k:'ad', nom:'Adultos', q:'eran adultos', med:'ad', g:1, sin:['adulto']}, {k:'me', nom:'NNA', q:'eran NNA', med:'me', g:1, sin:['nna','menores']}, {k:'na', nom:'NNA no acompañados', q:'eran NNA no acompañados', med:'na', g:2, sin:['no acompanad','solos']} ] },
  { k:'gh', prio:true, nom:'mexicanos enviados por EE. UU. a Guatemala u Honduras', art:'los', cu:'cuántos', b:'gh', sin:['guatemala y honduras','guatemala-honduras','guatemala honduras','guatemala u honduras','honduras y guatemala','enviados a guatemala','enviados a honduras','enviados a otros paises','mexicanos enviados','tercer pais','terceros paises','desde guatemala','desde honduras','via guatemala','via honduras','por guatemala','por honduras'], tambien:['repatriad','repatriacion','mexican'], proc:'Protección al migrante · Guatemala y Honduras', ir:{d:'proteccion', vista:'gh'}, nna:true,
    nota:'Mexicanos que EE. UU. envió a Guatemala u Honduras y que México recibe por Ciudad Hidalgo, Chiapas. Casi todos ya están contados en Repatriados (Ciudad Hidalgo): no se suman otra vez.',
    partes:[ {k:'gt', nom:'Desde Guatemala', q:'llegaron desde Guatemala', ex:(T,i) => T.pa[i]===0, g:1, sin:['desde guatemala','enviados a guatemala','via guatemala','por guatemala','guatemala']}, {k:'hn', nom:'Desde Honduras', q:'llegaron desde Honduras', ex:(T,i) => T.pa[i]===1, g:1, sin:['desde honduras','enviados a honduras','via honduras','por honduras','honduras']},
             {k:'me', nom:'NNA', q:'eran NNA', med:'me', g:2, sin:['nna','menores']} ] },
  { k:'cbp', nom:'encuentros de la CBP', art:'los', cu:'cuántos', b:'cbp', sin:['encuentro','cbp','patrulla fronteriza'], proc:'Pulso · Encuentros en EE. UU.', ir:{d:'pulso', ind:'cbp'},
    nota:'Encuentros que registra la CBP en la frontera de EE. UU. con México: los hace EE. UU., no el INM. Incluye mexicanos.',
    partes:[ {k:'mx', nom:'Mexicanos', q:'eran mexicanos', ex:(T,i) => T.n[i]===BASES.cbp.mx, g:1, sin:['mexican']}, {k:'ext', nom:'Extranjeros', q:'eran de otros países', ex:(T,i) => T.n[i]!==BASES.cbp.mx, g:1, sin:['extranjer']} ]
      .concat(CBP ? [['USBP','Patrulla Fronteriza (USBP)','entre puertos',['usbp','patrulla']], ['OFO','Puertos de entrada (OFO)','en puertos de entrada',['ofo','puerto']], ['CBP ONE','Citas CBP ONE','con cita CBP ONE',['one','citas']]]
        .map(([c,nom,q,sn]) => ({ k:c.toLowerCase().replace(' ',''), nom:nom, q:'fueron '+q, ex:(T,i) => T.a[i]===CBP.ag.indexOf(c), g:2, sin:sn })).filter(x => CBP.ag.indexOf(x.k==='cbpone' ? 'CBP ONE' : x.k.toUpperCase())>=0) : []) },
  { k:'tram', nom:'trámites concluidos', art:'los', cu:'cuántos', b:'tram', sin:['tramite','documento','residen','visa','tarjeta'], proc:'Regulación migratoria', ir:{d:'regulacion'}, nota:'Trámites que concluyeron en el INM, con o sin documento.',
    partes: RG ? RG.dic.r.slice(0,3).map((r,j) => ({ k:'r'+j, nom:r, q:['fueron positivos','fueron negativos','se cancelaron'][j] || 'fueron '+r.toLowerCase(), ex:(T,i) => T.r[i]===j, g:1, sin:[['positiv'],['negativ'],['cancelad']][j] || [] }))
             .concat([{k:'muj', nom:'Mujeres', q:'fueron de mujeres', ex:(T,i) => T.s[i]===1, g:2, sin:['mujer']},
               {k:'tar', nom:'Expiden tarjetas', q:'expidieron tarjeta', ex:(T,i) => T.c[i]<RG.tarjetas, g:3, sin:['expiden tarjeta','con tarjeta']}, {k:'notar', nom:'No expiden tarjetas', q:'no expidieron tarjeta', ex:(T,i) => T.c[i]>=RG.tarjetas, g:3, sin:['no expiden','sin tarjeta']}]
               .concat(RG.cols.f ? [{k:'fuera', nom:'Fuera del plazo', q:'quedaron fuera del plazo normativo', ex:(T,i) => T.f[i]===1, g:4, sin:['fuera del plazo','atrasad','plazo']}] : [])) : [] },
  { k:'dv', nom:'extranjeros con documento vigente', art:'los', cu:'cuántos', b:'dv', sin:['documento vigente','documentos vigentes','doc vigente','docs vigentes','con documento','vigente'], proc:'Regulación migratoria · Documentos vigentes', ir:{d:'regulacion', vista:'dv'},
    nota:'Extranjeros con tarjeta de residente o de visitante vigente al último corte: es una foto, no sigue al periodo. Estado y nacionalidad juntos solo existen para las 25 nacionalidades con más documentos.',
    partes:[ {k:'h', nom:'Hombres', q:'son hombres', ex:(T,i) => T.s[i]===0, dim:'sexo', g:1, sin:['hombre']}, {k:'m', nom:'Mujeres', q:'son mujeres', ex:(T,i) => T.s[i]===1, dim:'sexo', g:1, sin:['mujer']} ] },
  { k:'va', nom:'solicitudes de validación de actas', art:'las', cu:'cuántas', b:'va', sin:['validacion','registro civil','actas','acta'], proc:'Regulación migratoria · Registro Civil', ir:{d:'regulacion', vista:'val'},
    nota:'Solicitudes que el INM envió al Registro Civil para validar actas de matrimonio o de nacimiento (se actualiza cada semana). No se publican número de acta, oficialía, libro ni municipio.',
    partes: VAD ? [ {k:'mat', nom:'Matrimonio', q:'fueron de matrimonio', ex:(T,i) => T.a[i]===VAD.acto.indexOf('Matrimonio'), g:1, sin:['matrimon']}, {k:'nac', nom:'Nacimiento', q:'fueron de nacimiento', ex:(T,i) => T.a[i]===VAD.acto.indexOf('Nacimiento'), g:1, sin:['nacimient']},
      {k:'val', nom:'Válidas', q:'resultaron válidas', ex:(T,i) => T.r[i]===VAD.res.indexOf('Válida'), g:2, sin:['validas','validadas']}, {k:'pen', nom:'Pendientes', q:'siguen pendientes', ex:(T,i) => T.r[i]===VAD.res.indexOf('Pendiente'), g:2, sin:['pendient']},
      {k:'nov', nom:'No válidas', q:'resultaron no válidas', ex:(T,i) => T.r[i]===VAD.res.indexOf('No válida'), g:2, sin:['no validas','invalid','no localiz']},
      {k:'otro', nom:'Acta de otro estado', q:'eran actas de otro estado', ex:(T,i) => VAD.ofr[T.e[i]]!=='DGRAM' && VAD.ofr[T.e[i]]!==VAD.ent[T.en[i]], g:3, sin:['otro estado','otra entidad']},
      {k:'rec', nom:'Matrimonio de 30 días o menos', q:'eran matrimonios de 30 días o menos', ex:(T,i) => T.a[i]===VAD.acto.indexOf('Matrimonio') && T.dr[i]>=0 && T.dr[i]<=30, g:4, sin:['reciente']} ] : [] },
  { k:'carp', nom:'personas en caravanas', art:'las', cu:'cuántas', b:'carp', sin:['en caravana','integrantes de caravana','gente en caravana'], proc:'Pulso · Caravanas', ir:{d:'pulso', capa:'car'}, pocos:true,
    nota:'Personas estimadas al salir cada caravana, según los reportes (cifra aproximada). Cada caravana cuenta el día que salió.' },
  { k:'carn', nom:'caravanas', art:'las', cu:'cuántas', b:'carn', sin:['caravana'], proc:'Pulso · Caravanas', ir:{d:'pulso', capa:'car'}, pocos:true,
    nota:'Caravanas registradas, contadas el día que salieron. Las personas son estimadas.' }
].filter(x => BASES[x.b]);
const INDK = Object.fromEntries(IND.map(x => [x.k, x]));
const parteDe = (ind, k) => (ind.partes || []).find(p => p.k===k);

/* ==== [3] CÁLCULO ================================================= */
const MES = ['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'], MESC = MES.map(m => m.slice(0,3));
const iso = f => f.getFullYear()+'-'+String(f.getMonth()+1).padStart(2,'0')+'-'+String(f.getDate()).padStart(2,'0');
const sumaDias = (s, n) => { const f = fecha0(s); f.setDate(f.getDate()+n); return iso(f); };
const difDias = (a, b) => Math.round((fecha0(b) - fecha0(a))/864e5);
const fechaTxt = s => { const f = fecha0(s); return f.getDate()+' '+MESC[f.getMonth()]+' '+f.getFullYear(); };
const rangoTxt = (a, b) => { const x = fecha0(a), y = fecha0(b); return x.getFullYear()===y.getFullYear() ? x.getDate()+' '+MESC[x.getMonth()]+' – '+y.getDate()+' '+MESC[y.getMonth()]+' '+y.getFullYear() : fechaTxt(a)+' – '+fechaTxt(b); };
const finBase = B => sumaDias(B.inicio, B.dias-1);
// Rango común de todas las bases (para el combo de periodo)
const INI = IND.map(x => BASES[x.b].inicio).sort()[0], FIN = IND.map(x => finBase(BASES[x.b])).sort().slice(-1)[0];

// Suma de una medida con filtros. o: { ind, med, ex, filtros{dim:[valores]}, d0, d1, key(i) → índice, nk }
function suma(o){
  const ind = o.ind, B = BASES[ind.b], T = B.T, out = new Float64Array(o.nk || 1);
  const a = Math.max(0, difDias(B.inicio, o.d0)), z = Math.min(B.dias, difDias(B.inicio, o.d1)+1); if (z<=a) return out;
  const v = T[o.med || B.med || 'v'], fk = Object.keys(o.filtros || {}).filter(k => o.filtros[k].length && B.dims[k]), fs = fk.map(k => [T[B.dims[k].col], new Set(o.filtros[k])]);
  const rei = o.rei ? B.reiOR : null, capa = B.capa ? B.capa(new Set(fk.concat(o.dim ? [o.dim] : [], o.exDim ? [o.exDim] : []))) : null; if (B.capa && capa==null) return out;
  for (let i=0;i<T.N;i++){ const d = T.d[i]; if (d<a || d>=z) continue; if (capa!=null && T.L[i]!==capa) continue;
    if (B.ex && !B.ex(i)) continue; if (ind.ex && !ind.ex(T,i)) continue; if (o.ex && !o.ex(T,i)) continue; if (rei && !rei.has(T.e[i])) continue;
    let ok = true; for (const f of fs) if (!f[1].has(f[0][i])){ ok = false; break; } if (!ok) continue;
    out[o.key ? o.key(T,i,d) : 0] += v[i]; }
  return out;
}
const total = o => suma(o)[0];
const medParte = (ind, p) => p ? { med:p.med, ex:p.ex, exDim:p.dim } : {};
// Por dimensión: [[índice, valor], …] de mayor a menor
function porDim(o, dim){ const B = BASES[o.ind.b], D = B.dims[dim], nk = D.vals.length, x = suma(Object.assign({}, o, { dim:dim, nk:nk+1, key:(T,i) => { const v = T[D.col][i]; return v>=0 && v<nk ? v : nk; } }));
  const sinMx = dim==='n' && o.ind.b==='ing' && !o.conMx ? D.vals.indexOf('México') : -1;   // en ingresos, México va aparte («mexicanos que regresan»), no en el ranking de países
  return [...Array(nk).keys()].filter(k => x[k]>0 && k!==sinMx).sort((a,b) => x[b]-x[a]).map(k => [k, x[k]]); }
// Cubetas de tiempo dentro del rango: día, semana (lunes a domingo) o mes
function cubetas(d0, d1, g){
  const n = difDias(d0, d1)+1; g = g==='auto' ? (n<=35 ? 'd' : n<=200 ? 's' : 'm') : g; const l = [];
  let a = d0; while (a<=d1){ const f = fecha0(a); let b;
    if (g==='d') b = a; else if (g==='s'){ const dw = (f.getDay()+6)%7; b = sumaDias(a, 6-dw); } else b = iso(new Date(f.getFullYear(), f.getMonth()+1, 0));
    if (b>d1) b = d1; l.push({ a:a, b:b, inc: g==='s' ? difDias(a,b)<6 : g==='m' ? (fecha0(a).getDate()!==1 || iso(new Date(fecha0(b).getFullYear(), fecha0(b).getMonth()+1, 0))!==b) : false }); a = sumaDias(b, 1); }
  return { g:g, l:l };
}
function serie(o, C){ const B = BASES[o.ind.b], map = new Int32Array(B.dias).fill(-1);
  C.l.forEach((c,k) => { for (let d=Math.max(0,difDias(B.inicio,c.a)); d<=Math.min(B.dias-1,difDias(B.inicio,c.b)); d++) map[d] = k; });
  const x = suma(Object.assign({}, o, { nk:C.l.length+1, key:(T,i,d) => map[d]<0 ? C.l.length : map[d] })); return Array.from(x).slice(0, C.l.length); }

/* ==== [4] TEXTO LIBRE ============================================= */
const norm = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().replace(/[^a-z0-9ñ ]/g,' ').replace(/\s+/g,' ').trim();
const VACIAS = new Set('de del la las el los en y o a por que cuantos cuantas cuanto cuanta fueron fue son eran es con para al se un una mas cual cuales como hay total totales numero cantidad quiero ver dame muestrame entre desde hasta durante periodo ultimo ultima ultimos ultimas su sus lo le les mi me nos ese esa este esta estos estas todo toda todos todas cada casos personas gente migrantes eran iban llegaron salieron tienen terminaron tuvieron hubo han fue registrados registradas cifra cifras datos no'.split(' '));
const DESG_TXT = [['nacionalidad','n'],['pais','n'],['paises','n'],['origen','n'],['estado','e'],['estados','e'],['entidad','e'],['o r','e'],['or','e'],['oficina de representacion','e'],['punto','p'],['puntos','p'],['estacion','est'],['estaciones','est'],['via','via'],['sexo','sexo'],['edad','edad'],['condicion','cond'],['motivo','mot'],['motivo de estancia','mot'],['plazo','plz'],['documento','doc'],['tipo','tipo'],['resultado','res'],['oficina','of'],['modalidad','mod'],['sector','sec'],['sectores','sec'],['agencia','ag'],['agencias','ag'],['lugar de salida','sal'],['salida','sal'],['caravana','car'],['caravanas','car'],['nombre','car'],['tipo de acta','acto'],['acta','acto'],['entidad de registro','ent'],['oficina solicitante','sol'],['tramite','tr'],['mes','t:m'],['meses','t:m'],['semana','t:s'],['dia','t:d'],['dias','t:d']];
// Vocabulario que genera robot/vocabulario.py (nombres alternos, gentilicios, abreviaturas, sinónimos)
const VOC = window.IANAMI_VOC || { n:{}, e:{}, p:{}, gent:{}, sin:{} };
const GENT = VOC.gent;
// Formas completas de las palabras del dominio: sirven para corregir errores de escritura («rescatdos» → «rescatados»)
const FORMAS = ('rescatados rescatadas rescates rescate presentados presentadas canalizados canalizadas internaciones internados ingresos rechazos rechazados '+
  'repatriados repatriadas tramites tramite documentos documento retornados deportados recibidos adultos adultas menores mujeres hombres acompanados '+
  'solos separados aereo aerea aereos vuelos terrestre cruceros maritimo nacionalidad nacionalidades estado estados punto puntos estacion estaciones '+
  'oficina oficinas modalidad condicion motivo sexo edad resultado tipo mes meses semana semanas dia dias mensual semanal diario contra comparado '+
  'sistema sirenna reincidentes primera vez destino visas residentes regularizacion retorno asistido positivos negativos cancelados principales top '+
  'crecio crecieron crecimiento subio subieron aumento aumentaron incremento disminuyo disminuyeron disminucion cayo cayeron caida bajaron variacion cambio cambiaron cambios '+
  'mayor menor trimestre quincena segunda tercer porque dos tres cuatro cinco seis').split(' ');
let DICC = null;   // palabras conocidas, se arma la primera vez
function diccionario(){
  if (DICC) return DICC; const w = new Set(FORMAS.concat(MES));
  const mete = t => norm(t).split(' ').forEach(x => { if (x.length>=3) w.add(x); });
  Object.values(BASES).forEach(B => Object.values(B.dims).forEach(D => D.vals.forEach(mete)));
  IND.forEach(x => { mete(x.nom); x.sin.forEach(mete); (x.partes || []).forEach(p => { mete(p.nom); p.sin.forEach(mete); }); });
  ['n','e','p'].forEach(k => Object.keys(VOC[k] || {}).forEach(mete)); Object.keys(VOC.sin || {}).forEach(mete);
  VACIAS.forEach(x => w.delete(x)); DICC = [...w]; return DICC;
}
// Distancia de edición (con transposición), cortando cuando pasa del máximo
function distancia(a, b, max){
  if (Math.abs(a.length-b.length)>max) return max+1; const d = [];
  for (let i=0;i<=a.length;i++){ d[i] = [i]; } for (let j=1;j<=b.length;j++) d[0][j] = j;
  for (let i=1;i<=a.length;i++){ let mn = 1e9; for (let j=1;j<=b.length;j++){ const c = a[i-1]===b[j-1] ? 0 : 1;
    d[i][j] = Math.min(d[i-1][j]+1, d[i][j-1]+1, d[i-1][j-1]+c); if (i>1 && j>1 && a[i-1]===b[j-2] && a[i-2]===b[j-1]) d[i][j] = Math.min(d[i][j], d[i-2][j-2]+1); mn = Math.min(mn, d[i][j]); }
    if (mn>max) return max+1; }
  return d[a.length][b.length];
}
// Prepara el texto: aplica sinónimos y corrige palabras mal escritas; devuelve el texto y las correcciones hechas
function preparar(txt){
  let t = ' '+norm(txt)+' '; const fix = [];
  Object.keys(VOC.sin || {}).sort((a,b) => b.length-a.length).forEach(k => { const v = VOC.sin[k]; t = t.split(' '+k+' ').join(' '+(v ? v+' ' : '')); });
  const D = diccionario(), raices = IND.flatMap(x => x.sin.concat((x.partes || []).flatMap(p => p.sin))).concat(Object.keys(GENT));
  t = ' '+t.trim().split(' ').map(w => {
    if (w.length<5 || VACIAS.has(w) || /\d/.test(w) || D.indexOf(w)>=0 || raices.some(r => w.startsWith(r))) return w;
    const max = w.length>=8 ? 2 : 1; let mejor = null, dm = max+1;
    for (const c of D){ if (c[0]!==w[0] || Math.abs(c.length-w.length)>max) continue; const x = distancia(w, c, max); if (x<dm){ dm = x; mejor = c; if (x===1 && max===1) break; } }
    if (mejor){ fix.push([w, mejor]); return mejor; } return w;
  }).join(' ')+' ';
  return { t:t, fix:fix };
}
// Palabras clave de documentos (DGRAM) → texto que contiene el nombre del documento
const DOCK = [['humanitari','Humanitario'],['regional','Regional'],['fronteriz','Fronterizo'],['permanente','Permanente'],['estudiant','Estudiante'],['temporal','Temporal'],['adopcion','Adopción'],['empleador','empleador']];
let VLARGOS = null;
function valoresLargos(){ if (VLARGOS) return VLARGOS; const S = new Set();
  Object.values(BASES).forEach(B => Object.values(B.dims).forEach(D => D.vals.forEach(v => { [norm(v), norm(String(v).replace(/\s*\([^)]*\)/g, ''))].forEach(n => { if (n.indexOf(' ')>0 && n.length>=6) S.add(n); }); })));
  // los que también son nombre de una parte («retorno asistido», «deportación») se dejan libres para que la parte se reconozca
  IND.forEach(x => (x.partes || []).forEach(q => [q.nom].concat(q.sin || []).forEach(t => S.delete(norm(t)))));
  return VLARGOS = [...S].sort((a,b) => b.length-a.length); }
// Sin indicador, pero con un valor que solo existe en una base («razones humanitarias», «retorno asistido», «garita»):
// se toma el indicador de esa base. Las dimensiones comunes (país, estado, oficina, sexo, edad) no deciden.
const COMUNES = new Set(['n','e','of','sexo','edad']);
// «este año», «el año pasado»: se cambian por el año (el del último dato)
const anioRel = txt => { const y = +FIN.slice(0,4); return String(txt).replace(/\b(del|en el|el|de)?\s*a[ñn]o\s+(pasado|anterior)\b/gi, ' '+(y-1)+' ').replace(/\b(este|en este|del|de este|en el)\s+a[ñn]o(\s+en\s+curso)?\b/gi, ' '+y+' ').replace(/\ba[ñn]o\s+en\s+curso\b/gi, ' '+y+' '); };
function entender(txt){ txt = anioRel(txt); const q = entender0(txt);
  if (q.perfil || !(q.avisos || []).some(a => /^No reconocí qué quieres ver/.test(a))) return q;
  const t = ' '+norm(txt)+' ', vistos = new Set();
  for (const ind of IND){ const B = BASES[ind.b]; if (!B || vistos.has(ind.b)) continue; vistos.add(ind.b);
    const hay = Object.keys(B.dims).some(k => !COMUNES.has(k) && B.dims[k].vals.some(v => { const n = norm(String(v).replace(/\s*\([^)]*\)/g,'')); return n.length>=5 && t.indexOf(' '+n+' ')>=0; }));
    if (hay){ const q2 = entender0(ind.nom+' '+txt); if (!(q2.avisos || []).some(a => /^No reconocí qué quieres ver/.test(a))) return q2; } }
  return q; }
function entender0(txt){
  // nombre completo de un indicador (lo escribe el autocompletado): se reconoce antes de aplicar sinónimos, que lo deformarían
  // («ingresos al país (extranjeros y mexicanos)» → «internaciones al nacionalidad mexicanos»). Solo nombres de dos palabras o más.
  const crudo = ' '+norm(txt)+' '; let fijo = null;
  IND.filter(x => norm(x.nom).indexOf(' ')>0).sort((a,b) => norm(b.nom).length-norm(a.nom).length).some(x => { const n = ' '+norm(x.nom)+' ', i = crudo.indexOf(n); if (i<0) return false; fijo = x; txt = crudo.slice(0, i)+' '+crudo.slice(i+n.length); return true; });
  // «mexicanos repatriados» + comerciales / Guatemala-Honduras: se va al archivo específico
  if (fijo && fijo.k==='rep'){ if (INDK.com && / comercial/.test(crudo)) fijo = INDK.com; else if (INDK.gh && / (guatemala|honduras)/.test(crudo)) fijo = INDK.gh; }
  // nombres de lugares y países de varias palabras («países bajos», «puente internacional ojinaga»): se protegen antes de aplicar
  // sinónimos y correcciones, que los deformarían, y se devuelven tal cual después
  const ALLV = valoresLargos(); let txt2 = ' '+norm(txt)+' '; ALLV.forEach((n,k) => { if (txt2.indexOf(' '+n+' ')>=0) txt2 = txt2.split(' '+n+' ').join(' qv'+k+'q '); });
  const pre = preparar(txt2); let t = pre.t;    // los nombres protegidos se devuelven antes de leer los filtros (paso 4)
  const usado = [], avisos = [], q = nuevaQ(), pos = {};
  const toma = w => { const i = t.indexOf(' '+w+' '); if (i<0) return false; usado.push(w); t = t.slice(0,i)+' '+'_'.repeat(w.length)+' '+t.slice(i+w.length+2); return true; };
  const tomaRaiz = r => { const m = t.match(new RegExp(' ('+r+'[a-zñ]*)')); if (!m) return false; return toma(m[1]); };
  const tomaTodo = r => { let k = 0; while (tomaRaiz(r)) k++; return k>0; };
  const filtro = (dim, i, at) => { q.filtros[dim] = q.filtros[dim] || []; if (q.filtros[dim].indexOf(i)<0 && q.filtros[dim].length<3){ q.filtros[dim].push(i); pos[dim+':'+i] = at; } };
  // 0. quincena: se lee antes que todo («primera» no es «vuelos PRIM»)
  const quin = t.match(/ (primera|segunda) quincena /); if (quin){ toma(quin[1]); toma('quincena'); }
  // 1. indicador: el que aparece primero; se consume solo esa palabra (las demás pueden ser partes, como «deportados»)
  const cand = fijo ? [[fijo, 0, '']] : IND.map(x => { let at = 1e9, w = ''; x.sin.forEach(s => { const m = t.match(new RegExp(' ('+s+'[a-zñ]*)')); if (m && m.index<at){ at = m.index; w = m[1]; } }); if (x.k==='gh' && at===1e9 && / repatri/.test(t)){ const m = t.match(/ (guatemala|honduras)/); if (m){ at = m.index; w = ''; } }   // repatriados + Guatemala/Honduras: solo existe como envío a esos países
    return [x, at, w]; }).filter(x => x[1]<1e9).sort((a,b) => (b[0].prio ? 1 : 0)-(a[0].prio ? 1 : 0) || a[1]-b[1] || b[2].length-a[2].length);   // los más específicos (vuelos comerciales, Guatemala-Honduras) ganan a «repatriados»
  if (cand.length){ q.ind = cand[0][0].k; if (cand[0][2]) toma(cand[0][2]);
    // si la palabra que dio el indicador es también una de sus partes («deportados»), cuenta como parte
    (cand[0][0].partes || []).forEach(p => { if (p.sin.some(sx => cand[0][2].startsWith(sx))) q.partes.push(p.k); }); }
  const ind = INDK[q.ind], B = BASES[ind.b];
  if (cand.length && !fijo) norm(ind.nom).split(' ').forEach(w => { if (w.length>2 && !VACIAS.has(w)) toma(w); });   // el autocompletado escribe el nombre completo
  if (q.ind==='rec'){ ['de ee uu','de eeuu','de estados unidos','ee uu','eeuu','estados unidos'].some(toma); }
  // 2. desglose: «por X»
  DESG_TXT.slice().sort((a,b) => b[0].length-a[0].length).forEach(([w,d]) => { if (t.indexOf(' por '+w+' ')>=0){ toma('por'); toma(w);
    if (d.startsWith('t:')){ q.desg = 't'; q.gran = d.slice(2); } else if (B.dims[d]) q.desg = d; else avisos.push(cap(ind.nom)+' no se puede desglosar por '+w+': esta base no lo trae.'); } });
  if (/ (mensual|diari|semanal)/.test(t)){ q.desg = 't'; q.gran = / mensual/.test(t) ? 'm' : / semanal/.test(t) ? 's' : 'd'; tomaRaiz('mensual') || tomaRaiz('semanal') || tomaRaiz('diari'); }
  // 3. partes: primero por su nombre completo («NNA no acompañados»), luego por sus palabras clave
  const P = (ind.partes || []).slice().sort((a,b) => norm(b.nom).length-norm(a.nom).length);
  P.forEach(p => { if (toma(norm(p.nom))){ q.partes.push(p.k); p.sin.forEach(tomaTodo); } });
  P.slice().sort((a,b) => Math.max(...b.sin.map(x => x.length))-Math.max(...a.sin.map(x => x.length))).forEach(p => { if (q.partes.indexOf(p.k)<0 && p.sin.some(sx => tomaRaiz(sx))){ q.partes.push(p.k); p.sin.forEach(tomaTodo); } });
  ind.sin.concat(ind.tambien || []).forEach(tomaTodo);
  if (q.ind==='gh' && / guatemala/.test(crudo) && / honduras/.test(crudo)) q.partes = q.partes.filter(k => k!=='gt' && k!=='hn');
  // 4. valores de filtro (nombres de nacionalidades, estados, puntos…), el más largo primero; se guardan en el orden del texto
  t = t.replace(/qv(\d+)q/g, (m,k) => ALLV[+k]);
  const vals = []; Object.keys(B.dims).forEach(dim => B.dims[dim].vals.forEach((v,i) => { const n = norm(v); if (n.length>=4) vals.push([n, dim, i]);
    const sinPar = norm(String(v).replace(/\s*\([^)]*\)/g, '')); if (sinPar.length>=4 && sinPar!==n) vals.push([sinPar, dim, i]);          // «Tulum (vuelos PRIM)» también como «tulum»
    const sinPre = norm(String(v).replace(/^(A\.\s*I\.|Aeropuerto Internacional( de)?|Puente Internacional|Garita|Punto de Internaci[oó]n|OR|O\.R\.|SRF|RL)\s+/i, '')); if (sinPre.length>=4 && sinPre!==n && sinPre!==sinPar) vals.push([sinPre, dim, i]); }));
  vals.push(['eeuu','n',B.dims.n ? B.dims.n.vals.indexOf('EE. UU.') : -1], ['ee uu','n',B.dims.n ? B.dims.n.vals.indexOf('EE. UU.') : -1], ['cdmx','e',B.dims.e ? B.dims.e.vals.indexOf('Ciudad de México') : -1]);
  ['n','e','p'].forEach(dim => { if (!B.dims[dim]) return; Object.keys(VOC[dim] || {}).forEach(a => { const i = B.dims[dim].vals.indexOf(VOC[dim][a]); if (i>=0 && a.length>=2 && !VACIAS.has(a) && ['sin','son','ver','col','mor'].indexOf(a)<0) vals.push([a, dim, i]); }); });
  vals.filter(v => v[2]>=0).sort((a,b) => b[0].length-a[0].length).forEach(([n,dim,i]) => { const at = t.indexOf(' '+n+' '); if (at>=0 && toma(n)) filtro(dim, i, at); });
  if (B.dims.n) Object.keys(GENT).forEach(g => { const m = t.match(new RegExp(' ('+g+'[a-zñ]*)')); if (m){ const i = B.dims.n.vals.indexOf(GENT[g]); if (i>=0){ filtro('n', i, m.index); toma(m[1]); } } });
  if (B.dims.doc) DOCK.forEach(([w,txt]) => { const m = t.match(new RegExp(' ('+w+'[a-zñ]*)')); if (m){ const i = B.dims.doc.vals.findIndex(v => v.indexOf(txt)>=0); if (i>=0){ filtro('doc', i, m.index); toma(m[1]); tomaRaiz('visa') || tomaRaiz('tarjeta') || tomaRaiz('residen'); } } });
  Object.keys(q.filtros).forEach(d => q.filtros[d].sort((a,b) => pos[d+':'+a]-pos[d+':'+b]));
  // «extranjeros que ingresaron…»: el vocabulario borra «extranjeros» (palabra de relleno en otros temas), así que se busca en el texto original
  if (q.ind==='ing' && INDK.ingext && / extranjer/.test(' '+norm(txt)) && !/ mexican/.test(' '+norm(txt)) && !(q.filtros.n || []).length){ q.ind = 'ingext'; q.partes = q.partes.filter(k => k!=='ext' && k!=='mx'); }
  if (q.ind==='ing' && q.filtros.n && q.filtros.n.length===1 && q.filtros.n[0]===MXc && INDK.ingmx){ q.ind = 'ingmx'; delete q.filtros.n; q.partes = q.partes.filter(k => k!=='mx' && k!=='ext'); }    // «ingresos de mexicanos»: se responde como «mexicanos que ingresaron»
  // 5. periodo (uno o dos meses; con dos meses se comparan)
  const anio = t.match(/ (20\d\d) /), finB = fecha0(finBase(B)), ms = MES.map((m,i) => [i, t.indexOf(' '+m+' ')]).filter(x => x[1]>=0).sort((a,b) => a[1]-b[1]), mes = ms.length ? ms[0][0] : -1;
  // mes sin año: el más reciente que ya está completo en la base (o su primera quincena, si eso se pregunta); con año, ese mismo
  const rangoMes = m => { let y = anio ? +anio[1] : finB.getFullYear(); const hasta = y => quin && quin[1]==='primera' && ms.length<2 ? new Date(y, m, 15) : new Date(y, m+1, 0);
    if (!anio && hasta(y)>finB) y--; return [iso(new Date(y, m, 1)), iso(new Date(y, m+1, 0))]; };
  if (ms.length>=2){ ms.forEach(x => toma(MES[x[0]])); if (anio) toma(anio[1]); const r2 = ms.slice(0,2).map(x => rangoMes(x[0])).sort((a,b) => a[0]<b[0] ? -1 : 1); q.cmpA = r2[0]; q.d0 = r2[1][0]; q.d1 = r2[1][1]; q.dir = 'ambos'; }
  else if (mes>=0){ toma(MES[mes]); if (anio) toma(anio[1]); const r1 = rangoMes(mes); q.d0 = r1[0]; q.d1 = r1[1];
    if (quin){ if (quin[1]==='primera') q.d1 = sumaDias(q.d0, 14); else q.d0 = sumaDias(q.d0, 15); } }
  else if (anio){ toma(anio[1]); q.d0 = anio[1]+'-01-01'; q.d1 = anio[1]+'-12-31'; }
  // «desde octubre 2024», «de octubre 2024 a la fecha», «a partir de enero»: del inicio de ese mes al último dato
  if (mes>=0 && ms.length<2 && !quin && (/ (desde|partir) /.test(t) || / (a la fecha|hasta la fecha|hasta hoy|a hoy|al dia de hoy|a la actualidad|hasta ahora) /.test(t))){ q.d1 = finBase(B); ['partir','fecha','hoy','actualidad','ahora','dia'].forEach(w => { if (t.indexOf(' '+w+' ')>=0) toma(w); }); }
  if (toma('sheinbaum')){ q.d0 = '2024-10-01'; }
  if (/ ultim[oa] mes /.test(t)){ tomaRaiz('ultim'); toma('mes'); q.d0 = iso(new Date(fecha0(FIN).getFullYear(), fecha0(FIN).getMonth(), 1)); }
  if (/ ultima semana /.test(t)){ tomaRaiz('ultim'); toma('semana'); q.d0 = sumaDias(FIN, -6); }
  const NUM = { dos:2, tres:3, cuatro:4, cinco:5, seis:6 }, rel = t.match(/ ultim[oa]s (\d{1,3}|dos|tres|cuatro|cinco|seis) (dias|semanas|meses) /);
  if (rel){ const k = NUM[rel[1]] || +rel[1]; tomaRaiz('ultim'); toma(rel[1]); toma(rel[2]); const f = finBase(B);
    if (rel[2]==='dias'){ q.d0 = sumaDias(f, -(k-1)); } else if (rel[2]==='semanas'){ q.d0 = sumaDias(f, -(7*k-1)); } else { const x = fecha0(f); q.d0 = iso(new Date(x.getFullYear(), x.getMonth()-k+1, 1)); } q.d1 = f; }
  if (/ ultimo trimestre /.test(t)){ tomaRaiz('ultim'); toma('trimestre'); const x = fecha0(finBase(B)); q.d0 = iso(new Date(x.getFullYear(), x.getMonth()-2, 1)); q.d1 = finBase(B); }
  // 5b. cambio: «qué nacionalidad creció más», «cuáles bajaron», «cambio en noviembre»
  const PAL = / (crecio|crecieron|crecimiento|subio|subieron|aumento|aumentaron|incremento|disminuyo|disminuyeron|disminucion|cayo|cayeron|caida|bajaron|variacion|cambio|cambiaron|cambios) /, cm = t.match(PAL);
  if (cm || q.cmpA){ if (cm){ toma(cm[1]); while (t.match(PAL)) toma(t.match(PAL)[1]); }
    if (!q.dir) q.dir = cm && /(disminu|cay|caida|bajaron)/.test(cm[1]) ? 'baja' : cm && /(crec|sub|aument|increment)/.test(cm[1]) ? 'sube' : 'ambos';
    if (!q.cmpA){ const fb = fecha0(q.d1<finBase(B) ? q.d1 : finBase(B)); let y = fb.getFullYear(), m = fb.getMonth();
      if (mes<0 && iso(new Date(y, m+1, 0))>finBase(B)){ m--; if (m<0){ m = 11; y--; } }          // sin mes dicho: el último mes completo
      if (mes<0){ q.d0 = iso(new Date(y, m, 1)); q.d1 = iso(new Date(y, m+1, 0)); }
      const a = fecha0(q.d0); q.cmpA = [iso(new Date(a.getFullYear(), a.getMonth()-1, 1)), iso(new Date(a.getFullYear(), a.getMonth(), 0))]; }
    [['nacionalidad','n'],['nacionalidades','n'],['pais','n'],['paises','n'],['o r','e'],['estado','e'],['estados','e'],['entidad','e'],['punto','p'],['puntos','p'],['estacion','est'],['estaciones','est'],['oficina','of'],['oficinas','of']]
      .forEach(([w,d]) => { if (!q.desg && t.indexOf(' '+w+' ')>=0 && B.dims[d]){ toma(w); q.desg = d; } }); }
  // 5c. «por qué»: se responde con cifras, no con causas
  if (/ (porque|por que) /.test(' '+norm(txt)+' ') && /^\s*(por que|porque)/.test(norm(txt))){ toma('porque'); avisos.push('Pregunta a INAMI responde con las cifras de las bases; no explica causas. Para lo que pasó en un país, elige la nacionalidad en el Pulso y revisa su Contexto.'); }
  // 6. comparar, fuente y top
  if (/ (sistema|sirenna) /.test(t) && q.ind==='resc'){ q.fuente = 'cmp'; toma('sistema'); toma('sirenna'); tomaRaiz('compar'); }
  if (/ (vs|contra|comparad|compara|frente a) /.test(t)){ q.cmp = true; ['vs','contra','frente'].forEach(w => { while (toma(w)); }); tomaRaiz('compar'); }
  const top = t.match(/ (?:top|principales|primer[oa]s) (\d{1,2}) /); if (top){ q.top = Math.max(3, Math.min(30, +top[1])); tomaRaiz('top') || tomaRaiz('principales') || tomaRaiz('primer'); toma(top[1]); }
  // 6b. sexo («niñas», «mujeres», «hombres») y oficina por su ciudad («oficina de Tapachula» → SRF Zona Sur (Tapachula))
  if (B.dims.sexo){ const sx = B.dims.sexo.vals, P = pre.t; if (/ ninas? /.test(P) && !/ ninos? /.test(P) && !/adolescent/.test(P) && sx.indexOf('Mujeres')>=0){ toma('ninas') || toma('nina'); filtro('sexo', sx.indexOf('Mujeres'), P.indexOf(' nina')); }
    [['mujer','Mujeres'],['femen','Mujeres'],['hombre','Hombres'],['mascul','Hombres'],['varon','Hombres']].forEach(([w,v]) => { const m = t.match(new RegExp(' ('+w+'[a-z]*) ')), i = sx.indexOf(v); if (m && i>=0 && toma(m[1])) filtro('sexo', i, m.index); }); }
  if (B.dims.of){ B.dims.of.vals.forEach((v,i) => { const par = (String(v).match(/\(([^)]+)\)/) || [])[1]; if (!par) return; const w = norm(par).trim(); const at = t.indexOf(' '+w+' '); if (w && at>=0 && toma(w)) filtro('of', i, at); });
    if (q.filtros.of) tomaRaiz('oficin'); }
  // 7. conceptos de otras bases: avisar, no ignorar
  const fuera = [['mujer','sexo'],['hombre','sexo'],['nina','sexo'],['edad','edad'],['aere','via'],['vuelo','via'],['terrestre','via'],['estacion','est'],['punto','p'],['nacionalidad','n'],['documento','doc']];
  fuera.forEach(([w,dim]) => { const m = t.match(new RegExp(' ('+w+'[a-z]*)')); if (m && !B.dims[dim] && !(ind.partes||[]).some(p => p.sin.some(sx => sx.startsWith(w)))){ toma(m[1]); avisos.push(cap(ind.nom)+': la base no trae '+{sexo:'sexo',edad:'edad',via:'vía',est:'estación',p:'punto',n:'nacionalidad',doc:'documento'}[dim]+'. La respuesta no está filtrada por «'+m[1]+'».'); } });
  if (!B.dims.n && /mexican/.test(t)) tomaTodo('mexican');
  if (q.filtros.e){ toma('o r') || toma('or'); }
  let resto = t.split(' ').filter(w => w && !/^_+$/.test(w) && !VACIAS.has(w) && !/^\d+$/.test(w));
  if (resto.length){ const inv = {}; pre.fix.forEach(f => { inv[f[1]] = f[0]; }); pre.fix = pre.fix.filter(f => resto.indexOf(f[1])<0); resto = resto.map(w => inv[w] || w); }
  if (resto.length) avisos.unshift('No reconocí: «'+resto.join(' ')+'». La respuesta no lo toma en cuenta.');
  // solo un país o solo un estado, sin indicador: perfil con todo lo del Pulso
  const fk = Object.keys(q.filtros), solo = fk.length===1 && (fk[0]==='n' || fk[0]==='e') && q.filtros[fk[0]].length===1;
  if (!cand.length && !resto.length && solo && !q.desg && !q.cmpA && !q.cmp && !q.partes.length){ const nm = B.dims[fk[0]].vals[q.filtros[fk[0]][0]]; if (nm!=='México') q.perfil = { dim:fk[0], nom:nm }; }
  // un país y un estado, sin indicador: perfil del cruce («Puebla Alemania» → todo lo de alemanes en Puebla)
  const cruce = fk.length===2 && q.filtros.n && q.filtros.e && q.filtros.n.length===1 && q.filtros.e.length===1;
  if (!cand.length && !resto.length && cruce && !q.desg && !q.cmpA && !q.cmp && !q.partes.length){ const nn = B.dims.n.vals[q.filtros.n[0]], ne = B.dims.e.vals[q.filtros.e[0]];
    if (nn!=='México') q.perfil = { dim:'n', nom:nn, cz:{ dim:'e', nom:ne } }; }
  if (!cand.length && !q.perfil) avisos.unshift('No reconocí qué quieres ver; se muestra '+ind.nom+'. Elígelo en «Qué» o prueba una de las sugerencias.');
  limitar(q);
  if (!cand.length && !q.perfil){ const fx = fraseFiltros(q), per = mes>=0 ? ' en '+MES[mes] : ''; q.sugs = ['rescatados','ingresos','NNA canalizados'].map(x => x+(fx ? ' '+fx : '')+per); } q.avisos = avisos; q.entendi = usado; q.fix = pre.fix; return q;
}

/* ---- Perfil: todo lo del Pulso para una nacionalidad o una O.R. en el periodo. Se activa al escribir solo el país
   («Venezuela», «venezolanos») o solo el estado («Chiapas», «O.R. Chiapas»). Las cifras no se suman entre sí: una
   persona puede contar en varios indicadores. Canalizados = NNA + adultos que los acompañan (como en el Pulso). */
const PFD = () => [['Regular', VERDE, [['ing','Ingresos',['ing']], ['rech','Rechazos',['rech']], ['tram','Trámites concluidos',['tram']], ['docs','Extranjeros con documento vigente',null]]],
  ['Irregular', ROJO, [['resc','Rescatados',['resc']], ['pres','Presentados',['pres']], ['can','Canalizados al DIF',['nna','adu']], ['ret','Retornados',['ret']]]],
  ['Desde EE. UU.', OCRE, [['rec','Recibidos de EE. UU.',['rec']], ['rep','Mexicanos repatriados',['rep']], ['cbp','Encuentros CBP (en EE. UU.)',['cbp']]]]];
const IR_PF = { can:'nna' };
const palabras = v => v>=1e6 ? (v/1e6).toFixed(1).replace('.0','')+' millones' : v>=1e4 ? Math.round(v/1e3)+' mil' : miles(v);
function idxNom(vals, nom){ let i = vals.indexOf(nom); if (i<0){ const n = norm(nom); i = vals.findIndex(v => norm(v)===n); } return i; }
// Mide un renglón del perfil sumando sus bases; null si ninguna base trae esa dimensión (repatriados no tiene nacionalidad)
function medirPF(ks, dim, nom, d0, d1, C, M, cz){
  const otra = dim==='n' ? 'e' : 'n', top = new Map(); let tot = 0, dias = 0, ok = false, fin = null; const sem = new Array(C.l.length).fill(0), cmp = M ? [0, 0, 0, 0] : null;
  ks.forEach(k => { const ind = INDK[k]; if (!ind) return; const B = BASES[ind.b]; if (!B.dims[dim] || (cz && !B.dims[cz.dim])) return; ok = true;
    const j = cz ? idxNom(B.dims[cz.dim].vals, cz.nom) : -1; if (cz && j<0) return;
    const i = idxNom(B.dims[dim].vals, nom), a = d0>B.inicio ? d0 : B.inicio, z = d1<finBase(B) ? d1 : finBase(B); if (fin==null || finBase(B)<fin) fin = finBase(B);
    dias = Math.max(dias, z>=a ? difDias(a, z)+1 : 0); if (i<0 || z<a) return;
    const o = { ind:ind, filtros:Object.assign({ [dim]:[i] }, cz ? { [cz.dim]:[j] } : {}), d0:a, d1:z }; tot += total(o); serie(o, C).forEach((x,j) => sem[j] += x);
    if (!cz && B.dims[otra]) porDim(Object.assign({ conMx:true }, o), otra).forEach(([j,x]) => { const nm = B.dims[otra].vals[j]; top.set(nm, (top.get(nm) || 0) + x); });
    if (M) M.forEach((p,j) => { const pa = p[0]>B.inicio ? p[0] : B.inicio, pz = p[1]<finBase(B) ? p[1] : finBase(B); if (pz<pa) return; cmp[j*2] += total(Object.assign({}, o, { d0:pa, d1:pz })); cmp[j*2+1] = difDias(pa, pz)+1; }); });
  if (!ok) return null;
  const t1 = [...top].filter(x => x[0]!=='México').sort((a,b) => b[1]-a[1])[0];
  const cam = cmp && cmp[0]>=300 && cmp[1] && cmp[3] ? ((cmp[2]/cmp[3])/(cmp[0]/cmp[1])-1)*100 : null;
  return { tot:tot, dia:dias ? tot/dias : 0, sem:sem, top:t1 && tot ? [t1[0], deCien(t1[1], tot)] : null, cam:cam, fin:fin, mx:top.get('México') || 0 };
}
// Con qué se compara: los días anteriores del mismo largo; si las bases no llegan, el último mes completo contra el anterior
function comparacionPF(d0, d1){ const n = difDias(d0, d1)+1, a0 = sumaDias(d0, -n), a1 = sumaDias(d0, -1);
  if (a0>=INI) return { M:[[a0, a1], [d0, d1]], txt:'contra los '+n+' días anteriores', corto:'contra los '+n+' días anteriores' };
  const f = fecha0(d1); let y = f.getFullYear(), m = f.getMonth(); if (iso(new Date(y, m+1, 0))>d1){ m--; if (m<0){ m = 11; y--; } }
  const B = [iso(new Date(y, m, 1)), iso(new Date(y, m+1, 0))], A = [iso(new Date(y, m-1, 1)), iso(new Date(y, m, 0))];
  if (A[0]<d0) return null; return { M:[A, B], txt:MES[fecha0(B[0]).getMonth()]+' contra '+MES[fecha0(A[0]).getMonth()], corto:MESC[fecha0(B[0]).getMonth()]+'. contra '+MESC[fecha0(A[0]).getMonth()]+'.', B:B }; }
function docsPF(dim, nom){ const D = window.IANAMI_DATOS; if (!D || !D.docs) return null;
  if (dim==='n'){ const i = idxNom(D.nats.map(x => x[0]), nom), r = i>=0 && D.docs.nat ? D.docs.nat[i] : null; return r ? { tot:r[0], h:r[1], m:r[2] } : null; }
  const i = idxNom(D.ests, nom); return i>=0 && D.docs.est ? { tot:D.docs.est[i] } : null; }
function perfil(q){
  const dim = q.perfil.dim, nom = q.perfil.nom, cz = q.perfil.cz, C = cubetas(q.d0, q.d1, 's'), cp = comparacionPF(q.d0, q.d1), g = [], YS = aniosDe(q.d0, q.d1);
  PFD().forEach(([gn, col, l]) => { const cs = []; l.forEach(([k, n, ks]) => { if (k==='docs'){ const d = cz ? null : docsPF(dim, nom); if (d && d.tot) cs.push(Object.assign({ k:k, nom:n }, d)); return; }
      const m = medirPF(ks, dim, nom, q.d0, q.d1, C, cp && cp.M, cz); if (m && m.tot>0){ if (YS.length>1) m.anios = (YS.map(Y => Object.assign({ v:(medirPF(ks, dim, nom, Y.a, Y.b, cubetas(Y.a, Y.b, 'm'), null, cz) || { tot:0 }).tot }, Y))); cs.push(Object.assign({ k:k, nom:n, ir:IR_PF[k] || k }, m)); } });
    g.push({ nom:gn, col:col, cs:cs }); });
  const todas = [].concat(...g.map(x => x.cs)), de = k => todas.find(c => c.k===k), ing = de('ing'), res = de('resc'), nat = dim==='n';
  const vac = c => c.k==='tram' && cp && cp.B && cp.B[0].slice(5,7)==='12';      // el INM cierra oficinas a fin de año
  const fr = [];
  if (ing) fr.push('Entraron <b>'+palabras(ing.tot)+(nat ? ' personas de '+esc(nom)+'</b> por puntos de internación' : ' personas</b> por '+esc(nom)+' ('+palabras(ing.tot-ing.mx)+' extranjeros y '+palabras(ing.mx)+' mexicanos)'+(ing.top ? ', '+ing.top[1]+'% de '+esc(ing.top[0]) : '')));
  if (res) fr.push((ing ? 'hubo ' : 'Hubo ')+'<b>'+palabras(res.tot)+' rescates</b>'+(res.top ? ', '+res.top[1]+'% '+(nat ? 'en ' : 'de ')+esc(res.top[0]) : ''));
  const cam = todas.filter(c => c.cam!=null && Math.abs(c.cam)>=5).sort((a,b) => Math.abs(b.cam)-Math.abs(a.cam)).slice(0,2);
  let resp = fr.length ? fr.join(ing && !nat ? ', y ' : ' y ')+'.' : 'No hay registros de '+esc(nom)+' en el periodo.';
  if (cam.length) resp += ' Lo que más cambió ('+cp.txt+'): '+cam.map(c => '<b>'+esc(minus(c.nom))+'</b> ('+pct1(c.cam)+(vac(c) ? ', vacaciones de fin de año' : '')+')').join(' y ')+'.';
  const ind = INDK.resc, fin = todas.map(c => c.fin).filter(Boolean).sort().slice(-1)[0] || FIN;
  if (cz) resp = resp.replace(/personas de [^<]+<\/b> por puntos de internación/, 'personas de '+esc(nom)+'</b> por '+esc(cz.nom)).replace('No hay registros de '+esc(nom), 'No hay registros de '+esc(nom)+' en '+esc(cz.nom));
  return { q:q, ind:ind, B:BASES[ind.b], tipo:'perfil', pf:{ dim:dim, nom:cz ? nom+' en '+cz.nom : nom, nomN:nom, cz:cz, g:g, cp:cp, C:C, dias:difDias(q.d0, q.d1)+1, fin:fin }, total:todas.reduce((s,c) => s+c.tot, 0), resp:'', frasePF:resp, avisos:(q.avisos || []).slice(), listas:[], partes:[], nomF:nom };
}
// Por año: parte el periodo en años de calendario; los años incompletos dicen qué meses cubren
function aniosDe(d0, d1){ const y0 = +d0.slice(0,4), y1 = +d1.slice(0,4), l = [], ini = f => { const x = fecha0(f); return x.getDate()===1 ? MESC[x.getMonth()] : x.getDate()+' '+MESC[x.getMonth()]; }, finT = f => { const x = fecha0(f); return fecha0(sumaDias(f, 1)).getDate()===1 ? MESC[x.getMonth()] : x.getDate()+' '+MESC[x.getMonth()]; };
  for (let y = y0; y<=y1; y++){ const a = y===y0 ? d0 : y+'-01-01', b = y===y1 ? d1 : y+'-12-31', ent = a.slice(5)==='01-01' && b.slice(5)==='12-31'; l.push({ y:y, a:a, b:b, ent:ent, sub:ent ? 'año completo' : ini(a)+'–'+finT(b) }); }
  return l; }
function barrasAnio(A, col, nna, sinMeses){ const pm = A[0].pm!=null, mx = Math.max(...A.map(x => pm ? x.pm : x.v), 1), c = v => nna && v>0 && v<5 ? '<5' : corto(v), cm = v => v>0 && v<1 ? '<1' : c(v);
  return '<div class="pa" aria-label="Por año">'+A.map(x => '<div class="pa-c'+(x.ent ? '' : ' inc')+'"><span class="pa-v">'+(x.et || c(x.v))+'</span><span class="pa-b" style="height:'+Math.max((pm ? x.pm : x.v) ? 4 : 0, (pm ? x.pm : x.v)/mx*100).toFixed(1)+'%;background:'+col+'"></span><span class="pa-y">'+x.y+'</span>'+(sinMeses ? '' : '<span class="pa-s">'+x.sub+'</span>')+(pm ? '<span class="pa-s pa-m">'+cm(x.pm)+'/mes</span>' : x.ex ? '<span class="pa-s">'+x.ex+'</span>' : '')+'</div>').join('')+'</div>'; }
// En vertical: solo datos, un renglón por año (total y promedio por mes)
function datosAnio(A, nna, car){ const c = v => nna && v>0 && v<5 ? 'menos de 5' : miles(v);
  return '<div class="ta">'+A.map(x => '<div class="ta-r'+(x.ent ? '' : ' inc')+'"><span class="ta-y">'+x.y+' <em>'+x.sub+'</em></span>'+(car ? '<b>'+x.v+' caravana'+(x.v===1 ? '' : 's')+'</b><span class="ta-m">'+x.ex+'</span>' : '<b>'+c(x.v)+'</b>')+'</div>').join('')+'</div>'; }
function sparkPF(s, col){ if (s.length<3) return ''; const mx = Math.max(...s, 1), W = 200, H = 24, p = s.map((v,i) => (i/(s.length-1)*W).toFixed(1)+','+(H-2-v/mx*(H-4)).toFixed(1)).join(' ');
  return '<svg class="pc-sp" viewBox="0 0 '+W+' '+H+'" preserveAspectRatio="none" aria-hidden="true"><polygon points="0,'+H+' '+p+' '+W+','+H+'" fill="'+col+'" fill-opacity=".13"/><polyline points="'+p+'" fill="none" stroke="'+col+'" stroke-width="1.8" vector-effect="non-scaling-stroke" stroke-linejoin="round"/></svg>'; }
function hojaPF(r, fmt){
  const P = r.pf, q = r.q, ahora = new Date(), nat = P.dim==='n', sem = P.C.l.map(c => !c.inc);
  const flecha = c => c.cam==null ? '<span class="pc-ar sin" title="Pocos casos para un porcentaje">—</span>' : '<span class="pc-ar">'+(Math.abs(c.cam)<1 ? '= ' : c.cam>0 ? '▲ ' : '▼ ')+Math.abs(c.cam).toFixed(Math.abs(c.cam)<10 ? 1 : 0)+'%</span>';
  const carta = (c, col) => c.k==='docs'
    ? '<div class="pc pc-al"><span class="pc-n">'+esc(c.nom)+'</span><b class="pc-v'+(miles(c.tot).length>8 ? ' lg' : '')+'">'+miles(c.tot)+'</b><span class="pc-d">al último corte · no sigue al periodo</span>'+(c.h!=null ? '<span class="pc-t">Hombres <b>'+deCien(c.h, c.tot)+'%</b> · mujeres <b>'+deCien(c.m, c.tot)+'%</b></span>' : '<span class="pc-t">Por sexo: sin dato por O.R.</span>')+'</div>'
    : '<button type="button" class="pc" data-cqind="'+c.ir+'" title="Ver solo '+esc(minus(c.nom))+'">'+(P.cp ? flecha(c) : '')+'<span class="pc-n">'+esc(c.nom)+'</span><b class="pc-v'+(miles(c.tot).length>8 ? ' lg' : '')+'">'+miles(c.tot)+'</b><span class="pc-d">'+(c.dia<1 ? 'menos de 1' : miles(c.dia))+' por día</span>'+
      sparkPF(c.sem.filter((x,i) => sem[i]), col)+(c.anios ? (fmt==='v' ? '<div class="tc">'+c.anios.map(x => '<span class="'+(x.ent ? '' : 'inc')+'"><i>'+x.y+'</i><b>'+(c.k==='can' && x.v>0 && x.v<5 ? '<5' : corto(x.v))+'</b><em>'+x.sub+'</em></span>').join('')+'</div>' : barrasAnio(c.anios, col, c.k==='can')) : '')+(c.top ? '<span class="pc-t">Encabeza <b>'+esc(c.top[0])+'</b> '+c.top[1]+'%</span>' : '')+'</button>';
  const grupos = P.g.map(x => '<section class="pg'+(x.nom==='Desde EE. UU.' ? ' uno' : '')+'" style="--c:'+x.col+'"><h3>'+x.nom+'</h3>'+(x.cs.length ? '<div class="pg-cs">'+x.cs.map(c => carta(c, x.col)).join('')+'</div>' : '<p class="pg-0">Sin registros '+(nat ? 'de '+esc(P.nom) : 'en esta O.R.')+'</p>')+'</section>').join('');
  const fte = 'DGCVM, DGCOR, SIRENNA y DGRAM'+(nat ? '' : ' · DGPMV');
  const html = '<article class="cq-hoja f'+fmt+' t-perfil">'+
    '<header class="cq-top"><div><div class="cq-ceja">IA-NAMI · Perfil de '+(nat ? 'nacionalidad' : 'O.R.')+'</div><h2 class="cq-tit">'+esc(P.nom)+'</h2></div><div class="cq-meta"><b>'+rangoTxt(q.d0, q.d1)+'</b>'+P.dias+' días</div></header>'+
    '<p class="pf-fr">'+r.frasePF+'</p><div class="pf">'+grupos+'</div>'+
    '<footer class="cq-pie"><span>Línea: registros por semana. '+(P.cp ? '▲▼ '+P.cp.txt+', por día; «—» cuando hay pocos casos. ' : '')+'Las cifras no se suman entre sí: una persona puede contar en varios indicadores.'+(nat ? ' Repatriados no aparece: son mexicanos.' : '')+'</span>'+
    '<span class="fte">Fuentes: <b>'+fte+'</b><br>Datos al '+fechaTxt(P.fin)+' · generado '+fechaTxt(iso(ahora))+' '+String(ahora.getHours()).padStart(2,'0')+':'+String(ahora.getMinutes()).padStart(2,'0')+'</span></footer></article>';
  return { html:html, ch:[] };
}

/* ==== [5] HOJA (plantillas) ======================================= */
const VERDE = '#2F6657', ROJO = '#C4605A', OCRE = '#8F7F2E', SALVIA = '#778E88', ROSA = '#B66666', ARENA = '#BDB58D', VINO = '#7E302B';
const COLP = [VERDE, ROJO, OCRE, SALVIA, ROSA], COLV = [VERDE, ROJO, OCRE];
const miles = n => Math.round(n).toLocaleString('en-US'), esc = s => String(s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const cap = s => s ? s[0].toUpperCase()+s.slice(1) : s, min = s => /^O\.R\./.test(s) ? s : s.toLowerCase();
const deCien = (a, b) => b ? Math.round(a/b*100) : 0;
const minus = s => String(s).split(' ').map(w => /^\(?[A-ZÁÉÍÓÚÑ.]{2,}\)?$/.test(w) ? w : w.toLowerCase()).join(' ');
// NNA: cifras de 1 a 4 se publican como «menos de 5» para no identificar a nadie
const cifra = (v, nna) => nna && v>0 && v<5 ? 'menos de 5' : miles(v);

function nuevaQ(){ return { ind:IND[0].k, partes:[], desg:'', gran:'auto', filtros:{}, d0:INI, d1:FIN, cmp:false, top:10, fuente:'or', fmt:'h', cmpA:null, dir:'' }; }
// Ajusta la consulta a lo que existe: rango dentro de la base, partes y desglose válidos
function limitar(q){
  const ind = INDK[q.ind], B = BASES[ind.b];
  q.partes = q.partes.filter((k,i,a) => parteDe(ind, k) && a.indexOf(k)===i).slice(0,3);
  if (q.desg && q.desg!=='t' && !B.dims[q.desg]) q.desg = '';
  Object.keys(q.filtros).forEach(k => { if (!B.dims[k] || !q.filtros[k].length) delete q.filtros[k]; });
  if (q.d0<B.inicio) q.d0 = B.inicio; if (q.d1>finBase(B)) q.d1 = finBase(B); if (q.d1<q.d0) q.d1 = q.d0;
  if (!(q.ind==='resc' && q.partes.some(k => k==='pre' || k==='can'))) q.fuente = 'or';
  if (q.cmpA){ if (q.cmpA[0]<B.inicio) q.cmpA[0] = B.inicio; if (q.cmpA[1]>=q.d0) q.cmpA[1] = sumaDias(q.d0, -1); if (q.cmpA[1]<q.cmpA[0]) q.cmpA = null; }
  if (q.desg==='t' && q.cmpA) q.desg = '';
  if (B.foto){ q.d0 = q.d1 = B.inicio; q.cmpA = null; q.dir = ''; if (q.desg==='t') q.desg = ''; }
  if (B.capa){ const ks = Object.keys(q.filtros); while (ks.length>1 && B.capa(new Set(ks))==null){ const k = ks.pop(); delete q.filtros[k]; (q.avisos = q.avisos || []).push(cap(ind.nom)+': la base no cruza '+min(B.dims[k].nom)+' con '+ks.map(x => min(B.dims[x].nom)).join(' y ')+'; se quitó ese filtro.'); }
    if (q.desg && q.desg!=='t' && B.capa(new Set(ks.concat([q.desg])))==null) q.desg = ''; }
}
const plantilla = q => q.fuente==='cmp' ? 'fuentes' : q.cmpA ? 'cambio' : q.partes.length ? 'prop' : q.desg==='t' ? 'tiempo' : q.cmp && Object.values(q.filtros).some(v => v.length>=2) ? 'comp' : 'rank';
// Dimensiones de las listas: la elegida y una segunda útil
function dimsLista(q, base){ const B = BASES[INDK[q.ind].b], orden = (q.partes.length ? ['e','n'] : ['n','e']).concat(['pa','sal','car','sec','ag','acto','ent','p','est','mod','doc','via','cond','mot','sexo','edad','tipo','tr','of','res','sol']);
  const l = []; if (q.desg && q.desg!=='t') l.push(q.desg);
  orden.forEach(d => { if (B.dims[d] && l.indexOf(d)<0 && l.length<2 && !((q.filtros[d] || []).length===1) && (!base || porDim(base, d).length>=2)) l.push(d); }); return l; }
const filtrosTxt = q => { const B = BASES[INDK[q.ind].b]; return Object.keys(q.filtros).map(k => q.filtros[k].map(i => B.dims[k].vals[i]).join(q.cmp ? ' contra ' : ', ')); };

// Cálculo completo de una consulta (también lo usa la prueba)
function calcular(q){
  if (q.perfil) return perfil(q);
  const ind = INDK[q.ind], B = BASES[ind.b], base = { ind:ind, filtros:q.filtros, d0:q.d0, d1:q.d1, rei:q.partes.some(k => parteDe(ind,k).rei) };
  const r = { q:q, ind:ind, B:B, tipo:plantilla(q), total:total(base), base:base, avisos:(q.avisos || []).slice() };
  if (B.foto && !r.total && q.filtros.e && q.filtros.n) r.avisos.push('Estado y nacionalidad juntos solo existen para las 25 nacionalidades con más documentos vigentes.');
  if (base.rei) r.avisos.push('La reincidencia solo se registra en '+[...B.reiOR].map(e => B.dims.e.vals[e]).join(', ')+': el total se limita a esas O.R.');
  const n = difDias(q.d0, q.d1)+1, a0 = sumaDias(q.d0, -n), a1 = sumaDias(q.d0, -1);
  if (a0>=B.inicio){ r.antes = total(Object.assign({}, base, { d0:a0, d1:a1 })); r.antesTxt = rangoTxt(a0, a1); }
  r.partes = q.partes.map((k,j) => { const p = parteDe(ind,k); return { p:p, col:COLP[j], v:total(Object.assign({}, base, medParte(ind,p))) }; });
  r.listas = dimsLista(q, base).map(dim => { const tot = porDim(base, dim); return { dim:dim, nom:B.dims[dim].nom, filas:tot.map(([k,v]) => ({ k:k, nom:B.dims[dim].vals[k], v:v,
    partes:r.partes.map(pp => 0) })) }; });
  r.listas.forEach(L => { r.partes.forEach((pp,j) => { const x = porDim(Object.assign({}, base, medParte(ind, pp.p)), L.dim), m = new Map(x); L.filas.forEach(f => { f.partes[j] = m.get(f.k) || 0; }); }); });
  // Aeropuertos fronterizos con punto de internación terrestre (criterio de DGCVM): leyenda cuando la consulta los toca
  if (B.dims.p && B.dims.via && (CV.pter || []).length){ const pv = B.dims.p.vals, pt = new Set(CV.pter), enP = (q.filtros.p || []).some(i => pt.has(pv[i])),
      ter = (q.partes || []).indexOf('ter')>=0 || (q.filtros.via || []).indexOf(1)>=0, enL = r.listas.some(L => L.dim==='p' && L.filas.slice(0,10).some(f => pt.has(f.nom)));
    if (enP || ter || enL) r.avisos.push('Los aeropuertos de '+CV.pter.map(n => n.replace(/^Aerop\. /,'').replace(/ TERRESTRE$/i,'')).join(', ')+' tienen un punto de internación terrestre: registran a quien entró por tierra y no se registró en el cruce o puente, y se cuentan por vía terrestre (criterio de DGCVM).'); }
  if (r.tipo==='rank' && !r.listas.length && r.total && !B.foto) r.tipo = 'tiempo';
  if (r.tipo==='tiempo'){ r.C = cubetas(q.d0, q.d1, q.desg==='t' ? q.gran : 'auto'); r.serie = serie(base, r.C); }
  if (r.tipo==='comp'){ const dim = Object.keys(q.filtros).find(k => q.filtros[k].length>=2), otra = dimsLista(Object.assign({}, q, { desg:'' }), base).find(d => d!==dim);
    r.cdim = dim; r.cols = q.filtros[dim].map((v,j) => { const f = Object.assign({}, q.filtros, { [dim]:[v] }), o = Object.assign({}, base, { filtros:f });
      return { nom:B.dims[dim].vals[v], col:COLV[j], v:total(o), serie:serie(o, r.Cc || (r.Cc = cubetas(q.d0, q.d1, 'auto'))), antes:r.antes!=null ? total(Object.assign({}, o, { d0:a0, d1:a1 })) : null, top: otra ? porDim(o, otra).slice(0,3).map(([k,x]) => [B.dims[otra].vals[k], x]) : [], otra:otra ? B.dims[otra].nom : '' }; }); }
  if (r.tipo==='fuentes') fuentes(r);
  if (r.tipo==='cambio') cambio(r);
  r.nomF = ind.nom+(fraseFiltros(q, r.cdim) ? ' '+fraseFiltros(q, r.cdim) : '');
  r.hallazgo = r.tipo==='cambio' ? '' : hallazgo(r);
  r.resp = respuesta(r);
  return r;
}
// Cambio entre dos periodos (por día, así pueden durar distinto): total y por la dimensión elegida
function cambio(r){
  const q = r.q, B = r.B, A = q.cmpA, baseA = Object.assign({}, r.base, { d0:A[0], d1:A[1] }), dA = difDias(A[0], A[1])+1, dB = difDias(q.d0, q.d1)+1;
  const dim = q.desg && q.desg!=='t' ? q.desg : (dimsLista(Object.assign({}, q, { desg:'' }), r.base)[0] || null), tA = total(baseA);
  const c = { A:A, dA:dA, dB:dB, tA:tA, tB:r.total, dim:dim, nomDim:dim ? B.dims[dim].nom : '', filas:[] };
  if (dim){ const mA = new Map(porDim(baseA, dim)), mB = new Map(porDim(r.base, dim)), ks = new Set([...mA.keys(), ...mB.keys()]), umbral = Math.max(20, tA*0.005);
    ks.forEach(k => { const vA = mA.get(k) || 0, vB = mB.get(k) || 0; if (vA<umbral && vB<umbral) return; const a = vA/dA, b = vB/dB;
      c.filas.push({ nom:B.dims[dim].vals[k], vA:vA, vB:vB, a:a, b:b, d:b-a, pct:vA>=umbral ? (b/a-1)*100 : null }); });
    const conP = c.filas.filter(f => f.pct!=null);
    c.filas = q.dir==='sube' ? conP.filter(f => f.pct>0).sort((x,y) => y.pct-x.pct) : q.dir==='baja' ? conP.filter(f => f.pct<0).sort((x,y) => x.pct-y.pct) : conP.sort((x,y) => Math.abs(y.d)-Math.abs(x.d));
    c.nuevos = q.dir!=='baja' ? [...ks].filter(k => (mA.get(k) || 0)<umbral && (mB.get(k) || 0)>=umbral*2).map(k => B.dims[dim].vals[k]) : []; }
  r.cam = c; if (r.listas.length && dim && r.listas[0].dim!==dim) r.listas.unshift({ dim:dim, nom:B.dims[dim].nom, filas:[] });
}
// Rescatados (O.R.) contra presentados del sistema y canalizados de SIRENNA, por O.R. y nacionalidad
function fuentes(r){
  const q = r.q, fl = {}; ['e','n'].forEach(k => { if (q.filtros[k]) fl[k] = q.filtros[k].map(i => r.B.dims[k].vals[i]); });
  if (Object.keys(q.filtros).some(k => k!=='e' && k!=='n')) r.avisos.push('En la comparación con el sistema solo se pueden usar filtros de O.R. y nacionalidad.');
  const otro = (b, nomI) => { const B = BASES[b], f = {}; Object.keys(fl).forEach(k => { f[k] = fl[k].map(v => B.dims[k].vals.indexOf(v)).filter(i => i>=0); }); return { ind:{ b:b, nom:nomI }, filtros:f, d0:q.d0, d1:q.d1 }; };
  const oPre = otro('pre', 'presentados'), oNna = otro('nna'), oAdu = otro('adu');
  r.sis = { pre:total(oPre), nna:total(oNna), adu:total(oAdu) };
  r.v = { pre:total(Object.assign({}, r.base, { med:'pre' })), can:total(Object.assign({}, r.base, { med:'can' })) };
  const idx = (dim, B2, o2) => { const a = new Map(porDim(Object.assign({}, r.base, { med:'pre' }), dim).map(([k,v]) => [r.B.dims[dim].vals[k], v]));
    const b = new Map(porDim(o2, dim).map(([k,v]) => [BASES[B2].dims[dim].vals[k], v]));
    return [...a.entries()].sort((x,y) => y[1]-x[1]).slice(0,5).map(([nom,v]) => ({ nom:nom, or:v, sis:b.get(nom) || 0 })); };
  r.fl = [{ nom:'Por O.R.', filas:idx('e','pre',oPre) }, { nom:'Por nacionalidad', filas:idx('n','pre',oPre) }];
}
// Respuesta en una frase: lo que preguntaste, contestado arriba de la hoja
// Un mes completo se nombra como mes («diciembre 2024»); cualquier otro rango, con sus fechas
const nomPer = (a, b) => { const x = fecha0(a), y = fecha0(b); return a.slice(8)==='01' && x.getMonth()===y.getMonth() && x.getFullYear()===y.getFullYear() && fecha0(sumaDias(b, 1)).getDate()===1 ? MES[x.getMonth()]+' '+x.getFullYear() : rangoTxt(a, b); };
const pct1 = x => (x>=0 ? '+' : '−')+Math.abs(x).toFixed(Math.abs(x)<10 ? 1 : 0)+'%';
function respuesta(r){
  const q = r.q, T = r.total, nna = r.ind.nna, nf = esc(r.nomF), foto = r.B.foto, rg = foto ? 'al '+fechaTxt(r.B.inicio) : rangoTxt(q.d0, q.d1), del = foto ? rg : 'del '+rg, dias = difDias(q.d0, q.d1)+1, L = r.listas[0];
  if (!T && r.tipo!=='cambio') return 'No hay registros de '+nf+' '+del+'.';
  const vsAntes = r.antes!=null && r.antes>=30 ? ', '+Math.abs((T/r.antes-1)*100).toFixed(0)+'% '+(T>=r.antes ? 'más' : 'menos')+' que en los '+dias+' días anteriores' : '';
  if (r.tipo==='cambio'){ const c = r.cam, a = c.tA/c.dA, b = c.tB/c.dB, f0 = c.filas[0], mov = q.dir==='baja' ? 'bajó' : q.dir==='sube' ? 'subió' : 'cambió';
    return cap(nf)+' por día: <b>'+cifra(a, nna)+'</b> ('+nomPer(c.A[0], c.A[1])+') → <b>'+cifra(b, nna)+'</b> ('+nomPer(q.d0, q.d1)+')'+(a ? ', '+pct1((b/a-1)*100) : '')+'.'+
      (f0 ? ' Lo que más '+mov+': <b>'+esc(f0.nom)+'</b> ('+(f0.pct!=null ? pct1(f0.pct) : '')+(q.dir==='ambos' ? ', '+(f0.d>=0 ? '+' : '−')+cifra(Math.abs(f0.d), nna)+' por día' : '')+').' : (c.dim ? ' Ninguna '+min(c.nomDim)+' '+(q.dir==='baja' ? 'bajó' : 'subió')+' con volumen suficiente.' : '')); }
  if (r.tipo==='prop' && r.partes.length) return 'De <b>'+cifra(T, nna)+'</b> '+nf+' ('+rg+'), '+r.partes.map(x => '<b>'+cifra(x.v, nna)+'</b> '+esc(minus(x.p.nom))+(T>=30 ? ' ('+deCien(x.v, T)+' de cada 100)' : '')).join(' y ')+'.';
  if (r.tipo==='comp') return r.cols.map(c => esc(c.nom)+': <b>'+cifra(c.v, nna)+'</b>').join(' · ')+' ('+rg+').';
  if (r.tipo==='fuentes') return 'Rescatados presentados según las O.R.: <b>'+miles(r.v.pre)+'</b>; en el sistema: <b>'+miles(r.sis.pre)+'</b>. Canalizados según las O.R.: <b>'+miles(r.v.can)+'</b>; en SIRENNA: <b>'+miles(r.sis.nna+r.sis.adu)+'</b>.';
  const lider = L && L.filas.length>1 && r.tipo!=='tiempo' ? ' Encabeza <b>'+esc(L.filas[0].nom)+'</b> con '+cifra(L.filas[0].v, nna)+' ('+deCien(L.filas[0].v, T)+'%).' : '';
  return '<b>'+cifra(T, nna)+'</b> '+nf+' '+del+(foto || r.ind.pocos ? '' : ' ('+cifra(T/dias, nna)+' por día)')+vsAntes+'.'+lider;
}
// Hallazgo automático: solo si hay algo notable; nunca causas
function hallazgo(r){
  const L = r.listas[0], T = r.total; if (!T) return '';
  if (r.tipo==='fuentes'){ const f = r.fl[0].filas, bajos = f.filter(x => x.or>=1000 && deCien(x.sis,x.or)<20); if (!bajos.length) return '';
    const a = bajos.reduce((s,x) => s+x.or, 0), b = bajos.reduce((s,x) => s+x.sis, 0);
    return '<b>'+bajos.map(x => x.nom).join(bajos.length===2 ? ' y ' : ', ').replace(/, ([^,]*)$/, ' y $1')+' '+(bajos.length>1 ? 'reportan' : 'reporta')+' '+miles(a)+' presentados; el sistema registra '+miles(b)+'.</b>'; }
  if (r.tipo==='tiempo'){ const s = r.serie, C = r.C, comp = s.map((v,k) => [v,k]).filter(x => !C.l[x[1]].inc); if (comp.length<2) return '';
    const mx = comp.reduce((a,b) => b[0]>a[0] ? b : a), u = comp[comp.length-1], p = comp[0], dl = p[0] ? (u[0]/p[0]-1)*100 : 0, nc = c => nomCub(C, c);
    return '<b>El '+(C.g==='m' ? 'mes' : C.g==='s' ? 'periodo' : 'día')+' más alto fue '+nc(mx[1])+', con '+cifra(mx[0], r.ind.nna)+'.</b>'+(Math.abs(dl)>=15 ? ' Del primero al último completo '+(dl>0 ? 'subió' : 'bajó')+' '+Math.abs(dl).toFixed(0)+'%.' : ''); }
  if (r.tipo==='comp'){ const c = r.cols.slice().sort((a,b) => b.v-a.v); if (c.length<2 || !c[1].v) return ''; const x = c[0].v/c[1].v;
    return x>=1.15 ? '<b>'+cap(r.ind.art)+' '+r.ind.nom+' de '+esc(c[0].nom)+' son '+(x>=2 ? x.toFixed(1)+' veces '+r.ind.art+' de ' : Math.round((x-1)*100)+'% más que '+r.ind.art+' de ')+esc(c[1].nom)+'.</b>' : '<b>'+esc(c[0].nom)+' y '+esc(c[1].nom)+' tienen cifras parecidas.</b>'; }
  if (!L || L.filas.length<2) return '';
  const f = L.filas, s1 = f[0].v/T, s2 = (f[0].v+f[1].v)/T, nom = x => esc(x.nom); let h = '';
  if (s1>=0.4) h = '<b>'+nom(f[0])+' concentra '+deCien(f[0].v,T)+' de cada 100 '+esc(r.nomF)+'.</b>';
  else if (s2>=0.6) h = '<b>'+nom(f[0])+' y '+nom(f[1])+' concentran '+deCien(f[0].v+f[1].v,T)+' de cada 100 '+esc(r.nomF)+'.</b>';
  if (r.tipo==='prop' && r.partes.length){ const pp = r.partes[0], g = pp.v/T, dif = f.filter(x => x.v>=T*0.02 && x.v>=30).map(x => [x, x.partes[0]/x.v]).filter(x => Math.abs(x[1]-g)>=0.15).sort((a,b) => Math.abs(b[1]-g)-Math.abs(a[1]-g)).slice(0,2);
    if (dif.length){ const x = dif[0]; h += ' En '+nom(x[0])+', '+Math.round(x[1]*100)+' de cada 100 '+pp.p.q+'; en general, '+Math.round(g*100)+'.'; } }
  return h;
}
const nomCub = (C, k) => { const c = C.l[k], f = fecha0(c.a); return C.g==='m' ? MES[f.getMonth()]+' '+f.getFullYear() : C.g==='s' ? 'la semana del '+f.getDate()+' '+MESC[f.getMonth()] : f.getDate()+' '+MESC[f.getMonth()]; };

// Frase de los filtros para títulos y hallazgos: «de Colombia en Chiapas · vía aérea»
const CONECTOR = { n:'de', e:'en', p:'en', est:'en', of:'en' };
function fraseFiltros(q, quitar){
  const B = BASES[INDK[q.ind].b], l = [];
  const ORD = ['n','e','p','est','of'], ks = Object.keys(q.filtros).sort((a,b) => (ORD.indexOf(a)<0 ? 9 : ORD.indexOf(a))-(ORD.indexOf(b)<0 ? 9 : ORD.indexOf(b)));
  ks.forEach(k => { if (k===quitar) return; const v = q.filtros[k].map(i => B.dims[k].vals[i]), y = v.length>1 ? v.slice(0,-1).join(', ')+' y '+v[v.length-1] : v[0];
    l.push((CONECTOR[k] ? CONECTOR[k]+' ' : '· ')+y); });
  return l.join(' ').replace(/^· /, '· ');
}
function titulo(r){
  if (r.tipo==='cambios') return r.tit;
  if (r.tipo==='perfil') return 'Perfil de '+r.pf.nom+' · '+rangoTxt(r.q.d0, r.q.d1);
  const q = r.q, ind = r.ind, L = r.listas[0], f = fraseFiltros(q, r.tipo==='comp' ? r.cdim : null), sf = f ? ' '+f : '';
  if (r.tipo==='cambio'){ const c = r.cam, nm = x => nomPer(x[0], x[1]); return 'Cambio en '+ind.nom+sf+(c.dim ? ', por '+min(c.nomDim) : '')+': '+nm([q.d0, q.d1])+' contra '+nm(c.A); }
  if (r.tipo==='prop' || r.tipo==='fuentes'){ const ps = r.partes.map(x => x.p.q); return 'De '+ind.art+' '+ind.nom+sf+', ¿'+ind.cu+' '+ps.join(' y ¿'+ind.cu+' ').replace(/ y ¿/g,' y ')+'?'; }
  if (r.tipo==='tiempo') return cap(ind.nom)+sf+(sf ? ', por ' : ' por ')+{d:'día',s:'semana',m:'mes'}[r.C.g];
  if (r.tipo==='comp') return cap(ind.nom)+': '+r.cols.map(c => c.nom).join(' contra ')+(f ? ' ('+f.replace(/^· /,'')+')' : '');
  return cap(ind.nom)+sf+(L ? (sf ? ', por ' : ' por ')+min(L.nom) : '');
}
const mismoGrupo = r => r.partes.length>0 && r.partes.every(x => x.p.g===r.partes[0].p.g);
function leyenda(r){
  const l = [];
  if (r.tipo==='fuentes') l.push('Rescatados y destino según el <b>reporte de las O.R.</b>; presentados según el <b>sistema DGCVM</b> y canalizados según <b>SIRENNA</b>. Son registros distintos: la comparación muestra cuánto coinciden, no qué pasó con cada persona.');
  else if (r.tipo==='prop' && r.ind.k==='resc') l.push('Rescatados y su destino vienen del <b>mismo reporte de las O.R.</b>: se leen como «de los rescatados».');
  else if (r.ind.nota) l.push(r.ind.nota);
  if (r.tipo==='prop' && !mismoGrupo(r)) l.push('Las partes se traslapan: no suman el total.');
  if (r.ind.nna) l.push('Las cifras de NNA de 1 a 4 se publican como «menos de 5».');
  return l.join(' ');
}

/* ==== [5b] GRÁFICAS (mismo formato que el tablero) ================= */
// Ejes, cuadrícula de fondo, tipografía y tooltip iguales a los de Control migratorio y Regulación migratoria
const EJE = { axisLine:{ lineStyle:{ color:'#C9C4B5' } }, axisTick:{ show:false }, axisLabel:{ color:'#5C5952', fontSize:11 }, splitLine:{ show:true, lineStyle:{ color:'#EEEBE2' } } };
const BASEOP = anim => ({ textStyle:{ fontFamily:'Barlow, sans-serif', color:'#2B2926' }, animation:anim, animationDuration:600,
  tooltip:{ backgroundColor:'#2B2926', borderWidth:0, textStyle:{ color:'#F4F2EA', fontSize:12 }, extraCssText:'border-radius:8px;box-shadow:0 8px 24px rgba(0,0,0,.25)' } });
const eje = o => Object.assign({}, EJE, o, { axisLabel:Object.assign({}, EJE.axisLabel, o && o.axisLabel), splitLine:Object.assign({}, EJE.splitLine, o && o.splitLine) });
const partir = (t, n) => String(t).split(' ').reduce((a,w) => { const u = a[a.length-1]; if (u && (u+' '+w).length<=n) a[a.length-1] = u+' '+w; else a.push(w); return a; }, []).join('\n');
const corto = n => n>=1e6 ? (n/1e6).toFixed(2)+' M' : n>=1e4 ? (n/1e3).toFixed(1)+' mil' : miles(n);
const etiq = (v, nna) => nna && v>0 && v<5 ? '<5' : corto(v);
// Barras verticales de mayor a menor, con el valor encima (como «Totales»)
function opBarrasV(l, nna, col){ return { grid:{ left:46, right:10, top:24, bottom:l.some(x => x[0].length>11) ? 44 : 30 }, tooltip:{ trigger:'axis', axisPointer:{ type:'shadow' }, formatter:p => '<b>'+esc(l[p[0].dataIndex][0])+'</b><br>'+cifra(p[0].value, nna) },
  xAxis:eje({ type:'category', data:l.map(x => x[0]), axisLabel:{ interval:0, fontSize:10.5, color:'#2B2926', lineHeight:12, formatter:v => partir(v, 11) } }),
  yAxis:eje({ type:'value', axisLabel:{ formatter:v => corto(v) } }),
  series:[{ type:'bar', barMaxWidth:34, data:l.map(x => x[1]), itemStyle:{ color:col || VERDE, borderRadius:[3,3,0,0] }, label:{ show:true, position:'top', fontSize:10.5, color:'#2B2926', formatter:p => etiq(p.value, nna) } }] }; }
// Por año: una barra por año; los incompletos más claros y con los meses que cubren
function opAnio(A, nna){ return { grid:{ left:8, right:8, top:20, bottom:34 }, tooltip:{ trigger:'axis', axisPointer:{ type:'shadow' }, formatter:p => { const x = A[p[0].dataIndex]; return '<b>'+x.y+'</b> · '+x.sub+'<br>'+cifra(x.v, nna); } },
  xAxis:eje({ type:'category', data:A.map(x => String(x.y)), axisLabel:{ interval:0, fontSize:10.5, color:'#2B2926', lineHeight:13, formatter:(v, i) => '{a|'+v+'}\n{b|'+A[i].sub+'}', rich:{ a:{ fontSize:11, fontWeight:600, color:'#2B2926' }, b:{ fontSize:9.5, color:'#8A857A' } } } }),
  yAxis:{ type:'value', show:false, splitLine:{ show:false } },
  series:[{ type:'bar', barMaxWidth:46, barCategoryGap:'38%', data:A.map(x => ({ value:x.v, itemStyle:{ color:x.ent ? VERDE : 'rgba(47,102,87,.42)', borderRadius:[3,3,0,0] } })), label:{ show:true, position:'top', fontSize:10.5, fontWeight:600, color:'#2B2926', formatter:p => etiq(p.value, nna) } }] }; }
// Barras horizontales de mayor a menor (listas cortas y celular)
function opBarrasH(l, nna, col, T){ return { grid:{ left:8, right:T ? 130 : 54, top:6, bottom:6, containLabel:true }, tooltip:{ trigger:'axis', axisPointer:{ type:'shadow' }, formatter:p => '<b>'+esc(l[p[0].dataIndex][0])+'</b><br>'+cifra(p[0].value, nna) },
  xAxis:eje({ type:'value', axisLabel:{ show:false } }), yAxis:eje({ type:'category', inverse:true, data:l.map(x => x[0]), axisLabel:{ color:'#2B2926', fontSize:11, formatter:v => v.length>22 ? v.slice(0,21)+'…' : v } }),
  series:[{ type:'bar', barMaxWidth:18, data:l.map(x => x[1]), itemStyle:{ color:col || VERDE, borderRadius:[0,3,3,0] }, label:{ show:true, position:'right', fontSize:10.5, color:'#2B2926', formatter:p => etiq(p.value, nna)+(T && T>=30 && !(nna && p.value<5) ? '  ·  '+deCien(p.value, T)+' de cada 100' : '') } }] }; }
// De cada 100: barras al 100% con la parte (o partes) y el resto; si las partes se traslapan, una barra por parte
function opCien(r, filas){
  const excl = mismoGrupo(r), nna = r.ind.nna, nom = filas.map(f => f.nom);
  const series = r.partes.map((pp,j) => ({ name:pp.p.nom, type:'bar', stack:excl ? 'a' : undefined, barMaxWidth:excl ? 18 : 10, itemStyle:{ color:pp.col }, data:filas.map(f => f.v>=30 ? +(f.partes[j]/f.v*100).toFixed(1) : 0),
    label:{ show:true, position:excl ? 'insideLeft' : 'right', color:excl ? '#fff' : '#2B2926', fontSize:10, fontWeight:600, formatter:p => p.value>=6 || !excl ? Math.round(p.value) : '' } }));
  if (excl) series.push({ name:'Resto', type:'bar', stack:'a', barMaxWidth:18, itemStyle:{ color:'#EFECE2' }, data:filas.map(f => f.v>=30 ? +(100 - r.partes.reduce((s,pp,j) => s+f.partes[j]/f.v*100, 0)).toFixed(1) : 100),
    label:{ show:true, position:'right', color:'#5C5952', fontSize:10, formatter:p => cifra(filas[p.dataIndex].v, nna) }, tooltip:{ show:false } });
  return { grid:{ left:8, right:excl ? 62 : 26, top:r.partes.length>1 ? 24 : 6, bottom:6, containLabel:true }, legend:r.partes.length>1 ? { top:0, left:0, icon:'roundRect', itemWidth:12, itemHeight:8, textStyle:{ fontSize:11 }, data:r.partes.map(x => x.p.nom) } : { show:false },
    tooltip:{ trigger:'axis', axisPointer:{ type:'shadow' }, formatter:ps => { const f = filas[ps[0].dataIndex]; return '<b>'+esc(f.nom)+'</b> · '+cifra(f.v, nna)+'<br>'+r.partes.map((pp,j) => pp.p.nom+': <b>'+cifra(f.partes[j], nna)+'</b>'+(f.v>=30 ? ' ('+deCien(f.partes[j], f.v)+' de cada 100)' : '')).join('<br>'); } },
    xAxis:eje({ type:'value', max:excl ? 100 : undefined, axisLabel:{ formatter:'{value}' } }), yAxis:eje({ type:'category', inverse:true, data:nom, axisLabel:{ color:'#2B2926', fontSize:11 } }), series:series }; }
// Línea en el tiempo con rango habitual (promedio ± desviación de los periodos completos)
function opLinea(C, series, nna, banda){
  const lab = C.l.map(c => { const f = fecha0(c.a); return C.g==='m' ? MESC[f.getMonth()]+' '+String(f.getFullYear()).slice(2) : f.getDate()+' '+MESC[f.getMonth()]; });
  const out = series.map(s => ({ name:s.nom, type:'line', smooth:.3, data:s.v.map((v,k) => C.l[k].inc ? { value:v, symbol:'emptyCircle', symbolSize:8 } : v), symbol:'circle', symbolSize:C.g==='d' ? 3 : 7, lineStyle:{ width:2.6, color:s.col }, color:s.col,
    areaStyle:series.length===1 ? { color:'rgba(47,102,87,.10)' } : undefined }));
  if (banda && series.length===1){ const b = series[0].v.filter((v,k) => !C.l[k].inc), mu = b.reduce((a,x)=>a+x,0)/Math.max(1,b.length), sd = Math.sqrt(b.reduce((a,x)=>a+(x-mu)*(x-mu),0)/Math.max(1,b.length));
    out.push({ name:'banda-a', type:'line', data:C.l.map(() => Math.max(0, Math.round(mu-sd))), stack:'b', lineStyle:{ opacity:0 }, symbol:'none', silent:true, tooltip:{ show:false } },
             { name:'banda-b', type:'line', data:C.l.map(() => Math.round(2*sd)), stack:'b', lineStyle:{ width:1, type:'dashed', color:'rgba(47,102,87,.35)' }, symbol:'none', silent:true, areaStyle:{ color:'rgba(47,102,87,.08)' }, tooltip:{ show:false } }); }
  return { grid:{ left:48, right:16, top:series.length>1 ? 30 : 16, bottom:28 }, legend:series.length>1 ? { top:0, right:0, icon:'roundRect', itemWidth:14, itemHeight:4, textStyle:{ fontSize:11 }, data:series.map(s => s.nom) } : { show:false },
    tooltip:{ trigger:'axis', formatter:ps => '<b>'+nomCub(C, ps[0].dataIndex)+'</b><br>'+ps.filter(p => p.seriesName.indexOf('banda')<0).map(p => p.marker+esc(p.seriesName)+': <b>'+cifra(typeof p.value==='object' ? p.value.value : p.value, nna)+'</b>').join('<br>') },
    xAxis:eje({ type:'category', data:lab, boundaryGap:false, axisLabel:{ interval:'auto', hideOverlap:true } }), yAxis:eje({ type:'value', axisLabel:{ formatter:v => corto(v) } }), series:out }; }
// Cambio (%): barras divergentes, verde si sube y rojo si baja
function opCambio(l){ const v = l.map(f => +f.pct.toFixed(1)), mx = Math.max(10, ...v.map(Math.abs)), todosSuben = v.every(x => x>=0), todosBajan = v.every(x => x<=0);
  return { grid:{ left:8, right:46, top:6, bottom:6, containLabel:true }, tooltip:{ trigger:'axis', axisPointer:{ type:'shadow' }, formatter:p => { const f = l[p[0].dataIndex]; return '<b>'+esc(f.nom)+'</b><br>'+corto(f.a)+' → '+corto(f.b)+' por día<br>'+pct1(f.pct); } },
    xAxis:eje({ type:'value', min:todosSuben ? 0 : -mx*1.1, max:todosBajan ? 0 : mx*1.1, axisLabel:{ formatter:x => Math.round(x)+'%' } }), yAxis:eje({ type:'category', inverse:true, data:l.map(f => f.nom), axisLabel:{ color:'#2B2926', fontSize:11 } }),
    series:[{ type:'bar', barMaxWidth:18, data:v.map(x => ({ value:x, itemStyle:{ color:x>=0 ? VERDE : ROJO, borderRadius:x>=0 ? [0,3,3,0] : [3,0,0,3] } })),
      label:{ show:true, position:'right', fontSize:10.5, fontWeight:600, color:'#2B2926', formatter:p => pct1(p.value) } }] }; }
// Antes y después, por día
function opAB(l, nna, nA, nB){ return { grid:{ left:8, right:40, top:24, bottom:6, containLabel:true }, legend:{ top:0, left:0, icon:'roundRect', itemWidth:12, itemHeight:8, textStyle:{ fontSize:11 }, data:[nA, nB] },
  tooltip:{ trigger:'axis', axisPointer:{ type:'shadow' } }, xAxis:eje({ type:'value', axisLabel:{ show:false } }), yAxis:eje({ type:'category', inverse:true, data:l.map(f => f.nom), axisLabel:{ color:'#2B2926', fontSize:11 } }),
  series:[{ name:nA, type:'bar', barMaxWidth:9, data:l.map(f => +f.a.toFixed(1)), itemStyle:{ color:'#B7C2BD' } }, { name:nB, type:'bar', barMaxWidth:9, data:l.map(f => +f.b.toFixed(1)), itemStyle:{ color:VERDE },
    label:{ show:true, position:'right', fontSize:9.5, formatter:p => etiq(p.value, nna) } }] }; }
// Fuentes: cuántos registra el sistema por cada 100 que reporta la O.R.
function opIndice(filas){ return { grid:{ left:8, right:40, top:6, bottom:6, containLabel:true }, tooltip:{ trigger:'axis', axisPointer:{ type:'shadow' }, formatter:p => { const f = filas[p[0].dataIndex]; return '<b>'+esc(f.nom)+'</b><br>Reporte O.R.: '+miles(f.or)+'<br>Sistema: '+miles(f.sis); } },
  xAxis:eje({ type:'value', axisLabel:{ show:false } }), yAxis:eje({ type:'category', inverse:true, data:filas.map(f => f.nom), axisLabel:{ color:'#2B2926', fontSize:11 } }),
  series:[{ type:'bar', barMaxWidth:18, data:filas.map(f => { const k = deCien(f.sis, f.or); return { value:k, itemStyle:{ color:k<20 ? ROJO : SALVIA, borderRadius:[0,3,3,0] } }; }), label:{ show:true, position:'right', fontSize:10.5, fontWeight:600, color:'#2B2926', formatter:p => p.value },
    markLine:{ silent:true, symbol:'none', lineStyle:{ color:'#2B2926', type:'dashed', width:1 }, label:{ formatter:'100', color:'#5C5952', fontSize:10 }, data:[{ xAxis:100 }] } }] }; }

/* ==== [5c] HOJA ==================================================== */
// Tarjeta con el formato de los procesos
const tarjeta = (nom, sub, val, d, col, on) => '<div class="cq-kc'+(on ? ' on' : '')+'" style="--c:'+col+'"><span class="n">'+esc(nom)+(sub ? '<small>'+esc(sub)+'</small>' : '')+'</span><span class="v'+(String(val).length>9 ? ' chica' : '')+'">'+val+'</span><span class="d">'+(d || '')+'</span></div>';
const tarjetaCh = (id, tit, q) => '<div class="cq-card"><h3>'+esc(tit)+'</h3><span class="q">'+q+'</span><div class="cq-ch" data-ch="'+id+'"></div></div>';
// Dimensión chica para las tarjetas de un ranking (pocas categorías: condición, vía, modalidad, resultado…)
function dimChica(r){ const B = r.B; for (const d of ['cond','mod','via','res','sexo']){ if (B.dims[d] && !(r.q.filtros[d] || []).length && B.dims[d].vals.length<=4){ const l = porDim(r.base, d); if (l.length>=2) return { dim:d, l:l }; } } return null; }
/* ==== [5c] CARAVANAS ================================================ */
// Ficha propia: una caravana es un evento (nombre, fecha, salida, llegada y personas estimadas), no un conteo como los demás.
// La ruta va por la carretera costera, de la salida al último lugar reportado: la base trae salida y llegada, no los puntos de paso,
// así que es la ruta probable. Cuando el área reporte los puntos por donde pasa cada caravana, aquí se dibuja la ruta real.
const RUTA_CAR = [['Tapachula',-92.263,14.905],['Huixtla',-92.465,15.139],['Escuintla',-92.659,15.317],['Mapastepec',-92.898,15.434],['Pijijiapan',-93.209,15.686],['Tonalá',-93.754,16.089],
  ['Arriaga',-93.899,16.236],['Tapanatepec',-94.198,16.365],['Zanatepec',-94.351,16.479],['La Ventosa',-94.946,16.553],['Juchitán',-95.024,16.433],['San Blas Atempa',-95.224,16.326],['Chipehua',-95.451,16.032]];
const RAMA_CAR = { 'Camron Yautepec':['Camarón',-95.955,16.476], 'Camarón':['Camarón',-95.955,16.476] };
function rutaCar(dest){ if (!dest) return null; const rk = Object.keys(RAMA_CAR).find(k => dest.indexOf(k)>=0);
  if (rk){ const j = RUTA_CAR.findIndex(r => r[0]==='San Blas Atempa'); return RUTA_CAR.slice(0, j+1).concat([RAMA_CAR[rk]]); }
  const j = RUTA_CAR.findIndex(r => dest.indexOf(r[0])>=0); return j>0 ? RUTA_CAR.slice(0, j+1) : null; }
const kmRuta = p => { let t = 0; for (let i=1;i<p.length;i++){ const a = p[i-1], b = p[i], R = 6371, r = Math.PI/180, x = Math.sin((b[2]-a[2])*r/2)**2+Math.cos(a[2]*r)*Math.cos(b[2]*r)*Math.sin((b[1]-a[1])*r/2)**2; t += 2*R*Math.asin(Math.sqrt(x)); } return Math.round(t*1.15/5)*5; };   // 1.15: la carretera no es línea recta
const lugCar = s => String(s || 'Sin dato').replace(/^Parque Bicentenario, /, ''), lugCor = s => lugCar(s).split(',')[0];
const nomCar = c => !c.n || /^sin nombre$/i.test(c.n.trim()) ? 'caravana sin nombre' : '«'+esc(c.n)+'»';
const fCor = f => { const d = fecha0(f); return d.getDate()+' '+MESC[d.getMonth()]; };
// Las caravanas de la consulta (periodo y filtros de lugar o nombre), más recientes primero, y los datos que se derivan de ellas
function datosCar(r){ const q = r.q, B = r.B, ini = DD.inicio, dif = f => Math.round((fecha0(f) - fecha0(ini))/864e5), A = DD.caravanas.filter(c => dif(c.f)>=0);
  const fs = q.filtros.sal || [], fk = q.filtros.car || [], salV = B.dims.sal.vals, lugar = s => String(s || 'Sin dato').split(',').slice(-2).join(',').trim();
  const L = A.map((c, i) => Object.assign({ i:i }, c)).filter(c => c.f>=q.d0 && c.f<=q.d1 && (!fs.length || fs.some(j => salV[j]===lugar(c.s))) && (!fk.length || fk.indexOf(c.i)>=0)).sort((x, y) => y.f.localeCompare(x.f));
  const corte = finBase(B), hace = c => difDias(c.f, corte), tot = L.reduce((t, c) => t+(c.p || 0), 0);
  const asc = L.slice().reverse(), gaps = asc.slice(1).map((c, i) => difDias(asc[i].f, c.f)), ritmo = gaps.length ? Math.round(gaps.reduce((a, b) => a+b, 0)/gaps.length) : null;
  const rec = L[0] || null, big = L.reduce((m, c) => !m || c.p>m.p ? c : m, null), ant = rec ? A.filter(c => c.f<rec.f).sort((x, y) => y.f.localeCompare(x.f))[0] : null;
  const sal = {}; L.forEach(c => { const k = lugCor(c.s); (sal[k] = sal[k] || { n:0, p:0, xy:c.sx, l:[] }); sal[k].n++; sal[k].p += c.p || 0; sal[k].l.push(c); });
  const todo = q.d0<=DD.inicio && q.d1>=finBase(B), anio = !todo && q.d0.slice(5)==='01-01' && q.d0.slice(0,4)===q.d1.slice(0,4) && (q.d1.slice(5)==='12-31' || q.d1===finBase(B)), per = todo ? 'desde octubre 2024' : anio ? 'en '+q.d0.slice(0,4) : (nomPer(q.d0, q.d1)!==rangoTxt(q.d0, q.d1) ? 'en '+nomPer(q.d0, q.d1) : 'del '+rangoTxt(q.d0, q.d1).replace(' – ', ' al '));
  const filt = (fs.length ? ' que salieron de '+fs.map(j => lugCor(salV[j])).join(' o ') : '');
  const titulo = fk.length ? 'Caravana'+(fk.length>1 ? 's ' : ' ')+fk.map(j => '«'+A[j].n+'»').join(', ')+(fs.length ? filt : '')+', '+per : 'Caravanas migrantes'+filt+' '+per;
  return { filt:filt, titulo:titulo, A:A, L:L, tot:tot, ritmo:ritmo, rec:rec, big:big, ant:ant, sal:sal, hace:hace, corte:corte, per:per, perCorto:anio ? 'de '+q.d0.slice(0,4) : 'del periodo' }; }
// El hallazgo se elige solo: el primero que se cumpla, para que nunca salga una frase forzada
const fkUsa = r => (r.q.filtros.car || []).length>0;
function hallCar(X){ const L = X.L, rec = X.rec; if (!rec) return '';
  const sa = Object.keys(X.sal).sort((a, b) => X.sal[b].n-X.sal[a].n), dom = sa[0], dAnt = X.ant ? difDias(X.ant.f, rec.f) : null, lr = lugCor(rec.s);
  const tras = dAnt!=null ? ', '+dAnt+' días después de la anterior' : '';
  if (L.length>=3 && lr!==dom && X.sal[dom].n>=2 && L.filter(c => lugCor(c.s)===lr).length===1) return nomCar(rec)+' salió de '+esc(lugCar(rec.s))+tras+': la primera '+X.perCorto+' que no sale de '+esc(dom)+'.';
  if (L.length>=2 && X.big===rec) return nomCar(rec)+', la más reciente, es también la más grande '+X.perCorto+': ≈'+miles(rec.p)+' personas'+tras+'.';
  if (L.length>=2 && dAnt!=null) return nomCar(rec)+' salió de '+esc(lugCar(rec.s))+tras+'; '+X.perCorto.replace('de ', 'en ').replace('del periodo', 'en el periodo')+' sale una cada '+X.ritmo+' días.';
  return 'Salió una caravana '+X.per+': '+nomCar(rec)+', de '+esc(lugCar(rec.s))+', con ≈'+miles(rec.p)+' personas.'; }
function hojaCar(r, fmt){
  // Sin caravanas en el periodo: la ficha no queda en blanco, muestra todas desde oct 2024 como contexto y dice cuánto duró la pausa
  const X0 = datosCar(r), vac = !X0.L.length && X0.A.length>0, rq = vac ? Object.assign({}, r.q, { d0:DD.inicio, d1:finBase(r.B) }) : r.q;
  const X = vac ? datosCar(Object.assign({}, r, { q:rq })) : X0, L = X.L, rec = X.rec, big = X.big, ahora = new Date(), ch = [], mk = op => { ch.push(op); return 'c'+(ch.length-1); };
  const fte = 'DGCVM, registro de caravanas', tit = X0.titulo, N = fmt==='v' && aniosDe(rq.d0, rq.d1).length>1 ? 5 : 6, otras = Math.max(0, L.length-N);
  const pie = '<footer class="cq-pie"><span>— sin lugar de llegada reportado · personas estimadas al salir · nombres repetidos son caravanas distintas</span><span class="fte">Fuente: <b>'+fte+'</b><br>Datos al '+fechaTxt(finBase(r.B))+' · generado '+fechaTxt(iso(ahora))+' '+String(ahora.getHours()).padStart(2,'0')+':'+String(ahora.getMinutes()).padStart(2,'0')+'</span></footer>';
  const top = '<header class="cq-top"><div><div class="cq-ceja">IA-NAMI · Pulso · Caravanas</div><h2 class="cq-tit">'+esc(tit)+'</h2></div><div class="cq-meta"><b>'+rangoTxt(r.q.d0, r.q.d1)+'</b>'+fte+'</div></header>';
  if (!L.length) return { html:'<article class="cq-hoja f'+fmt+' t-car">'+top+'<div class="cq-hall"><b>No salieron caravanas '+esc(X.per)+'.</b> La más reciente registrada '+(X.A.length ? 'es «'+esc(X.A.slice().sort((a, b) => b.f.localeCompare(a.f))[0].n)+'», del '+fechaTxt(X.A.slice().sort((a, b) => b.f.localeCompare(a.f))[0].f)+'.' : 'no existe.')+'</div><div class="cq-cuerpo"></div>'+pie+'</article>', ch:[] };
  const pAnt = vac ? X.A.filter(c => c.f<r.q.d0).sort((a, b) => b.f.localeCompare(a.f))[0] : null, pSig = vac ? X.A.filter(c => c.f>r.q.d1).sort((a, b) => a.f.localeCompare(b.f))[0] : null;
  const kpis = vac ? tarjeta('Caravanas', esc(X0.per), '0', 'ninguna salió · <b>'+X.A.length+'</b> desde oct 2024', '#2B2926', true)+
      (pAnt ? tarjeta('La anterior', 'salió de '+lugCor(pAnt.s), nomCar(pAnt), '<b>'+fechaTxt(pAnt.f)+'</b> · ≈'+miles(pAnt.p)+' personas', '#8A857A').replace(/class="v[^"]*"/, 'class="v cqc-nm'+(pAnt.n.length>20 ? ' lg' : '')+'"') : '')+
      (pSig ? tarjeta('La siguiente', 'salió de '+lugCor(pSig.s), nomCar(pSig), '<b>'+fechaTxt(pSig.f)+'</b> · ≈'+miles(pSig.p)+' personas', OCRE).replace(/class="v[^"]*"/, 'class="v cqc-nm'+(pSig.n.length>20 ? ' lg' : '')+'"') : '')+
      tarjeta('La más reciente', 'salió de '+lugCor(rec.s), nomCar(rec), '<b>'+fechaTxt(rec.f)+'</b> · salió hace <b>'+X.hace(rec)+'</b> días · ≈'+miles(rec.p), '#7E302B').replace(/class="v[^"]*"/, 'class="v cqc-nm'+(rec.n.length>20 ? ' lg' : '')+'"')
    : tarjeta('Caravanas', 'DGCVM', String(L.length), (X.ritmo ? 'una cada <b>'+X.ritmo+'</b> días · ' : '')+(L.length<X.A.length ? '<b>'+X.A.length+'</b> desde oct 2024' : 'todas desde oct 2024'), '#2B2926', true)+
    tarjeta('Personas', 'aproximadas, al salir', '≈'+miles(X.tot), '≈<b>'+miles(X.tot/L.length)+'</b> por caravana', ROJO)+
    tarjeta('La más reciente', 'salió de '+lugCor(rec.s), nomCar(rec), '<b>'+fechaTxt(rec.f)+'</b> · salió hace <b>'+X.hace(rec)+'</b> días · ≈'+miles(rec.p), '#7E302B').replace(/class="v[^"]*"/, 'class="v cqc-nm'+(rec.n.length>20 ? ' lg' : '')+'"')+
    (L.length>1 ? tarjeta('La más grande', 'salió de '+lugCor(big.s), nomCar(big), '<b>'+fechaTxt(big.f)+'</b> · ≈'+miles(big.p)+' personas', OCRE).replace(/class="v[^"]*"/, 'class="v cqc-nm'+(big.n.length>20 ? ' lg' : '')+'"') : '');
  // Mapa: en rojo las caravanas de la consulta; en gris punteado las demás desde oct 2024
  if (window.echarts && window.IANAMI_GEO && !echarts.getMap('cqc')) echarts.registerMap('cqc', { type:'FeatureCollection', features:window.IANAMI_GEO.features });
  const rutas = L.map(c => ({ c:c, p:rutaCar(c.d) })).filter(x => x.p), hist = X.A.filter(c => !L.some(x => x.f===c.f && x.n===c.n)).map(c => ({ c:c, p:rutaCar(c.d) })).filter(x => x.p);
  const pasos = []; rutas.forEach(x => x.p.slice(1, -1).forEach(r => pasos.push(r)));
  const dm = {}; rutas.forEach(x => { const e = x.p[x.p.length-1]; (dm[e[0]] = dm[e[0]] || { e:e, km:kmRuta(x.p), l:[] }).l.push(x.c); }); const dest = Object.values(dm).sort((a, b) => b.km-a.km);   // la más lejana primero: solo ella lleva etiqueta, las demás van en el tooltip
  const xs = Object.values(X.sal).map(o => o.xy).filter(Boolean).concat(rutas.map(x => x.p[x.p.length-1].slice(1))), minX = Math.min(-96.3, ...xs.map(p => p[0]-0.6)), maxX = Math.max(-86.6, ...xs.map(p => p[0]+1.2));
  const etq = [['OAXACA',-96.05,17.3],['GUATEMALA',-90.9,15.25],['HONDURAS',-86.9,14.25],['EL SALVADOR',-89.1,13.75],['OCÉANO PACÍFICO',-93.4,14.15]].filter(e => e[1]>minX && e[1]<maxX && !(e[0]==='OAXACA' && dest.length));
  const mapa = mk({ backgroundColor:'#E6ECEA', tooltip:{ trigger:'item', confine:true, formatter:q => q.data && q.data.tt ? q.data.tt : '' },
    geo:{ map:'cqc', nameProperty:'nom', roam:false, boundingCoords:[[minX, 17.5],[maxX, 13.5]], itemStyle:{ areaColor:'#F4F0E6', borderColor:'#D9D2C2', borderWidth:.7 }, emphasis:{ disabled:true }, regions:[{ name:'México', itemStyle:{ areaColor:'#EFE8D6', borderColor:'#C9BFA8', borderWidth:1.1 } }] },
    series:[
      { type:'scatter', coordinateSystem:'geo', silent:true, symbolSize:0, data:etq.map(e => ({ value:[e[1], e[2]], n:e[0] })), label:{ show:true, formatter:q => q.data.n, fontSize:10, fontWeight:600, color:'rgba(107,102,92,.55)' } },
      { type:'lines', coordinateSystem:'geo', polyline:true, zlevel:1, silent:true, data:hist.map(x => ({ coords:x.p.map(r => [r[1], r[2]]) })), lineStyle:{ color:'#8F887A', width:2.2, opacity:.55, cap:'round', type:[4,3] } },
      { type:'scatter', coordinateSystem:'geo', zlevel:1, data:hist.map(x => { const e = x.p[x.p.length-1]; return { value:[e[1], e[2]], tt:nomCar(x.c)+' ('+fechaTxt(x.c.f)+') llegó a '+esc(x.c.d) }; }), symbolSize:5, itemStyle:{ color:'#A39C8C' } },
      { type:'lines', coordinateSystem:'geo', polyline:true, zlevel:2, data:rutas.map(x => ({ coords:x.p.map(r => [r[1], r[2]]) })), lineStyle:{ color:'#B4524C', width:4, opacity:.95, cap:'round', join:'round' }, effect:{ show:true, constantSpeed:22, symbol:'circle', symbolSize:6, color:'#fff', trailLength:0 } },
      { type:'scatter', coordinateSystem:'geo', zlevel:3, data:pasos.map(r => ({ value:[r[1], r[2]], tt:'pasa por '+r[0] })), symbolSize:6, itemStyle:{ color:'#fff', borderColor:'#B4524C', borderWidth:1.5 } },
      { type:'scatter', coordinateSystem:'geo', zlevel:4, data:Object.keys(X.sal).filter(k => X.sal[k].xy).map(k => { const o = X.sal[k]; return { value:o.xy.concat(o.p), tt:'<b>'+esc(k)+'</b><br>'+o.l.map(c => nomCar(c)+' '+fechaTxt(c.f)+' · ≈'+miles(c.p)).join('<br>'),
          label:{ position:o.xy[0]<-91 ? 'left' : 'right', formatter:'{a|'+k+'}\n{b|'+o.n+' caravana'+(o.n>1 ? 's' : '')+' · ≈'+miles(o.p)+'}' } }; }),
        symbolSize:v => Math.max(14, Math.min(46, Math.sqrt(v[2])*0.95)), itemStyle:{ color:'rgba(196,96,90,.82)', borderColor:'#fff', borderWidth:2, shadowBlur:8, shadowColor:'rgba(126,48,43,.35)' },
        label:{ show:true, distance:8, rich:{ a:{ fontSize:12.5, fontWeight:700, color:'#2B2926' }, b:{ fontSize:11, color:'#6B665C' } } } },
      { type:'scatter', coordinateSystem:'geo', zlevel:5, symbol:'pin', symbolSize:26, itemStyle:{ color:'#7E302B' }, data:dest.map((o, i) => ({ value:[o.e[1], o.e[2]], tt:'<b>'+esc(o.e[0])+'</b> · ≈'+o.km+' km por la ruta probable<br>'+o.l.map(c => nomCar(c)+' '+fechaTxt(c.f)).join('<br>'), symbolSize:i===0 ? 26 : 16,
          label:{ show:i===0, formatter:'{a|'+(dest.length>1 ? 'hasta '+o.e[0] : o.e[0])+'}\n{b|'+(o.l.length>1 ? o.l.length+' caravanas llegaron' : 'llegó «'+(o.l[0].n.length>24 ? o.l[0].n.slice(0, 23).trim()+'…' : o.l[0].n)+'»')+' · ≈'+o.km+' km}' } })),
        label:{ show:true, position:'top', distance:2, backgroundColor:'rgba(255,255,255,.92)', padding:[3,6], borderRadius:5, rich:{ a:{ fontSize:12, fontWeight:700, color:'#7E302B', align:'center' }, b:{ fontSize:10.5, color:'#6B665C', align:'center' } } } },
      ...(rec.sx ? [{ type:'effectScatter', coordinateSystem:'geo', zlevel:6, data:[{ value:rec.sx, tt:'La más reciente: '+nomCar(rec)+'' }], symbolSize:11, rippleEffect:{ scale:4.5, brushType:'stroke', color:'#C4605A' }, itemStyle:{ color:'#7E302B' },
        label:{ show:true, position:'top', distance:14, formatter:'más reciente · '+fCor(rec.f), fontSize:10.5, fontWeight:600, color:'#fff', backgroundColor:'#C4605A', padding:[2,6], borderRadius:99 } }] : [])] });
  // Línea de tiempo delgada: un punto por caravana, «hoy» marcado
  const lapso = difDias(rq.d0, rq.d1);
  const tl = mk({ grid:{ left:8, right:8, top:12, bottom:16 }, tooltip:{ trigger:'item', confine:true, formatter:q => q.data && q.data.c ? '<b>'+nomCar(q.data.c)+'</b><br>'+fechaTxt(q.data.c.f)+' · ≈'+miles(q.data.c.p)+' personas' : '' },
    xAxis:{ type:'time', min:rq.d0, max:rq.d1, axisLine:{ show:true, onZero:false, lineStyle:{ color:'#C9C1AE', width:1.5 } }, axisTick:{ show:true, length:3, lineStyle:{ color:'#C9C1AE' } }, splitLine:{ show:false }, axisLabel:{ fontSize:9.5, color:'#8A857A', margin:4, hideOverlap:true, formatter:v => { const d = new Date(v); return lapso<=92 ? d.getDate()+' '+MESC[d.getMonth()] : lapso>400 && d.getMonth()===0 ? 'ene '+String(d.getFullYear()).slice(2) : MESC[d.getMonth()]; } } },
    yAxis:{ type:'value', show:false, min:0, max:1 },
    series:[{ type:'scatter', data:L.map(c => ({ value:[c.f, 0, c.p], c:c, itemStyle:{ color:c===rec ? '#C4605A' : 'rgba(196,96,90,.45)', borderColor:'#fff', borderWidth:1.5 } })), symbolSize:v => Math.max(7, Math.min(16, Math.sqrt(v[2])*0.5)),
      ...(vac ? { markArea:{ silent:true, itemStyle:{ color:'rgba(196,96,90,.22)', borderColor:'#C4605A', borderWidth:1, borderType:'dashed' }, data:[[{ xAxis:r.q.d0 }, { xAxis:r.q.d1 }]] } } : {}) },
      ...(X.corte<=rq.d1 && X.corte>=rq.d0 ? [{ type:'line', data:[[X.corte, 0]], symbol:'none', markLine:{ silent:true, symbol:'none', data:[{ xAxis:X.corte }], lineStyle:{ color:'#2B2926', type:[3,3] }, label:{ formatter:'hoy', position:'end', fontSize:9, color:'#2B2926', distance:1 } } }] : [])] });
  const lista = L.slice(0, N).map((c, i) => '<div class="cqc-r'+(i===0 ? ' nw' : '')+'"><span class="f"><b>'+fCor(c.f)+'</b><em>hace '+X.hace(c)+' d</em></span><span class="t"><b>'+esc(c.n)+'</b><i>'+esc(lugCor(c.s))+' → '+(c.d ? esc(c.d.split(',')[0]) : '—')+'</i></span><span class="v">≈'+miles(c.p)+'</span></div>').join('')+
    (otras ? '<div class="cqc-mas">y '+otras+' caravana'+(otras>1 ? 's' : '')+' más '+(vac ? 'desde oct 2024' : X.perCorto.replace('de ', 'en ').replace('del periodo', 'en el periodo'))+' · la lista completa va en Bullets</div>' : '');
  const html = '<article class="cq-hoja f'+fmt+' t-car">'+top+'<div class="cq-kpis"><div class="cq-eti">Caravanas</div><div class="cq-kr">'+kpis+(vac || fmt!=='v' ? '' : anioCar(L, rq))+'</div></div>'+
    '<div class="cq-hall cqc-hall"><b>'+(vac ? 'No salieron caravanas '+esc(X0.per)+(pAnt && pSig ? ': entre '+nomCar(pAnt)+' ('+fCor(pAnt.f)+') y '+nomCar(pSig)+' ('+fCor(pSig.f)+') pasaron '+difDias(pAnt.f, pSig.f)+' días.' : pAnt ? ': la última fue '+nomCar(pAnt)+', hace '+X.hace(pAnt)+' días.' : '.') : hallCar(X))+'</b></div>'+
    '<div class="cq-cuerpo cqc-cu"><div class="cq-card"><h3>Recorrido</h3><span class="q">'+(vac ? 'sin caravanas '+esc(X0.per)+' · se muestran todas desde oct 2024' : hist.length ? 'rojo: '+(X.filt || fkUsa(r) || /^desde/.test(X.per) ? 'esta consulta' : esc(X.per.replace(/^(en|del) /, '')))+' · gris: las demás desde oct 2024 · ' : '')+(vac ? '' : 'ruta probable por la carretera costera')+(!vac && dest.length>1 ? ' · '+rutas.length+' con lugar de llegada' : '')+'</span><div class="cqc-map" data-ch="'+mapa+'"></div></div>'+
    '<div class="cqc-der"><div class="cq-card"><h3>'+(vac ? 'Todas desde oct 2024 <small class="cqc-fr">▢ '+esc(X0.per.replace(/^(en|del) /, ''))+'</small>' : 'Las caravanas '+esc(X.perCorto))+'</h3><span class="q">'+(vac ? 'la franja marca '+esc(X0.per.replace(/^(en|del) /, '')) : 'de la más reciente a la más antigua')+'</span><div><div class="cqc-tl" data-ch="'+tl+'"></div>'+(fmt==='v' || vac ? '' : franjaCar(L, rq))+'</div><div class="cqc-ls">'+lista+'</div></div></div></div>'+pie+'</article>';
  return { html:html, ch:ch }; }
function anioCar(L, rq){ const YS = aniosDe(rq.d0, rq.d1); if (YS.length<2) return '';
  const A = YS.map(Y => { const l = L.filter(c => c.f>=Y.a && c.f<=Y.b), p = l.reduce((s,c) => s+c.p, 0); return Object.assign({ v:l.length, et:l.length+' car.', ex:'≈'+miles(p)+' pers.' }, Y); });
  return '<div class="cq-kc ka" style="--c:#7E302B"><span class="n">Por año<small>caravanas y personas al salir</small></span>'+'<div class="tc">'+A.map(x => '<span class="'+(x.ent ? '' : 'inc')+'"><i>'+x.y+' · '+x.sub+'</i><b>'+x.v+' caravana'+(x.v===1 ? '' : 's')+'</b><em>'+x.ex+'</em></span>').join('')+'</div></div>'; }
function franjaCar(L, rq){ const YS = aniosDe(rq.d0, rq.d1); if (YS.length<2) return '';
  const A = YS.map(Y => { const l = L.filter(c => c.f>=Y.a && c.f<=Y.b); return Object.assign({ n:l.length, p:l.reduce((s,c) => s+c.p, 0) }, Y); }), mx = Math.max(...A.map(x => x.p), 1);
  return '<div class="cqc-an">'+A.map(x => '<div class="cqc-ay'+(x.ent ? '' : ' inc')+'"><span class="y">'+x.y+' <em>'+x.sub+'</em></span><b>'+x.n+' caravana'+(x.n===1 ? '' : 's')+'</b><span class="bar"><i style="width:'+(x.p/mx*100).toFixed(1)+'%"></i></span><span class="p">≈'+miles(x.p)+' personas</span></div>').join('')+'</div>'; }
function bulletsCar(r){ const X = datosCar(r), L = X.L, b = x => '<b>'+x+'</b>', l = [], q = r.q, n = L.length;
  const out = { tit:X.titulo, per:rangoTxt(q.d0, q.d1), l:l, nota:'Personas estimadas al salir.', fte:'DGCVM, registro de caravanas', fin:finBase(r.B) };
  if (!n){ l.push('Sin caravanas del '+rangoTxt(q.d0, q.d1).replace(' – ', ' al ')+'.'); return out; }
  const rec = X.rec, big = X.big, sa = Object.keys(X.sal).sort((a, c) => X.sal[c].n-X.sal[a].n || X.sal[c].p-X.sal[a].p), pc = k => '('+Math.round(X.sal[k].n/n*100)+'%) ';
  l.push(b(n+' caravana'+(n>1 ? 's' : ''))+' del '+rangoTxt(q.d0, q.d1).replace(' – ', ' al ')+', con '+b(mesa(X.tot))+' personas.');
  if (X.ritmo) l.push('Una cada '+b(X.ritmo)+' días.');
  { const YS = aniosDe(q.d0, q.d1); if (YS.length>1) l.push('Por año: '+lineaAnios(YS.map(Y => { const k = L.filter(c => c.f>=Y.a && c.f<=Y.b); return Object.assign({ n:k.length, p:k.reduce((t, c) => t+(c.p || 0), 0) }, Y); }), x => b(x.n)+' caravana'+(x.n===1 ? '' : 's')+' (≈'+mesa(x.p)+' personas)')+'.'); }
  const fb = f => q.d0.slice(0,4)!==q.d1.slice(0,4) ? fechaTxt(f) : fCor(f);
  l.push('Más reciente: '+nomCar(rec)+', '+fb(rec.f)+(X.hace(rec)<=90 ? ' (hace '+X.hace(rec)+' días)' : '')+', '+esc(lugCor(rec.s))+' · '+b(mesa(rec.p))+' personas.');
  if (n>1 && big!==rec) l.push('Más grande: '+nomCar(big)+', '+fb(big.f)+' · '+b(mesa(big.p))+' personas.');
  l.push('Lugar de salida: '+sa.map(k => pc(k)+b(X.sal[k].n)+' '+esc(k)).join('; ')+'.');
  const cd = L.filter(c => c.d), lej = cd.map(c => ({ c:c, p:rutaCar(c.d) })).filter(x => x.p).sort((a, c) => kmRuta(c.p)-kmRuta(a.p))[0];
  const todasRuta = cd.every(c => rutaCar(c.d)), ul = cd.map(c => esc(c.d.split(',')[0])).filter((v, i, a) => a.indexOf(v)===i);
  if (cd.length && !todasRuta) l.push(cd.length+' de '+n+' reportan lugar de llegada'+(ul.length<=4 ? ': '+ul.join(', ') : '')+'.');
  else if (cd.length) l.push(lej ? 'Llegó más lejos: '+nomCar(lej.c)+', a '+esc(lej.p[lej.p.length-1][0])+' (≈'+kmRuta(lej.p)+' km) · '+cd.length+' de '+n+' reportan lugar de llegada.' : cd.length+' de '+n+' reportan lugar de llegada.');
  const hasta = X.A.filter(c => c.f<=q.d1);
  if (hasta.length>n) l.push('Acumulado del 1 oct 2024 (inicio de la administración) al '+fechaTxt(q.d1<X.corte ? q.d1 : X.corte)+': '+b(hasta.length)+' caravanas, '+b(mesa(hasta.reduce((t, c) => t+(c.p || 0), 0)))+' personas.');
  return out; }
function hoja(r, fmt, angosta){
  if (r.tipo==='cambios') return window.IANAMI_CAMBIOS.hoja(r, fmt, Q && Q.modo);
  if (r.tipo==='perfil') return hojaPF(r, fmt);
  if (r.ind.k==='carn' || r.ind.k==='carp') return hojaCar(r, fmt);
  const q = r.q, T = r.total, nna = r.ind.nna, ch = [], ahora = new Date(), mk = (op) => { ch.push(op); return 'c'+(ch.length-1); };
  const fte = r.tipo==='fuentes' ? 'DGCOR, DGCVM y SIRENNA' : r.B.fuente+(r.B.fuente==='DGCOR' ? ', reporte de las O.R.' : '');
  const L1 = r.listas[0], L2 = r.listas[1], nL = fmt==='v' ? 6 : 10, top = (L, n) => L ? L.filas.slice(0, n).map(f => [f.nom, f.v]) : [];
  let kpis = '', eti = '', cuerpo = '', una = false;
  const PLU = { 'O.R.':'O.R.', 'Nacionalidad':'nacionalidades', 'Punto de internación':'puntos', 'Punto de repatriación':'puntos', 'Estación':'estaciones', 'Documento':'documentos', 'Estado':'estados', 'Oficina':'oficinas', 'Tipo de trámite':'tipos de trámite' };
  const tot = tarjeta(cap(r.ind.nom), r.B.fuente, cifra(T, nna), r.antes!=null && r.antes>=30 ? (T>=r.antes ? '▲ ' : '▼ ')+Math.abs((T/r.antes-1)*100).toFixed(1)+'% contra el periodo anterior' : (L1 && PLU[L1.nom] ? 'en '+L1.filas.length+' '+PLU[L1.nom] : ''), '#2B2926', true);
  // Por año: si el periodo abarca más de un año, el total lleva sus barras por año (los años incompletos, más claros)
  const YS = !T || r.B.foto || /^(cambio|comp)$/.test(r.tipo) ? [] : aniosDe(q.d0 > r.B.inicio ? q.d0 : r.B.inicio, q.d1 < finBase(r.B) ? q.d1 : finBase(r.B));
  const A = YS.length>1 ? (YS.map(Y => Object.assign({ v:total(Object.assign({}, r.base, { d0:Y.a, d1:Y.b })) }, Y))) : null;
  const totA = !A ? tot : fmt==='v' ? tot+'<div class="cq-kc ka" style="--c:#2B2926"><span class="n">Por año<small>total de cada año</small></span>'+datosAnio(A, nna)+'</div>'
    : tot.replace('class="cq-kc on"', 'class="cq-kc on con-a"').replace(/<\/div>$/, barrasAnio(A, '#F4F2EA', nna).replace('class="pa"', 'class="pa kc-a"')+'</div>');
  // tendencia chica por semana para el lado de la hoja
  function semanal(){ const C = cubetas(q.d0, q.d1, 'auto'); if (C.l.length<3) return ''; return tarjetaCh(mk(opLinea(C, [{ nom:cap(r.ind.nom), v:serie(r.base, C), col:VERDE }], nna, true)), 'En el tiempo', 'por '+{d:'día',s:'semana',m:'mes'}[C.g]+' · franja: rango habitual'); }
  if (!T){ cuerpo = '<div class="cq-vacio">No hay registros con esta combinación en el periodo. Quita un filtro o amplía las fechas.</div>'; una = true; }
  else if (r.tipo==='prop'){
    eti = cap(r.ind.nom)+(fraseFiltros(q) ? ' '+fraseFiltros(q) : '');
    kpis = totA+r.partes.map(x => tarjeta(x.p.nom, '', cifra(x.v, nna), T>=30 ? '<b>'+deCien(x.v,T)+'</b> de cada 100' : 'de '+cifra(T, nna), x.col)).join('');
    const nP = fmt==='v' ? 5 : 6;
    cuerpo = (L1 ? tarjetaCh(mk(opCien(r, L1.filas.slice(0,nP))), 'De cada 100, por '+min(L1.nom), r.partes.map(x => minus(x.p.nom)).join(' y ')+' · las '+Math.min(nP, L1.filas.length)+' con más '+r.ind.nom) : '')+
             (L2 ? tarjetaCh(mk(opCien(r, L2.filas.slice(0,nP))), 'De cada 100, por '+min(L2.nom), r.partes.map(x => minus(x.p.nom)).join(' y ')+' · las '+Math.min(nP, L2.filas.length)+' con más '+r.ind.nom) : '');
    una = !L2;
  }
  else if (r.tipo==='tiempo'){
    const s = r.serie, C = r.C, n = s.length, prom = s.reduce((a,b) => a+b, 0)/Math.max(1,n), mk2 = s.indexOf(Math.max(...s)), u = { d:'día', s:'semana', m:'mes' }[C.g];
    eti = cap(r.ind.nom)+(fraseFiltros(q) ? ' '+fraseFiltros(q) : '');
    kpis = totA+tarjeta('Promedio por '+u, '', cifra(prom, nna), n+' '+(u==='mes' ? 'meses' : u+'s'), SALVIA)+tarjeta('Más alto', '', cifra(s[mk2], nna), nomCub(C, mk2), OCRE);
    cuerpo = tarjetaCh(mk(opLinea(C, [{ nom:cap(r.ind.nom), v:s, col:VERDE }], nna, true)), cap(r.ind.nom)+' por '+u, 'franja: rango habitual · punto hueco: periodo incompleto')+
             (L1 ? tarjetaCh(mk(opBarrasH(top(L1, 5), nna)), 'Por '+min(L1.nom), 'las 5 principales del periodo') : '');
    una = !L1;
  }
  else if (r.tipo==='comp'){
    eti = 'Comparación'+(fraseFiltros(q, r.cdim) ? ' '+fraseFiltros(q, r.cdim) : '');
    const S = r.cols.reduce((s,c) => s+c.v, 0) || 1;
    kpis = r.cols.map((c,j) => tarjeta(c.nom, '', cifra(c.v, nna), '<b>'+deCien(c.v, S)+'</b> de cada 100 entre los comparados', c.col, false)).join('');
    const otra = r.cols[0].otra, cats = [...new Set(r.cols.flatMap(c => c.top.map(t => t[0])))].slice(0,5);
    const opG = cats.length ? { grid:{ left:8, right:40, top:24, bottom:6, containLabel:true }, legend:{ top:0, left:0, icon:'roundRect', itemWidth:12, itemHeight:8, textStyle:{ fontSize:11 }, data:r.cols.map(c => c.nom) },
      tooltip:{ trigger:'axis', axisPointer:{ type:'shadow' } }, xAxis:eje({ type:'value', axisLabel:{ show:false } }), yAxis:eje({ type:'category', inverse:true, data:cats, axisLabel:{ color:'#2B2926', fontSize:11 } }),
      series:r.cols.map(c => { const m = new Map(c.top); return { name:c.nom, type:'bar', barMaxWidth:10, itemStyle:{ color:c.col }, data:cats.map(k => m.get(k) || 0), label:{ show:true, position:'right', fontSize:9.5, formatter:p => p.value ? etiq(p.value, nna) : '' } }; }) } : null;
    cuerpo = (r.Cc.l.length>1 ? tarjetaCh(mk(opLinea(r.Cc, r.cols.map(c => ({ nom:c.nom, v:c.serie, col:c.col })), nna, false)), 'Por '+{d:'día',s:'semana',m:'mes'}[r.Cc.g], 'cada línea es uno de los comparados') : '')+
             (opG ? tarjetaCh(mk(opG), otra+' principal', 'de cada uno de los comparados') : '');
  }
  else if (r.tipo==='cambio'){
    const c = r.cam, a = c.tA/c.dA, b = c.tB/c.dB, nA = cap(nomPer(c.A[0], c.A[1])), nB = cap(nomPer(q.d0, q.d1));
    eti = cap(r.ind.nom)+(fraseFiltros(q) ? ' '+fraseFiltros(q) : '')+' · por día';
    kpis = tarjeta(nA, 'antes', cifra(a, nna), cifra(c.tA, nna)+' en '+c.dA+' días', SALVIA)+tarjeta(nB, 'después', cifra(b, nna), cifra(c.tB, nna)+' en '+c.dB+' días', '#2B2926', true)+
           tarjeta('Cambio por día', '', a ? pct1((b/a-1)*100) : '—', a ? (b>=a ? 'más' : 'menos')+' que antes' : 'sin registros antes', b>=a ? VERDE : ROJO);
    const l = c.filas.slice(0, fmt==='v' ? 6 : 10);
    cuerpo = c.dim && l.length ? tarjetaCh(mk(opCambio(l)), 'Cambio por '+min(c.nomDim), (q.dir==='sube' ? 'las que más subieron' : q.dir==='baja' ? 'las que más bajaron' : 'las de mayor cambio')+' · % por día · solo con volumen suficiente')+
               tarjetaCh(mk(opAB(l, nna, nA, nB)), 'Por día, antes y después', 'mismas '+min(c.nomDim)+(c.nuevos && c.nuevos.length ? ' · aparecen: '+esc(c.nuevos.slice(0,3).join(', ')) : ''))
             : '<div class="cq-vacio">'+(c.dim ? 'Ninguna '+min(c.nomDim)+' cumple con volumen suficiente para comparar.' : 'Esta base no tiene un desglose para comparar.')+'</div>';
    una = !(c.dim && l.length);
  }
  else if (r.tipo==='fuentes'){
    eti = 'Rescatados'+(fraseFiltros(q) ? ' '+fraseFiltros(q) : '')+' · reporte de las O.R. comparado con el sistema';
    const sir = r.sis.nna+r.sis.adu;
    kpis = totA+tarjeta('Presentados', 'O.R. → sistema DGCVM', miles(r.v.pre)+' → '+miles(r.sis.pre), 'el sistema registra <b>'+deCien(r.sis.pre, r.v.pre)+'</b> por cada 100', VERDE)+
                tarjeta('Canalizados', 'O.R. → SIRENNA', miles(r.v.can)+' → '+miles(sir), 'SIRENNA registra <b>'+deCien(sir, r.v.can)+'</b> por cada 100', ROJO);
    cuerpo = tarjetaCh(mk(opIndice(r.fl[0].filas.slice(0,6))), 'Presentados por O.R.', 'cuántos registra el sistema por cada 100 que reporta la O.R. · rojo: menos de 20')+
             tarjetaCh(mk(opIndice(r.fl[1].filas.slice(0,6))), 'Presentados por nacionalidad', 'cuántos registra el sistema por cada 100 que reporta la O.R.');
  }
  else {   // ranking
    eti = cap(r.ind.nom)+(fraseFiltros(q) ? ' '+fraseFiltros(q) : '');
    const ch2 = r.ind.k==='ing' && !(r.q.filtros.n || []).length ? null : dimChica(r), Td = ch2 ? ch2.l.reduce((s,x) => s+x[1], 0) : 0, pg = !ch2 && r.ind.partes ? r.ind.partes.filter(p => p.g===1).slice(0,3) : [];
    kpis = totA+(ch2 ? ch2.l.slice(0,3).map(([k,v],j) => tarjeta(r.B.dims[ch2.dim].vals[k], '', cifra(v, nna), nna && v>0 && v<5 ? 'cifra protegida' : '<b>'+deCien(v, Td)+'</b> de cada 100', [SALVIA, ROJO, OCRE][j])).join('')
      : pg.length ? pg.map((p,j) => { const v = total(Object.assign({}, r.base, medParte(r.ind, p))); return tarjeta(p.nom, '', cifra(v, nna), T>=30 ? '<b>'+deCien(v, T)+'</b> de cada 100' : '', [VERDE, ROJO, OCRE][j]); }).join('')
      : [L1, L2].filter(L => L && L.filas.length>=2).map((L,j) => tarjeta(L.filas[0].nom, 'principal '+(PLU[L.nom] ? 'entre '+L.filas.length+' '+PLU[L.nom] : 'por '+min(L.nom)), cifra(L.filas[0].v, nna), T>=30 ? '<b>'+deCien(L.filas[0].v, T)+'</b> de cada 100' : '', [VERDE, OCRE][j])).join('')+
        (() => { const C = cubetas(q.d0, q.d1, 'auto'); if (C.l.length<3) return ''; const s = serie(r.base, C), c = C.l.filter(x => !x.inc).length || s.length, u = { d:'día', s:'semana', m:'mes' }[C.g];
          return tarjeta('Promedio por '+u, '', cifra(s.filter((v,k) => !C.l[k].inc).reduce((a,b) => a+b, 0)/c, nna), c+' '+(u==='mes' ? 'meses' : u+'s')+' completos', SALVIA); })());
    const domina = L1 && L1.filas.length>=2 && L1.filas[0].v > 3*L1.filas[1].v;
    const vert = !angosta && fmt!=='v' && !domina && L1 && L1.filas.length>=3;
    cuerpo = (L1 ? tarjetaCh(mk(vert ? opBarrasV(top(L1, nL), nna) : opBarrasH(top(L1, fmt==='v' ? 6 : nL), nna, null, T)), 'Totales por '+min(L1.nom), '<b>'+cifra(T, nna)+'</b> '+esc(r.ind.nom)+' · '+(L1.filas.length>nL ? 'las '+nL+' principales de '+L1.filas.length : L1.filas.length+' en total')) : '')+
             (L2 && !(ch2 && ch2.dim===L2.dim) && !(/^ing/.test(r.ind.k) && (q.filtros.e || q.filtros.n)) ? tarjetaCh(mk(opBarrasH(top(L2, 5), nna, OCRE, T)), 'Por '+min(L2.nom), 'las 5 principales') : semanal());
    if (!cuerpo && r.B.foto){ cuerpo = '<div class="cq-vacio">Con estos filtros juntos la base no trae más desglose. Quita uno para ver el reparto.</div>'; una = true; } else una = false;
  }
  if (false && A && fmt!=='v' && /^(rank|tiempo|prop)$/.test(r.tipo) && cuerpo.indexOf('cq-vacio')<0){
    const cA = tarjetaCh(mk(opAnio(A, nna)), 'Por año', 'total de cada año del periodo · barra clara: año incompleto'), i = cuerpo.indexOf('<div class="cq-card">', 1);
    if (i>0) (cuerpo.slice(i).match(/data-ch="c(\d+)"/g) || []).forEach(m => { const o = ch[+m.match(/\d+/)[0]]; [].concat(o && o.yAxis || []).forEach(y => { y.splitNumber = 2; }); });   // en media altura, menos rayas en el eje
    cuerpo = i<0 ? cuerpo+cA : cuerpo.slice(0, i)+'<div class="cq-col">'+cA+cuerpo.slice(i)+'</div>'; una = false; }
  const html = '<article class="cq-hoja f'+fmt+' t-'+r.tipo+(una ? ' una' : '')+'">'+
    '<header class="cq-top"><div><div class="cq-ceja">IA-NAMI · '+esc(r.ind.proc)+'</div><h2 class="cq-tit">'+esc(titulo(r))+'</h2></div><div class="cq-meta"><b>'+(r.B.foto ? 'Al '+fechaTxt(r.B.inicio) : rangoTxt(q.d0, q.d1))+'</b>'+esc(fte)+'</div></header>'+
    (kpis ? '<div class="cq-kpis"><div class="cq-eti">'+esc(eti)+'</div><div class="cq-kr">'+kpis+'</div></div>' : '')+
    (r.hallazgo ? '<div class="cq-hall">'+r.hallazgo+'</div>' : '')+
    '<div class="cq-cuerpo">'+cuerpo+'</div>'+
    '<footer class="cq-pie"><span>'+leyenda(r)+'</span><span class="fte">Fuente: <b>'+esc(fte)+'</b><br>Datos al '+fechaTxt(finBase(r.B))+' · generado '+fechaTxt(iso(ahora))+' '+String(ahora.getHours()).padStart(2,'0')+':'+String(ahora.getMinutes()).padStart(2,'0')+'</span></footer></article>';
  return { html:html, ch:ch };
}
/* ==== [5d] BULLETS ================================================= */
// El mismo resultado en viñetas, para mandarlo como mensaje. Estilo de la Mesa de Seguridad: cifra en «2 MIL 771»,
// «(75%) 2 MIL 070 mexicanos», cambio contra el periodo anterior, acumulado y principales con su %. Solo cifras: sin causas ni interpretación.
const mesa = (v, nna) => { v = Math.round(v); if (nna && v>0 && v<5) return 'MENOS DE 5'; if (v<1000) return miles(v);
  if (v<1e6){ const k = Math.floor(v/1000), u = v%1000; return k+' MIL'+(u ? ' '+String(u).padStart(3,'0') : ''); }
  const m = Math.floor(v/1e6), k = Math.floor(v%1e6/1000); return m+(m===1 ? ' MILLÓN' : ' MILLONES')+(k ? ' '+k+' MIL' : ''); };
const pcB = (a, T, nna) => { if (!T || (nna && a>0 && a<5)) return ''; const x = a/T*100; return '('+(x>0 && x<1 ? 'menos de 1' : Math.round(x))+'%)'; };
const flB = x => (x>=0 ? '▲ ' : '▼ ')+Math.abs(x).toFixed(Math.abs(x)<10 ? 1 : 0)+'%';
const GRUPO_IND = { ing:'r', ingmx:'r', ingext:'r', seg:'r', rech:'r', tram:'r', dv:'r', va:'r', resc:'i', pres:'i', ret:'i', nna:'i', adu:'i', carp:'i', carn:'i', rec:'u', rep:'u', cbp:'u' };
const colInd = r => r.tipo==='perfil' ? '#2B2926' : ({ r:VERDE, i:ROJO, u:OCRE })[GRUPO_IND[r.ind.k]] || VERDE;
// «Por año: 2024 (oct–dic) 280 MIL 260 · 2025 216 MIL 932 · …»
const lineaAnios = (A, f) => A.map(x => x.y+(x.ent ? '' : ' ('+x.sub+')')+' '+f(x)).join(' · ');
function bullets(r){
  if (r.tipo==='cambios') return window.IANAMI_CAMBIOS.bullets(r);
  if (r.ind.k==='carn' || r.ind.k==='carp') return bulletsCar(r);
  const q = r.q, b = x => '<b>'+x+'</b>', l = [];
  if (r.tipo==='perfil'){ const P = r.pf;
    P.g.forEach(g => g.cs.forEach(c => l.push(b(mesa(c.tot))+' '+esc(minus(c.nom))+(c.k==='docs' ? ', al último corte' : '')+(c.cam!=null && P.cp ? ' ('+flB(c.cam)+' '+P.cp.corto+')' : '')+(c.top ? '; encabeza '+esc(c.top[0])+' ('+c.top[1]+'%)' : '')+'.'+(c.anios ? ' Por año: '+lineaAnios(c.anios, x => b(mesa(x.v, c.k==='can')))+'.' : ''))));
    if (!l.length) l.push('Sin registros de '+esc(P.nom)+' en el periodo.');
    return { tit:'Todo de '+(P.dim==='e' ? 'O.R. ' : '')+P.nom, per:rangoTxt(q.d0, q.d1), l:l, nota:'Las cifras no se suman entre sí: una persona puede contar en varios indicadores.', fte:'DGCVM, DGCOR, SIRENNA, DGRAM'+(P.dim==='n' ? ' y CBP' : ' y DGPMV'), fin:P.fin }; }
  const B = r.B, foto = B.foto, nna = r.ind.nna, T = r.total, nf = esc(r.nomF), dias = difDias(q.d0, q.d1)+1;
  const per = foto ? 'al '+fechaTxt(B.inicio) : 'del '+rangoTxt(q.d0, q.d1).replace(' – ', ' al ');
  const fte = r.tipo==='fuentes' ? 'DGCOR, DGCVM y SIRENNA' : B.fuente, out = (x, nota) => ({ tit:cap(titulo(r)), per:foto ? 'Al '+fechaTxt(B.inicio) : rangoTxt(q.d0, q.d1), l:x, nota:nota || '', fte:fte, fin:finBase(B) });
  if (r.tipo==='cambio'){ const c = r.cam, a = c.tA/c.dA, z = c.tB/c.dB;
    l.push(b(mesa(c.tB, nna))+' '+nf+' en '+nomPer(q.d0, q.d1)+' y '+b(mesa(c.tA, nna))+' en '+nomPer(c.A[0], c.A[1])+'.');
    l.push('Por día: '+b(mesa(z, nna))+' contra '+b(mesa(a, nna))+(a ? ' ('+flB((z/a-1)*100)+')' : '')+'.');
    if (c.filas.length) l.push((q.dir==='baja' ? 'Bajaron más' : q.dir==='sube' ? 'Subieron más' : 'Mayor cambio')+', por '+min(c.nomDim)+': '+c.filas.slice(0,4).map(f => esc(f.nom)+' '+(f.pct!=null ? flB(f.pct) : '')+' ('+mesa(f.a, nna)+' → '+mesa(f.b, nna)+' por día)').join('; ')+'.');
    return out(l, 'Cambio por día: los periodos pueden durar distinto.'); }
  if (r.tipo==='fuentes'){ const sir = r.sis.nna+r.sis.adu;
    l.push(b(mesa(T))+' '+nf+' '+per+', según el reporte de las O.R.');
    l.push('Presentados: '+b(mesa(r.v.pre))+' según las O.R.; '+b(mesa(r.sis.pre))+' en el sistema DGCVM ('+deCien(r.sis.pre, r.v.pre)+' de cada 100).');
    l.push('Canalizados: '+b(mesa(r.v.can))+' según las O.R.; '+b(mesa(sir))+' en SIRENNA ('+deCien(sir, r.v.can)+' de cada 100).');
    return out(l, 'Son registros distintos: la comparación muestra cuánto coinciden.'); }
  if (!T){ l.push('No hay registros de '+nf+' '+per+'.'); return out(l); }
  if (r.tipo==='comp'){ const S = r.cols.reduce((x,c) => x+c.v, 0);
    l.push(b(mesa(S, nna))+' '+esc(r.ind.nom)+' entre '+r.cols.map(c => esc(c.nom)).join(' y ')+' '+per+'.');
    r.cols.forEach(c => l.push(pcB(c.v, S)+' '+b(mesa(c.v, nna))+' '+esc(c.nom)+(c.antes!=null && c.antes>=30 ? ' ('+flB((c.v/c.antes-1)*100)+' contra los '+dias+' días anteriores)' : '')+(c.top.length ? '; principal '+min(c.otra)+': '+esc(c.top[0][0])+' '+pcB(c.top[0][1], c.v) : '')+'.'));
    return out(l); }
  l.push(b(mesa(T, nna))+' '+nf+' '+per+'.');
  if (r.antes!=null && r.antes>=30) l.push(flB((T/r.antes-1)*100)+' contra los '+dias+' días anteriores ('+b(mesa(r.antes, nna))+', '+r.antesTxt+').');
  if (!foto && !r.ind.pocos && dias>1) l.push('Promedio: '+b(mesa(T/dias, nna))+' por día.');
  if (!foto && /^(rank|tiempo|prop)$/.test(r.tipo)){ const YS = aniosDe(q.d0 > B.inicio ? q.d0 : B.inicio, q.d1 < finBase(B) ? q.d1 : finBase(B));
    if (YS.length>1) l.push('Por año: '+lineaAnios(YS.map(Y => Object.assign({ v:total(Object.assign({}, r.base, { d0:Y.a, d1:Y.b })) }, Y)), x => b(mesa(x.v, nna)))+'.'); }
  const ch = r.partes.length || (r.ind.k==='ing' && !(r.q.filtros.n || []).length) ? null : dimChica(r);
  if (!r.partes.length && r.ind.k==='ing' && !(r.q.filtros.n || []).length) l.push(r.ind.partes.filter(p => p.g===1).map(p => { const v = total(Object.assign({}, r.base, medParte(r.ind, p))); return pcB(v, T)+' '+b(mesa(v))+' '+esc(minus(p.nom)); }).join(' + ')+'.');
  if (r.partes.length) r.partes.forEach(x => l.push((pcB(x.v, T, nna)+' '+b(mesa(x.v, nna))+' '+esc(minus(x.p.nom))).trim()+'.'));
  else if (ch) l.push(ch.l.map(([k,v]) => (pcB(v, T, nna)+' '+b(mesa(v, nna))+' '+esc(minus(B.dims[ch.dim].vals[k]))).trim()).join(' · ')+'.');
  if (r.tipo==='tiempo'){ const s = r.serie, C = r.C, mk = s.indexOf(Math.max(...s)), u = { d:'día', s:'semana', m:'mes' }[C.g]; if (s.length>2) l.push('El '+u+' más alto: '+nomCub(C, mk)+', con '+b(mesa(s[mk], nna))+'.'); }
  const PL = { 'O.R.':'O.R.', 'O.R. que reporta':'O.R. que reportan', 'Nacionalidad':'nacionalidades', 'Estado':'estados', 'Sector':'sectores', 'Nombre de la caravana':'caravanas', 'Lugar de salida':'lugares de salida', 'Documento':'documentos', 'Agencia':'agencias',
    'Punto de repatriación':'puntos de repatriación', 'Punto de internación':'puntos de internación', 'Estación':'estaciones', 'Oficina':'oficinas', 'Tipo de trámite':'tipos de trámite', 'Acta':'tipos de acta', 'Entidad de registro del acta':'entidades de registro del acta',
    'Oficina solicitante':'oficinas solicitantes', 'Trámite':'trámites', 'Resultado':'resultados', 'Vía':'vías', 'Edad':'grupos de edad', 'Motivo de salida':'motivos de salida', 'Modalidad':'modalidades', 'Condición':'condiciones', 'Sexo':'sexo' };
  r.listas.forEach((L,j) => { if (L.filas.length<2 || j>1 || (ch && ch.dim===L.dim)) return;
    l.push('Principales '+(PL[L.nom] || min(L.nom))+': '+L.filas.slice(0, j ? 3 : 5).map(f => (pcB(f.v, T, nna)+' '+b(mesa(f.v, nna))+' '+esc(f.nom)).trim()).join('; ')+'.'); });
  if (!foto && q.d0>B.inicio){ const ac = total(Object.assign({}, r.base, { d0:B.inicio, d1:q.d1 }));
    l.push('Acumulado del '+fechaTxt(B.inicio)+(B.inicio==='2024-10-01' ? ' (inicio de la administración)' : '')+' al '+fechaTxt(q.d1)+': '+b(mesa(ac, nna))+'.'); }
  return out(l, r.ind.nna ? 'Las cifras de NNA de 1 a 4 se publican como «menos de 5».' : ''); }
// Texto para WhatsApp: *negritas* y viñetas
const sinHtml = h => String(h).replace(/<b>(.*?)<\/b>/g, '*$1*').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"');
function textoBullets(r){ const x = bullets(r);
  return '*'+sinHtml(x.tit)+'*\n'+x.per+'\n\n'+x.l.map(h => '• '+sinHtml(h)).join('\n')+(x.nota ? '\n\n_'+x.nota+'_' : '')+'\n\nFuente: '+x.fte+' · datos al '+fechaTxt(x.fin)+' · IA-NAMI'; }
function hojaBul(r, fmt){ const x = bullets(r), ahora = new Date(), ind = r.ind;
  return '<article class="cq-bul f'+fmt+'" style="--c:'+colInd(r)+'"><header class="cb-top"><div><div class="cb-ceja">IA-NAMI · '+esc(r.tipo==='perfil' ? 'Perfil' : ind.proc)+' · bullets</div><h2>'+esc(x.tit)+'</h2></div><div class="cb-meta"><b>'+esc(x.per)+'</b>'+esc(x.fte)+'</div></header>'+
    '<ul>'+x.l.map((h,i) => '<li'+(i===0 ? ' class="lead"' : '')+'>'+h+'</li>').join('')+'</ul>'+(x.nota ? '<p class="nota">'+esc(x.nota)+'</p>' : '')+
    '<footer><span>Fuente: <b>'+esc(x.fte)+'</b> · datos al '+fechaTxt(x.fin)+'</span><span>Generado '+fechaTxt(iso(ahora))+' '+String(ahora.getHours()).padStart(2,'0')+':'+String(ahora.getMinutes()).padStart(2,'0')+'</span></footer></article>'; }
// Dibuja las gráficas de una hoja ya insertada
function dibujar(cont, ops, anim){
  const l = []; cont.querySelectorAll('[data-ch]').forEach(el => { const op = ops[+el.dataset.ch.slice(1)]; if (!op) return; const c = echarts.init(el); c.setOption(Object.assign(BASEOP(anim), window.IANAMI_CUAD ? window.IANAMI_CUAD(op) : op)); l.push(c); });
  return l;
}

/* ==== [6] VENTANA ================================================== */
const $ = id => document.getElementById(id);
const ICQ = {'des': '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>', 'nue': '<path d="M12 5v14M5 12h14"/>', 'ficha': '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 15l3-3 3 2 4-5"/>', 'bul': '<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1"/><circle cx="4.5" cy="12" r="1"/><circle cx="4.5" cy="18" r="1"/>', 'h': '<rect x="3" y="6" width="18" height="12" rx="2"/>', 'v': '<rect x="7" y="3" width="10" height="18" rx="2"/>', 'pdf': '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M12 11v6M9.5 14.5 12 17l2.5-2.5"/>', 'img': '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="m21 16-5-5-8 9"/>', 'cop': '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h8"/>', 'wa': '<path d="M4 12v7a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-7M16 6l-4-4-4 4M12 2v13"/>', 'ir': '<path d="M7 17 17 7M8 7h9v9"/>', 'res': '<rect x="3" y="4" width="7.5" height="7" rx="1.5"/><rect x="13.5" y="4" width="7.5" height="7" rx="1.5"/><rect x="3" y="13" width="7.5" height="7" rx="1.5"/><rect x="13.5" y="13" width="7.5" height="7" rx="1.5"/>'}, ico = k => '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+ICQ[k]+'</svg>';
let Q = null, R = null, abierto = false, GR = [], menuDe = null;
// Ayuda («i»): ejemplos que funcionan, por tipo de pregunta; al tocarlos se consultan
const AYUDA = [
  ['Todo de un país o una O.R.', 'Escribe solo el nombre: salen todos los indicadores del Pulso', ['Venezuela', 'Chiapas', 'hondureños noviembre']],
  ['Cuántos', 'Un indicador, con país, estado o fecha', ['rescatados en noviembre', 'trámites de Venezuela', 'repatriados en Tamaulipas']],
  ['De los… cuántos', 'Una parte de un total', ['de los rescatados cuántos fueron canalizados', 'de los repatriados cuántos son NNA']],
  ['Por', 'Repartir por nacionalidad, O.R., vía o tipo', ['NNA de Colombia por O.R.', 'rescatados por nacionalidad', 'ingresos por vía']],
  ['Cambio', 'Qué subió o bajó, y comparar dos periodos', ['qué nacionalidad de rescatados creció más', 'rescatados que más bajaron por O.R.', 'ingresos noviembre contra diciembre']],
  ['Otros temas', 'Encuentros en EE. UU., caravanas, Registro Civil, documentos vigentes y mexicanos', ['encuentros de mexicanos por sector', 'caravanas 2025', 'validaciones del registro civil', 'documento vigente Venezuela', 'mexicanos que ingresaron', 'todos los ingresos']],
  ['Fechas relativas', 'Se cuentan hacia atrás desde el último dato', ['rescatados últimos 30 días', 'trámites últimas 2 semanas', 'repatriados últimos 3 meses', 'ingresos último trimestre', 'rescatados primera quincena de noviembre']]
];
const AYUDA_NOTAS = ['La respuesta sale primero en <b>una frase</b>; abajo, la gráfica y la fuente.',
  'Si algo no se entiende o tiene un error de dedo, aparece <b>«¿Quisiste decir?»</b> con opciones para tocar.',
  'A <b>«¿Por qué…?»</b> responde con lo que muestran los datos (cuánto, dónde, cuándo) y lo avisa: no da causas ni pronósticos.',
  'Cada parte de la consulta es una pieza: tócala para cambiarla o usa × para quitarla.'];
const EJ = ['de los rescatados cuántos fueron canalizados', 'NNA de Colombia por O.R.', 'qué nacionalidad de rescatados creció más', 'ingresos noviembre contra diciembre'];
function montar(){
  if ($('cq')) return;
  const m = document.createElement('div'); m.id = 'cq'; m.className = 'cq'; m.setAttribute('role','dialog'); m.setAttribute('aria-modal','true'); m.setAttribute('aria-labelledby','cq-t'); m.hidden = true;
  m.innerHTML = '<div class="cq-caja" id="cq-caja"><div class="cq-cab"><h2 id="cq-t">Pregunta a INAMI</h2><button type="button" class="cq-i" data-cqi aria-expanded="false" aria-controls="cq-ay" title="Cómo preguntar: ejemplos">i</button><button type="button" class="cq-x" data-cqx aria-label="Cerrar">×</button></div>'+
    '<div class="cq-ay" id="cq-ay" hidden>'+AYUDA.map(g => '<div class="cq-ayg"><b>'+esc(g[0])+'</b><small>'+esc(g[1])+'</small><div class="cq-ej">'+g[2].map(e => '<button type="button" data-cqej="'+esc(e)+'">'+esc(e)+'</button>').join('')+'</div></div>').join('')+
      '<ul class="cq-ayn">'+AYUDA_NOTAS.map(n => '<li>'+n+'</li>').join('')+'</ul></div>'+
    '<form class="cq-txt" id="cq-f" autocomplete="off"><input id="cq-q" type="search" placeholder="¿Qué quieres saber? Ej.: NNA de Colombia por O.R." aria-label="Escribe tu pregunta"><button type="submit">Consultar</button><div class="cq-sug" id="cq-sug" hidden></div></form>'+
    '<div id="cq-inicio"><div class="cq-arma"><span>o arma tu consulta:</span><button type="button" class="cq-pz vacia" data-pz="ind">¿Qué quieres ver? ▾</button></div>'+
      '<div class="cq-ej"><span>Prueba:</span>'+EJ.map(e => '<button type="button" data-cqej="'+esc(e)+'">'+esc(e)+'</button>').join('')+'</div></div>'+
    '<div id="cq-res" hidden><div class="cq-frase" id="cq-frase"></div><div id="cq-av"></div>'+
      '<div class="cq-bar"><div class="cq-nav"><button type="button" data-cqdes id="cq-des" title="Regresa al paso anterior">'+ico('des')+'<span>Deshacer</span></button><button type="button" data-cqnue title="Borra la consulta y empieza de nuevo">'+ico('nue')+'<span>Nueva</span></button></div>'+
      '<div class="cq-vis"><div class="cq-pil cq-modo" role="group" aria-label="Presentación"><button type="button" data-cqmodo="f" title="Ficha: una hoja con cifras y gráficas">'+ico('ficha')+'<span>Ficha</span></button><button type="button" data-cqmodo="r" hidden title="Resumen: una tarjeta por indicador, para leer de un vistazo">'+ico('res')+'<span>Resumen</span></button><button type="button" data-cqmodo="b" title="Bullets: viñetas con las cifras, para mandar como mensaje">'+ico('bul')+'<span>Bullets</span></button></div>'+
      '<div class="cq-pil cq-fmtg" role="group" aria-label="Formato"><button type="button" data-cqfmt="h" title="Horizontal (presentación)">'+ico('h')+'<span>Horizontal</span></button><button type="button" data-cqfmt="v" title="Vertical (celular, estado de WhatsApp)">'+ico('v')+'<span>Vertical</span></button></div></div>'+
      '<div class="cq-acc"><button type="button" data-cqacc="pdf" title="Descargar en PDF">'+ico('pdf')+'<span>PDF</span></button><button type="button" data-cqacc="img" title="Descargar como imagen">'+ico('img')+'<span>Imagen</span></button><button type="button" data-cqacc="copiar" title="Copiar el texto de las viñetas">'+ico('cop')+'<span>Copiar</span></button><button type="button" data-cqacc="wa" title="En celular o tableta abre el menú para compartir con la imagen; en computadora abre WhatsApp Web y descarga la imagen">'+ico('wa')+'<span>Compartir</span></button><button type="button" data-cqacc="ir" id="cq-ir" class="ir">'+ico('ir')+'<span>Ver en el tablero</span></button></div></div>'+
      '<span class="cq-nt" id="cq-nt"></span><span class="cq-msg" id="cq-msg"></span><div class="cq-hw" id="cq-hw"></div></div>'+
    '<div class="cq-menu" id="cq-menu" hidden></div></div><div class="cq-render" id="cq-render" aria-hidden="true"></div>';
  document.body.appendChild(m);
  m.addEventListener('click', clic);
  $('cq-f').addEventListener('submit', e => { e.preventDefault(); const t = $('cq-q').value.trim(); $('cq-sug').hidden = true; if (!t) return; consultar(entender(t)); $('cq-q').value = ''; });
  $('cq-q').addEventListener('input', sugerir); $('cq-q').addEventListener('keydown', teclaSug); $('cq-q').addEventListener('blur', () => setTimeout(() => { $('cq-sug').hidden = true; }, 160));
  document.addEventListener('keydown', e => { if (e.key==='Escape' && abierto){ if (!$('cq-menu').hidden) cerrarMenu(); else cerrar(); } });
  new ResizeObserver(() => GR.forEach(c => c.resize())).observe($('cq-hw'));
}
function abrir(){ montar(); $('cq-caja').classList.remove('cmb'); $('cq-t').textContent = 'Pregunta a INAMI'; $('cq').hidden = false; document.body.classList.add('modal'); abierto = true; setTimeout(() => $('cq-q').focus(), 30); }
function cerrar(){ $('cq').hidden = true; document.body.classList.remove('modal'); abierto = false; cerrarMenu();
  // al cerrar se limpia todo: la próxima vez abre en blanco
  limpiar(); }
// Regresa la ventana al inicio (caja vacía) sin cerrarla
function limpiar(){ cerrarMenu(); GR.forEach(c => c.dispose()); GR = []; Q = null; R = null; HIST = []; $('cq-hw').innerHTML = ''; $('cq-av').innerHTML = ''; $('cq-q').value = ''; $('cq-res').hidden = true; $('cq-inicio').hidden = false; $('cq-caja').classList.remove('con'); }
// Deshacer: cada consulta pintada se guarda; regresar quita la actual y pinta la anterior (sin anterior, vuelve al inicio)
let HIST = [], deshaciendo = false;
function deshacer(){ HIST.pop(); const prev = HIST[HIST.length-1]; if (!prev){ limpiar(); $('cq-q').focus(); return; } deshaciendo = true; Q = JSON.parse(prev); pintar(); deshaciendo = false; }
function consultar(q){ const fmt = Q ? Q.fmt : 'h', modo = Q ? Q.modo : 'f'; Q = q; Q.fmt = fmt; Q.modo = modo || 'f'; limitar(Q); pintar(); }
function pintar(){
  R = Q.cambios ? window.IANAMI_CAMBIOS.calcular(Q.cambios) : calcular(Q); if (!deshaciendo){ const k = JSON.stringify(Q); if (HIST[HIST.length-1]!==k) HIST.push(k); if (HIST.length>30) HIST.shift(); } $('cq-inicio').hidden = true; $('cq-res').hidden = false; $('cq-caja').classList.add('con');
  pintarFrase();
  const fix = (Q.fix || []).map(x => 'Entendí «'+x[0]+'» como «'+x[1]+'».'), av = fix.concat(R.avisos);
  $('cq-av').innerHTML = (Q.cambios ? '<details class="cmb-met"><summary>Cómo se lee este análisis</summary><p>'+window.IANAMI_CAMBIOS.METODO+'</p></details>' : '')+(R.resp ? '<p class="cq-resp">'+R.resp+'</p>' : '')+(av.length ? '<div class="cq-avisos">'+av.map(a => '<div>'+esc(a)+'</div>').join('')+'</div>' : '')+
    (Q.sugs && Q.sugs.length ? '<div class="cq-ej cq-quis"><span>¿Quisiste decir?</span>'+Q.sugs.map(e => '<button type="button" data-cqej="'+esc(e)+'">'+esc(e)+'</button>').join('')+'</div>' : '');
  document.querySelectorAll('[data-cqfmt]').forEach(b => b.classList.toggle('on', b.dataset.cqfmt===Q.fmt));
  if (Q.modo==='r' && !Q.cambios) Q.modo = 'f';   // Resumen solo existe en el análisis de lo que cambió
  const bul = Q.modo==='b', mo = Q.modo || 'f', fb = document.querySelector('[data-cqmodo="f"]');
  document.querySelector('[data-cqmodo="r"]').hidden = !Q.cambios; fb.querySelector('span').textContent = Q.cambios ? 'Análisis' : 'Ficha'; fb.title = Q.cambios ? 'Análisis: la tabla con la lectura de cada indicador' : 'Ficha: una hoja con cifras y gráficas';
  document.querySelectorAll('[data-cqmodo]').forEach(b => { b.classList.toggle('on', b.dataset.cqmodo===mo); b.setAttribute('aria-pressed', b.dataset.cqmodo===mo); });
  $('cq-res').classList.toggle('bul', bul); const wa = document.querySelector('[data-cqacc="wa"]'); wa.querySelector('span').textContent = bul ? 'WhatsApp' : 'Compartir';
  wa.title = bul ? 'Abre WhatsApp con el texto de las viñetas, listo para enviar' : 'En celular o tableta abre el menú para compartir con la imagen; en computadora abre WhatsApp Web y descarga la imagen';
  $('cq-ir').querySelector('span').textContent = R.tipo==='cambios' ? 'Volver al tablero' : 'Ver en el tablero'; $('cq-ir').title = 'Abre '+R.ind.proc+' con esta consulta'; $('cq-nt').textContent = notaTablero();
  const hw = $('cq-hw'); hw.className = 'cq-hw'+(Q.fmt==='v' ? ' vert' : ''); GR.forEach(c => c.dispose());
  if (bul){ hw.className = 'cq-hw bul'; hw.innerHTML = hojaBul(R, 'h'); GR = []; $('cq-msg').textContent = ''; clearTimeout(tPrep); PREP = null; botonCompartir(true); return; }
  const h = hoja(R, Q.fmt, hw.clientWidth>0 && hw.clientWidth<600); hw.innerHTML = h.html; GR = dibujar(hw, h.ch, true); $('cq-msg').textContent = ''; prepararImagen();
}
// La consulta como frase de piezas: cada pieza abre un menú con solo lo que existe
const SLOT = ['n','e','p','est','of','doc','tt'];
const TODO = { n:'todas las nacionalidades', e:'todas las O.R.', p:'todos los puntos', est:'todas las estaciones', of:'todas las oficinas', doc:'todos los documentos', tt:'todos los trámites', mod:'toda modalidad', via:'todas las vías', sexo:'ambos sexos', edad:'todas las edades', cond:'toda condición', mot:'todo motivo' };
function pintarFrase(){
  if (Q.cambios){ $('cq-frase').innerHTML = '<span class="cq-cj">Análisis de lo que cambió · '+esc(Q.cambios.ent)+' · '+esc(rangoTxt(Q.cambios.cur[0], Q.cambios.cur[1]))+' contra '+esc(Q.cambios.cmpTxt)+'</span>'; return; }
  if (Q.perfil){ const B0 = BASES[INDK[Q.ind].b], d = Q.perfil.dim, i = (Q.filtros[d] || [])[0];
    const cz = Q.perfil.cz, j = cz ? (Q.filtros[cz.dim] || [])[0] : null;
    $('cq-frase').innerHTML = '<span class="cq-cj">Todo de</span><button type="button" class="cq-pz fil" data-cqquita="'+d+':'+i+'" title="Quitar">'+(d==='e' ? 'O.R. ' : '')+esc(Q.perfil.nom)+' <small>×</small></button>'+(cz ? '<span class="cq-cj">en</span><button type="button" class="cq-pz fil" data-cqquita="'+cz.dim+':'+j+'" title="Quitar">'+esc(cz.nom)+' <small>×</small></button>' : '')+'<span class="cq-cj">en</span><button type="button" class="cq-pz" data-pz="per">'+esc(rangoTxt(Q.d0, Q.d1))+' <small>▾</small></button><button type="button" class="cq-pz mas" data-pz="ind">+ ver un solo indicador</button>'; return; }
  const ind = INDK[Q.ind], B = BASES[ind.b], pz = (k, txt, cl, x) => '<button type="button" class="cq-pz '+(cl || '')+'" data-pz="'+k+'">'+txt+(x ? '' : ' <small>▾</small>')+'</button>';
  let h = pz('ind', esc(cap(ind.nom)), 'ind');
  if (ind.partes && ind.partes.length){ if (Q.partes.length){ h += '<span class="cq-cj">¿'+ind.cu+'</span>'+Q.partes.map(k => '<button type="button" class="cq-pz parte" data-cqquitap="'+k+'" title="Quitar">'+esc(minus(parteDe(ind,k).nom))+' <small>×</small></button>').join('<span class="cq-cj">y</span>')+'<span class="cq-cj">?</span>'+(Q.partes.length<3 ? pz('parte', '+', 'mas', true) : ''); }
    else h += pz('parte', '+ ¿'+ind.cu+'…?', 'mas', true); }
  // cada filtro posible es una casilla visible («de todas las nacionalidades ▾»); los demás van en «+ más filtros»
  const vivos = Object.keys(B.dims).filter(d => (Q.filtros[d] || []).length || (R.base && porDim(R.base, d).length>=2)), prin = vivos.filter(d => SLOT.indexOf(d)>=0).sort((a,b) => SLOT.indexOf(a)-SLOT.indexOf(b)).slice(0,3);
  vivos.filter(d => prin.indexOf(d)<0 && (Q.filtros[d] || []).length).forEach(d => prin.push(d));
  prin.forEach(k => { const f = Q.filtros[k] || []; h += '<span class="cq-cj">'+(CONECTOR[k] || 'con')+'</span>';
    h += f.length ? f.map(i => '<button type="button" class="cq-pz fil" data-cqquita="'+k+':'+i+'" title="Quitar">'+esc(B.dims[k].vals[i])+' <small>×</small></button>').join('')+(f.length<3 ? pz('fil:'+k, '+', 'mas', true) : '')
      : pz('fil:'+k, esc(k==='e' && B.dims.e.nom==='Estado' ? 'todos los estados' : TODO[k] || 'cualquier '+min(B.dims[k].nom)), 'todo'); });
  if (vivos.some(d => prin.indexOf(d)<0)) h += pz('fil', '+ más filtros', 'mas', true);
  const dsc = Q.desg==='t' ? { auto:'tiempo', d:'día', s:'semana', m:'mes' }[Q.gran] : Q.desg ? min(B.dims[Q.desg].nom) : (R.listas[0] ? min(R.listas[0].nom) : 'sin desglose');
  h += '<span class="cq-cj">por</span>'+pz('desg', esc(dsc))+'<span class="cq-cj">·</span>'+(B.foto ? '<span class="cq-cj" title="Es una foto al último corte: no sigue al periodo">al corte del '+esc(fechaTxt(B.inicio))+'</span>' : pz('per', esc(rangoTxt(Q.d0, Q.d1))));
  if (Q.cmpA) h += '<span class="cq-cj">contra</span><button type="button" class="cq-pz fil" data-cqsincmp title="Quitar la comparación">'+esc(rangoTxt(Q.cmpA[0], Q.cmpA[1]))+' <small>×</small></button>';
  if (Object.values(Q.filtros).some(v => v.length>=2)) h += '<button type="button" class="cq-pz'+(Q.cmp ? ' on' : '')+'" data-cqcmp>'+(Q.cmp ? '✓ ' : '')+'lado a lado</button>';
  if (Q.ind==='resc' && Q.partes.some(k => k==='pre' || k==='can')) h += pz('fte', Q.fuente==='cmp' ? 'comparado con el sistema' : 'según el reporte de las O.R.');
  $('cq-frase').innerHTML = h;
}
function meses(B){ const l = []; let f = fecha0(B.inicio); f = new Date(f.getFullYear(), f.getMonth(), 1); const fin = fecha0(finBase(B)); while (f<=fin){ l.push(new Date(f)); f.setMonth(f.getMonth()+1); } return l; }
function abrirMenu(k, btn){
  const m = $('cq-menu'), caja = $('cq-caja'), ind = Q ? INDK[Q.ind] : null, B = ind ? BASES[ind.b] : null, op = (v, t, on, sub) => '<button type="button" data-op="'+esc(v)+'" class="'+(on ? 'on' : '')+'"><span>'+esc(t)+'</span>'+(sub ? '<small>'+esc(sub)+'</small>' : on ? '<small>✓</small>' : '')+'</button>';
  let h = '';
  if (k==='ind') h = IND.map(x => op(x.k, cap(x.nom), Q && Q.ind===x.k, x.proc.split(' · ')[0])).join('');
  else if (k==='parte') h = ind.partes.filter(p => Q.partes.indexOf(p.k)<0).map(p => op(p.k, p.nom)).join('');
  else if (k==='desg') h = op('', 'Automático', !Q.desg)+Object.keys(B.dims).filter(d => !B.capa || B.capa(new Set(Object.keys(Q.filtros).concat([d])))!=null).map(d => op(d, B.dims[d].nom, Q.desg===d)).join('')+(B.foto ? '' : '<div class="cq-sep">En el tiempo</div>'+[['t:s','Por semana'],['t:m','Por mes'],['t:d','Por día']].map(x => op(x[0], x[1], Q.desg==='t' && 't:'+Q.gran===x[0])).join(''));
  else if (k==='per') h = op('todo', 'Todo el periodo', Q.d0===B.inicio && Q.d1===finBase(B), rangoTxt(B.inicio, finBase(B)))+meses(B).map(f => op(iso(f), cap(MES[f.getMonth()])+' '+f.getFullYear(), Q.d0===iso(f))).join('')+
    '<div class="cq-sep">Personalizado</div><div class="cq-fech"><input type="date" id="cq-d0" value="'+Q.d0+'" min="'+B.inicio+'" max="'+finBase(B)+'"><input type="date" id="cq-d1" value="'+Q.d1+'" min="'+B.inicio+'" max="'+finBase(B)+'"><button type="button" data-op="pers">Aplicar</button></div>';
  else if (k==='fte') h = op('or', 'Según el reporte de las O.R.', Q.fuente==='or')+op('cmp', 'Comparado con el sistema', Q.fuente==='cmp', 'DGCVM y SIRENNA');
  else if (k.startsWith('fil')){ const d = k.split(':')[1], ds = d ? [d] : Object.keys(B.dims).filter(x => SLOT.indexOf(x)<0 || !(x in TODO));
    h = (d ? '' : '<div class="cq-sep">Esta base también trae: '+esc(Object.keys(B.dims).filter(x => porDim(R.base, x).length>=2 || (Q.filtros[x] || []).length).map(x => min(B.dims[x].nom)).join(', '))+'</div>')+
      '<input id="cq-fb" type="search" placeholder="Busca '+esc(d ? min(B.dims[d].nom) : ds.map(x => min(B.dims[x].nom)).join(', '))+'…" aria-label="Buscar filtro"><div id="cq-fl"></div>'; m.dataset.dims = ds.join(','); }
  m.innerHTML = h; m.hidden = false; m.dataset.cqk = k; menuDe = btn;
  const a = btn.getBoundingClientRect(), c = caja.getBoundingClientRect(); m.style.top = (a.bottom - c.top + caja.scrollTop + 6)+'px'; m.style.left = Math.max(8, Math.min(a.left - c.left, c.width - 300))+'px';
  if (k.startsWith('fil')){ const inp = $('cq-fb'), ds = m.dataset.dims.split(','); inp.addEventListener('input', () => listaFiltros(inp.value, ds)); listaFiltros('', ds); setTimeout(() => inp.focus(), 0); }
}
function listaFiltros(t, ds){
  const B = BASES[INDK[Q.ind].b], n = norm(t), l = []; ds = ds && ds[0] ? ds : Object.keys(B.dims);
  ds.forEach(d => B.dims[d].vals.forEach((v,i) => { if (!v || (Q.filtros[d] || []).includes(i)) return; const x = norm(v); if (!n || x.indexOf(n)>=0) l.push([d, i, v, x.startsWith(n) ? 0 : 1]); }));
  l.sort((a,b) => a[3]-b[3] || a[2].length-b[2].length);
  $('cq-fl').innerHTML = (n ? l.slice(0,10) : ds.flatMap(d => porDim(R.base, d).filter(([i]) => !(Q.filtros[d] || []).includes(i)).slice(0, ds.length===1 ? 8 : 3).map(([i,v]) => [d, i, B.dims[d].vals[i], v]))).map(x => '<button type="button" data-fil="'+x[0]+':'+x[1]+'"><span>'+esc(x[2])+'</span><small>'+(x[3]!=null && ds.length===1 ? cifra(x[3], INDK[Q.ind].nna) : esc(B.dims[x[0]].nom))+'</small></button>').join('') || '<span class="cq-nada">No existe en esta base</span>';
}
function cerrarMenu(){ const m = $('cq-menu'); if (m) m.hidden = true; menuDe = null; }
function elegir(k, v){
  const ind = INDK[Q.ind], B = BASES[ind.b];
  if (k==='ind'){ Q.perfil = null; const f = Q.filtros, prev = B, B2 = BASES[INDK[v].b]; Q.ind = v; Q.partes = []; Q.fuente = 'or'; Q.filtros = {}; if (prev.foto && !B2.foto){ Q.d0 = B2.inicio; Q.d1 = finBase(B2); }
    Object.keys(f).forEach(d => { if (B2.dims[d] && prev.dims[d]){ const l = f[d].map(i => B2.dims[d].vals.indexOf(prev.dims[d].vals[i])).filter(i => i>=0); if (l.length) Q.filtros[d] = l; } }); if (Q.desg && Q.desg!=='t' && !B2.dims[Q.desg]) Q.desg = ''; }
  else if (k==='parte'){ if (Q.partes.length<3) Q.partes.push(v); }
  else if (k==='desg'){ if (v.startsWith('t:')){ Q.desg = 't'; Q.gran = v.slice(2); } else Q.desg = v; }
  else if (k==='per'){ if (v==='todo'){ Q.d0 = B.inicio; Q.d1 = finBase(B); } else if (v==='pers'){ const a = $('cq-d0').value, b = $('cq-d1').value; if (a && b){ Q.d0 = a<b ? a : b; Q.d1 = a<b ? b : a; } } else { Q.d0 = v; Q.d1 = iso(new Date(fecha0(v).getFullYear(), fecha0(v).getMonth()+1, 0)); } }
  else if (k==='fte') Q.fuente = v;
  if (k==='per' && Q.cmpA){ const n = difDias(Q.d0, Q.d1)+1, a = fecha0(Q.d0); Q.cmpA = Q.d0.slice(8)==='01' && n>=28 ? [iso(new Date(a.getFullYear(), a.getMonth()-1, 1)), iso(new Date(a.getFullYear(), a.getMonth(), 0))] : [sumaDias(Q.d0, -n), sumaDias(Q.d0, -1)]; }
  Q.avisos = []; Q.fix = []; Q.sugs = []; cerrarMenu(); limitar(Q); pintar();
}
// Sugerencias mientras se escribe: completan la última palabra con lo que existe en las bases
let SUG = [], sAct = 0;
function sugerir(){
  const v = $('cq-q').value, i = v.lastIndexOf(' '), w = norm(v.slice(i+1)), box = $('cq-sug');
  if (w.length<2){ box.hidden = true; return; }
  const c = [], ya = new Set(), mete = (txt, tipo) => { const k = norm(txt); if (ya.has(k)) return; ya.add(k); c.push([txt, tipo, k]); };
  IND.forEach(x => mete(x.nom, 'qué ver')); IND.forEach(x => (x.partes || []).forEach(p => mete(minus(p.nom), 'parte de '+x.nom)));
  ['nacionalidad','O.R.','punto','estación','mes','semana'].forEach(d => mete('por '+d, 'desglose'));
  MES.forEach(m => mete(m, 'periodo'));
  Object.values(BASES).forEach(B => Object.keys(B.dims).forEach(d => { if (['n','e','p','est','doc','cond','mod','via'].indexOf(d)>=0) B.dims[d].vals.forEach(x => mete(x, B.dims[d].nom.toLowerCase())); }));
  Object.keys(GENT).forEach(g => mete(GENT[g], 'nacionalidad'));
  // primero lo que coincide con las últimas 2 o 3 palabras («quintana ro» → Quintana Roo), luego con la última
  const pal = norm(v).split(' '); let l = [];
  for (let k=Math.min(3, pal.length); k>=2 && !l.length; k--){ const cola = pal.slice(-k).join(' '); l = c.filter(x => x[2].startsWith(cola) || x[2].indexOf(' '+cola)>=0); }
  if (!l.length) l = c.filter(x => x[2].startsWith(w) || x[2].split(' ').some(p => p.startsWith(w)));
  l = l.sort((a,b) => (a[2].startsWith(w) ? 0 : 1)-(b[2].startsWith(w) ? 0 : 1) || a[0].length-b[0].length).slice(0,7);
  if (!l.length && w.length>=4) l = c.filter(x => x[2].split(' ').some(p => distancia(w, p.slice(0, w.length), 1)<=1)).slice(0,5);
  SUG = l; sAct = 0; if (!l.length){ box.hidden = true; return; }
  box.innerHTML = l.map((x,j) => '<button type="button" data-sug="'+j+'" class="'+(j===0 ? 'act' : '')+'"><span>'+esc(x[0])+'</span><small>'+esc(x[1])+'</small></button>').join(''); box.hidden = false;
}
// La sugerencia reemplaza lo que ya se escribió de ella, aunque sean varias palabras («ingreso quintana ro» + «Quintana Roo» → «ingreso quintana roo»)
function usarSug(j){ const x = SUG[j]; if (!x) return; const inp = $('cq-q'), pal = inp.value.replace(/\s+$/,'').split(/\s+/), sug = norm(x[0]);
  let k = 1; for (let n=Math.min(pal.length, 6); n>=1; n--){ const cola = norm(pal.slice(-n).join(' ')); if (cola && (sug.startsWith(cola) || sug.split(' ').some((w,i,a) => a.slice(i).join(' ').startsWith(cola)))){ k = n; break; } }
  inp.value = pal.slice(0, pal.length-k).concat([x[0].toLowerCase()]).join(' ')+' '; $('cq-sug').hidden = true; inp.focus(); }
function teclaSug(e){ const box = $('cq-sug'); if (box.hidden || !SUG.length) return;
  if (e.key==='ArrowDown' || e.key==='ArrowUp'){ sAct = (sAct+(e.key==='ArrowDown' ? 1 : -1)+SUG.length)%SUG.length; box.querySelectorAll('[data-sug]').forEach((b,j) => b.classList.toggle('act', j===sAct)); e.preventDefault(); }
  else if (e.key==='Tab' || e.key==='Enter'){ const w = norm($('cq-q').value.split(' ').pop()); if (e.key==='Enter' && (w.length<2 || SUG[sAct][2]===w)){ box.hidden = true; return; } e.preventDefault(); usarSug(sAct); }
  else if (e.key==='Escape') box.hidden = true; }
function clic(e){
  const T = s => e.target.closest(s); let b;
  if (e.target.id==='cq' || T('[data-cqx]')){ cerrar(); return; }
  if ((b = T('[data-sug]'))){ usarSug(+b.dataset.sug); return; }
  if ((b = T('#cq-menu [data-op]'))){ elegir($('cq-menu').dataset.cqk, b.dataset.op); return; }
  if ((b = T('#cq-menu [data-fil]'))){ const [d,i] = b.dataset.fil.split(':'); Q.filtros[d] = Q.filtros[d] || []; if (Q.filtros[d].length>=3) Q.filtros[d].shift(); Q.filtros[d].push(+i); Q.avisos = []; Q.fix = []; cerrarMenu(); limitar(Q); pintar(); return; }
  if (T('#cq-menu')) return;
  if ((b = T('[data-pz]'))){ if (b.dataset.pz==='ind' && !Q){ Q = nuevaQ(); Q.fmt = 'h'; } if (menuDe===b){ cerrarMenu(); return; } abrirMenu(b.dataset.pz, b); return; }
  cerrarMenu();
  if ((b = T('[data-cqi]'))){ const a = $('cq-ay'), ab = a.hidden; a.hidden = !ab; b.setAttribute('aria-expanded', ab); b.classList.toggle('on', ab); return; }
  if ((b = T('[data-cqind]'))){ elegir('ind', b.dataset.cqind); return; }
  if ((b = T('[data-cqej]'))){ $('cq-ay').hidden = true; $('cq-caja').querySelector('[data-cqi]').classList.remove('on'); consultar(entender(b.dataset.cqej)); return; }
  if ((b = T('[data-cqquita]'))){ Q.perfil = null; const [k,i] = b.dataset.cqquita.split(':'); Q.filtros[k] = Q.filtros[k].filter(x => x!==+i); if (!Q.filtros[k].length) delete Q.filtros[k]; Q.avisos = []; Q.fix = []; pintar(); return; }
  if ((b = T('[data-cqquitap]'))){ Q.partes = Q.partes.filter(k => k!==b.dataset.cqquitap); Q.avisos = []; Q.fix = []; Q.sugs = []; limitar(Q); pintar(); return; }
  if (T('[data-cqcmp]')){ Q.cmp = !Q.cmp; pintar(); return; }
  if (T('[data-cqsincmp]')){ Q.cmpA = null; Q.dir = ''; Q.avisos = []; limitar(Q); pintar(); return; }
  if ((b = T('[data-cqfmt]'))){ Q.fmt = b.dataset.cqfmt; pintar(); return; }
  if ((b = T('[data-cqmodo]'))){ Q.modo = b.dataset.cqmodo; pintar(); return; }
  if ((b = T('[data-cqacc]'))){ const a = b.dataset.cqacc; if (a==='wa') compartir(); else if (a==='copiar') copiar(); else accion(a); }
  if (T('[data-cqdes]')){ deshacer(); return; }
  if (T('[data-cqnue]')){ limpiar(); $('cq-q').focus(); return; }
}

/* ==== [7] DESCARGAS =============================================== */
const LIBS = ['lib/html2canvas.min.js', 'lib/jspdf.umd.min.js'];   // incluidas en el sitio (versiones 1.4.1 y 2.5.1)
// Carga una librería del sitio; si no está, la toma de la red como respaldo
const RESPALDO = { 'lib/html2canvas.min.js':'https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js', 'lib/jspdf.umd.min.js':'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js' };
const cargar = u => new Promise((ok, mal) => { if (document.querySelector('script[src="'+u+'"]')) return ok(); const s = document.createElement('script'); s.src = u; s.onload = ok;
  s.onerror = () => { s.remove(); if (!RESPALDO[u]) return mal(); const r = document.createElement('script'); r.src = RESPALDO[u]; r.onload = ok; r.onerror = mal; document.head.appendChild(r); }; document.head.appendChild(s); });
const nombreArch = () => { let t = (Q.modo==='b' ? 'bullets ' : Q.modo==='r' ? 'resumen ' : '')+norm(titulo(R)); if (t.length>56) t = t.slice(0, t.lastIndexOf(' ', 56)); return 'IA-NAMI_'+t.replace(/ /g,'_')+'_'+Q.d0.slice(0,7)+'_descargado_'+(() => { const d = new Date(); return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0'); })(); };
// La imagen se dibuja aparte, a tamaño fijo, para que salga igual desde cualquier pantalla
// Una imagen a la vez: la que se prepara para Compartir y la de Imagen/PDF usan el mismo espacio de dibujo
let COLA = Promise.resolve();
function lienzo(){ const x = COLA.then(lienzo0, lienzo0); COLA = x.catch(() => {}); return x; }
async function lienzo0(){
  await Promise.all(LIBS.map(cargar)); const fmt = Q.fmt, w = fmt==='v' ? 720 : 1600, h = fmt==='v' ? 1280 : 900, z = $('cq-render');
  if (Q.modo==='b'){ z.innerHTML = '<div class="cq-hw fijo bul" style="width:760px">'+hojaBul(R, 'h')+'</div>'; const el = z.querySelector('.cq-bul');
    await new Promise(ok => setTimeout(ok, 60)); try { return await window.html2canvas(el, { scale:2, backgroundColor:'#FCFBF7', useCORS:true, onclone:d => window.IANAMI_COLORFIJO && window.IANAMI_COLORFIJO(d) }); } finally { z.innerHTML = ''; } }
  const H = hoja(R, fmt, false); z.innerHTML = '<div class="cq-hw fijo'+(fmt==='v' ? ' vert' : '')+'" style="width:'+w+'px">'+H.html+'</div>';
  const el = z.querySelector('.cq-hoja'); el.style.width = w+'px'; el.style.height = h+'px'; const cs = dibujar(z, H.ch, false);
  await new Promise(ok => setTimeout(ok, 60));
  try { return await window.html2canvas(el, { scale:fmt==='v' ? 2.25 : 1.5, backgroundColor:'#FCFBF7', useCORS:true, onclone:d => window.IANAMI_COLORFIJO && window.IANAMI_COLORFIJO(d) }); } finally { cs.forEach(c => c.dispose()); z.innerHTML = ''; }
}
const msg = t => { const m = $('cq-msg'); if (m) m.textContent = t; };
function bajar(href, nombre){ const a = document.createElement('a'); a.href = href; a.download = nombre; document.body.appendChild(a); a.click(); setTimeout(() => a.remove(), 300); }
// Compartir: el celular (y Windows o tablet) solo deja abrir su menú en el instante del toque. Por eso la imagen se prepara en
// cuanto aparece el resultado y, al tocar, se comparte ya lista. Si el navegador no tiene ese menú: WhatsApp Web + descarga, en el mismo clic.
let PREP = null, tPrep = 0;
const clavePrep = () => JSON.stringify(Q)+'|'+(R && R.tipo);
function prepararImagen(){ clearTimeout(tPrep); PREP = null; botonCompartir(false);
  tPrep = setTimeout(async () => { const k = clavePrep(); try { const c = await lienzo(), blob = await new Promise(ok => c.toBlob(ok, 'image/png'));
      if (k!==clavePrep()) return; PREP = { k:k, blob:blob, file:new File([blob], nombreArch()+'.png', { type:'image/png' }) }; botonCompartir(true); } catch(e){ botonCompartir(true); } }, 450); }
function botonCompartir(listo){ const b = document.querySelector('[data-cqacc="wa"]'); if (!b) return; b.classList.toggle('prep', !listo); b.setAttribute('aria-busy', !listo); }
// Bullets: el texto va directo a WhatsApp (en el celular abre la app; en computadora, WhatsApp Web o la app de escritorio)
// En el análisis de lo que cambió el mensaje lleva el análisis en viñetas; en las demás consultas, el título
const textoComp = () => R.tipo==='cambios' ? textoBullets(R) : titulo(R)+' — te comparto la imagen.';
function compartir(){
  if (Q.modo==='b'){ window.open('https://wa.me/?text='+encodeURIComponent(textoBullets(R)), '_blank', 'noopener'); msg('Se abrió WhatsApp con el texto: elige el chat y envía.'); return; }
  const listo = PREP && PREP.k===clavePrep(), menu = !!(navigator.canShare && navigator.share) && matchMedia('(pointer:coarse)').matches;   // celular y tableta: menú del teléfono
  // computadora sin menú de compartir: WhatsApp Web se abre ya (en el clic) y la imagen se descarga en cuanto está lista
  if (!menu){ window.open('https://wa.me/?text='+encodeURIComponent(textoComp()), '_blank', 'noopener');
    const baja = P => { const u = URL.createObjectURL(P.blob); bajar(u, P.file.name); setTimeout(() => URL.revokeObjectURL(u), 2000); msg('Se abrió WhatsApp Web y se descargó la imagen: adjúntala en el chat.'); };
    if (listo) baja(PREP); else { msg('Se abrió WhatsApp Web; preparando la imagen…'); const k = clavePrep();     // la imagen ya se está preparando: se espera a que esté
      (async () => { for (let i=0; i<80 && !(PREP && PREP.k===k); i++) await new Promise(ok => setTimeout(ok, 200)); if (k!==clavePrep()) return;
        if (PREP && PREP.k===k) baja(PREP); else msg('No se pudo generar la imagen. Usa el botón Imagen.'); })(); }
    return; }
  if (!listo){ msg('Preparando la imagen… toca Compartir en un momento.'); prepararImagen(); return; }
  const f = PREP.file;
  if (navigator.canShare({ files:[f] })){
    navigator.share(R.tipo==='cambios' ? { files:[f], title:titulo(R), text:textoBullets(R) } : { files:[f], title:titulo(R) }).then(() => msg('Listo.'), err => msg(err && err.name==='AbortError' ? '' : 'No se pudo abrir el menú de compartir.')); return; }
  window.open('https://wa.me/?text='+encodeURIComponent(textoComp()), '_blank', 'noopener');
  const u = URL.createObjectURL(PREP.blob); bajar(u, f.name); setTimeout(() => URL.revokeObjectURL(u), 2000);
  msg('Se abrió WhatsApp Web y se descargó la imagen: adjúntala en el chat.'); }
function copiar(){ const t = textoBullets(R), ok = () => msg('Texto copiado: pégalo en el chat o en un documento.');
  const viejo = () => { const a = document.createElement('textarea'); a.value = t; a.setAttribute('readonly', ''); a.style.position = 'fixed'; a.style.opacity = '0'; document.body.appendChild(a); a.select(); try { document.execCommand('copy'); ok(); } catch(e){ msg('No se pudo copiar.'); } a.remove(); };
  if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(t).then(ok, viejo); else viejo(); }
async function accion(k){
  if (k==='ir'){ irTablero(); return; }
  msg('Generando…');
  try {
    const c = await lienzo(), nombre = nombreArch();
    if (k==='pdf'){ const { jsPDF } = window.jspdf, o = c.width>c.height ? 'landscape' : 'portrait', pdf = new jsPDF({ orientation:o, unit:'px', format:[c.width/1.5, c.height/1.5], hotfixes:['px_scaling'] });
      pdf.addImage(c.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 0, c.width/1.5, c.height/1.5); pdf.save(nombre+'.pdf'); msg('PDF descargado.'); return; }
    const blob = await new Promise(ok => c.toBlob(ok, 'image/png')), file = new File([blob], nombre+'.png', { type:'image/png' });
    // Compartir: en el celular abre el menú del teléfono con la imagen; en computadora la descarga y abre WhatsApp Web
    if (k==='wa' && navigator.canShare && navigator.canShare({ files:[file] })){ try { await navigator.share({ files:[file], title:titulo(R) }); msg('Listo.'); return; } catch(err){ if (err && err.name==='AbortError'){ msg(''); return; } } }
    const u = URL.createObjectURL(blob); bajar(u, nombre+'.png'); setTimeout(() => URL.revokeObjectURL(u), 2000);
    if (k==='wa'){ window.open('https://wa.me/?text='+encodeURIComponent(titulo(R)+' — te comparto la imagen (adjúntala desde tus descargas).'), '_blank', 'noopener'); msg('Imagen descargada; adjúntala en el chat de WhatsApp que se abrió.'); return; }
    msg('Imagen descargada.');
  } catch(err){ msg('No se pudo generar el archivo. Revisa tu conexión e inténtalo de nuevo.'); }
}
// Qué filtros de la consulta recibe cada vista del tablero (dimensión: cuántos valores acepta)
const ACEPTA = { control:{ n:3, e:3, p:1, via:1 }, regulacion:{ n:3, e:3, doc:1, of:1 }, proteccion:{ e:3, p:1, mod:1 }, dv:{}, val:{}, pulso:{ n:1 } };
function noPasan(){ const a = ACEPTA[R.ind.ir.vista==='dv' || R.ind.ir.vista==='val' ? R.ind.ir.vista : R.ind.ir.d] || {}, B = R.B, l = [];
  Object.keys(Q.filtros).forEach(d => { const v = Q.filtros[d] || []; if (!v.length) return; const n = a[d] || 0; if (v.length>n) l.push(n ? v.slice(n).map(i => B.dims[d].vals[i]).join(', ')+' (la vista filtra '+(n===1 ? 'un solo valor' : 'hasta '+n)+' de '+min(B.dims[d].nom)+')' : min(B.dims[d].nom)+': '+v.map(i => B.dims[d].vals[i]).join(', ')); });
  return l; }
function notaTablero(){ if (R.tipo==='cambios') return ''; const l = noPasan(), cruce = R.tipo==='fuentes';
  return (cruce ? 'La comparación con el sistema se abrirá completa en Analizar; por ahora te lleva a Rescates. ' : '')+(l.length ? 'En el tablero no se aplica: '+l.join('; ')+'.' : ''); }
function irTablero(){
  if (R.tipo==='cambios'){ cerrar(); return; }
  if (R.tipo==='perfil'){ const pf = R.pf; if (window.IANAMI_PULSO && window.IANAMI_PULSO.verLugar){ cerrar(); window.IANAMI_PULSO.verLugar(pf.dim, pf.nomN || pf.nom); } return; }
  const ind = R.ind, B = R.B, f = Q.filtros, nom = d => (f[d] || []).map(i => B.dims[d].vals[i]);
  if (ind.ir.d==='pulso'){ const P = window.IANAMI_PULSO; if (!P) return; cerrar(); if (ind.ir.capa) P.verCapa(ind.ir.capa); else P.verInd(ind.ir.ind, nom('n')[0]); return; }
  const p = Object.assign({}, ind.ir, { d0:Q.d0, d1:Q.d1, nats:nom('n'), ests:nom('e'), ptos:nom('p') });
  if (Q.ind==='rep'){ if (f.mod && f.mod.length===1) p.mod = f.mod[0]; const em = { ad:'ad', me:'me', ah:'ah', am:'am', ac:'ac', na:'na' }[Q.partes[0]]; if (em) p.em = em; }
  if (Q.ind==='ing'){ const v = { aer:0, ter:1, mar:2 }[Q.partes[0]]; p.via = f.via && f.via.length===1 ? f.via[0] : v!=null ? v : null; }
  if (Q.ind==='tram' && f.doc && f.doc.length===1) p.doc = f.doc[0];
  if (Q.ind==='tram' && f.of && f.of.length===1) p.ofi = f.of[0];
  if (Q.ind==='resc'){ const em = { pre:'opre', can:'ocan', pv:'pv', rei:'rei' }[Q.partes[0]]; if (em) p.em = em; }
  if (window.IANAMI_NAV){ cerrar(); window.IANAMI_NAV.ir(p.d, p); }
}

// Motor de cálculo para Analizar (js/analizar.js): mismas bases, mismas reglas y mismos textos que Pregunta a INAMI
window.IANAMI_MOTOR = { BASES:BASES, IND:IND, INDK:INDK, suma:suma, total:total, porDim:porDim, serie:serie, cubetas:cubetas, medParte:medParte, parteDe:parteDe,
  entender:entender, calcular:calcular, limitar:limitar, nuevaQ:nuevaQ, bullets:bullets, titulo:titulo, sumaDias:sumaDias, difDias:difDias, finBase:finBase, fechaTxt:fechaTxt, rangoTxt:rangoTxt, INI:INI, FIN:FIN, mesa:mesa, flB:flB };
// Análisis de lo que cambió (js/cambios.js): misma ventana y mismos botones, con el contexto que manda el Pulso
function cambios(ctx){ montar(); $('cq').hidden = false; document.body.classList.add('modal'); abierto = true; HIST = []; $('cq-caja').classList.add('cmb'); $('cq-t').textContent = 'Análisis de lo que cambió';
  Q = Object.assign(nuevaQ(), { cambios:ctx, d0:ctx.cur[0], d1:ctx.cur[1], fmt:'h', modo:'f' }); pintar(); }
window.IANAMI_CONSULTA = { abrir:abrir, cerrar:cerrar, cambios:cambios, _prueba:{ entender:entender, calcular:calcular, nuevaQ:nuevaQ, limitar:limitar, titulo:titulo, IND:IND, BASES:BASES, suma:suma, bullets:bullets, textoBullets:textoBullets } };
})();
