/* INCIRA PRO — قراءة نص ملصق البكرة (8.11.8).
   Pure text logic, no DOM and no network, so it runs the same in the
   browser and in the node tests. The text comes from Apple's on-device
   text recognition (the iPhone Shortcut «Extract Text from Image», or
   «Scan Text» in the field itself), from the bundled OCR, or from a paste.
   It is untrusted: it is only matched against fixed patterns here, and the
   app writes the results into input values (never into HTML).

   parse(text, matNames) -> {
     mat, grams, color, diameter, temp:[min,max], bed:[min,max], brand,
     matUnknown, weightUnclear, empty }
   Only what was actually read is set; nothing is guessed. */
(function(root){
  "use strict";
  const MAX=4000;
  // Generic material names a label can carry, for the «not in your list» note.
  const GENERIC=["PLA+","PLA","PETG","ABS","ASA","TPU","NYLON","PA","PC","PVA","HIPS","PET","PP","CPE"];
  const BRANDS=[["Creality",/creality|ender[\s-]?pla|hyper[\s-]?(?:pla|abs|petg|asa)/i],["Bambu Lab",/bambu/i],["eSUN",/\besun\b/i],["Polymaker",/polymaker|polyterra|polylite/i],["Elegoo",/elegoo/i],["SUNLU",/sunlu/i],["Anycubic",/anycubic/i],["Prusament",/prusament|prusa/i],["Overture",/overture/i],["JAYO",/\bjayo\b/i],["Kingroon",/kingroon/i],["Eryone",/eryone/i],["Geeetech",/geeetech/i],["Hatchbox",/hatchbox/i],["Sovol",/sovol/i],["Flashforge",/flashforge/i],["Inland",/\binland\b/i]];
  const COLORS="black|white|ivory|red|blue|green|yellow|pink|gr[ae]y|orange|purple|violet|brown|beige|silver|gold|golden|transparent|clear|natural|cyan|navy|magenta|olive|bronze|copper|khaki|skin|wood|marble|mint|teal|turquoise|lavender|lilac|cream|maroon|burgundy|rose|lime";
  const SHADE="light|dark|sky|deep|bright|matte|silk|pastel|space|jade|cool|warm|fire|grass|olive|sakura|neon|glow|army|royal|baby|metallic";
  const COLOR_RE=new RegExp("\\b((?:(?:"+SHADE+")\\s+)?(?:"+COLORS+"))\\b","i");
  const CN_COLORS=[["黑","Black"],["白","White"],["红","Red"],["紅","Red"],["蓝","Blue"],["藍","Blue"],["绿","Green"],["綠","Green"],["黄","Yellow"],["黃","Yellow"],["灰","Grey"],["橙","Orange"],["紫","Purple"],["粉","Pink"],["棕","Brown"],["银","Silver"],["金","Gold"],["透明","Transparent"]];
  const UNIT="kg|kgs|grams?|gr|g|كغ|كجم|كيلو|غرام|جرام|غ|千克|公斤|克";
  // «Weight» (or 重量) alone is a net marker too (9.0.5): eSUN prints
  // «Weight: 1kg N.W.», and a bare Weight line on a spool label is the
  // filament weight. Gross/package/spool lines are refused in findWeight.
  const NET_RE_G=new RegExp("(?:\\bnet\\s*(?:weight|wt\\.?)?|\\bn\\s*\\.?\\s*w\\b\\.?|filament\\s*weight|\\bweight\\b|\\bwt\\.?|净重|淨重|重量|الوزن\\s*الصافي)\\s*[:=]?\\s*(\\d+(?:[.,]\\d+)?)\\s*("+UNIT+")(?![a-z])","gi");
  // The reversed order some makers print: the value first, then «N.W.».
  // The end of a value («1.25kg») or a separator on a line: what comes
  // before it belongs to another weight.
  const SEG_END_RE=new RegExp("\\d+(?:[.,]\\d+)?\\s*(?:"+UNIT+")(?![a-z])|[|;•·]","gi");
  const REV_NET_RE=new RegExp("(\\d+(?:[.,]\\d+)?)\\s*("+UNIT+")\\s*\\.?\\s*(?:\\bn\\s*\\.?\\s*w\\b\\.?|\\bnet\\b)","i");
  const W_MARK=/(?:\bnet\b|\bn\s*\.?\s*w\b|\bweight\b|净重|淨重|重量|الوزن)/i;
  const ANY_W_RE=new RegExp("(^|[^0-9A-Za-z.,])(\\d+(?:[.,]\\d+)?)\\s*("+UNIT+")(?![a-z])","gi");
  const TEMP_LBL=/(?:print(?:ing)?\s*temp(?:erature)?|nozzle\s*temp(?:erature)?|extru\w*\s*temp\w*|打印温度|喷嘴温度|噴嘴溫度|حرارة\s*الطباعة)\s*[:=]?\s*(\d{3})\s*(?:°|˚|o)?\s*c?\s*[-~–—]\s*(\d{3})/i;
  const BED_LBL=/(?:hot\s*bed|heat(?:ed)?\s*bed|bed|build\s*plate|plate|热床|熱床)\s*temp\w*\s*[:=]?\s*(\d{2,3})\s*(?:°|˚|o)?\s*c?\s*[-~–—]\s*(\d{2,3})/i;
  const ANY_T_RE=/(\d{3})\s*(?:°|˚|o)?\s*c?\s*[-~–—]\s*(\d{3})\s*(?:°|˚|o)\s*c\b/gi;

  function clean(t){
    let s=String(t==null?"":t).slice(0,MAX);
    try{s=s.normalize("NFKC")}catch(e){}
    return s.replace(/[\u00a0\u2000-\u200b\u202f\u3000]/g," ")
      .replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g,"")
      // Common OCR confusions inside numbers: 1.Okg → 1.0kg, l.75mm → 1.75mm.
      .replace(/(\d[.,])[Oo](?=\s*(?:kg|g\b|mm))/gi,"$10")
      .replace(/(^|[^A-Za-z])[lI|](?=[.,]\d)/g,"$11");
  }
  function grams(n,u){const v=Number(String(n).replace(",","."))*(/kg|كغ|كجم|كيلو|千克|公斤/i.test(u)?1000:1);return isFinite(v)?Math.round(v*1000)/1000:NaN}
  function findMat(text,matNames){
    const names=[...new Set((matNames||[]).filter(n=>typeof n==="string"&&n.trim()))].sort((a,b)=>b.length-a.length);
    const hit=seg=>{
      const up=seg.toUpperCase().replace(/PLA\s*(?:PLUS|\+)/g,"PLA+");
      const tokens=up.split(/[^A-Z0-9+-]+/).filter(Boolean);
      const parts=new Set();
      for(const tk of tokens){parts.add(tk);if(tk.includes("-"))tk.split("-").forEach(p=>p&&parts.add(p))}
      return {mine:names.find(n=>parts.has(n.toUpperCase())),generic:GENERIC.find(g=>parts.has(g))};
    };
    // A «Product Name / Material / Type» line wins over the rest of the label.
    const lines=text.split(/\r?\n/);
    for(const l of lines){
      if(/product\s*name|material|filament\s*type|\btype\b|品名|材料|材质|材質|المادة|النوع/i.test(l)){const r=hit(l);if(r.mine||r.generic)return r}
    }
    return hit(text);
  }
  const COLOR_STOP=/^(?:pla|petg|abs|asa|tpu|nylon|diameter|weight|net|gross|print|temp|made|size|code|lot|filament)$/i;
  const COLOR_BASE=new RegExp("^(?:"+COLORS+")$","i");
  // 9.0.5: a «Color:» line carries the full commercial name as printed
  // (PEACH PINK, Fire Engine Red) — up to three words, stopping at a
  // number, a material or a field word, and only when the name ends in a
  // known base colour. Anything else falls through to the older paths.
  function commercialColor(v){
    const words=[];
    for(const raw of String(v).split(/\s+/)){
      if(!raw)continue;
      if(/\d/.test(raw))break;
      const w=raw.replace(/^[^A-Za-z]+|[^A-Za-z]+$/g,"");
      if(!w)continue; // a Chinese colour word or punctuation: the CN map decides
      if(!words.length&&/^colou?r$/i.test(w))continue; // the field name itself
      if(COLOR_STOP.test(w))break;
      if(!/^[A-Za-z][A-Za-z-]*$/.test(w))break;
      words.push(w);
      if(words.length===3)break;
    }
    if(words.length&&COLOR_BASE.test(words[words.length-1]))return words.join(" ");
    return "";
  }
  function findColor(text){
    const m=text.match(/(?:colou?r|颜色|顏色|اللون)\s*[:=：]?\s*([^\n\r]{1,40})/i);
    if(m){
      const v=m[1];
      const full=commercialColor(v);if(full)return full;
      const k=v.match(COLOR_RE);if(k)return k[1].replace(/\s+/g," ");
      for(const [z,en] of CN_COLORS)if(v.includes(z))return en;
      const w=v.trim().match(/^([A-Za-z]{3,15}(?: [A-Za-z]{3,15})?)\b/);
      if(w&&!/^(?:pla|petg|abs|asa|tpu|nylon|diameter|weight|net|print|temp|made|size|code|lot)/i.test(w[1]))return w[1];
    }
    const k=text.match(COLOR_RE);if(k)return k[1].replace(/\s+/g," ");
    const cn=text.match(/(?:颜色|顏色)\s*[:：]?\s*(\S{1,4})/);
    if(cn)for(const [z,en] of CN_COLORS)if(cn[1].includes(z))return en;
    return "";
  }
  // 9.0.5: OCR-noise repairs that apply ONLY inside a weight context, so
  // a serial number elsewhere is never turned into a weight: a unit glued
  // to «N.W.» is separated anywhere («1kgN.W.»), and on a line carrying a
  // weight marker, l/I/| before a unit reads as 1 («lkg») and a garbled
  // unit letter is restored («1k9» -> «1 kg»).
  function repairWeightNoise(text){
    return text.split(/\r?\n/).map(line=>{
      let l=line.replace(/(\d\s*(?:kg|kgs|grams?|gr|g))\s*(n\s*\.?\s*w\b\.?)/gi,"$1 $2");
      if(W_MARK.test(l)){
        l=l.replace(/(^|[^0-9A-Za-z])[lI|](?=\s*(?:kg|kgs)\b)/g,"$11")
           .replace(/(^|[^0-9A-Za-z])[lI|](?=\s*g(?:rams?\b|\b))/g,"$11")
           .replace(/(\d)\s*k9(?![0-9A-Za-z])/gi,"$1 kg");
      }
      return l;
    }).join("\n");
  }
  function findWeight(text){
    const t=repairWeightNoise(text);
    for(const m of t.matchAll(NET_RE_G)){
      // A marker that belongs to a gross/package/shipping line, or to the
      // empty spool itself («Spool Weight»), is not the filament weight.
      // 9.0.7: only the words since the previous value on the same line
      // count, so «Gross: 1.25kg Net: 1kg» reads the net 1kg, not the gross.
      const ls=t.lastIndexOf("\n",Math.max(0,m.index-1))+1, before=t.slice(ls,m.index);
      let cut=0;for(const e of before.matchAll(SEG_END_RE))cut=e.index+e[0].length;
      const pre=before.slice(cut);
      if(/gross|毛重|package|shipping|تغليف|إجمالي/i.test(pre)||/spool\s*$/i.test(pre))continue;
      const v=grams(m[1],m[2]);if(v>0&&v<=20000)return {grams:v,unclear:false,seen:true};
    }
    const rev=t.match(REV_NET_RE);
    if(rev){const v=grams(rev[1],rev[2]);if(v>0&&v<=20000)return {grams:v,unclear:false,seen:true}}
    const all=[...t.matchAll(ANY_W_RE)].map(m=>grams(m[2],m[3])).filter(v=>v>0&&v<=20000);
    // No silence (9.0.5): a weight marker with no readable value asks for
    // the net weight instead of leaving the field quietly empty.
    if(!all.length)return {grams:0,unclear:W_MARK.test(t),seen:false};
    const uniq=[...new Set(all)];
    if(uniq.length===1&&!/gross|package|shipping|spool\s*weight|毛重|تغليف|إجمالي/i.test(t))return {grams:uniq[0],unclear:false,seen:true};
    return {grams:0,unclear:true,seen:true};
  }
  function range(a,b,lo,hi){a=+a;b=+b;if(!(a>=lo&&b<=hi&&a<=b))return null;return [a,b]}
  function findTemps(text){
    let temp=null,bed=null;
    const t=text.match(TEMP_LBL);if(t)temp=range(t[1],t[2],150,450);
    const b=text.match(BED_LBL);if(b)bed=range(b[1],b[2],20,150);
    if(!temp){for(const m of text.matchAll(ANY_T_RE)){const r=range(m[1],m[2],150,450);if(r){temp=r;break}}}
    return {temp,bed};
  }
  function findDiameter(text){
    const m=text.match(/(?:^|[^0-9.])(1[.,]75|2[.,]85|3(?:[.,]0{1,2})?)\s*mm\b/i);
    return m?m[1].replace(",","."):"";
  }
  function parse(input,matNames){
    const text=clean(input);
    const out={mat:"",grams:0,color:"",diameter:"",temp:null,bed:null,brand:"",matUnknown:"",weightUnclear:false,empty:!text.trim()};
    if(out.empty)return out;
    const m=findMat(text,matNames);
    if(m.mine)out.mat=m.mine;else if(m.generic)out.matUnknown=m.generic;
    const w=findWeight(text);out.grams=w.grams;out.weightUnclear=w.unclear;
    out.color=findColor(text).slice(0,40);
    out.diameter=findDiameter(text);
    const tt=findTemps(text);out.temp=tt.temp;out.bed=tt.bed;
    for(const [name,re] of BRANDS)if(re.test(text)){out.brand=name;break}
    return out;
  }
  const api={parse,MAX};
  if(typeof module!=="undefined"&&module.exports)module.exports=api;
  root.IncSpoolLabel=api;
})(typeof globalThis!=="undefined"?globalThis:this);
