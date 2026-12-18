// This file runs inside Scriptable, not in the browser or Node. The builder embeds the offline application.
const files=FileManager.local();
const dir=files.joinPath(files.libraryDirectory(),'NightDesk');
if(!files.fileExists(dir))files.createDirectory(dir,true);
const local=files.joinPath(dir,'studio.html');
files.writeString(local,"__EMBEDDED_NIGHTDESK__");
const web=new WebView();
web.shouldAllowRequest=request=>{
 const url=String(request.url);
 if(/^https:\/\/(?:channels\.weixin\.qq\.com|streamingtool\.douyin\.com|www\.bilibili\.com|guide\.prismlive\.com|github\.com)\//.test(url)){
    Safari.open(url);return false
 }
 return /^(file|blob|data|about):/.test(url)
};
await web.loadFile(local);
await web.evaluateJavaScript(`
 window.iosSave=blob=>new Promise((resolve,reject)=>{
   if(window.currentExport){reject(Error('请先完成当前文件保存。'));return}
   const reader=new FileReader();
   window.currentExport={resolve,reject};
   reader.onload=()=>{
     window.readyExport={name:blob.name,data:reader.result.split(',')[1]};
     window.dispatchEvent(new Event('night-save'))
   };
   reader.onerror=()=>{delete window.currentExport;reject(Error('无法读取当前文件。'))};
   reader.readAsDataURL(blob)
 });
 true`);
async function exportsWhileOpen(){
 for(;;){
   const request=await web.evaluateJavaScript(`
     function handleFile(){
       const file=window.readyExport;
       delete window.readyExport;
       completion(file)
     }
     if(window.readyExport)handleFile();else window.addEventListener('night-save',handleFile,{once:true})
   `,true);
   if(!request)return;
   let saved=false;
   try{
     if(!/^NightDesk-[0-9x]+\.(?:mp4|webm|ndlayout)$/.test(request.name))throw Error('文件名无效');
     const paths=await DocumentPicker.exportData(Data.fromBase64String(request.data),request.name);
     saved=!!paths?.length
   }catch(e){saved=false}
   await web.evaluateJavaScript((saved?'window.currentExport.resolve()':'window.currentExport.reject(Error("文件未保存，请重新选择位置。"))')+';delete window.currentExport;true')
 }
}
const closed=web.present(true);
await Promise.race([closed,exportsWhileOpen()]);
Script.complete();
