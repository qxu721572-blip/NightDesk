// Windows OCR for an operator-selected local interaction panel.
using System;
using System.Drawing;
using System.Drawing.Imaging;
using System.Drawing.Drawing2D;
using System.Text;
using System.Runtime.InteropServices;
using System.Reflection;
using System.Threading.Tasks;
using Windows.Storage.Streams;
using Windows.Media.Ocr;
using Windows.Globalization;
using Windows.Graphics.Imaging;
using System.IO;

internal static class MessageReader {
    static void Main(){
        try{
            var engine=OcrEngine.TryCreateFromLanguage(new Language("zh-CN"));
            if(engine==null){Console.WriteLine("NO_ZH");return;}
            ReaderRows.Serve((image,rows)=>Read(engine,image,rows));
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
    static void Read(OcrEngine engine,Bitmap src,ReaderRows replies){
        // At 2x, small text in the narrow floating message panel lands on whole pixels.
        double zoom=Math.Min(src.Width<=480?2.0:1.4,Math.Min(2500.0/src.Width,2400.0/src.Height));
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
        int end=ReadRows(engine,raw,w,h,0,replies);
        // An entire short line can be absent from the engine's result. Read only
        // the unrecognised area below the last word, never re-score prior rows.
        if(replies.Count>0 && h-end>=22 && HasTextEdges(raw,w,end,h)){
            var tail=new byte[(h-end)*w*4];
            System.Buffer.BlockCopy(raw,end*w*4,tail,0,tail.Length);
            ReadRows(engine,tail,w,h,end,replies);
        }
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
    // Video Channels can lay out the dim nickname and the bright message as two
    // OCR lines on the same baseline. Only join adjacent boxes at an explicit colon.
    sealed class Part {
        public string Text;
        public double Left,Right,Top,Bottom;
        public bool StartsMessage(Part body){
            var head=Text.TrimEnd();
            if(head.Length<2||head.Length>37||!(head.EndsWith(":")||head.EndsWith("：")))return false;
            if(body.Text.IndexOfAny(new[]{':','：'})>=0)return false;
            double small=Math.Min(Bottom-Top,body.Bottom-body.Top);
            double overlap=Math.Min(Bottom,body.Bottom)-Math.Max(Top,body.Top);
            double gap=body.Left-Right;
            return small>0&&overlap>=small*.7&&gap>=-small*.15&&gap<=small*1.45;
        }
    }
    static int ReadRows(OcrEngine engine,byte[] raw,int w,int h,int offset,ReaderRows replies){
        int end=offset;
        using(var image=SoftwareBitmap.CreateCopyFromBuffer(AsBuffer(raw),BitmapPixelFormat.Bgra8,w,h-offset,BitmapAlphaMode.Ignore)){
            var result=AwaitText(engine.RecognizeAsync(image));
            Part previous=null;
            foreach(var line in result.Lines){
                if(line.Words.Count==0)continue;
                var value=new StringBuilder();
                double top=h,bottom=0;
                foreach(var word in line.Words){
                    value.Append(word.Text);
                    var rect=word.BoundingRect;
                    top=Math.Min(top,rect.Y);
                    bottom=Math.Max(bottom,rect.Y+rect.Height);
                }
                end=Math.Max(end,offset+(int)Math.Ceiling(bottom));
                var last=line.Words[line.Words.Count-1].BoundingRect;
                var current=new Part{Text=value.ToString(),Top=offset+top,Bottom=offset+bottom,
                    Left=line.Words[0].BoundingRect.X,Right=last.X+last.Width};
                if(previous!=null){
                    if(previous.StartsMessage(current)){
                        // An OCR artefact inside a badge must never expose the rest of the nickname.
                        var label=previous.Text.Normalize(NormalizationForm.FormKC).Replace(":","");
                        replies.Add(label+":"+current.Text,Math.Min(previous.Top,current.Top),Math.Max(previous.Bottom,current.Bottom),h);
                        previous=null;continue;
                    }
                    replies.Add(previous.Text,previous.Top,previous.Bottom,h);
                }
                previous=current;
            }
            if(previous!=null)replies.Add(previous.Text,previous.Top,previous.Bottom,h);
        }
        return end;
    }
}
