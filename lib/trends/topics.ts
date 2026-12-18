export const markets={IN:'India',US:'United States',GB:'United Kingdom',AU:'Australia',CA:'Canada',SG:'Singapore',JP:'Japan',BR:'Brazil',DE:'Germany',FR:'France'}
export type Market=keyof typeof markets
export function market(value:unknown):Market{
 if(typeof value!=='string'||!Object.hasOwn(markets,value))throw Error('Unsupported market')
 return value as Market
}
export const categories={
 finance:'Finance & investing',business:'Business',tech:'Technology & AI',education:'Education',health:'Health & fitness',
 lifestyle:'Lifestyle',style:'Beauty & fashion',entertainment:'Entertainment',sports:'Sports',travel:'Travel',food:'Food',
 news:'News & current affairs',other:'Unclassified'
}
export type Category=keyof typeof categories
const vocabulary:Record<Exclude<Category,'other'>,string>={
 finance:'finance financial investing investment stocks stock nifty sensex bse nse mutualfunds ipo bitcoin dividend banking rupee goldrate शेयर निवेश बाजार నిఫ్టీ బంగారం பங்குச்சந்தை',
 business:'business startup entrepreneurship entrepreneur earnings merger acquisition layoffs commerce marketing कारोबार उद्योग వ్యాపారం வணிகம்',
 tech:'tech technology ai artificialintelligence gadgets coding programming software android iphone smartphone smartphones chatgpt robotics cyber तकनीक टेक मोबाइल సాంకేతిక தொழில்நுட்பம்',
 education:'education learning exams exam syllabus admitcard cbse upsc jee neet ssc clat cuet gmat gre gateexam cet admissions university colleges scholarship schools परीक्षा रिजल्ट नतीजे शिक्षा పరీక్ష ఫలితాలు தேர்வு রেজাল্ট',
 health:'health fitness workout yoga nutrition wellness healthcare vaccine cardio बीमारी स्वास्थ्य योग ఆరోగ్యం உடல்நலம்',
 lifestyle:'lifestyle wedding weddings festival relationships home decor horoscope astrology zodiac parenting शादी राशिफल त्योहार పెళ్లి పండుగ திருமணம்',
 style:'beauty fashion skincare makeup cosmetics saree couture outfits haircare फैशन सुंदरता సౌందర్యం அழகு',
 entertainment:'entertainment music movie movies film films filme cinema sitcom netflix streaming concert trailer boxoffice album rapper actress musician comedy series actor celebrity singer song bollywood hollywood tollywood kollywood ott blockbuster drama anime gaming फिल्म सिनेमा रिलीज गाना సినిమా చిత్రం మూవీ படம் திரைப்படம் সিনেমা',
 sports:'sports sport cricket cricketer batting wickets wicket bowler bbl bblt20 bigbash stumps innings overs runout odi odiworldcup cricketing batsman scorecard t20i fixtures footballer playoffs playoff premierleague mlb basketball nhl goals goalkeeper touchdown volleyball athletics rugby hockey bundesliga futbol futebol liga calcio championnat ligue meisterschaft fussball spieltag ipl bcci icc t20 football soccer fifa nba nfl league tournament tennis badminton kabaddi f1 गोल क्रिकेट मैच खेल फुटबॉल క్రికెట్ మ్యాచ్ క్రీడలు கிரிக்கெட் போட்டி ক্রিকেট',
 travel:'travel travelling tourism flights airlines airport destinations hotels vacation railway trains visa यात्रा उड़ान पर्यटन ప్రయాణం சுற்றுலா',
 food:'food cooking recipes recipe cuisine restaurant restaurants chef baking biryani खाना रेसिपी भोजन వంట உணவு খাবার',
 news:'news politics election elections parliament minister government weather earthquake cyclone storm floods war court police electoral senator mayor votes wildfire forecast rainfall breaking समाचार चुनाव मौसम बारिश सरकार వార్తలు వాతావరణం செய்திகள் தேர்தல் আবহাওয়া'
}

export const rule='f04.1'
export const locale:Record<Market,string>={IN:'en-IN',US:'en-US',GB:'en-GB',AU:'en-AU',CA:'en-CA',SG:'en-SG',JP:'ja-JP',BR:'pt-BR',DE:'de-DE',FR:'fr-FR'}
export const keyOf=(s:string)=>s.normalize('NFKC').toLowerCase().replace(/\p{White_Space}+/gu,' ').trim()
const ignored=new Set('a an the to it and or of by for on in is today new live latest update updates vs versus news india की के का और आज है और में'.split(' '))
const ambiguous=new Set('ai apple meta home court league visa series film bank budget stock fashion model match minister market goals war tour cricket'.split(' '))
const aliases:Partial<Record<Category,string[]>>={
 tech:['artificial intelligence','machine learning','generative ai','ai tools','ai model','apple iphone','कृत्रिम बुद्धिमत्ता','కృత్రిమ మేధస్సు','テクノロジー'],
 finance:['stock market','share market','mutual funds','personal finance','union budget','bank rates','शेयर बाजार','నిధుల మార్కెట్','mercado financeiro'],
 business:['small business','start up','business news','digital marketing','व्यापार जगत'],
 education:['exam results','entrance test','college admissions','answer key','board exam','university results','board results','admit card','परीक्षा परिणाम','పరీక్ష ఫలితాలు','தேர்வு முடிவுகள்'],
 sports:['cricket match','cricket world cup','cricket team','cricket score','premier league','test match','विश्व कप','क्रिकेट मैच','క్రికెట్ మ్యాచ్','サッカー'],
 entertainment:['film festival','film review','web series','movie review','box office','సినిమా సమీక్ష'],
 health:['mental health','work out','योग अभ्यास'],travel:['travel visa','world tour','tourism news'],
 style:['fashion week','fashion show','skin care','beauty tips'],lifestyle:['home decor','home design'],
 food:['street food','food recipe','apple pie','खाना बनाना'],news:['supreme court','high court','general election','prime minister']
}
const labels:Record<string,Category>={ai:'tech',fashion:'style',film:'entertainment',sports:'sports',cricket:'sports',news:'news','current affairs':'news','finance and investing':'finance','beauty and fashion':'style','technology and ai':'tech','health and fitness':'health',entrepreneurship:'business'}
// Verified Node 24 builds on Windows and Linux. Keep the tokenizer allowlist explicit.
const cache=new Map<Market,Intl.Segmenter>()
export function words(s:string,geo:Market){
 let seg=cache.get(geo)
 if(!seg){
  if(typeof process!=='undefined'&&process.versions?.node&&!['77.1','78.3'].includes(process.versions.icu??''))throw Error('F04 tokenizer version')
  seg=new Intl.Segmenter(locale[geo],{granularity:'word'});cache.set(geo,seg)
 }
 return Array.from(seg.segment(keyOf(s))).filter(w=>w.isWordLike).map(w=>w.segment)
}
const dictionaries=new Map<Market,Map<string,{category:Category;tokens:string[]}[]>>()
export function classify(title:string,geo:Market):Category{
 let dictionary=dictionaries.get(geo)
 if(!dictionary){
  dictionary=new Map()
  for(const [id,list] of Object.entries(vocabulary)){
   const category=id as Category
   for(const phrase of [...list.split(' '),...aliases[category]??[]]){
    const tokens=words(phrase,geo)
    if(!tokens.length||tokens.length===1&&(ignored.has(tokens[0])||ambiguous.has(tokens[0])))continue
    const values=dictionary.get(tokens[0])??[]
    values.push({category,tokens});dictionary.set(tokens[0],values)
   }
  }
  dictionaries.set(geo,dictionary)
 }
 const parts=words(title,geo)
 const hits=new Map<Category,{start:number;size:number;text:string}[]>()
 for(let start=0;start<parts.length;start++){
  for(const {category,tokens} of dictionary.get(parts[start])??[]){
   if(!tokens.every((v,i)=>v===parts[start+i]))continue
   const matches=hits.get(category)??[]
   matches.push({start,size:tokens.length,text:tokens.join(' ')});hits.set(category,matches)
  }
 }
 const scores=[...hits].map(([id,values])=>{
  const occupied=new Set<number>(),distinct=new Set<string>()
  values.sort((a,b)=>b.size-a.size||a.start-b.start)
  for(const v of values){
   const span=Array.from({length:v.size},(_,i)=>v.start+i)
   if(!distinct.has(v.text)&&!span.some(i=>occupied.has(i))){
    distinct.add(v.text);span.forEach(i=>occupied.add(i))
   }
  }
  return {id,longest:values[0].size,count:distinct.size}
 }).sort((a,b)=>b.longest-a.longest||b.count-a.count)
 const [a,b]=scores
 return !a||b&&a.longest===b.longest&&a.count===b.count?'other':a.id
}
export function labelCategory(s:string,geo:Market){
 const key=keyOf(s)
 if(Object.hasOwn(categories,key))return key as Category
 if(Object.hasOwn(labels,key))return labels[key]
 return classify(s,geo)
}
export function phraseTokens(s:string,geo:Market){
 const tokens=words(s,geo)
 return tokens.some(t=>!ignored.has(t))?tokens:[]
}
