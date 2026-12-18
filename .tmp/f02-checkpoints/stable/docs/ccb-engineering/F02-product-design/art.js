// Original landscape and portrait illustrations. No remote assets.
const palettes=[
 ['#f6cde1','#ffc69a','#fff2c1','#d688b4','#ac74bf','#7059ad','#453886','#272355'],
 ['#92d1e0','#fbe1a1','#fff5da','#68b7ac','#36917e','#087471','#164b55','#122d46'],
 ['#ef8f74','#ffc66f','#ffeca8','#e37a52','#bf4539','#8c3a42','#532941','#2b2237'],
 ['#9987eb','#ecd0f8','#fff9ca','#9786dc','#765ace','#5550b3','#34398c','#151b53']
]
let seq=0
function landscape(n=0,wide=false){
 const c=palettes[n%4],u='scene'+seq++,sun=n===3?204:267
 const shape=(fill,d)=>'<path fill="'+fill+'" d="'+d+'"/>'
 const tree=(x,y,h)=>'<g transform="translate('+x+' '+y+') scale('+h/100+')" fill="'+c[7]+'"><path d="M-2 1Q4 -66 -15 -87Q0 -68 3 1"/>'+[-68,-32,0,38,64,97,138].map((a,j)=>'<path transform="translate(-13 -83) rotate('+a+')" d="M0 0Q10 -24 32 -14L22 -14L26 -11L18 -12L20 -8L12 -9L14 -5Z"/>').join('')+'</g>'
 const arch=(x,y,w,h)=>'<path d="M'+x+' '+y+'v-'+h+'q0 -6 '+w/2+' -9q'+w/2+' 3 '+w/2+' 9v'+h+'Z"/>'
 const city='<g fill="'+c[5]+'">'+[12,57,93,132,169,199,298,345].map((x,i)=>'<g transform="translate('+x+' '+(128-i%3*16)+')"><path d="M0 76V0H36V76M-3 0Q-4 -10 18 -21Q40 -10 39 0M18 -21v-9" stroke="'+c[5]+'"/><g fill="'+c[2]+'">'+[3,15,27].map(k=>arch(k,20,6,8)).join('')+'</g></g>').join('')+'</g>'
 return '<svg class="art" aria-hidden="true" viewBox="0 0 400 200" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="'+u+'" x1="0" x2="0" y1="0" y2="1"><stop stop-color="'+c[0]+'"/><stop offset=".62" stop-color="'+c[1]+'"/></linearGradient><filter id="'+u+'g"><feTurbulence type="fractalNoise" baseFrequency=".72" numOctaves="3" stitchTiles="stitch"/></filter></defs><rect width="400" height="200" fill="url(#'+u+')"/><circle cx="'+sun+'" cy="74" r="40" fill="'+c[2]+'"/>'+
 '<g fill="none" stroke="'+c[2]+'" opacity=".7">'+[22,31,42,60,67].map((y,i)=>'<path d="M'+(i*61%272)+' '+y+'h'+(38+i*7)+'"/>').join('')+'</g>'+
 shape(c[3],'M0 65L55 80L94 62L156 95L208 78L267 110L330 66L400 96V200H0Z')+
 shape(c[4],'M0 86Q66 53 149 103T300 93Q342 73 400 63V200H0Z')+
 shape(c[5],'M0 74Q71 87 113 116Q202 98 242 120L400 87V200H0Z')+
 shape(c[1],'M0 122H400V200H0Z')+
 [123,127,130,134,139,145,152,163,175].map((y,i)=>'<path d="M'+(sun-21-i*5+i%3*12)+' '+y+'h'+(27+i*6)+'" stroke="'+c[2]+'" stroke-width="'+(1+i/3)+'"/>').join('')+
 (n===2?city:'')+
 shape(c[6],'M0 98Q52 83 135 127L191 138L0 141ZM400 99L302 125L394 127Z')+
 shape(c[7],'M0 122Q57 131 105 165T215 200H0ZM400 113C342 112 370 154 296 171L242 200H400Z')+
 (n!==2?tree(358,157,114)+tree(384,145,80)+tree(62,154,69):'')+
 (n===2?'':shape(c[7],'M222 151q20 5 38 0l-6 5h-27zM241 150v-25l-14 25Z'))+
 '<g fill="none" stroke="'+c[7]+'" stroke-width="1.4" stroke-linecap="round">'+[[153,48],[186,31],[167,57],[288,42]].map(([x,y])=>'<path d="M'+x+' '+y+'q6 -1 9 4q2 -6 8 -6"/>').join('')+'</g><rect width="100%" height="100%" opacity=".115" filter="url(#'+u+'g)"/></svg>'
}
function face(n=0){
 const [bg,skin,shirt,hair]=[['#f4c298','#b96339','#47299f','#241b32'],['#badccc','#995331','#fecc48','#332737'],['#f4b5b1','#c87d54','#7c2747','#2b2124'],['#bfc5fa','#8f4e37','#21536b','#222331'],['#a2d8e6','#b96a40','#fed866','#271f30']][n%5]
 return '<svg aria-hidden="true" class="face" viewBox="0 0 64 64"><circle cx="32" cy="32" r="32" fill="'+bg+'"/><g fill="'+hair+'">'+(n%2===0?'<path d="M10 55Q19 45 15 29C9 -1 56 0 50 30Q48 42 57 55Z"/><circle cx="23" cy="14" r="9"/>':'<rect x="16" y="9" width="32" height="29" rx="14"/>')+'</g><path d="M5 64Q8 45 32 45T59 64Z" fill="'+shirt+'"/><path fill="'+skin+'" d="M26 38H38V48Q32 56 26 48Z"/><ellipse cx="32" cy="28" rx="13" ry="16" fill="'+skin+'"/><path d="M17 28Q13 9 32 9Q49 9 47 28Q40 26 36 17Q30 26 17 28Z" fill="'+hair+'"/><g fill="#231928"><circle cx="26" cy="29" r="1.4"/><circle cx="38" cy="29" r="1.4"/></g><path d="M28 36Q32 40 36 36" stroke="white" fill="none" stroke-width="1.6" stroke-linecap="round"/></svg>'
}
