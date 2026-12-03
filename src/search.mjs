export function normalize(value){return String(value).normalize('NFKC').toUpperCase().replace(/[\s\u200B-\u200D\uFEFF\-‐‑‒–—−]/g,'');}
export function parseInput(value){return value.split(/[\r\n,;\t]+/).map(s=>s.trim()).filter(Boolean);}
export function cents(value){if(value.trim()==='')return null;if(!/^\d+(?:[.,]\d{1,2})?$/.test(value))throw Error('Некорректная цена: '+value);const [whole,dec='']=value.replace(',','.').split('.');const n=Number(whole)*100+Number(dec.padEnd(2,'0'));if(!Number.isSafeInteger(n))throw Error('Цена вне допустимого диапазона');return n;}
// Only '*' is special. Literal punctuation never becomes a regular expression.
function maskMatcher(mask){
 const parts=mask.split(/\*+/),first=parts.shift(),last=parts.pop()??'';
 return key=>{
  if(!key.startsWith(first)||!key.endsWith(last))return false;
  let offset=first.length;const end=key.length-last.length;
  for(const part of parts){const at=key.indexOf(part,offset);if(at<0||at+part.length>end)return false;offset=at+part.length;}
  return offset<=end;
 };
}
function* searchRows(queries,index){
 let scanned=0;
 for(const [queryIndex,query] of queries.entries()){
  const key=normalize(query),wildcard=key.includes('*');
  if(!wildcard){yield {query,queryIndex,key,record:index.get(key)||null};continue;}
  const matches=maskMatcher(key);let found=false;
  for(const [recordKey,record] of index){
   if(matches(recordKey)){found=true;yield {query,queryIndex,key:recordKey,record,wildcard:true};}
   if(++scanned%4096===0)yield null; // Let the browser paint during large searches.
  }
  if(!found)yield {query,queryIndex,key,record:null,wildcard:true};
 }
}
function appendResult(rows,row){
 if(!row)return;
 if(rows.length>=500000)throw Error('Результат превышает 500 000 строк. Уточните маски или разделите список. Неполная таблица не выводится.');
 rows.push(row);
}
export function lookup(queries,index){const rows=[];for(const row of searchRows(queries,index))appendResult(rows,row);return rows;}
export function lookupAsync(queries,index,isCurrent=()=>true){return (async()=>{
 const rows=[];let batch=0;
 for(const row of searchRows(queries,index)){
  if(!isCurrent())return null;
  appendResult(rows,row);
  if(row===null||++batch%4096===0)await new Promise(resolve=>setTimeout(resolve,0));
 }
 return isCurrent()?rows:null;
})();}
const priceFormat=new Intl.NumberFormat('ru-RU',{minimumFractionDigits:2,maximumFractionDigits:2});
export function priceText(values){if(!values)return 'Номер не найден';return values.map(n=>n===null?'Цена не указана':priceFormat.format(n/100)+' ₽').join(' / ');}
export function csvText(rows){const cell=s=>'"'+String(s).replace(/^[=+@-]/,"'$&").replaceAll('"','""')+'"';return '\uFEFF'+[['Запрошенный номер','Номер в прайсе','ФГР HEP — розничная цена с НДС, руб.','UPE — цена с НДС, руб.','Результат'],...rows.map(r=>[r.query,r.record?.[1]||'',r.record?priceText(r.record[2]):'',r.record?priceText(r.record[3]):'',r.record?'Найден':'Данный номер не найден'])].map(r=>r.map(cell).join(';')).join('\r\n');}
