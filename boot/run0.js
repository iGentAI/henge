// Runs Sarsen chapters in JavaScript through stage0, with the runtime chapter replaced by
// JavaScript equivalents of the same names.
'use strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { parse, generate } from './stage0.js';

const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), '../src');
// Chapters 01 to 06 are the compiler, the only part stage0 ever runs.
export const compilerChapters = () => chapters().filter((c) => /^0[1-6]-/.test(c.file));
// Everything that goes into the image: chapters of code, and texts, whose names end in .txt.
export const chapters = () => readdirSync(SRC).filter((f) => /\.(sn|txt)$/.test(f)).sort().map((f) => ({ name: f.replace(/^\d+-|\.sn$/g, ''), file: f, text: readFileSync(path.join(SRC, f), 'utf8') }));

// constructors without arguments, by tag
const CONSTANTS = `const ${Array.from({ length: 240 }, (_, i) => `K${i}={t:${i}}`).join(',')};`;
const RUNTIME = CONSTANTS + String.raw`
const fail=(m)=>{throw {t:0,f0:m};};
const caught=(e)=>{if(e instanceof Error)throw e;return e;};
const fnN=(n,f)=>{switch(n){case 1:return (a)=>f(a);case 2:return (a,b)=>f(a,b);case 3:return (a,b,c)=>f(a,b,c);case 4:return (a,b,c,d)=>f(a,b,c,d);case 5:return (a,b,c,d,e)=>f(a,b,c,d,e);case 6:return (a,b,c,d,e,g)=>f(a,b,c,d,e,g);case 7:return (a,b,c,d,e,g,h)=>f(a,b,c,d,e,g,h);case 8:return (a,b,c,d,e,g,h,i)=>f(a,b,c,d,e,g,h,i);case 9:return (a,b,c,d,e,g,h,i,j)=>f(a,b,c,d,e,g,h,i,j);default:throw new Error('partial application leaving '+n+' arguments');}};
const pa=(f,...xs)=>fnN(f.length-xs.length,(...ys)=>f(...xs,...ys));
const apN=(f,xs)=>{for(;;){const n=f.length;if(n===xs.length)return f(...xs);if(n>xs.length)return pa(f,...xs);f=f(...xs.slice(0,n));xs=xs.slice(n);}};
const ap1=(f,a)=>f.length===1?f(a):apN(f,[a]);
const ap2=(f,a,b)=>f.length===2?f(a,b):apN(f,[a,b]);
const ap3=(f,a,b,c)=>f.length===3?f(a,b,c):apN(f,[a,b,c]);
const ap4=(f,...x)=>apN(f,x),ap5=ap4,ap6=ap4,ap7=ap4,ap8=ap4,ap9=ap4;
const eq=(a,b)=>{if(a===b)return true;if(typeof a!=='object'||typeof b!=='object')return false;for(;;){if(Array.isArray(a)){if(a.length!==b.length)return false;for(let i=0;i<a.length;i++)if(!eq(a[i],b[i]))return false;return true;}if(a.t!==b.t)return false;if(a.t===1&&a.f1&&a.f2===undefined&&typeof a.f1==='object'&&'f1' in b){if(!eq(a.f0,b.f0))return false;a=a.f1;b=b.f1;if(a===b)return true;continue;}for(const k in a)if(!eq(a[k],b[k]))return false;return true;}};
const append=(a,b)=>{const xs=[];while(a.t===1){xs.push(a.f0);a=a.f1;}for(let i=xs.length-1;i>=0;i--)b={t:1,f0:xs[i],f1:b};return b;};
const idiv=(a,b)=>b===0?fail('division by zero'):Math.floor(a/b)|0;
const imod=(a,b)=>b===0?fail('division by zero'):(a-Math.floor(a/b)*b)|0;
const aget=(a,i)=>{if(i<0||i>=a.length)fail('index '+i+' is outside an array of '+a.length);return a[i];};
const aset=(a,i,v)=>{if(i<0||i>=a.length)fail('index '+i+' is outside an array of '+a.length);a[i]=v;};
const MEM=new Int32Array(1<<24);
const $peek=(a)=>MEM[a&0xffffff],$poke=(a,v)=>{MEM[a&0xffffff]=v;return 0;};
const $udiv=(a,b)=>((a>>>0)/(b>>>0))|0,$urem=(a,b)=>((a>>>0)%(b>>>0))|0,$ult=(a,b)=>(a>>>0)<(b>>>0);
const $mulh=(a,b)=>Number((BigInt(a)*BigInt(b))>>32n);
const $raise=(e)=>{throw e;},$ref=(v)=>({v});
const $array=(n,x)=>{if(n<0)fail('array');return new Array(n).fill(x);},$words=(n)=>new Int32Array(n),$len=(a)=>a.length;
const $blit=(a,i,b,j,n)=>{if(i<0||j<0||i+n>a.length||j+n>b.length)fail('blit');if(i>=j)for(let k=0;k<n;k++)b[j+k]=a[i+k];else for(let k=n-1;k>=0;k--)b[j+k]=a[i+k];return 0;};
const $str_len=(s)=>s.length,$str_at=(s,i)=>{if(i<0||i>=s.length)fail('character '+i+' of a string of '+s.length);return s.charCodeAt(i);};
const $str_sub=(s,i,n)=>{if(i<0||n<0||i+n>s.length)fail('str_sub');return s.substr(i,n);};
const $str_cat=(a,b)=>a+b,$str_eq=(a,b)=>a===b,$str_cmp=(a,b)=>a<b?-1:a>b?1:0,$chr=(c)=>String.fromCharCode(c&255);
const $str_concat=(l)=>{const p=[];while(l.t===1){p.push(l.f0);l=l.f1;}return p.join('');};
const $str_pack=(a,i,n)=>{let s='';for(let k=0;k<n;k+=8192)s+=String.fromCharCode(...a.slice(i+k,i+Math.min(n,k+8192)));return s;};
const machineOnly=(n)=>(...a)=>{throw new Error(n+' only works on the machine');};
const $call_code=machineOnly('call_code'),$call_mem=machineOnly('call_mem'),$stack_pointer=machineOnly('stack_pointer'),$swap_stack=machineOnly('swap_stack'),$alloc=machineOnly('alloc'),$halt=machineOnly('halt'),$collect_now=machineOnly('collect_now'),$begin_world=machineOnly('begin_world');
const $try_=(f,h)=>{try{return f(0);}catch(e){return h(caught(e));}};
const $not=(b)=>!b,$same=(a,b)=>a===b,$addr=(a)=>a,$cast=(a)=>a,$append=append,$equal=eq;
`;
export const BUILTINS = { peek: 1, poke: 2, udiv: 2, urem: 2, ult: 2, mulh: 2, raise: 1, ref: 1, array: 2, words: 1, len: 1, blit: 5, str_len: 1, str_at: 2, str_sub: 3, str_cat: 2, str_eq: 2, str_cmp: 2, chr: 1, str_concat: 1, str_pack: 3, same: 2, addr: 1, cast: 1, append: 2, equal: 2, try_: 2, call_code: 1, call_mem: 3, stack_pointer: 1, swap_stack: 1, alloc: 1, halt: 1, collect_now: 1, not: 1, begin_world: 1 };

export function load(files) {
  const decls = [];
  for (const c of files) decls.push(...parse(c.text, c.file));
  const { code, names } = generate(decls, BUILTINS);
  const body = `'use strict';${RUNTIME}\n${code}\nreturn {${names.map((n) => `${JSON.stringify(n)}:$${n.replace(/'/g, '$q')}`).join(',')},MEM};`;
  try { return { env: new Function(body)(), code: body }; } catch (e) { e.source = body; throw e; }
}
export const toList = (xs) => xs.reduceRight((r, x) => ({ t: 1, f0: x, f1: r }), { t: 0 });
export const fromList = (l) => { const r = []; while (l.t === 1) { r.push(l.f0); l = l.f1; } return r; };
