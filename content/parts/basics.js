/*@part basics*/
/* "Chinese from zero" (Learn tab, docs/features/basics.md): short first lessons for a learner who knows no Chinese.
   {t:"Title", e:"Literal explanation of the sounds.", s:[[word, pinyin, meaning], ...4], g:{t:"Pattern", e:"Literal explanation.", l:[sentence strings]}, w:[[word, pinyin, meaning], ...2 or 3]}
   Append only: the position of a lesson is the key of its progress. */
const BASICS={
ja:[],
zh:[
 {t:"The 4 tones",e:"A tone is the movement of the voice on one syllable. A different tone can make a different word. Chinese has 4 main tones. The mark above the vowel shows the tone.",
  s:[["七","qī","seven"],["十","shí","ten"],["水","shuǐ","water"],["四","sì","four"]],
  g:{t:"要 + thing",e:"要 means “want”. Say 要, then the thing you want. In a shop you do not need a word for “I”. 要 never changes its form.",l:["要|yào|want / 冰|bīng|ice-cold / 水|shuǐ|water / 。 = Cold water, please.","要|yào|want / 这个|zhège|this one / 。 = This one, please."]},
  w:[["还是","háishi","or (in a question)"],["一共","yígòng","in total"],["现金","xiànjīn","cash"]]},
 {t:"The light tone",e:"Some syllables have no tone mark. They are short and light. This is called the light tone. It is often the last syllable of a word.",
  s:[["谢谢","xièxie","thank you"],["什么","shénme","what"],["朋友","péngyou","friend"],["我们","wǒmen","we"]],
  g:{t:"去 + place",e:"去 means “go to”. Say 去, then the place. You can say this to a taxi driver.",l:["去|qù|go to / 酒店|jiǔdiàn|hotel / 。 = To the hotel, please.","去|qù|go to / 火车站|huǒchēzhàn|train station / 。 = To the train station, please."]},
  w:[["到了","dào le","we have arrived"],["这里停","zhèlǐ tíng","stop here"]]},
 {t:"x and sh",e:"For x, the tip of the tongue is down, behind the lower teeth, and the lips are wide. For sh, the tip of the tongue is up and back. The word 雪 (snow) starts with x. The word 水 (water) starts with sh, and the lips are round.",
  s:[["雪","xuě","snow"],["水","shuǐ","water"],["谢","xiè","to thank"],["是","shì","to be"]],
  g:{t:"A 还是 B？",e:"还是 means “or” in a question. The speaker gives you 2 choices. Answer with one of them.",l:["扫码|sǎomǎ|scan the code / 还是|háishi|or / 现金|xiànjīn|cash / ？ = Scan the code or cash?","冰|bīng|ice-cold / 的|de|(one) / 还是|háishi|or / 热|rè|hot / 的|de|(one) / ？ = The cold one or the hot one?"]},
  w:[["扫码","sǎomǎ","scan the code"],["冰水","bīngshuǐ","ice-cold water"]]},
 {t:"q and ch",e:"For q, the tip of the tongue is down and the lips are wide, as for x. For ch, the tip of the tongue is up and back, as for sh. After q, the letter u is said like the German ü: say “ee” with round lips.",
  s:[["去","qù","to go"],["钱","qián","money"],["吃","chī","to eat"],["车","chē","car"]],
  g:{t:"Sentence + 吗？",e:"吗 at the end makes a yes or no question. The order of the other words does not change.",l:["可以|kěyǐ|can / 用|yòng|use / 微信|Wēixìn|WeChat / 吗|ma|(question) / ？ = Can I use WeChat?","这里|zhèlǐ|here / 吗|ma|(question) / ？ = Here?"]},
  w:[["听不懂","tīng bu dǒng","I do not understand (what I hear)"],["慢一点","màn yìdiǎn","a little slower"]]},
 {t:"z and zh",e:"For z, the tip of the tongue is at the upper teeth, as in “ds” at the end of “beds”. For zh, the tip of the tongue is up and back, as for ch, but with less air.",
  s:[["在","zài","at"],["坐","zuò","to sit"],["这","zhè","this"],["找","zhǎo","to look for"]],
  g:{t:"Thing + 在 + place",e:"在 means “is at”. Say the thing first, then 在, then the place.",l:["冰|bīng|ice-cold / 水|shuǐ|water / 在|zài|is at / 那边|nàbiān|over there / 。 = The cold water is over there.","酒店|jiǔdiàn|hotel / 在|zài|is at / 哪儿|nǎr|where / ？ = Where is the hotel?"]},
  w:[["在那边","zài nàbiān","it is over there"],["自己拿","zìjǐ ná","take it yourself"]]},
 {t:"-n and -ng",e:"For -n, the tip of the tongue touches behind the upper teeth at the end. For -ng, the back of the tongue goes up and the tip stays down, as in “sing”.",
  s:[["三","sān","three"],["忙","máng","busy"],["门","mén","door"],["冷","lěng","cold"]],
  g:{t:"Numbers and prices",e:"Say the number of tens, then 十, then the number of ones. 块 is the spoken word for yuan. Listen to the end of the price: the last number is easy to miss.",l:["三十七|sānshíqī|37 / 块|kuài|yuan (spoken) / 。 = 37 yuan.","一共|yígòng|in total / 二十四|èrshísì|24 / 块|kuài|yuan (spoken) / 。 = 24 yuan in total."]},
  w:[["多少钱","duōshao qián","how much money"],["再说一遍","zài shuō yí biàn","say it once more"]]}
]};
