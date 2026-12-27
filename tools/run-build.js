const fs=require('fs'),{buildSki}=require('./build.js'),b='/home/claude/work/build/';const r=f=>fs.readFileSync(b+f,'utf8');
const s=buildSki(r('ways.txt').trimEnd(),r('elev.txt').trimEnd(),r('poi.txt').trimEnd(),r('ims.txt').trimEnd());fs.writeFileSync(__dirname+'/../data/ski.json',s);
const j=JSON.parse(s);console.log(s.length,'Lifte',j.lifts.length,'Pisten',j.pistes.length,'Punkte',j.pistes.reduce((n,p)=>n+p.g.split(' ').length,0),'Orte',j.pois.reduce((o,p)=>(o[p.k]=(o[p.k]||0)+1,o),{}),'gedreht',j.pistes.filter(p=>p.rev).map(p=>p.ref||p.name||p.id).join(' '),'ohne amtl. Lift',j.lifts.filter(l=>!l.im).map(l=>l.ref||l.name).join(','));
console.log(j.lifts.map(l=>l.ref+' '+l.name+' '+l.min).join('; '));
