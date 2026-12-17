using System;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
class WindowQA{
 [StructLayout(LayoutKind.Sequential,CharSet=CharSet.Unicode)] struct StartupInfo{
    public int size;
    public string reserved,desktop,title;
    public int x,y,cx,cy,charsX,charsY,fill,flags;
    public short show,extra;
    public IntPtr data,input,output,error;
 }
 [StructLayout(LayoutKind.Sequential)] struct ProcInfo{
    public IntPtr process,thread;
    public int pid,tid;
 }
 [DllImport("user32",SetLastError=true,CharSet=CharSet.Unicode)] static extern IntPtr CreateDesktop(string name,IntPtr device,IntPtr devMode,int flags,int access,IntPtr sa);
 [DllImport("user32",SetLastError=true)] static extern bool CloseDesktop(IntPtr handle);
 [DllImport("kernel32",SetLastError=true,CharSet=CharSet.Unicode)] static extern bool CreateProcess(string app,StringBuilder cmd,IntPtr sa,IntPtr ta,bool inherit,uint flags,IntPtr env,string cwd,ref StartupInfo startup,out ProcInfo proc);
 [DllImport("kernel32")] static extern uint WaitForSingleObject(IntPtr handle,uint ms);
 [DllImport("kernel32")] static extern bool GetExitCodeProcess(IntPtr handle,out int code);
 [DllImport("kernel32")] static extern bool CloseHandle(IntPtr handle);
 static int Main(){
    // Only the known local UI test. Do not switch or read the user's desktop.
    string desktop="NightDeskQATest"+Guid.NewGuid().ToString("N");
    var h=CreateDesktop(desktop,IntPtr.Zero,IntPtr.Zero,0,0x0002|0x0001|0x0080|0x0040,IntPtr.Zero);
    if(h==IntPtr.Zero){Console.WriteLine("QA desktop unavailable "+Marshal.GetLastWin32Error());return 2;}
    try{
      var startup=new StartupInfo{size=Marshal.SizeOf(typeof(StartupInfo)),desktop=desktop};ProcInfo process;
      string exe=Path.GetFullPath("runtime\\node.exe"),script=Path.GetFullPath("tests\\hosted-test.mjs");
      var command=new StringBuilder("\""+exe+"\" \""+script+"\"");
      if(!CreateProcess(exe,command,IntPtr.Zero,IntPtr.Zero,false,0x08000000,IntPtr.Zero,Environment.CurrentDirectory,ref startup,out process)){Console.WriteLine("start failed "+Marshal.GetLastWin32Error());return 3;}
      try{
         WaitForSingleObject(process.process,0xffffffff);
         int code;GetExitCodeProcess(process.process,out code);return code;
      }finally{CloseHandle(process.thread);CloseHandle(process.process);}
    }finally{CloseDesktop(h);}
 }
}
