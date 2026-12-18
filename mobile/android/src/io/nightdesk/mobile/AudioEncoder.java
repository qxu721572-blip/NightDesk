package io.nightdesk.mobile;

import android.media.MediaCodec;
import android.media.MediaCodecInfo;
import android.media.MediaFormat;
import java.io.IOException;
import java.nio.ByteBuffer;

final class AudioEncoder implements AutoCloseable {
    private final MediaCodec encoder;
    private final MediaCodec.BufferInfo info=new MediaCodec.BufferInfo();
    private boolean configured, sentAudio;
    boolean hasSentAudio(){return sentAudio;}

    AudioEncoder(int hz) throws IOException {
        MediaFormat format=MediaFormat.createAudioFormat(MediaFormat.MIMETYPE_AUDIO_AAC,hz,2);
        format.setInteger(MediaFormat.KEY_AAC_PROFILE, MediaCodecInfo.CodecProfileLevel.AACObjectLC);
        format.setInteger(MediaFormat.KEY_BIT_RATE,128000);
        format.setInteger(MediaFormat.KEY_MAX_INPUT_SIZE,8192);
        encoder=MediaCodec.createEncoderByType(MediaFormat.MIMETYPE_AUDIO_AAC);
        try {
            encoder.configure(format,null,null,MediaCodec.CONFIGURE_FLAG_ENCODE);
            encoder.start();
        }catch(RuntimeException bad){encoder.release();throw bad;}
    }
    private static byte[] copy(ByteBuffer source) {
        byte[] bytes=new byte[source.remaining()];source.get(bytes);return bytes;
    }
    void write(RtmpPublisher target,int ms,byte[] pcm) throws IOException {
        drain(target);
        int i=encoder.dequeueInputBuffer(35000);
        if(i<0)throw new IOException("Audio input unavailable");
        ByteBuffer b=encoder.getInputBuffer(i);
        if(b==null||b.remaining()<pcm.length)throw new IOException("Audio buffer");
        b.put(pcm);encoder.queueInputBuffer(i,0,pcm.length,ms*1000L,0);
        drain(target);
    }
    private void drain(RtmpPublisher target) throws IOException {
        for(;;){
            int i=encoder.dequeueOutputBuffer(info,0);
            if(i==MediaCodec.INFO_TRY_AGAIN_LATER)return;
            if(i==MediaCodec.INFO_OUTPUT_FORMAT_CHANGED){
                ByteBuffer config=encoder.getOutputFormat().getByteBuffer("csd-0");
                if(config!=null){target.audio(0,true,copy(config));configured=true;}
                continue;
            }
            if(i<0)continue;
            try {
                boolean config=(info.flags & MediaCodec.BUFFER_FLAG_CODEC_CONFIG)!=0;
                if((config&&configured)||info.size==0)continue;
                ByteBuffer packet=encoder.getOutputBuffer(i);
                if(packet==null)throw new IOException("Audio output");
                packet.position(info.offset).limit(info.offset+info.size);
                if(!config&&!configured)throw new IOException("No AAC header");
                target.audio((int)Math.max(0,info.presentationTimeUs/1000),config,copy(packet));
                if(config)configured=true;else sentAudio=true;
            }finally{encoder.releaseOutputBuffer(i,false);}
        }
    }
    @Override public void close(){encoder.release();}
}
