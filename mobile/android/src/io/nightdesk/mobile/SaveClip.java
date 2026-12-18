package io.nightdesk.mobile;

import android.content.ContentResolver;
import android.content.ContentValues;
import android.net.Uri;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import java.io.*;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** User-triggered save. A single bounded piece crosses the WebView channel per acknowledgement. */
final class SaveClip {
    interface Result { void event(String op,String detail); }
    private final ContentResolver resolver;
    private final Result result;
    private final ExecutorService writer=Executors.newSingleThreadExecutor();
    private Uri pending;
    private OutputStream out;
    private int size;

    SaveClip(ContentResolver resolver,Result result){this.resolver=resolver;this.result=result;}
    private void cleanup(){
        if(out!=null){
            try{out.close();}catch(IOException e){android.util.Log.w("NightDesk","Failed closing incomplete clip");}
            out=null;
        }
        if(pending!=null){
            try{resolver.delete(pending,null,null);}catch(RuntimeException e){android.util.Log.w("NightDesk","Incomplete clip could not be removed");}
            pending=null;
        }
    }
    private interface Step {void run() throws IOException;}
    private void step(Step write){
        writer.execute(()->{
            try{write.run();}
            catch(IOException|RuntimeException e){cleanup();result.event("saveError","无法写入下载目录，请检查剩余空间。");}
        });
    }
    void start(String mime){
        step(()->{
            boolean layout=mime.equals("application/octet-stream");
            if(pending!=null || !(layout||mime.equals("video/mp4")||mime.equals("video/webm")))throw new IOException();
            ContentValues meta=new ContentValues();
            meta.put(MediaStore.MediaColumns.DISPLAY_NAME,"NightDesk-"+System.currentTimeMillis()+(layout?".ndlayout":mime.endsWith("mp4")?".mp4":".webm"));
            meta.put(MediaStore.MediaColumns.MIME_TYPE,mime);
            meta.put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS+"/NightDesk");
            meta.put(MediaStore.MediaColumns.IS_PENDING,1);
            pending=resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI,meta);
            if(pending==null)throw new IOException();
            out=resolver.openOutputStream(pending);
            if(out==null)throw new IOException();
            size=0;result.event("saveNext","");
        });
    }
    void chunk(String data){
        step(()->{
            if(out==null||data.length()>400000)throw new IOException();
            byte[] b=Base64.decode(data,Base64.NO_WRAP);
            size+=b.length;if(size>112*1024*1024)throw new IOException();
            out.write(b);result.event("saveNext","");
        });
    }
    void finish(){
        step(()->{
            if(out==null||size==0)throw new IOException();
            out.close();out=null;
            ContentValues meta=new ContentValues();meta.put(MediaStore.MediaColumns.IS_PENDING,0);
            if(resolver.update(pending,meta,null,null)!=1)throw new IOException();
            pending=null;result.event("saveOK","已保存到手机「下载 / NightDesk」。");
        });
    }
    void cancel(){writer.execute(this::cleanup);}
    void release(){cancel();writer.shutdown();}
}
