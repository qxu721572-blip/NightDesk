package io.nightdesk.mobile;

import android.util.Base64;
import java.io.IOException;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.atomic.AtomicBoolean;

// Only already-composited frames are sent. No display recording or access to other apps.
final class ProgramSender {
    interface Status { void event(ProgramSender sender,String event,String detail); }
    private static final class Packet {
        final String type, body;
        final int ms;
        final boolean key;
        Packet(String type, String body, int ms,boolean key){
            this.type=type;this.body=body;this.ms=ms;this.key=key;
        }
    }
    private final ArrayBlockingQueue<Packet> queue=new ArrayBlockingQueue<>(85);
    private final RtmpPublisher link=new RtmpPublisher();
    private final AtomicBoolean stopped=new AtomicBoolean();
    private final Status ui;
    private final Thread worker;
    private volatile boolean publishing;
    final String id;

    ProgramSender(String id,RtmpPublisher.Target target,int width,int height,int hz,Status ui){
        this.ui=ui;this.id=id;
        worker=new Thread(()->stream(target,width,height,hz),"NightDesk encoder");
    }
    void start(){worker.start();}
    void offer(String type,String body,int ms,boolean key){
        if(!publishing||stopped.get())return;
        if(ms<0||body.length()>2500000||!queue.offer(new Packet(type,body,ms,key))){
            stop("网络或编码速度跟不上，已停止，避免延迟持续增加。");
        }
    }
    private void stream(RtmpPublisher.Target target,int width,int height,int hz){
        try(AudioEncoder audio=new AudioEncoder(hz)){
            if(stopped.get())return;
            link.open(target);link.describe(width,height,hz);
            if(stopped.get())return;
            publishing=true;
            new Thread(()->{
                try{link.listen();}catch(IOException|RuntimeException e){stop("推流服务已断开，请在平台检查本场状态。");}
            },"NightDesk server events").start();
            ui.event(this,"ready","");
            boolean videoSent=false,notified=false;
            while(!stopped.get()){
                Packet p=queue.take();if(stopped.get())break;
                byte[] bytes=Base64.decode(p.body,Base64.NO_WRAP);
                switch(p.type){
                    case "pcm":audio.write(link,p.ms,bytes);break;
                    case "avcc":link.video(p.ms,true,true,bytes);break;
                    case "avc":link.video(p.ms,p.key,false,bytes);videoSent=true;break;
                    default:throw new IOException();
                }
                if(!notified && audio.hasSentAudio() && videoSent){notified=true;ui.event(this,"media","");}
            }
        }catch(InterruptedException e){Thread.currentThread().interrupt();}
        catch(IOException|RuntimeException e){
            stop(publishing?"音画发送失败，请检查流量和设备编码能力。":"推流未建立，请核对平台授权、推流地址、密钥和网络。");
        }finally{
            if(publishing)try{link.finish();}catch(IOException e){closeSocket();}
            closeSocket();
        }
    }
    private void closeSocket(){
        try{link.close();}catch(IOException e){android.util.Log.w("NightDesk","Socket close failed");}
    }
    void stop(String reason){
        if(!stopped.compareAndSet(false,true))return;
        queue.clear();worker.interrupt();
        new Thread(()->{
            try{if(publishing)worker.join(800);}
            catch(InterruptedException e){Thread.currentThread().interrupt();}
            if(worker.isAlive())closeSocket();
        },"NightDesk finish").start();
        ui.event(this,"ended",reason);
    }
}
