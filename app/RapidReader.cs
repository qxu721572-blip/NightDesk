// Offline horizontal Chinese chat recognition using the two PP-OCRv6 small ONNX models.
// Detection and CTC decoding share one CPU session per model for the selected window.
using System;
using System.Collections.Generic;
using System.Linq;
using System.IO;
using System.Text;
using System.Drawing;
using System.Drawing.Imaging;
using System.Drawing.Drawing2D;
using System.Runtime.InteropServices;
using Microsoft.ML.OnnxRuntime;
using Microsoft.ML.OnnxRuntime.Tensors;

internal sealed class RapidReader {
    static void Main(){
        try{
            string dir=AppDomain.CurrentDomain.BaseDirectory;
            using(var options=new SessionOptions()){
                options.IntraOpNumThreads=Math.Max(1,Math.Min(4,Environment.ProcessorCount/2));
                options.InterOpNumThreads=1;
                options.EnableCpuMemArena=false;
                using(var det=new InferenceSession(Path.Combine(dir,"PP-OCRv6_det_small.onnx"),options))
                using(var rec=new InferenceSession(Path.Combine(dir,"PP-OCRv6_rec_small.onnx"),options)){
                    var reader=new RapidReader(det,rec);
                    ReaderRows.Serve(reader.Read);
                }
            }
        }catch(EndOfStreamException){}catch(Exception){Console.WriteLine("UNAVAILABLE");}
    }
    readonly InferenceSession detector,recognizer;
    readonly string[] characters;
    RapidReader(InferenceSession det,InferenceSession rec){
        detector=det;recognizer=rec;
        characters=rec.ModelMetadata.CustomMetadataMap["character"].Split('\n');
    }
    // The chat panel is upright. Keep the original aspect ratio for recognition.
    static void Resize(Bitmap src,Rectangle box,int width,int height,float[] rgb,int offset,int stride){
        using(var img=new Bitmap(width,height,PixelFormat.Format32bppArgb)){
            using(var g=Graphics.FromImage(img)){
                g.InterpolationMode=InterpolationMode.Bilinear;g.PixelOffsetMode=PixelOffsetMode.Half;
                g.DrawImage(src,new Rectangle(0,0,width,height),box,GraphicsUnit.Pixel);
            }
            var bits=img.LockBits(new Rectangle(0,0,width,height),ImageLockMode.ReadOnly,PixelFormat.Format32bppArgb);
            byte[] bytes=new byte[width*height*4];
            try{Marshal.Copy(bits.Scan0,bytes,0,bytes.Length);}finally{img.UnlockBits(bits);}
            int plane=stride*height;
            for(int i=0,y=0;y<height;y++){
                for(int x=0;x<width;x++,i+=4){
                    int k=offset+y*stride+x;
                    rgb[k]=bytes[i]/127.5f-1;
                    rgb[k+plane]=bytes[i+1]/127.5f-1;
                    rgb[k+plane*2]=bytes[i+2]/127.5f-1;
                }
            }
        }
    }
    static int Shape(double v){return Math.Max(32,(int)Math.Round(v/32)*32);}
    static NamedOnnxValue Tensor(float[] data,int n,int h,int w){
        return NamedOnnxValue.CreateFromTensor("x",new DenseTensor<float>(data,new int[]{n,3,h,w},false));
    }
    List<Rectangle> Detect(Bitmap src){
        double scale=Math.Min(1.35,704.0/Math.Max(src.Width,src.Height));
        int w=Shape(src.Width*scale),h=Shape(src.Height*scale);
        var rgb=new float[3*w*h];
        Resize(src,new Rectangle(0,0,src.Width,src.Height),w,h,rgb,0,w);
        var boxes=new List<Rectangle>();
        using(var output=detector.Run(new[]{Tensor(rgb,1,h,w)})){
            var heat=((DenseTensor<float>)output.First().AsTensor<float>()).Buffer.ToArray();
            var mask=new bool[w*h];
            for(int k=0;k<mask.Length;k++)mask[k]=heat[k]>.3f;
            int[] stack=new int[w*h];
            for(int i=0;i<mask.Length;i++){
                if(!mask[i])continue;
                mask[i]=false;stack[0]=i;
                int left=w,right=0,top=h,bottom=0,n=1,total=0;
                double score=0;
                while(n>0){
                    int j=stack[--n],x=j%w,y=j/w;
                    left=Math.Min(x,left);right=Math.Max(right,x);top=Math.Min(top,y);bottom=Math.Max(bottom,y);
                    total++;score+=heat[j];
                    for(int v=Math.Max(0,y-1);v<=Math.Min(y+1,h-1);v++){
                        for(int u=Math.Max(0,x-1);u<=Math.Min(x+1,w-1);u++){
                            int a=v*w+u;if(!mask[a])continue;
                            mask[a]=false;stack[n++]=a;
                        }
                    }
                }
                if(right-left<5||bottom-top<3||total<20||score/total<.52)continue;
                var box=Rectangle.FromLTRB(left,top,right+1,bottom+1);
                // A differently coloured name and message often form two connected components.
                for(int j=boxes.Count-1;j>=0;j--){
                    var other=boxes[j];
                    if(Math.Abs(other.Y*2+other.Height-box.Y*2-box.Height)>Math.Max(other.Height,box.Height))continue;
                    if(Math.Max(other.Left,box.Left)-Math.Min(other.Right,box.Right)>4*Math.Max(other.Height,box.Height))continue;
                    box=Rectangle.Union(box,other);boxes.RemoveAt(j);
                }
                boxes.Add(box);
            }
        }
        var result=new List<Rectangle>();
        foreach(var box in boxes.OrderBy(b=>b.Y)){
            double px=box.Height*.72,py=box.Height*.60;
            var crop=Rectangle.FromLTRB(Math.Max(0,(int)((box.Left-px)*src.Width/w)),Math.Max(0,(int)((box.Top-py)*src.Height/h)),
                Math.Min(src.Width,(int)Math.Ceiling((box.Right+px)*src.Width/w)),Math.Min(src.Height,(int)Math.Ceiling((box.Bottom+py)*src.Height/h)));
            if(crop.Width>6&&crop.Height>4)result.Add(crop);
        }
        return result;
    }
    void Read(Bitmap src,ReaderRows rows){
        var boxes=Detect(src);
        for(int i=Math.Max(0,boxes.Count-22);i<boxes.Count;i+=6){
            var batch=boxes.Skip(i).Take(6).ToArray();
            int[] width=batch.Select(b=>Math.Min(1152,(int)Math.Ceiling(b.Width*48.0/b.Height))).ToArray();
            int w=Math.Max(320,((width.Max()+7)/8)*8);
            var data=new float[batch.Length*3*w*48];
            for(int j=0;j<batch.Length;j++)Resize(src,batch[j],width[j],48,data,j*w*48*3,w);
            using(var output=recognizer.Run(new[]{Tensor(data,batch.Length,48,w)})){
                var tensor=output.First().AsTensor<float>() as DenseTensor<float>;
                int[] shape=tensor.Dimensions.ToArray();
                var scores=tensor.Buffer.ToArray();
                int classes=shape[2];
                for(int j=0;j<batch.Length;j++){
                    int prev=0,count=0;float confidence=0;
                    var line=new StringBuilder();
                    for(int step=0;step<shape[1];step++){
                        int start=classes*(j*shape[1]+step),index=0;
                        for(int k=1;k<classes;k++)if(scores[start+k]>scores[start+index])index=k;
                        if(index!=0&&index!=prev&&index<=characters.Length){
                            confidence+=scores[start+index];count++;
                            line.Append(characters[index-1]);
                        }
                        prev=index;
                    }
                    if(count>0&&confidence/count>.64)rows.Add(line.ToString(),batch[j].Top,batch[j].Bottom,src.Height);
                }
            }
        }
    }
}
