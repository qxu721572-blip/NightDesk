using System;
using System.IO;
using System.Windows.Forms;
using Microsoft.Win32;

static class DeviceSetup {
    const string Cls=@"Software\Classes\CLSID\";
    static readonly string[] Id={"{86187148-FA90-4209-88BC-EA1D29D36917}","{38B368AC-B12A-44B0-BF16-7899953DE987}"};
    static readonly string[] Category={"{860BB310-5D01-11D0-BD3B-00A0C911CE86}","{33D9A762-90C8-11D0-BD43-00A0C911CE86}"};
    static readonly string[] Name={"NightDesk Camera","NightDesk Microphone"};
    static readonly string Folder=Path.Combine(AppDomain.CurrentDomain.BaseDirectory,@"NightDesk-0.5.3\app\virtual");
    static readonly string Dll=Path.Combine(Folder,"NightDeskDevices.dll");
    static string Instance(int i){return Cls+Category[i]+@"\Instance\"+Id[i];}
    static bool Same(object a,string b){return String.Equals(a as string,b,StringComparison.OrdinalIgnoreCase);}
    static bool Check(int i){
        using(var cls=Registry.CurrentUser.OpenSubKey(Cls+Id[i]))
        using(var server=Registry.CurrentUser.OpenSubKey(Cls+Id[i]+@"\InprocServer32"))
        using(var item=Registry.CurrentUser.OpenSubKey(Instance(i))){
            if(cls!=null && (!Same(cls.GetValue(null),Name[i])||server==null||!Same(server.GetValue(null),Dll)))
                throw new InvalidOperationException("已有其他目录的同名组件。请先在原目录注销。");
            if(item!=null && (!Same(item.GetValue("CLSID"),Id[i])||!Same(item.GetValue("FriendlyName"),Name[i])))
                throw new InvalidOperationException("采集源标识被占用，已保留原设置。");
            return cls!=null&&item!=null;
        }
    }
    static void Install(int i){
        using(var cls=Registry.CurrentUser.CreateSubKey(Cls+Id[i])){
            cls.SetValue(null,Name[i]);
            using(var server=cls.CreateSubKey("InprocServer32")){
                server.SetValue(null,Dll);server.SetValue("ThreadingModel","Both");
            }
        }
        using(var item=Registry.CurrentUser.CreateSubKey(Instance(i))){
            item.SetValue("CLSID",Id[i]);item.SetValue("FriendlyName",Name[i]);
        }
    }
    static void Remove(int i){
        Registry.CurrentUser.DeleteSubKey(Instance(i),false);
        Registry.CurrentUser.DeleteSubKey(Cls+Id[i]+@"\InprocServer32",false);
        Registry.CurrentUser.DeleteSubKey(Cls+Id[i],false);
    }
    [STAThread] static int Main(string[] args){
        bool silent=args.Length==1&&args[0]=="--quiet";
        bool query=args.Length==1&&args[0]=="--check";
#if REMOVE
        bool remove=true;
#else
        bool remove=false;
#endif
        try{
            bool registered=Check(0)&Check(1);
            if(query)return registered&&File.Exists(Dll)?0:2;
            if(!remove&&!File.Exists(Dll))throw new IOException("找不到采集组件，请保留完整的预览目录。");
            for(int i=0;i<2;i++){if(remove)Remove(i);else Install(i);}
            if(Check(0)==remove||Check(1)==remove)throw new IOException("注册状态校验失败。");
            if(!silent)MessageBox.Show((remove?"已为当前用户注销":"已为当前用户注册")+" NightDesk Camera 和 NightDesk Microphone。\n请重新打开 64 位 DirectShow 接收软件。","NightDesk · 虚拟设备");
            return 0;
        }catch(Exception e){
            if(!silent&&!query)MessageBox.Show(e.Message,"NightDesk · 操作未完成",MessageBoxButtons.OK,MessageBoxIcon.Error);
            return 1;
        }
    }
}
