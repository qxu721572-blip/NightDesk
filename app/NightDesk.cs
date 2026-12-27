// Compile this Windows Forms launcher in the directory above "app".
// Only the child started here receives the private lifetime pipe.
using System;
using System.Diagnostics;
using System.IO;
using System.Windows.Forms;
using System.Drawing;
using System.Text;
using System.Reflection;
using System.Threading;
using System.Runtime.InteropServices;
[assembly: AssemblyTitle("NightDesk · 夜读电台")]
[assembly: AssemblyVersion("0.5.3.0")]
[assembly: AssemblyFileVersion("0.5.3.0")]

internal sealed class Station : IDisposable {
    private readonly Process child=new Process();
    private readonly ManualResetEvent started=new ManualResetEvent(false);
    public volatile bool Ready, Busy;
    private int alerts;
    public bool TakeAlert() {return Interlocked.Exchange(ref alerts,0)!=0;}
    private bool running;
    public bool Exited { get { return !running || child.HasExited; } }

    public void Start(int port) {
#if CONTROL
        string folder=Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"NightDesk-控制台","app");
#elif TOPLEVEL
        string folder=Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"NightDesk-0.5.3","app");
#else
        string folder=Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"app");
#endif
        string runtime=Path.Combine(folder,"runtime","node.exe");
        if(!File.Exists(runtime)||!File.Exists(Path.Combine(folder,"server.mjs")))throw new FileNotFoundException();
        var start=new ProcessStartInfo(runtime,"server.mjs --managed"){
            WorkingDirectory=folder,UseShellExecute=false,CreateNoWindow=true,
            RedirectStandardInput=true,RedirectStandardOutput=true,RedirectStandardError=true,
            StandardOutputEncoding=Encoding.UTF8,StandardErrorEncoding=Encoding.UTF8
        };
#if PREVIEW
        start.Arguments+=" --layout-preview";
#endif
#if CONTROL
        start.Arguments+=" --control-desk";
#endif
#if DIRECTOR
        var scratch=Directory.CreateDirectory(Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"夜读电台本机数据","临时文件")).FullName;
        start.EnvironmentVariables["TEMP"]=start.EnvironmentVariables["TMP"]=scratch;
#endif
        start.EnvironmentVariables.Remove("NODE_OPTIONS");
        start.EnvironmentVariables.Remove("NODE_PATH");
        start.EnvironmentVariables["STORY_RADIO_PORT"]=port.ToString();
        child.StartInfo=start;
        child.OutputDataReceived+=(s,e)=>{
            if(e.Data=="NIGHTDESK_READY")Ready=true;
            if(e.Data=="NIGHTDESK_BUSY")Busy=true;
            if(e.Data=="NIGHTDESK_ATTENTION")Interlocked.Exchange(ref alerts,1);
            if(Ready||Busy||e.Data==null)started.Set();
        };
        child.ErrorDataReceived+=(s,e)=>{if(e.Data!=null)Debug.WriteLine("NightDesk startup diagnostic");};
        running=child.Start();
        child.BeginOutputReadLine();child.BeginErrorReadLine();
    }
    public bool Check() {return started.WaitOne(12000)&&Ready&&!Exited;}
    public bool Stop() {
        if(!running)return true;
        if(!child.HasExited){
            try{child.StandardInput.Close();}catch(IOException){}
            if(!child.WaitForExit(5500))return false;
        }
        child.WaitForExit();
        running=false;
        return true;
    }
    public void Dispose() {
        if(Stop()){child.Dispose();started.Dispose();}
    }
}

internal sealed class RadioWindow : Form {
#if CONTROL
    const int Port=27637;
    const string Edition="直播控制台";
#elif DEVICES
    const int Port=27637;
    const string Edition="0.5.3 虚拟设备预览";
#elif DIRECTOR
    const int Port=27636;
    const string Edition="0.5.3 导播预览";
#elif PREVIEW
    const int Port=27635;
    const string Edition="0.5.3 功能预览";
#else
    const int Port=27634;
    const string Edition="0.5.3";
#endif
    static readonly string Desk="http://127.0.0.1:"+Port+"/";
    Station station=new Station();
    readonly Label headline=new Label(),hint=new Label();
    readonly Button open=new Button(),stop=new Button();
    readonly System.Windows.Forms.Timer timer=new System.Windows.Forms.Timer();
    bool opened;
    public RadioWindow(){
        AutoScaleMode=AutoScaleMode.Dpi;
        Text="夜读电台  ·  NightDesk  "+Edition;
        BackColor=Color.FromArgb(15,31,43);ForeColor=Color.FromArgb(236,243,239);
        Font=new Font("Microsoft YaHei UI",10);StartPosition=FormStartPosition.CenterScreen;
        ClientSize=new Size(476,236);FormBorderStyle=FormBorderStyle.FixedSingle;MaximizeBox=false;
        headline.SetBounds(26,21,430,38);headline.Text="正在准备夜读电台…";
        headline.Font=new Font(Font.FontFamily,15,FontStyle.Bold);
        hint.SetBounds(28,71,429,83);hint.Text="准备好后会自动打开浏览器。";
        hint.ForeColor=Color.FromArgb(179,207,213);
        open.SetBounds(28,165,218,44);stop.SetBounds(258,165,190,44);
        open.Text="打开电台主控";open.Enabled=false;stop.Text="退出电台";
        foreach(var b in new[]{open,stop}){b.FlatStyle=FlatStyle.Flat;b.FlatAppearance.BorderSize=0;b.BackColor=Color.FromArgb(33,56,72);}
        open.BackColor=Color.FromArgb(250,206,153);open.ForeColor=BackColor;
        Controls.AddRange(new Control[]{headline,hint,open,stop});
        open.Click+=(s,e)=>{
            if(!station.Busy){Launch();return;}
            station.Dispose();station=new Station();StartStation();
        };
        stop.Click+=(s,e)=>Close();
        timer.Interval=250;timer.Tick+=(s,e)=>RefreshState();
        Shown+=(s,e)=>StartStation();
    }
    void StartStation(){
        headline.Text="正在准备夜读电台 "+Edition+"…";
        hint.Text="准备好后会自动打开主控。";
        open.Text="打开电台主控";open.Enabled=false;stop.Text="退出电台";
        try{station.Start(Port);timer.Start();}
        catch(FileNotFoundException){Error("请先完整解压 NightDesk-0.5.3，再双击里面的启动程序。请保留 app 文件夹。");}
        catch(Exception){Error("请检查解压目录的运行权限，以及 app 文件夹里的运行程序是否完整。");}
    }
    void Error(string text){timer.Stop();open.Enabled=false;headline.Text="未能启动电台";hint.Text=text;stop.Text="关闭";}
    void Launch(){
#if DIRECTOR
        try{
            string edge=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86),"Microsoft","Edge","Application","msedge.exe");
            string data=Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"夜读电台本机数据");
            var start=new ProcessStartInfo(edge,"--no-first-run --user-data-dir=\""+Path.Combine(data,"导播浏览器")+"\" "+Desk){UseShellExecute=false};
#if DEVICES
            start.Arguments="--disable-background-timer-throttling --disable-renderer-backgrounding "+start.Arguments;
#endif
            start.EnvironmentVariables["TEMP"]=start.EnvironmentVariables["TMP"]=Path.Combine(data,"临时文件");
            Process.Start(start);
        }
        catch(Exception){hint.Text="未能启动预览专用的 Edge 浏览器。请检查本机 Edge 和资料目录。\r\n"+Desk;}
#else
        try{Process.Start(new ProcessStartInfo(Desk){UseShellExecute=true});}
        catch(Exception){hint.Text="请打开浏览器，输入下方本机地址。\r\n"+Desk;}
#endif
    }
    [StructLayout(LayoutKind.Sequential)]
    private struct FLASHWINFO {
        public uint cbSize;
        public IntPtr hwnd;
        public uint dwFlags, uCount, dwTimeout;
    }
    [DllImport("user32.dll")]
    private static extern bool FlashWindowEx(ref FLASHWINFO info);
    void FlashTaskbar(){
        const uint FLASHW_TRAY=2;
        var info=new FLASHWINFO{cbSize=(uint)Marshal.SizeOf(typeof(FLASHWINFO)),hwnd=Handle,dwFlags=FLASHW_TRAY,uCount=3};
        FlashWindowEx(ref info);
    }
    void RefreshState(){
        if(station.Busy){
            timer.Stop();headline.Text=Edition+" 尚未启动";
            hint.Text="本机端口正被占用。如果正在直播，请等下播并保存录制。\r\n先在旧版启动窗口点「退出电台」，只关网页不够。\r\n退出后点下方按钮重试。";
            open.Text="重试启动 "+Edition;open.Enabled=true;stop.Text="关闭";return;
        }
        if(station.Exited){Error("本机服务已停止。请关闭这个窗口，再重新启动。");return;}
        if(station.TakeAlert())FlashTaskbar();
        if(!station.Ready||opened)return;
        opened=true;headline.Text="夜读电台 "+Edition+" 已就绪";open.Enabled=true;
#if CONTROL
        hint.Text="请保留本窗口。播放和虚拟设备发送均在本机进行。\r\n平台直播请在接收软件中手动开始。退出前请保存录像。\r\n"+Desk;
#else
        hint.Text="使用期间可最小化这个窗口。退出前请先保存录像。\r\n先点「本机彩排 30 秒」。直播工具只采集「NightDesk 节目画面」。\r\n"+Desk;
#endif
        Launch();
    }
    protected override void OnFormClosing(FormClosingEventArgs e){
        if(opened&&!station.Exited&&e.CloseReason==CloseReason.UserClosing&&
           MessageBox.Show("请先保存正在录制的节目。退出将停止节目画面和弹幕识别。勾选记住的密钥会保留。继续退出吗？","退出夜读电台",MessageBoxButtons.OKCancel,MessageBoxIcon.Question,MessageBoxDefaultButton.Button2)!=DialogResult.OK){
            e.Cancel=true;return;
        }
        timer.Stop();
        if(!station.Stop()){e.Cancel=true;Error("仍在等待本机输出结束。请稍后再点关闭。");return;}
        base.OnFormClosing(e);
    }
    protected override void Dispose(bool disposing){if(disposing){timer.Dispose();station.Dispose();}base.Dispose(disposing);}
}
internal static class NightDesk {
    [STAThread] public static int Main(string[] args){
        if(args.Length==2&&args[0]=="--self-check"){
            int port;
            if(!int.TryParse(args[1],out port)||port<1024||port>65535)return 2;
            using(var s=new Station()){s.Start(port);return s.Check()&&s.Stop()?0:3;}
        }
        if(args.Length!=0)return 2;
        Application.EnableVisualStyles();Application.SetCompatibleTextRenderingDefault(false);
        using(var form=new RadioWindow())Application.Run(form);
        return 0;
    }
}
