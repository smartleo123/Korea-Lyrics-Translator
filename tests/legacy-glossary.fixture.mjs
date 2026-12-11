export const CONTEXT_HANJA={
 "사고":[{hanja:"事故",cues:["교통","차","충돌","사망","발생","피해","사건"]},{hanja:"思考",cues:["생각","깊은","사유","방식","철학","논리"]}],
 "이상":[{hanja:"異常",cues:["현상","증상","기계","고장","없다","징후"]},{hanja:"理想",cues:["꿈","현실","미래","추구","연인"]}],
 "유혹":[{hanja:"誘惑",cues:["빠져","매혹","끌려","거부","달콤"]}],
 "연기":[{hanja:"演技",cues:["배우","연극","무대","영화","연기력"]},{hanja:"延期",cues:["일정","취소","날짜","미루"]},{hanja:"煙氣",cues:["불","담배","피어","연기처럼"]}],
 "전기":[{hanja:"電氣",cues:["전력","불빛","전원","충전"]},{hanja:"傳記",cues:["인물","일생","자서"]}],
 "주인공":[{hanja:"主人公",cues:["이야기","영화","드라마","소설"]}]
};
export function inferHanjaInContext(word,choices,context){
 const rules=CONTEXT_HANJA[word];
 if(!rules||!Array.isArray(choices)||choices.length<2)return null;
 const hits=rules.map(rule=>({
  ...rule,score:choices.includes(rule.hanja)?rule.cues.filter(cue=>String(context).includes(cue)).length:0
 })).filter(rule=>rule.score>0).sort((a,b)=>b.score-a.score);
 // If multiple interpretations have equally strong evidence, abstain.
 if(!hits.length||(hits[1]&&hits[0].score===hits[1].score))return null;
 return {type:"hanja",gloss:hits[0].hanja,source:"context-rule",alternatives:choices};
}


// Context-free meanings for frequent *surface forms* in contemporary lyrics.
// These are meanings only; they never prove a Sino-Korean etymology.
export const LYRIC_SURFACE_GLOSSARY={
 "꾸준한":"持續不懈的","꾸준히":"持續地","꾸준하다":"堅持不懈",
 "비싼":"昂貴的","비싸":"很貴","비싸다":"昂貴",
 "보석함":"珠寶盒","보석":"寶石","솔직함":"坦率","솔직한":"坦率的","솔직해":"坦白",
 "가두지":"關起來／困住","가두다":"關住","가둬":"關起來",
 "볼까":"要看看嗎","훔쳐봐":"偷看一眼","훔쳐":"偷取","훔쳐보다":"偷看",
 "헤매":"徘徊／迷失","헤매다":"徘徊／迷失","헤맬":"會迷失",
 "옆":"旁邊","동네":"街區／社區","또":"又／再","마치":"彷彿",
 "너는":"你（主題）","나는":"我（主題）","난":"我（口語主題）","넌":"你（口語主題）",
 "나인데":"是我啊","나야":"是我","난데":"是我","네가":"你（主格）",
 "원해":"想要","원해요":"想要","좋아요":"喜歡／好","좋아":"喜歡／好",
 "싫어요":"討厭","싫어":"討厭","보고":"看著","봐":"看看",
 "가두지 마":"不要關住","솔직히":"坦白說",
 "잊지":"不要忘記／不忘","말아":"不要","말고":"不要……而……",
 "보다":"看／比","볼":"要看的","아무리":"無論多麼",
 "너인데":"是你啊","거길":"那裡（受詞）",
 "번잡한":"繁雜的","변잡한":"繁雜的","꾸준해":"一直堅持",
 "같이":"一起／像","주변":"周圍","밖":"外面","속":"裡面",
 "아이돌":"偶像","팬":"粉絲","팬덤":"粉絲圈",
 "좋아해":"喜歡","가져":"拿走／擁有",
 "그런데":"可是","아직도":"仍然","다시는":"再也不",
 "그렇게":"那樣","이렇게":"這樣","거기":"那裡",
 "날":"我（受詞）／日子","널":"你（受詞）",
 "내":"我的","네":"你的／是（依語境）",
 "못해":"做不到","못하겠어":"做不到","있어":"有","없어":"沒有"
};
