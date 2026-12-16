// The only drawing source is the desk's program canvas. No browser, desktop
// capture, microphone or network is used by this process.
using System;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.IO;
using System.Runtime.InteropServices;
using System.Threading;
using System.Windows.Forms;

internal sealed class ProgramWindow : Form {
    [DllImport("user32.dll")] static extern bool SetProcessDPIAware();
    [DllImport("user32.dll")] static extern bool SetWindowPos(IntPtr hwnd,IntPtr after,int x,int y,int width,int height,uint flags);
    [StructLayout(LayoutKind.Sequential)]
    struct MinMaxInfo { public Point reserved,maxSize,maxPosition,minTrack,maxTrack; }
    readonly bool wide;
    readonly Size requested;
    Bitmap current;
    readonly Bitmap wash=new Bitmap(32,18,PixelFormat.Format24bppRgb);
    readonly Brush shade=new SolidBrush(Color.FromArgb(92,8,17,32));

    internal ProgramWindow(bool landscape, int shortSide) {
        wide=landscape;
        Text="NightDesk 节目画面";
        FormBorderStyle=FormBorderStyle.None;
        AutoScaleMode=AutoScaleMode.None;
        DoubleBuffered=true;
        ShowInTaskbar=true;
        BackColor=Color.FromArgb(14,21,37);
        StartPosition=FormStartPosition.Manual;
        var area=Screen.PrimaryScreen.WorkingArea;
        int unit=shortSide>0 ? shortSide/9 : Math.Max(1,Math.Min(80,Math.Min((area.Width-24)/(wide?16:9),(area.Height-36)/(wide?9:16))));
        var size=new Size(unit*(wide?16:9),unit*(wide?9:16));
        if(shortSide>0)requested=size;
        ClientSize=size;
        Location=new Point(Math.Max(area.Left,area.Right-Width-12),area.Top+Math.Max(0,(area.Height-Height)/2));
    }
    protected override bool ShowWithoutActivation { get { return true; } }
    protected override void OnLoad(EventArgs e){
        base.OnLoad(e);
        // WinForms caps bounds at the desktop height even for a borderless portrait source.
        if(!requested.IsEmpty && ClientSize!=requested){
            const uint noMove=2,noZOrder=4,noActivate=16;
            SetWindowPos(Handle,IntPtr.Zero,0,0,requested.Width,requested.Height,noMove|noZOrder|noActivate);
        }
    }
    protected override void WndProc(ref Message m){
        base.WndProc(ref m);
        if(m.Msg==0x0024 && !requested.IsEmpty){
            var limits=(MinMaxInfo)Marshal.PtrToStructure(m.LParam,typeof(MinMaxInfo));
            limits.minTrack=limits.maxTrack=new Point(requested.Width,requested.Height);
            Marshal.StructureToPtr(limits,m.LParam,false);
            m.Result=IntPtr.Zero;
        }
        if(m.Msg==0x84&&m.Result.ToInt32()==1)m.Result=new IntPtr(2);
    }
    protected override void OnKeyDown(KeyEventArgs e){
        if(e.KeyCode==Keys.Escape)Close();
        base.OnKeyDown(e);
    }
    internal void Present(byte[] data) {
        using(var input=new MemoryStream(data))
        using(var image=new Bitmap(input)){
            bool portrait=image.Width<image.Height;
            int edge=portrait?image.Width:image.Height;
            if((edge!=540&&edge!=720&&edge!=1080)||!portrait&&!wide||
               (portrait?image.Height:image.Width)*9!=edge*16)throw new InvalidDataException();
            if(current==null||current.Size!=image.Size){
                if(current!=null)current.Dispose();
                current=new Bitmap(image.Width,image.Height,PixelFormat.Format24bppRgb);
            }
            using(var g=Graphics.FromImage(current))g.DrawImageUnscaled(image,0,0);
            if(wide&&portrait)using(var g=Graphics.FromImage(wash)){
                g.InterpolationMode=InterpolationMode.HighQualityBilinear;
                int crop=current.Width*9/16;
                g.DrawImage(current,new Rectangle(0,0,32,18),0,(current.Height-crop)/2,current.Width,crop,GraphicsUnit.Pixel);
            }
        }
        Invalidate();
        Update();
    }
    protected override void OnPaint(PaintEventArgs e){
        if(current==null)return;
        var g=e.Graphics;
        g.PixelOffsetMode=PixelOffsetMode.Half;
        g.InterpolationMode=InterpolationMode.Bilinear;
        int w=ClientSize.Width,h=ClientSize.Height;
        bool sides=wide&&current.Width<current.Height;
        int center=sides?(int)Math.Round(h*9.0/16):w;
        using(var wrap=new ImageAttributes()){
            wrap.SetWrapMode(WrapMode.TileFlipXY);
            if(sides){
                g.DrawImage(wash,ClientRectangle,0,0,32,18,GraphicsUnit.Pixel,wrap);
                g.FillRectangle(shade,ClientRectangle);
            }
            g.DrawImage(current,new Rectangle((w-center)/2,0,center,h),0,0,current.Width,current.Height,GraphicsUnit.Pixel,wrap);
        }
    }
    protected override void Dispose(bool disposing){
        if(disposing){
            if(current!=null)current.Dispose();
            wash.Dispose();shade.Dispose();
        }
        base.Dispose(disposing);
    }
    void ReadFrames(Size size){
        try{
            using(var input=new BinaryReader(Console.OpenStandardInput()))
            using(var output=new StreamWriter(Console.OpenStandardOutput(),System.Text.Encoding.ASCII)){
                output.AutoFlush=true;
                output.WriteLine("READY "+size.Width+" "+size.Height);
                for(;;){
                    int count=input.ReadInt32();
                    if(count<1||count>3200000)return;
                    var data=input.ReadBytes(count);
                    if(data.Length!=count)return;
                    Invoke((Action)(()=>Present(data)));
                    output.WriteLine("OK");
                }
            }
        }catch(EndOfStreamException){}catch(Exception){Environment.ExitCode=1;}
        finally{
            if(IsHandleCreated)try{BeginInvoke((Action)Close);}catch(InvalidOperationException){}
        }
    }
    [STAThread] static void Main(string[] args){
        if(args.Length<1||args.Length>2||(args[0]!="portrait"&&args[0]!="landscape"))return;
        int sizeHint=0;
        if(args.Length==2&&(!int.TryParse(args[1],out sizeHint)||(sizeHint!=540&&sizeHint!=720&&sizeHint!=1080)))return;
        SetProcessDPIAware();
        Application.EnableVisualStyles();
        using(var screen=new ProgramWindow(args[0]=="landscape",sizeHint)){
            screen.Shown+=(s,e)=>{var size=screen.ClientSize;new Thread(()=>screen.ReadFrames(size)){IsBackground=true}.Start();};
            Application.Run(screen);
        }
    }
}
