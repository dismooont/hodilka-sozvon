/* Разбор файла с вопросами зачёта: PDF, TXT или JSON -> {title, main:[{t,q,a,c}], blitz:[{q,a}]}
   Формат текста: «1. Вопрос», «Ответ. ...», «Зачтено, если: ...». Раздел «Короткие вопросы» идёт на бонусы и штрафы. */
(function(root){
const MONTHS=[["январ","Январь"],["феврал","Февраль"],["март","Март"],["апрел","Апрель"],["май","Май"],["мая","Май"],["июн","Июнь"],["июл","Июль"],["август","Август"],["сентябр","Сентябрь"],["октябр","Октябрь"],["ноябр","Ноябрь"],["декабр","Декабрь"]];
const clean=s=>String(s==null?"":s).replace(/[\u0000-\u0009\u000b-\u001f\u00ad\u200b-\u200d\ufeff]/g,"").replace(/[ \u00a0]+/g," ").replace(/ *\n */g,"\n").trim();
const norm=s=>String(s||"").toLowerCase().replace(/ё/g,"е").replace(/[^a-zа-я0-9]/g,"");

/* код в обратные кавычки: вызовы, индексы, сравнения, строки в апострофах, латинские имена */
const CALL=String.raw`[A-Za-zА-ЯЁ_$][\wА-ЯЁ.$]*\((?:[^()«»\n]|\((?:[^()«»\n]|\([^()«»\n]*\))*\))*\)`,
  INDEX=String.raw`[A-Za-z_]\w*\[(?:[^\[\]\n]|\[[^\[\]\n]*\])*\]`,STR=String.raw`'[^'\n]{1,30}'`,GROUP=String.raw`\((?:[^()«»\nа-яё]|\([^()\n]*\))+\)`,
  IDENT=String.raw`[A-Za-z_$][\w$]*(?:\.\w+)*(?::[A-Za-z$]+\d+)?`,NUM=String.raw`-?\d+(?:\.\d+)?`,
  ATOM=`(?:(?:for|not|if|while|def|return) )?(?:${CALL}|${INDEX}|${STR}|${GROUP}|${IDENT}|${NUM})`,
  OP=String.raw`(?:\s*(?:==|!=|<=|>=|\*\*|//|[%+*/<>=&])\s*|\s-\s| (?:and|or|in|not in|if|else|for) )`,
  EXPR=new RegExp(`(?<![\\wА-Яа-яЁё\`])(?:=?${ATOM}(?:${OP}${ATOM})*|\\\\n)`,"g");
function autocode(s){
  if(s.includes("`"))return s;
  return s.replace(EXPR,m=>{
    if(/^[A-Za-z]$/.test(m)||/^[\d\s.+=/<>*-]+$/.test(m)&&!/\*\*|==|\/\//.test(m)||/^\([^a-z]*\)$/.test(m))return m;
    if(/^[A-Z][A-Za-z]*$/.test(m)&&!/Error$/.test(m))return m;
    return "`"+m+"`";
  });
}

function detectTitle(text,fallback){
  const head=text.slice(0,700),low=head.toLowerCase();let best=null;
  for(const [k,v] of MONTHS){const i=low.search(new RegExp("(^|[^а-яё])"+k));if(i>=0&&(!best||i<best[0]))best=[i,v];}
  const k=head.match(/(\d{1,2})\s*класс/i);
  if(best)return best[1]+(k?` · ${k[1]} класс`:"");
  return clean(fallback||"Новый набор").replace(/\.[a-z]{2,5}$/i,"").replace(/_+/g," ").slice(0,60);
}

/* строки: [{text, cells:[{x,s}]|null, big}] */
function parseLines(lines,name){
  const all=lines.map(l=>l.text).join("\n"),hasCrit=/зачтено,?\s+если\s*:/i.test(all);
  const main=[],blitz=[];let cur=null,st="",into=main,topic="",tbl=[];
  const flush=()=>{
    if(!tbl.length)return;const xs=[];
    for(const r of tbl)for(const c of r)if(!xs.some(x=>Math.abs(x-c.x)<16))xs.push(c.x);
    xs.sort((a,b)=>a-b);
    const rows=tbl.map(r=>"| "+xs.map(x=>r.filter(c=>Math.abs(x-c.x)<16).map(c=>c.s).join(" ")).join(" | ")+" |");
    if(cur&&st==="a")cur.a+=(cur.a?"\n":"")+rows.join("\n")+"\n";tbl=[];
  };
  const add=(k,s)=>{cur[k]+=(cur[k]&&!cur[k].endsWith("\n")?" ":"")+s;};
  for(const l of lines){
    let s=clean(l.text);if(!s)continue;
    if(l.cells&&cur&&st==="a"){tbl.push(l.cells.map(c=>({x:c.x,s:clean(c.s)})));continue;}
    flush();
    if(/^(короткие вопросы|блиц)/i.test(s)&&s.length<60){into=blitz;cur=null;st="";continue;}
    const m=s.match(/^(\d{1,3})[.)]\s+(.+)/);
    if(m&&+m[1]===into.length+1&&!(st==="a"&&hasCrit&&into===main)){cur={t:topic,q:m[2],a:"",c:""};into.push(cur);st="q";continue;}
    if(l.big){if(main.length&&into===main){topic=s.slice(0,60);cur=null;st="";}continue;}
    if(!cur)continue;
    let r;
    if((r=s.match(/^ответ\s*[.:]\s*(.*)/i))&&st==="q"){st="a";cur.a=r[1];}
    else if((r=s.match(/^зачтено,?\s+если\s*:\s*(.*)/i))){st="c";cur.c=r[1];}
    else if(/^\|.*\|$/.test(s)&&st==="a")cur.a+=(cur.a&&!cur.a.endsWith("\n")?"\n":"")+s+"\n";
    else add(st||"q",s);
  }
  flush();
  const fin=x=>autocode(clean(x));
  for(const q of main){
    q.q=clean(q.q);const p=q.q.match(/^(\d{1,2}(?:[–-]\d{1,2})?\s+номер[^:?]{0,30}|[A-Z][A-Za-z]{2,20}):\s*(.+)/);
    if(p){q.t=p[1];q.q=p[2][0].toUpperCase()+p[2].slice(1);}
    q.q=fin(q.q);q.a=fin(q.a);q.c=fin(q.c);
  }
  return {title:detectTitle(all,name),main,blitz:blitz.map(b=>({q:fin(b.q),a:fin(b.a)}))};
}

function pageLines(items,height){
  const its=items.filter(i=>i.str&&i.str.trim()&&i.height>0).map(i=>({s:i.str,x:i.transform[4],y:i.transform[5],w:i.width,h:i.height}));
  const rows=[];its.sort((a,b)=>b.y-a.y||a.x-b.x);
  for(const i of its){const r=rows.find(r=>Math.abs(r.y-i.y)<=Math.max(3,i.h*.16));if(r)r.it.push(i);else rows.push({y:i.y,it:[i]});}
  const sizes={};its.forEach(i=>{const k=Math.round(i.h);sizes[k]=(sizes[k]||0)+i.s.length;});
  const body=+(Object.entries(sizes).sort((a,b)=>b[1]-a[1])[0]||[12])[0];
  const out=[];
  for(const r of rows){
    r.it.sort((a,b)=>a.x-b.x);const cells=[];let end=null;
    for(const i of r.it){
      const gap=end===null?0:i.x-end;
      if(end===null||gap>body*.95)cells.push({x:i.x,s:i.s});
      else{const c=cells[cells.length-1];c.s+=(gap>body*.13&&!/\s$/.test(c.s)&&!/^\s/.test(i.s)?" ":"")+i.s;}
      end=i.x+i.w;
    }
    const text=cells.map(c=>c.s).join(" "),h=Math.max(...r.it.map(i=>i.h));
    if(/^\s*\d{1,3}\s*$/.test(text)&&r.y<height*.08)continue;
    out.push({text,cells:cells.length>1?cells:null,big:h>=body*1.4});
  }
  return out;
}

async function parsePDF(data,pdfjs,name){
  const doc=await pdfjs.getDocument({data,verbosity:0}).promise,lines=[];
  for(let n=1;n<=doc.numPages;n++){const p=await doc.getPage(n),t=await p.getTextContent();lines.push(...pageLines(t.items,p.getViewport({scale:1}).height));}
  return parseLines(lines,name);
}
const parseText=(txt,name)=>parseLines(txt.split(/\r?\n/).map(t=>({text:t,cells:null,big:false})),name);

function fromJSON(d,name){
  if(!d||!Array.isArray(d.main))throw new Error("bad");
  const S=x=>clean(x).slice(0,6000);
  const main=d.main.map(m=>Array.isArray(m)?{t:S(m[0]),q:S(m[1]),a:S(m[2]),c:S(m[3])}:{t:S(m.t),q:S(m.q),a:S(m.a),c:S(m.c)}).filter(m=>m.q);
  const blitz=(Array.isArray(d.blitz)?d.blitz:[]).map(b=>Array.isArray(b)?{q:S(b[0]),a:S(b[1])}:{q:S(b.q),a:S(b.a)}).filter(b=>b.q);
  return {title:clean(d.title||name||"Набор").slice(0,60),main,blitz};
}
/* файл «ученикам» и файл «кураторам» одного зачёта -> один набор */
function similar(a,b){
  if(!a.main.length||!b.main.length)return 0;const B=new Set(b.main.map(m=>norm(m.q)));
  return a.main.filter(m=>B.has(norm(m.q))).length/Math.max(a.main.length,b.main.length);
}
function merge(old,add){
  const by=new Map(add.main.map(m=>[norm(m.q),m]));
  const main=old.main.map(m=>{const n=by.get(norm(m.q));return n?{t:m.t||n.t,q:m.q,a:n.a||m.a||"",c:n.c||m.c||""}:m;});
  const have=new Set(old.main.map(m=>norm(m.q)));for(const n of add.main)if(!have.has(norm(n.q)))main.push(n);
  return {...old,main,blitz:add.blitz.length?add.blitz:old.blitz};
}
root.QParse={parsePDF,parseText,fromJSON,similar,merge,norm,clean};
})(typeof globalThis!=="undefined"?globalThis:window);
