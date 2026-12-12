// Do not advertise unverified word-only machine translations as certain glosses.
// Question-mark-prefixed outputs indicate that a provider could not resolve the meaning.
export function readableGloss(value){
 const text=String(value||"").trim().replace(/^≈/,"").trim();
 if(/^[?？]/u.test(text)||/(?:無對應詞彙|无对应词汇|沒有對應|没有对应|未找到翻譯|無法翻譯)/u.test(text))return "";
 return text;
}
export function displayAnnotation(part){
 if(part.idiom?.show&&part.source!=='custom')return part.idiom.gloss;
 if(part.semantic?.gloss&&part.source!=='custom')return part.semantic.gloss;
 const origin=part.unverifiedGloss?"":readableGloss(part.gloss);
 const meaning=readableGloss(part.contextGloss);
 return meaning&&meaning!==origin?[origin,meaning].filter(Boolean).join(" · "):origin;
}
