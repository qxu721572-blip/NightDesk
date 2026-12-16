// Windows .NET desktop voice renderer. No SSML, shell, files, cloud voices or default-speaker calls.
using System;
using System.IO;
using System.Speech.Synthesis;
using System.Text;
public static class LocalVoice {
    static int Main() {
        try {
            string wire=Console.ReadLine();
            if (String.IsNullOrEmpty(wire)||wire.Length>320) return 2;
            string line=new UTF8Encoding(false,true).GetString(Convert.FromBase64String(wire));
            if (line.Length<1||line.Length>48||line.IndexOfAny(new[]{'<','>','\r','\n'})>=0) return 3;
            using(var voice=new SpeechSynthesizer())
            using(var wave=new MemoryStream()) {
                string chosen=null;
                foreach (InstalledVoice entry in voice.GetInstalledVoices()) {
                    var v=entry.VoiceInfo;
                    if (entry.Enabled && v.Culture.Name=="zh-CN" &&
                      (v.Name=="Microsoft Huihui Desktop"||v.Name=="Microsoft Huihui")) {
                        chosen=v.Name;break;
                    }
                }
                if (chosen==null) return 4;
                voice.SelectVoice(chosen);
                if (voice.Voice.Name!=chosen) return 5;
                voice.SetOutputToWaveStream(wave);
                voice.Speak(line);
                voice.SetOutputToNull();
                if (wave.Length<44||wave.Length>480800) return 6;
                byte[] pcm=wave.ToArray();
                using(Stream sink=Console.OpenStandardOutput()) {sink.Write(pcm,0,pcm.Length);}
            }
            return 0;
        }catch{return 1;}
    }
}