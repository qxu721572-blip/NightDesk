// The label binds every sealed field to the exact local operator, action and destination.
export const validKey=value=>typeof value==='string'&&value.length<=256&&/^[A-Za-z0-9._+\/-]{12,256}={0,2}$/.test(value);
export const binding=(operator,revision,op,data,field)=>new TextEncoder().encode(JSON.stringify([operator,revision,op,data,field]));
export async function sealFields(fields,spki,operator,revision,op,data){
 if(!spki||!globalThis.crypto?.subtle)throw Error('无法加密密钥。请用新版主控在本机 Edge 或 Chrome 打开。');
 const publicKey=await crypto.subtle.importKey('spki',Uint8Array.from(atob(spki),c=>c.charCodeAt(0)),{name:'RSA-OAEP',hash:'SHA-256'},false,['encrypt']);
 const sealed={};
 for(const field of Object.keys(fields)){
   const clear=new TextEncoder().encode(fields[field]);delete fields[field];
   try{
     const bytes=await crypto.subtle.encrypt({name:'RSA-OAEP',label:binding(operator,revision,op,data,field)},publicKey,clear);
     sealed[field]=btoa(String.fromCharCode(...new Uint8Array(bytes)))
   }finally{clear.fill(0)}
 }
 return {...data,sealed}
}
