// Keep dictionary indexing and browser lookup consistent.
const suffix=/(?:으로부터|에게서|에서|에게|으로|이나|나|처럼|보다|하고|이라도|까지|부터|거나|하는|하다|한|을|를|이|가|의|은|는|와|과|에|도|로|만)$/u;
export function topicTerms(text,has){
 const result=new Set();
 for(const word of text?.match(/[가-힣]+/gu)||[]){
  const stem=word.replace(suffix,'');
  if(has(stem))result.add(stem);
  else if(has(word))result.add(word);
 }
 return result;
}
