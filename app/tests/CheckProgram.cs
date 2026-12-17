using System;
using System.IO;
using System.Text;
using System.Drawing;
using System.Drawing.Imaging;
using System.Diagnostics;
using System.Runtime.InteropServices;

class CheckOwnProgram {
    [DllImport("user32.dll")] static extern IntPtr GetThreadDesktop(uint id);
    [DllImport("kernel32.dll")] static extern uint GetCurrentThreadId();
    [DllImport("user32.dll",CharSet=CharSet.Unicode)] static extern bool GetUserObjectInformation(IntPtr handle,int index,StringBuilder output,uint length,out uint required);
    [DllImport("user32.dll",CharSet=CharSet.Unicode)] static extern IntPtr FindWindow(string category,string name);
    [DllImport("user32.dll")] static extern int GetWindowLong(IntPtr hwnd,int n);
    [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr hwnd,out Rect r);
    [DllImport("user32.dll")] static extern bool GetClientRect(IntPtr hwnd,out Rect r);
    [DllImport("user32.dll")] static extern bool PrintWindow(IntPtr hwnd,IntPtr dc,uint flags);
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr hwnd,out uint pid);
    [DllImport("user32.dll")] static extern bool SetProcessDPIAware();
    [StructLayout(LayoutKind.Sequential)] struct Rect{public int left,top,right,bottom;}
    static int Main(string[] args) {
       SetProcessDPIAware();
       var desktop=GetThreadDesktop(GetCurrentThreadId());
       var name=new StringBuilder(180);uint need;
       if(!GetUserObjectInformation(desktop,2,name,360,out need)||!name.ToString().StartsWith("NightDeskQATest",StringComparison.Ordinal))return 3;
       if(args.Length==1 && args[0]=="--verify-desktop")return 0;
       var w=FindWindow(null,"NightDesk 节目画面");
       if(w==IntPtr.Zero)return 4;
       uint pid;GetWindowThreadProcessId(w,out pid);
       using(var proc=Process.GetProcessById((int)pid)){
           if(!Path.GetFullPath("ProgramWindow.exe").Equals(proc.MainModule.FileName,StringComparison.OrdinalIgnoreCase))return 5;
           if(args.Length==1 && args[0]=="--close-test-window"){
             if(proc.MainWindowHandle!=w)return 10;
             return proc.CloseMainWindow() && proc.WaitForExit(4000)?0:11;
           }
       }
       Rect full,client;
       if(!GetWindowRect(w,out full)||!GetClientRect(w,out client))return 6;
       int width=full.right-full.left,height=full.bottom-full.top;
       if(width!=client.right||height!=client.bottom||(GetWindowLong(w,-16)&0x00C40000)!=0)return 7;
       var root=Path.GetFullPath(Path.GetTempPath()).TrimEnd('\\')+"\\";
       string file=Path.GetFullPath(args[0]);
       if(!file.StartsWith(root,StringComparison.OrdinalIgnoreCase)||!file.EndsWith(".png")||File.Exists(file))return 8;
       using(var bit=new Bitmap(width,height)){
          using(var graphics=Graphics.FromImage(bit)){
             IntPtr dc=graphics.GetHdc();
             try{if(!PrintWindow(w,dc,1))return 9;}finally{graphics.ReleaseHdc(dc);}
          }
          var c=bit.GetPixel(width/2,height/2);
          Console.WriteLine(width+" "+height+" "+c.R+" "+c.G+" "+c.B);
          bit.Save(file,ImageFormat.Png);
       }
       return 0;
    }
}
