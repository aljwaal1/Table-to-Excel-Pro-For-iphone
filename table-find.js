'use strict';
const TableFind=(()=>{
 const fold=value=>String(value??'').normalize('NFKC').replace(/[\u0640\u064B-\u065F\u0670]/g,'').replace(/[أإآٱ]/g,'ا').replace(/ى/g,'ي').replace(/[٠-٩۰-۹]/g,d=>String(d.charCodeAt(0)%16)).toLocaleLowerCase();
 function find(rows,query){
  const needle=fold(query).trim(),matches=[];
  if(needle)rows.forEach((row,r)=>row.forEach((cell,c)=>{if(fold(cell).includes(needle))matches.push([r,c])}));
  return matches;
 }
 return {find};
})();
if(typeof module==='object'&&module.exports)module.exports=TableFind;
