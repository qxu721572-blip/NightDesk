// OCR runs locally on one operator-selected interaction panel. Only the comment
// after the nickname separator can leave this process. No disk or network I/O.
using System;
using System.Collections.Generic;
using System.Drawing;
using System.Drawing.Imaging;
using System.Drawing.Drawing2D;
using System.Text;
using System.Text.RegularExpressions;
using System.Runtime.InteropServices;
using System.Reflection;
using System.Threading.Tasks;
using Windows.Storage.Streams;
using Windows.Media.Ocr;
using Windows.Globalization;
using Windows.Graphics.Imaging;
using System.IO;

internal static class MessageReader {
    const int Max=3200000;
    static int lineCount;
    static readonly List<string> bands=new List<string>();
    static readonly Regex Line=new Regex(@"^\s*([^:：\s]{1,36})[:：]\s*(.{1,120})$",RegexOptions.CultureInvariant);
    static readonly Regex Notice=new Regex(@"(消息来源|地址栏|127\.0\.0\.1|直播时间|延迟|帧率|码率|^CPU:|^GPU:|系统|欢迎来|直播伴侣|消息区|管理员提示|官方提示|直播助手|直播间公告|抖音严禁|违规|严禁|理性消费|点击关注|合规提醒|赠送礼物)");
    // Windows OCR can split 你 into two words in greetings and direct questions.
    // Do not rewrite arbitrary sentences or infer a greeting from a single glyph.
    static readonly Regex SplitCharacters=new Regex(@"^(?:亻尔|你)(?:好|女子)(?:啊|日阿|呀|吗)?[。!！?？~～]*$");
    static void Main(){
        try{
            var engine=OcrEngine.TryCreateFromLanguage(new Language("zh-CN"));
            if(engine==null){Console.WriteLine("NO_ZH");return;}
            using(var input=new BinaryReader(Console.OpenStandardInput())){
                for(;;){
                    int length=input.ReadInt32();
                    if(length<=0||length>Max)return;
                    var data=input.ReadBytes(length);
                    if(data.Length!=length)return;
                    using(var ms=new MemoryStream(data))
                    using(var source=new Bitmap(ms)){
                        if(source.Width<60||source.Height<22||source.Width>1800||source.Height>2000)return;
                        var lines=Read(engine,source);
                        var rows=new List<string>();
                        for(int i=0;i<lines.Count;i++)rows.Add(bands[i]+"\t"+lines[i]);
                        Console.WriteLine("OK "+lineCount+" "+Convert.ToBase64String(Encoding.UTF8.GetBytes(String.Join("\n",rows))));
                        Console.Out.Flush();
                    }
                }
            }
        }catch(EndOfStreamException){}catch(Exception){Console.WriteLine("UNAVAILABLE");}
    }
    // Windows ships separate metadata files. The framework extension methods
    // reference the combined SDK file, so resolve their exact overloads at runtime.
    static readonly Type Buffers=typeof(WindowsRuntimeSystemExtensions).Assembly.GetType("System.Runtime.InteropServices.WindowsRuntime.WindowsRuntimeBufferExtensions",true);
    static IBuffer AsBuffer(byte[] bytes){
        return (IBuffer)Buffers.GetMethod("AsBuffer",new Type[]{typeof(byte[])}).Invoke(null,new object[]{bytes});
    }
    static OcrResult AwaitText(object operation){
        foreach(var method in typeof(WindowsRuntimeSystemExtensions).GetMethods()){
            if(method.Name=="AsTask"&&method.IsGenericMethodDefinition&&method.GetGenericArguments().Length==1&&method.GetParameters().Length==1&&method.GetParameters()[0].ParameterType.Name=="IAsyncOperation`1"){
                var task=(Task<OcrResult>)method.MakeGenericMethod(typeof(OcrResult)).Invoke(null,new object[]{operation});
                return task.GetAwaiter().GetResult();
            }
        }
        throw new MissingMethodException();
    }
    internal static List<string> Read(OcrEngine engine,Bitmap src){
        double zoom=Math.Min(1.4,Math.Min(2500.0/src.Width,2400.0/src.Height));
        int w=(int)(src.Width*zoom),h=(int)(src.Height*zoom);
        byte[] raw=new byte[w*h*4];
        using(var enlarged=new Bitmap(w,h,PixelFormat.Format32bppArgb)){
            using(var g=Graphics.FromImage(enlarged)){
                g.InterpolationMode=InterpolationMode.HighQualityBicubic;
                g.DrawImage(src,0,0,w,h);
            }
            var locked=enlarged.LockBits(new Rectangle(0,0,w,h),ImageLockMode.ReadOnly,PixelFormat.Format32bppArgb);
            try{Marshal.Copy(locked.Scan0,raw,0,raw.Length);}finally{enlarged.UnlockBits(locked);}
        }
        for(int i=0;i<raw.Length;i+=4){
            int val=(raw[i]*2+raw[i+1]*6+raw[i+2]*2)/10;
            byte mono=(byte)(255-val);
            raw[i]=raw[i+1]=raw[i+2]=mono;
        }
        var replies=new List<string>();
        bands.Clear();lineCount=0;
        int end=ReadRows(engine,raw,w,h,0,replies);
        // An entire short line can be absent from the engine's result. Read only
        // the unrecognised area below the last word, never re-score prior rows.
        if(replies.Count>0 && h-end>=22 && HasTextEdges(raw,w,end,h)){
            var tail=new byte[(h-end)*w*4];
            System.Buffer.BlockCopy(raw,end*w*4,tail,0,tail.Length);
            ReadRows(engine,tail,w,h,end,replies);
        }
        return replies;
    }
    // Don't send plain bottom margins to OCR a second time.
    static bool HasTextEdges(byte[] pixels,int w,int from,int h){
        int ink=0;
        for(int y=from;y<h;y++){
            int edges=0;
            for(int i=4*y*w+4;i<4*(y+1)*w;i+=4){
                if(Math.Abs(pixels[i]-pixels[i-4])>=40 && ++edges>=8)break;
            }
            if(edges>=8 && ++ink>=6)return true;
        }
        return false;
    }
    static int ReadRows(OcrEngine engine,byte[] raw,int w,int h,int offset,List<string> replies){
        int end=offset;
        using(var image=SoftwareBitmap.CreateCopyFromBuffer(AsBuffer(raw),BitmapPixelFormat.Bgra8,w,h-offset,BitmapAlphaMode.Ignore)){
            var result=AwaitText(engine.RecognizeAsync(image));
            foreach(var line in result.Lines){
                var value=new StringBuilder();
                double top=h,bottom=0;
                foreach(var word in line.Words){
                    value.Append(word.Text);
                    var rect=word.BoundingRect;
                    top=Math.Min(top,rect.Y);
                    bottom=Math.Max(bottom,rect.Y+rect.Height);
                }
                end=Math.Max(end,offset+(int)Math.Ceiling(bottom));
                lineCount++;
                var txt=value.ToString().Normalize(NormalizationForm.FormKC);
                if(Notice.IsMatch(txt))continue;
                var match=Line.Match(txt);
                if(!match.Success)continue;
                var comment=match.Groups[2].Value.Trim();
                if(comment.StartsWith("亻尔是",StringComparison.Ordinal))comment="你"+comment.Substring(2);
                if(SplitCharacters.IsMatch(comment))comment=comment.Replace("亻尔","你").Replace("女子","好").Replace("日阿","啊");
                if(comment.Length==0||Regex.IsMatch(comment,@"^[-:.\d\s/%]+(?:[a-zA-Z%/]+)?$")&&Regex.IsMatch(match.Groups[1].Value,@"^(?:[0-9]+|CPU|GPU|FPS|网络|推流|码率)$",RegexOptions.IgnoreCase))continue;
                replies.Add(comment);
                // Only whole-row vertical positions, in thousandths of the selected crop.
                bands.Add((int)(1000*(offset+top)/h)+","+(int)(1000*(offset+bottom)/h));
            }
        }
        return end;
    }
}
