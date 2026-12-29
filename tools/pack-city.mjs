import fs from 'fs'
const d=JSON.parse(fs.readFileSync(process.argv[2],'utf8'))
const zip=(list)=>list.map(n=>{let u=n<0?-2*n-1:2*n,s='';do{const c=u&31;u=Math.floor(u/32);let k=(u?c|32:c)+48;if(k>=92)k++;s+=String.fromCharCode(k)}while(u);return s}).join('')
const lines=[...d.buildings.map(b=>b[2]),...d.roads.map(r=>r[2]),...d.areas.map(a=>a[1]),...d.rail]
const starts=[],steps=[];let px=0,py=0
for(const l of lines){starts.push(l[0]-px,l[1]-py);[px,py]=l;for(let i=2;i<l.length;i++)steps.push(l[i]-l[i-2])}
const t=[[],[],[]];d.trees.forEach((v,i)=>t[i%3].push(i%3===2?v:i<3?v:v-d.trees[i-3]))
const out={origin:d.origin,bearing:d.bearing,buildings:[zip(d.buildings.map(b=>b[0])),d.buildings.map(b=>b[1]).join('')],roads:[d.roads.map(r=>r[0]).join(''),d.roads.map(r=>r[1]).join('')],areas:d.areas.map(a=>a[0]),rail:d.rail.length,sizes:zip(lines.map(l=>l.length/2)),starts:zip(starts),steps:zip(steps),trees:[zip(t[0]),zip(t[1]),t[2].join('')],coast:d.coast,chimneys:d.chimneys,marks:d.marks}
fs.writeFileSync('src/city.json',JSON.stringify(out))
