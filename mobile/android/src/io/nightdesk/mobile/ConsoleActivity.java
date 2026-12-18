package io.nightdesk.mobile;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Bundle;
import android.view.View;
import android.view.WindowManager;
import android.webkit.*;
import android.widget.Toast;
import org.json.JSONException;
import org.json.JSONObject;
import java.io.*;
import java.util.ArrayList;

/** All program controls live in the bundled, single-origin editor. Never navigate it to a remote page. */
public final class ConsoleActivity extends Activity {
    private static final String ORIGIN="https://appassets.androidplatform.net";
    private static final String PAGE=ORIGIN+"/nightdesk/index.html";
    private static final int FILES=81,DEVICE=82;
    private WebView page;
    private WebMessagePort channel;
    private ValueCallback<Uri[]> picker;
    private PermissionRequest device;
    private ProgramSender sender;
    private AlertDialog approval;
    private SaveClip saver;
    private boolean fullscreen;

    @Override protected void onCreate(Bundle saved){
        super.onCreate(saved);
        page=new WebView(this);page.setBackgroundColor(0xff0a1019);
        setContentView(page);
        page.setOnApplyWindowInsetsListener((v,insets)->{
            if(fullscreen)v.setPadding(0,0,0,0);
            else v.setPadding(insets.getSystemWindowInsetLeft(),insets.getSystemWindowInsetTop(),
                              insets.getSystemWindowInsetRight(),insets.getSystemWindowInsetBottom());
            return insets;
        });
        WebSettings config=page.getSettings();
        config.setJavaScriptEnabled(true);config.setDomStorageEnabled(true);config.setAllowFileAccess(false);
        config.setAllowContentAccess(false);config.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        config.setMediaPlaybackRequiresUserGesture(false);
        page.setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_NO_EXCLUDE_DESCENDANTS);
        page.setWebChromeClient(new CaptureUI());
        page.setWebViewClient(new LocalPage());
        saver=new SaveClip(getContentResolver(),(op,message)->runOnUiThread(()->notifyPage(op,"",message)));
        page.loadUrl(PAGE);
    }
    private static WebResourceResponse notAvailable(){
        return new WebResourceResponse("text/plain","utf-8",404,"Not Found",null,new ByteArrayInputStream(new byte[0]));
    }
    private final class LocalPage extends WebViewClient {
        @Override public WebResourceResponse shouldInterceptRequest(WebView view,WebResourceRequest request){
            Uri url=request.getUrl();
            if(PAGE.equals(url.toString())&&request.isForMainFrame()){
                try{return new WebResourceResponse("text/html","utf-8",getAssets().open("NightDesk.html"));}
                catch(IOException e){return notAvailable();}
            }
            if(request.isForMainFrame()||"appassets.androidplatform.net".equals(url.getHost()))return notAvailable();
            return null;
        }
        @Override public boolean shouldOverrideUrlLoading(WebView view,WebResourceRequest request){
            Uri url=request.getUrl();
            if(PAGE.equals(url.toString()))return false;
            if(request.isForMainFrame()&&request.hasGesture()&&"https".equals(url.getScheme())){
                if(sender!=null){
                    Toast.makeText(ConsoleActivity.this,"离开前台会停止推流，请停推后再打开链接。",Toast.LENGTH_SHORT).show();
                    return true;
                }
                try{startActivity(new Intent(Intent.ACTION_VIEW,url));}
                catch(ActivityNotFoundException noBrowser){Toast.makeText(ConsoleActivity.this,"没有可用的浏览器",Toast.LENGTH_SHORT).show();}
            }
            return true;
        }
        @Override public void onPageFinished(WebView view,String url){
            if(!PAGE.equals(url)||!PAGE.equals(view.getUrl())||channel!=null)return;
            WebMessagePort[] ports=view.createWebMessageChannel();
            channel=ports[0];
            channel.setWebMessageCallback(new WebMessagePort.WebMessageCallback(){
                @Override public void onMessage(WebMessagePort port,WebMessage event){
                    if(port!=channel||!PAGE.equals(view.getUrl()))return;
                    try{onCommand(new JSONObject(event.getData()));}
                    catch(JSONException|IllegalArgumentException e){notifyPage("issue","","无法处理本机请求。");}
                }
            });
            view.postWebMessage(new WebMessage("nightdesk-host",new WebMessagePort[]{ports[1]}),Uri.parse(ORIGIN));
        }
    }
    private final class CaptureUI extends WebChromeClient {
        @Override public boolean onShowFileChooser(WebView view,ValueCallback<Uri[]> result,FileChooserParams params){
            if(sender!=null){
                result.onReceiveValue(null);
                Toast.makeText(ConsoleActivity.this,"开播中暂不能切换到文件选择器，请先停止推流。",Toast.LENGTH_SHORT).show();
                return true;
            }
            if(picker!=null||!PAGE.equals(view.getUrl()))return false;
            Intent intent=new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*");
            intent.putExtra(Intent.EXTRA_ALLOW_MULTIPLE,params.getMode()==FileChooserParams.MODE_OPEN_MULTIPLE);
            ArrayList<String> filters=new ArrayList<>();
            for(String row:params.getAcceptTypes())for(String type:row.split(",")){
                if(type.trim().matches("(audio|video|image)/[a-zA-Z0-9*.+-]+"))filters.add(type.trim());
            }
            if(!filters.isEmpty())intent.putExtra(Intent.EXTRA_MIME_TYPES,filters.toArray(new String[0]));
            picker=result;
            try{startActivityForResult(intent,FILES);}
            catch(ActivityNotFoundException e){picker=null;result.onReceiveValue(null);notifyPage("issue","","请先启用系统文件选择器。");}
            return true;
        }
        @Override public void onPermissionRequest(PermissionRequest request){
            String[] resources=request.getResources();
            if(device!=null||!ORIGIN.equals(request.getOrigin().toString().replaceFirst("/$",""))||resources.length!=1){
                request.deny();return;
            }
            String permission;
            if(resources[0].equals(PermissionRequest.RESOURCE_AUDIO_CAPTURE))permission=Manifest.permission.RECORD_AUDIO;
            else if(resources[0].equals(PermissionRequest.RESOURCE_VIDEO_CAPTURE))permission=Manifest.permission.CAMERA;
            else{request.deny();return;}
            if(checkSelfPermission(permission)==PackageManager.PERMISSION_GRANTED)request.grant(resources);
            else {device=request;requestPermissions(new String[]{permission},DEVICE);}
        }
        @Override public void onPermissionRequestCanceled(PermissionRequest request){if(device==request)device=null;}
    }
    @Override public void onRequestPermissionsResult(int code,String[] permissions,int[] grants){
        super.onRequestPermissionsResult(code,permissions,grants);
        if(code!=DEVICE||device==null)return;
        PermissionRequest request=device;device=null;
        if(grants.length==1&&grants[0]==PackageManager.PERMISSION_GRANTED)request.grant(request.getResources());
        else request.deny();
    }
    @Override protected void onActivityResult(int code,int result,Intent data){
        super.onActivityResult(code,result,data);
        if(code!=FILES||picker==null)return;
        ArrayList<Uri> chosen=new ArrayList<>();
        if(data!=null&&result==RESULT_OK){
            ClipData list=data.getClipData();
            if(list!=null)for(int i=0;i<list.getItemCount();i++)chosen.add(list.getItemAt(i).getUri());
            else if(data.getData()!=null)chosen.add(data.getData());
        }
        chosen.removeIf(u->u==null||!"content".equals(u.getScheme()));
        ValueCallback<Uri[]> request=picker;picker=null;
        request.onReceiveValue(chosen.isEmpty()?null:chosen.toArray(new Uri[0]));
    }
    private void notifyPage(String op,String id,String detail){
        if(channel==null)return;
        String text="{\"op\":"+JSONObject.quote(op)+",\"id\":"+JSONObject.quote(id)+",\"detail\":"+JSONObject.quote(detail)+"}";
        channel.postMessage(new WebMessage(text));
    }
    private void approve(JSONObject request,String id) throws JSONException {
        if(sender!=null||approval!=null){notifyPage("ended",id,"已有推流任务。");return;}
        int w=request.getInt("width"),h=request.getInt("height"),hz=request.getInt("hz");
        if(!((w==1280&&h==720)||(w==720&&h==1280))||(hz!=48000&&hz!=44100)){
            notifyPage("ended",id,"设备的画幅或音频采样率不支持直推。");return;
        }
        final RtmpPublisher.Target dest;
        try{dest=new RtmpPublisher.Target(request.getString("server"),request.optString("key",""));}
        catch(IllegalArgumentException invalid){notifyPage("ended",id,"请检查服务器地址和推流码。");return;}
        approval=new AlertDialog.Builder(this).setTitle("发送当前节目？")
            .setMessage("仅向 "+dest.host+" 发送合成画面和声音"+(request.optBoolean("mic")?"（含已开启的麦克风）":"")+"。"+
               (dest.secure?"将使用加密连接。":"该服务使用明文 RTMP，画面、声音和推流码可能被网络中的其他人看到。请优先使用 RTMPS。")+
               "\n\n请确认这是你的推流服务，已获本场授权。可能产生流量和服务费用。")
            .setNegativeButton("取消",(d,b)->notifyPage("ended",id,""))
            .setPositiveButton("确认发送",(d,b)->{
                sender=new ProgramSender(id,dest,w,h,hz,(s,event,message)->runOnUiThread(()->{
                    if(s!=sender)return;
                    if(event.equals("ended"))sender=null;
                    notifyPage(event,id,message);
                }));
                sender.start();
            }).setOnCancelListener(d->notifyPage("ended",id,""))
            .setOnDismissListener(d->approval=null).show();
    }
    private void onCommand(JSONObject req) throws JSONException {
        String op=req.getString("op"),id=req.optString("id","");
        switch(op){
            case "screen":
                fullscreen=req.getBoolean("on");
                page.setSystemUiVisibility(fullscreen?(View.SYSTEM_UI_FLAG_FULLSCREEN|View.SYSTEM_UI_FLAG_HIDE_NAVIGATION|
                    View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY|View.SYSTEM_UI_FLAG_LAYOUT_STABLE):View.SYSTEM_UI_FLAG_VISIBLE);
                page.requestApplyInsets();break;
            case "awake":
                if(req.getBoolean("on"))getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                break;
            case "saveStart":saver.start(req.getString("mime"));break;
            case "saveChunk":saver.chunk(req.getString("data"));break;
            case "saveEnd":saver.finish();break;
            case "saveCancel":saver.cancel();break;
            case "publish":approve(req,id);break;
            case "stop":
                if(approval!=null)approval.cancel();
                if(sender!=null&&sender.id.equals(id))sender.stop("");
                break;
            case "avcc":case "avc":case "pcm":
                if(sender!=null&&sender.id.equals(id))
                    sender.offer(op,req.getString("data"),req.getInt("ms"),req.optBoolean("key"));
                break;
            default:throw new IllegalArgumentException();
        }
    }
    @Override public void onBackPressed(){
        page.evaluateJavascript("(function(){const m=document.querySelector('dialog[open]');if(m){m.close();return true;}"+
            "const b=document.getElementById('monitorBox');if(b&&b.classList.contains('full')){b.click();return true;}return false})()",
            handled->{
                if("true".equals(handled)||isFinishing())return;
                new AlertDialog.Builder(this).setTitle("退出手机导播？").setMessage("将停止节目和推流。未保存的短录会丢失。")
                   .setPositiveButton("退出",(d,b)->finish()).setNegativeButton("留在这里",null).show();
            });
    }
    @Override protected void onStop(){
        if(approval!=null)approval.cancel();
        if(sender!=null)sender.stop("离开前台，RTMP 已停止。请回到平台确认直播状态。");
        super.onStop();
    }
    @Override protected void onDestroy(){
        if(sender!=null)sender.stop("");
        if(channel!=null){channel.close();channel=null;}
        if(saver!=null)saver.release();
        if(picker!=null){picker.onReceiveValue(null);picker=null;}
        page.destroy();super.onDestroy();
    }
}
