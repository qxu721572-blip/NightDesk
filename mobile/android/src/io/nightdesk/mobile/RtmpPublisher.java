package io.nightdesk.mobile;

import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.HashMap;
import java.util.Map;
import javax.net.ssl.SSLParameters;
import javax.net.ssl.SSLSocket;
import javax.net.ssl.SSLSocketFactory;

/** RTMP 1.0 publisher. One explicitly selected destination, no server-initiated redirects or playback. */
final class RtmpPublisher implements Closeable {
    static final class Target {
        final String host, app, stream, base;
        final boolean secure;
        final int port;

        Target(String address, String key) {
            URI uri=URI.create(address.trim());
            host=uri.getHost();
            secure="rtmps".equalsIgnoreCase(uri.getScheme());
            if ((!secure && !"rtmp".equalsIgnoreCase(uri.getScheme())) || host==null ||
                    uri.getUserInfo()!=null || uri.getFragment()!=null || uri.getPort()>65535 || uri.getPort()==0)
                throw new IllegalArgumentException();
            port=uri.getPort()<0 ? (secure?443:1935) : uri.getPort();
            String path=uri.getRawPath().replaceFirst("^/+","").replaceFirst("/+$","");
            String params=uri.getRawQuery()==null ? "" : "?"+uri.getRawQuery();
            key=key.trim();
            if (key.isEmpty()) {
                int split=path.lastIndexOf('/');
                if (split<1) throw new IllegalArgumentException();
                app=path.substring(0,split);
                stream=path.substring(split+1)+params;
            } else {
                app=path+params;
                stream=key.replaceFirst("^/+","");
            }
            if (path.isEmpty() || app.isEmpty() || stream.isEmpty() || address.length()+key.length()>8192)
                throw new IllegalArgumentException();
            base=(secure?"rtmps":"rtmp")+"://"+uri.getRawAuthority()+"/"+app;
        }
    }

    private static final int WRITE_SIZE=4096;
    private volatile Socket socket;
    private DataInputStream input;
    private DataOutputStream output;
    private volatile boolean closed;
    private int chunkSize=128,streamId;
    private String playPath;
    private long received,lastAck,ackWindow=2500000;
    private static final class Chunk {
        int length,type,delta,time,used;
        boolean extended;
        byte[] buffer;
    }
    private final Map<Integer,Chunk> inbound=new HashMap<>();
    private static byte[] number(int value) {
        return new byte[]{(byte)(value>>>24),(byte)(value>>>16),(byte)(value>>>8),(byte)value};
    }
    private static void write24(DataOutputStream out,int v) throws IOException {
        out.writeByte(v>>>16);out.writeShort(v);
    }
    private static int read24(DataInputStream in) throws IOException {
        return (in.readUnsignedByte()<<16)|in.readUnsignedShort();
    }
    private static void name(DataOutputStream out,String s) throws IOException {
        byte[] b=s.getBytes(StandardCharsets.UTF_8);out.writeShort(b.length);out.write(b);
    }
    private static void value(DataOutputStream out,Object v) throws IOException {
        if (v==null) out.writeByte(5);
        else if (v instanceof Number) {out.writeByte(0);out.writeDouble(((Number)v).doubleValue());}
        else if (v instanceof Boolean) {out.writeByte(1);out.writeBoolean((Boolean)v);}
        else if (v instanceof Map) {
            out.writeByte(3);
            for (Map.Entry<?,?> e:((Map<?,?>)v).entrySet()) {name(out,(String)e.getKey());value(out,e.getValue());}
            out.writeShort(0);out.writeByte(9);
        } else {out.writeByte(2);name(out,v.toString());}
    }
    private static byte[] encode(Object... values) throws IOException {
        ByteArrayOutputStream result=new ByteArrayOutputStream();
        DataOutputStream out=new DataOutputStream(result);
        for (Object v:values) value(out,v);
        return result.toByteArray();
    }

    // The control path only consumes AMF status strings and the stream transaction number.
    private static Object readValue(DataInputStream in,int depth) throws IOException {
        if (depth>12) throw new IOException();
        switch(in.readUnsignedByte()) {
            case 0:return in.readDouble();
            case 1:return in.readBoolean();
            case 2:return in.readUTF();
            case 5:case 6:return null;
            case 8:in.readInt(); // ECMA array has the same key/value terminator as an object.
            case 3:
                Map<String,Object> fields=new HashMap<>();
                while(true){
                    String label=in.readUTF();
                    if(label.isEmpty()){
                        if(in.readUnsignedByte()!=9)throw new IOException();
                        return fields;
                    }
                    fields.put(label,readValue(in,depth+1));
                }
            default:throw new IOException("AMF");
        }
    }
    private synchronized void write(int csid,int type,int stream,int time,byte[] data) throws IOException {
        if (closed||data.length>0xffffff||time<0)throw new IOException();
        output.writeByte(csid);
        write24(output,Math.min(time,0xffffff));write24(output,data.length);
        output.writeByte(type);output.writeInt(Integer.reverseBytes(stream));
        for(int offset=0;offset<data.length;offset+=WRITE_SIZE){
            if(offset>0)output.writeByte(0xc0|csid);
            if(time>=0xffffff)output.writeInt(time);
            output.write(data,offset,Math.min(WRITE_SIZE,data.length-offset));
        }
        output.flush();
    }
    private void handshake() throws IOException {
        byte[] hello=new byte[1536];new SecureRandom().nextBytes(hello);
        Arrays.fill(hello,0,8,(byte)0);
        output.writeByte(3);output.write(hello);output.flush();
        if(input.readUnsignedByte()!=3)throw new IOException("RTMP");
        byte[] peer=new byte[1536];input.readFully(peer);
        output.write(peer);output.flush();input.readFully(peer);
        received=3073;
    }
    void open(Target target) throws IOException {
        Socket raw=new Socket();socket=raw;
        if(closed){raw.close();throw new IOException();}
        raw.connect(new InetSocketAddress(target.host,target.port),12000);
        raw.setTcpNoDelay(true);raw.setSoTimeout(14000);
        Socket link=raw;
        if (target.secure) {
            SSLSocketFactory factory=(SSLSocketFactory)SSLSocketFactory.getDefault();
            SSLSocket ssl=(SSLSocket)factory.createSocket(raw,target.host,target.port,true);
            SSLParameters parameters=ssl.getSSLParameters();
            parameters.setEndpointIdentificationAlgorithm("HTTPS");ssl.setSSLParameters(parameters);
            ssl.startHandshake();link=ssl;
        }
        input=new DataInputStream(new BufferedInputStream(link.getInputStream()));
        output=new DataOutputStream(new BufferedOutputStream(link.getOutputStream()));
        handshake();
        write(2,1,0,0,number(WRITE_SIZE));
        Map<String,Object> options=new LinkedHashMap<>();
        options.put("app",target.app);options.put("tcUrl",target.base);
        options.put("flashVer","NightDesk/0.5.3");options.put("fpad",false);
        options.put("capabilities",15);options.put("audioCodecs",1024);options.put("videoCodecs",128);
        options.put("objectEncoding",0);
        write(3,20,0,0,encode("connect",1,options));
        waitFor(1);
        write(3,20,0,0,encode("releaseStream",2,null,target.stream));
        write(3,20,0,0,encode("FCPublish",3,null,target.stream));
        write(3,20,0,0,encode("createStream",4,null));
        Object id=waitFor(4);
        if(!(id instanceof Number)||(streamId=((Number)id).intValue())<=0)throw new IOException("No stream");
        write(5,20,streamId,0,encode("publish",0,null,target.stream,"live"));
        waitFor(0);playPath=target.stream;raw.setSoTimeout(0);
    }
    private Chunk readChunk() throws IOException {
        int header=input.readUnsignedByte(),kind=header>>>6,key=header&63;
        received++;
        if(key==0){key=64+input.readUnsignedByte();received++;}
        else if(key==1){key=64+input.readUnsignedByte()+256*input.readUnsignedByte();received+=2;}
        Chunk c=inbound.get(key);
        if(c==null){
            if(kind!=0 || inbound.size()>=32)throw new IOException("Unknown channel");
            c=new Chunk();inbound.put(key,c);
        }
        if(kind!=3){
            int time=read24(input);received+=3;c.extended=time==0xffffff;
            if(kind<=1){c.length=read24(input);c.type=input.readUnsignedByte();received+=4;}
            if(kind==0){input.readInt();received+=4;}
            if(c.extended){time=input.readInt();received+=4;}
            c.delta=kind==0?0:time;c.time=kind==0?time:c.time+time;
            c.used=0;
        }else{
            if(c.extended){input.readInt();received+=4;}
            if(c.used==c.length){c.used=0;c.time+=c.delta;}
        }
        if(c.length>262144)throw new IOException("Oversized control packet");
        if(c.used==0)c.buffer=new byte[c.length];
        int n=Math.min(c.length-c.used,chunkSize);
        input.readFully(c.buffer,c.used,n);c.used+=n;received+=n;
        if(received-lastAck>=ackWindow){write(2,3,0,0,number((int)received));lastAck=received;}
        return c.used==c.length?c:null;
    }
    private Object waitFor(int transaction) throws IOException {
        while(!closed){
            Chunk c=readChunk();if(c==null)continue;
            DataInputStream data=new DataInputStream(new ByteArrayInputStream(c.buffer));
            switch(c.type){
              case 1:
                chunkSize=data.readInt();if(chunkSize<=0)throw new IOException();break;
              case 4:
                if(data.readUnsignedShort()==6){
                    byte[] reply={0,7,0,0,0,0};data.readFully(reply,2,4);write(2,4,0,0,reply);
                }
                break;
              case 5:long size=Integer.toUnsignedLong(data.readInt());if(size>0)ackWindow=size;break;
              case 6:write(2,5,0,0,number(data.readInt()));break;
              case 17:data.readUnsignedByte();
              case 20:
                Object command=readValue(data,0);
                if("_error".equals(command)||"close".equals(command))throw new IOException("Publish refused");
                if(!"_result".equals(command)&&!"onStatus".equals(command))break;
                Object id=readValue(data,0);
                if("_result".equals(command) && transaction>0 && id instanceof Number&&((Number)id).intValue()==transaction){
                    if(transaction==1)return null;
                    readValue(data,0);return readValue(data,0);
                }
                if("onStatus".equals(command)){
                    readValue(data,0);
                    Object info=readValue(data,0);
                    if(info instanceof Map){
                        Map<?,?> status=(Map<?,?>)info;
                        if("error".equals(status.get("level")))throw new IOException("Publish rejected");
                        String code=String.valueOf(status.get("code"));
                        if("NetStream.Publish.Start".equals(code)&&transaction==0)return null;
                        if(code.contains("Stop")||code.contains("Unpublish")||code.endsWith("Failed")||code.endsWith("BadName"))
                            throw new IOException("Publish stopped");
                    }
                }
                break;
            }
        }
        throw new EOFException();
    }
    void listen() throws IOException {waitFor(-1);}
    void describe(int width,int height,int hz) throws IOException {
        Map<String,Object> info=new LinkedHashMap<>();
        info.put("width",width);info.put("height",height);info.put("framerate",24);
        info.put("videocodecid",7);info.put("audiocodecid",10);
        info.put("audiosamplerate",hz);info.put("stereo",true);
        info.put("encoder","NightDesk");
        write(5,18,streamId,0,encode("@setDataFrame","onMetaData",info));
    }
    void video(int ms,boolean key,boolean config,byte[] avc) throws IOException {
        byte[] body=new byte[avc.length+5];
        body[0]=(byte)(key||config?0x17:0x27);body[1]=(byte)(config?0:1);
        System.arraycopy(avc,0,body,5,avc.length);
        write(6,9,streamId,ms,body);
    }
    void audio(int ms,boolean config,byte[] aac) throws IOException {
        byte[] body=new byte[aac.length+2];body[0]=(byte)0xaf;body[1]=(byte)(config?0:1);
        System.arraycopy(aac,0,body,2,aac.length);
        write(4,8,streamId,ms,body);
    }
    void finish() throws IOException {
        if(!closed && playPath!=null){
            write(3,20,0,0,encode("FCUnpublish",5,null,playPath));
            write(5,20,streamId,0,encode("closeStream",0,null));
            write(3,20,0,0,encode("deleteStream",6,null,streamId));
            playPath=null;
        }
    }
    @Override public void close() throws IOException {
        closed=true;
        Socket link=socket;if(link!=null)link.close();
    }
}
