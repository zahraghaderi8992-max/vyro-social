// SI specialist core ported from SI's Kotlin engine contracts and specialist engines.
// Deterministic tools only; never evaluates JavaScript or executes user-supplied code.
const MAX_INPUT = 1800;
const EPS = 1e-10;

export function normalizeSIText(value) {
  return String(value ?? "")
    .replace(/[۰-۹]/g, ch => String("۰۱۲۳۴۵۶۷۸۹".indexOf(ch)))
    .replace(/[٠-٩]/g, ch => String("٠١٢٣٤٥٦٧٨٩".indexOf(ch)))
    .replace(/[×]/g, "*").replace(/[÷]/g, "/").replace(/[−–]/g, "-")
    .replace(/ي/g, "ی").replace(/ك/g, "ک");
}

function formatNumber(value) {
  if (!Number.isFinite(value)) throw new Error("نتیجه عددی معتبر نیست.");
  const rounded = Math.abs(value) < EPS ? 0 : Number(value.toPrecision(12));
  return String(rounded);
}

class ArithmeticParser {
  constructor(source) { this.source = source; this.i = 0; }
  spaces() { while (/\s/.test(this.source[this.i] || "") && this.i < this.source.length) this.i++; }
  take(ch) { this.spaces(); if (this.source[this.i] === ch) { this.i++; return true; } return false; }
  parse() {
    const value = this.expression(); this.spaces();
    if (this.i !== this.source.length) throw new Error("بخشی از عبارت قابل تشخیص نیست: " + this.source.slice(this.i));
    if (!Number.isFinite(value)) throw new Error("نتیجه عددی معتبر نیست.");
    return value;
  }
  expression() {
    let v = this.term();
    while (true) { if (this.take("+")) v += this.term(); else if (this.take("-")) v -= this.term(); else return v; }
  }
  term() {
    let v = this.power();
    while (true) {
      if (this.take("*")) v *= this.power();
      else if (this.take("/")) { const d = this.power(); if (d === 0) throw new Error("تقسیم بر صفر مجاز نیست."); v /= d; }
      else if (this.take("%")) { const d = this.power(); if (d === 0) throw new Error("باقی‌مانده بر صفر تعریف نشده است."); v %= d; }
      else return v;
    }
  }
  power() { const base = this.unary(); return this.take("^") ? Math.pow(base, this.power()) : base; }
  unary() { if (this.take("+")) return this.unary(); if (this.take("-")) return -this.unary(); if (this.take("(")) { const v = this.expression(); if (!this.take(")")) throw new Error("پرانتز بسته نشده است."); return v; } return this.number(); }
  number() {
    this.spaces(); const rest = this.source.slice(this.i); const match = rest.match(/^(?:\d+(?:\.\d*)?|\.\d+)/);
    if (!match) throw new Error("عدد مورد انتظار بود.");
    this.i += match[0].length; return Number(match[0]);
  }
}

function evaluateArithmetic(source) {
  const expression = normalizeSIText(source).trim().replace(/^=/, "").trim();
  if (!expression || expression.length > 180) throw new Error("عبارت خالی یا بیش از حد طولانی است.");
  return expression + " = " + formatNumber(new ArithmeticParser(expression).parse());
}

class PolynomialParser {
  constructor(source) { this.source = source; this.i = 0; }
  spaces() { while (/\s/.test(this.source[this.i] || "") && this.i < this.source.length) this.i++; }
  take(ch) { this.spaces(); if (this.source[this.i] === ch) { this.i++; return true; } return false; }
  add(x,y) { return x.map((v,i)=>v+y[i]); }
  sub(x,y) { return x.map((v,i)=>v-y[i]); }
  mul(x,y) {
    const out=[0,0,0,0,0];
    x.forEach((a,i)=>y.forEach((b,j)=>{ if (Math.abs(a*b)>EPS) out[i+j]+=a*b; }));
    if (Math.abs(out[3])>EPS || Math.abs(out[4])>EPS) throw new Error("توان‌های بالاتر از درجه دو پشتیبانی نمی‌شوند.");
    return out.slice(0,3);
  }
  parse() { const v=this.expression(); this.spaces(); if(this.i!==this.source.length) throw new Error("بخش ناشناخته معادله: "+this.source.slice(this.i)); return v; }
  expression() { let v=this.term(); while(true){if(this.take("+"))v=this.add(v,this.term());else if(this.take("-"))v=this.sub(v,this.term());else return v;} }
  term() {
    let v=this.power();
    while(true){
      if(this.take("*")) v=this.mul(v,this.power());
      else if(this.take("/")) { const d=this.power(); if(Math.abs(d[1])>EPS||Math.abs(d[2])>EPS) throw new Error("تقسیم بر عبارت دارای x پشتیبانی نمی‌شود."); if(Math.abs(d[0])<EPS) throw new Error("تقسیم بر صفر مجاز نیست."); v=v.map(n=>n/d[0]); }
      else { this.spaces(); const ch=this.source[this.i]; if(ch==="x"||ch==="X"||ch==="(") v=this.mul(v,this.power()); else return v; }
    }
  }
  power() {
    let v=this.unary();
    if(this.take("^")) { const exponent=this.unary(); if(Math.abs(exponent[1])>EPS||Math.abs(exponent[2])>EPS) throw new Error("توان باید عدد صحیح ثابت باشد."); const n=exponent[0]; if(!Number.isInteger(n)||n<0||n>2) throw new Error("فقط توان‌های صحیح صفر تا دو پشتیبانی می‌شوند."); let out=[1,0,0]; for(let i=0;i<n;i++)out=this.mul(out,v); v=out; }
    return v;
  }
  unary() {
    if(this.take("+"))return this.unary(); if(this.take("-"))return this.unary().map(n=>-n);
    if(this.take("(")){const v=this.expression();if(!this.take(")"))throw new Error("پرانتز بسته نشده است.");return v;}
    this.spaces(); if(this.source[this.i]==="x"||this.source[this.i]==="X"){this.i++;return [0,1,0];}
    const m=this.source.slice(this.i).match(/^(?:\d+(?:\.\d*)?|\.\d+)/); if(!m)throw new Error("عدد یا x مورد انتظار بود."); this.i+=m[0].length; return [Number(m[0]),0,0];
  }
}

function solveAlgebra(source) {
  const parts=normalizeSIText(source).split("=");
  if(parts.length!==2||parts.some(p=>!p.trim()))throw new Error("معادله باید دقیقاً یک علامت مساوی داشته باشد.");
  if(source.length>180)throw new Error("معادله بیش از حد طولانی است.");
  const left=new PolynomialParser(parts[0]).parse(), right=new PolynomialParser(parts[1]).parse();
  const [c,b,a]=left.map((v,i)=>v-right[i]);
  if(Math.abs(a)<EPS){if(Math.abs(b)<EPS)return Math.abs(c)<EPS?"این تساوی برای هر مقدار x برقرار است.":"این معادله جواب ندارد.";return "جواب معادله: x = "+formatNumber(-c/b);}
  const d=b*b-4*a*c;
  if(d < -EPS)return "معادله در مجموعه اعداد حقیقی جواب ندارد (ممیّز منفی است).";
  if(Math.abs(d)<=EPS)return "یک جواب تکراری دارد: x = "+formatNumber(-b/(2*a));
  const root=Math.sqrt(d);
  return "جواب‌های معادله درجه دو:\nx₁ = "+formatNumber((-b+root)/(2*a))+"\nx₂ = "+formatNumber((-b-root)/(2*a));
}

function rankDocument(query, document) {
  if(typeof document!=="string"||!document.trim())throw new Error("برای جست‌وجو، ابتدا یک سند متنی پیوست کن.");
  const terms=[...new Set(normalizeSIText(query).toLocaleLowerCase().split(/[^\p{L}\p{N}]+/u).filter(t=>t.length>=2))];
  const sentences=document.split(/(?<=[.!?؟])\s+|\n+/).map(s=>s.trim()).filter(Boolean);
  const ranked=sentences.map((sentence,index)=>({sentence,index,score:terms.filter(t=>sentence.toLocaleLowerCase().includes(t)).length}))
    .filter(x=>x.score>0).sort((a,b)=>b.score-a.score||a.index-b.index).slice(0,5).map(x=>x.sentence);
  return ranked.length ? "بخش‌های مرتبط پیدا شده در سند:\n"+ranked.join("\n—\n") : "در متن سند، جمله‌ای با واژه‌های کلیدی این پرسش پیدا نشد.";
}

function checkCode(source) {
  const pairs={")":"(","]":"[","}":"{"}, stack=[], issues=[];
  let quote=null, escaped=false, lineComment=false, blockComment=false, line=1;
  for(let i=0;i<source.length;i++){
    const ch=source[i], next=source[i+1];
    if(ch==="\n"){line++;lineComment=false;continue;}
    if(lineComment)continue;
    if(blockComment){if(ch==="*"&&next==="/"){blockComment=false;i++;}continue;}
    if(quote){if(escaped)escaped=false;else if(ch==="\\")escaped=true;else if(ch===quote)quote=null;continue;}
    if(ch==="/"&&next==="/"){lineComment=true;i++;continue;}
    if(ch==="/"&&next==="*"){blockComment=true;i++;continue;}
    if(ch==="\""||ch==="'"||ch==="`"){quote=ch;continue;}
    if("([{".includes(ch))stack.push({ch,line});
    else if(Object.hasOwn(pairs,ch)){if(!stack.length||stack[stack.length-1].ch!==pairs[ch])issues.push("بستار نامتناسب '"+ch+"' در خط "+line);else stack.pop();}
  }
  if(quote)issues.push("رشته متنی بسته نشده است.");
  if(blockComment)issues.push("توضیح چندخطی بسته نشده است.");
  for(const item of stack.reverse())issues.push("بستار '"+item.ch+"' در خط "+item.line+" بسته نشده است.");
  return issues.length ? "موارد نیازمند بررسی:\n"+[...new Set(issues)].join("\n") : "در بررسی سادهٔ ساختار پرانتزها، کروشه‌ها، آکولادها و رشته‌ها مورد آشکاری پیدا نشد.";
}

export function routeSIRequest({ input, document = "", service = "assistant" } = {}) {
  const text=normalizeSIText(input).trim();
  if(!text||text.length>MAX_INPUT)return null;
  try {
    if(text.startsWith("=") && /^[0-9.\s+*/%()^\-]+$/.test(text.slice(1))) return {engineId:"si.math.arithmetic",version:"1.1",answer:evaluateArithmetic(text),limitations:[]};
    if((text.match(/=/g)||[]).length===1 && /[xX]/.test(text) && /^[0-9xX.\s+*/()^=\-]+$/.test(text)) return {engineId:"si.math.algebra",version:"1.1",answer:solveAlgebra(text),limitations:[]};
    if(text.toLowerCase().startsWith("/doc ") && document.trim()) return {engineId:"si.knowledge.document",version:"1.0",answer:rankDocument(text.slice(5).trim(),document),limitations:["بازیابی واژه‌محور است؛ جست‌وجوی معنایی و راستی‌آزمایی بیرونی انجام نمی‌شود."]};
    if(text.toLowerCase().startsWith("/reason ")) return {engineId:"si.reasoning.framework",version:"1.0",answer:"چارچوب بررسی درخواست\n۱) هدف: "+text.slice(8).trim()+"\n۲) اطلاعات موجود: در پیام فعلی مشخص نشده است.\n۳) موارد نامشخص: باید پیش از نتیجه‌گیری شناسایی شوند.\n۴) گام بعدی: جمع‌آوری شواهد، بررسی فرض‌ها و ارزیابی نتیجه.",limitations:["این موتور چارچوب ساختاریافته می‌سازد؛ استدلال عمومی یا اثبات صحت نتیجه را انجام نمی‌دهد."]};
    if(text.toLowerCase().startsWith("/code-check") && (service==="code"||service==="assistant")) { const source=text.slice(11).trim() || document; if(source.trim()) return {engineId:"si.coding.static-check",version:"1.0",answer:checkCode(source),limitations:["این بررسی جایگزین کامپایلر یا تست نیست و کد را اجرا نمی‌کند."]}; }
    if(text.toLowerCase().startsWith("/plan-tool ")) return {engineId:"si.tools.permission-planner",version:"1.0",answer:"پیشنهاد عملیات برای بررسی و تأیید کاربر:\nشرح: "+text.slice(11).trim()+"\nوضعیت: اجرا نشده\nپیش‌نیازها: تعیین ابزار مجاز، دامنه دسترسی، اثرات جانبی و امکان بازگشت.",limitations:["این موتور فقط پیشنهاد می‌سازد؛ هیچ ابزار یا سرویس خارجی را اجرا نمی‌کند."]};
    return null;
  } catch(error) {
    return {engineId:"si.specialist.error",version:"1.0",answer:"موتور تخصصی SI نتوانست این ورودی را پردازش کند: "+String(error?.message||error),limitations:["برای این درخواست از مدل زبانی عمومی استفاده نشده است."]};
  }
}

export const SI_HYBRID_SYSTEM_PROMPT = "از هسته ترکیبی SI استفاده کن: درخواست را به هدف، شواهد موجود، موارد نامشخص و گام‌های قابل ارزیابی تفکیک کن؛ بین محاسبه قطعی، بازیابی سند، تحلیل کد و پاسخ زبانی تفاوت بگذار؛ هیچ ابزار یا کدی را بدون مجوز اجراشده فرض نکن؛ محدودیت‌ها و عدم قطعیت را صریح بیان کن. SI در این محصول یک هسته نرم‌افزاری ترکیبی در حال توسعه است، نه ادعای هوش برتر یا خودمختاری نامحدود.";
