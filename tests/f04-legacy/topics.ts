export const markets={IN:'India',US:'United States',GB:'United Kingdom',AU:'Australia',CA:'Canada',SG:'Singapore',JP:'Japan',BR:'Brazil',DE:'Germany',FR:'France'}
export type Market=keyof typeof markets
export function market(value:unknown):Market{
 if(typeof value!=='string'||!Object.hasOwn(markets,value))throw Error('Unsupported market')
 return value as Market
}
export const categories={
 finance:'Finance & investing',business:'Business',tech:'Technology & AI',education:'Education',health:'Health & fitness',
 lifestyle:'Lifestyle',style:'Beauty & fashion',entertainment:'Entertainment',sports:'Sports',travel:'Travel',food:'Food',
 news:'News & current affairs',other:'Other'
}
export type Category=keyof typeof categories
export type Topic={title:string;traffic:number|null;approx:string|null;published:number|null;category:Category;news:{title:string;url:string;source:string}[]}
export type Feed={geo:Market;retrieved:number;items:Topic[]}

const vocabulary:Record<Exclude<Category,'other'>,string>={
 finance:'finance financial investing investment stocks stock nifty sensex bse nse mutualfunds ipo bitcoin dividend banking rupee goldrate शेयर निवेश बाजार నిఫ్టీ బంగారం பங்குச்சந்தை',
 business:'business startup entrepreneurship entrepreneur earnings merger acquisition layoffs commerce marketing कारोबार उद्योग వ్యాపారం வணிகம்',
 tech:'tech technology ai artificialintelligence gadgets coding programming software android iphone smartphone smartphones chatgpt robotics cyber तकनीक टेक मोबाइल సాంకేతిక தொழில்நுட்பம்',
 education:'education learning exams exam syllabus admitcard cbse upsc jee neet ssc university colleges scholarship schools परीक्षा रिजल्ट नतीजे शिक्षा పరీక్ష ఫలితాలు தேர்வு রেজাল্ট',
 health:'health fitness workout yoga nutrition wellness healthcare vaccine cardio बीमारी स्वास्थ्य योग ఆరోగ్యం உடல்நலம்',
 lifestyle:'lifestyle wedding weddings festival relationships home decor horoscope astrology zodiac parenting शादी राशिफल त्योहार పెళ్లి పండుగ திருமணம்',
 style:'beauty fashion skincare makeup cosmetics saree couture outfits haircare फैशन सुंदरता సౌందర్యం அழகு',
 entertainment:'entertainment music movie movies film films filme cinema sitcom netflix streaming concert trailer boxoffice album rapper actress musician comedy series actor celebrity singer song bollywood hollywood tollywood kollywood ott blockbuster drama anime gaming फिल्म सिनेमा रिलीज गाना సినిమా చిత్రం మూవీ படம் திரைப்படம் সিনেমা',
 sports:'sports sport cricket cricketer batting wickets wicket bowler bbl bblt20 bigbash stumps innings overs runout odi odiworldcup cricketing batsman scorecard t20i fixtures footballer playoffs playoff premierleague mlb basketball nhl goals goalkeeper touchdown volleyball athletics rugby hockey bundesliga futbol futebol liga calcio championnat ligue meisterschaft fussball spieltag ipl bcci icc t20 football soccer fifa nba nfl league tournament tennis badminton kabaddi f1 गोल क्रिकेट मैच खेल फुटबॉल క్రికెట్ మ్యాచ్ క్రీడలు கிரிக்கெட் போட்டி ক্রিকেট',
 travel:'travel travelling tourism flights airlines airport destinations hotels vacation railway trains visa यात्रा उड़ान पर्यटन ప్రయాణం சுற்றுலா',
 food:'food cooking recipes recipe cuisine restaurant restaurants chef baking biryani खाना रेसिपी भोजन వంట உணவு খাবার',
 news:'news politics election elections parliament minister government weather earthquake cyclone storm floods war court police electoral senator mayor votes wildfire forecast rainfall breaking समाचार चुनाव मौसम बारिश सरकार వార్తలు వాతావరణం செய்திகள் தேர்தல் আবহাওয়া'
}
const words=(s:string)=>s.normalize('NFKC').toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu)??[]
export const keyOf=(s:string)=>words(s).join(' ')
const index=new Map<string,Category>()
for(const [id,list] of Object.entries(vocabulary))for(const term of words(list))index.set(term,id as Category)
export function classify(title:string,context:string[]=[]):Category{
 const scores=new Map<Category,number>()
 for(const [i,line] of [title,...context].entries()){
  const seen=new Set<Category>()
  for(const word of words(line)){
   const c=index.get(word)
   if(c&&!seen.has(c)){scores.set(c,(scores.get(c)??0)+(i===0?5:1));seen.add(c)}
  }
 }
 const [first,second]=[...scores].sort((a,b)=>b[1]-a[1])
 return first&&first[1]>=2&&first[1]!==second?.[1]?first[0]:'other'
}
