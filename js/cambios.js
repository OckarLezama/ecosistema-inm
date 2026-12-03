/* ==================================================================
   IA-NAMI · ANÁLISIS DE LO QUE CAMBIÓ
   Se abre desde el ícono junto a «Lo que cambió» (Pulso). Usa el motor y la ventana de Pregunta a INAMI
   (mismos botones: Ficha/Bullets, Horizontal/Vertical, PDF, Imagen, Copiar, Compartir).
   Por indicador: cambio contra el periodo de «Comparar con» y el mismo cambio en las mismas fechas de hace
   un año (364 días antes, mismo día de la semana). Reglas fijas, sin causas:
   · Sin cambio: menos de 6% o cifras menores a 30.
   · Lo de cada año: hace un año cambió en el mismo sentido y al menos la mitad (igual regla que el Pulso).
   · Cambian de verdad: lo demás.
   Dictamen: normal (de cada año y volumen ±10% del año pasado) · en su media (sin cambio) ·
   dar seguimiento · revisar con el área (sube, y supera el año pasado o lo concentra un solo país o punto) ·
   posible contexto externo (coincide con un evento del catálogo de contexto, con su fuente).
   ================================================================== */
(function(){
'use strict';
const M = window.IANAMI_MOTOR; if (!M) return;
const BASES = M.BASES, INDK = M.INDK, total = M.total, porDim = M.porDim, serie = M.serie, cubetas = M.cubetas, difDias = M.difDias, sumaDias = M.sumaDias, rangoTxt = M.rangoTxt, fechaTxt = M.fechaTxt;
const D = window.IANAMI_DATOS || {};
const esc = s => String(s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const miles = n => Math.round(n).toLocaleString('en-US');
const normz = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().trim();
const MESC = ['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic'];
const dia = s => { const f = new Date(s+'T00:00:00'); return f.getDate()+' '+MESC[f.getMonth()]; };
// Solo Direcciones (y CBP): SIRENNA lo entrega DGCVM
const DIR = { SIRENNA:'DGCVM' }, dirDe = f => DIR[f] || f;
// Indicadores del Pulso → medidas del motor y dimensión con la que se explica el cambio
const CAT = {
  ing:  { nom:'Ingresos',       m:['ing'],        g:'r', dim:'n',    sus:'ingresos' },
  rech: { nom:'Rechazos',       m:['rech'],       g:'r', dim:'n',    sus:'rechazos' },
  tram: { nom:'Trámites',       m:['tram'],       g:'r', dim:'tipo', sus:'trámites', top:'trámite principal' },
  resc: { nom:'Rescatados',     m:['resc'],       g:'i', dim:'n',    sus:'rescatados' },
  pres: { nom:'Presentados',    m:['pres'],       g:'i', dim:'n',    sus:'presentados' },
  can:  { nom:'Canalizados',    m:['nna','adu'],  g:'i', dim:'n',    sus:'canalizados', mC:'nna', pre:'En NNA, ' },
  ret:  { nom:'Retornados',     m:['ret'],        g:'i', dim:'n',    sus:'retornados' },
  recib:{ nom:'Recibidos',      m:['rec'],        g:'u', dim:'n',    sus:'recibidos' },
  rep:  { nom:'Repatriados',    m:['rep'],        g:'u', dim:'p',    sus:'repatriados', top:'punto de repatriación principal' },
  cbp:  { nom:'Encuentros CBP', m:['cbp'],        g:'u', dim:'n',    sus:'encuentros' } };
const COL = { r:'#2F6657', i:'#C4605A', u:'#8F7F2E' };
const TAG = { n:['Comportamiento normal','#E3ECE8','#2F6657'], m:['Se mantiene en su media','#EFECE1','#5C5952'], s:['Dar seguimiento','#F1ECD6','#766820'],
  a:['Revisar con el área','#F6E6E3','#A8443E'], x:['Posible contexto externo','#E4E6F0','#3E4C7A'] };
const GRUPO = { a:['Cambian de verdad','hace un año, en estas fechas, no pasó: se movió al revés o mucho menos'],
  b:['Lo de cada año','hace un año, en estas fechas, cambió en el mismo sentido'], e:['Sin cambio','se movieron menos de 6% o son cifras chicas'] };
const pc = x => x==null ? '—' : Math.abs(x)<0.5 ? '≈ 0%' : (x>0 ? '+' : '−')+(Math.abs(x)<10 ? Math.abs(x).toFixed(1) : Math.round(Math.abs(x)))+'%';
const pcR = x => Math.round(Math.abs(x))+'%';
const pdia = v => v<10 ? v.toFixed(1) : miles(v);
const sinOtras = n => !/^(otras?|otros?|sin dato|no especificad|empleador)/i.test(n);
const decenas = s => { const k = Math.round(s*10); return k>=10 ? 'casi todos' : k===5 ? 'la mitad' : k+' de cada 10'; };

// Filtro del Pulso (nombres) → índices de la base; null si la base no trae esa dimensión
function filtrosDe(B, F){ const o = {};
  for (const d of Object.keys(F || {})){ if (!B.dims[d]) return null; const v = B.dims[d].vals.map(normz), ix = F[d].map(x => v.indexOf(normz(x))).filter(i => i>=0); o[d] = ix.length ? ix : [-1]; }
  return o; }

function medir(x, ctx){
  const c = CAT[x.k]; if (!c) return null;
  const fl = c.m.map(m => filtrosDe(BASES[INDK[m].b], ctx.filtro)); if (fl.some(f => f===null)) return null;
  const T = (a, z) => c.m.reduce((s, m, j) => s + total({ ind:INDK[m], filtros:fl[j], d0:a, d1:z }), 0);
  const S = (a, z) => { const C = cubetas(a, z, 'd'), o = new Array(C.l.length).fill(0); c.m.forEach((m,j) => serie({ ind:INDK[m], filtros:fl[j], d0:a, d1:z }, C).forEach((v,i) => { o[i] += v; })); return o; };
  const dC = difDias(x.cur[0], x.cur[1])+1, dR = difDias(x.ref[0], x.ref[1])+1;
  const cur = T(x.cur[0], x.cur[1]), ref = T(x.ref[0], x.ref[1]);
  const ya = x.ya ? { cur:T(x.ya.cur[0], x.ya.cur[1]), ref:T(x.ya.ref[0], x.ya.ref[1]) } : null;
  const ch = ref>0 ? ((cur/dC)/(ref/dR)-1)*100 : null;
  const y = ya && ya.ref>=30 ? (ya.cur/ya.ref-1)*100 : null;
  const L = ctx.aa ? ch : ya && ya.cur>=30 ? (cur/ya.cur-1)*100 : null;
  const sR = S(x.ref[0], x.ref[1]), sC = S(x.cur[0], x.cur[1]), mR = ref/dR;
  const r = { k:x.k, c:c, x:x, cur:cur, ref:ref, dC:dC, dR:dR, ch:ch, y:y, L:L, sR:sR, sC:sC, mR:mR, col:COL[c.g] };
  // Grupo (misma regla de temporada que el Pulso)
  r.chico = Math.max(cur, ref)<30;
  r.gr = ch==null || r.chico || Math.abs(ch)<6 ? 'e' : !ctx.aa && y!=null && Math.sign(ch)===Math.sign(y) && Math.abs(y)>=Math.abs(ch)/2 ? 'b' : 'a';
  // Días por encima (o por debajo) de lo habitual y el día más alto
  r.arriba = sC.filter(v => ch>0 ? v>mR : v<mR).length;
  const mx = Math.max(...sC); r.pico = mx>=25 && mx>2*mR ? { v:mx, d:sumaDias(x.cur[0], sC.indexOf(mx)) } : null;
  // Composición: quién encabeza, si es el mismo de hace un año y quién concentra el cambio
  const mC = c.mC || c.m[0], jC = c.m.indexOf(mC), indC = INDK[mC], BC = BASES[indC.b];
  let dim = c.dim; if (ctx.filtro && ctx.filtro[dim]) dim = dim!=='e' && BC.dims.e && !ctx.filtro.e ? 'e' : null;
  if (dim && BC.dims[dim]){
    const P = (a, z) => new Map(porDim({ ind:indC, filtros:fl[jC], d0:a, d1:z }, dim).filter(([k]) => sinOtras(BC.dims[dim].vals[k])));
    const pC = P(x.cur[0], x.cur[1]), pR = P(x.ref[0], x.ref[1]), pY = ctx.aa ? pR : x.ya ? P(x.ya.cur[0], x.ya.cur[1]) : null;
    const tC = [...pC.values()].reduce((a,b) => a+b, 0), tY = pY ? [...pY.values()].reduce((a,b) => a+b, 0) : 0;
    const orden = m => [...m.entries()].sort((a,b) => b[1]-a[1]);
    const oC = orden(pC), oY = pY ? orden(pY) : [];
    const keys = new Set([...pC.keys(), ...pR.keys()]), del = [...keys].map(k => [k, (pC.get(k) || 0) - (pR.get(k) || 0)*dC/dR]);
    const dT = del.reduce((s, z) => s+z[1], 0), sg = Math.sign(dT), top = del.filter(z => Math.sign(z[1])===sg).sort((a,b) => Math.abs(b[1])-Math.abs(a[1]))[0];
    r.comp = { dim:dim, v:BC.dims[dim].vals, nna:!!indC.nna, oC:oC, oY:oY, tC:tC, tY:tY, dT:dT, top:top && Math.abs(dT)>=10 ? { k:top[0], d:top[1], s:top[1]/dT } : null };
  }
  return r;
}

// Temporadas (vacaciones SEP, Semana Santa, Acción de Gracias en EE. UU.): solo se mencionan si tocan un periodo y no el otro
function temporada(r){
  const F = window.IANAMI_FECHAS ? window.IANAMI_FECHAS(r.c.g==='u') : [], sol = (a, z, t) => { const i = a>t[0] ? a : t[0], f = z<t[1] ? z : t[1]; return i<=f ? difDias(i, f)+1 : 0; };
  for (const t of F){ const a = sol(r.x.cur[0], r.x.cur[1], t), b = sol(r.x.ref[0], r.x.ref[1], t), lim = Math.min(3, Math.ceil(r.dC/3));
    if (a>=lim && b===0) return { nom:t[2], en:'cur' }; if (b>=lim && a===0) return { nom:t[2], en:'ref' }; }
  return null; }
// Contexto externo: evento del catálogo del país que concentra el cambio, entre el inicio de la comparación y el fin del periodo
function contexto(r){
  const C = window.IANAMI_CONTEXTO, cp = r.comp; if (!C || !cp || !cp.top || cp.dim!=='n') return null;
  const nom = cp.v[cp.top.k], nat = (D.nats || []).find(z => z[0]===nom); if (!nat) return null;
  const ev = (C[String(nat[1])] || []).filter(e => e.f && e.f.length>=7 && (e.f.length===7 ? e.f+'-31' : e.f)>=sumaDias(r.x.ref[0], -30) && e.f<=r.x.cur[1]);
  return ev.length ? Object.assign({ pais:nom }, ev[ev.length-1]) : null; }

// Dictamen y lectura (frases cortas, en orden de importancia; la vertical usa la primera que explique)
function leer(r, ctx){
  const c = r.c, L = r.L, ch = r.ch, sube = ch>0, cp = r.comp, partes = [];
  r.ctx = r.gr==='a' ? contexto(r) : null;
  r.tag = r.gr==='e' ? 'm' : r.gr==='b' ? (L==null || Math.abs(L)<=10 ? 'n' : 's') :
    r.ctx ? 'x' : sube && ((L!=null && L>10) || (cp && cp.top && cp.top.s>=0.5)) ? 'a' : 's';
  r.dir = dirDe(BASES[INDK[c.m[0]].b].fuente);
  const vol = L==null ? '' : Math.abs(L)<=10 ? 'el volumen es similar al del mismo periodo del año pasado' : 'el volumen es '+pcR(L)+(L>0 ? ' mayor' : ' menor')+' al del mismo periodo del año pasado';
  if (r.chico){ partes.push(['Cifras menores a 30 en el periodo: el cambio no se interpreta.', 1]); r.lect = partes; return r; }
  if (r.gr==='e') partes.push([L!=null && Math.abs(L)>=25 ? 'Sin cambio en el periodo, aunque '+vol+'.' : ctx.aa ? 'Sin cambio respecto al mismo periodo del año pasado.' : 'Sin cambio respecto al mismo periodo del año pasado.', 1]);
  else if (r.gr==='b'){ const t = temporada(r);
    partes.push(['El cambio es similar al de hace un año'+(t ? ', propio de '+t.nom.charAt(0).toLowerCase()+t.nom.slice(1) : '')+(L==null ? '' : Math.abs(L)<=10 ? ' y el volumen se mantiene prácticamente igual.' : ', aunque '+vol+'.'), 1]); }
  else {
    if (r.arriba>=0.8*r.dC && r.dC>=7) partes.push(['Se observa '+(sube ? 'un aumento' : 'una disminución')+' en casi todos los días'+(r.pico && sube ? ', con un máximo de '+miles(r.pico.v)+' el '+dia(r.pico.d) : '')+'.', 2]);
    else if (r.pico && sube) partes.push(['Máximo de '+miles(r.pico.v)+' el '+dia(r.pico.d)+'.', 3]);
    if (!ctx.aa && L!=null) partes.push([Math.abs(L)<=10 ? cap(vol)+'.' : (sube && L<0 ? 'Pese al aumento, ' : !sube && L>0 ? 'Pese a la disminución, ' : 'Se registra un volumen ')+(sube && L<0 || !sube && L>0 ? vol : pcR(L)+(L>0 ? ' mayor' : ' menor')+' al del mismo periodo del año pasado')+'.', 1]);
  }
  // Composición
  if (cp && cp.oC.length && cp.oC[0][1]>0){
    const n = k => esc(cp.v[k]), s1 = cp.oC[0][1]/cp.tC, top = c.top || 'primer lugar', pre = c.pre || '';
    const a2 = cp.oC.slice(0,2).map(z => z[0]), y2 = cp.oY.slice(0,2).map(z => z[0]), s2 = cp.oC.slice(0,2).reduce((s,z) => s+z[1], 0)/cp.tC;
    const ant = ctx.aa ? 'en el mismo periodo del año pasado' : 'hace un año', sh = x => x>=0.15 ? ' ('+decenas(x)+')' : '';
    const con = r.gr!=='e' && cp.top && cp.top.s>=0.5 ? (() => { const k = Math.round(cp.top.s*10);
      return k>=10 ? 'concentra todo '+(sube ? 'el aumento' : 'la disminución') : k===5 ? 'concentra la mitad '+(sube ? 'del aumento' : 'de la disminución') : 'concentra '+k+' de cada 10 '+c.sus+(sube ? ' más' : ' menos'); })() : '';
    const p1 = cp.oC[0][0], y1 = cp.oY.length ? cp.oY[0][0] : null, esTop = con && cp.top.k===p1;
    let t = '';
    if (cp.dim==='n' && a2.length===2 && y2.length===2 && !a2.some(k => y2.indexOf(k)>=0) && s2>=0.4)
      t = 'se observa un cambio en la composición: hoy predominan <b>'+n(a2[0])+' y '+n(a2[1])+'</b> ('+decenas(s2)+'); '+ant+', '+n(y2[0])+' y '+n(y2[1])+'.';
    else if (y1!=null && y1!==p1) t = '<b>'+n(p1)+'</b> pasa al primer lugar'+sh(s1)+', que '+ant+' ocupaba '+n(y1)+(esTop ? ', y '+con : '')+'.';
    else if (con && !esTop) t = '<b>'+n(cp.top.k)+'</b> '+con+'.';
    else if (y1!=null){ t = '<b>'+n(p1)+'</b> se mantiene '+(c.top ? 'como '+top : 'en primer lugar')+(esTop ? ' y '+con : sh(s1))+'.';
      if (!con && r.gr==='a' && cp.oC[1] && cp.oY[1] && cp.oC[1][0]!==cp.oY[1][0] && cp.oC[1][1]/cp.tC>=0.08) t += ' <b>'+n(cp.oC[1][0])+'</b> pasa al segundo lugar, que '+ant+' ocupaba '+n(cp.oY[1][0])+'.'; }
    if (t) t = (pre+t).replace(/\.\./g, '.');
    if (t) partes.push([t.charAt(0).toUpperCase()+t.slice(1), 1]);
  }
  if (r.ctx) partes.push(['Coincide con: '+esc(r.ctx.que)+' ('+esc(r.ctx.fuente)+').', 1]);
  r.lect = partes; return r;
}
const cap = s => s ? s[0].toUpperCase()+s.slice(1) : s;

// Cálculo completo → objeto R para la ventana de Pregunta a INAMI (tipo «cambios»)
function calcular(ctx){
  const filas = ctx.inds.map(x => medir(x, ctx)).filter(Boolean).map(r => leer(r, ctx));
  const orden = { a:0, b:1, e:2 }; filas.sort((p, q) => orden[p.gr]-orden[q.gr] || Math.abs(q.ch || 0)-Math.abs(p.ch || 0));
  const A = filas.filter(r => r.gr==='a'), up = A.filter(r => r.ch>0), dn = A.filter(r => r.ch<0);
  const lista = l => l.length===1 ? l[0] : l.slice(0,-1).join(', ')+' y '+l[l.length-1];
  const nomL = r => r.c.nom.toLowerCase().replace(' cbp',' CBP');
  let tit = up.length ? 'Suben '+lista(up.slice(0,3).map(r => nomL(r)+' '+pc(r.ch)))+(dn.length ? '; baja'+(dn.length>1 ? 'n ' : ' ')+lista(dn.slice(0,2).map(r => nomL(r)+' '+pc(r.ch))) : '')
    : dn.length ? 'Bajan '+lista(dn.slice(0,3).map(r => nomL(r)+' '+pc(r.ch))) : 'Sin cambios fuera de lo habitual';
  tit += ' contra '+ctx.cmpTxt;
  let sub = '';
  if (A.length && !ctx.aa){ const sup = up.filter(r => r.L!=null && r.L>10);
    sub = 'En el mismo periodo del año pasado no se observó este comportamiento.'+(up.length ? (sup.length ? ' De esos, '+(sup.length===up.length ? 'todos superan' : (sup.length<=2 ? 'solo ' : '')+lista(sup.map(nomL))+(sup.length===1 ? ' supera' : ' superan'))+' ya lo registrado entonces.' : ' Ninguno supera lo registrado entonces.') : ''); }
  else if (A.length) sub = 'Cambios contra el mismo periodo del año pasado.';
  else sub = filas.some(r => r.gr==='b') ? 'Lo que se movió es lo que suele pasar en estas fechas.' : 'Los indicadores se mantienen en su media.';
  // Eventos del periodo: caravanas y días fuera de lo normal
  const c0 = filas.length ? filas.reduce((m, r) => r.x.cur[0]<m ? r.x.cur[0] : m, filas[0].x.cur[0]) : ctx.cur[0];
  const ev = (D.caravanas || []).filter(c => c.f>=c0 && c.f<=ctx.cur[1]).map(c => ({ f:c.f, t:'Caravana ≈'+miles(c.p), s:String(c.s).split(',')[0]+(c.d ? ' → '+String(c.d).split(',')[0]+' (disuelta)' : ', activa') }));
  filas.forEach(r => { if (r.pico && r.pico.v>=2.5*r.mR) ev.push({ f:r.pico.d, t:'Pico de '+r.c.nom.toLowerCase()+': '+miles(r.pico.v), s:'lo habitual: '+pdia(r.mR)+' al día' }); });
  ev.sort((a,b) => a.f<b.f ? -1 : 1);
  // Notas: bases con menos días, sin año anterior, festivos en la semana, cifras protegidas
  const notas = [], fin = ctx.cur[1];
  const atr = {}; filas.forEach(r => { if (r.x.cur[1]<fin) (atr[r.x.cur[1]] = atr[r.x.cur[1]] || []).push(r.c.nom); });   // una sola nota por fecha
  Object.keys(atr).sort().reverse().forEach(f => notas.push(lista(atr[f])+(atr[f].length>1 ? ' traen' : ' trae')+' datos hasta el '+dia(f)+'; se compara con los mismos días.'));
  if (!ctx.aa && filas.some(r => r.y==null && !r.chico)) notas.push('Sin datos suficientes del mismo periodo del año pasado para '+lista(filas.filter(r => r.y==null && !r.chico).map(r => r.c.nom))+'.');
  (ctx.festivos || []).forEach(f => notas.push(f));
  (ctx.notas || []).forEach(f => notas.push(f));
  const fuentes = [...new Set(filas.map(r => r.dir))];
  return { tipo:'cambios', tit:tit, sub:sub, ctx:ctx, filas:filas, ev:ev, notas:notas, fuentes:fuentes, n:{ a:A.length, b:filas.filter(r => r.gr==='b').length, e:filas.filter(r => r.gr==='e').length },
    ind:{ k:'cambios', nom:'lo que cambió', proc:'Lo que cambió', ir:{ d:'pulso' } }, listas:[], partes:[], avisos:[], resp:'', q:{ filtros:{} } };
}

// ---------- Presentación ----------
const tag = r => { const t = TAG[r.tag]; return '<span class="cmb-tag" style="background:'+t[1]+';color:'+t[2]+'">'+t[0]+(r.tag==='a' ? ' · '+esc(r.dir) : '')+'</span>'; };
function spark(r){ const d = r.sR.concat(r.sC), n = d.length, W = 200, H = 40; if (n<2) return '';
  const mx = Math.max(...d, r.mR)*1.08 || 1, X = i => (i/(n-1)*W).toFixed(1), Y = v => (H-1-(v/mx)*(H-3)).toFixed(1), k = r.sR.length;
  const ptsR = r.sR.map((v,i) => X(i)+','+Y(v)).join(' '), ptsC = r.sC.map((v,i) => X(i+k)+','+Y(v)).join(' '), xs = X(k-0.5), ym = Y(r.mR);
  return '<svg class="cmb-sp" viewBox="0 0 '+W+' '+H+'" preserveAspectRatio="none" aria-hidden="true"><rect width="'+xs+'" height="'+H+'" fill="#EFECE1"/>'+
    '<polyline points="'+ptsR+'" fill="none" stroke="#A39E91" stroke-width="1.3" vector-effect="non-scaling-stroke"/>'+
    '<path d="M'+X(k)+','+H+' L'+ptsC.replace(/ /g,' L')+' L'+W+','+H+'Z" fill="'+r.col+'" opacity=".16"/>'+
    '<polyline points="'+ptsC+'" fill="none" stroke="'+r.col+'" stroke-width="1.7" vector-effect="non-scaling-stroke"/>'+
    '<line x1="0" x2="'+W+'" y1="'+ym+'" y2="'+ym+'" stroke="#2B2926" stroke-dasharray="3 3" opacity=".5" vector-effect="non-scaling-stroke"/></svg>'; }
const meta = R => '<b>'+esc(rangoTxt(R.ctx.cur[0], R.ctx.cur[1]))+'</b>contra '+esc(R.ctx.cmpTxt)+(R.ctx.aa ? '' : '<br>y el mismo periodo del año pasado');
const cabeza = (R, fmt) => '<header class="cq-top"><div><div class="cq-ceja">IA-NAMI · Lo que cambió · '+esc(R.ctx.ent)+'</div><h2 class="cq-tit">'+esc(R.tit)+'</h2></div><div class="cq-meta">'+meta(R)+'</div></header>'+
  '<div class="cmb-lead"><p>'+esc(R.sub)+'</p><div class="cmb-cta"><div class="cmb-bar">'+['a','b','e'].map(g => R.n[g] ? '<i class="g'+g+'" style="flex:'+R.n[g]+'"></i>' : '').join('')+'</div>'+
  '<div class="cmb-lg">'+(R.ctx.aa ? '<span><b>'+R.n.a+'</b> cambian</span><span><b>'+R.n.e+'</b> sin cambio</span>' : '<span><b>'+R.n.a+'</b> cambian de verdad</span><span><b>'+R.n.b+'</b> como cada año</span><span><b>'+R.n.e+'</b> sin cambio</span>')+'</div></div></div>';
const pie = R => { const ahora = new Date();
  return '<footer class="cq-pie cmb-pie"><span>'+(R.notas.length ? '<b>Notas.</b> '+R.notas.map(esc).join(' ') : '')+'</span><span class="fte">Fuentes: <b>'+esc(R.fuentes.join(', '))+'</b> · datos al '+esc(fechaTxt(R.ctx.cur[1]))+
    '<br>Generado '+fechaTxt(isoHoy())+' '+String(ahora.getHours()).padStart(2,'0')+':'+String(ahora.getMinutes()).padStart(2,'0')+'</span></footer>'; };
const isoHoy = () => { const d = new Date(); return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0'); };
const eventos = R => R.ev.length ? '<div class="cmb-ev"><b>En el periodo</b>'+R.ev.slice(0,4).map(e => '<span><b>'+esc(dia(e.f))+'</b> · '+esc(e.t)+' <small>'+esc(e.s)+'</small></span>').join('')+'</div>' : '';
// En la ficha caben dos frases por indicador: primero las de prioridad 1, en el orden en que se escribieron
const dos = l => { const k = l.map((p,i) => [p,i]).sort((a,b) => a[0][1]-b[0][1] || a[1]-b[1]).slice(0,2).sort((a,b) => a[1]-b[1]); return k.map(x => x[0][0]).join(' '); };
function hoja(R, fmt, modo){
  if (modo==='r') return { html:resumen(R, fmt), ch:[] };
  if (fmt==='v') return { html:hojaV(R), ch:[] };
  const cab = R.ctx.aa ? '<span>Cambio contra '+esc(R.ctx.cmpTxt)+'</span>' : '<span>Cambio contra '+esc(R.ctx.cmpTxt)+'</span><span>El mismo cambio hace un año</span>';
  let h = '<div class="cmb-t'+(R.ctx.aa ? ' aa' : '')+'"><div class="cmb-hd"><span>Indicador</span><span>'+(R.ctx.sem ? 'Las dos semanas, día por día' : 'Día por día')+'</span>'+cab+'<span>Lectura</span></div>';
  ['a','b','e'].forEach(g => { const l = R.filas.filter(r => r.gr===g); if (!l.length) return; if (R.ctx.aa && g==='b') return;
    h += '<div class="cmb-g"><b>'+(R.ctx.aa && g==='a' ? 'Cambian' : GRUPO[g][0])+'</b><span>'+(R.ctx.aa ? (g==='a' ? '6% o más contra el mismo periodo del año pasado' : GRUPO.e[1]) : GRUPO[g][1])+'</span></div>';
    l.forEach(r => { h += '<div class="cmb-r g'+g+'"><div class="nm"><i style="background:'+r.col+'"></i>'+esc(r.c.nom)+'</div><div class="sp">'+spark(r)+'</div>'+
      '<div class="pc" style="color:'+(g==='e' || r.ch<0 ? '#5C5952' : r.col)+'">'+pc(r.ch)+'<small>'+(r.x.cur[1]<R.ctx.cur[1] ? 'datos al '+dia(r.x.cur[1]) : pdia(r.ref/r.dR)+' → '+pdia(r.cur/r.dC)+' al día')+'</small></div>'+
      (R.ctx.aa ? '' : '<div class="ya">'+pc(r.y)+'</div>')+'<div class="lt">'+tag(r)+' '+dos(r.lect)+'</div></div>'; }); });
  h += '<div class="cmb-ley"><span><i class="a"></i>periodo de comparación</span><span><i class="b"></i>periodo actual</span><span><i class="c"></i>lo habitual (promedio del periodo de comparación)</span></div></div>';
  return { html:'<article class="cq-hoja fh t-cambios">'+cabeza(R, 'h')+h+eventos(R)+pie(R)+'</article>', ch:[] };
}
function hojaV(R){
  const A = R.filas.filter(r => r.gr==='a'), B = R.filas.filter(r => r.gr==='b'), top = (A.length ? A : B).slice(0,3), resto = A.slice(3);
  const corta = r => { const l = r.lect.slice().sort((p,q) => p[1]-q[1]), c = l.find(p => /composición|lugar|concentra/.test(p[0])) || l[0]; return c ? c[0] : ''; };
  let h = '<div class="cmb-v">'+(A.length ? '<div class="cmb-g"><b>Lo que más cambió</b></div>' : '<div class="cmb-g"><b>Lo que más se movió</b><span>como cada año</span></div>');
  top.forEach(r => { h += '<div class="cmb-b" style="--c:'+r.col+'"><div class="bn">'+esc(r.c.nom)+' '+tag(r)+'</div><div class="st"><div><span class="v" style="color:'+r.col+'">'+pc(r.ch)+'</span><span class="l">contra '+esc(R.ctx.cmpTxt)+'</span></div>'+
    (R.ctx.aa ? '' : '<div><span class="v">'+pc(r.y)+'</span><span class="l">el mismo cambio hace un año</span></div>')+'</div><p>'+corta(r)+'</p></div>'; });
  if (resto.length) h += '<p class="cmb-mas">También '+(resto.every(r => r.ch>0) ? 'suben ' : 'cambian ')+resto.map(r => '<b>'+esc(r.c.nom)+' '+pc(r.ch)+'</b>').join(', ').replace(/, ([^,]*)$/, ' y $1')+'.</p>';
  if (A.length && B.length) h += '<p class="cmb-ca"><b>Como cada año:</b> '+B.map(r => esc(r.c.nom)+' '+pc(r.ch)).join(', ').replace(/, ([^,]*)$/, ' y $1')+'.</p>';
  const car = R.ev.filter(e => /^Caravana/.test(e.t)); if (car.length) h += '<p class="cmb-mas"><b>'+car.length+(car.length>1 ? ' caravanas' : ' caravana')+':</b> '+car.map(e => esc(dia(e.f))+' ('+esc(e.t.replace('Caravana ',''))+(/activa/.test(e.s) ? ', activa' : ', disuelta')+')').join(' y ')+'.</p>';
  return '<article class="cq-hoja fv t-cambios">'+cabeza(R, 'v')+h+'</div>'+pie(R)+'</article>';
}
// Resumen: una tarjeta por indicador (horizontal) o una fila con su lectura breve (vertical)
const GC = { a:'#C4605A', b:'#CFC08A', e:'#A39E91' };
const icono = k => { const e = document.querySelector('.kc[data-k="'+k+'"] .kc-ic'); return e ? e.innerHTML : ''; };
const breve = r => { if (r.chico) return 'Cifras menores a 30: el cambio no se interpreta.';
  const c = r.lect.find(p => /lugar|composición|concentra/.test(p[0])), t = c ? c[0] : ((r.lect.find(p => p[1]===1) || r.lect[0] || [''])[0]), i = t.indexOf('. <b>');
  return i>0 ? t.slice(0, i+1) : t; };
const alDia = r => pdia(r.ref/r.dR)+' → <b>'+pdia(r.cur/r.dC)+'</b> al día';
const colPc = r => r.gr==='e' || r.ch<0 ? '#5C5952' : r.col;
function resumen(R, fmt){
  const aa = R.ctx.aa, F = R.filas, nomG = g => aa && g==='a' ? 'Cambian' : GRUPO[g][0];
  if (fmt!=='v'){ const n = F.length, col = n<=5 ? n : Math.ceil(n/2), doble = n>5 && n%2;   // sin huecos: con número impar, la primera tarjeta ocupa dos filas
    let h = '<div class="rs-g" style="grid-template-columns:repeat('+col+',minmax(0,1fr))">'+F.map((r,i) => '<div class="rs-k'+(i===0 && doble ? ' dbl' : '')+'" style="--gc:'+GC[r.gr]+'"><div class="rs-top"><span class="rs-ic">'+icono(r.k)+'</span><span class="rs-n">'+esc(r.c.nom)+'</span></div>'+
      '<div class="rs-v" style="color:'+colPc(r)+'">'+pc(r.ch)+'</div><div class="rs-s">'+alDia(r)+'</div>'+tag(r)+'<div class="rs-q">'+breve(r)+'</div>'+
      (aa ? '' : '<div class="rs-y"><span>Hace un año</span><b>'+pc(r.y)+'</b></div>')+'</div>').join('')+'</div>';
    h += '<div class="rs-gl">'+['a','b','e'].filter(g => R.n[g]).map(g => '<span><i style="background:'+GC[g]+'"></i>'+nomG(g).toLowerCase()+'</span>').join('')+
      '<span>Cifra grande: cambio contra '+esc(R.ctx.cmpTxt)+(aa ? '' : ' · «Hace un año»: el mismo cambio en las mismas fechas del año pasado')+'</span></div>';
    return '<article class="cq-hoja fh t-cambios t-res">'+cabeza(R, 'h')+h+pie(R)+'</article>'; }
  let h = '<div class="rv'+(aa ? ' aa' : '')+'"><div class="rv-l"><span></span><span>Contra '+esc(R.ctx.cmpTxt)+'</span>'+(aa ? '' : '<span>Hace un año</span>')+'</div>';
  ['a','b','e'].forEach(g => { const l = F.filter(r => r.gr===g); if (!l.length) return; h += '<div class="rv-g">'+nomG(g)+'</div>';
    l.forEach(r => { h += '<div class="rv-r" style="--gc:'+GC[g]+'"><div class="rv-n">'+esc(r.c.nom)+'<small>'+alDia(r)+'</small></div><div class="rv-v" style="color:'+colPc(r)+'">'+pc(r.ch)+'</div>'+
      (aa ? '' : '<div class="rv-y">'+pc(r.y)+'</div>')+'<p class="rv-a">'+tag(r)+' '+breve(r)+'</p></div>'; }); });
  return '<article class="cq-hoja fv t-cambios t-res">'+cabeza(R, 'v')+h+'</div>'+pie(R)+'</article>';
}
function bullets(R){ const b = x => '<b>'+x+'</b>', l = [R.sub];
  R.filas.filter(r => r.gr==='a').forEach(r => l.push(b(esc(r.c.nom)+' '+(r.ch>0 ? '▲ ' : '▼ ')+pc(r.ch).replace(/^[+−]/,''))+' contra '+esc(R.ctx.cmpTxt)+(R.ctx.aa || r.y==null ? '' : '; hace un año, en estas fechas, '+pc(r.y))+'. '+dos(r.lect)));
  const B = R.filas.filter(r => r.gr==='b'); if (B.length) l.push(b('Como cada año:')+' '+B.map(r => esc(r.c.nom)+' '+pc(r.ch)).join(', ')+'.');
  const E = R.filas.filter(r => r.gr==='e'); if (E.length) l.push(b('Sin cambio:')+' '+E.map(r => esc(r.c.nom)).join(', ')+'.');
  const car = R.ev.filter(e => /^Caravana/.test(e.t)); if (car.length) l.push(b(car.length+(car.length>1 ? ' caravanas' : ' caravana'))+': '+car.map(e => esc(dia(e.f))+', '+esc(e.t.replace('Caravana ',''))+' personas, '+esc(e.s)).join('; ')+'.');
  return { tit:R.tit, per:rangoTxt(R.ctx.cur[0], R.ctx.cur[1]), l:l, nota:R.notas.join(' '), fte:R.fuentes.join(', '), fin:R.ctx.cur[1] }; }
const METODO = '<b>Cómo se lee.</b> Cada indicador se compara contra '+'el periodo que eliges en «Comparar con» y, como referencia, contra las mismas fechas de hace un año. '+
  '<b>Cambian de verdad:</b> hace un año, en estas fechas, se movió al revés o mucho menos. <b>Lo de cada año:</b> hace un año cambió en el mismo sentido y al menos la mitad. <b>Sin cambio:</b> menos de 6% o cifras menores a 30. '+
  '<b>Dictamen:</b> comportamiento normal (como cada año y volumen similar al del año pasado) · se mantiene en su media · dar seguimiento · revisar con el área (sube y supera el año pasado, o lo concentra un solo país o punto) · posible contexto externo (coincide con un evento del catálogo de contexto). '+
  'Un país, punto o trámite se nombra solo si encabeza o concentra la mitad o más del cambio. Las temporadas (vacaciones SEP, Semana Santa, Acción de Gracias) solo se mencionan cuando tocan un periodo y no el otro. La plataforma no da causas: dice qué cambió, dónde y con quién revisarlo.';
window.IANAMI_CAMBIOS = { calcular:calcular, hoja:hoja, bullets:bullets, METODO:METODO };
})();
